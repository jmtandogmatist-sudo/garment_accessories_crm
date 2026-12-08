"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  categoryMeta,
  categoryOrder,
  groupSeriesIntoFamilies,
  type SeriesFamily,
} from "@/lib/productTaxonomy";
import QuickPriceDrawer, { type DrawerCustomer, type DrawerSeriesSummary } from "./QuickPriceDrawer";
import { CatalogMobileList } from "./products/CatalogMobileList";
import { CatalogSectionTable } from "./products/CatalogSectionTable";
import { CatalogToolbar } from "./products/CatalogToolbar";
import type { CatalogSeriesItem } from "./products/types";

export type { CatalogSeriesItem };

type Props = {
  items: CatalogSeriesItem[];
  suppliers: { id: number; name: string; seriesCount: number }[];
  customers: DrawerCustomer[];
  specCount: number;
  inactiveCount: number;
  showAll: boolean;
  initialQuery: string;
  initialCategory: string;
  initialSupplierId: string;
  initialUnit: string;
  initialView: "category" | "supplier";
  canSeeCost: boolean;
  msg?: string;
};

export default function ProductsCatalog({
  items,
  suppliers,
  customers,
  specCount,
  inactiveCount,
  showAll,
  initialQuery,
  initialCategory,
  initialSupplierId,
  initialUnit,
  initialView,
  canSeeCost,
  msg,
}: Props) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [selectedCat, setSelectedCat] = useState(initialCategory);
  const [selectedSupplier, setSelectedSupplier] = useState(initialSupplierId);
  const [selectedUnit, setSelectedUnit] = useState(initialUnit);
  const [viewMode, setViewMode] = useState<"category" | "supplier">(initialView);
  const [expandedFamilies, setExpandedFamilies] = useState<Record<string, boolean>>({});
  const [allExpandedOverride, setAllExpandedOverride] = useState<boolean | null>(null);
  const [drawerState, setDrawerState] = useState<{
    open: boolean;
    seriesId: number | null;
    familyKey: string | null;
  }>({
    open: false,
    seriesId: null,
    familyKey: null,
  });

  const hasMountedRef = useRef(false);

  // 将客户端筛选条件同步至 URL Query，支持下钻详情页后浏览器回退保留筛选现场
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    const qs = new URLSearchParams();
    if (query.trim()) qs.set("q", query.trim());
    if (selectedCat) qs.set("cat", selectedCat);
    if (selectedSupplier) qs.set("supplier", selectedSupplier);
    if (selectedUnit) qs.set("unit", selectedUnit);
    if (viewMode === "supplier") qs.set("view", "supplier");
    if (showAll) qs.set("all", "1");
    const target = qs.toString() ? `/products?${qs.toString()}` : "/products";
    const current = window.location.pathname + window.location.search;
    if (target !== current) {
      window.history.replaceState(null, "", target);
    }
  }, [query, selectedCat, selectedSupplier, selectedUnit, viewMode, showAll]);

  // 构建全量家族映射，用于抽屉内同族变体切换
  const allFamiliesByKey = useMemo(() => {
    const map = new Map<string, DrawerSeriesSummary[]>();
    for (const fam of groupSeriesIntoFamilies(items)) {
      map.set(fam.key, [fam.primary, ...fam.variants]);
    }
    return map;
  }, [items]);

  const qNorm = query.normalize("NFKC").trim().toUpperCase();

  // 辅助匹配函数：支持展开型号（如 MC-305）、大小写不敏感、颜色、标签、原始名、别名
  const matchesItem = (it: CatalogSeriesItem, q: string) => {
    if (!q) return true;
    const hay = [
      it.displayName,
      it.name,
      it.modelRange ?? "",
      it.cleanModelRange,
      it.modelCodes,
      it.standardCategory,
      it.rawCategory ?? "",
      it.variantLabel ?? "",
      it.tags.join(" "),
      it.supplierName,
      it.notes ?? "",
      it.aliasKeywords,
    ]
      .join(" ")
      .normalize("NFKC")
      .toUpperCase();
    return hay.includes(q);
  };

  // 先按供应商、计价单位、关键词过滤，用于计算各标准大类计数
  const baseFiltered = useMemo(() => {
    return items.filter((it) => {
      if (selectedSupplier && String(it.supplierId) !== selectedSupplier) return false;
      if (selectedUnit && it.pricingUnit !== selectedUnit) return false;
      if (qNorm && !matchesItem(it, qNorm)) return false;
      return true;
    });
  }, [items, selectedSupplier, selectedUnit, qNorm]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of baseFiltered) {
      counts.set(it.standardCategory, (counts.get(it.standardCategory) ?? 0) + 1);
    }
    return counts;
  }, [baseFiltered]);

  const filteredItems = useMemo(() => {
    if (!selectedCat) return baseFiltered;
    return baseFiltered.filter((it) => it.standardCategory === selectedCat);
  }, [baseFiltered, selectedCat]);

  const families = useMemo(() => groupSeriesIntoFamilies(filteredItems), [filteredItems]);

  const sections = useMemo(() => {
    const map = new Map<
      string,
      { id: string; title: string; subtitle?: string; badge?: string; order: number; families: typeof families }
    >();
    for (const fam of families) {
      const p = fam.primary;
      if (viewMode === "category") {
        const key = p.standardCategory;
        const meta = categoryMeta(key);
        const existing = map.get(key);
        if (existing) existing.families.push(fam);
        else {
          map.set(key, {
            id: key,
            title: key,
            subtitle: meta.summary,
            badge: meta.tone,
            order: categoryOrder(key),
            families: [fam],
          });
        }
      } else {
        const key = `sup-${p.supplierId}`;
        const existing = map.get(key);
        if (existing) existing.families.push(fam);
        else {
          map.set(key, {
            id: key,
            title: p.supplierName,
            order: p.supplierId,
            families: [fam],
          });
        }
      }
    }
    return [...map.values()].sort((a, b) => a.order - b.order);
  }, [families, viewMode]);

  const totalPrices = useMemo(
    () => filteredItems.reduce((sum, it) => sum + it.priceCount, 0),
    [filteredItems],
  );

  const collapsibleFamilies = useMemo(() => families.filter((f) => f.variants.length > 0), [families]);
  const hasCollapsibleVariants = collapsibleFamilies.length > 0;

  const isFamilyExpanded = (fam: SeriesFamily<CatalogSeriesItem>, variantMatched: boolean) =>
    expandedFamilies[fam.key] ?? (allExpandedOverride !== null ? allExpandedOverride : variantMatched);

  const allVariantsExpanded =
    hasCollapsibleVariants &&
    collapsibleFamilies.every((fam) => {
      const variantMatched = !!qNorm && fam.variants.some((v) => matchesItem(v, qNorm));
      return isFamilyExpanded(fam, variantMatched);
    });

  const handleToggleFamily = (key: string) => {
    const fam = families.find((f) => f.key === key);
    const variantMatched = !!qNorm && !!fam?.variants.some((v) => matchesItem(v, qNorm));
    const current = expandedFamilies[key] ?? (allExpandedOverride !== null ? allExpandedOverride : variantMatched);
    setExpandedFamilies((prev) => ({ ...prev, [key]: !current }));
  };

  const handleToggleAllVariants = () => {
    const next = !allVariantsExpanded;
    setAllExpandedOverride(next);
    setExpandedFamilies({});
  };

  const openDrawer = (seriesId: number, familyKey: string) =>
    setDrawerState({ open: true, seriesId, familyKey });

  const emptySuppliers = suppliers.filter((s) => s.seriesCount === 0);
  const unnamedSuppliers = suppliers.filter((s) => /待补充/.test(s.name));
  const hasActiveFilter = !!(query.trim() || selectedCat || selectedSupplier || selectedUnit);

  const clearAllFilters = () => {
    setQuery("");
    setSelectedCat("");
    setSelectedSupplier("");
    setSelectedUnit("");
    setAllExpandedOverride(null);
    setExpandedFamilies({});
    if (initialQuery) router.push(showAll ? "/products?all=1" : "/products");
  };

  const clearQueryOnly = () => {
    setQuery("");
    if (initialQuery) {
      const qs = new URLSearchParams();
      if (selectedCat) qs.set("cat", selectedCat);
      if (selectedSupplier) qs.set("supplier", selectedSupplier);
      if (selectedUnit) qs.set("unit", selectedUnit);
      if (viewMode === "supplier") qs.set("view", "supplier");
      if (showAll) qs.set("all", "1");
      const str = qs.toString();
      router.push(str ? `/products?${str}` : "/products");
    }
  };

  const drawerFamilyMembers = useMemo(() => {
    if (!drawerState.familyKey) return [];
    return allFamiliesByKey.get(drawerState.familyKey) ?? [];
  }, [allFamiliesByKey, drawerState.familyKey]);

  return (
    <div className="space-y-4">
      {/* 顶部标题与动作区 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-brand-navy">产品价格</h1>
          <p className="sub mt-0.5 tabular-nums">
            <span className="font-mono font-medium text-ink">{filteredItems.length}</span> 个系列
            {families.length < filteredItems.length ? `（收敛为 ${families.length} 个主系列）` : ""}
            {" · "}
            <span className="font-mono font-medium text-ink">{totalPrices}</span> 条规格价
            {inactiveCount > 0 && !showAll ? ` · 另有 ${inactiveCount} 个已停用` : ""}。
            {canSeeCost
              ? "价格随时可改，改价不影响已下订单，并保留调价记录。"
              : "展示按销售口径折算的含税参考售价，点击「快速查价」可按客户与非标宽度即时试算。"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {inactiveCount > 0 && (
            <Link href={showAll ? "/products" : "/products?all=1"} className="btn">
              {showAll ? "隐藏已停用" : `显示已停用 (${inactiveCount})`}
            </Link>
          )}
          {canSeeCost && (
            <>
              <details className="relative">
                <summary className="btn list-none select-none">导入与模板 ▾</summary>
                <div className="absolute right-0 z-30 mt-1.5 w-44 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-lg">
                  <Link
                    href="/products/import"
                    className="block rounded-lg px-3 py-2 text-[13px] text-ink hover:bg-surface-ice hover:text-brand-navy"
                  >
                    导入供应商报价单
                  </Link>
                  <a
                    href="/api/products/template"
                    className="block rounded-lg px-3 py-2 text-[13px] text-ink hover:bg-surface-ice hover:text-brand-navy"
                  >
                    下载标准导入模板
                  </a>
                </div>
              </details>
              <Link href="/products/new" className="btn btn-primary">
                + 新增系列
              </Link>
            </>
          )}
        </div>
      </div>

      {/* 同级业务视图 Tab */}
      <div className="flex items-center gap-1 border-b border-border-subtle">
        <Link
          href="/products"
          className="border-b-2 border-brand-teal px-3.5 py-2 text-[13.5px] font-semibold text-brand-navy"
        >
          产品价格目录
          <span className="ml-1.5 rounded-full bg-brand-teal-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-teal-dark tabular-nums">
            {items.length}
          </span>
        </Link>
        <Link
          href="/products/specs"
          className="border-b-2 border-transparent px-3.5 py-2 text-[13.5px] font-medium text-ink-secondary transition-colors hover:text-ink"
        >
          规格与往来别名
          <span className="ml-1.5 rounded-full bg-surface-ice px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary tabular-nums">
            {specCount}
          </span>
        </Link>
      </div>

      {msg && (
        <div className="warn flex items-center gap-2">
          <svg
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-amber-700"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
              clipRule="evenodd"
            />
          </svg>
          <span>{msg}</span>
        </div>
      )}

      {canSeeCost && (emptySuppliers.length > 0 || unnamedSuppliers.length > 0) && (
        <div className="warn flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          <div className="space-y-0.5">
            {emptySuppliers.length > 0 && (
              <div>
                以下供应商还没有产品：
                {emptySuppliers.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && "、"}
                    {s.name}（
                    <Link href={`/products/new?supplier=${s.id}`} className="link">
                      手工新增
                    </Link>
                    {" / "}
                    <Link href={`/products/import?supplier=${s.id}`} className="link">
                      导入报价单
                    </Link>
                    ）
                  </span>
                ))}
              </div>
            )}
            {unnamedSuppliers.length > 0 && (
              <div>
                数据待完善：供应商 <b>{unnamedSuppliers.map((s) => s.name).join("、")}</b> 尚未补充正式名称，
                <Link href="/suppliers" className="link ml-1">
                  前往供应商资料修改 →
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 筛选栏 */}
      <CatalogToolbar
        query={query}
        onQueryChange={setQuery}
        onClearQuery={clearQueryOnly}
        selectedCat={selectedCat}
        onSelectCat={setSelectedCat}
        selectedSupplier={selectedSupplier}
        onSelectSupplier={setSelectedSupplier}
        selectedUnit={selectedUnit}
        onSelectUnit={setSelectedUnit}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        showAll={showAll}
        suppliers={suppliers}
        categoryCounts={categoryCounts}
        baseFilteredCount={baseFiltered.length}
        hasActiveFilter={hasActiveFilter}
        onResetFilters={clearAllFilters}
        hasCollapsibleVariants={hasCollapsibleVariants}
        allVariantsExpanded={allVariantsExpanded}
        onToggleAllVariants={handleToggleAllVariants}
      />

      {/* 分组内容区 */}
      {sections.length === 0 ? (
        <div className="card py-12 text-center">
          <div className="text-sm font-medium text-ink">没有找到匹配的产品系列</div>
          <p className="sub mt-1">
            可以尝试输入区间内的具体型号（如 <span className="font-mono">MC-305</span>）、颜色（如 砖红色）或清空筛选条件。
          </p>
          {hasActiveFilter && (
            <button type="button" onClick={clearAllFilters} className="btn mt-3">
              查看全部产品
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((sec) => {
            const secSeriesCount = sec.families.reduce((n, f) => n + 1 + f.variants.length, 0);
            return (
              <section key={sec.id} className="card overflow-hidden p-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-ice/80 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-semibold tracking-tight text-brand-navy">{sec.title}</h2>
                    <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-[11.5px] font-medium text-ink-secondary ring-1 ring-border-subtle tabular-nums">
                      {sec.families.length < secSeriesCount
                        ? `${sec.families.length} 主系列 / ${secSeriesCount} 条`
                        : `${secSeriesCount} 个系列`}
                    </span>
                  </div>
                  {sec.subtitle && <span className="text-xs text-ink-secondary">{sec.subtitle}</span>}
                </div>

                <CatalogSectionTable
                  families={sec.families}
                  viewMode={viewMode}
                  canSeeCost={canSeeCost}
                  qNorm={qNorm}
                  matchesItem={matchesItem}
                  isFamilyExpanded={isFamilyExpanded}
                  onToggleFamily={handleToggleFamily}
                  onOpenDrawer={openDrawer}
                />

                <CatalogMobileList
                  families={sec.families}
                  viewMode={viewMode}
                  qNorm={qNorm}
                  matchesItem={matchesItem}
                  isFamilyExpanded={isFamilyExpanded}
                  onToggleFamily={handleToggleFamily}
                  onOpenDrawer={openDrawer}
                />
              </section>
            );
          })}
        </div>
      )}

      {/* 右侧快速查价抽屉 */}
      <QuickPriceDrawer
        open={drawerState.open}
        onClose={() => setDrawerState((s) => ({ ...s, open: false }))}
        initialSeriesId={drawerState.seriesId}
        familyMembers={drawerFamilyMembers}
        customers={customers}
        canSeeCost={canSeeCost}
      />
    </div>
  );
}
