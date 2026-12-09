"use client";

import { useState } from "react";
import Image from "next/image";
import styles from "@/app/website/website.module.css";

export function HeroMediaStage() {
  const [playing, setPlaying] = useState(true);

  return (
    <div className="rounded-2xl overflow-hidden border border-[#CBD7E0] bg-[#0B1E30] shadow-lg relative">
      <div className="relative aspect-[16/10] w-full overflow-hidden">
        <Image
          src="/brand/hero-seam-lab.webp"
          alt="热风压胶机头与防水拼缝荷叶水珠实景"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 55vw"
          className={`object-cover object-center ${styles.mediaKenBurns} ${
            playing ? "" : styles.mediaPaused
          }`}
        />

        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-[#00A6A6]/20 to-transparent ${styles.mediaThermalBeam} ${
            playing ? "" : styles.mediaPaused
          }`}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081624]/85 via-transparent to-[#081624]/25"
        />

        <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#081624]/85 backdrop-blur-sm border border-white/15 px-3 py-1 text-[12px] font-medium text-white">
            <span
              className={`h-2 w-2 rounded-full ${playing ? "bg-[#00A6A6] animate-pulse" : "bg-[#94A3B8]"}`}
              aria-hidden="true"
            />
            实景工艺舞台 · 热风压胶与表面疏水
          </span>
          <button
            type="button"
            onClick={() => setPlaying((prev) => !prev)}
            className="rounded-full bg-white/95 hover:bg-white text-[#0F172A] px-3 py-1 text-[12px] font-semibold cursor-pointer shadow-sm transition-colors"
          >
            {playing ? "⏸ 暂停动态" : "▶ 播放动态"}
          </button>
        </div>

        <div className="absolute bottom-3.5 left-3.5 right-3.5 rounded-lg bg-[#081624]/88 backdrop-blur-md border border-white/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-white">
          <span className="text-[13.5px] font-medium text-[#E2E8F0]">
            EX-2026-084 · 3L 硬壳拼缝实测
          </span>
          <div className="font-mono flex items-center gap-4 text-[13px] tabular-nums">
            <span className="text-[#FB923C] font-semibold">370 °C</span>
            <span className="text-[#65D3CF] font-semibold">4.8 m/min</span>
            <span className="text-[#6EE7B7] font-semibold">12,400 mmH₂O</span>
          </div>
        </div>
      </div>
    </div>
  );
}
