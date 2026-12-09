"use client";

import { useEffect } from "react";
import Link from "next/link";
import CopyTextButton from "@/components/CopyTextButton";

export interface SupplierPreviewItem {
  readonly id: number;
  readonly name: string;
  readonly contact: string | null;
  readonly phone: string | null;
  readonly address: string | null;
  readonly settlement: string;
  /** 仅 cost:read 角色下发，非成本角色恒为 null */
  readonly rebateRule: string | null;
  readonly shippingRule: string | null;
  readonly note: string | null;
  readonly categories: readonly {
    readonly key: string;
    readonly short: string;
    readonly tone: string;
  }[];
  readonly modelHighlights: readonly string[];
  readonly seriesCount: number;
  readonly purchaseCount: number;
  readonly lastPurchaseAt: string | null;
  readonly activityStatus: "近90天采购" | "历史供货" | "目录已建档" | "待建档";
  readonly hasIncompleteProfile: boolean;
  readonly seriesList: readonly {
    readonly id: number;
    readonly name: string;
    readonly categoryShort: string;
    readonly categoryTone: string;
    readonly modelRange: string | null;
    readonly pricingUnit: string;
  }[];
  readonly recentPurchases: readonly {
    readonly id: number;
    readonly no: string;
    readonly orderId: number;
    readonly orderNo: string;
    readonly status: string;
    readonly createdAt: string;
    readonly itemsSummary: string;
    /** 仅 cost:read 角色下发，非成本角色恒为 null */
    readonly totalAmount: number | null;
  }[];
}

function purchaseStatusTone(status: string): string {
  if (status === "已到货") return "b-grn";
  if (status === "部分到货") return "b-yel";
  if (status === "已下单") return "b-blue";
  return "b-gray";
}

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

export default function SupplierPreviewDrawer({
  supplier,
  canSeeCost,
  onClose,
}: {
  readonly supplier: SupplierPreviewItem | null;
  readonly canSeeCost: boolean;
  readonly onClose: () => void;
}) {
  useEffect(() => {
    if (!supplier) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [supplier, onClose]);

  if (!supplier) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1.5px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="供应商档案快速预览抽屉"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`badge ${activityBadgeTone(supplier.activityStatus)}`}>
                {supplier.activityStatus}
              </span>
              <span className={`badge ${settlementBadgeTone(supplier.settlement)}`}>
                {supplier.settlement}
              </span>
              {supplier.hasIncompleteProfile && (
                <span className="badge b-yel">基础资料待补全</span>
              )}
            </div>
            <h2 className="mt-1.5 text-[17px] font-semibold tracking-tight text-[#0F172A]">
              {supplier.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B] tabular-nums">
              <span>在供系列 {supplier.seriesCount} 个</span>
              <span>·</span>
              <span>有效采购单 {supplier.purchaseCount} 张</span>
              {supplier.lastPurchaseAt && (
                <>
                  <span>·</span>
                  <span>最近采购 {supplier.lastPurchaseAt}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link href={`/products?supplier=${supplier.id}`} className="btn btn-sm">
              报价目录 ↗
            </Link>
            <Link href={`/suppliers/${supplier.id}`} className="btn btn-sm">
              编辑档案 ↗
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭抽屉"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
              </svg>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* 主营大类与代表型号 */}
          {(supplier.categories.length > 0 || supplier.modelHighlights.length > 0) && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="mb-1.5 text-[11.5px] font-medium text-[#64748B]">
                主营胶膜大类与代表型号
              </div>
              {supplier.categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {supplier.categories.map((cat) => (
                    <span
                      key={cat.key}
                      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${cat.tone}`}
                    >
                      {cat.short}
                    </span>
                  ))}
                </div>
              )}
              {supplier.modelHighlights.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {supplier.modelHighlights.map((m) => (
                    <span
                      key={m}
                      className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-xs font-medium text-[#0F172A]"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 联系与结算/运费规则 */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="mb-2 text-xs font-semibold text-[#0F172A]">对接与工厂地址</div>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-[11px] text-[#64748B]">联系人</dt>
                  <dd className="mt-0.5 font-medium text-[#0F172A]">
                    {supplier.contact || <span className="font-normal text-slate-400">未填写</span>}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">联系电话</dt>
                  <dd className="mt-0.5 flex items-center gap-1 font-mono text-[#0F172A] tabular-nums">
                    {supplier.phone ? (
                      <>
                        <span>{supplier.phone}</span>
                        <CopyTextButton text={supplier.phone} label="复制电话" />
                      </>
                    ) : (
                      <span className="font-sans text-slate-400">未填写</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">发货 / 厂区地址</dt>
                  <dd className="mt-0.5 flex items-start gap-1 text-[#475569]">
                    {supplier.address ? (
                      <>
                        <span className="leading-relaxed">{supplier.address}</span>
                        <CopyTextButton text={supplier.address} label="复制地址" className="mt-0.5 shrink-0" />
                      </>
                    ) : (
                      <span className="text-slate-400">未填写（建议补全以便采购与退货）</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="mb-2 text-xs font-semibold text-[#0F172A]">结算与代发运费规则</div>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-[11px] text-[#64748B]">结算口径</dt>
                  <dd className="mt-1">
                    <span className={`badge ${settlementBadgeTone(supplier.settlement)}`}>
                      {supplier.settlement}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">代发运费政策</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap leading-relaxed text-[#475569]">
                    {supplier.shippingRule || (
                      <span className="text-slate-400">暂未约定代发运费规则</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* 月度返点规则（严格仅 cost:read 可见） */}
          {canSeeCost && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">月度返点规则</span>
                <span className="text-[11px] text-[#64748B]">仅老板 / 财务可见</span>
              </div>
              {supplier.rebateRule ? (
                <div className="rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap text-[#0F172A]">
                  {supplier.rebateRule}
                </div>
              ) : (
                <div className="text-xs text-slate-400">暂未录入月度返点阶梯或结算条款</div>
              )}
            </div>
          )}

          {/* 备注 */}
          {supplier.note && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
              <span className="font-medium text-[#0F172A]">合作备注：</span>
              <span className="whitespace-pre-wrap text-[#475569]">{supplier.note}</span>
            </div>
          )}

          {/* 在供产品系列 */}
          <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#0F172A]">
                在供产品系列（{supplier.seriesCount}）
              </span>
              <Link href={`/products?supplier=${supplier.id}`} className="link text-xs">
                进入询报价库 →
              </Link>
            </div>
            {supplier.seriesList.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {supplier.seriesList.slice(0, 10).map((sr) => (
                  <li key={sr.id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs hover:bg-[#F8FAFC]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/products/${sr.id}`}
                          className="truncate font-medium text-[#0F172A] hover:text-[#0284C7] hover:underline"
                        >
                          {sr.name}
                        </Link>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${sr.categoryTone}`}
                        >
                          {sr.categoryShort}
                        </span>
                      </div>
                      {sr.modelRange && (
                        <div className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                          {sr.modelRange}
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-[#475569]">
                      按{sr.pricingUnit}
                    </span>
                  </li>
                ))}
                {supplier.seriesList.length > 10 && (
                  <li className="bg-[#F8FAFC] px-3.5 py-2 text-center text-[11px] text-[#64748B]">
                    仅展示前 10 个在供系列，点击右上角查看全部 {supplier.seriesCount} 个系列
                  </li>
                )}
              </ul>
            ) : (
              <div className="px-3.5 py-6 text-center text-xs text-slate-400">
                暂未挂载在供产品系列
              </div>
            )}
          </div>

          {/* 最近采购单 */}
          <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#0F172A]">最近采购单</span>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                累计有效 {supplier.purchaseCount} 张
              </span>
            </div>
            {supplier.recentPurchases.length > 0 ? (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>采购单 / 关联订单</th>
                    <th>物料摘要</th>
                    <th>状态</th>
                    {canSeeCost && <th className="text-right">采购金额</th>}
                  </tr>
                </thead>
                <tbody>
                  {supplier.recentPurchases.map((po) => (
                    <tr key={po.id} className="hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                            {po.no}
                          </span>
                          <CopyTextButton text={po.no} label="复制采购单号" />
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#64748B] tabular-nums">
                          <span>{po.createdAt}</span>
                          <span>·</span>
                          <Link href={`/orders/${po.orderId}`} className="link font-mono">
                            {po.orderNo}
                          </Link>
                        </div>
                      </td>
                      <td className="max-w-[180px] truncate text-xs text-[#475569]" title={po.itemsSummary}>
                        {po.itemsSummary || "—"}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className={`badge ${purchaseStatusTone(po.status)}`}>{po.status}</span>
                      </td>
                      {canSeeCost && (
                        <td className="text-right font-mono font-medium whitespace-nowrap text-[#0F172A] tabular-nums">
                          {po.totalAmount != null ? (
                            `¥${po.totalAmount.toLocaleString("zh-CN", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`
                          ) : (
                            <span className="text-xs font-normal text-amber-600">待录进价</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="px-3.5 py-6 text-center text-xs text-slate-400">暂无有效采购记录</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
