import Link from "next/link";
import { requireCostPage } from "@/lib/auth";
import { getExecutiveAnalytics } from "@/lib/cockpit";
import { fmtNum } from "@/lib/orders";

export default async function AnalyticsPage() {
  await requireCostPage();
  const data = await getExecutiveAnalytics();

  const maxCustRev = Math.max(1, ...data.topCustomers.map((c) => c.revenue));
  const maxMonthRev = Math.max(1, ...data.months.map((m) => m.revenue));
  const maxCause = Math.max(1, ...data.topCauses.map(([, n]) => n));
  const maxStage = Math.max(1, ...data.funnel.map((s) => s.count));

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#0284C7] uppercase">
            Executive Analytics
          </div>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-[#0F172A]">经营分析驾驶舱</h1>
          <p className="sub mt-0.5">
            实时汇总订单营收、毛利水平、交期准时率、实验方案转化与生产问题根因（仅老板 / 财务可见）。
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/" className="btn">
            返回工作台驾驶舱
          </Link>
          <Link href="/finance" className="btn">
            对账结算总览
          </Link>
          <Link href="/orders" className="btn btn-primary">
            查看订单列表
          </Link>
        </div>
      </div>

      {/* 核心经营指标卡 */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="kpi-card">
          <div className="text-xs font-medium text-[#64748B]">有效订单总销售额</div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            ¥ {fmtNum(data.totalRevenue)}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[#64748B] tabular-nums">
            <span>累计有效订单 {data.orderCount} 单</span>
            <span className="font-medium text-[#10B981]">毛利约 ¥ {fmtNum(data.grossProfit)}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="text-xs font-medium text-[#64748B]">综合估算毛利率</div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#0284C7] tabular-nums">
            {data.grossMargin.toFixed(1)}%
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0284C7] to-[#0EA5E9]"
              style={{ width: `${Math.min(100, Math.max(0, data.grossMargin))}%` }}
            />
          </div>
          <div className="mt-1.5 text-[11.5px] text-slate-400">基于已录进价 / 表价的订单核算</div>
        </div>

        <div className="kpi-card">
          <div className="text-xs font-medium text-[#64748B]">交期准时率</div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {data.onTimeRate.toFixed(1)}%
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[#64748B] tabular-nums">
            <span>
              按时发齐 {data.onTimeFinished}/{data.finishedChecked} 单
            </span>
            <span>平均制单 {data.avgMakeHrs.toFixed(1)}h</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="text-xs font-medium text-[#64748B]">技术服务与线索转化</div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {data.expPassRate.toFixed(0)}% <span className="text-xs font-normal text-slate-400">实验通过</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[#64748B] tabular-nums">
            <span>有效方案 {data.schemesCount} 份</span>
            <span>
              问题闭环 {data.issueSolveRate.toFixed(0)}% · 线索转化 {data.inquiryConverted}/{data.inquiryTotal}
            </span>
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
          {data.months.length ? (
            <div
              className="grid h-48 items-end gap-3 pt-4"
              style={{ gridTemplateColumns: `repeat(${data.months.length}, minmax(0, 1fr))` }}
            >
              {data.months.map((m, idx) => (
                <div key={m.ym} className="group flex h-full flex-col items-center justify-end gap-1.5">
                  <div className="text-[11px] font-medium text-slate-600 tabular-nums">¥{fmtNum(m.revenue, 0)}</div>
                  <div
                    className={`w-full max-w-14 rounded-t-lg transition-all duration-200 ${
                      idx === data.months.length - 1
                        ? "bg-[#0284C7] group-hover:bg-[#0369A1]"
                        : "bg-[#0EA5E9]/35 group-hover:bg-[#0EA5E9]/70"
                    }`}
                    style={{ height: `${Math.max(8, (m.revenue / maxMonthRev) * 100)}%` }}
                  />
                  <div className="text-center">
                    <div className="font-mono text-[11.5px] font-medium text-slate-700 tabular-nums">{m.ym}</div>
                    <div className="text-[10.5px] text-slate-400 tabular-nums">{m.orders} 单</div>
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
            {data.funnel.map((row) => (
              <div key={row.stage} className="flex items-center gap-3 text-xs">
                <div className="w-20 shrink-0 text-slate-600">{row.stage}</div>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#0284C7]"
                    style={{ width: `${row.count ? Math.max(6, (row.count / maxStage) * 100) : 0}%` }}
                  />
                </div>
                <div className="w-8 shrink-0 text-right font-semibold text-[#0F172A] tabular-nums">{row.count}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 底部洞察行：客户贡献 Top 8 + 问题根因 Top + 业务员业绩 */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="card-title mb-0">客户销售额贡献 Top 8</h2>
            <Link href="/customers" className="link text-xs">
              全部客户 →
            </Link>
          </div>
          <div className="space-y-3">
            {data.topCustomers.map((c, idx) => (
              <div key={c.id} className="space-y-1">
                <div className="flex items-center justify-between text-[13px]">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-100 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                      {idx + 1}
                    </span>
                    <Link href={`/customers/${c.id}`} className="link font-medium">
                      {c.name}
                    </Link>
                    <span className="sub">{c.orders} 单</span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    {c.margin != null && <span className="badge b-grn">毛利 {c.margin.toFixed(1)}%</span>}
                    <span className="font-semibold text-[#0F172A]">¥ {fmtNum(c.revenue)}</span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0284C7] to-[#0EA5E9]"
                    style={{ width: `${(c.revenue / maxCustRev) * 100}%` }}
                  />
                </div>
              </div>
            ))}
            {!data.topCustomers.length && <div className="py-8 text-center text-xs text-slate-400">暂无客户订单数据</div>}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="card-title mb-0">生产问题根因分布</h2>
              <Link href="/issues" className="link text-xs">
                问题库 →
              </Link>
            </div>
            <div className="space-y-2.5">
              {data.topCauses.map(([label, n]) => (
                <div key={label} className="flex items-center gap-2.5 text-xs">
                  <div className="w-20 truncate text-slate-600">{label}</div>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-[#F59E0B]" style={{ width: `${(n / maxCause) * 100}%` }} />
                  </div>
                  <div className="w-6 text-right font-semibold text-[#0F172A] tabular-nums">{n}</div>
                </div>
              ))}
              {!data.topCauses.length && <div className="py-4 text-center text-xs text-slate-400">暂无生产问题记录</div>}
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">业务员业绩汇总</h2>
            <div className="space-y-2">
              {data.salesReps.map((s) => (
                <div
                  key={s.name}
                  className="flex items-center justify-between border-b border-slate-100 pb-2 text-[13px] last:border-b-0 last:pb-0"
                >
                  <div>
                    <span className="font-medium text-[#0F172A]">{s.name}</span>
                    <span className="sub ml-2">{s.orders} 单</span>
                  </div>
                  <span className="font-semibold text-[#0284C7] tabular-nums">¥ {fmtNum(s.revenue)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
