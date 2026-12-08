import { Session, check, expect, moduleStart, BASE } from "../client";
import { boss, li, db, ids, order } from "./ctx";
import { newOrder } from "./c-orders";
import { makeConfirmToken } from "../../src/lib/confirmToken";

export async function runPhase2() {
  const I = await ids();
  moduleStart("M18 Phase 2：免登录安全确认、脱敏内容发布、经营驾驶舱与全局快搜");

  await check("客户一次性安全确认链接：免登录核对（不泄成本）→ 在线确认自动流转订单 → 改单后旧链接失效", async () => {
    const oid = await newOrder(I.sd, [{ modelCode: "MC-305", seriesId: I.s301, thickness: 0.3, width: 15, color: "黑", qty: 500, price: 0.55, mismatchReason: "在线确认测试" }]);
    await boss.submit(`/orders/${oid}`, "已发给客户");
    const sentOrder = await order(oid);
    const token = makeConfirmToken(oid, sentOrder.confirmSentAt!.getTime());

    // 匿名客户无需登录即可打开确认页，且绝不泄露内部进价/成本/毛利
    const anon = new Session();
    const page = await anon.get(`/confirm/${token}`);
    expect(page.status === 200 && page.text.includes(sentOrder.no) && page.text.includes("MC-305"), `状态 ${page.status}`);
    for (const secret of ["成本单价", "毛利", "价格表", "加价系数"]) {
      expect(!page.text.includes(secret), `公开确认页泄露了"${secret}"`);
    }

    // 客户在线提交确认
    const res = await anon.submit(`/confirm/${token}`, (f) => f.text.includes("核对无误，确认此订单"), { confirmedBy: "黄总", confirmNote: "请尽快安排" });
    expect(res?.url.includes("ok=1"), `确认提交后跳转：${res?.url}`);
    const after = await order(oid);
    expect(after.status === "已确认" && after.confirmedBy?.includes("黄总"), `状态 ${after.status} / ${after.confirmedBy}`);

    // 变更订单后旧链接自动作废
    await boss.submit(`/orders/${oid}`, "变更订单", { reason: "测试旧链接失效" });
    const invalidated = await anon.get(`/confirm/${token}`);
    expect(invalidated.text.includes("旧链接已自动作废"), "变更订单后旧确认链接仍然有效");
    return `${sentOrder.no} 在线确认闭环通过`;
  });

  await check("公私域内容脱敏发布闭环：生成草稿 → 发布到官网可见 → 下架即隐藏；非老板无权访问", async () => {
    const denied = await li.get("/publish");
    expect(!denied.url.includes("/publish") && denied.text.includes("只有老板可以打开"), `业务员访问 /publish 结果：${denied.url}`);

    const rDraft = await boss.submit("/publish", "生成产品草稿", { seriesId: String(I.s301) });
    expect(!!rDraft?.text.includes("脱敏产品草稿"), `生成草稿失败：${rDraft?.err ?? rDraft?.url}`);
    const draft = await db.publishedContent.findFirstOrThrow({ orderBy: { id: "desc" } });
    expect(draft.status === "草稿" && !draft.body.includes("进价") && !draft.summary.includes("供应商"), JSON.stringify(draft));

    // 发布到官网
    await boss.submit("/publish", "发布到官网");
    const pub = await db.publishedContent.findUniqueOrThrow({ where: { id: draft.id } });
    expect(pub.status === "已发布" && !!pub.publishedBy, `发布状态 ${pub.status}`);
    const pubList = await boss.get("/publish");
    expect(pubList.html.includes(`/website/products/${pub.slug}`), "已发布条目缺少官网详情直达预览链接");
    const site = await new Session().get("/website/products");
    expect(site.status === 200 && site.text.includes(draft.title), "官网未展示已发布的脱敏产品");

    // 下架并清理
    await boss.submit("/publish", "下架");
    const down = await db.publishedContent.findUniqueOrThrow({ where: { id: draft.id } });
    expect(down.status === "已下架", `下架状态 ${down.status}`);
    const removed = await new Session().get("/website/products");
    expect(!removed.text.includes(draft.title), "已下架产品仍显示在产品中心");
    return draft.title;
  });

  await check("经营分析驾驶舱：仅老板/财务可看，展示营收毛利、交期准时率与问题根因", async () => {
    const denied = await li.get("/analytics");
    expect(!denied.url.includes("/analytics"), `业务员进了驾驶舱：${denied.url}`);
    const p = await boss.get("/analytics");
    expect(
      p.status === 200 &&
        p.text.includes("经营分析驾驶舱") &&
        p.text.includes("综合估算毛利率") &&
        p.text.includes("交期准时率") &&
        p.text.includes("客户销售额贡献"),
      `驾驶舱内容缺失，status=${p.status}`,
    );
  });

  await check("全局 Cmd+K 搜索接口 /api/search：跨模块极速检索且未登录被拒", async () => {
    const anon = await fetch(`${BASE}/api/search?q=MC`, { redirect: "manual" });
    expect([307, 401].includes(anon.status), `未登录搜索返回 ${anon.status}`);
    const res = await fetch(`${BASE}/api/search?q=MC-305`, { headers: { cookie: boss.cookie } });
    const data = (await res.json()) as { items: { kind: string; title: string; href: string }[] };
    expect(res.status === 200 && Array.isArray(data.items) && data.items.length > 0, `搜索结果异常：${res.status}`);
    return `命中 ${data.items.length} 条跨模块结果`;
  });
}
