import fs from "fs/promises";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filePath } from "@/lib/files";

/** 查看 / 下载附件（需要登录） */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getUser())) return new Response("请先登录", { status: 401 });
  const a = await db.attachment.findUnique({ where: { id: Number((await params).id) } });
  if (!a) return new Response("文件不存在", { status: 404 });
  let buf: Buffer;
  try {
    buf = await fs.readFile(filePath(a.storeKey));
  } catch {
    return new Response("文件已丢失", { status: 404 });
  }
  const inline = new URL(req.url).searchParams.get("dl") !== "1" && (a.mime.startsWith("image/") || a.mime === "application/pdf");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": a.mime,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="file"; filename*=UTF-8''${encodeURIComponent(a.fileName)}`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
