import Link from "next/link";
import { OUR_COMPANY } from "@/lib/company";
import {
  catalogPath,
  listPublicProducts,
  productCategories,
  productPhotos,
} from "@/lib/publicCatalog";
import { WebsiteHeader } from "@/components/website/WebsiteHeader";
import { WebsiteFooter } from "@/components/website/WebsiteFooter";
import { CatalogBrowser, type CatalogProductCard } from "@/components/website/CatalogBrowser";

export const metadata = {
  title: { absolute: "产品中心｜衣凡达 YIFANDA" },
};

const CATEGORY_COMPARISON = [
  {
    key: "seam-tape",
    name: "防水压胶胶条",
    substrate: "ePTFE / PU 微孔膜三层布、2.5L 涂层面、四面弹氨纶",
    method: "热风连续压胶机",
    gate: "耐静水压 · 水洗烘干 · 交叉台阶服帖度",
    supply: "分切卷装（15–22mm 等定制宽幅）",
  },
  {
    key: "decoration-film",
    name: "TPU 装饰饰面膜",
    substrate: "户外软壳面布、防泼水复合尼龙 / 涤纶切口周边",
    method: "高频热压机 / 平板热压贴合",
    gate: "表面哑光质感 · 边缘防翘边 · 抗揉搓耐水洗",
    supply: "卷装供应或按成衣口袋/拉链版型模切",
  },
  {
    key: "hot-melt",
    name: "无痕热熔胶膜",
    substrate: "梭织衬衫布、防风外套门襟、高密针织领口袖口",
    method: "平板热压 / 滚筒连续贴合机",
    gate: "剥离牢度 · 防透胶泛白 · 手感平服无硬边",
    supply: "热熔薄膜卷材 / 门襟专用分切条",
  },
] as const;

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const selected = productCategories.find((item) => item.key === category);

  let products: { slug: string; title: string; summary: string; tag: string | null }[] = [];
  try {
    products = await listPublicProducts(selected?.name);
  } catch {
    products = [];
  }

  const cards: CatalogProductCard[] = products.map((product) => ({
    ...product,
    photoSrc: productPhotos(product.slug)[0]?.src ?? null,
  }));

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#0F172A]">
      <WebsiteHeader />

      <section className="bg-[#0B1E30] text-white border-b border-white/10">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <nav aria-label="面包屑导航" className="mb-4 flex items-center gap-2 text-[13px] text-[#9DB0C2]">
            <Link href="/website" className="hover:text-white transition-colors">
              官网首页
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white font-medium">产品中心</span>
            {selected && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[#65D3CF] font-medium">{selected.name}</span>
              </>
            )}
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <span className="inline-block font-mono text-[11.5px] uppercase tracking-[0.16em] text-[#65D3CF] font-semibold">
                PUBLIC MATERIAL DIRECTORY
              </span>
              <h1 className="text-[28px] sm:text-[36px] font-bold tracking-tight leading-tight">
                {selected ? `${selected.name} · 公开产品体系` : "产品中心与材料体系"}
              </h1>
              <p className="text-[15px] leading-relaxed text-[#CBD7E0]">
                {selected
                  ? selected.summary
                  : "按接缝防水、外观装饰与无痕贴合三类核心工况检索公开方案；复杂面布与特定规格可提交来料做真实压合测试。"}
              </p>
            </div>

            <Link
              href="/website#contact"
              className="shrink-0 inline-flex items-center justify-center rounded-md bg-[#00A6A6] hover:bg-[#19B8B8] px-5 py-2.5 text-[14px] font-bold text-[#071726] transition-colors"
            >
              带着面料找型号 / 申请样品 →
            </Link>
          </div>
        </div>
      </section>

      <main className="flex-1 py-8 sm:py-12">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-12">
          <nav className="flex flex-wrap items-center gap-2" aria-label="产品品类筛选">
            <Link
              href={catalogPath}
              aria-current={!selected ? "page" : undefined}
              className={`px-4 py-2 rounded-full text-[13.5px] font-semibold border transition-colors ${
                !selected
                  ? "bg-[#12304A] border-[#12304A] text-white"
                  : "bg-white border-[#CBD7E0] text-[#334155] hover:border-[#00A6A6] hover:text-[#12304A]"
              }`}
            >
              全部品类
            </Link>
            {productCategories.map((item) => {
              const isCurrent = selected?.key === item.key;
              return (
                <Link
                  key={item.key}
                  href={`${catalogPath}?category=${item.key}`}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`px-4 py-2 rounded-full text-[13.5px] font-semibold border transition-colors ${
                    isCurrent
                      ? "bg-[#12304A] border-[#12304A] text-white"
                      : "bg-white border-[#CBD7E0] text-[#334155] hover:border-[#00A6A6] hover:text-[#12304A]"
                  }`}
                >
                  {item.name}
                </Link>
              );
            })}
          </nav>

          <CatalogBrowser products={cards} categoryLabel={selected?.name} />

          <section className="bg-white rounded-xl border border-[#DCE5EB] shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-[#DCE5EB] bg-[#EEF4F7]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#087F7D] font-semibold">
                  APPLICATION & PROCESS MATRIX
                </span>
                <h2 className="text-[19px] font-bold text-[#0F172A] mt-0.5">
                  三大核心材料适用条件与验证关注点对比
                </h2>
              </div>
              <span className="text-[12.5px] text-[#526472]">
                具体温/速/压曲线须随客户面料来样实验确定
              </span>
            </div>

            <div className="grid divide-y lg:divide-y-0 lg:divide-x divide-[#DCE5EB] lg:grid-cols-3">
              {CATEGORY_COMPARISON.map((col) => (
                <div key={col.key} className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[16.5px] font-bold text-[#0F172A]">{col.name}</h3>
                    <Link
                      href={`${catalogPath}?category=${col.key}`}
                      className="text-[12.5px] font-semibold text-[#087F7D] hover:underline"
                    >
                      筛选本类 →
                    </Link>
                  </div>
                  <dl className="space-y-3 text-[13.5px]">
                    <div>
                      <dt className="font-mono text-[11px] uppercase tracking-wider text-[#526472]">
                        适配面布 / 膜层
                      </dt>
                      <dd className="mt-0.5 text-[#0F172A] leading-relaxed">{col.substrate}</dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[11px] uppercase tracking-wider text-[#526472]">
                        主流加工设备
                      </dt>
                      <dd className="mt-0.5 text-[#0F172A]">{col.method}</dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[11px] uppercase tracking-wider text-[#526472]">
                        核心验收点
                      </dt>
                      <dd className="mt-0.5 text-[#0F172A]">{col.gate}</dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[11px] uppercase tracking-wider text-[#526472]">
                        供货形式
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#12304A]">{col.supply}</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl bg-[#0B1E30] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-[#65D3CF]">
                NEED ALTERNATIVE OR CUSTOM SPEC?
              </span>
              <h2 className="text-[20px] sm:text-[22px] font-bold">
                已有参考型号、特殊弹力面料或未在公开列表看到合适规格？
              </h2>
              <p className="text-[14px] text-[#CBD7E0]">
                公开目录仅保留已脱敏的标准代表系列；实际库存覆盖 7 大辅料体系，可将型号、幅宽厚度及面料寄样需求发给我们配型。
              </p>
            </div>
            <Link
              href="/website?type=材料选型#contact"
              className="shrink-0 inline-flex items-center justify-center rounded-md bg-[#00A6A6] hover:bg-[#19B8B8] px-5 py-3 text-[14px] font-bold text-[#071726] transition-colors"
            >
              提交选型与测试需求 →
            </Link>
          </section>
        </div>
      </main>

      <WebsiteFooter companyName={OUR_COMPANY} />
    </div>
  );
}
