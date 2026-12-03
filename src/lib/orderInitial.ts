import "server-only";
import { db } from "./db";
import { dayKey } from "./dates";
import type { OrderInitial } from "@/components/OrderForm";

export function localDateTime(d: Date) {
  return d.toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" }).slice(0, 16).replace(" ", "T");
}

export async function initialFromOrder(id: number, mode: "edit" | "copy" | "补货" | "退换货"): Promise<OrderInitial> {
  const o = await db.order.findUniqueOrThrow({ where: { id }, include: { items: { orderBy: { sort: "asc" } } } });
  const base: OrderInitial = {
    customerId: o.customerId, factoryId: o.factoryId, supplierId: o.supplierId, shipMode: o.shipMode, settlement: o.settlement, taxIncluded: o.taxIncluded,
    salesId: o.salesId, followerId: o.followerId, styleNo: o.styleNo, poNo: o.poNo,
    items: o.items.map((it) => ({
      modelCode: it.modelCode, seriesId: it.seriesId, thickness: it.thickness, width: it.width, color: it.color ?? "",
      productSpecId: it.productSpecId, metersPerRoll: it.unit === "盘" && it.meters != null && it.productSpecId ? it.meters / it.qty : null, qty: it.qty, unit: it.unit, price: String(it.price), schemeId: it.schemeId, mismatchReason: it.mismatchReason ?? "",
    })),
  };
  if (mode === "edit") {
    return { ...base, id: o.id, dueDate: dayKey(o.dueDate), receivedAt: localDateTime(o.receivedAt), note: o.note, kind: o.kind === "普通" ? undefined : o.kind,
      returnReason: o.returnReason, returnHandling: o.returnHandling, returnResponsible: o.returnResponsible };
  }
  if (mode === "copy") return { ...base, note: `复制自 ${o.no}` };
  return { ...base, kind: mode, parentId: o.id, note: `${mode}：原订单 ${o.no}` };
}
