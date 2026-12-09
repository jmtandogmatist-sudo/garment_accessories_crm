"use server";

import crypto from "crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Inquiry, Prisma } from "@prisma/client";
import { findPublicProduct, productPath } from "@/lib/publicCatalog";
import { db } from "@/lib/db";
import { lockKeys } from "@/lib/dbLock";
import { requirePermission } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rateLimit";
import { dayKey } from "@/lib/dates";
import { OUR_COMPANY } from "@/lib/company";
import { nextCode, parseTailSeq } from "@/lib/seq";
import { recordAudit } from "@/lib/audit";

type Tx = Prisma.TransactionClient | typeof db;
const clean = (value: FormDataEntryValue | null, max = 500) => String(value ?? "").trim().slice(0, max);

const INQUIRY_STATUSES = ["新线索", "已联系", "待寄样", "测试中", "已报价", "已转化", "已关闭"] as const;

const SAFE_RETURN_PATH_RE = /^\/website(?:\/products\/[a-zA-Z0-9_-]+)?$/;

function resolveInquiryReturnPath(raw: string): string {
  if (!raw || raw.startsWith("//")) return "/website";
  return SAFE_RETURN_PATH_RE.test(raw) ? raw : "/website";
}

export async function createInquiry(formData: FormData) {
  const returnPath = resolveInquiryReturnPath(clean(formData.get("returnTo"), 200));

  // 蜜罐字段：机器人填了就静默结束，避免给出可探测信号。
  if (clean(formData.get("website"), 100)) redirect(`${returnPath}?sent=1#contact`);

  // 公开表单限流：单 IP 每 10 分钟最多提交 10 次
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || h.get("x-real-ip") || "local").split(",")[0].trim();
  if (!checkRateLimit(`inquiry:${ip}`, 10, 10 * 60 * 1000).ok) {
    redirect(`${returnPath}?error=rate#contact`);
  }

  const productSlug = clean(formData.get("productSlug"), 160);
  const product = productSlug ? await findPublicProduct(productSlug) : null;
  if (productSlug && !product) redirect("/website?error=product#contact");
  const formContext =
    product && returnPath === "/website" ? `&product=${encodeURIComponent(product.slug)}` : "";

  const type = clean(formData.get("type"), 30);
  const company = clean(formData.get("company"), 100);
  const contact = clean(formData.get("contact"), 50);
  const phone = clean(formData.get("phone"), 30);
  const requirements = clean(formData.get("requirements"), 2000);
  if (!type || !company || !contact || !phone || !requirements) {
    redirect(`${returnPath}?error=missing${formContext}#contact`);
  }

  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(2, 14);
  const no = `IN-${stamp}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  await db.inquiry.create({
    data: {
      no,
      type,
      company,
      contact,
      phone,
      email: clean(formData.get("email"), 120) || null,
      fabric: clean(formData.get("fabric"), 300) || null,
      useCase: clean(formData.get("useCase"), 300) || null,
      requirements,
      sourcePage: product ? productPath(product.slug) : "/website",
      productName: product?.title,
      existingModel: clean(formData.get("existingModel"), 100) || null,
      processInfo: clean(formData.get("processInfo"), 500) || null,
    },
  });
  redirect(`${returnPath}?sent=1&reference=${encodeURIComponent(no)}#contact`);
}

export async function updateInquiryStatus(id: number, formData: FormData) {
  const u = await requirePermission("inquiry:manage");
  if (!Number.isSafeInteger(id) || id <= 0) redirect("/inquiries?err=invalid");

  const status = clean(formData.get("status"), 30);
  if (!(INQUIRY_STATUSES as readonly string[]).includes(status)) redirect("/inquiries?err=invalid");

  const ownerRaw = clean(formData.get("ownerId"), 20);
  const requestedOwnerId = ownerRaw && /^\d+$/.test(ownerRaw) ? Number(ownerRaw) : null;
  const hasOwnerField = formData.has("ownerId");
  const hasNoteField = formData.has("ownerNote");
  const ownerNote = hasNoteField ? clean(formData.get("ownerNote"), 500) || null : undefined;

  await db.$transaction(async (tx) => {
    await lockKeys(tx, `inquiry:${id}`);
    let resolvedOwnerId: number | null = null;
    if (requestedOwnerId) {
      const targetUser = await tx.user.findFirst({
        where: { id: requestedOwnerId, active: true },
        select: { id: true },
      });
      resolvedOwnerId = targetUser?.id ?? null;
    }

    const updated = await tx.inquiry.update({
      where: { id },
      data: {
        status,
        ...(hasOwnerField ? { ownerId: resolvedOwnerId } : {}),
        ...(hasNoteField ? { ownerNote } : {}),
      },
    });
    await recordAudit(
      {
        user: u,
        action: "inquiry.update",
        entityType: "inquiry",
        entityId: id,
        summary: `更新线索 ${updated.no} 状态为 ${status}`,
      },
      tx,
    );
  });

  revalidatePath("/inquiries");
  redirect("/inquiries?msg=updated");
}

async function ensureCustomerFromInquiry(inq: Inquiry, salesId: number, tx: Tx): Promise<number> {
  if (inq.customerId) {
    const exists = await tx.customer.findUnique({ where: { id: inq.customerId }, select: { id: true } });
    if (exists) return exists.id;
  }
  const byName = await tx.customer.findFirst({ where: { name: inq.company }, select: { id: true } });
  if (byName) return byName.id;
  const created = await tx.customer.create({
    data: {
      name: inq.company,
      salesId,
      note: `来自官网线索 ${inq.no}（${inq.type}）`,
      contacts: { create: { name: inq.contact, phone: inq.phone, title: inq.email ? `邮箱：${inq.email}` : undefined } },
    },
  });
  return created.id;
}

/** 一键转为正式客户（加线索级事务锁防并发重复创建，并自动去重同名客户） */
export async function convertInquiryToCustomer(id: number) {
  const u = await requirePermission("inquiry:manage");
  if (!Number.isSafeInteger(id) || id <= 0) redirect("/inquiries?err=invalid");

  const customerId = await db.$transaction(async (tx) => {
    await lockKeys(tx, `inquiry:${id}`);
    const inq = await tx.inquiry.findUniqueOrThrow({ where: { id } });
    const cid = await ensureCustomerFromInquiry(inq, inq.ownerId ?? u.id, tx);
    await tx.inquiry.update({
      where: { id },
      data: {
        customerId: cid,
        ownerId: inq.ownerId ?? u.id,
        status: inq.status === "新线索" ? "已联系" : inq.status,
      },
    });
    await recordAudit(
      {
        user: u,
        action: "inquiry.convertCustomer",
        entityType: "inquiry",
        entityId: id,
        summary: `线索 ${inq.no}（${inq.company}）转为客户 #${cid}`,
      },
      tx,
    );
    return cid;
  });
  revalidatePath("/inquiries");
  revalidatePath("/customers");
  redirect(`/customers/${customerId}?msg=${encodeURIComponent("已从官网线索关联 / 创建客户")}`);
}

/** 一键转为实验记录（加线索级事务锁防连点重复建单，自动建客户并回写关联） */
export async function convertInquiryToExperiment(id: number) {
  const u = await requirePermission("inquiry:manage");
  if (!Number.isSafeInteger(id) || id <= 0) redirect("/inquiries?err=invalid");

  const expId = await db.$transaction(async (tx) => {
    await lockKeys(tx, `inquiry:${id}`);
    const inq = await tx.inquiry.findUniqueOrThrow({ where: { id } });
    if (inq.experimentId) return inq.experimentId;
    const cid = await ensureCustomerFromInquiry(inq, inq.ownerId ?? u.id, tx);
    const k = `EX-${dayKey(new Date()).slice(2).replace(/-/g, "")}-`;
    const no = await nextCode(
      k,
      2,
      async (t) => {
        const last = await t.experiment.findFirst({ where: { no: { startsWith: k } }, orderBy: { no: "desc" }, select: { no: true } });
        return parseTailSeq(last?.no, k);
      },
      tx,
    );
    const exp = await tx.experiment.create({
      data: {
        no,
        customerId: cid,
        fabric: inq.fabric || inq.useCase || "待补充（来自官网线索）",
        modelCode: (inq.existingModel || "待选型").toUpperCase(),
        requirement: [inq.useCase ? `应用场景：${inq.useCase}` : "", inq.requirements].filter(Boolean).join("\n"),
        executor: OUR_COMPANY,
        note: [
          `来源官网线索：${inq.no}（${inq.contact} ${inq.phone}）`,
          inq.processInfo ? `客户现有工艺：${inq.processInfo}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      },
    });
    await tx.inquiry.update({
      where: { id },
      data: { customerId: cid, experimentId: exp.id, ownerId: inq.ownerId ?? u.id, status: "测试中" },
    });
    await recordAudit(
      { user: u, action: "inquiry.convertExperiment", entityType: "inquiry", entityId: id, summary: `线索 ${inq.no} 转为实验 ${exp.no}` },
      tx,
    );
    return exp.id;
  });
  revalidatePath("/inquiries");
  revalidatePath("/experiments");
  redirect(`/experiments/${expId}?msg=${encodeURIComponent("已从官网线索创建实验记录，请补充测试项目与工艺参数")}`);
}

/** 一键转为生产问题（加线索级事务锁防连点重复建单，自动建客户并回写关联） */
export async function convertInquiryToIssue(id: number) {
  const u = await requirePermission("inquiry:manage");
  if (!Number.isSafeInteger(id) || id <= 0) redirect("/inquiries?err=invalid");

  const issueId = await db.$transaction(async (tx) => {
    await lockKeys(tx, `inquiry:${id}`);
    const inq = await tx.inquiry.findUniqueOrThrow({ where: { id } });
    if (inq.issueId) return inq.issueId;
    const cid = await ensureCustomerFromInquiry(inq, inq.ownerId ?? u.id, tx);
    const k = `PI-${dayKey(new Date()).slice(2).replace(/-/g, "")}-`;
    const no = await nextCode(
      k,
      2,
      async (t) => {
        const last = await t.issue.findFirst({ where: { no: { startsWith: k } }, orderBy: { no: "desc" }, select: { no: true } });
        return parseTailSeq(last?.no, k);
      },
      tx,
    );
    const issue = await tx.issue.create({
      data: {
        no,
        title: `${inq.company} · ${inq.type}（来自官网）`,
        problemType: "其他",
        severity: "一般",
        description: [inq.requirements, inq.processInfo ? `现有工艺：${inq.processInfo}` : ""].filter(Boolean).join("\n"),
        customerId: cid,
        modelCode: inq.existingModel ? inq.existingModel.toUpperCase() : null,
        fabric: inq.fabric || null,
        reportedBy: `${inq.contact}（${inq.phone}）`,
        ownerId: inq.ownerId ?? u.id,
      },
    });
    await tx.issueLog.create({
      data: { issueId: issue.id, userId: u.id, content: `由官网线索 ${inq.no} 一键转化创建` },
    });
    await tx.inquiry.update({
      where: { id },
      data: { customerId: cid, issueId: issue.id, ownerId: inq.ownerId ?? u.id, status: "已转化" },
    });
    await recordAudit(
      { user: u, action: "inquiry.convertIssue", entityType: "inquiry", entityId: id, summary: `线索 ${inq.no} 转为生产问题 ${issue.no}` },
      tx,
    );
    return issue.id;
  });
  revalidatePath("/inquiries");
  revalidatePath("/issues");
  redirect(`/issues/${issueId}?msg=${encodeURIComponent("已从官网线索创建生产问题单")}`);
}
