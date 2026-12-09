import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import ProductsCatalog, { type CatalogSeriesItem } from "@/components/ProductsCatalog";
import type { CatalogViewMode } from "@/components/products/types";
import {
  extractRuleHighlights,
  formatModelRange,
  normalizeSeriesProfile,
  summarizeSeriesPrices,
} from "@/lib/productTaxonomy";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    msg?: string;
    all?: string;
    cat?: string;
    supplier?: string;
    unit?: string;
    view?: string;
  }>;
}) {
  const u = await requireUser();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const showAll = sp.all === "1";
  const initialView: CatalogViewMode =
    sp.view === "supplier" ? "supplier" : sp.view === "flat" ? "flat" : "category";

  // 如果搜索词命中了内部规格编码或客户/供应商别名，把对应的 seriesId 一并纳入搜索结果
  const matchedSpecSeriesIds = q
    ? (
        await db.productSpec.findMany({
          where: {
            seriesId: { not: null },
            OR: [
              { code: { contains: q.normalize("NFKC"), mode: "insensitive" } },
              { modelCode: { contains: q.normalize("NFKC"), mode: "insensitive" } },
              { aliases: { some: { alias: { contains: q.normalize("NFKC"), mode: "insensitive" } } } },
            ],
          },
          select: { seriesId: true },
        })
      )
        .map((x) => x.seriesId)
        .filter((x): x is number => x != null)
    : [];

  const ci = q ? { contains: q.normalize("NFKC"), mode: "insensitive" as const } : undefined;

  const [series, inactiveCount, suppliers, customers, specs] = await Promise.all([
    db.productSeries.findMany({
      where: {
        ...(showAll ? {} : { active: true }),
        ...(ci
          ? {
              OR: [
                { name: ci },
                { displayName: ci },
                { modelRange: ci },
                { modelCodes: ci },
                { standardCategory: ci },
                { category: ci },
                { variantLabel: ci },
                { tags: ci },
                { notes: ci },
                { supplier: { name: ci } },
                ...(matchedSpecSeriesIds.length ? [{ id: { in: matchedSpecSeriesIds } }] : []),
              ],
            }
          : {}),
      },
      include: {
        supplier: { select: { id: true, name: true } },
        prices: {
          select: { thickness: true, width: true, widthLabel: true, priceTax: true, priceNoTax: true },
          orderBy: [{ thickness: "asc" }, { width: "asc" }],
        },
        _count: { select: { fullWidths: true } },
      },
      orderBy: [{ supplierId: "asc" }, { id: "asc" }],
    }),
    db.productSeries.count({ where: { active: false } }),
    db.supplier.findMany({
      orderBy: { id: "asc" },
      include: { _count: { select: { series: true } } },
    }),
    db.customer.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, settlement: true, taxIncluded: true },
    }),
    db.productSpec.findMany({
      where: { active: true },
      select: {
        seriesId: true,
        code: true,
        modelCode: true,
        aliases: { select: { alias: true } },
      },
    }),
  ]);

  const aliasesBySeries = new Map<number, string[]>();
  for (const spec of specs) {
    if (!spec.seriesId) continue;
    const arr = aliasesBySeries.get(spec.seriesId) ?? [];
    arr.push(spec.code, spec.modelCode, ...spec.aliases.map((a) => a.alias));
    aliasesBySeries.set(spec.seriesId, arr);
  }

  // 构建前端渲染对象：非成本角色仅获得“已乘默认系数”的参考售价区间，绝不下发原表价和系数
  const items: CatalogSeriesItem[] = series.map((s) => {
    const fallback = normalizeSeriesProfile({
      name: s.name,
      category: s.category,
      modelRange: s.modelRange,
      pricingUnit: s.pricingUnit,
      notes: s.notes,
      supplierName: s.supplier.name,
    });
    const displayName = s.displayName ?? fallback.displayName;
    const standardCategory = s.standardCategory ?? fallback.standardCategory;
    const modelCodes = s.modelCodes ?? fallback.modelCodes;
    const familyKey = s.familyKey ?? `${displayName}|${s.pricingUnit}`;
    const variantLabel = s.variantLabel ?? fallback.variantLabel;
    const rawTags = s.tags ?? fallback.tags ?? "";
    const tags = rawTags
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const priceRows = s.prices.map((p) => ({
      thickness: p.thickness,
      width: p.width,
      widthLabel: p.widthLabel,
      priceTax: Number(p.priceTax),
      priceNoTax: p.priceNoTax == null ? null : Number(p.priceNoTax),
    }));

    return {
      id: s.id,
      supplierId: s.supplierId,
      supplierName: s.supplier.name,
      name: s.name,
      displayName,
      standardCategory,
      rawCategory: s.category,
      modelRange: s.modelRange,
      cleanModelRange: formatModelRange(s.modelRange, s.name, s.supplier.name),
      modelCodes,
      familyKey,
      variantLabel,
      tags,
      pricingUnit: s.pricingUnit,
      minWidth: s.minWidth,
      metersPerRoll: s.metersPerRoll,
      defaultMarkup: u.canSeeCost ? s.defaultMarkup : null,
      active: s.active,
      notes: s.notes,
      priceCount: priceRows.length,
      priceSummary: summarizeSeriesPrices(priceRows, s.pricingUnit, u.canSeeCost ? 1 : s.defaultMarkup),
      ruleBadges: extractRuleHighlights({
        pricingUnit: s.pricingUnit,
        minWidth: s.minWidth,
        metersPerRoll: s.metersPerRoll,
        notes: s.notes,
        fullWidthCount: s._count.fullWidths,
      }),
      aliasKeywords: (aliasesBySeries.get(s.id) ?? []).join(" "),
    };
  });

  return (
    <ProductsCatalog
      items={items}
      suppliers={suppliers.map((s) => ({ id: s.id, name: s.name, seriesCount: s._count.series }))}
      customers={customers}
      specCount={specs.length}
      inactiveCount={inactiveCount}
      showAll={showAll}
      initialQuery={q}
      initialCategory={sp.cat?.trim() ?? ""}
      initialSupplierId={sp.supplier?.trim() ?? ""}
      initialUnit={sp.unit?.trim() ?? ""}
      initialView={initialView}
      canSeeCost={u.canSeeCost}
      msg={sp.msg}
    />
  );
}
