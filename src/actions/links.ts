"use server";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

async function guard(back: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    unstable_rethrow(e);
    redirect(`${back}?err=${encodeURIComponent(e instanceof Error ? e.message : "操作失败")}`);
  }
  revalidatePath(back);
}

/** 手工关联实验和订单（两边页面都能操作） */
export async function linkOrderExperiment(back: string, f: FormData) {
  await guard(back, async () => {
    const u = await requireUser();
    const orderId = Number(f.get("orderId"));
    const experimentId = Number(f.get("experimentId"));
    if (!orderId || !experimentId) throw new Error("请选择要关联的" + (back.startsWith("/orders") ? "实验" : "订单"));
    const [o, e] = await Promise.all([db.order.findUniqueOrThrow({ where: { id: orderId } }), db.experiment.findUniqueOrThrow({ where: { id: experimentId } })]);
    if (o.customerId !== e.customerId) throw new Error("实验和订单不是同一个客户");
    const exists = await db.orderExperiment.findUnique({ where: { orderId_experimentId: { orderId, experimentId } } });
    if (exists) throw new Error("已经关联过了");
    const note = String(f.get("note") || "").trim() || null;
    await db.orderExperiment.create({ data: { orderId, experimentId, note, userId: u.id } });
    await db.followUp.create({ data: { orderId, userId: u.id, content: `关联实验 ${e.no}${note ? `（${note}）` : ""}`, isSystem: true } });
  });
}

export async function unlinkOrderExperiment(orderId: number, experimentId: number, back: string) {
  await guard(back, async () => {
    const u = await requireUser();
    const e = await db.experiment.findUniqueOrThrow({ where: { id: experimentId } });
    await db.orderExperiment.delete({ where: { orderId_experimentId: { orderId, experimentId } } });
    await db.followUp.create({ data: { orderId, userId: u.id, content: `取消关联实验 ${e.no}`, isSystem: true } });
  });
}
