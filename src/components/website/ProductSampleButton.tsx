"use client";

import Link from "next/link";
import { triggerInquiryPrefill } from "./ApplicationSelector";

interface ProductSampleButtonProps {
  productSlug: string;
  productTitle: string;
  applicableFabrics?: string;
  washGrade?: string;
}

export function ProductSampleButton({
  productSlug,
  productTitle,
  applicableFabrics,
  washGrade,
}: ProductSampleButtonProps) {
  const href = `/website?type=${encodeURIComponent("申请样品")}&product=${encodeURIComponent(productSlug)}&useCase=${encodeURIComponent(productTitle)}${applicableFabrics ? `&fabric=${encodeURIComponent(applicableFabrics)}` : ""}#contact`;

  return (
    <Link
      href={href}
      onClick={(e) => {
        if (typeof document !== "undefined" && document.getElementById("contact")) {
          e.preventDefault();
          triggerInquiryPrefill({
            type: "申请样品",
            useCase: productTitle,
            fabric: applicableFabrics,
            requirements: `申请「${productTitle}」寄样试压与来料配型${washGrade ? `（参考要求：${washGrade}）` : ""}`,
            expandAdvanced: true,
          });
        }
      }}
      className="inline-flex items-center justify-center min-h-[42px] rounded-md bg-[#087F7D] hover:bg-[#066765] px-5 py-2 text-[14px] font-semibold text-white transition-colors whitespace-nowrap"
    >
      申请试样 →
    </Link>
  );
}
