"use client";

import { useEffect } from "react";
import Link from "next/link";
import CopyTextButton from "@/components/CopyTextButton";

export interface CustomerPreviewItem {
  readonly id: number;
  readonly name: string;
  readonly settlement: string;
  readonly termDays: number | null;
  readonly taxIncluded: boolean;
  readonly salesName: string | null;
  readonly invoiceInfo: string | null;
  readonly note: string | null;
  readonly contacts: readonly {
    readonly id: number;
    readonly name: string;
    readonly title: string | null;
    readonly phone: string | null;
    readonly wechat: string | null;
  }[];
  readonly factories: readonly {
    readonly id: number;
    readonly name: string;
    readonly address: string | null;
    readonly contact: string | null;
    readonly phone: string | null;
  }[];
  readonly frequentModels: readonly string[];
  readonly orderCount: number;
  readonly schemeCount: number;
  readonly activityStatus: "近90天活跃" | "历史合作" | "待激活";
  readonly schemes: readonly {
    readonly id: number;
    readonly code: string;
    readonly fabric: string;
    readonly modelCode: string;
    readonly thickness: number | null;
    readonly width: number | null;
    readonly color: string | null;
    readonly params: string | null;
  }[];
  readonly recentOrders: readonly {
    readonly id: number;
    readonly no: string;
    readonly dueDate: string;
    readonly status: string;
    readonly statusTone: string;
    readonly models: string;
    readonly amount: number;
  }[];
  /** 仅 cost:read 角色下发，非成本角色恒为 null */
  readonly markups: readonly {
    readonly seriesId: number;
    readonly seriesName: string;
    readonly modelRange: string | null;
    readonly markup: number;
    readonly defaultMarkup: number;
  }[] | null;
}

export default function CustomerPreviewDrawer({
  customer,
  canSeeCost,
  onClose,
}: {
  readonly customer: CustomerPreviewItem | null;
  readonly canSeeCost: boolean;
  readonly onClose: () => void;
}) {
  useEffect(() => {
    if (!customer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [customer, onClose]);

  if (!customer) return null;

  const statusTone =
    customer.activityStatus === "近90天活跃"
      ? "b-grn"
      : customer.activityStatus === "历史合作"
        ? "b-blue"
        : "b-gray";

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1.5px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="客户档案快速预览抽屉"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`badge ${statusTone}`}>{customer.activityStatus}</span>
              <span className="badge b-gray">
                {customer.settlement}
                {customer.termDays ? ` ${customer.termDays} 天` : ""}
              </span>
              <span className="badge b-blue">{customer.taxIncluded ? "含税" : "不含税"}</span>
            </div>
            <h2 className="mt-1.5 text-[17px] font-semibold tracking-tight text-[#0F172A]">
              {customer.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B] tabular-nums">
              <span>负责业务：{customer.salesName ?? "未指定"}</span>
              <span>·</span>
              <span>累计订单 {customer.orderCount} 单</span>
              <span>·</span>
              <span>确认方案 {customer.schemeCount} 份</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link href={`/customers/${customer.id}`} className="btn btn-sm">
              完整档案 ↗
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
          {/* 常用胶膜型号 */}
          {customer.frequentModels.length > 0 && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="mb-1.5 text-[11.5px] font-medium text-[#64748B]">合作胶膜 / 辅料型号</div>
              <div className="flex flex-wrap gap-1.5">
                {customer.frequentModels.map((m) => (
                  <span
                    key={m}
                    className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-xs font-medium text-[#0F172A]"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 对接联系人 & 收货工厂 */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="mb-2 text-xs font-semibold text-[#0F172A]">
                对接联系人（{customer.contacts.length}）
              </div>
              {customer.contacts.length > 0 ? (
                <ul className="space-y-2 text-xs">
                  {customer.contacts.map((ct) => (
                    <li key={ct.id} className="border-b border-slate-100 pb-1.5 last:border-b-0 last:pb-0">
                      <div className="font-medium text-[#0F172A]">
                        {ct.name}
                        {ct.title && <span className="ml-1 font-normal text-[#64748B]">· {ct.title}</span>}
                      </div>
                      {ct.phone && (
                        <div className="mt-0.5 flex items-center gap-1 font-mono text-[#475569] tabular-nums">
                          <span>{ct.phone}</span>
                          <CopyTextButton text={ct.phone} label="复制电话" />
                        </div>
                      )}
                      {ct.wechat && <div className="text-[#64748B]">微信：{ct.wechat}</div>}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-xs text-slate-400">暂无联系人</div>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="mb-2 text-xs font-semibold text-[#0F172A]">
                收货工厂（{customer.factories.length}）
              </div>
              {customer.factories.length > 0 ? (
                <ul className="space-y-2 text-xs">
                  {customer.factories.map((f) => (
                    <li key={f.id} className="border-b border-slate-100 pb-1.5 last:border-b-0 last:pb-0">
                      <div className="font-medium text-[#0F172A]">{f.name}</div>
                      {f.address && <div className="mt-0.5 text-[#64748B]">{f.address}</div>}
                      {(f.contact || f.phone) && (
                        <div className="mt-0.5 font-mono text-[#475569] tabular-nums">
                          {[f.contact, f.phone].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-xs text-slate-400">暂未关联收货工厂</div>
              )}
            </div>
          </div>

          {/* 专属报价系数（严格仅 cost:read 可见） */}
          {canSeeCost && customer.markups && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">
                  客户专属报价系数（{customer.markups.length}）
                </span>
                <span className="text-[11px] text-[#64748B]">仅老板 / 财务可见</span>
              </div>
              {customer.markups.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {customer.markups.map((m) => (
                    <li
                      key={m.seriesId}
                      className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-2.5 py-1.5"
                    >
                      <span className="truncate font-medium text-[#0F172A]">
                        {m.seriesName}
                        {m.modelRange ? `（${m.modelRange}）` : ""}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums">
                        <b className="text-[#0284C7]">×{m.markup}</b>
                        <span className="ml-1 text-[#64748B]">（默认 ×{m.defaultMarkup}）</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-xs text-slate-400">未设专属系数，均沿用系列默认值</div>
              )}
            </div>
          )}

          {/* 开票与备注 */}
          {(customer.invoiceInfo || customer.note) && (
            <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
              {customer.invoiceInfo && (
                <div>
                  <span className="font-medium text-[#0F172A]">开票信息：</span>
                  <span className="whitespace-pre-wrap text-[#475569]">{customer.invoiceInfo}</span>
                </div>
              )}
              {customer.note && (
                <div>
                  <span className="font-medium text-[#0F172A]">合作备注：</span>
                  <span className="whitespace-pre-wrap text-[#475569]">{customer.note}</span>
                </div>
              )}
            </div>
          )}

          {/* 已确认方案 */}
          {customer.schemes.length > 0 && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="mb-2 text-xs font-semibold text-[#0F172A]">
                已确认工艺方案（{customer.schemes.length}）
              </div>
              <ul className="space-y-1.5 text-xs">
                {customer.schemes.slice(0, 5).map((s) => {
                  const specDims =
                    s.thickness != null && s.width != null
                      ? `${s.thickness}×${s.width}mm`
                      : s.thickness != null
                        ? `${s.thickness}mm`
                        : s.width != null
                          ? `${s.width}mm`
                          : null;
                  return (
                    <li key={s.id} className="rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-[#475569]">
                      <span className="font-mono font-semibold text-[#0F172A]">{s.code}</span> ·{" "}
                      <span className="font-mono text-[#0284C7]">{s.modelCode}</span>
                      {specDims && (
                        <span className="ml-1 font-mono tabular-nums">{specDims}</span>
                      )}
                      {s.color && <span> {s.color}</span>} · {s.fabric}
                      {s.params ? ` · ${s.params}` : ""}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* 最近订单 */}
          <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#0F172A]">最近订单</span>
              <Link href={`/customers/${customer.id}`} className="link text-xs">
                查看全部 →
              </Link>
            </div>
            {customer.recentOrders.length > 0 ? (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>订单号</th>
                    <th>型号</th>
                    <th>交期</th>
                    <th>状态</th>
                    <th className="text-right">金额</th>
                  </tr>
                </thead>
                <tbody>
                  {customer.recentOrders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link href={`/orders/${o.id}`} className="link font-mono font-medium whitespace-nowrap">
                          {o.no}
                        </Link>
                      </td>
                      <td className="font-mono text-xs text-[#475569]">{o.models || "—"}</td>
                      <td className="font-mono text-xs whitespace-nowrap text-[#64748B] tabular-nums">
                        {o.dueDate}
                      </td>
                      <td>
                        <span className={`badge ${o.statusTone}`}>{o.status}</span>
                      </td>
                      <td className="text-right font-mono font-medium text-[#0F172A] tabular-nums">
                        {o.amount > 0 ? `¥${o.amount.toLocaleString("zh-CN", { maximumFractionDigits: 2 })}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">暂无订单记录</div>
            )}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
          <Link href={`/orders/new?customer=${customer.id}`} className="btn btn-primary flex-1">
            + 给他下单
          </Link>
          <Link href={`/experiments/new?customer=${customer.id}`} className="btn flex-1">
            + 新建实验
          </Link>
          <Link href={`/customers/${customer.id}`} className="btn">
            编辑详情
          </Link>
        </div>
      </div>
    </div>
  );
}
