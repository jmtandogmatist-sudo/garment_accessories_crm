import { db } from "@/lib/db";
import { KINDS, isImage, type OwnerType } from "@/lib/files";
import { fmtDateTime } from "@/lib/dates";
import { deleteAttachment } from "@/actions/attachments";
import ConfirmButton from "./ConfirmButton";
import { requireUser } from "@/lib/auth";

const size = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.ceil(n / 1024)}KB`);

/** 附件区：列表 + 上传。图片显示缩略图，PDF 等可在线打开或下载 */
export default async function Attachments({ ownerType, ownerId, back, title = "附件", defaultKind = "照片", kinds = KINDS, prefix }: {
  ownerType: OwnerType; ownerId: number; back: string; title?: string; defaultKind?: string; kinds?: string[]; prefix?: React.ReactNode;
}) {
  const user = await requireUser();
  const list = await db.attachment.findMany({ where: { ownerType, ownerId }, orderBy: { createdAt: "asc" } });
  const users = await db.user.findMany({ where: { id: { in: list.map((a) => a.userId ?? 0) } } });
  return (
    <div className="card relative" id="attachments">
      {prefix}
      <h3 className="card-title">{title}（{list.length}）</h3>
      {list.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((a) => (
            <div key={a.id} className="overflow-hidden rounded-lg border border-gray-200 text-[12px]">
              <a href={`/api/files/${a.id}`} target="_blank" className="block">
                {isImage(a.mime)
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={`/api/files/${a.id}`} alt={a.fileName} className="h-28 w-full bg-gray-50 object-cover" />
                  : <div className="flex h-28 items-center justify-center bg-gray-50 text-2xl text-gray-400">{a.mime === "application/pdf" ? "PDF" : a.fileName.split(".").pop()?.toUpperCase()}</div>}
              </a>
              <div className="space-y-0.5 p-2">
                <div className="truncate font-medium" title={a.fileName}>{a.fileName}</div>
                <div className="sub"><span className="badge b-gray mr-1">{a.kind}</span>{size(a.size)}</div>
                {a.note && <div className="truncate text-gray-600" title={a.note}>{a.note}</div>}
                <div className="sub">{users.find((x) => x.id === a.userId)?.name ?? ""} {fmtDateTime(a.createdAt)}</div>
                <div className="flex gap-3 pt-0.5">
                  <a href={`/api/files/${a.id}?dl=1`} className="link">下载</a>
                  {(user.isAdmin || a.userId === user.id) && <form action={deleteAttachment.bind(null, a.id, back)}><ConfirmButton className="text-red-500" message={`删除附件 ${a.fileName}？`}>删除</ConfirmButton></form>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <form action="/api/files" method="post" encType="multipart/form-data" className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-gray-300 p-3">
        <input type="hidden" name="ownerType" value={ownerType} />
        <input type="hidden" name="ownerId" value={ownerId} />
        <input type="hidden" name="back" value={back} />
        <div className="min-w-56 flex-1"><label className="label">选择文件（可多选，单个不超过 20MB）</label><input type="file" name="files" multiple className="input" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.mp4,.mov" /></div>
        <div><label className="label">类型</label><select name="kind" className="input" defaultValue={defaultKind}>{kinds.map((k) => <option key={k}>{k}</option>)}</select></div>
        <div className="min-w-40 flex-1"><label className="label">说明（选填）</label><input name="note" className="input" /></div>
        <button className="btn btn-primary">上传</button>
      </form>
    </div>
  );
}
