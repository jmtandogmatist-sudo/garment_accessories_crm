import { Decimal } from "@prisma/client/runtime/index-browser";
import type { Prisma } from "@prisma/client";

export type Money = number | string | Prisma.Decimal;

export function decimal(value: Money = 0) {
  return new Decimal(value.toString());
}

export function cents(value: Money) {
  return decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function unitPrice(value: Money) {
  return decimal(value).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
}

export function lineAmount(qty: number, unit: string, price: Money, metersPerRoll: number | null) {
  return cents(decimal(qty).times(unit === "盘" ? metersPerRoll || 100 : 1).times(unitPrice(price)));
}

export function sumMoney(values: Iterable<Money>) {
  let total = decimal();
  for (const value of values) total = total.plus(value);
  return total;
}

/** Round the cumulative amount, then subtract prior cents so all batches sum to the order total. */
export function batchAmount(total: Money, ordered: number, prior: Money, quantity: number) {
  if (!ordered) return decimal();
  const valueAt = (qty: Money) => cents(decimal(total).times(qty).div(ordered));
  return valueAt(decimal(prior).plus(quantity)).minus(valueAt(prior));
}
