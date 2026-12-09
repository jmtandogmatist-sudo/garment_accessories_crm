import Link from "next/link";
import { requireUser } from "@/lib/auth";
import {
  computeReminders,
  KIND_ORDER,
  CONFIRM_WAIT_HOURS,
  PURCHASE_WAIT_HOURS,
  SIGN_WAIT_DAYS,
} from "@/lib/reminders";
import { UNMADE_HOURS } from "@/lib/orders";

export default async function RemindersPage({
  searchParams,
}: {
  searchParams: Promise<{ all?: string }>;
}) {
  const u = await requireUser();
  const all = (await searchParams).all === "1";
  const list = (await computeReminders()).filter((r) => all || r.ownerIds.includes(u.id));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">我的待办与提醒</h1>
          <p className="sub mt-0.5 tabular-nums">
            共 {list.length} 条待办提醒，按业务规则实时计算，处置完成后自动消除。
            {u.isAdmin && (
              <Link href="/settings/notify" className="link ml-1.5">
                设置企业微信推送 →
              </Link>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/tasks" className="btn btn-sm">
            跟进任务
          </Link>
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5">
            <Link
              href="/reminders"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                !all ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              我负责的
            </Link>
            <Link
              href="/reminders?all=1"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                all ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              全部
            </Link>
          </div>
        </div>
      </div>

      {!list.length && (
        <div className="card py-10 text-center text-sm text-[#64748B]">
          {all ? "当前没有需要处理的业务提醒" : "您负责的事项已全部处理完成"}
        </div>
      )}

      {KIND_ORDER.map((kind) => {
        const g = list.filter((r) => r.kind === kind);
        if (!g.length) return null;
        return (
          <div key={kind} className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
              <h3 className="card-title mb-0 tabular-nums">
                {kind}（{g.length}）
              </h3>
            </div>
            <ul className="divide-y divide-slate-100">
              {g.map((r) => (
                <li
                  key={r.key}
                  className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px] transition-colors hover:bg-[#F8FAFC] ${
                    r.level === "red"
                      ? "border-l-[3px] border-l-[#EF4444]"
                      : "border-l-[3px] border-l-[#F59E0B]"
                  }`}
                >
                  <div>
                    <Link href={r.href} className="link font-medium">
                      {r.title}
                    </Link>
                    {r.detail && <div className="sub mt-0.5">{r.detail}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="sub">负责：{r.ownerNames}</span>
                    {!r.key.startsWith("task:") &&
                      (u.isAdmin || r.ownerIds.includes(u.id)) &&
                      (!r.href.startsWith("/finance") || u.canSeeCost) && (
                        <Link
                          href={`/tasks?source=${encodeURIComponent(r.key)}`}
                          className="btn btn-sm"
                        >
                          分派任务
                        </Link>
                      )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      <div className="card sub space-y-1">
        <div className="font-medium text-[#0F172A]">提醒触发规则</div>
        <div>
          订单逾期：过了交期还没全部发货 · 3 天内到期：交期前 3 天 · 接单未制单：超过 {UNMADE_HOURS} 小时
        </div>
        <div>
          客户未确认：确认单发出超过 {CONFIRM_WAIT_HOURS} 小时 · 未下采购：客户确认超过{" "}
          {PURCHASE_WAIT_HOURS} 小时 · 未签收：全部发货后 {SIGN_WAIT_DAYS} 天还有批次没签收
        </div>
        <div>生产问题：所有未解决的问题；紧急、待处理、超过答复日期标红提示</div>
      </div>
    </div>
  );
}
