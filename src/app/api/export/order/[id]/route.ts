import { getUser } from "@/lib/auth";
import { orderDoc } from "@/lib/export/builders";
import { exportResponse } from "@/lib/export/render";
import { parseId } from "@/lib/params";
import { sampleEnvironmentLabel } from "@/lib/environment";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const id = parseId((await params).id);
  if (!id) return new Response("订单不存在", { status: 404 });
  const r = await orderDoc(id, u.canSeeCost, new URL(req.url).searchParams.get("sections"));
  if (!r) return new Response("订单不存在", { status: 404 });
  const label = sampleEnvironmentLabel();
  const blocks = label ? [{ type: "heading" as const, text: label + " · 模拟单据" }, ...r.doc.blocks] : r.doc.blocks;
  return exportResponse({ ...r.doc, blocks }, label ? label + "_" + r.name : r.name, new URL(req.url).searchParams.get("format"));
}
