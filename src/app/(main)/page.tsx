import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/policy";
import { getExecutiveAnalytics, getNonCostOpsSummary } from "@/lib/cockpit";
import { risk, stuckAt, statusColor, unmadeHours, UNMADE_HOURS, CLOSED, spec, fmtNum, shippedByItem } from "@/lib/orders";
import { addDays, dayKey, fmtDate, fmtDateFull } from "@/lib/dates";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ mine?: string; day?: string; err?: string }>;
}) {
  const u = await requireUser();
  const sp = await searchParams;
  const mine = sp.mine === "1";
  const now = new Date();
  const canWriteOrder = can(u, "order:write");

  // 严格遵守 cost:read 隔离：无成本权限角色绝不触发任何营收/毛利查询
  const [orders, openIssues, execData, nonCostOps] = await Promise.all([
    db.order.findMany({
      where: {
        status: { notIn: CLOSED },
        ...(mine ? { OR: [{ followerId: u.id }, { salesId: u.id }] } : {}),
      },
      include: {
        customer: true,
        factory: true,
        follower: true,
        items: true,
        shipments: { include: { items: true } },
        purchases: true,
      },
      orderBy: { dueDate: "asc" },
    }),
    db.issue.count({ where: { status: { in: ["待处理", "处理中", "待验证"] } } }),
    u.canSeeCost ? getExecutiveAnalytics() : Promise.resolve(null),
    !u.canSeeCost ? getNonCostOpsSummary() : Promise.resolve(null),
  ]);

  const withRisk = orders.map((o) => ({ o, r: risk(o, now), h: unmadeHours(o, now) }));
  const overdue = withRisk.filter((x) => x.r.level === "red");
  const soon = withRisk.filter((x) => x.r.level === "yel");
  const today = withRisk.filter((x) => x.r.daysLeft === 0);
  const waiting = withRisk.filter((x) => x.o.status === "待客户确认");
  const unmade = withRisk.filter((x) => x.h > UNMADE_HOURS);

  const riskList = withRisk
    .filter((x) => x.r.level || x.h > UNMADE_HOURS || x.o.status === "待客户确认")
    .sort((a, b) => a.r.daysLeft - b.r.daysLeft);

  // 未来 14 天发货排期（按交期统计未发完的订单）
  const days = Array.from({ length: 14 }, (_, i) => dayKey(addDays(now, i)));
  const byDay = new Map<string, typeof withRisk>();
  for (const x of withRisk) {
    if (["全部发货", "待退回", "已收退货"].includes(x.o.status)) continue;
    const k = dayKey(x.o.dueDate);
    byDay.set(k, [...(byDay.get(k) ?? []), x]);
  }
  const maxDayOrders = Math.max(1, ...days.map((d) => byDay.get(d)?.length ?? 0));
  const selDay = sp.day && days.includes(sp.day) ? sp.day : null;
  const todayKey = dayKey(now);

  // 注意：计数数字与状态标签必须保持相邻 DOM 输出，确保 E2E M03-01 正则 (\d+)label 稳定匹配
  const riskKpi = (n: number, label: string, tone: "red" | "yel" | "", href?: string) => {
    const activeRed = n > 0 && tone === "red";
    const activeYel = n > 0 && tone === "yel";
    const body = (
      <div
        className={`kpi-card relative overflow-hidden ${
          activeRed
            ? "border-red-200/90 bg-gradient-to-b from-red-50/60 to-white"
            : activeYel
              ? "border-amber-200/90 bg-gradient-to-b from-amber-50/60 to-white"
              : ""
        }`}
      >
        {n > 0 && tone && (
          <div className={`absolute inset-x-0 top-0 h-[2.5px] ${tone === "red" ? "bg-[#EF4444]" : "bg-[#F59E0B]"}`} />
        )}
        <div
          className={`text-[28px] leading-tight font-bold tracking-tight tabular-nums ${
            activeRed ? "text-[#EF4444]" : activeYel ? "text-[#D97706]" : "text-[#0F172A]"
          }`}
        >
          {n}
        </div>
        <div className="mt-1 text-[12.5px] font-medium text-[#64748B]">{label}</div>
      </div>
    );
    return href ? (
      <Link href={href} className="block">
        {body}
      </Link>
    ) : (
      body
    );
  };

  const maxMonthRev = execData ? Math.max(1, ...execData.months.map((m) => m.revenue)) : 1;
  const maxFunnel = execData ? Math.max(1, ...execData.funnel.map((s) => s.count)) : 1;
  const maxCustRev = execData ? Math.max(1, ...execData.topCustomers.slice(0, 5).map((c) => c.revenue)) : 1;
  const causesList = execData ? execData.topCauses : nonCostOps?.topCauses ?? [];
  const maxCause = Math.max(1, ...causesList.map(([, count]) => count));

  return (
    <div className="animate-fade-up space-y-5">
      {/* 驾驶舱顶部标题与范围切换 */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#0284C7] uppercase">
              Executive & Delivery Cockpit
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-[11.5px] font-medium text-[#64748B]">交期风险看板</span>
          </div>
          <h1 className="mt-0.5 text-[22px] font-semibold tracking-tight text-[#0F172A]">经营驾驶舱</h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#64748B] tabular-nums">
            <span>
              今天 {fmtDateFull(now)}（周{WEEK[new Date(todayKey).getDay()]}）
            </span>
            <span>·</span>
            <span>交期前 3 天预警、过交期未发完标红</span>
            <span>·</span>
            <Link href="/tasks?view=逾期" className="link">
              跟进任务 · 逾期
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 shadow-[0_1px_1px_rgba(15,23,42,0.03)]">
            <Link
              href="/"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                !mine ? "bg-[#0F172A] text-white" : "text-slate-600 hover:text-[#0F172A]"
              }`}
            >
              全部订单
            </Link>
            <Link
              href="/?mine=1"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                mine ? "bg-[#0F172A] text-white" : "text-slate-600 hover:text-[#0F172A]"
              }`}
            >
              只看我负责的
            </Link>
          </div>
          {u.canSeeCost && (
            <Link href="/finance" className="btn btn-sm">
              对账结算总览
            </Link>
          )}
          {u.canSeeCost && (
            <Link href="/analytics" className="btn btn-sm">
              经营明细分析
            </Link>
          )}
          {canWriteOrder && (
            <Link href="/orders/new" className="btn btn-sm btn-primary">
              + 新建订单
            </Link>
          )}
        </div>
      </div>

      {sp.err && <div className="err">⚠ {sp.err}</div>}

      {/* 第一层：核心经营指标（仅老板 / 财务可见，严格 cost:read 隔离） */}
      {execData && (
        <section aria-label="核心经营指标" className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="kpi-card">
            <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
              <span>有效订单总销售额</span>
              <span className="rounded bg-[#E0F2FE] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#0284C7]">
                REV
              </span>
            </div>
            <div className="mt-2 text-[26px] leading-tight font-bold tracking-tight text-[#0F172A] tabular-nums">
              ¥ {fmtNum(execData.totalRevenue)}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-[#64748B] tabular-nums">
              <span>累计有效订单 {execData.orderCount} 单</span>
              <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 font-medium text-[#10B981]">
                毛利约 ¥ {fmtNum(execData.grossProfit)}
              </span>
            </div>
          </div>

          <div className="kpi-card">
            <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
              <span>综合估算毛利率</span>
              <span className="font-mono text-[11px] text-[#0284C7] tabular-nums">GM%</span>
            </div>
            <div className="mt-2 text-[26px] leading-tight font-bold tracking-tight text-[#0284C7] tabular-nums">
              {execData.grossMargin.toFixed(1)}%
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0284C7] to-[#0EA5E9]"
                style={{ width: `${Math.min(100, Math.max(0, execData.grossMargin))}%` }}
              />
            </div>
            <div className="mt-1.5 text-[11.5px] text-slate-400">基于已录采购进价 / 表价核算</div>
          </div>

          <div className="kpi-card">
            <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
              <span>交期准时率</span>
              <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#10B981] tabular-nums">
                OTD
              </span>
            </div>
            <div className="mt-2 text-[26px] leading-tight font-bold tracking-tight text-[#0F172A] tabular-nums">
              {execData.onTimeRate.toFixed(1)}%
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-[#64748B] tabular-nums">
              <span>
                按时发齐 {execData.onTimeFinished}/{execData.finishedChecked} 单
              </span>
              <span>平均制单 {execData.avgMakeHrs.toFixed(1)}h</span>
            </div>
          </div>

          <div className="kpi-card">
            <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
              <span>技术服务与线索转化</span>
              <span className="font-mono text-[11px] text-slate-400">LAB & CRM</span>
            </div>
            <div className="mt-2 text-[26px] leading-tight font-bold tracking-tight text-[#0F172A] tabular-nums">
              {execData.expPassRate.toFixed(0)}%{" "}
              <span className="text-xs font-normal text-[#64748B]">实验通过</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-[#64748B] tabular-nums">
              <span>有效方案 {execData.schemesCount} 份</span>
              <span>
                问题闭环 {execData.issueSolveRate.toFixed(0)}% · 线索 {execData.inquiryConverted}/{execData.inquiryTotal}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 第二层：交期风控与异常预警（6 卡片） */}
      <section aria-label="交期风险预警" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {riskKpi(overdue.length, "已逾期未发完", "red", "/orders?tab=%E9%80%BE%E6%9C%9F")}
        {riskKpi(soon.length, "3 天内到期", "yel", "/orders?tab=%E8%BF%9B%E8%A1%8C%E4%B8%AD")}
        {riskKpi(today.length, "今天到交期", "", `/?${mine ? "mine=1&" : ""}day=${todayKey}`)}
        {riskKpi(waiting.length, "待客户确认", "yel", "/orders?tab=%E5%BE%85%E5%AE%A2%E6%88%B7%E7%A1%AE%E8%AE%A4")}
        {riskKpi(unmade.length, `接单超 ${UNMADE_HOURS} 小时未制单`, "red", "/orders?tab=%E5%B7%B2%E6%8E%A5%E5%8D%95")}
        {riskKpi(openIssues, "生产问题待处理", "red", "/issues")}
      </section>

      {/* 第三层：非对称主视图 — 左：风险订单表（table[0]）；右：趋势 / 履约漏斗 */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="card overflow-x-auto p-0 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="card-title mb-0">需要处理的订单（按紧急程度排序）</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#64748B] tabular-nums">
                {riskList.length} 单需关注
              </span>
            </div>
            <Link href="/orders" className="link text-xs">
              查看全部订单 →
            </Link>
          </div>

          <table className="tbl">
            <thead>
              <tr>
                <th>订单号</th>
                <th>客户 / 收货工厂</th>
                <th>胶膜 / 压胶条型号</th>
                <th>交期</th>
                <th>状态</th>
                <th>跟单</th>
                <th>卡在哪</th>
              </tr>
            </thead>
            <tbody>
              {riskList.map(({ o, r, h }) => {
                const isRed = r.level === "red" || h > UNMADE_HOURS;
                return (
                  <tr
                    key={o.id}
                    className={
                      isRed ? "border-l-[3px] border-l-[#EF4444]" : "border-l-[3px] border-l-[#F59E0B]"
                    }
                  >
                    <td className="whitespace-nowrap">
                      <Link href={`/orders/${o.id}`} className="link font-mono font-semibold whitespace-nowrap">
                        {o.no}
                      </Link>
                    </td>
                    <td>
                      <span className="font-medium text-[#0F172A]">{o.customer.name}</span>
                      {o.factory && <div className="sub">→ {o.factory.name}</div>}
                    </td>
                    <td>
                      {o.items.length ? (
                        o.items.map((i) => (
                          <div key={i.id} className="whitespace-nowrap">
                            <span className="font-mono font-medium text-[#0F172A]">{i.modelCode}</span>{" "}
                            <span className="sub font-mono">{spec(i)}</span>
                          </div>
                        ))
                      ) : (
                        <span className="sub">未制单</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {r.level && (
                        <span className={`badge ${r.level === "red" ? "b-red" : "b-yel"}`}>{r.label}</span>
                      )}
                      <div className="sub mt-0.5 tabular-nums">{fmtDate(o.dueDate)}</div>
                    </td>
                    <td className="whitespace-nowrap">
                      <span className={`badge ${statusColor[o.status]}`}>{o.status}</span>
                    </td>
                    <td className="whitespace-nowrap text-slate-700">{o.follower?.name ?? "—"}</td>
                    <td className={`text-[13px] ${h > UNMADE_HOURS ? "font-medium text-[#EF4444]" : "text-slate-600"}`}>
                      {stuckAt(o, now)}
                    </td>
                  </tr>
                );
              })}
              {!riskList.length && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                    当前无交期风险订单，全部履约节奏正常
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="space-y-4 lg:col-span-4">
          {execData ? (
            <>
              <div className="card">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="card-title mb-0">月度订单销售额趋势（近 6 个月）</h2>
                  <span className="sub">单位：元</span>
                </div>
                {execData.months.length ? (
                  <div
                    className="grid h-44 items-end gap-2.5 pt-3"
                    style={{ gridTemplateColumns: `repeat(${execData.months.length}, minmax(0, 1fr))` }}
                  >
                    {execData.months.map((m, idx) => {
                      const isLatest = idx === execData.months.length - 1;
                      return (
                        <div key={m.ym} className="group flex h-full flex-col items-center justify-end gap-1">
                          <div className="text-[10.5px] font-medium text-slate-600 tabular-nums">
                            ¥{fmtNum(m.revenue, 0)}
                          </div>
                          <div
                            className={`w-full max-w-11 rounded-t-md transition-all duration-150 ${
                              isLatest
                                ? "bg-[#0284C7] group-hover:bg-[#0369A1]"
                                : "bg-[#0EA5E9]/30 group-hover:bg-[#0EA5E9]/65"
                            }`}
                            style={{ height: `${Math.max(8, (m.revenue / maxMonthRev) * 100)}%` }}
                          />
                          <div className="text-center">
                            <div className="font-mono text-[11px] font-medium text-[#0F172A] tabular-nums">
                              {m.ym.slice(2)}
                            </div>
                            <div className="text-[10px] text-[#64748B] tabular-nums">{m.orders} 单</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-10 text-center text-xs text-slate-400">暂无月度营收数据</div>
                )}
              </div>

              <div className="card">
                <h2 className="card-title">履约状态漏斗分布</h2>
                <div className="space-y-2">
                  {execData.funnel.map((row) => (
                    <div key={row.stage} className="flex items-center gap-2.5 text-xs">
                      <div className="w-20 shrink-0 text-slate-600">{row.stage}</div>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#0284C7]"
                          style={{ width: `${row.count ? Math.max(6, (row.count / maxFunnel) * 100) : 0}%` }}
                        />
                      </div>
                      <div className="w-7 shrink-0 text-right font-semibold text-[#0F172A] tabular-nums">
                        {row.count}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            nonCostOps && (
              <>
                <div className="card">
                  <h2 className="card-title">在办订单阶段分布</h2>
                  <div className="space-y-2.5">
                    {nonCostOps.openOrderStages.map((row) => {
                      const maxStage = Math.max(1, ...nonCostOps.openOrderStages.map((x) => x.count));
                      return (
                        <div key={row.stage} className="flex items-center gap-2.5 text-xs">
                          <div className="w-20 shrink-0 text-slate-600">{row.stage}</div>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#0284C7]"
                              style={{ width: `${row.count ? Math.max(6, (row.count / maxStage) * 100) : 0}%` }}
                            />
                          </div>
                          <div className="w-7 shrink-0 text-right font-semibold text-[#0F172A] tabular-nums">
                            {row.count}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="card space-y-3">
                  <h2 className="card-title mb-0">协同待办概览</h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      href="/tasks"
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 transition-colors hover:border-[#CBD5E1]"
                    >
                      <div className="text-xl font-bold text-[#0F172A] tabular-nums">{nonCostOps.openTasks}</div>
                      <div className="sub mt-0.5">在办跟进任务</div>
                    </Link>
                    <Link
                      href="/inquiries"
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 transition-colors hover:border-[#CBD5E1]"
                    >
                      <div className="text-xl font-bold text-[#0284C7] tabular-nums">
                        {nonCostOps.activeInquiries}
                      </div>
                      <div className="sub mt-0.5">跟进中官网线索</div>
                    </Link>
                  </div>
                </div>
              </>
            )
          )}
        </div>
      </div>

      {/* 第四层：未来 14 天发货排期 + 客户贡献 / 问题根因与业绩 */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className={`card ${execData ? "lg:col-span-5" : "lg:col-span-8"}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="card-title mb-0">未来 14 天发货排期（点击柱体查看当天明细）</h2>
            <span className="sub">按交期统计未发完订单数</span>
          </div>
          <div
            className="grid h-44 items-end gap-1.5 pt-2"
            style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}
          >
            {days.map((d) => {
              const n = byDay.get(d)?.length ?? 0;
              const dt = new Date(d);
              const isToday = d === todayKey;
              const isSel = selDay === d;
              return (
                <Link
                  key={d}
                  href={`/?${mine ? "mine=1&" : ""}day=${d}`}
                  className="group flex h-full flex-col items-center justify-end gap-1"
                >
                  <span
                    className={`text-[11px] font-medium tabular-nums ${
                      isSel ? "text-[#0284C7]" : "text-slate-500"
                    }`}
                  >
                    {n || ""}
                  </span>
                  <div
                    className={`w-full rounded-t-md transition-all duration-150 ${
                      isSel
                        ? "bg-[#0284C7] shadow-sm"
                        : isToday
                          ? "bg-[#0F172A] group-hover:bg-[#0284C7]"
                          : "bg-[#0EA5E9]/25 group-hover:bg-[#0284C7]/70"
                    }`}
                    style={{ height: `${(n / maxDayOrders) * 100}%`, minHeight: n ? 6 : 2 }}
                  />
                  <span
                    className={`text-center text-[10px] leading-tight tabular-nums ${
                      isToday ? "font-semibold text-[#0284C7]" : "text-[#64748B]"
                    }`}
                  >
                    {d.slice(5).replace("-", "/")}
                    <br />
                    {isToday ? "今天" : `周${WEEK[dt.getDay()]}`}
                  </span>
                </Link>
              );
            })}
          </div>
          {selDay && (
            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="mb-2 flex items-center justify-between text-[13px] font-semibold text-[#0F172A]">
                <span>{selDay} 交期的订单</span>
                <span className="sub font-normal tabular-nums">{(byDay.get(selDay) ?? []).length} 单</span>
              </div>
              <ul className="space-y-1.5 text-[13px]">
                {(byDay.get(selDay) ?? []).map(({ o }) => {
                  const sh = shippedByItem(o);
                  return (
                    <li key={o.id} className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/orders/${o.id}`} className="link font-mono font-semibold">
                        {o.no}
                      </Link>
                      <span>· {o.customer.name} ·</span>
                      <span className="font-mono text-slate-600">
                        {o.items
                          .map((i) => `${i.modelCode} ${fmtNum(i.qty - (sh.get(i.id) ?? 0))}${i.unit}`)
                          .join("、") || "未制单"}
                      </span>
                      <span className={`badge ${statusColor[o.status]}`}>{o.status}</span>
                      <span className="sub">跟单：{o.follower?.name ?? "—"}</span>
                    </li>
                  );
                })}
                {!(byDay.get(selDay) ?? []).length && <li className="sub">当天没有待发订单</li>}
              </ul>
            </div>
          )}
          <p className="sub mt-2.5">提前识别发货高峰日，提早协调供应商排产或与客户沟通分批交货。</p>
        </div>

        {execData && (
          <div className="card lg:col-span-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="card-title mb-0">客户销售额贡献 Top 5</h2>
              <Link href="/customers" className="link text-xs">
                全部客户 →
              </Link>
            </div>
            <div className="space-y-3">
              {execData.topCustomers.slice(0, 5).map((c, idx) => (
                <div key={c.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                        {idx + 1}
                      </span>
                      <Link href={`/customers/${c.id}`} className="link truncate font-medium">
                        {c.name}
                      </Link>
                      <span className="sub shrink-0">{c.orders} 单</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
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
              {!execData.topCustomers.length && (
                <div className="py-8 text-center text-xs text-slate-400">暂无客户订单数据</div>
              )}
            </div>
          </div>
        )}

        <div className={`space-y-4 ${execData ? "lg:col-span-3" : "lg:col-span-4"}`}>
          <div className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="card-title mb-0">生产问题根因分布</h2>
              <Link href="/issues" className="link text-xs">
                问题库 →
              </Link>
            </div>
            <div className="space-y-2.5">
              {causesList.map(([label, n]) => (
                <div key={label} className="flex items-center gap-2.5 text-xs">
                  <div className="w-20 truncate text-slate-600">{label}</div>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#F59E0B]"
                      style={{ width: `${(n / maxCause) * 100}%` }}
                    />
                  </div>
                  <div className="w-6 text-right font-semibold text-[#0F172A] tabular-nums">{n}</div>
                </div>
              ))}
              {!causesList.length && (
                <div className="py-4 text-center text-xs text-slate-400">暂无生产问题记录</div>
              )}
            </div>
          </div>

          {execData && (
            <div className="card">
              <h2 className="card-title">业务员业绩汇总</h2>
              <div className="space-y-2">
                {execData.salesReps.map((s) => (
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
                {!execData.salesReps.length && (
                  <div className="py-4 text-center text-xs text-slate-400">暂无业务业绩记录</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
