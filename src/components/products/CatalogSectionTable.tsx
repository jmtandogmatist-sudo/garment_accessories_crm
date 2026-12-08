"use client";

import { Fragment } from "react";
import Link from "next/link";
import {
  categoryMeta,
  colorSwatchStyle,
  shortSupplierName,
  type SeriesFamily,
} from "@/lib/productTaxonomy";
import { RULE_TONE, fmtPriceRange, type CatalogSeriesItem } from "./types";

interface CatalogSectionTableProps {
  families: SeriesFamily<CatalogSeriesItem>[];
  viewMode: "category" | "supplier";
  canSeeCost: boolean;
  qNorm: string;
  matchesItem: (it: CatalogSeriesItem, q: string) => boolean;
  isFamilyExpanded: (fam: SeriesFamily<CatalogSeriesItem>, variantMatched: boolean) => boolean;
  onToggleFamily: (key: string) => void;
  onOpenDrawer: (seriesId: number, familyKey: string) => void;
}

export function CatalogSectionTable({
  families,
  viewMode,
  canSeeCost,
  qNorm,
  matchesItem,
  isFamilyExpanded,
  onToggleFamily,
  onOpenDrawer,
}: CatalogSectionTableProps) {
  return (
    <div className="hidden max-h-[72vh] overflow-auto md:block">
      <table className="tbl">
        <thead className="sticky top-0 z-10 bg-surface-ice shadow-[0_1px_0_var(--border-subtle)]">
          <tr>
            <th className="min-w-[220px] bg-surface-ice">产品系列与特性</th>
            <th className="bg-surface-ice whitespace-nowrap">型号范围</th>
            <th className="bg-surface-ice whitespace-nowrap">
              {viewMode === "category" ? "供应商" : "标准大类"}
            </th>
            <th className="bg-surface-ice text-right whitespace-nowrap">
              {canSeeCost ? "规格与表价（含税）" : "规格与参考售价"}
            </th>
            <th className="bg-surface-ice whitespace-nowrap">特殊规则</th>
            <th className="bg-surface-ice text-right whitespace-nowrap">
              {canSeeCost ? "系数 / 查价" : "操作"}
            </th>
          </tr>
        </thead>
        <tbody>
          {families.map((fam) => {
            const p = fam.primary;
            const hasVariants = fam.variants.length > 0;
            const variantMatched = !!qNorm && fam.variants.some((v) => matchesItem(v, qNorm));
            const isExpanded = isFamilyExpanded(fam, variantMatched);
            const priceText = fmtPriceRange(p.priceSummary.minPrice, p.priceSummary.maxPrice);
            const pSwatch = colorSwatchStyle(p.variantLabel);
            const pCat = categoryMeta(p.standardCategory);
            const specMeta = [
              p.priceSummary.thicknessSummary && `厚 ${p.priceSummary.thicknessSummary}`,
              p.priceSummary.widthSummary,
              p.priceCount > 0 ? `${p.priceCount} 档` : null,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <Fragment key={fam.key}>
                <tr
                  className={`group transition-colors hover:bg-canvas ${
                    p.active ? "" : "opacity-55"
                  }`}
                >
                  <td className="border-l-2 border-l-transparent group-hover:border-l-brand-teal">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {pSwatch && (
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-border-strong"
                          style={{ background: pSwatch }}
                          title={p.variantLabel ?? undefined}
                        />
                      )}
                      <Link href={`/products/${p.id}`} className="link text-[13.5px] font-medium">
                        {p.displayName}
                      </Link>
                      {p.variantLabel && (
                        <span className="rounded bg-surface-ice px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                          {p.variantLabel}
                        </span>
                      )}
                      {!p.active && <span className="badge b-gray">已停用</span>}
                      {hasVariants && (
                        <button
                          type="button"
                          onClick={() => onToggleFamily(fam.key)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            isExpanded
                              ? "border-brand-teal bg-brand-teal-soft text-brand-teal-dark"
                              : "border-border-subtle bg-canvas text-ink-secondary hover:border-brand-teal/50 hover:text-brand-teal-dark"
                          }`}
                        >
                          <span>{isExpanded ? "▾" : "▸"}</span>
                          <span>+{fam.variants.length} 种颜色/变体</span>
                        </button>
                      )}
                    </div>
                    {p.tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {p.tags.map((tg) => (
                          <span
                            key={tg}
                            className="rounded border border-border-subtle bg-canvas px-1.5 py-0.25 text-[11px] text-ink-secondary"
                          >
                            {tg}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>

                  <td className="whitespace-nowrap">
                    <code className="inline-block rounded bg-surface-ice px-2 py-0.5 font-mono text-[12px] font-medium whitespace-nowrap text-brand-navy">
                      {p.cleanModelRange}
                    </code>
                  </td>

                  <td className="whitespace-nowrap">
                    {viewMode === "category" ? (
                      <span
                        className="inline-block rounded-md border border-border-subtle bg-surface px-2 py-0.5 text-xs whitespace-nowrap text-ink-secondary"
                        title={p.supplierName}
                      >
                        {shortSupplierName(p.supplierName)}
                      </span>
                    ) : (
                      <span className={`badge ${pCat.tone}`}>{pCat.short}</span>
                    )}
                  </td>

                  <td className="text-right whitespace-nowrap tabular-nums">
                    {priceText ? (
                      <>
                        <div className="font-mono font-semibold text-brand-navy">
                          {priceText}
                          <span className="ml-0.5 font-sans text-[11px] font-normal text-muted">
                            /{p.pricingUnit}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11.5px] text-muted">
                          {specMeta}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs font-medium text-amber-700">暂无价格</span>
                    )}
                  </td>

                  <td>
                    {p.ruleBadges.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {p.ruleBadges.map((b, i) => (
                          <span
                            key={`${b.label}-${i}`}
                            title={b.detail}
                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${RULE_TONE[b.tone]}`}
                          >
                            {b.label}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="font-mono text-xs whitespace-nowrap text-muted">
                        {p.pricingUnit === "平方米" ? "整幅计价" : "常规 100m/盘"}
                      </span>
                    )}
                  </td>

                  <td className="text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      {canSeeCost && p.defaultMarkup != null && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                            Math.abs(p.defaultMarkup - 1.25) > 1e-6
                              ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                              : "bg-surface-ice text-muted"
                          }`}
                          title="默认加价系数"
                        >
                          ×{p.defaultMarkup}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenDrawer(p.id, fam.key)}
                        className="btn btn-sm border-brand-teal/40 text-brand-teal-dark hover:border-brand-teal hover:bg-brand-teal-soft"
                      >
                        快速查价
                      </button>
                    </div>
                  </td>
                </tr>

                {hasVariants &&
                  isExpanded &&
                  fam.variants.map((v) => {
                    const vPrice = fmtPriceRange(v.priceSummary.minPrice, v.priceSummary.maxPrice);
                    const vSwatch = colorSwatchStyle(v.variantLabel);
                    const vHit = !!qNorm && matchesItem(v, qNorm);
                    const vMeta = [
                      v.priceSummary.thicknessSummary && `厚 ${v.priceSummary.thicknessSummary}`,
                      v.priceSummary.widthSummary,
                      v.priceCount > 0 ? `${v.priceCount} 档` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <tr
                        key={v.id}
                        className={vHit ? "bg-brand-teal-soft/45" : "bg-canvas/75"}
                      >
                        <td className="pl-7">
                          <div className="flex items-center gap-2 border-l-2 border-brand-teal/55 pl-2.5">
                            {vSwatch && (
                              <span
                                className="h-3 w-3 shrink-0 rounded-full border border-border-strong"
                                style={{ background: vSwatch }}
                              />
                            )}
                            <Link href={`/products/${v.id}`} className="link text-[13px]">
                              {v.variantLabel
                                ? `${v.variantLabel} · ${v.displayName}`
                                : `${v.displayName}（${v.cleanModelRange}）`}
                            </Link>
                            {vHit && <span className="badge b-blue text-[10px]">匹配</span>}
                            {!v.active && <span className="badge b-gray">已停用</span>}
                          </div>
                        </td>
                        <td className="whitespace-nowrap">
                          <code className="inline-block rounded bg-surface px-2 py-0.5 font-mono text-[11.5px] whitespace-nowrap text-ink-secondary ring-1 ring-border-subtle">
                            {v.cleanModelRange}
                          </code>
                        </td>
                        <td className="text-xs whitespace-nowrap text-muted">子款变体</td>
                        <td className="text-right whitespace-nowrap tabular-nums">
                          {vPrice ? (
                            <>
                              <div className="font-mono text-[13px] font-medium text-brand-navy">
                                {vPrice}
                                <span className="ml-0.5 font-sans text-[11px] font-normal text-muted">
                                  /{v.pricingUnit}
                                </span>
                              </div>
                              <div className="font-mono text-[11px] text-muted">{vMeta}</div>
                            </>
                          ) : (
                            <span className="text-xs text-amber-700">暂无价格</span>
                          )}
                        </td>
                        <td>
                          {v.ruleBadges.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {v.ruleBadges.map((b, i) => (
                                <span
                                  key={`${b.label}-${i}`}
                                  title={b.detail}
                                  className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium whitespace-nowrap ${RULE_TONE[b.tone]}`}
                                >
                                  {b.label}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs whitespace-nowrap text-muted">同主系列</span>
                          )}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => onOpenDrawer(v.id, fam.key)}
                            className="btn btn-sm"
                          >
                            查价
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
