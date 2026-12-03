"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { lockKeys } from "@/lib/dbLock";
import { computeReminders } from "@/lib/reminders";
import { dayKey, parseDay } from "@/lib/dates";

function refresh() {
  revalidatePath("/tasks");
  revalidatePath("/reminders");
  revalidatePath("/");
}

export async function assignTask(form: FormData) {
  const user = await requireUser();
  const key = String(form.get("source") ?? "");
  const back = `/tasks?source=${encodeURIComponent(key)}`;
  let id: number;
  try {
    const source = (await computeReminders()).find(r => r.key === key && !r.key.startsWith("task:"));
    if (!source || (!user.isAdmin && !source.ownerIds.includes(user.id))) throw new Error("提醒已处理或当前账号无权分派");
    if (source.href.startsWith("/finance") && !user.canSeeCost) throw new Error("此提醒需要财务权限");
    const ownerId = Number(form.get("ownerId"));
    const date = String(form.get("dueDate") ?? "");
    const dueDate = parseDay(date);
    if (!Number.isInteger(ownerId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+dueDate) || dayKey(dueDate) !== date) throw new Error("请填写负责人和有效截止日期");
    id = await db.$transaction(async tx => {
      await lockKeys(tx, `task-source:${key}`);
      const existing = await tx.workTask.findFirst({ where: { sourceKey: key, status: { not: "已验证" } } });
      if (existing) {
        if (!user.isAdmin && existing.ownerId !== user.id && existing.assignedBy !== user.id) throw new Error("此来源已有在办任务");
        return existing.id;
      }
      const owner = await tx.user.findUnique({ where: { id: ownerId, active: true } });
      if (!owner || (source.href.startsWith("/finance") && !/老板|财务/.test(owner.roles))) throw new Error("请选择有权查看来源的在职人员");
      const task = await tx.workTask.create({ data: {
        sourceKey: key, sourceType: source.kind, sourceId: Number(source.href.split("/").at(-1)) || null,
        sourceHref: source.href, title: source.title, ownerId, assignedBy: user.id, dueDate,
        events: { create: { userId: user.id, note: `分派给 ${owner.name}，截止 ${date}` } },
      } });
      return task.id;
    });
  } catch (err) {
    unstable_rethrow(err);
    redirect(`${back}&err=${encodeURIComponent(err instanceof Error ? err.message : "分派失败")}`);
  }
  refresh();
  redirect(`/tasks?id=${id}`);
}

export async function progressTask(id: number, form: FormData) {
  const user = await requireUser();
  const action = String(form.get("transition") ?? "");
  const note = String(form.get("note") ?? "").trim();
  const back = `/tasks?id=${id}`;
  try {
    await db.$transaction(async tx => {
      await lockKeys(tx, `task:${id}`);
      const t = await tx.workTask.findUniqueOrThrow({ where: { id } });
      const canVerify = user.isAdmin || t.assignedBy === user.id;
      const from = t.status;
      const next = from === "待处理" && action === "开始处理" && t.ownerId === user.id ? "处理中"
        : from === "处理中" && action === "提交验证" && t.ownerId === user.id ? "待验证"
        : from === "待验证" && action === "验证通过" && canVerify ? "已验证"
        : from === "待验证" && action === "退回处理" && canVerify ? "处理中" : null;
      if (!next) throw new Error("当前账号或状态不能执行此操作");
      if ((action !== "开始处理" && !note) || note.length > 1000) throw new Error("请填写处理或验证依据（1000 字以内）");
      await tx.workTask.update({ where: { id }, data: {
        status: next, ...(next === "待验证" ? { result: note } : {}),
        ...(next === "已验证" ? { verifiedAt: new Date(), verifiedBy: user.id } : {}),
        events: { create: { userId: user.id, note: `${action}${note ? ` · ${note}` : ""}` } },
      } });
    });
  } catch (err) {
    unstable_rethrow(err);
    redirect(`${back}&err=${encodeURIComponent(err instanceof Error ? err.message : "更新任务失败")}`);
  }
  refresh();
  redirect(back);
}
