import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";

export const PUBLIC_CONTENT_TAG = "public-published-content";
const PUBLIC_CACHE_TTL_SECONDS = 60;

export const productCategories = [
  {
    key: "seam-tape",
    name: "防水胶条",
    purpose: "接缝防水与防渗补强",
    summary: "面向 2L/2.5L/3L 冲锋衣、滑雪服及防护服拼缝，按面料涂层面料特性与弹性匹配压胶体系。",
    featuredSlug: "mesh-seam-tape",
    supplyFormat: "常见分切 15–22mm · 卷装供货",
  },
  {
    key: "decoration-film",
    name: "装饰膜",
    purpose: "口袋、拉链与结构视效饰面",
    summary: "用于户外服防水拉链压边、胸袋切口加固与视觉装饰分区，兼顾哑光表面质感与耐水洗表现。",
    featuredSlug: "matte-decoration-film",
    supplyFormat: "卷装或模切 · 哑光/特种面可选",
  },
  {
    key: "hot-melt",
    name: "热熔胶膜",
    purpose: "门襟、袖口与无痕结构贴合",
    summary: "用于门襟、立领、下摆等需局部无缝贴合部位，替代传统明线车缝，兼顾平服手感与牢度。",
    featuredSlug: "placket-hot-melt",
    supplyFormat: "卷装/分切条 · 中低温梯度可选",
  },
] as const;

export const catalogPath = "/website/products";
export const productPath = (slug: string) => `${catalogPath}/${slug}`;
export const knowledgePath = (slug: string) => `/website/knowledge/${slug}`;

export interface KnowledgeSection {
  heading: string;
  body: string;
  bullets?: string[];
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

export const EVERGREEN_KNOWLEDGE: PublicKnowledgeArticle[] = [
  {
    slug: "process-parameters",
    kind: "knowledge",
    tag: "工艺参数",
    title: "温度、时间、压力为什么必须一起看？",
    summary: "热风与热压不是单一温度竞赛。面布热容、膜层耐温、送带速度与压轮压力共同决定有效润湿窗口。",
    sourceLabel: "衣凡达工艺工程笔记",
    body: "单独调高热风温度往往无法解决偏冷假粘，反而更容易造成面布起皱、渗胶或涂层损伤。有效贴合取决于胶层到达熔融流动窗口时的实际界面温度与保压冷却时间。",
    sections: [
      {
        heading: "为什么只抄“推荐温度”经常在产线翻车？",
        body: "实验室热压机与工厂连续压胶机的热传递路径完全不同。同一温度设定下，出风嘴距、机头速度（决定停留时间）与面料克重变化，都会显著改变胶膜熔融层的实际温度峰值。",
        bullets: [
          "温度（Temp）：控制胶膜熔融与界面激活速率，过低润湿不足，过高易穿胶渗色。",
          "速度 / 时间（Time）：决定热风接触时间与硅胶轮压合冷却时长，速比变动需联动温压调整。",
          "压力与压轮硬度（Pressure）：决定胶体是否渗入织物/涂层面凹凸纹理，尤其是三通交界台阶位。",
        ],
      },
      {
        heading: "六变量协同：从来料样布到确认方案的记录口径",
        body: "在衣凡达实验验证流程（EX）中，我们不仅记录胶条型号，更会把面料与涂层状态、胶条体系、温度、时间/速度、压力与压合设备六项条件合并固化，确保客户产线试产可复现、可对照。",
        bullets: [
          "针对高密度尼龙/超轻 20D 面料：优先压缩热暴露时间、微调低温体系与柔性压轮。",
          "针对三层网布厚重接缝：需关注十字/丁字交叉位的预热穿透与压轮跟随压力。",
        ],
      },
    ],
  },
  {
    slug: "defect-troubleshooting",
    kind: "knowledge",
    tag: "异常排查",
    title: "起泡、渗胶、皱缩、剥离和漏水如何逐项定位？",
    summary: "把实验通过但产线失控的常见不良拆解为可验证因素，先看异常形态与发生位置，再对照参数差异。",
    sourceLabel: "衣凡达产线排查清单",
    body: "产线异常大多源于面料批次涂层差异、设备实际温压漂移或十字缝高低差，而不是单一材料的绝对好坏。定位第一步是区分“界面不粘”与“基材破坏”。",
    sections: [
      {
        heading: "五类高频异常的快速定位路径",
        body: "提交现场问题前，建议先按以下特征拍照并核对前后批次变化，能大幅缩短实验室复现周期。",
        bullets: [
          "起泡 / 局部空鼓：常见于接缝台阶位未压实、面料受潮汽化，或 DWR 防泼水剂影响胶面润湿。",
          "渗胶 / 泛白硬边：多由热风温度过高、车速过慢或压轮压力过大导致胶层过度流淌挤出。",
          "面布皱缩 / 压痕发亮：轻薄或高弹面料热收缩与上下送料张力不同步，需评估更低激活温度体系。",
          "水洗后边角剥离：初粘假象通过、耐水洗不足，需核查胶膜耐水解体系与压合保压充分度。",
          "静水压针孔渗水：直缝合格但三通交界处漏水，重点排查交叉台阶缓冲与补强覆盖。",
        ],
      },
      {
        heading: "向衣凡达提交排查需求时建议准备",
        body: "若实验样通过而产线批次异常，请在需求表单中尽量附带：当前使用材料或参考样、异常面料结构、压胶设备型号及当前温/速/压设定值，方便技术团队直接安排对照复测。",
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
    body: "胶接性能无法仅靠手扯初粘判断。针对户外功能服，应把水压阻隔、动态水洗老化与机械剥离三类维度结合评估。",
    sections: [
      {
        heading: "三项核心测试各自回答什么问题？",
        body: "不同终端品牌与应用场景重点考核的指标权重不同，明确目标测试项能避免选型方向偏差。",
        bullets: [
          "耐静水压测试（Hydrostatic Head）：验证压胶密封层及十字交叉接缝在持续水压下是否出现渗漏，是冲锋衣与防护服硬指标。",
          "水洗与烘干循环（Wash & Dry Cycling）：考核经多次机洗/搓洗后，胶层是否出现分层、起边、变硬或外观发黄。",
          "剥离强度与持粘观察（Peel & Delamination）：记录压合 24 小时稳定后以及水洗后的剥离力与破坏模式（内聚破坏 vs 界面脱胶）。",
        ],
      },
      {
        heading: "为什么我们要求“带着目标标准来试样”？",
        body: "同样的热熔膜在轻运动门襟上表现优异，但在重型水洗工况下可能需要换用高耐水洗体系。提前对齐客户的成衣测试标准与洗标要求，才能把打样变成一次准确定型。",
      },
    ],
  },
];

const illustratedSlugs = new Set(["mesh-seam-tape", "matte-decoration-film", "placket-hot-melt"]);

export function productPhotos(slug: string) {
  if (!illustratedSlugs.has(slug)) return [];
  return [
    { key: "product", label: "产品外观" },
    { key: "detail", label: "材料细节" },
    { key: "application", label: "应用示例" },
  ].map(({ key, label }) => ({ label, src: `/brand/products/${slug}-${key}.webp` }));
}

const publishedProduct = { kind: "product", status: "已发布" } as const;

const cachedFindPublicProduct = unstable_cache(
  async (slug: string) =>
    db.publishedContent.findFirst({
      where: { slug, ...publishedProduct },
      select: { slug: true, title: true, summary: true, tag: true, body: true },
    }),
  ["public-catalog-product"],
  { revalidate: PUBLIC_CACHE_TTL_SECONDS, tags: [PUBLIC_CONTENT_TAG] },
);

const cachedListPublicProducts = unstable_cache(
  async (category: string) =>
    db.publishedContent.findMany({
      where: { ...publishedProduct, ...(category ? { tag: category } : {}) },
      select: { slug: true, title: true, summary: true, tag: true },
      orderBy: [{ sort: "asc" }, { title: "asc" }],
    }),
  ["public-catalog-list"],
  { revalidate: PUBLIC_CACHE_TTL_SECONDS, tags: [PUBLIC_CONTENT_TAG] },
);

const cachedListPublicHighlights = unstable_cache(
  async () =>
    db.publishedContent.findMany({
      where: { status: "已发布" },
      select: { id: true, slug: true, kind: true, title: true, tag: true, summary: true },
      orderBy: [{ sort: "asc" }, { publishedAt: "desc" }],
      take: 24,
    }),
  ["public-website-highlights"],
  { revalidate: PUBLIC_CACHE_TTL_SECONDS, tags: [PUBLIC_CONTENT_TAG] },
);

const cachedFindPublicKnowledge = unstable_cache(
  async (slug: string) =>
    db.publishedContent.findFirst({
      where: { slug, status: "已发布", kind: { in: ["knowledge", "case"] } },
      select: { slug: true, kind: true, title: true, tag: true, summary: true, body: true, publishedAt: true },
    }),
  ["public-website-knowledge"],
  { revalidate: PUBLIC_CACHE_TTL_SECONDS, tags: [PUBLIC_CONTENT_TAG] },
);

export function findPublicProduct(slug: string) {
  return cachedFindPublicProduct(slug);
}

export function listPublicProducts(category?: string) {
  return cachedListPublicProducts(category ?? "");
}

export function listPublicHighlights() {
  return cachedListPublicHighlights();
}

export async function findPublicKnowledge(slug: string): Promise<PublicKnowledgeArticle | null> {
  try {
    const row = await cachedFindPublicKnowledge(slug);
    if (row) {
      return {
        slug: row.slug,
        kind: row.kind === "case" ? "case" : "knowledge",
        tag: row.tag || (row.kind === "case" ? "脱敏案例" : "胶条知识"),
        title: row.title,
        summary: row.summary,
        body: row.body,
        sourceLabel: row.kind === "case" ? "脱敏案例档案（已复核）" : "衣凡达公开技术资料",
        publishedAt: row.publishedAt,
      };
    }
  } catch {
    // 静态降级读取默认知识文章
  }
  return EVERGREEN_KNOWLEDGE.find((item) => item.slug === slug) ?? null;
}
