import Link from "next/link";
import { OUR_COMPANY, getPublicContactConfig } from "@/lib/company";
import {
  listPublicProducts,
  productCategories,
  productPhotos,
} from "@/lib/publicCatalog";
import { WebsiteHeader } from "@/components/website/WebsiteHeader";
import { WebsiteFooter } from "@/components/website/WebsiteFooter";
import {
  ProductsCatalogView,
  type CatalogGalleryCard,
} from "@/components/website/ProductsCatalogView";

export const metadata = {
  title: { absolute: "产品中心｜衣凡达 YIFANDA" },
};

function resolveCategoryKey(tag: string | null): string {
  if (!tag) return "seam-tape";
  const exact = productCategories.find((c) => c.name === tag);
  if (exact) return exact.key;
  if (tag.includes("热熔")) return "hot-melt";
  if (tag.includes("装饰")) return "decoration-film";
  return "seam-tape";
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const selected = productCategories.find((item) => item.key === category);
  const contactConfig = getPublicContactConfig();

  const products = await listPublicProducts();

  const cards: CatalogGalleryCard[] = products.map((product) => {
    const photos = productPhotos(product.slug, product.coverKey);
    return {
      slug: product.slug,
      title: product.title,
      summary: product.summary,
      tag: product.tag,
      categoryKey: resolveCategoryKey(product.tag),
      photoSrc: photos[0]?.src ?? null,
      applicationSrc: photos[2]?.src ?? photos[1]?.src ?? null,
    };
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#0F172A]">
      <WebsiteHeader />

      {/* 浅色清晰抬头：保持高对比与轻量聚焦 */}
      <section className="bg-white border-b border-[#DCE5EB]">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <nav
            aria-label="面包屑导航"
            className="mb-4 flex items-center gap-2 text-[13.5px] font-medium text-[#526472]"
          >
            <Link href="/website" className="hover:text-[#0F172A] transition-colors">
              官网首页
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[#0F172A] font-semibold">产品中心</span>
            {selected && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[#087F7D] font-semibold">{selected.name}</span>
              </>
            )}
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <h1 className="text-[28px] sm:text-[36px] font-bold tracking-tight leading-[1.25] text-[#0F172A]">
                {selected ? `${selected.name} · 公开产品体系` : "产品中心与七大胶膜体系"}
              </h1>
              <p className="text-[15.5px] leading-[1.7] text-[#475569]">
                {selected
                  ? selected.summary
                  : "按辅料品类、产线设备与面料痛点一键联动筛选；横向对照厚度、压烫温窗与水洗寿命，悬停即可预览卷材与成衣实景。"}
              </p>
            </div>

            <Link
              href="/website?type=申请样品#contact"
              className="shrink-0 inline-flex items-center justify-center min-h-[44px] rounded-md bg-[#087F7D] hover:bg-[#066765] px-5 py-2.5 text-[14.5px] font-semibold text-white transition-colors"
            >
              带着面料申请试样 →
            </Link>
          </div>
        </div>
      </section>

      <main className="flex-1 py-8 sm:py-12">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <ProductsCatalogView
            products={cards}
            initialCategoryKey={selected?.key ?? "all"}
          />
        </div>
      </main>

      <WebsiteFooter companyName={OUR_COMPANY} contactConfig={contactConfig} />
    </div>
  );
}
