import * as XLSX from "xlsx";
import type { HTMLElement } from "node-html-parser";
import { check, expect, moduleStart } from "../client";
import { boss, li, db, ids, order, dayOffset } from "./ctx";
import { newOrder, advance, arrive, ship } from "./c-orders";

type SkuQ = { modelCode: string; thickness?: number | null; width?: number | null; color?: string | null };
/** 从数据库流水算库存（核对页面用） */
async function stock(q: SkuQ, batchNo?: string, warehouseId?: number) {
  const moves = await db.stockMove.findMany({ where: { modelCode: q.modelCode, ...(q.thickness !== undefined ? { thickness: q.thickness } : {}), ...(q.width !== undefined ? { width: q.width } : {}), ...(q.color !== undefined ? { color: q.color } : {}), ...(batchNo ? { batchNo } : {}), ...(warehouseId ? { warehouseId } : {}) } });
  return Math.round(moves.reduce((a, m) => a + (m.direction === "in" ? m.qty : -m.qty), 0) * 1000) / 1000;
}
const lotOption = (root: HTMLElement, text: string) => root.querySelectorAll("select[name=lot] option").find((o) => o.text.includes(text))?.getAttribute("value");

export async function runInventory() {
  const I = await ids();
  const sku305 = { modelCode: "MC-305", thickness: 0.3, width: 15, color: "黑" };
  const m305 = { ...sku305, seriesId: I.s301 };
  const main = await db.warehouse.findFirstOrThrow({ where: { isDefault: true } });

  moduleStart("M08 库存");
  await check("库存现量页的数量 = 出入库流水汇总（MC-305）", async () => {
    const want = await stock(sku305);
    const p = await boss.get("/inventory?q=MC-305");
    const row = p.root.querySelectorAll("tbody tr").find((r) => r.text.includes("MC-305 0.3×15mm 黑"));
    const got = Number(row?.querySelectorAll("td")[2].text.replace(/[^\d.]/g, ""));
    expect(got === want, `页面 ${got}，流水汇总 ${want}`);
    return `${want} 米`;
  });
  await check("按批次明细：显示批次、库龄、保质期；过期批次标'已过期'", async () => {
    const p = await boss.get("/inventory?view=lot&q=MC-208");
    expect(p.text.includes("QC2608-D") && p.text.includes("已过期"), "过期批次没有标出来");
    const p2 = await boss.get("/inventory?view=lot&q=QC2610-B");
    expect(/剩 \d+ 天/.test(p2.text), "临期批次没有显示剩余天数");
  });
  await check("业务员看库存：没有成本均价和库存金额", async () => {
    const mine = await li.get("/inventory");
    const b = await boss.get("/inventory");
    expect(b.text.includes("库存金额") && !mine.text.includes("库存金额") && !mine.text.includes("成本均价"), "业务员能看到库存成本");
  });
  await check("手工入库：按盘录入自动换算成米，带批次、保质期、成本", async () => {
    const r = await boss.submit("/inventory/in", "确认入库", { type: "其他入库", modelCode: "e2e-inv", thickness: "0.2", width: "16", color: "灰", qty: "30", qtyUnit: "盘", perRoll: "100", unit: "米", batchNo: "E2E-LOT-1", expiryDate: dayOffset(10), unitCost: "0.5" });
    expect(r?.msg?.includes("E2E-INV 3000米"), `${r?.msg ?? r?.err}`);
    const m = await db.stockMove.findFirstOrThrow({ where: { batchNo: "E2E-LOT-1" } });
    expect(m.modelCode === "E2E-INV" && m.qty === 3000 && m.unit === "米" && Number(m.unitCost) === 0.5 && m.direction === "in", JSON.stringify(m));
    return "30 盘 → 3000 米，型号自动转大写";
  });
  await check("入库必填：没有型号或数量不能入库", async () => {
    const n = await db.stockMove.count();
    const r = await boss.submit("/inventory/in", "确认入库", { modelCode: "", qty: "100" });
    const r2 = await boss.submit("/inventory/in", "确认入库", { modelCode: "X", qty: "-5" });
    expect((await db.stockMove.count()) === n && !!r?.err && !!r2?.err, "缺字段 / 负数也入库了");
  });
  await check("手工出库：超过批次数量被拦；正常出库后库存减少", async () => {
    const page = await boss.get("/inventory/out");
    const lot = lotOption(page.root, "E2E-LOT-1")!;
    expect(!!lot, "出库页找不到刚入库的批次");
    const over = await boss.submit("/inventory/out", "确认出库", { lot, type: "报废", qty: "99999" });
    expect(over?.err?.includes("不够出"), `超量出库没被拦：${over?.err}`);
    const ok = await boss.submit("/inventory/out", "确认出库", { lot, type: "样品领用", qty: "50", note: "给客户打样" });
    expect(ok?.msg?.includes("已出库") && (await stock({ modelCode: "E2E-INV" })) === 2950, `${ok?.msg ?? ok?.err}`);
  });
  await check("仓库调拨：一出一入，总库存不变，批次和成本跟着走", async () => {
    await boss.submit("/inventory/warehouses", "新增仓库", { name: "E2E 分仓" });
    const w2 = await db.warehouse.findFirstOrThrow({ where: { name: "E2E 分仓" } });
    const page = await boss.get("/inventory/out?tab=transfer");
    const lot = lotOption(page.root, "E2E-LOT-1")!;
    const same = await boss.submit("/inventory/out?tab=transfer", "确认调拨", { lot, qty: "100", toWarehouseId: String(main.id) });
    expect(same?.err?.includes("同一个仓库"), `调到同一个仓库没被拦：${same?.err}`);
    const r = await boss.submit("/inventory/out?tab=transfer", "确认调拨", { lot, qty: "500", toWarehouseId: String(w2.id) });
    expect(r?.msg?.includes("已调拨"), `${r?.err}`);
    expect((await stock({ modelCode: "E2E-INV" })) === 2950 && (await stock({ modelCode: "E2E-INV" }, undefined, w2.id)) === 500 && (await stock({ modelCode: "E2E-INV" }, undefined, main.id)) === 2450, "调拨后数量不对");
    const inMove = await db.stockMove.findFirstOrThrow({ where: { type: "调拨入", modelCode: "E2E-INV" } });
    expect(inMove.batchNo === "E2E-LOT-1" && Number(inMove.unitCost) === 0.5, "调入批次 / 成本没跟过去");
  });
  await check("盘点：按实盘数自动生成盘亏 / 盘盈", async () => {
    const page = await boss.get(`/inventory/count?wh=${main.id}`);
    const rows = page.root.querySelectorAll("tbody tr");
    const idx = rows.findIndex((r) => r.text.includes("E2E-LOT-1"));
    const r = await boss.submit(`/inventory/count?wh=${main.id}`, "提交盘点", { [`actual_${idx}`]: "2400" });
    expect(r?.msg?.includes("调整 1 个批次"), `${r?.msg ?? r?.err}`);
    const adj = await db.stockMove.findFirstOrThrow({ where: { type: "盘亏", modelCode: "E2E-INV" } });
    expect(adj.qty === 50 && (await stock({ modelCode: "E2E-INV" }, undefined, main.id)) === 2400, `盘亏 ${adj.qty}`);
    const again = await boss.submit(`/inventory/count?wh=${main.id}`, "提交盘点", {});
    expect(again?.msg?.includes("账实一致"), "没填实盘数也生成了调整");
  });
  await check("撤销手工单据：会造成负库存的不让撤；没被用过的可以撤", async () => {
    const inV = (await db.stockMove.findFirstOrThrow({ where: { batchNo: "E2E-LOT-1", type: "其他入库" } })).voucherNo;
    const r = await boss.submit(`/inventory/moves?q=${inV}`, "撤销");
    expect(r?.err?.includes("负数"), `撤销已被消耗的入库单没被拦：${r?.err ?? r?.msg}`);
    await boss.submit("/inventory/in", "确认入库", { type: "其他入库", modelCode: "E2E-TMP", qty: "10", unit: "米", qtyUnit: "米", batchNo: "E2E-TMP-LOT" });
    const v = (await db.stockMove.findFirstOrThrow({ where: { batchNo: "E2E-TMP-LOT" } })).voucherNo;
    const ok = await boss.submit(`/inventory/moves?q=${v}`, "撤销");
    expect(ok?.msg?.includes("已撤销") && (await db.stockMove.count({ where: { voucherNo: v } })) === 0, `${ok?.err}`);
  });
  await check("安全库存：低于设定值标'不足'，并进入提醒", async () => {
    await boss.submit("/inventory?q=E2E-INV", (f) => !!f.querySelector("input[name=minQty]"), { minQty: "5000" });
    const p = await boss.get("/inventory?q=E2E-INV");
    expect(p.text.includes("不足"), "没有标出库存不足");
    const rem = await boss.get("/reminders?all=1");
    expect(rem.text.includes("E2E-INV") && rem.text.includes("低于安全库存 5000"), "提醒中心没有库存不足");
  });

  moduleStart("M09 库存与订单联动");
  await check("八千米订单：按计划分批到仓、跨供方批次出库、签收和双向追溯", async () => {
    const id = await newOrder(I.sd, [{ ...m305, color: "藏蓝", qty: 8000, price: 0.58 }], { shipMode: "经我方仓库" });
    const url = `/orders/${id}`;
    await advance(id, "已下采购");
    const o = await order(id);
    const [item] = o.items;
    const [pi] = o.purchases[0].items;
    for (const [i, qty] of [4800, 3200].entries()) {
      const result = await boss.submit(url, "新增交付计划", { dueDate: dayOffset(i + 1), [`planQty_${item.id}`]: String(qty) });
      expect(result?.status === 200 && !result.err, result?.err ?? "交付计划未保存");
    }
    const plans = await db.deliveryPlan.findMany({ where: { orderId: id }, orderBy: { id: "asc" } });
    expect(plans.length === 2, "缺少计划");
    const excess = await boss.submit(url, "新增交付计划", { dueDate: dayOffset(3), [`planQty_${item.id}`]: "1" });
    expect(excess?.err?.includes("超过订单数量"), "超量计划未拦截");
    for (const [i, qty] of [5000, 3000].entries()) {
      const lot = `SL-261203-${i + 1}`;
      const ar = await boss.submit(url, "登记到仓", { [`arr_${pi.id}`]: String(qty), [`supplierLot_${pi.id}`]: lot });
      expect(ar?.status === 200 && !ar.err, ar?.err ?? "到货失败");
      const receipt = await db.purchaseReceipt.findFirstOrThrow({ where: { purchaseItemId: pi.id, supplierLot: lot } });
      expect(receipt.inspectionStatus === "待检", "入库未隔离");
      if (i === 0) {
        const blocked = await ship(id, { [item.id]: 4800 }, { planId: String(plans[i].id) });
        expect(blocked?.err?.includes("待检或不合格"), blocked?.err ?? "待检批次可以发货");
        await boss.submit(url, "不合格隔离", { inspectionStatus: "不合格", inspectionNote: "抽检发现边缘起皱，隔离待复检" });
        const failed = await db.purchaseReceipt.findUniqueOrThrow({ where: { id: receipt.id } });
        expect(failed.inspectionStatus === "不合格" && failed.inspectorId, "未保存不合格检验记录");
        const rejected = await ship(id, { [item.id]: 4800 }, { planId: String(plans[i].id) });
        expect(rejected?.err?.includes("待检或不合格"), rejected?.err ?? "不合格批次可以发货");
      }
      const reviewed = await boss.submit(url, "合格放行", { inspectionStatus: "合格", inspectionNote: "新样复检，三盘外观及剥离检查合格，见 IQC-1203" });
      expect(!reviewed?.err && (await db.purchaseReceipt.findUniqueOrThrow({ where: { id: receipt.id } })).inspectionStatus === "合格", reviewed?.err ?? "未放行");
      const sh = await ship(id, { [item.id]: i === 0 ? 4800 : 3200 }, { planId: String(plans[i].id), carrier: "德邦物流", trackingNo: `SIM-SL-${i + 1}` });
      expect(sh?.status === 200 && !sh.err, sh?.err ?? "发货失败");
      const sign = await boss.submit(url, f => f.text.trim() === "标记已签收", { signedBy: "来料仓李主管" });
      expect(sign?.status === 200 && !sign.err, sign?.err ?? "签收失败");
    }
    await boss.submit(url, "完成订单");
    const after = await order(id);
    const moves = await db.stockMove.findMany({ where: { orderId: id }, orderBy: { id: "asc" } });
    const outbound = moves.filter(m => m.direction === "out");
    expect(after.status === "已完成" && after.shipments.every(s => s.signedAt && s.signedBy === "来料仓李主管"), "完成状态或签收人不符");
    expect(outbound.map(m => `${m.supplierLot}:${m.qty}`).join() === "SL-261203-1:4800,SL-261203-1:200,SL-261203-2:3000", "跨批出库来源不符");
    expect((await boss.get("/orders?tab=全部&q=SL-261203-2")).text.includes(o.no), "无法按供方批号反查订单");
    expect((await boss.get(url)).text.includes("分批交付计划"), "订单页缺少计划与实绩");
    return `${o.no} · 采购 8,000 米，实发 8,000 米，两批签收`;
  });
  await check("供应商直发：登记供方批号，发货不能超过该批数量", async () => {
    const id = await newOrder(I.sd, [{ ...m305, color: "黑", qty: 500, price: 0.62 }]);
    const url = `/orders/${id}`;
    await advance(id, "已下采购");
    const o = await order(id);
    const [pi] = o.purchases[0].items;
    const sku = o.items[0].id;
    const lot = "SL-DIRECT-261203";
    const posted = await boss.submit(url, "登记供应商发货", { [`arr_${pi.id}`]: "300", [`supplierLot_${pi.id}`]: lot });
    expect(posted?.status === 200 && !posted.err, posted?.err ?? "供应商发货未登记");
    const missing = await ship(id, { [sku]: 300 });
    expect(missing?.err?.includes("请选择") || missing?.err?.includes("请选本批"), "未填写供方批号仍可直发");
    const tooMuch = await ship(id, { [sku]: 301 }, { [`directLot_${sku}`]: lot });
    expect(tooMuch?.err?.includes("登记数量不足"), "批号发货超量未拦截");
    const sent = await ship(id, { [sku]: 300 }, { [`directLot_${sku}`]: lot });
    expect(sent?.status === 200 && !sent.err, sent?.err ?? "直发失败");
    const shipment = (await order(id)).shipments[0];
    expect(shipment.items[0].supplierLot === lot && await db.stockMove.count({ where: { orderId: id } }) === 0, "直发批号或库存记录不符");
  });
  let wo = 0;
  await check("经我方仓库：采购到仓自动入库，独立库存批次，成本 = 进价", async () => {
    wo = await newOrder(I.sd, [{ modelCode: "E2E-WH", seriesId: I.s481, thickness: 0.15, width: 18, color: "白", qty: 40, unit: "盘", price: 0.8 }], { shipMode: "经我方仓库" });
    await advance(wo, "已下采购");
    const o = await order(wo);
    const pi = o.purchases[0].items[0];
    await arrive(wo, { [pi.id]: 25 });
    const m = await db.stockMove.findFirstOrThrow({ where: { purchaseItemId: pi.id } });
    expect(m.type === "采购入库" && m.qty === 2500 && m.batchNo.startsWith(m.voucherNo) && m.receiptId != null && m.unitCost?.eq(pi.unitCost!) && m.orderNo === o.no, JSON.stringify({ t: m.type, q: m.qty, b: m.batchNo, c: m.unitCost }));
    expect((await boss.get(`/orders/${wo}`)).text.includes("已自动入库"), "订单跟进里没有入库记录");
    const reviewed = await boss.submit(`/orders/${wo}`, "合格放行", { inspectionStatus: "合格", inspectionNote: "25 盘收货抽检合格" });
    expect(reviewed?.status === 200 && !reviewed.err, reviewed?.err ?? "无法放行");
    return "到仓 25 盘 → 入库 2500 米并放行";
  });
  await check("经我方仓库：只能发仓库里有的数量", async () => {
    const it = (await order(wo)).items[0];
    const over = await ship(wo, { [it.id]: 30 });
    expect(over?.err?.includes("库存只有") && (await order(wo)).shipments.length === 0, `仓里只有 25 盘却发了 30 盘：${over?.err}`);
    await ship(wo, { [it.id]: 20 });
    expect((await stock({ modelCode: "E2E-WH" })) === 500 && (await order(wo)).status === "部分发货", `发 20 盘后库存 ${await stock({ modelCode: "E2E-WH" })}`);
    const out = await db.stockMove.findFirstOrThrow({ where: { type: "销售出库", modelCode: "E2E-WH" } });
    expect(out.shipmentId != null && out.orderId === wo, "出库流水没有关联发货批次和订单");
  });
  await check("删除发货批次：出库记录一起删除，库存加回", async () => {
    await boss.submit(`/orders/${wo}`, (f) => f.text.trim() === "删除这批");
    expect((await stock({ modelCode: "E2E-WH" })) === 2500 && (await db.stockMove.count({ where: { type: "销售出库", modelCode: "E2E-WH" } })) === 0, "删除发货后库存没恢复");
    expect((await order(wo)).status === "已下采购", "状态没有回退");
  });
  await check("改采购进价：已入库批次的成本同步更新", async () => {
    const pi = (await order(wo)).purchases[0].items[0];
    await boss.submit(`/purchases/${pi.purchaseId}`, "保存", { [`cost_${pi.id}`]: "0.66" });
    expect((await db.stockMove.findFirstOrThrow({ where: { purchaseItemId: pi.id } })).unitCost?.eq(0.66), "库存成本没跟着改");
  });
  await check("订单自动产生的出入库单据，不能在库存里直接撤销", async () => {
    const m = await db.stockMove.findFirstOrThrow({ where: { modelCode: "E2E-WH", type: "采购入库" } });
    const p = await boss.get(`/inventory/moves?q=${m.voucherNo}`);
    expect(!p.root.querySelectorAll("button").some((b) => b.text.trim() === "撤销"), "订单产生的单据出现了撤销按钮");
  });
  let so = 0;
  await check("用库存备货：库存够 → 不下采购单，改从仓库发；库存不够 → 提示下采购", async () => {
    so = await newOrder(I.hj, [{ ...m305, qty: 25, unit: "盘", price: 0.53 }]);
    await advance(so, "已确认");
    const page = await boss.get(`/orders/${so}`);
    expect(page.text.includes("需 2,500米") && page.root.querySelectorAll("button").some((b) => b.text.trim() === "用库存备货"), "没有显示库存和'用库存备货'");
    await boss.submit(`/orders/${so}`, "用库存备货");
    const o = await order(so);
    expect(o.status === "库存备货" && o.shipMode === "经我方仓库" && o.purchases.length === 0, `${o.status} ${o.shipMode}`);
    const big = await newOrder(I.hj, [{ ...m305, qty: 900, unit: "盘", price: 0.53 }]);
    await advance(big, "已确认");
    expect(!(await boss.get(`/orders/${big}`)).root.querySelectorAll("button").some((b) => b.text.trim() === "用库存备货"), "库存不够还显示'用库存备货'");
  });
  await check("先进先出：先出快到期的批次，再出晚到期的", async () => {
    const before = { B: await stock(sku305, "QC2610-B"), A: await stock(sku305, "QC2609-A") };
    const it = (await order(so)).items[0];
    await ship(so, { [it.id]: 25 });
    const outs = await db.stockMove.findMany({ where: { orderId: so, type: "销售出库" }, orderBy: { id: "asc" } });
    const byBatch = Object.fromEntries(outs.map((m) => [m.batchNo, m.qty]));
    expect(before.B === 2000 && byBatch["QC2610-B"] === 2000 && byBatch["QC2609-A"] === 500 && outs.length === 2, `出库批次：${JSON.stringify(byBatch)}（期初 B=${before.B}，A=${before.A}）`);
    expect((await order(so)).status === "全部发货", "发完后状态不对");
    return "20 天后到期的 QC2610-B 先出 2000，再从 QC2609-A 出 500";
  });
  await check("库存不允许出现负数（全库检查）", async () => {
    const moves = await db.stockMove.findMany();
    const m = new Map<string, number>();
    for (const x of moves) { const k = [x.warehouseId, x.modelCode, x.thickness, x.width, x.color, x.unit, x.batchNo].join("|"); m.set(k, (m.get(k) ?? 0) + (x.direction === "in" ? x.qty : -x.qty)); }
    const neg = [...m].filter(([, v]) => v < -1e-6);
    expect(neg.length === 0, `负库存批次：${neg.map(([k, v]) => `${k}=${v}`).join("；")}`);
    return `${m.size} 个批次均 ≥ 0`;
  });
  await check("库存备货会预留数量，另一张订单不能重复占用", async () => {
    await boss.submit("/inventory/in", "确认入库", { type: "其他入库", modelCode: "E2E-RES", thickness: "0.2", width: "20", color: "黑", qty: "1000", qtyUnit: "米", unit: "米", batchNo: "E2E-RES-1" });
    const item = { modelCode: "E2E-RES", thickness: 0.2, width: 20, color: "黑", qty: 800, price: 1 };
    const a = await newOrder(I.sd, [item], { shipMode: "经我方仓库" });
    const b = await newOrder(I.sd, [item], { shipMode: "经我方仓库" });
    for (const id of [a, b]) { await boss.submit(`/orders/${id}`, "已发给客户"); await boss.submit(`/orders/${id}`, "客户已确认"); }
    const ra = await boss.submit(`/orders/${a}`, "用库存备货");
    const rb = await boss.submit(`/orders/${b}`, "用库存备货");
    const bothReserved = (await order(a)).status === "库存备货" && (await order(b)).status === "库存备货";
    void ra; void rb;
    expect(!bothReserved, "库存只有 1000 米，两张各要 800 米的订单不能同时备货成功");
  });
  await check("已过期的批次不应该被自动发给客户", async () => {
    const sku = { modelCode: "MC-208", thickness: 0.1, width: 20, color: "透明" };
    const id = await newOrder(I.sd, [{ ...sku, seriesId: I.s208, qty: 1000, price: 0.13 }], { shipMode: "经我方仓库" });
    await boss.submit(`/orders/${id}`, "已发给客户"); await boss.submit(`/orders/${id}`, "客户已确认");
    await boss.submit(`/orders/${id}`, "用库存备货");
    const it = (await order(id)).items[0];
    const r = await ship(id, { [it.id]: 1000 });
    const out = await db.stockMove.findFirst({ where: { orderId: id, type: "销售出库" } });
    expect(!out || out.batchNo !== "QC2608-D", `系统把已过期 5 天的批次 QC2608-D 发给了客户，没有任何提醒或拦截（${r?.err ?? "发货成功"}）——过期批次应排除或需要确认（缺陷，见报告）`);
  });
  await check("出入库流水导出 Excel：行数和数据库一致", async () => {
    const d = await boss.download("/api/export/stock-moves?q=E2E-INV");
    const rows = XLSX.utils.sheet_to_json(XLSX.read(d.buf).Sheets["出入库流水"]);
    const n = await db.stockMove.count({ where: { modelCode: "E2E-INV" } });
    expect(d.status === 200 && rows.length === n, `导出 ${rows.length} 行，数据库 ${n} 行`);
    return `${n} 行`;
  });
}
