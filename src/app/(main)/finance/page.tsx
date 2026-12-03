import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayDiff, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { customerCandidates, supplierCandidates, paidOf, r2, type Party } from "@/lib/finance";

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ party?: string }> }) {
  await requireCostPage();
  const party: Party = (await searchParams).party === "supplier" ? "supplier" : "customer";
  const isC = party === "customer";
  const parties = isC ? await db.customer.findMany({ orderBy: { name: "asc" } }) : await db.supplier.findMany({ orderBy: { id: "asc" } });
  const [statements, prepay] = await Promise.all([
    db.statement.findMany({ where: { partyType: party, status: { not: "已作废" } }, include: { payments: true } }),
    db.payment.findMany({ where: { partyType: party, statementId: null } }),
  ]);
  const now = new Date();
  const far = new Date("2000-01-01");
  const rows = await Promise.all(parties.map(async (p) => {
    const cand = isC ? await customerCandidates(p.id, far, now) : await supplierCandidates(p.id, far, now);
    const sts = statements.filter((st) => (isC ? st.customerId : st.supplierId) === p.id);
    const drafting = sts.filter((st) => st.status === "草稿").reduce((a, st) => a + Number(st.amount), 0);
    const open = sts.filter((st) => st.status !== "草稿");
    const outstanding = open.reduce((a, st) => a + Number(st.amount) - paidOf(st), 0);
    const overdue = open.filter((st) => st.dueDate && dayDiff(st.dueDate, now) < 0).reduce((a, st) => a + Math.max(0, Number(st.amount) - paidOf(st)), 0);
    const pre = prepay.filter((x) => (isC ? x.customerId : x.supplierId) === p.id).reduce((a, x) => a + Number(x.amount), 0);
    return { p, unbilled: r2(cand.reduce((a, c) => a + c.amount, 0)), unbilledN: cand.length, drafting: r2(drafting), outstanding: r2(outstanding), overdue: r2(overdue), pre: r2(pre), warn: cand.some((c) => c.warn) };
  }));
  const sum = (k: "unbilled" | "outstanding" | "overdue" | "pre") => r2(rows.reduce((a, r) => a + r[k], 0));
  const word = isC ? "收" : "付";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">对账结算</h1>
          <p className="sub">{isC ? "应收：按发货对账 → 发给客户确认 → 开票 → 收款。" : "应付：按到货对账（含返点、运费）→ 和供应商核对 → 收票 → 付款。"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/finance?party=customer" className={`btn btn-sm ${isC ? "btn-primary" : ""}`}>应收（客户）</Link>
          <Link href="/finance?party=supplier" className={`btn btn-sm ${!isC ? "btn-primary" : ""}`}>应付（供应商）</Link>
          <Link href={`/finance/statements?party=${party}`} className="btn btn-sm">对账单列表</Link>
          <Link href={`/finance/payments?party=${party}`} className="btn btn-sm">{word}款记录</Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["还没对账", sum("unbilled"), ""], [`已对账未${word}`, sum("outstanding"), ""], [`逾期未${word}`, sum("overdue"), "red"], [`预${word}款未对应`, sum("pre"), ""]].map(([l, v, tone]) => (
          <div key={l as string} className={`rounded-xl border p-4 ${tone && (v as number) > 0 ? "border-red-200 bg-red-50" : "border-gray-200 bg-white"}`}>
            <div className={`text-2xl font-bold ${tone && (v as number) > 0 ? "text-red-600" : ""}`}>{fmtNum(v as number)}</div>
            <div className="sub mt-0.5 text-[13px]">{l as string}（元）</div>
          </div>
        ))}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>{isC ? "客户" : "供应商"}</th><th>结算方式</th><th className="text-right">还没对账</th><th className="text-right">对账单草稿</th><th className="text-right">已对账未{word}</th><th className="text-right">其中逾期</th><th className="text-right">预{word}未对应</th><th></th></tr></thead>
          <tbody>
            {rows.map(({ p, unbilled, unbilledN, drafting, outstanding, overdue, pre, warn }) => (
              <tr key={p.id} className={overdue > 0 ? "border-l-4 border-l-red-500" : ""}>
                <td>{p.name}</td>
                <td>{p.settlement}{"termDays" in p && p.termDays ? ` ${p.termDays} 天` : ""}</td>
                <td className="text-right">{unbilled ? <>{fmtNum(unbilled)}<div className="sub">{unbilledN} 条{warn && <span className="text-amber-700">，有缺进价</span>}</div></> : "—"}</td>
                <td className="text-right">{drafting ? fmtNum(drafting) : "—"}</td>
                <td className="text-right font-medium">{outstanding ? fmtNum(outstanding) : "—"}</td>
                <td className={`text-right ${overdue > 0 ? "font-semibold text-red-600" : ""}`}>{overdue ? fmtNum(overdue) : "—"}</td>
                <td className="text-right">{pre ? fmtNum(pre) : "—"}</td>
                <td className="whitespace-nowrap"><Link href={`/finance/statements/new?party=${party}&id=${p.id}`} className="btn btn-sm">生成对账单</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sub">"还没对账"统计的是已经{isC ? "发货" : "到货"}、但还没放进任何有效对账单的金额。今天：{fmtDate(now)}。</p>
    </div>
  );
}
