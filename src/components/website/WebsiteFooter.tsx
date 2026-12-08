import Link from "next/link";
import Image from "next/image";

interface WebsiteFooterProps {
  companyName: string;
}

export function WebsiteFooter({ companyName }: WebsiteFooterProps) {
  return (
    <footer className="bg-[#081624] text-white border-t border-white/10">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.35fr_1fr_1fr_1fr] pb-10 border-b border-white/10">
          <div className="space-y-4">
            <Link href="/website" className="inline-flex items-center gap-3 group">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-white/95 p-1.5 shadow-sm">
                <Image
                  src="/brand/yifanda-mark.svg"
                  alt=""
                  width={36}
                  height={36}
                  className="h-full w-full object-contain"
                />
              </span>
              <span className="flex flex-col">
                <span className="text-[17px] font-bold tracking-tight text-white">
                  衣凡达
                </span>
                <span className="font-mono text-[10px] tracking-[0.2em] text-[#65D3CF] uppercase">
                  YIFANDA · SEAM SOLUTIONS
                </span>
              </span>
            </Link>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-[#9DB0C2]">
              专注于服装热熔粘接与防水压胶辅料的选型匹配、来料实验验证与产线工艺适配，帮品牌与成衣工厂把每一道拼缝做成可复现的可靠工艺。
            </p>
            <p className="font-mono text-[12px] text-[#7D93A8]">{companyName}</p>
          </div>

          <div>
            <h3 className="text-[12px] font-mono uppercase tracking-[0.14em] text-[#65D3CF] mb-4">
              选型与产品
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#CBD7E0]">
              <li>
                <Link href="/website#applications" className="hover:text-white transition-colors">
                  面料与部位选型向导
                </Link>
              </li>
              <li>
                <Link href="/website/products" className="hover:text-white transition-colors">
                  全部公开产品体系
                </Link>
              </li>
              <li>
                <Link href="/website/products?category=seam-tape" className="hover:text-white transition-colors">
                  防水压胶胶条
                </Link>
              </li>
              <li>
                <Link href="/website/products?category=decoration-film" className="hover:text-white transition-colors">
                  TPU 装饰膜体系
                </Link>
              </li>
              <li>
                <Link href="/website/products?category=hot-melt" className="hover:text-white transition-colors">
                  无痕热熔胶膜
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[12px] font-mono uppercase tracking-[0.14em] text-[#65D3CF] mb-4">
              工程验证与资料
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#CBD7E0]">
              <li>
                <Link href="/website#lab" className="hover:text-white transition-colors">
                  先验证再量产流程
                </Link>
              </li>
              <li>
                <Link href="/website/knowledge/process-parameters" className="hover:text-white transition-colors">
                  温 · 时 · 压六变量协同
                </Link>
              </li>
              <li>
                <Link href="/website/knowledge/defect-troubleshooting" className="hover:text-white transition-colors">
                  起泡开胶排查逻辑
                </Link>
              </li>
              <li>
                <Link href="/website/knowledge/testing-methods" className="hover:text-white transition-colors">
                  静水压与水洗剥离读数
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[12px] font-mono uppercase tracking-[0.14em] text-[#65D3CF] mb-4">
              打样对接与工作台
            </h3>
            <div className="space-y-3 text-[13.5px] text-[#CBD7E0]">
              <p className="leading-relaxed text-[#9DB0C2]">
                携带面料成分、水洗标准或异常照片提交需求，业务与实验团队将对照建档跟进。
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  href="/website#contact"
                  className="inline-flex items-center justify-center rounded-md bg-[#00A6A6] px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-[#087F7D] transition-colors"
                >
                  提交测试/样品需求
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center rounded-md border border-white/20 px-3.5 py-2 text-[13px] font-medium text-[#DCE5EB] hover:border-white/40 hover:text-white transition-colors"
                >
                  进入业务系统
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12.5px] text-[#7D93A8]">
          <p>© {new Date().getFullYear()} {companyName} · 全站公开资料均经脱敏复核发布</p>
          <p className="font-mono text-[11.5px] tracking-wider uppercase text-[#65D3CF]/80">
            SEAM LAB · ENGINEERED TO HOLD
          </p>
        </div>
      </div>
    </footer>
  );
}
