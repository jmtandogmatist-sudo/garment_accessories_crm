import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit 运行时要读取自带的字体度量文件，不能被打包
  serverExternalPackages: ["pdfkit"],
  // 测试环境用单独的构建目录，可以和日常使用的服务同时运行
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // 附件上传：默认只读请求的前 10MB，这里放宽到 25MB（单个文件上限 20MB 由接口自己检查）
  experimental: { middlewareClientMaxBodySize: "25mb" },
};

export default nextConfig;
