/**
 * 初始化数据：
 *  1. 导入两份报价单（产品系列、型号、价格、整幅价）
 *  2. 测试账号、示例客户、工厂、供应商、测试项目库
 *  3. 示例订单、实验记录（日期按"今天"生成，方便看到风险看板效果）
 *
 * 运行：npm run db:reset
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { parseMcWorkbook, parseYayinWorkbook, ParsedSeries } from "../src/lib/quoteParser";
import { normalizeSeriesProfile } from "../src/lib/productTaxonomy";
import { lookupListPrice, amountOf, toMeters, round, SeriesPriceInfo } from "../src/lib/pricing";
import { addDays, dayKey, parseDay } from "../src/lib/dates";
import { pad } from "../src/lib/codes";
import { backfillFromOrders } from "../src/lib/inventory";
import { mcQuoteFixture, yayinQuoteFixture } from "./quote-fixtures";
import { basename, dirname, resolve } from "node:path";
import { existsSync, realpathSync } from "node:fs";

const db = new PrismaClient();

// 测试账号（仅用于本地试用，正式上线前修改）
export const TEST_PASSWORD = "123456";
const USERS = [
  { name: "陈晓燕", phone: "13800000001", roles: "老板,业务,财务" },
  { name: "小李", phone: "13800000002", roles: "业务,跟单" },
  { name: "阿芳", phone: "13800000003", roles: "跟单,仓库" },
  { name: "小陈", phone: "13800000004", roles: "实验,业务" },
  { name: "王姐", phone: "13800000005", roles: "财务" },
];

const TEST_ITEMS: [string, string, string, string][] = [
  ["防水", "耐静水压（面料 / 压胶缝）", "ISO 811 · AATCC 127", "mm 水柱 / kPa"],
  ["防水", "水洗 N 次后耐静水压", "ISO 6330 / AATCC 135 洗后 + ISO 811", "mm（注明洗涤次数）"],
  ["防水", "淋雨渗透", "AATCC 35 · ISO 9865", "渗水量 g"],
  ["防水", "表面防泼水（喷淋等级）", "ISO 4920 · AATCC 22", "等级 0–5 / 0–100 分"],
  ["防风/透气", "透风量", "ISO 9237 · ASTM D737", "mm/s 或 cfm"],
  ["防风/透气", "透湿量", "ISO 15496 · ASTM E96 · JIS L1099", "g/m²·24h"],
  ["粘合强度", "胶条剥离强度", "ISO 2411 · ASTM D751", "N 或 N/25mm"],
  ["粘合强度", "水洗后剥离强度", "ISO 6330 洗后 + ISO 2411", "N（注明洗涤次数）"],
  ["粘合强度", "干洗后剥离 / 外观", "ISO 3175", "N / 目测"],
  ["耐久", "家庭水洗耐久（不开胶、不起泡）", "ISO 6330 · AATCC 135", "洗涤次数 + 目测"],
  ["耐久", "低温耐折（耐寒）", "ISO 4675", "温度 ℃ + 是否开裂"],
  ["耐久", "拉伸 / 弹性回复（弹力面料）", "EN 14704-1", "伸长率 % / 回复率 %"],
  ["外观", "起泡、渗胶、透胶印、皱缩", "目测，对照客户标准样", "有 / 无 + 照片"],
  ["外观", "耐洗色牢度（彩色胶条）", "ISO 105-C06 · AATCC 61", "灰卡等级 1–5"],
  ["环保合规", "有害物质", "OEKO-TEX Standard 100 · REACH", "证书 / 报告"],
  ["环保合规", "无氟（PFC-free / PFAS-free）", "客户品牌限用物质清单（RSL）", "证书 / 报告"],
];

// 型号不入库（录单时自填），只在生成示例订单时用来找价格
const codeToSeries = new Map<string, number>();
async function importSeries(supplierId: number, supplierName: string, list: ParsedSeries[]) {
  for (const s of list) {
    const notesText = s.notes.join("\n") || null;
    const norm = normalizeSeriesProfile({
      name: s.name,
      category: s.category,
      modelRange: s.modelRange,
      pricingUnit: s.pricingUnit,
      notes: notesText,
      supplierName,
    });
    const created = await db.productSeries.create({
      data: {
        supplierId,
        name: s.name,
        displayName: norm.displayName,
        standardCategory: norm.standardCategory,
        category: s.category,
        modelRange: s.modelRange,
        modelCodes: norm.modelCodes || null,
        familyKey: norm.familyKey,
        variantLabel: norm.variantLabel,
        tags: norm.tags,
        pricingUnit: s.pricingUnit,
        minWidth: s.minWidth,
        metersPerRoll: s.metersPerRoll ?? (s.pricingUnit === "米" ? 100 : null),
        notes: notesText,
        prices: { create: s.prices },
        fullWidths: { create: s.fullWidths },
      },
    });
    for (const code of s.models) if (!codeToSeries.has(code)) codeToSeries.set(code, created.id);
  }
}

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  const [target] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!/^[a-zA-Z0-9_]+_test$/.test(target.name) || url.pathname !== `/${target.name}` || process.env.CRM_ENVIRONMENT !== "regression") {
    throw new Error("示例数据只能通过回归命令写入隔离测试库");
  }
  if (!process.env.UPLOAD_DIR) throw new Error("请设置独立的测试附件目录");
  const uploads = resolve(process.env.UPLOAD_DIR);
  const localTestFolder = dirname(uploads) === resolve(".local-postgres") && /^(?:regression|test)[\w-]*-uploads$/.test(basename(uploads));
  if ((uploads !== resolve("uploads-test") && !localTestFolder) || realpathSync(dirname(uploads)) !== dirname(uploads) || (existsSync(uploads) && realpathSync(uploads) !== uploads)) {
    throw new Error("测试附件目录必须是 uploads-test 或本地隔离目录");
  }
  // 清空（按依赖顺序）
  for (const m of [
    "workTaskEvent", "workTask", "orderConfirmation", "productAlias", "publishedContent", "auditLog", "codeSequence", "stockReservation", "inquiry", "stockMove", "safetyStock", "warehouse", "orderExperiment", "payment", "invoice", "statementLine", "statement", "reminderLog", "setting", "issueLog", "issue", "attachment", "importJob", "followUp", "shipmentItem", "shipment", "purchaseItem", "purchaseOrder", "orderItem", "order", "productSpec",
    "scheme", "experimentTest", "experiment", "testItem", "priceChange", "customerMarkup", "fullWidthPrice",
    "priceEntry", "productSeries", "supplier", "customerFactory", "factory",
    "customerContact", "customer", "user",
  ] as const) {
    // @ts-expect-error 动态访问模型
    await db[m].deleteMany();
  }

  // 附件文件随数据一起清空
  (await import("fs")).rmSync(uploads, { recursive: true, force: true });

  // ---- 账号 ----
  const hash = await bcrypt.hash(TEST_PASSWORD, 10);
  const users: Record<string, number> = {};
  for (const u of USERS) users[u.name] = (await db.user.create({ data: { ...u, passwordHash: hash } })).id;

  // ---- 供应商 + 报价单 ----
  const yy = parseYayinWorkbook(yayinQuoteFixture());
  const yayin = await db.supplier.create({
    data: {
      name: "江门市雅寅新材料有限公司",
      settlement: "月结",
      rebateRule: yy.footer.filter((l) => l.includes("折") || l.includes("返点")).join("\n"),
      shippingRule: yy.footer.find((l) => l.includes("代发")) ?? null,
    },
  });
  const mcSup = await db.supplier.create({ data: { name: "MC 系列供应商（名称待补充）", settlement: "月结", note: "来自《022报价单(25.10.26起)》" } });
  await importSeries(yayin.id, yayin.name, yy.series);
  await importSeries(mcSup.id, mcSup.name, parseMcWorkbook(mcQuoteFixture()));

  // ---- 测试项目库 ----
  for (const [i, [category, name, standard, unit]] of TEST_ITEMS.entries()) {
    await db.testItem.create({ data: { category, name, standard, unit, sort: i } });
  }

  // ---- 客户 / 工厂 ----
  const mkFactory = (name: string, address: string, contact: string, phone: string) =>
    db.factory.create({ data: { name, address, contact, phone } });
  const fDG = await mkFactory("东莞誉丰制衣", "东莞市虎门镇某某工业区 3 栋", "张师傅", "13812340001");
  const fJM = await mkFactory("江门新会制衣厂", "江门市新会区某某路 18 号", "刘主管", "13812340002");
  const fGZ = await mkFactory("广州番禺服装厂", "广州市番禺区某某村工业园", "陈经理", "13812340003");

  const mkCustomer = (name: string, settlement: string, salesId: number, factories: number[], contact: string) =>
    db.customer.create({
      data: {
        name, settlement, salesId, termDays: settlement === "月结" ? 30 : null,
        contacts: { create: [{ name: contact, phone: "139" + Math.floor(10000000 + Math.random() * 89999999), title: "采购" }] },
        factories: { create: factories.map((factoryId) => ({ factoryId })) },
      },
    });
  const cHJ = await mkCustomer("华锦服饰", "月结", users["小李"], [fDG.id], "周小姐");
  const cSD = await mkCustomer("盛达贸易", "按单结", users["小陈"], [fJM.id], "黄生");
  const cHY = await mkCustomer("恒裕国际", "预付", users["小李"], [fGZ.id, fDG.id], "Lisa");

  // ---- 价格查询工具 ----
  const allSeries = await db.productSeries.findMany({ include: { prices: true, fullWidths: true } });
  const byCode = new Map<string, (typeof allSeries)[number]>();
  for (const [code, sid] of codeToSeries) byCode.set(code, allSeries.find((s) => s.id === sid)!);
  const info = (s: (typeof allSeries)[number]): SeriesPriceInfo => s;

  // 恒裕对 MC-481 系列有专属系数
  await db.customerMarkup.create({ data: { customerId: cHY.id, seriesId: byCode.get("MC-484")!.id, markup: 1.3 } });

  // ---- 实验与方案 ----
  const tests = await db.testItem.findMany();
  const t = (name: string) => tests.find((x) => x.name.startsWith(name))!.id;
  const now = new Date();
  const day = (n: number) => parseDay(dayKey(addDays(now, n)));

  const ex1 = await db.experiment.create({
    data: {
      no: "EX-" + dayKey(addDays(now, -12)).slice(2).replace(/-/g, "") + "-01",
      customerId: cHJ.id, styleNo: "HJ-W2611", fabric: "尼龙 400T 涂层，黑色", requirement: "水洗 20 次不开胶；耐水压 ≥ 10000mm",
      modelCode: "MC-305", thickness: 0.3, width: 15, color: "黑", temperature: "160℃", pressTime: "12 秒", pressure: "4 kg",
      equipment: "热风压胶机", executor: "北京衣凡达服装贸易有限公司", tester: "小陈", testDate: day(-12), conclusion: "通过",
      factoryTemperature: "145℃", factoryPressTime: "12 秒", factoryPressure: "3 kg", factoryFabricNote: "大货第 2 缸，手感偏硬",
      tests: {
        create: [
          { testItemId: t("耐静水压"), requirement: "≥ 10000 mm", result: "12500 mm", verdict: "通过" },
          { testItemId: t("水洗 N 次后"), requirement: "≥ 5000 mm（20 次）", result: "8200 mm", verdict: "通过" },
          { testItemId: t("胶条剥离强度"), requirement: "≥ 15 N", result: "18.2 N", verdict: "通过" },
          { testItemId: t("透风量"), requirement: "≤ 5 mm/s", result: "2.1 mm/s", verdict: "通过" },
          { testItemId: t("起泡"), requirement: "无", result: "轻微透胶印", verdict: "待客户判断" },
        ],
      },
    },
  });
  await db.scheme.create({ data: { code: "FA-001", customerId: cHJ.id, experimentId: ex1.id, fabric: ex1.fabric, modelCode: "MC-305", thickness: 0.3, width: 15, color: "黑", params: "160℃ / 12 秒 / 4 kg" } });

  const ex2 = await db.experiment.create({
    data: {
      no: "EX-" + dayKey(addDays(now, -20)).slice(2).replace(/-/g, "") + "-01",
      customerId: cHY.id, fabric: "四面弹涤纶，白色", requirement: "弹性回复 ≥ 90%；水洗 10 次不起泡",
      modelCode: "MC-484", thickness: 0.15, width: 18, color: "白", temperature: "150℃", pressTime: "10 秒", pressure: "3.5 kg",
      equipment: "热风压胶机", executor: "供应商", tester: "供应商实验室", testDate: day(-20), conclusion: "通过",
      tests: {
        create: [
          { testItemId: t("拉伸"), requirement: "回复率 ≥ 90%", result: "93%", verdict: "通过" },
          { testItemId: t("家庭水洗耐久"), requirement: "10 次不起泡", result: "无起泡", verdict: "通过" },
        ],
      },
    },
  });
  await db.scheme.create({ data: { code: "FA-002", customerId: cHY.id, experimentId: ex2.id, fabric: ex2.fabric, modelCode: "MC-484", thickness: 0.15, width: 18, color: "白", params: "150℃ / 10 秒 / 3.5 kg" } });

  await db.experiment.create({
    data: {
      no: "EX-" + dayKey(addDays(now, -1)).slice(2).replace(/-/g, "") + "-01",
      customerId: cSD.id, fabric: "春亚纺，透明涂层", requirement: "耐水压 ≥ 5000mm",
      modelCode: "MC-208", thickness: 0.1, width: 20, color: "透明", temperature: "155℃", pressTime: "10 秒", pressure: "4 kg",
      executor: "北京衣凡达服装贸易有限公司", tester: "小陈", testDate: day(-1), conclusion: "进行中",
      tests: { create: [{ testItemId: t("耐静水压"), requirement: "≥ 5000 mm" }, { testItemId: t("胶条剥离强度"), requirement: "≥ 12 N" }] },
    },
  });
  const schemes = await db.scheme.findMany();

  // 一条已解决的生产问题，作为问题库示例
  await db.issue.create({
    data: {
      no: "PI-" + dayKey(addDays(now, -9)).slice(2).replace(/-/g, "") + "-01", title: "冲锋衣压胶处水洗 5 次后局部开胶", status: "已解决", severity: "严重", problemType: "水洗后脱落",
      description: "东莞誉丰大货试做 50 件，水洗 5 次后约 8 件袖笼压胶处开胶。", customerId: cHJ.id, factoryId: fDG.id, experimentId: ex1.id,
      schemeId: (await db.scheme.findFirst({ where: { code: "FA-001" } }))!.id, modelCode: "MC-305", fabric: ex1.fabric, qtyAffected: "8/50 件",
      reportedBy: "工厂张师傅", reportedAt: addDays(now, -9), factoryTemperature: "145℃", factoryPressTime: "12 秒", factoryPressure: "3 kg", factoryFabricNote: "大货第 2 缸，手感偏硬",
      causeCategory: "工艺参数（温度 / 时间 / 压力）", cause: "工厂压烫温度 145℃、压力 3kg，比实验时（160℃ / 4kg）低，胶没有完全熔透。",
      solution: "压烫温度调到 160℃、压力 4kg；已压好的 50 件返工重压。", responsible: "工厂", verifyResult: "工厂按新参数试压 20 件，水洗 10 次无开胶。",
      solvedAt: addDays(now, -6), logs: { create: [{ content: "登记问题" }, { content: "待验证 → 已解决" }] },
    },
  });

  // ---- 订单 ----
  const counters: Record<string, number> = {};
  const nextNo = (prefix: string, d: Date) => {
    const k = prefix + dayKey(d).slice(2).replace(/-/g, "");
    counters[k] = (counters[k] ?? 0) + 1;
    return `${k}-${pad(counters[k])}`;
  };

  type ItemSpec = { code: string; th: number; w?: number; color: string; qty: number; unit: "米" | "盘" | "平方米"; reason?: string };
  type OrderSpec = {
    c: typeof cHJ; f?: typeof fDG; due: number; status: string; items: ItemSpec[]; recvHoursAgo?: number; sales: string; follower: string;
    ship?: number[]; // 每批发货比例
    shipMode?: string; styleNo?: string; poNo?: string; kind?: string; parentId?: number; ret?: [string, string, string];
    follow?: string[];
  };

  const createOrder = async (o: OrderSpec) => {
    const recv = new Date(now.getTime() - (o.recvHoursAgo ?? 24 * 3) * 3600000);
    const markups = await db.customerMarkup.findMany({ where: { customerId: o.c.id } });
    const made = o.status !== "已接单";
    const items = made
      ? o.items.map((it, i) => {
          const s = byCode.get(it.code)!;
          const lp = lookupListPrice(info(s), it.th, it.w ?? null, true).price;
          const mk = markups.find((m) => m.seriesId === s.id)?.markup ?? s.defaultMarkup;
          const sug = round(lp * mk);
          const price = Math.round(sug * 100) / 100;
          const scheme = schemes.find((x) => x.customerId === o.c.id && x.modelCode === it.code);
          return {
            seriesId: s.id, modelCode: it.code, productName: s.name, thickness: it.th, width: it.w ?? null, color: it.color,
            qty: it.qty, unit: it.unit, meters: toMeters(it.qty, it.unit, s.metersPerRoll), listPrice: lp, markup: mk,
            suggestedPrice: sug, price, amount: amountOf(it.qty, it.unit, price, s.metersPerRoll), schemeId: scheme?.id,
            mismatchReason: it.reason, sort: i, receivedQty: o.kind === "退换货" && o.status === "已完成" ? it.qty : 0,
          };
        })
      : [];
    const confirmed = ["已确认", "已下采购", "部分发货", "全部发货", "已完成"].includes(o.status);
    const order = await db.order.create({
      data: {
        no: nextNo("SO-", recv), kind: o.kind ?? "普通", parentId: o.parentId, customerId: o.c.id, factoryId: o.f?.id,
        salesId: users[o.sales], followerId: users[o.follower], receivedAt: recv, madeAt: made ? new Date(recv.getTime() + 3600000) : null,
        dueDate: day(o.due), shipMode: o.shipMode ?? "供应商直发", settlement: o.c.settlement, status: o.status,
        styleNo: o.styleNo, poNo: o.poNo,
        note: made ? null : "客户微信：要 MC-701 0.3×20mm 约 5000 米，下周要",
        confirmSentAt: o.status === "待客户确认" || confirmed ? new Date(recv.getTime() + 2 * 3600000) : null,
        confirmedAt: confirmed ? new Date(recv.getTime() + 5 * 3600000) : null,
        confirmedBy: confirmed ? "客户微信回复确认" : null,
        returnReason: o.ret?.[0], returnHandling: o.ret?.[1], returnResponsible: o.ret?.[2],
        ...(o.kind === "退换货" && o.status === "已完成" ? { returnReceivedAt: day(o.due), returnDisposition: "入我方仓库", refundNote: "已换货" } : {}),
        items: { create: items },
      },
      include: { items: true },
    });
    const log = async (content: string, at: Date, isSystem = true, userId?: number) =>
      db.followUp.create({ data: { orderId: order.id, content, createdAt: at, isSystem, userId } });
    await log("登记接单", recv);
    if (made) await log("完成制单", new Date(recv.getTime() + 3600000));
    if (order.confirmSentAt) await log("确认单已发给客户", order.confirmSentAt);
    if (order.confirmedAt) await log("客户已确认：客户微信回复确认", order.confirmedAt);

    if (["已下采购", "部分发货", "全部发货", "已完成"].includes(o.status)) {
      const groups = new Map<number, typeof order.items>();
      for (const it of order.items) {
        const sup = allSeries.find((s) => s.id === it.seriesId)!.supplierId;
        groups.set(sup, [...(groups.get(sup) ?? []), it]);
      }
      for (const [supplierId, its] of groups) {
        await db.purchaseOrder.create({
          data: {
            no: nextNo("PO-", order.receivedAt), orderId: order.id, supplierId,
            status: o.status === "已下采购" ? "已下单" : o.status === "部分发货" ? "部分到货" : "已到货",
            createdAt: new Date(recv.getTime() + 20 * 3600000),
            arrivedAt: o.status === "已下采购" ? null : new Date(recv.getTime() + 30 * 3600000),
            items: { create: its.map((it) => ({
              orderItemId: it.id, modelCode: it.modelCode, spec: `${it.thickness}×${it.width ?? ""}mm ${it.color ?? ""}`, qty: it.qty, unit: it.unit, unitCost: it.listPrice,
              arrivedQty: o.status === "已下采购" ? 0 : o.status === "部分发货" ? Math.round(it.qty * (o.ship ?? []).reduce((a, x) => a + x, 0)) : it.qty,
            })) },
          },
        });
      }
      await log("已下采购单", new Date(recv.getTime() + 20 * 3600000));
    }
    let batch = 0;
    for (const ratio of o.ship ?? []) {
      batch++;
      const at = new Date(recv.getTime() + (40 + batch * 24) * 3600000);
      await db.shipment.create({
        data: {
          orderId: order.id, batchNo: batch, shipDate: at, carrier: "德邦物流", trackingNo: "DP" + Math.floor(1e9 + Math.random() * 9e9), signed: true,
          items: { create: order.items.map((it) => ({ orderItemId: it.id, qty: Math.round(it.qty * ratio) })) },
        },
      });
      await log(`第 ${batch} 批已发货`, at);
    }
    for (const f of o.follow ?? []) await log(f, new Date(now.getTime() - 3600000 * 5), false, users[o.follower]);
    return order;
  };

  // 已完成的历史单（给"最近成交价"和翻单用）
  const old1 = await createOrder({ c: cHJ, f: fDG, due: -19, status: "已完成", recvHoursAgo: 24 * 25, sales: "小李", follower: "小李", ship: [1], styleNo: "HJ-W2608", items: [{ code: "MC-305", th: 0.3, w: 15, color: "黑", qty: 30, unit: "盘" }] });
  await createOrder({ c: cSD, f: fJM, due: -10, status: "已完成", recvHoursAgo: 24 * 16, sales: "小陈", follower: "阿芳", ship: [0.5, 0.5], items: [{ code: "MC-208", th: 0.1, w: 20, color: "透明", qty: 8000, unit: "米" }] });
  await createOrder({ c: cHJ, f: fDG, due: -8, status: "已完成", recvHoursAgo: 24 * 12, sales: "小李", follower: "小李", ship: [1], kind: "退换货", parentId: old1.id, ret: ["型号错（客户说错型号）", "换货", "客户"], items: [{ code: "MC-305", th: 0.3, w: 15, color: "黑", qty: 5, unit: "盘" }] });

  // 风险订单
  await createOrder({ c: cHJ, f: fDG, due: -6, status: "已下采购", recvHoursAgo: 24 * 10, sales: "小李", follower: "小李", styleNo: "HJ-W2611", items: [{ code: "MC-305", th: 0.3, w: 15, color: "黑", qty: 20, unit: "盘" }] });
  await createOrder({ c: cSD, f: fJM, due: -2, status: "部分发货", recvHoursAgo: 24 * 7, sales: "小陈", follower: "阿芳", ship: [1 / 3, 1 / 3], items: [{ code: "MC-208", th: 0.1, w: 20, color: "透明", qty: 12000, unit: "米" }], follow: ["供应商说第 3 批后天出货，已告知客户"] });
  await createOrder({ c: cHJ, f: fDG, due: -1, status: "待客户确认", recvHoursAgo: 50, sales: "小李", follower: "小李", items: [{ code: "Y-46", th: 0.45, w: 12, color: "灰", qty: 3000, unit: "米", reason: "客户指定换成雅寅 Y-46" }] });
  await createOrder({ c: cHY, f: fGZ, due: 1, status: "已下采购", recvHoursAgo: 24 * 4, sales: "小李", follower: "阿芳", shipMode: "经我方仓库", poNo: "HY-PO-8812", items: [{ code: "MC-484", th: 0.15, w: 18, color: "白", qty: 6000, unit: "米" }] });
  await createOrder({ c: cSD, f: fJM, due: 2, status: "已确认", recvHoursAgo: 30, sales: "小陈", follower: "小陈", items: [{ code: "MC-3108", th: 0.1, color: "白", qty: 500, unit: "平方米" }] });
  await createOrder({ c: cHJ, f: fDG, due: 3, status: "已制单", recvHoursAgo: 3, sales: "小李", follower: "小李", items: [{ code: "MC-305", th: 0.3, w: 15, color: "黑", qty: 10, unit: "盘" }] });
  await createOrder({ c: cHY, f: fGZ, due: 5, status: "已接单", recvHoursAgo: 6, sales: "小李", follower: "阿芳", items: [] });
  await createOrder({ c: cSD, f: fJM, due: 4, status: "已接单", recvHoursAgo: 1, sales: "小陈", follower: "阿芳", items: [] });

  // 未来两周的正常订单（发货排期）
  const future: [typeof cHJ, typeof fDG, number, string, number][] = [
    [cHJ, fDG, 6, "MC-305", 15], [cHY, fGZ, 7, "MC-484", 4000], [cSD, fJM, 7, "MC-208", 6000], [cHJ, fDG, 9, "MC-305", 25],
    [cHY, fGZ, 10, "MC-484", 3000], [cSD, fJM, 12, "MC-208", 5000], [cHJ, fDG, 13, "MC-305", 12],
  ];
  for (const [c, f, due, code, qty] of future) {
    const s = byCode.get(code)!;
    const isRoll = code === "MC-305";
    await createOrder({
      c, f, due, status: due % 2 ? "已确认" : "已下采购", recvHoursAgo: 20, sales: c.id === cSD.id ? "小陈" : "小李", follower: "阿芳",
      items: [{ code, th: code === "MC-305" ? 0.3 : code === "MC-484" ? 0.15 : 0.1, w: code === "MC-305" ? 15 : code === "MC-484" ? 18 : 20, color: code === "MC-208" ? "透明" : code === "MC-484" ? "白" : "黑", qty, unit: isRoll ? "盘" : "米" }],
    });
    void s;
  }

  // ---- 库存：仓库、期初库存、订单产生的流水、安全库存 ----
  const mainWh = await db.warehouse.create({ data: { name: "主仓库", address: "东莞市某某路 88 号 1 楼", isDefault: true } });
  await db.warehouse.create({ data: { name: "江门备货仓", address: "江门市新会区某某工业园" } });
  const opening: [string, number, number | null, string, number, string, number, number][] = [
    // 型号, 厚度, 宽度, 颜色, 数量(米/㎡), 批次, 成本, 保质期(天后)
    ["MC-305", 0.3, 15, "黑", 6000, "QC2609-A", 0.39, 200],
    ["MC-305", 0.3, 15, "黑", 2000, "QC2610-B", 0.4, 20],
    ["MC-484", 0.15, 18, "白", 1500, "QC2610-C", 0.58, 150],
    ["MC-208", 0.1, 20, "透明", 5000, "QC2608-D", 0.1, -5],
    ["MC-3108", 0.1, null, "白", 800, "QC2610-E", 4.5, 300],
  ];
  for (const [i, [code, th, w, color, qty, batch, cost, exp]] of opening.entries()) {
    const s = byCode.get(code);
    await db.stockMove.create({ data: {
      voucherNo: `IN-${dayKey(addDays(now, -40)).slice(2).replace(/-/g, "")}-${pad(i + 1, 3)}`, type: "期初入库", direction: "in", date: day(-40), warehouseId: mainWh.id,
      modelCode: code, productName: s?.name ?? null, thickness: th, width: w, color, unit: w ? "米" : "平方米", qty, batchNo: batch, unitCost: cost, expiryDate: day(exp), note: "期初库存（示例）",
    } });
  }
  await db.safetyStock.create({ data: { modelCode: "MC-484", thickness: 0.15, width: 18, color: "白", unit: "米", minQty: 3000 } });
  await db.safetyStock.create({ data: { modelCode: "MC-305", thickness: 0.3, width: 15, color: "黑", unit: "米", minQty: 2000 } });
  await backfillFromOrders(console.log);

  const counts = {
    系列: await db.productSeries.count(), 价格: await db.priceEntry.count(),
    订单: await db.order.count(), 实验: await db.experiment.count(),
  };
  console.log("初始化完成", counts);
}

main().finally(() => db.$disconnect());
