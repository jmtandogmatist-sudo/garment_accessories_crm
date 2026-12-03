import { dayDiff, fmtDateTime } from "./dates";

export const FLOW = ["已接单", "已制单", "待客户确认", "已确认", "已下采购", "部分发货", "全部发货", "已完成"] as const;
// "全部发货"仍算进行中：要等工厂签收后才能完成
export const CLOSED = ["已完成", "已取消"];
export const NOT_DUE = ["全部发货", "已完成", "已取消"]; // 不再计算交期风险
export const EDITABLE = ["已接单", "已制单", "待客户确认", "待退回"];
export const RETURN_FLOW = ["待退回", "已收退货", "已完成"] as const;
export const UNMADE_HOURS = 4; // 接单超过多少小时未制单要提醒
export const WARN_DAYS = 3; // 交期前几天变黄

export const statusColor: Record<string, string> = {
  已接单: "b-gray", 已制单: "b-gray", 待客户确认: "b-yel", 已确认: "b-blue", 已下采购: "b-blue",
  部分发货: "b-blue", 库存备货: "b-blue", 全部发货: "b-grn", 已完成: "b-grn", 已取消: "b-gray", 待退回: "b-yel", 已收退货: "b-blue",
};

export type RiskInput = {
  status: string;
  dueDate: Date;
  receivedAt: Date;
  confirmSentAt: Date | null;
  shipMode: string;
  items: { id: number; qty: number; unit: string }[];
  shipments: { items: { orderItemId: number; qty: number }[] }[];
  purchases: { status: string }[];
  returnHandling?: string | null;
};

export function isOpen(status: string) {
  return !CLOSED.includes(status);
}

export function risk(o: { status: string; dueDate: Date }, now = new Date()) {
  const daysLeft = dayDiff(o.dueDate, now);
  if (NOT_DUE.includes(o.status)) return { level: null as null | "red" | "yel", daysLeft, label: "" };
  if (daysLeft < 0) return { level: "red" as const, daysLeft, label: `逾期 ${-daysLeft} 天` };
  if (daysLeft <= WARN_DAYS) return { level: "yel" as const, daysLeft, label: daysLeft === 0 ? "今天" : daysLeft === 1 ? "明天" : `${daysLeft} 天后` };
  return { level: null, daysLeft, label: `${daysLeft} 天后` };
}

export function unmadeHours(o: { status: string; receivedAt: Date }, now = new Date()) {
  if (o.status !== "已接单") return 0;
  return (now.getTime() - o.receivedAt.getTime()) / 3600000;
}

export function shippedByItem(o: Pick<RiskInput, "shipments">) {
  const m = new Map<number, number>();
  for (const s of o.shipments) for (const it of s.items) m.set(it.orderItemId, (m.get(it.orderItemId) ?? 0) + it.qty);
  return m;
}

/** 系统自动判断"卡在哪" */
export function stuckAt(o: RiskInput, now = new Date()) {
  switch (o.status) {
    case "已接单": {
      const h = unmadeHours(o, now);
      return `接单 ${h.toFixed(1)} 小时，还没制单`;
    }
    case "已制单":
      return "确认单还没发给客户";
    case "待客户确认":
      return `确认单 ${fmtDateTime(o.confirmSentAt)} 发出，客户未回复`;
    case "已确认":
      return "还没下采购单";
    case "已下采购": {
      const live = o.purchases.filter((p) => p.status !== "已作废");
      if (live.length && live.every((p) => p.status === "已到货")) return o.shipMode === "经我方仓库" ? "已到仓，待安排发货" : "供应商已发齐，待登记发货";
      return o.shipMode === "经我方仓库" ? "等供应商送货到仓" : "等供应商发货";
    }
    case "全部发货":
      return "等工厂签收后完成";
    case "库存备货":
      return "从库存备货，待登记发货";
    case "待退回":
      return "等客户退回货物";
    case "已收退货":
      return o.returnHandling === "换货" ? "已收退货，待生成换货发货单 / 完成" : o.returnHandling === "补差价" ? "待登记补差金额" : "已收退货，待登记退款 / 冲账";
    case "部分发货": {
      const shipped = shippedByItem(o);
      const left = o.items.map((it) => `${Math.max(0, it.qty - (shipped.get(it.id) ?? 0))} ${it.unit}`).filter((s) => !s.startsWith("0 ")).join("、");
      return `已发 ${o.shipments.length} 批，还剩 ${left} 未发`;
    }
    default:
      return "—";
  }
}

export const fmtNum = (n: number | { toFixed(digits: number): string } | null | undefined, d = 2) =>
  n == null ? "—" : Number(n.toFixed(d)).toLocaleString("zh-CN", { maximumFractionDigits: d });

export const spec = (it: { thickness: number | null; width: number | null }) =>
  it.width ? `${it.thickness ?? ""}×${it.width}mm` : it.thickness ? `${it.thickness}mm` : "—";
