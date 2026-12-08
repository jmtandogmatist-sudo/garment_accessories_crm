export interface PublishLeakRisk {
  level: "high" | "warn";
  label: string;
  sample: string;
}

interface RiskRule {
  level: "high" | "warn";
  label: string;
  pattern: RegExp;
}

const RISK_RULES: readonly RiskRule[] = [
  {
    level: "high",
    label: "内部业务单号",
    pattern: /\b(?:SO|PO|PI|EX|IN|ST)-\d[A-Z0-9-]*\b/i,
  },
  {
    level: "high",
    label: "成本/加价术语",
    pattern: /(?:进价|采购价|价格表价|表价|加价系数|默认系数|毛利率?|返点|折扣率)/,
  },
  {
    level: "high",
    label: "疑似手机号",
    pattern: /(?<!\d)1[3-9]\d{9}(?!\d)/,
  },
  {
    level: "high",
    label: "往来方/联系人称谓",
    pattern: /(?:供应商|客户名称|收货工厂|反馈人)/,
  },
  {
    level: "warn",
    label: "具体计价金额",
    pattern: /\d+(?:\.\d+)?\s*元\/(?:㎡|平米|平方米|米)/,
  },
];

/**
 * 扫描待发布草稿中是否残留内部成本、系数、业务单号或个人联系方式，
 * 辅助管理员在点击“发布到官网”前完成公私域脱敏复核。
 */
export function detectPublishLeakRisks(input: {
  title?: string | null;
  tag?: string | null;
  summary?: string | null;
  body?: string | null;
}): PublishLeakRisk[] {
  const combined = [input.title, input.tag, input.summary, input.body]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join("\n");

  if (!combined) return [];

  const risks: PublishLeakRisk[] = [];
  for (const rule of RISK_RULES) {
    const match = combined.match(rule.pattern);
    if (match?.[0]) {
      risks.push({
        level: rule.level,
        label: rule.label,
        sample: match[0],
      });
    }
  }
  return risks;
}
