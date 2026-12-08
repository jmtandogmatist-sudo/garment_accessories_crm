import Link from "next/link";
import ConfirmButton from "@/components/ConfirmButton";
import { ExportCheck } from "@/components/ExportPicker";
import { cancelOrder, changeOrder } from "@/actions/orders";
import { fmtDateTime } from "@/lib/dates";
import { fmtNum, statusColor } from "@/lib/orders";
import type { OrderFinancialMetrics } from "@/lib/orderMetrics";

interface StatementRef {
  id: number;
  no: string;
  partyType: string;
  status: string;
}

interface OrderRightRailProps {
  order: {
    id: number;
    customerId: number;
    shipMode: string;
    styleNo: string | null;
    poNo: string | null;
    settlement: string;
    taxIncluded: boolean;
    receivedAt: Date;
    madeAt: Date | null;
    note: string | null;
    customer: { name: string };
    factory: { name: string; contact: string | null; phone: string | null } | null;
    supplier: { name: string } | null;
    sales: { name: string } | null;
    follower: { name: string } | null;
    parent: { id: number; no: string } | null;
    children: { id: number; no: string; kind: string; status: string }[];
  };
  isReturn: boolean;
  canSeeCost: boolean;
  metrics: OrderFinancialMetrics;
  statements: StatementRef[];
  livePurchases: { no: string }[];
  canChange: boolean;
  canCancel: boolean;
}

export function OrderRightRail({
  order: o,
  isReturn,
  canSeeCost,
  metrics,
  statements,
  livePurchases,
  canChange,
  canCancel,
}: OrderRightRailProps) {
  return (
    <aside className="space-y-4 lg:sticky lg:top-6">
      {/* 1. 金额与财务摘要卡（成本、毛利与对账单仅向有 canSeeCost 权限者渲染） */}
      <section className="card space-y-3" aria-label="金额与结算摘要">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              {isReturn ? "REFUNDABLE AMOUNT" : "订单总额"}
            </div>
            <div className="mt-1 font-mono text-[24px] font-bold tracking-tight text-brand-navy tabular-nums">
              {fmtNum(metrics.total)} <span className="text-[13px] font-medium text-muted">元</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="badge b-blue">{o.taxIncluded ? "含税" : "不含税"}</span>
            <span className="sub">{o.settlement}</span>
          </div>
        </div>

        {canSeeCost && (
          <div className="space-y-2.5 border-t border-border-subtle pt-3 text-[13px]">
            {!isReturn && metrics.total.gt(0) && (
              metrics.costKnown && metrics.cost && metrics.margin ? (
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-surface-ice/75 p-2.5">
                  <div>
                    <div className="sub">预估总成本</div>
                    <div className="font-mono font-semibold text-ink tabular-nums">
                      {fmtNum(metrics.cost)} 元
                    </div>
                  </div>
                  <div>
                    <div className="sub">预计毛利（{metrics.marginPct}%）</div>
                    <div className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {fmtNum(metrics.margin)} 元
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800">
                  部分规格缺少采购进价，毛利暂无法汇总。
                </div>
              )
            )}

            <div className="space-y-1">
              <div className="sub">关联对账单</div>
              {statements.length > 0 ? (
                <ul className="space-y-1">
                  {statements.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <Link href={`/finance/statements/${s.id}`} className="link font-mono text-[12.5px]">
                        {s.no}
                      </Link>
                      <span className="sub">
                        {s.partyType === "customer" ? "客户" : "供应商"} · {s.status}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="sub">暂未纳入对账单</div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 2. 基本信息与往来台账（含 ExportCheck info 锚点） */}
      <section className="card relative" aria-label="基本信息">
        <ExportCheck k="info" />
        <h3 className="card-title">基本信息</h3>
        <dl className="grid grid-cols-[80px_1fr] gap-y-2 gap-x-2 text-[13px]">
          <dt className="sub">客户</dt>
          <dd className="min-w-0">
            <Link href={`/customers/${o.customerId}`} className="link font-medium">
              {o.customer.name}
            </Link>
          </dd>

          <dt className="sub">收货工厂</dt>
          <dd className="min-w-0 text-ink">
            {o.factory
              ? `${o.factory.name}${o.factory.contact ? `（${o.factory.contact} ${o.factory.phone ?? ""}）` : ""}`
              : "—"}
          </dd>

          <dt className="sub">供应商</dt>
          <dd className="min-w-0 text-ink">{o.supplier?.name ?? "按产品自动判断"}</dd>

          <dt className="sub">发货方式</dt>
          <dd>
            <span className="badge b-gray">{o.shipMode}</span>
          </dd>

          <dt className="sub">客户款号</dt>
          <dd className="font-mono text-ink">{o.styleNo ?? "—"}</dd>

          <dt className="sub">客户 PO</dt>
          <dd className="font-mono text-ink">{o.poNo ?? "—"}</dd>

          <dt className="sub">业务 / 跟单</dt>
          <dd className="text-ink">
            {o.sales?.name ?? "—"} / {o.follower?.name ?? "—"}
          </dd>

          <dt className="sub">接单时间</dt>
          <dd className="font-mono text-[12px] text-ink-secondary tabular-nums">
            {fmtDateTime(o.receivedAt)}
          </dd>

          <dt className="sub">制单时间</dt>
          <dd className="font-mono text-[12px] text-ink-secondary tabular-nums">
            {fmtDateTime(o.madeAt)}
          </dd>

          <dt className="sub">结算</dt>
          <dd className="text-ink">
            {o.settlement} · {o.taxIncluded ? "含税" : "不含税"}
          </dd>

          {o.note && (
            <>
              <dt className="sub">备注</dt>
              <dd className="whitespace-pre-wrap break-words text-ink">{o.note}</dd>
            </>
          )}

          {o.parent && (
            <>
              <dt className="sub">原订单</dt>
              <dd>
                <Link href={`/orders/${o.parent.id}`} className="link font-mono">
                  {o.parent.no}
                </Link>
              </dd>
            </>
          )}
        </dl>
      </section>

      {/* 3. 补货 / 退换货衍生单据 */}
      {!isReturn && (
        <section className="card no-print">
          <h3 className="card-title">补货 / 退换货</h3>
          {o.children.length > 0 && (
            <ul className="mb-3 space-y-1.5 text-[13px]">
              {o.children.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Link href={`/orders/${c.id}`} className="link font-mono">
                      {c.no}
                    </Link>
                    <span className="sub">{c.kind}</span>
                  </span>
                  <span className={`badge ${statusColor[c.status]}`}>{c.status}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Link href={`/orders/new?parent=${o.id}&kind=补货`} className="btn btn-sm flex-1">
              + 补货单
            </Link>
            <Link href={`/orders/new?parent=${o.id}&kind=退换货`} className="btn btn-sm flex-1">
              + 退换货单
            </Link>
          </div>
          <p className="sub mt-2 leading-relaxed">
            补货单走确认与发货流程；退换货单走收退货与退款/换货/补差流程。
          </p>
        </section>
      )}

      {/* 4. 变更 / 取消危险区：仅未发货且允许变更/取消时挂载，发过货不出现该标题文案 */}
      {(canChange || canCancel) && (
        <section className="card no-print border-red-200/80 bg-red-50/20 space-y-3">
          <h3 className="card-title mb-0 text-red-700">变更 / 取消</h3>
          {canChange && (
            <form action={changeOrder.bind(null, o.id)} className="space-y-2 border-b border-red-200/50 pb-3">
              <p className="text-[12.5px] leading-relaxed text-ink-secondary">
                客户确认后需改型号、数量或交期时将退回制单并重发确认单。
                {livePurchases.length > 0 && (
                  <b className="text-amber-700"> 未到货的采购单会作废，请及时通知供应商。</b>
                )}
              </p>
              <div className="flex flex-col gap-2">
                <input
                  name="reason"
                  className="input bg-white text-[13px]"
                  placeholder="变更原因（必填），如：客户要求改 18mm"
                />
                <ConfirmButton message="确定变更这张订单？未到货的采购单会作废。" className="btn btn-sm">
                  变更订单
                </ConfirmButton>
              </div>
            </form>
          )}
          {canCancel && (
            <form action={cancelOrder.bind(null, o.id)} className="space-y-2">
              {livePurchases.length > 0 && (
                <div className="text-[12.5px] text-amber-700">
                  取消后，采购单{" "}
                  <span className="font-mono font-medium">
                    {livePurchases.map((p) => p.no).join("、")}
                  </span>{" "}
                  将一并作废，请通知供应商。
                </div>
              )}
              <div className="flex flex-col gap-2">
                <input
                  name="reason"
                  className="input bg-white text-[13px]"
                  placeholder="取消原因（必填）"
                />
                <ConfirmButton message="确定取消这张订单？" className="btn btn-sm btn-danger">
                  取消订单
                </ConfirmButton>
              </div>
            </form>
          )}
        </section>
      )}
    </aside>
  );
}
