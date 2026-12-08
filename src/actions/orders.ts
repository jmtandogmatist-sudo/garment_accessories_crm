"use server";
import type { Prisma } from "@prisma/client";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { confirmationFields, confirmationSnapshot } from "@/lib/orderConfirmation";
import { db } from "@/lib/db";
import { requirePermission, requireUser } from "@/lib/auth";
import { parseDay, dayKey } from "@/lib/dates";
import { lookupListPrice, toMeters, round } from "@/lib/pricing";
import { cents, lineAmount, unitPrice } from "@/lib/money";
import { EDITABLE, shippedByItem, fmtNum } from "@/lib/orders";
import { availableQty, defaultWarehouse, issueFifo, nextVoucher, skuKey, toBase } from "@/lib/inventory";
import { withLock } from "@/lib/mutex";
import { nextCode, parseTailSeq } from "@/lib/seq";
import { recordAudit } from "@/lib/audit";
import { lockKeys } from "@/lib/dbLock";

type Tx = Prisma.TransactionClient | typeof db;

async function nextNo(prefix: "SO-" | "PO-", d = new Date(), tx: Tx = db) {
  const k = `${prefix}${dayKey(d).slice(2).replace(/-/g, "")}-`;
  return nextCode(
    k,
    2,
    async (t) => {
      const last =
        prefix === "SO-"
          ? await t.order.findFirst({ where: { no: { startsWith: k } }, orderBy: { no: "desc" }, select: { no: true } })
          : await t.purchaseOrder.findFirst({ where: { no: { startsWith: k } }, orderBy: { no: "desc" }, select: { no: true } });
      return parseTailSeq(last?.no, k);
    },
    tx,
  );
}

async function log(orderId: number, content: string, userId?: number, isSystem = true, tx: Tx = db) {
  await tx.followUp.create({ data: { orderId, content, userId, isSystem } });
}

export type ItemInput = {
  seriesId: number | null;
  productSpecId?: number | null;
  substituteFromId?: number | null;
  substitutionNote?: string;
  modelCode: string;
  thickness: number | null;
  width: number | null;
  color: string;
  qty: number;
  unit: string;
  price: number;
  schemeId: number | null;
  mismatchReason: string;
};

const str = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const int = (f: FormData, k: string) => {
  const v = str(f, k);
  if (!v || !/^\d+$/.test(v)) return null;
  const n = parseInt(v, 10);
  return Number.isSafeInteger(n) ? n : null;
};

const plannedStates = ["已确认", "已下采购", "库存备货", "部分发货"];

export async function saveDeliveryPlan(id: number, planId: number | null, formData: FormData) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    const day = str(formData, "dueDate");
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || dayKey(parseDay(day)) !== day) throw new Error("请选择有效的承诺发货日期");
    await db.$transaction(async tx => {
      await lockKeys(tx, `order:${id}`);
      const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true, shipments: { include: { items: true } }, deliveryPlans: { include: { items: true, shipment: true } } } });
      if (o.kind === "退换货" || !plannedStates.includes(o.status)) throw new Error("当前订单不能安排交付计划");
      if (planId !== null && !o.deliveryPlans.some(p => p.id === planId && !p.shipment)) throw new Error("只能修改本订单未发货的计划");
      const shipped = shippedByItem(o);
      const items = o.items.flatMap(it => {
        const qty = Number(str(formData, `planQty_${it.id}`) ?? 0);
        if (!Number.isFinite(qty) || qty < 0) throw new Error(`${it.modelCode} 计划数量无效`);
        const allocated = o.deliveryPlans.filter(p => !p.shipment && p.id !== planId).flatMap(p => p.items).filter(x => x.orderItemId === it.id).reduce((sum, x) => sum + x.qty, 0);
        if (qty && qty + allocated + (shipped.get(it.id) ?? 0) > it.qty + 1e-9) throw new Error(`${it.modelCode} 计划与已发数量合计超过订单数量`);
        return qty ? [{ orderItemId: it.id, qty }] : [];
      });
      if (!items.length) throw new Error("请填写至少一项计划数量");
      const data = { dueDate: parseDay(day), note: str(formData, "note") };
      if (planId === null) await tx.deliveryPlan.create({ data: { ...data, orderId: id, items: { create: items } } });
      else await tx.deliveryPlan.update({ where: { id: planId }, data: { ...data, items: { deleteMany: {}, create: items } } });
      await log(id, `${planId === null ? "新增" : "修改"} ${day} 交付计划`, user.id, true, tx);
    });
  });
}

export async function removeDeliveryPlan(id: number, planId: number) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    await db.$transaction(async tx => {
      await lockKeys(tx, `order:${id}`);
      const result = await tx.deliveryPlan.deleteMany({ where: { id: planId, orderId: id, shipment: null, order: { status: { in: plannedStates } } } });
      if (!result.count) throw new Error("只能删除本订单未发货的计划");
      await log(id, "删除未发货的交付计划", user.id, true, tx);
    });
  });
}

/** 新建 / 修改订单。没有明细时只登记接单。 */
export async function saveOrder(formData: FormData) {
  const user = await requirePermission("order:write");
  const id = int(formData, "id");
  const customerId = int(formData, "customerId");
  const due = str(formData, "dueDate");
  if (!customerId || !due) throw new Error("请填写客户和交期");

  let rawItems: ItemInput[];
  try {
    const parsed = JSON.parse(String(formData.get("items") || "[]"));
    if (!Array.isArray(parsed)) throw new Error("订单明细格式不正确");
    rawItems = parsed;
  } catch (e) {
    throw new Error(e instanceof Error ? e.message : "订单明细格式不正确");
  }

  // 服务端强校验：拦截负数数量 / 负数单价 / 非有限数值（仅跳过完全空白的占位行）
  const items: ItemInput[] = [];
  for (const [idx, raw] of rawItems.entries()) {
    const modelCode = String(raw?.modelCode ?? "").trim();
    const qty = Number(raw?.qty);
    const price = Number(raw?.price);
    if (!modelCode && (!raw?.qty || qty === 0)) continue;
    if (!modelCode) throw new Error(`第 ${idx + 1} 行缺少型号`);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error(`第 ${idx + 1} 行（${modelCode}）数量必须大于 0`);
    if (!Number.isFinite(price) || price < 0 || price >= 1e12) throw new Error(`第 ${idx + 1} 行（${modelCode}）单价不能为负数`);
    const thickness = raw?.thickness == null || raw.thickness === ("" as unknown) ? null : Number(raw.thickness);
    const width = raw?.width == null || raw.width === ("" as unknown) ? null : Number(raw.width);
    if (thickness != null && (!Number.isFinite(thickness) || thickness <= 0)) throw new Error(`第 ${idx + 1} 行（${modelCode}）厚度必须大于 0`);
    if (width != null && (!Number.isFinite(width) || width <= 0)) throw new Error(`第 ${idx + 1} 行（${modelCode}）宽度必须大于 0`);
    const unit = ["米", "盘", "平方米"].includes(String(raw?.unit ?? "米")) ? String(raw.unit ?? "米") : "米";
    items.push({
      productSpecId: raw?.productSpecId ? Number(raw.productSpecId) : null,
      substituteFromId: raw?.substituteFromId ? Number(raw.substituteFromId) : null,
      substitutionNote: String(raw?.substitutionNote ?? "").trim(),
      seriesId: raw?.seriesId ? Number(raw.seriesId) : null,
      modelCode,
      thickness,
      width,
      color: String(raw?.color ?? "").trim(),
      qty,
      unit,
      price,
      schemeId: raw?.schemeId ? Number(raw.schemeId) : null,
      mismatchReason: String(raw?.mismatchReason ?? ""),
    });
  }

  const taxIncluded = formData.get("taxIncluded") === "1";

  // 收货工厂：可选已有，或新填一个
  let factoryId = int(formData, "factoryId");
  const newFactory = str(formData, "newFactory");
  if (newFactory) {
    const f = await db.factory.create({ data: { name: newFactory, customers: { create: { customerId } } } });
    factoryId = f.id;
  }

  // 服务端重新计算价格表价、系数、金额
  const schemes = await db.scheme.findMany({ where: { customerId, active: true } });
  const markups = await db.customerMarkup.findMany({ where: { customerId } });
  const seriesIds = [...new Set(items.map((i) => i.seriesId).filter(Boolean))] as number[];
  const series = await db.productSeries.findMany({ where: { id: { in: seriesIds } }, include: { prices: true, fullWidths: true } });
  const specIds = items.flatMap(it => [it.productSpecId, it.substituteFromId]).filter((x): x is number => typeof x === "number" && Number.isSafeInteger(x) && x > 0);
  const [specs, previous] = await Promise.all([
    specIds.length ? db.productSpec.findMany({ where: { id: { in: specIds } }, include: { aliases: {
      where: { partyType: "customer", partyId: customerId }, orderBy: { id: "asc" },
    } } }) : [],
    id ? db.order.findUnique({ where: { id }, select: { customerId: true, items: true } }) : null,
  ]);
  const kindIn = str(formData, "kind") ?? "普通";
  const rows = items.map((it, i) => {
    const s = series.find((x) => x.id === it.seriesId);
    const sku = specs.find(x => x.id === it.productSpecId);
    const old = previous?.customerId === customerId ? previous.items.find(x => x.productSpecId === it.productSpecId) : null;
    if (it.productSpecId && (!sku || (!sku.active && !old) || sku.seriesId !== s?.id || sku.modelCode !== it.modelCode
      || sku.thickness !== it.thickness || sku.width !== it.width || (sku.color ?? "") !== it.color || sku.unit !== it.unit)) {
      throw new Error(`第 ${i + 1} 行与绑定的内部规格不一致，请重新选择规格`);
    }
    const original = specs.find(x => x.id === it.substituteFromId);
    if (it.substituteFromId && (!sku || original?.substituteId !== sku.id || !original.active || !original.useConditions
      || !it.substitutionNote || it.substitutionNote.length > 500)) throw new Error(`第 ${i + 1} 行替代规格或确认依据无效`);
    const metersPerRoll = sku?.metersPerRoll ?? s?.metersPerRoll ?? null;
    const price = unitPrice(it.price);
    const selectedScheme = it.schemeId ? schemes.find(x => x.id === it.schemeId && x.modelCode === it.modelCode) : null;
    const retainedScheme = previous?.customerId === customerId && previous.items.some(x => x.schemeId === it.schemeId && x.modelCode === it.modelCode);
    if (it.schemeId && !selectedScheme && !retainedScheme) throw new Error(`第 ${i + 1} 行确认方案与客户或型号不匹配`);
    // 补货 / 退换货沿用原订单型号，不做方案校验
    if (kindIn === "普通" && schemes.length && !schemes.some((x) => x.modelCode === it.modelCode) && !it.mismatchReason?.trim()) {
      throw new Error(`第 ${i + 1} 行型号 ${it.modelCode} 与该客户已确认方案不一致，请填写原因`);
    }
    const lp = s ? lookupListPrice(s, it.thickness, it.width, taxIncluded).price : null;
    const mk = s ? markups.find((m) => m.seriesId === s.id)?.markup ?? s.defaultMarkup : null;
    return {
      productSpecId: sku?.id, customerAlias: sku?.aliases[0]?.alias ?? old?.customerAlias,
      substituteFor: original?.code ?? old?.substituteFor,
      substitutionNote: original ? `${original.useConditions} · ${it.substitutionNote}` : old?.substitutionNote,
      seriesId: s?.id ?? null, modelCode: it.modelCode.trim(), productName: s?.name ?? null,
      thickness: it.thickness, width: it.width, color: it.color || null, qty: it.qty, unit: it.unit,
      meters: toMeters(it.qty, it.unit, metersPerRoll), listPrice: lp || null, markup: mk,
      suggestedPrice: lp && mk ? round(lp * mk) : null, price,
      amount: lineAmount(it.qty, it.unit, price, metersPerRoll),
      schemeId: selectedScheme?.id ?? (retainedScheme ? it.schemeId : null) ?? schemes.find((x) => x.modelCode === it.modelCode)?.id ?? null,
      mismatchReason: it.mismatchReason?.trim() || null, sort: i,
    };
  });

  const recv = str(formData, "receivedAt");
  const header = {
    customerId, factoryId, supplierId: int(formData, "supplierId"),
    styleNo: str(formData, "styleNo"), poNo: str(formData, "poNo"), note: str(formData, "note"),
    salesId: int(formData, "salesId"), followerId: int(formData, "followerId"),
    dueDate: parseDay(due), shipMode: str(formData, "shipMode") ?? "供应商直发",
    settlement: str(formData, "settlement") ?? "月结", taxIncluded,
    ...(recv ? { receivedAt: new Date(recv + ":00+08:00") } : {}),
  };

  let orderId: number;
  if (id) {
    orderId = await withLock(`order:${id}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `order:${id}`);
        const old = await tx.order.findUniqueOrThrow({ where: { id } });
        if (!EDITABLE.includes(old.status)) throw new Error("客户已确认的订单不能直接改，请先点“变更订单”");
        const status = !rows.length ? "已接单" : old.kind === "退换货" ? "待退回" : "已制单";
        await tx.orderItem.deleteMany({ where: { orderId: id } });
        await tx.order.update({
          where: { id },
          data: {
            ...header, status, madeAt: rows.length ? old.madeAt ?? new Date() : null, confirmSentAt: null, items: { create: rows },
            ...(old.kind === "退换货" ? { returnReason: str(formData, "returnReason"), returnHandling: str(formData, "returnHandling"), returnResponsible: str(formData, "returnResponsible") } : {}),
          },
        });
        await log(id, old.status === "待客户确认" ? "订单已修改，需要重新发确认单" : rows.length && old.status === "已接单" ? "完成制单" : "修改订单", user.id, true, tx);
        return id;
      }),
    );
  } else {
    const parentId = int(formData, "parentId");
    orderId = await withLock("seq:SO", () =>
      db.$transaction(async (tx) => {
        const no = await nextNo("SO-", new Date(), tx);
        const o = await tx.order.create({
          data: {
            ...header, no, status: !rows.length ? "已接单" : kindIn === "退换货" ? "待退回" : "已制单", madeAt: rows.length ? new Date() : null,
            kind: kindIn, parentId,
            returnReason: str(formData, "returnReason"), returnHandling: str(formData, "returnHandling"), returnResponsible: str(formData, "returnResponsible"),
            items: { create: rows },
          },
        });
        await log(o.id, "登记接单", user.id, true, tx);
        if (rows.length) await log(o.id, "完成制单", user.id, true, tx);
        if (parentId) await log(parentId, `新建${o.kind}单 ${o.no}`, user.id, true, tx);
        if (o.kind === "退换货") await log(o.id, `退换货：${o.returnReason ?? ""}，${o.returnHandling ?? ""}，责任方 ${o.returnResponsible ?? ""}。等客户退回货物`, user.id, true, tx);
        return o.id;
      }),
    );
  }
  revalidatePath("/");
  redirect(`/orders/${orderId}`);
}

/**
 * 统一错误处理：操作不允许时，回到订单页并在页面顶部显示原因，
 * 而不是跳到系统错误页。
 */
async function guard(orderId: number, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "操作失败";
    redirect(`/orders/${orderId}?err=${encodeURIComponent(msg)}`);
  }
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/");
}

const voidOpenPurchases = async (orderId: number, reason: string, userId: number, tx: Tx = db) => {
  const ps = await tx.purchaseOrder.findMany({ where: { orderId, status: { not: "已作废" } }, include: { items: true, supplier: true } });
  const arrived = ps.filter((p) => p.items.some((i) => i.arrivedQty > 0));
  if (arrived.length) throw new Error(`采购单 ${arrived.map((p) => p.no).join("、")} 已有到货，不能作废。请改用补货 / 退换货处理`);
  for (const p of ps) {
    await tx.purchaseOrder.update({ where: { id: p.id }, data: { status: "已作废", note: [p.note, `作废原因：${reason}`].filter(Boolean).join("\n") } });
    await log(orderId, `采购单 ${p.no} 已作废（${reason}），请通知供应商 ${p.supplier.name}`, userId, true, tx);
  }
};

// ---------- 客户确认 ----------
export async function markConfirmSent(id: number) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    await withLock(`order:${id}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `order:${id}`);
        const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
        if (o.status !== "已制单" || !o.items.length) throw new Error("只有已制单的订单可以发确认单");
        const sentAt = new Date();
        const printable = await tx.order.findUniqueOrThrow({ where: { id }, select: confirmationFields });
        const latest = await tx.orderConfirmation.aggregate({ where: { orderId: id }, _max: { version: true } });
        await tx.orderConfirmation.create({ data: { orderId: id, sentAt, version: (latest._max.version ?? 0) + 1, snapshot: confirmationSnapshot(printable) } });
        await tx.order.update({ where: { id }, data: { status: "待客户确认", confirmSentAt: sentAt } });
        await log(id, "确认单已发给客户", user.id, true, tx);
      }),
    );
  });
}

export async function confirmOrder(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    const by = str(formData, "confirmedBy") ?? "客户";
    const note = str(formData, "confirmNote");
    await withLock(`order:${id}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `order:${id}`);
        const o = await tx.order.findUniqueOrThrow({ where: { id } });
        if (o.status !== "待客户确认") throw new Error("订单不是待客户确认状态");
        const confirmedAt = new Date();
        await tx.order.update({ where: { id }, data: { status: "已确认", confirmedAt, confirmedBy: by, confirmNote: note } });
        if (o.confirmSentAt) await tx.orderConfirmation.updateMany({
          where: { orderId: id, sentAt: o.confirmSentAt },
          data: { confirmedAt, confirmedBy: by, confirmNote: note, channel: "人工登记" },
        });
        await log(id, `客户已确认：${by}${note ? "（" + note + "）" : ""}`, user.id, true, tx);
      }),
    );
  });
}

export async function requestChange(id: number) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    await withLock(`order:${id}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `order:${id}`);
        const order = await tx.order.findUniqueOrThrow({ where: { id }, select: { status: true } });
        if (order.status !== "待客户确认") throw new Error("只有待客户确认的订单能退回修改");
        await tx.order.update({ where: { id }, data: { status: "已制单", confirmSentAt: null } });
        await log(id, "客户要求修改，退回制单", user.id, true, tx);
      }),
    );
  });
  redirect(`/orders/${id}/edit`);
}

/** 变更订单：客户确认后（还没发货）要改型号 / 数量 / 交期。作废未到货的采购单并释放库存预留，退回制单，需重新确认。 */
export async function changeOrder(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    const reason = str(formData, "reason");
    if (!reason) throw new Error("请填写变更原因");
    await withLock("stock", () =>
      withLock(`order:${id}`, () =>
        db.$transaction(async (tx) => {
          await lockKeys(tx, "stock", `order:${id}`);
          const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { shipments: true } });
          if (!["已确认", "已下采购", "库存备货"].includes(o.status)) throw new Error(`当前状态"${o.status}"不能变更`);
          if (o.shipments.length) throw new Error("已经发过货的订单不能变更，请用补货单或退换货单处理");
          await voidOpenPurchases(id, `订单变更：${reason}`, user.id, tx);
          await tx.stockReservation.deleteMany({ where: { orderId: id } });
          await tx.deliveryPlan.deleteMany({ where: { orderId: id } });
          await tx.order.update({ where: { id }, data: { status: "已制单", confirmSentAt: null, confirmedAt: null, confirmedBy: null, confirmNote: null } });
          await log(id, `订单变更：${reason}。已退回制单，改完后需重新发确认单`, user.id, true, tx);
          await recordAudit({ user, action: "order.change", entityType: "order", entityId: id, summary: `订单 ${o.no} 变更退回制单：${reason}` }, tx);
        }),
      ),
    );
  });
  redirect(`/orders/${id}/edit`);
}

// ---------- 采购 ----------
/** 下采购单：订单指定了供应商就全部向它采购，否则按产品所属供应商拆单。客户未确认时不允许。 */
export async function createPurchases(id: number) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    await withLock(`order:${id}`, () =>
      withLock("seq:PO", () =>
        db.$transaction(async (tx) => {
          await lockKeys(tx, `order:${id}`);
          const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
          if (o.status !== "已确认") throw new Error("客户确认后才能下采购单");
          const series = await tx.productSeries.findMany({ where: { id: { in: o.items.map((i) => i.seriesId ?? 0) } } });
          const groups = new Map<number, typeof o.items>();
          for (const it of o.items) {
            const sup = o.supplierId ?? series.find((s) => s.id === it.seriesId)?.supplierId;
            if (!sup) throw new Error(`型号 ${it.modelCode} 不在产品库里，请先“变更订单”选择供应商，再下采购单`);
            groups.set(sup, [...(groups.get(sup) ?? []), it]);
          }
          for (const [supplierId, its] of groups) {
            const aliases = await tx.productAlias.findMany({
              where: { partyType: "supplier", partyId: supplierId, specId: { in: its.flatMap(it => it.productSpecId ?? []) } },
              orderBy: { id: "asc" },
            });
            const no = await nextNo("PO-", new Date(), tx);
            await tx.purchaseOrder.create({
              data: {
                no, orderId: id, supplierId,
                items: { create: its.map((it) => ({ orderItemId: it.id, modelCode: it.modelCode, supplierAlias: aliases.find(a => a.specId === it.productSpecId)?.alias, spec: `${it.width ? `${it.thickness}×${it.width}mm` : `${it.thickness ?? ""}mm`} ${it.color ?? ""}`.trim(), qty: it.qty, unit: it.unit, unitCost: it.listPrice })) },
              },
            });
          }
          await tx.order.update({ where: { id }, data: { status: "已下采购" } });
          const noCost = o.items.filter((i) => !i.listPrice).map((i) => i.modelCode);
          await log(id, `已下采购单（${groups.size} 张）${noCost.length ? `。${noCost.join("、")} 没有价格表价，请在采购单上填写进价` : ""}`, user.id, true, tx);
        }),
      ),
    );
  });
}

/** 登记到货（经我方仓库）或供应商发货（直发），按数量 */
export async function recordArrival(purchaseId: number, formData: FormData) {
  const pInit = await db.purchaseOrder.findUniqueOrThrow({ where: { id: purchaseId }, select: { orderId: true } });
  await guard(pInit.orderId, async () => {
    const user = await requirePermission("inventory:write");
    await withLock("stock", () =>
      withLock(`order:${pInit.orderId}`, () =>
        db.$transaction(async (tx) => {
          await lockKeys(tx, "stock", `order:${pInit.orderId}`, `purchase:${purchaseId}`);
          const p0 = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: purchaseId }, include: { items: { include: { orderItem: true } }, order: true } });
          if (p0.status === "已作废") throw new Error("采购单已作废");
          const lines: string[] = [];
          const toWarehouse = p0.order.shipMode === "经我方仓库";
          const day = str(formData, "date") ?? dayKey(new Date());
          const wh = toWarehouse ? await defaultWarehouse(tx) : null;
          const voucherNo = toWarehouse ? await nextVoucher("IN", tx) : "";
          for (const it of p0.items) {
            const raw = String(formData.get(`arr_${it.id}`) || "").trim();
            if (!raw) continue;
            const q = Number(raw);
            if (!Number.isFinite(q) || q < 0) throw new Error(`${it.modelCode} 到货数量不能为负数`);
            if (q === 0) continue;
            if (it.arrivedQty + q > it.qty + 1e-9) throw new Error(`${it.modelCode} 到货 ${q}${it.unit} 超过未到数量 ${fmtNum(it.qty - it.arrivedQty)}${it.unit}`);
            const supplierLot = str(formData, `supplierLot_${it.id}`);
            if (supplierLot && supplierLot.length > 80) throw new Error("供方批号不能超过 80 个字");
            const receipt = await tx.purchaseReceipt.create({ data: { purchaseItemId: it.id, receivedOn: parseDay(day), qty: q, supplierLot, inspectionStatus: toWarehouse ? "待检" : "免检" } });
            await tx.purchaseItem.update({ where: { id: it.id }, data: { arrivedQty: it.arrivedQty + q } });
            lines.push(`${it.modelCode} ${q}${it.unit}`);
            // 经我方仓库：到仓自动入库，批次号用采购单号
            if (toWarehouse && wh) {
              const oi = it.orderItem;
              const base = toBase(q, it.unit, oi);
              await tx.stockMove.create({
                data: {
                  voucherNo, type: "采购入库", direction: "in", date: parseDay(day), warehouseId: wh.id, modelCode: it.modelCode.toUpperCase(), productName: oi?.productName ?? null,
                  thickness: oi?.thickness ?? null, width: oi?.width ?? null, color: oi?.color ?? null, unit: base.unit, qty: base.qty, batchNo: `${voucherNo}-${it.id}`, supplierLot, receiptId: receipt.id,
                  unitCost: it.unitCost, orderId: p0.orderId, orderNo: p0.order.no, purchaseItemId: it.id, supplierId: p0.supplierId, userId: user.id,
                },
              });
            }
          }
          if (!lines.length) throw new Error("请填写本次到货数量");
          const items = await tx.purchaseItem.findMany({ where: { purchaseId } });
          const all = items.every((i) => i.arrivedQty >= i.qty - 1e-9);
          await tx.purchaseOrder.update({ where: { id: purchaseId }, data: { status: all ? "已到货" : "部分到货", arrivedAt: parseDay(day) } });
          const what = toWarehouse ? "到仓" : "供应商发货";
          await log(p0.orderId, `采购单 ${p0.no} ${what}（${day}）：${lines.join("、")}${all ? "，已全部到齐" : ""}${toWarehouse ? `，已自动入库（${voucherNo}）` : ""}`, user.id, true, tx);
        }),
      ),
    );
  });
}

/** 检验结果登记后才允许该到货批次分配和发货。 */
export async function reviewPurchaseReceipt(orderId: number, receiptId: number, formData: FormData) {
  await guard(orderId, async () => {
    const user = await requirePermission("inventory:write");
    const status = str(formData, "inspectionStatus");
    const note = str(formData, "inspectionNote");
    if ((status !== "合格" && status !== "不合格") || !note || note.length > 500) throw new Error("请填写检验结果及依据（500 字以内）");
    await withLock("stock", () => db.$transaction(async tx => {
      await lockKeys(tx, "stock", `order:${orderId}`);
      const receipt = await tx.purchaseReceipt.findUniqueOrThrow({
        where: { id: receiptId }, include: { purchaseItem: { include: { purchase: true } } },
      });
      if (receipt.purchaseItem.purchase.orderId !== orderId || receipt.purchaseItem.purchase.status === "已作废") throw new Error("到货记录不可检验");
      if (receipt.inspectionStatus !== "待检" && !(receipt.inspectionStatus === "不合格" && status === "合格")) throw new Error("此批次已完成检验");
      await tx.purchaseReceipt.update({ where: { id: receiptId }, data: {
        inspectionStatus: status, inspectionNote: note, inspectedAt: new Date(), inspectorId: user.id,
      } });
      await log(orderId, `来料检验 · ${receipt.purchaseItem.modelCode} · 批号 ${receipt.supplierLot ?? receiptId} · ${receipt.inspectionStatus} → ${status} · ${note}`, user.id, true, tx);
    }));
    revalidatePath("/inventory");
  });
}

/** 修改采购单进价 / 备注（仅老板、财务） */
export async function updatePurchase(purchaseId: number, formData: FormData) {
  const user = await requirePermission("cost:write");
  const p = await db.purchaseOrder.findUniqueOrThrow({ where: { id: purchaseId }, include: { items: true } });
  const changes: string[] = [];
  await db.$transaction(async (tx) => {
    for (const it of p.items) {
      const v = str(formData, `cost_${it.id}`);
      const cost = v == null ? null : Number(v);
      if (cost != null && (!Number.isFinite(cost) || cost < 0)) throw new Error(`${it.modelCode} 进价不能为负数`);
      if (cost !== it.unitCost) {
        await tx.purchaseItem.update({ where: { id: it.id }, data: { unitCost: cost } });
        await tx.stockMove.updateMany({ where: { purchaseItemId: it.id, direction: "in" }, data: { unitCost: cost } }); // 已入库的成本同步更新
        changes.push(`${it.modelCode} ${it.unitCost ?? "—"} → ${cost ?? "—"}`);
      }
    }
    await tx.purchaseOrder.update({ where: { id: purchaseId }, data: { note: str(formData, "note") } });
    if (changes.length) {
      await log(p.orderId, `采购单 ${p.no} 修改进价：${changes.join("、")}`, user.id, true, tx);
      await recordAudit({ user, action: "purchase.updateCost", entityType: "purchase", entityId: purchaseId, summary: `采购单 ${p.no} 修改进价：${changes.join("、")}` }, tx);
    }
  });
  revalidatePath(`/purchases/${purchaseId}`);
  revalidatePath(`/orders/${p.orderId}`);
}

// ---------- 发货 ----------
async function recomputeShipStatus(orderId: number, tx: Tx = db) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, shipments: { include: { items: true } } } });
  if (!["已下采购", "库存备货", "部分发货", "全部发货"].includes(o.status)) return;
  const shipped = shippedByItem(o);
  const any = o.shipments.length > 0;
  const all = o.items.every((it) => (shipped.get(it.id) ?? 0) >= it.qty - 1e-9);
  const livePo = await tx.purchaseOrder.count({ where: { orderId, status: { not: "已作废" } } });
  const status = all && any ? "全部发货" : any ? "部分发货" : livePo ? "已下采购" : "库存备货";
  if (status !== o.status) await tx.order.update({ where: { id: orderId }, data: { status } });
}

export async function addShipment(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    const run = () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, "stock", `order:${id}`);
        const o = await tx.order.findUniqueOrThrow({
          where: { id },
          include: { items: true, shipments: { include: { items: true } }, deliveryPlans: { include: { items: true, shipment: true } }, purchases: { where: { status: { not: "已作废" } }, include: { items: { include: { receipts: true } } } } },
        });
        if (!["已下采购", "库存备货", "部分发货"].includes(o.status)) throw new Error("下采购单或库存备货后才能登记发货");
        const shipped = shippedByItem(o);
        const planId = int(formData, "planId");
        const plan = o.deliveryPlans.find(p => p.id === planId && !p.shipment);
        if (str(formData, "planId") && !plan) throw new Error("该交付计划不可用或已经发货");
        const items: { orderItemId: number; qty: number; supplierLot: string | null }[] = [];
        for (const it of o.items) {
          const raw = String(formData.get(`qty_${it.id}`) || "").trim();
          if (!raw) continue;
          const qty = Number(raw);
          if (!Number.isFinite(qty) || qty < 0) throw new Error(`${it.modelCode} 发货数量不能为负数`);
          if (qty > 0) items.push({ orderItemId: it.id, qty, supplierLot: o.shipMode === "供应商直发" ? str(formData, `directLot_${it.id}`) : null });
        }
        if (!items.length) throw new Error("请填写本批发货数量");
        for (const x of items) {
          const it = o.items.find((i) => i.id === x.orderItemId)!;
          const left = it.qty - (shipped.get(it.id) ?? 0);
          if (x.qty > left + 1e-9) throw new Error(`${it.modelCode} 本批 ${x.qty}${it.unit} 超过未发数量 ${fmtNum(left)}${it.unit}`);
          const reserved = o.deliveryPlans.filter(p => !p.shipment && p.id !== planId).flatMap(p => p.items).filter(i => i.orderItemId === it.id).reduce((sum, i) => sum + i.qty, 0);
          if (x.qty + reserved > left + 1e-9) throw new Error(`${it.modelCode} 已为其他交付计划安排数量，请先调整计划`);
          const receipts = o.shipMode === "供应商直发" ? o.purchases.flatMap(p => p.items).filter(i => i.orderItemId === it.id).flatMap(i => i.receipts) : [];
          if (!x.supplierLot && receipts.some(r => r.supplierLot)) throw new Error(`${it.modelCode} 请选本批直发对应的供方批号`);
          if (x.supplierLot) {
            const received = receipts.filter(r => r.supplierLot === x.supplierLot).reduce((sum, r) => sum + r.qty, 0);
            const consumed = o.shipments.flatMap(s => s.items).filter(i => i.orderItemId === it.id && i.supplierLot === x.supplierLot).reduce((sum, i) => sum + i.qty, 0);
            if (x.qty + consumed > received + 1e-9) throw new Error(`${it.modelCode} 该供方批号的登记数量不足`);
          }
        }
        const batchNo = Math.max(0, ...o.shipments.map((s) => s.batchNo)) + 1;
        const shipDate = parseDay(str(formData, "shipDate") ?? dayKey(new Date()));
        const sh = await tx.shipment.create({
          data: { orderId: id, planId, batchNo, shipDate, carrier: str(formData, "carrier"), trackingNo: str(formData, "trackingNo"), note: str(formData, "note"), items: { create: items } },
        });
        if (o.shipMode === "经我方仓库") {
          const voucherNo = await nextVoucher("OUT", tx);
          for (const x of items) {
            const it = o.items.find((i) => i.id === x.orderItemId)!;
            const base = toBase(x.qty, it.unit, it);
            await issueFifo({
              voucherNo, type: "销售出库", date: shipDate, modelCode: it.modelCode, productName: it.productName, thickness: it.thickness, width: it.width, color: it.color, unit: base.unit,
              orderId: id, orderNo: o.no, shipmentId: sh.id, customerId: o.customerId, note: `第 ${batchNo} 批发货`, userId: user.id,
            }, base.qty, tx);
            // 核销该明细对应的库存预留
            const resList = await tx.stockReservation.findMany({ where: { orderId: id, orderItemId: it.id }, orderBy: { id: "asc" } });
            let dec = base.qty;
            for (const r of resList) {
              if (dec <= 1e-9) break;
              if (r.qty <= dec + 1e-9) {
                await tx.stockReservation.delete({ where: { id: r.id } });
                dec -= r.qty;
              } else {
                await tx.stockReservation.update({ where: { id: r.id }, data: { qty: Math.round((r.qty - dec) * 1000) / 1000 } });
                dec = 0;
              }
            }
          }
        }
        await log(id, `第 ${batchNo} 批已发货${str(formData, "carrier") ? "（" + str(formData, "carrier") + " " + (str(formData, "trackingNo") ?? "") + "）" : ""}`, user.id, true, tx);
        await recomputeShipStatus(id, tx);
      });

    // 同一订单强串行（防止并发超发），同时串行库存避免跨单抢库
    await withLock("stock", () => withLock(`order:${id}`, run));
  });
}

export async function updateShipment(shipmentId: number, formData: FormData) {
  const s = await db.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
  await guard(s.orderId, async () => {
    const user = await requirePermission("order:write");
    await withLock(`order:${s.orderId}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `order:${s.orderId}`);
        await tx.shipment.update({
          where: { id: shipmentId },
          data: { shipDate: parseDay(str(formData, "shipDate") ?? dayKey(s.shipDate)), carrier: str(formData, "carrier"), trackingNo: str(formData, "trackingNo"), note: str(formData, "note") },
        });
        await log(s.orderId, `修改第 ${s.batchNo} 批物流信息`, user.id, true, tx);
      }),
    );
  });
}

export async function deleteShipment(shipmentId: number) {
  const sInit = await db.shipment.findUniqueOrThrow({ where: { id: shipmentId }, select: { orderId: true } });
  await guard(sInit.orderId, async () => {
    const user = await requirePermission("order:write");
    await withLock("stock", () =>
      withLock(`order:${sInit.orderId}`, () =>
        db.$transaction(async (tx) => {
          await lockKeys(tx, "stock", `order:${sInit.orderId}`);
          const s = await tx.shipment.findUniqueOrThrow({ where: { id: shipmentId }, include: { order: true, items: { include: { orderItem: true } } } });
          if (s.order.status === "已完成") throw new Error("订单已完成，不能删除发货批次");
          await tx.stockMove.deleteMany({ where: { shipmentId } });
          await tx.shipment.delete({ where: { id: shipmentId } });
          // 若属于“库存备货”模式（无有效采购单且经我方仓库），恢复已核销的预留
          const livePo = await tx.purchaseOrder.count({ where: { orderId: s.orderId, status: { not: "已作废" } } });
          if (s.order.shipMode === "经我方仓库" && livePo === 0) {
            for (const si of s.items) {
              const it = si.orderItem;
              const base = toBase(si.qty, it.unit, it);
              const existing = await tx.stockReservation.findFirst({ where: { orderId: s.orderId, orderItemId: it.id } });
              if (existing) {
                await tx.stockReservation.update({ where: { id: existing.id }, data: { qty: Math.round((existing.qty + base.qty) * 1000) / 1000 } });
              } else {
                await tx.stockReservation.create({
                  data: {
                    orderId: s.orderId, orderItemId: it.id, modelCode: it.modelCode.toUpperCase(),
                    thickness: it.thickness, width: it.width, color: it.color, unit: base.unit, qty: base.qty,
                  },
                });
              }
            }
          }
          await log(s.orderId, `删除第 ${s.batchNo} 批发货（${s.items.map((i) => `${i.orderItem.modelCode} ${fmtNum(i.qty)}${i.orderItem.unit}`).join("、")}）`, user.id, true, tx);
          await recordAudit({ user, action: "order.deleteShipment", entityType: "order", entityId: s.orderId, summary: `订单 ${s.order.no} 删除第 ${s.batchNo} 批发货` }, tx);
          await recomputeShipStatus(s.orderId, tx);
        }),
      ),
    );
  });
}

export async function toggleSigned(shipmentId: number, formData?: FormData) {
  const sInit = await db.shipment.findUniqueOrThrow({ where: { id: shipmentId }, select: { orderId: true } });
  await guard(sInit.orderId, async () => {
    const user = await requirePermission("order:write");
    await withLock(`order:${sInit.orderId}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `order:${sInit.orderId}`);
        const s = await tx.shipment.findUniqueOrThrow({ where: { id: shipmentId }, include: { order: true } });
        if (s.order.status === "已完成") throw new Error("订单已完成，不能改签收状态");
        const receiver = formData && str(formData, "signedBy");
        if (receiver && receiver.length > 80) throw new Error("签收人不能超过 80 个字");
        await tx.shipment.update({ where: { id: shipmentId }, data: { signed: !s.signed, signedAt: s.signed ? null : new Date(), signedBy: s.signed ? null : receiver || null } });
        await log(s.orderId, `第 ${s.batchNo} 批${s.signed ? "取消签收" : "已签收"}`, user.id, true, tx);
      }),
    );
  });
}

export async function completeOrder(id: number) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    await withLock(`order:${id}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `order:${id}`);
        const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { shipments: true } });
        if (o.status !== "全部发货") throw new Error("全部发货后才能完成");
        const unsigned = o.shipments.filter((s) => !s.signed);
        if (unsigned.length) throw new Error(`第 ${unsigned.map((s) => s.batchNo).join("、")} 批还没签收，确认工厂签收后再完成`);
        await tx.stockReservation.deleteMany({ where: { orderId: id } });
        await tx.order.update({ where: { id }, data: { status: "已完成" } });
        await log(id, "订单完成", user.id, true, tx);
      }),
    );
  });
}

/** 取消订单：没到货的采购单一起作废、释放库存预留；已发过货的不能取消 */
export async function cancelOrder(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    const reason = str(formData, "reason");
    if (!reason) throw new Error("请填写取消原因");
    await withLock("stock", () =>
      withLock(`order:${id}`, () =>
        db.$transaction(async (tx) => {
          await lockKeys(tx, "stock", `order:${id}`);
          const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { shipments: true } });
          if (["已完成", "已取消"].includes(o.status)) throw new Error(`订单已${o.status.replace("已", "")}`);
          if (o.shipments.length) throw new Error("已经发过货的订单不能取消，请用退换货单处理");
          await voidOpenPurchases(id, `订单取消：${reason}`, user.id, tx);
          await tx.stockReservation.deleteMany({ where: { orderId: id } });
          await tx.order.update({ where: { id }, data: { status: "已取消" } });
          await log(id, `订单已取消：${reason}`, user.id, true, tx);
          await recordAudit({ user, action: "order.cancel", entityType: "order", entityId: id, summary: `取消订单 ${o.no}：${reason}` }, tx);
        }),
      ),
    );
  });
}

// ---------- 退换货 ----------
/** 登记收到客户退回的货 */
export async function receiveReturn(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    await withLock("stock", () =>
      withLock(`order:${id}`, () =>
        db.$transaction(async (tx) => {
          await lockKeys(tx, "stock", `order:${id}`);
          const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
          if (o.kind !== "退换货" || !["待退回", "已收退货"].includes(o.status)) throw new Error("这张单不在等待退货状态");
          const lines: string[] = [];
          const receivedItems: { it: (typeof o.items)[number]; q: number }[] = [];
          for (const it of o.items) {
            const raw = String(formData.get(`ret_${it.id}`) || "").trim();
            if (!raw) continue;
            const q = Number(raw);
            if (!Number.isFinite(q) || q < 0) throw new Error(`${it.modelCode} 退货数量不能为负数`);
            if (q === 0) continue;
            if (it.receivedQty + q > it.qty + 1e-9) throw new Error(`${it.modelCode} 收到 ${q}${it.unit} 超过登记的退货数量 ${fmtNum(it.qty - it.receivedQty)}${it.unit}`);
            await tx.orderItem.update({ where: { id: it.id }, data: { receivedQty: it.receivedQty + q } });
            lines.push(`${it.modelCode} ${q}${it.unit}`);
            receivedItems.push({ it, q });
          }
          if (!lines.length) throw new Error("请填写收到的退货数量");
          const disposition = str(formData, "disposition") ?? "入我方仓库";
          const day = str(formData, "date") ?? dayKey(new Date());
          await tx.order.update({ where: { id }, data: { status: "已收退货", returnReceivedAt: parseDay(day), returnDisposition: disposition } });
          if (disposition === "入我方仓库") {
            const wh = await defaultWarehouse(tx);
            const voucherNo = await nextVoucher("IN", tx);
            for (const { it, q } of receivedItems) {
              const base = toBase(q, it.unit, it);
              await tx.stockMove.create({
                data: {
                  voucherNo, type: "退货入库", direction: "in", date: parseDay(day), warehouseId: wh.id, modelCode: it.modelCode.toUpperCase(), productName: it.productName,
                  thickness: it.thickness, width: it.width, color: it.color, unit: base.unit, qty: base.qty, batchNo: `RT-${o.no}`,
                  orderId: id, orderNo: o.no, customerId: o.customerId, note: `客户退回：${o.returnReason ?? ""}`, userId: user.id,
                },
              });
            }
          }
          await log(id, `收到退货（${day}）：${lines.join("、")}，处理：${disposition}${str(formData, "note") ? "，" + str(formData, "note") : ""}`, user.id, true, tx);
        }),
      ),
    );
  });
}

/** 结束退换货：退货要登记退款 / 冲账；补差价要登记金额（无需退货）；换货要先有换货发货单 */
export async function completeReturn(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    await withLock(`order:${id}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `order:${id}`);
        const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { children: true } });
        if (o.status !== "已收退货" && o.returnHandling !== "补差价") throw new Error("请先登记收到退货");
        const amountRaw = str(formData, "refundAmount");
        const note = str(formData, "refundNote");
        let parsedAmount: ReturnType<typeof cents> | null = null;
        if (o.returnHandling === "换货") {
          if (!o.children.some((c) => c.status !== "已取消")) throw new Error("换货需要先生成换货发货单");
        } else if (amountRaw == null) {
          throw new Error(o.returnHandling === "退货" ? "请填写退款 / 冲账金额（可填 0）" : "请填写补差金额");
        } else {
          if (!/^\d{1,13}(?:\.\d{1,8})?$/.test(amountRaw)) throw new Error("金额必须为非负数字");
          parsedAmount = cents(amountRaw);
          if (parsedAmount.gte("10000000000000")) throw new Error("金额超出允许范围");
        }
        await tx.order.update({ where: { id }, data: { status: "已完成", refundAmount: parsedAmount, refundNote: note } });
        await log(id, `退换货完成${parsedAmount != null ? `：${o.returnHandling === "退货" ? "退款 / 冲账" : "补差"} ${parsedAmount} 元` : ""}${note ? "（" + note + "）" : ""}`, user.id, true, tx);
      }),
    );
  });
}

export async function addFollowUp(id: number, formData: FormData) {
  const user = await requireUser();
  const content = str(formData, "content");
  if (content) await log(id, content, user.id, false);
  revalidatePath(`/orders/${id}`);
}

/** 用库存备货：经我方仓库的订单，未过期且未被其他订单预留的库存够时，锁定预留并不下采购单 */
export async function useStock(id: number) {
  await guard(id, async () => {
    const user = await requirePermission("order:write");
    await withLock("stock", () =>
      withLock(`order:${id}`, () =>
        db.$transaction(async (tx) => {
          await lockKeys(tx, "stock", `order:${id}`);
          const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
          if (o.status !== "已确认") throw new Error("客户确认后才能安排备货");
          const short: string[] = [];
          const pendingBySku = new Map<string, number>();
          const toReserve: { orderItemId: number; modelCode: string; thickness: number | null; width: number | null; color: string | null; unit: string; qty: number }[] = [];

          for (const it of o.items) {
            const need = toBase(it.qty, it.unit, it);
            const sku = { modelCode: it.modelCode.toUpperCase(), thickness: it.thickness, width: it.width, color: it.color, unit: need.unit };
            const key = skuKey(sku);
            const have = await availableQty(sku, undefined, tx, { excludeOrderId: id });
            const usedInThisOrder = pendingBySku.get(key) ?? 0;
            const remaining = Math.max(0, have - usedInThisOrder);
            if (remaining < need.qty - 1e-6) {
              short.push(`${it.modelCode} 需要 ${fmtNum(need.qty)}${need.unit}，可分配库存 ${fmtNum(remaining)}`);
            } else {
              pendingBySku.set(key, usedInThisOrder + need.qty);
              toReserve.push({ orderItemId: it.id, ...sku, qty: need.qty });
            }
          }
          if (short.length) throw new Error(`库存不够：${short.join("；")}。请下采购单`);

          await tx.stockReservation.deleteMany({ where: { orderId: id } });
          for (const r of toReserve) {
            await tx.stockReservation.create({ data: { orderId: id, ...r } });
          }
          await tx.order.update({ where: { id }, data: { status: "库存备货", shipMode: "经我方仓库" } });
          await log(id, "库存充足，已锁定库存预留，改为从我方仓库备货发货（不下采购单）", user.id, true, tx);
        }),
      ),
    );
  });
}
