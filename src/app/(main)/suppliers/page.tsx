import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export default async function SuppliersPage() {
  await requireUser();
  const list = await db.supplier.findMany({ include: { _count: { select: { series: true, purchases: true } } } });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-xl font-semibold">供应商</h1><Link href="/suppliers/new" className="btn btn-primary">+ 新建供应商</Link></div>
      {list.map((s) => (
        <div key={s.id} className="card">
          <div className="flex items-center justify-between"><h3 className="text-[15px] font-semibold">{s.name}</h3><Link href={`/suppliers/${s.id}`} className="link text-sm">编辑</Link></div>
          <div className="sub mb-2">{s.contact ?? ""} {s.phone ?? ""}{s.address ? ` · ${s.address}` : ""} · {s.settlement} · {s._count.series} 个产品系列 · {s._count.purchases} 张采购单</div>
          {s.rebateRule && <div className="text-[13px]"><b>月度返点：</b><span className="whitespace-pre-wrap">{s.rebateRule}</span></div>}
          {s.shippingRule && <div className="mt-1 text-[13px]"><b>代发运费：</b>{s.shippingRule}</div>}
          {s.note && <div className="sub mt-1">{s.note}</div>}
        </div>
      ))}
    </div>
  );
}
