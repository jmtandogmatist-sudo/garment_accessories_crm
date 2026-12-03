import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { fmtNum } from "@/lib/orders";
import { dayDiff, dayKey } from "@/lib/dates";

export default async function AnalyticsPage() {
  await requireCostPage();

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
        purchases: { where: { status: { not: "已作废" } }, select: { items: { select: { orderItemId: true, unitCost: true } } } },
        shipments: { select: { shipDate: true } },
      },
    }),
    db.experiment.findMany({ select: { id: true, conclusion: true } }),
    db.scheme.count({ where: { active: true } }),
    db.issue.findMany({ select: { id: true, status: true, problemType: true, causeCategory: true, severity: true } }),
    db.inquiry.findMany({ select: { id: true, status: true } }),
  ]);

  // 1. 营收与毛利计算（优先取采购单实际进价，无则取下单价格表价）
  let totalRevenue = 0;
  let knownCostRevenue = 0;
  let knownCost = 0;
  const byCustomer = new Map<number, { id: number; name: string; orders: number; revenue: number; cost: number; costRev: number }>();
  const bySales = new Map<string, { name: string; orders: number; revenue: number }>();
  const byMonth = new Map<string, { ym: string; orders: number; revenue: number }>();
  const byStatus = new Map<string, number>();

  let finishedChecked = 0;
  let onTimeFinished = 0;
  let madeDelaySum = 0;
  let madeDelayCnt = 0;

  for (const o of orders) {
    byStatus.set(o.status, (byStatus.get(o.status) ?? 0) + 1);
    const poCosts = new Map<number, number>();
    for (const p of o.purchases) {
      for (const pi of p.items) {
        if (pi.orderItemId && pi.unitCost != null) poCosts.set(pi.orderItemId, Number(pi.unitCost));
      }
    }

    let orderRev = 0;
    let orderCost = 0;
    let orderCostKnown = true;
    for (const it of o.items) {
      orderRev += Number(it.amount);
      const basis = it.unit === "盘" ? it.meters ?? it.qty * 100 : it.qty;
      const unitCost = poCosts.get(it.id) ?? it.listPrice;
      if (unitCost != null) orderCost += Number(unitCost) * basis;
      else orderCostKnown = false;
    }

    totalRevenue += orderRev;
    if (orderCostKnown && orderRev > 0) {
      knownCostRevenue += orderRev;
      knownCost += orderCost;
    }

    const c = byCustomer.get(o.customerId) ?? { id: o.customerId, name: o.customer.name, orders: 0, revenue: 0, cost: 0, costRev: 0 };
    c.orders += 1;
    c.revenue += orderRev;
    if (orderCostKnown && orderRev > 0) {
      c.cost += orderCost;
      c.costRev += orderRev;
    }
    byCustomer.set(o.customerId, c);

    const sName = o.sales?.name ?? "未分配业务";
    const s = bySales.get(sName) ?? { name: sName, orders: 0, revenue: 0 };
    s.orders += 1;
    s.revenue += orderRev;
    bySales.set(sName, s);

    const ym = dayKey(o.receivedAt).slice(0, 7);
    const m = byMonth.get(ym) ?? { ym, orders: 0, revenue: 0 };
    m.orders += 1;
    m.revenue += orderRev;
    byMonth.set(ym, m);

    if (o.madeAt) {
      const hrs = Math.max(0, (o.madeAt.getTime() - o.receivedAt.getTime()) / 3600000);
      madeDelaySum += hrs;
      madeDelayCnt += 1;
    }

    if (["全部发货", "已完成"].includes(o.status) && o.shipments.length) {
      finishedChecked += 1;
      const lastShip = o.shipments.reduce((a, x) => (x.shipDate > a ? x.shipDate : a), o.shipments[0].shipDate);
      if (dayDiff(o.dueDate, lastShip) >= 0) onTimeFinished += 1;
    }
  }

  const grossProfit = knownCostRevenue - knownCost;
  const grossMargin = knownCostRevenue > 0 ? (grossProfit / knownCostRevenue) * 100 : 0;
  const onTimeRate = finishedChecked > 0 ? (onTimeFinished / finishedChecked) * 100 : 100;
  const avgMakeHrs = madeDelayCnt > 0 ? madeDelaySum / madeDelayCnt : 0;

  const expPassed = experiments.filter((e) => e.conclusion === "通过").length;
  const expPassRate = experiments.length > 0 ? (expPassed / experiments.length) * 100 : 0;
  const issuesSolved = issues.filter((i) => ["已解决", "已关闭"].includes(i.status)).length;
  const issueSolveRate = issues.length > 0 ? (issuesSolved / issues.length) * 100 : 100;
  const inquiryConverted = inquiries.filter((i) => ["测试中", "已报价", "已转化"].includes(i.status)).length;

  const topCustomers = [...byCustomer.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  const maxCustRev = Math.max(1, ...topCustomers.map((c) => c.revenue));

  const months = [...byMonth.values()].sort((a, b) => a.ym.localeCompare(b.ym)).slice(-6);
  const maxMonthRev = Math.max(1, ...months.map((m) => m.revenue));

  const causeCounts = new Map<string, number>();
  for (const i of issues) {
    const key = i.causeCategory || i.problemType || "其他";
    causeCounts.set(key, (causeCounts.get(key) ?? 0) + 1);
  }
  const topCauses = [...causeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxCause = Math.max(1, ...topCauses.map(([, n]) => n));

  const funnelStages = ["已接单", "已制单", "待客户确认", "已确认", "已下采购", "库存备货", "部分发货", "全部发货", "已完成"];
  const maxStage = Math.max(1, ...funnelStages.map((s) => byStatus.get(s) ?? 0));

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold tracking-wider text-[#00A6A6] uppercase">Executive Analytics</div>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-[#12304A]">经营分析驾驶舱</h1>
          <p className="sub mt-0.5">实时汇总订单营收、毛利水平、交期准时率、实验方案转化与生产问题根因（仅老板 / 财务可见）。</p>
        </div>
        <div className="flex gap-2">
          <Link href="/finance" className="btn">对账结算总览</Link>
          <Link href="/orders" className="btn btn-primary">查看订单列表</Link>
        </div>
      </div>

      {/* 核心经营指标卡（Stripe Dashboard 风格） */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="kpi-card">
          <div className="text-xs font-medium text-slate-500">有效订单总销售额</div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#12304A] tabular-nums">¥ {fmtNum(totalRevenue)}</div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>累计有效订单 {orders.length} 单</span>
            <span className="text-emerald-700 font-medium">毛利约 ¥ {fmtNum(grossProfit)}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="text-xs font-medium text-slate-500">综合估算毛利率</div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#00A6A6] tabular-nums">{grossMargin.toFixed(1)}%</div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-[#12304A] to-[#00A6A6]" style={{ width: `${Math.min(100, Math.max(0, grossMargin))}%` }} />
          </div>
          <div className="mt-1.5 text-[11.5px] text-slate-400">基于已录进价 / 表价的订单核算</div>
        </div>

        <div className="kpi-card">
          <div className="text-xs font-medium text-slate-500">交期准时率</div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#12304A] tabular-nums">{onTimeRate.toFixed(1)}%</div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>按时发齐 {onTimeFinished}/{finishedChecked} 单</span>
            <span>平均制单 {avgMakeHrs.toFixed(1)}h</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="text-xs font-medium text-slate-500">技术服务与线索转化</div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#12304A] tabular-nums">{expPassRate.toFixed(0)}% <span className="text-xs font-normal text-slate-400">实验通过</span></div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>有效方案 {schemesCount} 份</span>
            <span>问题闭环 {issueSolveRate.toFixed(0)}% · 线索转化 {inquiryConverted}/{inquiries.length}</span>
          </div>
        </div>
      </div>

      {/* 中部图表行：月度营收趋势 + 订单状态漏斗 */}
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="card lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="card-title mb-0">月度订单销售额趋势（近 6 个月）</h2>
            <span className="sub">单位：元（人民币）</span>
          </div>
          {months.length ? (
            <div className="grid h-48 items-end gap-3 pt-4" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
              {months.map((m) => (
                <div key={m.ym} className="group flex h-full flex-col items-center justify-end gap-1.5">
                  <div className="text-[11px] font-medium text-slate-600 tabular-nums">¥{fmtNum(m.revenue, 0)}</div>
                  <div
                    className="w-full max-w-14 rounded-t-lg bg-gradient-to-t from-[#12304A] to-[#00A6A6] transition-all duration-200 group-hover:brightness-110"
                    style={{ height: `${Math.max(8, (m.revenue / maxMonthRev) * 100)}%` }}
                  />
                  <div className="text-center">
                    <div className="text-[11.5px] font-medium text-slate-700 tabular-nums">{m.ym}</div>
                    <div className="text-[10.5px] text-slate-400">{m.orders} 单</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">暂无月度营收数据</div>
          )}
        </div>

        <div className="card lg:col-span-2">
          <h2 className="card-title">履约状态漏斗分布</h2>
          <div className="space-y-2.5">
            {funnelStages.map((stage) => {
              const cnt = byStatus.get(stage) ?? 0;
              return (
                <div key={stage} className="flex items-center gap-3 text-xs">
                  <div className="w-20 shrink-0 text-slate-600">{stage}</div>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-[#12304A]/85" style={{ width: `${cnt ? Math.max(6, (cnt / maxStage) * 100) : 0}%` }} />
                  </div>
                  <div className="w-8 shrink-0 text-right font-semibold text-slate-800 tabular-nums">{cnt}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 底部洞察行：客户贡献 Top 8 + 问题根因 Top + 业务员业绩 */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="card-title mb-0">客户销售额贡献 Top 8</h2>
            <Link href="/customers" className="link text-xs">全部客户 →</Link>
          </div>
          <div className="space-y-3">
            {topCustomers.map((c, idx) => {
              const margin = c.costRev > 0 ? ((c.costRev - c.cost) / c.costRev) * 100 : null;
              return (
                <div key={c.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[13px]">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-100 text-[11px] font-semibold text-slate-600 tabular-nums">{idx + 1}</span>
                      <Link href={`/customers/${c.id}`} className="link font-medium">{c.name}</Link>
                      <span className="sub">{c.orders} 单</span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      {margin != null && <span className="badge b-blue">毛利 {margin.toFixed(1)}%</span>}
                      <span className="font-semibold text-[#12304A]">¥ {fmtNum(c.revenue)}</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#12304A] to-[#00A6A6]" style={{ width: `${(c.revenue / maxCustRev) * 100}%` }} />
                  </div>
                </div>
              );
            })}
            {!topCustomers.length && <div className="py-8 text-center text-xs text-slate-400">暂无客户订单数据</div>}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="card-title mb-0">生产问题根因分布</h2>
              <Link href="/issues" className="link text-xs">问题库 →</Link>
            </div>
            <div className="space-y-2.5">
              {topCauses.map(([label, n]) => (
                <div key={label} className="flex items-center gap-2.5 text-xs">
                  <div className="w-20 truncate text-slate-600">{label}</div>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-[#F26A3D]" style={{ width: `${(n / maxCause) * 100}%` }} />
                  </div>
                  <div className="w-6 text-right font-semibold text-slate-800 tabular-nums">{n}</div>
                </div>
              ))}
              {!topCauses.length && <div className="py-4 text-center text-xs text-slate-400">暂无生产问题记录 👍</div>}
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">业务员业绩汇总</h2>
            <div className="space-y-2">
              {[...bySales.values()]
                .sort((a, b) => b.revenue - a.revenue)
                .map((s) => (
                  <div key={s.name} className="flex items-center justify-between border-b border-slate-100 pb-2 text-[13px] last:border-b-0 last:pb-0">
                    <div>
                      <span className="font-medium text-slate-800">{s.name}</span>
                      <span className="sub ml-2">{s.orders} 单</span>
                    </div>
                    <span className="font-semibold text-[#12304A] tabular-nums">¥ {fmtNum(s.revenue)}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
