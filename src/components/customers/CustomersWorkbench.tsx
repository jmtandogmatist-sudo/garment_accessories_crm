"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import CustomerPreviewDrawer, { type CustomerPreviewItem } from "./CustomerPreviewDrawer";

export interface CustomersWorkbenchProps {
  readonly customers: readonly CustomerPreviewItem[];
  readonly salesOptions: readonly string[];
  readonly canSeeCost: boolean;
}

export default function CustomersWorkbench({
  customers,
  salesOptions,
  canSeeCost,
}: CustomersWorkbenchProps) {
  const [query, setQuery] = useState("");
  const [settlement, setSettlement] = useState("");
  const [taxFilter, setTaxFilter] = useState("");
  const [salesFilter, setSalesFilter] = useState("");
  const [previewId, setPreviewId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (settlement && c.settlement !== settlement) return false;
      if (taxFilter === "1" && !c.taxIncluded) return false;
      if (taxFilter === "0" && c.taxIncluded) return false;
      if (salesFilter && c.salesName !== salesFilter) return false;
      if (q) {
        const hay = [
          c.name,
          c.salesName ?? "",
          ...c.contacts.map((ct) => `${ct.name} ${ct.phone ?? ""} ${ct.wechat ?? ""}`),
          ...c.factories.map((f) => f.name),
          ...c.frequentModels,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customers, query, settlement, taxFilter, salesFilter]);

  const activeCustomer = useMemo(
    () => (previewId == null ? null : customers.find((c) => c.id === previewId) ?? null),
    [customers, previewId],
  );

  const hasFilter = !!(query.trim() || settlement || taxFilter || salesFilter);

  return (
    <>
      {/* 紧凑型筛选工具栏 */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="relative min-w-[220px] flex-1">
          <svg
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜客户名称 / 联系人 / 工厂 / 常购型号..."
            className="input h-8 pr-3 pl-8 text-xs"
          />
        </div>

        <select
          aria-label="按结算方式筛选"
          value={settlement}
          onChange={(e) => setSettlement(e.target.value)}
          className="input h-8 w-auto min-w-[110px] py-1 text-xs"
        >
          <option value="">全部账期</option>
          <option value="月结">月结</option>
          <option value="按单结">按单结</option>
          <option value="预付">预付</option>
        </select>

        <select
          aria-label="按计税口径筛选"
          value={taxFilter}
          onChange={(e) => setTaxFilter(e.target.value)}
          className="input h-8 w-auto min-w-[100px] py-1 text-xs"
        >
          <option value="">全部税制</option>
          <option value="1">含税</option>
          <option value="0">不含税</option>
        </select>

        <select
          aria-label="按负责业务员筛选"
          value={salesFilter}
          onChange={(e) => setSalesFilter(e.target.value)}
          className="input h-8 w-auto min-w-[110px] py-1 text-xs"
        >
          <option value="">全部业务</option>
          {salesOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        {hasFilter && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSettlement("");
              setTaxFilter("");
              setSalesFilter("");
            }}
            className="btn btn-sm h-8"
          >
            重置
          </button>
        )}

        <span className="ml-auto font-mono text-xs text-[#64748B] tabular-nums">
          显示 {filtered.length} / {customers.length} 家
        </span>
      </div>

      {/* 高密度客户档案数据表格 */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[62vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">客户企业 / 主联系人</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">合作账期与税制</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">主营合作型号</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">负责业务 / 收货工厂</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">累计订单 / 方案</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">活跃状态</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const leadContact = c.contacts[0];
                const statusBadge =
                  c.activityStatus === "近90天活跃"
                    ? "b-grn"
                    : c.activityStatus === "历史合作"
                      ? "b-blue"
                      : "b-gray";

                return (
                  <tr key={c.id} className="group transition-colors hover:bg-[#F8FAFC]">
                    <td>
                      <Link
                        href={`/customers/${c.id}`}
                        className="font-semibold text-[#0F172A] hover:text-[#0284C7] hover:underline"
                      >
                        {c.name}
                      </Link>
                      {leadContact ? (
                        <div className="sub mt-0.5 font-mono tabular-nums">
                          {leadContact.name}
                          {leadContact.phone ? ` · ${leadContact.phone}` : ""}
                        </div>
                      ) : (
                        <div className="sub mt-0.5">暂未录入联系人</div>
                      )}
                    </td>

                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="badge b-gray tabular-nums">
                          {c.settlement}
                          {c.termDays ? ` ${c.termDays}天` : ""}
                        </span>
                        <span className={`badge ${c.taxIncluded ? "b-blue" : "b-yel"}`}>
                          {c.taxIncluded ? "含税" : "不含税"}
                        </span>
                      </div>
                    </td>

                    <td>
                      {c.frequentModels.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {c.frequentModels.map((m) => (
                            <span
                              key={m}
                              className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#0F172A]"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="sub">—</span>
                      )}
                    </td>

                    <td>
                      <div className="text-xs font-medium text-[#0F172A]">{c.salesName ?? "未指定"}</div>
                      <div className="sub mt-0.5 max-w-56 truncate">
                        {c.factories.map((f) => f.name).join("、") || "未关联工厂"}
                      </div>
                    </td>

                    <td className="text-right font-mono whitespace-nowrap tabular-nums">
                      <span className="font-semibold text-[#0F172A]">{c.orderCount}</span>
                      <span className="sub ml-0.5">单</span>
                      <span className="mx-1.5 text-slate-300">/</span>
                      <span className="font-semibold text-[#0284C7]">{c.schemeCount}</span>
                      <span className="sub ml-0.5">方案</span>
                    </td>

                    <td className="whitespace-nowrap">
                      <span className={`badge ${statusBadge}`}>{c.activityStatus}</span>
                    </td>

                    <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)] group-hover:bg-[#F8FAFC]">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewId(c.id)}
                          className="btn btn-sm border-[#0284C7]/35 bg-[#E0F2FE]/55 font-medium text-[#0284C7] hover:border-[#0284C7] hover:bg-[#0284C7] hover:text-white"
                        >
                          快速预览
                        </button>
                        <Link
                          href={`/customers/${c.id}`}
                          className="inline-flex h-7 items-center rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#64748B] hover:text-[#0F172A]"
                        >
                          详情
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                    没有匹配的客户档案
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CustomerPreviewDrawer
        customer={activeCustomer}
        canSeeCost={canSeeCost}
        onClose={() => setPreviewId(null)}
      />
    </>
  );
}
