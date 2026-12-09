import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayKey, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { cents, decimal, sumMoney } from "@/lib/money";
import { METHODS, paidOf, type Party } from "@/lib/finance";
import { addPayment, deletePayment, allocatePayment } from "@/actions/finance";
import ConfirmButton from "@/components/ConfirmButton";

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ party?: string; err?: string }>;
}) {
  await requireCostPage();
  const sp = await searchParams;
  const party: Party = sp.party === "supplier" ? "supplier" : "customer";
  const isC = party === "customer";
  const word = isC ? "收" : "付";

  const [list, parties, openSt] = await Promise.all([
    db.payment.findMany({
      where: { partyType: party },
      include: { statement: true },
      orderBy: { date: "desc" },
      take: 300,
    }),
    isC
      ? db.customer.findMany({ orderBy: { name: "asc" } })
      : db.supplier.findMany({ orderBy: { id: "asc" } }),
    db.statement.findMany({
      where: { partyType: party, status: { in: ["已发送", "已确认"] } },
      include: { payments: true },
    }),
  ]);

  const nm = (p: { customerId: number | null; supplierId: number | null }) =>
    parties.find((x) => x.id === (isC ? p.customerId : p.supplierId))?.name ?? "—";
  const back = `/finance/payments?party=${party}`;
  const totalAmount = cents(sumMoney(list.map((p) => p.amount))).toNumber();
  const unallocatedCount = list.filter((p) => !p.statement).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="sub">
            <Link href={`/finance?party=${party}`} className="link">
              对账结算
            </Link>{" "}
            / {word}款记录
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">{word}款记录</h1>
          <p className="sub mt-0.5 tabular-nums">
            共 {list.length} 笔，合计 ¥{fmtNum(totalAmount)}
            {unallocatedCount > 0 ? ` · ${unallocatedCount} 笔预${word}款待抵扣` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5">
            <Link
              href="/finance/payments?party=customer"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                isC ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              收款（客户）
            </Link>
            <Link
              href="/finance/payments?party=supplier"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                !isC ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              付款（供应商）
            </Link>
          </div>
          <Link href={`/finance/statements?party=${party}`} className="btn btn-sm">
            对账单列表
          </Link>
        </div>
      </div>

      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <form action={addPayment} className="card grid gap-3 md:grid-cols-6 md:items-end">
        <div className="md:col-span-6">
          <h3 className="card-title mb-0">
            登记预{word}款 / 未绑定对账单的{word}款（{isC ? "预付客户先打款" : "先付定金"}时用）
          </h3>
        </div>
        <input type="hidden" name="party" value={party} />
        <input type="hidden" name="back" value={back} />
        <div>
          <label className="label">{isC ? "客户" : "供应商"}</label>
          <select name="partyId" className="input" required>
            <option value="">请选择</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">金额</label>
          <input name="amount" type="number" step="0.01" className="input font-mono tabular-nums" />
        </div>
        <div>
          <label className="label">方式</label>
          <select name="method" className="input">
            {METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">日期</label>
          <input name="date" type="date" className="input font-mono tabular-nums" defaultValue={dayKey(new Date())} />
        </div>
        <div>
          <label className="label">备注</label>
          <input name="note" className="input" />
        </div>
        <button className="btn btn-primary">登记</button>
      </form>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[64vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">日期</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">{isC ? "客户" : "供应商"}</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">金额</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">方式</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">对应对账单 / 核销</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">备注</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const cands = openSt.filter(
                  (s) =>
                    (isC ? s.customerId === p.customerId : s.supplierId === p.supplierId) &&
                    decimal(s.amount).minus(paidOf(s)).greaterThan(0.005),
                );
                return (
                  <tr key={p.id} className="group transition-colors hover:bg-[#F8FAFC]">
                    <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                      {fmtDate(p.date)}
                    </td>
                    <td className="font-medium text-[#0F172A]">{nm(p)}</td>
                    <td className="text-right font-mono font-semibold whitespace-nowrap text-[#0F172A] tabular-nums">
                      {fmtNum(p.amount)}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="badge b-gray">{p.method}</span>
                    </td>
                    <td>
                      {p.statement ? (
                        <Link href={`/finance/statements/${p.statement.id}`} className="link font-mono">
                          {p.statement.no}
                        </Link>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="badge b-yel">预{word}未对应</span>
                          {cands.length > 0 && (
                            <form action={allocatePayment.bind(null, p.id)} className="flex items-center gap-1">
                              <input type="hidden" name="back" value={back} />
                              <select name="statementId" className="input h-7 py-0.5 font-mono text-xs tabular-nums">
                                {cands.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.no}（未{word} {fmtNum(cents(decimal(s.amount).minus(paidOf(s))).toNumber())}）
                                  </option>
                                ))}
                              </select>
                              <button className="btn btn-sm h-7">对应</button>
                            </form>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="sub">{p.note}</td>
                    <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                      <form action={deletePayment.bind(null, p.id, back)}>
                        <ConfirmButton
                          className="text-xs font-medium text-[#EF4444] hover:underline"
                          message={`删除这笔${word}款？`}
                        >
                          删除
                        </ConfirmButton>
                      </form>
                    </td>
                  </tr>
                );
              })}
              {!list.length && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    暂无{word}款记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
