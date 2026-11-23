import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { saveSupplier } from "@/actions/master";
import { parseId } from "@/lib/params";

export default async function SupplierEdit({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const raw = (await params).id;
  let s = null;
  if (raw !== "new") {
    const id = parseId(raw);
    if (!id) notFound();
    s = await db.supplier.findUnique({ where: { id } });
    if (!s) notFound();
  }
  return (
    <form action={saveSupplier.bind(null, s?.id ?? null)} className="card max-w-2xl space-y-3">
      <h1 className="text-lg font-semibold">{s ? "编辑供应商" : "新建供应商"}</h1>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2"><label className="label">名称</label><input name="name" className="input" defaultValue={s?.name} required /></div>
        <div><label className="label">联系人</label><input name="contact" className="input" defaultValue={s?.contact ?? ""} /></div>
        <div><label className="label">电话</label><input name="phone" className="input" defaultValue={s?.phone ?? ""} /></div>
        <div className="md:col-span-2"><label className="label">供应商地址</label><input name="address" className="input" defaultValue={s?.address ?? ""} placeholder="如：广东省江门市某某区某某路 8 号" /></div>
        <div><label className="label">结算方式</label><select name="settlement" className="input" defaultValue={s?.settlement ?? "月结"}><option>月结</option><option>按单结</option><option>预付</option></select></div>
        <div className="md:col-span-2"><label className="label">月度返点规则</label><textarea name="rebateRule" rows={4} className="input" defaultValue={s?.rebateRule ?? ""} /></div>
        <div className="md:col-span-2"><label className="label">代发运费规则</label><input name="shippingRule" className="input" defaultValue={s?.shippingRule ?? ""} /></div>
        <div className="md:col-span-2"><label className="label">备注</label><textarea name="note" rows={2} className="input" defaultValue={s?.note ?? ""} /></div>
      </div>
      <button className="btn btn-primary">保存</button>
    </form>
  );
}
