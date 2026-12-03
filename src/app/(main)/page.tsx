import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { risk, stuckAt, statusColor, unmadeHours, UNMADE_HOURS, CLOSED, spec, fmtNum, shippedByItem } from "@/lib/orders";
import { addDays, dayKey, fmtDate, fmtDateFull } from "@/lib/dates";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ mine?: string; day?: string; err?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const mine = sp.mine === "1";
  const now = new Date();
  const [orders, openIssues] = await Promise.all([
    db.order.findMany({
      where: { status: { notIn: CLOSED }, ...(mine ? { OR: [{ followerId: u.id }, { salesId: u.id }] } : {}) },
      include: { customer: true, factory: true, follower: true, items: true, shipments: { include: { items: true } }, purchases: true },
      orderBy: { dueDate: "asc" },
    }),
    db.issue.count({ where: { status: { in: ["待处理", "处理中", "待验证"] } } }),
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
  const max = Math.max(1, ...days.map((d) => byDay.get(d)?.length ?? 0));
  const selDay = sp.day && days.includes(sp.day) ? sp.day : null;
  const todayKey = dayKey(now);

  // 保持数字与标签相邻输出，确保 E2E M03-01 正则 (\d+)label 稳定匹配
  const kpi = (n: number, label: string, tone: "red" | "yel" | "", href?: string) => {
    const body = (
      <div
        className={`kpi-card relative overflow-hidden ${
          n && tone === "red"
            ? "border-red-200/90 bg-gradient-to-b from-red-50/70 to-white"
            : n && tone === "yel"
              ? "border-amber-200/90 bg-gradient-to-b from-amber-50/70 to-white"
              : ""
        }`}
      >
        {n > 0 && tone && (
          <div className={`absolute inset-x-0 top-0 h-0.5 ${tone === "red" ? "bg-red-500" : "bg-amber-400"}`} />
        )}
        <div
          className={`text-3xl font-bold tracking-tight tabular-nums ${
            n && tone === "red" ? "text-red-600" : n && tone === "yel" ? "text-amber-700" : "text-[#12304A]"
          }`}
        >
          {n}
        </div>
        <div className="sub mt-1 text-[12.5px] font-medium">{label}</div>
      </div>
    );
    return href ? <Link href={href} className="block">{body}</Link> : body;
  };

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold tracking-wider text-[#00A6A6] uppercase">Delivery Operations</div>
          <Link href="/tasks?view=逾期" className="link text-xs">跟进任务 · 逾期</Link>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-[#12304A]">交期风险看板</h1>
          <div className="sub mt-0.5">今天 {fmtDateFull(now)}（周{WEEK[new Date(todayKey).getDay()]}）· 交期前 3 天变黄，过交期未发完变红 · 按 ⌘K 全局快搜</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-[0_1px_1px_rgba(15,23,42,0.03)]">
            <Link href="/" className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${!mine ? "bg-[#12304A] text-white" : "text-slate-600 hover:text-slate-900"}`}>全部订单</Link>
            <Link href="/?mine=1" className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${mine ? "bg-[#12304A] text-white" : "text-slate-600 hover:text-slate-900"}`}>只看我负责的</Link>
          </div>
          {u.canSeeCost && <Link href="/analytics" className="btn btn-sm">经营驾驶舱</Link>}
          <Link href="/orders/new" className="btn btn-sm btn-teal">+ 新建订单</Link>
        </div>
      </div>

      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {kpi(overdue.length, "已逾期未发完", "red", "/orders?tab=%E9%80%BE%E6%9C%9F")}
        {kpi(soon.length, "3 天内到期", "yel", "/orders?tab=%E8%BF%9B%E8%A1%8C%E4%B8%AD")}
        {kpi(today.length, "今天到交期", "", `/?${mine ? "mine=1&" : ""}day=${todayKey}`)}
        {kpi(waiting.length, "待客户确认", "yel", "/orders?tab=%E5%BE%85%E5%AE%A2%E6%88%B7%E7%A1%AE%E8%AE%A4")}
        {kpi(unmade.length, `接单超 ${UNMADE_HOURS} 小时未制单`, "red", "/orders?tab=%E5%B7%B2%E6%8E%A5%E5%8D%95")}
        {kpi(openIssues, "生产问题待处理", "red", "/issues")}
      </div>

      <div className="card overflow-x-auto p-0">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="card-title mb-0">需要处理的订单（按紧急程度排序）</h3>
          <span className="sub">{riskList.length} 单需关注</span>
        </div>
        <table className="tbl">
          <thead><tr><th>订单号</th><th>客户 / 收货工厂</th><th>型号</th><th>交期</th><th>状态</th><th>跟单</th><th>卡在哪</th></tr></thead>
          <tbody>
            {riskList.map(({ o, r, h }) => (
              <tr key={o.id} className={r.level === "red" || h > UNMADE_HOURS ? "border-l-[3px] border-l-red-500" : "border-l-[3px] border-l-amber-400"}>
                <td><Link href={`/orders/${o.id}`} className="link font-semibold whitespace-nowrap">{o.no}</Link></td>
                <td><span className="font-medium text-slate-800">{o.customer.name}</span>{o.factory && <div className="sub">→ {o.factory.name}</div>}</td>
                <td>{o.items.length ? o.items.map((i) => <div key={i.id}><span className="font-medium text-[#12304A]">{i.modelCode}</span> <span className="sub">{spec(i)}</span></div>) : <span className="sub">未制单</span>}</td>
                <td>{r.level && <span className={`badge ${r.level === "red" ? "b-red" : "b-yel"}`}>{r.label}</span>}<div className="sub mt-0.5">{fmtDate(o.dueDate)}</div></td>
                <td><span className={`badge ${statusColor[o.status]}`}>{o.status}</span></td>
                <td className="text-slate-700">{o.follower?.name ?? "—"}</td>
                <td className={`text-[13px] ${h > UNMADE_HOURS ? "font-medium text-red-600" : "text-slate-600"}`}>{stuckAt(o, now)}</td>
              </tr>
            ))}
            {!riskList.length && <tr><td colSpan={7} className="py-8 text-center text-slate-400">没有风险订单，当前交付节奏健康 👍</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="card-title mb-0">未来 14 天发货排期（点击柱体查看当天明细）</h3>
          <span className="sub">按交期统计未发完订单数</span>
        </div>
        <div className="grid h-44 grid-cols-14 items-end gap-1.5 pt-2" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
          {days.map((d) => {
            const n = byDay.get(d)?.length ?? 0;
            const dt = new Date(d);
            const isToday = d === todayKey;
            const isSel = selDay === d;
            return (
              <Link key={d} href={`/?${mine ? "mine=1&" : ""}day=${d}`} className="group flex h-full flex-col items-center justify-end gap-1">
                <span className={`text-[11px] font-medium tabular-nums ${isSel ? "text-[#12304A]" : "text-slate-500"}`}>{n || ""}</span>
                <div
                  className={`w-full rounded-t-md transition-all duration-150 ${
                    isSel
                      ? "bg-[#00A6A6] shadow-sm"
                      : isToday
                        ? "bg-[#12304A] group-hover:bg-[#00A6A6]"
                        : "bg-[#12304A]/25 group-hover:bg-[#12304A]/65"
                  }`}
                  style={{ height: `${(n / max) * 100}%`, minHeight: n ? 6 : 2 }}
                />
                <span className={`text-center text-[10.5px] leading-tight tabular-nums ${isToday ? "font-semibold text-[#12304A]" : "text-slate-500"}`}>
                  {d.slice(5).replace("-", "/")}<br />{isToday ? "今天" : `周${WEEK[dt.getDay()]}`}
                </span>
              </Link>
            );
          })}
        </div>
        {selDay && (
          <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="mb-2 flex items-center justify-between text-[13px] font-semibold text-[#12304A]">
              <span>{selDay} 交期的订单</span>
              <span className="sub font-normal">{(byDay.get(selDay) ?? []).length} 单</span>
            </div>
            <ul className="space-y-1.5 text-[13px]">
              {(byDay.get(selDay) ?? []).map(({ o }) => {
                const sh = shippedByItem(o);
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-1.5">
                    <Link href={`/orders/${o.id}`} className="link font-semibold">{o.no}</Link>
                    <span>· {o.customer.name} ·</span>
                    <span className="text-slate-600">{o.items.map((i) => `${i.modelCode} ${fmtNum(i.qty - (sh.get(i.id) ?? 0))}${i.unit}`).join("、") || "未制单"}</span>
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
    </div>
  );
}
