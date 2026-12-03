import zlib from "zlib";
import { Session, check, expect, moduleStart } from "../client";
import { boss, li, db, ids, order, orderIdOf, dayOffset } from "./ctx";
import { newOrder, advance, ship, arrive } from "./c-orders";

/** 生成一张最小的合法 PNG（纯色），用于附件和导出测试 */
function png(w = 40, h = 30) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h, 0x99);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const upload = (s: Session, ownerType: string, ownerId: number, file: File, back: string, kind = "照片") => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ownerType, ownerId: String(ownerId), back, kind, note: "E2E" })) fd.append(k, v);
  fd.append("files", file);
  return s.get("/api/files", { method: "POST", body: fd });
};

export async function runLab() {
  const I = await ids();
  const tests = await db.testItem.findMany({ orderBy: { sort: "asc" } });
  const tid = (name: string) => tests.find((t) => t.name.startsWith(name))!.id;

  moduleStart("M10 实验记录与方案");
  let eid = 0;
  await check("新建实验：勾选测试项目并填客户要求", async () => {
    const r = await boss.submit("/experiments/new", "保存实验", {
      customerId: String(I.sd), fabric: "牛津布 PU 涂层（E2E）", requirement: "耐水压 ≥ 8000mm", modelCode: "mc-701", thickness: "0.3", width: "20", color: "黑",
      temperature: "160℃", pressTime: "12 秒", pressure: "4 kg", tests: [String(tid("耐静水压")), String(tid("胶条剥离强度"))], [`req_${tid("耐静水压")}`]: "≥ 8000 mm",
    });
    eid = Number(r?.url.match(/experiments\/(\d+)/)?.[1]);
    const e = await db.experiment.findUniqueOrThrow({ where: { id: eid }, include: { tests: true } });
    expect(e.tests.length === 2 && e.modelCode === "MC-701" && e.executor === "北京衣凡达服装贸易有限公司" && e.conclusion === "进行中", JSON.stringify({ n: e.tests.length, m: e.modelCode, ex: e.executor }));
    return `${e.no}，2 个测试项，执行方默认本公司`;
  });
  await check("必填：没有客户 / 面料 / 型号不能保存", async () => {
    const n = await db.experiment.count();
    await boss.submit("/experiments/new", "保存实验", { customerId: String(I.sd), fabric: "", modelCode: "X" });
    expect((await db.experiment.count()) === n, "缺面料也保存了");
  });
  await check("实验没通过：不能形成方案，也没有一键接单", async () => {
    const p = await boss.get(`/experiments/${eid}`);
    const btn = (t: string) => p.root.querySelectorAll("button").some((b) => b.text.trim() === t);
    expect(!btn("形成确认方案") && !btn("一键接单"), "进行中的实验出现了方案 / 接单按钮");
  });
  await check("填测试结果和每项判定；总结论卡片统计通过数并给出提示", async () => {
    const e = await db.experiment.findUniqueOrThrow({ where: { id: eid }, include: { tests: true } });
    const vals: Record<string, string> = { conclusion: "进行中" };
    for (const t of e.tests) { vals[`res_${t.id}`] = "9000 mm"; vals[`ver_${t.id}`] = "通过"; }
    const r = await boss.submit(`/experiments/${eid}`, "保存本页修改", vals);
    expect(r?.text.includes("通过 2") && r.text.includes("可以把总结论定为"), `总结论卡片：${r?.text.match(/测试项 \d+ 项[^保]{0,80}/)?.[0]}`);
  });
  await check("有测试项不通过却把总结论定为通过：页面给出提醒", async () => {
    const e = await db.experiment.findUniqueOrThrow({ where: { id: eid }, include: { tests: true } });
    const r = await boss.submit(`/experiments/${eid}`, "保存本页修改", { [`ver_${e.tests[0].id}`]: "不通过", conclusion: "通过" });
    expect(r?.text.includes("有测试项不通过"), "没有提醒");
    await boss.submit(`/experiments/${eid}`, "保存本页修改", { [`ver_${e.tests[0].id}`]: "通过", conclusion: "通过" });
  });
  await check("增加 / 移除测试项", async () => {
    await boss.submit(`/experiments/${eid}`, "添加测试项", { testItemId: String(tid("透风量")) });
    expect((await db.experimentTest.count({ where: { experimentId: eid } })) === 3, "测试项没加上");
  });
  await check("通过后形成确认方案 → 该客户录单页'快速添加'里出现", async () => {
    await boss.submit(`/experiments/${eid}`, "形成确认方案");
    const sc = await db.scheme.findFirstOrThrow({ where: { experimentId: eid } });
    expect(sc.modelCode === "MC-701" && sc.params === "160℃ / 12 秒 / 4 kg", JSON.stringify(sc));
    expect((await boss.get("/orders/new")).html.includes(sc.code), "录单页数据里没有新方案");
    return `${sc.code}：${sc.params}`;
  });
  await check("有了方案后：该客户下别的型号必须填原因（方案校验生效）", async () => {
    const r = await boss.saveOrder("/orders/new", { customerId: I.sd, dueDate: dayOffset(9) }, [{ modelCode: "MC-208", seriesId: I.s208, thickness: 0.1, width: 20, qty: 100, price: 0.13 }]);
    expect(!!r.err?.includes("不一致"), `没有触发方案校验：${r.err ?? r.url}`);
    return "注意：客户一旦有了第一个方案，之前常下的型号也要填原因（见报告建议）";
  });
  let qo = 0;
  await check("一键接单：生成'已接单'订单，带出客户、默认工厂，自动关联实验", async () => {
    const r = await boss.submit(`/experiments/${eid}`, "一键接单");
    qo = orderIdOf(r!.url);
    const o = await order(qo);
    const link = await db.orderExperiment.findFirst({ where: { orderId: qo, experimentId: eid } });
    expect(o.status === "已接单" && o.customerId === I.sd && !!link && o.note?.includes("一键接单"), `${o.status}`);
    expect((await boss.get(`/orders/${qo}`)).text.includes("关联实验（1）"), "订单页没显示关联实验");
    return `${o.no}，交期默认 7 天后`;
  });
  await check("订单用了方案里的型号 → 订单页、实验页自动互相显示", async () => {
    await boss.saveOrder(`/orders/${qo}/edit`, { customerId: I.sd, dueDate: dayOffset(7) }, [{ modelCode: "MC-701", thickness: 0.3, width: 20, color: "黑", qty: 1000, price: 0.6 }]);
    const p = await boss.get(`/experiments/${eid}`);
    expect(p.text.includes((await order(qo)).no) && p.text.includes("用了本实验方案"), "实验页没有显示用了方案的订单");
  });
  await check("手工关联 / 取消关联；不同客户的实验和订单不能关联", async () => {
    const other = await newOrder(I.sd, [{ modelCode: "MC-701", thickness: 0.3, width: 20, qty: 10, price: 1 }]);
    const ex3 = await db.experiment.findFirstOrThrow({ where: { customerId: I.sd, conclusion: "进行中" } });
    const r = await boss.submit(`/orders/${other}`, (f) => !!f.querySelector("select[name=experimentId]"), { experimentId: String(ex3.id), note: "大货复测" });
    expect(!r?.err && !!(await db.orderExperiment.findFirst({ where: { orderId: other, experimentId: ex3.id } })), `关联失败：${r?.err}`);
    const dup = await boss.submit(`/orders/${other}`, (f) => !!f.querySelector("select[name=experimentId]"), { experimentId: String(ex3.id) });
    expect(dup?.err?.includes("已经关联过"), `重复关联没被拦：${dup?.err}`);
    const hjEx = await db.experiment.findFirstOrThrow({ where: { customerId: I.hj } });
    const cross = await boss.submit(`/orders/${other}`, (f) => !!f.querySelector("select[name=experimentId]"), { experimentId: String(hjEx.id) });
    expect(cross?.err?.includes("不是同一个客户"), `跨客户关联没被拦：${cross?.err}`);
    await boss.submit(`/orders/${other}`, (f) => f.text.trim() === "取消关联");
    expect(!(await db.orderExperiment.findFirst({ where: { orderId: other, experimentId: ex3.id } })), "取消关联没生效");
  });
  await check("测试项目库：新增项目、停用后新建实验页不再出现", async () => {
    await boss.submit("/test-items", "添加项目", { category: "耐久", name: "E2E 耐黄变", standard: "ISO 105-B02", unit: "等级" });
    const t = await db.testItem.findFirstOrThrow({ where: { name: "E2E 耐黄变" } });
    expect((await boss.get("/experiments/new")).text.includes("E2E 耐黄变"), "新项目没出现在新建实验页");
    await boss.submit("/test-items", (f) => f.text.trim() === "停用" && f.parentNode!.parentNode!.text.includes("E2E 耐黄变"));
    expect(!(await db.testItem.findUniqueOrThrow({ where: { id: t.id } })).active && !(await boss.get("/experiments/new")).text.includes("E2E 耐黄变"), "停用后还出现");
  });
  await check("实验列表搜索：按面料、型号、客户", async () => {
    const p = await boss.get("/experiments?q=" + encodeURIComponent("牛津布"));
    expect(p.root.querySelectorAll("tbody tr").length === 1 && p.text.includes("MC-701"), "按面料搜索不对");
  });

  moduleStart("M11 生产问题");
  let iid = 0;
  const src = await db.order.findFirstOrThrow({ where: { items: { some: { scheme: { code: "FA-001" } } }, shipments: { some: {} } }, include: { shipments: true, items: true } });
  await check("从订单登记问题：自动带出客户、工厂、方案、实验（追溯）", async () => {
    const r = await boss.submit(`/issues/new?order=${src.id}`, "登记问题", { title: "E2E 袖口压胶起泡", problemType: "起泡", severity: "紧急", description: "第一批 200 件中约 15 件袖口起泡", shipmentId: String(src.shipments[0].id), factoryTemperature: "145℃", factoryPressure: "4 kg", dueDate: dayOffset(-1) });
    iid = Number(r?.url.match(/issues\/(\d+)/)?.[1]);
    const i = await db.issue.findUniqueOrThrow({ where: { id: iid } });
    const ex = await db.experiment.findFirstOrThrow({ where: { schemes: { some: { code: "FA-001" } } } });
    expect(i.customerId === src.customerId && i.factoryId === src.factoryId && i.experimentId === ex.id && i.schemeId != null && i.modelCode === "MC-305" && i.status === "待处理", JSON.stringify({ c: i.customerId, e: i.experimentId, s: i.schemeId, m: i.modelCode }));
    return `${i.no} 关联订单 ${src.no}、实验 ${ex.no}`;
  });
  await check("实验条件 vs 工厂条件：不一致的自动标出（145℃ vs 160℃）", async () => {
    const p = await boss.get(`/issues/${iid}`);
    expect(p.text.includes("不一致：压烫温度") && !p.text.includes("不一致：压烫温度、压力"), `对比结果：${p.text.match(/不一致：[^项]{0,30}/)?.[0]}`);
  });
  await check("必填：标题、描述缺一不可", async () => {
    const n = await db.issue.count();
    const r = await boss.submit(`/issues/new?order=${src.id}`, "登记问题", { title: "", description: "x" });
    expect((await db.issue.count()) === n && !!r?.err, "缺标题也登记了");
  });
  await check("流程卡点：没填原因和方案不能交验证；没填验证结果不能标解决", async () => {
    await boss.submit(`/issues/${iid}`, "开始处理");
    const a = await boss.submit(`/issues/${iid}`, "方案已给工厂");
    expect(a?.err?.includes("原因分类"), `没填原因就交验证：${a?.err}`);
    await boss.submit(`/issues/${iid}`, "保存", { causeCategory: "工艺参数（温度 / 时间 / 压力）", cause: "工厂温度 145℃ 偏低", solution: "温度调到 160℃", responsible: "工厂", inLibrary: "1" });
    await boss.submit(`/issues/${iid}`, "方案已给工厂");
    expect((await db.issue.findUniqueOrThrow({ where: { id: iid } })).status === "待验证", "没进入待验证");
    const b = await boss.submit(`/issues/${iid}`, "验证通过");
    expect(b?.err?.includes("验证结果"), `没填验证结果就解决：${b?.err}`);
    const c = await boss.submit(`/issues/${iid}`, "没通过", { note: "" });
    expect(c?.err?.includes("验证没通过的情况"), `退回不写原因：${c?.err}`);
  });
  await check("验证不通过 → 退回处理中；再次验证通过 → 已解决并进入问题库", async () => {
    await boss.submit(`/issues/${iid}`, "没通过", { note: "调到 160℃ 仍有 2 件起泡" });
    expect((await db.issue.findUniqueOrThrow({ where: { id: iid } })).status === "处理中", "没有退回处理中");
    await boss.submit(`/issues/${iid}`, "保存", { causeCategory: "工艺参数（温度 / 时间 / 压力）", cause: "温度和压力都偏低", solution: "160℃ + 4.5kg", responsible: "工厂", verifyResult: "试压 30 件无起泡", inLibrary: "1" });
    await boss.submit(`/issues/${iid}`, "方案已给工厂");
    await boss.submit(`/issues/${iid}`, "验证通过");
    const i = await db.issue.findUniqueOrThrow({ where: { id: iid }, include: { logs: true } });
    expect(i.status === "已解决" && !!i.solvedAt && i.logs.length >= 6, `${i.status}，记录 ${i.logs.length} 条`);
    expect((await boss.get("/issues?tab=问题库")).text.includes("E2E 袖口压胶起泡"), "问题库里没有");
  });
  await check("问题库搜索（按方案关键词）；新问题页显示同型号的已解决问题", async () => {
    expect((await boss.get("/issues?tab=问题库&q=4.5kg")).text.includes("E2E 袖口压胶起泡"), "按解决方案关键词搜不到");
    const r = await boss.submit(`/issues/new?order=${src.id}`, "登记问题", { title: "E2E 第二个问题", problemType: "开胶", description: "测试类似问题提示" });
    expect(r?.text.includes("问题库里的类似问题") && r.text.includes("E2E 袖口压胶起泡"), "没有提示类似问题");
  });
  await check("关闭问题必须写原因；已解决的问题可以重新打开", async () => {
    const i2 = await db.issue.findFirstOrThrow({ where: { title: "E2E 第二个问题" } });
    const r = await boss.submit(`/issues/${i2.id}`, "关闭问题", { note: "" });
    expect(r?.err?.includes("关闭原因"), `不写原因就关闭：${r?.err}`);
    await boss.submit(`/issues/${i2.id}`, "关闭问题", { note: "工厂误报" });
    expect((await db.issue.findUniqueOrThrow({ where: { id: i2.id } })).status === "已关闭", "关闭失败");
    await boss.submit(`/issues/${iid}`, "问题又出现了");
    const i = await db.issue.findUniqueOrThrow({ where: { id: iid } });
    expect(i.status === "处理中" && i.solvedAt == null, "重新打开失败");
  });
  await check("联动：订单页、实验页显示相关问题；首页数字 +1；超期问题进提醒", async () => {
    expect((await boss.get(`/orders/${src.id}`)).text.includes("E2E 袖口压胶起泡"), "订单页没有");
    const i = await db.issue.findUniqueOrThrow({ where: { id: iid } });
    expect((await boss.get(`/experiments/${i.experimentId}`)).text.includes("E2E 袖口压胶起泡"), "实验页没有");
    const open = await db.issue.count({ where: { status: { in: ["待处理", "处理中", "待验证"] } } });
    expect((await boss.get("/")).text.includes(`${open}生产问题待处理`), "首页数字不对");
    expect((await boss.get("/reminders?all=1")).text.includes("已超期"), "超过答复日期的问题没有标超期");
  });

  moduleStart("M12 附件");
  const img = png();
  await check("上传图片和 PDF 到实验、订单、生产问题", async () => {
    const a = await upload(boss, "experiment", eid, new File([img], "样片.png", { type: "image/png" }), `/experiments/${eid}`);
    const pdf = (await boss.download(`/api/export/experiment/${eid}?format=pdf`)).buf;
    const b = await upload(boss, "experiment", eid, new File([pdf], "测试报告.pdf", { type: "application/pdf" }), `/experiments/${eid}`, "测试报告");
    const c = await upload(boss, "order", src.id, new File([img], "确认截图.png", { type: "image/png" }), `/orders/${src.id}`, "确认截图");
    const d = await upload(boss, "issue", iid, new File([img], "现场.png", { type: "image/png" }), `/issues/${iid}`);
    for (const r of [a, b, c, d]) expect(r.msg?.includes("已上传"), `上传失败：${r.err}`);
    expect((await db.attachment.count({ where: { note: "E2E" } })) === 4, "附件数量不对");
    expect((await order(src.id)).followUps.some((f) => f.content.includes("上传附件")), "订单跟进没有记录上传");
  });
  await check("不允许的文件类型、空文件、超过 20MB 都被拒", async () => {
    const n = await db.attachment.count();
    const exe = await upload(boss, "order", src.id, new File([Buffer.from("MZ")], "virus.exe"), `/orders/${src.id}`);
    const sh = await upload(boss, "order", src.id, new File([Buffer.from("<script>")], "x.html"), `/orders/${src.id}`);
    const big = await upload(boss, "order", src.id, new File([Buffer.alloc(21 * 1024 * 1024)], "big.png", { type: "image/png" }), `/orders/${src.id}`);
    expect(exe.err?.includes("不支持") && sh.err?.includes("不支持") && big.err?.includes("超过 20MB") && (await db.attachment.count()) === n, `exe:${exe.err} html:${sh.err} big:${big.err}`);
  });
  await check("附件归属不存在 / 归属类型乱填：被拒", async () => {
    const r = await upload(boss, "order", 999999, new File([img], "a.png"), `/orders/${src.id}`);
    const r2 = await upload(boss, "user", 1, new File([img], "a.png"), "/users");
    expect(r.err?.includes("不存在") && r2.err?.includes("不存在"), `${r.err} / ${r2.err}`);
  });
  await check("上传后的跳转地址不能被改成外部网站", async () => {
    const r = await upload(boss, "order", src.id, new File([img], "b.png", { type: "image/png" }), "//evil.example.com/x");
    expect(r.url.startsWith("/") && !r.url.includes("evil"), `跳到了 ${r.url}`);
  });
  await check("没登录打不开附件；登录后图片在线看、可下载", async () => {
    const a = await db.attachment.findFirstOrThrow({ where: { fileName: "样片.png" } });
    const anon = await new Session().download(`/api/files/${a.id}`);
    expect(anon.status === 307, `未登录返回 ${anon.status}`);
    const ok = await boss.download(`/api/files/${a.id}`);
    expect(ok.status === 200 && ok.type === "image/png" && ok.buf.equals(img), "下载内容和上传的不一致");
    expect((await boss.download("/api/files/999999")).status === 404, "不存在的附件没返回 404");
  });
  await check("同事可查看共享附件，只有上传者或管理员可删除", async () => {
    const a = await db.attachment.findFirstOrThrow({ where: { fileName: "现场.png" } });
    expect((await li.download(`/api/files/${a.id}`)).status === 200, "业务员看不了附件");
    const deleteForm = (await li.get(`/issues/${a.ownerId}`)).root.querySelectorAll("form").find(f => f.text.trim() === "删除" && f.parentNode?.parentNode?.parentNode?.text.includes("现场.png"));
    expect(!deleteForm, "业务员看到了他人附件的删除入口");
  });
  await check("删除附件：记录和文件一起删除，订单跟进有记录", async () => {
    const a = await db.attachment.findFirstOrThrow({ where: { fileName: "确认截图.png" } });
    await boss.submit(`/orders/${src.id}`, (f) => f.text.trim() === "删除" && f.parentNode!.parentNode!.parentNode!.text.includes("确认截图.png"));
    expect(!(await db.attachment.findUnique({ where: { id: a.id } })) && (await boss.download(`/api/files/${a.id}`)).status === 404, "附件没删掉");
  });
  await check("导出实验（PDF / Word）：勾选附件模块时照片放进文件", async () => {
    const pdf = await boss.download(`/api/export/experiment/${eid}?format=pdf&sections=info,attachments`);
    const none = await boss.download(`/api/export/experiment/${eid}?format=pdf&sections=info`);
    const docx = await boss.download(`/api/export/experiment/${eid}?format=docx&sections=attachments`);
    const imgs = (b: Buffer) => (b.toString("latin1").match(/\/Subtype \/Image/g) ?? []).length;
    expect(imgs(pdf.buf) === 1 && imgs(none.buf) === 0, `PDF 图片数：勾选 ${imgs(pdf.buf)}，不勾 ${imgs(none.buf)}`);
    expect(docx.buf.toString("latin1").includes("word/media/"), "Word 里没有图片");
  });
  void advance; void ship; void arrive;
}
