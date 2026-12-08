import { Decimal } from "@prisma/client/runtime/index-browser";
import { decimal, type Money } from "./money";

export interface MatrixPriceInput {
  id: number;
  thickness: number;
  width: number | null;
  widthLabel: string | null;
  priceTax: Money;
  priceNoTax: Money | null;
}

export interface MatrixColumn {
  key: string;
  width: number | null;
  label: string;
}

export interface MatrixCell {
  id: number;
  /** 仅成本角色有值；非成本角色恒为 null */
  priceTax: string | null;
  /** 仅成本角色有值；非成本角色恒为 null */
  priceNoTax: string | null;
  /** 非成本角色可见的含税参考售价（表价 × 默认系数）；成本角色为 null 以免混肴 */
  refPriceTax: number | null;
}

export interface PriceMatrixResult {
  thicknesses: number[];
  columns: MatrixColumn[];
  cells: Record<string, MatrixCell>;
}

export function matrixCellKey(thickness: number, colKey: string) {
  return `${thickness}|${colKey}`;
}

/**
 * 构建“厚度 × 宽度/幅宽”二维价格矩阵。
 * 严格按 canSeeCost 脱敏：非成本角色仅生成 refPriceTax，不附带原始含税/不含税表价。
 */
export function buildPriceMatrix(params: {
  prices: MatrixPriceInput[];
  pricingUnit: string;
  defaultMarkup: number;
  canSeeCost: boolean;
}): PriceMatrixResult {
  const { prices, pricingUnit, defaultMarkup, canSeeCost } = params;
  const thicknesses = [...new Set(prices.map((p) => p.thickness))].sort((a, b) => a - b);

  const colMap = new Map<string, MatrixColumn>();
  for (const p of prices) {
    const colKey =
      pricingUnit === "米"
        ? p.width != null
          ? `w:${p.width}`
          : `lbl:${p.widthLabel ?? "整幅"}`
        : `lbl:${p.widthLabel ?? "整幅"}`;
    if (!colMap.has(colKey)) {
      const label =
        pricingUnit === "米"
          ? p.width != null
            ? `${p.width}mm`
            : p.widthLabel ?? "整幅"
          : p.widthLabel ?? "整幅";
      colMap.set(colKey, { key: colKey, width: p.width, label });
    }
  }

  const columns = [...colMap.values()].sort((a, b) => {
    if (a.width != null && b.width != null) return a.width - b.width;
    if (a.width != null) return -1;
    if (b.width != null) return 1;
    return a.label.localeCompare(b.label, "zh-CN");
  });

  const cells: Record<string, MatrixCell> = {};
  const markupDec = decimal(defaultMarkup);

  for (const p of prices) {
    const colKey =
      pricingUnit === "米"
        ? p.width != null
          ? `w:${p.width}`
          : `lbl:${p.widthLabel ?? "整幅"}`
        : `lbl:${p.widthLabel ?? "整幅"}`;
    const key = matrixCellKey(p.thickness, colKey);
    if (canSeeCost) {
      cells[key] = {
        id: p.id,
        priceTax: p.priceTax.toString(),
        priceNoTax: p.priceNoTax?.toString() ?? null,
        refPriceTax: null,
      };
    } else {
      cells[key] = {
        id: p.id,
        priceTax: null,
        priceNoTax: null,
        refPriceTax: decimal(p.priceTax)
          .times(markupDec)
          .toDecimalPlaces(3, Decimal.ROUND_HALF_UP)
          .toNumber(),
      };
    }
  }

  return { thicknesses, columns, cells };
}
