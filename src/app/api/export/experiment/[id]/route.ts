import { getUser } from "@/lib/auth";
import { experimentDoc } from "@/lib/export/builders";
import { exportResponse } from "@/lib/export/render";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const r = await experimentDoc(Number((await params).id));
  if (!r) return new Response("实验记录不存在", { status: 404 });
  return exportResponse(r.doc, r.name, new URL(req.url).searchParams.get("format"));
}
