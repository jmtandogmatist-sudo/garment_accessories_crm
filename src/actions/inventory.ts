"use server";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { dayKey, parseDay } from "@/lib/dates";
import { IN_TYPES, OUT_TYPES, defaultWarehouse, nextVoucher, isHeldLot, stockLots, skuLabel } from "@/lib/inventory";
import { withLock } from "@/lib/mutex";
import { recordAudit } from "@/lib/audit";
import { lockKeys } from "@/lib/dbLock";

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  if (v == null) return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

async function guard(back: string, fn: () => Promise<string | void>) {
  let msg: string | void;
  try {
    msg = await fn();
  } catch (e) {
    unstable_rethrow(e);
    redirect(`${back}${back.includes("?") ? "&" : "?"}err=${encodeURIComponent(e instanceof Error ? e.message : "操作失败")}`);
  }
  revalidatePath("/inventory");
  if (msg) redirect(`${back.split("?")[0]}?msg=${encodeURIComponent(msg)}`);
}

/** 不允许出现负库存：每次改动后检查一遍 */
async function assertNoNegative(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) {
  const neg = (await stockLots({}, tx)).filter((l) => l.qty < -1e-6);
  if (neg.length) throw new Error(`这样操作后 ${skuLabel(neg[0])}（批次 ${neg[0].batchNo || "—"}）库存会变成负数，已取消`);
}

/** 手工入库：期初、无订单的采购、客户退回、其他 */
export async function stockIn(f: FormData) {
  await guard("/inventory/in", async () => {
    const u = await requirePermission("inventory:write");
    const type = s(f, "type") ?? "其他入库";
    if (!IN_TYPES.includes(type)) throw new Error("入库类型不对");
    const modelCode = s(f, "modelCode")?.toUpperCase();
    const qty = n(f, "qty");
    if (!modelCode || !qty || qty <= 0) throw new Error("请填写型号和数量");
    const unit = s(f, "unit") === "平方米" ? "平方米" : "米";
    const perRoll = n(f, "perRoll");
    const baseQty = s(f, "qtyUnit") === "盘" ? qty * (perRoll || 100) : qty;
    const unitCost = u.canSeeCost ? n(f, "unitCost") : null;
    if (unitCost != null && unitCost < 0) throw new Error("入库成本不能为负数");
    const voucherNo = await nextVoucher("IN");
    const wh = n(f, "warehouseId") ?? (await defaultWarehouse()).id;
    await db.stockMove.create({
      data: {
        voucherNo, type, direction: "in", date: parseDay(s(f, "date") ?? dayKey(new Date())), warehouseId: wh,
        modelCode, productName: s(f, "productName"), thickness: n(f, "thickness"), width: unit === "平方米" ? null : n(f, "width"), color: s(f, "color"), unit,
        qty: Math.round(baseQty * 1000) / 1000, batchNo: s(f, "batchNo") ?? voucherNo, expiryDate: s(f, "expiryDate") ? parseDay(s(f, "expiryDate")!) : null,
        unitCost, supplierId: n(f, "supplierId"), customerId: n(f, "customerId"), note: s(f, "note"), userId: u.id,
      },
    });
    return `已入库：${voucherNo}，${modelCode} ${Math.round(baseQty * 100) / 100}${unit}`;
  });
}

/** 手工出库：从指定批次出（退供应商、报废、样品领用、其他） */
export async function stockOut(f: FormData) {
  await guard("/inventory/out", async () => {
    const u = await requirePermission("inventory:write");
    const type = s(f, "type") ?? "其他出库";
    if (!OUT_TYPES.includes(type)) throw new Error("出库类型不对");
    const lotKey = s(f, "lot");
    const qty = n(f, "qty");
    if (!lotKey || !qty || qty <= 0) throw new Error("请选择库存批次并填写数量");
    const [wid, modelCode, th, w, color, unit, batchNo] = JSON.parse(lotKey) as [number, string, number | null, number | null, string | null, string, string];
    const voucherNo = await withLock("stock", () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, "stock");
        const vNo = await nextVoucher("OUT", tx);
        const lot = (await stockLots({ warehouseId: wid, modelCode, thickness: th, width: w, color, unit, batchNo }, tx))[0];
        if (!lot || lot.qty < qty - 1e-6) throw new Error(`这个批次只有 ${lot?.qty ?? 0}${unit}，不够出 ${qty}${unit}`);
        if (isHeldLot(lot) && !["退供应商", "报废"].includes(type)) throw new Error("待检或不合格批次只能退供应商或报废");
        await tx.stockMove.create({
          data: {
            voucherNo: vNo, type, direction: "out", date: parseDay(s(f, "date") ?? dayKey(new Date())), warehouseId: wid, modelCode, productName: lot.productName,
            thickness: th, width: w, color, unit, qty, batchNo, expiryDate: lot.expiryDate, unitCost: lot.avgCost, receiptId: lot.receiptId, supplierLot: lot.supplierLot, supplierId: lot.supplierId ?? n(f, "supplierId"), note: s(f, "note"), userId: u.id,
          },
        });
        return vNo;
      }),
    );
    return `已出库：${voucherNo}，${modelCode} ${qty}${unit}（${type}）`;
  });
}

/** 盘点：按实盘数生成盘盈 / 盘亏 */
export async function stockCount(f: FormData) {
  await guard("/inventory/count", async () => {
    const u = await requirePermission("inventory:write");
    const wid = n(f, "warehouseId");
    const date = parseDay(s(f, "date") ?? dayKey(new Date()));
    const { voucherNo, changed } = await withLock("stock", () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, "stock");
        const lots = await stockLots(wid ? { warehouseId: wid } : {}, tx);
        const vNo = await nextVoucher("ADJ", tx);
        let cnt = 0;
        for (const [i, l] of lots.entries()) {
          const actual = n(f, `actual_${i}`);
          if (actual == null || s(f, `key_${i}`) !== JSON.stringify([l.warehouseId, l.modelCode, l.thickness, l.width, l.color, l.unit, l.batchNo])) continue;
          if (actual < 0) throw new Error("实盘数不能是负数");
          const diff = Math.round((actual - l.qty) * 1000) / 1000;
          if (Math.abs(diff) < 1e-6) continue;
          await tx.stockMove.create({
            data: {
              voucherNo: vNo, type: diff > 0 ? "盘盈" : "盘亏", direction: diff > 0 ? "in" : "out", date, warehouseId: l.warehouseId, modelCode: l.modelCode, productName: l.productName,
              thickness: l.thickness, width: l.width, color: l.color, unit: l.unit, qty: Math.abs(diff), batchNo: l.batchNo, receiptId: l.receiptId, supplierLot: l.supplierLot, supplierId: l.supplierId, expiryDate: l.expiryDate, unitCost: l.avgCost,
              note: s(f, "note") ?? `盘点：账面 ${l.qty}，实盘 ${actual}`, userId: u.id,
            },
          });
          cnt++;
        }
        if (cnt > 0) await recordAudit({ user: u, action: "stock.count", entityType: "stock", summary: `库存盘点 ${vNo}，调整 ${cnt} 个批次` }, tx);
        return { voucherNo: vNo, changed: cnt };
      }),
    );
    return changed ? `盘点完成：${voucherNo}，调整 ${changed} 个批次` : "盘点完成：账实一致，没有调整";
  });
}

/** 调拨：从一个仓库移到另一个仓库 */
export async function stockTransfer(f: FormData) {
  await guard("/inventory/out?tab=transfer", async () => {
    const u = await requirePermission("inventory:write");
    const lotKey = s(f, "lot");
    const qty = n(f, "qty");
    const to = n(f, "toWarehouseId");
    if (!lotKey || !qty || qty <= 0 || !to) throw new Error("请选择批次、数量和调入仓库");
    const [wid, modelCode, th, w, color, unit, batchNo] = JSON.parse(lotKey) as [number, string, number | null, number | null, string | null, string, string];
    if (wid === to) throw new Error("调出和调入是同一个仓库");
    const voucherNo = await withLock("stock", () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, "stock");
        const vNo = await nextVoucher("TR", tx);
        const lot = (await stockLots({ warehouseId: wid, modelCode, thickness: th, width: w, color, unit, batchNo }, tx))[0];
        if (!lot || lot.qty < qty - 1e-6) throw new Error(`这个批次只有 ${lot?.qty ?? 0}${unit}`);
        const base = { voucherNo: vNo, date: new Date(), modelCode, productName: lot.productName, thickness: th, width: w, color, unit, qty, batchNo, receiptId: lot.receiptId, supplierLot: lot.supplierLot, supplierId: lot.supplierId, expiryDate: lot.expiryDate, unitCost: lot.avgCost, note: s(f, "note"), userId: u.id };
        await tx.stockMove.create({ data: { ...base, type: "调拨出", direction: "out", warehouseId: wid } });
        await tx.stockMove.create({ data: { ...base, type: "调拨入", direction: "in", warehouseId: to } });
        return vNo;
      }),
    );
    return `已调拨：${voucherNo}`;
  });
}

/** 撤销手工单据（系统自动产生的到仓入库、发货出库要在订单里改） */
export async function voidVoucher(voucherNo: string) {
  await guard("/inventory/moves", async () => {
    const u = await requirePermission("inventory:write");
    await withLock("stock", () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, "stock");
        const moves = await tx.stockMove.findMany({ where: { voucherNo } });
        if (!moves.length) throw new Error("单据不存在");
        if (moves.some((m) => m.orderId || m.shipmentId || m.purchaseItemId)) throw new Error("这张单据是订单自动产生的，请到订单里修改（如删除发货批次）");
        await tx.stockMove.deleteMany({ where: { voucherNo } });
        await assertNoNegative(tx);
        await recordAudit({ user: u, action: "stock.void", entityType: "stock", summary: `撤销手工出入库单据 ${voucherNo}（${moves.length} 行）` }, tx);
      }),
    );
    return `已撤销单据 ${voucherNo}`;
  });
}

export async function setSafetyStock(f: FormData) {
  await guard("/inventory", async () => {
    await requirePermission("inventory:write");
    const modelCode = s(f, "modelCode");
    if (!modelCode) throw new Error("缺少型号");
    const key = { modelCode, thickness: n(f, "thickness") ?? 0, width: n(f, "width") ?? 0, color: s(f, "color") ?? "", unit: s(f, "unit") ?? "米" };
    const minQty = n(f, "minQty");
    if (!minQty) await db.safetyStock.deleteMany({ where: key });
    else await db.safetyStock.upsert({ where: { modelCode_thickness_width_color_unit: key }, create: { ...key, minQty }, update: { minQty } });
  });
}

export async function saveWarehouse(id: number | null, f: FormData) {
  await guard("/inventory/warehouses", async () => {
    await requirePermission("inventory:write");
    const name = s(f, "name");
    if (!name) throw new Error("请填写仓库名称");
    const data = { name, address: s(f, "address"), active: f.get("active") !== "0" };
    if (id) await db.warehouse.update({ where: { id }, data });
    else await db.warehouse.create({ data });
    if (f.get("isDefault") === "1") {
      const w = await db.warehouse.findUniqueOrThrow({ where: { name } });
      await db.warehouse.updateMany({ data: { isDefault: false } });
      await db.warehouse.update({ where: { id: w.id }, data: { isDefault: true } });
    }
  });
}
