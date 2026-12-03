import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { risk, statusColor, stuckAt, isOpen, fmtNum, spec } from "@/lib/orders";
import { fmtDate } from "@/lib/dates";
import { queryOrdersPage, ORDER_TABS as TABS } from "@/lib/orderQuery";
import Pager from "@/components/Pager";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; page?: string; size?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const q = sp.q?.trim();
  const size = [20, 50, 100].includes(Number(sp.size)) ? Number(sp.size) : 20;
  const [{ tab, orders, total, page }, unmade] = await Promise.all([
    queryOrdersPage(sp.tab, q, u.id, Number(sp.page) || 1, size),
    db.order.count({ where: { status: "已接单" } }),
  ]);
  const href = (p: Record<string, string>) => "/orders?" + new URLSearchParams(Object.entries({ tab, q: q ?? "", size: String(size), page: String(page), ...p }).filter(([, v]) => v)).toString();

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">订单跟单</h1>
        <div className="flex gap-2">
          <a href={`/api/export/orders?format=pdf&tab=${encodeURIComponent(tab)}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="btn">导出 PDF</a>
          <a href={`/api/export/orders?format=docx&tab=${encodeURIComponent(tab)}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="btn">导出 Word</a>
          <Link href="/orders/new" className="btn btn-primary">+ 新建订单</Link>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <Link key={t} href={`/orders?tab=${t}${q ? `&q=${encodeURIComponent(q)}` : ""}${size !== 20 ? `&size=${size}` : ""}`} className={`btn btn-sm ${t === tab ? "btn-primary" : ""}`}>{t}{t === "已接单" && unmade > 0 && <span className="ml-1 rounded-full bg-red-500 px-1.5 text-[11px] text-white">{unmade}</span>}</Link>
        ))}
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="tab" value={tab} /><input type="hidden" name="size" value={size} />
          <input name="q" defaultValue={q} className="input w-56" aria-label="搜索订单或供方批号" placeholder="订单号 / 客户 / 型号 / PO / 批号" />
          <button className="btn">搜索</button>
        </form>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>订单号</th><th>客户 / 收货工厂</th><th>型号</th><th>交期</th><th>状态</th><th>跟单</th><th>卡在哪</th><th className="text-right">金额</th></tr></thead>
          <tbody>
            {orders.map((o) => {
              const r = risk(o);
              const amt = o.items.reduce((a, i) => a + Number(i.amount), 0);
              return (
                <tr key={o.id} className={r.level === "red" ? "border-l-4 border-l-red-500" : r.level === "yel" ? "border-l-4 border-l-amber-400" : ""}>
                  <td><Link href={`/orders/${o.id}`} className="link font-medium whitespace-nowrap">{o.no}</Link>{o.kind !== "普通" && <span className="badge b-yel ml-1">{o.kind}</span>}</td>
                  <td>{o.customer.name}{o.factory && <div className="sub">→ {o.factory.name}</div>}</td>
                  <td>{o.items.length ? o.items.map((i) => <div key={i.id}>{i.modelCode} <span className="sub">{spec(i)} · {fmtNum(i.qty)}{i.unit}</span></div>) : <span className="sub">未制单</span>}</td>
                  <td>{r.level ? <span className={`badge ${r.level === "red" ? "b-red" : "b-yel"}`}>{r.label}</span> : null}<div className="sub">{fmtDate(o.dueDate)}</div></td>
                  <td><span className={`badge ${statusColor[o.status]}`}>{o.status}</span></td>
                  <td>{o.follower?.name ?? "—"}</td>
                  <td className="max-w-56 text-[13px]">{isOpen(o.status) ? stuckAt(o) : "—"}</td>
                  <td className="text-right">{amt ? fmtNum(amt) : "—"}</td>
                </tr>
              );
            })}
            {!orders.length && <tr><td colSpan={8} className="py-8 text-center text-gray-400">没有订单</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager total={total} page={page} size={size} href={href} />
    </div>
  );
}
