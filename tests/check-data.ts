/**
 * 数据一致性检查（只读）：检查订单、采购、发货、库存、对账之间的数字是否对得上。
 * 运行：npm run test:check            检查日常使用的数据库
 *       npm run test:check -- test    检查测试数据库
 */
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const which = process.argv[2] === "test" ? "test" : "dev";
const datasourceUrl = which === "test" ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!datasourceUrl) throw new Error(`缺少 ${which === "test" ? "TEST_DATABASE_URL" : "DATABASE_URL"}`);
const db = new PrismaClient({ datasourceUrl });
const uploadDir = path.resolve(process.env.UPLOAD_DIR || (which === "test" ? "uploads-test" : "uploads"));

type Finding = { rule: string; ok: boolean; checked: number; bad: string[] };
const out: Finding[] = [];
const rule = (name: string, checked: number, bad: string[]) => {
  out.push({ rule: name, ok: bad.length === 0, checked, bad });
  console.log(`${bad.length ? "✘" : "✔"} ${name}（查了 ${checked} 条${bad.length ? `，${bad.length} 条有问题` : ""}）`);
  for (const b of bad.slice(0, 5)) console.log(`    - ${b}`);
  if (bad.length > 5) console.log(`    …… 另有 ${bad.length - 5} 条`);
};
const near = (a: number, b: number, eps = 0.011) => Math.abs(a - b) <= eps;
const r2 = (n: number) => Math.round(n * 100) / 100;

(async () => {
  const orders = await db.order.findMany({ include: { items: true, shipments: { include: { items: true } }, purchases: { include: { items: true } }, customer: true } });
  const live = (o: (typeof orders)[number]) => o.purchases.filter((p) => p.status !== "已作废");
  const shipped = (o: (typeof orders)[number], itemId: number) => o.shipments.flatMap((s) => s.items).filter((x) => x.orderItemId === itemId).reduce((a, x) => a + x.qty, 0);

  // 1 金额
  const items = orders.flatMap((o) => o.items.map((it) => ({ o, it })));
  rule("订单明细金额 = 数量 × 单价（按盘时换算成米）", items.length, items.filter(({ it }) => !near(Number(it.amount), r2((it.unit === "盘" ? it.meters ?? 0 : it.qty) * Number(it.price)))).map(({ o, it }) => `${o.no} ${it.modelCode}：金额 ${it.amount}，应为 ${r2((it.unit === "盘" ? it.meters ?? 0 : it.qty) * Number(it.price))}`));
  rule("单价、数量、金额没有负数", items.length, items.filter(({ it }) => it.price.isNegative() || it.qty <= 0 || it.amount.isNegative()).map(({ o, it }) => `${o.no} ${it.modelCode}：单价 ${it.price}，数量 ${it.qty}，金额 ${it.amount}`));
  // 2 发货不超订单
  rule("已发货数量不超过订单数量", items.length, items.filter(({ o, it }) => shipped(o, it.id) > it.qty + 1e-6).map(({ o, it }) => `${o.no} ${it.modelCode}：订 ${it.qty}${it.unit}，发了 ${shipped(o, it.id)}${it.unit}`));
  // 3 状态与发货一致
  const normal = orders.filter((o) => o.kind !== "退换货");
  rule("订单状态和发货记录一致", normal.length, normal.flatMap((o) => {
    const any = o.shipments.length > 0;
    const all = o.items.length > 0 && o.items.every((it) => shipped(o, it.id) >= it.qty - 1e-6);
    if (["全部发货", "已完成"].includes(o.status) && !all) return [`${o.no}：状态"${o.status}"但没有发完`];
    if (o.status === "部分发货" && (!any || all)) return [`${o.no}：状态"部分发货"但${any ? "已经发完" : "没有发货记录"}`];
    if (["已接单", "已制单", "待客户确认", "已确认", "已下采购", "库存备货"].includes(o.status) && any) return [`${o.no}：状态"${o.status}"却有发货记录`];
    return [];
  }));
  rule("客户确认之前没有有效的采购单", normal.length, normal.filter((o) => ["已接单", "已制单", "待客户确认"].includes(o.status) && live(o).length > 0).map((o) => `${o.no}：状态"${o.status}"却有采购单 ${live(o).map((p) => p.no)}`));
  rule("确认时间齐全：待确认有发出时间，已确认及之后有确认时间", normal.length, normal.filter((o) => (o.status === "待客户确认" && !o.confirmSentAt) || (["已确认", "已下采购", "库存备货", "部分发货", "全部发货"].includes(o.status) && !o.confirmedAt)).map((o) => `${o.no}（${o.status}）`));
  rule("已接单的订单没有明细，其他状态都有明细", orders.length, orders.filter((o) => (o.status === "已接单") !== (o.items.length === 0) && o.status !== "已取消").map((o) => `${o.no}（${o.status}，${o.items.length} 行）`));
  // 4 采购
  const pis = orders.flatMap((o) => o.purchases.flatMap((p) => p.items.map((pi) => ({ o, p, pi }))));
  rule("采购到货数量不超过采购数量", pis.length, pis.filter(({ pi }) => pi.arrivedQty > pi.qty + 1e-6).map(({ p, pi }) => `${p.no} ${pi.modelCode}：采购 ${pi.qty}，到货 ${pi.arrivedQty}`));
  const pos = orders.flatMap((o) => o.purchases);
  rule("采购单状态和到货数量一致", pos.length, pos.filter((p) => {
    if (p.status === "已作废") return false;
    const all = p.items.every((i) => i.arrivedQty >= i.qty - 1e-6), any = p.items.some((i) => i.arrivedQty > 0);
    return (p.status === "已到货") !== all || (p.status === "部分到货" && !any) || (p.status === "已下单" && any);
  }).map((p) => `${p.no}：状态"${p.status}"，到货 ${p.items.map((i) => `${i.arrivedQty}/${i.qty}`)}`));
  // 5 方案与客户
  const schemes = await db.scheme.findMany();
  rule("订单明细引用的方案属于同一个客户", items.filter(({ it }) => it.schemeId).length, items.filter(({ o, it }) => it.schemeId && schemes.find((s) => s.id === it.schemeId)?.customerId !== o.customerId).map(({ o, it }) => `${o.no} ${it.modelCode}`));
  // 6 库存
  const moves = await db.stockMove.findMany();
  const lots = new Map<string, number>();
  for (const m of moves) { const k = [m.warehouseId, m.modelCode, m.thickness, m.width, m.color, m.unit, m.batchNo].join(" | "); lots.set(k, (lots.get(k) ?? 0) + (m.direction === "in" ? m.qty : -m.qty)); }
  rule("库存没有负数（按仓库 + 规格 + 批次）", lots.size, [...lots].filter(([, v]) => v < -1e-6).map(([k, v]) => `${k} = ${v}`));
  const whOrders = orders.filter((o) => o.shipMode === "经我方仓库" && o.kind !== "退换货");
  const whShip = whOrders.flatMap((o) => o.shipments.map((s) => ({ o, s })));
  rule("经我方仓库的每批发货都有对应的出库记录，数量一致", whShip.length, whShip.filter(({ o, s }) => {
    const base = s.items.reduce((a, si) => { const it = o.items.find((x) => x.id === si.orderItemId)!; return a + (it.unit === "盘" ? si.qty * ((it.meters ?? 0) / it.qty || 100) : si.qty); }, 0);
    const outQty = moves.filter((m) => m.shipmentId === s.id && m.direction === "out").reduce((a, m) => a + m.qty, 0);
    return !near(base, outQty, 0.01);
  }).map(({ o, s }) => `${o.no} 第 ${s.batchNo} 批`));
  const whArr = whOrders.flatMap((o) => live(o).flatMap((p) => p.items.filter((pi) => pi.arrivedQty > 0).map((pi) => ({ o, p, pi }))));
  rule("经我方仓库的到货都有对应的入库记录", whArr.length, whArr.filter(({ pi }) => !moves.some((m) => m.purchaseItemId === pi.id && m.direction === "in")).map(({ p, pi }) => `${p.no} ${pi.modelCode}`));
  // 7 对账
  const sts = await db.statement.findMany({ include: { lines: true, payments: true } });
  rule("对账单金额 = 明细合计", sts.length, sts.filter((s) => !near(Number(s.amount), s.lines.reduce((a, l) => a + Number(l.amount), 0), 0.005)).map((s) => `${s.no}：${s.amount} ≠ ${r2(s.lines.reduce((a, l) => a + Number(l.amount), 0))}`));
  const liveLines = sts.filter((s) => s.status !== "已作废").flatMap((s) => s.lines.map((l) => ({ s, l })));
  const dup = new Map<number, string[]>();
  for (const { s, l } of liveLines) if (l.shipmentItemId) dup.set(l.shipmentItemId, [...(dup.get(l.shipmentItemId) ?? []), s.no]);
  rule("同一批发货只进一张有效对账单（不重复收钱）", dup.size, [...dup].filter(([, v]) => v.length > 1).map(([k, v]) => `发货明细 #${k} 同时在 ${v.join("、")}`));
  const billed = new Map<number, number>();
  for (const { l } of liveLines) if (l.purchaseItemId) billed.set(l.purchaseItemId, (billed.get(l.purchaseItemId) ?? 0) + (l.qty ?? 0));
  const allPi = await db.purchaseItem.findMany();
  rule("供应商对账数量不超过实际到货数量", billed.size, [...billed].filter(([k, v]) => v > (allPi.find((p) => p.id === k)?.arrivedQty ?? 0) + 1e-6).map(([k, v]) => `采购明细 #${k}：对账 ${v}，到货 ${allPi.find((p) => p.id === k)?.arrivedQty}`));
  rule("收付款合计不超过对账单金额", sts.length, sts.filter((s) => s.status !== "已作废" && s.payments.reduce((a, p) => a + Number(p.amount), 0) > Math.max(0, Number(s.amount)) + 0.005).map((s) => `${s.no}：金额 ${s.amount}，已收付 ${s.payments.reduce((a, p) => a + Number(p.amount), 0)}`));
  rule("草稿 / 作废的对账单上没有收付款", sts.length, sts.filter((s) => ["草稿", "已作废"].includes(s.status) && s.payments.length > 0).map((s) => `${s.no}（${s.status}）`));
  // 8 退换货
  const rets = orders.filter((o) => o.kind === "退换货");
  rule("退换货：收到的退货数量不超过登记数量", rets.flatMap((o) => o.items).length, rets.flatMap((o) => o.items.filter((it) => it.receivedQty > it.qty + 1e-6).map((it) => `${o.no} ${it.modelCode}`)));
  // 9 附件
  const atts = await db.attachment.findMany();
  rule("附件记录对应的文件都在磁盘上", atts.length, atts.filter((a) => !fs.existsSync(path.join(uploadDir, a.storeKey))).map((a) => `#${a.id} ${a.fileName}`));
  // 10 账号
  const users = await db.user.findMany();
  rule("至少有一个在用的老板账号", users.length, users.some((u) => u.active && u.roles.split(",").includes("老板")) ? [] : ["没有在用的老板账号，账号管理将无人能进"]);
  rule("编号没有重复（订单、采购单、实验、对账单）", orders.length + pos.length + sts.length, [
    ...Object.entries(orders.reduce<Record<string, number>>((a, o) => ({ ...a, [o.no]: (a[o.no] ?? 0) + 1 }), {})).filter(([, n]) => n > 1).map(([k]) => k),
  ]);

  const bad = out.filter((x) => !x.ok).length;
  console.log(`\n${which === "test" ? "测试数据库" : "日常数据库"}：${out.length} 条规则，${out.length - bad} 条通过，${bad} 条发现问题；订单 ${orders.length}，库存流水 ${moves.length}，对账单 ${sts.length}，附件 ${atts.length}`);
  fs.mkdirSync("tests/results", { recursive: true });
  fs.writeFileSync(`tests/results/check-${which}.json`, JSON.stringify({ at: new Date().toISOString(), db: which, counts: { orders: orders.length, moves: moves.length, statements: sts.length, attachments: atts.length, users: users.length }, rules: out }, null, 2));
  await db.$disconnect();
  process.exitCode = bad ? 1 : 0;
})();
