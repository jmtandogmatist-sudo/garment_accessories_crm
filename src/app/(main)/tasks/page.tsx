import Link from "next/link";
import { assignTask, progressTask } from "@/actions/tasks";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, dayDiff, dayKey, fmtDateTime } from "@/lib/dates";
import { computeReminders } from "@/lib/reminders";

export default async function Tasks({ searchParams }: { searchParams: Promise<{ source?: string; id?: string; err?: string; view?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [tasks, users, sources] = await Promise.all([
    db.workTask.findMany({
      where: user.isAdmin ? {} : { OR: [{ ownerId: user.id }, { assignedBy: user.id }] },
      include: { events: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    }),
    db.user.findMany({ select: { id: true, name: true, active: true, roles: true }, orderBy: { name: "asc" } }),
    sp.source ? computeReminders() : [],
  ]);
  const source = sources.find(r => r.key === sp.source && !r.key.startsWith("task:") && (user.isAdmin || r.ownerIds.includes(user.id)) && (user.canSeeCost || !r.href.startsWith("/finance")));
  const visible = tasks.filter(t => user.canSeeCost || !t.sourceHref.startsWith("/finance"));
  const now = new Date();
  const counts = [
    ["待处理", visible.filter(t => t.status === "待处理").length],
    ["处理中", visible.filter(t => t.status === "处理中").length],
    ["待验证", visible.filter(t => t.status === "待验证").length],
    ["逾期", visible.filter(t => t.status !== "已验证" && dayDiff(t.dueDate, now) < 0).length],
    ["已验证", visible.filter(t => t.status === "已验证").length],
  ] as const;
  const rows = sp.id ? visible.filter(t => String(t.id) === sp.id) : visible.filter(t => sp.view === "逾期" ? t.status !== "已验证" && dayDiff(t.dueDate, now) < 0 : sp.view ? t.status === sp.view : t.status !== "已验证");
  const name = (id: number) => users.find(u => u.id === id)?.name ?? "已离职人员";

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-xl font-semibold">跟进任务</h1>
      <Link href="/reminders?all=1" className="btn btn-sm">提醒中心</Link>
    </div>
    <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
      {counts.map(([label, count]) => <Link className={`card block ${sp.view === label ? "ring-2 ring-teal-500" : ""}`} key={label} href={`/tasks?view=${label}`}>
        <div className="sub">{label}</div><div className="text-xl font-semibold">{count}</div>
      </Link>)}
    </div>
    {sp.err && <p className="err">{sp.err}</p>}
    {sp.source && !source && <p className="warn">来源提醒已处理或当前账号无权分派。</p>}
    {source && <form action={assignTask} className="card space-y-3">
      <h2 className="font-semibold">分派任务</h2>
      <Link href={source.href} className="link">{source.title}</Link>
      <input type="hidden" name="source" value={source.key} />
      <div className="flex flex-wrap items-end gap-2">
        <label><span className="label">负责人</span><select className="input" name="ownerId" defaultValue={source.ownerIds[0] ?? user.id}>
          {users.filter(u => u.active && (!source.href.startsWith("/finance") || /老板|财务/.test(u.roles))).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select></label>
        <label><span className="label">截止日期</span><input type="date" required className="input" name="dueDate" defaultValue={dayKey(addDays(now, 1))} /></label>
        <button className="btn btn-primary">确认分派</button>
      </div>
    </form>}
    {(sp.id || sp.view) && <Link href="/tasks" className="link text-sm">查看全部在办任务</Link>}
    {rows.map(t => {
      const actions = t.ownerId === user.id && t.status === "待处理" ? ["开始处理"]
        : t.ownerId === user.id && t.status === "处理中" ? ["提交验证"]
        : t.status === "待验证" && (user.isAdmin || t.assignedBy === user.id) ? ["验证通过", "退回处理"] : [];
      return <article key={t.id} className="card space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <Link href={`/tasks?id=${t.id}`} className="link font-semibold">{t.title}</Link>
          <span className={`badge ${t.status !== "已验证" && dayDiff(t.dueDate, now) < 0 ? "b-red" : "b-gray"}`}>{t.status}</span>
        </div>
        <div className="sub">{name(t.ownerId)}负责 · {dayKey(t.dueDate)} 截止 · <Link href={t.sourceHref} className="link">查看来源</Link></div>
        {t.result && <p className="whitespace-pre-wrap text-sm">{t.result}</p>}
        <details><summary className="cursor-pointer text-sm">处理记录（{t.events.length}）</summary>
          <ol className="mt-2 space-y-1 text-sm">{t.events.map(e => <li key={e.id}>{fmtDateTime(e.createdAt)} · {name(e.userId)} · {e.note}</li>)}</ol>
        </details>
        {actions.length > 0 && <form action={progressTask.bind(null, t.id)} className="flex flex-wrap gap-2">
          {actions[0] !== "开始处理" && <input className="input max-w-md" name="note" placeholder="处理结果或验证依据" maxLength={1000} required />}
          {actions.map(a => <button key={a} className="btn btn-sm" name="transition" value={a}>{a}</button>)}
        </form>}
      </article>;
    })}
    {!rows.length && <p className="card sub">当前筛选下没有任务。</p>}
  </div>;
}
