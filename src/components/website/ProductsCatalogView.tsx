"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { SEVEN_MATERIAL_SYSTEMS } from "./data";
import styles from "@/app/website/website.module.css";

export interface CatalogGalleryCard {
  slug: string;
  title: string;
  summary: string;
  tag: string | null;
  categoryKey: string;
  photoSrc: string | null;
  applicationSrc: string | null;
}

interface ProductsCatalogViewProps {
  products: CatalogGalleryCard[];
  initialCategoryKey?: string;
}

const CATEGORY_TABS = [
  { key: "all", label: "全部体系" },
  { key: "seam-tape", label: "防水压胶条" },
  { key: "hot-melt", label: "无痕热熔胶膜" },
  { key: "decoration-film", label: "TPU 装饰膜" },
] as const;

const EQUIPMENT_AND_FEATURE_FILTERS = [
  { key: "all", label: "不限" },
  { key: "热风", label: "热风压胶机" },
  { key: "平板", label: "平板 / 滚筒热压" },
  { key: "高频", label: "高频模压" },
  { key: "弹力", label: "四面弹 / 20D超轻" },
  { key: "模切", label: "支持模切 / 整幅" },
] as const;

export function ProductsCatalogView({
  products,
  initialCategoryKey = "all",
}: ProductsCatalogViewProps) {
  const [activeCat, setActiveCat] = useState<string>(initialCategoryKey);
  const [activeTag, setActiveTag] = useState<string>("all");
  const [query, setQuery] = useState<string>("");

  useEffect(() => {
    setActiveCat(initialCategoryKey || "all");
  }, [initialCategoryKey]);

  const filteredSystems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SEVEN_MATERIAL_SYSTEMS.filter((sys) => {
      if (activeCat !== "all" && sys.categoryKey !== activeCat) return false;
      if (activeTag !== "all") {
        const haystack = `${sys.equipTag} ${sys.supplyForm} ${sys.filterKeywords} ${sys.applicableFabrics}`;
        if (!haystack.includes(activeTag)) return false;
      }
      if (!q) return true;
      return [
        sys.name,
        sys.categoryTag,
        sys.supplyForm,
        sys.applicableFabrics,
        sys.selectionHook,
        sys.washMain,
        sys.tempCaliber,
        sys.filterKeywords,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [activeCat, activeTag, query]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((item) => {
      if (activeCat !== "all" && item.categoryKey && item.categoryKey !== activeCat) return false;
      if (activeTag !== "all") {
        const matchedSystems = SEVEN_MATERIAL_SYSTEMS.some(
          (sys) =>
            (sys.categoryKey === item.categoryKey || item.tag === sys.categoryTag) &&
            `${sys.equipTag} ${sys.supplyForm} ${sys.filterKeywords} ${sys.applicableFabrics}`.includes(
              activeTag,
            ),
        );
        if (!matchedSystems) return false;
      }
      if (!q) return true;
      return [item.title, item.summary, item.tag ?? ""].join(" ").toLowerCase().includes(q);
    });
  }, [products, activeCat, activeTag, query]);

  return (
    <div className="space-y-12">
      {/* 双维联动筛选控制台（品类 + 产线设备/难点面料 + 检索框） */}
      <div className="bg-white rounded-2xl border border-[#DCE5EB] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="按辅料品类筛选">
            <span className="text-[13px] font-semibold text-[#475569] mr-1">按品类：</span>
            {CATEGORY_TABS.map((tab) => {
              const count =
                tab.key === "all"
                  ? SEVEN_MATERIAL_SYSTEMS.length
                  : SEVEN_MATERIAL_SYSTEMS.filter((s) => s.categoryKey === tab.key).length;
              const isActive = activeCat === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCat(tab.key)}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#12304A] border-[#12304A] text-white"
                      : "bg-[#F8FAFC] border-[#CBD7E0] text-[#334155] hover:border-[#00A6A6] hover:text-[#12304A]"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-80">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜体系、适用面料或设备（如：冲锋衣 / 弹力）"
              aria-label="筛选辅料体系与公开产品"
              className="w-full rounded-lg border border-[#CBD7E0] bg-[#F8FAFC] pl-9 pr-3 py-2 text-[13.5px] text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#00A6A6] focus:outline-none transition-colors"
            />
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        <div className="pt-3 border-t border-[#EEF4F7] flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] font-semibold text-[#64748B] mr-1">
            按产线设备 / 面料难点：
          </span>
          {EQUIPMENT_AND_FEATURE_FILTERS.map((tag) => {
            const isActive = activeTag === tag.key;
            return (
              <button
                key={tag.key}
                type="button"
                onClick={() => setActiveTag(tag.key)}
                className={`px-2.5 py-1 rounded-md text-[12px] font-medium border transition-colors cursor-pointer ${
                  isActive
                    ? "bg-[#087F7D]/12 text-[#087F7D] border-[#087F7D]/40 font-semibold"
                    : "bg-white text-[#475569] border-[#DCE5EB] hover:border-[#00A6A6]"
                }`}
              >
                {tag.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 核心：6 列 table-fixed 规格总表（去内部编码、单位进表头、零裁切、lg 响应式分栏） */}
      <section id="systems" className="space-y-4 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0F172A] leading-tight">
              辅料体系规格对比表
              <span className="font-mono text-[14px] font-semibold text-[#087F7D] ml-2 tabular-nums">
                ({filteredSystems.length} / {SEVEN_MATERIAL_SYSTEMS.length})
              </span>
            </h2>
            <p className="mt-1 text-[13.5px] text-[#475569]">
              公开参考规格 · 实际大货均以 A4 来料试压确认工艺卡为准
            </p>
          </div>
          <span className="font-mono text-[12px] text-[#64748B]">
            注：热风压胶标出风口温度，平板 / 高频标压面温度
          </span>
        </div>

        {/* 桌面端（>=1024px）：6 列固定配比，杜绝竖排挤压与右缘裁切 */}
        <div className="hidden lg:block bg-white rounded-2xl border border-[#DCE5EB] shadow-xs overflow-hidden">
          <table className="w-full table-fixed border-collapse text-left">
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[12%]" />
              <col className="w-[13%]" />
              <col className="w-[24%]" />
              <col className="w-[18%]" />
              <col className="w-[11%]" />
            </colgroup>
            <thead>
              <tr className="bg-[#F7F9FB] border-b border-[#DCE5EB]">
                <th scope="col" className="py-3.5 px-5 align-top">
                  <div className="text-[13px] font-semibold text-[#1E293B] whitespace-nowrap">
                    材料体系
                  </div>
                  <div className="text-[12px] font-normal text-[#64748B] mt-0.5 whitespace-nowrap">
                    品类 · 供货形态
                  </div>
                </th>
                <th scope="col" className="py-3.5 px-3 align-top">
                  <div className="text-[13px] font-semibold text-[#1E293B] whitespace-nowrap">
                    厚度 / 形态
                  </div>
                  <div className="font-mono text-[12px] font-normal text-[#64748B] mt-0.5 whitespace-nowrap">
                    单位 mm
                  </div>
                </th>
                <th scope="col" className="py-3.5 px-3 align-top">
                  <div className="text-[13px] font-semibold text-[#1E293B] whitespace-nowrap">
                    压烫温窗
                  </div>
                  <div className="font-mono text-[12px] font-normal text-[#64748B] mt-0.5 whitespace-nowrap">
                    °C · 测温口径
                  </div>
                </th>
                <th scope="col" className="py-3.5 px-3.5 align-top">
                  <div className="text-[13px] font-semibold text-[#1E293B] whitespace-nowrap">
                    选型结论与适用面料
                  </div>
                  <div className="text-[12px] font-normal text-[#64748B] mt-0.5 whitespace-nowrap">
                    核心特点 + 面布结构
                  </div>
                </th>
                <th scope="col" className="py-3.5 px-3.5 align-top">
                  <div className="text-[13px] font-semibold text-[#1E293B] whitespace-nowrap">
                    耐水洗与物性
                  </div>
                  <div className="text-[12px] font-normal text-[#64748B] mt-0.5 whitespace-nowrap">
                    实测标准 · 指标
                  </div>
                </th>
                <th scope="col" className="py-3.5 px-4 align-top text-right">
                  <div className="text-[13px] font-semibold text-[#1E293B] whitespace-nowrap">
                    试样
                  </div>
                  <div className="text-[12px] font-normal text-[#64748B] mt-0.5 whitespace-nowrap">
                    带参预填
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF2]">
              {filteredSystems.map((sys) => {
                const sampleHref = `/website?type=${encodeURIComponent("申请样品")}&fabric=${encodeURIComponent(sys.applicableFabrics)}&useCase=${encodeURIComponent(sys.name)}&requirements=${encodeURIComponent(`申请「${sys.name}」来料配方匹配与寄样，目标：${sys.washMain}`)}#contact`;
                return (
                  <tr key={sys.id} className="hover:bg-[#F7F9FB] transition-colors group">
                    <td className="py-4 px-5 align-top">
                      <div className="text-[15px] font-semibold text-[#0F172A] group-hover:text-[#087F7D] transition-colors leading-snug">
                        {sys.name}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[#64748B]">
                        <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-medium text-[#334155]">
                          {sys.categoryTag}
                        </span>
                        <span>{sys.supplyForm}</span>
                      </div>
                    </td>
                    <td className="py-4 px-3 align-top">
                      <div className="font-mono text-[14px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {sys.thicknessMain}
                      </div>
                      <div className="text-[12px] text-[#64748B] mt-1 leading-snug">
                        {sys.thicknessSub}
                      </div>
                    </td>
                    <td className="py-4 px-3 align-top">
                      <div className="font-mono text-[14px] font-semibold text-[#C2410C] tabular-nums whitespace-nowrap">
                        {sys.tempMain}
                      </div>
                      <div className="text-[12px] text-[#64748B] mt-1 leading-snug">
                        {sys.tempCaliber}
                      </div>
                    </td>
                    <td className="py-4 px-3.5 align-top">
                      <div className="text-[13px] font-semibold text-[#087F7D]">
                        {sys.selectionHook}
                      </div>
                      <div className="text-[13px] leading-[1.55] text-[#334155] mt-0.5">
                        {sys.applicableFabrics}
                      </div>
                    </td>
                    <td className="py-4 px-3.5 align-top">
                      <div className="text-[13px] font-medium leading-[1.5] text-[#0F172A]">
                        {sys.washMain}
                      </div>
                      <div className="text-[12px] text-[#64748B] mt-1 leading-snug">
                        {sys.washSub}
                      </div>
                    </td>
                    <td className="py-4 px-4 align-top text-right">
                      <Link
                        href={sampleHref}
                        className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg border border-[#087F7D]/40 bg-[#F0FDFA] text-[#087F7D] text-[12.5px] font-semibold whitespace-nowrap hover:bg-[#087F7D] hover:text-white transition-colors"
                      >
                        申请试样 →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filteredSystems.length === 0 && (
            <div className="py-10 text-center space-y-2.5">
              <p className="text-[14px] text-[#64748B]">
                当前筛选条件无匹配材料体系，可重置筛选查看全部体系。
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveCat("all");
                  setActiveTag("all");
                  setQuery("");
                }}
                className="rounded-md border border-[#CBD7E0] bg-[#F8FAFC] px-3.5 py-1.5 text-[13px] font-semibold text-[#12304A] hover:border-[#00A6A6] cursor-pointer"
              >
                查看全部 7 类体系
              </button>
            </div>
          )}
        </div>

        {/* 窄屏 / 平板端（<1024px）：2 列规格卡降级，无横向挤压 */}
        <div className="grid sm:grid-cols-2 gap-4 lg:hidden">
          {filteredSystems.map((sys) => {
            const sampleHref = `/website?type=${encodeURIComponent("申请样品")}&fabric=${encodeURIComponent(sys.applicableFabrics)}&useCase=${encodeURIComponent(sys.name)}&requirements=${encodeURIComponent(`申请「${sys.name}」来料配方匹配与寄样，目标：${sys.washMain}`)}#contact`;
            return (
              <article
                key={sys.id}
                className="rounded-xl border border-[#DCE5EB] bg-white p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-3">
                  <div>
                    <span className="text-[12px] font-medium text-[#087F7D]">
                      {sys.categoryTag} · {sys.supplyForm}
                    </span>
                    <h3 className="text-[16px] font-bold text-[#0F172A] mt-0.5">{sys.name}</h3>
                  </div>

                  <dl className="grid grid-cols-2 gap-2.5 bg-[#F8FAFC] rounded-lg p-3 border border-[#E8EEF2]">
                    <div>
                      <dt className="text-[12px] text-[#64748B]">厚度 (mm)</dt>
                      <dd className="font-mono text-[14px] font-semibold text-[#0F172A] mt-0.5">
                        {sys.thicknessMain}
                      </dd>
                      <div className="text-[12px] text-[#64748B]">{sys.thicknessSub}</div>
                    </div>
                    <div>
                      <dt className="text-[12px] text-[#64748B]">压烫温窗 (°C)</dt>
                      <dd className="font-mono text-[14px] font-semibold text-[#C2410C] mt-0.5">
                        {sys.tempMain}
                      </dd>
                      <div className="text-[12px] text-[#64748B]">{sys.tempCaliber}</div>
                    </div>
                  </dl>

                  <div className="text-[13px] leading-relaxed text-[#334155]">
                    <strong className="text-[#087F7D]">{sys.selectionHook}：</strong>
                    {sys.applicableFabrics}
                  </div>
                  <div className="text-[13px] text-[#0F172A] font-medium">
                    {sys.washMain} <span className="text-[#64748B] font-normal">（{sys.washSub}）</span>
                  </div>
                </div>

                <Link
                  href={sampleHref}
                  className="block w-full text-center rounded-md bg-[#12304A] hover:bg-[#087F7D] py-2 text-[13.5px] font-semibold text-white transition-colors"
                >
                  申请试样 →
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      {/* 代表系列实景与成衣贴合图集（与上方筛选真实联动，取消同页底部重复 Carousel） */}
      <section className="space-y-5">
        <div>
          <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0F172A] leading-tight">
            代表系列实景与成衣贴合图集
          </h2>
          <p className="mt-1 text-[13.5px] text-[#475569]">
            悬停图片可即时对比「卷材原料 ↔ 成衣应用效果」，点击可进入完整图文规格说明页。
          </p>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-[#DCE5EB] bg-white p-7 text-center space-y-3">
            <p className="text-[15px] font-semibold text-[#0F172A]">
              当前细分筛选对应的规格已展示在上方对比表中
            </p>
            <p className="text-[13.5px] text-[#475569]">
              可以直接点击上方表格任意行末「申请试样 →」，或清空检索查看代表图文方案。
            </p>
            <div className="pt-1 flex flex-wrap justify-center gap-3">
              {(activeCat !== "all" || activeTag !== "all" || query.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCat("all");
                    setActiveTag("all");
                    setQuery("");
                  }}
                  className="rounded-md border border-[#CBD7E0] bg-[#F8FAFC] px-4 py-2 text-[13.5px] font-semibold text-[#12304A] cursor-pointer"
                >
                  重置全部筛选
                </button>
              )}
              <Link
                href="/website#contact"
                className="rounded-md bg-[#087F7D] hover:bg-[#066765] px-4 py-2 text-[13.5px] font-semibold text-white transition-colors"
              >
                带着面料寄样匹配 →
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => {
              const sampleHref = `/website?type=${encodeURIComponent("申请样品")}&product=${encodeURIComponent(product.slug)}&useCase=${encodeURIComponent(product.title)}&requirements=${encodeURIComponent(`申请「${product.title}」寄样试压与来料配型`)}#contact`;
              return (
                <article
                  key={product.slug}
                  className="group flex flex-col bg-white rounded-xl border border-[#DCE5EB] hover:border-[#00A6A6] shadow-xs hover:shadow-md overflow-hidden transition-all"
                >
                  <Link href={`/website/products/${product.slug}`} className="flex-1 flex flex-col">
                    <div className="relative aspect-[4/3] w-full bg-[#EEF4F7] overflow-hidden border-b border-[#EEF4F7]">
                      {product.photoSrc ? (
                        <>
                          <Image
                            src={product.photoSrc}
                            alt={`${product.title} 实物照片`}
                            fill
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                            className={`object-cover transition-all duration-500 ${
                              product.applicationSrc
                                ? "group-hover:opacity-0 group-hover:scale-[1.03]"
                                : "group-hover:scale-[1.03]"
                            }`}
                          />
                          {product.applicationSrc && (
                            <>
                              <Image
                                src={product.applicationSrc}
                                alt={`${product.title} 成衣应用效果`}
                                fill
                                loading="eager"
                                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                                className="object-cover opacity-0 transition-all duration-500 group-hover:opacity-100 group-hover:scale-[1.03]"
                              />
                              <span className="absolute bottom-2.5 right-2.5 rounded bg-[#0B1220]/80 px-2.5 py-0.5 text-[12px] font-medium text-white">
                                悬停看成衣效果
                              </span>
                            </>
                          )}
                        </>
                      ) : (
                        <div
                          className={`h-full w-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#0B1220] to-[#0F172A] text-[#F8FAFC] ${styles.websiteDark}`}
                        >
                          <span className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-[#65D3CF] mb-1.5">
                            YIFANDA SERIES
                          </span>
                          <span className="text-[16px] font-semibold text-[#F8FAFC]">
                            {product.tag || "公开辅料方案"}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 p-5 sm:p-6 space-y-2">
                      <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2.5 py-0.5 text-[12px] font-semibold text-[#087F7D]">
                        {product.tag || "公开体系"}
                      </span>
                      <h3 className="text-[18px] font-semibold text-[#0F172A] group-hover:text-[#087F7D] transition-colors leading-[1.4]">
                        {product.title}
                      </h3>
                      <p className="text-[14px] leading-[1.7] tracking-[0.015em] text-[#475569] line-clamp-3">
                        {product.summary}
                      </p>
                    </div>
                  </Link>

                  <div className="px-5 sm:px-6 py-3.5 border-t border-[#EEF4F7] bg-[#F8FAFC] flex items-center justify-between gap-3">
                    <Link
                      href={`/website/products/${product.slug}`}
                      className="text-[13.5px] font-semibold text-[#12304A] hover:text-[#087F7D] transition-colors"
                    >
                      看实景与规格 →
                    </Link>
                    <Link
                      href={sampleHref}
                      className="text-[13.5px] font-semibold text-[#087F7D] hover:text-[#12304A] transition-colors whitespace-nowrap"
                    >
                      申请试样 →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
