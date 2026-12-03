import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { spec } from "./orders";
import { batchAmount, cents, decimal, sumMoney, type Money } from "./money";

export const r2 = (n: Money) => cents(n).toNumber();
export type Party = "customer" | "supplier";
export const partyLabel = (p: Party) => (p === "customer" ? "客户" : "供应商");
export const moneyIn = (p: Party) => (p === "customer" ? "收款" : "付款");
export const ADJ_TYPES = ["调整", "运费", "返点", "退货退款", "补差"];
export const METHODS = ["银行转账", "微信", "支付宝", "现金", "承兑汇票", "其他"];
export const INVOICE_KINDS = ["增值税专用发票", "增值税普通发票", "电子发票", "收据"];

export type CandidateLine = {
  type: string;
  date: Date;
  orderId: number | null;
  orderNo: string | null;
  shipmentItemId?: number;
  purchaseItemId?: number;
  purchaseReceiptId?: number;
  description: string;
  qty: number | null;
  unit: string | null;
  unitPrice: number | null;
  amount: number;
  warn?: string;
};

/** 已经在有效对账单里的行（作废的对账单不算） */
const liveLine = { statement: { status: { not: "已作废" } } };

/** 客户：期间内已发货、还没对账的明细，加上已完成的退货退款 */
export async function customerCandidates(customerId: number, start: Date, end: Date, orderNos?: string[], tx: Prisma.TransactionClient = db): Promise<CandidateLine[]> {
  const billed = new Set((await tx.statementLine.findMany({ where: { ...liveLine, shipmentItemId: { not: null } }, select: { shipmentItemId: true } })).map((x) => x.shipmentItemId));
  const items = await tx.shipmentItem.findMany({
    where: {
      shipment: { shipDate: { gte: start, lte: end }, order: { customerId, status: { not: "已取消" }, ...(orderNos?.length ? { no: { in: orderNos } } : {}) } },
    },
    include: { shipment: { include: { order: true } }, orderItem: true },
    orderBy: { shipment: { shipDate: "asc" } },
  });
  const out: CandidateLine[] = [];
  const history = items.length ? await tx.shipmentItem.findMany({
    where: { orderItemId: { in: [...new Set(items.map(i => i.orderItemId))] } },
    select: { id: true, orderItemId: true, qty: true },
    orderBy: [{ shipment: { batchNo: "asc" } }, { id: "asc" }],
  }) : [];
  const cumulative = new Map<number, ReturnType<typeof decimal>>();
  const before = new Map<number, ReturnType<typeof decimal>>();
  for (const line of history) {
    const total = cumulative.get(line.orderItemId) ?? decimal();
    before.set(line.id, total);
    cumulative.set(line.orderItemId, total.plus(line.qty));
  }
  for (const si of items) {
    if (billed.has(si.id)) continue;
    const oi = si.orderItem;
    const o = si.shipment.order;
    const amount = batchAmount(oi.amount, oi.qty, before.get(si.id) ?? 0, si.qty).toNumber();
    const basis = oi.unit === "盘" ? decimal(oi.meters ?? oi.qty * 100).div(oi.qty) : decimal(1);
    const unitPrice = decimal(oi.price).times(basis).toDecimalPlaces(6).toNumber();
    out.push({
      type: "发货", date: si.shipment.shipDate, orderId: o.id, orderNo: o.no, shipmentItemId: si.id,
      description: `${oi.modelCode} ${spec(oi)} ${oi.color ?? ""}（第 ${si.shipment.batchNo} 批${o.kind !== "普通" ? `，${o.kind}` : ""}${o.styleNo ? `，款号 ${o.styleNo}` : ""}）`.replace(/\s+/g, " "),
      qty: si.qty, unit: oi.unit, unitPrice, amount,
    });
  }
  // 退货退款 / 补差：已完成的退换货单
  const billedReturns = new Set((await tx.statementLine.findMany({ where: { ...liveLine, type: { in: ["退货退款", "补差"] }, orderId: { not: null } }, select: { orderId: true } })).map((x) => x.orderId));
  const returns = await tx.order.findMany({
    where: { customerId, kind: "退换货", status: "已完成", refundAmount: { not: null }, ...(orderNos?.length ? { OR: [{ no: { in: orderNos } }, { parent: { no: { in: orderNos } } }] } : {}) },
    include: { parent: true },
  });
  for (const o of returns) {
    if (billedReturns.has(o.id) || !o.refundAmount || o.refundAmount.isZero()) continue;
    const d = o.returnReceivedAt ?? o.createdAt;
    if (d < start || d > end) continue;
    const isRefund = o.returnHandling === "退货";
    out.push({
      type: isRefund ? "退货退款" : "补差", date: d, orderId: o.id, orderNo: o.no, description: `${o.returnHandling}：${o.returnReason ?? ""}${o.parent ? `（原单 ${o.parent.no}）` : ""}${o.refundNote ? `，${o.refundNote}` : ""}`,
      qty: null, unit: null, unitPrice: null, amount: o.refundAmount.abs().negated().toNumber(),
    });
  }
  return out;
}

/** 供应商：已到货、还没对账的数量（按采购进价） */
export async function supplierCandidates(supplierId: number, start: Date, end: Date, tx: Prisma.TransactionClient = db): Promise<CandidateLine[]> {
  const items = await tx.purchaseItem.findMany({
    where: { arrivedQty: { gt: 0 }, purchase: { supplierId, status: { not: "已作废" } } },
    include: { receipts: { orderBy: { id: "asc" } }, purchase: { include: { order: true } }, orderItem: true },
  });
  const lines = await tx.statementLine.findMany({
    where: { ...liveLine, purchaseItemId: { in: items.map(it => it.id) } },
    select: { purchaseItemId: true, purchaseReceiptId: true, qty: true },
  });
  const billed = new Set(lines.flatMap(l => l.purchaseReceiptId ?? []));
  const historical = new Map<number, number>();
  for (const l of lines) {
    if (l.purchaseReceiptId == null && l.purchaseItemId != null) historical.set(l.purchaseItemId, (historical.get(l.purchaseItemId) ?? 0) + (l.qty ?? 0));
  }
  const out: CandidateLine[] = [];
  for (const pi of items) {
    const factor = pi.unit === "盘" ? decimal(pi.orderItem?.meters ?? pi.qty * 100).div(pi.orderItem?.qty || pi.qty) : decimal(1);
    const price = pi.unitCost?.times(factor);
    let carry = historical.get(pi.id) ?? 0;
    let prior = decimal();
    const emit = (date: Date, received: number, receiptId?: number, lot?: string | null, released = true) => {
      const covered = Math.min(carry, received);
      carry -= covered;
      const qty = received - covered;
      const next = prior.plus(received);
      const amount = price ? cents(price.times(next)).minus(cents(price.times(prior.plus(covered)))) : decimal();
      prior = next;
      if (!released || qty <= 1e-9 || date < start || date > end || (receiptId && billed.has(receiptId))) return;
      out.push({
        type: "到货", date, orderId: pi.purchase.orderId, orderNo: pi.purchase.order.no, purchaseItemId: pi.id, purchaseReceiptId: receiptId,
        description: `${pi.purchase.no} ${pi.supplierAlias ?? pi.modelCode} ${pi.spec ?? ""}${lot ? ` · 批号 ${lot}` : ""}`.trim(),
        qty, unit: pi.unit, unitPrice: price?.toDecimalPlaces(6).toNumber() ?? null, amount: amount.toNumber(),
        warn: pi.unitCost == null ? "没有进价，金额按 0 计，请先在采购单填进价" : undefined,
      });
    };
    const oldQty = pi.arrivedQty - pi.receipts.reduce((sum, receipt) => sum + receipt.qty, 0);
    if (oldQty > 1e-9) emit(pi.purchase.arrivedAt ?? pi.purchase.createdAt, oldQty);
    for (const receipt of pi.receipts) {
      const released = receipt.inspectionStatus === "免检" || receipt.inspectionStatus === "合格";
      emit(receipt.receivedOn, receipt.qty, receipt.id, receipt.supplierLot, released);
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** 读供应商返点规则，如"当月销售总额10万元以上--20万元以下按9.8折计算" */
export function suggestRebate(rule: string | null | undefined, purchaseTotal: number) {
  if (!rule) return null;
  const tiers: { min: number; max: number; rate: number }[] = [];
  for (const line of rule.split("\n")) {
    const a = line.match(/(\d+(?:\.\d+)?)万元以上\s*-+\s*(\d+(?:\.\d+)?)万元以下按\s*(\d+(?:\.\d+)?)折/);
    const b = line.match(/(\d+(?:\.\d+)?)万元以上按\s*(\d+(?:\.\d+)?)折/);
    if (a) tiers.push({ min: +a[1] * 10000, max: +a[2] * 10000, rate: +a[3] });
    else if (b) tiers.push({ min: +b[1] * 10000, max: Infinity, rate: +b[2] });
  }
  if (!tiers.length) return null;
  const t = tiers.find((x) => purchaseTotal >= x.min && purchaseTotal < x.max);
  if (!t) return { rate: 10, rebate: 0, text: `本期采购 ${r2(purchaseTotal)} 元，未达到返点门槛（最低 ${Math.min(...tiers.map((x) => x.min)) / 10000} 万）` };
  const rebate = r2(decimal(purchaseTotal).times(decimal(1).minus(decimal(t.rate).div(10))));
  return { rate: t.rate, rebate, text: `本期采购 ${r2(purchaseTotal)} 元，按 ${t.rate} 折，返点 ${rebate} 元` };
}

export function paidOf(st: { payments: { amount: Money }[] }) {
  return r2(sumMoney(st.payments.map(p => p.amount)));
}

export function payStatus(st: { amount: Money; payments: { amount: Money }[]; status: string }, party: Party) {
  if (st.status === "已作废") return "—";
  const paid = paidOf(st);
  const done = party === "customer" ? "已收清" : "已付清";
  const amount = cents(st.amount);
  if (amount.lte(0)) return amount.lt(0) ? (party === "customer" ? "应退客户" : "供应商应退") : done;
  if (amount.lte(paid)) return done;
  return paid > 0 ? (party === "customer" ? "部分收款" : "部分付款") : (party === "customer" ? "未收款" : "未付款");
}

/** 人民币大写，如 2945 → 贰仟玖佰肆拾伍元整 */
export function rmbUpper(value: Money): string {
  const n = r2(value);
  if (Math.abs(n) < 0.005) return "零元整";
  const neg = n < 0;
  const fen = Math.round(Math.abs(n) * 100);
  const digit = "零壹贰叁肆伍陆柒捌玖";
  const unit = ["", "拾", "佰", "仟"];
  const big = ["", "万", "亿", "万亿"];
  let yuan = Math.floor(fen / 100);
  let s = "";
  let g = 0;
  let needZero = false;
  if (yuan === 0) s = "";
  while (yuan > 0) {
    const sec = yuan % 10000;
    let part = "";
    let zero = false;
    for (let i = 0, x = sec; i < 4; i++, x = Math.floor(x / 10)) {
      const d = x % 10;
      if (d === 0) { if (part) zero = true; continue; }
      part = digit[d] + unit[i] + (zero ? "零" : "") + part;
      zero = false;
    }
    if (part) s = part + big[g] + (needZero ? "零" : "") + s;
    needZero = sec > 0 && sec < 1000;
    yuan = Math.floor(yuan / 10000);
    g++;
  }
  const jiao = Math.floor((fen % 100) / 10);
  const f = fen % 10;
  let tail = "";
  if (!jiao && !f) tail = "整";
  else {
    if (jiao) tail += digit[jiao] + "角";
    else if (s) tail += "零";
    if (f) tail += digit[f] + "分";
  }
  return (neg ? "负" : "") + (s ? s + "元" : "") + tail;
}
