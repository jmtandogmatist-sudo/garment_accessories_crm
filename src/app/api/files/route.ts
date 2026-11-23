import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_SIZE, OWNER_TYPES, isAllowed, ownerExists, saveFile } from "@/lib/files";

/** 上传附件：普通表单提交，成功后跳回原页面 */
export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  let f: FormData;
  try {
    f = await req.formData();
  } catch {
    // 一次上传的总大小超过服务器上限时，表单读不出来：回到来源页给出提示，而不是系统错误页
    const ref = req.headers.get("referer");
    const backTo = ref ? new URL(ref).pathname : "/";
    return new Response(null, { status: 303, headers: { Location: `${backTo}?err=${encodeURIComponent("上传失败：一次上传的文件总大小不能超过 25MB，单个文件不能超过 20MB")}` } });
  }
  const rawBack = String(f.get("back") || "/");
  const back = rawBack.startsWith("/") && !rawBack.startsWith("//") ? rawBack.split("?")[0] : "/";
  const go = (q: string) => new Response(null, { status: 303, headers: { Location: `${back}?${q}` } });
  const ownerType = String(f.get("ownerType") || "");
  const ownerId = Number(f.get("ownerId"));
  if (!(OWNER_TYPES as readonly string[]).includes(ownerType) || !(await ownerExists(ownerType, ownerId))) return go(`err=${encodeURIComponent("附件归属不存在")}`);
  const files = f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
  if (!files.length) return go(`err=${encodeURIComponent("请先选择文件")}`);
  for (const file of files) {
    if (file.size > MAX_SIZE) return go(`err=${encodeURIComponent(`${file.name} 超过 20MB`)}`);
    if (!isAllowed(file.name)) return go(`err=${encodeURIComponent(`${file.name} 文件类型不支持（支持图片、PDF、Office、视频、压缩包）`)}`);
  }
  const kind = String(f.get("kind") || "其他");
  const note = String(f.get("note") || "").trim() || null;
  for (const file of files) {
    const storeKey = await saveFile(file);
    await db.attachment.create({ data: { ownerType, ownerId, kind, fileName: file.name, mime: file.type || "application/octet-stream", size: file.size, storeKey, note, userId: u.id } });
  }
  if (ownerType === "order") await db.followUp.create({ data: { orderId: ownerId, userId: u.id, content: `上传附件（${kind}）：${files.map((x) => x.name).join("、")}`, isSystem: true } });
  if (ownerType === "issue") await db.issueLog.create({ data: { issueId: ownerId, userId: u.id, content: `上传附件（${kind}）：${files.map((x) => x.name).join("、")}` } });
  return go(`msg=${encodeURIComponent(`已上传 ${files.length} 个文件`)}#attachments`);
}
