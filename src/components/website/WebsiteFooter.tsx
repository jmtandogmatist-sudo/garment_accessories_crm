import Link from "next/link";
import Image from "next/image";
import styles from "@/app/website/website.module.css";
import type { PublicContactConfig } from "@/lib/company";
import { GlobalLabCtaStrip } from "./GlobalLabCtaStrip";

interface WebsiteFooterProps {
  companyName: string;
  showCtaStrip?: boolean;
  contactConfig?: PublicContactConfig;
}

export function WebsiteFooter({
  companyName,
  showCtaStrip = true,
  contactConfig,
}: WebsiteFooterProps) {
  return (
    <div className={styles.websiteDark}>
      {showCtaStrip && <GlobalLabCtaStrip contactConfig={contactConfig} />}

      <footer className="bg-[#0B1220] text-[#CBD5E1] border-t border-white/12">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-8 sm:py-9">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-white/10">
            <Link href="/website" className="inline-flex items-center gap-3 group shrink-0">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-white/95 p-1 shadow-xs">
                <Image
                  src="/brand/yifanda-mark.svg"
                  alt=""
                  width={32}
                  height={32}
                  className="h-full w-full object-contain"
                />
              </span>
              <span className="flex flex-col">
                <span className="text-[15.5px] font-semibold tracking-tight text-[#F8FAFC]">
                  衣凡达 · 服装胶接与防水压胶工程支持
                </span>
                <span className="text-[13px] font-normal text-[#94A3B8] mt-0.5">
                  {companyName}
                </span>
              </span>
            </Link>

            <nav
              className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px] font-medium text-[#CBD5E1]"
              aria-label="页脚导航"
            >
              <Link href="/website#applications" className="hover:text-[#F8FAFC] transition-colors">
                选型向导
              </Link>
              <Link href="/website/products" className="hover:text-[#F8FAFC] transition-colors">
                产品中心
              </Link>
              <Link href="/website#lab" className="hover:text-[#F8FAFC] transition-colors">
                实验验证
              </Link>
              <Link href="/website/knowledge" className="hover:text-[#F8FAFC] transition-colors">
                工程笔记
              </Link>
              <Link href="/login" className="hover:text-[#F8FAFC] transition-colors">
                进入业务系统
              </Link>
              <Link
                href="/website#contact"
                className="font-semibold text-[#65D3CF] hover:text-[#F8FAFC] transition-colors"
              >
                寄布试压 →
              </Link>
            </nav>
          </div>

          {contactConfig && (contactConfig.phone || contactConfig.sampleAddress) && (
            <div className="py-4 border-b border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-[#CBD5E1]">
              {contactConfig.phone && (
                <span>
                  技术热线：
                  <a
                    href={`tel:${contactConfig.phone.replace(/[^\d+]/g, "")}`}
                    className="font-mono font-semibold text-white hover:text-[#65D3CF]"
                  >
                    {contactConfig.phone}
                  </a>
                  <span className="text-[#94A3B8] ml-1.5">({contactConfig.serviceHours})</span>
                </span>
              )}
              {contactConfig.sampleAddress && (
                <span>
                  寄样地址：{contactConfig.sampleAddress}（{contactConfig.sampleRecipient}）
                </span>
              )}
            </div>
          )}

          <div className="pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[13px] font-medium text-[#94A3B8]">
            <span>© {new Date().getFullYear()} {companyName} · 公开参考规格以实验室实测确认卡为准</span>
            <span className="font-mono text-[12px] tracking-wider uppercase text-[#65D3CF]">
              YIFANDA | SEAM SOLUTIONS
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
