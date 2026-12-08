export type InquiryTypeOption = "材料选型" | "申请样品" | "询价" | "面料测试" | "生产问题";

export const INQUIRY_TYPES: readonly InquiryTypeOption[] = [
  "材料选型",
  "申请样品",
  "询价",
  "面料测试",
  "生产问题",
];

export interface BuyerShortcut {
  id: string;
  eyebrow: string;
  title: string;
  desc: string;
  inquiryType: InquiryTypeOption;
}

export const BUYER_SHORTCUTS: readonly BuyerShortcut[] = [
  {
    id: "select",
    eyebrow: "开发中选型",
    title: "按面料选材料",
    desc: "告诉我们面料成分、涂层结构与水洗/水压目标，缩小可试样胶条范围。",
    inquiryType: "材料选型",
  },
  {
    id: "quote",
    eyebrow: "已有目标规格",
    title: "询价或找平替",
    desc: "已有参考样或目标规格（宽幅/厚度/颜色），快速核对替代方案与交期窗口。",
    inquiryType: "询价",
  },
  {
    id: "troubleshoot",
    eyebrow: "产线异常处理",
    title: "起泡开胶排查",
    desc: "实验样通过但产线不良？对照温/速/压差异定位根因并安排复测。",
    inquiryType: "生产问题",
  },
];

export interface SupplyCapability {
  label: string;
  value: string;
  note: string;
}

export const SUPPLY_CAPABILITIES: readonly SupplyCapability[] = [
  {
    label: "全品类覆膜",
    value: "7 大辅料分支",
    note: "网布 / 弹力布 / 纯 PU / 加强带 / 热熔膜 / 装饰膜",
  },
  {
    label: "工艺全记录",
    value: "6 项协同变量",
    note: "面料涂层 · 胶系 · 温度 · 速度时间 · 压力 · 设备",
  },
  {
    label: "灵活供货形态",
    value: "分切卷装 / 模切",
    note: "按客户指定宽幅分切供货，支持打样试贴到批量排产",
  },
  {
    label: "闭环可追溯",
    value: "实验 — 订单关联",
    note: "每次试样条件（EX）沉淀为确认方案，指导后续复产",
  },
];

export interface ApplicationScenario {
  id: string;
  title: string;
  badge: string;
  fabric: string;
  seamTarget: string;
  matchedSystem: string;
  categoryKey: "seam-tape" | "decoration-film" | "hot-melt";
  productSlug: string;
  gates: readonly string[];
  engineeringNote: string;
  inquiryType: InquiryTypeOption;
  defaultUseCase: string;
}

export const APPLICATION_SCENARIOS: readonly ApplicationScenario[] = [
  {
    id: "hardshell-3l",
    title: "2.5L / 3L 硬壳冲锋衣",
    badge: "核心防水",
    fabric: "高密尼龙 / 涤纶 + ePTFE / PU 微孔膜",
    seamTarget: "肩缝、帽檐、袖笼与 T 字交叉拼缝防水密封",
    matchedSystem: "三层网布防水压胶带（Tricot Mesh）",
    categoryKey: "seam-tape",
    productSlug: "mesh-seam-tape",
    gates: ["耐静水压水柱验证", "多次机洗烘干循环", "十字台阶位服帖过渡"],
    engineeringNote:
      "三层压胶的关键在于交叉台阶位的胶层流动填充，建议寄来含涂层与 DWR 防泼水整理的大货样布实测温压窗口。",
    inquiryType: "材料选型",
    defaultUseCase: "2.5L/3L 硬壳冲锋衣接缝防水压胶",
  },
  {
    id: "stretch-active",
    title: "四面弹 · 轻薄运动服",
    badge: "低模量高弹",
    fabric: "氨纶混纺四面弹 / 超轻 20D 防风尼龙",
    seamTarget: "弹性拼接缝、腋下活动区及包边加固",
    matchedSystem: "单面布 / 弹力布低温压胶条",
    categoryKey: "seam-tape",
    productSlug: "mesh-seam-tape",
    gates: ["多次拉伸回弹不断胶", "低温短时压合防起皱", "柔软无异物刮擦感"],
    engineeringNote:
      "弹力与超轻面料对高热和压轮张力高度敏感，通常需要配合低温激活体系与更短的热风接触窗口以防面布亮印皱缩。",
    inquiryType: "面料测试",
    defaultUseCase: "四面弹或轻薄运动服弹性接缝压胶",
  },
  {
    id: "placket-bond",
    title: "门襟 · 领口无痕贴合",
    badge: "无车缝结构",
    fabric: "衬衫梭织布 / 复合针织 / 防风风衣布",
    seamTarget: "无明线前门襟折边、立领定型、袖口及下摆",
    matchedSystem: "门襟热熔双面胶膜 / 低温热熔薄膜",
    categoryKey: "hot-melt",
    productSlug: "placket-hot-melt",
    gates: ["边缘平服无透胶发硬", "水洗/干洗循环后不开边", "平顺手感控制"],
    engineeringNote:
      "无痕门襟需同时兼顾胶膜克重与熔融流动边界：流动不足易开边，流动过度则可能透胶泛白，需按面料密度实测克重档位。",
    inquiryType: "申请样品",
    defaultUseCase: "门襟、领口及袖口无痕热熔贴合",
  },
  {
    id: "zipper-deco",
    title: "防水拉链 · 胸袋装饰",
    badge: "外观与补强",
    fabric: "户外软壳面料 / 复合防泼水功能面布",
    seamTarget: "激光切口口袋边框、防水拉链压边与视觉徽章框",
    matchedSystem: "哑光装饰膜 / 特种激光饰面胶膜",
    categoryKey: "decoration-film",
    productSlug: "matte-decoration-film",
    gates: ["表面细腻均匀哑光感", "切口边角抗揉搓不翘边", "高频压合色差稳定"],
    engineeringNote:
      "口袋与拉链周边常伴随激光切割和多次折弯，试样时应同步测试带防泼水涂层面的界面剥离表现与表面抗划伤度。",
    inquiryType: "申请样品",
    defaultUseCase: "防水拉链压边与口袋切口装饰补强",
  },
];

export const PROCESS_STEPS = [
  {
    step: "01",
    title: "接收真实工况",
    detail: "收集面料成分、DWR/涂层信息、部位结构与成衣检测标准。",
  },
  {
    step: "02",
    title: "匹配候选胶系",
    detail: "按弹性、厚度与激活温度区间，从七大辅料体系中筛选候选型号。",
  },
  {
    step: "03",
    title: "实验条件记录",
    detail: "用客户来料试压，锁定温度、风速、压力、时间及对应压胶机台。",
  },
  {
    step: "04",
    title: "方案确认定型",
    detail: "生成附真实测试判定的确认方案，并留存可线上查阅的确认依据。",
  },
  {
    step: "05",
    title: "批次交付跟进",
    detail: "订单、采购、分批发货与后续产线异常在同一档案链上持续闭环。",
  },
] as const;

export const LAB_COMPARISON_ROWS = [
  {
    dimension: "选型决策依据",
    traditional: "只看通用样本表挑一个“推荐型号”，忽略布面 DWR 与膜层差异。",
    yifanda: "先收集面料、涂层、设备与测试标准，用真实来料试压后再锁定体系。",
  },
  {
    dimension: "参数交接口径",
    traditional: "口头反馈“180度可以粘”，产线更换机台或加速后大面积起泡。",
    yifanda: "固化“温度 × 时间/车速 × 压力 × 设备”完整记录，换机台可快速换算对照。",
  },
  {
    dimension: "售后问题追溯",
    traditional: "出现剥离或渗水后难以复原当时样布、压胶批次与测试基准。",
    yifanda: "实验编号（EX）、确认方案、订单批次与异常单全部串联追溯，定位真因。",
  },
] as const;

export const PREFAB_SCENARIO_HASH = "#contact";
