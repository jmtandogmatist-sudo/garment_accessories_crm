import crypto from "crypto";

const DEFAULT_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 天有效

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("缺少 SESSION_SECRET 环境变量");
  return s;
}

function hmac(payload: string) {
  return crypto.createHmac("sha256", `${secret()}:order-confirm-v1`).update(payload).digest("base64url");
}

export type ConfirmTokenPayload = {
  oid: number;
  v: number; // confirmSentAt 毫秒时间戳（改单或重发确认单后旧链接自动失效）
  exp: number;
};

/** 生成客户免登录安全确认链接 Token（HMAC-SHA256 防篡改，绑定发出版本） */
export function makeConfirmToken(orderId: number, versionMs: number, ttlMs = DEFAULT_TTL_MS): string {
  const payload = Buffer.from(
    JSON.stringify({ oid: orderId, v: versionMs, exp: Date.now() + ttlMs } satisfies ConfirmTokenPayload),
  ).toString("base64url");
  return `${payload}.${hmac(payload)}`;
}

/** 校验并解析客户确认链接 Token；篡改或过期均返回 null */
export function verifyConfirmToken(token: string | null | undefined, now = Date.now()): ConfirmTokenPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = hmac(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as Partial<ConfirmTokenPayload>;
    if (
      typeof parsed.oid !== "number" ||
      !Number.isSafeInteger(parsed.oid) ||
      parsed.oid <= 0 ||
      typeof parsed.v !== "number" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= now
    ) {
      return null;
    }
    return { oid: parsed.oid, v: parsed.v, exp: parsed.exp };
  } catch {
    return null;
  }
}
