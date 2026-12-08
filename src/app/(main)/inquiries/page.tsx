import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/policy";
import { fmtDateTime } from "@/lib/dates";
import {
  updateInquiryStatus,
  convertInquiryToCustomer,
  convertInquiryToExperiment,
  convertInquiryToIssue,
} from "@/actions/inquiries";

const INQUIRY_STATUSES = ["新线索", "已联系", "待寄样", "测试中", "已报价", "已转化", "已关闭"] as const;
const ACTIVE_STATUSES = ["已联系", "待寄样", "测试中", "已报价"] as const;

const TABS = [
  { key: "", label: "全部" },
  { key: "新线索", label: "新线索" },
  { key: "跟进中", label: "跟进中" },
  { key: "已转化", label: "已转化" },
  { key: "已关闭", label: "已关闭" },
];

const statusBadge = (s: string) =>
  s === "新线索" ? "b-red" : s === "已转化" ? "b-grn" : s === "已关闭" ? "b-gray" : "b-blue";

function buildInquiriesUrl(params: { tab?: string; q?: string; owner?: string }) {
  const qs = new URLSearchParams();
  if (params.tab) qs.set("tab", params.tab);
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.owner) qs.set("owner", params.owner);
  const str = qs.toString();
  return str ? `/inquiries?${str}` : "/inquiries";
}

export default async function InquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; owner?: string; msg?: string; err?: string }>;
}) {
  const user = await requireUser();
  const canManage = can(user, "inquiry:manage");
  const { tab = "", q = "", owner = "", msg, err } = await searchParams;
  const qTrim = q.trim();

  const statusWhere: Prisma.InquiryWhereInput =
    tab === "新线索"
      ? { status: "新线索" }
      : tab === "跟进中"
        ? { status: { in: [...ACTIVE_STATUSES] } }
        : tab === "已转化"
          ? { status: "已转化" }
          : tab === "已关闭"
            ? { status: "已关闭" }
            : {};

  const ownerWhere: Prisma.InquiryWhereInput =
    owner === "mine"
      ? { ownerId: user.id }
      : owner === "unassigned"
        ? { ownerId: null }
        : owner && /^\d+$/.test(owner)
          ? { ownerId: Number(owner) }
          : {};

  const queryWhere: Prisma.InquiryWhereInput = qTrim
    ? {
        OR: [
          { no: { contains: qTrim, mode: "insensitive" } },
          { company: { contains: qTrim, mode: "insensitive" } },
          { contact: { contains: qTrim, mode: "insensitive" } },
          { phone: { contains: qTrim, mode: "insensitive" } },
          { existingModel: { contains: qTrim, mode: "insensitive" } },
          { fabric: { contains: qTrim, mode: "insensitive" } },
          { useCase: { contains: qTrim, mode: "insensitive" } },
          { requirements: { contains: qTrim, mode: "insensitive" } },
        ],
      }
    : {};

  const where: Prisma.InquiryWhereInput = { ...statusWhere, ...ownerWhere, ...queryWhere };
  const countScope: Prisma.InquiryWhereInput = { ...ownerWhere, ...queryWhere };

  const [inquiries, allUsers, allCount, newCount, activeCount, convertedCount, closedCount] = await Promise.all([
    db.inquiry.findMany({ where, orderBy: { createdAt: "desc" }, take: 120 }),
    db.user.findMany({ select: { id: true, name: true, active: true }, orderBy: { id: "asc" } }),
    db.inquiry.count({ where: countScope }),
    db.inquiry.count({ where: { ...countScope, status: "新线索" } }),
    db.inquiry.count({ where: { ...countScope, status: { in: [...ACTIVE_STATUSES] } } }),
    db.inquiry.count({ where: { ...countScope, status: "已转化" } }),
    db.inquiry.count({ where: { ...countScope, status: "已关闭" } }),
  ]);

  const activeUsers = allUsers.filter((x) => x.active);
  const userNameById = new Map(allUsers.map((x) => [x.id, x.name]));
  const tabCounts: Record<string, number> = {
    "": allCount,
    "新线索": newCount,
    "跟进中": activeCount,
    "已转化": convertedCount,
    "已关闭": closedCount,
  };
  const hasFilter = Boolean(tab || qTrim || owner);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-brand-navy">官网线索</h1>
            {!canManage && <span className="badge b-gray">只读视图</span>}
          </div>
          <p className="sub mt-0.5">
            {canManage
              ? "来自衣凡达官网的选型、样品、报价、测试与生产问题需求，支持分配负责人并一键转为客户、实验或生产问题。"
              : "当前角色仅可查看官网线索与转化进度；如需分配负责人或转化建单，请联系老板 / 业务 / 实验团队。"}
          </p>
        </div>
        <a href="/website#contact" target="_blank" className="btn">
          打开官网表单 ↗
        </a>
      </div>

      {/* 顶部筛选栏：状态分 tab + 负责人快筛 + 关键词搜索 */}
      <div className="sticky top-0 z-10 space-y-2.5 rounded-xl border border-border-subtle bg-surface/95 p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const active = tab === t.key;
              const cnt = tabCounts[t.key] ?? 0;
              return (
                <Link
                  key={t.key || "all"}
                  href={buildInquiriesUrl({ tab: t.key, q: qTrim, owner })}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-brand-navy bg-brand-navy text-white"
                      : "border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:bg-surface-ice"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.25 font-mono text-[11px] tabular-nums ${
                      t.key === "新线索" && newCount > 0
                        ? "bg-red-500 text-white"
                        : active
                          ? "bg-white/20 text-white"
                          : "bg-surface text-muted"
                    }`}
                  >
                    {cnt}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs">
            <Link
              href={buildInquiriesUrl({ tab, q: qTrim, owner: owner === "mine" ? "" : "mine" })}
              className={`rounded-md border px-2.5 py-1 font-medium transition-colors ${
                owner === "mine"
                  ? "border-brand-teal bg-brand-teal-soft text-brand-teal-dark"
                  : "border-border-subtle bg-surface text-ink-secondary hover:border-border-strong hover:text-ink"
              }`}
            >
              指派给我的
            </Link>
            <Link
              href={buildInquiriesUrl({ tab, q: qTrim, owner: owner === "unassigned" ? "" : "unassigned" })}
              className={`rounded-md border px-2.5 py-1 font-medium transition-colors ${
                owner === "unassigned"
                  ? "border-brand-teal bg-brand-teal-soft text-brand-teal-dark"
                  : "border-border-subtle bg-surface text-ink-secondary hover:border-border-strong hover:text-ink"
              }`}
            >
              未分配
            </Link>
          </div>
        </div>

        <form method="get" action="/inquiries" className="flex flex-wrap items-center gap-2">
          {tab && <input type="hidden" name="tab" value={tab} />}
          <div className="relative min-w-[220px] flex-1">
            <svg
              className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              name="q"
              defaultValue={qTrim}
              className="input pl-8"
              placeholder="搜线索号、公司、联系人、手机号、型号或面料…"
            />
          </div>
          <select name="owner" defaultValue={owner} aria-label="按负责人筛选" className="input w-auto min-w-[132px]">
            <option value="">全部负责人</option>
            <option value="mine">指派给我的（{user.name}）</option>
            <option value="unassigned">未分配</option>
            {activeUsers.map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.name}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary">
            筛选
          </button>
          {hasFilter && (
            <Link href="/inquiries" className="btn">
              重置
            </Link>
          )}
        </form>
      </div>

      {msg && (
        <div className="warn flex items-center gap-2">
          <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-700" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
              clipRule="evenodd"
            />
          </svg>
          <span>已更新线索状态与跟进信息</span>
        </div>
      )}
      {err && (
        <div className="err flex items-center gap-2">
          <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-red-600" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 6a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
              clipRule="evenodd"
            />
          </svg>
          <span>操作失败：{err}</span>
        </div>
      )}

      {/* 桌面端高密度线索台账（固定表头） */}
      <div className="card hidden overflow-hidden p-0 md:block">
        <div className="max-h-[72vh] overflow-auto">
          <table className="tbl min-w-[1040px]">
            <thead className="sticky top-0 z-10 bg-surface-ice shadow-[0_1px_0_var(--border-subtle)]">
              <tr>
                <th className="bg-surface-ice">编号 / 时间</th>
                <th className="bg-surface-ice">需求类型</th>
                <th className="bg-surface-ice">公司 / 联系人</th>
                <th className="bg-surface-ice">材料与场景</th>
                <th className="bg-surface-ice">需求说明</th>
                <th className="bg-surface-ice">跟进与状态</th>
                <th className="bg-surface-ice">业务转化</th>
              </tr>
            </thead>
            <tbody>
              {inquiries.map((item) => {
                const ownerName = item.ownerId ? userNameById.get(item.ownerId) ?? `成员 #${item.ownerId}` : null;
                return (
                  <tr key={item.id} className="align-top hover:bg-canvas/75">
                    <td className="whitespace-nowrap">
                      <div className="font-mono text-[12.5px] font-semibold text-brand-navy tabular-nums">
                        {item.no}
                      </div>
                      <div className="sub font-mono tabular-nums">{fmtDateTime(item.createdAt)}</div>
                      <span className={`badge mt-1 ${statusBadge(item.status)}`}>{item.status}</span>
                    </td>
                    <td>
                      <span className="badge b-blue">{item.type}</span>
                      {item.productName && <div className="sub mt-1">咨询：{item.productName}</div>}
                      {item.existingModel && (
                        <div className="sub mt-1">
                          型号：<span className="font-mono text-brand-navy">{item.existingModel}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="font-medium text-brand-navy">{item.company}</div>
                      <div className="sub font-mono tabular-nums">
                        {item.contact} · {item.phone}
                      </div>
                      {item.email && <div className="sub font-mono">{item.email}</div>}
                    </td>
                    <td>
                      <div className="text-[13px] text-ink">{item.fabric || "—"}</div>
                      <div className="sub">{item.useCase || "未填写应用场景"}</div>
                      {item.processInfo && <div className="sub font-mono">工艺：{item.processInfo}</div>}
                    </td>
                    <td className="max-w-xs whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                      {item.requirements}
                    </td>
                    <td>
                      {canManage ? (
                        <form action={updateInquiryStatus.bind(null, item.id)} className="space-y-1.5">
                          <div className="flex gap-1.5">
                            <select name="status" defaultValue={item.status} className="input w-24 py-1 text-xs">
                              {INQUIRY_STATUSES.map((s) => (
                                <option key={s}>{s}</option>
                              ))}
                            </select>
                            <select name="ownerId" defaultValue={item.ownerId ?? ""} className="input w-24 py-1 text-xs">
                              <option value="">未分配</option>
                              {activeUsers.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              name="ownerNote"
                              defaultValue={item.ownerNote ?? ""}
                              className="input py-1 text-xs"
                              placeholder="跟进备注"
                            />
                            <button className="btn btn-sm">保存</button>
                          </div>
                        </form>
                      ) : (
                        <div className="space-y-1 text-xs">
                          <div className="text-ink-secondary">
                            负责人：<span className="font-medium text-brand-navy">{ownerName ?? "未分配"}</span>
                          </div>
                          {item.ownerNote && <div className="text-muted">备注：{item.ownerNote}</div>}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                          {item.customerId && (
                            <Link href={`/customers/${item.customerId}`} className="link">
                              客户 #{item.customerId}
                            </Link>
                          )}
                          {item.experimentId && (
                            <Link href={`/experiments/${item.experimentId}`} className="link">
                              实验 #{item.experimentId}
                            </Link>
                          )}
                          {item.issueId && (
                            <Link href={`/issues/${item.issueId}`} className="link">
                              问题 #{item.issueId}
                            </Link>
                          )}
                          {!canManage && !item.customerId && !item.experimentId && !item.issueId && (
                            <span className="font-sans text-xs text-muted">尚未转化</span>
                          )}
                        </div>
                        {canManage && (
                          <div className="flex flex-wrap gap-1">
                            {!item.customerId && (
                              <form action={convertInquiryToCustomer.bind(null, item.id)}>
                                <button className="btn btn-sm">转客户</button>
                              </form>
                            )}
                            {!item.experimentId && (
                              <form action={convertInquiryToExperiment.bind(null, item.id)}>
                                <button className="btn btn-sm btn-primary">转实验</button>
                              </form>
                            )}
                            {!item.issueId && (
                              <form action={convertInquiryToIssue.bind(null, item.id)}>
                                <button className="btn btn-sm">转问题</button>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!inquiries.length && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-muted">
                    当前筛选下没有官网线索。提交官网测试需求或调整筛选条件后会显示在这里。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 移动端响应式卡片视图（<768px） */}
      <div className="card divide-y divide-border-subtle overflow-hidden p-0 md:hidden">
        {inquiries.map((item) => {
          const ownerName = item.ownerId ? userNameById.get(item.ownerId) ?? `成员 #${item.ownerId}` : null;
          return (
            <article key={item.id} className="space-y-2.5 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs font-semibold text-brand-navy tabular-nums">{item.no}</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-brand-navy">{item.company}</div>
                  <div className="sub font-mono tabular-nums">
                    {item.contact} · {item.phone}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`badge ${statusBadge(item.status)}`}>{item.status}</span>
                  <span className="sub font-mono tabular-nums">{fmtDateTime(item.createdAt)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="badge b-blue">{item.type}</span>
                {item.existingModel && (
                  <code className="rounded bg-surface-ice px-1.5 py-0.5 font-mono text-[11px] text-brand-navy">
                    {item.existingModel}
                  </code>
                )}
                {item.fabric && <span className="text-ink-secondary">{item.fabric}</span>}
              </div>

              <p className="rounded-lg bg-canvas p-2.5 text-[13px] leading-relaxed text-ink">
                {item.requirements}
              </p>

              {(item.customerId || item.experimentId || item.issueId) && (
                <div className="flex flex-wrap gap-2 font-mono text-xs">
                  {item.customerId && (
                    <Link href={`/customers/${item.customerId}`} className="link">
                      客户 #{item.customerId}
                    </Link>
                  )}
                  {item.experimentId && (
                    <Link href={`/experiments/${item.experimentId}`} className="link">
                      实验 #{item.experimentId}
                    </Link>
                  )}
                  {item.issueId && (
                    <Link href={`/issues/${item.issueId}`} className="link">
                      问题 #{item.issueId}
                    </Link>
                  )}
                </div>
              )}

              {canManage ? (
                <div className="space-y-2 border-t border-border-subtle pt-2.5">
                  <form action={updateInquiryStatus.bind(null, item.id)} className="grid grid-cols-2 gap-1.5">
                    <select name="status" defaultValue={item.status} className="input py-1.5 text-xs">
                      {INQUIRY_STATUSES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    <select name="ownerId" defaultValue={item.ownerId ?? ""} className="input py-1.5 text-xs">
                      <option value="">未分配</option>
                      {activeUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <input
                      name="ownerNote"
                      defaultValue={item.ownerNote ?? ""}
                      className="input col-span-2 py-1.5 text-xs"
                      placeholder="跟进备注"
                    />
                    <button className="btn btn-sm col-span-2">保存</button>
                  </form>
                  <div className="flex flex-wrap gap-1.5">
                    {!item.customerId && (
                      <form action={convertInquiryToCustomer.bind(null, item.id)} className="flex-1">
                        <button className="btn btn-sm w-full">转客户</button>
                      </form>
                    )}
                    {!item.experimentId && (
                      <form action={convertInquiryToExperiment.bind(null, item.id)} className="flex-1">
                        <button className="btn btn-sm btn-primary w-full">转实验</button>
                      </form>
                    )}
                    {!item.issueId && (
                      <form action={convertInquiryToIssue.bind(null, item.id)} className="flex-1">
                        <button className="btn btn-sm w-full">转问题</button>
                      </form>
                    )}
                  </div>
                </div>
              ) : (
                <div className="border-t border-border-subtle pt-2 text-xs text-ink-secondary">
                  负责人：<span className="font-medium text-brand-navy">{ownerName ?? "未分配"}</span>
                  {item.ownerNote ? ` · ${item.ownerNote}` : ""}
                </div>
              )}
            </article>
          );
        })}
        {!inquiries.length && (
          <div className="py-10 text-center text-sm text-muted">
            当前筛选下没有官网线索。
          </div>
        )}
      </div>
    </div>
  );
}
