import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/dates";
import { statusColor, fmtNum } from "@/lib/orders";
import { updateCustomer, addContact, deleteContact, addFactory, unlinkFactory, setCustomerMarkup, deleteCustomerMarkup, deleteCustomer, updateFactory } from "@/actions/master";
import ConfirmButton from "@/components/ConfirmButton";
import { toggleScheme } from "@/actions/experiments";
import { parseId } from "@/lib/params";

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const c = await db.customer.findUnique({
    where: { id },
    include: {
      contacts: true, factories: { include: { factory: true } }, markups: { include: { series: true } },
      schemes: { orderBy: { id: "desc" } }, orders: { orderBy: { receivedAt: "desc" }, take: 15, include: { items: true } },
      experiments: { orderBy: { testDate: "desc" }, take: 10 },
    },
  });
  if (!c) notFound();
  const [users, allFactories, series] = await Promise.all([
    db.user.findMany({ where: { active: true } }),
    db.factory.findMany({ orderBy: { name: "asc" } }),
    u.canSeeCost ? db.productSeries.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true, modelRange: true, defaultMarkup: true } }) : Promise.resolve([]),
  ]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><div className="sub"><Link href="/customers" className="link">客户</Link> / {c.name}</div><h1 className="text-xl font-semibold">{c.name}</h1></div>
        <div className="flex gap-2"><Link href={`/orders/new?customer=${c.id}`} className="btn btn-primary">+ 给他下单</Link><Link href={`/experiments/new?customer=${c.id}`} className="btn">+ 新建实验</Link>
          {u.isAdmin && <form action={deleteCustomer.bind(null, c.id)}><ConfirmButton className="btn btn-danger" message={`确定删除客户"${c.name}"？联系人、收货工厂关联、专属系数会一起删除。`}>删除客户</ConfirmButton></form>}</div>
      </div>
      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <form action={updateCustomer.bind(null, c.id)} className="card grid grid-cols-2 gap-2">
          <h3 className="card-title col-span-2">基本信息</h3>
          <div className="col-span-2"><label className="label">名称</label><input name="name" className="input" defaultValue={c.name} /></div>
          <div><label className="label">结算方式</label><select name="settlement" className="input" defaultValue={c.settlement}><option>月结</option><option>按单结</option><option>预付</option></select></div>
          <div><label className="label">账期（天）</label><input name="termDays" type="number" className="input" defaultValue={c.termDays ?? ""} /></div>
          <div><label className="label">含税</label><select name="taxIncluded" className="input" defaultValue={c.taxIncluded ? "1" : "0"}><option value="1">含税</option><option value="0">不含税</option></select></div>
          <div><label className="label">业务员</label><select name="salesId" className="input" defaultValue={c.salesId ?? ""}><option value="">—</option>{users.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <div className="col-span-2"><label className="label">开票信息</label><textarea name="invoiceInfo" rows={2} className="input" defaultValue={c.invoiceInfo ?? ""} /></div>
          <div className="col-span-2"><label className="label">备注</label><textarea name="note" rows={2} className="input" defaultValue={c.note ?? ""} /></div>
          <div><button className="btn btn-primary">保存</button></div>
        </form>
        <div className="space-y-4">
          <div className="card">
            <h3 className="card-title">联系人</h3>
            <ul className="mb-2 space-y-1 text-[13px]">{c.contacts.map((x) => (
              <li key={x.id} className="flex items-center justify-between">{x.name} {x.title && `· ${x.title}`} {x.phone} {x.wechat && `· 微信 ${x.wechat}`}
                <form action={deleteContact.bind(null, x.id)}><button className="text-xs text-red-500">删除</button></form></li>
            ))}</ul>
            <form action={addContact.bind(null, c.id)} className="grid grid-cols-4 gap-2"><input name="name" className="input" placeholder="姓名" /><input name="phone" className="input" placeholder="电话" /><input name="wechat" className="input" placeholder="微信" /><button className="btn">添加</button></form>
          </div>
          <div className="card">
            <h3 className="card-title">收货工厂</h3>
            <div className="mb-3 space-y-2">{c.factories.map(({ factory: f }) => (
              <div key={f.id} className="flex items-center gap-2">
                <form action={updateFactory.bind(null, f.id, `/customers/${c.id}`)} className="grid flex-1 grid-cols-2 gap-1.5 md:grid-cols-[1.2fr_1.8fr_0.8fr_1fr_auto]">
                  <input name="name" className="input" defaultValue={f.name} />
                  <input name="address" className="input" defaultValue={f.address ?? ""} placeholder="地址" />
                  <input name="contact" className="input" defaultValue={f.contact ?? ""} placeholder="联系人" />
                  <input name="phone" className="input" defaultValue={f.phone ?? ""} placeholder="电话" />
                  <button className="btn btn-sm">保存</button>
                </form>
                <form action={unlinkFactory.bind(null, c.id, f.id)}><button className="text-xs text-red-500" title="只解除和这个客户的关联，工厂资料保留">移除</button></form>
              </div>
            ))}</div>
            <form action={addFactory.bind(null, c.id)} className="space-y-2">
              <div className="flex gap-2"><select name="factoryId" className="input"><option value="">选择已有工厂…</option>{allFactories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select><button className="btn">关联</button></div>
              <div className="grid grid-cols-4 gap-2"><input name="name" className="input" placeholder="或新建：工厂名" /><input name="address" className="input" placeholder="地址" /><input name="contact" className="input" placeholder="联系人" /><input name="phone" className="input" placeholder="电话" /></div>
            </form>
          </div>
        </div>
      </div>

      {u.canSeeCost && (
        <div className="card">
          <h3 className="card-title">客户专属加价系数（覆盖系列默认值）</h3>
          <ul className="mb-2 space-y-1 text-[13px]">{c.markups.map((m) => (
            <li key={m.seriesId} className="flex items-center justify-between">{m.series.name}（{m.series.modelRange}）：<b>{m.markup}</b>（默认 {m.series.defaultMarkup}）
              <form action={deleteCustomerMarkup.bind(null, c.id, m.seriesId)}><button className="text-xs text-red-500">删除</button></form></li>
          ))}{!c.markups.length && <li className="sub">没有专属系数，全部使用系列默认值</li>}</ul>
          <form action={setCustomerMarkup.bind(null, c.id)} className="flex gap-2">
            <select name="seriesId" className="input">{series.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.modelRange}（默认 {s.defaultMarkup}）</option>)}</select>
            <input name="markup" type="number" step="0.01" className="input w-28" placeholder="系数" /><button className="btn">设置</button>
          </form>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="card-title">确认方案（录单时可一键添加）</h3>
          <ul className="space-y-1 text-[13px]">{c.schemes.map((s) => (
            <li key={s.id} className={`flex items-center justify-between ${s.active ? "" : "text-gray-400 line-through"}`}>
              <span>{s.code}：{s.fabric} · {s.modelCode} {s.thickness}×{s.width}mm {s.color} · {s.params}</span>
              <form action={toggleScheme.bind(null, s.id)}><button className="text-xs text-blue-600">{s.active ? "停用" : "启用"}</button></form>
            </li>
          ))}{!c.schemes.length && <li className="sub">还没有。实验通过后可以形成方案。</li>}</ul>
          <h3 className="card-title mt-4">实验记录</h3>
          <ul className="space-y-1 text-[13px]">{c.experiments.map((e) => <li key={e.id}><Link href={`/experiments/${e.id}`} className="link">{e.no}</Link> · {e.fabric} · {e.modelCode} · {e.conclusion}</li>)}</ul>
        </div>
        <div className="card overflow-x-auto">
          <h3 className="card-title">最近订单</h3>
          <table className="tbl"><tbody>{c.orders.map((o) => (
            <tr key={o.id}><td><Link href={`/orders/${o.id}`} className="link">{o.no}</Link></td><td>{o.items.map((i) => i.modelCode).join("、") || "—"}</td><td>{fmtDate(o.dueDate)}</td><td><span className={`badge ${statusColor[o.status]}`}>{o.status}</span></td><td className="text-right">{fmtNum(o.items.reduce((a, i) => a + Number(i.amount), 0))}</td></tr>
          ))}</tbody></table>
        </div>
      </div>
    </div>
  );
}
