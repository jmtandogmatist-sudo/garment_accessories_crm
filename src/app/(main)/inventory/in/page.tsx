import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/dates";
import { IN_TYPES } from "@/lib/inventory";
import { stockIn } from "@/actions/inventory";
import InvTabs from "../InvTabs";

export default async function StockInPage({
  searchParams,
}: {
  searchParams: Promise<{
    model?: string;
    thickness?: string;
    width?: string;
    color?: string;
    unit?: string;
    msg?: string;
    err?: string;
  }>;
}) {
  const u = await requireUser();
  const sp = await searchParams;
  const [warehouses, suppliers, customers] = await Promise.all([
    db.warehouse.findMany({ where: { active: true }, orderBy: [{ isDefault: "desc" }, { id: "asc" }] }),
    db.supplier.findMany({ orderBy: { id: "asc" } }),
    db.customer.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">入库登记</h1>
        <p className="sub mt-0.5">
          订单“经我方仓库”在订单页登记到仓或客户退货入库时会自动生成入库流水；本页用于期初库存、无订单备货采购与样品退回等手工入库。
        </p>
      </div>

      <InvTabs active="/inventory/in" />

      {sp.msg && <div className="warn">✓ {sp.msg}（可以继续录下一条）</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <form action={stockIn} className="card grid gap-3 md:grid-cols-4">
        <div>
          <label className="label">入库类型</label>
          <select name="type" className="input">
            {IN_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">仓库</label>
          <select name="warehouseId" className="input">
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">日期</label>
          <input type="date" name="date" className="input font-mono tabular-nums" defaultValue={dayKey(new Date())} />
        </div>
        <div>
          <label className="label">批次号（不填自动用单号）</label>
          <input name="batchNo" className="input font-mono" placeholder="如供应商批号 2611A" />
        </div>
        <div>
          <label className="label">型号 *</label>
          <input
            name="modelCode"
            className="input font-mono"
            defaultValue={sp.model ?? ""}
            placeholder="自填，如 MC-305"
            required
          />
        </div>
        <div>
          <label className="label">厚度 mm</label>
          <input
            name="thickness"
            type="number"
            step="0.01"
            className="input font-mono tabular-nums"
            defaultValue={sp.thickness ?? ""}
          />
        </div>
        <div>
          <label className="label">宽度 mm（整幅不填）</label>
          <input
            name="width"
            type="number"
            step="0.5"
            className="input font-mono tabular-nums"
            defaultValue={sp.width ?? ""}
          />
        </div>
        <div>
          <label className="label">颜色</label>
          <input name="color" className="input" defaultValue={sp.color ?? ""} />
        </div>
        <div>
          <label className="label">数量 *</label>
          <input name="qty" type="number" step="any" className="input font-mono tabular-nums" required />
        </div>
        <div>
          <label className="label">数量单位</label>
          <select name="qtyUnit" className="input" defaultValue={sp.unit === "平方米" ? "平方米" : "米"}>
            <option value="米">米</option>
            <option value="盘">盘（换算成米）</option>
            <option value="平方米">平方米</option>
          </select>
        </div>
        <div>
          <label className="label">每盘米数（按盘时）</label>
          <input name="perRoll" type="number" className="input font-mono tabular-nums" defaultValue={100} />
        </div>
        <div>
          <label className="label">库存单位</label>
          <select name="unit" className="input" defaultValue={sp.unit === "平方米" ? "平方米" : "米"}>
            <option value="米">米（胶条）</option>
            <option value="平方米">平方米（整幅）</option>
          </select>
        </div>
        <div>
          <label className="label">保质期至（选填）</label>
          <input type="date" name="expiryDate" className="input font-mono tabular-nums" />
        </div>
        {u.canSeeCost && (
          <div>
            <label className="label">入库单价（元 / 米或 ㎡）</label>
            <input name="unitCost" type="number" step="0.0001" className="input font-mono tabular-nums" />
          </div>
        )}
        <div>
          <label className="label">供应商（选填）</label>
          <select name="supplierId" className="input">
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">客户（退货时选填）</label>
          <select name="customerId" className="input">
            <option value="">—</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="label">备注</label>
          <input name="note" className="input" />
        </div>
        <div className="flex items-end">
          <button className="btn btn-primary w-full">确认入库</button>
        </div>
      </form>
    </div>
  );
}
