import Link from "next/link";
import { assignTask, progressTask } from "@/actions/tasks";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, dayDiff, dayKey, fmtDateTime } from "@/lib/dates";
import { computeReminders } from "@/lib/reminders";

export default async function Tasks({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; id?: string; err?: string; view?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const [tasks, users, sources] = await Promise.all([
    db.workTask.findMany({
      where: user.isAdmin ? {} : { OR: [{ ownerId: user.id }, { assignedBy: user.id }] },
      include: { events: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    }),
    db.user.findMany({
      select: { id: true, name: true, active: true, roles: true },
      orderBy: { name: "asc" },
    }),
    sp.source ? computeReminders() : [],
  ]);

  const source = sources.find(
    (r) =>
      r.key === sp.source &&
      !r.key.startsWith("task:") &&
      (user.isAdmin || r.ownerIds.includes(user.id)) &&
      (user.canSeeCost || !r.href.startsWith("/finance")),
  );
  const visible = tasks.filter((t) => user.canSeeCost || !t.sourceHref.startsWith("/finance"));
  const now = new Date();
  const counts = [
    ["待处理", visible.filter((t) => t.status === "待处理").length, "border-t-[#0284C7]"],
    ["处理中", visible.filter((t) => t.status === "处理中").length, "border-t-[#0EA5E9]"],
    ["待验证", visible.filter((t) => t.status === "待验证").length, "border-t-[#F59E0B]"],
    [
      "逾期",
      visible.filter((t) => t.status !== "已验证" && dayDiff(t.dueDate, now) < 0).length,
      "border-t-[#EF4444]",
    ],
    ["已验证", visible.filter((t) => t.status === "已验证").length, "border-t-[#10B981]"],
  ] as const;

  const rows = sp.id
    ? visible.filter((t) => String(t.id) === sp.id)
    : visible.filter((t) =>
        sp.view === "逾期"
          ? t.status !== "已验证" && dayDiff(t.dueDate, now) < 0
          : sp.view
            ? t.status === sp.view
            : t.status !== "已验证",
      );

  const name = (id: number) => users.find((u) => u.id === id)?.name ?? "已离职人员";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">跟进任务</h1>
          <p className="sub mt-0.5">从提醒中心或生产问题分派并闭环追踪处理进度与验证结果。</p>
        </div>
        <Link href="/reminders?all=1" className="btn btn-sm">
          提醒中心
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5">
        {counts.map(([label, count, top]) => {
          const active = sp.view === label;
          return (
            <Link
              className={`block rounded-xl border border-t-2 px-3.5 py-2.5 transition-all ${top} ${
                active
                  ? "border-[#0284C7] bg-[#F0F9FF]/75 shadow-[0_1px_2px_rgba(2,132,199,0.1)]"
                  : "border-[#E2E8F0] bg-white hover:border-slate-300"
              }`}
              key={label}
              href={`/tasks?view=${label}`}
            >
              <div className="text-[11.5px] font-medium text-[#64748B]">{label}</div>
              <div
                className={`mt-0.5 font-mono text-xl font-bold tracking-tight tabular-nums ${
                  label === "逾期" && count > 0 ? "text-[#EF4444]" : "text-[#0F172A]"
                }`}
              >
                {count}
              </div>
            </Link>
          );
        })}
      </div>

      {sp.err && <p className="err">⚠ {sp.err}</p>}
      {sp.source && !source && <p className="warn">来源提醒已处理或当前账号无权分派。</p>}

      {source && (
        <form action={assignTask} className="card space-y-3 border-sky-200 bg-[#F0F9FF]/45">
          <h2 className="card-title mb-0">分派任务</h2>
          <div>
            <Link href={source.href} className="link font-medium">
              {source.title}
            </Link>
          </div>
          <input type="hidden" name="source" value={source.key} />
          <div className="flex flex-wrap items-end gap-2.5">
            <label>
              <span className="label">负责人</span>
              <select className="input" name="ownerId" defaultValue={source.ownerIds[0] ?? user.id}>
                {users
                  .filter(
                    (u) =>
                      u.active && (!source.href.startsWith("/finance") || /老板|财务/.test(u.roles)),
                  )
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              <span className="label">截止日期</span>
              <input
                type="date"
                required
                className="input font-mono tabular-nums"
                name="dueDate"
                defaultValue={dayKey(addDays(now, 1))}
              />
            </label>
            <button className="btn btn-primary">确认分派</button>
          </div>
        </form>
      )}

      {(sp.id || sp.view) && (
        <Link href="/tasks" className="link inline-block text-xs">
          ← 查看全部在办任务
        </Link>
      )}

      <div className="space-y-3">
        {rows.map((t) => {
          const isOverdue = t.status !== "已验证" && dayDiff(t.dueDate, now) < 0;
          const actions =
            t.ownerId === user.id && t.status === "待处理"
              ? ["开始处理"]
              : t.ownerId === user.id && t.status === "处理中"
                ? ["提交验证"]
                : t.status === "待验证" && (user.isAdmin || t.assignedBy === user.id)
                  ? ["验证通过", "退回处理"]
                  : [];

          return (
            <article
              key={t.id}
              className={`card space-y-2.5 ${
                isOverdue ? "border-l-[3px] border-l-[#EF4444] bg-red-50/30" : ""
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/tasks?id=${t.id}`} className="link font-semibold text-[#0F172A]">
                  {t.title}
                </Link>
                <span className={`badge ${isOverdue ? "b-red" : "b-gray"}`}>{t.status}</span>
              </div>
              <div className="sub font-mono tabular-nums">
                {name(t.ownerId)}负责 · {dayKey(t.dueDate)} 截止 ·{" "}
                <Link href={t.sourceHref} className="link font-sans">
                  查看来源
                </Link>
              </div>
              {t.result && (
                <p className="rounded-lg bg-[#F8FAFC] p-2.5 text-sm whitespace-pre-wrap text-[#334155]">
                  {t.result}
                </p>
              )}
              <details>
                <summary className="cursor-pointer text-xs font-medium text-[#475569] tabular-nums">
                  处理记录（{t.events.length}）
                </summary>
                <ol className="mt-2 space-y-1 text-xs text-[#475569]">
                  {t.events.map((e) => (
                    <li key={e.id} className="font-mono tabular-nums">
                      {fmtDateTime(e.createdAt)} · <span className="font-sans font-medium text-[#0F172A]">{name(e.userId)}</span> ·{" "}
                      <span className="font-sans">{e.note}</span>
                    </li>
                  ))}
                </ol>
              </details>
              {actions.length > 0 && (
                <form action={progressTask.bind(null, t.id)} className="flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-2.5">
                  {actions[0] !== "开始处理" && (
                    <input
                      className="input h-8 max-w-md py-1 text-xs"
                      name="note"
                      placeholder="处理结果或验证依据"
                      maxLength={1000}
                      required
                    />
                  )}
                  {actions.map((a) => (
                    <button key={a} className="btn btn-sm h-8" name="transition" value={a}>
                      {a}
                    </button>
                  ))}
                </form>
              )}
            </article>
          );
        })}
        {!rows.length && <p className="card sub py-8 text-center">当前筛选下没有任务。</p>}
      </div>
    </div>
  );
}
