import Image from "next/image";
import { db } from "@/lib/db";
import { verifyConfirmToken } from "@/lib/confirmToken";
import { COMPANY } from "@/lib/company";
import { fmtDateFull, fmtDateTime } from "@/lib/dates";
import { fmtNum, spec } from "@/lib/orders";
import { submitPublicConfirm } from "@/actions/publicConfirm";

export const dynamic = "force-dynamic";

function InvalidCard({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-xl text-amber-600">!</div>
        <h1 className="text-lg font-semibold text-[#12304A]">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">{desc}</p>
        <p className="mt-6 text-xs text-slate-400">
          {COMPANY.name} · {COMPANY.phone}
        </p>
      </div>
    </div>
  );
}

/** 客户免登录一次性安全确认页（绝不暴露内部成本/进价/毛利） */
export default async function PublicConfirmPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const { token } = await params;
  const { ok, err } = await searchParams;
  const parsed = verifyConfirmToken(token);
  if (!parsed) {
    return <InvalidCard title="确认链接无效或已过期" desc="该链接可能已超过 14 天有效期或地址不完整，请联系业务员重新发送确认链接。" />;
  }

  const o = await db.order.findUnique({
    where: { id: parsed.oid },
    select: {
      id: true,
      no: true,
      status: true,
      styleNo: true,
      poNo: true,
      dueDate: true,
      shipMode: true,
      settlement: true,
      taxIncluded: true,
      madeAt: true,
      receivedAt: true,
      confirmSentAt: true,
      confirmedAt: true,
      confirmedBy: true,
      confirmNote: true,
      customer: { select: { name: true, termDays: true } },
      factory: { select: { name: true, contact: true, phone: true } },
      sales: { select: { name: true } },
      items: {
        orderBy: { sort: "asc" },
        select: { id: true, modelCode: true, thickness: true, width: true, color: true, qty: true, unit: true, meters: true, price: true, amount: true, mismatchReason: true },
      },
    },
  });

  if (!o) return <InvalidCard title="未找到对应订单" desc="请联系业务员核实订单编号。" />;
  const curVersion = o.confirmSentAt?.getTime() ?? 0;
  if (curVersion !== parsed.v) {
    return <InvalidCard title="订单内容已变更，旧链接已自动作废" desc="业务员已修改该订单并重新制单，请通过最新确认单链接核对确认。" />;
  }
  if (o.status === "已取消") {
    return <InvalidCard title="该订单已取消" desc={`订单 ${o.no} 已取消，无需确认。如有疑问请联系业务员。`} />;
  }

  const total = o.items.reduce((a, it) => a + it.amount, 0);
  const notes = o.items.filter((it) => it.mismatchReason).map((it) => `${it.modelCode}：${it.mismatchReason}，请核对`);
  const waiting = o.status === "待客户确认";

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl space-y-5 animate-fade-up">
        {/* 顶栏身份 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#12304A] p-1.5 shadow-sm">
              <Image src="/brand/yifanda-mark.svg" alt="" width={28} height={28} />
            </div>
            <div>
              <div className="text-[15px] font-semibold text-[#12304A]">{COMPANY.name}</div>
              <div className="text-xs text-slate-500">YIFANDA · SEAM SOLUTIONS · 在线订单确认</div>
            </div>
          </div>
          <span className={`badge ${waiting ? "b-yel" : "b-grn"}`}>
            {waiting ? "待您核对确认" : `已确认 · ${o.status}`}
          </span>
        </div>

        {ok === "1" && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <b>✓ 您已成功确认订单 {o.no}！</b> 我们已收到确认记录，将立即为您安排采购与备货。
          </div>
        )}
        {err && <div className="err">⚠ {err}</div>}

        {/* 主确认单卡片（Stripe Invoice 风格） */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-[#0E263D] to-[#12304A] px-6 py-5 text-white">
            <div>
              <div className="text-xs tracking-wider text-[#79EFE7] uppercase">Order Confirmation</div>
              <h1 className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums">{o.no}</h1>
              <div className="mt-1 text-xs text-slate-300">制单日期：{fmtDateFull(o.madeAt ?? o.receivedAt)}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-300">订单总额（{o.taxIncluded ? "含税" : "不含税"}）</div>
              <div className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">¥ {fmtNum(total)}</div>
            </div>
          </div>

          <div className="grid gap-4 border-b border-slate-100 bg-slate-50/50 px-6 py-4 text-[13px] sm:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs text-slate-400">客户信息</div>
              <div className="font-semibold text-slate-900">{o.customer.name}</div>
              {o.styleNo && <div className="text-slate-600">客户款号：{o.styleNo}</div>}
              {o.poNo && <div className="text-slate-600">客户 PO：{o.poNo}</div>}
            </div>
            <div className="space-y-1">
              <div className="text-xs text-slate-400">交付与收货</div>
              <div className="font-semibold text-[#12304A]">要求交期：{fmtDateFull(o.dueDate)}</div>
              <div className="text-slate-600">
                收货工厂：{o.factory ? `${o.factory.name}${o.factory.contact ? `（${o.factory.contact} ${o.factory.phone ?? ""}）` : ""}` : "—"}
              </div>
              <div className="text-slate-600">发货方式：{o.shipMode} · {o.settlement}{o.customer.termDays ? ` ${o.customer.termDays} 天` : ""}</div>
            </div>
          </div>

          <div className="overflow-x-auto px-6 py-4">
            <table className="tbl">
              <thead>
                <tr>
                  <th>型号</th>
                  <th>规格</th>
                  <th>颜色</th>
                  <th className="text-right">数量</th>
                  <th className="text-right">单价</th>
                  <th className="text-right">小计</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((it) => (
                  <tr key={it.id}>
                    <td className="text-[15px] font-bold text-[#12304A]">{it.modelCode}</td>
                    <td className="font-medium">{spec(it)}</td>
                    <td>{it.color || "—"}</td>
                    <td className="text-right font-medium">
                      {fmtNum(it.qty)} {it.unit}
                      {it.unit === "盘" && <div className="sub">({fmtNum(it.meters)} 米)</div>}
                    </td>
                    <td className="text-right">{it.price}</td>
                    <td className="text-right font-semibold">{fmtNum(it.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {notes.length > 0 && (
            <div className="mx-6 mb-4 rounded-xl border-l-4 border-[#F26A3D] bg-orange-50/80 px-4 py-3 text-[13px] text-orange-950">
              <div className="font-semibold">特别核对提示（与历史确认方案存在差异）：</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {notes.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </div>
          )}

          {/* 确认动作区 */}
          <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-5">
            {waiting ? (
              <form action={submitPublicConfirm.bind(null, token)} className="space-y-3">
                <div className="text-sm font-semibold text-[#12304A]">请核对以上型号、规格、颜色、数量与单价</div>
                <p className="text-xs text-slate-500">点击确认后系统将记录确认凭证并进入采购/备货流程；如需调整请直接微信联系业务员。</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label">您的姓名 / 称呼 *</label>
                    <input name="confirmedBy" required maxLength={60} className="input" placeholder="如：周小姐 / 张经理" />
                  </div>
                  <div>
                    <label className="label">补充备注（选填）</label>
                    <input name="confirmNote" maxLength={300} className="input" placeholder="如：请按要求时间发至东莞仓" />
                  </div>
                </div>
                <button className="btn btn-teal w-full py-2.5 text-[14px] font-semibold sm:w-auto sm:px-6">
                  ✓ 核对无误，确认此订单
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-[13px] text-emerald-900">
                <div>
                  <div className="font-semibold">✓ 该订单已完成客户确认</div>
                  <div className="mt-0.5 text-xs text-emerald-800/80">
                    确认人：{o.confirmedBy ?? "客户"} · 确认时间：{fmtDateTime(o.confirmedAt)}
                    {o.confirmNote ? ` · 备注：${o.confirmNote}` : ""}
                  </div>
                </div>
                <span className="badge b-grn">当前状态：{o.status}</span>
              </div>
            )}
          </div>
        </div>

        <footer className="text-center text-xs text-slate-400">
          业务联系人：{o.sales?.name ?? "客服团队"} · 电话：{COMPANY.phone} · 地址：{COMPANY.address}
        </footer>
      </div>
    </div>
  );
}
