"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { computeReminders, digestText, getNotifySettings, saveNotifySettings, sendWecom } from "@/lib/reminders";

const back = (k: "msg" | "err", m: string) => redirect(`/settings/notify?${k}=${encodeURIComponent(m)}`);

export async function saveNotify(f: FormData) {
  await requireAdmin();
  const webhook = String(f.get("webhook") || "").trim();
  const appUrl = String(f.get("appUrl") || "").trim();
  const digestTime = String(f.get("digestTime") || "08:30");
  if (webhook && !/^https?:\/\//.test(webhook)) back("err", "机器人地址要以 https:// 开头");
  if (webhook && !webhook.startsWith("https://qyapi.weixin.qq.com/") && !webhook.includes("localhost")) back("err", "看起来不是企业微信机器人地址（应以 https://qyapi.weixin.qq.com/ 开头）");
  if (!/^\d{2}:\d{2}$/.test(digestTime)) back("err", "汇总时间格式应为 08:30");
  await saveNotifySettings({ webhook, appUrl, digestTime, digestEnabled: f.get("digestEnabled") === "1", urgentEnabled: f.get("urgentEnabled") === "1" });
  revalidatePath("/settings/notify");
  back("msg", "已保存");
}

export async function sendTest() {
  await requireAdmin();
  const r = await sendWecom("## 胶条辅料管理系统\n> 这是一条测试消息，收到说明企业微信机器人设置成功。", "测试");
  back(r.ok ? "msg" : "err", r.ok ? "测试消息已发送，请到企业微信群里查看" : `发送失败：${r.error}`);
}

export async function sendDigestNow() {
  await requireAdmin();
  const s = await getNotifySettings();
  const r = await sendWecom(digestText(await computeReminders(), s.appUrl), "每日汇总（手动）");
  back(r.ok ? "msg" : "err", r.ok ? "今日汇总已发送" : `发送失败：${r.error}`);
}
