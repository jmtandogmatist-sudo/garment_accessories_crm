"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { verifyConfirmToken } from "@/lib/confirmToken";
import { checkRateLimit } from "@/lib/rateLimit";
import { withLock } from "@/lib/mutex";
import { recordAudit } from "@/lib/audit";
import { lockKeys } from "@/lib/dbLock";

const clean = (v: FormDataEntryValue | null, max = 200) => String(v ?? "").trim().slice(0, max);

/** 客户免登录在线确认订单（由 HMAC 签名链接授权） */
export async function submitPublicConfirm(token: string, formData: FormData) {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || h.get("x-real-ip") || "local").split(",")[0].trim();
  if (!checkRateLimit(`pub-confirm:${ip}`, 15, 10 * 60 * 1000).ok) {
    redirect(`/confirm/${encodeURIComponent(token)}?err=${encodeURIComponent("操作过于频繁，请稍后再试")}`);
  }

  const parsed = verifyConfirmToken(token);
  if (!parsed) redirect(`/confirm/${encodeURIComponent(token)}?err=${encodeURIComponent("链接无效或已过期")}`);

  const confirmedBy = clean(formData.get("confirmedBy"), 60);
  const confirmNote = clean(formData.get("confirmNote"), 300) || null;
  if (!confirmedBy) {
    redirect(`/confirm/${encodeURIComponent(token)}?err=${encodeURIComponent("请填写您的姓名或称呼以便留档")}`);
  }

  let errMsg: string | null = null;
  await withLock(`order:${parsed.oid}`, () =>
    db.$transaction(async (tx) => {
      await lockKeys(tx, `order:${parsed.oid}`);
      const o = await tx.order.findUnique({ where: { id: parsed.oid } });
      if (!o) {
        errMsg = "订单不存在";
        return;
      }
      const curVersion = o.confirmSentAt?.getTime() ?? 0;
      if (curVersion !== parsed.v) {
        errMsg = "订单已更新，此链接已失效，请使用最新确认单链接";
        return;
      }
      if (o.status !== "待客户确认") {
        // 已确认则幂等跳转
        return;
      }
      const confirmedAt = new Date();
      await tx.order.update({
        where: { id: o.id },
        data: { status: "已确认", confirmedAt, confirmedBy: `${confirmedBy}（在线确认）`, confirmNote },
      });
      if (o.confirmSentAt) await tx.orderConfirmation.updateMany({
        where: { orderId: o.id, sentAt: o.confirmSentAt },
        data: { confirmedAt, confirmedBy, confirmNote, channel: "在线确认" },
      });
      await tx.followUp.create({
        data: {
          orderId: o.id,
          content: `客户在线链接确认：${confirmedBy}${confirmNote ? `（${confirmNote}）` : ""}`,
          isSystem: true,
        },
      });
      await recordAudit(
        {
          action: "order.publicConfirm",
          entityType: "order",
          entityId: o.id,
          summary: `客户通过安全链接在线确认订单 ${o.no}（确认人：${confirmedBy}）`,
        },
        tx,
      );
    }),
  );

  if (errMsg) {
    redirect(`/confirm/${encodeURIComponent(token)}?err=${encodeURIComponent(errMsg)}`);
  }

  revalidatePath(`/orders/${parsed.oid}`);
  revalidatePath("/");
  redirect(`/confirm/${encodeURIComponent(token)}?ok=1`);
}
