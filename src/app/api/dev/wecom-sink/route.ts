/**
 * 仅开发环境：模拟企业微信机器人，收到的消息存在内存里，方便本地测试推送内容。
 * 生产环境直接返回 404。
 */
const g = globalThis as unknown as { __sink?: { at: string; body: unknown }[] };

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  g.__sink = [...(g.__sink ?? []), { at: new Date().toISOString(), body: await req.json() }].slice(-50);
  return Response.json({ errcode: 0, errmsg: "ok" });
}

export async function GET() {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  return Response.json(g.__sink ?? []);
}
