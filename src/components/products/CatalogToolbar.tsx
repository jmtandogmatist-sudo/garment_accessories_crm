"use client";

import { STANDARD_CATEGORIES, shortSupplierName } from "@/lib/productTaxonomy";
import type { CatalogViewMode } from "./types";

interface CatalogToolbarProps {
  query: string;
  onQueryChange: (val: string) => void;
  onClearQuery: () => void;
  selectedCat: string;
  onSelectCat: (val: string) => void;
  selectedSupplier: string;
  onSelectSupplier: (val: string) => void;
  selectedUnit: string;
  onSelectUnit: (val: string) => void;
  viewMode: CatalogViewMode;
  onViewModeChange: (val: CatalogViewMode) => void;
  showAll: boolean;
  suppliers: { id: number; name: string; seriesCount: number }[];
  categoryCounts: Map<string, number>;
  baseFilteredCount: number;
  hasActiveFilter: boolean;
  onResetFilters: () => void;
  hasCollapsibleVariants: boolean;
  allVariantsExpanded: boolean;
  onToggleAllVariants: () => void;
  canSeeCost: boolean;
  simMarkup: string;
  onSimMarkupChange: (val: string) => void;
  onResetSimMarkup: () => void;
}

export function CatalogToolbar({
  query,
  onQueryChange,
  onClearQuery,
  selectedCat,
  onSelectCat,
  selectedSupplier,
  onSelectSupplier,
  selectedUnit,
  onSelectUnit,
  viewMode,
  onViewModeChange,
  showAll,
  suppliers,
  categoryCounts,
  baseFilteredCount,
  hasActiveFilter,
  onResetFilters,
  hasCollapsibleVariants,
  allVariantsExpanded,
  onToggleAllVariants,
  canSeeCost,
  simMarkup,
  onSimMarkupChange,
  onResetSimMarkup,
}: CatalogToolbarProps) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      {/* 第一行：主操作栏 */}
      <div className="flex flex-wrap items-center gap-2">
        <form method="get" action="/products" className="relative flex min-w-[230px] flex-1 items-center gap-1.5">
          <input type="hidden" name="view" value={viewMode} />
          {selectedCat && <input type="hidden" name="cat" value={selectedCat} />}
          {selectedSupplier && <input type="hidden" name="supplier" value={selectedSupplier} />}
          {selectedUnit && <input type="hidden" name="unit" value={selectedUnit} />}
          {showAll && <input type="hidden" name="all" value="1" />}
          <div className="relative flex-1">
            <svg
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              name="q"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              className="input h-8 pr-7 pl-8 text-[13px]"
              placeholder="搜型号 MC-305 / 系列名 / 特性 / 别名..."
            />
            {query && (
              <button
                type="button"
                onClick={onClearQuery}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-[#0F172A]"
                aria-label="清空搜索"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
          <button type="submit" className="btn btn-sm h-8">
            搜索
          </button>
        </form>

        <select
          aria-label="按供应商筛选"
          className="input h-8 w-auto min-w-[132px] py-1 text-[12.5px]"
          value={selectedSupplier}
          onChange={(e) => onSelectSupplier(e.target.value)}
        >
          <option value="">全部供应商</option>
          {suppliers
            .filter((s) => s.seriesCount > 0)
            .map((s) => (
              <option key={s.id} value={String(s.id)}>
                {shortSupplierName(s.name)}（{s.seriesCount}）
              </option>
            ))}
        </select>

        <select
          aria-label="按计价方式筛选"
          className="input h-8 w-auto min-w-[122px] py-1 text-[12.5px]"
          value={selectedUnit}
          onChange={(e) => onSelectUnit(e.target.value)}
        >
          <option value="">全部计价</option>
          <option value="米">按米</option>
          <option value="平方米">按平方米</option>
          <option value="盘">整卷（按盘）</option>
        </select>

        <div
          className="inline-flex h-8 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs"
          role="group"
          aria-label="视图切换"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("category")}
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
              viewMode === "category"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            按大类分组
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("flat")}
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
              viewMode === "flat"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            扁平列表
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("supplier")}
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
              viewMode === "supplier"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            按供应商
          </button>
        </div>

        {canSeeCost && (
          <div className="flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-xs">
            <label htmlFor="global-sim-markup" className="whitespace-nowrap text-[#64748B]">
              模拟加价
            </label>
            <input
              id="global-sim-markup"
              type="number"
              step="0.05"
              min="0.5"
              max="5"
              value={simMarkup}
              onChange={(e) => onSimMarkupChange(e.target.value)}
              className="w-14 rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-right font-mono text-xs font-semibold text-[#0284C7] tabular-nums outline-none focus:border-[#0284C7]"
            />
            {simMarkup !== "1.25" && (
              <button
                type="button"
                onClick={onResetSimMarkup}
                className="cursor-pointer text-[11px] text-slate-400 hover:text-[#0F172A]"
                title="恢复默认 1.25"
              >
                ↺
              </button>
            )}
          </div>
        )}

        {hasCollapsibleVariants && (
          <button
            type="button"
            onClick={onToggleAllVariants}
            aria-pressed={allVariantsExpanded}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              allVariantsExpanded
                ? "border-[#0284C7]/40 bg-[#E0F2FE] text-[#0284C7]"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                allVariantsExpanded ? "bg-[#0284C7]" : "bg-slate-300"
              }`}
            />
            <span>{allVariantsExpanded ? "收起全部变体" : "展开全部变体"}</span>
          </button>
        )}
      </div>

      {/* 第二行：品类快速筛选 Chips */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => onSelectCat("")}
          className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
            !selectedCat
              ? "border-[#0F172A] bg-[#0F172A] text-white"
              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]"
          }`}
        >
          全部大类 <span className="ml-0.5 font-mono opacity-80 tabular-nums">{baseFilteredCount}</span>
        </button>

        {STANDARD_CATEGORIES.map((c) => {
          const count = categoryCounts.get(c.key) ?? 0;
          if (count === 0 && selectedCat !== c.key) return null;
          const active = selectedCat === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onSelectCat(active ? "" : c.key)}
              className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[#0284C7] bg-[#0284C7] text-white"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
              }`}
            >
              {c.short} <span className="ml-0.5 font-mono opacity-80 tabular-nums">{count}</span>
            </button>
          );
        })}

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onResetFilters}
            className="ml-auto cursor-pointer text-xs font-medium text-[#0284C7] hover:underline"
          >
            重置筛选
          </button>
        )}
      </div>
    </div>
  );
}
