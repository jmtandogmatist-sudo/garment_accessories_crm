/**
 * 单元测试：不依赖数据库和页面的纯计算逻辑。
 * 运行：npm run test:unit
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { lookupListPrice, amountOf, toMeters, round, type SeriesPriceInfo } from "../src/lib/pricing";
import { expandModelCodes, pad } from "../src/lib/codes";
import {
  extractRuleHighlights,
  formatModelRange,
  groupSeriesIntoFamilies,
  inferStandardCategory,
  normalizeSeriesProfile,
  summarizeSeriesPrices,
} from "../src/lib/productTaxonomy";
import { dayKey, parseDay, dayDiff, addDays } from "../src/lib/dates";
import { risk, unmadeHours, shippedByItem, stuckAt, isOpen } from "../src/lib/orders";
import { parseMcWorkbook, parseYayinWorkbook, parseAnyQuote, type ParsedSeries } from "../src/lib/quoteParser";
import { pickSections, ORDER_SECTIONS } from "../src/lib/export/sections";
import { rmbUpper, suggestRebate, r2, payStatus } from "../src/lib/finance";
import { toBase, skuKey, skuLabel, isExpired } from "../src/lib/inventory";
import { differs } from "../src/lib/issues";
import { parseId } from "../src/lib/params";
import { checkRateLimit } from "../src/lib/rateLimit";
import { can, rolePermissions } from "../src/lib/policy";
import { makeConfirmToken, verifyConfirmToken } from "../src/lib/confirmToken";
import { buildOssUrl, normalizeOssKey, readOssConfigFromEnv, signOssRequest } from "../src/lib/oss";
import { computeOrderMetrics } from "../src/lib/orderMetrics";
import { buildPriceMatrix, matrixCellKey } from "../src/lib/productMatrix";
import { detectPublishLeakRisks } from "../src/lib/publishSanitize";
import {
  encodePublishBodyWithCover,
  extractPublishCoverAndBody,
  parseKnowledgeMarkdown,
} from "../src/lib/publishFormat";
import { mcQuoteFixture, yayinQuoteFixture } from "../prisma/quote-fixtures";

const mc = parseMcWorkbook(mcQuoteFixture());
const yy = parseYayinWorkbook(yayinQuoteFixture());
const info = (s: ParsedSeries): SeriesPriceInfo => ({ id: 1, pricingUnit: s.pricingUnit, minWidth: s.minWidth ?? null, metersPerRoll: s.metersPerRoll ?? 100, defaultMarkup: 1.25, prices: s.prices.map((p) => ({ ...p })), fullWidths: s.fullWidths });
const find = (list: ParsedSeries[], name: string, model?: string) => list.find((s) => s.name === name && (!model || s.modelRange === model))!;

describe("报价单解析", () => {
  test("MC 合成报价单：跨表识别 4 个系列、7 条价格", () => {
    assert.equal(mc.length, 4);
    assert.equal(mc.reduce((a, s) => a + s.prices.length, 0), 7);
  });
  test("横排合成报价单：3 个系列、6 条价格、返点及代发条款", () => {
    assert.equal(yy.series.length, 3);
    assert.equal(yy.series.reduce((a, s) => a + s.prices.length, 0), 6);
    assert.equal(yy.footer.filter((l) => l.includes("折")).length, 5);
    assert.ok(yy.footer.some((l) => l.includes("代发")));
  });
  test("MC-301 系列：0.25×12mm 含税 0.32 / 不含税 0.30，整幅 25 元/㎡", () => {
    const s = find(mc, "三层网布热封胶带", "MC-301至MC-319");
    const p = s.prices.find((x) => x.thickness === 0.25 && x.width === 12)!;
    assert.deepEqual([p.priceTax, p.priceNoTax], [0.32, 0.3]);
    assert.equal(s.fullWidths.find((f) => f.thickness === 0.25)!.pricePerSqm, 25);
  });
  test("雅寅三层带：最小计价宽度 12mm；PU 类 15mm、100 米/盘", () => {
    assert.equal(find(yy.series, "三层带42/43系列 （可特）").minWidth, 12);
    const pu = yy.series.find((s) => s.name.includes("Y-31"))!;
    assert.deepEqual([pu.minWidth, pu.metersPerRoll], [15, 100]);
  });
  test("整幅产品按平方米计价（热熔双面胶 MC-3108）", () => {
    const s = find(mc, "热熔双面胶", "MC-3108");
    assert.equal(s.pricingUnit, "平方米");
    assert.equal(s.prices.find((p) => p.thickness === 0.1)!.priceTax, 4.8);
  });
  test("自动识别格式", () => {
    assert.equal(parseAnyQuote(mcQuoteFixture()).series.length, 4);
    assert.equal(parseAnyQuote(yayinQuoteFixture()).series.length, 3);
  });
});

describe("价格计算", () => {
  const s301 = info(find(mc, "三层网布热封胶带", "MC-301至MC-319"));
  test("标准规格：直接取价格表", () => {
    assert.deepEqual(lookupListPrice(s301, 0.25, 12, true), { price: 0.32, source: "价格表", note: undefined });
    assert.equal(lookupListPrice(s301, 0.25, 12, false).price, 0.3);
  });
  test("非标宽度 21mm：按整幅价 25 元/㎡ 推算，不含税 0.525", () => {
    const r = lookupListPrice(s301, 0.25, 21, false);
    assert.equal(r.source, "整幅价推算");
    assert.equal(r.price, 0.525);
    const t = lookupListPrice(s301, 0.25, 21, true).price;
    assert.ok(t > 0.54 && t < 0.58, `含税推算价应在 0.54–0.58，实际 ${t}`);
  });
  test("低于最小计价宽度：按最小宽度计价（雅寅三层带 10mm → 12mm 价 0.42）", () => {
    const s = info(find(yy.series, "三层带42/43系列 （可特）"));
    const r = lookupListPrice(s, 0.32, 10, true);
    assert.equal(r.source, "最小宽度计价");
    assert.equal(r.price, 0.42);
  });
  test("平方米计价：不需要宽度", () => {
    assert.equal(lookupListPrice(info(find(mc, "热熔双面胶", "MC-3108")), 0.1, null, true).price, 4.8);
  });
  test("没有厚度 / 找不到价格：返回 0 且来源为'无'", () => {
    assert.equal(lookupListPrice(s301, null, 12, true).source, "无");
    assert.equal(lookupListPrice(s301, 0.99, 12, true).source, "无");
  });
  test("没有整幅价的系列：按同厚度每毫米均价推算（雅寅 13.5mm）", () => {
    const s = info(find(yy.series, "三层带42/43系列 （可特）"));
    const r = lookupListPrice(s, 0.32, 13.5, true);
    assert.equal(r.source, "整幅价推算");
    assert.ok(Math.abs(r.price - 0.4725) < 0.002, `应约 0.4725，实际 ${r.price}`);
  });
  test("金额：按盘下单换算成米（12 盘 × 100 米 × 0.53 = 636）", () => {
    assert.equal(amountOf(12, "盘", 0.53, 100), 636);
    assert.equal(amountOf(5000, "米", 0.95, 100), 4750);
    assert.equal(amountOf(500, "平方米", 6, null), 3000);
    assert.equal(toMeters(12, "盘", 100), 1200);
    assert.equal(toMeters(500, "平方米", null), null);
  });
  test("遇到半分时按十进制进位", () => {
    assert.equal(amountOf(1, "米", 1.005, null), 1.01);
    assert.equal(amountOf(3, "米", 0.335001, null), 1.01);
  });
  test("金额四舍五入到分（0.1 + 0.2 类浮点误差）", () => {
    assert.equal(amountOf(3, "米", 0.1, null), 0.3);
    assert.equal(amountOf(1005, "米", 0.335, null), 336.68);
    assert.equal(round(0.42 * 1.25), 0.525);
  });
});

describe("型号写法展开（导入报价单与检索用）", () => {
  test("范围 / 斜杠 / 空格 / 全角逗号 / 后缀", () => {
    assert.equal(expandModelCodes("MC-301至MC-319").length, 19);
    assert.ok(expandModelCodes("MC-301至MC-319").includes("MC-305"));
    assert.deepEqual(expandModelCodes("MC-445/454B/455"), ["MC-445", "MC-454B", "MC-455"]);
    assert.deepEqual(expandModelCodes("MC-363.//363C/364"), ["MC-363", "MC-363C", "MC-364"]);
    assert.deepEqual(expandModelCodes("Y-208 Y-21 Y-209"), ["Y-208", "Y-21", "Y-209"]);
    assert.deepEqual(expandModelCodes("Y-351A，352A，354A"), ["Y-351A", "Y-352A", "Y-354A"]);
    assert.equal(expandModelCodes("MC-230H至MC-249H").length, 20);
    assert.equal(expandModelCodes("MC-230H至MC-249H")[0], "MC-230H");
    assert.deepEqual(expandModelCodes("Y-483/484"), ["Y-483", "Y-484"]);
    assert.deepEqual(expandModelCodes("7D尼龙Y-821/Y-825"), ["Y-821", "Y-825"]);
    assert.equal(pad(3), "03");
  });
});

describe("产品分类规范与同族收敛（P0/P1）", () => {
  test("跨供应商统一行业大类识别准确", () => {
    assert.equal(inferStandardCategory({ name: "三层带42/43系列 （可特）", category: "雅寅报价单", pricingUnit: "米" }), "三层网布胶带");
    assert.equal(inferStandardCategory({ name: "Y-46黑白灰 弹力布胶带", category: "雅寅报价单", pricingUnit: "米" }), "单面布·弹力布胶带");
    assert.equal(inferStandardCategory({ name: "柠檬酸半PU胶条 Y-208（透明）", category: "雅寅报价单", pricingUnit: "米" }), "半PU·PVC·EVA胶带");
    assert.equal(inferStandardCategory({ name: "(黄   色)复合PU热封胶带", category: "复合PU胶带", pricingUnit: "米" }), "纯PU·复合PU胶带");
    assert.equal(inferStandardCategory({ name: "热熔双面胶", category: "热熔单面胶，双面胶", pricingUnit: "平方米" }), "热熔双面胶·单面胶");
    assert.equal(inferStandardCategory({ name: "彩色PU装饰胶带/PU装饰胶带", category: "PU装饰胶带", pricingUnit: "米" }), "装饰膜·特种带");
    assert.equal(inferStandardCategory({ name: "高弹加强带", category: "高弹加强带", pricingUnit: "米" }), "加强带");
  });

  test("清洗混乱系列名、提取特性标签并构建可搜型号索引", () => {
    const yy46 = normalizeSeriesProfile({ name: "Y-46黑白灰 弹力布胶带", modelRange: "Y-46", pricingUnit: "米", supplierName: "江门市雅寅新材料有限公司" });
    assert.equal(yy46.displayName, "弹力布胶带");
    assert.equal(yy46.standardCategory, "单面布·弹力布胶带");
    assert.ok(yy46.tags?.includes("黑/白/灰"));

    const yy406 = normalizeSeriesProfile({ name: "406/407/408军工专用", modelRange: "406/407/408军工专用", pricingUnit: "米", supplierName: "江门市雅寅新材料有限公司" });
    assert.equal(yy406.displayName, "三层带（军工专用）");
    assert.ok(yy406.modelCodes.includes("Y-406") && yy406.modelCodes.includes("407"));
    assert.equal(formatModelRange("406/407/408军工专用", "406/407/408军工专用", "江门市雅寅新材料有限公司"), "Y-406 / 407 / 408");

    const mcYellow = normalizeSeriesProfile({ name: "(黄   色)复合PU热封胶带", modelRange: "MC-008C6", pricingUnit: "米", supplierName: "天津铭程" });
    assert.equal(mcYellow.displayName, "复合PU热封胶带");
    assert.equal(mcYellow.variantLabel, "黄色");
    assert.equal(mcYellow.familyKey, "复合PU热封胶带|米");
  });

  test("同族颜色变体收敛为 1 个主系列 + 可展开子款", () => {
    const fams = groupSeriesIntoFamilies([
      { id: 27, supplierId: 2, familyKey: "复合PU热封胶带|米", variantLabel: "白色", priceCount: 2, cleanModelRange: "MC-008B" },
      { id: 26, supplierId: 2, familyKey: "复合PU热封胶带|米", variantLabel: null, priceCount: 36, cleanModelRange: "MC-008" },
      { id: 34, supplierId: 2, familyKey: "复合PU热封胶带|米", variantLabel: "黄色", priceCount: 1, cleanModelRange: "MC-008C6" },
    ]);
    assert.equal(fams.length, 1);
    assert.equal(fams[0].primary.id, 26);
    assert.equal(fams[0].variants.length, 2);
  });

  test("规格与价格区间汇总（支持表价与非成本角色参考售价）+ 异常规则提取", () => {
    const prices = [
      { thickness: 0.25, width: 10, priceTax: 0.26, priceNoTax: 0.245 },
      { thickness: 0.3, width: 15, priceTax: 0.42, priceNoTax: 0.39 },
    ];
    const costSum = summarizeSeriesPrices(prices, "米", 1);
    assert.deepEqual([costSum.minPrice, costSum.maxPrice], [0.26, 0.42]);
    assert.equal(costSum.thicknessSummary, "0.25–0.3mm");
    assert.equal(costSum.widthSummary, "宽 10–15mm");

    const salesSum = summarizeSeriesPrices(prices, "米", 1.25);
    assert.deepEqual([salesSum.minPrice, salesSum.maxPrice], [0.325, 0.525]);

    const rules = extractRuleHighlights({
      pricingUnit: "米",
      minWidth: 15,
      metersPerRoll: 100,
      fullWidthCount: 1,
      notes: "起订量5000米\n如需印花厂开版加2000元\n防泼水胶上调0.1元/米",
    });
    const labels = rules.map((r) => r.label);
    assert.ok(labels.includes("起算 ≥15mm"));
    assert.ok(labels.includes("支持整幅推算"));
    assert.ok(labels.some((l) => l.includes("5000米")));
    assert.ok(labels.includes("需开版费"));
    assert.ok(labels.includes("工艺加价规则"));
    assert.ok(!labels.some((l) => l.includes("100米/盘")));
  });
});

describe("日期与交期风险", () => {
  const now = new Date("2026-11-09T12:00:00+08:00");
  const o = (status: string, dueOffset: number) => ({ status, dueDate: parseDay(dayKey(addDays(now, dueOffset))) });
  test("按上海时区取日期（凌晨不会算成前一天）", () => {
    assert.equal(dayKey(new Date("2026-11-09T00:30:00+08:00")), "2026-11-09");
    assert.equal(dayKey(new Date("2026-11-08T16:30:00Z")), "2026-11-09");
    assert.equal(dayDiff(parseDay("2026-11-12"), now), 3);
  });
  test("交期前 3 天变黄，过交期变红，超过 3 天不提示", () => {
    assert.equal(risk(o("已确认", 4), now).level, null);
    assert.equal(risk(o("已确认", 3), now).level, "yel");
    assert.equal(risk(o("已确认", 0), now).label, "今天");
    assert.deepEqual([risk(o("已下采购", -6), now).level, risk(o("已下采购", -6), now).label], ["red", "逾期 6 天"]);
  });
  test("全部发货 / 已完成 / 已取消不再算逾期，但全部发货仍算进行中", () => {
    for (const s of ["全部发货", "已完成", "已取消"]) assert.equal(risk(o(s, -5), now).level, null);
    assert.equal(isOpen("全部发货"), true);
    assert.equal(isOpen("已完成"), false);
  });
  test("接单超时：只对'已接单'计算小时数", () => {
    assert.equal(unmadeHours({ status: "已接单", receivedAt: new Date(now.getTime() - 5 * 3600000) }, now), 5);
    assert.equal(unmadeHours({ status: "已制单", receivedAt: new Date(now.getTime() - 5 * 3600000) }, now), 0);
  });
  test("已发数量汇总和'卡在哪'", () => {
    const order = { status: "部分发货", dueDate: now, receivedAt: now, confirmSentAt: null, shipMode: "供应商直发", items: [{ id: 1, qty: 12000, unit: "米" }], purchases: [{ status: "部分到货" }], shipments: [{ items: [{ orderItemId: 1, qty: 4000 }] }, { items: [{ orderItemId: 1, qty: 4000 }] }] };
    assert.equal(shippedByItem(order).get(1), 8000);
    assert.equal(stuckAt(order, now), "已发 2 批，还剩 4000 米 未发");
    assert.equal(stuckAt({ ...order, status: "已确认" }, now), "还没下采购单");
  });
});

describe("对账与金额", () => {
  test("人民币大写", () => {
    const cases: [number, string][] = [[2945, "贰仟玖佰肆拾伍元整"], [1040, "壹仟零肆拾元整"], [100000, "壹拾万元整"], [10005, "壹万零伍元整"], [0.35, "叁角伍分"], [160.07, "壹佰陆拾元零柒分"], [-160, "负壹佰陆拾元整"], [0, "零元整"], [120030.9, "壹拾贰万零叁拾元玖角"]];
    for (const [n, s] of cases) assert.equal(rmbUpper(n), s, `${n}`);
  });
  test("供应商返点：按雅寅规则分档", () => {
    const rule = yy.footer.join("\n");
    assert.equal(suggestRebate(rule, 80000)!.rebate, 0);
    assert.deepEqual([suggestRebate(rule, 150000)!.rate, suggestRebate(rule, 150000)!.rebate], [9.8, 3000]);
    assert.equal(suggestRebate(rule, 350000)!.rebate, 14000);
    assert.equal(suggestRebate(rule, 900000)!.rate, 9.3);
    assert.equal(suggestRebate(null, 100000), null);
    assert.equal(suggestRebate("没有规则的文字", 100000), null);
  });
  test("档位边界：正好 20 万进入下一档（9.6 折）", () => {
    assert.equal(suggestRebate(yy.footer.join("\n"), 200000)!.rate, 9.6);
  });
  test("收款状态", () => {
    const st = (amount: number, paid: number[]) => ({ amount, status: "已确认", payments: paid.map((a) => ({ amount: a })) });
    assert.equal(payStatus(st(1000, []), "customer"), "未收款");
    assert.equal(payStatus(st(1000, [400]), "customer"), "部分收款");
    assert.equal(payStatus(st(1000, [400, 600]), "customer"), "已收清");
    assert.equal(payStatus(st(1000, [1000]), "supplier"), "已付清");
    assert.equal(r2(0.1 + 0.2), 0.3);
  });
});

describe("库存换算", () => {
  test("盘 → 米；平方米保持", () => {
    assert.deepEqual(toBase(12, "盘", { qty: 12, meters: 1200 }), { qty: 1200, unit: "米" });
    assert.deepEqual(toBase(3, "盘", null), { qty: 300, unit: "米" });
    assert.deepEqual(toBase(500, "平方米", null), { qty: 500, unit: "平方米" });
  });
  test("规格键：型号不分大小写，颜色去空格", () => {
    assert.equal(skuKey({ modelCode: "mc-305", thickness: 0.3, width: 15, color: " 黑 ", unit: "米" }), skuKey({ modelCode: "MC-305", thickness: 0.3, width: 15, color: "黑", unit: "米" }));
    assert.equal(skuLabel({ modelCode: "MC-305", thickness: 0.3, width: 15, color: "黑", unit: "米" }), "MC-305 0.3×15mm 黑");
  });
});

describe("其他", () => {
  test("导出模块筛选：不传 = 全部；非法值忽略", () => {
    assert.equal(pickSections(null, ORDER_SECTIONS).size, ORDER_SECTIONS.length);
    assert.deepEqual([...pickSections("items,xxx,info", ORDER_SECTIONS)].sort(), ["info", "items"]);
  });
  test("实验条件与工厂条件比较：忽略空格", () => {
    assert.equal(differs("160℃", "160 ℃"), false);
    assert.equal(differs("160℃", "145℃"), true);
    assert.equal(differs(null, "145℃"), false);
  });
  test("路由 ID 解析：仅允许正整数", () => {
    assert.equal(parseId("123"), 123);
    for (const bad of ["", "0", "-1", "abc", "12.3", "../.env", "1\0", null, undefined]) {
      assert.equal(parseId(bad), null, `应拒绝 ${String(bad)}`);
    }
  });
  test("保质期过期判定：到期当天仍可用，次日起过期", () => {
    const now = new Date("2026-11-21T12:00:00+08:00");
    assert.equal(isExpired(null, now), false);
    assert.equal(isExpired(parseDay("2026-11-22"), now), false);
    assert.equal(isExpired(parseDay("2026-11-21"), now), false);
    assert.equal(isExpired(parseDay("2026-11-20"), now), true);
  });
  test("滑动窗口限流：超阈值拦截", () => {
    const k = `unit-rl-${Date.now()}`;
    assert.equal(checkRateLimit(k, 2, 60_000).ok, true);
    assert.equal(checkRateLimit(k, 2, 60_000).ok, true);
    assert.equal(checkRateLimit(k, 2, 60_000).ok, false);
  });
  test("RBAC 策略矩阵：多角色取权限并集且边界清晰", () => {
    assert.equal(can({ roles: ["老板"] }, "audit:read"), true);
    assert.equal(can({ roles: ["财务"] }, "finance:manage"), true);
    assert.equal(can({ roles: ["财务"] }, "users:manage"), false);
    assert.equal(can({ roles: ["业务", "仓库"] }, "inventory:write"), true);
    assert.equal(can({ roles: ["业务", "跟单"] }, "cost:read"), false);
    assert.equal(rolePermissions(["实验", "业务"]).has("experiment:write"), true);
    assert.equal(rolePermissions(["实验", "业务"]).has("order:write"), true);
  });
  test("客户安全确认 Token：签发、验证、防篡改与过期失效", () => {
    process.env.SESSION_SECRET = process.env.SESSION_SECRET || "unit-test-secret-key-123456";
    const tk = makeConfirmToken(42, 1700000000000, 60_000);
    const ok = verifyConfirmToken(tk);
    assert.deepEqual({ oid: ok?.oid, v: ok?.v }, { oid: 42, v: 1700000000000 });
    assert.equal(verifyConfirmToken(tk + "x"), null);
    assert.equal(verifyConfirmToken("bad.token"), null);
    const expired = makeConfirmToken(42, 1700000000000, -1000);
    assert.equal(verifyConfirmToken(expired), null);
  });
  test("阿里云 OSS 存储适配器：路径规范化、签名与环境变量校验", () => {
    assert.equal(normalizeOssKey("2026-12/abc.png", "crm-uploads/"), "crm-uploads/2026-12/abc.png");
    assert.throws(() => normalizeOssKey("../secret.env"), /invalid storage key/);
    assert.equal(
      buildOssUrl({ bucket: "yifanda-private", endpoint: "oss-cn-beijing.aliyuncs.com", secure: true }, "uploads/2026-12/a b.png"),
      "https://yifanda-private.oss-cn-beijing.aliyuncs.com/uploads/2026-12/a%20b.png",
    );
    const sig = signOssRequest({
      method: "PUT",
      bucket: "example-bucket",
      objectKey: "uploads/test.pdf",
      date: "Mon, 07 Dec 2026 08:00:00 GMT",
      contentType: "application/pdf",
      accessKeyId: "LTAI5tTestKey",
      accessKeySecret: "test-secret-value",
    });
    assert.ok(sig.startsWith("OSS LTAI5tTestKey:"));
    assert.throws(() => readOssConfigFromEnv({}), /STORAGE_DRIVER=oss/);
    const cfg = readOssConfigFromEnv({
      OSS_BUCKET: "yifanda-bucket",
      OSS_REGION: "cn-hongkong",
      OSS_ACCESS_KEY_ID: "ak",
      OSS_ACCESS_KEY_SECRET: "sk",
      OSS_PREFIX: "prod/uploads",
    });
    assert.deepEqual(cfg, {
      bucket: "yifanda-bucket",
      endpoint: "oss-cn-hongkong.aliyuncs.com",
      accessKeyId: "ak",
      accessKeySecret: "sk",
      prefix: "prod/uploads",
      secure: true,
    });
  });
  test("订单金额与毛利 Decimal 计算：精确进价、盘换算及非成本角色脱敏", () => {
    const res = computeOrderMetrics({
      canSeeCost: true,
      isReturn: false,
      items: [
        { id: 1, qty: 800, unit: "米", meters: null, amount: "464.00", listPrice: "0.42", markup: 1.25 },
        { id: 2, qty: 2, unit: "盘", meters: 240, amount: "131.52", listPrice: "0.40", markup: 1.25 },
      ],
      purchases: [
        { status: "部分到货", items: [{ orderItemId: 1, unitCost: "0.3985", arrivedQty: 800 }] },
        { status: "已作废", items: [{ orderItemId: 2, unitCost: "0.99", arrivedQty: 0 }] },
      ],
    });
    // item 1 cost = 0.3985 * 800 = 318.80; item 2 falls back to listPrice 0.40 * 240 = 96.00 (ignoring void PO)
    assert.equal(res.total.toFixed(2), "595.52");
    assert.equal(res.cost?.toFixed(2), "414.80");
    assert.equal(res.margin?.toFixed(2), "180.72");
    assert.equal(res.costKnown, true);
    assert.equal(res.itemCosts[1]?.source, "purchase");
    assert.equal(res.itemCosts[2]?.source, "list");

    const hidden = computeOrderMetrics({
      canSeeCost: false,
      isReturn: false,
      items: [{ id: 1, qty: 800, unit: "米", meters: null, amount: "464.00", listPrice: "0.42", markup: 1.25 }],
      purchases: [{ status: "已到货", items: [{ orderItemId: 1, unitCost: "0.3985", arrivedQty: 800 }] }],
    });
    assert.equal(hidden.total.toFixed(2), "464.00");
    assert.equal(hidden.cost, null);
    assert.equal(hidden.margin, null);
    assert.deepEqual(hidden.itemCosts, {});
  });
  test("二维规格价格矩阵构建与非成本角色严格脱敏", () => {
    const sample = [
      { id: 10, thickness: 0.25, width: 12, widthLabel: null, priceTax: "0.320", priceNoTax: "0.300" },
      { id: 11, thickness: 0.25, width: 20, widthLabel: null, priceTax: "0.520", priceNoTax: null },
      { id: 12, thickness: 0.3, width: 12, widthLabel: null, priceTax: "0.380", priceNoTax: "0.358" },
    ];
    const bossMatrix = buildPriceMatrix({
      prices: sample,
      pricingUnit: "米",
      defaultMarkup: 1.25,
      canSeeCost: true,
    });
    assert.deepEqual(bossMatrix.thicknesses, [0.25, 0.3]);
    assert.deepEqual(bossMatrix.columns.map((c) => c.label), ["12mm", "20mm"]);
    assert.equal(bossMatrix.cells[matrixCellKey(0.25, "w:12")]?.priceTax, "0.320");
    assert.equal(bossMatrix.cells[matrixCellKey(0.25, "w:12")]?.priceNoTax, "0.300");
    assert.equal(bossMatrix.cells[matrixCellKey(0.25, "w:12")]?.refPriceTax, null);

    const salesMatrix = buildPriceMatrix({
      prices: sample,
      pricingUnit: "米",
      defaultMarkup: 1.25,
      canSeeCost: false,
    });
    const salesCell = salesMatrix.cells[matrixCellKey(0.25, "w:12")];
    assert.equal(salesCell?.priceTax, null);
    assert.equal(salesCell?.priceNoTax, null);
    assert.equal(salesCell?.refPriceTax, 0.4);
  });
  test("官网内容发布敏感词检测：识别内部单号、成本系数与手机号并放行脱敏文案", () => {
    const clean = detectPublishLeakRisks({
      title: "三层网布热封胶带",
      tag: "三层网布胶带",
      summary: "分类：三层网布胶带 · 参考型号范围：MC-301至MC-319 · 计价形态：分切胶条",
      body: "产品系列：三层网布热封胶带\n标准包装参考：100米/盘\n具体适用面料与压烫工艺窗口需通过来料实验验证确认。",
    });
    assert.deepEqual(clean, []);

    const risky = detectPublishLeakRisks({
      title: "SO-261208-01 复盘案例",
      summary: "客户名称：极地户外，默认系数 1.25",
      body: "该供应商进价较优惠，整幅 25 元/㎡，联系人张工 13800001234。",
    });
    assert.equal(risky.length, 5);
    assert.deepEqual(
      risky.map((r) => r.label),
      ["内部业务单号", "成本/加价术语", "疑似手机号", "往来方/联系人称谓", "具体计价金额"],
    );
    assert.equal(risky.filter((r) => r.level === "high").length, 4);
  });

  test("官网发布排版编码与轻 Markdown 解析：白名单封面校验、表格及警示框解析", () => {
    const encoded = encodePublishBodyWithCover("## 温压基准\n\n热风温度是关键。\n", "mesh-seam-tape");
    assert.ok(encoded.startsWith("[[cover:mesh-seam-tape]]\n"));
    const extracted = extractPublishCoverAndBody(encoded);
    assert.equal(extracted.coverKey, "mesh-seam-tape");
    assert.equal(extracted.cleanBody, "## 温压基准\n\n热风温度是关键。");

    const blockedExternal = encodePublishBodyWithCover("正文内容", "https://evil.example.com/a.jpg");
    assert.equal(blockedExternal, "正文内容");

    const parsed = parseKnowledgeMarkdown([
      "核心工程结论导语。",
      "",
      "## 工艺窗口",
      "温度与车速需协同调整。",
      "- 热风温度 370 °C",
      "- 压力 2.8 kgf/cm² (0.28 MPa)",
      "",
      "| 参数项 | 热风压胶 (热风口) | 单位 |",
      "| --- | --- | --- |",
      "| 喷嘴温度 | 360-380 | °C |",
      "",
      "> [!WARN] 强防泼水注意事项",
      "> 需先行来料试压核对表面张力。",
    ].join("\n"));

    assert.deepEqual(parsed.introParagraphs, ["核心工程结论导语。"]);
    assert.equal(parsed.sections.length, 1);
    assert.equal(parsed.sections[0].heading, "工艺窗口");
    assert.deepEqual(parsed.sections[0].bullets, ["热风温度 370 °C", "压力 2.8 kgf/cm² (0.28 MPa)"]);
    assert.deepEqual(parsed.sections[0].table?.headers, ["参数项", "热风压胶 (热风口)", "单位"]);
    assert.deepEqual(parsed.sections[0].table?.rows, [["喷嘴温度", "360-380", "°C"]]);
    assert.equal(parsed.sections[0].callout?.tone, "warn");
    assert.equal(parsed.sections[0].callout?.title, "强防泼水注意事项");
  });
});
