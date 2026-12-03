import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { computeReminders, KIND_ORDER, CONFIRM_WAIT_HOURS, PURCHASE_WAIT_HOURS, SIGN_WAIT_DAYS } from "@/lib/reminders";
import { UNMADE_HOURS } from "@/lib/orders";

export default async function RemindersPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const u = await requireUser();
  const all = (await searchParams).all === "1";
  const list = (await computeReminders()).filter((r) => all || r.ownerIds.includes(u.id));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">提醒中心</h1>
          <p className="sub">系统按规则实时计算，处理掉对应的事情后提醒会自动消失。{u.isAdmin && <Link href="/settings/notify" className="link ml-1">设置企业微信推送 →</Link>}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/tasks" className="btn btn-sm">跟进任务</Link>
          <Link href="/reminders" className={`btn btn-sm ${!all ? "btn-primary" : ""}`}>我负责的</Link>
          <Link href="/reminders?all=1" className={`btn btn-sm ${all ? "btn-primary" : ""}`}>全部</Link>
        </div>
      </div>
      {!list.length && <div className="card text-center text-gray-400">{all ? "现在没有需要处理的提醒 👍" : "你负责的事情都处理好了 👍"}</div>}
      {KIND_ORDER.map((kind) => {
        const g = list.filter((r) => r.kind === kind);
        if (!g.length) return null;
        return (
          <div key={kind} className="card">
            <h3 className="card-title">{kind}（{g.length}）</h3>
            <ul className="divide-y divide-gray-100">
              {g.map((r) => (
                <li key={r.key} className={`flex flex-wrap items-center justify-between gap-2 py-2 pl-3 text-[13px] ${r.level === "red" ? "border-l-4 border-l-red-500" : "border-l-4 border-l-amber-400"}`}>
                  <div><Link href={r.href} className="link font-medium">{r.title}</Link>{r.detail && <div className="sub">{r.detail}</div>}</div>
                  <div className="flex items-center gap-2">
                    <span className="sub">负责：{r.ownerNames}</span>
                    {!r.key.startsWith("task:") && (u.isAdmin || r.ownerIds.includes(u.id)) && (!r.href.startsWith("/finance") || u.canSeeCost) && <Link href={`/tasks?source=${encodeURIComponent(r.key)}`} className="btn btn-sm">分派任务</Link>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <div className="card sub space-y-1">
        <div className="font-medium text-gray-700">提醒规则</div>
        <div>订单逾期：过了交期还没全部发货 · 3 天内到期：交期前 3 天 · 接单未制单：超过 {UNMADE_HOURS} 小时</div>
        <div>客户未确认：确认单发出超过 {CONFIRM_WAIT_HOURS} 小时 · 未下采购：客户确认超过 {PURCHASE_WAIT_HOURS} 小时 · 未签收：全部发货后 {SIGN_WAIT_DAYS} 天还有批次没签收</div>
        <div>生产问题：所有没解决的问题；紧急、待处理、超过答复日期的标红</div>
      </div>
    </div>
  );
}
