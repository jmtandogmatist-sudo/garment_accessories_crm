import Link from "next/link";
import { createInquiry } from "@/actions/inquiries";
import { OUR_COMPANY, getPublicContactConfig } from "@/lib/company";
import {
  catalogPath,
  findPublicProduct,
  knowledgeIndexPath,
  knowledgePath,
  listMergedKnowledgeCards,
} from "@/lib/publicCatalog";
import { WebsiteHeader } from "@/components/website/WebsiteHeader";
import { WebsiteFooter } from "@/components/website/WebsiteFooter";
import { HeroMediaStage } from "@/components/website/HeroMediaStage";
import { ApplicationSelector } from "@/components/website/ApplicationSelector";
import { SeamWipeCompare } from "@/components/website/SeamWipeCompare";
import { LabVideoReels } from "@/components/website/LabVideoReels";
import { SampleContactCard } from "@/components/website/SampleContactCard";
import { InquiryForm } from "@/components/website/InquiryForm";
import { LAB_ARCHIVE_SAMPLE, SUPPLY_CAPABILITIES } from "@/components/website/data";

export default async function WebsitePage({
  searchParams,
}: {
  searchParams: Promise<{
    sent?: string;
    error?: string;
    product?: string;
    reference?: string;
    type?: string;
    fabric?: string;
    useCase?: string;
    existingModel?: string;
    requirements?: string;
  }>;
}) {
  const {
    sent,
    error,
    product,
    reference,
    type,
    fabric,
    useCase,
    existingModel,
    requirements,
  } = await searchParams;

  const contactConfig = getPublicContactConfig();

  let inquiryProduct: Awaited<ReturnType<typeof findPublicProduct>> = null;
  try {
    inquiryProduct = product ? await findPublicProduct(product) : null;
  } catch {
    inquiryProduct = null;
  }

  // 官网仅消费经过审核的公开发布副本（PublishedContent，60s 缓存 + 发布即时失效）并与常青工程笔记合并补全
  const mergedKnowledge = await listMergedKnowledgeCards();
  const knowledgeCards = mergedKnowledge.slice(0, 3).map((item) => ({
    slug: item.slug,
    tag: item.tag,
    title: item.title,
    summary: item.summary,
    href: knowledgePath(item.slug),
  }));

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#0F172A]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-[#12304A] focus:font-bold focus:shadow-lg"
      >
        跳到主要内容
      </a>

      <WebsiteHeader />

      <main id="main" className="flex-1">
        {/* 第一幕：首屏价值主张 + 全亮压胶动态舞台 + 4 列能力标尺 */}
        <section id="top" className="bg-white border-b border-[#DCE5EB]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-18">
            <div className="grid gap-10 lg:grid-cols-[0.92fr_1.08fr] items-center">
              <div className="space-y-6 max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#E6F6F6] border border-[#00A6A6]/30 px-3.5 py-1 text-[12.5px] font-semibold text-[#087F7D]">
                  <span className="h-2 w-2 rounded-full bg-[#00A6A6]" aria-hidden="true" />
                  服装热熔粘接与防水压胶实测中心
                </div>

                <h1 className="text-[32px] sm:text-[42px] lg:text-[46px] font-bold tracking-tight leading-[1.18] text-[#0F172A]">
                  <span className="block">看得到的贴合，</span>
                  <span className="text-[#087F7D] block">经得住水压测试。</span>
                </h1>

                <p className="text-[16px] sm:text-[17px] leading-[1.7] text-[#334155]">
                  直接对照压胶卷材、贴合细节与成衣成品效果选型。寄来 A4 样布，48 小时内出具实测温压参数卡。
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <a
                    href="#contact"
                    className="inline-flex items-center justify-center min-h-[46px] rounded-md bg-[#087F7D] hover:bg-[#066765] px-6 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors"
                  >
                    寄 A4 样布申请实测 →
                  </a>
                  <Link
                    href={catalogPath}
                    className="inline-flex items-center justify-center min-h-[46px] rounded-md border border-[#12304A] bg-white hover:bg-[#12304A] hover:text-white px-5 py-2.5 text-[15px] font-semibold text-[#12304A] transition-colors"
                  >
                    看 7 大胶膜规格表
                  </Link>
                </div>
              </div>

              <HeroMediaStage />
            </div>
          </div>
        </section>

        <section
          aria-label="衣凡达工程与供应能力"
          className="bg-[#F7F9FB] border-b border-[#DCE5EB]"
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DCE5EB]">
              {SUPPLY_CAPABILITIES.map((cap, idx) => (
                <div
                  key={cap.label}
                  className={`py-5 sm:px-6 ${idx === 0 ? "sm:pl-0" : ""} ${idx === SUPPLY_CAPABILITIES.length - 1 ? "sm:pr-0" : ""}`}
                >
                  <div
                    className={`font-mono text-[20px] sm:text-[22px] font-bold tabular-nums ${
                      idx === 1 ? "text-[#087F7D]" : "text-[#12304A]"
                    }`}
                  >
                    {cap.value}
                  </div>
                  <div className="mt-1 text-[13.5px] text-[#475569] leading-[1.5]">
                    {cap.note}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 第二幕：二合一成衣部位与面料工况交互选型舞台 */}
        <section id="applications" className="py-14 sm:py-18 bg-white border-b border-[#DCE5EB] scroll-mt-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-7">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#087F7D]">
                  SCENARIO & MATERIAL MATCHING · 二合一选型舞台
                </div>
                <h2 className="mt-1 text-[26px] sm:text-[32px] font-bold leading-[1.3] tracking-tight text-[#0F172A]">
                  按成衣部位与面料工况，直接看贴合效果选材料
                </h2>
                <p className="mt-1.5 text-[15px] leading-[1.7] text-[#475569]">
                  点选上方成衣部位，右侧同步联动候选胶系、适配机台与「卷材 → 细节 → 成品」三态实拍。
                </p>
              </div>
              <Link
                href={catalogPath}
                className="inline-flex items-center justify-center min-h-[40px] rounded-md border border-[#12304A] bg-white px-4 py-2 text-[14px] font-semibold text-[#12304A] hover:bg-[#12304A] hover:text-white transition-colors shrink-0"
              >
                查看全部 7 大胶膜规格表 →
              </Link>
            </div>

            <ApplicationSelector />
          </div>
        </section>

        {/* 第三幕：先验样定参数对比滑块 + 白底 EX-2026-084 档案卡 + 实验室实景切片 */}
        <section id="lab" className="py-14 sm:py-18 bg-[#F7F9FB] scroll-mt-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-1.5 max-w-xl">
                <h2 className="text-[26px] sm:text-[32px] font-bold leading-[1.3] tracking-tight text-[#0F172A]">
                  先验样、定参数、再上产线
                </h2>
                <p className="text-[15px] leading-[1.7] text-[#475569]">
                  每批来料样布都留存真实实测数据与工艺记录，产线直接照表开机，不靠口头经验猜温度。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-[#334155]">
                <span className="rounded-md border border-[#DCE5EB] bg-white px-2.5 py-1.5">
                  <b className="font-mono text-[#087F7D] mr-1">01</b>收样建档
                </span>
                <span className="text-[#94A3B8]">→</span>
                <span className="rounded-md border border-[#DCE5EB] bg-white px-2.5 py-1.5">
                  <b className="font-mono text-[#087F7D] mr-1">02</b>试压标定
                </span>
                <span className="text-[#94A3B8]">→</span>
                <span className="rounded-md border border-[#DCE5EB] bg-white px-2.5 py-1.5">
                  <b className="font-mono text-[#087F7D] mr-1">03</b>水压 / 水洗验证
                </span>
                <span className="text-[#94A3B8]">→</span>
                <span className="rounded-md bg-[#12304A] text-white px-2.5 py-1.5">
                  <b className="font-mono text-[#65D3CF] mr-1">04</b>照确认样交付大货
                </span>
              </div>
            </div>

            <div className="grid gap-8 lg:grid-cols-[1.02fr_1.08fr] items-start">
              <div className="rounded-xl border border-[#CBD7E0] bg-white p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[17px] font-bold text-[#0F172A]">
                    一目了然：盲配起泡 vs 实测定型
                  </h3>
                  <span className="font-mono text-[12px] font-medium text-[#087F7D]">
                    左右拖动对比
                  </span>
                </div>
                <SeamWipeCompare />
                <p className="text-[14px] leading-[1.65] text-[#475569]">
                  同一款面料与胶膜，温压失配会导致溢胶或空鼓；先由实验室锁定参数窗后，边缘平整且耐水洗不翘边。
                </p>
              </div>

              <div className="rounded-xl border border-[#CBD7E0] border-t-[3px] border-t-[#12304A] bg-white p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#EEF4F7]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono rounded bg-[#12304A] px-2.5 py-1 text-[12.5px] font-semibold text-white">
                      {LAB_ARCHIVE_SAMPLE.archiveNo}
                    </span>
                    <h3 className="text-[17.5px] font-bold text-[#0F172A]">
                      {LAB_ARCHIVE_SAMPLE.title}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[12px] font-semibold text-[#047857]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                    {LAB_ARCHIVE_SAMPLE.statusLabel}
                  </span>
                </div>

                <dl className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[#DCE5EB] bg-[#F8FAFC] p-3.5">
                    <dt className="text-[12px] font-medium text-[#526472]">来料面料与部位</dt>
                    <dd className="mt-1 text-[14px] font-semibold text-[#0F172A] leading-[1.45]">
                      {LAB_ARCHIVE_SAMPLE.fabricTitle}
                    </dd>
                    <p className="mt-1 text-[13px] text-[#475569]">{LAB_ARCHIVE_SAMPLE.fabricMeta}</p>
                  </div>
                  <div className="rounded-lg border border-[#DCE5EB] bg-[#F8FAFC] p-3.5">
                    <dt className="text-[12px] font-medium text-[#526472]">匹配材料与设备</dt>
                    <dd className="mt-1 text-[14px] font-semibold text-[#0F172A] leading-[1.45]">
                      {LAB_ARCHIVE_SAMPLE.tapeTitle}
                    </dd>
                    <p className="mt-1 font-mono text-[12.5px] font-medium text-[#087F7D]">
                      {LAB_ARCHIVE_SAMPLE.tapeMeta}
                    </p>
                  </div>
                </dl>

                <div className="grid grid-cols-3 gap-3">
                  {LAB_ARCHIVE_SAMPLE.processMetrics.map((metric) => (
                    <div
                      key={metric.label}
                      className={`rounded-lg border p-3.5 ${
                        metric.tone === "thermal"
                          ? "border-[#FBD3C5] bg-[#FFF8F5]"
                          : "border-[#DCE5EB] bg-[#F8FAFC]"
                      }`}
                    >
                      <div
                        className={`text-[12px] font-medium ${
                          metric.tone === "thermal" ? "text-[#9A3412]" : "text-[#526472]"
                        }`}
                      >
                        {metric.label}
                      </div>
                      <div
                        className={`mt-1 font-mono text-[19px] sm:text-[21px] font-bold tabular-nums ${
                          metric.tone === "thermal" ? "text-[#C2410C]" : "text-[#12304A]"
                        }`}
                      >
                        {metric.value}
                      </div>
                      <div className="mt-0.5 font-mono text-[12px] text-[#526472]">
                        {metric.window}
                      </div>
                    </div>
                  ))}
                </div>

                <ul className="rounded-lg border border-[#DCE5EB] bg-[#F8FAFC] divide-y divide-[#E2E8F0]">
                  {LAB_ARCHIVE_SAMPLE.testResults.map((item) => (
                    <li
                      key={item.standard}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-[14px] font-semibold text-[#0F172A]">
                          {item.standard}
                          <span className="ml-2 font-mono text-[12px] font-normal text-[#526472]">
                            ({item.target})
                          </span>
                        </div>
                        <div className="text-[13px] text-[#475569]">{item.verdict}</div>
                      </div>
                      <span className="font-mono text-[15px] font-bold text-[#047857] tabular-nums shrink-0">
                        {item.measured}
                      </span>
                    </li>
                  ))}
                </ul>

                <p className="text-[13px] leading-[1.65] text-[#526472]">
                  {LAB_ARCHIVE_SAMPLE.footnote}
                </p>
              </div>
            </div>

            <LabVideoReels />
          </div>
        </section>

        {/* 第四幕上：工程笔记精华入口 */}
        <section id="knowledge" className="py-14 sm:py-18 bg-white border-y border-[#DCE5EB] scroll-mt-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-7">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-[26px] sm:text-[30px] font-bold leading-[1.3] tracking-tight text-[#0F172A]">
                  工程笔记与异常排查指南
                </h2>
                <p className="mt-1 text-[15px] leading-[1.7] text-[#475569]">
                  把产线高频不良排查写成可直接查表的调机参考。
                </p>
              </div>
              <Link
                href={knowledgeIndexPath}
                className="inline-flex items-center justify-center min-h-[40px] rounded-md border border-[#12304A] bg-white px-4 py-2 text-[14px] font-semibold text-[#12304A] hover:bg-[#12304A] hover:text-white transition-colors shrink-0"
              >
                浏览全部工程笔记 →
              </Link>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {knowledgeCards.map((item) => (
                <Link
                  key={item.slug}
                  href={item.href}
                  className="group flex flex-col justify-between rounded-xl border border-[#DCE5EB] hover:border-[#00A6A6] bg-[#F8FAFC] hover:bg-white shadow-xs hover:shadow-md p-6 transition-all gap-4"
                >
                  <div className="space-y-2.5">
                    <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2.5 py-0.5 text-[12px] font-semibold text-[#087F7D]">
                      {item.tag}
                    </span>
                    <h3 className="text-[17.5px] font-bold text-[#0F172A] group-hover:text-[#087F7D] transition-colors leading-[1.4]">
                      {item.title}
                    </h3>
                    <p className="text-[14px] leading-[1.7] text-[#475569]">
                      {item.summary}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[#E2E8F0] text-[13.5px] font-semibold text-[#087F7D] flex items-center justify-between">
                    <span>阅读全文与参数表</span>
                    <span className="transition-transform group-hover:translate-x-1">→</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 第四幕下：A4 寄样名片 + 极简两步对接表单 */}
        <section id="contact" className="py-14 sm:py-18 bg-[#EEF4F7] scroll-mt-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 grid gap-10 lg:grid-cols-[0.92fr_1.28fr] items-start">
            <div className="space-y-5 lg:sticky lg:top-24">
              <div className="space-y-2">
                <h2 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#0F172A] leading-[1.25]">
                  寄一块 A4 样布，48 小时回传工艺参数卡
                </h2>
                <p className="text-[15px] leading-[1.7] text-[#334155]">
                  在线登记建档或直接联系技术顾问；我们按照来料面料成分、涂层与水压要求锁定候选用料并回寄试压样。
                </p>
              </div>

              <SampleContactCard config={contactConfig} variant="light" />

              <ol className="space-y-2.5">
                <li className="flex items-start gap-3 rounded-xl border border-[#DCE5EB] bg-white px-4 py-3">
                  <span className="font-mono flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#12304A] text-[12px] font-bold text-white mt-0.5">
                    01
                  </span>
                  <div className="text-[13.5px] text-[#334155] leading-[1.6]">
                    <strong className="text-[#0F172A]">在线提交建档</strong>：生成专属编号并分配跟单与工艺技术对接。
                  </div>
                </li>
                <li className="flex items-start gap-3 rounded-xl border border-[#DCE5EB] bg-white px-4 py-3">
                  <span className="font-mono flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#087F7D] text-[12px] font-bold text-white mt-0.5">
                    02
                  </span>
                  <div className="text-[13.5px] text-[#334155] leading-[1.6]">
                    <strong className="text-[#0F172A]">来料试压出卡</strong>：回传热风温度、车速、表压及水洗水压结果。
                  </div>
                </li>
              </ol>
            </div>

            <InquiryForm
              action={createInquiry}
              product={inquiryProduct}
              initialType={type}
              initialFabric={fabric}
              initialUseCase={useCase}
              initialExistingModel={existingModel}
              initialRequirements={requirements}
              sent={sent}
              error={error}
              reference={reference}
              returnTo="/website"
            />
          </div>
        </section>
      </main>

      <WebsiteFooter companyName={OUR_COMPANY} showCtaStrip={false} contactConfig={contactConfig} />
    </div>
  );
}
