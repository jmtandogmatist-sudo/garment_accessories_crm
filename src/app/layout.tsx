import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "亦凡达｜服装胶接与防水压胶解决方案",
    template: "%s｜亦凡达 YIFANDA",
  },
  description: "亦凡达为户外服装企业提供热熔胶条、防水压胶条的材料选型、实验验证、工艺适配与稳定交付。",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
