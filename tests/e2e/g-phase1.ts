import { Session, check, expect, moduleStart } from "../client";
import { boss, li, fang, db } from "./ctx";

export async function runPhase1() {
  moduleStart("M17 Phase 1：确认单 PNG、官网线索闭环与审计日志");

  await check("确认单一键生成 PNG 图片：返回合法高清 PNG，非法 ID 返回 404，未登录被拦截", async () => {
    const anyOrder = await db.order.findFirstOrThrow({ where: { items: { some: {} } } });
    const anon = await new Session().download(`/api/orders/${anyOrder.id}/confirm-image`);
    expect(anon.status === 307, `未登录返回 ${anon.status}`);
    const bad = await boss.download("/api/orders/abc/confirm-image");
    expect(bad.status === 404, `非法 ID 返回 ${bad.status}`);
    const ok = await boss.download(`/api/orders/${anyOrder.id}/confirm-image?dl=1`);
    const isPng = ok.buf.length > 5000 && ok.buf[0] === 0x89 && ok.buf[1] === 0x50 && ok.buf[2] === 0x4e && ok.buf[3] === 0x47;
    expect(ok.status === 200 && ok.type === "image/png" && isPng, `status=${ok.status} type=${ok.type} size=${ok.buf.length}`);
    const page = await boss.get(`/orders/${anyOrder.id}/confirm`);
    expect(page.text.includes("下载确认单图片（PNG）") && page.html.includes(`/api/orders/${anyOrder.id}/confirm-image`), "确认单页缺少 PNG 下载入口或预览图");
    return `${Math.round(ok.buf.length / 1024)} KB PNG`;
  });

  let inqId = 0;
  await check("官网公开表单提交线索 → 进入提醒中心与官网线索列表", async () => {
    const anon = new Session();
    const r = await anon.submit("/website", f => !!f.querySelector("textarea[name=requirements]"), {
      type: "面料测试",
      company: "E2E 极地户外有限公司",
      contact: "赵工",
      phone: "13988887777",
      fabric: "3L 尼龙冲锋衣面料",
      useCase: "极寒冲锋衣压胶",
      existingModel: "mc-305",
      processInfo: "160℃ / 4kg",
      requirements: "水洗 20 次后耐静水压 10000mm 以上",
    });
    expect(r?.url.includes("sent=1"), `官网提交结果：${r?.url}`);
    const inq = await db.inquiry.findFirstOrThrow({ where: { company: "E2E 极地户外有限公司" }, orderBy: { id: "desc" } });
    inqId = inq.id;
    const list = await boss.get("/inquiries?tab=新线索");
    expect(list.text.includes(inq.no) && list.text.includes("E2E 极地户外有限公司"), "新线索列表里没有刚提交的线索");
    const searched = await boss.get("/inquiries?q=极地户外");
    expect(searched.text.includes(inq.no), "官网线索关键词检索未命中");
    const roPage = await fang.get("/inquiries");
    expect(roPage.text.includes("只读视图") && !roPage.html.includes("转实验") && !roPage.html.includes("转问题"), "无 inquiry:manage 权限角色仍看到官网线索操作按钮");
    const rem = await boss.get("/reminders?all=1");
    expect(rem.text.includes("官网新线索") && rem.text.includes("E2E 极地户外有限公司"), "提醒中心没有官网新线索");
    return inq.no;
  });

  await check("官网线索一键转实验：自动创建客户 + 实验记录并回写关联，状态变为测试中", async () => {
    const r = await boss.submit("/inquiries", (f) => f.text.trim() === "转实验");
    expect(!!r?.url.match(/\/experiments\/\d+/), `转实验未跳转实验页：${r?.url}`);
    const inq = await db.inquiry.findUniqueOrThrow({ where: { id: inqId } });
    expect(inq.status === "测试中" && inq.customerId != null && inq.experimentId != null, JSON.stringify(inq));
    const exp = await db.experiment.findUniqueOrThrow({ where: { id: inq.experimentId! } });
    expect(exp.modelCode === "MC-305" && exp.fabric.includes("3L 尼龙"), `实验信息不对：${exp.modelCode} / ${exp.fabric}`);
    return `${exp.no}（客户 #${inq.customerId}）`;
  });

  await check("官网线索一键转生产问题：复用同名客户并创建问题单，回写关联", async () => {
    const beforeCustomers = await db.customer.count({ where: { name: "E2E 极地户外有限公司" } });
    const r = await boss.submit("/inquiries", (f) => f.text.trim() === "转问题");
    expect(!!r?.url.match(/\/issues\/\d+/), `转问题未跳转问题页：${r?.url}`);
    const afterCustomers = await db.customer.count({ where: { name: "E2E 极地户外有限公司" } });
    const inq = await db.inquiry.findUniqueOrThrow({ where: { id: inqId } });
    expect(beforeCustomers === 1 && afterCustomers === 1 && inq.issueId != null && inq.status === "已转化", `客户数 ${beforeCustomers}->${afterCustomers}，status=${inq.status}`);
    const issue = await db.issue.findUniqueOrThrow({ where: { id: inq.issueId! } });
    return issue.no;
  });

  await check("操作审计日志：仅老板可访问，且准确记录前面关键敏感操作", async () => {
    const denied = await li.get("/audit");
    expect(!denied.url.includes("/audit") && denied.text.includes("只有老板可以打开"), `业务员访问 /audit 结果：${denied.url}`);
    const page = await boss.get("/audit");
    expect(page.status === 200 && page.text.includes("操作审计日志"), `老板打开 /audit 状态 ${page.status}`);
    const actions = new Set((await db.auditLog.findMany({ select: { action: true } })).map((x) => x.action));
    for (const expected of ["order.cancel", "order.change", "price.update", "stock.void", "inquiry.convertExperiment", "inquiry.convertIssue"]) {
      expect(actions.has(expected), `审计日志缺少动作 ${expected}，当前：${[...actions].join(",")}`);
    }
    return `共记录 ${await db.auditLog.count()} 条审计日志`;
  });
}
