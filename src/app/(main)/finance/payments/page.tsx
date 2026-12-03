import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayKey, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { METHODS, paidOf, type Party } from "@/lib/finance";
import { addPayment, deletePayment, allocatePayment } from "@/actions/finance";
import ConfirmButton from "@/components/ConfirmButton";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ party?: string; err?: string }> }) {
  await requireCostPage();
  const sp = await searchParams;
  const party: Party = sp.party === "supplier" ? "supplier" : "customer";
  const isC = party === "customer";
  const word = isC ? "收" : "付";
  const [list, parties, openSt] = await Promise.all([
    db.payment.findMany({ where: { partyType: party }, include: { statement: true }, orderBy: { date: "desc" }, take: 300 }),
    isC ? db.customer.findMany({ orderBy: { name: "asc" } }) : db.supplier.findMany({ orderBy: { id: "asc" } }),
    db.statement.findMany({ where: { partyType: party, status: { in: ["已发送", "已确认"] } }, include: { payments: true } }),
  ]);
  const nm = (p: { customerId: number | null; supplierId: number | null }) => parties.find((x) => x.id === (isC ? p.customerId : p.supplierId))?.name ?? "—";
  const back = `/finance/payments?party=${party}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="sub"><Link href={`/finance?party=${party}`} className="link">对账结算</Link> / {word}款记录</div><h1 className="text-xl font-semibold">{word}款记录</h1></div>
        <div className="flex gap-2">
          <Link href="/finance/payments?party=customer" className={`btn btn-sm ${isC ? "btn-primary" : ""}`}>收款（客户）</Link>
          <Link href="/finance/payments?party=supplier" className={`btn btn-sm ${!isC ? "btn-primary" : ""}`}>付款（供应商）</Link>
        </div>
      </div>
      {sp.err && <div className="err">⚠ {sp.err}</div>}
      <form action={addPayment} className="card grid gap-2 md:grid-cols-6 md:items-end">
        <h3 className="card-title md:col-span-6">登记预{word}款 / 不对应对账单的{word}款（{isC ? "预付客户先打款" : "先付定金"}时用）</h3>
        <input type="hidden" name="party" value={party} /><input type="hidden" name="back" value={back} />
        <div><label className="label">{isC ? "客户" : "供应商"}</label><select name="partyId" className="input" required><option value="">请选择</option>{parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        <div><label className="label">金额</label><input name="amount" type="number" step="0.01" className="input" /></div>
        <div><label className="label">方式</label><select name="method" className="input">{METHODS.map((m) => <option key={m}>{m}</option>)}</select></div>
        <div><label className="label">日期</label><input name="date" type="date" className="input" defaultValue={dayKey(new Date())} /></div>
        <div><label className="label">备注</label><input name="note" className="input" /></div>
        <button className="btn btn-primary">登记</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>日期</th><th>{isC ? "客户" : "供应商"}</th><th className="text-right">金额</th><th>方式</th><th>对应对账单</th><th>备注</th><th></th></tr></thead>
          <tbody>
            {list.map((p) => {
              const cands = openSt.filter((s) => (isC ? s.customerId === p.customerId : s.supplierId === p.supplierId) && Number(s.amount) - paidOf(s) > 0.005);
              return (
                <tr key={p.id}>
                  <td>{fmtDate(p.date)}</td><td>{nm(p)}</td><td className="text-right">{fmtNum(p.amount)}</td><td>{p.method}</td>
                  <td>{p.statement ? <Link href={`/finance/statements/${p.statement.id}`} className="link">{p.statement.no}</Link> : (
                    <div className="flex items-center gap-1"><span className="badge b-yel">预{word}未对应</span>
                      {cands.length > 0 && <form action={allocatePayment.bind(null, p.id)} className="flex gap-1"><input type="hidden" name="back" value={back} /><select name="statementId" className="input py-0.5 text-xs">{cands.map((s) => <option key={s.id} value={s.id}>{s.no}（未{word} {fmtNum(Number(s.amount) - paidOf(s))}）</option>)}</select><button className="btn btn-sm">对应</button></form>}
                    </div>)}</td>
                  <td className="sub">{p.note}</td>
                  <td><form action={deletePayment.bind(null, p.id, back)}><ConfirmButton className="text-xs text-red-500" message={`删除这笔${word}款？`}>删除</ConfirmButton></form></td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={7} className="py-8 text-center text-gray-400">没有记录</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
