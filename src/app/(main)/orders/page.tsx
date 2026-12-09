import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/policy";
import { parseId } from "@/lib/params";
import { risk, statusColor, stuckAt, isOpen, fmtNum, spec, CLOSED, EDITABLE, unmadeHours, UNMADE_HOURS } from "@/lib/orders";
import { fmtDate } from "@/lib/dates";
import { sumMoney } from "@/lib/money";
import { queryOrdersPage, ORDER_TABS as TABS } from "@/lib/orderQuery";
import Pager from "@/components/Pager";
import CopyTextButton from "@/components/CopyTextButton";

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; follower?: string; page?: string; size?: string }>;
}) {
  const u = await requireUser();
  const sp = await searchParams;
  const q = sp.q?.trim();
  const followerId = parseId(sp.follower) ?? undefined;
  const size = [20, 50, 100].includes(Number(sp.size)) ? Number(sp.size) : 20;
  const now = new Date();
  const canWriteOrder = can(u, "order:write");

  const [{ tab, orders, total, page }, openOrdersForKpi, followers] = await Promise.all([
    queryOrdersPage(sp.tab, q, u.id, Number(sp.page) || 1, size, followerId),
    db.order.findMany({
      where: { status: { notIn: CLOSED } },
      select: { id: true, status: true, dueDate: true, receivedAt: true },
    }),
    db.user.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const waitingCount = openOrdersForKpi.filter((o) => o.status === "待客户确认").length;
  const unmadeList = openOrdersForKpi.filter((o) => o.status === "已接单");
  const unmadeOverdueCount = unmadeList.filter((o) => unmadeHours(o, now) > UNMADE_HOURS).length;
  const inProdCount = openOrdersForKpi.filter((o) =>
    ["已制单", "已确认", "已下采购", "库存备货", "部分发货"].includes(o.status),
  ).length;
  const overdueCount = openOrdersForKpi.filter((o) => risk(o, now).level === "red").length;
  const soonCount = openOrdersForKpi.filter((o) => risk(o, now).level === "yel").length;

  const buildUrl = (p: Record<string, string>) => {
    const merged: Record<string, string> = {
      tab,
      q: q ?? "",
      follower: followerId ? String(followerId) : "",
      size: String(size),
      page: String(page),
      ...p,
    };
    const qs = new URLSearchParams(Object.entries(merged).filter(([, v]) => v));
    const str = qs.toString();
    return str ? `/orders?${str}` : "/orders";
  };

  const kpiCards = [
    {
      label: "待客户确认",
      value: waitingCount,
      sub: "确认单已发，等客户回复",
      tabTarget: "待客户确认",
      active: tab === "待客户确认",
      accent: waitingCount > 0 ? "border-t-[#F59E0B] text-[#D97706]" : "border-t-transparent text-[#0F172A]",
    },
    {
      label: "已接单未制单",
      value: unmadeList.length,
      sub: unmadeOverdueCount > 0 ? `其中 ${unmadeOverdueCount} 单超 ${UNMADE_HOURS}h` : "待补全明细规格",
      tabTarget: "已接单",
      active: tab === "已接单",
      accent: unmadeOverdueCount > 0 ? "border-t-[#EF4444] text-[#EF4444]" : "border-t-[#0284C7] text-[#0F172A]",
    },
    {
      label: "生产 / 采购中",
      value: inProdCount,
      sub: "制单至部分发货履约中",
      tabTarget: "进行中",
      active: tab === "进行中",
      accent: "border-t-[#0284C7] text-[#0284C7]",
    },
    {
      label: "逾期 / 3天内到期预警",
      value: overdueCount + soonCount,
      sub: `已逾期 ${overdueCount} 单 · 3天内到期 ${soonCount} 单`,
      tabTarget: "逾期",
      active: tab === "逾期",
      accent:
        overdueCount > 0
          ? "border-t-[#EF4444] text-[#EF4444]"
          : soonCount > 0
            ? "border-t-[#F59E0B] text-[#D97706]"
            : "border-t-[#10B981] text-[#0F172A]",
    },
  ];

  return (
    <div className="animate-fade-up space-y-4">
      {/* 顶部标题与动作区 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">订单跟单</h1>
          <p className="sub mt-0.5 tabular-nums">
            全流程交期追踪与履约节点管控 · 点击顶部状态卡片可快速切换视图
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/export/orders?format=pdf&tab=${encodeURIComponent(tab)}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className="btn btn-sm"
          >
            导出 PDF
          </a>
          <a
            href={`/api/export/orders?format=docx&tab=${encodeURIComponent(tab)}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className="btn btn-sm"
          >
            导出 Word
          </a>
          {canWriteOrder && (
            <Link href="/orders/new" className="btn btn-sm btn-primary">
              + 新建订单
            </Link>
          )}
        </div>
      </div>

      {/* 顶部 4 个紧凑型状态 KPI 卡（支持点击直接切换状态筛选） */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <Link
            key={card.label}
            href={buildUrl({ tab: card.tabTarget, page: "1" })}
            className={`group rounded-xl border border-t-[2.5px] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-[#CBD5E1] hover:shadow-xs ${
              card.active
                ? "border-[#0284C7] ring-1 ring-[#0284C7]/20"
                : "border-[#E2E8F0]"
            } ${card.accent.split(" ")[0]}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#64748B]">{card.label}</span>
              <span className="text-[11px] font-medium text-[#0284C7] opacity-0 transition-opacity group-hover:opacity-100">
                筛选 →
              </span>
            </div>
            <div className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${card.accent.split(" ")[1]}`}>
              {card.value}
            </div>
            <div className="mt-0.5 truncate text-[11.5px] text-[#64748B] tabular-nums">{card.sub}</div>
          </Link>
        ))}
      </div>

      {/* 紧凑单行筛选工具栏：状态 Tab + 跟单人 + 关键词搜索 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-1">
          {TABS.map((t) => {
            const isTabActive = t === tab;
            return (
              <Link
                key={t}
                href={buildUrl({ tab: t, page: "1" })}
                className={`inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium transition-colors ${
                  isTabActive
                    ? "bg-[#0F172A] text-white"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                }`}
              >
                <span>{t}</span>
                {t === "已接单" && unmadeList.length > 0 && (
                  <span className="ml-1 rounded-full bg-[#EF4444] px-1.5 py-0.25 font-mono text-[10.5px] font-semibold text-white tabular-nums">
                    {unmadeList.length}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <form method="get" action="/orders" className="flex w-full flex-wrap items-center gap-1.5 xl:w-auto">
          <input type="hidden" name="tab" value={tab} />
          <input type="hidden" name="size" value={size} />
          <select
            name="follower"
            aria-label="按跟单人筛选"
            defaultValue={followerId ? String(followerId) : ""}
            className="input h-8 w-auto min-w-[116px] py-1 text-xs"
          >
            <option value="">全部跟单人</option>
            {followers.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <input
            name="q"
            defaultValue={q}
            className="input h-8 min-w-[200px] flex-1 py-1 text-xs xl:w-56 xl:flex-none"
            aria-label="搜索订单或供方批号"
            placeholder="订单号 / 客户 / 型号 / PO / 批号"
          />
          <button type="submit" className="btn btn-sm h-8">
            筛选
          </button>
          {(q || followerId) && (
            <Link href={buildUrl({ q: "", follower: "", page: "1" })} className="btn btn-sm h-8">
              重置
            </Link>
          )}
        </form>
      </div>

      {/* 高密度数据表格（注意：保持 1 行 = 1 订单以匹配 E2E M03-06/M03-07 断言） */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[70vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">订单号</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">客户 / 收货工厂</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">关联胶膜 / 规格摘要</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">交期倒计时</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">履约状态与卡点</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">跟单人</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">订单金额</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const r = risk(o, now);
                const amt = Number(sumMoney(o.items.map((i) => i.amount)).toFixed(2));
                const rowTone =
                  r.level === "red"
                    ? "border-l-[3px] border-l-[#EF4444]"
                    : r.level === "yel"
                      ? "border-l-[3px] border-l-[#F59E0B]"
                      : "border-l-[3px] border-l-transparent";

                return (
                  <tr key={o.id} className={`group transition-colors hover:bg-[#F8FAFC] ${rowTone}`}>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <Link href={`/orders/${o.id}`} className="link font-mono font-semibold whitespace-nowrap">
                          {o.no}
                        </Link>
                        <CopyTextButton text={o.no} label="复制订单号" />
                      </div>
                      {o.kind !== "普通" && <span className="badge b-yel mt-0.5">{o.kind}</span>}
                    </td>

                    <td>
                      <div className="font-medium text-[#0F172A]">{o.customer.name}</div>
                      {o.factory && <div className="sub mt-0.5">→ {o.factory.name}</div>}
                    </td>

                    <td>
                      {o.items.length ? (
                        <div className="space-y-0.5">
                          {o.items.map((i) => (
                            <div key={i.id} className="whitespace-nowrap">
                              <span className="font-mono font-medium text-[#0F172A]">{i.modelCode}</span>{" "}
                              <span className="sub font-mono">
                                {spec(i)} · {fmtNum(i.qty)}
                                {i.unit}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="sub">未制单</span>
                      )}
                    </td>

                    <td className="whitespace-nowrap">
                      {r.level ? (
                        <span className={`badge ${r.level === "red" ? "b-red" : "b-yel"}`}>{r.label}</span>
                      ) : r.label ? (
                        <span className="badge b-gray">{r.label}</span>
                      ) : null}
                      <div className="sub mt-0.5 font-mono tabular-nums">{fmtDate(o.dueDate)}</div>
                    </td>

                    <td>
                      <span className={`badge ${statusColor[o.status]}`}>{o.status}</span>
                      <div className="sub mt-0.5 max-w-56 truncate" title={isOpen(o.status) ? stuckAt(o, now) : undefined}>
                        {isOpen(o.status) ? stuckAt(o, now) : "—"}
                      </div>
                    </td>

                    <td className="whitespace-nowrap text-slate-700">{o.follower?.name ?? "—"}</td>

                    <td className="text-right font-mono font-semibold whitespace-nowrap text-[#0F172A] tabular-nums">
                      {amt ? `¥${fmtNum(amt)}` : "—"}
                    </td>

                    <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)] group-hover:bg-[#F8FAFC]">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          href={`/orders/${o.id}`}
                          className="btn btn-sm border-[#0284C7]/35 bg-[#E0F2FE]/55 font-medium text-[#0284C7] hover:border-[#0284C7] hover:bg-[#0284C7] hover:text-white"
                        >
                          详情
                        </Link>
                        {canWriteOrder && EDITABLE.includes(o.status) && (
                          <Link
                            href={`/orders/${o.id}/edit`}
                            className="inline-flex h-7 items-center rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#64748B] hover:text-[#0F172A]"
                          >
                            编辑
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {!orders.length && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                    当前筛选条件下没有订单
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pager total={total} page={page} size={size} href={buildUrl} />
    </div>
  );
}
