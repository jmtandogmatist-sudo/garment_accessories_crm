import Link from "next/link";
import CopyLinkButton from "@/components/CopyLinkButton";
import { ExportButtons } from "@/components/ExportPicker";
import {
  markConfirmSent,
  confirmOrder,
  requestChange,
  createPurchases,
  completeOrder,
  receiveReturn,
  completeReturn,
  useStock,
} from "@/actions/orders";
import { makeConfirmToken } from "@/lib/confirmToken";
import { dayKey, fmtDate, fmtDateFull, fmtDateTime } from "@/lib/dates";
import { EDITABLE, fmtNum, isOpen, spec, statusColor, stuckAt } from "@/lib/orders";

export interface StockNeedInfo {
  have: number;
  need: number;
  unit: string;
  inOrderUnit: number;
}

export interface DecisionOrderData {
  id: number;
  no: string;
  kind: string;
  status: string;
  shipMode: string;
  dueDate: Date;
  receivedAt: Date;
  madeAt: Date | null;
  confirmSentAt: Date | null;
  confirmedAt: Date | null;
  confirmedBy: string | null;
  returnReason: string | null;
  returnHandling: string | null;
  returnResponsible: string | null;
  returnDisposition: string | null;
  returnReceivedAt: Date | null;
  refundAmount: { toString(): string } | null;
  refundNote: string | null;
  customer: { name: string };
  factory: { name: string } | null;
  supplier: { name: string } | null;
  sales: { name: string } | null;
  follower: { name: string } | null;
  children: { id: number; no: string; status: string }[];
  items: {
    id: number;
    modelCode: string;
    thickness: number | null;
    width: number | null;
    qty: number;
    unit: string;
    receivedQty: number;
  }[];
  purchases: { status: string; createdAt: Date }[];
  shipments: { signed: boolean; shipDate: Date; items: { orderItemId: number; qty: number }[] }[];
}

interface OrderDecisionHeaderProps {
  order: DecisionOrderData;
  isReturn: boolean;
  mayWrite: boolean;
  riskInfo: { level: "red" | "yel" | null; daysLeft: number; label: string };
  flow: readonly string[];
  step: number;
  stepTime: Record<string, Date | null>;
  nextStep: string;
  nextPlanDate: Date | null;
  stockByItem: Map<number, StockNeedInfo>;
  stockEnough: boolean;
  livePurchaseCount: number;
  err?: string;
  msg?: string;
}

export function OrderDecisionHeader({
  order: o,
  isReturn,
  mayWrite,
  riskInfo: r,
  flow,
  step,
  stepTime,
  nextStep,
  nextPlanDate,
  stockByItem,
  stockEnough,
  livePurchaseCount,
  err,
  msg,
}: OrderDecisionHeaderProps) {
  const accentBorder =
    o.status === "已取消"
      ? "border-l-slate-400"
      : o.status === "已完成"
        ? "border-l-emerald-600"
        : r.level === "red"
          ? "border-l-red-600"
          : r.level === "yel" || o.status === "待客户确认" || isReturn
            ? "border-l-amber-500"
            : "border-l-brand-teal";

  const hasStageAction =
    o.status === "已接单" ||
    o.status === "已制单" ||
    o.status === "待客户确认" ||
    o.status === "已确认" ||
    o.status === "全部发货";

  return (
    <div className="space-y-4">
      {/* 顶行面包屑 + 订单识别锚点 + 全局操作栏 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="sub flex items-center gap-1.5">
            <Link href="/orders" className="link">
              订单
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-mono text-ink-secondary">{o.no}</span>
          </div>

          <h1 className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[21px] font-bold tracking-tight text-brand-navy">
            <span className="font-mono">{o.no}</span>
            <span className="text-border-strong font-normal">·</span>
            <span>{o.customer.name}</span>
            {o.factory && (
              <span className="text-[16px] font-medium text-muted">
                → {o.factory.name}
              </span>
            )}
          </h1>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className={`badge ${statusColor[o.status]}`}>{o.status}</span>
            {o.kind !== "普通" && <span className="badge b-yel">{o.kind}单</span>}
            {r.level ? (
              <span className={`badge ${r.level === "red" ? "b-red" : "b-yel"} font-mono`}>
                {r.label}（{isReturn ? "预计退回" : "交期"} {fmtDateFull(o.dueDate)}）
              </span>
            ) : (
              <span className="sub font-mono">
                {isReturn ? "预计退回" : "交期"} {fmtDateFull(o.dueDate)}
              </span>
            )}
            {isOpen(o.status) && (
              <span className="sub">· 卡在：{stuckAt(o)}</span>
            )}
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {mayWrite && EDITABLE.includes(o.status) && (
            <Link href={`/orders/${o.id}/edit`} className="btn btn-primary">
              {o.status === "已接单" ? "去制单" : "修改订单"}
            </Link>
          )}
          {o.items.length > 0 && !isReturn && (
            <Link href={`/orders/${o.id}/confirm`} className="btn">
              确认单
            </Link>
          )}
          <Link href={`/orders/new?copy=${o.id}`} className="btn">
            复制为新订单
          </Link>
          <ExportButtons base={`/api/export/order/${o.id}`} />
        </div>
      </div>

      {err && (
        <div className="err flex items-center gap-2" role="alert">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16h.01" strokeLinecap="round" />
          </svg>
          <span>{err}</span>
        </div>
      )}
      {msg && (
        <div className="warn flex items-center gap-2" role="status">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-brand-teal-dark" aria-hidden="true">
            <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{msg}</span>
        </div>
      )}

      {/* 统一交期风险 × 流程决策带（合并原 3 层状态提示 + 步进器 + 当前阶段动作） */}
      <section
        aria-label="交付工作台"
        className={`card border-l-[3px] ${accentBorder} p-0 overflow-hidden`}
      >
        {/* 上半区：当前卡点 + 4 项交付核心标尺 */}
        <div className="flex flex-col gap-4 border-b border-border-subtle bg-surface-ice/45 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-teal-dark">
                {isReturn ? "RETURN CONSOLE" : "交付工作台"}
              </span>
              {!isReturn && !["已接单", "已制单", "待客户确认", "已取消"].includes(o.status) && (
                <div className="no-print flex flex-wrap items-center gap-3 text-xs">
                  <a className="link" href="#delivery-plan">
                    交付计划
                  </a>
                  <a className="link" href="#purchase-batches">
                    采购来货
                  </a>
                  <a className="link" href="#shipment-batches">
                    发货与签收
                  </a>
                </div>
              )}
            </div>
            <h2 className="text-[17px] font-bold tracking-tight text-brand-navy">
              {nextStep}
            </h2>
          </div>

          {!isReturn && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-4">
              <div>
                <dt className="sub">负责跟单</dt>
                <dd className="font-semibold text-ink">
                  {o.follower?.name ?? o.sales?.name ?? "未分配"}
                </dd>
              </div>
              <div>
                <dt className="sub">订单交期</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">
                  {fmtDateFull(o.dueDate)}
                </dd>
              </div>
              <div>
                <dt className="sub">下个承诺发货日</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">
                  {nextPlanDate && isOpen(o.status) ? fmtDateFull(nextPlanDate) : "—"}
                </dd>
              </div>
              <div>
                <dt className="sub">签收进度</dt>
                <dd className="font-mono font-semibold text-brand-navy tabular-nums">
                  {o.shipments.filter((s) => s.signed).length} / {o.shipments.length} 批
                </dd>
              </div>
            </dl>
          )}
        </div>

        {/* 中段：紧凑 DESIGN.md 步进器（已取消展示取消原因带） */}
        {o.status !== "已取消" ? (
          <div className="overflow-x-auto border-b border-border-subtle bg-surface px-4 py-2.5">
            <div className="grid min-w-[540px] grid-flow-col auto-cols-fr gap-1.5">
              {flow.map((s, i) => {
                const done = i < step;
                const current = i === step;
                return (
                  <div
                    key={s}
                    className={`rounded-md border px-2 py-1.5 text-center text-[11.5px] transition-colors ${
                      current
                        ? "border-brand-teal bg-brand-navy font-semibold text-white shadow-xs"
                        : done
                          ? "border-brand-teal/25 bg-brand-teal-soft/65 font-medium text-brand-navy"
                          : "border-border-subtle bg-canvas text-muted"
                    }`}
                  >
                    <div className="truncate">{s}</div>
                    <div
                      className={`mt-0.5 font-mono text-[10.5px] tabular-nums ${
                        current ? "text-brand-teal-light" : done ? "text-brand-teal-dark" : "text-slate-400"
                      }`}
                    >
                      {stepTime[s] ? fmtDate(stepTime[s]) : current || done ? "已达" : "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="bg-surface-ice/55 px-4 py-3 text-[13px] text-ink-secondary">
            这张订单已取消。
            {livePurchaseCount === 0 && o.purchases.length > 0 && " 相关未到货采购单已同步作废。"}
          </div>
        )}

        {/* 下段：当前状态聚焦行动坞 */}
        {hasStageAction && !isReturn && (
          <div className="no-print bg-surface px-4 py-3.5">
            {o.status === "已接单" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[13px] text-amber-900">
                <span>
                  这张单只登记了接单，还没有制单。接单时间 <span className="font-mono">{fmtDateTime(o.receivedAt)}</span>。
                </span>
                <Link href={`/orders/${o.id}/edit`} className="btn btn-sm btn-primary">
                  去制单 →
                </Link>
              </div>
            )}

            {o.status === "已制单" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand-teal/30 bg-brand-teal-soft/50 px-3.5 py-2.5 text-[13px] text-brand-navy">
                <span>下一步：把确认单发给客户核对型号、规格、颜色与数量。</span>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/orders/${o.id}/confirm`} className="btn btn-sm">
                    查看确认单
                  </Link>
                  <form action={markConfirmSent.bind(null, o.id)}>
                    <button className="btn btn-sm btn-primary">已发给客户</button>
                  </form>
                </div>
              </div>
            )}

            {o.status === "待客户确认" && (
              <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/55 px-3.5 py-3 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-ink">
                    确认单 <span className="font-mono font-medium">{fmtDateTime(o.confirmSentAt)}</span> 已发出，等待客户回复。
                    <b className="ml-1 text-amber-900">客户确认之前不能下采购单。</b>
                  </div>
                  {o.confirmSentAt && (
                    <CopyLinkButton
                      path={`/confirm/${makeConfirmToken(o.id, o.confirmSentAt.getTime())}`}
                      label="复制客户在线确认链接"
                      className="btn btn-sm btn-teal"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <form action={confirmOrder.bind(null, o.id)} className="flex flex-1 flex-wrap items-center gap-2">
                    <input
                      name="confirmedBy"
                      className="input max-w-52 bg-white"
                      placeholder="确认人，如：周小姐微信回复"
                    />
                    <input
                      name="confirmNote"
                      className="input max-w-64 bg-white"
                      placeholder="备注（可选）"
                    />
                    <button className="btn btn-sm btn-primary">客户已确认</button>
                  </form>
                  <form action={requestChange.bind(null, o.id)}>
                    <button className="btn btn-sm">客户要修改</button>
                  </form>
                </div>
              </div>
            )}

            {o.status === "已确认" && (
              <div className="flex flex-col gap-3 rounded-lg border border-brand-teal/35 bg-brand-teal-soft/45 px-3.5 py-3 text-[13px] lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1">
                  <div className="text-brand-navy">
                    客户已确认（{o.confirmedBy}，
                    <span className="font-mono">{fmtDateTime(o.confirmedAt)}</span>）。下一步：下采购单，
                    {o.supplier ? `全部向 ${o.supplier.name} 采购` : "系统会按产品所属供应商自动拆单"}
                    ；或者库存够的话直接从仓库发。
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12.5px]">
                    <span className="font-sans text-muted">实时库存：</span>
                    {o.items.map((it) => {
                      const s = stockByItem.get(it.id);
                      const ok = s && s.have >= s.need - 1e-6;
                      return (
                        <span key={it.id} className={ok ? "font-semibold text-emerald-700" : "text-muted"}>
                          {it.modelCode} 需 {fmtNum(s?.need ?? 0)}
                          {s?.unit}，有 {fmtNum(s?.have ?? 0)}
                          {s?.unit}
                        </span>
                      );
                    })}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {stockEnough && (
                    <form action={useStock.bind(null, o.id)}>
                      <button className="btn">用库存备货</button>
                    </form>
                  )}
                  <form action={createPurchases.bind(null, o.id)}>
                    <button className="btn btn-primary">下采购单</button>
                  </form>
                </div>
              </div>
            )}

            {o.status === "全部发货" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/75 px-3.5 py-2.5 text-[13px] text-emerald-950">
                <span>
                  已全部发货。
                  {o.shipments.some((s) => !s.signed)
                    ? "还有批次没签收，工厂签收后请在下方发货批次里点开标记“已签收”。"
                    : "工厂已全部签收，可以完成订单。"}
                </span>
                <form action={completeOrder.bind(null, o.id)}>
                  <button className="btn btn-sm btn-primary">完成订单</button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* 退换货专属处理坞 */}
        {isReturn && (
          <div className="border-t border-amber-200 bg-amber-50/55 px-4 py-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-amber-950">
                退换货处理：{o.returnReason} · {o.returnHandling} · 责任方 {o.returnResponsible}
              </h3>
            </div>

            {["待退回", "已收退货"].includes(o.status) &&
              o.returnHandling !== "补差价" &&
              o.items.some((it) => it.receivedQty < it.qty) && (
                <form
                  action={receiveReturn.bind(null, o.id)}
                  className="space-y-2.5 rounded-lg border border-dashed border-amber-300 bg-white p-3.5"
                >
                  <div className="text-[13px] font-semibold text-brand-navy">
                    ① 登记收到客户退回的货
                  </div>
                  <div className="grid gap-2.5 md:grid-cols-3">
                    <div>
                      <label className="label">收到日期</label>
                      <input type="date" name="date" className="input" defaultValue={dayKey(new Date())} />
                    </div>
                    <div>
                      <label className="label">退回的货怎么处理</label>
                      <select
                        name="disposition"
                        className="input"
                        defaultValue={o.returnResponsible === "供应商" ? "退回供应商" : "入我方仓库"}
                      >
                        <option>入我方仓库</option>
                        <option>退回供应商</option>
                        <option>报废</option>
                      </select>
                    </div>
                    <div>
                      <label className="label">备注</label>
                      <input name="note" className="input" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {o.items.map((it) => (
                      <div key={it.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                        <span className="w-60 truncate font-mono">
                          {it.modelCode} {spec(it)}（待收 {fmtNum(it.qty - it.receivedQty)}
                          {it.unit}）
                        </span>
                        <input
                          type="number"
                          step="any"
                          min={0}
                          max={it.qty - it.receivedQty}
                          name={`ret_${it.id}`}
                          className="input max-w-32 font-mono"
                          defaultValue={it.qty - it.receivedQty || ""}
                        />
                        <span>{it.unit}</span>
                      </div>
                    ))}
                  </div>
                  <button className="btn btn-primary">登记收到退货</button>
                </form>
              )}

            {(o.status === "已收退货" || (o.status === "待退回" && o.returnHandling === "补差价")) && (
              <div className="space-y-2.5 rounded-lg border border-dashed border-amber-300 bg-white p-3.5">
                <div className="text-[13px] font-semibold text-brand-navy">
                  {o.returnHandling === "补差价"
                    ? "登记补差金额，然后结束（无需退货）"
                    : o.returnHandling === "换货"
                      ? "② 生成换货发货单，然后结束"
                      : "② 登记退款 / 冲账，然后结束"}
                </div>
                {o.returnHandling === "换货" && (
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    {o.children.length ? (
                      <>
                        换货发货单：
                        {o.children.map((c) => (
                          <Link key={c.id} href={`/orders/${c.id}`} className="link font-mono">
                            {c.no}（{c.status}）
                          </Link>
                        ))}
                      </>
                    ) : (
                      <span className="text-amber-700">还没有换货发货单</span>
                    )}
                    <Link href={`/orders/new?parent=${o.id}&kind=补货`} className="btn btn-sm">
                      + 生成换货发货单
                    </Link>
                  </div>
                )}
                <form action={completeReturn.bind(null, o.id)} className="flex flex-wrap items-end gap-2">
                  {o.returnHandling !== "换货" && (
                    <div>
                      <label className="label">
                        {o.returnHandling === "退货" ? "退款 / 冲账金额（元）" : "补差金额（元）"}
                      </label>
                      <input name="refundAmount" type="number" step="0.01" className="input w-40 font-mono" />
                    </div>
                  )}
                  <div className="flex-1 min-w-48">
                    <label className="label">说明</label>
                    <input
                      name="refundNote"
                      className="input"
                      placeholder={o.returnHandling === "退货" ? "如：下月对账扣除" : ""}
                    />
                  </div>
                  <button className="btn btn-primary">结束退换货</button>
                </form>
              </div>
            )}

            {o.status === "已完成" && (
              <div className="rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5 text-[13px] text-ink">
                已结束。{o.refundAmount != null && `金额 ${o.refundAmount} 元。`}
                {o.refundNote} 退货处理：{o.returnDisposition ?? "—"}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
