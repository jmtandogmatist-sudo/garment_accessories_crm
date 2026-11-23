import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "crypto";
import { db } from "./db";
import { can, type Permission } from "./policy";

const COOKIE = "sid";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 天

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("缺少 SESSION_SECRET 环境变量");
  return s;
}

function sign(payload: string) {
  return crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
}

// pv = 密码版本（上次改密码的时间）。改密码后，其他设备上的旧登录自动失效
export function makeToken(userId: number, pv = 0) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, pv, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function readToken(token?: string): { uid: number; pv: number } | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const { uid, exp, pv } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return exp > Date.now() ? { uid, pv: pv ?? 0 } : null;
  } catch {
    return null;
  }
}

export async function setSession(userId: number) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  (await cookies()).set(COOKIE, makeToken(userId, u.passwordChangedAt?.getTime() ?? 0), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export type CurrentUser = {
  id: number;
  name: string;
  roles: string[];
  canSeeCost: boolean; // 能看价格表价、采购价、系数、毛利
  isAdmin: boolean;
  mustChangePassword: boolean;
};

export async function getUser(): Promise<CurrentUser | null> {
  const tk = readToken((await cookies()).get(COOKIE)?.value);
  if (!tk) return null;
  const u = await db.user.findUnique({ where: { id: tk.uid } });
  if (!u || !u.active) return null;
  if ((u.passwordChangedAt?.getTime() ?? 0) !== tk.pv) return null; // 密码改过，旧登录失效
  const roles = u.roles.split(",").map((r) => r.trim()).filter(Boolean);
  return {
    id: u.id,
    name: u.name,
    roles,
    canSeeCost: can({ roles }, "cost:read"),
    isAdmin: can({ roles }, "users:manage"),
    mustChangePassword: u.mustChangePassword,
  };
}

export async function requirePermission(perm: Permission) {
  const u = await requireUser();
  if (!can(u, perm)) throw new Error(`没有权限执行该操作（需要 ${perm}）`);
  return u;
}

export async function requireUser() {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export async function requireCost() {
  const u = await requireUser();
  if (!u.canSeeCost) throw new Error("没有权限：仅老板 / 财务可操作");
  return u;
}

export async function requireAdmin() {
  const u = await requireUser();
  if (!u.isAdmin) throw new Error("没有权限：仅老板可操作");
  return u;
}

/** 页面用：没权限时回到首页并提示，而不是显示错误页 */
export async function requireAdminPage() {
  const u = await requireUser();
  if (!u.isAdmin) redirect(`/?err=${encodeURIComponent("这个页面只有老板可以打开")}`);
  return u;
}

export async function requireCostPage() {
  const u = await requireUser();
  if (!u.canSeeCost) redirect(`/?err=${encodeURIComponent("这个页面只有老板 / 财务可以打开")}`);
  return u;
}
