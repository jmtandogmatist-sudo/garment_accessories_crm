"use client";

import { useState } from "react";
import Image from "next/image";

export function SeamWipeCompare() {
  const [pos, setPos] = useState(50);

  return (
    <div className="space-y-3">
      <div className="relative rounded-xl overflow-hidden border border-[#CBD7E0] aspect-[4/3] bg-[#0B1E30] select-none shadow-xs">
        {/* 右侧底层：参数锁死后的平服实拍 */}
        <Image
          src="/brand/products/matte-decoration-film-detail.webp"
          alt="实验室实测定型后的平服无渗胶效果"
          fill
          sizes="(max-width: 1024px) 100vw, 48vw"
          className="object-cover"
        />

        {/* 左侧裁剪层：用 clip-path 保持左右图层 1:1 像素对齐 */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        >
          <Image
            src="/brand/products/matte-decoration-film-detail.webp"
            alt="未校对温压导致局部起泡与溢胶对比"
            fill
            sizes="(max-width: 1024px) 100vw, 48vw"
            className="object-cover contrast-125 saturate-75 brightness-85 blur-[1.2px]"
          />
          <div className="absolute inset-0 bg-[#9A3412]/22" />
          <div className="absolute top-[36%] left-[27%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#F26A3D] bg-[#FEF2F2]/95 px-3 py-1 text-[12px] font-bold text-[#B91C1C] shadow-sm whitespace-nowrap">
            未校对温压：起泡 / 溢胶
          </div>
        </div>

        {/* 中线分割线与手柄 */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.55)] pointer-events-none"
          style={{ left: `${pos}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white text-[#12304A] shadow-md flex items-center justify-center font-bold text-[14px]">
            ⇄
          </div>
        </div>

        <span className="absolute top-3 left-3 rounded bg-[#B91C1C]/90 px-2.5 py-1 text-[12px] font-semibold text-white">
          盲配工艺 · 易起泡溢胶
        </span>
        <span className="absolute top-3 right-3 rounded bg-[#047857]/92 px-2.5 py-1 text-[12px] font-semibold text-white">
          实验室定型 · 平服锁死
        </span>
      </div>

      <label className="flex items-center gap-3 text-[13.5px] text-[#475569]">
        <span className="shrink-0 font-medium">拖动对比压合效果：</span>
        <input
          type="range"
          min={15}
          max={85}
          value={pos}
          aria-label="左右拖动对比盲配与实验室定型效果"
          onChange={(e) => setPos(Number(e.target.value))}
          className="w-full accent-[#00A6A6] cursor-pointer"
        />
      </label>
    </div>
  );
}
