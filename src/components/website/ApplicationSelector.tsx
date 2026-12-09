"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { APPLICATION_SCENARIOS, type InquiryTypeOption } from "./data";

export interface PrefillInquiryDetail {
  type: InquiryTypeOption;
  useCase?: string;
  fabric?: string;
  existingModel?: string;
  processInfo?: string;
  requirements?: string;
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
  const [frameIdx, setFrameIdx] = useState<number>(0);

  const current =
    APPLICATION_SCENARIOS.find((item) => item.id === selectedId) ?? APPLICATION_SCENARIOS[0];
  const frame = current.frames[frameIdx] ?? current.frames[0];
  const quickHref = `/website?type=${encodeURIComponent(current.inquiryType)}&fabric=${encodeURIComponent(current.fabric)}&useCase=${encodeURIComponent(current.defaultUseCase)}#contact`;

  return (
    <div className="space-y-5">
      {/* 顶部横向 4 工况选择器：纯净场景与需求描述，不暴露内部型号编号 */}
      <div
        className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        role="tablist"
        aria-label="按成衣部位与面料工况选型"
      >
        {APPLICATION_SCENARIOS.map((item, idx) => {
          const active = item.id === current.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedId(item.id);
                setFrameIdx(0);
              }}
              className={`text-left rounded-xl border p-4 sm:p-5 flex flex-col justify-start transition-all cursor-pointer ${
                active
                  ? "bg-white border-[#00A6A6] ring-1 ring-[#00A6A6]/35 shadow-sm"
                  : "bg-white/80 border-[#DCE5EB] hover:border-[#94A3B8] hover:bg-white"
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className={`font-mono text-[12px] font-semibold ${
                    active ? "text-[#087F7D]" : "text-[#64748B]"
                  }`}
                >
                  0{idx + 1} · {item.badge}
                </span>
              </div>
              <h3 className="text-[16.5px] font-bold leading-[1.35] text-[#0F172A]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.6] text-[#475569]">{item.summary}</p>
            </button>
          );
        })}
      </div>

      {/* 全宽双栏展示舞台：左纯净 4:3 三态实景大图 + 右宽裕工程参数摘要 */}
      <div className="rounded-2xl border border-[#CBD7E0] bg-white shadow-sm overflow-hidden grid lg:grid-cols-[1.08fr_0.92fr] items-stretch">
        <div className="bg-[#F8FAFC] flex flex-col">
          <div className="relative flex-1 aspect-[4/3] w-full overflow-hidden bg-[#0F172A]">
            <Image
              src={frame.src}
              alt={`${current.title} · ${frame.label}`}
              fill
              sizes="(max-width: 1024px) 100vw, 54vw"
              className="object-cover transition-opacity duration-300"
            />
          </div>

          <div>
            <div className="px-4 py-2.5 bg-[#0F172A] text-[13px] text-[#E2E8F0] leading-snug">
              {frame.caption}
            </div>
            <div
              className="grid grid-cols-3 border-t border-[#DCE5EB] bg-[#F8FAFC]"
              role="tablist"
              aria-label={`${current.title}三态效果切换`}
            >
              {current.frames.map((f, idx) => {
                const isCur = idx === frameIdx;
                return (
                  <button
                    key={f.label}
                    type="button"
                    role="tab"
                    aria-selected={isCur}
                    onClick={() => setFrameIdx(idx)}
                    className={`py-2.5 px-2 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                      isCur
                        ? "bg-[#12304A] text-white"
                        : "text-[#475569] hover:text-[#0F172A] hover:bg-white"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-between gap-6 border-t lg:border-t-0 lg:border-l border-[#E8EEF2]">
          <div className="space-y-4">
            <div>
              <div className="text-[12.5px] font-semibold text-[#087F7D]">
                {current.badge} · 推荐匹配体系
              </div>
              <h3 className="mt-1 text-[21px] sm:text-[22px] font-bold text-[#0F172A] leading-snug">
                {current.matchedSystem}
              </h3>
              <div className="mt-1.5 text-[13px] font-medium text-[#64748B]">
                {current.equipLabel} · {current.supplyForm}
              </div>
              <p className="mt-3 text-[14.5px] leading-[1.7] text-[#334155]">
                {current.engineeringNote}
                <span className="block mt-1 text-[13.5px] text-[#475569]">
                  典型面布：{current.fabric}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-[#F8FAFC] rounded-xl p-4 border border-[#E8EEF2]">
              <div>
                <div className="text-[12px] text-[#64748B]">压烫参考窗</div>
                <div className="font-mono text-[16px] font-bold text-[#C2410C] mt-0.5 tabular-nums whitespace-nowrap">
                  {current.tempWindow}
                </div>
                <div className="text-[12px] text-[#64748B] mt-0.5">{current.tempNote}</div>
              </div>
              <div>
                <div className="text-[12px] text-[#64748B]">水洗 / 耐久重点</div>
                <div className="font-mono text-[15px] font-bold text-[#087F7D] mt-0.5 tabular-nums whitespace-nowrap">
                  {current.washMetric}
                </div>
                <div className="text-[12px] text-[#64748B] mt-0.5">{current.washNote}</div>
              </div>
            </div>

            <ul className="space-y-2 text-[13.5px] text-[#334155]">
              {current.gates.map((gate) => (
                <li key={gate} className="flex items-start gap-2">
                  <span className="text-[#087F7D] font-bold" aria-hidden="true">
                    ✓
                  </span>
                  <span>{gate}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-[#E8EEF2] flex flex-wrap items-center gap-3">
            <Link
              href={quickHref}
              onClick={(e) => {
                if (typeof document !== "undefined" && document.getElementById("contact")) {
                  e.preventDefault();
                  triggerInquiryPrefill({
                    type: current.inquiryType,
                    useCase: current.defaultUseCase,
                    fabric: current.fabric,
                    requirements: `针对「${current.title}」申请「${current.matchedSystem}」试样与参数卡，面布：${current.fabric}`,
                    expandAdvanced: true,
                  });
                }
              }}
              className="flex-1 inline-flex items-center justify-center min-h-[44px] rounded-md bg-[#12304A] hover:bg-[#087F7D] px-5 py-2.5 text-[14px] font-semibold text-white transition-colors whitespace-nowrap"
            >
              按此工况寄样试压 →
            </Link>
            <Link
              href={`/website/products?category=${current.categoryKey}`}
              className="inline-flex items-center justify-center min-h-[44px] rounded-md border border-[#CBD7E0] bg-white hover:border-[#12304A] px-4 py-2.5 text-[13.5px] font-semibold text-[#12304A] transition-colors whitespace-nowrap"
            >
              进产品表
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
