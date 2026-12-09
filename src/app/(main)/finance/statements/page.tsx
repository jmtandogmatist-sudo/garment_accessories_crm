import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayDiff, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { cents, decimal, sumMoney } from "@/lib/money";
import { paidOf, payStatus, type Party } from "@/lib/finance";
import CopyTextButton from "@/components/CopyTextButton";

const STATUS = ["全部", "草稿", "已发送", "已确认", "未结清", "已作废"];

function payStatusBadgeTone(label: string, late: boolean): string {
  if (late) return "b-red";
  if (label === "已收清" || label === "已付清") return "b-grn";
  if (label === "部分收款" || label === "部分付款") return "b-yel";
  if (label === "已作废") return "b-gray";
  return "b-blue";
}

export default async function StatementsPage({
  searchParams,
}: {
  searchParams: Promise<{ party?: string; status?: string; q?: string }>;
}) {
  await requireCostPage();
  const sp = await searchParams;
  const party: Party = sp.party === "supplier" ? "supplier" : "customer";
  const status = STATUS.includes(sp.status ?? "") ? sp.status! : "全部";
  const q = sp.q?.trim().toLowerCase() ?? "";

  let list = await db.statement.findMany({
    where: {
      partyType: party,
      ...(["草稿", "已发送", "已确认", "已作废"].includes(status)
        ? { status }
        : status === "全部"
          ? {}
          : { status: { in: ["已发送", "已确认"] } }),
    },
    include: { payments: true, invoices: true },
    orderBy: { createdAt: "desc" },
  });

  if (status === "未结清") {
    list = list.filter((s) => decimal(s.amount).minus(paidOf(s)).greaterThan(0.005));
  }

  const names =
    party === "customer"
      ? await db.customer.findMany()
      : await db.supplier.findMany();
  const nm = (id: number | null) => names.find((x) => x.id === id)?.name ?? "—";

  if (q) {
    list = list.filter((s) => {
      const partyName = nm(party === "customer" ? s.customerId : s.supplierId).toLowerCase();
      return s.no.toLowerCase().includes(q) || partyName.includes(q);
    });
  }

  const now = new Date();
  const totalAmount = cents(sumMoney(list.map((s) => s.amount))).toNumber();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="sub">
            <Link href={`/finance?party=${party}`} className="link">
              对账结算
            </Link>{" "}
            / {party === "customer" ? "客户" : "供应商"}对账单
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            {party === "customer" ? "客户" : "供应商"}对账单
          </h1>
          <p className="sub mt-0.5 tabular-nums">
            共 {list.length} 张对账单，合计 ¥{fmtNum(totalAmount)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5">
            <Link
              href="/finance/statements?party=customer"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                party === "customer" ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              客户
            </Link>
            <Link
              href="/finance/statements?party=supplier"
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                party === "supplier" ? "bg-[#0F172A] text-white" : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              供应商
            </Link>
          </div>
          <Link href={`/finance/statements/new?party=${party}`} className="btn btn-sm btn-primary">
            + 生成对账单
          </Link>
        </div>
      </div>

      {/* 紧凑单行筛选栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-1">
          {STATUS.map((x) => (
            <Link
              key={x}
              href={`/finance/statements?party=${party}&status=${x}${q ? `&q=${encodeURIComponent(sp.q!)}` : ""}`}
              className={`inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium transition-colors ${
                x === status
                  ? "bg-[#0F172A] text-white"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
            >
              {x}
            </Link>
          ))}
        </div>

        <form method="get" action="/finance/statements" className="flex items-center gap-1.5">
          <input type="hidden" name="party" value={party} />
          <input type="hidden" name="status" value={status} />
          <input
            name="q"
            defaultValue={sp.q}
            className="input h-8 w-52 py-1 text-xs"
            placeholder="搜对账单号 / 对方名称"
          />
          <button className="btn btn-sm h-8">筛选</button>
          {q && (
            <Link href={`/finance/statements?party=${party}&status=${status}`} className="btn btn-sm h-8">
              重置
            </Link>
          )}
        </form>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[68vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">对账单号</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">
                  {party === "customer" ? "客户" : "供应商"}
                </th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">对账期间</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">核对状态</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">对账金额</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">
                  已{party === "customer" ? "收" : "付"}
                </th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">发票</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">到期日</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">账期结清情况</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const paid = paidOf(s);
                const left = decimal(s.amount).minus(paid);
                const late =
                  s.status !== "已作废" &&
                  s.status !== "草稿" &&
                  left.greaterThan(0.005) &&
                  !!s.dueDate &&
                  dayDiff(s.dueDate, now) < 0;
                const pStatus = payStatus(s, party);
                const invoicedAmt = cents(sumMoney(s.invoices.map((i) => i.amount))).toNumber();

                return (
                  <tr
                    key={s.id}
                    className={`group transition-colors ${
                      late
                        ? "border-l-[3px] border-l-[#EF4444] bg-red-50/40 hover:bg-red-50/70"
                        : "hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <Link href={`/finance/statements/${s.id}`} className="link font-mono font-semibold">
                          {s.no}
                        </Link>
                        <CopyTextButton text={s.no} label="复制对账单号" />
                      </div>
                    </td>
                    <td className="font-medium text-[#0F172A]">
                      {nm(party === "customer" ? s.customerId : s.supplierId)}
                    </td>
                    <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                      {fmtDate(s.periodStart)} – {fmtDate(s.periodEnd)}
                    </td>
                    <td className="whitespace-nowrap">
                      <span
                        className={`badge ${
                          s.status === "已确认"
                            ? "b-grn"
                            : s.status === "已发送"
                              ? "b-blue"
                              : s.status === "草稿"
                                ? "b-yel"
                                : "b-gray"
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="text-right font-mono font-semibold whitespace-nowrap text-[#0F172A] tabular-nums">
                      {fmtNum(s.amount)}
                    </td>
                    <td className="text-right font-mono whitespace-nowrap text-[#334155] tabular-nums">
                      {fmtNum(paid)}
                    </td>
                    <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                      {s.invoices.length ? `${s.invoices.length} 张 · ¥${fmtNum(invoicedAmt)}` : "—"}
                    </td>
                    <td
                      className={`font-mono whitespace-nowrap text-xs tabular-nums ${
                        late ? "font-semibold text-[#EF4444]" : "text-[#475569]"
                      }`}
                    >
                      {fmtDate(s.dueDate)}
                      {late && " 逾期"}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className={`badge ${payStatusBadgeTone(pStatus, late)}`}>{pStatus}</span>
                    </td>
                    <td
                      className={`sticky right-0 z-10 text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] ${
                        late ? "bg-red-50/90 group-hover:bg-red-50" : "bg-white group-hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <Link href={`/finance/statements/${s.id}`} className="btn btn-sm">
                        查看 / 核销
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {!list.length && (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-[#64748B]">
                    没有符合条件的对账单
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
