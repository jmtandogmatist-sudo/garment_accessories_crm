import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { updateFactory, deleteFactory } from "@/actions/master";
import ConfirmButton from "@/components/ConfirmButton";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const list = await db.customer.findMany({ include: { sales: true, factories: { include: { factory: true } }, _count: { select: { orders: true, schemes: true } } }, orderBy: { name: "asc" } });
  const factories = await db.factory.findMany({ include: { customers: { include: { customer: true } } }, orderBy: { name: "asc" } });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-xl font-semibold">客户 / 收货工厂</h1><Link href="/customers/new" className="btn btn-primary">+ 新建客户</Link></div>
      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}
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
          <thead><tr><th colSpan={4}>工厂 / 地址 / 联系人 / 电话（直接改，点保存）</th></tr></thead>
          <tbody>{factories.map((f) => (
            <tr key={f.id}>
              <td colSpan={4}>
                <div className="flex flex-wrap items-center gap-2">
                  <form action={updateFactory.bind(null, f.id, "/customers")} className="grid flex-1 grid-cols-2 gap-2 md:grid-cols-[1.2fr_2fr_0.8fr_1fr_1.4fr_auto] md:items-center">
                    <input name="name" className="input" defaultValue={f.name} />
                    <input name="address" className="input" defaultValue={f.address ?? ""} placeholder="地址" />
                    <input name="contact" className="input" defaultValue={f.contact ?? ""} placeholder="联系人" />
                    <input name="phone" className="input" defaultValue={f.phone ?? ""} placeholder="电话" />
                    <span className="sub truncate">服务：{f.customers.map((c) => c.customer.name).join("、") || "—"}</span>
                    <button className="btn btn-sm">保存</button>
                  </form>
                  {u.isAdmin && <form action={deleteFactory.bind(null, f.id, "/customers")}><ConfirmButton className="text-xs text-red-500" message={`删除工厂"${f.name}"？`}>删除</ConfirmButton></form>}
                </div>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
