import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { skuLabel, movesWhere } from "@/lib/inventory";
import { voidVoucher } from "@/actions/inventory";
import ConfirmButton from "@/components/ConfirmButton";
import CopyTextButton from "@/components/CopyTextButton";
import Pager from "@/components/Pager";
import InvTabs from "../InvTabs";

const TYPES = [
  "期初入库",
  "采购入库",
  "退货入库",
  "其他入库",
  "盘盈",
  "调拨入",
  "销售出库",
  "退供应商",
  "报废",
  "样品领用",
  "其他出库",
  "盘亏",
  "调拨出",
];

export default async function MovesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    type?: string;
    from?: string;
    to?: string;
    dir?: string;
    page?: string;
    size?: string;
    msg?: string;
    err?: string;
  }>;
}) {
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

  const qs = new URLSearchParams(
    Object.entries(sp).filter(([k, v]) => v && !["msg", "err", "page", "size"].includes(k)) as [
      string,
      string,
    ][],
  ).toString();
  const href = (p: Record<string, string>) =>
    "/inventory/moves?" +
    new URLSearchParams(
      Object.entries({
        q: sp.q ?? "",
        type: sp.type ?? "",
        from: sp.from ?? "",
        to: sp.to ?? "",
        dir: sp.dir ?? "",
        size: String(size),
        page: String(page),
        ...p,
      }).filter(([, v]) => v),
    ).toString();

  const inSum = sums.find((s) => s.direction === "in")?._sum.qty ?? 0;
  const outSum = sums.find((s) => s.direction === "out")?._sum.qty ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">出入库流水</h1>
          <p className="sub mt-0.5 tabular-nums">
            共 {total} 条流水；本筛选入库 {fmtNum(inSum)}，出库 {fmtNum(outSum)}（米与平方米混合时仅供参考）
          </p>
        </div>
        <a href={`/api/export/stock-moves?${qs}`} className="btn">
          导出 Excel
        </a>
      </div>

      <InvTabs active="/inventory/moves" />

      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      {/* 紧凑单行筛选栏 */}
      <form className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <select name="dir" aria-label="方向" className="input h-8 w-24 py-1 text-xs" defaultValue={sp.dir ?? ""}>
          <option value="">全部方向</option>
          <option value="in">入库</option>
          <option value="out">出库</option>
        </select>
        <select name="type" aria-label="类型" className="input h-8 w-28 py-1 text-xs" defaultValue={sp.type ?? ""}>
          <option value="">全部类型</option>
          {TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <div className="flex items-center gap-1 text-xs text-[#64748B]">
          <span>从</span>
          <input
            type="date"
            name="from"
            aria-label="开始日期"
            className="input h-8 w-36 py-1 font-mono text-xs tabular-nums"
            defaultValue={sp.from}
          />
          <span>至</span>
          <input
            type="date"
            name="to"
            aria-label="结束日期"
            className="input h-8 w-36 py-1 font-mono text-xs tabular-nums"
            defaultValue={sp.to}
          />
        </div>
        <input
          name="q"
          className="input h-8 min-w-[200px] flex-1 py-1 text-xs"
          defaultValue={sp.q}
          placeholder="型号 / 批次 / 凭证单号 / 订单号"
        />
        <button className="btn btn-sm h-8">筛选</button>
        {(sp.dir || sp.type || sp.from || sp.to || sp.q) && (
          <Link href="/inventory/moves" className="btn btn-sm h-8">
            重置
          </Link>
        )}
      </form>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[68vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">日期</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">凭证单号</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">业务类型</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">型号 / 规格</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">批次</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">仓库</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">数量</th>
                {u.canSeeCost && <th className="bg-[#F8FAFC] text-right whitespace-nowrap">成本</th>}
                <th className="bg-[#F8FAFC] whitespace-nowrap">关联订单 / 备注</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">经办人</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id} className="group transition-colors hover:bg-[#F8FAFC]">
                  <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                    {fmtDate(m.date)}
                  </td>
                  <td className="whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                        {m.voucherNo}
                      </span>
                      <CopyTextButton text={m.voucherNo} label="复制单号" />
                    </div>
                  </td>
                  <td className="whitespace-nowrap">
                    <span className={`badge ${m.direction === "in" ? "b-grn" : "b-blue"}`}>
                      {m.type}
                    </span>
                  </td>
                  <td className="font-mono text-xs font-medium text-[#0F172A]">{skuLabel(m)}</td>
                  <td className="whitespace-nowrap">
                    <span className="font-mono text-xs text-[#334155]">{m.batchNo || "—"}</span>
                    {m.supplierLot && <div className="sub font-mono">供方批 {m.supplierLot}</div>}
                  </td>
                  <td className="whitespace-nowrap text-xs text-[#475569]">
                    {warehouses.find((w) => w.id === m.warehouseId)?.name ?? "—"}
                  </td>
                  <td
                    className={`text-right font-mono font-semibold whitespace-nowrap tabular-nums ${
                      m.direction === "out" ? "text-[#0284C7]" : "text-[#059669]"
                    }`}
                  >
                    {m.direction === "in" ? "+" : "−"}
                    {fmtNum(m.qty)} {m.unit}
                  </td>
                  {u.canSeeCost && (
                    <td className="text-right font-mono whitespace-nowrap tabular-nums">
                      {m.unitCost?.toString() ?? "—"}
                    </td>
                  )}
                  <td>
                    {m.orderId ? (
                      <Link href={`/orders/${m.orderId}`} className="link font-mono text-xs">
                        {m.orderNo}
                      </Link>
                    ) : null}
                    {m.note && <div className="sub max-w-[220px] truncate" title={m.note}>{m.note}</div>}
                  </td>
                  <td className="whitespace-nowrap text-xs text-[#475569]">
                    {users.find((x) => x.id === m.userId)?.name ?? "系统"}
                  </td>
                  <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                    {!m.orderId && !m.shipmentId && !m.purchaseItemId ? (
                      <form action={voidVoucher.bind(null, m.voucherNo)}>
                        <ConfirmButton
                          className="text-xs font-medium text-[#EF4444] hover:underline"
                          message={`撤销整张单据 ${m.voucherNo}？`}
                        >
                          撤销
                        </ConfirmButton>
                      </form>
                    ) : (
                      <span className="text-[11px] text-slate-400">订单联动</span>
                    )}
                  </td>
                </tr>
              ))}
              {!moves.length && (
                <tr>
                  <td colSpan={u.canSeeCost ? 11 : 10} className="py-10 text-center text-sm text-[#64748B]">
                    没有符合条件的出入库流水
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pager total={total} page={page} size={size} href={href} />
    </div>
  );
}
