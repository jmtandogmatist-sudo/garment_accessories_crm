import { Session, check, expect, inRow, moduleStart } from "../client";
import { boss, li, db, ids, order, dayOffset } from "./ctx";
import { newOrder, advance, arrive, ship } from "./c-orders";

export async function runOperational() {
  moduleStart("M19 P1/P2 业务验收");
  const I = await ids();
  const tape = { modelCode: "MC-305", seriesId: I.s301, thickness: 0.3, width: 15, color: "黑", mismatchReason: "本批按客户书面选型单执行" };
  const success = (r: Awaited<ReturnType<Session["submit"]>>) => expect(r?.status === 200 && !r.err, r?.err ?? `HTTP ${r?.status ?? "无表单"}`);

  await check("客户确认内容按发送版本冻结，改版保留旧 PNG 和在线确认依据", async () => {
    const id = await newOrder(I.sd, [{ ...tape, qty: 1200, price: 0.515 }], { poNo: "JG-AC-1203-A" });
    await advance(id, "待客户确认");
    const confirmPage = `/orders/${id}/confirm`;
    const a = await boss.get(confirmPage);
    expect(a.text.includes("JG-AC-1203-A") && a.text.includes("第 1 版"), "初版未归档");
    const token = (await boss.get(`/orders/${id}`)).html.match(/\/confirm\/([A-Za-z0-9_.-]{20,})/)?.[1];
    expect(token, "缺少客户确认链接");
    const anon = new Session("收货工厂");
    success(await anon.submit(`/confirm/${token}`, f => !!f.querySelector("input[name=confirmedBy]"), { confirmedBy: "周主管", confirmNote: "1200 米可按期收货" }));
    const first = await db.orderConfirmation.findUniqueOrThrow({ where: { orderId_version: { orderId: id, version: 1 } } });
    expect(first.confirmedBy === "周主管" && first.channel === "在线确认" && first.confirmedAt, "确认记录未写入已发版本");
    await boss.submit(`/orders/${id}`, "变更订单", { reason: "客户追加 300 米" });
    await boss.saveOrder(`/orders/${id}/edit`, { customerId: I.sd, dueDate: dayOffset(12), poNo: "JG-AC-1203-B" }, [{ ...tape, qty: 1500, price: 0.515 }]);
    await advance(id, "待客户确认");
    const old = await boss.get(`${confirmPage}?version=1`);
    const current = await boss.get(confirmPage);
    expect(old.text.includes("JG-AC-1203-A") && !old.text.includes("JG-AC-1203-B") && current.text.includes("JG-AC-1203-B") && current.text.includes("第 2 版"), "改版覆盖旧确认单");
    const png = await boss.download(`/api/orders/${id}/confirm-image?version=1`);
    expect(png.status === 200 && png.type.includes("image/png") && png.size > 1000, "旧版本图片无法导出");
    expect((await anon.get(`/confirm/${token}`)).text.includes("旧链接已自动作废"), "旧在线确认链接未失效");
  });

  await check("以 6 位单价计费，三批各发 1 米的对账尾差自动归零", async () => {
    const id = await newOrder(I.hy, [{ ...tape, qty: 3, price: 0.335001 }], { poNo: "HY-RD-1203" });
    await advance(id, "已下采购");
    await arrive(id);
    const o = await order(id);
    const item = o.items[0];
    for (let i = 0; i < 3; i++) success(await ship(id, { [item.id]: 1 }));
    const p = `/finance/statements/new?party=customer&id=${I.hy}&start=${dayOffset(0)}&end=${dayOffset(0)}&orderNos=${o.no}`;
    success(await boss.submit(p, "生成对账单", { orderNos: o.no }));
    const lines = await db.statementLine.findMany({ where: { orderId: id }, orderBy: { id: "asc" }, include: { statement: true } });
    expect(item.price.eq("0.335001") && item.amount.eq("1.01") && lines.length === 3 && lines.every(l => l.unitPrice?.eq("0.335001")) && lines[0].statement.amount.eq("1.01"), `批次明细 ${lines.map(x => x.amount)}`);
    return lines.map(l => l.amount.toFixed(2)).join(" + ") + " = 1.01 元";
  });

  await check("供应商按实际到货日结算，待检批次排除、放行后纳入当期", async () => {
    const supplierName = "南川功能辅料有限公司";
    success(await boss.submit("/suppliers/new", "保存", { name: supplierName, contact: "许经理", address: "江苏省苏州市吴江区" }));
    const supplier = await db.supplier.findFirstOrThrow({ where: { name: supplierName } });
    const id = await newOrder(I.hy, [{ ...tape, qty: 2000, price: 0.58 }], { supplierId: supplier.id, shipMode: "经我方仓库" });
    await advance(id, "已下采购");
    const po = (await order(id)).purchases[0];
    const pi = po.items[0];
    success(await boss.submit(`/purchases/${po.id}`, "保存", { [`cost_${pi.id}`]: "0.3985" }));
    const yesterday = dayOffset(-1);
    const today = dayOffset(0);
    const p = `/orders/${id}`;
    for (const [date, qty, lot] of [[yesterday, "800", "NC-1202-7"], [today, "1200", "NC-1203-2"]]) {
      success(await boss.submit(p, "登记到仓", { date, [`arr_${pi.id}`]: qty, [`supplierLot_${pi.id}`]: lot }));
    }
    const preview = (date: string) => `/finance/statements/new?party=supplier&id=${supplier.id}&start=${date}&end=${date}`;
    const blocked = await boss.get(preview(yesterday));
    expect(!blocked.text.includes("NC-1202-7"), "待检到货进入对账预览");
    success(await boss.submit(p, inRow("合格放行", "NC-1202-7"), { inspectionStatus: "合格", inspectionNote: "来料抽检 IQC-012，外观及胶条宽度合格" }));
    const statement = await boss.submit(preview(yesterday), "生成对账单");
    success(statement);
    const st = await db.statement.findUniqueOrThrow({ where: { id: Number(statement!.url.split("/").at(-1)) }, include: { lines: true } });
    expect(st.lines.length === 1 && st.lines[0].qty === 800 && st.amount.eq("318.80") && st.lines[0].purchaseReceiptId && !(await boss.get(preview(today))).text.includes("NC-1203-2"), "已放行与未放行批次未按实际日期分开结算");
    return `${st.no} · 800 米 × 0.3985 = 318.80 元`;
  });

  await check("内部编码、客户别名、供方别名与 120 米/盘规格贯通至采购单", async () => {
    const path = "/products/specs";
    const base = { seriesId: String(I.s301), unit: "盘", metersPerRoll: "120", modelCode: "MC-305", thickness: "0.3", width: "15", color: "黑" };
    success(await boss.submit(path, "保存内部规格", { ...base, code: "YF-305-15-BK-120" }));
    success(await boss.submit(path, "保存内部规格", { ...base, code: "YF-306-15-BK-120", modelCode: "MC-306" }));
    const sku = await db.productSpec.findUniqueOrThrow({ where: { code: "YF-305-15-BK-120" } });
    const alt = await db.productSpec.findUniqueOrThrow({ where: { code: "YF-306-15-BK-120" } });
    success(await boss.submit(path, inRow("新增往来别名", sku.code), { party: `customer:${I.hy}`, alias: "HY-JD-15B" }));
    success(await boss.submit(path, inRow("新增往来别名", sku.code), { party: `supplier:${I.mc}`, alias: "JT-305B15" }));
    success(await boss.submit(path, inRow("保存规格规则", sku.code), { substituteId: String(alt.id), useConditions: "同款黑色三层面料，客户书面确认后可替代", active: "1" }));
    const id = await newOrder(I.hy, [{ ...tape, productSpecId: sku.id, qty: 2, unit: "盘", price: 0.548 }]);
    const o = await order(id);
    expect(o.items[0].meters === 240 && o.items[0].amount.eq("131.52") && o.items[0].customerAlias === "HY-JD-15B", "规格换算或客户别名未保存");
    await advance(id, "已下采购");
    const pi = (await order(id)).purchases[0].items[0];
    expect(pi.supplierAlias === "JT-305B15" && (await boss.get(`/purchases/${pi.purchaseId}`)).text.includes("JT-305B15"), "供方单据缺少别名");
    for (const alias of ["HY-JD-15B", "JT-305B15", sku.code]) expect((await boss.get(`/orders?tab=全部&q=${alias}`)).text.includes(o.no), `不能按 ${alias} 反查`);
    const before = await db.order.count();
    await boss.saveOrder("/orders/new", { customerId: I.hy, dueDate: dayOffset(10) }, [{ ...tape, modelCode: "MC-306", productSpecId: alt.id, substituteFromId: sku.id, qty: 1, unit: "盘", price: 0.55 }]);
    expect(await db.order.count() === before, "无依据的替代规格可以录单");
    const altOrder = await newOrder(I.hy, [{ ...tape, modelCode: "MC-306", productSpecId: alt.id, substituteFromId: sku.id, substitutionNote: "采购授权单 HY-1203-07 同意替代", qty: 1, unit: "盘", price: 0.55 }]);
    expect((await order(altOrder)).items[0].substituteFor === sku.code, "替代关系没有记录到订单");
    return `${o.no} · 2 盘 = 240 米`;
  });

  await check("结构化工艺记录发布两版，未通过验证拦截发布，历史快照保留", async () => {
    const test = await db.testItem.findFirstOrThrow({ where: { name: { startsWith: "耐静水压" } } });
    const created = await boss.submit("/experiments/new", "保存实验", { customerId: String(I.hy), fabric: "三层防水复合面料（试产 A17）", modelCode: "MC-305", tests: [String(test.id)] });
    success(created);
    const path = created!.url;
    const id = Number(path.split("/").at(-1));
    const t = await db.experimentTest.findFirstOrThrow({ where: { experimentId: id } });
    const input = {
      requirementSource: "HY A17 技术要求 Rev.3；洗后耐静水压 ≥ 8000 mmH₂O",
      sample: "面料 HY-F-1203B；三层平接缝；A17-01/02/03", tapeLot: "MC305-G261123B", equipment: "热风压胶机 HN-03；喷嘴 20mm",
      temperature: "360–380", pressure: "0.25–0.30 MPa", speed: "4.5–5.0",
      protocol: "委托试验作业单 LAB-HY-17 Rev.1；按约定洗 5 次，晾干并调湿后测量",
      evidence: "A17-01/02/03 各为 8300、8500、8400 mmH₂O；限值 8000",
      scope: "HY A17 样衣；同批三层面料与同接缝；首批 50 件",
      revalidation: "面料批次、胶条批次、设备、喷嘴或洗涤条件变化复验；试产终检通过后量产",
    };
    success(await boss.submit(path, "保存工艺验证记录", input));
    success(await boss.submit(path, "保存本页修改", { conclusion: "通过", [`ver_${t.id}`]: "不通过", [`res_${t.id}`]: "试样未达标" }));
    const blocked = await boss.submit(path, "形成确认方案");
    expect(blocked?.err?.includes("登记通过结果"), blocked?.err ?? "未通过仍发布了工艺方案");
    success(await boss.submit(path, "保存本页修改", { conclusion: "通过", [`ver_${t.id}`]: "通过", [`res_${t.id}`]: "8300 / 8500 / 8400 mmH₂O" }));
    success(await boss.submit(path, "形成确认方案"));
    success(await boss.submit(path, "保存工艺验证记录", { ...input, speed: "4.6–4.9" }));
    success(await boss.submit(path, "发布新版工艺方案"));
    const rows = await db.scheme.findMany({ where: { experimentId: id }, orderBy: { version: "asc" } });
    expect(rows.length === 2 && !rows[0].active && rows[1].active && rows[1].supersedesId === rows[0].id && JSON.stringify(rows[0].processSnapshot).includes("4.5–5.0") && JSON.stringify(rows[1].processSnapshot).includes("4.6–4.9"), "工艺版本关系或快照内容错误");
  });

  await check("订单提醒分派，负责人提交，分派人退回并复验，保留处理记录", async () => {
    const id = await newOrder(I.hy, [{ ...tape, qty: 740, price: 0.52 }], { salesId: I.uLi, dueDate: dayOffset(-2) });
    const source = `/tasks?source=overdue:${id}`;
    success(await boss.submit(source, "确认分派", { ownerId: String(I.uLi), dueDate: dayOffset(-1) }));
    success(await boss.submit(source, "确认分派", { ownerId: String(I.uLi), dueDate: dayOffset(-1) }));
    const tasks = await db.workTask.findMany({ where: { sourceKey: `overdue:${id}` } });
    expect(tasks.length === 1, "重复分派生成了多个在办任务");
    const path = `/tasks?id=${tasks[0].id}`;
    expect((await boss.get("/tasks?view=逾期")).text.includes((await order(id)).no), "看板逾期任务缺失");
    success(await li.submit(path, "开始处理", { transition: "开始处理" }));
    success(await li.submit(path, "提交验证", { transition: "提交验证", note: "已确认首批 400 米到仓，等补交期凭证" }));
    success(await boss.submit(path, "退回处理", { transition: "退回处理", note: "补传供应商书面交期" }));
    success(await li.submit(path, "提交验证", { transition: "提交验证", note: "供方交期确认单 XB-1203-12，余量 340 米明日到仓" }));
    success(await boss.submit(path, "验证通过", { transition: "验证通过", note: "已核对承诺单与采购数量" }));
    const verified = await db.workTask.findUniqueOrThrow({ where: { id: tasks[0].id }, include: { events: true } });
    expect(verified.status === "已验证" && verified.verifiedAt && verified.verifiedBy && verified.events.length === 6, "任务缺少完整处理记录");
  });
}
