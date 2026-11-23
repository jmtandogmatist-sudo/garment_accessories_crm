import { getUser } from "@/lib/auth";
import { experimentDoc } from "@/lib/export/builders";
import { exportResponse } from "@/lib/export/render";
import { parseId } from "@/lib/params";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const id = parseId((await params).id);
  if (!id) return new Response("实验记录不存在", { status: 404 });
  const r = await experimentDoc(id, new URL(req.url).searchParams.get("sections"));
  if (!r) return new Response("实验记录不存在", { status: 404 });
  return exportResponse(r.doc, r.name, new URL(req.url).searchParams.get("format"));
}
