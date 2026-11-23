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
import {
  markConfirmSent, confirmOrder, requestChange, changeOrder, createPurchases, recordArrival, addShipment, updateShipment,
  deleteShipment, toggleSigned, completeOrder, cancelOrder, addFollowUp, receiveReturn, completeReturn, useStock,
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
      purchases: { include: { supplier: true, items: true }, orderBy: { id: "asc" } },
      shipments: { include: { items: true }, orderBy: { batchNo: "asc" } },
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
  const total = o.items.reduce((a, it) => a + it.amount, 0);
  // 成本：优先用采购单进价，没有再用价格表价
  const costOf = (itemId: number) => {
    const pis = livePurchases.flatMap((p) => p.items).filter((pi) => pi.orderItemId === itemId && pi.unitCost != null);
    const it = o.items.find((x) => x.id === itemId)!;
    const basis = it.unit === "盘" ? it.meters ?? 0 : it.qty;
    if (pis.length) return (pis[0].unitCost as number) * basis;
    return it.listPrice != null ? it.listPrice * basis : null;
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
          {EDITABLE.includes(o.status) && <Link href={`/orders/${o.id}/edit`} className="btn btn-primary">{o.status === "已接单" ? "去制单" : "修改订单"}</Link>}
          {o.items.length > 0 && !isReturn && <Link href={`/orders/${o.id}/confirm`} className="btn">确认单</Link>}
          <Link href={`/orders/new?copy=${o.id}`} className="btn">复制为新订单</Link>
          <ExportButtons base={`/api/export/order/${o.id}`} />
        </div>
      </div>

      {err && <div className="err">⚠ {err}</div>}
      {msg && <div className="warn">✓ {msg}</div>}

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
                      <td>{it.price}</td>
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
          <div className="card relative">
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
                      {!done ? (
                        <form action={recordArrival.bind(null, p.id)} className="mt-2 space-y-1.5">
                          {p.items.map((pi) => (
                            <div key={pi.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                              <span className="w-52 truncate">{pi.modelCode} {pi.spec}：{arrLabel} {fmtNum(pi.arrivedQty)}/{fmtNum(pi.qty)}{pi.unit}</span>
                              <input type="number" step="any" min={0} max={pi.qty - pi.arrivedQty} name={`arr_${pi.id}`} className="input max-w-28" placeholder="本次数量" />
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
                      {u.canSeeCost && p.status !== "已作废" && p.items.some((pi) => pi.unitCost == null) && <div className="mt-1 text-xs text-amber-700">有型号没有进价，<Link href={`/purchases/${p.id}`} className="link">去填写</Link></div>}
                    </div>
                  );
                })}
              </div>
            ) : <div className="sub">{o.status === "已确认" ? "客户已确认，可以下采购单。" : "客户确认后才能下采购单。"}</div>}
          </div>

          <div className="card relative">
            <ExportCheck k="shipments" />
            <h3 className="card-title">发货批次</h3>
            {o.shipments.length > 0 && (
              <div className="mb-3 space-y-2">
                {o.shipments.map((s) => (
                  <details key={s.id} className="rounded-lg border border-gray-200 p-2.5 text-[13px]">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                      <b>第 {s.batchNo} 批</b><span>{fmtDate(s.shipDate)}</span>
                      <span>{s.items.map((si) => { const it = o.items.find((x) => x.id === si.orderItemId); return `${it?.modelCode} ${fmtNum(si.qty)}${it?.unit}`; }).join("、")}</span>
                      <span className="sub">{s.carrier ?? ""} {s.trackingNo ?? ""}</span>
                      <span className={`badge ${s.signed ? "b-grn" : "b-yel"}`}>{s.signed ? "已签收" : "未签收"}</span>
                      <span className="sub">（点开修改）</span>
                    </summary>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <form action={toggleSigned.bind(null, s.id)}><button className="btn btn-sm">{s.signed ? "取消签收" : "标记已签收"}</button></form>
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
            {["已下采购", "库存备货", "部分发货"].includes(o.status) ? (
              <form action={addShipment.bind(null, o.id)} className="space-y-2 rounded-lg border border-dashed border-gray-300 p-3">
                <div className="text-[13px] font-medium">登记第 {Math.max(0, ...o.shipments.map((s) => s.batchNo)) + 1} 批发货</div>
                <div className="grid grid-cols-3 gap-2">
                  <div><label className="label">发货日期</label><input type="date" name="shipDate" className="input" defaultValue={dayKey(new Date())} /></div>
                  <div><label className="label">物流公司</label><input name="carrier" className="input" placeholder="德邦 / 顺丰…" /></div>
                  <div><label className="label">单号</label><input name="trackingNo" className="input" /></div>
                </div>
                {o.items.map((it) => {
                  const left = Math.max(0, it.qty - (shipped.get(it.id) ?? 0));
                  const inStock = o.shipMode === "经我方仓库" ? Math.max(0, stockByItem.get(it.id)?.inOrderUnit ?? 0) : left;
                  const max = Math.min(left, inStock);
                  return (
                    <div key={it.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="w-60 truncate">{it.modelCode} {spec(it)}（未发 {fmtNum(left)}{o.shipMode === "经我方仓库" ? `，仓里可发 ${fmtNum(inStock)}` : ""}{it.unit}）</span>
                      <input type="number" step="any" name={`qty_${it.id}`} min={0} max={max} className="input max-w-32" defaultValue={max || ""} />
                      <span>{it.unit}</span>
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
