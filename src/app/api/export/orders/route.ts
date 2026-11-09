import { getUser } from "@/lib/auth";
import { ordersListDoc } from "@/lib/export/builders";
import { exportResponse } from "@/lib/export/render";

export async function GET(req: Request) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const r = await ordersListDoc(sp.get("tab") ?? undefined, sp.get("q")?.trim() || undefined, u.id, u.canSeeCost);
  return exportResponse(r.doc, r.name, sp.get("format"));
}
