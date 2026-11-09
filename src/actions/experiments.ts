"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey, parseDay } from "@/lib/dates";
import { pad } from "@/lib/codes";

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  return v == null ? null : Number(v);
};

export async function createExperiment(f: FormData) {
  await requireUser();
  const customerId = n(f, "customerId");
  const fabric = s(f, "fabric");
  const modelCode = s(f, "modelCode");
  if (!customerId || !fabric || !modelCode) throw new Error("请填写客户、面料和胶条型号");
  const k = "EX-" + dayKey(new Date()).slice(2).replace(/-/g, "");
  const count = await db.experiment.count({ where: { no: { startsWith: k } } });
  const testIds = f.getAll("tests").map(Number);
  const e = await db.experiment.create({
    data: {
      no: `${k}-${pad(count + 1)}`, customerId, fabric, modelCode: modelCode.toUpperCase(),
      styleNo: s(f, "styleNo"), requirement: s(f, "requirement"), thickness: n(f, "thickness"), width: n(f, "width"), color: s(f, "color"),
      temperature: s(f, "temperature"), pressTime: s(f, "pressTime"), pressure: s(f, "pressure"), equipment: s(f, "equipment"),
      executor: s(f, "executor") ?? "我们", tester: s(f, "tester"), testDate: parseDay(s(f, "testDate") ?? dayKey(new Date())), note: s(f, "note"),
      tests: { create: testIds.map((testItemId) => ({ testItemId, requirement: s(f, `req_${testItemId}`) })) },
    },
  });
  redirect(`/experiments/${e.id}`);
}

export async function saveResults(id: number, f: FormData) {
  await requireUser();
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
  await requireUser();
  const testItemId = n(f, "testItemId");
  if (testItemId) await db.experimentTest.create({ data: { experimentId: id, testItemId } });
  revalidatePath(`/experiments/${id}`);
}

export async function removeTest(testId: number) {
  await requireUser();
  const t = await db.experimentTest.delete({ where: { id: testId } });
  revalidatePath(`/experiments/${t.experimentId}`);
}

/** 实验通过后形成"确认方案"，录单时引用 */
export async function createScheme(id: number) {
  await requireUser();
  const e = await db.experiment.findUniqueOrThrow({ where: { id } });
  if (e.conclusion !== "通过") throw new Error("实验通过后才能形成方案");
  const count = await db.scheme.count();
  await db.scheme.create({
    data: {
      code: `FA-${pad(count + 1, 3)}`, customerId: e.customerId, experimentId: e.id, fabric: e.fabric, modelCode: e.modelCode,
      thickness: e.thickness, width: e.width, color: e.color, params: [e.temperature, e.pressTime, e.pressure].filter(Boolean).join(" / "),
    },
  });
  revalidatePath(`/experiments/${id}`);
}

export async function toggleScheme(schemeId: number) {
  await requireUser();
  const sc = await db.scheme.findUniqueOrThrow({ where: { id: schemeId } });
  await db.scheme.update({ where: { id: schemeId }, data: { active: !sc.active } });
  if (sc.experimentId) revalidatePath(`/experiments/${sc.experimentId}`);
  revalidatePath(`/customers/${sc.customerId}`);
}
