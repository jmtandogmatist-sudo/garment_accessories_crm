"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  STANDARD_CATEGORIES,
  categoryMeta,
  categoryOrder,
  colorSwatchStyle,
  groupSeriesIntoFamilies,
  shortSupplierName,
  type PriceSummary,
  type RuleBadge,
} from "@/lib/productTaxonomy";
import QuickPriceDrawer, { type DrawerCustomer } from "./QuickPriceDrawer";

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
  defaultMarkup: number | null; // 非成本角色为 null，确保不泄露
  active: boolean;
  notes: string | null;
  priceCount: number;
  priceSummary: PriceSummary;
  ruleBadges: RuleBadge[];
  aliasKeywords: string; // 关联内部规格编码/往来别名，供客户端秒筛
};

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

function fmtRange(min: number | null, max: number | null) {
  if (min == null || max == null) return null;
  const f = (n: number) => Number(n.toFixed(3));
  if (Math.abs(min - max) < 1e-6) return `¥${f(min)}`;
  return `¥${f(min)} ~ ¥${f(max)}`;
}

const RULE_TONE: Record<RuleBadge["tone"], string> = {
  amber: "border-amber-200/80 bg-amber-50 text-amber-800",
  teal: "border-[#00A6A6]/25 bg-[#E6F6F6] text-[#0B5A62]",
  rose: "border-rose-200/80 bg-rose-50 text-rose-700",
  slate: "border-slate-200/80 bg-slate-100 text-slate-600",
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
  const [drawerState, setDrawerState] = useState<{ open: boolean; seriesId: number | null; familyKey: string | null }>({
    open: false,
    seriesId: null,
    familyKey: null,
  });

  // 构建全量家族映射，用于抽屉内同族变体切换
  const allFamiliesByKey = useMemo(() => {
    const map = new Map<string, CatalogSeriesItem[]>();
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

  // 各类目数量统计
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of baseFiltered) {
      counts.set(it.standardCategory, (counts.get(it.standardCategory) ?? 0) + 1);
    }
    return counts;
  }, [baseFiltered]);

  // 最终展示列表（再叠加标准大类筛选）
  const filteredItems = useMemo(() => {
    if (!selectedCat) return baseFiltered;
    return baseFiltered.filter((it) => it.standardCategory === selectedCat);
  }, [baseFiltered, selectedCat]);

  // 收敛为主系列 + 可展开变体
  const families = useMemo(() => groupSeriesIntoFamilies(filteredItems), [filteredItems]);

  // 按当前视图模式分组（按产品大类 / 按供应商）
  const sections = useMemo(() => {
    const map = new Map<string, { id: string; title: string; subtitle?: string; badge?: string; order: number; families: typeof families }>();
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

  const emptySuppliers = suppliers.filter((s) => s.seriesCount === 0);
  const unnamedSuppliers = suppliers.filter((s) => /待补充/.test(s.name));

  const toggleFamily = (key: string) =>
    setExpandedFamilies((prev) => ({ ...prev, [key]: !prev[key] }));

  const openDrawer = (seriesId: number, familyKey: string) =>
    setDrawerState({ open: true, seriesId, familyKey });

  const hasActiveFilter = !!(query.trim() || selectedCat || selectedSupplier || selectedUnit);

  const clearAllFilters = () => {
    setQuery("");
    setSelectedCat("");
    setSelectedSupplier("");
    setSelectedUnit("");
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
      {/* 顶部标题与动作区（主次分明，不拥挤） */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#12304A]">产品价格</h1>
          <p className="sub mt-0.5">
            {filteredItems.length} 个系列
            {families.length < filteredItems.length ? `（收敛为 ${families.length} 个主系列）` : ""}
            {" · "}
            {totalPrices} 条规格价
            {inactiveCount > 0 && !showAll ? ` · 另有 ${inactiveCount} 个已停用` : ""}。
            价格随时可改，改价不影响已下订单，并保留调价记录。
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
                <div className="absolute right-0 z-30 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  <Link
                    href="/products/import"
                    className="block rounded-lg px-3 py-2 text-[13px] text-slate-700 hover:bg-slate-50 hover:text-[#12304A]"
                  >
                    导入供应商报价单
                  </Link>
                  <a
                    href="/api/products/template"
                    className="block rounded-lg px-3 py-2 text-[13px] text-slate-700 hover:bg-slate-50 hover:text-[#12304A]"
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

      {/* 同级业务视图 Tab：产品价格目录 | 规格与往来别名 */}
      <div className="flex items-center gap-1 border-b border-slate-200">
        <Link
          href="/products"
          className="border-b-2 border-[#00A6A6] px-3.5 py-2 text-[13.5px] font-semibold text-[#12304A]"
        >
          产品价格目录
          <span className="ml-1.5 rounded-full bg-[#E6F6F6] px-1.5 py-0.5 text-[11px] font-semibold text-[#0B6E78] tabular-nums">
            {items.length}
          </span>
        </Link>
        <Link
          href="/products/specs"
          className="border-b-2 border-transparent px-3.5 py-2 text-[13.5px] font-medium text-slate-500 transition-colors hover:text-slate-800"
        >
          规格与往来别名
          <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 tabular-nums">
            {specCount}
          </span>
        </Link>
      </div>

      {msg && <div className="warn">✓ {msg}</div>}

      {/* 温和的数据治理提示 */}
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
                    <Link href={`/products/new?supplier=${s.id}`} className="link">手工新增</Link>
                    {" / "}
                    <Link href={`/products/import?supplier=${s.id}`} className="link">导入报价单</Link>
                    ）
                  </span>
                ))}
              </div>
            )}
            {unnamedSuppliers.length > 0 && (
              <div>
                数据待完善：供应商 <b>{unnamedSuppliers.map((s) => s.name).join("、")}</b> 尚未补充正式名称，
                <Link href="/suppliers" className="link ml-1">前往供应商资料修改 →</Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 吸顶筛选与视角切换栏 */}
      <div className="sticky top-0 z-10 -mx-1 rounded-xl border border-slate-200/90 bg-white/95 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <form method="get" action="/products" className="relative flex min-w-[240px] flex-1 items-center gap-1.5">
            <input type="hidden" name="view" value={viewMode} />
            {selectedCat && <input type="hidden" name="cat" value={selectedCat} />}
            {selectedSupplier && <input type="hidden" name="supplier" value={selectedSupplier} />}
            {selectedUnit && <input type="hidden" name="unit" value={selectedUnit} />}
            {showAll && <input type="hidden" name="all" value="1" />}
            <div className="relative flex-1">
              <svg
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                name="q"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="input pr-8 pl-8"
                placeholder="搜型号（如 MC-305）、系列、颜色、特性或别名…"
              />
              {query && (
                <button
                  type="button"
                  onClick={clearQueryOnly}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded px-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="清空搜索"
                >
                  ✕
                </button>
              )}
            </div>
            <button type="submit" className="btn">搜索</button>
          </form>

          <select
            aria-label="按供应商筛选"
            className="input w-auto min-w-[140px]"
            value={selectedSupplier}
            onChange={(e) => setSelectedSupplier(e.target.value)}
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
            onChange={(e) => setSelectedUnit(e.target.value)}
          >
            <option value="">全部计价</option>
            <option value="米">按米（胶条）</option>
            <option value="平方米">按㎡（整幅）</option>
          </select>

          {/* 双视角切换：按产品大类 vs 按供应商 */}
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs"
            role="group"
            aria-label="列表分组视角"
          >
            <button
              type="button"
              onClick={() => setViewMode("category")}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                viewMode === "category"
                  ? "bg-white text-[#12304A] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              按产品大类
            </button>
            <button
              type="button"
              onClick={() => setViewMode("supplier")}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                viewMode === "supplier"
                  ? "bg-white text-[#12304A] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              按供应商
            </button>
          </div>
        </div>

        {/* 标准产品大类快捷筛选胶囊 */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCat("")}
            className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              !selectedCat
                ? "border-[#12304A] bg-[#12304A] text-white"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100"
            }`}
          >
            全部大类 <span className="ml-0.5 opacity-80 tabular-nums">{baseFiltered.length}</span>
          </button>
          {STANDARD_CATEGORIES.map((c) => {
            const count = categoryCounts.get(c.key) ?? 0;
            if (count === 0 && selectedCat !== c.key) return null;
            const active = selectedCat === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setSelectedCat(active ? "" : c.key)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#00A6A6] bg-[#00A6A6] text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                {c.short} <span className="ml-0.5 opacity-75 tabular-nums">{count}</span>
              </button>
            );
          })}
          {hasActiveFilter && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="ml-auto cursor-pointer text-xs font-medium text-[#0B6E78] hover:underline"
            >
              重置筛选
            </button>
          )}
        </div>
      </div>

      {/* 分组内容区 */}
      {sections.length === 0 ? (
        <div className="card py-12 text-center">
          <div className="text-sm font-medium text-slate-600">没有找到匹配的产品系列</div>
          <p className="sub mt-1">可以尝试输入区间内的具体型号（如 MC-305）、颜色（如 砖红色）或清空筛选条件。</p>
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
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-semibold tracking-tight text-[#12304A]">{sec.title}</h2>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-medium text-slate-600 ring-1 ring-slate-200/80 tabular-nums">
                      {sec.families.length < secSeriesCount
                        ? `${sec.families.length} 主系列 / ${secSeriesCount} 条`
                        : `${secSeriesCount} 个系列`}
                    </span>
                  </div>
                  {sec.subtitle && <span className="text-xs text-slate-500">{sec.subtitle}</span>}
                </div>

                {/* 桌面端高密度 6 列表格 */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th className="min-w-[220px]">产品系列与特性</th>
                        <th className="whitespace-nowrap">型号范围</th>
                        <th className="whitespace-nowrap">{viewMode === "category" ? "供应商" : "标准大类"}</th>
                        <th className="whitespace-nowrap text-right">
                          {canSeeCost ? "规格与表价（含税）" : "规格与参考售价"}
                        </th>
                        <th className="whitespace-nowrap">特殊规则</th>
                        <th className="whitespace-nowrap text-right">{canSeeCost ? "系数 / 查价" : "操作"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sec.families.map((fam) => {
                        const p = fam.primary;
                        const hasVariants = fam.variants.length > 0;
                        // 当搜索词命中子款时自动展开
                        const variantMatched = !!qNorm && fam.variants.some((v) => matchesItem(v, qNorm));
                        const isExpanded = expandedFamilies[fam.key] ?? variantMatched;
                        const priceText = fmtRange(p.priceSummary.minPrice, p.priceSummary.maxPrice);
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
                            <tr className={p.active ? "" : "opacity-55"}>
                              {/* 1. 产品系列与特性 */}
                              <td>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {pSwatch && (
                                    <span
                                      className="h-3 w-3 shrink-0 rounded-full border border-slate-300"
                                      style={{ background: pSwatch }}
                                      title={p.variantLabel ?? undefined}
                                    />
                                  )}
                                  <Link href={`/products/${p.id}`} className="link text-[13.5px]">
                                    {p.displayName}
                                  </Link>
                                  {p.variantLabel && (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                      {p.variantLabel}
                                    </span>
                                  )}
                                  {!p.active && <span className="badge b-gray">已停用</span>}
                                  {hasVariants && (
                                    <button
                                      type="button"
                                      onClick={() => toggleFamily(fam.key)}
                                      className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                        isExpanded
                                          ? "border-[#00A6A6] bg-[#E6F6F6] text-[#0B5A62]"
                                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-[#00A6A6]/50 hover:text-[#0B6E78]"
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
                                        className="rounded border border-slate-200/80 bg-slate-50 px-1.5 py-0.25 text-[11px] text-slate-600"
                                      >
                                        {tg}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>

                              {/* 2. 型号范围 */}
                              <td className="whitespace-nowrap">
                                <code className="inline-block rounded bg-slate-100/90 px-2 py-0.5 font-mono text-[12px] font-medium whitespace-nowrap text-slate-800">
                                  {p.cleanModelRange}
                                </code>
                              </td>

                              {/* 3. 供应商 / 标准大类 */}
                              <td className="whitespace-nowrap">
                                {viewMode === "category" ? (
                                  <span
                                    className="inline-block rounded-md border border-slate-200/80 bg-white px-2 py-0.5 text-xs whitespace-nowrap text-slate-700"
                                    title={p.supplierName}
                                  >
                                    {shortSupplierName(p.supplierName)}
                                  </span>
                                ) : (
                                  <span className={`badge ${pCat.tone}`}>{pCat.short}</span>
                                )}
                              </td>

                              {/* 4. 规格与价格区间 */}
                              <td className="whitespace-nowrap text-right tabular-nums">
                                {priceText ? (
                                  <>
                                    <div className="font-semibold text-[#12304A]">
                                      {priceText}
                                      <span className="ml-0.5 text-[11px] font-normal text-slate-400">
                                        /{p.pricingUnit}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 text-[11.5px] text-slate-500">{specMeta}</div>
                                  </>
                                ) : (
                                  <span className="text-xs font-medium text-amber-700">暂无价格</span>
                                )}
                              </td>

                              {/* 5. 特殊规则（只标例外与关键商业条款） */}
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
                                  <span className="text-xs whitespace-nowrap text-slate-400">
                                    {p.pricingUnit === "平方米" ? "整幅计价" : "常规 100m/盘"}
                                  </span>
                                )}
                              </td>

                              {/* 6. 系数 / 快捷操作 */}
                              <td className="whitespace-nowrap text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {canSeeCost && p.defaultMarkup != null && (
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
                                        Math.abs(p.defaultMarkup - 1.25) > 1e-6
                                          ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                                          : "bg-slate-100 text-slate-500"
                                      }`}
                                      title="默认加价系数"
                                    >
                                      ×{p.defaultMarkup}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openDrawer(p.id, fam.key)}
                                    className="btn btn-sm border-[#00A6A6]/40 text-[#0B6E78] hover:border-[#00A6A6] hover:bg-[#E6F6F6]"
                                  >
                                    快速查价
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {/* 展开的同族颜色 / 子款变体子行 */}
                            {hasVariants &&
                              isExpanded &&
                              fam.variants.map((v) => {
                                const vPrice = fmtRange(v.priceSummary.minPrice, v.priceSummary.maxPrice);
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
                                    className={vHit ? "bg-[#E6F6F6]/45" : "bg-slate-50/60"}
                                  >
                                    <td className="pl-7">
                                      <div className="flex items-center gap-2 border-l-2 border-[#00A6A6]/45 pl-2.5">
                                        {vSwatch && (
                                          <span
                                            className="h-3 w-3 shrink-0 rounded-full border border-slate-300"
                                            style={{ background: vSwatch }}
                                          />
                                        )}
                                        <Link href={`/products/${v.id}`} className="link text-[13px]">
                                          {v.variantLabel ? `${v.variantLabel} · ${v.displayName}` : `${v.displayName}（${v.cleanModelRange}）`}
                                        </Link>
                                        {vHit && <span className="badge b-blue text-[10px]">匹配</span>}
                                        {!v.active && <span className="badge b-gray">已停用</span>}
                                      </div>
                                    </td>
                                    <td className="whitespace-nowrap">
                                      <code className="inline-block rounded bg-white px-2 py-0.5 font-mono text-[11.5px] whitespace-nowrap text-slate-700 ring-1 ring-slate-200/90">
                                        {v.cleanModelRange}
                                      </code>
                                    </td>
                                    <td className="text-xs whitespace-nowrap text-slate-400">子款变体</td>
                                    <td className="whitespace-nowrap text-right tabular-nums">
                                      {vPrice ? (
                                        <>
                                          <div className="text-[13px] font-medium text-[#12304A]">
                                            {vPrice}
                                            <span className="ml-0.5 text-[11px] font-normal text-slate-400">
                                              /{v.pricingUnit}
                                            </span>
                                          </div>
                                          <div className="text-[11px] text-slate-500">{vMeta}</div>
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
                                        <span className="text-xs whitespace-nowrap text-slate-400">同主系列</span>
                                      )}
                                    </td>
                                    <td className="text-right">
                                      <button
                                        type="button"
                                        onClick={() => openDrawer(v.id, fam.key)}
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

                {/* 移动端卡片视图（零横向滚动溢出，单手可查价） */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {sec.families.map((fam) => {
                    const p = fam.primary;
                    const priceText = fmtRange(p.priceSummary.minPrice, p.priceSummary.maxPrice);
                    const hasVariants = fam.variants.length > 0;
                    const isExpanded = expandedFamilies[fam.key] ?? false;
                    return (
                      <div key={fam.key} className="space-y-2 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link href={`/products/${p.id}`} className="link text-[14px]">
                              {p.displayName}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">
                                {p.cleanModelRange}
                              </code>
                              <span className="text-[11px] text-slate-500">
                                {viewMode === "category" ? shortSupplierName(p.supplierName) : categoryMeta(p.standardCategory).short}
                              </span>
                            </div>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            {priceText ? (
                              <div className="text-[14px] font-semibold text-[#12304A]">
                                {priceText}
                                <span className="text-[11px] font-normal text-slate-400">/{p.pricingUnit}</span>
                              </div>
                            ) : (
                              <span className="text-xs text-amber-700">暂无价格</span>
                            )}
                            <div className="text-[11px] text-slate-500">{p.priceCount} 档</div>
                          </div>
                        </div>

                        {(p.tags.length > 0 || p.ruleBadges.length > 0) && (
                          <div className="flex flex-wrap gap-1">
                            {p.tags.map((tg) => (
                              <span key={tg} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                                {tg}
                              </span>
                            ))}
                            {p.ruleBadges.map((b, i) => (
                              <span key={i} className={`rounded border px-1.5 py-0.5 text-[11px] ${RULE_TONE[b.tone]}`}>
                                {b.label}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          {hasVariants ? (
                            <button
                              type="button"
                              onClick={() => toggleFamily(fam.key)}
                              className="text-xs font-medium text-[#0B6E78]"
                            >
                              {isExpanded ? "▾ 收起" : `▸ 展开 +${fam.variants.length} 种颜色/变体`}
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {[p.priceSummary.thicknessSummary, p.priceSummary.widthSummary].filter(Boolean).join(" · ")}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openDrawer(p.id, fam.key)}
                            className="btn btn-sm border-[#00A6A6]/40 text-[#0B6E78]"
                          >
                            快速查价
                          </button>
                        </div>

                        {hasVariants && isExpanded && (
                          <div className="space-y-1.5 rounded-lg bg-slate-50 p-2">
                            {fam.variants.map((v) => (
                              <div key={v.id} className="flex items-center justify-between gap-2 text-xs">
                                <Link href={`/products/${v.id}`} className="link truncate">
                                  {v.variantLabel ?? v.cleanModelRange}（{v.cleanModelRange}）
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => openDrawer(v.id, fam.key)}
                                  className="btn btn-sm"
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
