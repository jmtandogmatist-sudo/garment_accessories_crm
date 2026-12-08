import Link from "next/link";
import { OUR_COMPANY } from "@/lib/company";
import {
  EVERGREEN_KNOWLEDGE,
  findPublicKnowledge,
  knowledgePath,
} from "@/lib/publicCatalog";
import { WebsiteHeader } from "@/components/website/WebsiteHeader";
import { WebsiteFooter } from "@/components/website/WebsiteFooter";

export const metadata = {
  title: { absolute: "工程笔记与脱敏案例｜衣凡达 YIFANDA" },
};

export default async function KnowledgeArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await findPublicKnowledge(slug);
  const otherArticles = EVERGREEN_KNOWLEDGE.filter((item) => item.slug !== slug);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#0F172A]">
      <WebsiteHeader />

      <main className="flex-1 py-10 sm:py-14">
        <div className="mx-auto max-w-[1000px] px-4 sm:px-6 lg:px-8">
          <nav aria-label="面包屑导航" className="mb-6 flex flex-wrap items-center gap-2 text-[13px] text-[#526472]">
            <Link href="/website" className="hover:text-[#12304A] font-medium">
              官网首页
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/website#knowledge" className="hover:text-[#12304A] font-medium">
              工程笔记
            </Link>
            {article && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[#0F172A] font-semibold">{article.tag}</span>
              </>
            )}
          </nav>

          {article ? (
            <div className="grid gap-8 lg:grid-cols-[1fr_290px] items-start">
              <article className="bg-white rounded-xl border border-[#DCE5EB] shadow-sm overflow-hidden">
                <div className="border-b border-[#DCE5EB] bg-[#EEF4F7]/50 px-6 py-7 sm:px-9 sm:py-8">
                  <div className="flex flex-wrap items-center gap-2.5 mb-3">
                    <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2.5 py-0.5 text-[12px] font-semibold text-[#087F7D]">
                      {article.tag}
                    </span>
                    <span className="font-mono text-[11.5px] text-[#526472]">
                      {article.sourceLabel}
                    </span>
                  </div>
                  <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#0F172A] leading-snug">
                    {article.title}
                  </h1>
                  <p className="mt-3 text-[15.5px] leading-relaxed text-[#334155]">
                    {article.summary}
                  </p>
                </div>

                <div className="px-6 py-7 sm:px-9 sm:py-8 space-y-7 text-[15px] leading-[1.78] text-[#1E293B]">
                  {article.sections && article.sections.length > 0 ? (
                    <>
                      <p className="rounded-lg border-l-[3px] border-l-[#00A6A6] bg-[#F7F9FB] px-4 py-3.5 text-[14.5px] font-medium text-[#12304A]">
                        {article.body}
                      </p>
                      {article.sections.map((section) => (
                        <section key={section.heading} className="space-y-3">
                          <h2 className="text-[19px] font-bold text-[#0F172A] pt-1">
                            {section.heading}
                          </h2>
                          <p className="text-[#334155]">{section.body}</p>
                          {section.bullets && section.bullets.length > 0 && (
                            <ul className="space-y-2.5 pt-1">
                              {section.bullets.map((bullet) => (
                                <li
                                  key={bullet}
                                  className="flex items-start gap-2.5 rounded-lg border border-[#DCE5EB] bg-[#F7F9FB]/75 px-4 py-3 text-[14px] text-[#0F172A]"
                                >
                                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#00A6A6]" />
                                  <span>{bullet}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </section>
                      ))}
                    </>
                  ) : (
                    <div className="space-y-4">
                      {article.body
                        .split(/\n+/)
                        .map((para) => para.trim())
                        .filter(Boolean)
                        .map((para, idx) => (
                          <p key={idx} className="text-[#334155]">
                            {para}
                          </p>
                        ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-[#DCE5EB] bg-[#F7F9FB] px-6 py-5 sm:px-9 flex flex-wrap items-center justify-between gap-3">
                  <Link
                    href="/website#knowledge"
                    className="text-[14px] font-semibold text-[#12304A] hover:text-[#087F7D]"
                  >
                    ← 返回官网工程笔记
                  </Link>
                  <Link
                    href="/website?type=面料测试#contact"
                    className="inline-flex items-center justify-center rounded-md bg-[#087F7D] hover:bg-[#066765] px-4 py-2 text-[13.5px] font-semibold text-white transition-colors"
                  >
                    提交面料或不良情况咨询 →
                  </Link>
                </div>
              </article>

              <aside className="space-y-5">
                <div className="rounded-xl border border-[#12304A]/15 bg-[#0B1E30] text-white p-5 space-y-3">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#65D3CF]">
                    LAB VALIDATION
                  </span>
                  <h2 className="text-[17px] font-bold">带着具体面料直接验算</h2>
                  <p className="text-[13.5px] leading-relaxed text-[#CBD7E0]">
                    如产线出现起泡、溢胶或水洗脱边，可直接带着异常表现与当前温/速/压信息提交建档。
                  </p>
                  <Link
                    href="/website?type=生产问题#contact"
                    className="block w-full text-center rounded-md bg-[#00A6A6] hover:bg-[#19B8B8] px-4 py-2.5 text-[13.5px] font-bold text-[#071726] transition-colors"
                  >
                    发起异常排查 / 测样
                  </Link>
                </div>

                <div className="rounded-xl border border-[#DCE5EB] bg-white p-5 space-y-3">
                  <h3 className="text-[13px] font-mono uppercase tracking-[0.12em] text-[#526472] font-semibold">
                    更多工艺笔记
                  </h3>
                  <ul className="space-y-3">
                    {otherArticles.map((item) => (
                      <li key={item.slug} className="border-t first:border-t-0 border-[#EEF4F7] pt-3 first:pt-0">
                        <Link
                          href={knowledgePath(item.slug)}
                          className="group block space-y-1"
                        >
                          <span className="text-[11.5px] font-semibold text-[#087F7D]">
                            {item.tag}
                          </span>
                          <div className="text-[14px] font-bold text-[#0F172A] group-hover:text-[#087F7D] leading-snug">
                            {item.title}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-[#DCE5EB] p-8 sm:p-12 text-center space-y-4">
              <h1 className="text-[22px] font-bold text-[#0F172A]">该工程笔记或案例暂不可访问</h1>
              <p className="text-[14.5px] text-[#526472]">
                内容可能已下架更新。您可以浏览其他已发布的工程笔记或直接提交具体面料需求。
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/website#knowledge"
                  className="rounded-md border border-[#CBD7E0] px-4 py-2 text-[14px] font-semibold text-[#12304A]"
                >
                  返回工程笔记列表
                </Link>
                <Link
                  href="/website#contact"
                  className="rounded-md bg-[#087F7D] px-4 py-2 text-[14px] font-semibold text-white"
                >
                  提交验证需求 →
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>

      <WebsiteFooter companyName={OUR_COMPANY} />
    </div>
  );
}
