import { NextResponse, type NextRequest } from "next/server";

// 只判断有没有登录 Cookie；签名校验在服务端页面里做
export function middleware(req: NextRequest) {
  if (!req.cookies.get("sid") && !req.nextUrl.pathname.startsWith("/login")) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  // 把当前路径传给页面布局（用来判断是否在改密码页）
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!_next|favicon.ico|api/health|api/dev/wecom-sink).*)"] };
