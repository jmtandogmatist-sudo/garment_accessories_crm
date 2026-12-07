import { expandModelCodes } from "./codes";
import { round } from "./pricing";

/**
 * 跨供应商统一的服装辅料行业标准大类（固定顺序）。
 * 彻底取代“雅寅报价单”来源名与各供应商零散 Excel 工作表名。
 */
export const STANDARD_CATEGORIES = [
  {
    key: "三层网布胶带",
    short: "三层网布",
    summary: "3L 经编网布 / 7D·10D 超轻 / 高水压 / 鞋材军工",
    tone: "bg-[#E6F6F6] text-[#0B5A62] border-[#00A6A6]/25",
  },
  {
    key: "单面布·弹力布胶带",
    short: "单面布/弹力布",
    summary: "单面布 / 四面弹 / 超细四面弹 / 直纹弹力 / 柔丝纺",
    tone: "bg-sky-50 text-sky-800 border-sky-200/80",
  },
  {
    key: "纯PU·复合PU胶带",
    short: "纯PU/复合PU",
    summary: "透明 / 磨砂 / 雾面 / 印花 / 专色复合PU热封胶带",
    tone: "bg-indigo-50 text-indigo-800 border-indigo-200/80",
  },
  {
    key: "半PU·PVC·EVA胶带",
    short: "半PU/PVC/EVA",
    summary: "柠檬酸半PU / PVC / EVA / PE 热封胶带",
    tone: "bg-amber-50 text-amber-800 border-amber-200/80",
  },
  {
    key: "加强带",
    short: "加强带",
    summary: "常规加强带 / 高弹加强带 / 牵带补强",
    tone: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  },
  {
    key: "热熔双面胶·单面胶",
    short: "热熔胶膜/双面胶",
    summary: "整幅按㎡计价：热熔双面胶、热熔单面胶及复合织物胶膜",
    tone: "bg-violet-50 text-violet-800 border-violet-200/80",
  },
  {
    key: "装饰膜·特种带",
    short: "装饰膜/特种",
    summary: "彩色PU装饰胶带及其他特种辅料",
    tone: "bg-rose-50 text-rose-800 border-rose-200/80",
  },
] as const;

export type StandardCategoryKey = (typeof STANDARD_CATEGORIES)[number]["key"];

export const STANDARD_CATEGORY_KEYS: readonly string[] = STANDARD_CATEGORIES.map((c) => c.key);

export function categoryMeta(key: string | null | undefined) {
  return STANDARD_CATEGORIES.find((c) => c.key === key) ?? STANDARD_CATEGORIES[STANDARD_CATEGORIES.length - 1];
}

export function categoryOrder(key: string | null | undefined): number {
  const idx = STANDARD_CATEGORIES.findIndex((c) => c.key === key);
  return idx >= 0 ? idx : STANDARD_CATEGORIES.length;
}

const COLOR_SWATCHES: Record<string, string> = {
  白色: "#FFFFFF",
  黑色: "#1E293B",
  银色: "#CBD5E1",
  银灰色: "#94A3B8",
  深银色: "#64748B",
  灰色: "#94A3B8",
  桔红色: "#F97316",
  橙红色: "#F97316",
  砖红色: "#B91C1C",
  红色: "#DC2626",
  黄色: "#EAB308",
  蓝色: "#2563EB",
  透明: "linear-gradient(135deg,#F8FAFC 45%,#CBD5E1 55%)",
};

export function colorSwatchStyle(label: string | null | undefined): string | null {
  if (!label) return null;
  const k = label.replace(/\s+/g, "");
  return COLOR_SWATCHES[k] ?? null;
}

const COLOR_WORD_RE = /^(白色|黑色|银色|银灰色|深银色|桔红色|橙红色|砖红色|黄色|红色|蓝色|灰色|透明)$/;

export function inferStandardCategory(input: {
  name: string;
  category?: string | null;
  pricingUnit?: string | null;
}): StandardCategoryKey {
  const text = `${input.name} ${input.category ?? ""}`.normalize("NFKC").toUpperCase();
  if (input.pricingUnit === "平方米" || /双面胶|热熔单面胶|热熔膜|牛津布单面胶|加织物单面胶|加网衬单面胶|加PU单面胶/.test(text)) {
    return "热熔双面胶·单面胶";
  }
  if (/装饰胶带|装饰膜/.test(text)) return "装饰膜·特种带";
  if (/加强带|牵带/.test(text)) return "加强带";
  if (/半\s*PU|PVC|EVA|PE\s*胶带/.test(text)) return "半PU·PVC·EVA胶带";
  if (/单面布|四面弹|弹力布|柔丝纺|雪纺/.test(text)) return "单面布·弹力布胶带";
  if (/三层|网布|7D尼龙|10D鱼鳞纹|军工专用/.test(text)) return "三层网布胶带";
  if (/PU/.test(text)) return "纯PU·复合PU胶带";
  return "装饰膜·特种带";
}

export function buildSearchableModelCodes(
  name: string,
  modelRange: string | null | undefined,
  supplierName?: string | null,
): string {
  const codes = new Set<string>();
  const isYayin = /雅寅/.test(supplierName ?? "") || /\bY-\d/i.test(`${name} ${modelRange ?? ""}`);

  for (const src of [modelRange ?? "", name]) {
    for (const c of expandModelCodes(src)) {
      codes.add(c);
      if (isYayin && /^\d+[A-Z]*$/.test(c)) codes.add(`Y-${c}`);
    }
    const norm = src.normalize("NFKC").toUpperCase();
    // 识别 "42/43系列"、"40系列"
    for (const m of norm.matchAll(/(\d{2,3}(?:\/\d{2,3})*)\s*系列/g)) {
      for (const n of m[1].split("/")) {
        if (!n) continue;
        codes.add(n);
        codes.add(`${n}系列`);
        if (isYayin) codes.add(`Y-${n}`);
      }
    }
    // 识别显式 Y- / MC- 编号
    for (const m of norm.matchAll(/\b([A-Z]{1,4}-\d+[A-Z0-9]*)\b/g)) {
      codes.add(m[1]);
    }
  }

  return [...codes].join(" ");
}

/** 格式化给人类阅读的型号范围（不改写数据库里的原始 modelRange，保证报价单重导匹配） */
export function formatModelRange(
  modelRange: string | null | undefined,
  rawName?: string,
  supplierName?: string | null,
): string {
  const raw = (modelRange ?? "").normalize("NFKC").trim();
  const isYayin = /雅寅/.test(supplierName ?? "");

  if (!raw || raw === (rawName ?? "").normalize("NFKC").trim()) {
    // 处理雅寅原始把整句名称塞进 modelRange 的情况
    if (/42\/43系列/.test(raw)) return "42 / 43 系列";
    if (/40系列/.test(raw)) return "40 系列";
    if (/406\/407\/408/.test(raw)) return isYayin ? "Y-406 / 407 / 408" : "406 / 407 / 408";
  }

  if (!raw) return "—";

  return raw
    .replace(/\s*至\s*/g, " ~ ")
    .replace(/\.+\/+/g, " / ")
    .replace(/[，,、]+/g, " / ")
    .replace(/\s*\/\s*/g, " / ")
    .replace(/\b([A-Z]+-\d+[A-Z0-9]*)\s+(?=[A-Z]+-\d)/g, "$1 / ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export type NormalizedSeriesProfile = {
  displayName: string;
  standardCategory: StandardCategoryKey;
  modelCodes: string;
  familyKey: string;
  variantLabel: string | null;
  tags: string | null;
};

/**
 * 清洗并规范化单条产品系列的展示名称、统一大类、展开型号索引、同族收敛键与工艺特性标签。
 */
export function normalizeSeriesProfile(input: {
  name: string;
  category?: string | null;
  modelRange?: string | null;
  pricingUnit?: string | null;
  notes?: string | null;
  supplierName?: string | null;
}): NormalizedSeriesProfile {
  const rawNorm = input.name.normalize("NFKC").replace(/\s+/g, " ").trim();
  const standardCategory = inferStandardCategory(input);
  const modelCodes = buildSearchableModelCodes(input.name, input.modelRange, input.supplierName);
  const tags = new Set<string>();

  let working = rawNorm;
  let variantLabel: string | null = null;

  // 1. 提取前导括号颜色变体，如 "(黄   色)复合PU热封胶带" -> variant="黄色", working="复合PU热封胶带"
  const leadParen = working.match(/^\(\s*([^()]{1,10})\s*\)\s*(.+)$/);
  if (leadParen) {
    const inner = leadParen[1].replace(/\s+/g, "");
    if (COLOR_WORD_RE.test(inner)) {
      variantLabel = inner;
      working = leadParen[2].trim();
    }
  }

  // 2. 提取前导颜色 EVA 胶带，如 "透明EVA 胶带" / "蓝色EVA 胶带" / "红色EVA 胶带"
  const evaColor = working.match(/^(透明|蓝色|红色|白色|黑色)\s*EVA\s*胶带$/i);
  if (evaColor) {
    variantLabel = evaColor[1];
    working = "EVA热封胶带";
  }

  // 3. 识别雅寅与常见行业命名里的特性标签
  if (/高水压/.test(rawNorm)) tags.add("高水压");
  if (/7D尼龙/i.test(rawNorm)) tags.add("7D尼龙");
  if (/10D鱼鳞纹/i.test(rawNorm)) tags.add("10D鱼鳞纹");
  if (/超细四面弹/.test(rawNorm)) tags.add("超细四面弹");
  else if (/四面弹/.test(rawNorm)) tags.add("四面弹");
  if (/直纹弹力/.test(rawNorm)) tags.add("直纹弹力");
  if (/柔丝纺/.test(rawNorm)) tags.add("柔丝纺");
  if (/可特/.test(rawNorm)) tags.add("经编可特");
  if (/鞋材专用/.test(rawNorm)) tags.add("鞋材专用");
  if (/军工专用/.test(rawNorm)) tags.add("军工专用");
  if (/高弹/.test(rawNorm)) tags.add("高弹");
  if (/磨[砂纱]/.test(rawNorm)) tags.add("磨砂");
  if (/雾面/.test(rawNorm) && !/Y-21/.test(rawNorm)) tags.add("雾面");
  if (/印花/.test(rawNorm)) tags.add("印花");
  if (/黑白灰/.test(rawNorm)) tags.add("黑/白/灰");
  else if (/黑白色/.test(rawNorm)) tags.add("黑/白色");
  if (/彩色/.test(rawNorm)) tags.add("彩色");
  if (/低温/.test(rawNorm)) tags.add("低温");
  if (/硬胶/.test(rawNorm)) tags.add("硬胶");
  if (/防泼水/.test(rawNorm)) tags.add("防泼水");
  if (/亮胶/.test(rawNorm)) tags.add("亮胶");
  if (/加网衬/.test(rawNorm)) tags.add("加网衬");
  if (/加织物/.test(rawNorm)) tags.add("加织物");
  if (/牛津布/.test(rawNorm)) tags.add("牛津布");
  if (/春亚纺/.test(rawNorm)) tags.add("春亚纺");
  if (/透明.*雾面.*高透/.test(rawNorm)) {
    tags.add("Y-208透明");
    tags.add("Y-21雾面");
    tags.add("Y-209高透");
  }

  // 4. 清洗冗余型号与混乱格式，生成干净可读的 displayName
  let displayName = working
    .replace(/磨纱/g, "磨砂")
    .replace(/\b(PVC|EVA|PE)\s+胶带/gi, "$1胶带")
    .replace(/彩色PU装饰胶带\s*\/\s*PU装饰胶带/i, "彩色PU装饰胶带")
    // 清理嵌入的 "Y-208(透明), Y-21(雾面), Y-209(高透)" 整段
    .replace(/\s*Y-\d+[A-Z]*\s*\([^)]+\)(?:\s*[,，]\s*Y-\d+[A-Z]*\s*\([^)]+\))*/gi, "")
    // 清理括号内型号 "(Y-422鞋材专用)" -> "（鞋材专用）"
    .replace(/\s*\(\s*Y-\d+[A-Z]*\s*([^)]+)\)/gi, "（$1）")
    // 清理独立型号片段 "Y-351A, 352A, 354A" / "Y-821/Y-825" / "Y-483/484" / "Y-368"
    .replace(/\s*Y-\d+[A-Z]*(?:\s*[/,，]\s*(?:Y-)?\d+[A-Z]*)*(?=\s|$|[^\dA-Z])/gi, " ")
    // 统一括号为中文全角且先收敛空格
    .replace(/\s*\(\s*/g, "（")
    .replace(/\s*\)\s*/g, "）")
    .replace(/\s+/g, " ")
    .trim()
    // 清理 "Y-46黑白灰 弹力布胶带" 剥离型号后残留的 "黑白灰 "
    .replace(/^黑白灰\s+/, "")
    .replace(/^黑白色(?=复合纯PU)/, "复合纯PU胶带（黑/白色）__DONE__")
    .replace(/__DONE__.*$/, "")
    // 清理 "三层带（鞋材专用）" -> "三层网布带（鞋材专用）"
    .replace(/^三层带（鞋材专用）$/, "三层网布带（鞋材专用）")
    // 清理 "406/407/408军工专用"
    .replace(/^406\/407\/408军工专用$/, "三层带（军工专用）")
    // 清理 "三层带42/43系列（可特）"
    .replace(/^三层带42\/43系列（可特）$/, "三层网布带（42/43 可特）")
    // 清理 "直纹弹力布40系列"
    .replace(/^直纹弹力布40系列$/, "直纹弹力布胶带（40系列）")
    // 剥离型号后补齐完整中文品类后缀
    .replace(/^7D尼龙$/i, "7D尼龙三层胶带")
    .replace(/^柔丝纺$/, "柔丝纺胶带")
    .replace(/^(磨砂纯PU|雾面复合纯PU|印花复合纯PU|复合纯PU)$/i, "$1胶带")
    .trim();

  if (!displayName) displayName = rawNorm;

  // 5. 同族收敛键：同类产品（尤其带颜色前缀的主+子系列、或同供应商同计价单位同规范名）共享 familyKey
  const familyKey = `${displayName}|${input.pricingUnit ?? "米"}`;

  return {
    displayName,
    standardCategory,
    modelCodes,
    familyKey,
    variantLabel,
    tags: tags.size ? [...tags].join(",") : null,
  };
}

/**
 * 提取非默认、值得在列表页一眼注意的计价/业务规则徽章（过滤掉满屏重复的 100米/盘）。
 */
export type RuleBadge = {
  label: string;
  tone: "amber" | "teal" | "rose" | "slate";
  detail?: string;
};

export function extractRuleHighlights(s: {
  pricingUnit: string;
  minWidth: number | null;
  metersPerRoll: number | null;
  notes: string | null;
  fullWidthCount: number;
}): RuleBadge[] {
  const badges: RuleBadge[] = [];
  if (s.minWidth) {
    badges.push({
      label: `起算 ≥${s.minWidth}mm`,
      tone: "amber",
      detail: `宽度低于 ${s.minWidth}mm 统一按 ${s.minWidth}mm 计价`,
    });
  }
  if (s.pricingUnit === "米" && s.metersPerRoll && s.metersPerRoll !== 100) {
    badges.push({
      label: `${s.metersPerRoll}米/盘`,
      tone: "slate",
      detail: `非标准盘长：每盘 ${s.metersPerRoll} 米`,
    });
  }
  if (s.fullWidthCount > 0) {
    badges.push({
      label: "支持整幅推算",
      tone: "teal",
      detail: `已维护 ${s.fullWidthCount} 个厚度的整幅价，可自动推算非标宽度`,
    });
  }
  const notes = s.notes?.trim() ?? "";
  if (notes) {
    if (/起订量|MOQ/i.test(notes)) {
      const m = notes.match(/起订量\s*([0-9,]+\s*米?)/);
      badges.push({ label: m ? `起订 ${m[1]}` : "有起订量", tone: "rose", detail: notes });
    }
    if (/开版|版费/.test(notes)) {
      badges.push({ label: "需开版费", tone: "rose", detail: notes });
    }
    if (/上调|加\s*\d|防泼水.*加|定位膜/.test(notes)) {
      badges.push({ label: "工艺加价规则", tone: "amber", detail: notes });
    } else if (!badges.some((b) => b.detail === notes) && !/^以上低于\d+/.test(notes) && notes.length > 6) {
      badges.push({ label: "含附加说明", tone: "slate", detail: notes });
    }
  }
  return badges;
}

export type PriceSummary = {
  count: number;
  minPrice: number | null;
  maxPrice: number | null;
  thicknesses: number[];
  widths: number[];
  widthLabels: string[];
  hasNoTax: boolean;
  thicknessSummary: string;
  widthSummary: string;
};

/**
 * 汇总系列的规格覆盖与价格区间。
 * 注意权限隔离：非成本角色传入的 multiplier = defaultMarkup，直接输出参考售价区间，绝不暴露成本表价。
 */
export function summarizeSeriesPrices(
  prices: { thickness: number; width: number | null; widthLabel?: string | null; priceTax: number; priceNoTax: number | null }[],
  pricingUnit: string,
  multiplier = 1,
): PriceSummary {
  const thicknesses = [...new Set(prices.map((p) => p.thickness).filter((t) => t > 0))].sort((a, b) => a - b);
  const widths = [...new Set(prices.map((p) => p.width).filter((w): w is number => w != null && w > 0))].sort((a, b) => a - b);
  const widthLabels = [...new Set(prices.map((p) => p.widthLabel?.trim()).filter((v): v is string => !!v))];
  const values = prices.map((p) => round(p.priceTax * multiplier, 3)).filter((v) => v > 0);
  const minPrice = values.length ? Math.min(...values) : null;
  const maxPrice = values.length ? Math.max(...values) : null;

  const thicknessSummary =
    thicknesses.length === 0
      ? ""
      : thicknesses.length === 1
        ? `${thicknesses[0]}mm`
        : `${thicknesses[0]}–${thicknesses[thicknesses.length - 1]}mm`;

  let widthSummary = "";
  if (pricingUnit === "平方米") {
    widthSummary = widthLabels.length ? `幅宽 ${widthLabels[0]}` : "整幅";
  } else if (widths.length === 1) {
    widthSummary = `宽 ${widths[0]}mm`;
  } else if (widths.length > 1) {
    widthSummary = `宽 ${widths[0]}–${widths[widths.length - 1]}mm`;
  }

  return {
    count: prices.length,
    minPrice,
    maxPrice,
    thicknesses,
    widths,
    widthLabels,
    hasNoTax: prices.some((p) => p.priceNoTax != null),
    thicknessSummary,
    widthSummary,
  };
}

export type FamilyMember = {
  id: number;
  supplierId: number;
  familyKey: string;
  variantLabel: string | null;
  priceCount: number;
  cleanModelRange: string;
};

export type SeriesFamily<T extends FamilyMember> = {
  key: string;
  primary: T;
  variants: T[];
};

/**
 * 将同一供应商下共享 familyKey 的系列收敛为“主系列 + 可展开变体子项”。
 * 选主策略：优先无 variantLabel 的基础款，其次价格条数最多，再次 ID 最小。
 */
export function groupSeriesIntoFamilies<T extends FamilyMember>(list: T[]): SeriesFamily<T>[] {
  const buckets = new Map<string, T[]>();
  for (const item of list) {
    const key = `${item.supplierId}::${item.familyKey}`;
    const arr = buckets.get(key);
    if (arr) arr.push(item);
    else buckets.set(key, [item]);
  }

  const out: SeriesFamily<T>[] = [];
  for (const [key, members] of buckets) {
    if (members.length === 1) {
      out.push({ key, primary: members[0], variants: [] });
      continue;
    }
    const sorted = [...members].sort((a, b) => {
      const aBase = a.variantLabel ? 1 : 0;
      const bBase = b.variantLabel ? 1 : 0;
      if (aBase !== bBase) return aBase - bBase;
      if (b.priceCount !== a.priceCount) return b.priceCount - a.priceCount;
      return a.id - b.id;
    });
    const [primary, ...variants] = sorted;
    out.push({ key, primary, variants });
  }
  return out;
}

/** 供应商短名称（用于跨供应商同品类视图下紧凑展示） */
export function shortSupplierName(name: string): string {
  return name
    .replace(/（名称待补充）|\(名称待补充\)/g, "")
    .replace(/江门市|有限公司|新材料/g, "")
    .trim() || name;
}
