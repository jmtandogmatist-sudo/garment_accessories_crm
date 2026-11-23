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

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entity?: string; q?: string; page?: string; size?: string }> }) {
  await requireAdminPage();
  const sp = await searchParams;
  const q = sp.q?.trim();
  const entity = sp.entity?.trim();
  const size = [20, 50, 100].includes(Number(sp.size)) ? Number(sp.size) : 50;

  const where: Prisma.AuditLogWhereInput = {
    ...(entity ? { entityType: entity } : {}),
    ...(q ? { OR: [{ summary: { contains: q } }, { action: { contains: q } }, { userName: { contains: q } }] } : {}),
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
    "/audit?" + new URLSearchParams(Object.entries({ entity: entity ?? "", q: q ?? "", size: String(size), page: String(page), ...p }).filter(([, v]) => v)).toString();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">操作审计日志</h1>
        <p className="sub">记录关键写操作（订单变更/取消、删发货、改采购价、调价、盘点撤销、财务作废/删款、账号权限变更、线索转化），仅老板可见。</p>
      </div>

      <form className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label">业务模块</label>
          <select name="entity" className="input w-32" defaultValue={entity ?? ""}>
            <option value="">全部模块</option>
            {Object.entries(ENTITY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">关键词（操作人 / 动作 / 摘要）</label>
          <input name="q" defaultValue={q} className="input w-64" placeholder="如：取消 / 改价 / 老板" />
        </div>
        <button className="btn">筛选</button>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead>
            <tr>
              <th>时间</th>
              <th>操作人</th>
              <th>模块</th>
              <th>动作</th>
              <th>详情摘要</th>
              <th>关联单据</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => {
              const link = entityHref(l.entityType, l.entityId);
              return (
                <tr key={l.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
                  <td className="whitespace-nowrap">{l.userName ?? "系统"}</td>
                  <td><span className="badge b-gray">{ENTITY_LABELS[l.entityType] ?? l.entityType}</span></td>
                  <td className="font-mono text-xs text-gray-600">{l.action}</td>
                  <td>{l.summary}</td>
                  <td>{link ? <Link href={link} className="link">查看 #{l.entityId}</Link> : "—"}</td>
                </tr>
              );
            })}
            {!logs.length && <tr><td colSpan={6} className="py-10 text-center text-gray-400">暂无审计日志</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager total={total} page={page} size={size} href={href} />
    </div>
  );
}
