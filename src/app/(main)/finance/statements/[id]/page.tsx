import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayDiff, dayKey, fmtDate, fmtDateFull, fmtDateTime } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { cents, decimal, sumMoney } from "@/lib/money";
import {
  ADJ_TYPES,
  INVOICE_KINDS,
  METHODS,
  paidOf,
  payStatus,
  suggestRebate,
  type Party,
} from "@/lib/finance";
import ConfirmButton from "@/components/ConfirmButton";
import CopyTextButton from "@/components/CopyTextButton";
import {
  removeLine,
  addAdjustment,
  addRebate,
  updateStatementMeta,
  setStatementStatus,
  addInvoice,
  deleteInvoice,
  addPayment,
  deletePayment,
  allocatePayment,
} from "@/actions/finance";
import { parseId } from "@/lib/params";

export default async function StatementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  await requireCostPage();
  const id = parseId((await params).id);
  if (!id) notFound();
  const { err } = await searchParams;
  const st = await db.statement.findUnique({
    where: { id },
    include: {
      lines: { orderBy: [{ sort: "asc" }, { id: "asc" }] },
      invoices: { orderBy: { date: "asc" } },
      payments: { orderBy: { date: "asc" } },
    },
  });
  if (!st) notFound();

  const party = st.partyType as Party;
  const isC = party === "customer";
  const who = isC
    ? await db.customer.findUnique({ where: { id: st.customerId! } })
    : await db.supplier.findUnique({ where: { id: st.supplierId! } });
  const prepay = await db.payment.findMany({
    where: {
      statementId: null,
      partyType: party,
      ...(isC ? { customerId: st.customerId } : { supplierId: st.supplierId }),
    },
  });

  const paid = paidOf(st);
  const leftDec = decimal(st.amount).minus(paid);
  const left = cents(leftDec).toNumber();
  const invoiced = cents(sumMoney(st.invoices.map((i) => i.amount))).toNumber();
  const isDraft = st.status === "草稿";
  const live = st.status !== "已作废";
  const late = live && !isDraft && leftDec.greaterThan(0.005) && !!st.dueDate && dayDiff(st.dueDate, new Date()) < 0;
  const word = isC ? "收" : "付";
  const goods = cents(
    sumMoney(st.lines.filter((l) => l.type === "到货").map((l) => l.amount)),
  ).toNumber();
  const rebateHint =
    !isC && who && "rebateRule" in who ? suggestRebate(who.rebateRule, goods) : null;
  const back = `/finance/statements/${st.id}`;
  const pStatus = payStatus(st, party);

  const summaryCards = [
    { label: "对账金额", value: st.amount, highlight: false },
    { label: `已${word}`, value: paid, highlight: false },
    { label: `未${word}`, value: left, highlight: late },
    { label: "已开票", value: invoiced, highlight: false },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="sub">
            <Link href={`/finance?party=${party}`} className="link">
              对账结算
            </Link>{" "}
            /{" "}
            <Link href={`/finance/statements?party=${party}`} className="link">
              {isC ? "客户" : "供应商"}对账单
            </Link>{" "}
            / {st.no}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <h1 className="font-mono text-xl font-semibold tracking-tight text-[#0F172A]">
              {st.no}
            </h1>
            <CopyTextButton text={st.no} label="复制对账单号" />
            <span className="text-xl font-semibold text-[#0F172A]">· {who?.name}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span
              className={`badge ${
                st.status === "已确认"
                  ? "b-grn"
                  : st.status === "已发送"
                    ? "b-blue"
                    : st.status === "草稿"
                      ? "b-yel"
                      : "b-gray"
              }`}
            >
              {st.status}
            </span>
            <span
              className={`badge ${
                pStatus === "已收清" || pStatus === "已付清"
                  ? "b-grn"
                  : pStatus === "部分收款" || pStatus === "部分付款"
                    ? "b-yel"
                    : "b-gray"
              }`}
            >
              {pStatus}
            </span>
            {late && <span className="badge b-red">已过{word}款日期</span>}
            <span className="sub font-mono tabular-nums">
              期间 {fmtDateFull(st.periodStart)} 至 {fmtDateFull(st.periodEnd)} · {who?.settlement}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/export/statement/${st.id}?format=pdf`} className="btn btn-sm">
            导出 PDF
          </a>
          <a href={`/api/export/statement/${st.id}?format=docx`} className="btn btn-sm">
            导出 Word
          </a>
          <a href={`/api/export/statement/${st.id}?format=xlsx`} className="btn btn-sm">
            导出 Excel
          </a>
        </div>
      </div>

      {err && <div className="err">⚠ {err}</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {summaryCards.map((c) => (
          <div
            key={c.label}
            className={`rounded-xl border border-t-2 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
              c.highlight
                ? "border-[#EF4444]/40 border-t-[#EF4444] bg-red-50/75"
                : "border-[#E2E8F0] border-t-[#0284C7] bg-white"
            }`}
          >
            <div
              className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${
                c.highlight ? "text-[#EF4444]" : "text-[#0F172A]"
              }`}
            >
              {fmtNum(c.value)}
            </div>
            <div className="sub mt-0.5 text-[13px]">{c.label}（元）</div>
          </div>
        ))}
      </div>

      {/* 当前流程流转条 */}
      {live && (
        <div className="rounded-xl border border-sky-200 bg-[#F0F9FF] p-4 text-[13px] text-[#0F172A]">
          {isDraft && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                草稿：核对明细，可删行或追加运费 / 返点 / 调整。确认无误后导出发给
                {isC ? "客户" : "供应商"}核对。
              </span>
              <form action={setStatementStatus.bind(null, st.id, "已发送")}>
                <button className="btn btn-primary">已发给对方核对</button>
              </form>
            </div>
          )}
          {st.status === "已发送" && (
            <div className="space-y-2">
              <div>
                {fmtDateTime(st.sentAt)} 已发给对方。对方确认金额后点击“对方已确认”；如需修改请先撤回。
              </div>
              <div className="flex flex-wrap gap-2">
                <form action={setStatementStatus.bind(null, st.id, "已确认")} className="flex gap-2">
                  <input
                    name="confirmedBy"
                    className="input w-56"
                    placeholder={`确认人，如：${isC ? "周小姐微信确认" : "李工确认"}`}
                  />
                  <button className="btn btn-primary">对方已确认</button>
                </form>
                <form action={setStatementStatus.bind(null, st.id, "草稿")}>
                  <button className="btn">撤回修改</button>
                </form>
              </div>
            </div>
          )}
          {st.status === "已确认" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="tabular-nums">
                {st.confirmedBy} 于 {fmtDateTime(st.confirmedAt)} 确认。
                {leftDec.greaterThan(0.005)
                  ? `还有 ${fmtNum(left)} 元未${word}，${word}款日期 ${fmtDate(st.dueDate)}。`
                  : `已${word}清。`}
              </span>
              <form action={setStatementStatus.bind(null, st.id, "草稿")}>
                <button className="btn">撤回修改</button>
              </form>
            </div>
          )}
          {(isDraft || (st.status !== "已确认" && !st.payments.length)) && (
            <form
              action={setStatementStatus.bind(null, st.id, "已作废")}
              className="mt-2.5 border-t border-sky-200 pt-2.5"
            >
              <ConfirmButton
                className="btn btn-sm btn-danger"
                message="作废后，里面的明细会退回“还没对账”，可以重新生成。确定作废？"
              >
                作废这张对账单
              </ConfirmButton>
            </form>
          )}
        </div>
      )}

      {!live && (
        <div className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-[13px] text-[#475569]">
          这张对账单已作废，里面的明细已经退回“还没对账”。
        </div>
      )}

      {/* 对账明细（注意：移出按钮所在 <form> 必须直接位于 <tr> -> <td> 内以兼容 E2E f.parentNode!.parentNode!） */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
          <h3 className="card-title mb-0 tabular-nums">对账明细（{st.lines.length} 行）</h3>
        </div>
        <div className="max-h-[55vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">日期</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">类型</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">订单</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">内容</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">数量</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">单价</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">金额</th>
                {isDraft && <th className="bg-[#F8FAFC] text-right whitespace-nowrap">操作</th>}
              </tr>
            </thead>
            <tbody>
              {st.lines.map((l) => (
                <tr key={l.id} className="hover:bg-[#F8FAFC]">
                  <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                    {fmtDate(l.date)}
                  </td>
                  <td className="whitespace-nowrap">
                    <span
                      className={`badge ${
                        l.amount.isNegative()
                          ? "b-red"
                          : l.type === "发货" || l.type === "到货"
                            ? "b-gray"
                            : "b-yel"
                      }`}
                    >
                      {l.type}
                    </span>
                  </td>
                  <td className="whitespace-nowrap">
                    {l.orderId ? (
                      <Link href={`/orders/${l.orderId}`} className="link font-mono">
                        {l.orderNo}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="text-xs text-[#334155]">{l.description}</td>
                  <td className="text-right font-mono whitespace-nowrap tabular-nums">
                    {l.qty != null ? `${fmtNum(l.qty)}${l.unit ?? ""}` : "—"}
                  </td>
                  <td className="text-right font-mono whitespace-nowrap tabular-nums">
                    {l.unitPrice?.toString() ?? "—"}
                  </td>
                  <td
                    className={`text-right font-mono font-medium whitespace-nowrap tabular-nums ${
                      l.amount.isNegative() ? "text-[#EF4444]" : "text-[#0F172A]"
                    }`}
                  >
                    {fmtNum(l.amount)}
                  </td>
                  {isDraft && (
                    <td className="text-right whitespace-nowrap">
                      <form action={removeLine.bind(null, l.id)}>
                        <button className="text-xs font-medium text-[#EF4444] hover:underline">移出</button>
                      </form>
                    </td>
                  )}
                </tr>
              ))}
              <tr className="bg-[#F8FAFC]">
                <td colSpan={6} className="text-right font-medium text-[#475569]">
                  合计
                </td>
                <td className="text-right font-mono text-[15px] font-bold text-[#0F172A] tabular-nums">
                  {fmtNum(st.amount)}
                </td>
                {isDraft && <td />}
              </tr>
            </tbody>
          </table>
        </div>

        {isDraft && (
          <div className="space-y-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
            <form action={addAdjustment.bind(null, st.id)} className="flex flex-wrap items-end gap-2">
              <div>
                <label className="label">类型</label>
                <select name="type" className="input h-8 w-28 py-1 text-xs">
                  {ADJ_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="min-w-64 flex-1">
                <label className="label">说明</label>
                <input
                  name="description"
                  className="input h-8 py-1 text-xs"
                  placeholder={isC ? "如：11 月运费 / 尾数抹零" : "如：代发运费 3 件 × 15 元"}
                />
              </div>
              <div>
                <label className="label">金额（扣减填负数）</label>
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  className="input h-8 w-36 py-1 font-mono text-xs tabular-nums"
                />
              </div>
              <button className="btn btn-sm h-8">加一行</button>
            </form>
            {!isC && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <form action={addRebate.bind(null, st.id)}>
                  <button className="btn btn-sm">按返点规则自动加返点</button>
                </form>
                <span className="sub">
                  {rebateHint ? rebateHint.text : "这个供应商没有设置返点规则"}
                </span>
              </div>
            )}
            <p className="sub">移出的明细会回到“还没对账”，可纳入后续对账单。</p>
          </div>
        )}
      </div>

      <form action={updateStatementMeta.bind(null, st.id)} className="card flex flex-wrap items-end gap-2">
        <div>
          <label className="label">{word}款日期</label>
          <input
            type="date"
            name="dueDate"
            className="input font-mono tabular-nums"
            defaultValue={st.dueDate ? dayKey(st.dueDate) : ""}
          />
        </div>
        <div className="min-w-64 flex-1">
          <label className="label">备注</label>
          <input name="note" className="input" defaultValue={st.note ?? ""} />
        </div>
        <button className="btn">保存</button>
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="card-title tabular-nums">
            {isC ? "开出的发票" : "收到的发票"}（{st.invoices.length}）
          </h3>
          {st.invoices.length > 0 && (
            <table className="tbl mb-3">
              <tbody>
                {st.invoices.map((i) => (
                  <tr key={i.id}>
                    <td className="font-mono text-xs text-[#475569] tabular-nums">{fmtDate(i.date)}</td>
                    <td className="text-xs">{i.kind}</td>
                    <td className="font-mono text-xs font-medium text-[#0F172A]">{i.invoiceNo}</td>
                    <td className="text-right font-mono font-medium tabular-nums">{fmtNum(i.amount)}</td>
                    <td className="sub">{i.note}</td>
                    <td className="text-right">
                      <form action={deleteInvoice.bind(null, i.id)}>
                        <ConfirmButton
                          className="text-xs font-medium text-[#EF4444] hover:underline"
                          message="删除这张发票记录？"
                        >
                          删除
                        </ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {live && !isDraft ? (
            <form action={addInvoice.bind(null, st.id)} className="grid grid-cols-2 gap-2 md:grid-cols-3">
              <input name="invoiceNo" className="input font-mono" placeholder="发票号" />
              <select name="kind" className="input">
                {INVOICE_KINDS.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <input
                name="amount"
                type="number"
                step="0.01"
                className="input font-mono tabular-nums"
                placeholder="金额"
                defaultValue={
                  cents(decimal(st.amount).minus(invoiced)).greaterThan(0)
                    ? cents(decimal(st.amount).minus(invoiced)).toNumber()
                    : ""
                }
              />
              <input
                name="date"
                type="date"
                className="input font-mono tabular-nums"
                defaultValue={dayKey(new Date())}
              />
              <input name="note" className="input" placeholder="备注" />
              <button className="btn">登记发票</button>
            </form>
          ) : (
            <div className="sub">{isDraft ? "对账单发给对方后可以登记发票。" : ""}</div>
          )}
          {live && !isDraft && Math.abs(invoiced - Number(st.amount)) > 0.005 && invoiced > 0 && (
            <p className="mt-2 text-xs font-medium text-amber-700 tabular-nums">
              发票合计 {fmtNum(invoiced)} 和对账金额 {fmtNum(st.amount)} 不一致
            </p>
          )}
        </div>

        <div className="card">
          <h3 className="card-title tabular-nums">
            {word}款记录（{st.payments.length}）
          </h3>
          {st.payments.length > 0 && (
            <table className="tbl mb-3">
              <tbody>
                {st.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="font-mono text-xs text-[#475569] tabular-nums">{fmtDate(p.date)}</td>
                    <td>
                      <span className="badge b-gray">{p.method}</span>
                    </td>
                    <td className="text-right font-mono font-medium tabular-nums">{fmtNum(p.amount)}</td>
                    <td className="sub">{p.note}</td>
                    <td className="text-right">
                      <form action={deletePayment.bind(null, p.id, back)}>
                        <ConfirmButton
                          className="text-xs font-medium text-[#EF4444] hover:underline"
                          message={`删除这笔${word}款记录？`}
                        >
                          删除
                        </ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {live && !isDraft ? (
            <>
              <form action={addPayment} className="grid grid-cols-2 gap-2 md:grid-cols-3">
                <input type="hidden" name="statementId" value={st.id} />
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  className="input font-mono tabular-nums"
                  placeholder="金额"
                  defaultValue={left > 0 ? left : ""}
                />
                <select name="method" className="input">
                  {METHODS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <input
                  name="date"
                  type="date"
                  className="input font-mono tabular-nums"
                  defaultValue={dayKey(new Date())}
                />
                <input name="note" className="input md:col-span-2" placeholder="备注，如：银行流水号" />
                <button className="btn btn-primary">登记{word}款</button>
              </form>
              {prepay.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t border-[#E2E8F0] pt-3 text-xs">
                  <div className="font-medium text-[#0F172A]">
                    这个{isC ? "客户" : "供应商"}有 {prepay.length} 笔预{word}款还没对应：
                  </div>
                  {prepay.map((p) => (
                    <form key={p.id} action={allocatePayment.bind(null, p.id)} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="statementId" value={st.id} />
                      <input type="hidden" name="back" value={back} />
                      <span className="font-mono text-[#334155] tabular-nums">
                        {fmtDate(p.date)} {p.method} {fmtNum(p.amount)} 元 {p.note ?? ""}
                      </span>
                      <button className="btn btn-sm">抵扣这张对账单</button>
                    </form>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="sub">{isDraft ? `对账单发给对方后可以登记${word}款。` : ""}</div>
          )}
        </div>
      </div>
    </div>
  );
}
