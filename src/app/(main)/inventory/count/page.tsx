import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { stockLots, skuLabel } from "@/lib/inventory";
import { stockCount } from "@/actions/inventory";
import InvTabs from "../InvTabs";

export default async function CountPage({ searchParams }: { searchParams: Promise<{ wh?: string; msg?: string; err?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const wh = sp.wh ? Number(sp.wh) : undefined;
  const [lots, warehouses] = await Promise.all([stockLots(wh ? { warehouseId: wh } : {}), db.warehouse.findMany()]);
  return (
    <div>
      <h1 className="mb-3 text-xl font-semibold">盘点</h1>
      <InvTabs active="/inventory/count" />
      {sp.msg && <div className="warn mb-3">✓ {sp.msg}</div>}
      {sp.err && <div className="err mb-3">⚠ {sp.err}</div>}
      <form className="mb-3 flex gap-2"><select name="wh" className="input w-40" defaultValue={sp.wh ?? ""}><option value="">全部仓库</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select><button className="btn">切换</button></form>
      <p className="sub mb-3">按实际清点的数量填"实盘数"，只填有差异的就行（空着的按账面数，不调整）。提交后系统自动生成盘盈 / 盘亏记录。</p>
      <form action={stockCount} className="card overflow-x-auto">
        {wh && <input type="hidden" name="warehouseId" value={wh} />}
        <table className="tbl">
          <thead><tr><th>型号 / 规格</th><th>批次</th><th>仓库</th><th className="text-right">账面数</th><th>实盘数</th></tr></thead>
          <tbody>
            {lots.map((l, i) => (
              <tr key={i}>
                <td>{skuLabel(l)}</td><td>{l.batchNo || "—"}</td><td>{warehouses.find((w) => w.id === l.warehouseId)?.name}</td>
                <td className="text-right">{fmtNum(l.qty)} {l.unit}</td>
                <td><input type="hidden" name={`key_${i}`} value={JSON.stringify([l.warehouseId, l.modelCode, l.thickness, l.width, l.color, l.unit, l.batchNo])} /><input name={`actual_${i}`} type="number" step="any" min={0} className="input w-32" placeholder={String(l.qty)} /></td>
              </tr>
            ))}
            {!lots.length && <tr><td colSpan={5} className="py-6 text-center text-gray-400">没有库存</td></tr>}
          </tbody>
        </table>
        {lots.length > 0 && <div className="mt-3 flex items-end gap-2"><div><label className="label">盘点日期</label><input type="date" name="date" className="input" defaultValue={dayKey(new Date())} /></div><input name="note" className="input max-w-md" placeholder="备注，如：11 月月底盘点" /><button className="btn btn-primary">提交盘点</button></div>}
      </form>
    </div>
  );
}
