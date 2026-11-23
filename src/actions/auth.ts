"use server";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { setSession, clearSession, requireUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rateLimit";
import { recordAudit } from "@/lib/audit";

export async function login(formData: FormData) {
  const phone = String(formData.get("phone") || "").trim();
  const password = String(formData.get("password") || "");
  if (!phone || !checkRateLimit(`login:${phone}`, 20, 60 * 1000).ok) redirect("/login?e=1");
  const u = await db.user.findUnique({ where: { phone } });
  if (!u || !u.active || !(await bcrypt.compare(password, u.passwordHash))) redirect("/login?e=1");
  await setSession(u.id);
  redirect(u.mustChangePassword ? "/account/password?first=1" : "/");
}

export async function logout() {
  await clearSession();
  redirect("/login");
}

const PW_MIN = 6;

function checkStrength(pw: string) {
  if (pw.length < PW_MIN) return `新密码至少 ${PW_MIN} 位`;
  if (/^\d+$/.test(pw) && new Set(pw).size <= 2) return "新密码太简单（不要用 111111、123123 这类）";
  if (["123456", "12345678", "654321", "password"].includes(pw)) return "新密码太常见，请换一个";
  return null;
}

/** 自己改密码：要输入原密码。改完后其他设备上的登录会失效 */
export async function changePassword(formData: FormData) {
  const u = await requireUser();
  const old = String(formData.get("old") || "");
  const pw = String(formData.get("pw") || "");
  const pw2 = String(formData.get("pw2") || "");
  const fail = (m: string) => redirect(`/account/password?err=${encodeURIComponent(m)}`);
  const me = await db.user.findUniqueOrThrow({ where: { id: u.id } });
  if (!(await bcrypt.compare(old, me.passwordHash))) fail("原密码不正确");
  if (pw !== pw2) fail("两次输入的新密码不一样");
  if (pw === old) fail("新密码不能和原密码一样");
  const weak = checkStrength(pw);
  if (weak) fail(weak);
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(pw, 10), mustChangePassword: false, passwordChangedAt: new Date() } });
  await setSession(u.id); // 当前设备保持登录
  redirect("/account/password?ok=1");
}

/** 老板重置别人的密码：设一个临时密码，对方下次登录必须改 */
export async function resetPassword(userId: number, formData: FormData) {
  const me = await requireUser();
  if (!me.isAdmin) redirect(`/users?err=${encodeURIComponent("只有老板可以重置密码")}`);
  const pw = String(formData.get("pw") || "");
  if (pw.length < PW_MIN) redirect(`/users?err=${encodeURIComponent(`临时密码至少 ${PW_MIN} 位`)}`);
  const target = await db.user.findUniqueOrThrow({ where: { id: userId } });
  await db.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(pw, 10), mustChangePassword: userId !== me.id, passwordChangedAt: new Date() } });
  await recordAudit({ user: me, action: "user.resetPassword", entityType: "user", entityId: userId, summary: `重置账号 ${target.name}（${target.phone}）的登录密码` });
  redirect(`/users?msg=${encodeURIComponent(`已重置 ${target.name} 的密码，对方下次登录需要改密码；他之前的登录已失效`)}`);
}
