"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import styles from "@/app/website/website.module.css";
import { LAB_PROCESS_CLIPS, type LabProcessClip } from "./data";
import { triggerInquiryPrefill } from "./ApplicationSelector";

export function LabVideoReels() {
  const [activeClip, setActiveClip] = useState<LabProcessClip | null>(null);

  useEffect(() => {
    if (!activeClip) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveClip(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeClip]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h3 className="text-[20px] sm:text-[22px] font-bold text-[#0F172A]">
            实验室核心验证环节实景切片
          </h3>
          <p className="mt-1 text-[14.5px] leading-[1.7] text-[#475569]">
            点击卡片查看对应检测工位与实时参数窗口，来料试压时可同步拍摄视频回传。
          </p>
        </div>
        <span className="font-mono text-[12px] font-medium text-[#087F7D]">
          点击预览实测工位动态
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {LAB_PROCESS_CLIPS.map((clip) => (
          <button
            key={clip.id}
            type="button"
            onClick={() => setActiveClip(clip)}
            className="text-left rounded-xl border border-[#DCE5EB] hover:border-[#00A6A6] bg-white overflow-hidden shadow-xs hover:shadow-md transition-all group cursor-pointer flex flex-col"
          >
            <div className="relative aspect-[4/3] w-full bg-[#0B1E30] overflow-hidden">
              <Image
                src={clip.posterSrc}
                alt={clip.title}
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-[#0B1220]/30 group-hover:bg-[#0B1220]/15 transition-colors flex items-center justify-center">
                <span className="h-12 w-12 rounded-full bg-white/95 text-[#12304A] flex items-center justify-center text-[17px] shadow-md transition-transform group-hover:scale-110">
                  ▶
                </span>
              </div>
              <span className="font-mono absolute top-3 left-3 rounded bg-[#0B1220]/85 px-2.5 py-0.5 text-[12px] font-medium text-[#65D3CF]">
                {clip.code}
              </span>
              <span className="font-mono absolute bottom-2.5 right-2.5 rounded bg-[#081624]/88 px-2 py-0.5 text-[12px] text-white tabular-nums">
                {clip.duration}
              </span>
            </div>

            <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="text-[16.5px] font-semibold text-[#0F172A] group-hover:text-[#087F7D] transition-colors">
                  {clip.title}
                </div>
                <p className="text-[14px] leading-[1.65] text-[#475569]">{clip.summary}</p>
              </div>
              <div className="pt-2 font-mono text-[12.5px] font-medium text-[#12304A] tabular-nums">
                {clip.metrics}
              </div>
            </div>
          </button>
        ))}
      </div>

      {activeClip && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lab-clip-title"
          className="fixed inset-0 z-50 bg-[#0B1220]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveClip(null)}
        >
          <div
            className="bg-[#0B1220] border border-white/20 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between text-white">
              <div className="flex items-center gap-2.5">
                <span className="font-mono rounded bg-[#00A6A6]/20 px-2 py-0.5 text-[12px] font-semibold text-[#65D3CF]">
                  {activeClip.code}
                </span>
                <h4 id="lab-clip-title" className="text-[16px] font-semibold text-white">
                  {activeClip.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveClip(null)}
                aria-label="关闭实测预览"
                className="rounded-md px-2.5 py-1 text-[13px] font-medium text-[#CBD5E1] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                关闭 ✕
              </button>
            </div>

            <div className="relative aspect-[4/3] bg-[#07111E] overflow-hidden">
              <Image
                src={activeClip.posterSrc}
                alt={activeClip.title}
                fill
                sizes="(max-width: 768px) 100vw, 672px"
                className={`object-cover ${styles.mediaKenBurns}`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-[#00A6A6]/25 to-transparent ${styles.mediaThermalBeam}`}
              />
              <div className="absolute bottom-3 left-3 right-3 rounded-lg bg-[#081624]/90 border border-white/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-white">
                <span className="text-[13px] text-[#E2E8F0]">{activeClip.summary}</span>
                <span className="font-mono text-[12.5px] font-semibold text-[#65D3CF] tabular-nums">
                  {activeClip.metrics}
                </span>
              </div>
            </div>

            <div className="px-5 py-4 bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] text-[#CBD5E1]">
                寄来面料可安排同款工位实测，并将压胶与水洗过程拍给贵司核对。
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = activeClip;
                  setActiveClip(null);
                  triggerInquiryPrefill({
                    type: "面料测试",
                    useCase: target.title,
                    requirements: `申请来料安排「${target.title}」同步验证并回传参数卡`,
                    expandAdvanced: true,
                  });
                }}
                className="rounded-md bg-[#00A6A6] hover:bg-[#19B8B8] px-4 py-2 text-[13.5px] font-semibold text-[#071726] cursor-pointer"
              >
                预约该项实测 →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
