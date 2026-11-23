import Link from "next/link";

const TABS = [
  ["/inventory", "库存现量"], ["/inventory/moves", "出入库流水"], ["/inventory/in", "入库"], ["/inventory/out", "出库 / 调拨"], ["/inventory/count", "盘点"], ["/inventory/warehouses", "仓库"],
];

export default function InvTabs({ active }: { active: string }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {TABS.map(([h, l]) => <Link key={h} href={h} className={`btn btn-sm ${active === h ? "btn-primary" : ""}`}>{l}</Link>)}
    </div>
  );
}
