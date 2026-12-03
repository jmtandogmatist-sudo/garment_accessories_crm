import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { COMPANY } from "@/lib/company";
import { fmtDateFull } from "@/lib/dates";
import { fmtNum, spec } from "@/lib/orders";
import PrintButton from "@/components/PrintButton";
import { parseId } from "@/lib/params";
import { sampleEnvironmentLabel } from "@/lib/environment";

export default async function DeliveryNote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  await requireUser();
  const id = parseId((await params).id);
  const sid = parseId((await searchParams).s);
  if (!id || !sid) notFound();
  const s = await db.shipment.findFirst({ where: { id: sid, orderId: id }, include: { items: { include: { orderItem: true } }, order: { include: { customer: true, factory: true } } } });
  if (!s) notFound();
  const o = s.order;
  return (
    <div>
      <div className="no-print mb-4 flex justify-between"><Link href={`/orders/${o.id}`} className="link sub">← 返回订单 {o.no}</Link><PrintButton /></div>
      <div className="mx-auto max-w-3xl bg-white p-8 text-[13px] shadow print:shadow-none">
        <div className="text-center text-lg font-semibold">{COMPANY.name}</div>
        <div className="mb-4 text-center text-base">送 货 单</div>
        {sampleEnvironmentLabel() && <p className="mb-2 text-center font-bold text-amber-900">{sampleEnvironmentLabel()} · 模拟单据</p>}
        <div className="mb-3 grid grid-cols-2 gap-1">
          <div>收货单位：{o.factory?.name ?? "—"}</div><div>送货日期：{fmtDateFull(s.shipDate)}</div>
          <div>收货地址：{o.factory?.address ?? "—"}</div><div>订单号：{o.no}（第 {s.batchNo} 批）</div>
          <div>联系人：{o.factory?.contact ?? "—"} {o.factory?.phone ?? ""}</div><div>客户：{o.customer.name}{o.styleNo ? ` · 款号 ${o.styleNo}` : ""}</div>
          <div>物流：{s.carrier ?? "—"} {s.trackingNo ?? ""}</div>
        </div>
        <table className="w-full border-collapse border border-gray-400">
          <thead><tr>{["序号", "型号", "品名", "规格", "颜色", "数量", "单位", "备注"].map((h) => <th key={h} className="border border-gray-400 px-2 py-1.5 font-normal">{h}</th>)}</tr></thead>
          <tbody>
            {s.items.map((si, i) => (
              <tr key={si.id}>
                <td className="border border-gray-400 px-2 py-1.5 text-center">{i + 1}</td>
                <td className="border border-gray-400 px-2">{si.orderItem.modelCode}</td>
                <td className="border border-gray-400 px-2">{si.orderItem.productName}</td>
                <td className="border border-gray-400 px-2">{spec(si.orderItem)}</td>
                <td className="border border-gray-400 px-2">{si.orderItem.color}</td>
                <td className="border border-gray-400 px-2 text-right">{fmtNum(si.qty)}</td>
                <td className="border border-gray-400 px-2">{si.orderItem.unit}</td>
                <td className="border border-gray-400 px-2"></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-10 grid grid-cols-3"><div>送货人：</div><div>收货人签字：</div><div>日期：</div></div>
      </div>
    </div>
  );
}
