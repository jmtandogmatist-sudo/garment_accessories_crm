/**
 * 大数据量测试：往测试数据库里灌入模拟订单，再测各主要页面的打开时间。
 * 运行（测试服务器需先启动）：npm run test:perf
 * 只碰 test.db，不碰日常数据库。
 */
import fs from "fs";
import { PrismaClient } from "@prisma/client";
import { Session } from "./client";

const db = new PrismaClient();
const DAY = 86400000;
let seq = 0;

async function grow(target: number) {
  const have = await db.order.count({ where: { note: "PERF" } });
  const [customers, suppliers, users, wh] = await Promise.all([db.customer.findMany(), db.supplier.findMany(), db.user.findMany(), db.warehouse.findFirstOrThrow()]);
  const now = Date.now();
  for (let n = have; n < target; n += 300) {
    const batch = Math.min(300, target - n);
    await db.$transaction(async (tx) => {
      for (let i = 0; i < batch; i++) {
        const k = ++seq + have;
        const r = (k * 7919) % 100; // 伪随机但可重复
        const open = r < 8, cancelled = r >= 8 && r < 12;
        const status = cancelled ? "已取消" : open ? ["已制单", "待客户确认", "已确认", "已下采购", "部分发货"][k % 5] : "已完成";
        const received = new Date(now - ((k * 37) % 365) * DAY - (open ? 0 : 20 * DAY));
        const due = open ? new Date(now + (5 + (k % 20)) * DAY) : new Date(received.getTime() + 10 * DAY);
        const viaWh = k % 5 === 0;
        const qty = 500 + (k % 10) * 100, price = 0.3 + (k % 7) * 0.05;
        const o = await tx.order.create({
          data: {
            no: `PF-${String(k).padStart(6, "0")}`, note: "PERF", customerId: customers[k % customers.length].id, salesId: users[k % users.length].id, followerId: users[(k + 1) % users.length].id,
            receivedAt: received, madeAt: received, dueDate: due, status, shipMode: viaWh ? "经我方仓库" : "供应商直发", styleNo: `ST${k % 500}`, poNo: `PO${k}`,
            confirmSentAt: status === "已制单" ? null : received, confirmedAt: ["已制单", "待客户确认", "已取消"].includes(status) ? null : received, createdAt: received,
            items: { create: [0, 1].map((j) => ({ modelCode: `MC-${300 + ((k + j) % 20)}`, thickness: 0.1, width: 20 + j * 2, color: "透明", qty, unit: "米", price, amount: Math.round(qty * price * 100) / 100, listPrice: price * 0.7, sort: j })) },
            followUps: { create: [1, 2, 3, 4].map((j) => ({ content: `系统记录 ${j}`, isSystem: true, createdAt: received })) },
          },
          include: { items: true },
        });
        const hasPo = ["已下采购", "部分发货", "已完成"].includes(status);
        if (hasPo) {
          const done = status === "已完成";
          await tx.purchaseOrder.create({
            data: { no: `PFP-${String(k).padStart(6, "0")}`, orderId: o.id, supplierId: suppliers[k % suppliers.length].id, status: done ? "已到货" : "已下单", createdAt: received,
              items: { create: o.items.map((it) => ({ orderItemId: it.id, modelCode: it.modelCode, spec: "0.1×20mm 透明", qty: it.qty, unit: "米", unitCost: price * 0.7, arrivedQty: done ? it.qty : 0 })) } },
          });
        }
        if (status === "已完成" || status === "部分发货") {
          const part = status === "部分发货";
          const s = await tx.shipment.create({ data: { orderId: o.id, batchNo: 1, shipDate: new Date(received.getTime() + 7 * DAY), signed: !part, carrier: "顺丰", trackingNo: `SF${k}`, items: { create: o.items.map((it) => ({ orderItemId: it.id, qty: part ? it.qty / 2 : it.qty })) } } });
          if (viaWh && !part) for (const it of o.items) {
            const base = { date: received, warehouseId: wh.id, modelCode: it.modelCode, thickness: 0.1, width: it.width, color: "透明", unit: "米", qty: it.qty, batchNo: `PFP-${k}`, orderId: o.id, orderNo: o.no };
            await tx.stockMove.createMany({ data: [{ ...base, voucherNo: `PFI-${k}`, type: "采购入库", direction: "in", unitCost: price * 0.7 }, { ...base, voucherNo: `PFO-${k}`, type: "销售出库", direction: "out", shipmentId: s.id }] });
          }
        }
      }
    }, { timeout: 120000 });
    process.stdout.write(`\r  已生成 ${Math.min(n + 300, target)} / ${target}`);
  }
  console.log();
}

const PAGES: [string, string][] = [
  ["今日看板", "/"], ["订单列表（进行中）", "/orders"], ["订单列表（全部）", "/orders?tab=全部"], ["订单列表（已完成）第 5 页", "/orders?tab=已完成&page=5"], ["订单搜索（按款号）", "/orders?tab=全部&q=ST123"],
  ["订单详情", "/orders/__ID__"], ["提醒中心", "/reminders"], ["库存总览", "/inventory"], ["出入库流水", "/inventory/moves"], ["对账结算", "/finance"],
  ["新建客户对账单（选发货）", "/finance/statements/new?party=customer"], ["客户列表", "/customers"], ["产品与价格", "/products"], ["新建订单", "/orders/new"],
];

async function measure(label: string) {
  const s = new Session("perf");
  await s.login("13800000001", "123456");
  const o = await db.order.findFirstOrThrow({ where: { status: "已完成" }, orderBy: { id: "desc" } });
  const counts = { orders: await db.order.count(), items: await db.orderItem.count(), moves: await db.stockMove.count(), followUps: await db.followUp.count() };
  const rows: { name: string; ms: number; kb: number; status: number }[] = [];
  for (const [name, url0] of PAGES) {
    const url = encodeURI(url0.replace("__ID__", String(o.id)));
    await s.get(url); // 预热（开发模式首次要编译）
    const t: number[] = []; let kb = 0, status = 0;
    for (let i = 0; i < 3; i++) { const p = await s.get(url); t.push(p.ms); kb = Math.round(p.html.length / 1024); status = p.status; }
    t.sort((a, b) => a - b);
    rows.push({ name, ms: Math.round(t[1]), kb, status });
    console.log(`  ${name.padEnd(22, "　")} ${String(Math.round(t[1])).padStart(6)} ms  ${String(kb).padStart(6)} KB  ${status}`);
  }
  const t0 = Date.now(); const x = await s.download("/api/export/orders?tab=全部"); const exportMs = Date.now() - t0;
  console.log(`  导出全部订单 Excel：${exportMs} ms，${Math.round(x.size / 1024)} KB`);
  return { label, counts, rows, exportMs, exportKb: Math.round(x.size / 1024) };
}

(async () => {
  const out = [];
  for (const target of [0, 3600, 10800]) {
    if (target) { console.log(`\n灌入模拟订单到 ${target} 单……`); await grow(target); }
    const label = target ? `${target} 单（约 ${target / 3600} 年）` : "现状（几十单）";
    console.log(`\n== ${label}`);
    out.push(await measure(label));
  }
  fs.mkdirSync("tests/results", { recursive: true });
  fs.writeFileSync("tests/results/perf.json", JSON.stringify({ at: new Date().toISOString(), mode: "next dev（开发模式）", runs: out }, null, 2));
  await db.$disconnect();
})();
