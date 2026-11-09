"use server";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseDay, dayKey } from "@/lib/dates";
import { pad } from "@/lib/codes";
import { lookupListPrice, amountOf, toMeters, round } from "@/lib/pricing";
import { EDITABLE, shippedByItem, fmtNum } from "@/lib/orders";

async function nextNo(prefix: "SO-" | "PO-", d = new Date()) {
  const k = prefix + dayKey(d).slice(2).replace(/-/g, "");
  const n = prefix === "SO-" ? await db.order.count({ where: { no: { startsWith: k } } }) : await db.purchaseOrder.count({ where: { no: { startsWith: k } } });
  return `${k}-${pad(n + 1)}`;
}

async function log(orderId: number, content: string, userId?: number, isSystem = true) {
  await db.followUp.create({ data: { orderId, content, userId, isSystem } });
}

export type ItemInput = {
  seriesId: number | null;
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
  return v ? parseInt(v, 10) : null;
};

/** 新建 / 修改订单。没有明细时只登记接单。 */
export async function saveOrder(formData: FormData) {
  const user = await requireUser();
  const id = int(formData, "id");
  const customerId = int(formData, "customerId");
  const due = str(formData, "dueDate");
  if (!customerId || !due) throw new Error("请填写客户和交期");
  const items: ItemInput[] = JSON.parse(String(formData.get("items") || "[]")).filter((i: ItemInput) => i.modelCode && i.qty > 0);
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
  const kindIn = str(formData, "kind") ?? "普通";
  const rows = items.map((it, i) => {
    const s = series.find((x) => x.id === it.seriesId);
    // 补货 / 退换货沿用原订单型号，不做方案校验
    if (kindIn === "普通" && schemes.length && !schemes.some((x) => x.modelCode === it.modelCode) && !it.mismatchReason?.trim()) {
      throw new Error(`第 ${i + 1} 行型号 ${it.modelCode} 与该客户已确认方案不一致，请填写原因`);
    }
    const lp = s ? lookupListPrice(s, it.thickness, it.width, taxIncluded).price : null;
    const mk = s ? markups.find((m) => m.seriesId === s.id)?.markup ?? s.defaultMarkup : null;
    return {
      seriesId: s?.id ?? null, modelCode: it.modelCode.trim(), productName: s?.name ?? null,
      thickness: it.thickness, width: it.width, color: it.color || null, qty: it.qty, unit: it.unit,
      meters: toMeters(it.qty, it.unit, s?.metersPerRoll ?? null), listPrice: lp || null, markup: mk,
      suggestedPrice: lp && mk ? round(lp * mk) : null, price: it.price,
      amount: amountOf(it.qty, it.unit, it.price, s?.metersPerRoll ?? null),
      schemeId: it.schemeId ?? schemes.find((x) => x.modelCode === it.modelCode)?.id ?? null,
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
    const old = await db.order.findUniqueOrThrow({ where: { id } });
    if (!EDITABLE.includes(old.status)) throw new Error("客户已确认的订单不能直接改，请先点“变更订单”");
    const status = !rows.length ? "已接单" : old.kind === "退换货" ? "待退回" : "已制单";
    await db.$transaction([
      db.orderItem.deleteMany({ where: { orderId: id } }),
      db.order.update({
        where: { id },
        data: {
          ...header, status, madeAt: rows.length ? old.madeAt ?? new Date() : null, confirmSentAt: null, items: { create: rows },
          ...(old.kind === "退换货" ? { returnReason: str(formData, "returnReason"), returnHandling: str(formData, "returnHandling"), returnResponsible: str(formData, "returnResponsible") } : {}),
        },
      }),
    ]);
    orderId = id;
    await log(id, old.status === "待客户确认" ? "订单已修改，需要重新发确认单" : rows.length && old.status === "已接单" ? "完成制单" : "修改订单", user.id);
  } else {
    const parentId = int(formData, "parentId");
    const o = await db.order.create({
      data: {
        ...header, no: await nextNo("SO-"), status: !rows.length ? "已接单" : kindIn === "退换货" ? "待退回" : "已制单", madeAt: rows.length ? new Date() : null,
        kind: kindIn, parentId,
        returnReason: str(formData, "returnReason"), returnHandling: str(formData, "returnHandling"), returnResponsible: str(formData, "returnResponsible"),
        items: { create: rows },
      },
    });
    orderId = o.id;
    await log(o.id, "登记接单", user.id);
    if (rows.length) await log(o.id, "完成制单", user.id);
    if (parentId) await log(parentId, `新建${o.kind}单 ${o.no}`, user.id);
    if (o.kind === "退换货") await log(o.id, `退换货：${o.returnReason ?? ""}，${o.returnHandling ?? ""}，责任方 ${o.returnResponsible ?? ""}。等客户退回货物`, user.id);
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

const voidOpenPurchases = async (orderId: number, reason: string, userId: number) => {
  const ps = await db.purchaseOrder.findMany({ where: { orderId, status: { not: "已作废" } }, include: { items: true, supplier: true } });
  const arrived = ps.filter((p) => p.items.some((i) => i.arrivedQty > 0));
  if (arrived.length) throw new Error(`采购单 ${arrived.map((p) => p.no).join("、")} 已有到货，不能作废。请改用补货 / 退换货处理`);
  for (const p of ps) {
    await db.purchaseOrder.update({ where: { id: p.id }, data: { status: "已作废", note: [p.note, `作废原因：${reason}`].filter(Boolean).join("\n") } });
    await log(orderId, `采购单 ${p.no} 已作废（${reason}），请通知供应商 ${p.supplier.name}`, userId);
  }
};

// ---------- 客户确认 ----------
export async function markConfirmSent(id: number) {
  await guard(id, async () => {
    const user = await requireUser();
    const o = await db.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (o.status !== "已制单" || !o.items.length) throw new Error("只有已制单的订单可以发确认单");
    await db.order.update({ where: { id }, data: { status: "待客户确认", confirmSentAt: new Date() } });
    await log(id, "确认单已发给客户", user.id);
  });
}

export async function confirmOrder(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requireUser();
    const o = await db.order.findUniqueOrThrow({ where: { id } });
    if (o.status !== "待客户确认") throw new Error("订单不是待客户确认状态");
    const by = str(formData, "confirmedBy") ?? "客户";
    const note = str(formData, "confirmNote");
    await db.order.update({ where: { id }, data: { status: "已确认", confirmedAt: new Date(), confirmedBy: by, confirmNote: note } });
    await log(id, `客户已确认：${by}${note ? "（" + note + "）" : ""}`, user.id);
  });
}

export async function requestChange(id: number) {
  await guard(id, async () => {
    const user = await requireUser();
    await db.order.update({ where: { id }, data: { status: "已制单", confirmSentAt: null } });
    await log(id, "客户要求修改，退回制单", user.id);
  });
  redirect(`/orders/${id}/edit`);
}

/** 变更订单：客户确认后（还没发货）要改型号 / 数量 / 交期。作废未到货的采购单，退回制单，需重新确认。 */
export async function changeOrder(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requireUser();
    const reason = str(formData, "reason");
    if (!reason) throw new Error("请填写变更原因");
    const o = await db.order.findUniqueOrThrow({ where: { id }, include: { shipments: true } });
    if (!["已确认", "已下采购"].includes(o.status)) throw new Error(`当前状态"${o.status}"不能变更`);
    if (o.shipments.length) throw new Error("已经发过货的订单不能变更，请用补货单或退换货单处理");
    await voidOpenPurchases(id, `订单变更：${reason}`, user.id);
    await db.order.update({ where: { id }, data: { status: "已制单", confirmSentAt: null, confirmedAt: null, confirmedBy: null, confirmNote: null } });
    await log(id, `订单变更：${reason}。已退回制单，改完后需重新发确认单`, user.id);
  });
  redirect(`/orders/${id}/edit`);
}

// ---------- 采购 ----------
/** 下采购单：订单指定了供应商就全部向它采购，否则按产品所属供应商拆单。客户未确认时不允许。 */
export async function createPurchases(id: number) {
  await guard(id, async () => {
    const user = await requireUser();
    const o = await db.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (o.status !== "已确认") throw new Error("客户确认后才能下采购单");
    const series = await db.productSeries.findMany({ where: { id: { in: o.items.map((i) => i.seriesId ?? 0) } } });
    const groups = new Map<number, typeof o.items>();
    for (const it of o.items) {
      const sup = o.supplierId ?? series.find((s) => s.id === it.seriesId)?.supplierId;
      if (!sup) throw new Error(`型号 ${it.modelCode} 不在产品库里，请先“变更订单”选择供应商，再下采购单`);
      groups.set(sup, [...(groups.get(sup) ?? []), it]);
    }
    for (const [supplierId, its] of groups) {
      await db.purchaseOrder.create({
        data: {
          no: await nextNo("PO-"), orderId: id, supplierId,
          items: { create: its.map((it) => ({ orderItemId: it.id, modelCode: it.modelCode, spec: `${it.width ? `${it.thickness}×${it.width}mm` : `${it.thickness ?? ""}mm`} ${it.color ?? ""}`.trim(), qty: it.qty, unit: it.unit, unitCost: it.listPrice })) },
        },
      });
    }
    await db.order.update({ where: { id }, data: { status: "已下采购" } });
    const noCost = o.items.filter((i) => !i.listPrice).map((i) => i.modelCode);
    await log(id, `已下采购单（${groups.size} 张）${noCost.length ? `。${noCost.join("、")} 没有价格表价，请在采购单上填写进价` : ""}`, user.id);
  });
}

/** 登记到货（经我方仓库）或供应商发货（直发），按数量 */
export async function recordArrival(purchaseId: number, formData: FormData) {
  const p0 = await db.purchaseOrder.findUniqueOrThrow({ where: { id: purchaseId }, include: { items: true, order: true } });
  await guard(p0.orderId, async () => {
    const user = await requireUser();
    if (p0.status === "已作废") throw new Error("采购单已作废");
    const lines: string[] = [];
    for (const it of p0.items) {
      const q = parseFloat(String(formData.get(`arr_${it.id}`) || "0")) || 0;
      if (q <= 0) continue;
      if (it.arrivedQty + q > it.qty + 1e-9) throw new Error(`${it.modelCode} 到货 ${q}${it.unit} 超过未到数量 ${fmtNum(it.qty - it.arrivedQty)}${it.unit}`);
      await db.purchaseItem.update({ where: { id: it.id }, data: { arrivedQty: it.arrivedQty + q } });
      lines.push(`${it.modelCode} ${q}${it.unit}`);
    }
    if (!lines.length) throw new Error("请填写本次到货数量");
    const items = await db.purchaseItem.findMany({ where: { purchaseId } });
    const all = items.every((i) => i.arrivedQty >= i.qty - 1e-9);
    const day = str(formData, "date") ?? dayKey(new Date());
    await db.purchaseOrder.update({ where: { id: purchaseId }, data: { status: all ? "已到货" : "部分到货", arrivedAt: parseDay(day) } });
    const what = p0.order.shipMode === "经我方仓库" ? "到仓" : "供应商发货";
    await log(p0.orderId, `采购单 ${p0.no} ${what}（${day}）：${lines.join("、")}${all ? "，已全部到齐" : ""}`, user.id);
  });
}

/** 修改采购单进价 / 备注（仅老板、财务） */
export async function updatePurchase(purchaseId: number, formData: FormData) {
  const user = await requireUser();
  if (!user.canSeeCost) throw new Error("没有权限");
  const p = await db.purchaseOrder.findUniqueOrThrow({ where: { id: purchaseId }, include: { items: true } });
  const changes: string[] = [];
  for (const it of p.items) {
    const v = str(formData, `cost_${it.id}`);
    const cost = v == null ? null : Number(v);
    if (cost !== it.unitCost) {
      await db.purchaseItem.update({ where: { id: it.id }, data: { unitCost: cost } });
      changes.push(`${it.modelCode} ${it.unitCost ?? "—"} → ${cost ?? "—"}`);
    }
  }
  await db.purchaseOrder.update({ where: { id: purchaseId }, data: { note: str(formData, "note") } });
  if (changes.length) await log(p.orderId, `采购单 ${p.no} 修改进价：${changes.join("、")}`, user.id);
  revalidatePath(`/purchases/${purchaseId}`);
  revalidatePath(`/orders/${p.orderId}`);
}

// ---------- 发货 ----------
async function recomputeShipStatus(orderId: number) {
  const o = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, shipments: { include: { items: true } } } });
  if (!["已下采购", "部分发货", "全部发货"].includes(o.status)) return;
  const shipped = shippedByItem(o);
  const any = o.shipments.length > 0;
  const all = o.items.every((it) => (shipped.get(it.id) ?? 0) >= it.qty - 1e-9);
  const status = all && any ? "全部发货" : any ? "部分发货" : "已下采购";
  if (status !== o.status) await db.order.update({ where: { id: orderId }, data: { status } });
}

export async function addShipment(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requireUser();
    const o = await db.order.findUniqueOrThrow({
      where: { id },
      include: { items: true, shipments: { include: { items: true } }, purchases: { where: { status: { not: "已作废" } }, include: { items: true } } },
    });
    if (!["已下采购", "部分发货"].includes(o.status)) throw new Error("下采购单后才能登记发货");
    const shipped = shippedByItem(o);
    const items = o.items.map((it) => ({ orderItemId: it.id, qty: parseFloat(String(formData.get(`qty_${it.id}`) || "0")) || 0 })).filter((x) => x.qty > 0);
    if (!items.length) throw new Error("请填写本批发货数量");
    for (const x of items) {
      const it = o.items.find((i) => i.id === x.orderItemId)!;
      const left = it.qty - (shipped.get(it.id) ?? 0);
      if (x.qty > left + 1e-9) throw new Error(`${it.modelCode} 本批 ${x.qty}${it.unit} 超过未发数量 ${fmtNum(left)}${it.unit}`);
      // 经我方仓库：只能发已经到仓的数量
      if (o.shipMode === "经我方仓库") {
        const arrived = o.purchases.flatMap((p) => p.items).filter((pi) => pi.orderItemId === it.id).reduce((a, pi) => a + pi.arrivedQty, 0);
        const canShip = arrived - (shipped.get(it.id) ?? 0);
        if (x.qty > canShip + 1e-9) throw new Error(`${it.modelCode} 仓库里只有 ${fmtNum(canShip)}${it.unit} 可发（已到仓 ${fmtNum(arrived)}，已发 ${fmtNum(shipped.get(it.id) ?? 0)}）。请先在采购单登记到仓`);
      }
    }
    const batchNo = Math.max(0, ...o.shipments.map((s) => s.batchNo)) + 1;
    await db.shipment.create({
      data: {
        orderId: id, batchNo, shipDate: parseDay(str(formData, "shipDate") ?? dayKey(new Date())),
        carrier: str(formData, "carrier"), trackingNo: str(formData, "trackingNo"), note: str(formData, "note"), items: { create: items },
      },
    });
    await log(id, `第 ${batchNo} 批已发货${str(formData, "carrier") ? "（" + str(formData, "carrier") + " " + (str(formData, "trackingNo") ?? "") + "）" : ""}`, user.id);
    await recomputeShipStatus(id);
  });
}

export async function updateShipment(shipmentId: number, formData: FormData) {
  const s = await db.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
  await guard(s.orderId, async () => {
    const user = await requireUser();
    await db.shipment.update({
      where: { id: shipmentId },
      data: { shipDate: parseDay(str(formData, "shipDate") ?? dayKey(s.shipDate)), carrier: str(formData, "carrier"), trackingNo: str(formData, "trackingNo"), note: str(formData, "note") },
    });
    await log(s.orderId, `修改第 ${s.batchNo} 批物流信息`, user.id);
  });
}

export async function deleteShipment(shipmentId: number) {
  const s = await db.shipment.findUniqueOrThrow({ where: { id: shipmentId }, include: { order: true, items: { include: { orderItem: true } } } });
  await guard(s.orderId, async () => {
    const user = await requireUser();
    if (s.order.status === "已完成") throw new Error("订单已完成，不能删除发货批次");
    await db.shipment.delete({ where: { id: shipmentId } });
    await log(s.orderId, `删除第 ${s.batchNo} 批发货（${s.items.map((i) => `${i.orderItem.modelCode} ${fmtNum(i.qty)}${i.orderItem.unit}`).join("、")}）`, user.id);
    await recomputeShipStatus(s.orderId);
  });
}

export async function toggleSigned(shipmentId: number) {
  const s = await db.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
  await guard(s.orderId, async () => {
    const user = await requireUser();
    await db.shipment.update({ where: { id: shipmentId }, data: { signed: !s.signed } });
    await log(s.orderId, `第 ${s.batchNo} 批${s.signed ? "取消签收" : "已签收"}`, user.id);
  });
}

export async function completeOrder(id: number) {
  await guard(id, async () => {
    const user = await requireUser();
    const o = await db.order.findUniqueOrThrow({ where: { id }, include: { shipments: true } });
    if (o.status !== "全部发货") throw new Error("全部发货后才能完成");
    const unsigned = o.shipments.filter((s) => !s.signed);
    if (unsigned.length) throw new Error(`第 ${unsigned.map((s) => s.batchNo).join("、")} 批还没签收，确认工厂签收后再完成`);
    await db.order.update({ where: { id }, data: { status: "已完成" } });
    await log(id, "订单完成", user.id);
  });
}

/** 取消订单：没到货的采购单一起作废；已发过货的不能取消 */
export async function cancelOrder(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requireUser();
    const reason = str(formData, "reason");
    if (!reason) throw new Error("请填写取消原因");
    const o = await db.order.findUniqueOrThrow({ where: { id }, include: { shipments: true } });
    if (["已完成", "已取消"].includes(o.status)) throw new Error(`订单已${o.status.replace("已", "")}`);
    if (o.shipments.length) throw new Error("已经发过货的订单不能取消，请用退换货单处理");
    await voidOpenPurchases(id, `订单取消：${reason}`, user.id);
    await db.order.update({ where: { id }, data: { status: "已取消" } });
    await log(id, `订单已取消：${reason}`, user.id);
  });
}

// ---------- 退换货 ----------
/** 登记收到客户退回的货 */
export async function receiveReturn(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requireUser();
    const o = await db.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (o.kind !== "退换货" || !["待退回", "已收退货"].includes(o.status)) throw new Error("这张单不在等待退货状态");
    const lines: string[] = [];
    for (const it of o.items) {
      const q = parseFloat(String(formData.get(`ret_${it.id}`) || "0")) || 0;
      if (q <= 0) continue;
      if (it.receivedQty + q > it.qty + 1e-9) throw new Error(`${it.modelCode} 收到 ${q}${it.unit} 超过登记的退货数量 ${fmtNum(it.qty - it.receivedQty)}${it.unit}`);
      await db.orderItem.update({ where: { id: it.id }, data: { receivedQty: it.receivedQty + q } });
      lines.push(`${it.modelCode} ${q}${it.unit}`);
    }
    if (!lines.length) throw new Error("请填写收到的退货数量");
    const disposition = str(formData, "disposition") ?? "入我方仓库";
    const day = str(formData, "date") ?? dayKey(new Date());
    await db.order.update({ where: { id }, data: { status: "已收退货", returnReceivedAt: parseDay(day), returnDisposition: disposition } });
    await log(id, `收到退货（${day}）：${lines.join("、")}，处理：${disposition}${str(formData, "note") ? "，" + str(formData, "note") : ""}`, user.id);
  });
}

/** 结束退换货：退货要登记退款 / 冲账；补差价要登记金额；换货要先有换货发货单 */
export async function completeReturn(id: number, formData: FormData) {
  await guard(id, async () => {
    const user = await requireUser();
    const o = await db.order.findUniqueOrThrow({ where: { id }, include: { children: true } });
    if (o.status !== "已收退货" && o.returnHandling !== "补差价") throw new Error("请先登记收到退货");
    const amount = str(formData, "refundAmount");
    const note = str(formData, "refundNote");
    if (o.returnHandling === "换货") {
      if (!o.children.some((c) => c.status !== "已取消")) throw new Error("换货需要先生成换货发货单");
    } else if (amount == null) {
      throw new Error(o.returnHandling === "退货" ? "请填写退款 / 冲账金额（可填 0）" : "请填写补差金额");
    }
    await db.order.update({ where: { id }, data: { status: "已完成", refundAmount: amount == null ? null : Number(amount), refundNote: note } });
    await log(id, `退换货完成${amount != null ? `：${o.returnHandling === "退货" ? "退款 / 冲账" : "补差"} ${amount} 元` : ""}${note ? "（" + note + "）" : ""}`, user.id);
  });
}

export async function addFollowUp(id: number, formData: FormData) {
  const user = await requireUser();
  const content = str(formData, "content");
  if (content) await log(id, content, user.id, false);
  revalidatePath(`/orders/${id}`);
}
