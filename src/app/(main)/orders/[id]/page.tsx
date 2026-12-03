import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { FLOW, RETURN_FLOW, EDITABLE, risk, statusColor, stuckAt, shippedByItem, fmtNum, spec, isOpen } from "@/lib/orders";
import { fmtDate, fmtDateFull, fmtDateTime, dayKey } from "@/lib/dates";
import ConfirmButton from "@/components/ConfirmButton";
import { availableQty, toBase } from "@/lib/inventory";
import Attachments from "@/components/Attachments";
import { ExportProvider, ExportCheck, ExportButtons } from "@/components/ExportPicker";
import { ORDER_SECTIONS } from "@/lib/export/sections";
import { OrderExperimentsCard } from "@/components/OrderExperiments";
import { issueColor } from "@/lib/issues";
import { parseId } from "@/lib/params";
import { makeConfirmToken } from "@/lib/confirmToken";
import CopyLinkButton from "@/components/CopyLinkButton";
import { can } from "@/lib/policy";
import {
  markConfirmSent, confirmOrder, requestChange, changeOrder, createPurchases, recordArrival, reviewPurchaseReceipt, addShipment, updateShipment,
  deleteShipment, toggleSigned, completeOrder, cancelOrder, addFollowUp, receiveReturn, completeReturn, useStock,
  saveDeliveryPlan, removeDeliveryPlan,
} from "@/actions/orders";

export default async function OrderDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; msg?: string }> }) {
  const u = await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const { err, msg } = await searchParams;
  const o = await db.order.findUnique({
    where: { id },
    include: {
      customer: true, factory: true, supplier: true, sales: true, follower: true, parent: true, children: true,
      items: { orderBy: { sort: "asc" }, include: { scheme: true } },
      purchases: { include: { supplier: true, items: { include: { receipts: { orderBy: { id: "asc" } } } } }, orderBy: { id: "asc" } },
      shipments: { include: { items: true }, orderBy: { batchNo: "asc" } },
      deliveryPlans: { include: { items: true, shipment: { include: { items: true } } }, orderBy: [{ dueDate: "asc" }, { id: "asc" }] },
      followUps: { include: { user: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!o) notFound();
  const isReturn = o.kind === "退换货";
  const issues = await db.issue.findMany({ where: { orderId: o.id }, orderBy: { reportedAt: "desc" } });
  const stLines = u.canSeeCost ? await db.statementLine.findMany({ where: { orderId: o.id, statement: { status: { not: "已作废" } } }, include: { statement: true } }) : [];
  const stList = [...new Map(stLines.map((l) => [l.statement.id, l.statement])).values()];
  const r = risk(o);
  const shipped = shippedByItem(o);
  const livePurchases = o.purchases.filter((p) => p.status !== "已作废");
  const total = o.items.reduce((a, it) => a + Number(it.amount), 0);
  // 成本：优先用采购单进价，没有再用价格表价
  const costOf = (itemId: number) => {
    const pis = livePurchases.flatMap((p) => p.items).filter((pi) => pi.orderItemId === itemId && pi.unitCost != null);
    const it = o.items.find((x) => x.id === itemId)!;
    const basis = it.unit === "盘" ? it.meters ?? 0 : it.qty;
    if (pis.length) return Number(pis[0].unitCost) * basis;
    return it.listPrice != null ? Number(it.listPrice) * basis : null;
  };
  const costs = o.items.map((it) => costOf(it.id));
  const costKnown = costs.every((c) => c != null);
  const cost = costs.reduce((a: number, c) => a + (c ?? 0), 0);
  const arrivedByItem = new Map<number, number>();
  for (const p of livePurchases) for (const pi of p.items) if (pi.orderItemId) arrivedByItem.set(pi.orderItemId, (arrivedByItem.get(pi.orderItemId) ?? 0) + pi.arrivedQty);

  const flow = isReturn ? RETURN_FLOW : FLOW;
  const step = (flow as readonly string[]).indexOf(o.status === "库存备货" ? "已下采购" : o.status);
  // 每行的库存（换算回订单单位）：用于"用库存备货"和"经我方仓库"发货
  const stockByItem = new Map<number, { have: number; need: number; unit: string; inOrderUnit: number }>();
  if (!isReturn && ["已确认", "已下采购", "库存备货", "部分发货"].includes(o.status)) {
    for (const it of o.items) {
      const need = toBase(it.qty, it.unit, it);
      const have = await availableQty({ modelCode: it.modelCode, thickness: it.thickness, width: it.width, color: it.color, unit: need.unit }, undefined, db, { excludeOrderId: o.id });
      const factor = need.qty && it.qty ? need.qty / it.qty : 1;
      stockByItem.set(it.id, { have, need: need.qty, unit: need.unit, inOrderUnit: Math.floor((have / factor) * 1000) / 1000 });
    }
  }
  const stockEnough = o.items.length > 0 && o.items.every((it) => (stockByItem.get(it.id)?.have ?? 0) >= (stockByItem.get(it.id)?.need ?? Infinity) - 1e-6);
  const stepTime: Record<string, Date | null> = {
    已接单: o.receivedAt, 已制单: o.madeAt, 待客户确认: o.confirmSentAt, 已确认: o.confirmedAt,
    已下采购: livePurchases[0]?.createdAt ?? o.confirmedAt ?? null, 部分发货: o.shipments[0]?.shipDate ?? null,
    待退回: o.madeAt, 已收退货: o.returnReceivedAt,
  };
  const canChange = ["已确认", "已下采购", "库存备货"].includes(o.status) && !o.shipments.length;
  const canCancel = isOpen(o.status) && !o.shipments.length;
  const arrLabel = o.shipMode === "经我方仓库" ? "到仓" : "供应商已发";
  const mayWrite = can(u, "order:write");
  const mayPlan = mayWrite && !isReturn && ["已确认", "已下采购", "库存备货", "部分发货"].includes(o.status);
  const pendingPlans = o.deliveryPlans.filter(p => !p.shipment);
  const dispatchMoves = await db.stockMove.findMany({ where: { orderId: o.id, shipmentId: { not: null }, direction: "out" }, orderBy: { id: "asc" } });
  const nextStep = o.status === "已完成" ? "交付已完成" : o.status === "已取消" ? "订单已取消"
    : o.status === "全部发货" ? (o.shipments.every(s => s.signed) ? "完成订单" : "核对未签收批次") : stuckAt(o);

  const planForm = (plan?: (typeof o.deliveryPlans)[number]) => (
    <form action={saveDeliveryPlan.bind(null, o.id, plan?.id ?? null)} className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">承诺发货日<input className="input mt-1" type="date" name="dueDate" required defaultValue={dayKey(plan?.dueDate ?? o.dueDate)} /></label>
        <label className="min-w-44 flex-1 text-sm">备注<input className="input mt-1" name="note" defaultValue={plan?.note ?? ""} placeholder="如首批供工厂先排产" /></label>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {o.items.map(it => <label key={it.id} className="text-sm">{it.modelCode} {spec(it)}（{it.unit}）<input className="input mt-1 max-w-32" type="number" min="0" max={it.qty} step="any" name={`planQty_${it.id}`} defaultValue={plan?.items.find(i => i.orderItemId === it.id)?.qty} /></label>)}
        <button className="btn btn-primary">{plan ? "保存计划" : "新增交付计划"}</button>
      </div>
    </form>
  );

  return (
    <ExportProvider storageKey="order" sections={ORDER_SECTIONS}>
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="sub"><Link href="/orders" className="link">订单</Link> / {o.no}</div>
          <h1 className="text-xl font-semibold">
            {o.no} · {o.customer.name}{o.factory && <span className="text-gray-500"> → {o.factory.name}</span>}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className={`badge ${statusColor[o.status]}`}>{o.status}</span>
            {o.kind !== "普通" && <span className="badge b-yel">{o.kind}单</span>}
            {r.level && <span className={`badge ${r.level === "red" ? "b-red" : "b-yel"}`}>{r.label}（{isReturn ? "预计退回" : "交期"} {fmtDateFull(o.dueDate)}）</span>}
            {!r.level && <span className="sub">{isReturn ? "预计退回" : "交期"} {fmtDateFull(o.dueDate)}</span>}
            {isOpen(o.status) && <span className="sub">· 卡在：{stuckAt(o)}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {mayWrite && EDITABLE.includes(o.status) && <Link href={`/orders/${o.id}/edit`} className="btn btn-primary">{o.status === "已接单" ? "去制单" : "修改订单"}</Link>}
          {o.items.length > 0 && !isReturn && <Link href={`/orders/${o.id}/confirm`} className="btn">确认单</Link>}
          <Link href={`/orders/new?copy=${o.id}`} className="btn">复制为新订单</Link>
          <ExportButtons base={`/api/export/order/${o.id}`} />
        </div>
      </div>

      {err && <div className="err">⚠ {err}</div>}
      {msg && <div className="warn">✓ {msg}</div>}

      {!isReturn && <section aria-label="交付工作台" className="rounded-xl border border-[#bdd4db] bg-[#eef7f8] px-4 py-3 text-[#15334a]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-xs font-semibold text-[#236475]">交付工作台</p><h2 className="mt-1 text-lg font-semibold">{nextStep}</h2></div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-slate-600">负责跟单</dt><dd className="font-medium">{o.follower?.name ?? o.sales?.name ?? "未分配"}</dd></div>
            <div><dt className="text-xs text-slate-600">订单交期</dt><dd className="font-medium">{fmtDateFull(o.dueDate)}</dd></div>
            <div><dt className="text-xs text-slate-600">下个承诺发货日</dt><dd className="font-medium">{pendingPlans[0] && isOpen(o.status) ? fmtDateFull(pendingPlans[0].dueDate) : "—"}</dd></div>
            <div><dt className="text-xs text-slate-600">签收进度</dt><dd className="font-medium tabular-nums">{o.shipments.filter(s => s.signed).length} / {o.shipments.length} 批</dd></div>
          </dl>
        </div>
        {!['已接单','已制单','待客户确认','已取消'].includes(o.status) && <div className="mt-2 flex flex-wrap gap-4 text-sm"><a className="link" href="#delivery-plan">交付计划</a><a className="link" href="#purchase-batches">采购来货</a><a className="link" href="#shipment-batches">发货与签收</a></div>}
      </section>}

      {o.status !== "已取消" ? (
        <div className="card overflow-x-auto p-2">
          <div className="flex min-w-[480px]">
            {flow.map((s, i) => (
              <div key={s} className={`flex-1 border-r-2 border-white px-1 py-2 text-center text-xs ${i < step ? "bg-blue-100 text-blue-900" : i === step ? "bg-blue-600 font-semibold text-white" : "bg-gray-100 text-gray-500"}`}>
                {s}<br />{stepTime[s] ? fmtDate(stepTime[s]) : i <= step ? "✓" : ""}
              </div>
            ))}
          </div>
        </div>
      ) : <div className="card border-gray-300 bg-gray-50">这张订单已取消。{livePurchases.length === 0 && o.purchases.length > 0 && "相关采购单已作废。"}</div>}

      {/* ===== 当前步骤要做的事 ===== */}
      {o.status === "已接单" && <div className="warn">这张单只登记了接单，还没有制单。接单时间 {fmtDateTime(o.receivedAt)}。<Link href={`/orders/${o.id}/edit`} className="link ml-2">去制单 →</Link></div>}
      {o.status === "已制单" && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-blue-200 bg-blue-50">
          <div>下一步：把确认单发给客户核对型号、规格、颜色、数量。</div>
          <div className="flex gap-2">
            <Link href={`/orders/${o.id}/confirm`} className="btn">查看确认单</Link>
            <form action={markConfirmSent.bind(null, o.id)}><button className="btn btn-primary">已发给客户</button></form>
          </div>
        </div>
      )}
      {o.status === "待客户确认" && (
        <div className="card border-amber-200 bg-amber-50/70">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>确认单 {fmtDateTime(o.confirmSentAt)} 已发出，等待客户回复。<b>客户确认之前不能下采购单。</b></div>
            {o.confirmSentAt && (
              <CopyLinkButton
                path={`/confirm/${makeConfirmToken(o.id, o.confirmSentAt.getTime())}`}
                label="复制客户在线确认链接"
                className="btn btn-sm btn-teal"
              />
            )}
          </div>
          <form action={confirmOrder.bind(null, o.id)} className="flex flex-wrap gap-2">
            <input name="confirmedBy" className="input max-w-56" placeholder="确认人，如：周小姐微信回复" />
            <input name="confirmNote" className="input max-w-72" placeholder="备注（可选）" />
            <button className="btn btn-primary">客户已确认</button>
          </form>
          <form action={requestChange.bind(null, o.id)} className="mt-2"><button className="btn">客户要修改</button></form>
        </div>
      )}
      {o.status === "已确认" && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-blue-200 bg-blue-50">
          <div>
            客户已确认（{o.confirmedBy}，{fmtDateTime(o.confirmedAt)}）。下一步：下采购单，{o.supplier ? `全部向 ${o.supplier.name} 采购` : "系统会按产品所属供应商自动拆单"}；或者库存够的话直接从仓库发。
            <div className="mt-1 text-[13px]">库存：{o.items.map((it) => { const s = stockByItem.get(it.id); return <span key={it.id} className={`mr-3 ${s && s.have >= s.need - 1e-6 ? "text-emerald-700" : "text-gray-600"}`}>{it.modelCode} 需 {fmtNum(s?.need ?? 0)}{s?.unit}，有 {fmtNum(s?.have ?? 0)}{s?.unit}</span>; })}</div>
          </div>
          <div className="flex gap-2">
            {stockEnough && <form action={useStock.bind(null, o.id)}><button className="btn">用库存备货</button></form>}
            <form action={createPurchases.bind(null, o.id)}><button className="btn btn-primary">下采购单</button></form>
          </div>
        </div>
      )}
      {o.status === "全部发货" && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-emerald-200 bg-emerald-50">
          <div>已全部发货。{o.shipments.some((s) => !s.signed) ? "还有批次没签收，工厂签收后在下面的发货批次里点开标记“已签收”。" : "工厂已全部签收，可以完成订单。"}</div>
          <form action={completeOrder.bind(null, o.id)}><button className="btn btn-primary">完成订单</button></form>
        </div>
      )}

      {/* ===== 退换货：收退货 / 结束 ===== */}
      {isReturn && (
        <div className="card border-amber-200 bg-amber-50">
          <h3 className="card-title">退换货处理：{o.returnReason} · {o.returnHandling} · 责任方 {o.returnResponsible}</h3>
          {["待退回", "已收退货"].includes(o.status) && o.returnHandling !== "补差价" && o.items.some((it) => it.receivedQty < it.qty) && (
            <form action={receiveReturn.bind(null, o.id)} className="mb-3 space-y-2 rounded-lg border border-dashed border-amber-300 bg-white p-3">
              <div className="text-[13px] font-medium">① 登记收到客户退回的货</div>
              <div className="grid gap-2 md:grid-cols-3">
                <div><label className="label">收到日期</label><input type="date" name="date" className="input" defaultValue={dayKey(new Date())} /></div>
                <div><label className="label">退回的货怎么处理</label><select name="disposition" className="input" defaultValue={o.returnResponsible === "供应商" ? "退回供应商" : "入我方仓库"}><option>入我方仓库</option><option>退回供应商</option><option>报废</option></select></div>
                <div><label className="label">备注</label><input name="note" className="input" /></div>
              </div>
              {o.items.map((it) => (
                <div key={it.id} className="flex items-center gap-2 text-[13px]">
                  <span className="w-56 truncate">{it.modelCode} {spec(it)}（待收 {fmtNum(it.qty - it.receivedQty)}{it.unit}）</span>
                  <input type="number" step="any" min={0} max={it.qty - it.receivedQty} name={`ret_${it.id}`} className="input max-w-32" defaultValue={it.qty - it.receivedQty || ""} />
                  <span>{it.unit}</span>
                </div>
              ))}
              <button className="btn btn-primary">登记收到退货</button>
            </form>
          )}
          {(o.status === "已收退货" || (o.status === "待退回" && o.returnHandling === "补差价")) && (
            <div className="space-y-2 rounded-lg border border-dashed border-amber-300 bg-white p-3">
              <div className="text-[13px] font-medium">{o.returnHandling === "补差价" ? "登记补差金额，然后结束（无需退货）" : o.returnHandling === "换货" ? "② 生成换货发货单，然后结束" : "② 登记退款 / 冲账，然后结束"}</div>
              {o.returnHandling === "换货" && (
                <div className="flex flex-wrap items-center gap-2 text-[13px]">
                  {o.children.length ? <>换货发货单：{o.children.map((c) => <Link key={c.id} href={`/orders/${c.id}`} className="link">{c.no}（{c.status}）</Link>)}</> : <span className="text-amber-700">还没有换货发货单</span>}
                  <Link href={`/orders/new?parent=${o.id}&kind=补货`} className="btn">+ 生成换货发货单</Link>
                </div>
              )}
              <form action={completeReturn.bind(null, o.id)} className="flex flex-wrap items-end gap-2">
                {o.returnHandling !== "换货" && <div><label className="label">{o.returnHandling === "退货" ? "退款 / 冲账金额（元）" : "补差金额（元）"}</label><input name="refundAmount" type="number" step="0.01" className="input w-40" /></div>}
                <div className="flex-1"><label className="label">说明</label><input name="refundNote" className="input" placeholder={o.returnHandling === "退货" ? "如：下月对账扣除" : ""} /></div>
                <button className="btn btn-primary">结束退换货</button>
              </form>
            </div>
          )}
          {o.status === "已完成" && <div className="text-[13px]">已结束。{o.refundAmount != null && `金额 ${o.refundAmount} 元。`}{o.refundNote}　退货处理：{o.returnDisposition ?? "—"}</div>}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card relative lg:col-span-2">
          <ExportCheck k="items" />
          <h3 className="card-title">{isReturn ? "退换货明细" : "订单明细"}</h3>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>型号</th><th>规格 / 颜色</th><th>数量</th>{isReturn ? <th>已收退货</th> : <><th>{arrLabel}</th><th>已发</th><th>未发</th></>}<th>单价</th>{u.canSeeCost && !isReturn && <th>成本单价</th>}<th>金额</th></tr></thead>
              <tbody>
                {o.items.map((it) => {
                  const sh = shipped.get(it.id) ?? 0;
                  const left = Math.max(0, it.qty - sh);
                  const pi = livePurchases.flatMap((p) => p.items).find((x) => x.orderItemId === it.id && x.unitCost != null);
                  return (
                    <tr key={it.id}>
                      <td><b>{it.modelCode}</b><div className="sub">{it.productName ?? "产品库外型号"}</div>
                        {it.scheme && <div className="text-xs text-blue-600">方案 {it.scheme.code}</div>}
                        {it.mismatchReason && <div className="text-xs text-amber-700">⚠ 与方案不一致：{it.mismatchReason}</div>}
                      </td>
                      <td>{spec(it)}<div className="sub">{it.color}</div></td>
                      <td>{fmtNum(it.qty)} {it.unit}{it.unit === "盘" && <div className="sub">{fmtNum(it.meters)} 米</div>}</td>
                      {isReturn ? <td>{fmtNum(it.receivedQty)}</td> : <>
                        <td>{livePurchases.length ? fmtNum(arrivedByItem.get(it.id) ?? 0) : "—"}</td>
                        <td>{fmtNum(sh)}</td>
                        <td className={left > 0 && o.shipments.length ? "font-semibold text-red-600" : ""}>{fmtNum(left)}</td>
                      </>}
                      <td>{it.price.toString()}</td>
                      {u.canSeeCost && !isReturn && <td className="sub">{pi ? `进价 ${pi.unitCost}` : it.listPrice != null ? `表价 ${it.listPrice} × ${it.markup}` : <span className="text-amber-700">未填</span>}</td>}
                      <td>{fmtNum(it.amount)}</td>
                    </tr>
                  );
                })}
                {!o.items.length && <tr><td colSpan={9} className="sub">还没有明细</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="mt-2 text-right">合计 <b>{fmtNum(total)}</b> 元（{o.taxIncluded ? "含税" : "不含税"}）
            {u.canSeeCost && !isReturn && total > 0 && (costKnown
              ? <span className="sub ml-3">成本约 {fmtNum(cost)}，毛利约 {fmtNum(total - cost)}（{((1 - cost / total) * 100).toFixed(1)}%）</span>
              : <span className="ml-3 text-xs text-amber-700">有型号没有进价，毛利算不出，请在采购单上填写进价</span>)}
          </div>
        </div>

        <div className="card relative">
          <ExportCheck k="info" />
          <h3 className="card-title">基本信息</h3>
          <dl className="grid grid-cols-[84px_1fr] gap-y-1.5 text-[13px]">
            <dt className="sub">客户</dt><dd><Link href={`/customers/${o.customerId}`} className="link">{o.customer.name}</Link></dd>
            <dt className="sub">收货工厂</dt><dd>{o.factory ? `${o.factory.name}${o.factory.contact ? `（${o.factory.contact} ${o.factory.phone ?? ""}）` : ""}` : "—"}</dd>
            <dt className="sub">供应商</dt><dd>{o.supplier?.name ?? "按产品自动判断"}</dd>
            <dt className="sub">发货方式</dt><dd>{o.shipMode}</dd>
            <dt className="sub">客户款号</dt><dd>{o.styleNo ?? "—"}</dd>
            <dt className="sub">客户 PO</dt><dd>{o.poNo ?? "—"}</dd>
            <dt className="sub">业务 / 跟单</dt><dd>{o.sales?.name ?? "—"} / {o.follower?.name ?? "—"}</dd>
            <dt className="sub">接单时间</dt><dd>{fmtDateTime(o.receivedAt)}</dd>
            <dt className="sub">制单时间</dt><dd>{fmtDateTime(o.madeAt)}</dd>
            <dt className="sub">结算</dt><dd>{o.settlement} · {o.taxIncluded ? "含税" : "不含税"}</dd>
            {o.note && <><dt className="sub">备注</dt><dd className="whitespace-pre-wrap">{o.note}</dd></>}
            {u.canSeeCost && <><dt className="sub">对账</dt><dd>{stList.length ? stList.map((s) => <Link key={s.id} href={`/finance/statements/${s.id}`} className="link mr-2">{s.no}（{s.partyType === "customer" ? "客户" : "供应商"}，{s.status}）</Link>) : "还没对账"}</dd></>}
            {o.parent && <><dt className="sub">原订单</dt><dd><Link href={`/orders/${o.parent.id}`} className="link">{o.parent.no}</Link></dd></>}
          </dl>
        </div>
      </div>

      {!isReturn && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section id="delivery-plan" className="card scroll-mt-4 lg:col-span-2">
            <h3 className="card-title">分批交付计划</h3>
            {o.deliveryPlans.length ? <div className="mb-3 overflow-x-auto"><table className="tbl min-w-[640px]">
              <thead><tr><th>承诺发货日</th><th>计划数量</th><th>实际发货</th><th>签收</th><th>备注</th></tr></thead>
              <tbody>{o.deliveryPlans.map(p => {
                const details = (rows: {orderItemId: number; qty: number}[]) => rows.map(row => {
                  const it = o.items.find(i => i.id === row.orderItemId);
                  return `${it?.modelCode ?? ""} ${fmtNum(row.qty)} ${it?.unit ?? ""}`;
                }).join("、");
                const late = isOpen(o.status) && !p.shipment && dayKey(p.dueDate) < dayKey(new Date());
                const short = p.shipment && p.items.some(i => i.qty > (p.shipment?.items.find(si => si.orderItemId === i.orderItemId)?.qty ?? 0) + 1e-9);
                return <tr key={p.id}>
                  <td>{fmtDateFull(p.dueDate)} {late && <span className="badge b-red">已逾期</span>}</td><td>{details(p.items)}</td>
                  <td>{p.shipment ? <><a href={`#shipment-${p.shipment.id}`} className="link">第 {p.shipment.batchNo} 批</a> · {details(p.shipment.items)}{short && <span className="ml-1 badge b-yel">少于计划</span>}{dayKey(p.shipment.shipDate) > dayKey(p.dueDate) && <span className="ml-1 badge b-yel">晚于承诺</span>}</> : "未发货"}</td>
                  <td>{p.shipment?.signed ? (p.shipment.signedBy || "已签收") : "—"}</td><td>{p.note || "—"}</td>
                </tr>;
              })}</tbody>
            </table></div> : <p className="sub mb-2">还没有交付计划。</p>}
            {mayPlan && <div className="space-y-2">
              {pendingPlans.map(p => <details key={p.id} className="rounded-lg border border-slate-200 p-3">
                <summary className="cursor-pointer text-sm">调整 {fmtDateFull(p.dueDate)} 的未发货计划</summary>
                <div className="my-2">{planForm(p)}</div>
                <form action={removeDeliveryPlan.bind(null, o.id, p.id)}><ConfirmButton className="btn btn-sm btn-danger" message="删除这条未发货的交付计划？">删除该计划</ConfirmButton></form>
              </details>)}
              <details className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-medium">安排一批交付</summary><div className="mt-3">{planForm()}</div></details>
            </div>}
          </section>
          <div id="purchase-batches" className="card relative scroll-mt-4">
            <ExportCheck k="purchases" />
            <h3 className="card-title">采购单</h3>
            {o.purchases.length ? (
              <div className="space-y-3">
                {o.purchases.map((p) => {
                  const done = p.status === "已作废" || p.status === "已到货";
                  return (
                    <div key={p.id} className={`rounded-lg border p-3 ${p.status === "已作废" ? "border-gray-200 bg-gray-50 text-gray-400" : "border-gray-200"}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div><Link href={`/purchases/${p.id}`} className="link font-medium">{p.no}</Link> · {p.supplier.name} <span className="sub">{fmtDate(p.createdAt)}</span></div>
                        <span className={`badge ${p.status === "已到货" ? "b-grn" : p.status === "已作废" ? "b-gray" : "b-yel"}`}>{p.status}</span>
                      </div>
                      {p.status === "已作废" && p.note && <div className="mt-1 whitespace-pre-wrap text-xs">{p.note}</div>}
                      {!done && can(u, "inventory:write") ? (
                        <form action={recordArrival.bind(null, p.id)} className="mt-2 space-y-1.5">
                          {p.items.map((pi) => (
                            <div key={pi.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                              <span className="w-52 truncate">{pi.modelCode} {pi.spec}：{arrLabel} {fmtNum(pi.arrivedQty)}/{fmtNum(pi.qty)}{pi.unit}</span>
                              <input type="number" step="any" min={0} max={pi.qty - pi.arrivedQty} name={`arr_${pi.id}`} aria-label={`${pi.modelCode} 本次${arrLabel}数量`} className="input max-w-28" placeholder="本次数量" />
                              <input name={`supplierLot_${pi.id}`} aria-label={`${pi.modelCode} 供方生产批号`} className="input max-w-40" maxLength={80} placeholder="供方生产批号" />
                            </div>
                          ))}
                          <div className="flex flex-wrap items-center gap-2">
                            <input type="date" name="date" className="input max-w-40" defaultValue={dayKey(new Date())} />
                            <button className="btn btn-sm">登记{arrLabel === "到仓" ? "到仓" : "供应商发货"}</button>
                          </div>
                        </form>
                      ) : p.status === "已到货" && (
                        <div className="sub mt-1">{p.items.map((pi) => `${pi.modelCode} ${fmtNum(pi.arrivedQty)}${pi.unit}`).join("、")}　{p.arrivedAt && `最后到货 ${fmtDate(p.arrivedAt)}`}</div>
                      )}
                      {p.items.some(pi => pi.receipts.length > 0) && <ul className="mt-2 space-y-1 text-xs text-slate-700">
                        {p.items.flatMap(pi => pi.receipts.map(receipt => <li key={receipt.id}>{fmtDate(receipt.receivedOn)} · {pi.modelCode} {fmtNum(receipt.qty)} {pi.unit} · {receipt.supplierLot ? <Link className="link" href={o.shipMode === "经我方仓库" ? `/inventory/moves?q=${encodeURIComponent(receipt.supplierLot)}` : `/orders?tab=全部&q=${encodeURIComponent(receipt.supplierLot)}`}>{receipt.supplierLot}</Link> : "批号未登记"} · <b>{receipt.inspectionStatus}</b>
                          {receipt.inspectionNote && <span className="sub"> · {receipt.inspectionNote} · {fmtDateTime(receipt.inspectedAt)}</span>}
                          {p.status !== "已作废" && can(u, "inventory:write") && ["待检", "不合格"].includes(receipt.inspectionStatus) && <form action={reviewPurchaseReceipt.bind(null, o.id, receipt.id)} className="mt-1 flex flex-wrap gap-1">
                            <input name="inspectionNote" className="input max-w-72" placeholder="检验或复检依据" maxLength={500} required />
                            <button name="inspectionStatus" value="合格" className="btn btn-sm">合格放行</button>
                            {receipt.inspectionStatus === "待检" && <button name="inspectionStatus" value="不合格" className="btn btn-sm">不合格隔离</button>}
                          </form>}
                        </li>))}
                      </ul>}
                      {u.canSeeCost && p.status !== "已作废" && p.items.some((pi) => pi.unitCost == null) && <div className="mt-1 text-xs text-amber-700">有型号没有进价，<Link href={`/purchases/${p.id}`} className="link">去填写</Link></div>}
                    </div>
                  );
                })}
              </div>
            ) : <div className="sub">{o.status === "已确认" ? "客户已确认，可以下采购单。" : "客户确认后才能下采购单。"}</div>}
          </div>

          <div id="shipment-batches" className="card relative scroll-mt-4">
            <ExportCheck k="shipments" />
            <h3 className="card-title">发货批次</h3>
            {o.shipments.length > 0 && (
              <div className="mb-3 space-y-2">
                {o.shipments.map((s) => (
                  <details id={`shipment-${s.id}`} key={s.id} className="scroll-mt-4 rounded-lg border border-gray-200 p-2.5 text-[13px]">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                      <b>第 {s.batchNo} 批</b><span>{fmtDate(s.shipDate)}</span>
                      <span>{s.items.map((si) => { const it = o.items.find((x) => x.id === si.orderItemId); return `${it?.modelCode} ${fmtNum(si.qty)}${it?.unit}`; }).join("、")}</span>
                      <span className="sub">{s.carrier ?? ""} {s.trackingNo ?? ""}</span>
                      <span className={`badge ${s.signed ? "b-grn" : "b-yel"}`}>{s.signed ? "已签收" : "未签收"}</span>
                      {s.signedBy && <span className="sub">{s.signedBy} · {fmtDateTime(s.signedAt)}</span>}
                      <span className="sub">查看送货单与批次</span>
                    </summary>
                    <ul className="mt-2 space-y-1 text-xs text-slate-700">
                      {dispatchMoves.filter(m => m.shipmentId === s.id).map(m => <li key={m.id}>{m.modelCode} · {fmtNum(m.qty)} {m.unit} · 库存批 {m.batchNo} · {m.supplierLot ? <Link href={`/inventory/moves?q=${encodeURIComponent(m.supplierLot)}`} className="link">供方批 {m.supplierLot}</Link> : "供方批号未登记"}</li>)}
                      {s.items.filter(si => si.supplierLot).map(si => <li key={si.id}>直发供方批 <Link className="link" href={`/orders?tab=全部&q=${encodeURIComponent(si.supplierLot!)}`}>{si.supplierLot}</Link> · {fmtNum(si.qty)} {o.items.find(it => it.id === si.orderItemId)?.unit}</li>)}
                    </ul>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {mayWrite && o.status !== "已完成" && <form className="flex flex-wrap gap-2" action={toggleSigned.bind(null, s.id)}>{!s.signed && <input className="input max-w-36" name="signedBy" maxLength={80} placeholder="签收人" aria-label={`第 ${s.batchNo} 批签收人`} />}<button className="btn btn-sm">{s.signed ? "取消签收" : "标记已签收"}</button></form>}
                      <Link href={`/orders/${o.id}/delivery?s=${s.id}`} className="btn btn-sm">送货单</Link>
                      {o.status !== "已完成" && <form action={deleteShipment.bind(null, s.id)}><ConfirmButton className="btn btn-sm btn-danger" message={`确定删除第 ${s.batchNo} 批发货？删除后数量会退回"未发"。`}>删除这批</ConfirmButton></form>}
                    </div>
                    <form action={updateShipment.bind(null, s.id)} className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-5">
                      <input type="date" name="shipDate" className="input" defaultValue={dayKey(s.shipDate)} />
                      <input name="carrier" className="input" defaultValue={s.carrier ?? ""} placeholder="物流公司" />
                      <input name="trackingNo" className="input" defaultValue={s.trackingNo ?? ""} placeholder="单号" />
                      <input name="note" className="input" defaultValue={s.note ?? ""} placeholder="备注" />
                      <button className="btn btn-sm">保存物流信息</button>
                    </form>
                  </details>
                ))}
              </div>
            )}
            {mayWrite && ["已下采购", "库存备货", "部分发货"].includes(o.status) ? (
              <form action={addShipment.bind(null, o.id)} className="space-y-2 rounded-lg border border-dashed border-gray-300 p-3">
                <div className="text-[13px] font-medium">登记第 {Math.max(0, ...o.shipments.map((s) => s.batchNo)) + 1} 批发货</div>
                {!!pendingPlans.length && <label className="block text-sm">对应交付计划<select name="planId" className="input mt-1"><option value="">未关联计划</option>{pendingPlans.map(p => <option key={p.id} value={p.id}>{fmtDateFull(p.dueDate)} · {p.items.map(i => {const it = o.items.find(x => x.id === i.orderItemId); return `${it?.modelCode} ${fmtNum(i.qty)}${it?.unit}`;}).join("、")} {p.note}</option>)}</select></label>}
                <div className="grid grid-cols-3 gap-2">
                  <div><label className="label">发货日期</label><input type="date" name="shipDate" className="input" defaultValue={dayKey(new Date())} /></div>
                  <div><label className="label">物流公司</label><input name="carrier" className="input" placeholder="德邦 / 顺丰…" /></div>
                  <div><label className="label">单号</label><input name="trackingNo" className="input" /></div>
                </div>
                {o.items.map((it) => {
                  const left = Math.max(0, it.qty - (shipped.get(it.id) ?? 0));
                  const inStock = o.shipMode === "经我方仓库" ? Math.max(0, stockByItem.get(it.id)?.inOrderUnit ?? 0) : left;
                  const max = Math.min(left, inStock);
                  const directLots = [...new Set(livePurchases.flatMap(p => p.items).filter(i => i.orderItemId === it.id).flatMap(i => i.receipts).flatMap(r => r.supplierLot ? [r.supplierLot] : []))];
                  return (
                    <div key={it.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="w-60 truncate">{it.modelCode} {spec(it)}（未发 {fmtNum(left)}{o.shipMode === "经我方仓库" ? `，仓里可发 ${fmtNum(inStock)}` : ""}{it.unit}）</span>
                      <input type="number" step="any" name={`qty_${it.id}`} min={0} max={max} aria-label={`${it.modelCode} 本批发货数量`} className="input max-w-32" defaultValue={pendingPlans.length ? "" : max || ""} />
                      <span>{it.unit}</span>
                      {o.shipMode === "供应商直发" && directLots.length > 0 && <select name={`directLot_${it.id}`} aria-label={`${it.modelCode} 直发供方批号`} className="input max-w-40"><option value="">选择供方批号</option>{directLots.map(lot => <option key={lot}>{lot}</option>)}</select>}
                    </div>
                  );
                })}
                <button className="btn btn-primary">登记发货</button>
                {o.shipMode === "经我方仓库" && <p className="sub">经我方仓库的订单：发货时自动从库存出库（先到期、先入库的批次先出），库存不够发不了。</p>}
              </form>
            ) : !o.shipments.length && <div className="sub">下采购单后可以登记发货，支持分多批。</div>}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card relative">
          <ExportCheck k="followups" />
          <h3 className="card-title">跟进记录</h3>
          <form action={addFollowUp.bind(null, o.id)} className="mb-3 flex gap-2">
            <input name="content" className="input" placeholder="如：供应商说后天出货，已告知客户" />
            <button className="btn btn-primary">添加</button>
          </form>
          <ul className="space-y-1.5 text-[13px]">
            {o.followUps.map((f) => (
              <li key={f.id} className={f.isSystem ? "text-gray-500" : ""}>
                <span className="sub mr-2">{fmtDateTime(f.createdAt)}</span>{f.user?.name ?? "系统"}：{f.content}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-4">
          {!isReturn && (
            <div className="card">
              <h3 className="card-title">补货 / 退换货</h3>
              {o.children.length > 0 && (
                <ul className="mb-3 space-y-1 text-[13px]">
                  {o.children.map((c) => <li key={c.id}><Link href={`/orders/${c.id}`} className="link">{c.no}</Link> · {c.kind} · <span className={`badge ${statusColor[c.status]}`}>{c.status}</span></li>)}
                </ul>
              )}
              <div className="flex gap-2">
                <Link href={`/orders/new?parent=${o.id}&kind=补货`} className="btn">+ 补货单</Link>
                <Link href={`/orders/new?parent=${o.id}&kind=退换货`} className="btn">+ 退换货单</Link>
              </div>
              <p className="sub mt-2">补货单走正常的确认、采购、发货流程（单价可以填 0）。退换货单走"客户退回 → 收货 → 退款 / 换货 / 补差"流程。</p>
            </div>
          )}
          {(canChange || canCancel) && (
            <div className="card">
              <h3 className="card-title">变更 / 取消</h3>
              {canChange && (
                <form action={changeOrder.bind(null, o.id)} className="mb-3 space-y-2">
                  <div className="text-[13px]">客户确认后要改型号、数量、交期：退回制单，改完重新发确认单。{livePurchases.length > 0 && <b className="text-amber-700"> 未到货的采购单会作废，需要通知供应商。</b>}</div>
                  <div className="flex gap-2"><input name="reason" className="input" placeholder="变更原因（必填），如：客户微信要求改成 18mm" /><ConfirmButton message="确定变更这张订单？未到货的采购单会作废。" className="btn">变更订单</ConfirmButton></div>
                </form>
              )}
              {canCancel && (
                <form action={cancelOrder.bind(null, o.id)} className="space-y-2">
                  {livePurchases.length > 0 && <div className="text-[13px] text-amber-700">取消后，采购单 {livePurchases.map((p) => p.no).join("、")} 会一起作废，请通知供应商。</div>}
                  <div className="flex gap-2"><input name="reason" className="input" placeholder="取消原因（必填）" /><ConfirmButton message="确定取消这张订单？" className="btn btn-danger">取消订单</ConfirmButton></div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="space-y-4">
            <div className="relative"><ExportCheck k="experiments" /><OrderExperimentsCard orderId={o.id} customerId={o.customerId} /></div>
            <div className="relative"><ExportCheck k="attachments" /><Attachments ownerType="order" ownerId={o.id} back={`/orders/${o.id}`} title="附件（客户确认截图、签收单、现场照片）" defaultKind="确认截图" /></div>
          </div>
        </div>
        <div className="card relative">
          <ExportCheck k="issues" />
          <h3 className="card-title">生产问题（{issues.length}）</h3>
          {issues.length > 0 && <ul className="mb-3 space-y-1 text-[13px]">{issues.map((x) => <li key={x.id}><Link href={`/issues/${x.id}`} className="link">{x.no} {x.title}</Link> <span className={`badge ${issueColor[x.status]}`}>{x.status}</span></li>)}</ul>}
          <Link href={`/issues/new?order=${o.id}`} className="btn">+ 登记生产问题</Link>
          <p className="sub mt-2">工厂用胶出问题时在这里登记，会自动关联这张订单的客户、工厂、型号、方案和实验。</p>
        </div>
      </div>
    </div>
    </ExportProvider>
  );
}
