export type InquiryTypeOption = "材料选型" | "申请样品" | "询价" | "面料测试" | "生产问题";

export const INQUIRY_TYPES: readonly InquiryTypeOption[] = [
  "材料选型",
  "申请样品",
  "询价",
  "面料测试",
  "生产问题",
];

export interface SupplyCapability {
  label: string;
  value: string;
  note: string;
}

export const SUPPLY_CAPABILITIES: readonly SupplyCapability[] = [
  {
    label: "全品类体系",
    value: "7 大胶膜体系",
    note: "网布 / 弹力 / PU / 加强带 / 热熔 / 装饰",
  },
  {
    label: "快速试压建档",
    value: "48 小时出卡",
    note: "寄 A4 样布回传温 · 速 · 压实测参数",
  },
  {
    label: "按需定制加工",
    value: "分切 / 模切",
    note: "按需分切 14–22mm 卷装或门襟异形片",
  },
  {
    label: "大货一致交付",
    value: "一布一档追溯",
    note: "确认样参数建档留存，大货照标准复产",
  },
];

export interface ScenarioFrame {
  label: string;
  src: string;
  caption: string;
}

export interface ApplicationScenario {
  id: string;
  title: string;
  badge: string;
  summary: string;
  fabric: string;
  seamTarget: string;
  matchedSystem: string;
  equipLabel: string;
  supplyForm: string;
  tempWindow: string;
  tempNote: string;
  washMetric: string;
  washNote: string;
  categoryKey: "seam-tape" | "decoration-film" | "hot-melt";
  productSlug: string;
  gates: readonly string[];
  engineeringNote: string;
  inquiryType: InquiryTypeOption;
  defaultUseCase: string;
  frames: readonly ScenarioFrame[];
}

export const APPLICATION_SCENARIOS: readonly ApplicationScenario[] = [
  {
    id: "hardshell-3l",
    title: "2.5L / 3L 硬壳冲锋衣",
    badge: "核心防水",
    summary: "针对高水压微孔膜与 T 字交叉台阶，高填充防水防渗。",
    fabric: "高密尼龙 / 涤纶 + ePTFE / PU 微孔膜",
    seamTarget: "肩缝、帽檐、袖笼与 T 字交叉拼缝防水密封",
    matchedSystem: "三层网布防水压胶带",
    equipLabel: "热风连续压胶机",
    supplyForm: "分切卷装 · 100 米 / 盘",
    tempWindow: "350–400 °C",
    tempNote: "热风吹风口温度",
    washMetric: "≥ 10,000 mmH₂O",
    washNote: "ISO 6330 20 次水洗",
    categoryKey: "seam-tape",
    productSlug: "mesh-seam-tape",
    gates: [
      "交叉台阶热风均匀融胶包覆",
      "耐静水压与 20 次机洗烘干循环",
      "支持 C0 无氟防泼水来料实测",
    ],
    engineeringNote:
      "三层压胶的关键在于交叉台阶位的胶层流动填充，建议寄来含涂层与防泼水整理的大货样布实测温压窗口。",
    inquiryType: "材料选型",
    defaultUseCase: "2.5L/3L 硬壳冲锋衣接缝防水压胶",
    frames: [
      {
        label: "01 卷材原貌",
        src: "/brand/products/mesh-seam-tape-product.webp",
        caption: "卡尺实测 0.30 mm · 精细经编网布衬底",
      },
      {
        label: "02 十字贴合",
        src: "/brand/products/mesh-seam-tape-detail.webp",
        caption: "T 字交叉台阶热风均匀融胶填充，边缘平整无气泡",
      },
      {
        label: "03 成品成衣",
        src: "/brand/products/mesh-seam-tape-application.webp",
        caption: "3L 硬壳冲锋衣肩袖拼缝户外耐候实景",
      },
    ],
  },
  {
    id: "stretch-active",
    title: "四面弹 · 超轻 20D 运动服",
    badge: "低模量高弹",
    summary: "低温短时激活，防超薄弹力面料受热皱缩与亮印。",
    fabric: "氨纶四面弹 / 超轻 20D 防风尼龙",
    seamTarget: "弹性拼接缝、腋下活动区及包边加固",
    matchedSystem: "单面布 · 弹力布低温压胶条",
    equipLabel: "热风压胶机（低温）",
    supplyForm: "分切卷装 · 100 米 / 盘",
    tempWindow: "300–350 °C",
    tempNote: "低温短时热风口",
    washMetric: "10–15 次机洗不起泡",
    washNote: "EN 14704-1 高弹回弹",
    categoryKey: "seam-tape",
    productSlug: "mesh-seam-tape",
    gates: [
      "高弹拉伸回弹不断胶",
      "缩短热暴露时间防压轮亮印",
      "轻薄柔软贴身无异物摩擦感",
    ],
    engineeringNote:
      "弹力与超轻面料对高热和压轮张力高度敏感，需配合低温激活胶系与低张力送料以防面布起皱。",
    inquiryType: "面料测试",
    defaultUseCase: "四面弹或轻薄运动服弹性接缝压胶",
    frames: [
      {
        label: "01 弹力贴合",
        src: "/brand/products/elastic-seam-tape-detail.webp",
        caption: "低温窗口短时激活 · 弹力布边缘贴合零波浪",
      },
      {
        label: "02 成品成衣",
        src: "/brand/products/elastic-seam-tape-application.webp",
        caption: "轻量弹力防风服插肩防水拼缝实景",
      },
      {
        label: "03 交叉防水",
        src: "/brand/products/mesh-seam-tape-detail.webp",
        caption: "低张力过缝，多次拉伸回弹不起泡",
      },
    ],
  },
  {
    id: "placket-bond",
    title: "门襟 · 立领 · 袖口无痕贴合",
    badge: "无车缝结构",
    summary: "替代传统车缝明线，精准控胶边防透胶泛白或发硬。",
    fabric: "衬衫梭织布 / 复合针织 / 防风风衣布",
    seamTarget: "无明线前门襟折边、立领定型、袖口及下摆",
    matchedSystem: "无痕热熔双面胶 · 单面胶膜",
    equipLabel: "平板热压 / 滚筒复合",
    supplyForm: "整幅按 ㎡ / 门襟分切条",
    tempWindow: "125–155 °C",
    tempNote: "压板表面温度（闭板保压）",
    washMetric: "15 次水洗不开边",
    washNote: "40°C 家庭水洗 · 无透胶",
    categoryKey: "hot-melt",
    productSlug: "placket-hot-melt",
    gates: [
      "控流边界：平服粘合不透白色面",
      "手感软硬适中、水洗不开角",
      "支持门襟专宽条或整幅复合供应",
    ],
    engineeringNote:
      "无痕门襟需同时兼顾胶膜克重与熔融流动边界：流动不足易开边，流动过度则易透胶泛白，需按面料密度试压选档。",
    inquiryType: "申请样品",
    defaultUseCase: "门襟、领口及袖口无痕热熔贴合",
    frames: [
      {
        label: "01 薄膜卷材",
        src: "/brand/products/placket-hot-melt-product.webp",
        caption: "可控克重热熔双面薄膜卷材",
      },
      {
        label: "02 门襟内层",
        src: "/brand/products/placket-hot-melt-detail.webp",
        caption: "折边内嵌定位 · 不透胶不发硬",
      },
      {
        label: "03 成品成衣",
        src: "/brand/products/placket-hot-melt-application.webp",
        caption: "无明线平服门襟与立领成衣实景",
      },
    ],
  },
  {
    id: "zipper-deco",
    title: "防水拉链 · 激光口袋装饰",
    badge: "外观与补强",
    summary: "面向胸袋框与拉链贴边，兼具细腻哑光视效与耐折防翘。",
    fabric: "户外软壳面料 / 复合防泼水功能面布",
    seamTarget: "激光切口口袋边框、防水拉链压边与视觉徽章框",
    matchedSystem: "TPU 哑光装饰膜 · 特种饰面",
    equipLabel: "高频 / 平板模压",
    supplyForm: "卷装供应 / 按版型模切",
    tempWindow: "135–165 °C",
    tempNote: "模压表面温度",
    washMetric: "15 次水洗不翘边",
    washNote: "切口抗刮擦耐揉搓",
    categoryKey: "decoration-film",
    productSlug: "matte-decoration-film",
    gates: [
      "细腻哑光表面、专色批次色差稳",
      "激光切口转角抗揉搓不翘边",
      "支持来图按口袋 / 拉链版型模切",
    ],
    engineeringNote:
      "口袋与拉链周边常伴随激光切割和多次折弯，试样时需同步验证防泼水涂层面剥离力与耐刮表现。",
    inquiryType: "申请样品",
    defaultUseCase: "防水拉链压边与口袋切口装饰补强",
    frames: [
      {
        label: "01 色系卷材",
        src: "/brand/products/matte-decoration-film-product.webp",
        caption: "多种哑光 / 专色装饰饰面与模切贴片可选",
      },
      {
        label: "02 拉链细节",
        src: "/brand/products/matte-decoration-film-detail.webp",
        caption: "高频压合边缘平整、零溢胶毛刺",
      },
      {
        label: "03 成品胸袋",
        src: "/brand/products/matte-decoration-film-application.webp",
        caption: "激光切口胸袋防水拉链成品实景",
      },
    ],
  },
];

export type EquipmentTag = "热风" | "平板" | "高频";

export interface MaterialSystemSpec {
  id: string;
  name: string;
  englishName: string;
  categoryKey: "seam-tape" | "decoration-film" | "hot-melt";
  categoryTag: string;
  equipTag: EquipmentTag;
  thicknessMain: string;
  thicknessSub: string;
  tempMain: string;
  tempCaliber: string;
  selectionHook: string;
  applicableFabrics: string;
  washMain: string;
  washSub: string;
  supplyForm: string;
  filterKeywords: string;
  summary: string;
}

export const SEVEN_MATERIAL_SYSTEMS: readonly MaterialSystemSpec[] = [
  {
    id: "tricot-3l",
    name: "三层网布防水压胶带",
    englishName: "Tricot 3L Seam Tape",
    categoryKey: "seam-tape",
    categoryTag: "防水胶条",
    equipTag: "热风",
    thicknessMain: "0.25–0.40",
    thicknessSub: "宽 15–22 mm",
    tempMain: "350–400",
    tempCaliber: "热风吹风口（连续）",
    selectionHook: "高水压硬壳主力",
    applicableFabrics: "2.5L / 3L 尼龙、涤纶 + ePTFE / PU 微孔膜",
    washMain: "20 次水洗 · ≥10,000 mmH₂O",
    washSub: "ISO 6330 实测基准",
    supplyForm: "分切卷装 · 100 米 / 盘",
    filterKeywords: "热风 100m 冲锋衣 硬壳 C0 防泼水",
    summary: "专为高防水硬壳与工装接缝设计，兼具高水压密封与 T 字交叉台阶填充能力。",
  },
  {
    id: "elastic-jersey",
    name: "单面布 · 弹力布压胶条",
    englishName: "Elastic & Jersey Seam Tape",
    categoryKey: "seam-tape",
    categoryTag: "防水胶条",
    equipTag: "热风",
    thicknessMain: "0.15–0.30",
    thicknessSub: "宽 14–20 mm",
    tempMain: "300–350",
    tempCaliber: "低温热风口（短时）",
    selectionHook: "高弹轻薄防皱缩",
    applicableFabrics: "氨纶四面弹、针织运动布、超轻 20D 尼龙",
    washMain: "10–15 次机洗不起泡",
    washSub: "EN 14704-1 高弹回弹",
    supplyForm: "分切卷装 · 100 米 / 盘",
    filterKeywords: "热风 弹力 四面弹 20D 超轻",
    summary: "低模量弹性基布搭配低温激活胶层，防止超薄或弹力面布受热皱缩与压痕发亮。",
  },
  {
    id: "pure-pu",
    name: "纯 PU · 复合 PU 防水胶带",
    englishName: "Pure & Composite PU Tape",
    categoryKey: "seam-tape",
    categoryTag: "防水胶条",
    equipTag: "热风",
    thicknessMain: "0.08–0.18",
    thicknessSub: "透明 / 磨砂 / 雾面",
    tempMain: "280–340",
    tempCaliber: "中温热风口（连续）",
    selectionHook: "轻薄隐形保垂感",
    applicableFabrics: "2L PU 涂层春亚纺、塔丝隆、风衣及雨衣",
    washMain: "5,000–8,000 mmH₂O · 10 次",
    washSub: "ISO 811 静水压等级",
    supplyForm: "分切卷装 · 100–200 米 / 盘",
    filterKeywords: "热风 透明 PU 风衣",
    summary: "无织物底衬的纯 PU 与雾面复合带，贴合后轻薄隐形，保留面布原有垂坠手感。",
  },
  {
    id: "semi-pu-eva",
    name: "半 PU · PVC · EVA 热封胶带",
    englishName: "Semi-PU / PVC / EVA Tape",
    categoryKey: "seam-tape",
    categoryTag: "防水胶条",
    equipTag: "热风",
    thicknessMain: "0.10–0.22",
    thicknessSub: "透明 / 专色可调",
    tempMain: "240–310",
    tempCaliber: "低温热风（防烫穿）",
    selectionHook: "PVC / EVA 经济防雨",
    applicableFabrics: "PVC/PE 雨具、EVA 防护服、篷布膜材",
    washMain: "防泼水与低温水洗耐久",
    washSub: "接缝防风防渗漏",
    supplyForm: "分切卷装 · 按幅宽定制",
    filterKeywords: "热风 经济 防护服 PVC EVA",
    summary: "针对 PVC、EVA 及经济型防雨涂层基材优化低温软化窗口，防膜面烫穿。",
  },
  {
    id: "reinforcement",
    name: "高强补强与结构加强带",
    englishName: "Structural Reinforcement Tape",
    categoryKey: "seam-tape",
    categoryTag: "防水胶条",
    equipTag: "热风",
    thicknessMain: "0.20–0.45",
    thicknessSub: "抗拉复合结构层",
    tempMain: "330–380",
    tempCaliber: "热风 / 局部加压",
    selectionHook: "受力止口抗撕裂",
    applicableFabrics: "拉链止口、户外受力拼接位、帽檐及鞋材",
    washMain: "剥离强度 ≥ 18 N/25mm",
    washSub: "抗撕裂耐高频揉搓",
    supplyForm: "分切卷装 / 预裁片材",
    filterKeywords: "热风 模切 补强 加强",
    summary: "提供高拉伸模量与界面锚固力，减少拉链端头、背包肩带压迫处的缝线撕裂风险。",
  },
  {
    id: "hot-melt-film",
    name: "无痕热熔双面胶 · 单面胶膜",
    englishName: "Hot-Melt Seam Bonding Film",
    categoryKey: "hot-melt",
    categoryTag: "热熔胶膜",
    equipTag: "平板",
    thicknessMain: "0.05–0.15",
    thicknessSub: "整幅 / 分切条",
    tempMain: "125–155",
    tempCaliber: "压板表面温（保压）",
    selectionHook: "平服免车缝不透胶",
    applicableFabrics: "衬衫梭织布、无明线门襟、立领袖口及高密针织",
    washMain: "40°C 水洗 15 次不开边",
    washSub: "可控熔流无硬边",
    supplyForm: "整幅按 ㎡ / 门襟分切条",
    filterKeywords: "平板 滚筒 模切 整幅 门襟",
    summary: "精准控制熔融流动克重边界，实现无针孔平服折边与均匀手感。",
  },
  {
    id: "deco-film",
    name: "TPU 哑光装饰膜 · 特种饰面",
    englishName: "Matte TPU & Deco Overlay Film",
    categoryKey: "decoration-film",
    categoryTag: "装饰膜",
    equipTag: "高频",
    thicknessMain: "0.10–0.25",
    thicknessSub: "哑光 / 特种纹路",
    tempMain: "135–165",
    tempCaliber: "模压表面温（高频/平板）",
    selectionHook: "激光切口抗刮防翘",
    applicableFabrics: "户外软壳面布、胸袋框、防水拉链贴边",
    washMain: "耐水洗 15 次以上不翘边",
    washSub: "切口边缘抗刮擦",
    supplyForm: "卷装供应 / 按版型模切",
    filterKeywords: "高频 平板 模切 哑光 装饰",
    summary: "兼具哑光表面质感与强防泼水基材界面附着力，切口边缘抗揉搓耐折。",
  },
];

export const LAB_ARCHIVE_SAMPLE = {
  archiveNo: "EX-2026-084",
  statusLabel: "验证通过 · 可复产",
  title: "一布一档 · 实测确认样卡",
  fabricTitle: "40D 3L 硬壳 · PTFE 膜 + C0 防泼水",
  fabricMeta: "适用部位：肩缝 / 帽檐 / T 字交叉台阶",
  tapeTitle: "三层网布防水压胶带 · 0.30 × 20 mm",
  tapeMeta: "热风连续压胶机 · 20 mm 平口喷嘴",
  machineMeta: "喷嘴距 8 mm · 硅胶压轮均匀施压",
  processMetrics: [
    {
      label: "热风出口温度",
      value: "370 °C",
      window: "产线窗 360–380 °C",
      tone: "thermal" as const,
    },
    {
      label: "送带车速",
      value: "4.8 m/min",
      window: "产线窗 4.5–5.0 m/min",
      tone: "teal" as const,
    },
    {
      label: "压轮表压",
      value: "2.8 kgf",
      window: "0.28 MPa 参考口径",
      tone: "teal" as const,
    },
  ],
  testResults: [
    {
      standard: "ISO 811 耐静水压",
      target: "目标 ≥ 10,000 mmH₂O",
      measured: "12,400 mmH₂O",
      verdict: "直缝与 T 字台阶均无渗水",
    },
    {
      standard: "20 次机洗后水压",
      target: "目标 ≥ 8,000 mmH₂O",
      measured: "8,600 mmH₂O",
      verdict: "不起泡 / 不翘边 / 无渗胶",
    },
    {
      standard: "ISO 2411 剥离强度",
      target: "目标 ≥ 15.0 N/25mm",
      measured: "19.4 N/25mm",
      verdict: "基材内聚稳定，界面无脱胶",
    },
  ],
  footnote:
    "注：此卡为实测建档口径示例；大货投产前均会按实际面料缸差与产线机台热损耗复核参数窗口。",
} as const;

export interface LabProcessClip {
  id: string;
  code: string;
  title: string;
  duration: string;
  metrics: string;
  summary: string;
  posterSrc: string;
}

export const LAB_PROCESS_CLIPS: readonly LabProcessClip[] = [
  {
    id: "clip-seam",
    code: "实测工位 01",
    title: "热风过 T 字台阶实拍",
    duration: "00:12",
    metrics: "370 °C · 4.8 m/min · 2.8 kgf/cm²",
    summary: "展示交叉台阶处压轮跟随压力与胶层熔融包覆状态。",
    posterSrc: "/brand/products/mesh-seam-tape-detail.webp",
  },
  {
    id: "clip-hydro",
    code: "实测工位 02",
    title: "ISO 811 耐静水压加压实测",
    duration: "00:15",
    metrics: "目标 ≥ 10,000 mm · 实测 12,400 mmH₂O",
    summary: "连续加压至 12,400 mm 水柱，直缝与三通交界无水珠渗出。",
    posterSrc: "/brand/hero-seam-lab.webp",
  },
  {
    id: "clip-placket",
    code: "实测工位 03",
    title: "门襟无痕贴合与水洗剥离",
    duration: "00:10",
    metrics: "135 °C · 12s 保压 · 19.4 N/25mm",
    summary: "控制熔融流动边界，贴合平服不透胶，水洗 15 次不开边。",
    posterSrc: "/brand/products/placket-hot-melt-detail.webp",
  },
];
