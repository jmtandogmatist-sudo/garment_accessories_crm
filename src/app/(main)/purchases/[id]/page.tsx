import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { COMPANY } from "@/lib/company";
import { fmtDateFull } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { cents, decimal, unitPrice } from "@/lib/money";
import PrintButton from "@/components/PrintButton";
import { updatePurchase } from "@/actions/orders";
import { parseId } from "@/lib/params";

export default async function PurchaseSheet({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const u = await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const p = await db.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: true,
      items: { include: { orderItem: true } },
      order: { include: { factory: true } },
    },
  });
  if (!p) notFound();
  const showCost = u.canSeeCost;
  const direct = p.order.shipMode === "供应商直发";

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link href={`/orders/${p.orderId}`} className="link text-sm">
          ← 返回订单 {p.order.no}
        </Link>
        <PrintButton />
      </div>

      {!showCost && (
        <div className="warn no-print">你没有查看采购价的权限，打印出的采购单不带价格。</div>
      )}
      {p.status === "已作废" && (
        <div className="err no-print">这张采购单已作废。{p.note}</div>
      )}

      {showCost && p.status !== "已作废" && (
        <form action={updatePurchase.bind(null, p.id)} className="card no-print space-y-2.5">
          <h3 className="card-title mb-0">
            填写 / 修改进价（元/米或平方米，按采购单位换算）
          </h3>
          <div className="space-y-2">
            {p.items.map((it) => (
              <div key={it.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="w-64 truncate font-mono tabular-nums">
                  {it.modelCode} {it.spec} · {fmtNum(it.qty)}
                  {it.unit}
                  {it.unitCost == null && <b className="ml-1 font-sans text-amber-700">未填</b>}
                </span>
                <input
                  name={`cost_${it.id}`}
                  type="number"
                  step="0.000001"
                  className="input h-8 max-w-36 py-1 font-mono text-xs tabular-nums"
                  defaultValue={it.unitCost?.toString() ?? ""}
                  placeholder="进价"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              name="note"
              className="input h-8 flex-1 py-1 text-xs"
              defaultValue={p.note ?? ""}
              placeholder="备注（打印在采购单上）"
            />
            <button className="btn btn-sm btn-primary h-8">保存</button>
          </div>
        </form>
      )}

      <div className="mx-auto max-w-3xl rounded-xl border border-[#E2E8F0] bg-white p-8 text-[13px] shadow-xs print:rounded-none print:border-0 print:shadow-none">
        <div className="text-center text-lg font-semibold text-[#0F172A]">{COMPANY.name}</div>
        <div className="mb-4 text-center text-base font-medium text-[#0F172A]">采 购 单</div>
        <div className="mb-3 grid grid-cols-2 gap-1.5 text-[#334155]">
          <div>供应商：{p.supplier.name}</div>
          <div className="font-mono tabular-nums">采购单号：{p.no}</div>
          <div className="col-span-2">
            供应商地址：{p.supplier.address ?? "—"}
            {p.supplier.contact ? `　联系人：${p.supplier.contact} ${p.supplier.phone ?? ""}` : ""}
          </div>
          <div className="font-mono tabular-nums">下单日期：{fmtDateFull(p.createdAt)}</div>
          <div className="font-mono tabular-nums">要求交期：{fmtDateFull(p.order.dueDate)}</div>
          <div className="col-span-2">
            收货：
            {direct
              ? `直发 ${p.order.factory?.name ?? ""} ${p.order.factory?.address ?? ""} ${p.order.factory?.contact ?? ""} ${p.order.factory?.phone ?? ""}`
              : `发到我司仓库：${COMPANY.address}`}
          </div>
        </div>

        <table className="w-full border-collapse border border-gray-400">
          <thead>
            <tr>
              {["序号", "型号", "规格 / 颜色", "数量", "单位", ...(showCost ? ["单价", "金额"] : [])].map(
                (h) => (
                  <th key={h} className="border border-gray-400 px-2 py-1.5 font-normal">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {p.items.map((it, i) => {
              const basisQty =
                it.unit === "盘"
                  ? it.orderItem?.meters ?? decimal(it.qty).times(100)
                  : it.qty;
              const rowAmt =
                showCost && it.unitCost != null
                  ? cents(decimal(basisQty).times(unitPrice(it.unitCost))).toNumber()
                  : null;
              return (
                <tr key={it.id}>
                  <td className="border border-gray-400 px-2 py-1.5 text-center font-mono tabular-nums">
                    {i + 1}
                  </td>
                  <td className="border border-gray-400 px-2 font-mono">
                    {it.supplierAlias ?? it.modelCode}
                    {it.supplierAlias && <div className="sub font-mono">{it.modelCode}</div>}
                  </td>
                  <td className="border border-gray-400 px-2">{it.spec}</td>
                  <td className="border border-gray-400 px-2 text-right font-mono tabular-nums">
                    {fmtNum(it.qty)}
                  </td>
                  <td className="border border-gray-400 px-2">{it.unit}</td>
                  {showCost && (
                    <>
                      <td className="border border-gray-400 px-2 text-right font-mono tabular-nums">
                        {it.unitCost?.toString() ?? ""}
                      </td>
                      <td className="border border-gray-400 px-2 text-right font-mono tabular-nums">
                        {rowAmt != null ? fmtNum(rowAmt) : ""}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>

        {p.note && <div className="mt-3">备注：{p.note}</div>}
        {p.status === "已作废" && (
          <div className="mt-3 text-lg font-bold text-[#EF4444]">【已作废】</div>
        )}
        <div className="mt-10 grid grid-cols-2">
          <div>采购员：</div>
          <div>供应商确认：</div>
        </div>
      </div>
    </div>
  );
}
