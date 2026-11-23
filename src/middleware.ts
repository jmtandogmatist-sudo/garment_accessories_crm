import { NextResponse, type NextRequest } from "next/server";

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64u.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 在 Edge Middleware 中完成 HMAC-SHA256 签名与过期时间校验，防止伪造 Cookie 触发 RSC 渲染 */
async function verifySidEdge(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const secret = process.env.SESSION_SECRET;
  if (!secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const sigBytes = base64UrlToBytes(sig);
    const ok = await crypto.subtle.verify("HMAC", key, sigBytes.buffer as ArrayBuffer, enc.encode(payload));
    if (!ok) return false;
    const data = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as { uid?: unknown; exp?: unknown };
    return typeof data.uid === "number" && typeof data.exp === "number" && data.exp > Date.now();
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const publicPath =
    path.startsWith("/website") ||
    path.startsWith("/confirm/") ||
    path.startsWith("/brand") ||
    path === "/robots.txt" ||
    path === "/sitemap.xml";

  if (!path.startsWith("/login") && !publicPath) {
    const valid = await verifySidEdge(req.cookies.get("sid")?.value);
    if (!valid) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }
  // 把当前路径传给页面布局（用来判断是否在改密码页）
  const headers = new Headers(req.headers);
  headers.set("x-pathname", path);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!_next|favicon.ico|api/health|api/dev/wecom-sink).*)"] };
