import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDateTime } from "@/lib/dates";
import {
  updateInquiryStatus,
  convertInquiryToCustomer,
  convertInquiryToExperiment,
  convertInquiryToIssue,
} from "@/actions/inquiries";

const INQUIRY_STATUSES = ["新线索", "已联系", "待寄样", "测试中", "已报价", "已转化", "已关闭"] as const;

const TABS = [
  { key: "", label: "全部" },
  { key: "新线索", label: "新线索" },
  { key: "跟进中", label: "跟进中" },
  { key: "已转化", label: "已转化" },
  { key: "已关闭", label: "已关闭" },
];

const statusBadge = (s: string) =>
  s === "新线索" ? "b-red" : s === "已转化" ? "b-grn" : s === "已关闭" ? "b-gray" : "b-blue";

export default async function InquiriesPage({ searchParams }: { searchParams: Promise<{ tab?: string; msg?: string; err?: string }> }) {
  await requireUser();
  const { tab = "", msg, err } = await searchParams;
  const where: Prisma.InquiryWhereInput =
    tab === "新线索"
      ? { status: "新线索" }
      : tab === "跟进中"
        ? { status: { in: ["已联系", "待寄样", "测试中", "已报价"] } }
        : tab === "已转化"
          ? { status: "已转化" }
          : tab === "已关闭"
            ? { status: "已关闭" }
            : {};

  const [inquiries, users, newCount] = await Promise.all([
    db.inquiry.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { id: "asc" } }),
    db.inquiry.count({ where: { status: "新线索" } }),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">官网线索</h1>
          <p className="sub">来自衣凡达官网的选型、样品、报价、测试与生产问题需求，支持分配负责人并一键转为客户、实验或生产问题。</p>
        </div>
        <a href="/website#contact" target="_blank" className="btn">打开官网表单 ↗</a>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t.key || "all"} href={t.key ? `/inquiries?tab=${encodeURIComponent(t.key)}` : "/inquiries"} className={`btn btn-sm ${tab === t.key ? "btn-primary" : ""}`}>
            {t.label}
            {t.key === "新线索" && newCount > 0 && <span className="ml-1 rounded-full bg-red-500 px-1.5 text-[11px] text-white">{newCount}</span>}
          </Link>
        ))}
      </div>

      {msg && <div className="warn">✓ 已更新线索状态与跟进信息</div>}
      {err && <div className="err">⚠ 操作失败：{err}</div>}

      <div className="card overflow-x-auto p-0">
        <table className="tbl min-w-[1020px]">
          <thead>
            <tr>
              <th>编号 / 时间</th>
              <th>需求</th>
              <th>公司 / 联系人</th>
              <th>材料与场景</th>
              <th>需求说明</th>
              <th>跟进与状态</th>
              <th>业务转化</th>
            </tr>
          </thead>
          <tbody>
            {inquiries.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap">
                  <b>{item.no}</b>
                  <div className="sub">{fmtDateTime(item.createdAt)}</div>
                  <span className={`badge mt-1 ${statusBadge(item.status)}`}>{item.status}</span>
                </td>
                <td>
                  <span className="badge b-blue">{item.type}</span>
                  {item.productName && <div className="sub mt-1">咨询产品：{item.productName}</div>}
                  {item.existingModel && <div className="sub mt-1">型号：{item.existingModel}</div>}
                </td>
                <td>
                  <div className="font-medium">{item.company}</div>
                  <div className="sub">{item.contact} · {item.phone}</div>
                  {item.email && <div className="sub">{item.email}</div>}
                </td>
                <td>
                  {item.fabric || "—"}
                  <div className="sub">{item.useCase || "未填写应用场景"}</div>
                  {item.processInfo && <div className="sub">工艺：{item.processInfo}</div>}
                </td>
                <td className="max-w-xs whitespace-pre-wrap">{item.requirements}</td>
                <td>
                  <form action={updateInquiryStatus.bind(null, item.id)} className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <select name="status" defaultValue={item.status} className="input w-24 py-1 text-xs">
                        {INQUIRY_STATUSES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                      <select name="ownerId" defaultValue={item.ownerId ?? ""} className="input w-24 py-1 text-xs">
                        <option value="">未分配</option>
                        {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </select>
                    </div>
                    <div className="flex gap-1.5">
                      <input name="ownerNote" defaultValue={item.ownerNote ?? ""} className="input py-1 text-xs" placeholder="跟进备注" />
                      <button className="btn btn-sm">保存</button>
                    </div>
                  </form>
                </td>
                <td>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap gap-1 text-xs">
                      {item.customerId && <Link href={`/customers/${item.customerId}`} className="link">客户 #{item.customerId}</Link>}
                      {item.experimentId && <Link href={`/experiments/${item.experimentId}`} className="link">实验 #{item.experimentId}</Link>}
                      {item.issueId && <Link href={`/issues/${item.issueId}`} className="link">问题 #{item.issueId}</Link>}
                    </div>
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
                  </div>
                </td>
              </tr>
            ))}
            {!inquiries.length && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-gray-400">
                  当前筛选下没有官网线索。提交官网测试需求后会显示在这里。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
