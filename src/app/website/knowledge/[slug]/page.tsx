import Link from "next/link";
import { OUR_COMPANY, getPublicContactConfig } from "@/lib/company";
import {
  findPublicKnowledge,
  knowledgeIndexPath,
  knowledgePath,
  listMergedKnowledgeCards,
} from "@/lib/publicCatalog";
import { WebsiteHeader } from "@/components/website/WebsiteHeader";
import { WebsiteFooter } from "@/components/website/WebsiteFooter";
import styles from "../../website.module.css";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  try {
    const article = await findPublicKnowledge(slug);
    if (article) {
      return { title: { absolute: `${article.title}｜工程笔记｜衣凡达 YIFANDA` } };
    }
  } catch {
    // 静态降级标题
  }
  return { title: { absolute: "工程笔记与排障参考｜衣凡达 YIFANDA" } };
}

export default async function KnowledgeArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const contactConfig = getPublicContactConfig();
  const [article, allKnowledge] = await Promise.all([
    findPublicKnowledge(slug),
    listMergedKnowledgeCards(),
  ]);
  const otherArticles = allKnowledge.filter((item) => item.slug !== slug);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#0F172A]">
      <WebsiteHeader />

      <main className="flex-1 py-10 sm:py-14">
        <div className="mx-auto max-w-[1140px] px-4 sm:px-6 lg:px-8">
          <nav
            aria-label="面包屑导航"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 text-[13.5px] text-[#526472]"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/website" className="hover:text-[#12304A] font-medium">
                官网首页
              </Link>
              <span aria-hidden="true">/</span>
              <Link href={knowledgeIndexPath} className="hover:text-[#12304A] font-medium">
                工程笔记
              </Link>
              {article && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="text-[#0F172A] font-semibold">{article.tag}</span>
                </>
              )}
            </div>

            <Link
              href={knowledgeIndexPath}
              className="text-[13.5px] font-semibold text-[#12304A] hover:text-[#087F7D]"
            >
              ← 返回全部工程笔记
            </Link>
          </nav>

          {article ? (
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_310px] items-start">
              <article className="bg-white rounded-xl border border-[#DCE5EB] shadow-sm overflow-hidden">
                <header className="border-b border-[#DCE5EB] bg-[#EEF4F7]/55 px-6 py-7 sm:px-10 sm:py-9">
                  <div className="max-w-[72ch]">
                    <div className="flex flex-wrap items-center gap-2.5 mb-3.5">
                      <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2.5 py-0.5 text-[12.5px] font-semibold text-[#087F7D]">
                        {article.tag}
                      </span>
                      <span className="font-mono text-[12px] font-medium text-[#526472]">
                        {article.sourceLabel}
                      </span>
                    </div>
                    <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight text-[#0F172A] leading-[1.3]">
                      {article.title}
                    </h1>
                    <p className="mt-4 text-[15.5px] sm:text-[16px] leading-[1.8] tracking-[0.015em] text-[#334155]">
                      {article.summary}
                    </p>
                  </div>
                </header>

                <div className="px-6 py-8 sm:px-10 sm:py-10">
                  <div className={styles.articleProse}>
                    {article.sections && article.sections.length > 0 ? (
                      <>
                        {article.body && (
                          <div className={`${styles.calloutInfo} mb-8`}>
                            <div className="font-mono text-[12px] font-semibold uppercase tracking-[0.12em] text-[#087F7D] mb-1.5">
                              CORE ENGINEERING TAKEAWAY · 核心结论
                            </div>
                            <p className="text-[15.5px] font-medium leading-[1.75] text-[#12304A]">
                              {article.body}
                            </p>
                          </div>
                        )}

                        <div className="space-y-10">
                          {article.sections.map((section, idx) => {
                            const paragraphs =
                              section.paragraphs && section.paragraphs.length > 0
                                ? section.paragraphs
                                : section.body
                                  ? [section.body]
                                  : [];
                            return (
                              <section key={`${section.heading}-${idx}`}>
                                <h2>
                                  <span className="font-mono text-[13px] font-semibold text-[#087F7D] mr-2.5 align-middle">
                                    {String(idx + 1).padStart(2, "0")}
                                  </span>
                                  <span>{section.heading}</span>
                                </h2>

                                {paragraphs.map((para, pIdx) => (
                                  <p key={pIdx} className="text-[#334155]">
                                    {para}
                                  </p>
                                ))}

                                {section.bullets && section.bullets.length > 0 && (
                                  <ul className="mt-5 space-y-3 list-none! pl-0!">
                                    {section.bullets.map((bullet) => (
                                      <li
                                        key={bullet}
                                        className="flex items-start gap-3 rounded-lg border border-[#DCE5EB] bg-[#F8FAFC] px-4 py-3.5 text-[15px] leading-[1.75] text-[#0F172A]"
                                      >
                                        <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-[#00A6A6]" />
                                        <span>{bullet}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}

                                {section.table && (
                                  <div className="mt-6 rounded-xl border border-[#DCE5EB] bg-white overflow-hidden">
                                    <div className="px-4 py-3 border-b border-[#DCE5EB] bg-[#EEF4F7]/70 flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[14px] font-semibold text-[#0F172A]">
                                        {section.table.title}
                                      </span>
                                      <span className="font-mono text-[12px] font-medium uppercase tracking-wider text-[#526472]">
                                        PROCESS SPEC TABLE
                                      </span>
                                    </div>
                                    <div className="overflow-x-auto">
                                      <table className="w-full table-fixed border-collapse text-left text-[14px]">
                                        <thead>
                                          <tr className="border-b border-[#DCE5EB] bg-[#F8FAFC]">
                                            {section.table.headers.map((header) => (
                                              <th
                                                key={header}
                                                className="px-4 py-3 text-[12.5px] font-semibold text-[#475569] align-bottom leading-[1.45]"
                                              >
                                                {header}
                                              </th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#EEF4F7]">
                                          {section.table.rows.map((row, rIdx) => (
                                            <tr key={`${row[0] ?? rIdx}-${rIdx}`} className="hover:bg-[#F8FAFC]/80">
                                              {row.map((cell, cellIdx) => (
                                                <td
                                                  key={`${rIdx}-${cellIdx}`}
                                                  className={`px-4 py-3 align-top leading-[1.6] break-words ${
                                                    cellIdx === 0
                                                      ? "font-semibold text-[#0F172A]"
                                                      : cellIdx === 1 || cellIdx === 2
                                                        ? "font-mono text-[13px] font-medium text-[#12304A] tabular-nums"
                                                        : "text-[#334155]"
                                                  }`}
                                                >
                                                  {cell}
                                                </td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                )}

                                {section.callout && (
                                  <aside
                                    className={`mt-6 ${
                                      section.callout.tone === "warn"
                                        ? styles.calloutWarn
                                        : styles.calloutInfo
                                    }`}
                                  >
                                    <div className="text-[14px] font-semibold mb-1.5">
                                      {section.callout.title}
                                    </div>
                                    <p className="text-[14.5px] leading-[1.75]">
                                      {section.callout.text}
                                    </p>
                                  </aside>
                                )}
                              </section>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-5">
                        <div className={`${styles.calloutInfo} mb-6`}>
                          <div className="font-mono text-[12px] font-semibold uppercase tracking-[0.12em] text-[#087F7D] mb-1">
                            TECHNICAL REFERENCE · 工艺工程参考
                          </div>
                          <p className="text-[15px] font-medium leading-[1.75] text-[#12304A]">
                            本文档整理自衣凡达公开发布资料库，供面料选型与产线工艺参数对照参考。
                          </p>
                        </div>

                        {article.body
                          .split(/\n+/)
                          .map((para) => para.trim())
                          .filter(Boolean)
                          .map((para, idx) => (
                            <p key={idx} className="text-[#1E293B]">
                              {para}
                            </p>
                          ))}
                      </div>
                    )}
                  </div>
                </div>

                <footer className="border-t border-[#DCE5EB] bg-[#F7F9FB] px-6 py-5 sm:px-10 flex flex-wrap items-center justify-between gap-3">
                  <Link
                    href={knowledgeIndexPath}
                    className="text-[14px] font-semibold text-[#12304A] hover:text-[#087F7D]"
                  >
                    ← 返回全部工程笔记
                  </Link>
                  <Link
                    href={`/website?type=${encodeURIComponent("面料测试")}&useCase=${encodeURIComponent(article.title)}#contact`}
                    className="inline-flex items-center justify-center min-h-[42px] rounded-md bg-[#087F7D] hover:bg-[#066765] px-4 py-2 text-[14px] font-semibold text-white transition-colors"
                  >
                    带着面料或异常情况咨询 →
                  </Link>
                </footer>
              </article>

              <aside className="space-y-5 lg:sticky lg:top-24">
                <div className="rounded-xl border border-[#CBD7E0] border-t-[3px] border-t-[#12304A] bg-white p-6 space-y-3.5 shadow-xs">
                  <span className="inline-block rounded bg-[#E6F6F6] px-2.5 py-0.5 text-[12px] font-semibold text-[#087F7D]">
                    实验排查与复测
                  </span>
                  <h2 className="text-[18px] font-bold text-[#0F172A] leading-[1.4]">
                    带着具体面料直接验算
                  </h2>
                  <p className="text-[14.5px] leading-[1.7] text-[#475569]">
                    如产线出现起泡、溢胶或水洗脱边，可直接带着异常表现与当前温/速/压信息提交建档。
                  </p>
                  <Link
                    href={`/website?type=${encodeURIComponent("生产问题")}&useCase=${encodeURIComponent(article.title)}#contact`}
                    className="inline-flex items-center justify-center w-full min-h-[44px] text-center rounded-md bg-[#12304A] hover:bg-[#0B1E30] px-4 py-2.5 text-[14.5px] font-semibold text-white transition-colors"
                  >
                    发起异常排查 / 测样 →
                  </Link>
                </div>

                <div className="rounded-xl border border-[#DCE5EB] bg-white p-5 sm:p-6 space-y-4">
                  <h3 className="text-[13px] font-mono uppercase tracking-[0.12em] text-[#526472] font-semibold">
                    更多工艺笔记
                  </h3>
                  <ul className="space-y-3.5">
                    {otherArticles.map((item) => (
                      <li
                        key={item.slug}
                        className="border-t first:border-t-0 border-[#EEF4F7] pt-3.5 first:pt-0"
                      >
                        <Link href={knowledgePath(item.slug)} className="group block space-y-1">
                          <span className="text-[12px] font-semibold text-[#087F7D]">
                            {item.tag}
                          </span>
                          <div className="text-[14.5px] font-semibold text-[#0F172A] group-hover:text-[#087F7D] leading-[1.45]">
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
              <h1 className="text-[22px] font-bold text-[#0F172A]">该工程笔记暂不可访问</h1>
              <p className="text-[14.5px] text-[#526472]">
                内容可能已下架更新。您可以浏览其他已发布的工程笔记或直接提交具体面料需求。
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href={knowledgeIndexPath}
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

      <WebsiteFooter companyName={OUR_COMPANY} contactConfig={contactConfig} />
    </div>
  );
}
