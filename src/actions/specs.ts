"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { db } from "@/lib/db";
import { requireCost } from "@/lib/auth";
import { normalizeAlias } from "@/lib/productSpec";
import { lockKeys } from "@/lib/dbLock";

const read = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
function positive(f: FormData, key: string) {
  const raw = read(f, key);
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error("规格和换算数值必须为正数");
  return n;
}

async function save(fn: () => Promise<unknown>) {
  await requireCost();
  try {
    await fn();
  } catch (err) {
    unstable_rethrow(err);
    redirect(`/products/specs?err=${encodeURIComponent(err instanceof Error ? err.message : "保存失败")}`);
  }
  revalidatePath("/products/specs");
  redirect("/products/specs");
}

export async function createSpec(form: FormData) {
  await save(async () => {
    const code = normalizeAlias(read(form, "code"));
    const modelCode = normalizeAlias(read(form, "modelCode"));
    const seriesId = Number(form.get("seriesId"));
    const unit = read(form, "unit");
    const metersPerRoll = positive(form, "metersPerRoll");
    const color = read(form, "color");
    if (!code || !modelCode || code.length > 80 || modelCode.length > 80 || color.length > 80 || !["米", "盘", "平方米"].includes(unit)) throw new Error("请填写有效的内部编码、型号和单位");
    if (unit === "盘" && !metersPerRoll) throw new Error("按盘规格必须填写每盘米数");
    const series = await db.productSeries.findUniqueOrThrow({ where: { id: seriesId, active: true } });
    if ((series.pricingUnit === "平方米") !== (unit === "平方米")) throw new Error("规格单位与产品系列计价单位不匹配");
    await db.$transaction(async tx => {
      await lockKeys(tx, `product-spec:${code}`);
      if (await tx.productSpec.findUnique({ where: { code } })) throw new Error("内部编码已存在");
      await tx.productSpec.create({ data: {
        code, modelCode, seriesId, unit, metersPerRoll: unit === "盘" ? metersPerRoll : null,
        thickness: positive(form, "thickness"), width: positive(form, "width"), color: color || null,
      } });
    });
  });
}

export async function setSpecRules(id: number, form: FormData) {
  await save(async () => {
    const substituteId = Number(form.get("substituteId")) || null;
    const useConditions = read(form, "useConditions");
    if (id === substituteId || (substituteId && (!useConditions || useConditions.length > 1000))) throw new Error("请选择不同的替代规格并填写适用条件");
    await db.$transaction(async tx => {
      await lockKeys(tx, "product-spec:rules");
      const orig = await tx.productSpec.findUniqueOrThrow({ where: { id } });
      if (substituteId) {
        const replacement = await tx.productSpec.findUnique({ where: { id: substituteId, active: true } });
        if (!replacement || replacement.unit !== orig.unit) throw new Error("替代规格须启用且与原规格使用相同单位");
      }
      await tx.productSpec.update({ where: { id }, data: {
        substituteId, useConditions: substituteId ? useConditions : null, active: form.get("active") === "1",
      } });
    });
  });
}

export async function createAlias(id: number, form: FormData) {
  await save(async () => {
    const [partyType, rawId] = read(form, "party").split(":");
    const partyId = Number(rawId);
    const alias = read(form, "alias");
    if (!alias || alias.length > 80 || !Number.isInteger(partyId) || !["customer", "supplier"].includes(partyType)) throw new Error("请选择客户或供应商，并填写别名");
    if (partyType === "customer") await db.customer.findUniqueOrThrow({ where: { id: partyId } });
    else await db.supplier.findUniqueOrThrow({ where: { id: partyId } });
    const key = normalizeAlias(alias);
    await db.$transaction(async tx => {
      await lockKeys(tx, `product-alias:${partyType}:${partyId}:${key}`);
      const existing = await tx.productAlias.findUnique({ where: { partyType_partyId_key: { partyType, partyId, key } } });
      if (existing && existing.specId !== id) throw new Error("该往来方的同名规格已被其他内部编码使用");
      if (!existing) await tx.productAlias.create({ data: { specId: id, partyType, partyId, alias, key } });
    });
  });
}

export async function removeAlias(id: number) {
  await save(() => db.productAlias.delete({ where: { id } }));
}
