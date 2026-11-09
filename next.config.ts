import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit 运行时要读取自带的字体度量文件，不能被打包
  serverExternalPackages: ["pdfkit"],
};

export default nextConfig;
