import { getUser } from "@/lib/auth";
import { experimentsListDoc } from "@/lib/export/builders";
import { exportResponse } from "@/lib/export/render";

export async function GET(req: Request) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const r = await experimentsListDoc(sp.get("q")?.trim() || undefined);
  return exportResponse(r.doc, r.name, sp.get("format"));
}
