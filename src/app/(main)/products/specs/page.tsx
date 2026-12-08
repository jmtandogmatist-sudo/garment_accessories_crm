import Link from "next/link";
import { createAlias, createSpec, removeAlias, setSpecRules } from "@/actions/specs";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeAlias } from "@/lib/productSpec";

export default async function Specs({ searchParams }: { searchParams: Promise<{ err?: string; q?: string }> }) {
  const user = await requireUser();
  const { err, q } = await searchParams;
  const [specs, series, customers, suppliers] = await Promise.all([
    db.productSpec.findMany({ include: { aliases: { orderBy: { id: "asc" } } }, orderBy: { code: "asc" } }),
    db.productSeries.findMany({ where: { active: true }, select: { id: true, name: true } }),
    db.customer.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.supplier.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const key = normalizeAlias(q ?? "");
  const rows = specs.filter(s => !key || s.code.includes(key) || s.modelCode.includes(key) || s.aliases.some(a => a.key.includes(key)));
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-brand-navy">产品与价格</h1>
        <p className="sub">管理内部规格编码、客户 / 供应商往来别名及替代规则。</p>
      </div>
    </div>
    <div className="flex items-center gap-1 border-b border-border-subtle">
      <Link href="/products" className="border-b-2 border-transparent px-3.5 py-2 text-[13.5px] font-medium text-ink-secondary transition-colors hover:text-ink">
        产品价格目录
      </Link>
      <Link href="/products/specs" className="border-b-2 border-brand-teal px-3.5 py-2 text-[13.5px] font-semibold text-brand-navy">
        规格与往来别名 <span className="ml-1 rounded-full bg-brand-teal-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-teal-dark tabular-nums">{specs.length}</span>
      </Link>
    </div>
    {err && <p className="err">{err}</p>}
    <form className="flex gap-2"><input className="input max-w-72" name="q" defaultValue={q} placeholder="内部编码、型号或往来别名" /><button className="btn">查找规格</button></form>
    {user.canSeeCost && <details className="card" open={!specs.length}>
      <summary className="cursor-pointer font-semibold">新增内部规格</summary>
      <form action={createSpec} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label><span className="label">内部编码</span><input className="input" name="code" maxLength={80} required /></label>
        <label><span className="label">型号</span><input className="input" name="modelCode" maxLength={80} required /></label>
        <label><span className="label">产品系列</span><select className="input" name="seriesId" required>{series.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label><span className="label">单位</span><select className="input" name="unit"><option>米</option><option>盘</option><option>平方米</option></select></label>
        <label><span className="label">厚度 mm</span><input className="input" name="thickness" type="number" step="any" min="0" /></label>
        <label><span className="label">宽度 mm</span><input className="input" name="width" type="number" step="any" min="0" /></label>
        <label><span className="label">颜色</span><input className="input" name="color" maxLength={80} /></label>
        <label><span className="label">每盘米数（按盘必填）</span><input className="input" name="metersPerRoll" type="number" step="any" min="0" /></label>
        <div><button className="btn btn-primary">保存内部规格</button></div>
      </form>
    </details>}
    {rows.map(s => <article key={s.id} className="card space-y-2">
      <h2 className="font-semibold text-brand-navy"><span className="font-mono">{s.code}</span> · <span className="font-mono">{s.modelCode}</span> <span className={`badge ${s.active ? "b-gray" : "b-yel"}`}>{s.active ? "启用" : "停用"}</span></h2>
      <p className="sub font-mono tabular-nums">{[s.thickness && `厚 ${s.thickness}mm`, s.width && `宽 ${s.width}mm`, s.color, s.unit, s.metersPerRoll && `${s.metersPerRoll} 米/盘`].filter(Boolean).join(" · ")}</p>
      {s.substituteId && <p className="text-sm">替代规格 {specs.find(p => p.id === s.substituteId)?.code} · {s.useConditions}</p>}
      {s.aliases.map(a => <div key={a.id} className="flex items-center gap-2 text-sm">
        <span>{a.partyType === "customer" ? "客户" : "供应商"} · {(a.partyType === "customer" ? customers : suppliers).find(p => p.id === a.partyId)?.name ?? "历史往来方"} · {a.alias}</span>
        {user.canSeeCost && <form action={removeAlias.bind(null, a.id)}><button className="btn btn-sm">移除别名</button></form>}
      </div>)}
      {user.canSeeCost && <details className="border-t pt-2">
        <summary className="cursor-pointer text-sm font-medium">维护别名与替代规则</summary>
        <form action={createAlias.bind(null, s.id)} className="mt-2 flex flex-wrap gap-2">
          <select className="input max-w-64" name="party" aria-label="往来方" required>
            <optgroup label="客户">{customers.map(c => <option key={c.id} value={`customer:${c.id}`}>{c.name}</option>)}</optgroup>
            <optgroup label="供应商">{suppliers.map(p => <option key={p.id} value={`supplier:${p.id}`}>{p.name}</option>)}</optgroup>
          </select>
          <input className="input max-w-64" name="alias" placeholder="客供编码或别名" maxLength={80} required /><button className="btn">新增往来别名</button>
        </form>
        <form action={setSpecRules.bind(null, s.id)} className="mt-2 flex flex-wrap items-center gap-2">
          <select className="input max-w-56" name="substituteId" aria-label="替代规格" defaultValue={s.substituteId ?? ""}>
            <option value="">无替代规格</option>{specs.filter(p => p.id !== s.id && p.unit === s.unit && p.active).map(p => <option key={p.id} value={p.id}>{p.code}</option>)}
          </select>
          <input className="input max-w-72" name="useConditions" defaultValue={s.useConditions ?? ""} maxLength={1000} placeholder="替代适用条件" />
          <label className="text-sm"><input type="checkbox" name="active" value="1" defaultChecked={s.active} /> 启用</label>
          <button className="btn">保存规格规则</button>
        </form>
      </details>}
    </article>)}
    {!rows.length && <p className="card sub">没有匹配的规格。</p>}
  </div>;
}
