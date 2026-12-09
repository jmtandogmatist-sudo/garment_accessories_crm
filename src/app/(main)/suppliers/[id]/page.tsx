import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { saveSupplier } from "@/actions/master";
import { parseId } from "@/lib/params";

export default async function SupplierEdit({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const raw = (await params).id;
  let s = null;
  if (raw !== "new") {
    const id = parseId(raw);
    if (!id) notFound();
    s = await db.supplier.findUnique({ where: { id } });
    if (!s) notFound();
  }
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex items-center justify-between">
        <Link href="/suppliers" className="link text-sm">
          ← 返回供应商列表
        </Link>
        {s && (
          <Link href={`/products?supplier=${s.id}`} className="link text-sm">
            查看报价目录 ↗
          </Link>
        )}
      </div>

      <form action={saveSupplier.bind(null, s?.id ?? null)} className="card space-y-4">
        <div>
          <h1 className="text-lg font-semibold text-[#0F172A]">
            {s ? `编辑供应商 · ${s.name}` : "新建供应商"}
          </h1>
          <p className="sub mt-0.5">维护供应商联系人、发货地址、结算账期与代发运费约定</p>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="label">名称</label>
            <input name="name" className="input" defaultValue={s?.name} required />
          </div>
          <div>
            <label className="label">联系人</label>
            <input name="contact" className="input" defaultValue={s?.contact ?? ""} />
          </div>
          <div>
            <label className="label">电话</label>
            <input name="phone" className="input font-mono tabular-nums" defaultValue={s?.phone ?? ""} />
          </div>
          <div className="md:col-span-2">
            <label className="label">供应商地址</label>
            <input
              name="address"
              className="input"
              defaultValue={s?.address ?? ""}
              placeholder="如：广东省江门市某某区某某路 8 号"
            />
          </div>
          <div>
            <label className="label">结算方式</label>
            <select name="settlement" className="input" defaultValue={s?.settlement ?? "月结"}>
              <option>月结</option>
              <option>按单结</option>
              <option>预付</option>
            </select>
          </div>
          {u.canSeeCost && (
            <div className="md:col-span-2">
              <label className="label">月度返点规则（仅老板 / 财务可见）</label>
              <textarea name="rebateRule" rows={4} className="input" defaultValue={s?.rebateRule ?? ""} />
            </div>
          )}
          <div className="md:col-span-2">
            <label className="label">代发运费规则</label>
            <input name="shippingRule" className="input" defaultValue={s?.shippingRule ?? ""} />
          </div>
          <div className="md:col-span-2">
            <label className="label">备注</label>
            <textarea name="note" rows={2} className="input" defaultValue={s?.note ?? ""} />
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-[#E2E8F0] pt-3">
          <button className="btn btn-primary">保存</button>
          <Link href="/suppliers" className="btn">
            取消
          </Link>
        </div>
      </form>
    </div>
  );
}
