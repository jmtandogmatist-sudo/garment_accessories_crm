import Image from "next/image";
import Link from "next/link";
import { createInquiry } from "@/actions/inquiries";
import { OUR_COMPANY } from "@/lib/company";
import {
  EVERGREEN_KNOWLEDGE,
  catalogPath,
  findPublicProduct,
  knowledgePath,
  listPublicHighlights,
  productCategories,
  productPath,
} from "@/lib/publicCatalog";
import { WebsiteHeader } from "@/components/website/WebsiteHeader";
import { WebsiteFooter } from "@/components/website/WebsiteFooter";
import { BuyerShortcuts } from "@/components/website/BuyerShortcuts";
import { ApplicationSelector } from "@/components/website/ApplicationSelector";
import { InquiryForm } from "@/components/website/InquiryForm";
import {
  LAB_COMPARISON_ROWS,
  PROCESS_STEPS,
  SUPPLY_CAPABILITIES,
} from "@/components/website/data";

export default async function WebsitePage({
  searchParams,
}: {
  searchParams: Promise<{
    sent?: string;
    error?: string;
    product?: string;
    reference?: string;
    type?: string;
  }>;
}) {
  const { sent, error, product, reference, type } = await searchParams;

  let inquiryProduct: Awaited<ReturnType<typeof findPublicProduct>> = null;
  try {
    inquiryProduct = product ? await findPublicProduct(product) : null;
  } catch {
    inquiryProduct = null;
  }

  // 官网仅消费经过审核的公开发布副本（PublishedContent，60s 缓存 + 发布即时失效），永不查询 CRM 核心业务表
  let published: {
    id: number;
    slug: string;
    kind: string;
    title: string;
    tag: string | null;
    summary: string;
  }[] = [];
  try {
    published = await listPublicHighlights();
  } catch {
    published = [];
  }

  const pubKnowledgeAndCases = published.filter(
    (x) => x.kind === "case" || x.kind === "knowledge",
  );
  const knowledgeCards = pubKnowledgeAndCases.length
    ? pubKnowledgeAndCases.map((k) => ({
        slug: k.slug,
        tag: k.tag || (k.kind === "case" ? "脱敏案例" : "胶条知识"),
        title: k.title,
        summary: k.summary,
        href: knowledgePath(k.slug),
      }))
    : EVERGREEN_KNOWLEDGE.map((item) => ({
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
        {/* Hero 首屏：暗调工业实景 + 直达采购与技术选型入口 */}
        <section
          id="top"
          className="relative overflow-hidden bg-[#0B1E30] text-white"
        >
          <div className="absolute inset-0 pointer-events-none">
            <Image
              src="/brand/hero-seam-lab.webp"
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-center opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#081624] via-[#0B1E30]/90 to-[#0B1E30]/45" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#081624] via-transparent to-[#081624]/60" />
          </div>

          <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-12 pb-14 sm:pt-16 sm:pb-18 lg:pt-20 lg:pb-20 space-y-12">
            <div className="max-w-3xl space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#65D3CF]/35 bg-[#00A6A6]/15 px-3.5 py-1 text-[12px] font-mono tracking-wider text-[#8CE0DD]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00A6A6]" aria-hidden="true" />
                服装热熔粘接与防水压胶工程支持
              </div>

              <h1 className="text-[26px] sm:text-[40px] lg:text-[46px] font-bold tracking-tight leading-[1.2] text-white">
                <span className="block">让每一道拼缝与无痕贴合，</span>
                <span className="text-[#65D3CF] block whitespace-nowrap">都经得住实测。</span>
              </h1>

              <p className="text-[16px] sm:text-[17.5px] leading-relaxed text-[#DCE5EB] max-w-xl">
                衣凡达为户外功能服与成衣工厂提供防水压胶条、TPU 装饰膜与无痕热熔胶膜的材料匹配、来料试压记录与产线稳定交付。不推单一“万能型号”，先把面料涂层、温压条件与检测标准对齐。
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <a
                  href="#applications"
                  className="inline-flex items-center justify-center rounded-md bg-[#00A6A6] hover:bg-[#19B8B8] px-5 py-3 text-[14.5px] font-bold text-[#071726] shadow-sm transition-colors"
                >
                  按面料与部位选型 ↓
                </a>
                <Link
                  href={catalogPath}
                  className="inline-flex items-center justify-center rounded-md border border-white/25 bg-white/8 hover:bg-white/14 px-5 py-3 text-[14.5px] font-semibold text-white transition-colors"
                >
                  浏览公开产品体系
                </Link>
                <a
                  href="#contact"
                  className="inline-flex items-center px-2 py-2 text-[14px] font-medium text-[#8CE0DD] hover:text-white transition-colors"
                >
                  直接提交测试需求 →
                </a>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-[12px] font-mono uppercase tracking-[0.14em] text-[#9DB0C2]">
                <span>DIRECT BUYER ENTRY · 选择当前推进节点</span>
                <span className="hidden sm:inline text-[#65D3CF]">点击自动填入下方需求表单</span>
              </div>
              <BuyerShortcuts />
            </div>
          </div>
        </section>

        {/* 能力与交付标尺带 */}
        <section
          aria-label="衣凡达工程与供应能力"
          className="bg-[#081624] text-white border-y border-white/10"
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
              {SUPPLY_CAPABILITIES.map((cap) => (
                <div key={cap.label} className="py-5 sm:px-5 first:sm:pl-0 last:sm:pr-0 space-y-1">
                  <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#65D3CF]">
                    {cap.label}
                  </div>
                  <div className="text-[18px] font-bold text-white tracking-tight">
                    {cap.value}
                  </div>
                  <p className="text-[12.5px] leading-relaxed text-[#9DB0C2]">{cap.note}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 提前的交互式面料与结构选型向导 */}
        <section id="applications" className="py-14 sm:py-18 lg:py-20 bg-[#F7F9FB]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <span className="font-mono text-[12px] uppercase tracking-[0.16em] text-[#087F7D] font-semibold">
                  APPLICATION MATRIX · 按部位与工况初筛
                </span>
                <h2 className="text-[26px] sm:text-[32px] font-bold tracking-tight text-[#0F172A]">
                  先看成衣结构，再锁定候选胶系
                </h2>
              </div>
              <p className="text-[14.5px] leading-relaxed text-[#526472] max-w-md">
                同一种面布在硬壳接缝、弹性区与无痕门襟上的选胶逻辑完全不同。点击下方工况快速对齐候选方向。
              </p>
            </div>

            <ApplicationSelector />
          </div>
        </section>

        {/* 均衡 3 列产品矩阵：严格对应 3 大公开类别，消除 4 列缺角 */}
        <section id="products" className="py-14 sm:py-18 lg:py-20 bg-white border-y border-[#DCE5EB]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <span className="font-mono text-[12px] uppercase tracking-[0.16em] text-[#087F7D] font-semibold">
                  CORE MATERIAL SYSTEMS
                </span>
                <h2 className="text-[26px] sm:text-[32px] font-bold tracking-tight text-[#0F172A]">
                  三大核心产品体系与典型应用
                </h2>
              </div>
              <Link
                href={catalogPath}
                className="inline-flex items-center justify-center rounded-md border border-[#12304A] px-4 py-2 text-[14px] font-semibold text-[#12304A] hover:bg-[#12304A] hover:text-white transition-colors shrink-0"
              >
                浏览全部公开产品 →
              </Link>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {productCategories.map((item) => (
                <article
                  key={item.key}
                  className="group flex flex-col rounded-xl border border-[#DCE5EB] hover:border-[#00A6A6] bg-[#F7F9FB]/55 hover:bg-white shadow-sm hover:shadow-md overflow-hidden transition-all"
                >
                  <Link
                    href={productPath(item.featuredSlug)}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-[#EEF4F7] border-b border-[#DCE5EB] block"
                  >
                    <Image
                      src={`/brand/products/${item.featuredSlug}-product.webp`}
                      alt={`${item.name} 代表产品实景`}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </Link>

                  <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded bg-[#E6F6F6] px-2.5 py-0.5 text-[12px] font-semibold text-[#087F7D]">
                          {item.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#526472]">
                          {item.key}
                        </span>
                      </div>

                      <h3 className="text-[19px] font-bold text-[#0F172A] leading-snug">
                        {item.purpose}
                      </h3>

                      <p className="text-[14px] leading-relaxed text-[#526472]">
                        {item.summary}
                      </p>

                      <p className="font-mono text-[12px] text-[#12304A] bg-white rounded border border-[#DCE5EB] px-3 py-1.5">
                        {item.supplyFormat}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#DCE5EB] flex items-center justify-between gap-3">
                      <Link
                        href={productPath(item.featuredSlug)}
                        className="text-[14px] font-bold text-[#087F7D] hover:text-[#12304A] transition-colors"
                      >
                        看代表档案 →
                      </Link>
                      <Link
                        href={`${catalogPath}?category=${item.key}`}
                        className="text-[13px] font-medium text-[#526472] hover:text-[#0F172A]"
                      >
                        筛选{item.name}
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 实验验证与可追溯交付架构 */}
        <section id="lab" className="py-14 sm:py-18 lg:py-20 bg-[#0B1E30] text-white">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <span className="font-mono text-[12px] uppercase tracking-[0.16em] text-[#65D3CF] font-semibold">
                  LAB TO PRODUCTION · 先验证，再上产线
                </span>
                <h2 className="text-[26px] sm:text-[32px] font-bold tracking-tight">
                  把“好像能粘”变成可复现的工艺条件档案
                </h2>
              </div>
              <p className="text-[14.5px] leading-relaxed text-[#CBD7E0] max-w-md">
                每一步试样结果都与面料涂层、机台参数及订单批次相互对照，产线出现波动时可迅速回查源头差异。
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-5">
              {PROCESS_STEPS.map((step) => (
                <div
                  key={step.step}
                  className="rounded-xl border border-white/12 bg-white/[0.04] p-4 sm:p-5 space-y-2"
                >
                  <span className="font-mono text-[12px] font-bold text-[#65D3CF]">
                    STEP {step.step}
                  </span>
                  <h3 className="text-[15.5px] font-bold text-white">{step.title}</h3>
                  <p className="text-[13px] leading-relaxed text-[#CBD7E0]">{step.detail}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-8 lg:grid-cols-[1.05fr_1.2fr] items-stretch">
              <div className="rounded-xl border border-[#65D3CF]/30 bg-[#12304A]/70 p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
                    <span className="text-[14px] font-bold text-white">
                      实验室试压建档口径示例
                    </span>
                    <span className="font-mono text-[11px] uppercase tracking-wider rounded bg-[#00A6A6]/20 px-2 py-0.5 text-[#65D3CF]">
                      EX RECORD SPEC
                    </span>
                  </div>
                  <dl className="grid sm:grid-cols-2 gap-3 text-[13.5px]">
                    <div className="rounded-lg bg-[#081624]/60 border border-white/10 p-3.5">
                      <dt className="font-mono text-[11px] uppercase tracking-wider text-[#65D3CF]">
                        来料面料信息
                      </dt>
                      <dd className="mt-1 text-white font-medium">成分 · 涂层膜层 · 来料批次</dd>
                    </div>
                    <div className="rounded-lg bg-[#081624]/60 border border-white/10 p-3.5">
                      <dt className="font-mono text-[11px] uppercase tracking-wider text-[#65D3CF]">
                        候选胶条规格
                      </dt>
                      <dd className="mt-1 text-white font-medium">胶系型号 · 厚度 · 门幅宽</dd>
                    </div>
                    <div className="rounded-lg bg-[#081624]/60 border border-white/10 p-3.5">
                      <dt className="font-mono text-[11px] uppercase tracking-wider text-[#65D3CF]">
                        机台工艺窗口
                      </dt>
                      <dd className="mt-1 text-white font-medium">热风温度 · 车速/时间 · 压力</dd>
                    </div>
                    <div className="rounded-lg bg-[#081624]/60 border border-white/10 p-3.5">
                      <dt className="font-mono text-[11px] uppercase tracking-wider text-[#65D3CF]">
                        测试验证结论
                      </dt>
                      <dd className="mt-1 text-white font-medium">客户水洗/水压标准 · 判定</dd>
                    </div>
                  </dl>
                </div>
                <p className="text-[12.5px] text-[#9DB0C2]">
                  注：示例用于展示实验记录的数据完整性口径，具体温/速/压以客户大货面料实际试压记录为准。
                </p>
              </div>

              <div className="rounded-xl border border-white/15 bg-white/[0.04] overflow-hidden flex flex-col justify-between">
                <div className="px-6 py-4 border-b border-white/12 flex items-center justify-between gap-2">
                  <h3 className="text-[16px] font-bold text-white">
                    为什么严谨品牌拒绝“只问单价或只看口头参数”？
                  </h3>
                  <Link
                    href="/login"
                    className="font-mono text-[12px] text-[#65D3CF] hover:underline shrink-0"
                  >
                    业务工作台 →
                  </Link>
                </div>
                <div className="divide-y divide-white/10 flex-1">
                  {LAB_COMPARISON_ROWS.map((row) => (
                    <div key={row.dimension} className="p-5 grid sm:grid-cols-[110px_1fr] gap-3">
                      <div className="font-mono text-[12px] font-semibold text-[#65D3CF]">
                        {row.dimension}
                      </div>
                      <div className="space-y-1.5 text-[13.5px]">
                        <p className="text-[#9DB0C2]">
                          <span className="text-[#F26A3D] font-semibold">传统盲配：</span>
                          {row.traditional}
                        </p>
                        <p className="text-white">
                          <span className="text-[#65D3CF] font-semibold">衣凡达流程：</span>
                          {row.yifanda}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 可点击全文阅读的工程笔记与脱敏案例 */}
        <section id="knowledge" className="py-14 sm:py-18 lg:py-20 bg-[#F7F9FB]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <span className="font-mono text-[12px] uppercase tracking-[0.16em] text-[#087F7D] font-semibold">
                  ENGINEERING NOTES & CASES
                </span>
                <h2 className="text-[26px] sm:text-[32px] font-bold tracking-tight text-[#0F172A]">
                  胶条工程笔记与脱敏问题闭环
                </h2>
              </div>
              <p className="text-[14px] leading-relaxed text-[#526472] max-w-md">
                点击任意主题阅读实操分析。由真实实验及产线异常处理经严格脱敏与复核后公开。
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {knowledgeCards.map((item) => (
                <Link
                  key={item.slug}
                  href={item.href}
                  className="group flex flex-col justify-between rounded-xl border border-[#DCE5EB] hover:border-[#00A6A6] bg-white shadow-sm hover:shadow-md p-6 transition-all gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded bg-[#EEF4F7] px-2.5 py-0.5 text-[12px] font-semibold text-[#12304A]">
                        {item.tag}
                      </span>
                      <span className="font-mono text-[11px] text-[#7D93A8]">READ GUIDE</span>
                    </div>
                    <h3 className="text-[18px] font-bold text-[#0F172A] group-hover:text-[#087F7D] transition-colors leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-[13.5px] leading-relaxed text-[#526472]">
                      {item.summary}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[#EEF4F7] text-[13.5px] font-semibold text-[#087F7D] flex items-center justify-between">
                    <span>阅读工程要点</span>
                    <span className="transition-transform group-hover:translate-x-1">→</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 渐进式防丢输入验证/申样建档区 */}
        <section id="contact" className="py-14 sm:py-18 lg:py-20 bg-[#EEF4F7] border-t border-[#DCE5EB]">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 grid gap-10 lg:grid-cols-[1fr_1.35fr] items-start">
            <div className="space-y-6 lg:sticky lg:top-24">
              <div className="space-y-2.5">
                <span className="font-mono text-[12px] uppercase tracking-[0.16em] text-[#087F7D] font-semibold">
                  START VALIDATION & SAMPLING
                </span>
                <h2 className="text-[28px] sm:text-[34px] font-bold tracking-tight text-[#0F172A] leading-tight">
                  把面料要求与产线情况告诉我们。
                </h2>
                <p className="text-[15px] leading-relaxed text-[#334155]">
                  可以先提交核心联系信息与简单说明，系统将生成线索编号并由跟单/技术直接对接寄样细节；如手边已有温压与布料资料，可展开选填区一并提交以加速配型。
                </p>
              </div>

              <div className="rounded-xl border border-[#CBD7E0] bg-white p-5 space-y-3">
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#087F7D] font-semibold">
                  RECOMMENDED PREP · 对接提效建议
                </div>
                <ul className="space-y-2.5 text-[13.5px] text-[#334155]">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1 h-2 w-2 rounded-full bg-[#00A6A6] shrink-0" />
                    <span>面料成分、底布/膜层工艺及是否含 DWR 防泼水整理</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1 h-2 w-2 rounded-full bg-[#00A6A6] shrink-0" />
                    <span>成衣验证指标（静水压、水洗温度循环、剥离力要求）</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1 h-2 w-2 rounded-full bg-[#00A6A6] shrink-0" />
                    <span>现有参考型号/宽度厚度，或产线机器目前异常点</span>
                  </li>
                </ul>
              </div>
            </div>

            <InquiryForm
              action={createInquiry}
              product={inquiryProduct}
              initialType={type}
              sent={sent}
              error={error}
              reference={reference}
            />
          </div>
        </section>
      </main>

      <WebsiteFooter companyName={OUR_COMPANY} />
    </div>
  );
}
