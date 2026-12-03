"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { removeFile } from "@/lib/files";
import { recordAudit } from "@/lib/audit";

export async function deleteAttachment(id: number, back: string) {
  const u = await requireUser();
  const a = await db.attachment.findUniqueOrThrow({ where: { id } });
  if (!u.isAdmin && a.userId !== u.id) throw new Error("只有上传者或管理员可以删除附件");
  await db.attachment.delete({ where: { id } });
  await removeFile(a.storeKey);
  const text = `删除附件：${a.fileName}`;
  if (a.ownerType === "order") await db.followUp.create({ data: { orderId: a.ownerId, userId: u.id, content: text, isSystem: true } });
  if (a.ownerType === "issue") await db.issueLog.create({ data: { issueId: a.ownerId, userId: u.id, content: text } });
  await recordAudit({ user: u, action: "attachment.delete", entityType: "attachment", entityId: id, summary: text });
  revalidatePath(back);
}
