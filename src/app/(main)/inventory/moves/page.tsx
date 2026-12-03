import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { skuLabel, movesWhere } from "@/lib/inventory";
import { voidVoucher } from "@/actions/inventory";
import ConfirmButton from "@/components/ConfirmButton";
import Pager from "@/components/Pager";
import InvTabs from "../InvTabs";

const TYPES = ["期初入库", "采购入库", "退货入库", "其他入库", "盘盈", "调拨入", "销售出库", "退供应商", "报废", "样品领用", "其他出库", "盘亏", "调拨出"];

export default async function MovesPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; from?: string; to?: string; dir?: string; page?: string; size?: string; msg?: string; err?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const where = movesWhere(sp);
  const size = [20, 50, 100].includes(Number(sp.size)) ? Number(sp.size) : 50;
  const [total, sums, warehouses, users] = await Promise.all([
    db.stockMove.count({ where }),
    db.stockMove.groupBy({ by: ["direction"], where, _sum: { qty: true } }),
    db.warehouse.findMany(),
    db.user.findMany({ select: { id: true, name: true } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const moves = await db.stockMove.findMany({
    where,
    orderBy: [{ date: "desc" }, { id: "desc" }],
    skip: (page - 1) * size,
    take: size,
  });
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && !["msg", "err", "page", "size"].includes(k)) as [string, string][]).toString();
  const href = (p: Record<string, string>) => "/inventory/moves?" + new URLSearchParams(Object.entries({ q: sp.q ?? "", type: sp.type ?? "", from: sp.from ?? "", to: sp.to ?? "", dir: sp.dir ?? "", size: String(size), page: String(page), ...p }).filter(([, v]) => v)).toString();
  const inSum = sums.find((s) => s.direction === "in")?._sum.qty ?? 0;
  const outSum = sums.find((s) => s.direction === "out")?._sum.qty ?? 0;
  return (
    <div>
      <h1 className="mb-3 text-xl font-semibold">出入库流水</h1>
      <InvTabs active="/inventory/moves" />
      {sp.msg && <div className="warn mb-3">✓ {sp.msg}</div>}
      {sp.err && <div className="err mb-3">⚠ {sp.err}</div>}
      <form className="mb-3 flex flex-wrap items-end gap-2">
        <div><label className="label">方向</label><select name="dir" className="input w-24" defaultValue={sp.dir ?? ""}><option value="">全部</option><option value="in">入库</option><option value="out">出库</option></select></div>
        <div><label className="label">类型</label><select name="type" className="input w-28" defaultValue={sp.type ?? ""}><option value="">全部</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><label className="label">从</label><input type="date" name="from" className="input" defaultValue={sp.from} /></div>
        <div><label className="label">到</label><input type="date" name="to" className="input" defaultValue={sp.to} /></div>
        <div><label className="label">型号 / 批次 / 单号 / 订单号</label><input name="q" className="input w-56" defaultValue={sp.q} /></div>
        <button className="btn">筛选</button>
        <a href={`/api/export/stock-moves?${qs}`} className="btn">导出 Excel</a>
      </form>
      <p className="sub mb-2">共 {total} 条；入库 {fmtNum(inSum)}，出库 {fmtNum(outSum)}（米和平方米混合时仅供参考）</p>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>日期</th><th>单号</th><th>类型</th><th>型号 / 规格</th><th>批次</th><th>仓库</th><th className="text-right">数量</th>{u.canSeeCost && <th className="text-right">成本</th>}<th>关联</th><th>经办</th><th></th></tr></thead>
          <tbody>
            {moves.map((m) => (
              <tr key={m.id}>
                <td className="whitespace-nowrap">{fmtDate(m.date)}</td>
                <td className="whitespace-nowrap">{m.voucherNo}</td>
                <td><span className={`badge ${m.direction === "in" ? "b-grn" : "b-blue"}`}>{m.type}</span></td>
                <td>{skuLabel(m)}</td>
                <td>{m.batchNo || "—"}{m.supplierLot && <div className="sub">供方批 {m.supplierLot}</div>}</td>
                <td>{warehouses.find((w) => w.id === m.warehouseId)?.name}</td>
                <td className={`text-right font-medium ${m.direction === "out" ? "text-blue-700" : "text-emerald-700"}`}>{m.direction === "in" ? "+" : "−"}{fmtNum(m.qty)} {m.unit}</td>
                {u.canSeeCost && <td className="text-right">{m.unitCost?.toString() ?? "—"}</td>}
                <td>{m.orderId ? <Link href={`/orders/${m.orderId}`} className="link">{m.orderNo}</Link> : ""}{m.note && <div className="sub">{m.note}</div>}</td>
                <td>{users.find((x) => x.id === m.userId)?.name ?? "系统"}</td>
                <td>{!m.orderId && !m.shipmentId && !m.purchaseItemId && <form action={voidVoucher.bind(null, m.voucherNo)}><ConfirmButton className="text-xs text-red-500" message={`撤销整张单据 ${m.voucherNo}？`}>撤销</ConfirmButton></form>}</td>
              </tr>
            ))}
            {!moves.length && <tr><td colSpan={11} className="py-8 text-center text-gray-400">没有记录</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager total={total} page={page} size={size} href={href} />
    </div>
  );
}
