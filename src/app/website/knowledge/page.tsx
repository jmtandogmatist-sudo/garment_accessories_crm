import Link from "next/link";
import { OUR_COMPANY, getPublicContactConfig } from "@/lib/company";
import { knowledgePath, listMergedKnowledgeCards } from "@/lib/publicCatalog";
import { WebsiteHeader } from "@/components/website/WebsiteHeader";
import { WebsiteFooter } from "@/components/website/WebsiteFooter";

export const metadata = {
  title: { absolute: "工程笔记与排障参考｜衣凡达 YIFANDA" },
};

export default async function KnowledgeIndexPage() {
  const contactConfig = getPublicContactConfig();
  const combinedGuides = (await listMergedKnowledgeCards()).map((item) => ({
    ...item,
    href: knowledgePath(item.slug),
  }));

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#0F172A]">
      <WebsiteHeader />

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
            <span className="text-[#0F172A] font-semibold">工程笔记</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <h1 className="text-[28px] sm:text-[36px] font-bold tracking-tight leading-[1.25] text-[#0F172A]">
                压胶工程笔记与排障参考
              </h1>
              <p className="text-[15.5px] leading-[1.7] text-[#475569]">
                聚焦热风与平板压胶六变量协同、产线起泡脱胶排查及耐静水压与水洗剥离判读，附可直接对照的工艺参数表。
              </p>
            </div>

            <Link
              href="/website?type=生产问题#contact"
              className="shrink-0 inline-flex items-center justify-center min-h-[44px] rounded-md bg-[#087F7D] hover:bg-[#066765] px-5 py-2.5 text-[14.5px] font-semibold text-white transition-colors"
            >
              提交工艺异常或测样需求 →
            </Link>
          </div>
        </div>
      </section>

      <main className="flex-1 py-10 sm:py-14">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="grid gap-6 md:grid-cols-3">
            {combinedGuides.map((item) => (
              <Link
                key={item.slug}
                href={item.href}
                className="group flex flex-col justify-between rounded-xl border border-[#DCE5EB] hover:border-[#00A6A6] bg-white shadow-xs hover:shadow-md p-6 transition-all gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2.5 py-0.5 text-[12px] font-semibold text-[#087F7D]">
                      {item.tag}
                    </span>
                    <span className="font-mono text-[12px] font-medium text-[#64748B]">
                      {item.sourceLabel}
                    </span>
                  </div>
                  <h2 className="text-[18.5px] font-semibold text-[#0F172A] group-hover:text-[#087F7D] transition-colors leading-[1.4]">
                    {item.title}
                  </h2>
                  <p className="text-[14.5px] leading-[1.75] tracking-[0.015em] text-[#475569]">
                    {item.summary}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-[#EEF4F7] text-[14px] font-semibold text-[#087F7D] flex items-center justify-between">
                  <span>阅读全文与工艺参数表</span>
                  <span className="transition-transform group-hover:translate-x-1">→</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </main>

      <WebsiteFooter companyName={OUR_COMPANY} contactConfig={contactConfig} />
    </div>
  );
}
