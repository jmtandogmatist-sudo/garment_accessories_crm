import "server-only";
import { db } from "./db";

/** 订单关联的实验：手工关联 + 订单型号所用方案对应的实验（自动） */
export async function experimentsForOrder(orderId: number) {
  const [manual, items] = await Promise.all([
    db.orderExperiment.findMany({ where: { orderId } }),
    db.orderItem.findMany({ where: { orderId, scheme: { experimentId: { not: null } } }, include: { scheme: true } }),
  ]);
  const ids = [...new Set([...manual.map((m) => m.experimentId), ...items.map((i) => i.scheme!.experimentId!)])];
  const exps = await db.experiment.findMany({ where: { id: { in: ids } }, include: { customer: true } });
  return exps.map((e) => {
    const m = manual.find((x) => x.experimentId === e.id);
    const viaScheme = items.filter((i) => i.scheme?.experimentId === e.id).map((i) => `${i.modelCode}（方案 ${i.scheme!.code}）`);
    return { e, manual: !!m, note: m?.note ?? null, viaScheme };
  }).sort((a, b) => b.e.testDate.getTime() - a.e.testDate.getTime());
}

/** 实验关联的订单：手工关联 + 用了这个实验方案的订单（自动） */
export async function ordersForExperiment(experimentId: number) {
  const [manual, items] = await Promise.all([
    db.orderExperiment.findMany({ where: { experimentId } }),
    db.orderItem.findMany({ where: { scheme: { experimentId } }, include: { scheme: true } }),
  ]);
  const ids = [...new Set([...manual.map((m) => m.orderId), ...items.map((i) => i.orderId)])];
  const orders = await db.order.findMany({ where: { id: { in: ids } }, include: { customer: true, items: true } });
  return orders.map((o) => {
    const m = manual.find((x) => x.orderId === o.id);
    const viaScheme = items.filter((i) => i.orderId === o.id).map((i) => `${i.modelCode}（方案 ${i.scheme!.code}）`);
    return { o, manual: !!m, note: m?.note ?? null, viaScheme };
  }).sort((a, b) => b.o.receivedAt.getTime() - a.o.receivedAt.getTime());
}
