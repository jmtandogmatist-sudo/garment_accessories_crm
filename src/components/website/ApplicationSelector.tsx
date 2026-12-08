"use client";

import { useState } from "react";
import Link from "next/link";
import { APPLICATION_SCENARIOS, type InquiryTypeOption } from "./data";

export interface PrefillInquiryDetail {
  type: InquiryTypeOption;
  useCase?: string;
  fabric?: string;
  expandAdvanced?: boolean;
}

export function triggerInquiryPrefill(detail: PrefillInquiryDetail) {
  window.dispatchEvent(new CustomEvent<PrefillInquiryDetail>("yifanda:prefill-inquiry", { detail }));
  const el = document.getElementById("contact");
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

export function ApplicationSelector() {
  const [selectedId, setSelectedId] = useState<string>(APPLICATION_SCENARIOS[0].id);
  const current =
    APPLICATION_SCENARIOS.find((item) => item.id === selectedId) ?? APPLICATION_SCENARIOS[0];

  return (
    <div className="bg-white rounded-xl border border-[#DCE5EB] shadow-sm overflow-hidden">
      <div
        className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#DCE5EB] bg-[#EEF4F7]/65"
        role="tablist"
        aria-label="按服装结构与面料选型"
      >
        {APPLICATION_SCENARIOS.map((item, idx) => {
          const active = item.id === current.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedId(item.id)}
              className={`text-left px-4 py-4 sm:px-5 sm:py-4 border-b-2 lg:border-b-2 transition-all cursor-pointer ${
                idx > 0 ? "border-l border-l-[#DCE5EB]/70" : ""
              } ${
                active
                  ? "bg-white border-b-[#00A6A6] text-[#0F172A]"
                  : "border-b-transparent text-[#526472] hover:bg-white/60 hover:text-[#12304A]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#087F7D] font-semibold">
                  0{idx + 1} · {item.badge}
                </span>
                {active && (
                  <span className="h-2 w-2 rounded-full bg-[#00A6A6]" aria-hidden="true" />
                )}
              </div>
              <div className="text-[14.5px] sm:text-[15.5px] font-bold leading-snug text-[#0F172A]">
                {item.title}
              </div>
            </button>
          );
        })}
      </div>

      <div className="p-5 sm:p-7 lg:p-8 grid gap-6 lg:grid-cols-[1.25fr_1fr] items-start">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2.5 py-1 text-[12px] font-semibold text-[#087F7D]">
              推荐方向 · {current.matchedSystem}
            </span>
            <span className="font-mono text-[12px] text-[#526472]">
              场景分类：{current.badge}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[#DCE5EB] bg-[#F7F9FB] p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#526472] mb-1">
                典型面布 / 膜层
              </div>
              <p className="text-[14px] font-semibold text-[#0F172A] leading-relaxed">
                {current.fabric}
              </p>
            </div>
            <div className="rounded-lg border border-[#DCE5EB] bg-[#F7F9FB] p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#526472] mb-1">
                主要适用部位
              </div>
              <p className="text-[14px] font-semibold text-[#0F172A] leading-relaxed">
                {current.seamTarget}
              </p>
            </div>
          </div>

          <div className="rounded-lg border-l-[3px] border-l-[#00A6A6] bg-[#EEF4F7]/55 px-4 py-3.5 text-[13.5px] leading-relaxed text-[#334155]">
            <strong className="font-semibold text-[#12304A]">试产工程提示：</strong>
            {current.engineeringNote}
          </div>
        </div>

        <div className="rounded-xl border border-[#DCE5EB] bg-[#F7F9FB] p-5 space-y-4">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#526472] mb-2.5">
              建议同步核验的关键指标
            </div>
            <ul className="space-y-2">
              {current.gates.map((gate) => (
                <li key={gate} className="flex items-start gap-2.5 text-[13.5px] text-[#0F172A]">
                  <span
                    className="mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#00A6A6]/15 text-[#087F7D] text-[11px] font-bold"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <span>{gate}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-3 border-t border-[#DCE5EB] flex flex-col sm:flex-row lg:flex-col gap-2.5">
            <button
              type="button"
              onClick={() =>
                triggerInquiryPrefill({
                  type: current.inquiryType,
                  useCase: current.defaultUseCase,
                  fabric: current.fabric,
                  expandAdvanced: true,
                })
              }
              className="w-full inline-flex items-center justify-center rounded-md bg-[#12304A] hover:bg-[#0B1E30] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer"
            >
              带此场景直接发起选型 / 试样 ↓
            </button>
            <div className="flex items-center justify-between gap-2">
              <Link
                href={`/website/products/${current.productSlug}`}
                className="flex-1 text-center rounded-md border border-[#CBD7E0] bg-white hover:border-[#12304A] px-3 py-2 text-[13px] font-semibold text-[#12304A] transition-colors whitespace-nowrap"
              >
                查看参考产品 →
              </Link>
              <Link
                href={`/website/products?category=${current.categoryKey}`}
                className="flex-1 text-center rounded-md border border-[#CBD7E0] bg-white hover:border-[#12304A] px-3 py-2 text-[13px] font-medium text-[#526472] hover:text-[#12304A] transition-colors whitespace-nowrap"
              >
                查同类品类
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
