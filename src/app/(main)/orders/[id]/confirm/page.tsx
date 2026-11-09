import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { COMPANY } from "@/lib/company";
import { fmtDateFull, fmtDateTime } from "@/lib/dates";
import { fmtNum, spec } from "@/lib/orders";
import { markConfirmSent } from "@/actions/orders";
import PrintButton from "@/components/PrintButton";

export default async function ConfirmSheet({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const id = Number((await params).id);
  const o = await db.order.findUnique({
    where: { id },
    include: { customer: true, factory: true, sales: true, items: { orderBy: { sort: "asc" } } },
  });
  if (!o) notFound();
  const total = o.items.reduce((a, it) => a + it.amount, 0);
  const notes = o.items.filter((it) => it.mismatchReason).map((it) => `${it.modelCode}：${it.mismatchReason}，请核对`);
  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="sub"><Link href={`/orders/${o.id}`} className="link">← 返回订单 {o.no}</Link></div>
        <div className="flex gap-2">
          <PrintButton label="打印 / 存 PDF" />
          {o.status === "已制单" && <form action={markConfirmSent.bind(null, o.id)}><button className="btn btn-primary">已发给客户</button></form>}
          {o.confirmSentAt && <span className="sub self-center">已于 {fmtDateTime(o.confirmSentAt)} 发出</span>}
        </div>
      </div>
      <p className="no-print sub mb-3 text-center">手机上截图或长按保存，直接转发到客户微信。（正式版会做成一键生成图片）</p>
      <div className="mx-auto w-[380px] max-w-full overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg">
        <div className="flex items-center gap-3 bg-[#1f2a44] px-4 py-3.5 text-white">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/20 text-[10px]">{COMPANY.logoText}</div>
          <div>
            <div className="text-[15px] font-semibold">{COMPANY.name} · 订单确认单</div>
            <div className="text-xs opacity-80">{o.no} · {fmtDateFull(o.madeAt ?? o.receivedAt)}</div>
          </div>
        </div>
        <div className="space-y-0.5 px-4 py-3 text-[13px] leading-relaxed">
          <div>客户：{o.customer.name}{o.styleNo && `　款号：${o.styleNo}`}</div>
          {o.poNo && <div>PO：{o.poNo}</div>}
          <div>收货：{o.factory ? `${o.factory.name}${o.factory.contact ? `（${o.factory.contact} ${o.factory.phone ?? ""}）` : ""}` : "—"}</div>
          <div>交期：<b>{fmtDateFull(o.dueDate)}</b>　发货：{o.shipMode}</div>
          <table className="mt-2 w-full text-xs">
            <thead><tr className="border-b text-gray-500"><th className="py-1 text-left font-normal">型号</th><th className="text-left font-normal">规格</th><th className="text-left font-normal">颜色</th><th className="text-left font-normal">数量</th><th className="text-right font-normal">单价</th></tr></thead>
            <tbody>
              {o.items.map((it) => (
                <tr key={it.id} className="border-b border-gray-100">
                  <td className="py-1.5 text-[15px] font-bold">{it.modelCode}</td>
                  <td className="font-semibold">{spec(it)}</td>
                  <td className="font-semibold">{it.color}</td>
                  <td>{fmtNum(it.qty)}{it.unit}{it.unit === "盘" && <div className="text-gray-500">({fmtNum(it.meters)}米)</div>}</td>
                  <td className="text-right">{it.price}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pt-1.5 text-right">合计：<b>{fmtNum(total)} 元</b>（{o.taxIncluded ? "含税" : "不含税"}）</div>
          <div className="mt-2 border-t border-dashed pt-2">
            付款方式：{o.settlement}{o.customer.termDays ? ` ${o.customer.termDays} 天` : ""}<br />
            {notes.length > 0 && <>备注：{notes.join("；")}<br /></>}
            业务员：{o.sales?.name ?? "—"}　电话：{COMPANY.phone}<br />
            地址：{COMPANY.address}
          </div>
        </div>
        <div className="bg-amber-50 px-4 py-2.5 text-xs text-amber-800">请核对型号、规格、颜色、数量，无误请回复"确认"。<br />确认后安排采购，型号如有错误请在确认前告知。</div>
      </div>
    </div>
  );
}
