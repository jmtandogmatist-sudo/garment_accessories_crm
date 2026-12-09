import type { Metadata } from "next";
import styles from "./website.module.css";

export const metadata: Metadata = {
  title: { absolute: "服装胶接与防水压胶解决方案｜衣凡达 YIFANDA" },
  description: "从材料选型、实验验证、工艺适配到稳定交付，衣凡达让每一道缝都经得住风雨。",
  openGraph: {
    title: "衣凡达 YIFANDA｜SEAM SOLUTIONS",
    description: "服装胶接与防水压胶解决方案伙伴",
    type: "website",
  },
};

export default function WebsiteLayout({ children }: { children: React.ReactNode }) {
  return <div className={styles.websiteRoot}>{children}</div>;
}
