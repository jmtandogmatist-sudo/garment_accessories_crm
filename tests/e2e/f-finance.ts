import * as XLSX from "xlsx";
import { Session, check, expect, moduleStart, BASE } from "../client";
import { boss, li, wang, db, ids, order, orderIdOf, dayOffset, today } from "./ctx";
import { newOrder, advance, arrive, ship } from "./c-orders";

const stId = (url: string) => Number(url.match(/statements\/(\d+)/)?.[1]);
const statement = (id: number) => db.statement.findUniqueOrThrow({ where: { id }, include: { lines: true, payments: true, invoices: true } });

export async function runFinance() {
  const I = await ids();
  const range = `start=${dayOffset(-1)}&end=${today()}`;

  moduleStart("M13 对账结算");
  // 准备：恒裕一张订单，两个型号，先发一部分
  const oa = await newOrder(I.hy, [
    { modelCode: "MC-484", seriesId: I.s481, thickness: 0.15, width: 18, color: "白", qty: 4000, price: 0.8, mismatchReason: "" },
    { modelCode: "FIN-01", thickness: 0.2, width: 16, color: "灰", qty: 1000, price: 1.2, mismatchReason: "对账测试" },
  ], { supplierId: I.mc });
  await advance(oa, "已下采购");
  await arrive(oa);
  const A = await order(oa);
  const [i1, i2] = A.items;
  await ship(oa, { [i1.id]: 1000, [i2.id]: 1000 });
  const newUrl = `/finance/statements/new?party=customer&id=${I.hy}&${range}&orderNos=${A.no}`;
  let sid = 0;

  await check("预览：只算已经发货的数量，金额按实际发货比例", async () => {
    const p = await boss.get(newUrl);
    expect(p.text.includes("预览：2 条，合计 2,000 元"), `预览：${p.text.match(/预览：[^预]{0,30}/)?.[0]}`);
    return "MC-484 发 1000/4000 → 800；FIN-01 发 1000/1000 → 1200";
  });
  await check("生成对账单（草稿）；同一批发货不能再对账一次", async () => {
    const r = await boss.submit(newUrl, "生成对账单");
    sid = stId(r!.url);
    const st = await statement(sid);
    expect(st.status === "草稿" && Number(st.amount) === 2000 && st.lines.length === 2 && st.no.startsWith("ST-C"), `${st.status} ${st.amount}`);
    expect((await boss.get(newUrl)).text.includes("预览：0 条"), "已对账的发货还能再对一次");
    return st.no;
  });
  await check("后来再发的货进入下一次对账，不会和上一次重复", async () => {
    await ship(oa, { [i1.id]: 3000 });
    const p = await boss.get(newUrl);
    expect(p.text.includes("预览：1 条，合计 2,400 元"), `预览：${p.text.match(/预览：[^预]{0,30}/)?.[0]}`);
  });
  await check("草稿：移出一行（回到'还没对账'）、加运费，合计自动重算", async () => {
    await boss.submit(`/finance/statements/${sid}`, (f) => f.text.trim() === "移出" && f.parentNode!.parentNode!.text.includes("FIN-01"));
    await boss.submit(`/finance/statements/${sid}`, "加一行", { type: "运费", description: "E2E 快递费", amount: "35" });
    const st = await statement(sid);
    expect(Number(st.amount) === 835 && st.lines.length === 2, `合计 ${st.amount}`);
    const bad = await boss.submit(`/finance/statements/${sid}`, "加一行", { type: "调整", description: "", amount: "0" });
    expect(bad?.err?.includes("请填写说明和金额"), `空调整行没被拦：${bad?.err}`);
    expect((await boss.get(newUrl)).text.includes("预览：2 条"), "移出的行没有回到待对账");
  });
  await check("草稿阶段不能登记收款和发票", async () => {
    const p = await boss.get(`/finance/statements/${sid}`);
    const btn = (t: string) => p.root.querySelectorAll("button").some((b) => b.text.trim() === t);
    expect(!btn("登记收款") && !btn("登记发票"), "草稿就能登记收款 / 发票");
  });
  await check("发给对方后明细锁定；可撤回修改；确认后记录确认人", async () => {
    await boss.submit(`/finance/statements/${sid}`, "已发给对方核对");
    const p = await boss.get(`/finance/statements/${sid}`);
    expect(!p.root.querySelectorAll("button").some((b) => ["移出", "加一行"].includes(b.text.trim())), "发出后还能改明细");
    await boss.submit(`/finance/statements/${sid}`, "撤回修改");
    expect((await statement(sid)).status === "草稿", "撤回失败");
    await boss.submit(`/finance/statements/${sid}`, "已发给对方核对");
    await boss.submit(`/finance/statements/${sid}`, "对方已确认", { confirmedBy: "Lisa 微信确认" });
    const st = await statement(sid);
    expect(st.status === "已确认" && st.confirmedBy === "Lisa 微信确认", st.status);
  });
  await check("开票：登记发票；发票合计和对账金额不一致时提示", async () => {
    const r = await boss.submit(`/finance/statements/${sid}`, "登记发票", { invoiceNo: "E2E-INV-001", amount: "500" });
    expect(r?.text.includes("发票合计 500 和对账金额 835 不一致"), "没有提示发票金额不一致");
    const bad = await boss.submit(`/finance/statements/${sid}`, "登记发票", { invoiceNo: "", amount: "100" });
    expect(bad?.err?.includes("发票号"), `没有发票号也登记了：${bad?.err}`);
  });
  await check("收款：不能超过未收金额；部分收款 → 收清，状态自动变化", async () => {
    const over = await boss.submit(`/finance/statements/${sid}`, "登记收款", { amount: "9999" });
    expect(over?.err?.includes("超过未收的 835"), `超额收款没被拦：${over?.err}`);
    const p1 = await boss.submit(`/finance/statements/${sid}`, "登记收款", { amount: "300", method: "微信" });
    expect(p1?.text.includes("部分收款"), "没有显示部分收款");
    const p2 = await boss.submit(`/finance/statements/${sid}`, "登记收款", { amount: "535" });
    expect(p2?.text.includes("已收清"), "没有显示已收清");
    const zero = await boss.submit(`/finance/statements/${sid}`, "登记收款", { amount: "0" });
    expect(!!zero?.err, "金额 0 也登记了");
  });
  await check("已有收款 / 发票的对账单：不能撤回、不能作废", async () => {
    const r = await boss.submit(`/finance/statements/${sid}`, "撤回修改");
    expect(r?.err?.includes("已经登记了收款"), `有收款还能撤回：${r?.err}`);
    expect(!(await boss.get(`/finance/statements/${sid}`)).root.querySelectorAll("button").some((b) => b.text.includes("作废")), "有收款还显示作废");
  });
  let sid2 = 0;
  await check("预收款抵扣：预收 3000 抵扣 2400+1200 的对账单；多出的继续留作预收", async () => {
    const r = await boss.submit(newUrl, "生成对账单");
    sid2 = stId(r!.url);
    await boss.submit(`/finance/statements/${sid2}`, (f) => f.text.trim() === "移出" && f.parentNode!.parentNode!.text.includes("FIN-01"));
    expect((await statement(sid2)).amount.eq(2400), `第二张对账单金额 ${(await statement(sid2)).amount}`);
    await boss.submit(`/finance/statements/${sid2}`, "已发给对方核对");
    await boss.submit("/finance/payments?party=customer", "登记", { partyId: String(I.hy), amount: "3000", note: "E2E 预付款" });
    await boss.submit(`/finance/statements/${sid2}`, "抵扣这张对账单");
    const st = await statement(sid2);
    const left = await db.payment.findMany({ where: { customerId: I.hy, statementId: null } });
    expect(st.payments.reduce((a, p) => a + Number(p.amount), 0) === 2400 && left.length === 1 && Number(left[0].amount) === 600, `已抵扣 ${st.payments.map((p) => p.amount)}，剩余预收 ${left.map((p) => p.amount)}`);
    return "抵扣 2400，剩余 600 仍是预收";
  });
  await check("作废草稿对账单：明细释放，可以重新对账", async () => {
    const r = await boss.submit(newUrl, "生成对账单");
    const id = stId(r!.url);
    await boss.submit(`/finance/statements/${id}`, "作废这张对账单");
    expect((await statement(id)).status === "已作废" && (await boss.get(newUrl)).text.includes("预览：1 条，合计 1,200 元"), "作废后明细没释放");
  });
  await check("退货退款自动带入对账，记为负数", async () => {
    const r = await boss.saveOrder(`/orders/new?parent=${oa}&kind=退换货`, { customerId: I.hy, dueDate: dayOffset(2), kind: "退换货", parentId: oa, returnReason: "质量问题", returnHandling: "退货", returnResponsible: "供应商" }, [{ modelCode: "FIN-01", thickness: 0.2, width: 16, qty: 100, price: 1.2 }]);
    const rid = orderIdOf(r.url);
    const ro = await order(rid);
    await boss.submit(`/orders/${rid}`, "登记收到退货", { [`ret_${ro.items[0].id}`]: "100", disposition: "报废" });
    await boss.submit(`/orders/${rid}`, "结束退换货", { refundAmount: "120" });
    const p = await boss.get(newUrl);
    expect(p.text.includes("预览：2 条，合计 1,080 元") && p.text.includes("退货退款"), `预览：${p.text.match(/预览：[^预]{0,30}/)?.[0]}`);
    return "1200 − 120 = 1080";
  });
  await check("应收逾期：过了收款日期没收清 → 总览标红，进入提醒中心", async () => {
    const r = await boss.submit(newUrl, "生成对账单");
    const id = stId(r!.url);
    await boss.submit(`/finance/statements/${id}`, "已发给对方核对");
    await boss.submit(`/finance/statements/${id}`, "保存", { dueDate: dayOffset(-4), note: "E2E 逾期" });
    const ov = await boss.get("/finance");
    expect(ov.text.includes("1,080逾期未收"), `总览逾期：${ov.text.match(/[\d,.]+逾期未收/)?.[0]}`);
    const rem = await boss.get("/reminders?all=1");
    expect(rem.text.includes("应收逾期") && rem.text.includes("已过期 4 天"), "提醒中心没有应收逾期");
  });
  await check("对账单导出 PDF / Word / Excel；Excel 合计与系统一致，带人民币大写", async () => {
    const st = await statement(sid);
    const pdf = await boss.download(`/api/export/statement/${sid}?format=pdf`);
    const docx = await boss.download(`/api/export/statement/${sid}?format=docx`);
    const xlsx = await boss.download(`/api/export/statement/${sid}?format=xlsx`);
    expect(pdf.buf.subarray(0, 4).toString() === "%PDF" && docx.buf.subarray(0, 2).toString() === "PK", "PDF / Word 文件格式不对");
    const rows = XLSX.utils.sheet_to_json<(string | number)[]>(XLSX.read(xlsx.buf).Sheets["对账单"], { header: 1 });
    const total = rows.find((r) => String(r[3] ?? "").startsWith("合计"));
    expect(total?.[7] === Number(st.amount) && String(total[3]).includes("捌佰叁拾伍元整"), `Excel 合计行：${JSON.stringify(total)}`);
    return "835 元 = 捌佰叁拾伍元整";
  });
  await check("订单页显示所在对账单；财务可以操作对账", async () => {
    expect((await boss.get(`/orders/${oa}`)).text.includes((await statement(sid)).no), "订单页没显示对账单号");
    expect((await wang.get(`/finance/statements/${sid}`)).status === 200, "财务打不开对账单");
  });
  let sup = 0;
  await check("供应商对账：按到货数量 × 进价；没到货的不进对账", async () => {
    const s = await db.supplier.findFirstOrThrow({ where: { name: "E2E 供应商" } }).catch(async () => {
      await boss.submit("/suppliers/new", "保存", { name: "E2E 供应商", rebateRule: "当月销售总额1万元以上--5万元以下按9.5折计算" });
      return db.supplier.findFirstOrThrow({ where: { name: "E2E 供应商" } });
    });
    sup = s.id;
    const id = await newOrder(I.sd, [{ modelCode: "SUP-01", thickness: 0.2, width: 20, color: "黑", qty: 30000, price: 1.5, mismatchReason: "供应商对账测试" }], { supplierId: sup });
    await advance(id, "已下采购");
    const pi = (await order(id)).purchases[0].items[0];
    await boss.submit(`/purchases/${pi.purchaseId}`, "保存", { [`cost_${pi.id}`]: "1" });
    await arrive(id, { [pi.id]: 20000 });
    const p = await boss.get(`/finance/statements/new?party=supplier&id=${sup}&${range}`);
    expect(p.text.includes("预览：1 条，合计 20,000 元"), `预览：${p.text.match(/预览：[^预]{0,30}/)?.[0]}`);
    return "到货 20000 米 × 进价 1 = 20000（订了 30000，没到的 10000 不算）";
  });
  await check("供应商返点：按规则自动算（2 万 → 9.5 折，返 1000）；重复添加被拦", async () => {
    const r = await boss.submit(`/finance/statements/new?party=supplier&id=${sup}&${range}`, "生成对账单");
    const id = stId(r!.url);
    await boss.submit(`/finance/statements/${id}`, "按返点规则自动加返点");
    const st = await statement(id);
    const rebate = st.lines.find((l) => l.type === "返点");
    expect(rebate?.amount.eq(-1000) && Number(st.amount) === 19000 && st.no.startsWith("ST-S"), `返点 ${rebate?.amount}，合计 ${st.amount}`);
    const again = await boss.submit(`/finance/statements/${id}`, "按返点规则自动加返点");
    expect(again?.err?.includes("已经有返点行"), `重复加返点没被拦：${again?.err}`);
    await boss.submit(`/finance/statements/${id}`, "已发给对方核对");
    const pay = await boss.submit(`/finance/statements/${id}`, "登记付款", { amount: "19000" });
    expect(pay?.text.includes("已付清"), "付款后没有显示已付清");
  });
  await check("没设返点规则的供应商：提示手工添加", async () => {
    const id = await newOrder(I.sd, [{ modelCode: "MC-208", seriesId: I.s208, thickness: 0.1, width: 20, qty: 500, price: 0.13, mismatchReason: "测试" }]);
    await advance(id, "已下采购");
    await arrive(id);
    const r = await boss.submit(`/finance/statements/new?party=supplier&id=${I.mc}&${range}`, "生成对账单");
    const rb = await boss.submit(`/finance/statements/${stId(r!.url)}`, "按返点规则自动加返点");
    expect(rb?.err?.includes("没有设置返点规则"), `${rb?.err}`);
  });
  await check("对账单金额 = 明细合计（全库检查）", async () => {
    const all = await db.statement.findMany({ include: { lines: true } });
    const bad = all.filter((s) => Math.abs(Number(s.amount) - s.lines.reduce((a, l) => a + Number(l.amount), 0)) > 0.005);
    expect(bad.length === 0, `金额对不上的对账单：${bad.map((s) => s.no)}`);
    return `${all.length} 张对账单全部一致`;
  });

  moduleStart("M14 提醒与企业微信推送");
  await check("提醒中心各类数量与看板一致；'我负责的'只显示本人的", async () => {
    const all = await boss.get("/reminders?all=1");
    const dash = await boss.get("/");
    const overdue = Number(dash.text.match(/(\d+)已逾期未发完/)?.[1]);
    const got = Number(all.text.match(/订单逾期（(\d+)）/)?.[1] ?? 0) + Number(all.text.match(/退货逾期未到（(\d+)）/)?.[1] ?? 0);
    expect(got === overdue, `提醒中心逾期 ${got}，看板 ${overdue}`);
    const mine = await li.get("/reminders");
    expect(!mine.text.includes("负责：阿芳") || mine.text.includes("小李"), "我的提醒里出现了与本人无关的");
    return `逾期 ${overdue} 条；类别：${[...all.text.matchAll(/([一-龥 \d]+)（\d+）/g)].map((m) => m[1].trim()).filter((x) => x.length < 9).slice(0, 10).join("、")}`;
  });
  await check("侧边栏'我的提醒'数字 = 提醒页条数", async () => {
    const p = await li.get("/reminders");
    const badge = Number(p.root.querySelector("aside a[href='/reminders'] span:last-child")?.text ?? 0);
    const n = p.root.querySelectorAll("main li").filter((x) => x.querySelector("a")).length;
    expect(badge === n, `侧边栏 ${badge}，页面 ${n}`);
    return `${n} 条`;
  });
  await check("机器人地址校验：非企业微信地址被拒", async () => {
    const r = await boss.submit("/settings/notify", "保存", { webhook: "https://example.com/hook" });
    const r2 = await boss.submit("/settings/notify", "保存", { webhook: "not-a-url" });
    expect(r?.err?.includes("不是企业微信机器人地址") && !!r2?.err, `${r?.err} / ${r2?.err}`);
  });
  await check("发测试消息、立即发今日汇总：模拟群机器人能收到，内容完整", async () => {
    await boss.submit("/settings/notify", "保存", { webhook: `${BASE}/api/dev/wecom-sink`, appUrl: BASE, digestTime: "08:30", digestEnabled: "1", urgentEnabled: "1" });
    const before = ((await (await fetch(`${BASE}/api/dev/wecom-sink`)).json()) as unknown[]).length;
    const t = await boss.submit("/settings/notify", "发一条测试消息");
    const d = await boss.submit("/settings/notify", "立即发送今日汇总");
    expect(t?.msg?.includes("已发送") && d?.msg?.includes("已发送"), `${t?.err} / ${d?.err}`);
    const sink = (await (await fetch(`${BASE}/api/dev/wecom-sink`)).json()) as { body: { msgtype: string; markdown: { content: string } } }[];
    const c = sink.at(-1)!.body.markdown.content;
    expect(sink.length === before + 2 && sink.at(-1)!.body.msgtype === "markdown" && c.includes("今日提醒") && c.includes("订单逾期") && c.includes("负责：") && c.includes(`${BASE}/orders/`), `汇总内容：${c.slice(0, 120)}`);
    expect(Buffer.byteLength(c) <= 4096, `消息 ${Buffer.byteLength(c)} 字节，超过企业微信 4096 上限`);
    return `汇总 ${Buffer.byteLength(c)} 字节（上限 4096）`;
  });
  await check("推送失败有记录和原因（机器人地址不通时）", async () => {
    await boss.submit("/settings/notify", "保存", { webhook: "http://localhost:9/unreachable", digestEnabled: "1", urgentEnabled: "1" });
    const r = await boss.submit("/settings/notify", "发一条测试消息");
    expect(r?.err?.includes("发送失败"), `没有提示失败：${r?.msg}`);
    const log = await db.reminderLog.findFirst({ orderBy: { id: "desc" } });
    expect(log?.ok === false && !!log.error, "失败没有记日志");
    await boss.submit("/settings/notify", "保存", { webhook: "", digestEnabled: "1", urgentEnabled: "1" });
  });

  moduleStart("M15 导出");
  const anyOrder = await db.order.findFirstOrThrow({ where: { shipments: { some: {} } } });
  await check("订单导出 PDF / Word：文件合法，文件名带订单号和客户", async () => {
    const pdf = await boss.download(`/api/export/order/${anyOrder.id}?format=pdf`);
    const docx = await boss.download(`/api/export/order/${anyOrder.id}?format=docx`);
    expect(pdf.buf.subarray(0, 4).toString() === "%PDF" && pdf.type === "application/pdf" && docx.buf.subarray(0, 2).toString() === "PK", "文件格式不对");
    const res = await fetch(`${BASE}/api/export/order/${anyOrder.id}?format=pdf`, { headers: { cookie: boss.cookie } });
    expect(decodeURIComponent(res.headers.get("content-disposition") ?? "").includes(anyOrder.no), "文件名里没有订单号");
  });
  await check("勾选模块导出：只勾 2 个模块的文件明显小于全部；乱填模块名按全部处理", async () => {
    const full = await boss.download(`/api/export/order/${anyOrder.id}?format=docx`);
    const part = await boss.download(`/api/export/order/${anyOrder.id}?format=docx&sections=info,items`);
    const junk = await boss.download(`/api/export/order/${anyOrder.id}?format=docx&sections=xxx`);
    expect(part.size < full.size && Math.abs(junk.size - full.size) < 200, `全部 ${full.size}，部分 ${part.size}，乱填 ${junk.size}`);
    return `全部 ${full.size} 字节，只勾 2 个 ${part.size} 字节`;
  });
  await check("订单列表、实验列表导出：按当前筛选导出全部（不受翻页影响）", async () => {
    const a = await boss.download("/api/export/orders?format=pdf&tab=" + encodeURIComponent("全部"));
    const b = await boss.download("/api/export/experiments?format=docx");
    expect(a.status === 200 && a.buf.subarray(0, 4).toString() === "%PDF" && b.status === 200 && b.buf.subarray(0, 2).toString() === "PK", `${a.status} / ${b.status}`);
  });
  await check("导出不存在的记录返回 404，不报系统错误", async () => {
    for (const u of ["/api/export/order/999999", "/api/export/experiment/999999", "/api/export/statement/999999"]) expect((await boss.download(u)).status === 404, `${u} 没返回 404`);
  });

  moduleStart("M16 安全与异常输入");
  await check("脚本注入（XSS）：客户名里的 HTML 标签原样显示，不会被执行", async () => {
    const name = `<img src=x onerror=alert(1)>E2E`;
    const r = await boss.submit("/customers/new", "保存", { name });
    expect(!r!.html.includes("<img src=x onerror=alert(1)>") && r!.html.includes("&lt;img src=x onerror=alert(1)&gt;"), "页面里出现了未转义的标签");
    const list = await boss.get("/customers");
    expect(!list.html.includes("<img src=x onerror"), "列表页未转义");
    await boss.submit(r!.url, "删除客户");
  });
  await check("搜索框输入 SQL 片段 / 特殊字符：正常返回，不报错、不多查出数据", async () => {
    for (const q of ["' OR '1'='1", "%'; DROP TABLE Order;--", "\\", "😀", "a".repeat(2000)]) {
      const p = await boss.get("/orders?tab=全部&q=" + encodeURIComponent(q));
      expect(p.status === 200 && p.text.includes("没有订单"), `搜索 ${q.slice(0, 12)} → ${p.status}`);
    }
    expect((await db.order.count()) > 0, "订单表被破坏");
  });
  await check("附件接口：越权路径 / 非数字编号一律 404", async () => {
    for (const u of ["/api/files/..%2F..%2F.env", "/api/files/abc", "/api/files/-1", "/api/files/1%00"]) {
      const d = await boss.download(u);
      expect([400, 404].includes(d.status), `${u} 返回 ${d.status}`);
    }
  });
  await check("配置文件和数据库文件不能通过网址下载", async () => {
    for (const u of ["/.env", "/prisma/dev.db", "/prisma/schema.prisma", "/uploads", "/uploads/2026-11", "/package.json", "/src/lib/auth.ts"]) {
      const d = await boss.get(u);
      expect(d.status === 404, `${u} 返回 ${d.status}`);
    }
  });
  await check("跨站请求伪造（CSRF）：别的网站替用户提交表单 → 被拒", async () => {
    const o = await db.order.findFirstOrThrow({ where: { status: "已下采购" } });
    const page = await boss.get(`/orders/${o.id}`);
    const form = page.root.querySelectorAll("form").find((f) => !!f.querySelector("input[name=content]"))!;
    const fd = new FormData();
    for (const el of form.querySelectorAll("input")) if (el.getAttribute("name")) fd.append(el.getAttribute("name")!, el.getAttribute("value") ?? "");
    fd.set("content", "CSRF 测试留言");
    const res = await fetch(`${BASE}/orders/${o.id}`, { method: "POST", body: fd, redirect: "manual", headers: { cookie: boss.cookie, Origin: "https://evil.example.com", Host: "localhost:3100" } });
    const created = await db.followUp.count({ where: { content: "CSRF 测试留言" } });
    expect(created === 0, `外站来源的请求被执行了（HTTP ${res.status}）`);
    return `服务器返回 ${res.status}，没有写入`;
  });
  await check("网址里的编号被改成非数字（如 /orders/abc）：应显示'找不到'，而不是系统错误", async () => {
    const bad: string[] = [];
    for (const u of ["/orders/abc", "/experiments/abc", "/customers/abc", "/issues/abc", "/products/abc", "/finance/statements/abc", "/purchases/abc"]) {
      const p = await boss.get(u);
      if (p.status !== 404) bad.push(`${u}→${p.status}`);
    }
    expect(bad.length === 0, `这些地址返回了系统错误而不是 404：${bad.join("，")}（低风险，见报告）`);
  });
  await check("不存在的页面 / 记录：返回 404，不暴露错误细节", async () => {
    for (const u of ["/orders/999999", "/experiments/999999", "/customers/999999", "/no-such-page"]) {
      const p = await boss.get(u);
      expect(p.status === 404, `${u} 返回 ${p.status}`);
    }
  });
  await check("绕过页面直接提交负数单价 / 负数数量：服务器应拒绝", async () => {
    const n = await db.order.count();
    const r = await boss.saveOrder("/orders/new", { customerId: I.sd, dueDate: dayOffset(5) }, [{ modelCode: "NEG-01", qty: 100, price: -5, mismatchReason: "测试" }]);
    const saved = (await db.order.count()) > n;
    expect(!saved, `单价 -5 的订单被保存了（金额 ${saved ? (await order(orderIdOf(r.url))).items[0].amount : ""}）——页面上有校验，但服务器没有再校验一次（缺陷，见报告）`);
  });
  await check("超长文本、表情、换行等输入可以正常保存和显示", async () => {
    const note = "😀 换行\n第二行 " + "长".repeat(3000);
    const id = await newOrder(I.sd, [{ modelCode: "LONG-01", qty: 1, price: 1, mismatchReason: "测试" }], { note });
    const saved = (await order(id)).note?.replace(/\r/g, "");
    expect(saved === note && (await boss.get(`/orders/${id}`)).status === 200, `长文本保存或显示失败（保存了 ${saved?.length} 字，应 ${note.length} 字）`);
    return `${note.length} 字，含表情和换行`;
  });
  await check("同一张订单被重复点击'下采购单'：不会生成两套采购单", async () => {
    const id = await newOrder(I.sd, [{ modelCode: "MC-208", seriesId: I.s208, thickness: 0.1, width: 20, qty: 100, price: 0.13, mismatchReason: "测试" }]);
    await advance(id, "已确认");
    const page = await boss.get(`/orders/${id}`);
    await Promise.all([boss.submitOn(page, "下采购单"), boss.submitOn(page, "下采购单")]);
    const o = await order(id);
    expect(o.purchases.length === 1, `同时点两次生成了 ${o.purchases.length} 张采购单（并发重复提交没有防护，见报告）`);
  });
  await check("两个人同时登记发货：不会超发", async () => {
    const id = await newOrder(I.sd, [{ modelCode: "MC-208", seriesId: I.s208, thickness: 0.1, width: 20, qty: 1000, price: 0.13, mismatchReason: "测试" }]);
    await advance(id, "已下采购");
    await arrive(id);
    const it = (await order(id)).items[0];
    const page = await boss.get(`/orders/${id}`);
    await Promise.all([boss.submitOn(page, "登记发货", { [`qty_${it.id}`]: "800" }), boss.submitOn(page, "登记发货", { [`qty_${it.id}`]: "800" })]);
    const o = await order(id);
    const total = o.shipments.flatMap((s) => s.items).reduce((a, x) => a + x.qty, 0);
    expect(total <= 1000, `订单 1000 米，两人同时各发 800 米，系统登记了 ${total} 米（并发超发，见报告）`);
  });
  void Session;
}
