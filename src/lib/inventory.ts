import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { dayDiff, dayKey, parseDay } from "./dates";
import { nextCode, parseTailSeq } from "./seq";

type Tx = Prisma.TransactionClient | typeof db;

export const IN_TYPES = ["期初入库", "采购入库", "退货入库", "其他入库"];
export const OUT_TYPES = ["退供应商", "报废", "样品领用", "其他出库"];
// 系统自动产生的类型（不在手工表单里出现）：销售出库、盘盈、盘亏、调拨入、调拨出
export const EXPIRY_WARN_DAYS = 30;

export type Sku = { modelCode: string; thickness: number | null; width: number | null; color: string | null; unit: string };
export const skuKey = (s: Sku) => `${s.modelCode.toUpperCase()}|${s.thickness ?? ""}|${s.width ?? ""}|${(s.color ?? "").trim()}|${s.unit}`;
export const skuLabel = (s: Sku) => `${s.modelCode} ${s.width ? `${s.thickness ?? ""}×${s.width}mm` : s.thickness ? `${s.thickness}mm` : ""} ${s.color ?? ""}`.replace(/\s+/g, " ").trim();

/** 批次是否已过保质期（按上海时区自然日判断，过期当天仍可用，次日起视为已过期） */
export function isExpired(expiryDate: Date | null | undefined, now = new Date()): boolean {
  return !!expiryDate && dayDiff(expiryDate, now) < 0;
}

/** 订单 / 采购的数量 → 库存基本单位（盘换算成米） */
export function toBase(qty: number, unit: string, item?: { qty: number; meters: number | null } | null) {
  if (unit === "盘") {
    const factor = item?.meters && item.qty ? item.meters / item.qty : 100;
    return { qty: Math.round(qty * factor * 1000) / 1000, unit: "米" };
  }
  return { qty, unit: unit === "平方米" ? "平方米" : "米" };
}

export async function defaultWarehouse(tx: Tx = db) {
  const w = await tx.warehouse.findFirst({ where: { isDefault: true, active: true } });
  return w ?? (await tx.warehouse.create({ data: { name: "主仓库", isDefault: true } }));
}

export async function nextVoucher(prefix: "IN" | "OUT" | "ADJ" | "TR", tx: Tx = db) {
  const k = `${prefix}-${dayKey(new Date()).slice(2).replace(/-/g, "")}-`;
  return nextCode(
    k,
    3,
    async (t) => {
      const last = await t.stockMove.findFirst({ where: { voucherNo: { startsWith: k } }, orderBy: { voucherNo: "desc" } });
      return parseTailSeq(last?.voucherNo, k);
    },
    tx,
  );
}

export type Lot = Sku & {
  warehouseId: number;
  batchNo: string;
  supplierLot: string | null;
  receiptId: number | null;
  inspectionStatus: string;
  supplierId: number | null;
  qty: number;
  expiryDate: Date | null;
  firstIn: Date | null;
  lastIn: Date | null;
  avgCost: number | null; // 加权平均入库成本
  productName: string | null;
};

/** 库存现量：按 仓库 + 规格 + 批次 汇总流水 */
export const isHeldLot = (lot: Pick<Lot, "inspectionStatus">) => ["待检", "不合格"].includes(lot.inspectionStatus);

export async function stockLots(where: Prisma.StockMoveWhereInput = {}, tx: Tx = db): Promise<Lot[]> {
  const moves = await tx.stockMove.findMany({ where, include: { receipt: { select: { inspectionStatus: true } } }, orderBy: [{ date: "asc" }, { id: "asc" }] });
  const map = new Map<string, Lot & { costQty: number; costSum: number }>();
  for (const m of moves) {
    const k = `${m.warehouseId}#${skuKey(m)}#${m.batchNo}`;
    let l = map.get(k);
    if (!l) {
      l = { modelCode: m.modelCode, thickness: m.thickness, width: m.width, color: m.color, unit: m.unit, warehouseId: m.warehouseId, batchNo: m.batchNo, supplierLot: m.supplierLot, receiptId: m.receiptId, inspectionStatus: m.receipt?.inspectionStatus ?? "免检", supplierId: m.supplierId, qty: 0, expiryDate: null, firstIn: null, lastIn: null, avgCost: null, productName: m.productName, costQty: 0, costSum: 0 };
      map.set(k, l);
    }
    if (m.direction === "in") {
      l.qty += m.qty;
      if (!l.firstIn) l.firstIn = m.date;
      l.lastIn = m.date;
      if (m.expiryDate) l.expiryDate = m.expiryDate;
      if (m.unitCost != null) { l.costQty += m.qty; l.costSum += m.qty * Number(m.unitCost); }
    } else l.qty -= m.qty;
    l.productName = l.productName ?? m.productName;
  }
  return [...map.values()]
    .map(({ costQty, costSum, ...l }) => ({ ...l, qty: Math.round(l.qty * 1000) / 1000, avgCost: costQty ? Math.round((costSum / costQty) * 10000) / 10000 : null }))
    .filter((l) => Math.abs(l.qty) > 1e-6);
}

/** 某个规格当前被订单预留的数量（可排除本订单） */
export async function reservedQty(sku: Sku, excludeOrderId?: number, tx: Tx = db) {
  const target = skuKey(sku);
  const rows = await tx.stockReservation.findMany({
    where: {
      modelCode: sku.modelCode.toUpperCase(),
      unit: sku.unit,
      qty: { gt: 0 },
      ...(excludeOrderId ? { orderId: { not: excludeOrderId } } : {}),
    },
  });
  return Math.round(rows.filter((r) => skuKey(r) === target).reduce((a, r) => a + r.qty, 0) * 1000) / 1000;
}

/** 某个规格的可分配 / 可用库存（默认排除已过期批次，并扣除其他订单已预留数量） */
export async function availableQty(
  sku: Sku,
  warehouseId?: number,
  tx: Tx = db,
  opts?: { excludeOrderId?: number; includeExpired?: boolean; now?: Date },
) {
  const now = opts?.now ?? new Date();
  const lots = await stockLots({ modelCode: sku.modelCode.toUpperCase(), thickness: sku.thickness, width: sku.width, color: sku.color, unit: sku.unit, ...(warehouseId ? { warehouseId } : {}) }, tx);
  const usable = lots
    .filter((l) => l.qty > 1e-9 && !isHeldLot(l) && (opts?.includeExpired || !isExpired(l.expiryDate, now)))
    .reduce((a, l) => a + l.qty, 0);
  const reserved = warehouseId ? 0 : await reservedQty(sku, opts?.excludeOrderId, tx);
  return Math.max(0, Math.round((usable - reserved) * 1000) / 1000);
}

type MoveBase = Omit<Prisma.StockMoveUncheckedCreateInput, "direction" | "qty" | "batchNo" | "warehouseId"> & { warehouseId?: number };

/**
 * 按先进先出（FEFO）出库：自动排除已过期批次，优先出快到期 / 先入库的合格批次；
 * 同时校验不能侵占其他订单的库存预留，库存不够时报错（不允许负库存）。
 */
export async function issueFifo(base: MoveBase, qty: number, tx: Tx = db, opts?: { allowExpired?: boolean; now?: Date }) {
  const now = opts?.now ?? new Date();
  const allLots = (await stockLots({ modelCode: base.modelCode.toUpperCase(), thickness: base.thickness ?? null, width: base.width ?? null, color: base.color ?? null, unit: base.unit, ...(base.warehouseId ? { warehouseId: base.warehouseId } : {}) }, tx))
    .filter((l) => l.qty > 1e-9);
  const expiredTotal = allLots.filter((l) => isExpired(l.expiryDate, now)).reduce((a, l) => a + l.qty, 0);
  const lots = allLots
    .filter((l) => !isHeldLot(l) && (opts?.allowExpired || !isExpired(l.expiryDate, now)))
    .sort((a, b) => (a.expiryDate?.getTime() ?? Infinity) - (b.expiryDate?.getTime() ?? Infinity) || (a.firstIn?.getTime() ?? 0) - (b.firstIn?.getTime() ?? 0));
  const total = lots.reduce((a, l) => a + l.qty, 0);
  const reserved = base.warehouseId ? 0 : await reservedQty(base as Sku, base.orderId ?? undefined, tx);
  const usable = Math.max(0, total - reserved);
  if (qty > usable + 1e-6) {
    const hints: string[] = [];
    const held = allLots.filter(isHeldLot).reduce((a, l) => a + l.qty, 0);
    if (held > 1e-6) hints.push(`另有 ${Math.round(held * 100) / 100}${base.unit} 待检或不合格`);
    if (expiredTotal > 1e-6) hints.push(`另有 ${Math.round(expiredTotal * 100) / 100}${base.unit} 已过期被禁止自动出库`);
    if (reserved > 1e-6) hints.push(`已有 ${Math.round(reserved * 100) / 100}${base.unit} 被其他订单预留`);
    throw new Error(`${skuLabel(base as Sku)} 可用库存只有 ${Math.round(usable * 100) / 100}${base.unit}，不够出 ${qty}${base.unit}${hints.length ? `（${hints.join("；")}）` : ""}`);
  }
  let left = qty;
  for (const l of lots) {
    if (left <= 1e-9) break;
    const take = Math.min(left, l.qty);
    await tx.stockMove.create({ data: { ...base, modelCode: base.modelCode.toUpperCase(), warehouseId: l.warehouseId, direction: "out", qty: Math.round(take * 1000) / 1000, batchNo: l.batchNo, receiptId: l.receiptId, supplierLot: l.supplierLot, supplierId: l.supplierId, unitCost: l.avgCost, expiryDate: l.expiryDate } });
    left -= take;
  }
}

/** 流水筛选（流水页和导出共用） */
export function movesWhere(sp: { q?: string; type?: string; from?: string; to?: string; dir?: string }): Prisma.StockMoveWhereInput {
  const q = sp.q?.trim();
  return {
    ...(sp.type ? { type: sp.type } : {}),
    ...(sp.dir === "in" || sp.dir === "out" ? { direction: sp.dir } : {}),
    ...(sp.from || sp.to ? { date: { ...(sp.from ? { gte: parseDay(sp.from) } : {}), ...(sp.to ? { lte: new Date(parseDay(sp.to).getTime() + 86400000 - 1) } : {}) } } : {}),
    ...(q ? { OR: [{ modelCode: { contains: q.toUpperCase() } }, { batchNo: { contains: q.toUpperCase() } }, { supplierLot: { contains: q, mode: "insensitive" } }, { voucherNo: { contains: q.toUpperCase() } }, { orderNo: { contains: q.toUpperCase() } }, { note: { contains: q } }] } : {}),
  };
}


/**
 * 补录：根据已有的订单数据生成库存流水（经我方仓库的到仓、发货，退回入仓的退货）。
 * 已经有流水的不会重复生成。用于库存模块上线前的老数据，以及示例数据。
 */
export async function backfillFromOrders(log: (s: string) => void = () => {}) {
  const wh = await defaultWarehouse();
  let created = 0;
  const orders = await db.order.findMany({
    where: { OR: [{ shipMode: "经我方仓库" }, { kind: "退换货", returnDisposition: "入我方仓库" }] },
    include: { items: true, purchases: { where: { status: { not: "已作废" } }, include: { items: { include: { orderItem: true } } } }, shipments: { include: { items: true }, orderBy: { shipDate: "asc" } } },
    orderBy: { receivedAt: "asc" },
  });
  // 先入后出
  for (const o of orders) {
    if (o.kind === "退换货") {
      if (await db.stockMove.count({ where: { orderId: o.id, type: "退货入库" } })) continue;
      const voucherNo = await nextVoucher("IN");
      for (const it of o.items.filter((x) => x.receivedQty > 0)) {
        const b = toBase(it.receivedQty, it.unit, it);
        await db.stockMove.create({ data: { voucherNo, type: "退货入库", direction: "in", date: o.returnReceivedAt ?? o.createdAt, warehouseId: wh.id, modelCode: it.modelCode, productName: it.productName, thickness: it.thickness, width: it.width, color: it.color, unit: b.unit, qty: b.qty, batchNo: `RT-${o.no}`, orderId: o.id, orderNo: o.no, customerId: o.customerId, note: "补录" } });
        created++;
      }
      continue;
    }
    for (const p of o.purchases) {
      for (const pi of p.items) {
        if (pi.arrivedQty <= 0 || (await db.stockMove.count({ where: { purchaseItemId: pi.id } }))) continue;
        const b = toBase(pi.arrivedQty, pi.unit, pi.orderItem);
        await db.stockMove.create({ data: { voucherNo: await nextVoucher("IN"), type: "采购入库", direction: "in", date: p.arrivedAt ?? p.createdAt, warehouseId: wh.id, modelCode: pi.modelCode, productName: pi.orderItem?.productName ?? null, thickness: pi.orderItem?.thickness ?? null, width: pi.orderItem?.width ?? null, color: pi.orderItem?.color ?? null, unit: b.unit, qty: b.qty, batchNo: p.no, unitCost: pi.unitCost, orderId: o.id, orderNo: o.no, purchaseItemId: pi.id, supplierId: p.supplierId, note: "补录" } });
        created++;
      }
    }
  }
  for (const o of orders.filter((x) => x.kind !== "退换货")) {
    for (const s of o.shipments) {
      if (await db.stockMove.count({ where: { shipmentId: s.id } })) continue;
      const voucherNo = await nextVoucher("OUT");
      for (const si of s.items) {
        const it = o.items.find((x) => x.id === si.orderItemId)!;
        const b = toBase(si.qty, it.unit, it);
        try {
          await issueFifo({ voucherNo, type: "销售出库", date: s.shipDate, modelCode: it.modelCode, productName: it.productName, thickness: it.thickness, width: it.width, color: it.color, unit: b.unit, orderId: o.id, orderNo: o.no, shipmentId: s.id, customerId: o.customerId, note: `第 ${s.batchNo} 批发货（补录）` }, b.qty, db, { allowExpired: true });
          created++;
        } catch (e) {
          log(`跳过 ${o.no} 第 ${s.batchNo} 批：${e instanceof Error ? e.message : e}`);
        }
      }
    }
  }
  return created;
}
