import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { OUT_TYPES, stockLots, skuLabel } from "@/lib/inventory";
import { stockOut, stockTransfer } from "@/actions/inventory";
import InvTabs from "../InvTabs";

export default async function StockOutPage({ searchParams }: { searchParams: Promise<{ tab?: string; msg?: string; err?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const transfer = sp.tab === "transfer";
  const [lots, warehouses, suppliers] = await Promise.all([stockLots(), db.warehouse.findMany({ where: { active: true } }), db.supplier.findMany()]);
  const live = lots.filter((l) => l.qty > 1e-6).sort((a, b) => a.modelCode.localeCompare(b.modelCode));
  const whName = (id: number) => warehouses.find((w) => w.id === id)?.name ?? "—";
  const options = live.map((l) => (
    <option key={JSON.stringify([l.warehouseId, l.modelCode, l.thickness, l.width, l.color, l.unit, l.batchNo])} value={JSON.stringify([l.warehouseId, l.modelCode, l.thickness, l.width, l.color, l.unit, l.batchNo])}>
      {skuLabel(l)} · 批次 {l.batchNo || "—"} · {whName(l.warehouseId)} · 剩 {fmtNum(l.qty)}{l.unit}{l.expiryDate ? ` · 保质期 ${fmtDate(l.expiryDate)}` : ""}
    </option>
  ));
  return (
    <div>
      <h1 className="mb-3 text-xl font-semibold">出库 / 调拨</h1>
      <InvTabs active="/inventory/out" />
      {sp.msg && <div className="warn mb-3">✓ {sp.msg}</div>}
      {sp.err && <div className="err mb-3">⚠ {sp.err}</div>}
      <div className="mb-3 flex gap-2"><Link href="/inventory/out" className={`btn btn-sm ${!transfer ? "btn-primary" : ""}`}>出库</Link><Link href="/inventory/out?tab=transfer" className={`btn btn-sm ${transfer ? "btn-primary" : ""}`}>仓库调拨</Link></div>
      {!transfer ? (
        <>
          <p className="sub mb-3">给客户发货不在这里：订单"经我方仓库"登记发货时会自动按先进先出出库。这里录退供应商、报废、样品领用等。</p>
          <form action={stockOut} className="card grid gap-3 md:grid-cols-4">
            <div className="md:col-span-4"><label className="label">从哪个批次出 *</label><select name="lot" className="input" required><option value="">请选择</option>{options}</select></div>
            <div><label className="label">出库类型</label><select name="type" className="input">{OUT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
            <div><label className="label">数量（米 / ㎡）*</label><input name="qty" type="number" step="any" className="input" required /></div>
            <div><label className="label">日期</label><input type="date" name="date" className="input" defaultValue={dayKey(new Date())} /></div>
            <div><label className="label">退给哪个供应商（选填）</label><select name="supplierId" className="input"><option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div className="md:col-span-3"><label className="label">备注（原因）</label><input name="note" className="input" placeholder="如：受潮报废 / 给华锦打样" /></div>
            <div className="flex items-end"><button className="btn btn-primary w-full">确认出库</button></div>
          </form>
        </>
      ) : (
        <form action={stockTransfer} className="card grid gap-3 md:grid-cols-4">
          <div className="md:col-span-4"><label className="label">调出批次 *</label><select name="lot" className="input" required><option value="">请选择</option>{options}</select></div>
          <div><label className="label">调入仓库 *</label><select name="toWarehouseId" className="input">{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
          <div><label className="label">数量 *</label><input name="qty" type="number" step="any" className="input" required /></div>
          <div className="md:col-span-2"><label className="label">备注</label><input name="note" className="input" /></div>
          <div><button className="btn btn-primary">确认调拨</button></div>
          {warehouses.length < 2 && <p className="sub md:col-span-4">只有一个仓库。需要调拨请先到"仓库"里新增。</p>}
        </form>
      )}
    </div>
  );
}
