"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

export interface CatalogProductCard {
  slug: string;
  title: string;
  summary: string;
  tag: string | null;
  photoSrc?: string | null;
}

interface CatalogBrowserProps {
  products: CatalogProductCard[];
  categoryLabel?: string;
}

export function CatalogBrowser({ products, categoryLabel }: CatalogBrowserProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        (item.tag ?? "").toLowerCase().includes(q),
    );
  }, [products, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-xl border border-[#DCE5EB] p-3.5 sm:px-5">
        <div className="flex items-center gap-2.5 text-[13.5px] text-[#526472]">
          <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
            {filtered.length}
          </span>
          <span>
            {categoryLabel ? `项「${categoryLabel}」公开产品方案` : "项公开产品方案"}
            {query.trim() ? `（匹配“${query.trim()}”）` : ""}
          </span>
        </div>

        <div className="relative w-full sm:w-80">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="按结构或用途快速筛查（如：网布 / 哑光 / 门襟）"
            aria-label="搜索公开产品"
            className="w-full rounded-md border border-[#CBD7E0] bg-[#F7F9FB] pl-9 pr-3 py-2 text-[13.5px] text-[#0F172A] placeholder:text-[#7D93A8] focus:bg-white focus:border-[#00A6A6] focus:outline-none transition-colors"
          />
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7D93A8] pointer-events-none"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#DCE5EB] bg-white p-8 sm:p-10 text-center space-y-3">
          <p className="text-[16px] font-bold text-[#0F172A]">
            {products.length === 0
              ? "当前分类暂未公开具体型号条目"
              : "未检索到匹配的公开产品卡片"}
          </p>
          <p className="text-[14px] text-[#526472] max-w-lg mx-auto">
            公开官网仅展示已完成脱敏审核的代表方案。您正在找的网布、纯 PU、弹力布或加强带体系，可直接带着面料结构发起内部匹配与寄样。
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {query.trim() && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="rounded-md border border-[#CBD7E0] bg-[#F7F9FB] px-4 py-2 text-[13.5px] font-semibold text-[#12304A] hover:border-[#12304A] cursor-pointer"
              >
                清除搜索关键词
              </button>
            )}
            <Link
              href="/website#contact"
              className="rounded-md bg-[#087F7D] hover:bg-[#066765] px-4 py-2 text-[13.5px] font-semibold text-white transition-colors"
            >
              直接提交面料匹配需求 →
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <Link
              key={product.slug}
              href={`/website/products/${product.slug}`}
              className="group flex flex-col bg-white rounded-xl border border-[#DCE5EB] hover:border-[#00A6A6] shadow-sm hover:shadow-md overflow-hidden transition-all"
            >
              <div className="relative aspect-[4/3] w-full bg-[#EEF4F7] overflow-hidden border-b border-[#EEF4F7]">
                {product.photoSrc ? (
                  <Image
                    src={product.photoSrc}
                    alt={`${product.title} 实物照片`}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#0B1E30] to-[#12304A] text-white">
                    <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#65D3CF] mb-1">
                      YIFANDA SERIES
                    </span>
                    <span className="text-[15px] font-bold">{product.tag || "公开辅料方案"}</span>
                  </div>
                )}
              </div>

              <div className="flex-1 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2 py-0.5 text-[11.5px] font-semibold text-[#087F7D]">
                      {product.tag || "公开产品"}
                    </span>
                    <span className="font-mono text-[11px] text-[#7D93A8]">{product.slug}</span>
                  </div>
                  <h2 className="text-[17px] font-bold text-[#0F172A] group-hover:text-[#087F7D] transition-colors leading-snug">
                    {product.title}
                  </h2>
                  <p className="text-[13.5px] leading-relaxed text-[#526472] line-clamp-3">
                    {product.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#EEF4F7] flex items-center justify-between text-[13px] font-semibold text-[#12304A]">
                  <span>查看实景图与验证口径</span>
                  <span className="text-[#087F7D] transition-transform group-hover:translate-x-1">
                    详情 →
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
