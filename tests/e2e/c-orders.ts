import type { HTMLElement } from "node-html-parser";
import { check, expect, moduleStart, type OrderItemInput } from "../client";
import { boss, db, ids, order, orderIdOf, dayOffset } from "./ctx";

const hasArr = (f: HTMLElement) => !!f.querySelector("input[name^=arr_]");

/** 建一张订单并返回编号（盛达没有确认方案，不触发"与方案不一致"） */
export async function newOrder(customerId: number, items: OrderItemInput[], header: Record<string, string | number | null> = {}) {
  const r = await boss.saveOrder("/orders/new", { customerId, dueDate: dayOffset(10), ...header }, items);
  const id = orderIdOf(r.url);
  if (!id) throw new Error(`建单失败：${r.err ?? r.url}`);
  return id;
}

/** 推进到指定状态 */
export async function advance(id: number, to: "待客户确认" | "已确认" | "已下采购") {
  const u = `/orders/${id}`;
  await boss.submit(u, "已发给客户");
  if (to === "待客户确认") return;
  await boss.submit(u, "客户已确认", { confirmedBy: "测试确认" });
  if (to === "已确认") return;
  const r = await boss.submit(u, "下采购单");
  if (r?.err) throw new Error(r.err);
}

export async function arrive(id: number, qtyByItem?: Record<number, number>) {
  const o = await order(id);
  for (const p of o.purchases.filter((x) => x.status !== "已作废" && x.status !== "已到货")) {
    const vals: Record<string, string> = {};
    for (const pi of p.items) vals[`arr_${pi.id}`] = String(qtyByItem?.[pi.id] ?? pi.qty - pi.arrivedQty);
    const r = await boss.submit(`/orders/${id}`, (f) => hasArr(f) && !!f.querySelector(`input[name=arr_${p.items[0].id}]`), vals);
    if (r?.err) return r;
  }
  return null;
}

export async function ship(id: number, qty: Record<number, number>, extra: Record<string, string> = {}) {
  const vals: Record<string, string> = { ...extra };
  for (const [k, v] of Object.entries(qty)) vals[`qty_${k}`] = String(v);
  return boss.submit(`/orders/${id}`, "登记发货", vals);
}

export async function runOrders() {
  const I = await ids();
  const m305 = { modelCode: "MC-305", seriesId: I.s301, thickness: 0.3, width: 15, color: "黑" };
  const m208 = { modelCode: "MC-208", seriesId: I.s208, thickness: 0.1, width: 20, color: "透明" };

  moduleStart("M06 订单主流程");
  let oid = 0;
  await check("先登记接单（没有明细）→ 状态'已接单'，出现在【已接单】标签", async () => {
    oid = await newOrder(I.sd, [], { note: "客户微信：要 MC-208 透明 20mm 约 6000 米" });
    const o = await order(oid);
    expect(o.status === "已接单" && !o.madeAt && o.items.length === 0, `状态 ${o.status}`);
    expect((await boss.get("/orders?tab=已接单&size=100")).text.includes(o.no), "【已接单】标签里没有");
  });
  await check("制单：补上明细 → '已制单'，记录制单时间；金额 = 数量 × 单价", async () => {
    const r = await boss.saveOrder(`/orders/${oid}/edit`, { customerId: I.sd, dueDate: dayOffset(10), factoryId: null }, [{ ...m208, qty: 6000, price: 0.13 }]);
    const o = await order(oid);
    expect(o.status === "已制单" && !!o.madeAt && Number(o.items[0].amount) === 780, `${o.status} 金额 ${o.items[0]?.amount} ${r.err ?? ""}`);
    return "6000 米 × 0.13 = 780";
  });
  await check("按盘下单：自动换算米数；记录价格表价、系数、建议售价（快照）", async () => {
    const id = await newOrder(I.sd, [{ ...m305, qty: 20, unit: "盘", price: 0.53 }]);
    const it = (await order(id)).items[0];
    expect(it.meters === 2000 && Number(it.amount) === 1060 && Number(it.listPrice) === 0.42 && it.markup === 1.25 && Number(it.suggestedPrice) === 0.525, JSON.stringify({ m: it.meters, a: it.amount, lp: it.listPrice, mk: it.markup, sug: it.suggestedPrice }));
    return "20 盘 = 2000 米，金额 1060；表价 0.42 × 1.25 = 0.525";
  });
  await check("非标宽度 23mm：价格表价按整幅价推算（25 元/㎡ × 23mm）", async () => {
    const id = await newOrder(I.sd, [{ modelCode: "MC-303", seriesId: I.s301, thickness: 0.25, width: 23, color: "白", qty: 1000, price: 0.76 }]);
    const it = (await order(id)).items[0];
    expect(it.listPrice != null && it.listPrice.gt(0.59) && it.listPrice.lt(0.63), `表价 ${it.listPrice}（不含税应为 0.575，含税约 0.61）`);
    return `推算表价 ${it.listPrice}`;
  });
  await check("自填型号、不选产品系列：可以保存，价格表价为空", async () => {
    const id = await newOrder(I.sd, [{ modelCode: "FREE-01", thickness: 0.2, width: 16, color: "灰", qty: 800, price: 0.8 }]);
    const it = (await order(id)).items[0];
    expect(it.seriesId == null && it.listPrice == null && Number(it.amount) === 640, JSON.stringify(it));
  });
  await check("必填校验：没选客户 / 没填交期不能保存", async () => {
    const n = await db.order.count();
    const r = await boss.saveOrder("/orders/new", { customerId: null, dueDate: dayOffset(5) }, [{ ...m208, qty: 10, price: 1 }]);
    const r2 = await boss.saveOrder("/orders/new", { customerId: I.sd, dueDate: null }, [{ ...m208, qty: 10, price: 1 }]);
    expect((await db.order.count()) === n && !!r.err && !!r2.err, "缺必填项也保存了");
  });
  await check("型号与客户确认方案不一致：不填原因不能保存；填了原因可以，并显示在确认单上", async () => {
    const n = await db.order.count();
    const bad = await boss.saveOrder("/orders/new", { customerId: I.hj, dueDate: dayOffset(8) }, [{ modelCode: "MC-306", seriesId: I.s301, thickness: 0.3, width: 15, color: "黑", qty: 500, price: 0.53 }]);
    expect((await db.order.count()) === n && !!bad.err?.includes("不一致"), `没填原因也保存了：${bad.err}`);
    const ok = await boss.saveOrder("/orders/new", { customerId: I.hj, dueDate: dayOffset(8) }, [{ modelCode: "MC-306", seriesId: I.s301, thickness: 0.3, width: 15, color: "黑", qty: 500, price: 0.53, mismatchReason: "客户微信指定换成 306" }]);
    const id = orderIdOf(ok.url);
    const sheet = await boss.get(`/orders/${id}/confirm`);
    expect(sheet.text.includes("MC-306：客户微信指定换成 306，请核对"), "确认单上没有提醒客户核对");
  });
  await check("用确认方案里的型号：自动关联方案，不需要填原因", async () => {
    const id = await newOrder(I.hj, [{ ...m305, qty: 5, unit: "盘", price: 0.53 }]);
    const it = (await order(id)).items[0];
    const sc = await db.scheme.findFirstOrThrow({ where: { code: "FA-001" } });
    expect(it.schemeId === sc.id, "没有自动关联方案");
  });
  await check("客户没确认之前不能下采购单（页面没有按钮）", async () => {
    const p = await boss.get(`/orders/${oid}`);
    expect(!p.root.querySelectorAll("button").some((b) => b.text.trim() === "下采购单") && p.text.includes("客户确认后才能下采购单"), "未确认就出现了下采购按钮");
  });
  await check("确认单内容：型号、规格、数量、单价、合计、公司名", async () => {
    const o = await order(oid);
    const p = await boss.get(`/orders/${oid}/confirm`);
    for (const k of [o.no, "MC-208", "0.1×20mm", "6,000米", "780", "北京衣凡达服装贸易有限公司", "订单确认单"]) expect(p.text.includes(k), `确认单缺少"${k}"`);
  });
  await check("发确认单 → 待客户确认；这时修改订单要重新发确认单", async () => {
    await advance(oid, "待客户确认");
    expect((await order(oid)).status === "待客户确认", "没进入待客户确认");
    await boss.saveOrder(`/orders/${oid}/edit`, { customerId: I.sd, dueDate: dayOffset(10) }, [{ ...m208, qty: 6000, price: 0.13 }, { ...m305, qty: 10, unit: "盘", price: 0.53 }]);
    const o = await order(oid);
    expect(o.status === "已制单" && o.confirmSentAt == null && o.followUps.some((f) => f.content.includes("需要重新发确认单")), `修改后状态 ${o.status}`);
  });
  await check("客户确认 → 已确认；确认后明细锁定，不能直接改", async () => {
    await advance(oid, "已确认");
    const o = await order(oid);
    expect(o.status === "已确认" && o.confirmedBy === "测试确认", o.status);
    const ed = await boss.get(`/orders/${oid}/edit`);
    expect(ed.text.includes("不能直接改"), "确认后编辑页没有锁定");
    const n = o.items.length;
    await boss.saveOrder(`/orders/${oid}/confirm`.replace("/confirm", "/edit"), { customerId: I.sd, dueDate: dayOffset(10) }, []).catch(() => null);
    expect((await order(oid)).items.length === n, "确认后明细被改了");
  });
  await check("下采购单：按产品所属供应商自动拆单，进价取价格表价", async () => {
    const id = await newOrder(I.sd, [{ ...m305, qty: 10, unit: "盘", price: 0.53 }, { modelCode: "Y-46", seriesId: I.sY46, thickness: 0.45, width: 12, color: "灰", qty: 3000, price: 0.55 }]);
    await advance(id, "已下采购");
    const o = await order(id);
    expect(o.status === "已下采购" && o.purchases.length === 2 && new Set(o.purchases.map((p) => p.supplierId)).size === 2, `采购单 ${o.purchases.length} 张`);
    expect(o.purchases.every((p) => p.items.every((i) => i.unitCost != null)), "有采购明细没带进价");
    return o.purchases.map((p) => `${p.no} → ${p.supplier.name}`).join("；");
  });
  await check("产品库外型号：没指定供应商不能下采购；指定后全部向该供应商采购", async () => {
    const id = await newOrder(I.sd, [{ modelCode: "FREE-02", thickness: 0.2, width: 16, qty: 500, price: 0.9 }]);
    await boss.submit(`/orders/${id}`, "已发给客户");
    await boss.submit(`/orders/${id}`, "客户已确认");
    const r = await boss.submit(`/orders/${id}`, "下采购单");
    expect(r?.err?.includes("选择供应商") && (await order(id)).status === "已确认", `没指定供应商也下了采购：${r?.err}`);
    const id2 = await newOrder(I.sd, [{ modelCode: "FREE-03", thickness: 0.2, width: 16, qty: 500, price: 0.9 }], { supplierId: I.yayin });
    await advance(id2, "已下采购");
    const o = await order(id2);
    expect(o.purchases.length === 1 && o.purchases[0].supplierId === I.yayin && o.purchases[0].items[0].unitCost == null, "没按指定供应商采购");
    return "没有价格表价的型号，采购单进价为空，需要手填";
  });
  await check("采购单页面：供应商、收货地址、明细；老板可填进价，填后订单毛利可算", async () => {
    const o = await db.order.findFirstOrThrow({ where: { items: { some: { modelCode: "FREE-03" } } }, include: { purchases: { include: { items: true } } } });
    const po = o.purchases[0];
    const before = await boss.get(`/orders/${o.id}`);
    expect(before.text.includes("有型号没有进价"), "没提示缺进价");
    await boss.submit(`/purchases/${po.id}`, "保存", { [`cost_${po.items[0].id}`]: "0.6" });
    const after = await boss.get(`/orders/${o.id}`);
    expect(after.text.includes("毛利约 150"), `毛利显示不对：${after.text.match(/毛利约[^）]*）/)?.[0]}`);
    return "500 × (0.9 − 0.6) = 150";
  });
  let flow = 0;
  await check("登记供应商发货（到货）：超量被拦；分两次登记 → 部分到货 → 已到货", async () => {
    flow = await newOrder(I.sd, [{ ...m208, qty: 9000, price: 0.13 }], { factoryId: null });
    await advance(flow, "已下采购");
    const pi = (await order(flow)).purchases[0].items[0];
    const over = await arrive(flow, { [pi.id]: 9001 });
    expect(over?.err?.includes("超过未到数量"), `超量到货没被拦：${over?.err}`);
    await arrive(flow, { [pi.id]: 4000 });
    expect((await order(flow)).purchases[0].status === "部分到货", "应为部分到货");
    await arrive(flow);
    const p = (await order(flow)).purchases[0];
    expect(p.status === "已到货" && p.items[0].arrivedQty === 9000, `${p.status} ${p.items[0].arrivedQty}`);
  });
  await check("分批发货：超量被拦；第 1 批后'部分发货'，发完'全部发货'", async () => {
    const it = (await order(flow)).items[0];
    const over = await ship(flow, { [it.id]: 9001 });
    expect(over?.err?.includes("超过未发数量"), `超量发货没被拦：${over?.err}`);
    const none = await ship(flow, { [it.id]: 0 });
    expect(none?.err?.includes("请填写本批发货数量"), "数量为 0 也登记了");
    await ship(flow, { [it.id]: 3000 }, { carrier: "德邦", trackingNo: "DP001" });
    expect((await order(flow)).status === "部分发货", "应为部分发货");
    await ship(flow, { [it.id]: 6000 }, { carrier: "顺丰", trackingNo: "SF002" });
    const o = await order(flow);
    expect(o.status === "全部发货" && o.shipments.map((s) => s.batchNo).join() === "1,2", `${o.status} 批次 ${o.shipments.map((s) => s.batchNo)}`);
  });
  await check("送货单：收货工厂、批次、型号数量正确", async () => {
    const o = await order(flow);
    const p = await boss.get(`/orders/${flow}/delivery?s=${o.shipments[1].id}`);
    for (const k of ["送 货 单", o.no, "第 2 批", "MC-208", "6,000"]) expect(p.text.includes(k), `送货单缺少"${k}"`);
  });
  await check("改物流信息；删除一批发货后数量退回、状态回到'部分发货'", async () => {
    const o = await order(flow);
    await boss.submit(`/orders/${flow}`, (f) => f.querySelector("input[name=trackingNo]")?.getAttribute("value") === "SF002", { trackingNo: "SF002-改" });
    expect((await db.shipment.findUniqueOrThrow({ where: { id: o.shipments[1].id } })).trackingNo === "SF002-改", "物流单号没改成功");
    await boss.submit(`/orders/${flow}`, (f) => f.text.trim() === "删除这批" && f.parentNode!.parentNode!.text.includes("第 2 批"));
    const a = await order(flow);
    expect(a.status === "部分发货" && a.shipments.length === 1, `${a.status}，剩 ${a.shipments.length} 批`);
    await ship(flow, { [a.items[0].id]: 6000 });
    expect((await order(flow)).shipments.map((s) => s.batchNo).join() === "1,2", "重新发货的批次号不对");
  });
  await check("没全部签收不能完成订单；全部签收后可以完成", async () => {
    const r = await boss.submit(`/orders/${flow}`, "完成订单");
    expect(r?.err?.includes("还没签收"), `没签收就完成了：${r?.err}`);
    await boss.submit(`/orders/${flow}`, (f) => f.text.trim() === "标记已签收");
    await boss.submit(`/orders/${flow}`, (f) => f.text.trim() === "标记已签收");
    await boss.submit(`/orders/${flow}`, "完成订单");
    expect((await order(flow)).status === "已完成", "签收后仍不能完成");
  });
  await check("跟进记录：系统自动记每一步，人工可以补充", async () => {
    await boss.submit(`/orders/${flow}`, (f) => !!f.querySelector("input[name=content]"), { content: "E2E：工厂已电话确认收货" });
    const o = await order(flow);
    const txt = o.followUps.map((f) => f.content).join("|");
    for (const k of ["登记接单", "完成制单", "确认单已发给客户", "客户已确认", "已下采购单", "第 1 批已发货", "订单完成", "E2E：工厂已电话确认收货"]) expect(txt.includes(k), `跟进记录缺少"${k}"`);
    return `共 ${o.followUps.length} 条`;
  });
  await check("复制为新订单：带出客户和明细", async () => {
    const p = await boss.get(`/orders/new?copy=${flow}`);
    expect(p.status === 200 && p.root.querySelector("h1")?.text === "复制为新订单", `复制页返回 ${p.status}：${p.url}`);
    expect(p.root.querySelectorAll("input").some(input => input.getAttribute("value") === "MC-208"), "复制页未预填原型号");
  });

  moduleStart("M07 变更、取消、补货、退换货");
  await check("变更订单：必须填原因", async () => {
    const id = await newOrder(I.sd, [{ ...m208, qty: 1000, price: 0.13 }]);
    await advance(id, "已下采购");
    const r = await boss.submit(`/orders/${id}`, "变更订单", { reason: "" });
    expect(r?.err?.includes("请填写变更原因") && (await order(id)).status === "已下采购", `${r?.err}`);
    const ok = await boss.submit(`/orders/${id}`, "变更订单", { reason: "客户改成 2000 米" });
    const o = await order(id);
    expect(ok?.url.endsWith("/edit") && o.status === "已制单" && o.confirmedAt == null && o.purchases[0].status === "已作废", `${o.status} / 采购单 ${o.purchases[0].status}`);
    expect(o.followUps.some((f) => f.content.includes("请通知供应商")), "没有提醒通知供应商");
    return "未到货的采购单自动作废，订单退回制单，需重新确认";
  });
  await check("变更后重新走：改数量 → 重发确认 → 重新下采购，生成新采购单", async () => {
    const o0 = await db.order.findFirstOrThrow({ where: { status: "已制单", followUps: { some: { content: { contains: "订单变更" } } } } });
    await boss.saveOrder(`/orders/${o0.id}/edit`, { customerId: I.sd, dueDate: dayOffset(10) }, [{ ...m208, qty: 2000, price: 0.13 }]);
    await advance(o0.id, "已下采购");
    const o = await order(o0.id);
    expect(o.purchases.length === 2 && o.purchases.filter((p) => p.status !== "已作废").length === 1 && o.purchases[1].items[0].qty === 2000, `采购单：${o.purchases.map((p) => p.status)}`);
  });
  await check("采购单已有到货：不能变更、不能取消（提示改用补货 / 退换货）", async () => {
    const id = await newOrder(I.sd, [{ ...m208, qty: 1000, price: 0.13 }]);
    await advance(id, "已下采购");
    const pi = (await order(id)).purchases[0].items[0];
    await arrive(id, { [pi.id]: 300 });
    const c = await boss.submit(`/orders/${id}`, "变更订单", { reason: "再改" });
    const x = await boss.submit(`/orders/${id}`, "取消订单", { reason: "不要了" });
    expect(c?.err?.includes("已有到货") && x?.err?.includes("已有到货") && (await order(id)).status === "已下采购", `变更：${c?.err}；取消：${x?.err}`);
  });
  await check("取消订单：必须填原因；未到货的采购单一起作废", async () => {
    const id = await newOrder(I.sd, [{ ...m208, qty: 1000, price: 0.13 }]);
    await advance(id, "已下采购");
    const r = await boss.submit(`/orders/${id}`, "取消订单", { reason: "" });
    expect(r?.err?.includes("请填写取消原因"), `${r?.err}`);
    await boss.submit(`/orders/${id}`, "取消订单", { reason: "客户取消" });
    const o = await order(id);
    expect(o.status === "已取消" && o.purchases[0].status === "已作废", `${o.status} / ${o.purchases[0].status}`);
    expect((await boss.get("/orders?tab=已取消&size=100")).text.includes(o.no), "已取消标签里没有");
  });
  await check("已经发过货的订单：页面没有变更和取消入口", async () => {
    const o = await db.order.findFirstOrThrow({ where: { status: "部分发货" } });
    const p = await boss.get(`/orders/${o.id}`);
    expect(!p.text.includes("变更 / 取消"), "发过货的订单还能变更 / 取消");
  });
  let parent = 0;
  await check("退货流程：登记 → 待退回 → 收货（超量被拦）→ 填退款 → 结束", async () => {
    parent = flow;
    const src = await order(parent);
    const r = await boss.saveOrder(`/orders/new?parent=${parent}&kind=退换货`, { customerId: I.sd, dueDate: dayOffset(3), kind: "退换货", parentId: parent, returnReason: "质量问题", returnHandling: "退货", returnResponsible: "供应商" }, [{ ...m208, qty: 500, price: 0.13 }]);
    const id = orderIdOf(r.url);
    let o = await order(id);
    expect(o.status === "待退回" && o.kind === "退换货" && o.parentId === src.id, `${o.status} ${o.kind}`);
    expect(!(await boss.get(`/orders/${id}`)).root.querySelectorAll("button").some((b) => b.text.includes("结束退换货")), "没收货就能结束");
    const over = await boss.submit(`/orders/${id}`, "登记收到退货", { [`ret_${o.items[0].id}`]: "600" });
    expect(over?.err?.includes("超过登记的退货数量"), `超量收货没被拦：${over?.err}`);
    await boss.submit(`/orders/${id}`, "登记收到退货", { [`ret_${o.items[0].id}`]: "500", disposition: "退回供应商" });
    const noAmt = await boss.submit(`/orders/${id}`, "结束退换货", { refundAmount: "" });
    expect(noAmt?.err?.includes("请填写退款"), `没填退款金额也结束了：${noAmt?.err}`);
    await boss.submit(`/orders/${id}`, "结束退换货", { refundAmount: "65", refundNote: "下月对账扣除" });
    o = await order(id);
    expect(o.status === "已完成" && Number(o.refundAmount) === 65 && o.returnDisposition === "退回供应商", `${o.status} ${o.refundAmount}`);
    expect((await boss.get(`/orders/${parent}`)).text.includes(o.no), "原订单页没有显示这张退货单");
  });
  await check("换货流程：收货后必须先生成换货发货单才能结束；换货单单价可以填 0", async () => {
    const r = await boss.saveOrder(`/orders/new?parent=${parent}&kind=退换货`, { customerId: I.sd, dueDate: dayOffset(3), kind: "退换货", parentId: parent, returnReason: "型号错（客户说错型号）", returnHandling: "换货", returnResponsible: "客户" }, [{ ...m208, qty: 200, price: 0.13 }]);
    const id = orderIdOf(r.url);
    const o = await order(id);
    await boss.submit(`/orders/${id}`, "登记收到退货", { [`ret_${o.items[0].id}`]: "200", disposition: "入我方仓库" });
    const early = await boss.submit(`/orders/${id}`, "结束退换货");
    expect(early?.err?.includes("先生成换货发货单"), `没有换货单也结束了：${early?.err}`);
    const child = await boss.saveOrder(`/orders/new?parent=${id}&kind=补货`, { customerId: I.sd, dueDate: dayOffset(5), kind: "补货", parentId: id }, [{ modelCode: "MC-209H", thickness: 0.1, width: 20, color: "黑", qty: 200, price: 0 }]);
    expect(orderIdOf(child.url) > 0, `单价 0 的换货单保存失败：${child.err}`);
    await boss.submit(`/orders/${id}`, "结束退换货", { refundNote: "已换成 MC-209H" });
    expect((await order(id)).status === "已完成", "有换货单后仍不能结束");
  });
  await check("补差价流程：不需要退货，应能直接登记金额结束", async () => {
    const r = await boss.saveOrder(`/orders/new?parent=${parent}&kind=退换货`, { customerId: I.sd, dueDate: dayOffset(3), kind: "退换货", parentId: parent, returnReason: "数量差异", returnHandling: "补差价", returnResponsible: "我方" }, [{ ...m208, qty: 100, price: 0.13 }]);
    const id = orderIdOf(r.url);
    const p = await boss.get(`/orders/${id}`);
    const canFinish = p.root.querySelectorAll("button").some((b) => b.text.includes("结束退换货"));
    expect(canFinish, "补差价的单子在'待退回'状态下没有'结束'入口，必须先假装登记一次收到退货才能结束（缺陷，见报告）");
  });
}
