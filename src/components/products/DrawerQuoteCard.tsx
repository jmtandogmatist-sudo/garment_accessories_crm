"use client";

import Link from "next/link";

export type QuoteResponse = {
  series: {
    id: number;
    name: string;
    displayName: string;
    variantLabel: string | null;
    standardCategory: string | null;
    supplierName: string;
    modelRange: string | null;
    cleanModelRange: string;
    pricingUnit: string;
    minWidth: number | null;
    metersPerRoll: number | null;
    notes: string | null;
  };
  input: {
    thickness: number | null;
    width: number | null;
    taxIncluded: boolean;
    qty: number;
    unit: string;
    meters: number | null;
    customerId: number | null;
    customerName: string | null;
  };
  options: {
    thicknesses: number[];
    widths: number[];
    hasNoTax: boolean;
  };
  quote: {
    source: "价格表" | "最小宽度计价" | "整幅价推算" | "无";
    note?: string;
    suggestedPrice: number;
    totalAmount: number;
    listPrice?: number;
    markup?: number;
    markupSource?: string;
    costAmount?: number | null;
    grossProfit?: number | null;
    grossMarginPct?: number | null;
  };
  lastOrder: {
    price: number;
    unit: string;
    modelCode: string;
    thickness: number | null;
    width: number | null;
    orderNo: string;
    date: string;
    taxIncluded: boolean;
  } | null;
  matrixRows: {
    id: number;
    thickness: number;
    width: number | null;
    widthLabel: string | null;
    listPrice?: number;
    suggestedPrice: number;
  }[];
  canSeeCost: boolean;
};

export function fmtPrice(n: number | null | undefined, digits = 3) {
  if (n == null || !Number.isFinite(n) || n <= 0) return "—";
  return `¥${Number(n.toFixed(digits))}`;
}

export default function DrawerQuoteCard({
  data,
  err,
  loading,
  taxIncluded,
  pricingUnit,
  isSqm,
  unit,
  width,
  canSeeCost,
  copied,
  quoteCopyText,
  orderHref,
  onCopyQuote,
  onSelectWidth,
}: {
  data: QuoteResponse | null;
  err: string;
  loading: boolean;
  taxIncluded: boolean;
  pricingUnit: string;
  isSqm: boolean;
  unit: string;
  width: string;
  canSeeCost: boolean;
  copied: boolean;
  quoteCopyText: string;
  orderHref: string;
  onCopyQuote: () => void;
  onSelectWidth: (w: string) => void;
}) {
  const quote = data?.quote;

  const sourceBadge =
    quote?.source === "价格表"
      ? { label: "价格表直取", cls: "b-grn" }
      : quote?.source === "最小宽度计价"
        ? { label: "最小宽度计价", cls: "b-yel" }
        : quote?.source === "整幅价推算"
          ? { label: "非标宽度 · 自动推算", cls: "b-blue" }
          : { label: "暂无匹配规格", cls: "b-gray" };

  return (
    <>
      {err ? (
        <div className="err flex items-center gap-2">
          <svg
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-red-600"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 6a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
              clipRule="evenodd"
            />
          </svg>
          <span>{err}</span>
        </div>
      ) : (
        <div className="rounded-xl border border-brand-teal/25 bg-gradient-to-br from-brand-teal-soft/55 via-surface to-surface-ice/60 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary">
              {data?.input.customerName ? `${data.input.customerName} · 报价试算` : "快速报价试算"}
              {loading && (
                <span className="ml-2 inline-flex items-center gap-1 text-brand-teal-dark">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-teal" />
                  计算中…
                </span>
              )}
            </span>
            <span className={`badge ${sourceBadge.cls}`}>{sourceBadge.label}</span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-4">
            <div>
              <div className="text-[11.5px] text-ink-secondary">
                建议售价（{taxIncluded ? "含税" : "不含税"}）
              </div>
              <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-brand-navy tabular-nums">
                {fmtPrice(quote?.suggestedPrice)}
                <span className="ml-1 font-sans text-xs font-normal text-muted">/{pricingUnit}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11.5px] text-ink-secondary">
                预估总金额
                {unit === "盘" && data?.input.meters != null ? `（合 ${data.input.meters} 米）` : ""}
              </div>
              <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-brand-teal-dark tabular-nums">
                {quote && quote.totalAmount > 0 ? `¥${quote.totalAmount.toFixed(2)}` : "—"}
              </div>
            </div>
          </div>

          {quote?.note && (
            <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-xs text-amber-900">
              计价说明：{quote.note}
            </div>
          )}

          {/* 成本与毛利透视（仅成本权限角色可见） */}
          {canSeeCost && quote?.listPrice != null && quote.listPrice > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs">
              <div>
                <div className="text-[11px] text-muted">价格表价（成本）</div>
                <div className="mt-0.5 font-mono font-semibold text-ink tabular-nums">
                  {fmtPrice(quote.listPrice)}
                  <span className="font-sans font-normal text-muted">/{pricingUnit}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">加价系数</div>
                <div className="mt-0.5 font-mono font-semibold text-ink tabular-nums">
                  ×{quote.markup}
                  {quote.markupSource && (
                    <span className="ml-1 font-sans text-[10.5px] font-normal text-muted">
                      {quote.markupSource}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-muted">预计毛利</div>
                <div className="mt-0.5 font-mono font-semibold text-emerald-700 tabular-nums">
                  {quote.grossProfit != null ? `¥${quote.grossProfit.toFixed(2)}` : "—"}
                  {quote.grossMarginPct != null ? ` (${quote.grossMarginPct}%)` : ""}
                </div>
              </div>
            </div>
          )}

          {/* 客户最近成交价参考 */}
          {data?.lastOrder && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-strong bg-surface-ice px-3 py-2 text-xs text-brand-navy">
              <span>
                该客户最近成交：
                <b className="font-mono tabular-nums">
                  ¥{data.lastOrder.price}/{data.lastOrder.unit}
                </b>
                （<span className="font-mono">{data.lastOrder.modelCode}</span>
                {data.lastOrder.thickness
                  ? ` ${data.lastOrder.thickness}${data.lastOrder.width ? `×${data.lastOrder.width}` : ""}mm`
                  : ""}
                ）
              </span>
              <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                {data.lastOrder.date} · {data.lastOrder.orderNo}
              </span>
            </div>
          )}

          {/* 一键动作条 */}
          <div className="mt-3.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onCopyQuote}
              disabled={!quoteCopyText}
              className="btn flex-1 gap-1.5"
            >
              {copied ? (
                <>
                  <svg
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-brand-teal-dark"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>已复制报价文案</span>
                </>
              ) : (
                <span>复制微信报价文案</span>
              )}
            </button>
            <Link href={orderHref} className="btn btn-primary flex-1 gap-1.5">
              <span>按此规格去开单</span>
              <svg aria-hidden="true" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                  clipRule="evenodd"
                />
              </svg>
            </Link>
          </div>
        </div>
      )}

      {/* 同厚度标准规格速查表（固定表头） */}
      {data && data.matrixRows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <div className="flex items-center justify-between border-b border-border-subtle bg-surface-ice/70 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-brand-navy">
              {data.input.thickness != null ? `${data.input.thickness}mm ` : ""}标准规格速查（点击切换）
            </span>
            <span className="font-mono text-[11px] text-muted tabular-nums">
              共 {data.matrixRows.length} 档
            </span>
          </div>
          <div className="max-h-56 overflow-y-auto">
            <table className="tbl">
              <thead className="sticky top-0 z-10 bg-surface-ice">
                <tr>
                  <th>{isSqm ? "幅宽说明" : "宽度"}</th>
                  {canSeeCost && (
                    <th className="text-right">表价（{taxIncluded ? "含税" : "不含税"}）</th>
                  )}
                  <th className="text-right">建议售价</th>
                </tr>
              </thead>
              <tbody>
                {data.matrixRows.map((row) => {
                  const isCurrent =
                    !isSqm &&
                    row.width != null &&
                    width !== "" &&
                    Math.abs(row.width - Number(width)) < 1e-6;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => !isSqm && row.width != null && onSelectWidth(String(row.width))}
                      className={`${!isSqm ? "cursor-pointer hover:bg-surface-ice/80" : ""} ${
                        isCurrent
                          ? "border-l-2 border-l-brand-teal bg-brand-teal-soft/55 font-medium"
                          : ""
                      }`}
                    >
                      <td className="font-mono tabular-nums">
                        {row.width != null ? `${row.width}mm` : row.widthLabel ?? "整幅"}
                      </td>
                      {canSeeCost && (
                        <td className="text-right font-mono text-ink-secondary tabular-nums">
                          {fmtPrice(row.listPrice)}
                        </td>
                      )}
                      <td className="text-right font-mono font-medium text-brand-navy tabular-nums">
                        {fmtPrice(row.suggestedPrice)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
