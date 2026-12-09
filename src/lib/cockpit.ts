import "server-only";
import { db } from "./db";
import { dayDiff, dayKey } from "./dates";
import { cents, decimal } from "./money";
import { CLOSED } from "./orders";

export interface ExecutiveAnalyticsData {
  orderCount: number;
  totalRevenue: number;
  grossProfit: number;
  grossMargin: number;
  onTimeRate: number;
  onTimeFinished: number;
  finishedChecked: number;
  avgMakeHrs: number;
  expPassRate: number;
  schemesCount: number;
  issueSolveRate: number;
  inquiryConverted: number;
  inquiryTotal: number;
  months: { ym: string; orders: number; revenue: number }[];
  funnel: { stage: string; count: number }[];
  topCustomers: { id: number; name: string; orders: number; revenue: number; margin: number | null }[];
  topCauses: [string, number][];
  salesReps: { name: string; orders: number; revenue: number }[];
}

const FUNNEL_STAGES = [
  "已接单",
  "已制单",
  "待客户确认",
  "已确认",
  "已下采购",
  "库存备货",
  "部分发货",
  "全部发货",
  "已完成",
] as const;

/**
 * 计算经营分析驾驶舱全量指标（含营收、成本与毛利）。
 * 调用前必须在页面或接口层通过 cost:read 权限校验。
 */
export async function getExecutiveAnalytics(): Promise<ExecutiveAnalyticsData> {
  const [orders, experiments, schemesCount, issues, inquiries] = await Promise.all([
    db.order.findMany({
      where: { status: { not: "已取消" }, kind: { not: "退换货" } },
      select: {
        id: true,
        no: true,
        status: true,
        receivedAt: true,
        madeAt: true,
        dueDate: true,
        customerId: true,
        salesId: true,
        customer: { select: { name: true } },
        sales: { select: { name: true } },
        items: { select: { id: true, qty: true, unit: true, meters: true, amount: true, listPrice: true } },
        purchases: {
          where: { status: { not: "已作废" } },
          select: { items: { select: { orderItemId: true, unitCost: true } } },
        },
        shipments: { select: { shipDate: true } },
      },
    }),
    db.experiment.findMany({ select: { id: true, conclusion: true } }),
    db.scheme.count({ where: { active: true } }),
    db.issue.findMany({ select: { id: true, status: true, problemType: true, causeCategory: true } }),
    db.inquiry.findMany({ select: { id: true, status: true } }),
  ]);

  let totalRevenueDec = decimal(0);
  let knownCostRevenueDec = decimal(0);
  let knownCostDec = decimal(0);

  const byCustomer = new Map<
    number,
    {
      id: number;
      name: string;
      orders: number;
      revenue: ReturnType<typeof decimal>;
      cost: ReturnType<typeof decimal>;
      costRev: ReturnType<typeof decimal>;
    }
  >();
  const bySales = new Map<string, { name: string; orders: number; revenue: ReturnType<typeof decimal> }>();
  const byMonth = new Map<string, { ym: string; orders: number; revenue: ReturnType<typeof decimal> }>();
  const byStatus = new Map<string, number>();

  let finishedChecked = 0;
  let onTimeFinished = 0;
  let madeDelaySum = 0;
  let madeDelayCnt = 0;

  for (const o of orders) {
    byStatus.set(o.status, (byStatus.get(o.status) ?? 0) + 1);

    const poCosts = new Map<number, ReturnType<typeof decimal>>();
    for (const p of o.purchases) {
      for (const pi of p.items) {
        if (pi.orderItemId && pi.unitCost != null) {
          poCosts.set(pi.orderItemId, decimal(pi.unitCost));
        }
      }
    }

    let orderRev = decimal(0);
    let orderCost = decimal(0);
    let orderCostKnown = true;

    for (const it of o.items) {
      orderRev = orderRev.plus(decimal(it.amount));
      const basis = it.unit === "盘" ? it.meters ?? it.qty * 100 : it.qty;
      const unitCost = poCosts.get(it.id) ?? (it.listPrice != null ? decimal(it.listPrice) : null);
      if (unitCost != null) {
        orderCost = orderCost.plus(unitCost.times(basis));
      } else {
        orderCostKnown = false;
      }
    }

    totalRevenueDec = totalRevenueDec.plus(orderRev);
    if (orderCostKnown && orderRev.gt(0)) {
      knownCostRevenueDec = knownCostRevenueDec.plus(orderRev);
      knownCostDec = knownCostDec.plus(orderCost);
    }

    const cust = byCustomer.get(o.customerId) ?? {
      id: o.customerId,
      name: o.customer.name,
      orders: 0,
      revenue: decimal(0),
      cost: decimal(0),
      costRev: decimal(0),
    };
    cust.orders += 1;
    cust.revenue = cust.revenue.plus(orderRev);
    if (orderCostKnown && orderRev.gt(0)) {
      cust.cost = cust.cost.plus(orderCost);
      cust.costRev = cust.costRev.plus(orderRev);
    }
    byCustomer.set(o.customerId, cust);

    const salesName = o.sales?.name ?? "未分配业务";
    const salesRow = bySales.get(salesName) ?? { name: salesName, orders: 0, revenue: decimal(0) };
    salesRow.orders += 1;
    salesRow.revenue = salesRow.revenue.plus(orderRev);
    bySales.set(salesName, salesRow);

    const ym = dayKey(o.receivedAt).slice(0, 7);
    const monthRow = byMonth.get(ym) ?? { ym, orders: 0, revenue: decimal(0) };
    monthRow.orders += 1;
    monthRow.revenue = monthRow.revenue.plus(orderRev);
    byMonth.set(ym, monthRow);

    if (o.madeAt) {
      madeDelaySum += Math.max(0, (o.madeAt.getTime() - o.receivedAt.getTime()) / 3600000);
      madeDelayCnt += 1;
    }

    if (["全部发货", "已完成"].includes(o.status) && o.shipments.length) {
      finishedChecked += 1;
      const lastShip = o.shipments.reduce(
        (acc, x) => (x.shipDate > acc ? x.shipDate : acc),
        o.shipments[0].shipDate,
      );
      if (dayDiff(o.dueDate, lastShip) >= 0) onTimeFinished += 1;
    }
  }

  const grossProfitDec = cents(knownCostRevenueDec.minus(knownCostDec));
  const grossMargin = knownCostRevenueDec.gt(0)
    ? Number(grossProfitDec.div(knownCostRevenueDec).times(100).toDecimalPlaces(1).toString())
    : 0;

  const expPassed = experiments.filter((e) => e.conclusion === "通过").length;
  const issuesSolved = issues.filter((i) => ["已解决", "已关闭"].includes(i.status)).length;
  const inquiryConverted = inquiries.filter((i) => ["测试中", "已报价", "已转化"].includes(i.status)).length;

  const causeCounts = new Map<string, number>();
  for (const i of issues) {
    const key = i.causeCategory || i.problemType || "其他";
    causeCounts.set(key, (causeCounts.get(key) ?? 0) + 1);
  }

  return {
    orderCount: orders.length,
    totalRevenue: Number(cents(totalRevenueDec).toString()),
    grossProfit: Number(grossProfitDec.toString()),
    grossMargin,
    onTimeRate: finishedChecked > 0 ? (onTimeFinished / finishedChecked) * 100 : 100,
    onTimeFinished,
    finishedChecked,
    avgMakeHrs: madeDelayCnt > 0 ? madeDelaySum / madeDelayCnt : 0,
    expPassRate: experiments.length > 0 ? (expPassed / experiments.length) * 100 : 0,
    schemesCount,
    issueSolveRate: issues.length > 0 ? (issuesSolved / issues.length) * 100 : 100,
    inquiryConverted,
    inquiryTotal: inquiries.length,
    months: [...byMonth.values()]
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .slice(-6)
      .map((m) => ({ ym: m.ym, orders: m.orders, revenue: Number(cents(m.revenue).toString()) })),
    funnel: FUNNEL_STAGES.map((stage) => ({ stage, count: byStatus.get(stage) ?? 0 })),
    topCustomers: [...byCustomer.values()]
      .map((c) => ({
        id: c.id,
        name: c.name,
        orders: c.orders,
        revenue: Number(cents(c.revenue).toString()),
        margin: c.costRev.gt(0)
          ? Number(c.costRev.minus(c.cost).div(c.costRev).times(100).toDecimalPlaces(1).toString())
          : null,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8),
    topCauses: [...causeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
    salesReps: [...bySales.values()]
      .map((s) => ({ name: s.name, orders: s.orders, revenue: Number(cents(s.revenue).toString()) }))
      .sort((a, b) => b.revenue - a.revenue),
  };
}

/**
 * 非成本岗位的运营协同摘要（绝不读取任何金额、单价、成本或毛利字段）。
 */
export async function getNonCostOpsSummary() {
  const [openOrders, issues, activeInquiries, openTasks] = await Promise.all([
    db.order.findMany({
      where: { status: { notIn: CLOSED } },
      select: { status: true },
    }),
    db.issue.findMany({
      select: { status: true, problemType: true, causeCategory: true },
    }),
    db.inquiry.count({ where: { status: { in: ["新线索", "已联系", "待寄样", "测试中"] } } }),
    db.workTask.count({ where: { status: { not: "已验证" } } }),
  ]);

  const byStatus = new Map<string, number>();
  for (const o of openOrders) {
    byStatus.set(o.status, (byStatus.get(o.status) ?? 0) + 1);
  }

  const causeCounts = new Map<string, number>();
  for (const i of issues) {
    const key = i.causeCategory || i.problemType || "其他";
    causeCounts.set(key, (causeCounts.get(key) ?? 0) + 1);
  }

  return {
    openOrderStages: FUNNEL_STAGES.filter((s) => !CLOSED.includes(s)).map((stage) => ({
      stage,
      count: byStatus.get(stage) ?? 0,
    })),
    topCauses: [...causeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
    activeInquiries,
    openTasks,
  };
}
