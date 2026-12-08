import { ExportCheck } from "@/components/ExportPicker";
import { fmtNum, spec } from "@/lib/orders";
import type { OrderFinancialMetrics } from "@/lib/orderMetrics";

export interface OrderItemRow {
  id: number;
  modelCode: string;
  productName: string | null;
  thickness: number | null;
  width: number | null;
  color: string | null;
  qty: number;
  unit: string;
  meters: number | null;
  price: { toString(): string };
  amount: { toString(): string; toFixed(digits: number): string };
  listPrice: { toString(): string } | null;
  markup: number | null;
  receivedQty: number;
  mismatchReason: string | null;
  scheme: { code: string } | null;
}

interface OrderItemsTableProps {
  items: OrderItemRow[];
  isReturn: boolean;
  hasShipments: boolean;
  hasLivePurchases: boolean;
  arrLabel: string;
  taxIncluded: boolean;
  canSeeCost: boolean;
  shipped: Map<number, number>;
  arrivedByItem: Map<number, number>;
  metrics: OrderFinancialMetrics;
}

export function OrderItemsTable({
  items,
  isReturn,
  hasShipments,
  hasLivePurchases,
  arrLabel,
  taxIncluded,
  canSeeCost,
  shipped,
  arrivedByItem,
  metrics,
}: OrderItemsTableProps) {
  return (
    <section className="card relative" aria-label={isReturn ? "退换货明细" : "订单明细"}>
      <ExportCheck k="items" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="card-title mb-0">{isReturn ? "退换货明细" : "订单明细"}</h3>
        <span className="font-mono text-[12px] text-muted tabular-nums">
          共 {items.length} 项规格
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border-subtle">
        <table className="tbl">
          <thead>
            <tr>
              <th>型号</th>
              <th>规格 / 颜色</th>
              <th className="text-right">数量</th>
              {isReturn ? (
                <th className="text-right">已收退货</th>
              ) : (
                <>
                  <th className="text-right">{arrLabel}</th>
                  <th className="text-right">已发</th>
                  <th className="text-right">未发</th>
                </>
              )}
              <th className="text-right">单价</th>
              {canSeeCost && !isReturn && <th className="text-right">成本单价</th>}
              <th className="text-right">金额</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const sh = shipped.get(it.id) ?? 0;
              const left = Math.max(0, it.qty - sh);
              const costDetail = canSeeCost && !isReturn ? metrics.itemCosts[it.id] : undefined;

              return (
                <tr key={it.id}>
                  <td>
                    <span className="font-mono font-semibold whitespace-nowrap text-brand-navy">
                      {it.modelCode}
                    </span>
                    <div className="sub">{it.productName ?? "产品库外型号"}</div>
                    {it.scheme && (
                      <div className="mt-0.5 font-mono text-[11.5px] font-medium text-brand-teal-dark">
                        方案 {it.scheme.code}
                      </div>
                    )}
                    {it.mismatchReason && (
                      <div className="mt-0.5 text-xs font-medium text-amber-700">
                        与方案不一致：{it.mismatchReason}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="font-mono text-[12.5px] text-ink">{spec(it)}</span>
                    <div className="sub">{it.color || "—"}</div>
                  </td>
                  <td className="text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="font-medium text-ink">
                      {fmtNum(it.qty)} {it.unit}
                    </span>
                    {it.unit === "盘" && (
                      <div className="sub">{fmtNum(it.meters)} 米</div>
                    )}
                  </td>
                  {isReturn ? (
                    <td className="text-right font-mono tabular-nums">
                      {fmtNum(it.receivedQty)}
                    </td>
                  ) : (
                    <>
                      <td className="text-right font-mono tabular-nums text-ink-secondary">
                        {hasLivePurchases ? fmtNum(arrivedByItem.get(it.id) ?? 0) : "—"}
                      </td>
                      <td className="text-right font-mono tabular-nums text-ink-secondary">
                        {fmtNum(sh)}
                      </td>
                      <td
                        className={`text-right font-mono tabular-nums ${
                          left > 0 && hasShipments ? "font-semibold text-red-600" : "text-ink"
                        }`}
                      >
                        {fmtNum(left)}
                      </td>
                    </>
                  )}
                  <td className="text-right font-mono tabular-nums text-ink">
                    {it.price.toString()}
                  </td>
                  {canSeeCost && !isReturn && (
                    <td className="text-right font-mono text-xs tabular-nums text-muted whitespace-nowrap">
                      {costDetail?.source === "purchase" ? (
                        `进价 ${costDetail.unitCost}`
                      ) : costDetail?.source === "list" ? (
                        `表价 ${it.listPrice} × ${it.markup}`
                      ) : (
                        <span className="font-sans font-medium text-amber-700">未填</span>
                      )}
                    </td>
                  )}
                  <td className="text-right font-mono font-semibold tabular-nums text-brand-navy">
                    {fmtNum(it.amount)}
                  </td>
                </tr>
              );
            })}
            {!items.length && (
              <tr>
                <td colSpan={canSeeCost && !isReturn ? 9 : 8} className="sub py-6 text-center">
                  尚未制单明细。点击右上方「去制单」录入胶条型号、规格与交期数量。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-[13.5px]">
        <div>
          合计 <b className="font-mono text-[15px] text-brand-navy tabular-nums">{fmtNum(metrics.total)}</b> 元（
          {taxIncluded ? "含税" : "不含税"}）
        </div>
        {canSeeCost && !isReturn && metrics.total.gt(0) && (
          metrics.costKnown && metrics.cost && metrics.margin ? (
            <span className="sub font-mono tabular-nums">
              成本约 {fmtNum(metrics.cost)}，毛利约 {fmtNum(metrics.margin)}（{metrics.marginPct}%）
            </span>
          ) : (
            <span className="text-xs font-medium text-amber-700">
              有型号没有进价，毛利算不出，请在采购单上填写进价
            </span>
          )
        )}
      </div>
    </section>
  );
}
