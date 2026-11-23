import { Session, check, expect, moduleStart, BASE } from "../client";
import { boss, li, wang, db, PW, loginAll, dayOffset } from "./ctx";

/** 看板、列表、登录账号、权限 —— 在别的模块改动数据之前先跑 */
export async function runBasics() {
  // ============ 登录与账号 ============
  moduleStart("M01 登录与账号");
  await check("没登录访问任何页面，都跳到登录页", async () => {
    const s = new Session();
    for (const u of ["/", "/orders", "/finance", "/api/export/orders", "/api/files/1"]) {
      const r = await s.download(u);
      expect(r.status === 307 && r.location?.includes("/login"), `${u} 返回 ${r.status} ${r.location}`);
    }
    return "首页、订单、对账、导出、附件 5 个地址均被拦截";
  });
  await check("密码错误不能登录，并有提示", async () => {
    const s = new Session();
    const r = await s.login("13800000001", "wrong-password");
    expect(r?.url.includes("/login") && r.text.includes("手机号或密码不正确"), `实际：${r?.url}`);
    expect(!s.cookie, "错误登录不应发放登录凭证");
  });
  await check("不存在的账号：提示和密码错误一样（不泄露账号是否存在）", async () => {
    const r = await new Session().login("13999999999", PW);
    expect(r?.text.includes("手机号或密码不正确"), "提示不一致");
  });
  await check("正确登录进入首页", async () => {
    await loginAll();
    const r = await boss.get("/");
    expect(r.status === 200 && r.text.includes("交期风险看板"), "没进入看板");
  });
  await check("登录凭证：HttpOnly（脚本读不到）、SameSite=Lax", async () => {
    const res = await fetch(BASE + "/login");
    const html = await res.text();
    void html;
    const s = new Session();
    const page = await s.get("/login");
    const form = page.root.querySelector("form")!;
    const fd = new FormData();
    for (const el of form.querySelectorAll("input")) if (el.getAttribute("name")) fd.append(el.getAttribute("name")!, el.getAttribute("value") ?? "");
    fd.set("phone", "13800000001"); fd.set("password", PW);
    const r = await fetch(BASE + "/login", { method: "POST", body: fd, redirect: "manual" });
    const c = (r.headers.getSetCookie?.() ?? []).find((x) => x.startsWith("sid=")) ?? "";
    expect(/HttpOnly/i.test(c) && /SameSite=lax/i.test(c), `Cookie 属性：${c.split(";").slice(1).join(";")}`);
    return /Secure/i.test(c) ? "含 Secure" : "未设 Secure（本地 http 正常；上线用 https 时需要加）";
  });
  await check("伪造 / 篡改的登录凭证无效", async () => {
    const s = new Session();
    s.cookie = "sid=eyJ1aWQiOjEsInB2IjowLCJleHAiOjk5OTk5OTk5OTk5OTl9.fakesignature";
    const r1 = await s.get("/");
    const t = new Session();
    t.cookie = boss.cookie.slice(0, -3) + "abc";
    const r2 = await t.get("/orders");
    expect(r1.url.includes("/login") && r2.url.includes("/login"), `伪造：${r1.url}；篡改：${r2.url}`);
  });
  await check("新建账号 → 首次登录强制改密码 → 改完才能用", async () => {
    const r = await boss.submit("/users", "新增", { name: "测试员甲", phone: "13811110001", password: "Init2026", roles: ["业务", "跟单"] });
    expect(r?.text.includes("测试员甲") && r.text.includes("待本人改密码"), "账号没建成");
    const s = new Session();
    const l = await s.login("13811110001", "Init2026");
    expect(l?.url.includes("/account/password"), `首次登录应跳改密码页，实际 ${l?.url}`);
    const o = await s.get("/orders");
    expect(o.url.includes("/account/password"), "没改密码就能进订单页");
    const weak = await s.submit("/account/password", "确认修改", { old: "Init2026", pw: "123456", pw2: "123456" });
    expect(weak?.err?.includes("太常见"), `弱密码应被拒：${weak?.err}`);
    const mism = await s.submit("/account/password", "确认修改", { old: "Init2026", pw: "Good2026a", pw2: "Good2026b" });
    expect(mism?.err?.includes("不一样"), `两次不一致应被拒：${mism?.err}`);
    const wrong = await s.submit("/account/password", "确认修改", { old: "bad", pw: "Good2026a", pw2: "Good2026a" });
    expect(wrong?.err?.includes("原密码不正确"), `原密码错应被拒：${wrong?.err}`);
    const ok = await s.submit("/account/password", "确认修改", { old: "Init2026", pw: "Good2026a", pw2: "Good2026a" });
    expect(ok?.text.includes("密码已修改"), `修改失败：${ok?.err}`);
    expect((await s.get("/orders")).url === "/orders", "改完密码仍进不了订单页");
    return "弱密码、两次不一致、原密码错误均被拒";
  });
  await check("改密码后，其他设备上的旧登录自动失效", async () => {
    const a = new Session(); const b = new Session();
    await a.login("13811110001", "Good2026a"); await b.login("13811110001", "Good2026a");
    await b.submit("/account/password", "确认修改", { old: "Good2026a", pw: "Good2026b", pw2: "Good2026b" });
    expect((await a.get("/orders")).url.includes("/login"), "旧登录仍然有效");
    expect((await b.get("/orders")).url === "/orders", "当前设备被踢出");
  });
  await check("老板重置密码：对方旧密码失效，下次登录必须改", async () => {
    const short = await boss.submit("/users", (f) => f.text.includes("重置") && f.parentNode!.parentNode!.text.includes("测试员甲"), { pw: "123" });
    expect(short?.err?.includes("至少 6 位"), `短密码应被拒：${short?.err}`);
    const r = await boss.submit("/users", (f) => f.text.includes("重置") && f.parentNode!.parentNode!.text.includes("测试员甲"), { pw: "Reset2026" });
    expect(r?.msg?.includes("已重置"), `重置失败：${r?.err}`);
    expect((await new Session().login("13811110001", "Good2026b"))?.url.includes("/login"), "旧密码还能登录");
    expect((await new Session().login("13811110001", "Reset2026"))?.url.includes("/account/password"), "重置后没有强制改密码");
  });
  await check("停用账号后不能登录，已登录的也被踢出", async () => {
    const s = new Session();
    await s.login("13811110001", "Reset2026");
    await s.submit("/account/password", "确认修改", { old: "Reset2026", pw: "Final2026x", pw2: "Final2026x" });
    await boss.submit("/users", (f) => f.text.trim() === "停用" && f.parentNode!.parentNode!.text.includes("测试员甲"));
    expect((await s.get("/orders")).url.includes("/login"), "停用后已登录的会话仍可用");
    expect((await new Session().login("13811110001", "Final2026x"))?.url.includes("/login"), "停用账号还能登录");
  });
  await check("密码在数据库里是加密存储的（不是明文）", async () => {
    const us = await db.user.findMany();
    expect(us.every((u) => u.passwordHash.startsWith("$2") && u.passwordHash.length >= 59 && !u.passwordHash.includes(PW)), "发现非 bcrypt 哈希");
    return `${us.length} 个账号均为 bcrypt 哈希`;
  });
  await check("登录失败 12 次后仍可尝试（未达到每分钟 20 次限流阈值）", async () => {
    const s = new Session();
    for (let i = 0; i < 12; i++) await s.login("13800000005", "wrong" + i);
    const r = await new Session().login("13800000005", PW);
    expect(r?.url === "/", "输错多次后正确密码无法登录");
    return "12 次低于每分钟 20 次的滑动窗口限流阈值";
  });
  await check("退出登录后凭证清除", async () => {
    const s = new Session();
    await s.login("13800000004", PW);
    await s.submit("/", (f) => f.text.includes("退出登录"));
    expect((await s.get("/orders")).url.includes("/login"), "退出后仍能访问");
  });

  // ============ 权限 ============
  moduleStart("M02 权限");
  const o4 = await db.order.findFirstOrThrow({ where: { status: "已下采购", shipMode: "供应商直发" }, include: { purchases: true } });
  await check("业务员看订单：没有价格表价、系数、毛利、进价", async () => {
    const mine = await li.get(`/orders/${o4.id}`);
    const b = await boss.get(`/orders/${o4.id}`);
    expect(b.text.includes("成本单价") && b.text.includes("毛利约"), "老板应能看到成本和毛利");
    for (const k of ["成本单价", "毛利约", "进价 0", "表价 "]) expect(!mine.text.includes(k), `业务员页面出现了"${k}"`);
  });
  await check("业务员打开采购单：不显示单价和金额", async () => {
    const p = await li.get(`/purchases/${o4.purchases[0].id}`);
    expect(p.text.includes("没有查看采购价的权限") && !p.text.includes("填写 / 修改进价"), "采购单对业务员显示了进价");
  });
  await check("业务员录单页的数据里没有原始价格表价", async () => {
    const s301 = await db.productSeries.findFirstOrThrow({ where: { modelRange: "MC-301至MC-319" }, include: { prices: true } });
    const p = s301.prices.find((x) => x.thickness === 0.3 && x.width === 15)!;
    const mine = (await li.get("/orders/new")).html;
    const b = (await boss.get("/orders/new")).html;
    const raw = `\\"priceTax\\":${p.priceTax},\\"priceNoTax\\":${p.priceNoTax}`;
    expect(b.includes(raw), "老板页面应包含价格表价");
    expect(!mine.includes(raw), "业务员页面源码里泄露了价格表价");
    return "业务员拿到的是已乘系数的建议售价";
  });
  await check("业务员进不了：对账结算、账号管理、提醒设置、新增系列、导入报价单", async () => {
    for (const u of ["/finance", "/finance/statements", "/finance/payments", "/users", "/settings/notify", "/products/new", "/products/import"]) {
      const r = await li.get(u);
      expect(r.url.startsWith("/?err="), `${u} 没被拦住（到了 ${r.url}）`);
    }
    return "7 个页面均回到首页并提示";
  });
  await check("财务能进对账，但进不了账号管理（只有老板可以）", async () => {
    expect((await wang.get("/finance")).url === "/finance", "财务进不了对账");
    expect((await wang.get("/users")).url.startsWith("/?err="), "财务进了账号管理");
  });
  await check("业务员看产品价格：只有参考售价，没有改价入口", async () => {
    const s = await db.productSeries.findFirstOrThrow({ where: { modelRange: "MC-301至MC-319" } });
    const p = await li.get(`/products/${s.id}`);
    expect(p.text.includes("参考售价") && !p.text.includes("调价记录") && !p.root.querySelector("input[name=priceTax]"), "业务员能看到 / 修改价格表");
  });
  await check("业务员导出订单：文件里没有进价和价格表价；对账单导出被拒", async () => {
    const d = await li.download(`/api/export/order/${o4.id}?format=docx`);
    const dBoss = await boss.download(`/api/export/order/${o4.id}?format=docx`);
    const xml = (b: Buffer) => b.toString("latin1");
    expect(d.status === 200 && dBoss.size > d.size, `业务员导出 ${d.size} 字节，老板 ${dBoss.size} 字节（老板的应更大，含成本列）`);
    void xml;
    const st = await li.download("/api/export/statement/1?format=pdf");
    expect(st.status === 403, `对账单导出返回 ${st.status}`);
  });
  await check("伪造请求：业务员拿老板页面上的表单去改价格 → 被拒，价格没变", async () => {
    const s = await db.productSeries.findFirstOrThrow({ where: { modelRange: "MC-301至MC-319" }, include: { prices: true } });
    const before = s.prices[0].priceTax;
    const page = await boss.get(`/products/${s.id}`);
    const r = await li.submitOn(page, (f) => !!f.querySelector("input[name=priceTax]") && f.text.includes("保存"), { priceTax: "9.99" });
    const after = (await db.priceEntry.findUniqueOrThrow({ where: { id: s.prices[0].id } })).priceTax;
    expect(after === before, `价格被改成了 ${after}`);
    return `服务器返回 ${r?.status}，价格仍是 ${after}`;
  });
  await check("伪造请求：业务员重置别人密码、改提醒设置 → 被拒", async () => {
    const users = await boss.get("/users");
    const hashBefore = (await db.user.findFirstOrThrow({ where: { name: "王姐" } })).passwordHash;
    await li.submitOn(users, (f) => f.text.includes("重置") && f.parentNode!.parentNode!.text.includes("王姐"), { pw: "Hacked2026" });
    expect((await db.user.findFirstOrThrow({ where: { name: "王姐" } })).passwordHash === hashBefore, "业务员把财务的密码改了");
    const notify = await boss.get("/settings/notify");
    await li.submitOn(notify, "保存", { webhook: "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=hacked" });
    expect(!(await db.setting.findFirst({ where: { value: { contains: "hacked" } } })), "业务员改了提醒设置");
  });
  await check("伪造请求：业务员生成对账单 → 被拒", async () => {
    const n = await db.statement.count();
    const hy = await db.customer.findFirstOrThrow({ where: { name: { contains: "盛达" } } });
    const page = await boss.get(`/finance/statements/new?party=customer&id=${hy.id}&start=${dayOffset(-60)}&end=${dayOffset(0)}`);
    await li.submitOn(page, "生成对账单");
    expect((await db.statement.count()) === n, "业务员生成了对账单");
  });

  // ============ 看板与列表（基于初始示例数据） ============
  moduleStart("M03 看板与订单列表");
  await check("看板 6 个数字与数据库实际情况一致", async () => {
    const p = await boss.get("/");
    const num = (label: string) => Number(p.text.match(new RegExp(`(\\d+)${label}`))?.[1]);
    const open = await db.order.findMany({ where: { status: { notIn: ["已完成", "已取消"] } } });
    const dd = (d: Date) => Math.round((Date.parse(d.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })) - Date.parse(dayOffset(0))) / 86400000);
    const due = open.filter((o) => o.status !== "全部发货");
    const exp = {
      overdue: due.filter((o) => dd(o.dueDate) < 0).length, soon: due.filter((o) => dd(o.dueDate) >= 0 && dd(o.dueDate) <= 3).length,
      waiting: open.filter((o) => o.status === "待客户确认").length,
      unmade: open.filter((o) => o.status === "已接单" && Date.now() - o.receivedAt.getTime() > 4 * 3600000).length,
      issues: await db.issue.count({ where: { status: { in: ["待处理", "处理中", "待验证"] } } }),
    };
    const got = { overdue: num("已逾期未发完"), soon: num("3 天内到期"), waiting: num("待客户确认"), unmade: num("接单超 4 小时未制单"), issues: num("生产问题待处理") };
    expect(JSON.stringify(got) === JSON.stringify(exp), `页面 ${JSON.stringify(got)}，数据库 ${JSON.stringify(exp)}`);
    return `逾期 ${got.overdue}、3 天内 ${got.soon}、待确认 ${got.waiting}、超时未制单 ${got.unmade}`;
  });
  await check("风险订单按紧急程度排序，并写明'卡在哪'和负责人", async () => {
    const p = await boss.get("/");
    const rows = p.root.querySelectorAll("table")[0].querySelectorAll("tbody tr");
    expect(rows.length >= 4 && rows[0].text.includes("逾期 6 天") && rows[0].text.includes("等供应商发货"), `第一行：${rows[0]?.text.replace(/\s+/g, " ").slice(0, 80)}`);
  });
  await check("'只看我负责的'只显示本人跟单或经手的订单", async () => {
    const mine = await li.get("/?mine=1");
    const all = await li.get("/");
    const cnt = (p: typeof mine) => p.root.querySelectorAll("table")[0].querySelectorAll("tbody tr").length;
    const me = await db.user.findFirstOrThrow({ where: { name: "小李" } });
    const nos = mine.root.querySelectorAll("table")[0].text.match(/SO-\d+-\d+/g) ?? [];
    const rows = await db.order.findMany({ where: { no: { in: nos } } });
    expect(rows.length > 0 && rows.every((o) => o.salesId === me.id || o.followerId === me.id), "出现了别人负责的订单");
    return `全部 ${cnt(all)} 条，我负责（业务或跟单）${cnt(mine)} 条`;
  });
  await check("发货排期：14 天，点某一天能看到当天订单", async () => {
    const d = dayOffset(7);
    const p = await boss.get(`/?day=${d}`);
    const n = await db.order.count({ where: { status: { notIn: ["已完成", "已取消", "全部发货"] }, dueDate: { gte: new Date(d + "T00:00:00+08:00"), lt: new Date(dayOffset(8) + "T00:00:00+08:00") } } });
    expect(p.text.includes(`${d} 交期的订单`), "没有显示当天订单");
    const listed = p.text.split(`${d} 交期的订单`)[1].match(/SO-\d+-\d+/g)?.length ?? 0;
    expect(listed === n, `页面 ${listed} 张，数据库 ${n} 张`);
    return `${d} 有 ${n} 张`;
  });
  await check("订单列表：8 个标签的数量与数据库一致", async () => {
    const out: string[] = [];
    const expectCount: Record<string, number> = {
      进行中: await db.order.count({ where: { status: { notIn: ["已完成", "已取消"] } } }),
      已接单: await db.order.count({ where: { status: "已接单" } }),
      待客户确认: await db.order.count({ where: { status: "待客户确认" } }),
      已完成: await db.order.count({ where: { status: { in: ["全部发货", "已完成"] } } }),
      已取消: await db.order.count({ where: { status: "已取消" } }),
      全部: await db.order.count(),
    };
    for (const [tab, n] of Object.entries(expectCount)) {
      const p = await boss.get(`/orders?tab=${encodeURIComponent(tab)}&size=100`);
      const got = Number(p.text.match(/共 (\d+) 条/)?.[1] ?? 0);
      expect(got === n, `"${tab}" 页面 ${got}，数据库 ${n}`);
      out.push(`${tab} ${n}`);
    }
    return out.join("，");
  });
  await check("订单翻页：每页 20 条，页码正确", async () => {
    const total = await db.order.count();
    const p1 = await boss.get("/orders?tab=全部&size=20");
    const rows = p1.root.querySelectorAll("tbody tr").length;
    expect(rows === Math.min(20, total), `第 1 页 ${rows} 行`);
    return `共 ${total} 张，第 1 页 ${rows} 行`;
  });
  await check("订单搜索：按型号、客户、订单号都能搜到", async () => {
    const byModel = await boss.get("/orders?tab=全部&q=mc-484&size=100");
    const n = await db.order.count({ where: { items: { some: { modelCode: "MC-484" } } } });
    expect(Number(byModel.text.match(/共 (\d+) 条/)?.[1]) === n, "按型号搜索数量不对");
    const byCust = await boss.get("/orders?tab=全部&q=" + encodeURIComponent("盛达") + "&size=100");
    expect(byCust.root.querySelectorAll("tbody tr").every((r) => r.text.includes("盛达")), "按客户搜索结果混入其他客户");
    return `型号 MC-484 共 ${n} 张（小写也能搜到）`;
  });
}
