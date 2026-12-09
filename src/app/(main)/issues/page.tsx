import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/dates";
import { issueColor, severityColor, OPEN_ISSUE, PROBLEM_TYPES } from "@/lib/issues";
import CopyTextButton from "@/components/CopyTextButton";

const TABS = ["处理中", "问题库", "全部"] as const;

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; type?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : "处理中";
  const q = sp.q?.trim();

  const where: Prisma.IssueWhereInput = {
    ...(tab === "处理中"
      ? { status: { in: OPEN_ISSUE } }
      : tab === "问题库"
        ? { status: "已解决", inLibrary: true }
        : {}),
    ...(sp.type ? { problemType: sp.type } : {}),
    ...(q
      ? {
          OR: [
            { no: { contains: q } },
            { title: { contains: q } },
            { description: { contains: q } },
            { cause: { contains: q } },
            { solution: { contains: q } },
            { modelCode: { contains: q.toUpperCase() } },
            { fabric: { contains: q } },
          ],
        }
      : {}),
  };

  const [list, customers, users, typeCounts, openCount] = await Promise.all([
    db.issue.findMany({
      where,
      orderBy: tab === "问题库" ? { solvedAt: "desc" } : { reportedAt: "desc" },
      take: 300,
    }),
    db.customer.findMany({ select: { id: true, name: true } }),
    db.user.findMany({ select: { id: true, name: true } }),
    db.issue.groupBy({
      by: ["problemType"],
      where:
        tab === "问题库"
          ? { status: "已解决", inLibrary: true }
          : tab === "处理中"
            ? { status: { in: OPEN_ISSUE } }
            : {},
      _count: true,
    }),
    db.issue.count({ where: { status: { in: OPEN_ISSUE } } }),
  ]);

  const cname = (id: number) => customers.find((c) => c.id === id)?.name ?? "—";
  const uname = (id: number | null) => users.find((x) => x.id === id)?.name ?? "—";
  const link = (p: Record<string, string | undefined>) =>
    "/issues?" +
    new URLSearchParams(
      Object.entries({ tab, q, type: sp.type, ...p }).filter(([, v]) => v) as [string, string][],
    ).toString();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">生产问题追踪</h1>
          <p className="sub mt-0.5">
            工厂压胶异常闭环：问题登记 → 追溯订单 / 批次 / 实验方案 → 归因给方案 → 验证后自动沉淀入库。
          </p>
        </div>
        <Link href="/issues/new" className="btn btn-primary">
          + 登记生产问题
        </Link>
      </div>

      {/* 紧凑单行筛选工具栏 */}
      <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {TABS.map((t) => {
              const active = t === tab;
              return (
                <Link
                  key={t}
                  href={`/issues?tab=${t}`}
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#0F172A] text-white"
                      : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  }`}
                >
                  <span>{t}</span>
                  {t === "处理中" && (
                    <span
                      className={`rounded-full px-1.5 py-0.25 font-mono text-[10.5px] tabular-nums ${
                        openCount > 0
                          ? active
                            ? "bg-white/20 text-white"
                            : "bg-red-100 text-[#EF4444]"
                          : "bg-slate-100 text-[#64748B]"
                      }`}
                    >
                      {openCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          <form className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
            <input type="hidden" name="tab" value={tab} />
            <input
              name="q"
              defaultValue={q}
              className="input h-8 min-w-[200px] flex-1 py-1 text-xs sm:w-64 sm:flex-none"
              placeholder="型号 / 面料 / 原因 / 解决方案关键词"
            />
            <button className="btn btn-sm h-8">搜索</button>
            {(q || sp.type) && (
              <Link href={`/issues?tab=${tab}`} className="btn btn-sm h-8">
                重置
              </Link>
            )}
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E2E8F0] pt-2 text-xs">
          <Link
            href={link({ type: undefined })}
            className={`badge ${!sp.type ? "b-blue" : "b-gray"}`}
          >
            全部类型
          </Link>
          {PROBLEM_TYPES.map((t) => {
            const c = typeCounts.find((x) => x.problemType === t)?._count ?? 0;
            return c ? (
              <Link
                key={t}
                href={link({ type: t })}
                className={`badge tabular-nums ${sp.type === t ? "b-blue" : "b-gray"}`}
              >
                {t} {c}
              </Link>
            ) : null;
          })}
        </div>
      </div>

      {tab === "问题库" ? (
        <div className="space-y-3">
          {list.map((i) => (
            <div key={i.id} className="card transition-colors hover:border-slate-300">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/issues/${i.id}`} className="link font-semibold text-[#0F172A]">
                    {i.title}
                  </Link>
                  <span className="badge b-gray">{i.problemType}</span>
                </div>
                <span className="sub font-mono tabular-nums">
                  {i.no} · {cname(i.customerId)} · {i.modelCode ?? ""}{" "}
                  {i.fabric ? `· ${i.fabric}` : ""} · 解决于 {fmtDate(i.solvedAt)}
                </span>
              </div>
              <div className="mt-2.5 grid gap-3 border-t border-[#E2E8F0] pt-2.5 text-xs md:grid-cols-3">
                <div>
                  <div className="sub mb-0.5">异常现象</div>
                  <div className="text-[#334155]">{i.description}</div>
                </div>
                <div>
                  <div className="sub mb-0.5">原因（{i.causeCategory ?? "—"}）</div>
                  <div className="text-[#334155]">{i.cause || "—"}</div>
                </div>
                <div>
                  <div className="sub mb-0.5">已验证解决方案</div>
                  <div className="font-semibold text-[#0F172A]">{i.solution || "—"}</div>
                  {i.verifyResult && <div className="sub mt-1">验证：{i.verifyResult}</div>}
                </div>
              </div>
            </div>
          ))}
          {!list.length && (
            <div className="card py-10 text-center text-sm text-[#64748B]">
              问题库里暂无记录，问题解决并勾选“收入问题库”后会沉淀至此。
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="max-h-[68vh] overflow-auto">
            <table className="tbl">
              <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
                <tr>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">问题编号</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">问题与紧急度</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">问题类型</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">客户 / 型号</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">反馈时间 / 答复期限</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">负责人</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">状态</th>
                  <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((i) => {
                  const urgent = OPEN_ISSUE.includes(i.status) && i.severity !== "一般";
                  return (
                    <tr
                      key={i.id}
                      className={`group transition-colors ${
                        urgent
                          ? "border-l-[3px] border-l-[#EF4444] bg-red-50/35 hover:bg-red-50/65"
                          : "hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Link href={`/issues/${i.id}`} className="link font-mono font-semibold">
                            {i.no}
                          </Link>
                          <CopyTextButton text={i.no} label="复制问题编号" />
                        </div>
                      </td>
                      <td>
                        <Link href={`/issues/${i.id}`} className="font-medium text-[#0F172A] hover:text-[#0284C7]">
                          {i.title}
                        </Link>
                        <span className={`badge ml-1.5 ${severityColor[i.severity]}`}>{i.severity}</span>
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="badge b-gray">{i.problemType}</span>
                      </td>
                      <td>
                        <div className="font-medium text-[#0F172A]">{cname(i.customerId)}</div>
                        <div className="sub font-mono">{i.modelCode ?? "—"}</div>
                      </td>
                      <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                        <div>{fmtDate(i.reportedAt)}</div>
                        {i.dueDate && <div className="sub">要求答复 {fmtDate(i.dueDate)}</div>}
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#334155]">{uname(i.ownerId)}</td>
                      <td className="whitespace-nowrap">
                        <span className={`badge ${issueColor[i.status]}`}>{i.status}</span>
                      </td>
                      <td
                        className={`sticky right-0 z-10 text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] ${
                          urgent ? "bg-red-50/90 group-hover:bg-red-50" : "bg-white group-hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <Link href={`/issues/${i.id}`} className="btn btn-sm">
                          处理详情
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {!list.length && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-sm text-[#64748B]">
                      当前筛选条件下没有生产问题记录
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
