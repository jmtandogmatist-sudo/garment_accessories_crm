import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { OUT_TYPES, stockLots, skuLabel } from "@/lib/inventory";
import { stockOut, stockTransfer } from "@/actions/inventory";
import InvTabs from "../InvTabs";

export default async function StockOutPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; model?: string; msg?: string; err?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const transfer = sp.tab === "transfer";
  const modelHint = sp.model?.trim().toUpperCase() ?? "";

  const [lots, warehouses, suppliers] = await Promise.all([
    stockLots(),
    db.warehouse.findMany({ where: { active: true } }),
    db.supplier.findMany(),
  ]);

  const live = lots
    .filter((l) => l.qty > 1e-6)
    .sort((a, b) => {
      if (modelHint) {
        const aHit = a.modelCode.toUpperCase() === modelHint ? 0 : 1;
        const bHit = b.modelCode.toUpperCase() === modelHint ? 0 : 1;
        if (aHit !== bHit) return aHit - bHit;
      }
      return a.modelCode.localeCompare(b.modelCode);
    });

  const whName = (id: number) => warehouses.find((w) => w.id === id)?.name ?? "—";
  const defaultMatchingLot = modelHint
    ? live.find((l) => l.modelCode.toUpperCase() === modelHint)
    : undefined;
  const lotVal = (l: (typeof live)[number]) =>
    JSON.stringify([l.warehouseId, l.modelCode, l.thickness, l.width, l.color, l.unit, l.batchNo]);

  const options = live.map((l) => (
    <option key={lotVal(l)} value={lotVal(l)}>
      {skuLabel(l)} · 批次 {l.batchNo || "—"} · {whName(l.warehouseId)} · 剩 {fmtNum(l.qty)}
      {l.unit}
      {l.expiryDate ? ` · 保质期 ${fmtDate(l.expiryDate)}` : ""}
    </option>
  ));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">出库 / 调拨</h1>
        <p className="sub mt-0.5">
          给客户发货不在此处录单（经我方仓库发货时会自动按先进先出出库）。此处登记退供应商、报废、样品领用与仓库调拨。
        </p>
      </div>

      <InvTabs active="/inventory/out" />

      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/inventory/out"
          className={`btn btn-sm ${!transfer ? "btn-primary" : ""}`}
        >
          出库登记
        </Link>
        <Link
          href="/inventory/out?tab=transfer"
          className={`btn btn-sm ${transfer ? "btn-primary" : ""}`}
        >
          仓库调拨
        </Link>
        {modelHint && (
          <span className="rounded-md border border-[#0284C7]/25 bg-[#E0F2FE]/60 px-2.5 py-1 font-mono text-xs text-[#0369A1]">
            已优先置顶型号 {modelHint} 在库批次
          </span>
        )}
      </div>

      {!transfer ? (
        <form action={stockOut} className="card grid gap-3 md:grid-cols-4">
          <div className="md:col-span-4">
            <label className="label">从哪个批次出 *</label>
            <select
              name="lot"
              className="input font-mono text-xs"
              defaultValue={defaultMatchingLot ? lotVal(defaultMatchingLot) : ""}
              required
            >
              <option value="">请选择</option>
              {options}
            </select>
          </div>
          <div>
            <label className="label">出库类型</label>
            <select name="type" className="input">
              {OUT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">数量（米 / ㎡）*</label>
            <input name="qty" type="number" step="any" className="input font-mono tabular-nums" required />
          </div>
          <div>
            <label className="label">日期</label>
            <input type="date" name="date" className="input font-mono tabular-nums" defaultValue={dayKey(new Date())} />
          </div>
          <div>
            <label className="label">退给哪个供应商（选填）</label>
            <select name="supplierId" className="input">
              <option value="">—</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="label">备注（原因）</label>
            <input name="note" className="input" placeholder="如：受潮报废 / 给华锦打样" />
          </div>
          <div className="flex items-end">
            <button className="btn btn-primary w-full">确认出库</button>
          </div>
        </form>
      ) : (
        <form action={stockTransfer} className="card grid gap-3 md:grid-cols-4">
          <div className="md:col-span-4">
            <label className="label">调出批次 *</label>
            <select name="lot" className="input font-mono text-xs" required>
              <option value="">请选择</option>
              {options}
            </select>
          </div>
          <div>
            <label className="label">调入仓库 *</label>
            <select name="toWarehouseId" className="input">
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">数量 *</label>
            <input name="qty" type="number" step="any" className="input font-mono tabular-nums" required />
          </div>
          <div className="md:col-span-2">
            <label className="label">备注</label>
            <input name="note" className="input" />
          </div>
          <div>
            <button className="btn btn-primary">确认调拨</button>
          </div>
          {warehouses.length < 2 && (
            <p className="sub md:col-span-4">只有一个仓库。需要调拨请先到“仓库设置”里新增。</p>
          )}
        </form>
      )}
    </div>
  );
}
