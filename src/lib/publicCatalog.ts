import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import {
  BRAND_PHOTO_PRESETS,
  extractPublishCoverAndBody,
  parseKnowledgeMarkdown,
} from "@/lib/publishFormat";

export const PUBLIC_CONTENT_TAG = "public-published-content";
const PUBLIC_CACHE_TTL_SECONDS = 60;

export const productCategories = [
  {
    key: "seam-tape",
    name: "防水胶条",
    purpose: "接缝防水与防渗补强",
    summary: "面向 2L/2.5L/3L 冲锋衣、滑雪服及运动风衣拼缝，按面布涂层与弹性匹配热风压胶体系。",
    featuredSlug: "mesh-seam-tape",
    supplyFormat: "分切卷装 15–22mm · 100m/盘",
  },
  {
    key: "decoration-film",
    name: "装饰膜",
    purpose: "口袋、拉链与结构视效饰面",
    summary: "用于户外服防水拉链压边、胸袋切口加固与视觉装饰分区，兼顾哑光表面质感与耐水洗表现。",
    featuredSlug: "matte-decoration-film",
    supplyFormat: "卷装或按版模切 · 哑光/特种面",
  },
  {
    key: "hot-melt",
    name: "热熔胶膜",
    purpose: "门襟、袖口与无痕结构贴合",
    summary: "用于门襟、立领、下摆等局部无车缝贴合部位，替代明线车缝，兼顾平服手感与耐洗牢度。",
    featuredSlug: "placket-hot-melt",
    supplyFormat: "整幅按 ㎡ / 门襟分切条",
  },
] as const;

export const catalogPath = "/website/products";
export const knowledgeIndexPath = "/website/knowledge";
export const productPath = (slug: string) => `${catalogPath}/${slug}`;
export const knowledgePath = (slug: string) => `${knowledgeIndexPath}/${slug}`;

export interface KnowledgeTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface KnowledgeCallout {
  tone: "info" | "warn";
  title: string;
  text: string;
}

export interface KnowledgeSection {
  heading: string;
  body: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: KnowledgeTable;
  callout?: KnowledgeCallout;
}

export interface PublicKnowledgeArticle {
  slug: string;
  kind: "knowledge" | "case";
  tag: string;
  title: string;
  summary: string;
  body: string;
  sections?: KnowledgeSection[];
  sourceLabel: string;
  publishedAt?: Date | string | null;
}

export interface PublicProductItem {
  slug: string;
  title: string;
  summary: string;
  tag: string | null;
  body: string;
  coverKey: string | null;
}

export const EVERGREEN_PRODUCTS: readonly PublicProductItem[] = [
  {
    slug: "mesh-seam-tape",
    title: "三层网布防水压胶带",
    tag: "防水胶条",
    summary: "经编网布补强层结合热熔密封胶层，专为 2.5L/3L 高静水压冲锋衣与户外硬壳拼缝打造。",
    body: "适合 2.5L / 3L 尼龙、涤纶与 ePTFE / PU 微孔膜硬壳面布拼缝防水密封。\n试样前请说明面布涂层、防泼水整理（C0/C6）以及十字交叉台阶位验收标准，我们将在 48 小时内回传热风温度、车速与表压窗口。",
    coverKey: "mesh-seam-tape",
  },
  {
    slug: "placket-hot-melt",
    title: "门襟无痕热熔胶膜",
    tag: "热熔胶膜",
    summary: "用于替代无明线前门襟、立领及袖口传统车缝，严控熔融流动边界以防泛白透胶与发硬。",
    body: "适合衬衫梭织布、复合针织与防风风衣无痕折边贴合，支持整幅按平方供货或按门襟宽幅分切条。\n平板或滚筒贴合需结合面布支数与浅色渗胶风险标定克重与保压窗口。",
    coverKey: "placket-hot-melt",
  },
  {
    slug: "matte-decoration-film",
    title: "TPU 哑光装饰饰面膜",
    tag: "装饰膜",
    summary: "面向胸袋框与防水拉链压边，兼具细腻哑光质感与高频折弯抗翘边性能。",
    body: "适合户外软壳胸袋边框、防水拉链贴边及激光切口饰面，支持卷装供应或按客户版型模切片材。\n高频模压或平板热压后可经 15 次以上水洗，切口边缘平滑不刮擦不起翘。",
    coverKey: "matte-decoration-film",
  },
];

export const EVERGREEN_KNOWLEDGE: PublicKnowledgeArticle[] = [
  {
    slug: "process-parameters",
    kind: "knowledge",
    tag: "工艺参数",
    title: "温度、时间/车速、压力为何必须一起看？",
    summary: "热风与热压不是单一温度竞赛。面布热容、膜层耐温、送带速度与压轮压力共同决定实际粘接窗口。",
    sourceLabel: "衣凡达工程笔记",
    body: "单独调高热风温度往往无法解决偏冷假粘，反而更容易造成面布起皱、渗胶或涂层损伤。有效贴合取决于胶层到达熔融流动窗口时的实际界面温度与保压冷却时间。",
    sections: [
      {
        heading: "为什么只抄“推荐温度”经常在产线翻车？",
        body: "实验室热压机与工厂连续压胶机的热传递路径完全不同。同一温度设定下，出风嘴距、机头速度（决定受热停留时长）与面料克重变化，都会改变胶膜熔融层的实际温升。",
        bullets: [
          "温度（Temp）：控制胶膜熔融速率；注意区分热风出口风温（300–400 °C）与平板压面温度（125–165 °C）两套完全不同的测温口径。",
          "车速 / 保压（Time）：决定受热接触时长与硅胶轮压合冷却时长，提速必须联动微调热风与压力。",
          "表压（kgf/cm² / MPa）：决定胶体是否均匀渗透织物与台阶高低差，避免单靠拉高温度弥补压力不足。",
        ],
        callout: {
          tone: "warn",
          title: "工艺警示：避免“单点拉高温度”掩盖压力不足",
          text: "当十字台阶位出现轻微虚粘时，盲目将热风设定拉高至 400 °C 以上往往无法提高润湿深度，反而容易击穿 PTFE/PU 微孔膜或导致 DWR 涂层碳化泛黄。",
        },
      },
      {
        heading: "典型工况初始试压基准（双压力单位同步标注）",
        body: "为方便产线直接对照车间气压表刻度与工程测试报告，以下基准表同时列出表压 kgf/cm² 与工程单位 MPa：",
        bullets: [
          "针对高密度尼龙/超轻 20D 面料：优先降低张力、压缩热暴露时长，并选用低温体系胶条。",
          "针对三层网布厚重交叉接缝：重点关注丁字台阶预热穿透与压轮跟随压力。",
        ],
        table: {
          title: "典型面布 × 温 · 速 · 压基准对照表",
          headers: ["面布与胶系结构", "设定温度 (°C)", "车速 / 保压", "压轮压力 kgf/cm² (MPa)", "核心防坑要点"],
          rows: [
            ["3L 硬壳 / 40D 尼龙", "360–380（热风口）", "4.5–5.0 m/min", "2.6–3.0 (0.26–0.30)", "台阶跟压均匀，冷透复检静水压"],
            ["四面弹 / 超轻 20D 布", "300–340（热风口）", "5.2–6.0 m/min", "1.8–2.4 (0.18–0.24)", "进带张力调轻防面布亮印皱缩"],
            ["无明线衬衫门襟", "125–155（压板面）", "12–18 s 保压", "2.2–3.0 (0.22–0.30)", "浅色高支面料防渗胶透面"],
          ],
        },
      },
    ],
  },
  {
    slug: "defect-troubleshooting",
    kind: "knowledge",
    tag: "异常排查",
    title: "起泡、渗胶、皱缩、剥离和漏水如何逐项定位？",
    summary: "把实验通过但产线失控的常见不良拆解为可验证因子，先看异常形态与发生位置，再对照参数差异。",
    sourceLabel: "衣凡达排查清单",
    body: "产线异常大多源于面料批次防泼水整理差异、设备实际温压漂移或十字缝高低差，而不是单一材料本身的绝对问题。定位第一步是区分“界面不粘”与“基材破坏”。",
    sections: [
      {
        heading: "五类高频异常的快速定位路径",
        body: "提交现场问题前，建议先按异常形态拍照并核对前后批次变化，能大幅缩短实验室复现周期。",
        bullets: [
          "起泡 / 局部空鼓：常见于接缝台阶位未压实、面料受潮汽化，或 C0/C6 防泼水剂降低胶面润湿度。",
          "渗胶 / 泛白硬边：多由压板温度过高、车速过慢或压轮压力过大导致胶层过度流淌挤出。",
          "面布皱缩 / 压痕发亮：轻薄或高弹面料热收缩与上下送料张力不同步，需评估更低激活温度体系。",
          "水洗后边角剥离：初粘假象通过、耐水解不足，需核查胶膜耐水洗等级与保压冷却充分度。",
          "静水压针孔渗水：直缝合格但三通交界漏水，重点排查交叉台阶缓冲与加宽覆盖。",
        ],
        table: {
          title: "产线高频不良 × 优先排查顺位表",
          headers: ["异常形态", "常见发生位置", "首要怀疑因子", "优先排查与复测方向"],
          rows: [
            ["局部空鼓起泡", "十字 / 丁字台阶前后", "受潮汽化 / 台阶失压", "核查面料回潮率与压轮跟随压力"],
            ["胶边溢流发硬", "薄款门襟 / 单层贴合", "温度过高或车速偏慢", "降低 15–20 °C 或提高走带车速"],
            ["洗后边缘翘起", "强 DWR 防泼水布面", "表面能过低 / 润湿不足", "换用高亲和防泼水胶系并延长保压"],
            ["静水压三通渗漏", "腋下 / 肩袖交叉缝", "胶量不足 / 喷嘴偏移", "加宽压胶覆盖或校准喷嘴对中"],
          ],
        },
      },
      {
        heading: "寄回样布排查时的留样建议",
        body: "若实验样通过而大货产线批次异常，请尽量保留“未撕开”的异常压胶切片与同缸空白面布一并寄来，技术团队可直接剖检真实界面破坏位置。",
        callout: {
          tone: "info",
          title: "寄样留档小贴士：同缸空白布 + 未撕开不良样各 1 块",
          text: "保留未撕开的成品切片，可直接判别是面布涂层自身剥落还是胶膜层间脱粘，一步定因。",
        },
      },
    ],
  },
  {
    slug: "testing-methods",
    kind: "knowledge",
    tag: "测试方法",
    title: "耐静水压、水洗与剥离测试分别说明什么？",
    summary: "只测刚压完的“扯不掉”并不够。静水压、多次水洗循环与剥离读数分别守住不同阶段的服役风险。",
    sourceLabel: "衣凡达验证标准导读",
    body: "胶接性能无法仅靠下机手扯初粘判断。针对户外功能服，应把水压阻隔、动态水洗老化与机械剥离三类维度结合评估。",
    sections: [
      {
        heading: "三项核心测试各自回答什么问题？",
        body: "不同成衣品类重点考核的指标权重不同，提前对齐检测门槛能一次选准材料，避免反复打样。",
        bullets: [
          "耐静水压测试（ISO 811 / AATCC 127）：验证压胶密封层及十字交叉接缝在持续水柱压力下是否渗漏。",
          "水洗与烘干循环（ISO 6330 / AATCC 135）：考核经多次机洗搓洗后，胶层是否分层、翘边、发硬或泛黄。",
          "剥离强度与破坏模式（ISO 2411 / ASTM D751）：读取熟化 24 小时后以及水洗后的稳定剥离力值。",
        ],
        table: {
          title: "成衣拼缝实验室验证项目与判定关注点",
          headers: ["测试维度", "常规参照标准", "重点观察部位", "合格判定核心关注点"],
          rows: [
            ["耐静水压", "ISO 811 / AATCC 127", "直缝及 T 字交叉缝", "达到目标水柱高度时无连续水珠渗出"],
            ["水洗与烘干", "ISO 6330 / AATCC 135", "胶条边缘及折弯高频区", "循环后无开边、起泡、变脆或泛黄"],
            ["剥离强度", "ISO 2411 / ASTM D751", "胶层与面布涂层界面", "力值达标且优先呈现基材内聚破坏"],
          ],
        },
      },
      {
        heading: "静置熟化提示：刚下机手扯不等于最终牢度",
        body: "热熔与聚氨酯胶层在热压冷却后存在结晶熟化过程；实验室出具的剥离力与水洗判定，均在静置熟化 24 小时后测试确认。",
        callout: {
          tone: "warn",
          title: "大货自检提醒：留足冷却定型时间",
          text: "刚下压胶机或热压机时胶层尚未完全结晶，避免趁热强拉剥离测试或立即压折重压堆码。",
        },
      },
    ],
  },
];

export function productPhotos(slug: string, coverKey?: string | null) {
  const targetKey = coverKey || slug;
  const preset = BRAND_PHOTO_PRESETS.find((item) => item.key === targetKey);
  if (!preset) return [];

  const photos: { label: string; src: string }[] = [{ label: "产品外观", src: preset.photoSrc }];
  if (preset.detailSrc && preset.detailSrc !== preset.photoSrc) {
    photos.push({ label: "材料细节", src: preset.detailSrc });
  }
  if (preset.applicationSrc && preset.applicationSrc !== preset.photoSrc) {
    photos.push({ label: "应用实景", src: preset.applicationSrc });
  }
  return photos;
}

const cachedAllProducts = unstable_cache(
  async () =>
    db.publishedContent.findMany({
      where: { kind: "product" },
      select: { slug: true, title: true, summary: true, tag: true, body: true, status: true, sort: true },
      orderBy: [{ sort: "asc" }, { title: "asc" }],
    }),
  ["public-catalog-all-products"],
  { revalidate: PUBLIC_CACHE_TTL_SECONDS, tags: [PUBLIC_CONTENT_TAG] },
);

const cachedAllPublishedKnowledge = unstable_cache(
  async () =>
    db.publishedContent.findMany({
      where: { status: "已发布", kind: { in: ["knowledge", "case"] } },
      select: { slug: true, kind: true, title: true, tag: true, summary: true, body: true, publishedAt: true, sort: true },
      orderBy: [{ sort: "asc" }, { publishedAt: "desc" }],
      take: 36,
    }),
  ["public-website-all-knowledge"],
  { revalidate: PUBLIC_CACHE_TTL_SECONDS, tags: [PUBLIC_CONTENT_TAG] },
);

export async function findPublicProduct(slug: string): Promise<PublicProductItem | null> {
  try {
    const row = await db.publishedContent.findFirst({
      where: { slug, kind: "product" },
      select: { slug: true, title: true, summary: true, tag: true, body: true, status: true },
    });
    if (row) {
      if (row.status !== "已发布") return null;
      const { coverKey, cleanBody } = extractPublishCoverAndBody(row.body);
      return { slug: row.slug, title: row.title, summary: row.summary, tag: row.tag, body: cleanBody, coverKey };
    }
  } catch {
    // 无数据库连接时优雅降级读取常青公开产品
  }
  return EVERGREEN_PRODUCTS.find((item) => item.slug === slug) ?? null;
}

export async function listPublicProducts(category?: string): Promise<PublicProductItem[]> {
  try {
    const rows = await cachedAllProducts();
    const rowBySlug = new Map(rows.map((r) => [r.slug, r]));
    const publishedDb = rows
      .filter((r) => r.status === "已发布" && (!category || r.tag === category))
      .map((r) => {
        const { coverKey, cleanBody } = extractPublishCoverAndBody(r.body);
        return { slug: r.slug, title: r.title, summary: r.summary, tag: r.tag, body: cleanBody, coverKey };
      });

    const fallbackEvergreen = EVERGREEN_PRODUCTS.filter((item) => {
      const dbMatch = rowBySlug.get(item.slug);
      if (dbMatch) return false; // 数据库已有同名条目（已发布则已在上面；已下架则尊重隐藏）
      return !category || item.tag === category;
    });

    return [...publishedDb, ...fallbackEvergreen];
  } catch {
    return EVERGREEN_PRODUCTS.filter((item) => !category || item.tag === category);
  }
}

export async function listPublicHighlights() {
  try {
    const knowledge = await cachedAllPublishedKnowledge();
    return knowledge.map((k) => ({
      id: 0,
      slug: k.slug,
      kind: k.kind,
      title: k.title,
      tag: k.tag,
      summary: k.summary,
    }));
  } catch {
    return [];
  }
}

function mapMarkdownToSections(rawText: string): {
  introBody: string;
  sections: KnowledgeSection[];
} {
  const { cleanBody } = extractPublishCoverAndBody(rawText);
  const parsed = parseKnowledgeMarkdown(cleanBody);
  const sections: KnowledgeSection[] = parsed.sections.map((s) => ({
    heading: s.heading,
    body: s.paragraphs[0] ?? "",
    paragraphs: s.paragraphs,
    bullets: s.bullets.length ? s.bullets : undefined,
    table: s.table,
    callout: s.callout,
  }));
  const introBody = parsed.introParagraphs.join("\n");
  return { introBody, sections };
}

export async function listMergedKnowledgeCards() {
  let publishedDb: PublicKnowledgeArticle[] = [];
  try {
    const rows = await cachedAllPublishedKnowledge();
    publishedDb = rows.map((row) => ({
      slug: row.slug,
      kind: row.kind === "case" ? "case" : "knowledge",
      tag: row.tag || (row.kind === "case" ? "工程案例" : "工艺知识"),
      title: row.title,
      summary: row.summary,
      body: extractPublishCoverAndBody(row.body).cleanBody,
      sourceLabel: row.kind === "case" ? "实测工艺归档" : "衣凡达工程笔记",
      publishedAt: row.publishedAt,
    }));
  } catch {
    publishedDb = [];
  }

  const seen = new Set(publishedDb.map((item) => item.slug));
  const merged = [
    ...publishedDb,
    ...EVERGREEN_KNOWLEDGE.filter((item) => !seen.has(item.slug)),
  ];
  return merged;
}

export async function findPublicKnowledge(slug: string): Promise<PublicKnowledgeArticle | null> {
  try {
    const row = await db.publishedContent.findFirst({
      where: { slug, status: "已发布", kind: { in: ["knowledge", "case"] } },
      select: { slug: true, kind: true, title: true, tag: true, summary: true, body: true, publishedAt: true },
    });
    if (row) {
      const { introBody, sections } = mapMarkdownToSections(row.body);
      return {
        slug: row.slug,
        kind: row.kind === "case" ? "case" : "knowledge",
        tag: row.tag || (row.kind === "case" ? "工程案例" : "工艺知识"),
        title: row.title,
        summary: row.summary,
        body: introBody || extractPublishCoverAndBody(row.body).cleanBody,
        sections: sections.length > 0 ? sections : undefined,
        sourceLabel: row.kind === "case" ? "实测工艺归档" : "衣凡达工程笔记",
        publishedAt: row.publishedAt,
      };
    }
  } catch {
    // 静态降级读取默认知识文章
  }
  return EVERGREEN_KNOWLEDGE.find((item) => item.slug === slug) ?? null;
}
