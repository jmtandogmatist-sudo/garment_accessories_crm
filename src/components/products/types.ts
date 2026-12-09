import type { PriceSummary, RuleBadge } from "@/lib/productTaxonomy";

export type CatalogSeriesItem = {
  id: number;
  supplierId: number;
  supplierName: string;
  name: string;
  displayName: string;
  standardCategory: string;
  rawCategory: string | null;
  modelRange: string | null;
  cleanModelRange: string;
  modelCodes: string;
  familyKey: string;
  variantLabel: string | null;
  tags: string[];
  pricingUnit: string;
  minWidth: number | null;
  metersPerRoll: number | null;
  defaultMarkup: number | null; // 非成本角色恒为 null
  active: boolean;
  notes: string | null;
  priceCount: number;
  priceSummary: PriceSummary;
  ruleBadges: RuleBadge[];
  aliasKeywords: string;
};

export type CatalogViewMode = "category" | "flat" | "supplier";

export function fmtPriceRange(min: number | null, max: number | null) {
  if (min == null || max == null) return null;
  const f = (n: number) => Number(n.toFixed(3));
  if (Math.abs(min - max) < 1e-6) return `¥${f(min)}`;
  return `¥${f(min)} ~ ¥${f(max)}`;
}

export function fmtScaledPriceRange(min: number | null, max: number | null, factor: number) {
  if (min == null || max == null || !Number.isFinite(factor) || factor <= 0) return null;
  const scale = (n: number) => Math.round(n * factor * 1000) / 1000;
  return fmtPriceRange(scale(min), scale(max));
}

export const RULE_TONE: Record<RuleBadge["tone"], string> = {
  amber: "border-amber-200/80 bg-amber-50 text-amber-800",
  teal: "border-sky-200/80 bg-sky-50 text-[#0284C7]",
  rose: "border-rose-200/80 bg-rose-50 text-rose-700",
  slate: "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]",
};
