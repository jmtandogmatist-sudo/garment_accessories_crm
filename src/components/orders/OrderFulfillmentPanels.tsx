import Link from "next/link";
import ConfirmButton from "@/components/ConfirmButton";
import { ExportCheck } from "@/components/ExportPicker";
import { OrderTabPanel } from "@/components/orders/OrderWorkspaceShell";
import {
  addShipment,
  deleteShipment,
  recordArrival,
  removeDeliveryPlan,
  reviewPurchaseReceipt,
  saveDeliveryPlan,
  toggleSigned,
  updateShipment,
} from "@/actions/orders";
import { dayKey, fmtDate, fmtDateFull, fmtDateTime } from "@/lib/dates";
import { fmtNum, isOpen, spec } from "@/lib/orders";
import type { StockNeedInfo } from "./OrderDecisionHeader";

export interface DeliveryPlanRow {
  id: number;
  dueDate: Date;
  note: string | null;
  items: { orderItemId: number; qty: number }[];
  shipment: {
    id: number;
    batchNo: number;
    shipDate: Date;
    signed: boolean;
    signedBy: string | null;
    items: { orderItemId: number; qty: number }[];
  } | null;
}

export interface PurchaseBatchRow {
  id: number;
  no: string;
  status: string;
  createdAt: Date;
  arrivedAt: Date | null;
  note: string | null;
  supplier: { name: string };
  items: {
    id: number;
    orderItemId: number | null;
    modelCode: string;
    spec: string | null;
    qty: number;
    arrivedQty: number;
    unit: string;
    unitCost: { toString(): string } | null;
    receipts: {
      id: number;
      receivedOn: Date;
      qty: number;
      supplierLot: string | null;
      inspectionStatus: string;
      inspectionNote: string | null;
      inspectedAt: Date | null;
    }[];
  }[];
}

export interface ShipmentBatchRow {
  id: number;
  batchNo: number;
  shipDate: Date;
  carrier: string | null;
  trackingNo: string | null;
  note: string | null;
  signed: boolean;
  signedBy: string | null;
  signedAt: Date | null;
  items: { orderItemId: number; qty: number; supplierLot: string | null }[];
}

export interface DispatchMoveRow {
  id: number;
  shipmentId: number | null;
  modelCode: string;
  qty: number;
  unit: string;
  batchNo: string;
  supplierLot: string | null;
}

interface OrderFulfillmentPanelsProps {
  order: {
    id: number;
    status: string;
    dueDate: Date;
    shipMode: string;
    items: {
      id: number;
      modelCode: string;
      thickness: number | null;
      width: number | null;
      qty: number;
      unit: string;
    }[];
    deliveryPlans: DeliveryPlanRow[];
    purchases: PurchaseBatchRow[];
    shipments: ShipmentBatchRow[];
  };
  pendingPlans: DeliveryPlanRow[];
  livePurchases: PurchaseBatchRow[];
  dispatchMoves: DispatchMoveRow[];
  shipped: Map<number, number>;
  stockByItem: Map<number, StockNeedInfo>;
  mayWrite: boolean;
  mayPlan: boolean;
  canWriteInventory: boolean;
  canSeeCost: boolean;
  arrLabel: string;
}

export function OrderFulfillmentPanels({
  order: o,
  pendingPlans,
  livePurchases,
  dispatchMoves,
  shipped,
  stockByItem,
  mayWrite,
  mayPlan,
  canWriteInventory,
  canSeeCost,
  arrLabel,
}: OrderFulfillmentPanelsProps) {
  const planForm = (plan?: DeliveryPlanRow) => (
    <form action={saveDeliveryPlan.bind(null, o.id, plan?.id ?? null)} className="space-y-2.5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          承诺发货日
          <input
            className="input mt-1 font-mono"
            type="date"
            name="dueDate"
            required
            defaultValue={dayKey(plan?.dueDate ?? o.dueDate)}
          />
        </label>
        <label className="min-w-44 flex-1 text-sm">
          备注
          <input
            className="input mt-1"
            name="note"
            defaultValue={plan?.note ?? ""}
            placeholder="如首批供工厂先排产"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {o.items.map((it) => (
          <label key={it.id} className="text-sm">
            <span className="font-mono">{it.modelCode}</span> {spec(it)}（{it.unit}）
            <input
              className="input mt-1 max-w-32 font-mono"
              type="number"
              min="0"
              max={it.qty}
              step="any"
              name={`planQty_${it.id}`}
              defaultValue={plan?.items.find((i) => i.orderItemId === it.id)?.qty}
            />
          </label>
        ))}
        <button className="btn btn-primary">{plan ? "保存计划" : "新增交付计划"}</button>
      </div>
    </form>
  );

  return (
    <>
      {/* 1. 分批交付计划 */}
      <OrderTabPanel tab="plans">
        <section id="delivery-plan" className="card scroll-mt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="card-title mb-0">分批交付计划</h3>
            <span className="font-mono text-xs text-muted tabular-nums">
              {o.deliveryPlans.length} 批计划
            </span>
          </div>

          {o.deliveryPlans.length > 0 ? (
            <div className="mb-3 overflow-x-auto rounded-lg border border-border-subtle">
              <table className="tbl min-w-[600px]">
                <thead>
                  <tr>
                    <th>承诺发货日</th>
                    <th>计划数量</th>
                    <th>实际发货</th>
                    <th>签收</th>
                    <th>备注</th>
                  </tr>
                </thead>
                <tbody>
                  {o.deliveryPlans.map((p) => {
                    const details = (rows: { orderItemId: number; qty: number }[]) =>
                      rows
                        .map((row) => {
                          const it = o.items.find((i) => i.id === row.orderItemId);
                          return `${it?.modelCode ?? ""} ${fmtNum(row.qty)} ${it?.unit ?? ""}`;
                        })
                        .join("、");
                    const late =
                      isOpen(o.status) && !p.shipment && dayKey(p.dueDate) < dayKey(new Date());
                    const short =
                      p.shipment &&
                      p.items.some(
                        (i) =>
                          i.qty >
                          (p.shipment?.items.find((si) => si.orderItemId === i.orderItemId)?.qty ?? 0) +
                            1e-9,
                      );
                    return (
                      <tr key={p.id}>
                        <td className="font-mono whitespace-nowrap tabular-nums">
                          {fmtDateFull(p.dueDate)}{" "}
                          {late && <span className="badge b-red ml-1 font-sans">已逾期</span>}
                        </td>
                        <td className="font-mono text-[12.5px] tabular-nums">{details(p.items)}</td>
                        <td className="text-[12.5px]">
                          {p.shipment ? (
                            <>
                              <a href={`#shipment-${p.shipment.id}`} className="link font-mono">
                                第 {p.shipment.batchNo} 批
                              </a>{" "}
                              · <span className="font-mono tabular-nums">{details(p.shipment.items)}</span>
                              {short && <span className="badge b-yel ml-1">少于计划</span>}
                              {dayKey(p.shipment.shipDate) > dayKey(p.dueDate) && (
                                <span className="badge b-yel ml-1">晚于承诺</span>
                              )}
                            </>
                          ) : (
                            <span className="text-muted">未发货</span>
                          )}
                        </td>
                        <td>
                          {p.shipment?.signed ? (
                            <span className="badge b-grn">{p.shipment.signedBy || "已签收"}</span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="text-ink-secondary">{p.note || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="sub mb-3">还没有制定分批交付计划；确认订单后可按工厂需求分批约定承诺发货日。</p>
          )}

          {mayPlan && (
            <div className="no-print space-y-2">
              {pendingPlans.map((p) => (
                <details key={p.id} className="rounded-lg border border-border-subtle bg-canvas/50 p-3">
                  <summary className="cursor-pointer text-sm font-medium text-brand-navy">
                    调整 <span className="font-mono">{fmtDateFull(p.dueDate)}</span> 的未发货计划
                  </summary>
                  <div className="my-2.5">{planForm(p)}</div>
                  <form action={removeDeliveryPlan.bind(null, o.id, p.id)}>
                    <ConfirmButton
                      className="btn btn-sm btn-danger"
                      message="删除这条未发货的交付计划？"
                    >
                      删除该计划
                    </ConfirmButton>
                  </form>
                </details>
              ))}
              <details className="rounded-lg border border-dashed border-border-strong bg-canvas/40 p-3">
                <summary className="cursor-pointer text-sm font-medium text-brand-navy">
                  + 安排一批交付计划
                </summary>
                <div className="mt-3">{planForm()}</div>
              </details>
            </div>
          )}
        </section>
      </OrderTabPanel>

      {/* 2. 采购单与来料 IQC 质检 */}
      <OrderTabPanel tab="purchases">
        <section id="purchase-batches" className="card relative scroll-mt-4">
          <ExportCheck k="purchases" />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="card-title mb-0">采购单与来料质检</h3>
            <span className="font-mono text-xs text-muted tabular-nums">
              {o.purchases.length} 份采购单
            </span>
          </div>

          {o.purchases.length > 0 ? (
            <div className="space-y-3">
              {o.purchases.map((p) => {
                const done = p.status === "已作废" || p.status === "已到货";
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg border p-3.5 ${
                      p.status === "已作废"
                        ? "border-border-subtle bg-canvas text-slate-400"
                        : "border-border-subtle bg-surface"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/purchases/${p.id}`} className="link font-mono font-semibold">
                          {p.no}
                        </Link>
                        <span className="text-muted">·</span>
                        <span className="font-medium text-ink">{p.supplier.name}</span>
                        <span className="sub font-mono">{fmtDate(p.createdAt)}</span>
                      </div>
                      <span
                        className={`badge ${
                          p.status === "已到货"
                            ? "b-grn"
                            : p.status === "已作废"
                              ? "b-gray"
                              : "b-yel"
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>

                    {p.status === "已作废" && p.note && (
                      <div className="mt-1.5 whitespace-pre-wrap text-xs">{p.note}</div>
                    )}

                    {!done && canWriteInventory ? (
                      <form action={recordArrival.bind(null, p.id)} className="no-print mt-3 space-y-2 rounded-lg bg-canvas/70 p-3">
                        {p.items.map((pi) => (
                          <div key={pi.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                            <span className="w-56 truncate font-mono">
                              {pi.modelCode} {pi.spec}：{arrLabel} {fmtNum(pi.arrivedQty)}/{fmtNum(pi.qty)}
                              {pi.unit}
                            </span>
                            <input
                              type="number"
                              step="any"
                              min={0}
                              max={pi.qty - pi.arrivedQty}
                              name={`arr_${pi.id}`}
                              aria-label={`${pi.modelCode} 本次${arrLabel}数量`}
                              className="input max-w-28 bg-white font-mono"
                              placeholder="本次数量"
                            />
                            <input
                              name={`supplierLot_${pi.id}`}
                              aria-label={`${pi.modelCode} 供方生产批号`}
                              className="input max-w-44 bg-white font-mono"
                              maxLength={80}
                              placeholder="供方生产批号"
                            />
                          </div>
                        ))}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="date"
                            name="date"
                            className="input max-w-40 bg-white font-mono"
                            defaultValue={dayKey(new Date())}
                          />
                          <button className="btn btn-sm btn-primary">
                            登记{arrLabel === "到仓" ? "到仓" : "供应商发货"}
                          </button>
                        </div>
                      </form>
                    ) : (
                      p.status === "已到货" && (
                        <div className="sub mt-2 font-mono">
                          {p.items.map((pi) => `${pi.modelCode} ${fmtNum(pi.arrivedQty)}${pi.unit}`).join("、")}
                          {p.arrivedAt && `　最后到货 ${fmtDate(p.arrivedAt)}`}
                        </div>
                      )
                    )}

                    {p.items.some((pi) => pi.receipts.length > 0) && (
                      <ul className="mt-3 space-y-2 border-t border-border-subtle pt-2.5 text-xs text-ink-secondary">
                        {p.items.flatMap((pi) =>
                          pi.receipts.map((receipt) => (
                            <li
                              key={receipt.id}
                              className="rounded-md bg-surface-ice/55 px-3 py-2 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono">{fmtDate(receipt.receivedOn)}</span>
                                <span className="font-mono font-medium text-ink">
                                  {pi.modelCode} {fmtNum(receipt.qty)} {pi.unit}
                                </span>
                                {receipt.supplierLot ? (
                                  <Link
                                    className="link font-mono"
                                    href={
                                      o.shipMode === "经我方仓库"
                                        ? `/inventory/moves?q=${encodeURIComponent(receipt.supplierLot)}`
                                        : `/orders?tab=全部&q=${encodeURIComponent(receipt.supplierLot)}`
                                    }
                                  >
                                    {receipt.supplierLot}
                                  </Link>
                                ) : (
                                  <span className="text-muted">批号未登记</span>
                                )}
                                <span
                                  className={`badge ${
                                    receipt.inspectionStatus === "合格"
                                      ? "b-grn"
                                      : receipt.inspectionStatus === "不合格"
                                        ? "b-red"
                                        : "b-yel"
                                  }`}
                                >
                                  {receipt.inspectionStatus}
                                </span>
                                {receipt.inspectionNote && (
                                  <span className="sub">
                                    {receipt.inspectionNote} · {fmtDateTime(receipt.inspectedAt)}
                                  </span>
                                )}
                              </div>

                              {p.status !== "已作废" &&
                                canWriteInventory &&
                                ["待检", "不合格"].includes(receipt.inspectionStatus) && (
                                  <form
                                    action={reviewPurchaseReceipt.bind(null, o.id, receipt.id)}
                                    className="no-print flex flex-wrap gap-1.5"
                                  >
                                    <input
                                      name="inspectionNote"
                                      className="input max-w-72 bg-white text-xs"
                                      placeholder="检验或复检依据（必填）"
                                      maxLength={500}
                                      required
                                    />
                                    <button name="inspectionStatus" value="合格" className="btn btn-sm btn-teal">
                                      合格放行
                                    </button>
                                    {receipt.inspectionStatus === "待检" && (
                                      <button name="inspectionStatus" value="不合格" className="btn btn-sm btn-danger">
                                        不合格隔离
                                      </button>
                                    )}
                                  </form>
                                )}
                            </li>
                          )),
                        )}
                      </ul>
                    )}

                    {canSeeCost &&
                      p.status !== "已作废" &&
                      p.items.some((pi) => pi.unitCost == null) && (
                        <div className="mt-2 text-xs text-amber-700">
                          有型号没有进价，
                          <Link href={`/purchases/${p.id}`} className="link">
                            去填写
                          </Link>
                        </div>
                      )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="sub">
              {o.status === "已确认" ? "客户已确认，可以下采购单。" : "客户确认后才能下采购单。"}
            </div>
          )}
        </section>
      </OrderTabPanel>

      {/* 3. 发货批次与签收（严格维持 删除这批 表单 parentNode.parentNode 包含"第 X 批"） */}
      <OrderTabPanel tab="shipments">
        <section id="shipment-batches" className="card relative scroll-mt-4">
          <ExportCheck k="shipments" />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="card-title mb-0">发货批次</h3>
            <span className="font-mono text-xs text-muted tabular-nums">
              {o.shipments.length} 批发货
            </span>
          </div>

          {o.shipments.length > 0 && (
            <div className="mb-3 space-y-2.5">
              {o.shipments.map((s) => (
                <details
                  id={`shipment-${s.id}`}
                  key={s.id}
                  className="scroll-mt-4 rounded-lg border border-border-subtle bg-surface p-3 text-[13px]"
                >
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                    <b className="font-mono text-brand-navy">第 {s.batchNo} 批</b>
                    <span className="font-mono text-ink-secondary">{fmtDate(s.shipDate)}</span>
                    <span className="font-mono text-[12.5px] text-ink tabular-nums">
                      {s.items
                        .map((si) => {
                          const it = o.items.find((x) => x.id === si.orderItemId);
                          return `${it?.modelCode} ${fmtNum(si.qty)}${it?.unit}`;
                        })
                        .join("、")}
                    </span>
                    <span className="sub font-mono">
                      {s.carrier ?? ""} {s.trackingNo ?? ""}
                    </span>
                    <span className={`badge ${s.signed ? "b-grn" : "b-yel"}`}>
                      {s.signed ? "已签收" : "未签收"}
                    </span>
                    {s.signedBy && (
                      <span className="sub">
                        {s.signedBy} · <span className="font-mono">{fmtDateTime(s.signedAt)}</span>
                      </span>
                    )}
                    <span className="sub ml-auto">查看送货单与物流</span>
                  </summary>

                  <ul className="mt-2.5 space-y-1 border-t border-border-subtle pt-2 text-xs text-ink-secondary">
                    {dispatchMoves
                      .filter((m) => m.shipmentId === s.id)
                      .map((m) => (
                        <li key={m.id} className="font-mono">
                          {m.modelCode} · {fmtNum(m.qty)} {m.unit} · 库存批 {m.batchNo} ·{" "}
                          {m.supplierLot ? (
                            <Link
                              href={`/inventory/moves?q=${encodeURIComponent(m.supplierLot)}`}
                              className="link font-sans"
                            >
                              供方批 {m.supplierLot}
                            </Link>
                          ) : (
                            "供方批号未登记"
                          )}
                        </li>
                      ))}
                    {s.items
                      .filter((si) => si.supplierLot)
                      .map((si, idx) => (
                        <li key={`${s.id}-${si.orderItemId}-${idx}`} className="font-mono">
                          直发供方批{" "}
                          <Link
                            className="link"
                            href={`/orders?tab=全部&q=${encodeURIComponent(si.supplierLot!)}`}
                          >
                            {si.supplierLot}
                          </Link>{" "}
                          · {fmtNum(si.qty)}{" "}
                          {o.items.find((it) => it.id === si.orderItemId)?.unit}
                        </li>
                      ))}
                  </ul>

                  {/* 注意：这里的 div 直接作为 details 子级，保证 form(删除这批).parentNode.parentNode 即 details（文本含"第 X 批"） */}
                  <div className="no-print mt-2.5 flex flex-wrap gap-2">
                    {mayWrite && o.status !== "已完成" && (
                      <form className="flex flex-wrap gap-2" action={toggleSigned.bind(null, s.id)}>
                        {!s.signed && (
                          <input
                            className="input max-w-36"
                            name="signedBy"
                            maxLength={80}
                            placeholder="签收人"
                            aria-label={`第 ${s.batchNo} 批签收人`}
                          />
                        )}
                        <button className="btn btn-sm">
                          {s.signed ? "取消签收" : "标记已签收"}
                        </button>
                      </form>
                    )}
                    <Link href={`/orders/${o.id}/delivery?s=${s.id}`} className="btn btn-sm">
                      送货单
                    </Link>
                    {o.status !== "已完成" && (
                      <form action={deleteShipment.bind(null, s.id)}>
                        <ConfirmButton
                          className="btn btn-sm btn-danger"
                          message={`确定删除第 ${s.batchNo} 批发货？删除后数量会退回"未发"。`}
                        >
                          删除这批
                        </ConfirmButton>
                      </form>
                    )}
                  </div>

                  <form
                    action={updateShipment.bind(null, s.id)}
                    className="no-print mt-2.5 grid grid-cols-2 gap-2 md:grid-cols-5"
                  >
                    <input
                      type="date"
                      name="shipDate"
                      className="input font-mono"
                      defaultValue={dayKey(s.shipDate)}
                    />
                    <input
                      name="carrier"
                      className="input"
                      defaultValue={s.carrier ?? ""}
                      placeholder="物流公司"
                    />
                    <input
                      name="trackingNo"
                      className="input font-mono"
                      defaultValue={s.trackingNo ?? ""}
                      placeholder="单号"
                    />
                    <input
                      name="note"
                      className="input"
                      defaultValue={s.note ?? ""}
                      placeholder="备注"
                    />
                    <button className="btn btn-sm">保存物流信息</button>
                  </form>
                </details>
              ))}
            </div>
          )}

          {mayWrite && ["已下采购", "库存备货", "部分发货"].includes(o.status) ? (
            <form
              action={addShipment.bind(null, o.id)}
              className="no-print space-y-2.5 rounded-lg border border-dashed border-border-strong bg-canvas/60 p-3.5"
            >
              <div className="text-[13px] font-semibold text-brand-navy">
                登记第 {Math.max(0, ...o.shipments.map((s) => s.batchNo)) + 1} 批发货
              </div>

              {pendingPlans.length > 0 && (
                <label className="block text-sm">
                  对应交付计划
                  <select name="planId" className="input mt-1 bg-white">
                    <option value="">未关联计划</option>
                    {pendingPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {fmtDateFull(p.dueDate)} ·{" "}
                        {p.items
                          .map((i) => {
                            const it = o.items.find((x) => x.id === i.orderItemId);
                            return `${it?.modelCode} ${fmtNum(i.qty)}${it?.unit}`;
                          })
                          .join("、")}{" "}
                        {p.note}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid gap-2 sm:grid-cols-3">
                <div>
                  <label className="label">发货日期</label>
                  <input
                    type="date"
                    name="shipDate"
                    className="input bg-white font-mono"
                    defaultValue={dayKey(new Date())}
                  />
                </div>
                <div>
                  <label className="label">物流公司</label>
                  <input name="carrier" className="input bg-white" placeholder="德邦 / 顺丰…" />
                </div>
                <div>
                  <label className="label">单号</label>
                  <input name="trackingNo" className="input bg-white font-mono" />
                </div>
              </div>

              <div className="space-y-2">
                {o.items.map((it) => {
                  const left = Math.max(0, it.qty - (shipped.get(it.id) ?? 0));
                  const inStock =
                    o.shipMode === "经我方仓库"
                      ? Math.max(0, stockByItem.get(it.id)?.inOrderUnit ?? 0)
                      : left;
                  const max = Math.min(left, inStock);
                  const directLots = [
                    ...new Set(
                      livePurchases
                        .flatMap((p) => p.items)
                        .filter((i) => i.orderItemId === it.id)
                        .flatMap((i) => i.receipts)
                        .flatMap((r) => (r.supplierLot ? [r.supplierLot] : [])),
                    ),
                  ];
                  return (
                    <div key={it.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="w-60 truncate font-mono">
                        {it.modelCode} {spec(it)}（未发 {fmtNum(left)}
                        {o.shipMode === "经我方仓库" ? `，仓里可发 ${fmtNum(inStock)}` : ""}
                        {it.unit}）
                      </span>
                      <input
                        type="number"
                        step="any"
                        name={`qty_${it.id}`}
                        min={0}
                        max={max}
                        aria-label={`${it.modelCode} 本批发货数量`}
                        className="input max-w-32 bg-white font-mono"
                        defaultValue={pendingPlans.length ? "" : max || ""}
                      />
                      <span>{it.unit}</span>
                      {o.shipMode === "供应商直发" && directLots.length > 0 && (
                        <select
                          name={`directLot_${it.id}`}
                          aria-label={`${it.modelCode} 直发供方批号`}
                          className="input max-w-44 bg-white font-mono"
                        >
                          <option value="">选择供方批号</option>
                          {directLots.map((lot) => (
                            <option key={lot}>{lot}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>

              <button className="btn btn-primary">登记发货</button>
              {o.shipMode === "经我方仓库" && (
                <p className="sub">
                  经我方仓库的订单：发货时自动从库存出库（先到期、先入库的批次先出），库存不够发不了。
                </p>
              )}
            </form>
          ) : (
            !o.shipments.length && <div className="sub">下采购单后可以登记发货，支持分多批。</div>
          )}
        </section>
      </OrderTabPanel>
    </>
  );
}
