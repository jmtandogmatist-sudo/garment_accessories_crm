import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { fmtDateTime } from "@/lib/dates";
import { ENTITY_LABELS } from "@/lib/audit";
import Pager from "@/components/Pager";

function entityHref(type: string, id: number | null) {
  if (!id) return null;
  if (type === "order") return `/orders/${id}`;
  if (type === "purchase") return `/purchases/${id}`;
  if (type === "statement") return `/finance/statements/${id}`;
  if (type === "product") return `/products/${id}`;
  if (type === "inquiry") return "/inquiries";
  return null;
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ entity?: string; q?: string; page?: string; size?: string }>;
}) {
  await requireAdminPage();
  const sp = await searchParams;
  const q = sp.q?.trim();
  const entity = sp.entity?.trim();
  const size = [20, 50, 100].includes(Number(sp.size)) ? Number(sp.size) : 50;

  const where: Prisma.AuditLogWhereInput = {
    ...(entity ? { entityType: entity } : {}),
    ...(q
      ? {
          OR: [
            { summary: { contains: q } },
            { action: { contains: q } },
            { userName: { contains: q } },
          ],
        }
      : {}),
  };

  const total = await db.auditLog.count({ where });
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const logs = await db.auditLog.findMany({
    where,
    orderBy: { id: "desc" },
    skip: (page - 1) * size,
    take: size,
  });

  const href = (p: Record<string, string>) =>
    "/audit?" +
    new URLSearchParams(
      Object.entries({
        entity: entity ?? "",
        q: q ?? "",
        size: String(size),
        page: String(page),
        ...p,
      }).filter(([, v]) => v),
    ).toString();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">操作审计日志</h1>
        <p className="sub mt-0.5 tabular-nums">
          共 {total} 条核心业务不可篡改留痕（订单变更/取消、删发货、改采购价、调价、盘点撤销、财务作废/删款、账号权限、线索转化），仅老板可见。
        </p>
      </div>

      {/* 紧凑单行筛选栏 */}
      <form className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          <select
            name="entity"
            aria-label="按业务模块筛选"
            className="input h-8 w-36 py-1 text-xs"
            defaultValue={entity ?? ""}
          >
            <option value="">全部模块</option>
            {Object.entries(ENTITY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input
            name="q"
            defaultValue={q}
            className="input h-8 min-w-[220px] max-w-md flex-1 py-1 text-xs"
            placeholder="搜操作人 / 动作编码 / 摘要关键词（如：取消 / 改价 / 老板）"
          />
          <button className="btn btn-sm h-8">筛选</button>
          {(entity || q) && (
            <Link href="/audit" className="btn btn-sm h-8">
              重置
            </Link>
          )}
        </div>
        <span className="font-mono text-xs text-[#64748B] tabular-nums">第 {page} / {pages} 页</span>
      </form>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[70vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">时间</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">操作人</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">业务模块</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">动作编码</th>
                <th className="bg-[#F8FAFC]">详情摘要</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  关联单据
                </th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => {
                const link = entityHref(l.entityType, l.entityId);
                return (
                  <tr key={l.id} className="group transition-colors hover:bg-[#F8FAFC]">
                    <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                      {fmtDateTime(l.createdAt)}
                    </td>
                    <td className="font-medium whitespace-nowrap text-[#0F172A]">
                      {l.userName ?? "系统"}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="badge b-gray">{ENTITY_LABELS[l.entityType] ?? l.entityType}</span>
                    </td>
                    <td className="font-mono whitespace-nowrap text-xs text-[#475569]">{l.action}</td>
                    <td className="text-xs text-[#334155]">{l.summary}</td>
                    <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                      {link ? (
                        <Link href={link} className="link font-mono text-xs">
                          查看 #{l.entityId}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!logs.length && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                    暂无审计日志
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pager total={total} page={page} size={size} href={href} />
    </div>
  );
}
