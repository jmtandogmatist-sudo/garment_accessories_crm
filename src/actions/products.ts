"use server";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCost } from "@/lib/auth";
import { parseAnyQuote, type ParsedSeries } from "@/lib/quoteParser";
import { normalizeSeriesProfile, STANDARD_CATEGORY_KEYS } from "@/lib/productTaxonomy";

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  if (v == null) return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const eq = (a: number | { toString(): string } | null, b: number | null) => (a == null || b == null ? a === b : Math.abs(Number(a) - b) < 1e-6);

/** 出错时回到原页面并显示提示 */
async function guard(path: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    unstable_rethrow(e);
    redirect(`${path}?err=${encodeURIComponent(e instanceof Error ? e.message : "操作失败")}`);
  }
  revalidatePath(path);
}

// ---------- 系列 ----------
export async function createSeries(f: FormData) {
  let id = 0;
  await guard("/products/new", async () => {
    await requireCost();
    const supplierId = n(f, "supplierId");
    const name = s(f, "name");
    if (!supplierId || !name) throw new Error("请选择供应商并填写系列名称");
    const supplier = await db.supplier.findUniqueOrThrow({ where: { id: supplierId }, select: { name: true } });
    const modelRange = s(f, "modelRange");
    const pricingUnit = s(f, "pricingUnit") === "平方米" ? "平方米" : "米";
    const category = s(f, "category") ?? "手工录入";
    const notes = s(f, "notes");
    const norm = normalizeSeriesProfile({ name, category, modelRange, pricingUnit, notes, supplierName: supplier.name });
    const rawStdCat = s(f, "standardCategory");
    const standardCategory = rawStdCat && STANDARD_CATEGORY_KEYS.includes(rawStdCat) ? rawStdCat : norm.standardCategory;
    const displayName = s(f, "displayName") ?? norm.displayName;
    const variantLabel = s(f, "variantLabel") ?? norm.variantLabel;
    const tags = s(f, "tags") ?? norm.tags;
    const created = await db.productSeries.create({
      data: {
        supplierId,
        name,
        displayName,
        standardCategory,
        modelRange,
        modelCodes: norm.modelCodes || null,
        familyKey: `${displayName}|${pricingUnit}`,
        variantLabel,
        tags,
        category,
        pricingUnit,
        minWidth: n(f, "minWidth"),
        metersPerRoll: n(f, "metersPerRoll") ?? (pricingUnit === "米" ? 100 : null),
        defaultMarkup: n(f, "defaultMarkup") ?? 1.25,
        notes,
      },
    });
    id = created.id;
  });
  redirect(`/products/${id}`);
}

export async function updateSeriesInfo(id: number, f: FormData) {
  await guard(`/products/${id}`, async () => {
    await requireCost();
    const name = s(f, "name");
    if (!name) throw new Error("系列名称不能为空");
    const existing = await db.productSeries.findUniqueOrThrow({ where: { id }, include: { supplier: { select: { name: true } } } });
    const nextSupplierId = n(f, "supplierId") ?? existing.supplierId;
    const supplier = nextSupplierId === existing.supplierId
      ? existing.supplier
      : await db.supplier.findUniqueOrThrow({ where: { id: nextSupplierId }, select: { name: true } });
    const category = s(f, "category");
    const modelRange = s(f, "modelRange");
    const pricingUnit = s(f, "pricingUnit") === "平方米" ? "平方米" : "米";
    const notes = s(f, "notes");
    const norm = normalizeSeriesProfile({ name, category, modelRange, pricingUnit, notes, supplierName: supplier.name });
    const rawStdCat = s(f, "standardCategory");
    const standardCategory = rawStdCat && STANDARD_CATEGORY_KEYS.includes(rawStdCat)
      ? rawStdCat
      : existing.standardCategory ?? norm.standardCategory;
    const hasDisplayField = f.has("displayName");
    const displayName = hasDisplayField ? (s(f, "displayName") ?? norm.displayName) : (existing.displayName ?? norm.displayName);
    const hasVariantField = f.has("variantLabel");
    const variantLabel = hasVariantField ? s(f, "variantLabel") : existing.variantLabel;
    const hasTagsField = f.has("tags");
    const tags = hasTagsField ? s(f, "tags") : existing.tags;
    await db.productSeries.update({
      where: { id },
      data: {
        name,
        displayName,
        standardCategory,
        category,
        modelRange,
        modelCodes: norm.modelCodes || null,
        familyKey: `${displayName}|${pricingUnit}`,
        variantLabel,
        tags,
        supplierId: nextSupplierId,
        pricingUnit,
        defaultMarkup: n(f, "defaultMarkup") ?? 1.25,
        minWidth: n(f, "minWidth"),
        metersPerRoll: n(f, "metersPerRoll"),
        notes,
      },
    });
  });
  revalidatePath("/products");
}

export async function toggleSeries(id: number) {
  await guard(`/products/${id}`, async () => {
    await requireCost();
    const x = await db.productSeries.findUniqueOrThrow({ where: { id } });
    await db.productSeries.update({ where: { id }, data: { active: !x.active } });
  });
  revalidatePath("/products");
}

export async function deleteSeries(id: number) {
  await guard(`/products/${id}`, async () => {
    await requireCost();
    const used = await db.orderItem.count({ where: { seriesId: id } });
    if (used) throw new Error(`这个系列已经用在 ${used} 条订单明细里，不能删除。可以点"停用"，录单时就不会再出现`);
    await db.productSeries.delete({ where: { id } });
  });
  revalidatePath("/products");
  redirect("/products");
}

// ---------- 价格 ----------
export async function addPrice(seriesId: number, f: FormData) {
  await guard(`/products/${seriesId}`, async () => {
    await requireCost();
    const se = await db.productSeries.findUniqueOrThrow({ where: { id: seriesId }, include: { prices: true } });
    const thickness = n(f, "thickness") ?? 0;
    const width = se.pricingUnit === "平方米" ? null : n(f, "width");
    const priceTax = n(f, "priceTax");
    if (!priceTax || priceTax <= 0) throw new Error("请填写含税价");
    if (se.pricingUnit === "米" && !width) throw new Error("请填写宽度");
    if (se.prices.some((p) => eq(p.thickness, thickness) && eq(p.width, width) && (p.widthLabel ?? "") === (s(f, "widthLabel") ?? ""))) {
      throw new Error(`已有 ${thickness}mm${width ? ` × ${width}mm` : ""} 的价格，请直接在表里修改`);
    }
    await db.priceEntry.create({ data: { seriesId, thickness, width, widthLabel: s(f, "widthLabel"), priceTax, priceNoTax: n(f, "priceNoTax") } });
  });
}

export async function deletePrice(id: number) {
  const p = await db.priceEntry.findUniqueOrThrow({ where: { id } });
  await guard(`/products/${p.seriesId}`, async () => {
    await requireCost();
    await db.priceEntry.delete({ where: { id } });
  });
}

/** 按整幅价批量生成：每米不含税价 = 整幅价 × 宽度 / 1000，含税价 = 不含税价 × (1 + 税率) */
export async function generatePrices(seriesId: number, f: FormData) {
  await guard(`/products/${seriesId}`, async () => {
    const u = await requireCost();
    const se = await db.productSeries.findUniqueOrThrow({ where: { id: seriesId }, include: { prices: true, fullWidths: true } });
    if (se.pricingUnit !== "米") throw new Error("按平方米计价的系列不需要按宽度生成");
    const thickness = n(f, "thickness");
    const sqm = n(f, "pricePerSqm");
    const rate = (n(f, "taxRate") ?? 6) / 100;
    const overwrite = f.get("overwrite") === "1";
    if (!thickness || !sqm) throw new Error("请填写厚度和整幅价");
    const widths = [...new Set(String(f.get("widths") ?? "").split(/[,，、\s]+/).filter(Boolean).flatMap((x) => {
      const m = x.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
      if (m) { const a = +m[1], b = +m[2]; return b >= a && b - a <= 200 ? Array.from({ length: Math.floor(b - a) + 1 }, (_, i) => a + i) : []; }
      const v = Number(x);
      return Number.isFinite(v) && v > 0 ? [v] : [];
    }))].sort((a, b) => a - b);
    if (!widths.length) throw new Error("请填写宽度，如：10,12,15-20,22,25");
    let created = 0, updated = 0, skipped = 0;
    for (const w of widths) {
      const noTax = r3((sqm * w) / 1000);
      const tax = r3(noTax * (1 + rate));
      const ex = se.prices.find((p) => eq(p.thickness, thickness) && eq(p.width, w));
      if (!ex) {
        await db.priceEntry.create({ data: { seriesId, thickness, width: w, priceTax: tax, priceNoTax: noTax } });
        created++;
      } else if (overwrite && (!eq(ex.priceTax, tax) || !eq(ex.priceNoTax, noTax))) {
        await db.priceEntry.update({ where: { id: ex.id }, data: { priceTax: tax, priceNoTax: noTax } });
        await db.priceChange.create({ data: { priceEntryId: ex.id, oldPriceTax: ex.priceTax, newPriceTax: tax, oldPriceNoTax: ex.priceNoTax, newPriceNoTax: noTax, userId: u.id } });
        updated++;
      } else skipped++;
    }
    const fw = se.fullWidths.find((x) => eq(x.thickness, thickness));
    if (fw) await db.fullWidthPrice.update({ where: { id: fw.id }, data: { pricePerSqm: sqm } });
    else await db.fullWidthPrice.create({ data: { seriesId, thickness, pricePerSqm: sqm } });
    redirect(`/products/${seriesId}?msg=${encodeURIComponent(`已生成：新增 ${created} 条，更新 ${updated} 条，跳过已有 ${skipped} 条`)}`);
  });
}

export async function saveFullWidth(seriesId: number, f: FormData) {
  await guard(`/products/${seriesId}`, async () => {
    await requireCost();
    const thickness = n(f, "thickness");
    const sqm = n(f, "pricePerSqm");
    if (!thickness || !sqm) throw new Error("请填写厚度和整幅价");
    const ex = await db.fullWidthPrice.findFirst({ where: { seriesId, thickness } });
    if (ex) await db.fullWidthPrice.update({ where: { id: ex.id }, data: { pricePerSqm: sqm } });
    else await db.fullWidthPrice.create({ data: { seriesId, thickness, pricePerSqm: sqm } });
  });
}

export async function deleteFullWidth(id: number) {
  const fw = await db.fullWidthPrice.findUniqueOrThrow({ where: { id } });
  await guard(`/products/${fw.seriesId}`, async () => {
    await requireCost();
    await db.fullWidthPrice.delete({ where: { id } });
  });
}

// ---------- 型号 ----------
// ---------- 导入报价单 ----------
export type ImportPreview = {
  jobId: number;
  format: string;
  supplier: string;
  footer: string[];
  rows: { name: string; modelRange: string; status: "新系列" | "已有系列"; newPrices: number; changed: { spec: string; old: number; now: number }[]; same: number; fullWidths: number }[];
  error?: string;
};

export async function previewImport(_prev: ImportPreview | null, f: FormData): Promise<ImportPreview | null> {
  const u = await requireCost();
  const supplierId = n(f, "supplierId");
  const file = f.get("file");
  const empty = { jobId: 0, format: "", supplier: "", footer: [], rows: [] };
  if (!supplierId) return { ...empty, error: "请选择供应商" };
  if (!(file instanceof File) || !file.size) return { ...empty, error: "请选择 Excel 文件（.xls / .xlsx）" };
  if (file.size > 10 * 1024 * 1024) return { ...empty, error: "文件太大（超过 10MB）" };
  let parsed: ReturnType<typeof parseAnyQuote>;
  try {
    parsed = parseAnyQuote(Buffer.from(await file.arrayBuffer()));
  } catch {
    return { ...empty, error: "文件读取失败，请确认是 Excel 文件" };
  }
  if (!parsed.series.length) return { ...empty, format: parsed.format, error: "没有识别出价格。请用系统标准模板（页面上可以下载），或发给开发人员适配新的报价单格式" };
  const supplier = await db.supplier.findUniqueOrThrow({ where: { id: supplierId } });
  const existing = await db.productSeries.findMany({ where: { supplierId }, include: { prices: true } });
  const rows: ImportPreview["rows"] = parsed.series.map((ps) => {
    const ex = existing.find((e) => e.name === ps.name && (e.modelRange ?? "") === ps.modelRange);
    const changed: ImportPreview["rows"][number]["changed"] = [];
    let newPrices = 0, same = 0;
    for (const p of ps.prices) {
      const old = ex?.prices.find((x) => eq(x.thickness, p.thickness) && eq(x.width, p.width) && (x.widthLabel ?? "") === (p.widthLabel ?? ""));
      if (!old) newPrices++;
      else if (!eq(old.priceTax, p.priceTax) || !eq(old.priceNoTax, p.priceNoTax)) changed.push({ spec: `${p.thickness}${p.width ? `×${p.width}` : ""}mm`, old: Number(old.priceTax), now: p.priceTax });
      else same++;
    }
    return { name: ps.name, modelRange: ps.modelRange, status: ex ? "已有系列" : "新系列", newPrices, changed, same, fullWidths: ps.fullWidths.length };
  });
  const job = await db.importJob.create({ data: { supplierId, fileName: file.name, payload: JSON.stringify({ series: parsed.series, footer: parsed.footer }), userId: u.id } });
  return { jobId: job.id, format: parsed.format, supplier: supplier.name, footer: parsed.footer, rows };
}

/** 确认导入：新系列新建；已有系列更新价格（记录调价）、补充型号和整幅价。文件里没有的旧价格不删除。 */
export async function applyImport(jobId: number) {
  const u = await requireCost();
  const job = await db.importJob.findUniqueOrThrow({ where: { id: jobId } });
  if (job.appliedAt) redirect(`/products?msg=${encodeURIComponent("这份文件已经导入过了")}`);
  const supplier = await db.supplier.findUniqueOrThrow({ where: { id: job.supplierId }, select: { name: true } });
  const { series, footer } = JSON.parse(job.payload) as { series: ParsedSeries[]; footer: string[] };
  let newSeries = 0, newPrices = 0, changed = 0;
  for (const ps of series) {
    const ex = await db.productSeries.findFirst({ where: { supplierId: job.supplierId, name: ps.name, modelRange: ps.modelRange }, include: { prices: true, fullWidths: true } });
    const notesText = ps.notes.join("\n") || null;
    const norm = normalizeSeriesProfile({
      name: ps.name,
      category: ps.category,
      modelRange: ps.modelRange,
      pricingUnit: ps.pricingUnit,
      notes: notesText,
      supplierName: supplier.name,
    });
    if (!ex) {
      await db.productSeries.create({
        data: {
          supplierId: job.supplierId,
          name: ps.name,
          displayName: norm.displayName,
          standardCategory: norm.standardCategory,
          category: ps.category,
          modelRange: ps.modelRange,
          modelCodes: norm.modelCodes || null,
          familyKey: norm.familyKey,
          variantLabel: norm.variantLabel,
          tags: norm.tags,
          pricingUnit: ps.pricingUnit,
          minWidth: ps.minWidth,
          metersPerRoll: ps.metersPerRoll ?? (ps.pricingUnit === "米" ? 100 : null),
          notes: notesText,
          prices: { create: ps.prices },
          fullWidths: { create: ps.fullWidths },
        },
      });
      newSeries++;
      newPrices += ps.prices.length;
      continue;
    }
    for (const p of ps.prices) {
      const old = ex.prices.find((x) => eq(x.thickness, p.thickness) && eq(x.width, p.width) && (x.widthLabel ?? "") === (p.widthLabel ?? ""));
      if (!old) { await db.priceEntry.create({ data: { seriesId: ex.id, ...p } }); newPrices++; }
      else if (!eq(old.priceTax, p.priceTax) || !eq(old.priceNoTax, p.priceNoTax)) {
        await db.priceEntry.update({ where: { id: old.id }, data: { priceTax: p.priceTax, priceNoTax: p.priceNoTax } });
        await db.priceChange.create({ data: { priceEntryId: old.id, oldPriceTax: old.priceTax, newPriceTax: p.priceTax, oldPriceNoTax: old.priceNoTax, newPriceNoTax: p.priceNoTax, userId: u.id } });
        changed++;
      }
    }
    for (const fw of ps.fullWidths) {
      const o = ex.fullWidths.find((x) => eq(x.thickness, fw.thickness));
      if (o) await db.fullWidthPrice.update({ where: { id: o.id }, data: { pricePerSqm: fw.pricePerSqm } });
      else await db.fullWidthPrice.create({ data: { seriesId: ex.id, ...fw } });
    }
    const notes = [...new Set([...(ex.notes ? ex.notes.split("\n") : []), ...ps.notes])].join("\n");
    await db.productSeries.update({
      where: { id: ex.id },
      data: {
        notes: notes || null,
        minWidth: ps.minWidth ?? ex.minWidth,
        metersPerRoll: ps.metersPerRoll ?? ex.metersPerRoll,
        displayName: ex.displayName ?? norm.displayName,
        standardCategory: ex.standardCategory ?? norm.standardCategory,
        modelCodes: norm.modelCodes || ex.modelCodes,
        familyKey: ex.familyKey ?? norm.familyKey,
        variantLabel: ex.variantLabel ?? norm.variantLabel,
        tags: ex.tags ?? norm.tags,
      },
    });
  }
  if (footer.length) {
    const rebate = footer.filter((l) => l.includes("折") || l.includes("返点")).join("\n");
    const ship = footer.find((l) => l.includes("代发"));
    await db.supplier.update({ where: { id: job.supplierId }, data: { ...(rebate ? { rebateRule: rebate } : {}), ...(ship ? { shippingRule: ship } : {}) } });
  }
  await db.importJob.update({ where: { id: jobId }, data: { appliedAt: new Date() } });
  revalidatePath("/products");
  redirect(`/products?msg=${encodeURIComponent(`导入完成：新系列 ${newSeries} 个，新增价格 ${newPrices} 条，调价 ${changed} 条`)}`);
}
