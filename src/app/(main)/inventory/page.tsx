import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayDiff, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { isHeldLot, isExpired, stockLots, skuKey, skuLabel, EXPIRY_WARN_DAYS, type Lot } from "@/lib/inventory";
import { setSafetyStock } from "@/actions/inventory";
import InvTabs from "./InvTabs";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string; wh?: string; view?: string; msg?: string; err?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const q = sp.q?.trim().toUpperCase();
  const wh = sp.wh ? Number(sp.wh) : undefined;
  const byLot = sp.view === "lot";
  const [lotsAll, warehouses, safety] = await Promise.all([
    stockLots({ ...(wh ? { warehouseId: wh } : {}), ...(q ? { OR: [{ modelCode: { contains: q } }, { productName: { contains: sp.q!.trim() } }, { batchNo: { contains: q } }] } : {}) }),
    db.warehouse.findMany({ orderBy: { id: "asc" } }),
    db.safetyStock.findMany(),
  ]);
  const now = new Date();
  const lots = lotsAll.filter((l) => l.qty > 1e-6);
  const whName = (id: number) => warehouses.find((w) => w.id === id)?.name ?? "—";
  const minOf = (l: Lot) => safety.find((x) => x.modelCode === l.modelCode && x.thickness === (l.thickness ?? 0) && x.width === (l.width ?? 0) && x.color === (l.color ?? "") && x.unit === l.unit)?.minQty ?? null;
  // 按规格汇总
  const skus = new Map<string, { s: Lot; qty: number; held: number; usable: number; value: number; lots: number; expiring: number; lastIn: Date | null }>();
  for (const l of lots) {
    const k = skuKey(l);
    const g = skus.get(k) ?? { s: l, qty: 0, held: 0, usable: 0, value: 0, lots: 0, expiring: 0, lastIn: null };
    if (isHeldLot(l)) g.held += l.qty;
    if (!isHeldLot(l) && !isExpired(l.expiryDate, now)) g.usable += l.qty;
    g.qty += l.qty; g.value += l.qty * (l.avgCost ?? 0); g.lots++;
    if (l.expiryDate && dayDiff(l.expiryDate, now) <= EXPIRY_WARN_DAYS) g.expiring++;
    if (!g.lastIn || (l.lastIn && l.lastIn > g.lastIn)) g.lastIn = l.lastIn;
    skus.set(k, g);
  }
  // 设了安全库存但已经没货的规格也要显示
  for (const x of safety) {
    const s = { modelCode: x.modelCode, thickness: x.thickness || null, width: x.width || null, color: x.color || null, unit: x.unit };
    const k = skuKey(s);
    if (!skus.has(k) && (!q || x.modelCode.includes(q))) skus.set(k, { s: { ...s, warehouseId: 0, batchNo: "", supplierLot: null, receiptId: null, inspectionStatus: "免检", supplierId: null, qty: 0, expiryDate: null, firstIn: null, lastIn: null, avgCost: null, productName: null }, qty: 0, held: 0, usable: 0, value: 0, lots: 0, expiring: 0, lastIn: null });
  }
  const skuRows = [...skus.values()].sort((a, b) => a.s.modelCode.localeCompare(b.s.modelCode));
  const low = skuRows.filter((g) => { const m = minOf(g.s); return m != null && g.usable < m; });
  const expiring = lots.filter((l) => l.expiryDate && dayDiff(l.expiryDate, now) <= EXPIRY_WARN_DAYS);
  const totalValue = lots.reduce((a, l) => a + l.qty * (l.avgCost ?? 0), 0);
  const exp = (d: Date | null) => {
    if (!d) return "—";
    const dd = dayDiff(d, now);
    return <span className={dd < 0 ? "font-semibold text-red-600" : dd <= EXPIRY_WARN_DAYS ? "text-amber-700" : ""}>{fmtDate(d)}{dd < 0 ? " 已过期" : dd <= EXPIRY_WARN_DAYS ? ` 剩 ${dd} 天` : ""}</span>;
  };
  const link = (p: Record<string, string | undefined>) => "/inventory?" + new URLSearchParams(Object.entries({ q: sp.q, wh: sp.wh, view: sp.view, ...p }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-semibold">库存</h1><p className="sub">库存 = 出入库流水汇总。胶条按米、整幅按平方米计；按盘入库会换算成米。发货出库按"先到期、先入库先出"。</p></div>
        <div className="flex gap-2"><Link href="/inventory/in" className="btn btn-primary">+ 入库</Link><Link href="/inventory/out" className="btn">出库</Link></div>
      </div>
      <InvTabs active="/inventory" />
      {sp.msg && <div className="warn mb-3">✓ {sp.msg}</div>}
      {sp.err && <div className="err mb-3">⚠ {sp.err}</div>}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["在库规格", skuRows.filter((g) => g.qty > 0).length, ""], ["在库批次", lots.length, ""], ["低于安全库存", low.length, "red"], [`${EXPIRY_WARN_DAYS} 天内到期 / 已过期批次`, expiring.length, "yel"]].map(([l, v, tone]) => (
          <div key={l as string} className={`rounded-xl border p-4 ${tone && (v as number) ? (tone === "red" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50") : "border-gray-200 bg-white"}`}>
            <div className={`text-2xl font-bold ${tone && (v as number) ? (tone === "red" ? "text-red-600" : "text-amber-700") : ""}`}>{v as number}</div><div className="sub text-[13px]">{l as string}</div>
          </div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link href={link({ view: undefined })} className={`btn btn-sm ${!byLot ? "btn-primary" : ""}`}>按规格汇总</Link>
        <Link href={link({ view: "lot" })} className={`btn btn-sm ${byLot ? "btn-primary" : ""}`}>按批次明细</Link>
        <form className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
          {byLot && <input type="hidden" name="view" value="lot" />}
          <select name="wh" className="input min-w-0 flex-1 sm:w-36 sm:flex-none" defaultValue={sp.wh ?? ""}><option value="">全部仓库</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          <input name="q" defaultValue={sp.q} className="input min-w-0 flex-1 sm:w-52 sm:flex-none" placeholder="型号 / 品名 / 批次" />
          <button className="btn shrink-0">筛选</button>
        </form>
      </div>
      {u.canSeeCost && <p className="sub mb-2">库存金额（按加权平均入库成本）：<b className="text-gray-800">{fmtNum(totalValue)}</b> 元</p>}

      <div className="card overflow-x-auto p-0">
        {!byLot ? (
          <table className="tbl">
            <thead><tr><th>型号 / 规格</th><th>品名</th><th className="text-right">库存</th><th>批次数</th><th>最近入库</th>{u.canSeeCost && <><th className="text-right">成本均价</th><th className="text-right">金额</th></>}<th>安全库存</th></tr></thead>
            <tbody>
              {skuRows.map((g) => {
                const min = minOf(g.s);
                const isLow = min != null && g.usable < min;
                return (
                  <tr key={skuKey(g.s)} className={isLow ? "border-l-4 border-l-red-500" : ""}>
                    <td><Link href={`/inventory/moves?q=${encodeURIComponent(g.s.modelCode)}`} className="link font-medium">{skuLabel(g.s)}</Link>{g.expiring > 0 && <span className="badge b-yel ml-1">{g.expiring} 批临期</span>}</td>
                    <td className="sub">{g.s.productName ?? "—"}</td>
                    <td className={`text-right font-semibold ${isLow ? "text-red-600" : ""}`}>{fmtNum(g.qty)} {g.s.unit}{g.held > 0 && <div className="sub">质检隔离 {fmtNum(g.held)} {g.s.unit}</div>}</td>
                    <td>{g.lots}</td>
                    <td>{fmtDate(g.lastIn)}</td>
                    {u.canSeeCost && <><td className="text-right">{g.qty ? fmtNum(g.value / g.qty, 4) : "—"}</td><td className="text-right">{fmtNum(g.value)}</td></>}
                    <td>
                      <form action={setSafetyStock} className="flex items-center gap-1">
                        {(["modelCode", "thickness", "width", "color", "unit"] as const).map((k) => <input key={k} type="hidden" name={k} value={String(g.s[k] ?? "")} />)}
                        <input name="minQty" type="number" step="any" className="input w-24 py-0.5" defaultValue={min ?? ""} placeholder="不设" />
                        <button className="btn btn-sm">保存</button>
                        {isLow && <span className="badge b-red">不足</span>}
                      </form>
                    </td>
                  </tr>
                );
              })}
              {!skuRows.length && <tr><td colSpan={8} className="py-8 text-center text-gray-400">没有库存。<Link href="/inventory/in" className="link">去入库</Link></td></tr>}
            </tbody>
          </table>
        ) : (
          <table className="tbl">
            <thead><tr><th>型号 / 规格</th><th>批次</th><th>仓库</th><th className="text-right">数量</th><th>首次入库</th><th>库龄</th><th>保质期</th>{u.canSeeCost && <><th className="text-right">成本</th><th className="text-right">金额</th></>}</tr></thead>
            <tbody>
              {lots.sort((a, b) => a.modelCode.localeCompare(b.modelCode) || (a.firstIn?.getTime() ?? 0) - (b.firstIn?.getTime() ?? 0)).map((l, i) => (
                <tr key={i}>
                  <td>{skuLabel(l)}<div className="sub">{l.productName}</div></td>
                  <td><Link href={`/inventory/moves?q=${encodeURIComponent(l.batchNo)}`} className="link">{l.batchNo || "—"}</Link>{l.inspectionStatus !== "免检" && <div className="sub">{l.inspectionStatus}</div>}</td>
                  <td>{whName(l.warehouseId)}</td>
                  <td className="text-right font-semibold">{fmtNum(l.qty)} {l.unit}</td>
                  <td>{fmtDate(l.firstIn)}</td>
                  <td>{l.firstIn ? `${dayDiff(now, l.firstIn)} 天` : "—"}</td>
                  <td>{exp(l.expiryDate)}</td>
                  {u.canSeeCost && <><td className="text-right">{l.avgCost ?? "—"}</td><td className="text-right">{l.avgCost != null ? fmtNum(l.qty * l.avgCost) : "—"}</td></>}
                </tr>
              ))}
              {!lots.length && <tr><td colSpan={9} className="py-8 text-center text-gray-400">没有库存</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
