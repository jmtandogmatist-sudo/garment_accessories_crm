"use client";

import { BUYER_SHORTCUTS } from "./data";
import { triggerInquiryPrefill } from "./ApplicationSelector";

export function BuyerShortcuts() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {BUYER_SHORTCUTS.map((item, idx) => (
        <button
          key={item.id}
          type="button"
          onClick={() =>
            triggerInquiryPrefill({
              type: item.inquiryType,
              expandAdvanced: idx !== 1,
            })
          }
          className="group text-left rounded-xl border border-white/14 bg-white/[0.06] hover:bg-white/[0.11] hover:border-[#00A6A6]/70 backdrop-blur-md p-5 transition-all cursor-pointer flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#65D3CF] font-semibold">
                {item.eyebrow}
              </span>
              <span
                className="text-[#65D3CF] text-[14px] transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              >
                →
              </span>
            </div>
            <h2 className="text-[17px] font-bold text-white mb-1.5">{item.title}</h2>
            <p className="text-[13.5px] leading-relaxed text-[#CBD7E0]">{item.desc}</p>
          </div>
          <span className="font-mono text-[12px] text-[#8CE0DD] group-hover:text-white transition-colors">
            带入「{item.inquiryType}」填写区 ↓
          </span>
        </button>
      ))}
    </div>
  );
}
