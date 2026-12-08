"use server";

import crypto from "crypto";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { PUBLIC_CONTENT_TAG } from "@/lib/publicCatalog";

const clean = (v: FormDataEntryValue | null, max = 4000) => String(v ?? "").trim().slice(0, max);
const makeSlug = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`;
const goMsg = (m: string) => redirect(`/publish?msg=${encodeURIComponent(m)}`);
const goErr = (m: string) => redirect(`/publish?err=${encodeURIComponent(m)}`);

/** 从内部产品系列生成脱敏官网草稿（绝不带出供应商名称、进价与加价系数） */
export async function draftFromSeries(formData: FormData) {
  const u = await requireAdmin();
  const seriesId = Number(formData.get("seriesId"));
  if (!Number.isSafeInteger(seriesId) || seriesId <= 0) goErr("请选择产品系列");
  const s = await db.productSeries.findUnique({ where: { id: seriesId } });
  if (!s) goErr("产品系列不存在");

  const summary = [
    s!.category ? `分类：${s!.category}` : "",
    s!.modelRange ? `参考型号范围：${s!.modelRange}` : "",
    `计价形态：${s!.pricingUnit === "平方米" ? "整幅胶膜/片材" : "分切胶条"}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const body = [
    `产品系列：${s!.name}`,
    s!.minWidth ? `常规最小分切参考宽度：${s!.minWidth}mm` : "",
    s!.metersPerRoll ? `标准包装参考：${s!.metersPerRoll}米/盘` : "",
    s!.notes ? `说明（请人工复核是否已脱敏）：${s!.notes}` : "具体适用面料与压烫工艺窗口需通过来料实验验证确认。",
  ]
    .filter(Boolean)
    .join("\n");

  const doc = await db.publishedContent.create({
    data: {
      kind: "product",
      slug: makeSlug("prod"),
      title: s!.name,
      tag: s!.category || "胶条体系",
      summary,
      body,
      sourceType: "productSeries",
      sourceId: s!.id,
      status: "草稿",
    },
  });
  await recordAudit({ user: u, action: "publish.draft", entityType: "publish", entityId: doc.id, summary: `从产品系列生成脱敏官网草稿：${doc.title}` });
  revalidatePath("/publish");
  goMsg("已生成脱敏产品草稿，请复核后发布");
}

/** 从已解决的生产问题生成脱敏案例草稿（自动剥离客户名、工厂名、订单号与反馈人） */
export async function draftFromIssue(formData: FormData) {
  const u = await requireAdmin();
  const issueId = Number(formData.get("issueId"));
  if (!Number.isSafeInteger(issueId) || issueId <= 0) goErr("请选择已解决的问题");
  const issue = await db.issue.findUnique({ where: { id: issueId } });
  if (!issue || issue.status !== "已解决") goErr("只能从已解决的问题生成公开案例");

  const title = `${issue!.problemType}排查案例：${issue!.causeCategory || "工艺适配"}优化`;
  const summary = [
    issue!.fabric ? `面料类型：${issue!.fabric}` : "户外功能性面料",
    issue!.causeCategory ? `核心归因：${issue!.causeCategory}` : "",
    issue!.solution ? `解决路径：${issue!.solution.slice(0, 80)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const body = [
    `【异常现象】${issue!.problemType}`,
    issue!.cause ? `【根因分析】${issue!.cause}` : "",
    issue!.solution ? `【调整方案】${issue!.solution}` : "",
    issue!.verifyResult ? `【产线验证】${issue!.verifyResult}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const doc = await db.publishedContent.create({
    data: {
      kind: "case",
      slug: makeSlug("case"),
      title,
      tag: issue!.problemType,
      summary,
      body,
      sourceType: "issue",
      sourceId: issue!.id,
      status: "草稿",
    },
  });
  await recordAudit({ user: u, action: "publish.draft", entityType: "publish", entityId: doc.id, summary: `从已解决问题生成脱敏案例草稿：${doc.title}` });
  revalidatePath("/publish");
  goMsg("已生成脱敏案例草稿（已剥离客户与订单信息），请复核后发布");
}

/** 手工新建或编辑官网内容草稿 */
export async function savePublishedContent(id: number | null, formData: FormData) {
  const u = await requireAdmin();
  const kind = clean(formData.get("kind"), 20);
  const title = clean(formData.get("title"), 120);
  const tag = clean(formData.get("tag"), 40) || null;
  const summary = clean(formData.get("summary"), 300);
  const body = clean(formData.get("body"), 4000);
  if (!["product", "case", "knowledge"].includes(kind) || !title || !summary) {
    goErr("请完整填写分类、标题与摘要");
  }

  if (id) {
    await db.publishedContent.update({ where: { id }, data: { kind, title, tag, summary, body } });
    await recordAudit({ user: u, action: "publish.edit", entityType: "publish", entityId: id, summary: `编辑官网内容：${title}` });
  } else {
    const created = await db.publishedContent.create({
      data: { kind, slug: makeSlug(kind), title, tag, summary, body, sourceType: "manual", status: "草稿" },
    });
    await recordAudit({ user: u, action: "publish.create", entityType: "publish", entityId: created.id, summary: `新建官网内容草稿：${title}` });
  }
  revalidateTag(PUBLIC_CONTENT_TAG);
  revalidatePath("/publish");
  revalidatePath("/website", "layout");
  revalidatePath("/website/products");
  goMsg("内容已保存");
}

/** 发布到官网或下架 */
export async function setPublishStatus(id: number, status: "已发布" | "已下架") {
  const u = await requireAdmin();
  const updated = await db.publishedContent.update({
    where: { id },
    data: {
      status,
      ...(status === "已发布" ? { publishedBy: u.name, publishedAt: new Date() } : {}),
    },
  });
  await recordAudit({
    user: u,
    action: status === "已发布" ? "publish.release" : "publish.unpublish",
    entityType: "publish",
    entityId: id,
    summary: `${status === "已发布" ? "发布到官网" : "从官网下架"}：${updated.title}`,
  });
  revalidateTag(PUBLIC_CONTENT_TAG);
  revalidatePath("/publish");
  revalidatePath("/website", "layout");
  revalidatePath("/website/products");
  goMsg(status === "已发布" ? `已发布到官网：${updated.title}` : `已下架：${updated.title}`);
}

export async function deletePublishedContent(id: number) {
  const u = await requireAdmin();
  const doc = await db.publishedContent.delete({ where: { id } });
  await recordAudit({ user: u, action: "publish.delete", entityType: "publish", entityId: id, summary: `删除官网内容：${doc.title}` });
  revalidateTag(PUBLIC_CONTENT_TAG);
  revalidatePath("/publish");
  revalidatePath("/website", "layout");
  revalidatePath("/website/products");
  goMsg("已删除内容");
}
