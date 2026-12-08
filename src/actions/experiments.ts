"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { dayKey, parseDay } from "@/lib/dates";
import { OUR_COMPANY } from "@/lib/company";
import { nextCode, parseTailSeq } from "@/lib/seq";
import { unstable_rethrow } from "next/navigation";
import { lockKeys } from "@/lib/dbLock";
import { processFields, readProcess } from "@/lib/validationProcess";
import { withLock } from "@/lib/mutex";

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  return v == null ? null : Number(v);
};

export async function createExperiment(f: FormData) {
  const u = await requirePermission("experiment:write");
  const customerId = n(f, "customerId");
  const fabric = s(f, "fabric");
  const modelCode = s(f, "modelCode");
  if (!customerId || !fabric || !modelCode) throw new Error("请填写客户、面料和胶条型号");
  const k = `EX-${dayKey(new Date()).slice(2).replace(/-/g, "")}-`;
  const no = await nextCode(k, 2, async (t) => {
    const last = await t.experiment.findFirst({ where: { no: { startsWith: k } }, orderBy: { no: "desc" }, select: { no: true } });
    return parseTailSeq(last?.no, k);
  });
  const testIds = f.getAll("tests").map(Number);
  const e = await db.experiment.create({
    data: {
      no, customerId, fabric, modelCode: modelCode.toUpperCase(),
      styleNo: s(f, "styleNo"), requirement: s(f, "requirement"), thickness: n(f, "thickness"), width: n(f, "width"), color: s(f, "color"),
      temperature: s(f, "temperature"), pressTime: s(f, "pressTime"), pressure: s(f, "pressure"), equipment: s(f, "equipment"),
      executor: s(f, "executor") ?? OUR_COMPANY, tester: s(f, "tester"), testDate: parseDay(s(f, "testDate") ?? dayKey(new Date())), note: s(f, "note"),
      tests: { create: testIds.map((testItemId) => ({ testItemId, requirement: s(f, `req_${testItemId}`) })) },
    },
  });
  const orderId = Number(f.get("orderId")) || null;
  if (orderId) {
    await db.orderExperiment.create({ data: { orderId, experimentId: e.id, note: "为这张订单做的实验", userId: u.id } });
    await db.followUp.create({ data: { orderId, userId: u.id, content: `新建实验 ${e.no} 并关联`, isSystem: true } });
  }
  redirect(`/experiments/${e.id}`);
}

export async function saveResults(id: number, f: FormData) {
  await requirePermission("experiment:write");
  const tests = await db.experimentTest.findMany({ where: { experimentId: id } });
  await db.$transaction([
    ...tests.map((t) =>
      db.experimentTest.update({ where: { id: t.id }, data: { requirement: s(f, `req_${t.id}`), result: s(f, `res_${t.id}`), verdict: s(f, `ver_${t.id}`) ?? "未测" } }),
    ),
    db.experiment.update({
      where: { id },
      data: {
        conclusion: s(f, "conclusion") ?? "进行中", note: s(f, "note"),
        temperature: s(f, "temperature"), pressTime: s(f, "pressTime"), pressure: s(f, "pressure"), equipment: s(f, "equipment"),
        factoryTemperature: s(f, "factoryTemperature"), factoryPressTime: s(f, "factoryPressTime"), factoryPressure: s(f, "factoryPressure"), factoryFabricNote: s(f, "factoryFabricNote"),
      },
    }),
  ]);
  revalidatePath(`/experiments/${id}`);
}

export async function addTestToExperiment(id: number, f: FormData) {
  await requirePermission("experiment:write");
  const testItemId = n(f, "testItemId");
  if (testItemId) await db.experimentTest.create({ data: { experimentId: id, testItemId } });
  revalidatePath(`/experiments/${id}`);
}

export async function removeTest(testId: number) {
  await requirePermission("experiment:write");
  const t = await db.experimentTest.delete({ where: { id: testId } });
  revalidatePath(`/experiments/${t.experimentId}`);
}

export async function saveValidationProcess(id: number, f: FormData) {
  await requirePermission("experiment:write");
  const process = Object.fromEntries(Object.keys(processFields).map(key => [key, (s(f, key) ?? "").slice(0, 3000)]));
  await db.$transaction(async tx => {
    await lockKeys(tx, `experiment:${id}`);
    await tx.experiment.update({ where: { id }, data: { process } });
  });
  revalidatePath(`/experiments/${id}`);
}

async function publishScheme(id: number, revision: boolean) {
  return db.$transaction(async tx => {
    await lockKeys(tx, `experiment:${id}`);
    const e = await tx.experiment.findUniqueOrThrow({ where: { id }, include: { tests: { include: { testItem: true }, orderBy: { id: "asc" } }, schemes: { orderBy: [{ version: "desc" }, { id: "desc" }] } } });
    const latest = e.schemes[0];
    if (latest && !revision) {
      if (!latest.active) throw new Error("当前确认方案已停用，请先形成新版");
      return latest;
    }
    if (e.conclusion !== "通过") throw new Error("实验通过后才能形成方案");
    const process = readProcess(e.process);
    if (e.process && (Object.keys(processFields).some(k => !process[k as keyof typeof process]?.trim()) || !e.tests.length || e.tests.some(t => t.verdict !== "通过" || !t.result?.trim()))) {
      throw new Error("发布工艺方案前需填写完整工艺验证记录，并为所有测试登记通过结果");
    }
    if (revision && !e.process) throw new Error("形成新版前请先填写结构化工艺验证记录");
    const code = await nextCode("FA-", 3, async t => {
      const last = await t.scheme.findFirst({ where: { code: { startsWith: "FA-" } }, orderBy: { code: "desc" }, select: { code: true } });
      return parseTailSeq(last?.code, "FA-");
    }, tx);
    await tx.scheme.updateMany({ where: { experimentId: id, active: true }, data: { active: false } });
    return tx.scheme.create({ data: {
      code, customerId: e.customerId, experimentId: e.id, fabric: e.fabric, modelCode: e.modelCode,
      thickness: e.thickness, width: e.width, color: e.color, params: [e.temperature, e.pressTime, e.pressure].filter(Boolean).join(" / "),
      version: (latest?.version ?? 0) + 1, supersedesId: latest?.id,
      ...(e.process ? { processSnapshot: {
        process, executor: e.executor, tester: e.tester, testDate: e.testDate.toISOString(),
        tests: e.tests.map(t => ({ name: t.testItem.name, requirement: t.requirement, result: t.result, verdict: t.verdict })),
      } } : {}),
    } });
  });
}

export async function createScheme(id: number, revision = false) {
  await requirePermission("experiment:write");
  try {
    await publishScheme(id, revision);
  } catch (err) {
    unstable_rethrow(err);
    redirect(`/experiments/${id}?err=${encodeURIComponent(err instanceof Error ? err.message : "保存方案失败")}`);
  }
  revalidatePath(`/experiments/${id}`);
}

export async function toggleScheme(schemeId: number) {
  await requirePermission("experiment:write");
  const initial = await db.scheme.findUniqueOrThrow({ where: { id: schemeId } });
  const sc = await db.$transaction(async tx => {
    await lockKeys(tx, `experiment:${initial.experimentId ?? schemeId}`);
    const cur = await tx.scheme.findUniqueOrThrow({ where: { id: schemeId }, include: { successor: true } });
    if (cur.successor) throw new Error("已有新版，历史方案仅供查询");
    return tx.scheme.update({ where: { id: schemeId }, data: { active: !cur.active } });
  });
  if (sc.experimentId) revalidatePath(`/experiments/${sc.experimentId}`);
  revalidatePath(`/customers/${sc.customerId}`);
}

/**
 * 一键接单：实验通过后，直接生成一条"已接单"的订单（还没有明细），并和实验关联。
 * 没有确认方案的先自动形成方案，这样制单时可以一键带出型号。
 */
export async function quickReceive(id: number) {
  const u = await requirePermission("order:write");
  const e = await db.experiment.findUniqueOrThrow({ where: { id }, include: { customer: true, schemes: { where: { active: true } } } });
  if (e.conclusion !== "通过") redirect(`/experiments/${id}?err=${encodeURIComponent("实验通过后才能一键接单")}`);
  let scheme;
  try {
    scheme = await publishScheme(id, false);
  } catch (err) {
    unstable_rethrow(err);
    redirect(`/experiments/${id}?err=${encodeURIComponent(err instanceof Error ? err.message : "无法使用确认方案")}`);
  }
  const k = `SO-${dayKey(new Date()).slice(2).replace(/-/g, "")}-`;
  const spec = e.width ? `${e.thickness ?? ""}×${e.width}mm` : e.thickness ? `${e.thickness}mm` : "";
  const factory = await db.customerFactory.findFirst({ where: { customerId: e.customerId } });
  const o = await withLock("seq:SO", () =>
    db.$transaction(async (tx) => {
      const no = await nextCode(
        k,
        2,
        async (t) => {
          const last = await t.order.findFirst({ where: { no: { startsWith: k } }, orderBy: { no: "desc" }, select: { no: true } });
          return parseTailSeq(last?.no, k);
        },
        tx,
      );
      const created = await tx.order.create({
        data: {
          no, customerId: e.customerId, factoryId: factory?.factoryId ?? null, styleNo: e.styleNo, status: "已接单",
          salesId: e.customer.salesId ?? u.id, followerId: u.id, settlement: e.customer.settlement, taxIncluded: e.customer.taxIncluded,
          dueDate: parseDay(dayKey(new Date(Date.now() + 7 * 86400000))),
          note: `一键接单：来自实验 ${e.no}（方案 ${scheme.code}）· ${e.modelCode} ${spec} ${e.color ?? ""}。交期先按 7 天后，制单时请和客户确认`,
        },
      });
      await tx.orderExperiment.create({ data: { orderId: created.id, experimentId: e.id, note: "一键接单", userId: u.id } });
      await tx.followUp.create({ data: { orderId: created.id, userId: u.id, content: `登记接单（实验 ${e.no} 一键接单）`, isSystem: true } });
      return created;
    }),
  );
  revalidatePath("/");
  redirect(`/orders/${o.id}?msg=${encodeURIComponent(`已从实验 ${e.no} 生成接单记录。请在 4 小时内制单：制单时可在"快速添加"里一键带出方案 ${scheme.code}`)}`);
}
