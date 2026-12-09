import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayDiff, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { cents, decimal, sumMoney } from "@/lib/money";
import { customerCandidates, supplierCandidates, paidOf, type Party } from "@/lib/finance";

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ party?: string }>;
}) {
  await requireCostPage();
  const party: Party = (await searchParams).party === "supplier" ? "supplier" : "customer";
  const isC = party === "customer";
  const parties = isC
    ? await db.customer.findMany({ orderBy: { name: "asc" } })
    : await db.supplier.findMany({ orderBy: { id: "asc" } });
  const [statements, prepay] = await Promise.all([
    db.statement.findMany({
      where: { partyType: party, status: { not: "已作废" } },
      include: { payments: true },
    }),
    db.payment.findMany({ where: { partyType: party, statementId: null } }),
  ]);

  const now = new Date();
  const far = new Date("2000-01-01");
  const rows = await Promise.all(
    parties.map(async (p) => {
      const cand = isC
        ? await customerCandidates(p.id, far, now)
        : await supplierCandidates(p.id, far, now);
      const sts = statements.filter((st) => (isC ? st.customerId : st.supplierId) === p.id);
      const drafting = cents(
        sumMoney(sts.filter((st) => st.status === "草稿").map((st) => st.amount)),
      ).toNumber();
      const open = sts.filter((st) => st.status !== "草稿");
      const outstanding = cents(
        sumMoney(open.map((st) => decimal(st.amount).minus(paidOf(st)))),
      ).toNumber();
      const overdue = cents(
        sumMoney(
          open
            .filter((st) => st.dueDate && dayDiff(st.dueDate, now) < 0)
            .map((st) => {
              const diff = decimal(st.amount).minus(paidOf(st));
              return diff.isPositive() ? diff : 0;
            }),
        ),
      ).toNumber();
      const pre = cents(
        sumMoney(
          prepay
            .filter((x) => (isC ? x.customerId : x.supplierId) === p.id)
            .map((x) => x.amount),
        ),
      ).toNumber();
      const unbilled = cents(sumMoney(cand.map((c) => c.amount))).toNumber();

      return {
        p,
        unbilled,
        unbilledN: cand.length,
        drafting,
        outstanding,
        overdue,
        pre,
        warn: cand.some((c) => c.warn),
      };
    }),
  );

  const sum = (k: "unbilled" | "outstanding" | "overdue" | "pre") =>
    cents(sumMoney(rows.map((r) => r[k]))).toNumber();
  const word = isC ? "收" : "付";

  const kpiCards = [
    {
      label: "还没对账",
      value: sum("unbilled"),
      tone: "",
      top: "border-t-[#0284C7]",
    },
    {
      label: `已对账未${word}`,
      value: sum("outstanding"),
      tone: "",
      top: "border-t-[#0F172A]",
    },
    {
      label: `逾期未${word}`,
      value: sum("overdue"),
      tone: "red",
      top: "border-t-[#EF4444]",
    },
    {
      label: `预${word}款未对应`,
      value: sum("pre"),
      tone: "amber",
      top: "border-t-[#F59E0B]",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">对账结算</h1>
          <p className="sub mt-0.5">
            {isC
              ? "应收闭环：按发货生成对账单 → 发给客户确认 → 开票 → 收款与核销预收。"
              : "应付闭环：按到货生成对账单（含返点、运费）→ 核对确认 → 收票 → 付款。"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5">
            <Link
              href="/finance?party=customer"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                isC ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              应收（客户）
            </Link>
            <Link
              href="/finance?party=supplier"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                !isC ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              应付（供应商）
            </Link>
          </div>
          <Link href={`/finance/statements?party=${party}`} className="btn btn-sm">
            对账单列表
          </Link>
          <Link href={`/finance/payments?party=${party}`} className="btn btn-sm">
            {word}款记录
          </Link>
          <Link href={`/finance/statements/new?party=${party}`} className="btn btn-sm btn-primary">
            + 生成对账单
          </Link>
        </div>
      </div>

      {/* 注意：保持 数字 与 "{label}（元）" 相邻结构以兼容 E2E M13-13 正则/文本断言 */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpiCards.map((c) => {
          const isRed = c.tone === "red" && c.value > 0;
          const isAmber = c.tone === "amber" && c.value > 0;
          return (
            <div
              key={c.label}
              className={`rounded-xl border border-t-2 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${c.top} ${
                isRed
                  ? "border-[#EF4444]/40 bg-red-50/75"
                  : isAmber
                    ? "border-[#F59E0B]/40 bg-amber-50/50"
                    : "border-[#E2E8F0] bg-white"
              }`}
            >
              <div
                className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${
                  isRed ? "text-[#EF4444]" : isAmber ? "text-[#B45309]" : "text-[#0F172A]"
                }`}
              >
                {fmtNum(c.value)}
              </div>
              <div className="sub mt-0.5 text-[13px]">{c.label}（元）</div>
            </div>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[68vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">{isC ? "客户" : "供应商"}</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">结算方式</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">还没对账</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">对账单草稿</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">已对账未{word}</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">其中逾期</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">预{word}未对应</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, unbilled, unbilledN, drafting, outstanding, overdue, pre, warn }) => (
                <tr
                  key={p.id}
                  className={`group transition-colors ${
                    overdue > 0
                      ? "border-l-[3px] border-l-[#EF4444] bg-red-50/40 hover:bg-red-50/70"
                      : "hover:bg-[#F8FAFC]"
                  }`}
                >
                  <td className="font-semibold text-[#0F172A]">{p.name}</td>
                  <td className="whitespace-nowrap">
                    <span className="badge b-gray tabular-nums">
                      {p.settlement}
                      {"termDays" in p && p.termDays ? ` ${p.termDays} 天` : ""}
                    </span>
                  </td>
                  <td className="text-right font-mono whitespace-nowrap tabular-nums">
                    {unbilled ? (
                      <>
                        <span className="font-medium text-[#0F172A]">{fmtNum(unbilled)}</span>
                        <div className="sub">
                          {unbilledN} 条
                          {warn && <span className="ml-1 text-amber-700">· 有缺进价</span>}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="text-right font-mono whitespace-nowrap tabular-nums">
                    {drafting ? fmtNum(drafting) : <span className="text-slate-400">—</span>}
                  </td>
                  <td className="text-right font-mono font-semibold whitespace-nowrap text-[#0F172A] tabular-nums">
                    {outstanding ? fmtNum(outstanding) : <span className="font-normal text-slate-400">—</span>}
                  </td>
                  <td
                    className={`text-right font-mono whitespace-nowrap tabular-nums ${
                      overdue > 0 ? "font-bold text-[#EF4444]" : "text-slate-400"
                    }`}
                  >
                    {overdue ? fmtNum(overdue) : "—"}
                  </td>
                  <td className="text-right font-mono whitespace-nowrap tabular-nums">
                    {pre ? (
                      <span className="font-medium text-[#0369A1]">{fmtNum(pre)}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td
                    className={`sticky right-0 z-10 text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] ${
                      overdue > 0 ? "bg-red-50/90 group-hover:bg-red-50" : "bg-white group-hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <Link
                      href={`/finance/statements/new?party=${party}&id=${p.id}`}
                      className="btn btn-sm border-[#0284C7]/35 bg-[#E0F2FE]/55 font-medium text-[#0284C7] hover:border-[#0284C7] hover:bg-[#0284C7] hover:text-white"
                    >
                      生成对账单
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="sub tabular-nums">
        “还没对账”统计已经{isC ? "发货" : "到货"}但尚未纳入任何有效对账单的金额。统计基准日：{fmtDate(now)}。
      </p>
    </div>
  );
}
