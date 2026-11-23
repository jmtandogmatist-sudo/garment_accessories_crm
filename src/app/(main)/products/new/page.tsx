import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { createSeries } from "@/actions/products";

export default async function NewSeries({ searchParams }: { searchParams: Promise<{ err?: string; supplier?: string }> }) {
  await requireCostPage();
  const { err, supplier } = await searchParams;
  const suppliers = await db.supplier.findMany({ orderBy: { id: "asc" } });
  return (
    <form action={createSeries} className="card max-w-3xl space-y-3">
      <div className="sub"><Link href="/products" className="link">产品价格</Link> / 新增系列</div>
      <h1 className="text-lg font-semibold">新增产品系列</h1>
      <p className="sub">一个系列 = 同一种胶条，价格按"厚度 × 宽度"定。建好后在系列页面录入价格，或按整幅价批量生成。</p>
      {err && <div className="err">⚠ {err}</div>}
      <div className="grid gap-3 md:grid-cols-2">
        <div><label className="label">供应商 *</label><select name="supplierId" className="input" defaultValue={supplier ?? ""} required><option value="">请选择</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div><label className="label">系列名称 *</label><input name="name" className="input" placeholder="如：三层网布热封胶带" required /></div>
        <div className="md:col-span-2"><label className="label">报价单上的型号写法（选填，仅作说明；型号在录单时自由填写）</label><input name="modelRange" className="input" placeholder="如：MC-301至MC-319，或 MC-445/454B/455，或用逗号分隔" /></div>
        <div><label className="label">计价单位</label><select name="pricingUnit" className="input"><option value="米">元/米（胶条，按厚度 × 宽度）</option><option value="平方米">元/平方米（整幅单面胶、双面胶）</option></select></div>
        <div><label className="label">分类（选填）</label><input name="category" className="input" placeholder="如：三层网布胶带" /></div>
        <div><label className="label">默认加价系数</label><input name="defaultMarkup" type="number" step="0.01" className="input" defaultValue={1.25} /></div>
        <div><label className="label">最小计价宽度 mm（选填）</label><input name="minWidth" type="number" step="0.5" className="input" placeholder="如 12：低于 12mm 按 12mm 计价" /></div>
        <div><label className="label">每盘米数</label><input name="metersPerRoll" type="number" className="input" defaultValue={100} /></div>
        <div className="md:col-span-2"><label className="label">备注 / 附加规则（选填）</label><textarea name="notes" rows={3} className="input" placeholder="如：起订量 5000 米；防泼水每米加 0.1 元" /></div>
      </div>
      <button className="btn btn-primary">创建系列</button>
    </form>
  );
}
