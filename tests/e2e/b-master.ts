import { mcQuoteFixture } from "../../prisma/quote-fixtures";
import * as XLSX from "xlsx";
import type { HTMLElement } from "node-html-parser";
import { check, expect, moduleStart } from "../client";

/** 工厂列表里某个工厂那一行的"删除"表单（工厂名在输入框里，不是文字） */
const factoryDelete = (name: string) => (f: HTMLElement) => f.text.trim() === "删除" && (f.parentNode as HTMLElement).querySelector("input[name=name]")?.getAttribute("value") === name;
import { boss, li, db, ids } from "./ctx";

/** 产品价格、客户 / 工厂 / 供应商 */
export async function runMaster() {
  const I = await ids();

  moduleStart("M04 产品与价格");
  await check("产品列表：统一行业大类分组 + 区间型号检索（MC-305）+ 大小写不敏感", async () => {
    const p = await boss.get("/products");
    expect(p.text.includes("7 个系列"), p.text.slice(0, 60));
    expect(p.text.includes("三层网布胶带") && p.text.includes("热熔双面胶·单面胶"), "缺少统一行业标准大类");
    expect(p.text.includes("¥0.26 ~ ¥0.42"), "老板视图应直接展示表价区间");
    const q = await boss.get("/products?q=MC-301");
    expect(q.text.includes("三层网布热封胶带") && q.text.includes("1 个系列"), "搜索 MC-301 没找到");
    const qMid = await boss.get("/products?q=MC-305");
    expect(qMid.text.includes("三层网布热封胶带") && qMid.text.includes("1 个系列"), "搜索区间中间型号 MC-305 没找到");
    const qLower = await boss.get("/products?q=mc-305");
    expect(qLower.text.includes("三层网布热封胶带") && qLower.text.includes("1 个系列"), "小写搜索 mc-305 没找到");
    const cmdk = await boss.json<{ items: { kind: string; title: string }[] }>("/api/search?q=mc-305");
    expect(cmdk.status === 200 && cmdk.data.items.some((x) => x.kind === "产品系列" && x.title.includes("三层网布热封胶带")), "全局 Cmd+K 搜索 mc-305 未命中产品系列");
    return "MC-301 / MC-305 / mc-305 及全局 Cmd+K 均精确命中";
  });
  await check("快速查价 API：精确查表 / 非标整幅推算 / 最小宽度 / 客户专属系数 + 业务员权限隔离", async () => {
    const exact = await boss.json<{ quote: { source: string; listPrice?: number; markup?: number; suggestedPrice: number; totalAmount: number; grossProfit?: number } }>(
      `/api/products/quote?seriesId=${I.s301}&thickness=0.25&width=12&taxIncluded=1&qty=1000&unit=米`,
    );
    expect(
      exact.status === 200 &&
        exact.data.quote.source === "价格表" &&
        exact.data.quote.listPrice === 0.32 &&
        exact.data.quote.markup === 1.25 &&
        exact.data.quote.suggestedPrice === 0.4 &&
        exact.data.quote.totalAmount === 400 &&
        exact.data.quote.grossProfit === 80,
      `精确查价结果异常：${JSON.stringify(exact.data.quote)}`,
    );

    const nonStd = await boss.json<{ quote: { source: string; listPrice?: number } }>(
      `/api/products/quote?seriesId=${I.s301}&thickness=0.25&width=21&taxIncluded=0&qty=100&unit=米`,
    );
    expect(nonStd.status === 200 && nonStd.data.quote.source === "整幅价推算" && nonStd.data.quote.listPrice === 0.525, `非标宽度推算异常：${JSON.stringify(nonStd.data.quote)}`);

    const yy42 = await db.productSeries.findFirstOrThrow({ where: { name: { contains: "42/43" } } });
    const minW = await boss.json<{ quote: { source: string; listPrice?: number } }>(
      `/api/products/quote?seriesId=${yy42.id}&thickness=0.32&width=10&taxIncluded=1`,
    );
    expect(minW.status === 200 && minW.data.quote.source === "最小宽度计价" && minW.data.quote.listPrice === 0.42, `最小宽度计价异常：${JSON.stringify(minW.data.quote)}`);

    const cust = await boss.json<{ quote: { markup?: number; markupSource?: string; suggestedPrice: number } }>(
      `/api/products/quote?seriesId=${I.s481}&customerId=${I.hy}&thickness=0.15&width=18&taxIncluded=1`,
    );
    expect(cust.status === 200 && cust.data.quote.markup === 1.3 && cust.data.quote.markupSource === "客户专属", `客户专属系数未生效：${JSON.stringify(cust.data.quote)}`);

    // 业务员查价：仅返回参考售价，绝不泄露表价、系数、毛利与整幅成本价
    const salesQuote = await li.json<{ quote: Record<string, unknown>; matrixRows: Record<string, unknown>[] }>(
      `/api/products/quote?seriesId=${I.s301}&thickness=0.25&width=21&taxIncluded=0&qty=1000&unit=米`,
    );
    expect(
      salesQuote.status === 200 &&
        Number(salesQuote.data.quote.suggestedPrice) > 0 &&
        !("listPrice" in salesQuote.data.quote) &&
        !("markup" in salesQuote.data.quote) &&
        !("grossProfit" in salesQuote.data.quote) &&
        !String(salesQuote.data.quote.note ?? "").includes("25 元/㎡") &&
        salesQuote.data.matrixRows.every((r) => !("listPrice" in r)),
      `业务员查价接口泄露成本字段：${JSON.stringify(salesQuote.data.quote)}`,
    );
    const salesList = await li.get("/products");
    expect(salesList.text.includes("参考售价") && !salesList.text.includes("默认加价系数") && salesList.text.includes("¥0.325 ~ ¥0.525"), "业务员列表应展示参考售价而非原表价");
    return "精确/非标/最小宽度/客户专属系数全通，业务员零成本泄露";
  });
  await check("改价：保存后生效，并留下调价记录（谁、何时、从多少到多少）", async () => {
    const e = await db.priceEntry.findFirstOrThrow({ where: { seriesId: I.s208, thickness: 0.1, width: 20 } });
    const r = await boss.submit(`/products/${I.s208}`, (f) => f.querySelector("input[name=priceTax]")?.getAttribute("value") === String(e.priceTax) && f.parentNode!.parentNode!.text.includes("20mm") && f.text.includes("保存"), { priceTax: "0.111", priceNoTax: "0.105" });
    const after = await db.priceEntry.findUniqueOrThrow({ where: { id: e.id } });
    const log = await db.priceChange.findFirst({ where: { priceEntryId: e.id }, orderBy: { id: "desc" } });
    expect(Number(after.priceTax) === 0.111 && log?.oldPriceTax.eq(e.priceTax) && log.newPriceTax.eq(0.111), `价格 ${after.priceTax}，记录 ${log?.oldPriceTax}→${log?.newPriceTax}`);
    expect(r?.text.includes("调价记录"), "页面没显示调价记录");
    return `${e.priceTax} → 0.111`;
  });
  await check("改价不影响已经下的订单（价格快照）", async () => {
    const it = await db.orderItem.findFirstOrThrow({ where: { modelCode: "MC-208", seriesId: I.s208 } });
    expect(Number(it.listPrice) !== 0.111 && it.listPrice != null, `订单里的价格表价变成了 ${it.listPrice}`);
    return `已下订单仍是 ${it.listPrice}`;
  });
  await check("整个系列按比例调价 +10%：每条都调并记日志", async () => {
    const before = await db.priceEntry.findMany({ where: { seriesId: I.s3108 }, orderBy: { id: "asc" } });
    await boss.submit(`/products/${I.s3108}`, "按比例调整全部价格", { pct: "10" });
    const after = await db.priceEntry.findMany({ where: { seriesId: I.s3108 }, orderBy: { id: "asc" } });
    expect(after.every((p, i) => Math.abs(Number(p.priceTax) - Math.round(Number(before[i].priceTax) * 1.1 * 1000) / 1000) < 1e-9), "有价格没按 10% 调");
    const logs = await db.priceChange.count({ where: { priceEntry: { seriesId: I.s3108 } } });
    expect(logs === before.length, `日志 ${logs} 条，应 ${before.length} 条`);
    return `${before.length} 条价格全部上调`;
  });
  let newSeries = 0;
  await check("新增系列 → 逐条加价格 → 重复规格被拦", async () => {
    const r = await boss.submit("/products/new", "创建系列", { supplierId: String(I.mc), name: "E2E 测试胶带", modelRange: "TT-01至TT-05", minWidth: "12", defaultMarkup: "1.3" });
    newSeries = Number(r?.url.match(/products\/(\d+)/)?.[1]);
    expect(newSeries > 0, `没有跳到新系列页：${r?.url} ${r?.err}`);
    await boss.submit(`/products/${newSeries}`, "添加", { thickness: "0.2", width: "18", priceTax: "0.6", priceNoTax: "0.57" });
    const dup = await boss.submit(`/products/${newSeries}`, "添加", { thickness: "0.2", width: "18", priceTax: "0.7" });
    expect(dup?.err?.includes("已有"), `重复规格没被拦：${dup?.err}`);
    const noPrice = await boss.submit(`/products/${newSeries}`, "添加", { thickness: "0.2", width: "19" });
    expect(noPrice?.err?.includes("含税价"), `没填价格没被拦：${noPrice?.err}`);
  });
  await check("按整幅价批量生成：30 元/㎡、税率 6%、宽 10-12,15 → 4 条，金额正确", async () => {
    const r = await boss.submit(`/products/${newSeries}`, "批量生成", { thickness: "0.3", pricePerSqm: "30", taxRate: "6", widths: "10-12,15" });
    expect(r?.msg?.includes("新增 4 条"), `${r?.msg ?? r?.err}`);
    const p = await db.priceEntry.findFirstOrThrow({ where: { seriesId: newSeries, thickness: 0.3, width: 10 } });
    expect(Number(p.priceNoTax) === 0.3 && Number(p.priceTax) === 0.318, `0.3×10：不含税 ${p.priceNoTax} 含税 ${p.priceTax}`);
    const fw = await db.fullWidthPrice.findFirst({ where: { seriesId: newSeries, thickness: 0.3 } });
    expect(fw?.pricePerSqm.eq(30), "整幅价没保存");
    const again = await boss.submit(`/products/${newSeries}`, "批量生成", { thickness: "0.3", pricePerSqm: "40", taxRate: "6", widths: "10,11" });
    expect(again?.msg?.includes("跳过已有 2 条"), `不勾覆盖时应跳过已有：${again?.msg}`);
  });
  await check("停用系列：录单页不再出现；重新启用后恢复", async () => {
    await boss.submit(`/products/${newSeries}`, "停用");
    expect(!(await boss.get("/orders/new")).html.includes("E2E 测试胶带"), "停用后录单页还能选到");
    expect(!(await boss.get("/products")).text.includes("E2E 测试胶带"), "停用后列表默认还显示");
    await boss.submit(`/products/${newSeries}`, "重新启用");
    expect((await boss.get("/orders/new")).html.includes("E2E 测试胶带"), "启用后录单页选不到");
  });
  await check("用过的系列不能删除；没用过的可以删除", async () => {
    const used = await boss.submit(`/products/${I.s301}`, "删除系列");
    expect(used?.err?.includes("不能删除"), `用过的系列被删了：${used?.url}`);
    const tmp = await boss.submit("/products/new", "创建系列", { supplierId: String(I.mc), name: "E2E 临时系列" });
    const id = Number(tmp?.url.match(/products\/(\d+)/)?.[1]);
    const del = await boss.submit(`/products/${id}`, "删除系列");
    expect(del?.url === "/products" && !(await db.productSeries.findUnique({ where: { id } })), "没用过的系列删不掉");
  });
  await check("下载导入模板：是合法的 Excel，表头 13 列", async () => {
    const d = await boss.download("/api/products/template");
    const wb = XLSX.read(d.buf);
    const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 });
    expect(d.status === 200 && rows[1].length === 13 && rows[1][0] === "系列名称", `表头：${rows[1]?.slice(0, 3)}`);
  });
  await check("导入报价单：先预览（调价 / 新增 / 不变），确认后才写入并记调价", async () => {
    const H = ["系列名称", "报价单分类", "型号", "计价单位（米/平方米）", "厚度mm", "宽度mm", "幅宽说明", "含税价", "不含税价", "整幅价", "最小计价宽度", "每盘米数", "备注"];
    const aoa = [["说明"], H,
      ["三层网布热封胶带", "三层网布胶带", "MC-301至MC-319", "米", 0.25, 10, "", 0.27, 0.26, 25, "", 100, ""],
      ["三层网布热封胶带", "三层网布胶带", "MC-301至MC-319", "米", 0.25, 12, "", 0.32, 0.3, 25, "", 100, ""],
      ["三层网布热封胶带", "三层网布胶带", "MC-301至MC-319", "米", 0.25, 21, "", 0.58, 0.55, 25, "", 100, ""],
      ["E2E 导入新品", "新品", "MC-901至MC-903", "米", 0.15, 15, "", 0.7, 0.66, 44, 12, 100, ""]];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "报价单");
    const file = new File([XLSX.write(wb, { type: "buffer", bookType: "xlsx" })], "新报价.xlsx");
    const before = await db.priceEntry.findFirstOrThrow({ where: { seriesId: I.s301, thickness: 0.25, width: 10 } });
    const preview = await boss.submit("/products/import", "解析并预览", { supplierId: String(I.mc), file });
    expect(preview?.text.includes("新系列 1") && preview.text.includes("新增价格 2") && preview.text.includes("调价 1") && preview.text.includes("不变 1"), `预览：${preview?.text.match(/新系列 \d+.{0,40}/)?.[0] ?? preview?.err}`);
    expect((await db.priceEntry.findUniqueOrThrow({ where: { id: before.id } })).priceTax.eq(before.priceTax), "预览阶段就改了价格");
    const done = await boss.submitOn(preview!, "确认导入");
    expect(done?.msg?.includes("新系列 1 个") && done.msg.includes("调价 1 条"), `${done?.msg ?? done?.err}`);
    const after = await db.priceEntry.findUniqueOrThrow({ where: { id: before.id } });
    expect(Number(after.priceTax) === 0.27 && (await db.priceChange.count({ where: { priceEntryId: before.id } })) === 1, "调价没生效或没记录");
    const again = await boss.submitOn(preview!, "确认导入");
    expect(again?.msg?.includes("已经导入过"), "同一份预览重复确认，被导入了两次");
    return "预览：新系列 1、新增 2、调价 1、不变 1；重复确认被拦";
  });
  await check("导入：非 Excel / 识别不了的文件有提示，不写入", async () => {
    const n = await db.productSeries.count();
    const bad = await boss.submit("/products/import", "解析并预览", { supplierId: String(I.mc), file: new File([Buffer.from("不是表格")], "a.xlsx") });
    expect(!!bad?.err, "坏文件没有提示");
    const none = await boss.submit("/products/import", "解析并预览", { supplierId: "", file: new File([new Uint8Array(mcQuoteFixture())], "mc.xlsx") });
    expect(none?.err?.includes("请选择供应商"), `没选供应商：${none?.err}`);
    expect((await db.productSeries.count()) === n, "坏文件导入后系列数变了");
  });
  await check("重新导入合成 MC 报价单：保留未改项并识别已调价项", async () => {
    const preview = await boss.submit("/products/import", "解析并预览", { supplierId: String(I.mc), file: new File([new Uint8Array(mcQuoteFixture())], "合成报价单.xlsx") });
    const same = Number(preview?.text.match(/不变 (\d+)/)?.[1]);
    const changed = Number(preview?.text.match(/调价 (\d+)/)?.[1]);
    expect(same === 3 && changed === 4, `不变 ${same}，调价 ${changed}`);
    return `不变 ${same} 条，调价 ${changed} 条（前面测试改过的）`;
  });

  moduleStart("M05 客户、工厂、供应商");
  let cid = 0;
  await check("新建客户（带联系人）→ 编辑结算方式", async () => {
    const r = await boss.submit("/customers/new", "保存", { name: "E2E 客户", settlement: "月结", termDays: "45", contactName: "王先生", contactPhone: "13900000000" });
    cid = Number(r?.url.match(/customers\/(\d+)/)?.[1]);
    expect(cid > 0 && r!.text.includes("王先生"), `新建失败：${r?.url}`);
    await boss.submit(`/customers/${cid}`, (f) => !!f.querySelector("select[name=settlement]"), { name: "E2E 客户（改名）", settlement: "按单结" });
    const c = await db.customer.findUniqueOrThrow({ where: { id: cid } });
    expect(c.name === "E2E 客户（改名）" && c.settlement === "按单结", `实际 ${c.name} / ${c.settlement}`);
  });
  await check("客户名称必填", async () => {
    const n = await db.customer.count();
    await boss.submit("/customers/new", "保存", { name: "" });
    expect((await db.customer.count()) === n, "空名称也建了客户");
  });
  await check("加联系人、新建并关联工厂、编辑工厂、解除关联", async () => {
    await boss.submit(`/customers/${cid}`, (f) => !!f.querySelector("input[name=wechat]"), { name: "李小姐", phone: "13700000000", wechat: "li-wx" });
    await boss.submit(`/customers/${cid}`, (f) => !!f.querySelector("select[name=factoryId]"), { name: "E2E 工厂", address: "测试路 1 号", contact: "赵师傅" });
    const f = await db.factory.findFirstOrThrow({ where: { name: "E2E 工厂" } });
    const ed = await boss.submit("/customers", (x) => x.querySelector("input[name=name]")?.getAttribute("value") === "E2E 工厂", { name: "E2E 工厂（改名）", phone: "13600000000" });
    expect(ed?.msg?.includes("已保存工厂"), `${ed?.err}`);
    await boss.submit(`/customers/${cid}`, (x) => x.text.trim() === "移除");
    expect((await db.customerFactory.count({ where: { customerId: cid } })) === 0 && !!(await db.factory.findUnique({ where: { id: f.id } })), "移除应只解除关联，工厂资料保留");
    const del = await boss.submit("/customers", factoryDelete("E2E 工厂（改名）"));
    expect(del?.msg?.includes("工厂已删除"), `没用过的工厂删不掉：${del?.err}`);
  });
  await check("客户专属系数：设置后录单按专属系数算建议价", async () => {
    await boss.submit(`/customers/${cid}`, "设置", { seriesId: String(I.s301), markup: "1.5" });
    const saved = await boss.saveOrder("/orders/new", { customerId: cid, dueDate: "2027-01-10" }, [{ modelCode: "MC-305", seriesId: I.s301, thickness: 0.3, width: 15, color: "黑", qty: 100, price: 0.63 }]);
    const o = await db.order.findFirstOrThrow({ where: { customerId: cid }, include: { items: true } });
    expect(o.items[0].markup === 1.5 && Number(o.items[0].suggestedPrice) === 0.63 && Number(o.items[0].listPrice) === 0.42, `系数 ${o.items[0].markup}，建议价 ${o.items[0].suggestedPrice}（${saved.err ?? ""}）`);
    return "表价 0.42 × 1.5 = 0.63";
  });
  await check("有订单的客户不能删除，并说明原因；用过的工厂不能删除", async () => {
    const r = await boss.submit(`/customers/${cid}`, "删除客户");
    expect(r?.err?.includes("1 条订单"), `有订单的客户被删了：${r?.url} ${r?.err}`);
    const f = await boss.submit("/customers", factoryDelete("东莞誉丰制衣"));
    expect(f?.err?.includes("不能删除"), `用过的工厂被删了：${f?.msg}`);
  });
  await check("没有业务记录的客户可以删除（联系人一起删）", async () => {
    const r = await boss.submit("/customers/new", "保存", { name: "E2E 可删客户", contactName: "临时" });
    const id = Number(r?.url.match(/customers\/(\d+)/)?.[1]);
    const d = await boss.submit(`/customers/${id}`, "删除客户");
    expect(d?.url.startsWith("/customers") && !(await db.customer.findUnique({ where: { id } })) && (await db.customerContact.count({ where: { customerId: id } })) === 0, "删除不干净");
  });
  await check("新建供应商（带地址、返点规则）→ 编辑", async () => {
    await boss.submit("/suppliers/new", "保存", { name: "E2E 供应商", address: "佛山市测试路 9 号", contact: "李工", rebateRule: "当月销售总额1万元以上--5万元以下按9.5折计算" });
    const s = await db.supplier.findFirstOrThrow({ where: { name: "E2E 供应商" } });
    expect(s.address === "佛山市测试路 9 号", "地址没保存");
    await boss.submit(`/suppliers/${s.id}`, "保存", { phone: "0757-1234567" });
    expect((await db.supplier.findUniqueOrThrow({ where: { id: s.id } })).phone === "0757-1234567", "编辑没生效");
  });
  await check("业务员可维护客户，但无法删除客户", async () => {
    const r = await li.submit("/customers/new", "保存", { name: "E2E 业务员建的客户" });
    const id = Number(r?.url.match(/customers\/(\d+)/)?.[1]);
    const d = await li.submit(`/customers/${id}`, "删除客户");
    expect(!d && !!(await db.customer.findUnique({ where: { id } })), "业务员不应看到删除入口，客户应保留");
  });
}
