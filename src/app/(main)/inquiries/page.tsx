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
import CopyTextButton from "@/components/CopyTextButton";
import Pager from "@/components/Pager";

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

function buildInquiriesUrl(params: {
  tab?: string;
  q?: string;
  owner?: string;
  page?: string;
  size?: string;
}) {
  const qs = new URLSearchParams();
  if (params.tab) qs.set("tab", params.tab);
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.owner) qs.set("owner", params.owner);
  if (params.page && params.page !== "1") qs.set("page", params.page);
  if (params.size) qs.set("size", params.size);
  const str = qs.toString();
  return str ? `/inquiries?${str}` : "/inquiries";
}

export default async function InquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    q?: string;
    owner?: string;
    page?: string;
    size?: string;
    msg?: string;
    err?: string;
  }>;
}) {
  const user = await requireUser();
  const canManage = can(user, "inquiry:manage");
  const sp = await searchParams;
  const tab = sp.tab ?? "";
  const qTrim = sp.q?.trim() ?? "";
  const owner = sp.owner ?? "";
  const size = [20, 30, 50, 100].includes(Number(sp.size)) ? Number(sp.size) : 30;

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

  const [totalFiltered, allUsers, allCount, newCount, activeCount, convertedCount, closedCount] =
    await Promise.all([
      db.inquiry.count({ where }),
      db.user.findMany({ select: { id: true, name: true, active: true }, orderBy: { id: "asc" } }),
      db.inquiry.count({ where: countScope }),
      db.inquiry.count({ where: { ...countScope, status: "新线索" } }),
      db.inquiry.count({ where: { ...countScope, status: { in: [...ACTIVE_STATUSES] } } }),
      db.inquiry.count({ where: { ...countScope, status: "已转化" } }),
      db.inquiry.count({ where: { ...countScope, status: "已关闭" } }),
    ]);

  const pages = Math.max(1, Math.ceil(totalFiltered / size));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));

  const inquiries = await db.inquiry.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * size,
    take: size,
  });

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
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">官网线索</h1>
            {!canManage && <span className="badge b-gray">只读视图</span>}
          </div>
          <p className="sub mt-0.5">
            {canManage
              ? "来自衣凡达官网的选型、样品、报价、测试与生产问题需求，支持分配负责人并一键转化为客户、实验或问题工单。"
              : "当前角色仅可查看官网线索与转化进度；如需分配负责人或处理转化，请联系老板 / 业务 / 实验团队。"}
          </p>
        </div>
        <a href="/website#contact" target="_blank" className="btn">
          打开官网表单 ↗
        </a>
      </div>

      {/* 紧凑单行筛选栏：状态 Tab + 负责人快筛 + 关键词搜索 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-1">
          {TABS.map((t) => {
            const active = tab === t.key;
            const cnt = tabCounts[t.key] ?? 0;
            return (
              <Link
                key={t.key || "all"}
                href={buildInquiriesUrl({ tab: t.key, q: qTrim, owner })}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#0F172A] text-white"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.25 font-mono text-[10.5px] tabular-nums ${
                    t.key === "新线索" && newCount > 0
                      ? "bg-[#EF4444] text-white"
                      : active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-[#64748B]"
                  }`}
                >
                  {cnt}
                </span>
              </Link>
            );
          })}

          <Link
            href={buildInquiriesUrl({ tab, q: qTrim, owner: owner === "mine" ? "" : "mine" })}
            className={`ml-1 inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium transition-colors ${
              owner === "mine"
                ? "border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            指派给我
          </Link>
          <Link
            href={buildInquiriesUrl({
              tab,
              q: qTrim,
              owner: owner === "unassigned" ? "" : "unassigned",
            })}
            className={`inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium transition-colors ${
              owner === "unassigned"
                ? "border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            未分配
          </Link>
        </div>

        <form method="get" action="/inquiries" className="flex w-full flex-wrap items-center gap-1.5 xl:w-auto">
          {tab && <input type="hidden" name="tab" value={tab} />}
          <input type="hidden" name="size" value={size} />
          <select
            name="owner"
            defaultValue={owner}
            aria-label="按负责人筛选"
            className="input h-8 w-auto min-w-[116px] py-1 text-xs"
          >
            <option value="">全部负责人</option>
            <option value="mine">指派给我（{user.name}）</option>
            <option value="unassigned">未分配</option>
            {activeUsers.map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.name}
              </option>
            ))}
          </select>
          <input
            name="q"
            defaultValue={qTrim}
            className="input h-8 min-w-[200px] flex-1 py-1 text-xs xl:w-56 xl:flex-none"
            placeholder="线索号 / 公司 / 联系人 / 型号 / 面料"
          />
          <button type="submit" className="btn btn-sm h-8">
            筛选
          </button>
          {hasFilter && (
            <Link href="/inquiries" className="btn btn-sm h-8">
              重置
            </Link>
          )}
        </form>
      </div>

      {sp.msg && <div className="warn">✓ 已更新线索状态与跟进信息</div>}
      {sp.err && <div className="err">⚠ 操作失败：{sp.err}</div>}

      {/* 桌面端高密度数据表格 */}
      <div className="hidden overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:block">
        <div className="max-h-[70vh] overflow-auto">
          <table className="tbl min-w-[1060px]">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">线索编号 / 时间</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">需求类型与咨询型号</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">客户公司 / 联系人</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">面料与工艺需求摘要</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">跟进状态与负责人</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  转化关联 / 操作
                </th>
              </tr>
            </thead>
            <tbody>
              {inquiries.map((item) => {
                const ownerName = item.ownerId
                  ? userNameById.get(item.ownerId) ?? `成员 #${item.ownerId}`
                  : null;
                return (
                  <tr key={item.id} className="group align-top transition-colors hover:bg-[#F8FAFC]">
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                          {item.no}
                        </span>
                        <CopyTextButton text={item.no} label="复制线索号" />
                      </div>
                      <div className="sub mt-0.5 font-mono tabular-nums">{fmtDateTime(item.createdAt)}</div>
                      <span className={`badge mt-1 ${statusBadge(item.status)}`}>{item.status}</span>
                    </td>

                    <td>
                      <span className="badge b-blue">{item.type}</span>
                      {item.productName && (
                        <div className="sub mt-1 font-medium text-[#334155]">{item.productName}</div>
                      )}
                      {item.existingModel && (
                        <div className="mt-1 flex items-center gap-1 text-xs">
                          <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono font-medium text-[#0F172A]">
                            {item.existingModel}
                          </span>
                          <CopyTextButton text={item.existingModel} label="复制型号" />
                        </div>
                      )}
                    </td>

                    <td>
                      <div className="font-semibold text-[#0F172A]">{item.company}</div>
                      <div className="sub mt-0.5 flex items-center gap-1 font-mono tabular-nums">
                        <span>
                          {item.contact} · {item.phone}
                        </span>
                        <CopyTextButton text={item.phone} label="复制电话" />
                      </div>
                      {item.email && <div className="sub font-mono">{item.email}</div>}
                    </td>

                    <td className="max-w-sm">
                      <div className="text-xs font-medium text-[#0F172A]">
                        {item.fabric || "未填面料"}
                        {item.useCase ? ` · ${item.useCase}` : ""}
                      </div>
                      {item.processInfo && (
                        <div className="sub mt-0.5 font-mono">工艺条件：{item.processInfo}</div>
                      )}
                      <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-[#475569]">
                        {item.requirements}
                      </p>
                    </td>

                    <td>
                      {canManage ? (
                        <form action={updateInquiryStatus.bind(null, item.id)} className="space-y-1.5">
                          <div className="flex gap-1.5">
                            <select
                              name="status"
                              defaultValue={item.status}
                              className="input h-7 w-24 py-0.5 text-xs"
                            >
                              {INQUIRY_STATUSES.map((s) => (
                                <option key={s}>{s}</option>
                              ))}
                            </select>
                            <select
                              name="ownerId"
                              defaultValue={item.ownerId ?? ""}
                              className="input h-7 w-24 py-0.5 text-xs"
                            >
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
                              className="input h-7 py-0.5 text-xs"
                              placeholder="跟进备注"
                            />
                            <button className="btn btn-sm h-7">保存</button>
                          </div>
                        </form>
                      ) : (
                        <div className="space-y-1 text-xs">
                          <div className="text-[#475569]">
                            负责人：<span className="font-medium text-[#0F172A]">{ownerName ?? "未分配"}</span>
                          </div>
                          {item.ownerNote && <div className="sub">备注：{item.ownerNote}</div>}
                        </div>
                      )}
                    </td>

                    <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                      <div className="flex flex-col items-end gap-1.5">
                        <div className="flex flex-wrap justify-end gap-1.5 font-mono text-xs">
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
                            <span className="font-sans text-xs text-slate-400">尚未关联建单</span>
                          )}
                        </div>
                        {canManage && (
                          <div className="flex flex-wrap justify-end gap-1">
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
                  <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                    当前筛选条件下没有官网线索。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 移动端响应式卡片视图（<768px） */}
      <div className="divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white md:hidden">
        {inquiries.map((item) => {
          const ownerName = item.ownerId
            ? userNameById.get(item.ownerId) ?? `成员 #${item.ownerId}`
            : null;
          return (
            <article key={item.id} className="space-y-2.5 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">{item.no}</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-[#0F172A]">{item.company}</div>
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
                  <code className="rounded bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] text-[#0F172A]">
                    {item.existingModel}
                  </code>
                )}
                {item.fabric && <span className="text-[#475569]">{item.fabric}</span>}
              </div>

              <p className="rounded-lg bg-[#F8FAFC] p-2.5 text-xs leading-relaxed text-[#334155]">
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
                <div className="space-y-2 border-t border-[#E2E8F0] pt-2.5">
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
                <div className="border-t border-[#E2E8F0] pt-2 text-xs text-[#475569]">
                  负责人：<span className="font-medium text-[#0F172A]">{ownerName ?? "未分配"}</span>
                  {item.ownerNote ? ` · ${item.ownerNote}` : ""}
                </div>
              )}
            </article>
          );
        })}
        {!inquiries.length && (
          <div className="py-10 text-center text-sm text-[#64748B]">当前筛选下没有官网线索。</div>
        )}
      </div>

      <Pager
        total={totalFiltered}
        page={page}
        size={size}
        href={(p) => buildInquiriesUrl({ tab, q: qTrim, owner, ...p })}
      />
    </div>
  );
}
