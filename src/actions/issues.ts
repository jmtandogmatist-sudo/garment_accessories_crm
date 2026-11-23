"use server";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey, parseDay } from "@/lib/dates";
import { nextCode, parseTailSeq } from "@/lib/seq";

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  return v ? Number(v) : null;
};

async function log(issueId: number, content: string, userId?: number) {
  await db.issueLog.create({ data: { issueId, content, userId } });
}

async function guard(path: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    unstable_rethrow(e);
    redirect(`${path}${path.includes("?") ? "&" : "?"}err=${encodeURIComponent(e instanceof Error ? e.message : "操作失败")}`);
  }
  revalidatePath(path);
  revalidatePath("/issues");
  revalidatePath("/");
}

/** 登记生产问题。从订单进来时，自动带出客户、工厂、方案和实验，方便追溯 */
export async function createIssue(f: FormData) {
  let id = 0;
  const back = s(f, "back") ?? "/issues/new";
  await guard(back, async () => {
    const u = await requireUser();
    const title = s(f, "title");
    const description = s(f, "description");
    const problemType = s(f, "problemType");
    if (!title || !description || !problemType) throw new Error("请填写问题标题、问题类型和问题描述");
    const orderId = n(f, "orderId");
    let customerId = n(f, "customerId");
    let factoryId = n(f, "factoryId");
    const modelCode = s(f, "modelCode");
    let experimentId = n(f, "experimentId");
    let schemeId: number | null = null;
    let fabric = s(f, "fabric");
    if (orderId) {
      const o = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { scheme: true } } } });
      customerId = o.customerId;
      factoryId = factoryId ?? o.factoryId;
      const it = o.items.find((x) => x.modelCode === modelCode) ?? (o.items.length === 1 ? o.items[0] : undefined);
      if (it?.scheme) {
        schemeId = it.scheme.id;
        experimentId = experimentId ?? it.scheme.experimentId;
        fabric = fabric ?? it.scheme.fabric;
      }
    }
    if (!customerId) throw new Error("请选择客户");
    if (experimentId && !fabric) fabric = (await db.experiment.findUnique({ where: { id: experimentId } }))?.fabric ?? null;
    const k = `PI-${dayKey(new Date()).slice(2).replace(/-/g, "")}-`;
    const no = await nextCode(k, 2, async (t) => {
      const last = await t.issue.findFirst({ where: { no: { startsWith: k } }, orderBy: { no: "desc" }, select: { no: true } });
      return parseTailSeq(last?.no, k);
    });
    const issue = await db.issue.create({
      data: {
        no, title, description, problemType, severity: s(f, "severity") ?? "一般",
        customerId, factoryId, orderId, shipmentId: n(f, "shipmentId"), experimentId, schemeId, modelCode, fabric,
        qtyAffected: s(f, "qtyAffected"), reportedBy: s(f, "reportedBy"), reportedAt: s(f, "reportedAt") ? new Date(s(f, "reportedAt") + ":00+08:00") : new Date(),
        ownerId: n(f, "ownerId") ?? u.id, dueDate: s(f, "dueDate") ? parseDay(s(f, "dueDate")!) : null,
        factoryTemperature: s(f, "factoryTemperature"), factoryPressTime: s(f, "factoryPressTime"), factoryPressure: s(f, "factoryPressure"),
        factoryEquipment: s(f, "factoryEquipment"), factoryFabricNote: s(f, "factoryFabricNote"),
      },
    });
    id = issue.id;
    await log(issue.id, `登记问题：${problemType}，${issue.severity}${issue.reportedBy ? `，${issue.reportedBy}反馈` : ""}`, u.id);
    if (orderId) await db.followUp.create({ data: { orderId, userId: u.id, content: `登记生产问题 ${issue.no}：${title}`, isSystem: true } });
  });
  redirect(`/issues/${id}`);
}

/** 保存工厂条件和分析内容 */
export async function updateIssue(id: number, f: FormData) {
  await guard(`/issues/${id}`, async () => {
    const u = await requireUser();
    const old = await db.issue.findUniqueOrThrow({ where: { id } });
    const data = {
      title: s(f, "title") ?? old.title, severity: s(f, "severity") ?? old.severity, problemType: s(f, "problemType") ?? old.problemType,
      description: s(f, "description") ?? old.description, qtyAffected: s(f, "qtyAffected"), ownerId: n(f, "ownerId"),
      dueDate: s(f, "dueDate") ? parseDay(s(f, "dueDate")!) : null,
      factoryTemperature: s(f, "factoryTemperature"), factoryPressTime: s(f, "factoryPressTime"), factoryPressure: s(f, "factoryPressure"),
      factoryEquipment: s(f, "factoryEquipment"), factoryFabricNote: s(f, "factoryFabricNote"),
      causeCategory: s(f, "causeCategory"), cause: s(f, "cause"), solution: s(f, "solution"), responsible: s(f, "responsible"),
      costNote: s(f, "costNote"), verifyResult: s(f, "verifyResult"), inLibrary: f.get("inLibrary") === "1",
    };
    await db.issue.update({ where: { id }, data });
    const changed: string[] = [];
    if (data.cause !== old.cause) changed.push("原因");
    if (data.solution !== old.solution) changed.push("解决方案");
    if (data.factoryTemperature !== old.factoryTemperature || data.factoryPressure !== old.factoryPressure || data.factoryPressTime !== old.factoryPressTime || data.factoryFabricNote !== old.factoryFabricNote) changed.push("工厂条件");
    if (data.verifyResult !== old.verifyResult) changed.push("验证结果");
    await log(id, changed.length ? `更新：${changed.join("、")}` : "保存问题信息", u.id);
  });
}

/**
 * 状态流转：
 *  待处理 → 处理中 → 待验证（要有原因和方案）→ 已解决（要有验证结果）
 *  待验证 → 处理中（验证没通过）；任何未结束状态 → 已关闭（要写原因）
 */
export async function setIssueStatus(id: number, to: string, f: FormData) {
  await guard(`/issues/${id}`, async () => {
    const u = await requireUser();
    const i = await db.issue.findUniqueOrThrow({ where: { id } });
    const note = s(f, "note");
    const allowed: Record<string, string[]> = { 待处理: ["处理中", "已关闭"], 处理中: ["待验证", "已关闭"], 待验证: ["已解决", "处理中", "已关闭"], 已解决: ["处理中"], 已关闭: ["处理中"] };
    if (!allowed[i.status]?.includes(to)) throw new Error(`"${i.status}"不能直接变成"${to}"`);
    if (to === "待验证" && (!i.cause || !i.solution || !i.causeCategory)) throw new Error("请先填写原因分类、原因和解决方案并保存，再交给工厂验证");
    if (to === "已解决" && !i.verifyResult) throw new Error("请先填写工厂验证结果并保存");
    if (to === "已关闭" && !note) throw new Error("请写关闭原因");
    if (i.status === "待验证" && to === "处理中" && !note) throw new Error("请写验证没通过的情况");
    await db.issue.update({ where: { id }, data: { status: to, solvedAt: to === "已解决" ? new Date() : to === "处理中" ? null : i.solvedAt } });
    await log(id, `${i.status} → ${to}${note ? `：${note}` : ""}`, u.id);
    if (i.orderId && ["已解决", "已关闭"].includes(to)) {
      await db.followUp.create({ data: { orderId: i.orderId, userId: u.id, content: `生产问题 ${i.no} ${to}`, isSystem: true } });
    }
  });
}

export async function addIssueLog(id: number, f: FormData) {
  const u = await requireUser();
  const c = s(f, "content");
  if (c) await log(id, c, u.id);
  revalidatePath(`/issues/${id}`);
}
