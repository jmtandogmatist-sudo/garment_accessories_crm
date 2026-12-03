import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { COMPANY } from "@/lib/company";
import { fmtDateFull } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import PrintButton from "@/components/PrintButton";
import { updatePurchase } from "@/actions/orders";
import { parseId } from "@/lib/params";

export default async function PurchaseSheet({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const p = await db.purchaseOrder.findUnique({ where: { id }, include: { supplier: true, items: { include: { orderItem: true } }, order: { include: { factory: true } } } });
  if (!p) notFound();
  const showCost = u.canSeeCost;
  const direct = p.order.shipMode === "供应商直发";
  return (
    <div>
      <div className="no-print mb-4 flex justify-between"><Link href={`/orders/${p.orderId}`} className="link sub">← 返回订单 {p.order.no}</Link><PrintButton /></div>
      {!showCost && <div className="warn no-print mb-3">你没有查看采购价的权限，打印出的采购单不带价格。</div>}
      {p.status === "已作废" && <div className="err no-print mb-3">这张采购单已作废。{p.note}</div>}
      {showCost && p.status !== "已作废" && (
        <form action={updatePurchase.bind(null, p.id)} className="card no-print mb-4 space-y-2">
          <h3 className="card-title">填写 / 修改进价（元/{"米或平方米"}，按采购单位换算）</h3>
          {p.items.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="w-64 truncate">{it.modelCode} {it.spec} · {fmtNum(it.qty)}{it.unit}{it.unitCost == null && <b className="ml-1 text-amber-700">未填</b>}</span>
              <input name={`cost_${it.id}`} type="number" step="0.000001" className="input max-w-32" defaultValue={it.unitCost?.toString() ?? ""} placeholder="进价" />
            </div>
          ))}
          <div className="flex gap-2"><input name="note" className="input" defaultValue={p.note ?? ""} placeholder="备注（打印在采购单上）" /><button className="btn btn-primary">保存</button></div>
        </form>
      )}
      <div className="mx-auto max-w-3xl bg-white p-8 text-[13px] shadow print:shadow-none">
        <div className="text-center text-lg font-semibold">{COMPANY.name}</div>
        <div className="mb-4 text-center text-base">采 购 单</div>
        <div className="mb-3 grid grid-cols-2 gap-1">
          <div>供应商：{p.supplier.name}</div><div>采购单号：{p.no}</div>
          <div className="col-span-2">供应商地址：{p.supplier.address ?? "—"}{p.supplier.contact ? `　联系人：${p.supplier.contact} ${p.supplier.phone ?? ""}` : ""}</div>
          <div>下单日期：{fmtDateFull(p.createdAt)}</div><div>要求交期：{fmtDateFull(p.order.dueDate)}</div>
          <div className="col-span-2">收货：{direct ? `直发 ${p.order.factory?.name ?? ""} ${p.order.factory?.address ?? ""} ${p.order.factory?.contact ?? ""} ${p.order.factory?.phone ?? ""}` : `发到我司仓库：${COMPANY.address}`}</div>
        </div>
        <table className="w-full border-collapse border border-gray-400">
          <thead><tr>{["序号", "型号", "规格 / 颜色", "数量", "单位", ...(showCost ? ["单价", "金额"] : [])].map((h) => <th key={h} className="border border-gray-400 px-2 py-1.5 font-normal">{h}</th>)}</tr></thead>
          <tbody>
            {p.items.map((it, i) => (
              <tr key={it.id}>
                <td className="border border-gray-400 px-2 py-1.5 text-center">{i + 1}</td>
                <td className="border border-gray-400 px-2">{it.supplierAlias ?? it.modelCode}{it.supplierAlias && <div className="sub">{it.modelCode}</div>}</td>
                <td className="border border-gray-400 px-2">{it.spec}</td>
                <td className="border border-gray-400 px-2 text-right">{fmtNum(it.qty)}</td>
                <td className="border border-gray-400 px-2">{it.unit}</td>
                {showCost && <><td className="border border-gray-400 px-2 text-right">{it.unitCost?.toString() ?? ""}</td><td className="border border-gray-400 px-2 text-right">{it.unitCost ? fmtNum(Number(it.unitCost) * (it.unit === "盘" ? it.orderItem?.meters ?? it.qty * 100 : it.qty)) : ""}</td></>}
              </tr>
            ))}
          </tbody>
        </table>
        {p.note && <div className="mt-3">备注：{p.note}</div>}
        {p.status === "已作废" && <div className="mt-3 text-lg font-bold text-red-600">【已作废】</div>}
        <div className="mt-10 grid grid-cols-2"><div>采购员：</div><div>供应商确认：</div></div>
      </div>
    </div>
  );
}
