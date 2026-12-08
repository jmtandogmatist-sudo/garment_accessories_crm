"use client";

import { STANDARD_CATEGORIES, shortSupplierName } from "@/lib/productTaxonomy";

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
  viewMode: "category" | "supplier";
  onViewModeChange: (val: "category" | "supplier") => void;
  showAll: boolean;
  suppliers: { id: number; name: string; seriesCount: number }[];
  categoryCounts: Map<string, number>;
  baseFilteredCount: number;
  hasActiveFilter: boolean;
  onResetFilters: () => void;
  hasCollapsibleVariants: boolean;
  allVariantsExpanded: boolean;
  onToggleAllVariants: () => void;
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
}: CatalogToolbarProps) {
  return (
    <div className="sticky top-0 z-10 -mx-1 rounded-xl border border-border-subtle bg-surface/95 p-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)] backdrop-blur">
      <div className="flex flex-wrap items-center gap-2">
        <form method="get" action="/products" className="relative flex min-w-[240px] flex-1 items-center gap-1.5">
          <input type="hidden" name="view" value={viewMode} />
          {selectedCat && <input type="hidden" name="cat" value={selectedCat} />}
          {selectedSupplier && <input type="hidden" name="supplier" value={selectedSupplier} />}
          {selectedUnit && <input type="hidden" name="unit" value={selectedUnit} />}
          {showAll && <input type="hidden" name="all" value="1" />}
          <div className="relative flex-1">
            <svg
              className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted"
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
              className="input pr-8 pl-8"
              placeholder="搜型号（如 MC-305）、系列、颜色、特性或别名…"
            />
            {query && (
              <button
                type="button"
                onClick={onClearQuery}
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded px-1 text-xs text-muted hover:bg-surface-ice hover:text-brand-navy"
                aria-label="清空搜索"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
          <button type="submit" className="btn">
            搜索
          </button>
        </form>

        <select
          aria-label="按供应商筛选"
          className="input w-auto min-w-[140px]"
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
          className="input w-auto min-w-[116px]"
          value={selectedUnit}
          onChange={(e) => onSelectUnit(e.target.value)}
        >
          <option value="">全部计价</option>
          <option value="米">按米（胶条）</option>
          <option value="平方米">按㎡（整幅）</option>
        </select>

        <div
          className="inline-flex rounded-lg border border-border-subtle bg-surface-ice p-0.5 text-xs"
          role="group"
          aria-label="列表分组视角"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("category")}
            className={`cursor-pointer rounded-md px-2.5 py-1.5 font-medium transition-colors ${
              viewMode === "category"
                ? "bg-surface text-brand-navy shadow-xs"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            按产品大类
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("supplier")}
            className={`cursor-pointer rounded-md px-2.5 py-1.5 font-medium transition-colors ${
              viewMode === "supplier"
                ? "bg-surface text-brand-navy shadow-xs"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            按供应商
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectCat("")}
          className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
            !selectedCat
              ? "border-brand-navy bg-brand-navy text-white"
              : "border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:bg-surface-ice"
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
              className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-brand-teal bg-brand-teal text-white"
                  : "border-border-subtle bg-surface text-ink-secondary hover:border-border-strong hover:bg-canvas"
              }`}
            >
              {c.short} <span className="ml-0.5 font-mono opacity-80 tabular-nums">{count}</span>
            </button>
          );
        })}

        <div className="ml-auto flex items-center gap-3">
          {hasCollapsibleVariants && (
            <button
              type="button"
              onClick={onToggleAllVariants}
              className="cursor-pointer text-xs font-medium text-ink-secondary hover:text-brand-navy"
            >
              {allVariantsExpanded ? "收起全部变体" : "展开全部变体"}
            </button>
          )}
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="cursor-pointer text-xs font-medium text-brand-teal-dark hover:underline"
            >
              重置筛选
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
