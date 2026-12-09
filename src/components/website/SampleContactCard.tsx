"use client";

import { useState } from "react";
import type { PublicContactConfig } from "@/lib/company";

interface SampleContactCardProps {
  config: PublicContactConfig;
  variant?: "light" | "dark";
}

export function SampleContactCard({ config, variant = "light" }: SampleContactCardProps) {
  const [copied, setCopied] = useState(false);

  const shippingPayload = [
    `收件人：${config.sampleRecipient}`,
    config.phone ? `联系电话：${config.phone}` : null,
    config.sampleAddress ? `收件地址：${config.sampleAddress}` : null,
    "随包附注：请附纸条标明贵司名称、联系人、电话及测试要求（如耐静水压/机洗次数）",
  ]
    .filter(Boolean)
    .join("\n");

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shippingPayload);
      }
    } catch {
      // 无剪贴板权限时仍提供轻量反馈
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  if (variant === "dark") {
    return (
      <div className="flex flex-wrap items-center gap-4 bg-white/5 border border-white/15 rounded-xl p-3.5 w-full lg:w-auto">
        {config.wecomQrSrc ? (
          <div className="w-16 h-16 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={config.wecomQrSrc}
              alt="企业微信技术顾问联系码"
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <div className="w-16 h-16 rounded-lg border border-white/20 bg-[#0B1220] px-1.5 shrink-0 flex flex-col items-center justify-center text-center">
            <span className="font-mono text-[12px] font-semibold text-[#65D3CF]">企微</span>
            <span className="text-[12px] text-[#94A3B8] leading-tight mt-0.5">待上传</span>
          </div>
        )}

        <div className="space-y-1 text-[12.5px] flex-1 min-w-[180px]">
          <div className="font-semibold text-white">
            {config.wecomQrSrc ? "扫码加技术顾问企微" : "技术支持与寄样直连"}
          </div>
          <div className="font-mono text-[#65D3CF]">
            {config.phone ? `专线：${config.phone}` : `${config.serviceHours}`}
          </div>
          {config.sampleAddress ? (
            <button
              type="button"
              onClick={handleCopy}
              className="text-[12px] text-[#CBD5E1] hover:text-white underline cursor-pointer text-left"
            >
              {copied ? "✓ 已复制 A4 样布寄件信息" : "复制 A4 样布邮寄地址"}
            </button>
          ) : (
            <span className="block text-[12px] text-[#94A3B8]">
              提交表单或联系跟单获取最新寄样地址
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#CBD7E0] bg-white p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EEF4F7]">
        <span className="text-[14px] font-bold text-[#0F172A]">急件发实拍 / 直接寄样联系</span>
        <span className="rounded bg-[#E6F6F6] px-2 py-0.5 font-mono text-[12px] font-semibold text-[#087F7D]">
          技术顾问直连
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-start gap-4">
        <div className="shrink-0 w-[96px] flex flex-col items-center">
          {config.wecomQrSrc ? (
            <div className="w-[96px] h-[96px] rounded-xl border border-[#DCE5EB] bg-white p-1.5 flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={config.wecomQrSrc}
                alt="企业微信技术顾问活码"
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-[96px] h-[96px] rounded-xl border border-dashed border-[#94A3B8] bg-[#F8FAFC] p-2 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-[12px] font-semibold text-[#087F7D]">企微活码</span>
              <span className="text-[12px] text-[#64748B] mt-1 leading-tight">待配置二维码图</span>
            </div>
          )}
          <span className="mt-1.5 text-[12px] text-[#475569] text-center leading-tight">
            {config.wecomQrSrc ? "扫码传布样照片" : "支持先填表建档"}
          </span>
        </div>

        <div className="flex-1 min-w-0 space-y-2.5 text-[13px] w-full">
          <div>
            <div className="text-[12px] text-[#64748B]">技术专线 / 服务时段</div>
            {config.phone ? (
              <a
                href={`tel:${config.phone.replace(/[^\d+]/g, "")}`}
                className="inline-block font-mono text-[15px] font-bold text-[#12304A] hover:text-[#087F7D] mt-0.5 tabular-nums"
              >
                {config.phone}
              </a>
            ) : (
              <div className="text-[13.5px] font-semibold text-[#12304A] mt-0.5">
                提交左侧/右侧信息后技术专员回电确认
              </div>
            )}
            <div className="text-[12px] text-[#64748B] mt-0.5">
              {config.serviceHours} · 急单优先排查
            </div>
          </div>

          <div className="rounded-lg bg-[#F8FAFC] border border-[#DCE5EB] p-3 space-y-1">
            <div className="text-[12px] font-semibold text-[#0F172A]">
              A4 样布收件信息（{config.sampleRecipient}）
            </div>
            <div className="text-[12px] text-[#475569] leading-relaxed">
              {config.sampleAddress ? (
                <>
                  地址：{config.sampleAddress}
                  {config.phone ? ` · 电话：${config.phone}` : ""}
                </>
              ) : (
                "在线提交面料结构后，系统生成对接编号并同步回传最新实验室快递收件地址。"
              )}
            </div>
          </div>

          {config.sampleAddress && (
            <button
              type="button"
              onClick={handleCopy}
              className="w-full inline-flex items-center justify-center rounded-md border border-[#087F7D]/45 bg-[#F0FDFA] hover:bg-[#087F7D] text-[#087F7D] hover:text-white px-3 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer"
            >
              {copied ? "✓ 已复制寄样收件信息" : "复制寄样收件信息（快递可直接粘贴）"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
