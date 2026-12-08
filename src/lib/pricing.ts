// 纯函数：价格计算。前端录单和后端都用这一份逻辑。

import { Decimal } from "@prisma/client/runtime/index-browser";
import { decimal, lineAmount } from "./money";

export type PriceRow = {
  thickness: number;
  width: number | null;
  priceTax: number | { toString(): string };
  priceNoTax: number | { toString(): string } | null;
};

export type SeriesPriceInfo = {
  id: number;
  pricingUnit: string; // 米 / 平方米
  minWidth: number | null;
  metersPerRoll: number | null;
  defaultMarkup: number;
  prices: PriceRow[];
  fullWidths: { thickness: number; pricePerSqm: number | { toString(): string } }[];
};

export type ListPriceResult = {
  price: number; // 价格表价（按含税/不含税选择）
  source: "价格表" | "最小宽度计价" | "整幅价推算" | "无";
  note?: string;
};

const eq = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const toDec = (v: number | { toString(): string } | null | undefined) =>
  decimal(typeof v === "number" ? v : v?.toString());
export const round = (n: number, d = 3) =>
  decimal(n).toDecimalPlaces(d, Decimal.ROUND_HALF_UP).toNumber();

/** 系列中含税价 / 不含税价的平均比例，用来从不含税推算含税 */
function taxRatio(s: SeriesPriceInfo) {
  const pairs = s.prices.filter((p) => Number(p.priceNoTax) > 0);
  if (!pairs.length) return decimal(1);
  let sum = decimal(0);
  for (const p of pairs) {
    sum = sum.plus(toDec(p.priceTax).div(toDec(p.priceNoTax!)));
  }
  return sum.div(decimal(pairs.length));
}

export function lookupListPrice(
  s: SeriesPriceInfo,
  thickness: number | null,
  width: number | null,
  taxIncluded: boolean,
): ListPriceResult {
  const pick = (p: PriceRow) => Number(taxIncluded ? p.priceTax : p.priceNoTax ?? p.priceTax);
  if (thickness == null) return { price: 0, source: "无" };

  // 整幅产品（按平方米计价，没有宽度）
  if (s.pricingUnit === "平方米") {
    const p = s.prices.find((x) => eq(x.thickness, thickness));
    return p ? { price: pick(p), source: "价格表" } : { price: 0, source: "无" };
  }
  if (width == null) return { price: 0, source: "无" };

  let w = width;
  let source: ListPriceResult["source"] = "价格表";
  if (s.minWidth && width < s.minWidth) {
    w = s.minWidth;
    source = "最小宽度计价";
  }
  const exact = s.prices.find((x) => eq(x.thickness, thickness) && x.width != null && eq(x.width, w));
  if (exact) return { price: pick(exact), source, note: source === "最小宽度计价" ? `低于 ${s.minWidth}mm 按 ${s.minWidth}mm 计价` : undefined };

  // 非标宽度：整幅价 × 宽度
  const fw = s.fullWidths.find((x) => eq(x.thickness, thickness));
  if (fw) {
    const noTax = toDec(fw.pricePerSqm).times(decimal(w)).div(1000);
    const price = taxIncluded ? noTax.times(taxRatio(s)) : noTax;
    return { price: price.toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber(), source: "整幅价推算", note: `整幅 ${fw.pricePerSqm} 元/㎡ × ${w}mm` };
  }
  // 没有整幅价：用同厚度相邻宽度按比例推算
  const same = s.prices.filter((x) => eq(x.thickness, thickness) && x.width);
  if (same.length) {
    let perMmSum = decimal(0);
    for (const x of same) {
      perMmSum = perMmSum.plus(decimal(pick(x)).div(decimal(x.width as number)));
    }
    const perMm = perMmSum.div(decimal(same.length));
    return { price: perMm.times(decimal(w)).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber(), source: "整幅价推算", note: "按同厚度每毫米均价推算" };
  }
  return { price: 0, source: "无" };
}

export function toMeters(qty: number, unit: string, metersPerRoll: number | null) {
  if (unit === "米") return qty;
  if (unit === "盘") return qty * (metersPerRoll || 100);
  return null;
}

/** 计价数量：按盘下单时换算成米再乘单价 */
export function amountOf(qty: number, unit: string, price: number, metersPerRoll: number | null) {
  return lineAmount(qty, unit, price, metersPerRoll).toNumber();
}

export function effectiveMarkup(seriesDefault: number, customerOverride?: number | null) {
  return customerOverride ?? seriesDefault;
}
