import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayDiff, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { paidOf, payStatus, type Party } from "@/lib/finance";

const STATUS = ["全部", "草稿", "已发送", "已确认", "未结清", "已作废"];

export default async function StatementsPage({ searchParams }: { searchParams: Promise<{ party?: string; status?: string }> }) {
  await requireCostPage();
  const sp = await searchParams;
  const party: Party = sp.party === "supplier" ? "supplier" : "customer";
  const status = STATUS.includes(sp.status ?? "") ? sp.status! : "全部";
  let list = await db.statement.findMany({
    where: { partyType: party, ...(["草稿", "已发送", "已确认", "已作废"].includes(status) ? { status } : status === "全部" ? {} : { status: { in: ["已发送", "已确认"] } }) },
    include: { payments: true, invoices: true }, orderBy: { createdAt: "desc" },
  });
  if (status === "未结清") list = list.filter((s) => Number(s.amount) - paidOf(s) > 0.005);
  const names = party === "customer" ? await db.customer.findMany() : await db.supplier.findMany();
  const nm = (id: number | null) => names.find((x) => x.id === id)?.name ?? "—";
  const now = new Date();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{party === "customer" ? "客户" : "供应商"}对账单</h1>
        <div className="flex gap-2">
          <Link href={`/finance/statements?party=customer`} className={`btn btn-sm ${party === "customer" ? "btn-primary" : ""}`}>客户</Link>
          <Link href={`/finance/statements?party=supplier`} className={`btn btn-sm ${party === "supplier" ? "btn-primary" : ""}`}>供应商</Link>
          <Link href={`/finance/statements/new?party=${party}`} className="btn btn-primary btn-sm">+ 生成对账单</Link>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">{STATUS.map((x) => <Link key={x} href={`/finance/statements?party=${party}&status=${x}`} className={`btn btn-sm ${x === status ? "btn-primary" : ""}`}>{x}</Link>)}</div>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>对账单号</th><th>{party === "customer" ? "客户" : "供应商"}</th><th>期间</th><th>状态</th><th className="text-right">金额</th><th className="text-right">已{party === "customer" ? "收" : "付"}</th><th>发票</th><th>到期</th><th>结清情况</th></tr></thead>
          <tbody>
            {list.map((s) => {
              const left = Number(s.amount) - paidOf(s);
              const late = s.status !== "已作废" && s.status !== "草稿" && left > 0.005 && s.dueDate && dayDiff(s.dueDate, now) < 0;
              return (
                <tr key={s.id} className={late ? "border-l-4 border-l-red-500" : ""}>
                  <td><Link href={`/finance/statements/${s.id}`} className="link whitespace-nowrap">{s.no}</Link></td>
                  <td>{nm(party === "customer" ? s.customerId : s.supplierId)}</td>
                  <td className="whitespace-nowrap">{fmtDate(s.periodStart)} – {fmtDate(s.periodEnd)}</td>
                  <td><span className={`badge ${s.status === "已确认" ? "b-grn" : s.status === "已发送" ? "b-blue" : s.status === "草稿" ? "b-yel" : "b-gray"}`}>{s.status}</span></td>
                  <td className="text-right">{fmtNum(s.amount)}</td>
                  <td className="text-right">{fmtNum(paidOf(s))}</td>
                  <td>{s.invoices.length ? `${s.invoices.length} 张 ${fmtNum(s.invoices.reduce((a, i) => a + Number(i.amount), 0))}` : "—"}</td>
                  <td className={late ? "font-semibold text-red-600" : ""}>{fmtDate(s.dueDate)}{late && " 逾期"}</td>
                  <td>{payStatus(s, party)}</td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={9} className="py-8 text-center text-gray-400">没有对账单</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
