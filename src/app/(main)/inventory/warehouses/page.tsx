import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { stockLots } from "@/lib/inventory";
import { saveWarehouse } from "@/actions/inventory";
import InvTabs from "../InvTabs";

export default async function WarehousesPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const [list, lots] = await Promise.all([
    db.warehouse.findMany({ orderBy: { id: "asc" } }),
    stockLots(),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">仓库设置</h1>
        <p className="sub mt-0.5">维护物理仓储节点与默认收发仓，订单自动入库 / 出库默认使用“默认仓库”。</p>
      </div>

      <InvTabs active="/inventory/warehouses" />

      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <div className="space-y-2.5">
        {list.map((w) => (
          <form
            key={w.id}
            action={saveWarehouse.bind(null, w.id)}
            className="card flex flex-wrap items-end gap-2.5"
          >
            <div>
              <label className="label">仓库名称</label>
              <input name="name" className="input w-44" defaultValue={w.name} />
            </div>
            <div className="min-w-64 flex-1">
              <label className="label">仓库地址</label>
              <input name="address" className="input" defaultValue={w.address ?? ""} />
            </div>
            <div>
              <label className="label">状态</label>
              <select name="active" className="input" defaultValue={w.active ? "1" : "0"}>
                <option value="1">在用</option>
                <option value="0">停用</option>
              </select>
            </div>
            <label className="flex items-center gap-1.5 pb-2 text-[13px] text-[#334155]">
              <input type="checkbox" name="isDefault" value="1" defaultChecked={w.isDefault} />
              默认仓库
            </label>
            <span className="sub pb-2 font-mono tabular-nums">
              {lots.filter((l) => l.warehouseId === w.id).length} 个批次在库
            </span>
            <button className="btn btn-sm">保存</button>
          </form>
        ))}
      </div>

      <form action={saveWarehouse.bind(null, null)} className="card flex flex-wrap items-end gap-2.5">
        <div>
          <label className="label">新仓库名称</label>
          <input name="name" className="input w-44" />
        </div>
        <div className="min-w-64 flex-1">
          <label className="label">地址</label>
          <input name="address" className="input" />
        </div>
        <button className="btn btn-primary">新增仓库</button>
      </form>
    </div>
  );
}
