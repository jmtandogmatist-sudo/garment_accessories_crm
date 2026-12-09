import "server-only";
import fs from "fs";
import path from "path";

// 确认单 / 送货单 / 采购单上显示的公司信息。地址和联系方式发布前需核准。
// 实验"执行方"里代表我们自己公司的名称
export const OUR_COMPANY = "北京衣凡达服装贸易有限公司";

export const COMPANY = {
  name: OUR_COMPANY,
  address: process.env.COMPANY_ADDRESS?.trim() || "北京市朝阳区xxxx",
  phone: process.env.COMPANY_PHONE?.trim() || "待补充",
  logoText: "LOGO",
};

export interface PublicContactConfig {
  companyName: string;
  phone: string | null;
  serviceHours: string;
  sampleRecipient: string;
  sampleAddress: string | null;
  wecomQrSrc: string | null;
}

const ALLOWED_LOCAL_QR_FILES = [
  "/brand/wecom-qr.png",
  "/brand/wecom-qr.webp",
  "/brand/wecom-qr.jpg",
] as const;

function resolveWecomQrSrc(): string | null {
  const configured = process.env.PUBLIC_WECOM_QR_URL?.trim();
  if (configured && configured.startsWith("/") && !configured.startsWith("//")) {
    return configured;
  }
  for (const rel of ALLOWED_LOCAL_QR_FILES) {
    try {
      const fullPath = path.join(process.cwd(), "public", rel);
      if (fs.existsSync(fullPath)) return rel;
    } catch {
      // 忽略文件系统探测失败
    }
  }
  return null;
}

/** 公开官网联系与 A4 寄样收件配置：自动过滤内部占位符，避免向公网输出“待补充”或示例地址 */
export function getPublicContactConfig(): PublicContactConfig {
  const rawPhone =
    process.env.PUBLIC_CONTACT_PHONE?.trim() || process.env.COMPANY_PHONE?.trim() || "";
  const phone = rawPhone && rawPhone !== "待补充" && !/x{3,}/i.test(rawPhone) ? rawPhone : null;

  const rawAddress =
    process.env.PUBLIC_SAMPLE_ADDRESS?.trim() || process.env.COMPANY_ADDRESS?.trim() || "";
  const sampleAddress =
    rawAddress && !/x{3,}/i.test(rawAddress) && rawAddress !== "待补充" ? rawAddress : null;

  return {
    companyName: OUR_COMPANY,
    phone,
    serviceHours: process.env.PUBLIC_CONTACT_HOURS?.trim() || "周一至周六 08:30–18:00",
    sampleRecipient: process.env.PUBLIC_SAMPLE_RECIPIENT?.trim() || "衣凡达压胶实验室样布组",
    sampleAddress,
    wecomQrSrc: resolveWecomQrSrc(),
  };
}
