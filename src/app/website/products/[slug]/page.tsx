import Image from "next/image";
import Link from "next/link";
import { createInquiry } from "@/actions/inquiries";
import { OUR_COMPANY, getPublicContactConfig } from "@/lib/company";
import {
  catalogPath,
  findPublicProduct,
  productCategories,
  productPath,
  productPhotos,
} from "@/lib/publicCatalog";
import { WebsiteHeader } from "@/components/website/WebsiteHeader";
import { WebsiteFooter } from "@/components/website/WebsiteFooter";
import { InquiryForm } from "@/components/website/InquiryForm";
import { ProductSampleButton } from "@/components/website/ProductSampleButton";
import { SEVEN_MATERIAL_SYSTEMS } from "@/components/website/data";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  try {
    const product = await findPublicProduct(slug);
    if (product) {
      return { title: { absolute: `${product.title}｜产品中心｜衣凡达 YIFANDA` } };
    }
  } catch {
    // 静态降级标题
  }
  return { title: { absolute: "产品档案｜衣凡达 YIFANDA" } };
}

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    sent?: string;
    error?: string;
    reference?: string;
  }>;
}) {
  const { slug } = await params;
  const { sent, error, reference } = await searchParams;
  const contactConfig = getPublicContactConfig();

  let product: Awaited<ReturnType<typeof findPublicProduct>> = null;
  try {
    product = await findPublicProduct(slug);
  } catch {
    product = null;
  }

  const photos = productPhotos(slug, product?.coverKey);
  const category = productCategories.find((item) => item.name === product?.tag);
  const back = category ? `${catalogPath}?category=${category.key}` : catalogPath;
  const matchedSpecs = category
    ? SEVEN_MATERIAL_SYSTEMS.filter((s) => s.categoryKey === category.key)
    : [];
  const primarySpec = matchedSpecs[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#0F172A]">
      <WebsiteHeader />

      <main className="flex-1 py-8 sm:py-12">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-6">
          <nav
            aria-label="面包屑导航"
            className="flex flex-wrap items-center justify-between gap-3 text-[13.5px] text-[#526472]"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/website" className="hover:text-[#12304A]">
                官网首页
              </Link>
              <span aria-hidden="true">/</span>
              <Link href={catalogPath} className="hover:text-[#12304A]">
                产品中心
              </Link>
              {category && (
                <>
                  <span aria-hidden="true">/</span>
                  <Link href={back} className="hover:text-[#12304A]">
                    {category.name}
                  </Link>
                </>
              )}
              {product && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="font-semibold text-[#0F172A]">{product.title}</span>
                </>
              )}
            </div>

            <Link
              href={back}
              className="text-[13.5px] font-semibold text-[#12304A] hover:text-[#087F7D]"
            >
              ← 返回{category?.name ?? "产品中心"}
            </Link>
          </nav>

          {product ? (
            <div className="grid gap-8 lg:grid-cols-[1.12fr_1fr] items-start">
              <div className="space-y-6">
                {photos.length > 0 && (
                  <section aria-label="产品实景图集" className="space-y-3">
                    <div className="grid gap-4 sm:grid-cols-2">
                      {photos.map((photo, idx) => (
                        <figure
                          key={photo.src}
                          className={`bg-white rounded-xl border border-[#DCE5EB] overflow-hidden shadow-sm ${
                            idx === 0 ? "sm:col-span-2" : ""
                          }`}
                        >
                          <a
                            href={photo.src}
                            aria-label={`查看${product.title}${photo.label}原图`}
                            className="relative block w-full overflow-hidden bg-[#EEF4F7] aspect-[4/3]"
                          >
                            <Image
                              src={photo.src}
                              alt={`${product.title} · ${photo.label}`}
                              fill
                              sizes={
                                idx === 0
                                  ? "(max-width: 1024px) 100vw, 56vw"
                                  : "(max-width: 1024px) 50vw, 28vw"
                              }
                              className="object-cover transition-transform duration-300 hover:scale-[1.03]"
                            />
                          </a>
                          <figcaption className="px-4 py-2.5 border-t border-[#EEF4F7] flex items-center justify-between text-[13px]">
                            <span className="font-semibold text-[#0F172A]">{photo.label}</span>
                            <span className="font-mono text-[12px] font-medium text-[#64748B]">
                              0{idx + 1}
                            </span>
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </section>
                )}

                <section className="bg-white rounded-xl border border-[#DCE5EB] shadow-sm p-6 sm:p-7 space-y-6">
                  <div>
                    <span className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-[#087F7D]">
                      SPECIFICATION & VALIDATION
                    </span>
                    <h2 className="text-[20px] font-bold text-[#0F172A] mt-1">
                      适用条件与实验室验证要点
                    </h2>
                  </div>

                  {product.body && (
                    <div className="space-y-3.5 text-[15px] leading-[1.78] tracking-[0.015em] text-[#334155]">
                      {product.body
                        .split(/\n+/)
                        .map((line) => line.trim())
                        .filter(Boolean)
                        .map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                    </div>
                  )}

                  {matchedSpecs.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[16px] font-semibold text-[#0F172A]">
                          关联辅料体系规格窗口
                        </h3>
                        <Link
                          href={`${catalogPath}#systems`}
                          className="font-mono text-[12px] font-medium text-[#087F7D] hover:underline"
                        >
                          对比全部 7 大体系 →
                        </Link>
                      </div>
                      <div className="space-y-3">
                        {matchedSpecs.map((spec) => (
                          <div
                            key={spec.id}
                            className="rounded-lg border border-[#DCE5EB] bg-[#F8FAFC] p-4 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[15px] font-semibold text-[#0F172A]">
                                {spec.name}
                              </span>
                              <span className="font-mono text-[12px] font-medium bg-[#E6F6F6] border border-[#00A6A6]/30 text-[#087F7D] px-2.5 py-0.5 rounded">
                                {spec.equipTag} · {spec.supplyForm}
                              </span>
                            </div>
                            <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-2.5 text-[13.5px]">
                              <div>
                                <dt className="font-mono text-[12px] text-[#526472]">厚度与规格</dt>
                                <dd className="font-mono font-semibold text-[#0F172A] tabular-nums">
                                  {spec.thicknessMain} mm
                                  <span className="block text-[12px] font-normal text-[#526472]">
                                    {spec.thicknessSub}
                                  </span>
                                </dd>
                              </div>
                              <div>
                                <dt className="font-mono text-[12px] text-[#526472]">压烫温度窗口</dt>
                                <dd className="font-mono font-semibold text-[#C2410C] tabular-nums">
                                  {spec.tempMain} °C
                                  <span className="block font-sans text-[12px] font-normal text-[#526472]">
                                    {spec.tempCaliber}
                                  </span>
                                </dd>
                              </div>
                              <div>
                                <dt className="font-mono text-[12px] text-[#526472]">适用面料</dt>
                                <dd className="text-[#1E293B]">{spec.applicableFabrics}</dd>
                              </div>
                              <div>
                                <dt className="font-mono text-[12px] text-[#526472]">耐水洗与物性</dt>
                                <dd className="font-semibold text-[#087F7D]">
                                  {spec.washMain}
                                  <span className="block text-[12px] font-normal text-[#526472]">
                                    {spec.washSub}
                                  </span>
                                </dd>
                              </div>
                            </dl>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-lg border border-[#DCE5EB] bg-[#F7F9FB] p-4 sm:p-5 space-y-3">
                    <h3 className="text-[16px] font-semibold text-[#12304A]">
                      寄样与面料实测前建议同步准备
                    </h3>
                    <ul className="grid gap-2.5 sm:grid-cols-2 text-[14px] leading-[1.65] text-[#334155]">
                      <li className="flex items-start gap-2">
                        <span className="text-[#087F7D] font-bold">·</span>
                        <span>大货同批次面布小样（含防泼水 DWR 或贴膜状态）</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[#087F7D] font-bold">·</span>
                        <span>接缝部位（直缝 / 三通台阶 / 门襟 / 口袋切口）</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[#087F7D] font-bold">·</span>
                        <span>水洗温度、烘干次数或静水压验收目标</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[#087F7D] font-bold">·</span>
                        <span>所需分切宽度、颜色偏好与产线热压机类型</span>
                      </li>
                    </ul>
                  </div>
                </section>
              </div>

              <div className="space-y-6 lg:sticky lg:top-24">
                <section className="bg-white rounded-xl border border-[#DCE5EB] shadow-sm p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2.5 py-0.5 text-[12px] font-semibold text-[#087F7D]">
                      {product.tag || "公开产品"}
                    </span>
                    <span className="font-mono text-[12px] font-medium bg-[#EEF4F7] border border-[#DCE5EB] px-2.5 py-0.5 rounded text-[#12304A]">
                      来料配型支持
                    </span>
                  </div>

                  <h1 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-[#0F172A] leading-tight">
                    {product.title}
                  </h1>
                  <p className="text-[14.5px] leading-[1.7] text-[#334155]">
                    {product.summary}
                  </p>

                  {category && (
                    <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-[#EEF4F7] text-[13.5px]">
                      <div className="rounded-lg bg-[#F7F9FB] p-3 border border-[#DCE5EB]">
                        <dt className="font-mono text-[12px] font-medium uppercase tracking-wider text-[#526472]">
                          核心用途
                        </dt>
                        <dd className="mt-1 font-semibold text-[#0F172A]">{category.purpose}</dd>
                      </div>
                      <div className="rounded-lg bg-[#F7F9FB] p-3 border border-[#DCE5EB]">
                        <dt className="font-mono text-[12px] font-medium uppercase tracking-wider text-[#526472]">
                          供货形态
                        </dt>
                        <dd className="mt-1 font-mono text-[13px] font-medium text-[#0F172A]">
                          {category.supplyFormat}
                        </dd>
                      </div>
                    </dl>
                  )}

                  <div className="pt-2 flex flex-wrap gap-2.5">
                    <ProductSampleButton
                      productSlug={product.slug}
                      productTitle={product.title}
                      applicableFabrics={primarySpec?.applicableFabrics}
                      washGrade={primarySpec?.washMain}
                    />
                    <Link
                      href="/website#lab"
                      className="inline-flex items-center justify-center min-h-[42px] rounded-md border border-[#CBD7E0] px-4 py-2 text-[13.5px] font-medium text-[#475569] hover:border-[#12304A] hover:text-[#0F172A] transition-colors"
                    >
                      看实验建档标准
                    </Link>
                  </div>
                </section>

                <div id="contact" className="scroll-mt-24">
                  <InquiryForm
                    action={createInquiry}
                    product={{ slug: product.slug, title: product.title }}
                    returnTo={productPath(product.slug)}
                    sent={sent}
                    error={error}
                    reference={reference}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-[#DCE5EB] p-8 sm:p-12 text-center space-y-4">
              <h1 className="text-[22px] font-bold text-[#0F172A]">该产品暂不可查看</h1>
              <p className="text-[14.5px] text-[#526472]">
                该公开产品页面可能已调整或下架。您可以浏览当前全部公开系列，或直接提交面料需求让我们推荐。
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href={catalogPath}
                  className="rounded-md border border-[#CBD7E0] px-4 py-2 text-[14px] font-semibold text-[#12304A]"
                >
                  浏览其他公开产品
                </Link>
                <Link
                  href="/website#contact"
                  className="rounded-md bg-[#087F7D] px-4 py-2 text-[14px] font-semibold text-white"
                >
                  提交面料与需求 →
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>

      <WebsiteFooter companyName={OUR_COMPANY} contactConfig={contactConfig} />
    </div>
  );
}
