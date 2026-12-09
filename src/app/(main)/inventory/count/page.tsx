import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { stockLots, skuLabel } from "@/lib/inventory";
import { stockCount } from "@/actions/inventory";
import InvTabs from "../InvTabs";

export default async function CountPage({
  searchParams,
}: {
  searchParams: Promise<{ wh?: string; msg?: string; err?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const wh = sp.wh ? Number(sp.wh) : undefined;
  const [lots, warehouses] = await Promise.all([
    stockLots(wh ? { warehouseId: wh } : {}),
    db.warehouse.findMany(),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">库存盘点</h1>
        <p className="sub mt-0.5">
          按实际清点数量填写“实盘数”，只需填有差异的行（留空默认按账面数，不作调整）。提交后自动生成盘盈 / 盘亏流水。
        </p>
      </div>

      <InvTabs active="/inventory/count" />

      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <form className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <select name="wh" aria-label="选择盘点仓库" className="input h-8 w-44 py-1 text-xs" defaultValue={sp.wh ?? ""}>
          <option value="">全部仓库</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <button className="btn btn-sm h-8">切换</button>
      </form>

      <form action={stockCount} className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        {wh && <input type="hidden" name="warehouseId" value={wh} />}
        <div className="max-h-[62vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">型号 / 规格</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">批次</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">所属仓库</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">账面数</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">实盘数</th>
              </tr>
            </thead>
            <tbody>
              {lots.map((l, i) => (
                <tr key={i} className="hover:bg-[#F8FAFC]">
                  <td className="font-mono font-medium text-[#0F172A]">{skuLabel(l)}</td>
                  <td className="font-mono text-xs text-[#475569]">{l.batchNo || "—"}</td>
                  <td className="text-xs text-[#475569]">
                    {warehouses.find((w) => w.id === l.warehouseId)?.name ?? "—"}
                  </td>
                  <td className="text-right font-mono font-semibold whitespace-nowrap tabular-nums">
                    {fmtNum(l.qty)} {l.unit}
                  </td>
                  <td>
                    <input
                      type="hidden"
                      name={`key_${i}`}
                      value={JSON.stringify([
                        l.warehouseId,
                        l.modelCode,
                        l.thickness,
                        l.width,
                        l.color,
                        l.unit,
                        l.batchNo,
                      ])}
                    />
                    <input
                      name={`actual_${i}`}
                      type="number"
                      step="any"
                      min={0}
                      className="input h-7 w-32 py-0.5 font-mono text-xs tabular-nums"
                      placeholder={String(l.qty)}
                    />
                  </td>
                </tr>
              ))}
              {!lots.length && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-[#64748B]">
                    当前仓库暂无在库批次
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {lots.length > 0 && (
          <div className="flex flex-wrap items-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
            <div>
              <label className="label">盘点日期</label>
              <input
                type="date"
                name="date"
                className="input h-8 py-1 font-mono text-xs tabular-nums"
                defaultValue={dayKey(new Date())}
              />
            </div>
            <div className="min-w-[220px] flex-1">
              <label className="label">盘点备注</label>
              <input name="note" className="input h-8 py-1 text-xs" placeholder="如：12 月月底盘点" />
            </div>
            <button className="btn btn-primary">提交盘点</button>
          </div>
        )}
      </form>
    </div>
  );
}
