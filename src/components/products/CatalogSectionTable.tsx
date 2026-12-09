"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import {
  categoryMeta,
  colorSwatchStyle,
  shortSupplierName,
  type SeriesFamily,
} from "@/lib/productTaxonomy";
import {
  RULE_TONE,
  fmtPriceRange,
  fmtScaledPriceRange,
  type CatalogSeriesItem,
  type CatalogViewMode,
} from "./types";

export interface CatalogTableSection {
  id: string;
  title: string;
  subtitle?: string;
  families: SeriesFamily<CatalogSeriesItem>[];
}

interface CatalogSectionTableProps {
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

export function CatalogSectionTable({
  sections,
  viewMode,
  canSeeCost,
  simMarkupFactor,
  qNorm,
  matchesItem,
  isFamilyExpanded,
  onToggleFamily,
  onOpenDrawer,
}: CatalogSectionTableProps) {
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const toggleSection = (id: string) => {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyModel = async (id: number, text: string) => {
    if (!text || text === "—") return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const showGroupHeaders = viewMode !== "flat";

  const renderSpecsColumn = (item: CatalogSeriesItem) => {
    const thickness = item.priceSummary.thicknessSummary || "—";
    const width = item.priceSummary.widthSummary || (item.pricingUnit === "平方米" ? "整幅" : "—");
    return (
      <div className="space-y-0.5 font-mono text-[12px] tabular-nums">
        <div className="flex items-center gap-1.5 text-[#0F172A]">
          <span className="text-[11px] font-sans text-[#64748B]">厚</span>
          <span>{thickness}</span>
          <span className="text-slate-300">·</span>
          <span className="text-[#475569]">{width}</span>
        </div>
        <div className="text-[11px] text-[#64748B]">
          {item.priceCount > 0 ? `${item.priceCount} 个规格档位` : "待录规格档位"}
        </div>
      </div>
    );
  };

  const renderPriceColumn = (item: CatalogSeriesItem, isSubRow = false) => {
    const priceText = fmtPriceRange(item.priceSummary.minPrice, item.priceSummary.maxPrice);
    const simText =
      canSeeCost && simMarkupFactor != null
        ? fmtScaledPriceRange(item.priceSummary.minPrice, item.priceSummary.maxPrice, simMarkupFactor)
        : null;

    if (!priceText) {
      return <span className="text-xs font-medium text-[#F59E0B]">暂无价格</span>;
    }

    return (
      <div className="tabular-nums">
        <div className={`font-mono font-semibold text-[#0F172A] ${isSubRow ? "text-[13px]" : "text-[13.5px]"}`}>
          {priceText}
          <span className="ml-0.5 font-sans text-[11px] font-normal text-[#64748B]">
            /{item.pricingUnit}
          </span>
        </div>
        {simText && (
          <div className="mt-0.5 font-mono text-[11px] font-medium text-[#0284C7]">
            模拟 ×{simMarkupFactor}: {simText}
          </div>
        )}
      </div>
    );
  };

  const renderRulesColumn = (item: CatalogSeriesItem, isSubRow = false) => {
    const hasMarkup = canSeeCost && item.defaultMarkup != null;
    const isCustomMarkup = hasMarkup && Math.abs((item.defaultMarkup ?? 1.25) - 1.25) > 1e-6;
    return (
      <div className="flex flex-wrap items-center gap-1">
        {hasMarkup && (
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
              isCustomMarkup
                ? "border border-amber-200 bg-amber-50 text-amber-800"
                : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
            }`}
            title="系列默认加价系数"
          >
            ×{item.defaultMarkup}
          </span>
        )}
        {item.ruleBadges.length > 0 ? (
          item.ruleBadges.map((b, i) => (
            <span
              key={`${b.label}-${i}`}
              title={b.detail}
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${RULE_TONE[b.tone]}`}
            >
              {b.label}
            </span>
          ))
        ) : (
          <span className="font-mono text-[11.5px] whitespace-nowrap text-[#64748B]">
            {isSubRow
              ? "同主系列"
              : item.pricingUnit === "平方米"
                ? "整幅计价"
                : `常规 ${item.metersPerRoll ?? 100}m/盘`}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="hidden overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:block">
      <div className="max-h-[72vh] overflow-auto">
        <table className="tbl">
          <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
            <tr>
              <th className="h-9 min-w-[240px] bg-[#F8FAFC] py-2">产品系列与特性</th>
              <th className="h-9 bg-[#F8FAFC] py-2 whitespace-nowrap">型号范围</th>
              <th className="h-9 bg-[#F8FAFC] py-2 whitespace-nowrap">
                {viewMode === "supplier" ? "标准大类" : "供应商"}
              </th>
              <th className="h-9 bg-[#F8FAFC] py-2 whitespace-nowrap">规格参数</th>
              <th className="h-9 bg-[#F8FAFC] py-2 text-right whitespace-nowrap">
                {canSeeCost ? "含税表价" : "含税参考售价"}
              </th>
              <th className="h-9 bg-[#F8FAFC] py-2 whitespace-nowrap">
                {canSeeCost ? "计价规则与系数" : "计价规则"}
              </th>
              <th className="sticky right-0 z-20 h-9 bg-[#F8FAFC] py-2 text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                操作
              </th>
            </tr>
          </thead>

          <tbody>
            {sections.map((sec) => {
              const secSeriesCount = sec.families.reduce((n, f) => n + 1 + f.variants.length, 0);
              const secCollapsed = showGroupHeaders && !!collapsedSections[sec.id];

              return (
                <Fragment key={sec.id}>
                  {showGroupHeaders && (
                    <tr
                      onClick={() => toggleSection(sec.id)}
                      className="cursor-pointer select-none bg-[#F1F5F9]/95 transition-colors hover:bg-[#E2E8F0]/70"
                    >
                      <td
                        colSpan={7}
                        className="sticky top-[36px] z-10 border-y border-[#E2E8F0] bg-[#F1F5F9]/95 px-3.5 py-2 backdrop-blur-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-4 w-4 items-center justify-center rounded text-[11px] text-[#475569]">
                              {secCollapsed ? "▸" : "▾"}
                            </span>
                            <h2 className="text-[13.5px] font-semibold tracking-tight text-[#0F172A]">
                              {sec.title}
                            </h2>
                            <span className="rounded-full border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#475569] tabular-nums">
                              {sec.families.length < secSeriesCount
                                ? `${sec.families.length} 主系列 / ${secSeriesCount} 条`
                                : `${secSeriesCount} 个系列`}
                            </span>
                          </div>
                          {sec.subtitle && <span className="text-xs text-[#64748B]">{sec.subtitle}</span>}
                        </div>
                      </td>
                    </tr>
                  )}

                  {!secCollapsed &&
                    sec.families.map((fam) => {
                      const p = fam.primary;
                      const hasVariants = fam.variants.length > 0;
                      const variantMatched = !!qNorm && fam.variants.some((v) => matchesItem(v, qNorm));
                      const isExpanded = isFamilyExpanded(fam, variantMatched);
                      const pSwatch = colorSwatchStyle(p.variantLabel);
                      const pCat = categoryMeta(p.standardCategory);

                      return (
                        <Fragment key={fam.key}>
                          <tr
                            className={`group transition-colors hover:bg-[#F8FAFC] ${
                              p.active ? "" : "opacity-55"
                            }`}
                          >
                            {/* 1. 产品系列与特性 */}
                            <td className="border-l-2 border-l-transparent group-hover:border-l-[#0EA5E9]">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {pSwatch && (
                                  <span
                                    className="h-3 w-3 shrink-0 rounded-full border border-[#CBD5E1]"
                                    style={{ background: pSwatch }}
                                    title={p.variantLabel ?? undefined}
                                  />
                                )}
                                <Link
                                  href={`/products/${p.id}`}
                                  className="text-[13.5px] font-semibold text-[#0F172A] transition-colors hover:text-[#0284C7] hover:underline"
                                >
                                  {p.displayName}
                                </Link>
                                {viewMode === "flat" && (
                                  <span className={`badge text-[10.5px] ${pCat.tone}`}>{pCat.short}</span>
                                )}
                                {p.variantLabel && (
                                  <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-medium text-[#475569]">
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
                                        ? "border-[#0284C7]/40 bg-[#E0F2FE] text-[#0284C7]"
                                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#0284C7]/40 hover:text-[#0284C7]"
                                    }`}
                                  >
                                    <span>{isExpanded ? "▾" : "▸"}</span>
                                    <span>+{fam.variants.length} 变体</span>
                                  </button>
                                )}
                              </div>
                              {p.tags.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {p.tags.map((tg) => (
                                    <span
                                      key={tg}
                                      className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.25 text-[11px] text-[#475569]"
                                    >
                                      {tg}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            {/* 2. 型号范围（支持一键复制） */}
                            <td className="whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <code className="inline-block rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[12px] font-medium whitespace-nowrap text-[#0F172A]">
                                  {p.cleanModelRange}
                                </code>
                                {p.cleanModelRange !== "—" && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyModel(p.id, p.cleanModelRange)}
                                    title="点击复制型号范围"
                                    aria-label={`复制型号 ${p.cleanModelRange}`}
                                    className="inline-flex h-6 cursor-pointer items-center rounded px-1.5 text-[11px] text-slate-400 transition-colors hover:bg-[#E0F2FE] hover:text-[#0284C7]"
                                  >
                                    {copiedId === p.id ? (
                                      <span className="font-medium text-[#10B981]">已复制 ✓</span>
                                    ) : (
                                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                                        <rect x="9" y="9" width="11" height="11" rx="2" />
                                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                      </svg>
                                    )}
                                  </button>
                                )}
                              </div>
                            </td>

                            {/* 3. 供应商 / 标准大类 */}
                            <td className="whitespace-nowrap">
                              {viewMode === "supplier" ? (
                                <span className={`badge ${pCat.tone}`}>{pCat.short}</span>
                              ) : (
                                <span
                                  className="inline-block rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 text-xs whitespace-nowrap text-[#475569]"
                                  title={p.supplierName}
                                >
                                  {shortSupplierName(p.supplierName)}
                                </span>
                              )}
                            </td>

                            {/* 4. 规格参数（独立列） */}
                            <td className="whitespace-nowrap">{renderSpecsColumn(p)}</td>

                            {/* 5. 含税表价 / 含税参考售价（右对齐视觉锚点） */}
                            <td className="text-right whitespace-nowrap">{renderPriceColumn(p)}</td>

                            {/* 6. 计价规则与系数 */}
                            <td>{renderRulesColumn(p)}</td>

                            {/* 7. 固定右侧操作列（Sticky Right） */}
                            <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)] group-hover:bg-[#F8FAFC]">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenDrawer(p.id, fam.key)}
                                  className="btn btn-sm border-[#0284C7]/35 bg-[#E0F2FE]/55 font-medium text-[#0284C7] hover:border-[#0284C7] hover:bg-[#0284C7] hover:text-white"
                                >
                                  快速查价
                                </button>
                                <Link
                                  href={`/products/${p.id}`}
                                  title="查看完整规格与报价矩阵"
                                  className="inline-flex h-7 items-center rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#64748B] transition-colors hover:border-[#CBD5E1] hover:text-[#0F172A]"
                                >
                                  详情
                                </Link>
                              </div>
                            </td>
                          </tr>

                          {/* 展开的同族颜色/变体子行 */}
                          {hasVariants &&
                            isExpanded &&
                            fam.variants.map((v) => {
                              const vSwatch = colorSwatchStyle(v.variantLabel);
                              const vHit = !!qNorm && matchesItem(v, qNorm);

                              return (
                                <tr
                                  key={v.id}
                                  className={`group/sub transition-colors ${
                                    vHit ? "bg-[#E0F2FE]/45" : "bg-[#F8FAFC]/90 hover:bg-[#F1F5F9]/80"
                                  }`}
                                >
                                  <td className="pl-7">
                                    <div className="flex items-center gap-2 border-l-2 border-[#0EA5E9]/60 pl-2.5">
                                      {vSwatch && (
                                        <span
                                          className="h-3 w-3 shrink-0 rounded-full border border-[#CBD5E1]"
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
                                    <div className="inline-flex items-center gap-1">
                                      <code className="inline-block rounded border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-[11.5px] whitespace-nowrap text-[#475569]">
                                        {v.cleanModelRange}
                                      </code>
                                      {v.cleanModelRange !== "—" && (
                                        <button
                                          type="button"
                                          onClick={() => handleCopyModel(v.id, v.cleanModelRange)}
                                          title="点击复制型号"
                                          className="inline-flex h-5 cursor-pointer items-center rounded px-1 text-[10.5px] text-slate-400 hover:bg-[#E0F2FE] hover:text-[#0284C7]"
                                        >
                                          {copiedId === v.id ? (
                                            <span className="font-medium text-[#10B981]">已复制 ✓</span>
                                          ) : (
                                            <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                                              <rect x="9" y="9" width="11" height="11" rx="2" />
                                              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                            </svg>
                                          )}
                                        </button>
                                      )}
                                    </div>
                                  </td>

                                  <td className="text-xs whitespace-nowrap text-[#64748B]">子款变体</td>

                                  <td className="whitespace-nowrap">{renderSpecsColumn(v)}</td>

                                  <td className="text-right whitespace-nowrap">{renderPriceColumn(v, true)}</td>

                                  <td>{renderRulesColumn(v, true)}</td>

                                  <td
                                    className={`sticky right-0 z-10 text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)] ${
                                      vHit ? "bg-[#EDF7FD]" : "bg-[#F8FAFC] group-hover/sub:bg-[#F1F5F9]"
                                    }`}
                                  >
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => onOpenDrawer(v.id, fam.key)}
                                        className="btn btn-sm"
                                      >
                                        查价
                                      </button>
                                      <Link
                                        href={`/products/${v.id}`}
                                        className="inline-flex h-7 items-center rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#64748B] hover:text-[#0F172A]"
                                      >
                                        详情
                                      </Link>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                        </Fragment>
                      );
                    })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
