import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export default async function CustomersPage() {
  await requireUser();
  const list = await db.customer.findMany({ include: { sales: true, factories: { include: { factory: true } }, _count: { select: { orders: true, schemes: true } } }, orderBy: { name: "asc" } });
  const factories = await db.factory.findMany({ include: { customers: { include: { customer: true } } }, orderBy: { name: "asc" } });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-xl font-semibold">客户 / 收货工厂</h1><Link href="/customers/new" className="btn btn-primary">+ 新建客户</Link></div>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>客户</th><th>结算</th><th>业务员</th><th>收货工厂</th><th>订单</th><th>确认方案</th></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/customers/${c.id}`} className="link font-medium whitespace-nowrap">{c.name}</Link></td>
                <td>{c.settlement}{c.termDays ? ` ${c.termDays} 天` : ""} · {c.taxIncluded ? "含税" : "不含税"}</td>
                <td>{c.sales?.name ?? "—"}</td>
                <td>{c.factories.map((f) => f.factory.name).join("、") || "—"}</td>
                <td>{c._count.orders}</td>
                <td>{c._count.schemes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card overflow-x-auto">
        <h3 className="card-title">收货工厂（服装加工厂）</h3>
        <table className="tbl">
          <thead><tr><th>工厂</th><th>地址</th><th>联系人</th><th>服务的客户</th></tr></thead>
          <tbody>{factories.map((f) => <tr key={f.id}><td>{f.name}</td><td>{f.address ?? "—"}</td><td>{f.contact ?? "—"} {f.phone ?? ""}</td><td>{f.customers.map((c) => c.customer.name).join("、")}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
