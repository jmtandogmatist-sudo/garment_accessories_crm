import { catalogPath, findPublicProduct, productCategories } from "@/lib/publicCatalog";
import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { createInquiry } from "@/actions/inquiries";
import { OUR_COMPANY } from "@/lib/company";
import styles from "./website.module.css";

const brandLogo = "/brand/yifanda-sealed-y.webp";

const VARIABLES = ["面料与涂层", "胶条体系", "温度", "时间", "压力", "设备与速度"];

const SOLUTIONS = [
  {
    eyebrow: "开发选型",
    title: "还不知道用哪种胶条",
    text: "从面料结构、用途、洗涤要求和目标性能出发，先缩小材料范围，再用真实面料验证。",
    action: "提交面料验证",
    href: "#contact",
  },
  {
    eyebrow: "样品与报价",
    title: "已有型号或参考样",
    text: "带上型号、规格、颜色、预计用量与交期，我们核对替代关系、包装和交付条件。",
    action: "申请样品或报价",
    href: "#contact",
  },
  {
    eyebrow: "量产支持",
    title: "实验通过，产线仍出问题",
    text: "对比实验和现场的温度、时间、压力、设备及面料批次，找到差异，再安排验证。",
    action: "提交现场问题",
    href: "#contact",
  },
];

const KNOWLEDGE = [
  ["工艺参数", "温度、时间、压力为什么必须一起看？"],
  ["异常排查", "起泡、渗胶、皱缩、剥离和漏水如何逐项定位？"],
  ["测试方法", "耐静水压、水洗与剥离测试分别说明什么？"],
];

export default async function WebsitePage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string; product?: string; reference?: string }> }) {
  const { sent, error, product, reference } = await searchParams;
  const inquiryProduct = product ? await findPublicProduct(product) : null;
  // 官网仅消费经过审核的公开发布副本（PublishedContent），永不查询 CRM 核心业务表；异常时优雅降级到默认静态介绍
  let published: { id: number; kind: string; title: string; tag: string | null; summary: string }[] = [];
  try {
    published = await db.publishedContent.findMany({
      where: { status: "已发布" },
      select: { id: true, kind: true, title: true, tag: true, summary: true },
      orderBy: [{ sort: "asc" }, { publishedAt: "desc" }],
      take: 24,
    });
  } catch {
    published = [];
  }
  const pubKnowledgeAndCases = published.filter((x) => x.kind === "case" || x.kind === "knowledge");
  const knowledgeCards: [string, string, string][] = pubKnowledgeAndCases.length
    ? pubKnowledgeAndCases.map((k) => [k.tag || (k.kind === "case" ? "脱敏案例" : "胶条知识"), k.title, k.summary])
    : KNOWLEDGE.map(([tag, title]) => [tag, title, "正在整理 · 欢迎带着具体面料和问题交流"]);
  return (
    <div className={styles.siteShell}>
      <a className={styles.skipLink} href="#main">跳到主要内容</a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <a href="#top" className={styles.brand} aria-label="衣凡达官网首页">
            <Image src={brandLogo} alt="" width={600} height={182} sizes="(max-width: 760px) 134px, 168px" priority />
          </a>
          <nav className={styles.nav} aria-label="官网导航">
            <a href="#solutions">解决方案</a>
            <a href="#lab">实验验证</a>
            <a href="#products">产品体系</a>
            <a href="#knowledge">胶条知识</a>
          </nav>
          <div className={styles.headerActions}>
            <Link href="/login" className={styles.systemLink}>进入业务系统</Link>
            <a href="#contact" className={styles.primaryButton}>提交需求</a>
          </div>
        </div>
      </header>

      <main id="main">
        <section className={styles.hero} id="top">
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <p className={styles.kicker}>服装胶接与防水压胶解决方案</p>
              <h1>让每一道缝，<br /><span>都经得住风雨。</span></h1>
              <p className={styles.heroText}>衣凡达为户外服装企业提供热熔胶条、防水压胶条的材料选型、实验验证、工艺适配与稳定交付。</p>
              <div className={styles.heroActions}>
                <a href="#contact" className={styles.primaryButton}>提交测试需求</a>
                <a href="#solutions" className={styles.secondaryButton}>按应用找方案</a>
              </div>
              <p className={styles.heroNote}>不先承诺一个“万能型号”。先把面料、结构与生产条件说清楚。</p>
            </div>

            <div className={styles.seamStage} aria-label="两层面料由防水胶条密封的示意图">
              <div className={styles.stageLabel}><span>SEAM LAB</span><b>材料 × 工艺 × 验证</b></div>
              <div className={styles.fabricTop}><i /></div>
              <div className={styles.fabricBottom}><i /></div>
              <div className={styles.seamTape} />
              <div className={styles.parameterRail}>
                <div><span>温度</span><b>按面料验证</b></div>
                <div><span>时间</span><b>记录实际窗口</b></div>
                <div><span>压力</span><b>与设备匹配</b></div>
              </div>
              <div className={styles.stageCaption}>一道可靠的接缝，来自一组被验证过的条件。</div>
            </div>
          </div>
        </section>

        <section className={styles.variableBand} aria-label="影响胶接结果的六个变量">
          <div className={styles.sectionInner}>
            <p>胶接结果不是由单一型号决定</p>
            <div>{VARIABLES.map((item) => <span key={item}>{item}</span>)}</div>
          </div>
        </section>

        <section className={styles.section} id="solutions">
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeading}>
              <div><p className={styles.kicker}>从真实问题出发</p><h2>你现在卡在哪一步？</h2></div>
              <p>不同阶段需要的不是同一张产品表。选择最接近的情况，我们从那里开始。</p>
            </div>
            <div className={styles.solutionGrid}>
              {SOLUTIONS.map((item) => (
                <article className={styles.solutionCard} key={item.title}>
                  <span>{item.eyebrow}</span><h3>{item.title}</h3><p>{item.text}</p><a href={item.href}>{item.action}</a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.processSection} id="lab">
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeadingLight}>
              <div><p className={styles.kicker}>从面料到量产</p><h2>先验证，再上产线。</h2></div>
              <p>每一步都留下依据，后续订单、批次和生产问题才能真正追溯。</p>
            </div>
            <ol className={styles.processList}>
              <li><b>接收需求</b><span>面料、结构、性能目标与生产条件</span></li>
              <li><b>材料匹配</b><span>筛选胶条体系、规格与候选工艺</span></li>
              <li><b>实验验证</b><span>记录温度、时间、压力、设备与结果</span></li>
              <li><b>方案确认</b><span>把已验证条件变成可引用的确认方案</span></li>
              <li><b>交付支持</b><span>订单、批次、交期、签收与现场问题跟进</span></li>
            </ol>

            <div className={styles.labPanel}>
              <div className={styles.labRecord}>
                <div className={styles.labRecordHead}><span>验证记录结构示例</span><b>EX · SAMPLE</b></div>
                <dl>
                  <div><dt>面料</dt><dd>按客户来料记录</dd></div>
                  <div><dt>胶条</dt><dd>型号 · 厚度 · 宽度 · 颜色</dd></div>
                  <div><dt>工艺</dt><dd>温度 · 时间 · 压力 · 设备</dd></div>
                  <div><dt>测试</dt><dd>客户标准 · 结果 · 判定</dd></div>
                </dl>
                <p>示例只展示记录结构，不代表任何特定产品的承诺参数。</p>
              </div>
              <div className={styles.labStatement}>
                <p>实验不是一句“测过了”。</p>
                <h3>知道什么条件下通过，才能知道现场为什么不同。</h3>
                <ul><li>面料与涂层是否同一批次</li><li>设备、速度与压力是否发生变化</li><li>测试方法和判定值是否一致</li></ul>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} id="products">
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeading}>
              <h2>按需求找产品</h2>
              <Link href={catalogPath}>浏览全部产品 →</Link>
            </div>
            <div className={styles.productGrid}>
              {productCategories.map((item) => (
                <article key={item.key}>
                  <p className={styles.kicker}>{item.name}</p>
                  <h3>{item.purpose}</h3>
                  <p>{item.summary}</p>
                  <Link href={`${catalogPath}?category=${item.key}`}>查看{item.name} →</Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.deliverySection}>
          <div className={styles.sectionInner}>
            <div className={styles.deliveryCopy}>
              <p className={styles.kicker}>系统化交付</p>
              <h2>不是发出胶条就结束。</h2>
              <p>实验方案、型号确认、采购、批次、分批发货、签收与生产问题，在同一条业务链上持续跟进。</p>
              <Link href="/login" className={styles.secondaryButtonLight}>进入业务系统</Link>
            </div>
            <div className={styles.tracePanel}>
              <div><span>实验</span><b>条件与结果</b></div><i />
              <div><span>方案</span><b>客户确认</b></div><i />
              <div><span>订单</span><b>采购与交期</b></div><i />
              <div><span>现场</span><b>问题与验证</b></div>
            </div>
          </div>
        </section>

        <section className={styles.knowledgeSection} id="knowledge">
          <div className={styles.sectionInner}>
            <div className={styles.sectionHeading}>
              <div><p className={styles.kicker}>胶条业务知识</p><h2>把经验变成可以复用的判断。</h2></div>
              <p>知识内容将逐步从真实实验和问题闭环中整理，公开前完成脱敏与复核。</p>
            </div>
            <div className={styles.knowledgeGrid}>
              {knowledgeCards.map(([tag, title, desc], i) => <article key={`${tag}-${i}`}><span>{tag}</span><h3>{title}</h3><p>{desc}</p></article>)}
            </div>
          </div>
        </section>

        <section className={styles.contactSection} id="contact">
          <div className={styles.sectionInner}>
            <div className={styles.contactIntro}>
              <p className={styles.kicker}>开始一次验证</p>
              <h2>把面料、要求和现场条件告诉我们。</h2>
              <p>我们先判断需要补充什么信息，以及应该从选型、实验还是异常排查开始。</p>
              <div className={styles.contactChecklist}><span>建议准备</span><ul><li>面料结构与用途</li><li>目标性能与测试要求</li><li>已有型号或参考样</li><li>现有工艺参数与问题照片</li></ul></div>
            </div>
            <form action={createInquiry} className={styles.inquiryForm}>
              {sent === "1" && <div className={styles.successMessage} role="status"><b>需求已记录。</b><span>{reference ? `线索编号：${reference}` : "我们会通过您留下的联系方式跟进。"}</span></div>}
              {error && <div className={styles.errorMessage} role="alert">{error === "rate" ? "提交过于频繁，请稍后再试。" : error === "product" ? "该产品暂不可询样，您仍可提交通用需求。" : "请填写需求类型、公司、联系人、电话和需求说明。"}</div>}
              <div className={styles.honeypot} aria-hidden="true"><label>网站<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
              {inquiryProduct && <>
                <input type="hidden" name="productSlug" value={inquiryProduct.slug} />
                <p>咨询产品：<b>{inquiryProduct.title}</b></p>
              </>}
              <div className={styles.formGrid}>
                <label>需求类型<select name="type" required defaultValue={inquiryProduct ? "申请样品" : ""}><option value="" disabled>请选择</option><option>材料选型</option><option>申请样品</option><option>询价</option><option>面料测试</option><option>生产问题</option></select></label>
                <label>公司名称<input name="company" required maxLength={100} placeholder="您的公司或工厂" /></label>
                <label>联系人<input name="contact" required maxLength={50} placeholder="怎么称呼您" /></label>
                <label>联系电话<input name="phone" required maxLength={30} inputMode="tel" placeholder="手机或座机" /></label>
                <label>邮箱（选填）<input name="email" type="email" maxLength={120} placeholder="用于接收资料" /></label>
                <label>现有型号（选填）<input name="existingModel" maxLength={100} placeholder="如已有型号或参考样" /></label>
                <label className={styles.fullField}>面料信息（选填）<input name="fabric" maxLength={300} placeholder="面料成分、涂层/膜、克重、批次等" /></label>
                <label className={styles.fullField}>应用场景（选填）<input name="useCase" maxLength={300} placeholder="冲锋衣、滑雪服、雨衣、无缝贴合等" /></label>
                <label className={styles.fullField}>现有工艺（选填）<input name="processInfo" maxLength={500} placeholder="设备、温度、时间/速度、压力" /></label>
                <label className={styles.fullField}>需求说明<textarea name="requirements" required maxLength={2000} rows={5} placeholder="希望达到什么效果？目前遇到了什么问题？" /></label>
              </div>
              <button className={styles.submitButton}>提交需求</button>
              <p className={styles.formNote}>暂不支持在线上传附件；提交后由业务人员跟进。</p>
            </form>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.sectionInner}>
          <Image className={styles.footerBrand} src={brandLogo} alt="衣凡达 YIFANDA · SEAM SOLUTIONS" width={600} height={182} sizes="168px" />
          <p>{OUR_COMPANY} · 服装胶接与防水压胶解决方案伙伴</p>
          <div><a href="#solutions">解决方案</a><a href="#lab">实验验证</a><a href="#contact">提交需求</a><Link href="/login">业务系统</Link></div>
        </div>
      </footer>
    </div>
  );
}
