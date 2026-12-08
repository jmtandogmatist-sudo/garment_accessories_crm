import { Decimal } from "@prisma/client/runtime/index-browser";
import type { Prisma } from "@prisma/client";
import { cents, decimal, sumMoney, unitPrice, type Money } from "./money";

export type OrderCostItemInput = {
  id: number;
  qty: number;
  unit: string;
  meters: number | null;
  amount: Money;
  listPrice: Money | null;
  markup: number | null;
};

export type PurchaseCostInput = {
  status: string;
  items: {
    orderItemId: number | null;
    unitCost: Money | null;
    arrivedQty: number;
  }[];
};

export type OrderItemCostDetail = {
  unitCost: string | null;
  source: "purchase" | "list" | "none";
  lineCost: Prisma.Decimal | null;
};

export type OrderFinancialMetrics = {
  total: Prisma.Decimal;
  cost: Prisma.Decimal | null;
  margin: Prisma.Decimal | null;
  marginPct: string | null;
  costKnown: boolean;
  itemCosts: Record<number, OrderItemCostDetail>;
};

/**
 * 订单明细与毛利汇总（全量使用 Decimal 精确计算，严禁 JS Number 浮点累加）。
 * 非成本权限角色调用时传入 canSeeCost=false，直接剥离成本、进价与毛利计算。
 */
export function computeOrderMetrics(params: {
  items: OrderCostItemInput[];
  purchases: PurchaseCostInput[];
  canSeeCost: boolean;
  isReturn: boolean;
}): OrderFinancialMetrics {
  const total = cents(sumMoney(params.items.map((it) => it.amount)));
  if (!params.canSeeCost || params.isReturn) {
    return {
      total,
      cost: null,
      margin: null,
      marginPct: null,
      costKnown: false,
      itemCosts: {},
    };
  }

  const livePurchases = params.purchases.filter((p) => p.status !== "已作废");
  const itemCosts: Record<number, OrderItemCostDetail> = {};
  const knownLineCosts: Prisma.Decimal[] = [];
  let costKnown = true;

  for (const it of params.items) {
    const basis = it.unit === "盘" ? (it.meters ?? 0) : it.qty;
    const pi = livePurchases
      .flatMap((p) => p.items)
      .find((x) => x.orderItemId === it.id && x.unitCost != null);

    if (pi && pi.unitCost != null) {
      const uc = unitPrice(pi.unitCost);
      const lineCost = cents(uc.times(decimal(basis)));
      knownLineCosts.push(lineCost);
      itemCosts[it.id] = {
        unitCost: pi.unitCost.toString(),
        source: "purchase",
        lineCost,
      };
    } else if (it.listPrice != null) {
      const lp = unitPrice(it.listPrice);
      const lineCost = cents(lp.times(decimal(basis)));
      knownLineCosts.push(lineCost);
      itemCosts[it.id] = {
        unitCost: it.listPrice.toString(),
        source: "list",
        lineCost,
      };
    } else {
      costKnown = false;
      itemCosts[it.id] = {
        unitCost: null,
        source: "none",
        lineCost: null,
      };
    }
  }

  const cost = cents(sumMoney(knownLineCosts));
  const margin = costKnown ? total.minus(cost) : null;
  const marginPct =
    costKnown && margin && total.gt(0)
      ? margin.div(total).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1)
      : null;

  return {
    total,
    cost,
    margin,
    marginPct,
    costKnown,
    itemCosts,
  };
}
