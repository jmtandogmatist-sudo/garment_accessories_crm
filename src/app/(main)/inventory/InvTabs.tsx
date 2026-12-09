import Link from "next/link";

const TABS = [
  ["/inventory", "库存现量"],
  ["/inventory/moves", "出入库流水"],
  ["/inventory/in", "入库登记"],
  ["/inventory/out", "出库 / 调拨"],
  ["/inventory/count", "库存盘点"],
  ["/inventory/warehouses", "仓库设置"],
] as const;

export default function InvTabs({ active }: { active: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      {TABS.map(([h, l]) => {
        const isActive = active === h;
        return (
          <Link
            key={h}
            href={h}
            className={`inline-flex h-7 items-center rounded-lg px-3 text-xs font-medium transition-colors ${
              isActive
                ? "bg-[#0F172A] text-white shadow-xs"
                : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            }`}
          >
            {l}
          </Link>
        );
      })}
    </div>
  );
}
