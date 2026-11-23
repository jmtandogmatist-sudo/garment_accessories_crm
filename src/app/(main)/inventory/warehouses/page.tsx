import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { stockLots } from "@/lib/inventory";
import { saveWarehouse } from "@/actions/inventory";
import InvTabs from "../InvTabs";

export default async function WarehousesPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const [list, lots] = await Promise.all([db.warehouse.findMany({ orderBy: { id: "asc" } }), stockLots()]);
  return (
    <div>
      <h1 className="mb-3 text-xl font-semibold">仓库</h1>
      <InvTabs active="/inventory/warehouses" />
      {sp.err && <div className="err mb-3">⚠ {sp.err}</div>}
      <div className="space-y-2">
        {list.map((w) => (
          <form key={w.id} action={saveWarehouse.bind(null, w.id)} className="card flex flex-wrap items-end gap-2">
            <div><label className="label">名称</label><input name="name" className="input w-40" defaultValue={w.name} /></div>
            <div className="min-w-64 flex-1"><label className="label">地址</label><input name="address" className="input" defaultValue={w.address ?? ""} /></div>
            <div><label className="label">状态</label><select name="active" className="input" defaultValue={w.active ? "1" : "0"}><option value="1">在用</option><option value="0">停用</option></select></div>
            <label className="flex items-center gap-1 pb-2 text-[13px]"><input type="checkbox" name="isDefault" value="1" defaultChecked={w.isDefault} />默认仓库</label>
            <span className="sub pb-2">{lots.filter((l) => l.warehouseId === w.id).length} 个批次在库</span>
            <button className="btn">保存</button>
          </form>
        ))}
      </div>
      <form action={saveWarehouse.bind(null, null)} className="card mt-4 flex flex-wrap items-end gap-2">
        <div><label className="label">新仓库名称</label><input name="name" className="input w-40" /></div>
        <div className="min-w-64 flex-1"><label className="label">地址</label><input name="address" className="input" /></div>
        <button className="btn btn-primary">新增仓库</button>
      </form>
      <p className="sub mt-2">订单自动入库 / 出库默认用"默认仓库"。</p>
    </div>
  );
}
