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
  const orders = await db.order.findMany({
    where: { status: { notIn: CLOSED }, ...(mine ? { OR: [{ followerId: u.id }, { salesId: u.id }] } : {}) },
    include: { customer: true, factory: true, follower: true, items: true, shipments: { include: { items: true } }, purchases: true },
    orderBy: { dueDate: "asc" },
  });
  const openIssues = await db.issue.count({ where: { status: { in: ["待处理", "处理中", "待验证"] } } });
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

  const kpi = (n: number, label: string, tone: string) => (
    <div className={`rounded-xl border p-4 ${n && tone === "red" ? "border-red-200 bg-red-50" : n && tone === "yel" ? "border-amber-200 bg-amber-50" : "border-gray-200 bg-white"}`}>
      <div className={`text-3xl font-bold ${n && tone === "red" ? "text-red-600" : n && tone === "yel" ? "text-amber-700" : ""}`}>{n}</div>
      <div className="sub mt-0.5 text-[13px]">{label}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">交期风险看板</h1>
          <div className="sub">今天 {fmtDateFull(now)}（周{WEEK[new Date(dayKey(now)).getDay()]}）· 交期前 3 天变黄，过交期未发完变红</div>
        </div>
        <div className="flex gap-2">
          <Link href="/" className={`btn btn-sm ${!mine ? "btn-primary" : ""}`}>全部订单</Link>
          <Link href="/?mine=1" className={`btn btn-sm ${mine ? "btn-primary" : ""}`}>只看我负责的</Link>
          <Link href="/orders/new" className="btn btn-sm">+ 新建订单</Link>
        </div>
      </div>

      {sp.err && <div className="err">⚠ {sp.err}</div>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {kpi(overdue.length, "已逾期未发完", "red")}
        {kpi(soon.length, "3 天内到期", "yel")}
        {kpi(today.length, "今天到交期", "")}
        {kpi(waiting.length, "待客户确认", "yel")}
        {kpi(unmade.length, `接单超 ${UNMADE_HOURS} 小时未制单`, "red")}
        <Link href="/issues">{kpi(openIssues, "生产问题待处理", "red")}</Link>
      </div>

      <div className="card overflow-x-auto">
        <h3 className="card-title">需要处理的订单（按紧急程度排序）</h3>
        <table className="tbl">
          <thead><tr><th>订单号</th><th>客户 / 收货工厂</th><th>型号</th><th>交期</th><th>状态</th><th>跟单</th><th>卡在哪</th></tr></thead>
          <tbody>
            {riskList.map(({ o, r, h }) => (
              <tr key={o.id} className={r.level === "red" || h > UNMADE_HOURS ? "border-l-4 border-l-red-500" : "border-l-4 border-l-amber-400"}>
                <td><Link href={`/orders/${o.id}`} className="link font-medium whitespace-nowrap">{o.no}</Link></td>
                <td>{o.customer.name}{o.factory && <div className="sub">→ {o.factory.name}</div>}</td>
                <td>{o.items.length ? o.items.map((i) => <div key={i.id}>{i.modelCode} <span className="sub">{spec(i)}</span></div>) : <span className="sub">未制单</span>}</td>
                <td>{r.level && <span className={`badge ${r.level === "red" ? "b-red" : "b-yel"}`}>{r.label}</span>}<div className="sub">{fmtDate(o.dueDate)}</div></td>
                <td><span className={`badge ${statusColor[o.status]}`}>{o.status}</span></td>
                <td>{o.follower?.name ?? "—"}</td>
                <td className={`text-[13px] ${h > UNMADE_HOURS ? "font-medium text-red-600" : ""}`}>{stuckAt(o, now)}</td>
              </tr>
            ))}
            {!riskList.length && <tr><td colSpan={7} className="py-6 text-center text-gray-400">没有风险订单 👍</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3 className="card-title">未来 14 天发货排期（按交期统计未发完的订单数，点柱子查看当天订单）</h3>
        <div className="grid h-40 grid-cols-14 items-end gap-1.5" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
          {days.map((d) => {
            const n = byDay.get(d)?.length ?? 0;
            const dt = new Date(d);
            return (
              <Link key={d} href={`/?${mine ? "mine=1&" : ""}day=${d}`} className="flex h-full flex-col items-center justify-end gap-1">
                <span className="text-[11px] text-gray-500">{n || ""}</span>
                <div className={`w-full rounded-t ${selDay === d ? "bg-blue-600" : "bg-blue-300 hover:bg-blue-400"}`} style={{ height: `${(n / max) * 100}%`, minHeight: n ? 4 : 0 }} />
                <span className="text-center text-[11px] leading-tight text-gray-500">{d.slice(5).replace("-", "/")}<br />周{WEEK[dt.getDay()]}</span>
              </Link>
            );
          })}
        </div>
        {selDay && (
          <div className="mt-3 border-t pt-3">
            <div className="mb-2 text-[13px] font-medium">{selDay} 交期的订单</div>
            <ul className="space-y-1 text-[13px]">
              {(byDay.get(selDay) ?? []).map(({ o }) => {
                const sh = shippedByItem(o);
                return (
                  <li key={o.id}>
                    <Link href={`/orders/${o.id}`} className="link">{o.no}</Link> · {o.customer.name} · {o.items.map((i) => `${i.modelCode} ${fmtNum(i.qty - (sh.get(i.id) ?? 0))}${i.unit}`).join("、") || "未制单"} · <span className={`badge ${statusColor[o.status]}`}>{o.status}</span> · {o.follower?.name ?? "—"}
                  </li>
                );
              })}
              {!(byDay.get(selDay) ?? []).length && <li className="sub">当天没有订单</li>}
            </ul>
          </div>
        )}
        <p className="sub mt-2">提前看到哪几天发货集中，就可以提前调人或和客户协商分批发。暂不设每日上限。</p>
      </div>
    </div>
  );
}
