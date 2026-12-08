"use client";

import Link from "next/link";
import {
  categoryMeta,
  shortSupplierName,
  type SeriesFamily,
} from "@/lib/productTaxonomy";
import { RULE_TONE, fmtPriceRange, type CatalogSeriesItem } from "./types";

interface CatalogMobileListProps {
  families: SeriesFamily<CatalogSeriesItem>[];
  viewMode: "category" | "supplier";
  qNorm: string;
  matchesItem: (it: CatalogSeriesItem, q: string) => boolean;
  isFamilyExpanded: (fam: SeriesFamily<CatalogSeriesItem>, variantMatched: boolean) => boolean;
  onToggleFamily: (key: string) => void;
  onOpenDrawer: (seriesId: number, familyKey: string) => void;
}

export function CatalogMobileList({
  families,
  viewMode,
  qNorm,
  matchesItem,
  isFamilyExpanded,
  onToggleFamily,
  onOpenDrawer,
}: CatalogMobileListProps) {
  return (
    <div className="divide-y divide-border-subtle md:hidden">
      {families.map((fam) => {
        const p = fam.primary;
        const priceText = fmtPriceRange(p.priceSummary.minPrice, p.priceSummary.maxPrice);
        const hasVariants = fam.variants.length > 0;
        const variantMatched = !!qNorm && fam.variants.some((v) => matchesItem(v, qNorm));
        const isExpanded = isFamilyExpanded(fam, variantMatched);

        return (
          <div key={fam.key} className="space-y-2 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/products/${p.id}`} className="link text-[14px] font-semibold">
                  {p.displayName}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <code className="rounded bg-surface-ice px-1.5 py-0.5 font-mono text-[11px] text-brand-navy">
                    {p.cleanModelRange}
                  </code>
                  <span className="text-[11px] text-muted">
                    {viewMode === "category"
                      ? shortSupplierName(p.supplierName)
                      : categoryMeta(p.standardCategory).short}
                  </span>
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                {priceText ? (
                  <div className="font-mono text-[14px] font-semibold text-brand-navy">
                    {priceText}
                    <span className="font-sans text-[11px] font-normal text-muted">
                      /{p.pricingUnit}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-amber-700">暂无价格</span>
                )}
                <div className="font-mono text-[11px] text-muted">{p.priceCount} 档</div>
              </div>
            </div>

            {(p.tags.length > 0 || p.ruleBadges.length > 0) && (
              <div className="flex flex-wrap gap-1">
                {p.tags.map((tg) => (
                  <span
                    key={tg}
                    className="rounded bg-canvas px-1.5 py-0.5 text-[11px] text-ink-secondary border border-border-subtle"
                  >
                    {tg}
                  </span>
                ))}
                {p.ruleBadges.map((b, i) => (
                  <span
                    key={i}
                    className={`rounded border px-1.5 py-0.5 text-[11px] ${RULE_TONE[b.tone]}`}
                  >
                    {b.label}
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              {hasVariants ? (
                <button
                  type="button"
                  onClick={() => onToggleFamily(fam.key)}
                  className="text-xs font-medium text-brand-teal-dark"
                >
                  {isExpanded ? "▾ 收起" : `▸ 展开 +${fam.variants.length} 种颜色/变体`}
                </button>
              ) : (
                <span className="font-mono text-[11px] text-muted">
                  {[p.priceSummary.thicknessSummary, p.priceSummary.widthSummary]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              )}
              <button
                type="button"
                onClick={() => onOpenDrawer(p.id, fam.key)}
                className="btn btn-sm border-brand-teal/40 text-brand-teal-dark"
              >
                快速查价
              </button>
            </div>

            {hasVariants && isExpanded && (
              <div className="space-y-1.5 rounded-lg bg-surface-ice/60 p-2">
                {fam.variants.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-2 text-xs">
                    <Link href={`/products/${v.id}`} className="link truncate">
                      {v.variantLabel ?? v.cleanModelRange}（<span className="font-mono">{v.cleanModelRange}</span>）
                    </Link>
                    <button
                      type="button"
                      onClick={() => onOpenDrawer(v.id, fam.key)}
                      className="btn btn-sm shrink-0"
                    >
                      查价
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
