"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import styles from "@/app/website/website.module.css";
import type { PublicContactConfig } from "@/lib/company";
import { triggerInquiryPrefill } from "./ApplicationSelector";
import { SampleContactCard } from "./SampleContactCard";

interface GlobalLabCtaStripProps {
  contactConfig?: PublicContactConfig;
}

export function GlobalLabCtaStrip({ contactConfig }: GlobalLabCtaStripProps) {
  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (typeof document !== "undefined" && document.getElementById("contact")) {
      e.preventDefault();
      triggerInquiryPrefill({
        type: "面料测试",
        expandAdvanced: true,
      });
    }
  };

  return (
    <section
      aria-label="来料试压申请引导"
      className={`${styles.websiteDark} ${styles.globalCtaStrip}`}
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-8 sm:py-9">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-[#65D3CF]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#00A6A6]" aria-hidden="true" />
              48 小时来料实测建档
            </div>
            <p className="text-[17px] sm:text-[19px] font-semibold leading-[1.45] tracking-[0.01em] text-[#F8FAFC]">
              手头有难粘面料（高弹 / C0 防泼水 / 特种涂层）？寄一块 A4 样布，48 小时出参数卡
            </p>
            <p className="text-[14px] leading-[1.7] tracking-[0.02em] text-[#CBD5E1]">
              回传实测温度、送带车速、压轮表压及水洗 / 静水压判定，直接对齐大货生产窗口。
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            {contactConfig && <SampleContactCard config={contactConfig} variant="dark" />}
            <Link
              href="/website?type=面料测试#contact"
              onClick={handleClick}
              className="inline-flex items-center justify-center min-h-[46px] rounded-md bg-[#00A6A6] hover:bg-[#19B8B8] px-6 py-3 text-[15px] font-semibold text-[#071726] shadow-sm transition-colors whitespace-nowrap"
            >
              在线建档申样 →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
