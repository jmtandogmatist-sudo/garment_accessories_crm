"use client";

import Link from "next/link";
import {
  categoryMeta,
  shortSupplierName,
} from "@/lib/productTaxonomy";
import type { CatalogTableSection } from "./CatalogSectionTable";
import {
  RULE_TONE,
  fmtPriceRange,
  fmtScaledPriceRange,
  type CatalogSeriesItem,
  type CatalogViewMode,
} from "./types";
import type { SeriesFamily } from "@/lib/productTaxonomy";

interface CatalogMobileListProps {
  sections: CatalogTableSection[];
  viewMode: CatalogViewMode;
  canSeeCost: boolean;
  simMarkupFactor: number | null;
  qNorm: string;
  matchesItem: (it: CatalogSeriesItem, q: string) => boolean;
  isFamilyExpanded: (fam: SeriesFamily<CatalogSeriesItem>, variantMatched: boolean) => boolean;
  onToggleFamily: (key: string) => void;
  onOpenDrawer: (seriesId: number, familyKey: string) => void;
}

export function CatalogMobileList({
  sections,
  viewMode,
  canSeeCost,
  simMarkupFactor,
  qNorm,
  matchesItem,
  isFamilyExpanded,
  onToggleFamily,
  onOpenDrawer,
}: CatalogMobileListProps) {
  return (
    <div className="space-y-3 md:hidden">
      {sections.map((sec) => {
        const secSeriesCount = sec.families.reduce((n, f) => n + 1 + f.variants.length, 0);
        return (
          <section key={sec.id} className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            {viewMode !== "flat" && (
              <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F1F5F9] px-3.5 py-2.5">
                <h2 className="text-[13.5px] font-semibold text-[#0F172A]">{sec.title}</h2>
                <span className="font-mono text-[11px] text-[#64748B] tabular-nums">{secSeriesCount} 个系列</span>
              </div>
            )}

            <div className="divide-y divide-[#E2E8F0]">
              {sec.families.map((fam) => {
                const p = fam.primary;
                const priceText = fmtPriceRange(p.priceSummary.minPrice, p.priceSummary.maxPrice);
                const simText =
                  canSeeCost && simMarkupFactor != null
                    ? fmtScaledPriceRange(p.priceSummary.minPrice, p.priceSummary.maxPrice, simMarkupFactor)
                    : null;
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
                          <code className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] text-[#0F172A]">
                            {p.cleanModelRange}
                          </code>
                          <span className="text-[11px] text-[#64748B]">
                            {viewMode === "supplier"
                              ? categoryMeta(p.standardCategory).short
                              : shortSupplierName(p.supplierName)}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        {priceText ? (
                          <div className="font-mono text-[14px] font-semibold text-[#0F172A]">
                            {priceText}
                            <span className="font-sans text-[11px] font-normal text-[#64748B]">
                              /{p.pricingUnit}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[#F59E0B]">暂无价格</span>
                        )}
                        {simText && (
                          <div className="font-mono text-[10.5px] text-[#0284C7]">
                            模拟 ×{simMarkupFactor}: {simText}
                          </div>
                        )}
                        <div className="font-mono text-[11px] text-[#64748B]">{p.priceCount} 档</div>
                      </div>
                    </div>

                    {(p.tags.length > 0 || p.ruleBadges.length > 0) && (
                      <div className="flex flex-wrap gap-1">
                        {p.tags.map((tg) => (
                          <span
                            key={tg}
                            className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] text-[#475569]"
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
                          className="text-xs font-medium text-[#0284C7]"
                        >
                          {isExpanded ? "▾ 收起" : `▸ 展开 +${fam.variants.length} 种颜色/变体`}
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                          {[p.priceSummary.thicknessSummary, p.priceSummary.widthSummary]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenDrawer(p.id, fam.key)}
                        className="btn btn-sm border-[#0284C7]/40 text-[#0284C7]"
                      >
                        快速查价
                      </button>
                    </div>

                    {hasVariants && isExpanded && (
                      <div className="space-y-1.5 rounded-lg bg-[#F8FAFC] p-2">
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
          </section>
        );
      })}
    </div>
  );
}
