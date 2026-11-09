import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/dates";
import { issueColor, severityColor, OPEN_ISSUE, PROBLEM_TYPES } from "@/lib/issues";

const TABS = ["处理中", "问题库", "全部"] as const;

export default async function IssuesPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; type?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : "处理中";
  const q = sp.q?.trim();
  const where: Prisma.IssueWhereInput = {
    ...(tab === "处理中" ? { status: { in: OPEN_ISSUE } } : tab === "问题库" ? { status: "已解决", inLibrary: true } : {}),
    ...(sp.type ? { problemType: sp.type } : {}),
    ...(q ? { OR: [{ no: { contains: q } }, { title: { contains: q } }, { description: { contains: q } }, { cause: { contains: q } }, { solution: { contains: q } }, { modelCode: { contains: q.toUpperCase() } }, { fabric: { contains: q } }] } : {}),
  };
  const [list, customers, users, typeCounts, openCount] = await Promise.all([
    db.issue.findMany({ where, orderBy: tab === "问题库" ? { solvedAt: "desc" } : { reportedAt: "desc" }, take: 300 }),
    db.customer.findMany({ select: { id: true, name: true } }),
    db.user.findMany({ select: { id: true, name: true } }),
    db.issue.groupBy({ by: ["problemType"], where: tab === "问题库" ? { status: "已解决", inLibrary: true } : tab === "处理中" ? { status: { in: OPEN_ISSUE } } : {}, _count: true }),
    db.issue.count({ where: { status: { in: OPEN_ISSUE } } }),
  ]);
  const cname = (id: number) => customers.find((c) => c.id === id)?.name ?? "—";
  const uname = (id: number | null) => users.find((x) => x.id === id)?.name ?? "—";
  const link = (p: Record<string, string | undefined>) => "/issues?" + new URLSearchParams(Object.entries({ tab, q, type: sp.type, ...p }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">生产问题</h1>
          <p className="sub">工厂用胶时出的问题：登记 → 追溯到订单 / 批次 / 方案 → 分析原因 → 给方案 → 工厂验证 → 解决后收入问题库，以后遇到同类问题先查这里。</p>
        </div>
        <Link href="/issues/new" className="btn btn-primary">+ 登记生产问题</Link>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => <Link key={t} href={`/issues?tab=${t}`} className={`btn btn-sm ${t === tab ? "btn-primary" : ""}`}>{t}{t === "处理中" ? `（${openCount}）` : ""}</Link>)}
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="tab" value={tab} />
          <input name="q" defaultValue={q} className="input w-64" placeholder="型号 / 面料 / 原因 / 解决方案关键词" />
          <button className="btn">搜索</button>
        </form>
      </div>
      <div className="flex flex-wrap gap-2 text-[13px]">
        <Link href={link({ type: undefined })} className={`badge ${!sp.type ? "b-blue" : "b-gray"}`}>全部类型</Link>
        {PROBLEM_TYPES.map((t) => {
          const c = typeCounts.find((x) => x.problemType === t)?._count ?? 0;
          return c ? <Link key={t} href={link({ type: t })} className={`badge ${sp.type === t ? "b-blue" : "b-gray"}`}>{t} {c}</Link> : null;
        })}
      </div>

      {tab === "问题库" ? (
        <div className="space-y-3">
          {list.map((i) => (
            <div key={i.id} className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><Link href={`/issues/${i.id}`} className="link font-medium">{i.title}</Link> <span className="badge b-gray ml-1">{i.problemType}</span></div>
                <span className="sub">{i.no} · {cname(i.customerId)} · {i.modelCode ?? ""} {i.fabric ? `· ${i.fabric}` : ""} · 解决于 {fmtDate(i.solvedAt)}</span>
              </div>
              <div className="mt-2 grid gap-2 text-[13px] md:grid-cols-3">
                <div><div className="sub">现象</div>{i.description}</div>
                <div><div className="sub">原因（{i.causeCategory ?? "—"}）</div>{i.cause}</div>
                <div><div className="sub">解决方案</div><b>{i.solution}</b>{i.verifyResult && <div className="sub mt-1">验证：{i.verifyResult}</div>}</div>
              </div>
            </div>
          ))}
          {!list.length && <div className="card text-center text-gray-400">问题库里还没有记录。问题解决后会自动收入这里。</div>}
        </div>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="tbl">
            <thead><tr><th>编号</th><th>问题</th><th>类型</th><th>客户 / 型号</th><th>反馈时间</th><th>负责人</th><th>状态</th></tr></thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id} className={OPEN_ISSUE.includes(i.status) && i.severity !== "一般" ? "border-l-4 border-l-red-500" : ""}>
                  <td><Link href={`/issues/${i.id}`} className="link whitespace-nowrap">{i.no}</Link></td>
                  <td>{i.title}<span className={`badge ml-1 ${severityColor[i.severity]}`}>{i.severity}</span></td>
                  <td>{i.problemType}</td>
                  <td>{cname(i.customerId)}<div className="sub">{i.modelCode ?? "—"}</div></td>
                  <td>{fmtDate(i.reportedAt)}{i.dueDate && <div className="sub">要求答复 {fmtDate(i.dueDate)}</div>}</td>
                  <td>{uname(i.ownerId)}</td>
                  <td><span className={`badge ${issueColor[i.status]}`}>{i.status}</span></td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={7} className="py-8 text-center text-gray-400">没有记录</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
