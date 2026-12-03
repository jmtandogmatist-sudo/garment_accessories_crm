import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayDiff, dayKey, fmtDate, fmtDateFull, fmtDateTime } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { ADJ_TYPES, INVOICE_KINDS, METHODS, paidOf, payStatus, r2, suggestRebate, type Party } from "@/lib/finance";
import ConfirmButton from "@/components/ConfirmButton";
import {
  removeLine, addAdjustment, addRebate, updateStatementMeta, setStatementStatus, addInvoice, deleteInvoice, addPayment, deletePayment, allocatePayment,
} from "@/actions/finance";
import { parseId } from "@/lib/params";

export default async function StatementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  await requireCostPage();
  const id = parseId((await params).id);
  if (!id) notFound();
  const { err } = await searchParams;
  const st = await db.statement.findUnique({
    where: { id },
    include: { lines: { orderBy: [{ sort: "asc" }, { id: "asc" }] }, invoices: { orderBy: { date: "asc" } }, payments: { orderBy: { date: "asc" } } },
  });
  if (!st) notFound();
  const party = st.partyType as Party;
  const isC = party === "customer";
  const who = isC ? await db.customer.findUnique({ where: { id: st.customerId! } }) : await db.supplier.findUnique({ where: { id: st.supplierId! } });
  const prepay = await db.payment.findMany({ where: { statementId: null, partyType: party, ...(isC ? { customerId: st.customerId } : { supplierId: st.supplierId }) } });
  const paid = paidOf(st);
  const left = r2(Number(st.amount) - paid);
  const invoiced = r2(st.invoices.reduce((a, i) => a + Number(i.amount), 0));
  const isDraft = st.status === "草稿";
  const live = st.status !== "已作废";
  const late = live && !isDraft && left > 0.005 && st.dueDate && dayDiff(st.dueDate, new Date()) < 0;
  const word = isC ? "收" : "付";
  const goods = st.lines.filter((l) => l.type === "到货").reduce((a, l) => a + Number(l.amount), 0);
  const rebateHint = !isC && who && "rebateRule" in who ? suggestRebate(who.rebateRule, goods) : null;
  const back = `/finance/statements/${st.id}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="sub"><Link href={`/finance?party=${party}`} className="link">对账结算</Link> / <Link href={`/finance/statements?party=${party}`} className="link">{isC ? "客户" : "供应商"}对账单</Link> / {st.no}</div>
          <h1 className="text-xl font-semibold">{st.no} · {who?.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className={`badge ${st.status === "已确认" ? "b-grn" : st.status === "已发送" ? "b-blue" : st.status === "草稿" ? "b-yel" : "b-gray"}`}>{st.status}</span>
            <span className="badge b-gray">{payStatus(st, party)}</span>
            {late && <span className="badge b-red">已过{word}款日期</span>}
            <span className="sub">期间 {fmtDateFull(st.periodStart)} 至 {fmtDateFull(st.periodEnd)} · {who?.settlement}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/export/statement/${st.id}?format=pdf`} className="btn">导出 PDF</a>
          <a href={`/api/export/statement/${st.id}?format=docx`} className="btn">导出 Word</a>
          <a href={`/api/export/statement/${st.id}?format=xlsx`} className="btn">导出 Excel</a>
        </div>
      </div>
      {err && <div className="err">⚠ {err}</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["对账金额", st.amount], [`已${word}`, paid], [`未${word}`, left], ["已开票", invoiced]].map(([l, v]) => (
          <div key={l as string} className={`rounded-xl border p-4 ${l === `未${word}` && late ? "border-red-200 bg-red-50" : "border-gray-200 bg-white"}`}>
            <div className={`text-2xl font-bold ${l === `未${word}` && late ? "text-red-600" : ""}`}>{fmtNum(v as number)}</div>
            <div className="sub mt-0.5 text-[13px]">{l as string}（元）</div>
          </div>
        ))}
      </div>

      {/* 当前步骤 */}
      {live && (
        <div className="card border-blue-200 bg-blue-50 text-[13px]">
          {isDraft && <div className="flex flex-wrap items-center justify-between gap-2"><span>草稿：核对明细，可以删行、加运费 / 返点 / 调整。没问题后导出发给{isC ? "客户" : "供应商"}核对。</span>
            <form action={setStatementStatus.bind(null, st.id, "已发送")}><button className="btn btn-primary">已发给对方核对</button></form></div>}
          {st.status === "已发送" && <div className="space-y-2"><div>{fmtDateTime(st.sentAt)} 已发给对方。对方确认金额后点"对方已确认"；对方说有问题就撤回修改。</div>
            <div className="flex flex-wrap gap-2">
              <form action={setStatementStatus.bind(null, st.id, "已确认")} className="flex gap-2"><input name="confirmedBy" className="input w-56" placeholder={`确认人，如：${isC ? "周小姐微信确认" : "李工确认"}`} /><button className="btn btn-primary">对方已确认</button></form>
              <form action={setStatementStatus.bind(null, st.id, "草稿")}><button className="btn">撤回修改</button></form>
            </div></div>}
          {st.status === "已确认" && <div className="flex flex-wrap items-center justify-between gap-2"><span>{st.confirmedBy} 于 {fmtDateTime(st.confirmedAt)} 确认。{left > 0.005 ? `还有 ${fmtNum(left)} 元未${word}，${word}款日期 ${fmtDate(st.dueDate)}。` : `已${word}清。`}</span>
            <form action={setStatementStatus.bind(null, st.id, "草稿")}><button className="btn">撤回修改</button></form></div>}
          {(isDraft || (st.status !== "已确认" && !st.payments.length)) && (
            <form action={setStatementStatus.bind(null, st.id, "已作废")} className="mt-2 border-t border-blue-200 pt-2"><ConfirmButton className="btn btn-sm btn-danger" message="作废后，里面的明细会退回'还没对账'，可以重新生成。确定作废？">作废这张对账单</ConfirmButton></form>
          )}
        </div>
      )}
      {!live && <div className="card border-gray-300 bg-gray-50 text-[13px]">这张对账单已作废，里面的明细已经退回"还没对账"。</div>}

      <div className="card overflow-x-auto">
        <h3 className="card-title">对账明细（{st.lines.length} 行）</h3>
        <table className="tbl">
          <thead><tr><th>日期</th><th>类型</th><th>订单</th><th>内容</th><th className="text-right">数量</th><th className="text-right">单价</th><th className="text-right">金额</th>{isDraft && <th></th>}</tr></thead>
          <tbody>
            {st.lines.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap">{fmtDate(l.date)}</td>
                <td><span className={`badge ${l.amount.isNegative() ? "b-red" : l.type === "发货" || l.type === "到货" ? "b-gray" : "b-yel"}`}>{l.type}</span></td>
                <td>{l.orderId ? <Link href={`/orders/${l.orderId}`} className="link whitespace-nowrap">{l.orderNo}</Link> : "—"}</td>
                <td>{l.description}</td>
                <td className="text-right whitespace-nowrap">{l.qty != null ? `${fmtNum(l.qty)}${l.unit ?? ""}` : "—"}</td>
                <td className="text-right">{l.unitPrice?.toString() ?? "—"}</td>
                <td className={`text-right ${l.amount.isNegative() ? "text-red-600" : ""}`}>{fmtNum(l.amount)}</td>
                {isDraft && <td><form action={removeLine.bind(null, l.id)}><button className="text-xs text-red-500">移出</button></form></td>}
              </tr>
            ))}
            <tr><td colSpan={6} className="text-right font-medium">合计</td><td className="text-right text-[15px] font-bold">{fmtNum(st.amount)}</td>{isDraft && <td />}</tr>
          </tbody>
        </table>
        {isDraft && (
          <div className="mt-3 space-y-2 border-t pt-3">
            <form action={addAdjustment.bind(null, st.id)} className="flex flex-wrap items-end gap-2">
              <div><label className="label">类型</label><select name="type" className="input w-28">{ADJ_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
              <div className="min-w-64 flex-1"><label className="label">说明</label><input name="description" className="input" placeholder={isC ? "如：11 月运费 / 尾数抹零" : "如：代发运费 3 件 × 15 元"} /></div>
              <div><label className="label">金额（扣减填负数）</label><input name="amount" type="number" step="0.01" className="input w-36" /></div>
              <button className="btn">加一行</button>
            </form>
            {!isC && (
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <form action={addRebate.bind(null, st.id)}><button className="btn btn-sm">按返点规则自动加返点</button></form>
                <span className="sub">{rebateHint ? rebateHint.text : "这个供应商没有设置返点规则"}</span>
              </div>
            )}
            <p className="sub">移出的明细会回到"还没对账"，可以放进下一张对账单。</p>
          </div>
        )}
      </div>

      <form action={updateStatementMeta.bind(null, st.id)} className="card flex flex-wrap items-end gap-2">
        <div><label className="label">{word}款日期</label><input type="date" name="dueDate" className="input" defaultValue={st.dueDate ? dayKey(st.dueDate) : ""} /></div>
        <div className="min-w-64 flex-1"><label className="label">备注</label><input name="note" className="input" defaultValue={st.note ?? ""} /></div>
        <button className="btn">保存</button>
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="card-title">{isC ? "开出的发票" : "收到的发票"}（{st.invoices.length}）</h3>
          {st.invoices.length > 0 && (
            <table className="tbl mb-3"><tbody>{st.invoices.map((i) => (
              <tr key={i.id}><td>{fmtDate(i.date)}</td><td>{i.kind}</td><td>{i.invoiceNo}</td><td className="text-right">{fmtNum(i.amount)}</td><td className="sub">{i.note}</td>
                <td><form action={deleteInvoice.bind(null, i.id)}><ConfirmButton className="text-xs text-red-500" message="删除这张发票记录？">删除</ConfirmButton></form></td></tr>
            ))}</tbody></table>
          )}
          {live && !isDraft ? (
            <form action={addInvoice.bind(null, st.id)} className="grid grid-cols-2 gap-2 md:grid-cols-3">
              <input name="invoiceNo" className="input" placeholder="发票号" />
              <select name="kind" className="input">{INVOICE_KINDS.map((k) => <option key={k}>{k}</option>)}</select>
              <input name="amount" type="number" step="0.01" className="input" placeholder="金额" defaultValue={r2(Number(st.amount) - invoiced) > 0 ? r2(Number(st.amount) - invoiced) : ""} />
              <input name="date" type="date" className="input" defaultValue={dayKey(new Date())} />
              <input name="note" className="input" placeholder="备注" />
              <button className="btn">登记发票</button>
            </form>
          ) : <div className="sub">{isDraft ? "对账单发给对方后可以登记发票。" : ""}</div>}
          {live && !isDraft && Math.abs(invoiced - Number(st.amount)) > 0.005 && invoiced > 0 && <p className="mt-2 text-xs text-amber-700">发票合计 {fmtNum(invoiced)} 和对账金额 {fmtNum(st.amount)} 不一致</p>}
        </div>

        <div className="card">
          <h3 className="card-title">{word}款记录（{st.payments.length}）</h3>
          {st.payments.length > 0 && (
            <table className="tbl mb-3"><tbody>{st.payments.map((p) => (
              <tr key={p.id}><td>{fmtDate(p.date)}</td><td>{p.method}</td><td className="text-right">{fmtNum(p.amount)}</td><td className="sub">{p.note}</td>
                <td><form action={deletePayment.bind(null, p.id, back)}><ConfirmButton className="text-xs text-red-500" message={`删除这笔${word}款记录？`}>删除</ConfirmButton></form></td></tr>
            ))}</tbody></table>
          )}
          {live && !isDraft ? (
            <>
              <form action={addPayment} className="grid grid-cols-2 gap-2 md:grid-cols-3">
                <input type="hidden" name="statementId" value={st.id} />
                <input name="amount" type="number" step="0.01" className="input" placeholder="金额" defaultValue={left > 0 ? left : ""} />
                <select name="method" className="input">{METHODS.map((m) => <option key={m}>{m}</option>)}</select>
                <input name="date" type="date" className="input" defaultValue={dayKey(new Date())} />
                <input name="note" className="input md:col-span-2" placeholder="备注，如：银行流水号" />
                <button className="btn btn-primary">登记{word}款</button>
              </form>
              {prepay.length > 0 && (
                <div className="mt-3 space-y-1 border-t pt-3 text-[13px]">
                  <div className="font-medium">这个{isC ? "客户" : "供应商"}有 {prepay.length} 笔预{word}款还没对应：</div>
                  {prepay.map((p) => (
                    <form key={p.id} action={allocatePayment.bind(null, p.id)} className="flex items-center gap-2">
                      <input type="hidden" name="statementId" value={st.id} /><input type="hidden" name="back" value={back} />
                      <span>{fmtDate(p.date)} {p.method} {fmtNum(p.amount)} 元 {p.note ?? ""}</span><button className="btn btn-sm">抵扣这张对账单</button>
                    </form>
                  ))}
                </div>
              )}
            </>
          ) : <div className="sub">{isDraft ? `对账单发给对方后可以登记${word}款。` : ""}</div>}
        </div>
      </div>
    </div>
  );
}
