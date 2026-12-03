import Link from "next/link";
import { sampleEnvironmentLabel } from "@/lib/environment";
import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { confirmationFields, confirmationView } from "@/lib/orderConfirmation";
import { fmtDateFull, fmtDateTime } from "@/lib/dates";
import { fmtNum, spec } from "@/lib/orders";
import { markConfirmSent } from "@/actions/orders";
import PrintButton from "@/components/PrintButton";
import CopyLinkButton from "@/components/CopyLinkButton";
import { parseId } from "@/lib/params";
import { makeConfirmToken } from "@/lib/confirmToken";

export default async function ConfirmSheet({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string }> }) {
  await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const requested = (await searchParams).version;
  const [order, versions] = await Promise.all([
    db.order.findUnique({ where: { id }, select: confirmationFields }),
    db.orderConfirmation.findMany({ where: { orderId: id }, orderBy: { version: "desc" } }),
  ]);
  if (!order) notFound();
  const archive = requested ? versions.find(v => String(v.version) === requested) : versions.find(v => v.sentAt.getTime() === order.confirmSentAt?.getTime());
  if (requested && !archive) notFound();
  const o = confirmationView(order, archive?.snapshot);
  const company = o.company;
  const total = o.total;
  const notes = o.items.filter((it) => it.mismatchReason).map((it) => `${it.customerAlias ? `${it.modelCode} / ${it.customerAlias}` : it.modelCode}：${it.mismatchReason}，请核对`);
  const imgUrl = `/api/orders/${o.id}/confirm-image${archive ? `?version=${archive.version}` : ""}`;
  const download = `${imgUrl}${archive ? "&" : "?"}dl=1`;
  const confirmUrl = !requested && o.confirmSentAt ? `/confirm/${makeConfirmToken(o.id, o.confirmSentAt.getTime())}` : null;

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="sub"><Link href={`/orders/${o.id}`} className="link">← 返回订单 {o.no}</Link></div>
        <div className="flex flex-wrap gap-2">
          <a href={`${download}`} className="btn btn-primary">下载确认单图片（PNG）</a>
          {confirmUrl && <CopyLinkButton path={confirmUrl} className="btn btn-teal" />}
          <PrintButton label="打印 / 存 PDF" />
          {!requested && o.status === "已制单" && <form action={markConfirmSent.bind(null, o.id)}><button className="btn">已发给客户</button></form>}
          {archive && <span className="sub self-center">第 {archive.version} 版 · {fmtDateTime(archive.sentAt)} 发出{archive.confirmedAt && ` · ${archive.confirmedBy}于 ${fmtDateTime(archive.confirmedAt)} ${archive.channel ?? "确认"}`}</span>}
        </div>
      </div>
      {versions.length > 0 && <div className="no-print mb-3 flex flex-wrap gap-2">
        <Link href={`/orders/${id}/confirm`} className="btn btn-sm">当前确认单</Link>
        {versions.map(v => <Link key={v.id} className={`btn btn-sm ${archive?.id === v.id ? "btn-primary" : ""}`} href={`?version=${v.version}`}>第 {v.version} 版</Link>)}
        {archive?.confirmNote && <span className="sub self-center">确认备注：{archive.confirmNote}</span>}
      </div>}
      <p className="no-print sub mb-3 text-center">点击“下载确认单图片（PNG）”直接发微信，或在手机端长按下方图片卡片保存转发。</p>

      <div className="mx-auto flex max-w-4xl flex-col items-center justify-center gap-6 lg:flex-row lg:items-start">
        <div className="w-[380px] max-w-full overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg">
          <div className="flex items-center gap-3 border-b-4 border-[#00A6A6] bg-[#12304A] px-4 py-3.5 text-white">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 p-1">
              <Image src="/brand/yifanda-mark.svg" alt={company.logoText} width={32} height={32} />
            </div>
            <div>
              <div className="text-[15px] font-semibold">{company.name} · 订单确认单</div>
              {sampleEnvironmentLabel() && <div className="font-semibold text-amber-200">{sampleEnvironmentLabel()} · 模拟单据</div>}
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
                    <td className="py-1.5 text-[15px] font-bold text-[#12304A]">{it.customerAlias ? `${it.modelCode} / ${it.customerAlias}` : it.modelCode}</td>
                    <td className="font-semibold">{spec(it)}</td>
                    <td className="font-semibold">{it.color}</td>
                    <td>{fmtNum(it.qty)}{it.unit}{it.unit === "盘" && <div className="text-gray-500">({fmtNum(it.meters)}米)</div>}</td>
                    <td className="text-right">{it.price.toString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pt-1.5 text-right">合计：<b>{fmtNum(total)} 元</b>（{o.taxIncluded ? "含税" : "不含税"}）</div>
            <div className="mt-2 border-t border-dashed pt-2">
              付款方式：{o.settlement}{o.customer.termDays ? ` ${o.customer.termDays} 天` : ""}<br />
              {notes.length > 0 && <>备注：{notes.join("；")}<br /></>}
              业务员：{o.sales?.name ?? "—"}　电话：{company.phone}<br />
              地址：{company.address}
            </div>
          </div>
          <div className="bg-amber-50 px-4 py-2.5 text-xs text-amber-800">请核对型号、规格、颜色、数量，无误请回复&quot;确认&quot;。<br />确认后安排采购，型号如有错误请在确认前告知。</div>
        </div>

        <div className="no-print w-[380px] max-w-full space-y-2">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>微信转发专用高清图（长按保存）</span>
            <a href={`${download}`} className="link">保存 PNG</a>
          </div>
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imgUrl} alt={`订单 ${o.no} 确认单图片`} className="block w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
