"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import CopyTextButton from "@/components/CopyTextButton";
import SupplierPreviewDrawer, { type SupplierPreviewItem } from "./SupplierPreviewDrawer";

export interface SuppliersWorkbenchProps {
  readonly suppliers: readonly SupplierPreviewItem[];
  readonly categoryOptions: readonly { readonly key: string; readonly short: string }[];
  readonly canSeeCost: boolean;
}

type StatusFilter = "" | "active90" | "hasSeries" | "incomplete";

function activityBadgeTone(status: SupplierPreviewItem["activityStatus"]): string {
  if (status === "近90天采购") return "b-grn";
  if (status === "历史供货") return "b-blue";
  if (status === "目录已建档") return "b-yel";
  return "b-gray";
}

function settlementBadgeTone(settlement: string): string {
  if (settlement === "月结") return "b-blue";
  if (settlement === "预付") return "b-yel";
  return "b-gray";
}

export default function SuppliersWorkbench({
  suppliers,
  categoryOptions,
  canSeeCost,
}: SuppliersWorkbenchProps) {
  const [query, setQuery] = useState("");
  const [settlement, setSettlement] = useState("");
  const [categoryKey, setCategoryKey] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [previewId, setPreviewId] = useState<number | null>(null);

  const summary = useMemo(() => {
    let active90Count = 0;
    let totalSeries = 0;
    let totalPurchases = 0;
    let incompleteCount = 0;
    for (const s of suppliers) {
      if (s.activityStatus === "近90天采购") active90Count += 1;
      totalSeries += s.seriesCount;
      totalPurchases += s.purchaseCount;
      if (s.hasIncompleteProfile) incompleteCount += 1;
    }
    return {
      total: suppliers.length,
      active90Count,
      totalSeries,
      totalPurchases,
      incompleteCount,
    };
  }, [suppliers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (settlement && s.settlement !== settlement) return false;
      if (categoryKey && !s.categories.some((c) => c.key === categoryKey)) return false;
      if (statusFilter === "active90" && s.activityStatus !== "近90天采购") return false;
      if (statusFilter === "hasSeries" && s.seriesCount === 0) return false;
      if (statusFilter === "incomplete" && !s.hasIncompleteProfile) return false;
      if (q) {
        const hay = [
          s.name,
          s.contact ?? "",
          s.phone ?? "",
          s.address ?? "",
          s.shippingRule ?? "",
          s.note ?? "",
          ...(canSeeCost ? [s.rebateRule ?? ""] : []),
          ...s.categories.map((c) => `${c.key} ${c.short}`),
          ...s.modelHighlights,
          ...s.seriesList.map((sr) => `${sr.name} ${sr.modelRange ?? ""}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [suppliers, query, settlement, categoryKey, statusFilter, canSeeCost]);

  const activeSupplier = useMemo(
    () => (previewId == null ? null : suppliers.find((s) => s.id === previewId) ?? null),
    [suppliers, previewId],
  );

  const hasFilter = !!(query.trim() || settlement || categoryKey || statusFilter);

  const toggleStatusFilter = (target: StatusFilter) => {
    setStatusFilter((prev) => (prev === target ? "" : target));
  };

  return (
    <>
      {/* 紧凑型供应能力摘要卡片（可点击筛选） */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter("")}
          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all ${
            statusFilter === ""
              ? "border-[#0284C7]/45 bg-[#F0F9FF]/70 shadow-[0_1px_2px_rgba(2,132,199,0.08)]"
              : "border-[#E2E8F0] bg-white hover:border-slate-300"
          }`}
        >
          <div>
            <div className="text-[11.5px] font-medium text-[#64748B]">合作供应商总计</div>
            <div className="mt-0.5 text-xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {summary.total}
            </div>
            <div className="text-[11px] text-[#64748B] tabular-nums">
              累计有效采购 {summary.totalPurchases} 单
            </div>
          </div>
          <span className="badge b-blue">全部</span>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("active90")}
          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all ${
            statusFilter === "active90"
              ? "border-[#10B981] bg-emerald-50/60 shadow-[0_1px_2px_rgba(16,185,129,0.12)]"
              : "border-[#E2E8F0] bg-white hover:border-slate-300"
          }`}
        >
          <div>
            <div className="text-[11.5px] font-medium text-[#64748B]">近90天有采购</div>
            <div className="mt-0.5 text-xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {summary.active90Count}
            </div>
            <div className="text-[11px] text-[#64748B]">点击筛选近期供货商</div>
          </div>
          <span className="badge b-grn">活跃</span>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("hasSeries")}
          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all ${
            statusFilter === "hasSeries"
              ? "border-[#0284C7] bg-[#F0F9FF] shadow-[0_1px_2px_rgba(2,132,199,0.12)]"
              : "border-[#E2E8F0] bg-white hover:border-slate-300"
          }`}
        >
          <div>
            <div className="text-[11.5px] font-medium text-[#64748B]">在供产品系列数</div>
            <div className="mt-0.5 text-xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {summary.totalSeries}
            </div>
            <div className="text-[11px] text-[#64748B]">覆盖启用报价目录</div>
          </div>
          <span className="badge b-blue">目录</span>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("incomplete")}
          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all ${
            statusFilter === "incomplete"
              ? "border-[#F59E0B] bg-amber-50/70 shadow-[0_1px_2px_rgba(245,158,11,0.14)]"
              : "border-[#E2E8F0] bg-white hover:border-slate-300"
          }`}
        >
          <div>
            <div className="text-[11.5px] font-medium text-[#64748B]">资料待补全</div>
            <div
              className={`mt-0.5 text-xl font-bold tracking-tight tabular-nums ${
                summary.incompleteCount > 0 ? "text-[#B45309]" : "text-[#0F172A]"
              }`}
            >
              {summary.incompleteCount}
            </div>
            <div className="text-[11px] text-[#64748B]">缺联系人 / 电话或地址</div>
          </div>
          <span className={`badge ${summary.incompleteCount > 0 ? "b-yel" : "b-gray"}`}>
            {summary.incompleteCount > 0 ? "待完善" : "齐全"}
          </span>
        </button>
      </div>

      {/* 紧凑单行筛选工具栏 */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="relative min-w-[220px] flex-1">
          <svg
            aria-hidden="true"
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
            placeholder="搜供应商名称 / 联系人 / 电话 / 地址 / 供应型号..."
            className="input h-8 pr-3 pl-8 text-xs"
          />
        </div>

        <select
          aria-label="按结算方式筛选"
          value={settlement}
          onChange={(e) => setSettlement(e.target.value)}
          className="input h-8 w-auto min-w-[105px] py-1 text-xs"
        >
          <option value="">全部结算</option>
          <option value="月结">月结</option>
          <option value="按单结">按单结</option>
          <option value="预付">预付</option>
        </select>

        <select
          aria-label="按主营大类筛选"
          value={categoryKey}
          onChange={(e) => setCategoryKey(e.target.value)}
          className="input h-8 w-auto min-w-[130px] py-1 text-xs"
        >
          <option value="">全部主营大类</option>
          {categoryOptions.map((c) => (
            <option key={c.key} value={c.key}>
              {c.short}
            </option>
          ))}
        </select>

        <select
          aria-label="按供货状态筛选"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="input h-8 w-auto min-w-[125px] py-1 text-xs"
        >
          <option value="">全部档案状态</option>
          <option value="active90">近90天有采购</option>
          <option value="hasSeries">已建立报价目录</option>
          <option value="incomplete">基础资料待补全</option>
        </select>

        {hasFilter && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSettlement("");
              setCategoryKey("");
              setStatusFilter("");
            }}
            className="btn btn-sm h-8"
          >
            重置
          </button>
        )}

        <span className="ml-auto font-mono text-xs text-[#64748B] tabular-nums">
          显示 {filtered.length} / {suppliers.length} 家
        </span>
      </div>

      {/* 高密度供应商数据表格 */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[68vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">供应商 / 对接与地址</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">结算与代发运费</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">主营胶膜 / 辅料</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">目录 / 采购</th>
                {canSeeCost && (
                  <th className="bg-[#F8FAFC] whitespace-nowrap">月度返点规则</th>
                )}
                <th className="bg-[#F8FAFC] whitespace-nowrap">活跃状态</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} className="group transition-colors hover:bg-[#F8FAFC]">
                  <td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/suppliers/${s.id}`}
                        className="font-semibold text-[#0F172A] hover:text-[#0284C7] hover:underline"
                      >
                        {s.name}
                      </Link>
                      {s.hasIncompleteProfile && (
                        <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                          资料待补
                        </span>
                      )}
                    </div>
                    <div className="sub mt-0.5 flex flex-wrap items-center gap-1 font-mono tabular-nums">
                      <span>{s.contact || "未填联系人"}</span>
                      {s.phone && (
                        <>
                          <span>·</span>
                          <span>{s.phone}</span>
                          <CopyTextButton text={s.phone} label="复制电话" />
                        </>
                      )}
                    </div>
                    {s.address && (
                      <div className="sub mt-0.5 max-w-[280px] truncate" title={s.address}>
                        {s.address}
                      </div>
                    )}
                  </td>

                  <td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`badge ${settlementBadgeTone(s.settlement)}`}>
                        {s.settlement}
                      </span>
                    </div>
                    <div
                      className="sub mt-1 max-w-[200px] truncate"
                      title={s.shippingRule ?? "未录入代发运费规则"}
                    >
                      {s.shippingRule || <span className="text-slate-400">未填代发运费</span>}
                    </div>
                  </td>

                  <td>
                    {s.categories.length > 0 ? (
                      <div className="flex max-w-[250px] flex-wrap gap-1">
                        {s.categories.slice(0, 3).map((cat) => (
                          <span
                            key={cat.key}
                            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${cat.tone}`}
                          >
                            {cat.short}
                          </span>
                        ))}
                        {s.categories.length > 3 && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] text-[#64748B] tabular-nums">
                            +{s.categories.length - 3}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="sub">暂无分类目录</span>
                    )}
                    {s.modelHighlights.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {s.modelHighlights.slice(0, 3).map((m) => (
                          <span
                            key={m}
                            className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[10.5px] text-[#334155]"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>

                  <td className="text-right font-mono whitespace-nowrap tabular-nums">
                    <div className="font-semibold text-[#0F172A]">{s.seriesCount} 系列</div>
                    <div className="sub">{s.purchaseCount} 采购单</div>
                  </td>

                  {canSeeCost && (
                    <td className="max-w-[220px]">
                      {s.rebateRule ? (
                        <div
                          className="line-clamp-2 text-xs leading-snug whitespace-pre-wrap text-[#334155]"
                          title={s.rebateRule}
                        >
                          {s.rebateRule}
                        </div>
                      ) : (
                        <span className="sub text-slate-400">未录入</span>
                      )}
                    </td>
                  )}

                  <td className="whitespace-nowrap">
                    <span className={`badge ${activityBadgeTone(s.activityStatus)}`}>
                      {s.activityStatus}
                    </span>
                    {s.lastPurchaseAt && (
                      <div className="sub mt-1 font-mono tabular-nums">最近 {s.lastPurchaseAt}</div>
                    )}
                  </td>

                  <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewId(s.id)}
                        className="btn btn-sm cursor-pointer"
                      >
                        快速预览
                      </button>
                      <Link
                        href={`/products?supplier=${s.id}`}
                        className="link text-xs whitespace-nowrap"
                      >
                        产品
                      </Link>
                      <Link
                        href={`/suppliers/${s.id}`}
                        className="link text-xs whitespace-nowrap"
                      >
                        编辑
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={canSeeCost ? 7 : 6} className="py-10 text-center text-sm text-[#64748B]">
                    没有符合当前筛选条件的供应商，请调整关键词或重置筛选。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SupplierPreviewDrawer
        supplier={activeSupplier}
        canSeeCost={canSeeCost}
        onClose={() => setPreviewId(null)}
      />
    </>
  );
}
