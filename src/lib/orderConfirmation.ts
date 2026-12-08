import "server-only";
import type { Prisma } from "@prisma/client";
import { COMPANY } from "./company";
import { sumMoney } from "./money";

export const confirmationFields = {
  id: true, no: true, status: true, styleNo: true, poNo: true, dueDate: true, shipMode: true, settlement: true,
  taxIncluded: true, madeAt: true, receivedAt: true, confirmSentAt: true, confirmedAt: true, confirmedBy: true, confirmNote: true,
  customer: { select: { name: true, termDays: true } },
  factory: { select: { name: true, address: true, contact: true, phone: true } },
  sales: { select: { name: true } },
  items: { orderBy: [{ sort: "asc" }, { id: "asc" }], select: {
    id: true, modelCode: true, customerAlias: true, substituteFor: true, substitutionNote: true, thickness: true, width: true, color: true, qty: true, unit: true,
    meters: true, price: true, amount: true, mismatchReason: true,
  } },
} satisfies Prisma.OrderSelect;

type Source = Prisma.OrderGetPayload<{ select: typeof confirmationFields }>;

export function confirmationSnapshot(o: Source) {
  return {
    company: COMPANY, styleNo: o.styleNo, poNo: o.poNo, dueDate: o.dueDate.toISOString(),
    shipMode: o.shipMode, settlement: o.settlement, taxIncluded: o.taxIncluded,
    madeAt: o.madeAt?.toISOString() ?? null, receivedAt: o.receivedAt.toISOString(),
    customer: o.customer, factory: o.factory, sales: o.sales,
    total: sumMoney(o.items.map(it => it.amount)).toString(),
    items: o.items.map(it => ({ ...it, price: it.price.toString(), amount: it.amount.toString() })),
  };
}

export function confirmationView(o: Source, archived?: Prisma.JsonValue) {
  const s = archived ? archived as unknown as ReturnType<typeof confirmationSnapshot> : confirmationSnapshot(o);
  return {
    ...o, ...s, total: Number(s.total), dueDate: new Date(s.dueDate), receivedAt: new Date(s.receivedAt),
    madeAt: s.madeAt ? new Date(s.madeAt) : null,
  };
}
