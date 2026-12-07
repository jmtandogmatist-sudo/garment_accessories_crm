"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { categoryMeta, colorSwatchStyle } from "@/lib/productTaxonomy";
import { expandModelCodes } from "@/lib/codes";

export type DrawerSeriesSummary = {
  id: number;
  name: string;
  displayName: string;
  variantLabel: string | null;
  standardCategory: string;
  supplierName: string;
  modelRange: string | null;
  cleanModelRange: string;
  pricingUnit: string;
  minWidth: number | null;
  metersPerRoll: number | null;
};

export type DrawerCustomer = {
  id: number;
  name: string;
  settlement: string;
  taxIncluded: boolean;
};

type QuoteResponse = {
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

function fmtPrice(n: number | null | undefined, digits = 3) {
  if (n == null || !Number.isFinite(n) || n <= 0) return "—";
  return `¥${Number(n.toFixed(digits))}`;
}

export default function QuickPriceDrawer({
  open,
  onClose,
  initialSeriesId,
  familyMembers,
  customers,
  canSeeCost,
}: {
  open: boolean;
  onClose: () => void;
  initialSeriesId: number | null;
  familyMembers: DrawerSeriesSummary[];
  customers: DrawerCustomer[];
  canSeeCost: boolean;
}) {
  const [activeId, setActiveId] = useState<number | null>(initialSeriesId);
  const [customerId, setCustomerId] = useState<string>("");
  const [thickness, setThickness] = useState<string>("");
  const [width, setWidth] = useState<string>("");
  const [taxIncluded, setTaxIncluded] = useState<boolean>(true);
  const [qty, setQty] = useState<string>("1000");
  const [unit, setUnit] = useState<string>("米");
  const [modelCode, setModelCode] = useState<string>("");
  const [data, setData] = useState<QuoteResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const initializedSeriesRef = useRef<number | null>(null);

  const activeSummary = useMemo(
    () => familyMembers.find((m) => m.id === activeId) ?? familyMembers[0] ?? null,
    [familyMembers, activeId],
  );

  // 每次打开抽屉或切换初始系列时重置输入态
  useEffect(() => {
    if (!open || !initialSeriesId) {
      initializedSeriesRef.current = null;
      return;
    }
    const target = familyMembers.find((m) => m.id === initialSeriesId) ?? familyMembers[0];
    initializedSeriesRef.current = null;
    setActiveId(initialSeriesId);
    setThickness("");
    setWidth("");
    setErr("");
    setCopied(false);
    if (target) {
      setUnit(target.pricingUnit === "平方米" ? "平方米" : "米");
      setQty(target.pricingUnit === "平方米" ? "100" : "1000");
      const codes = expandModelCodes(target.modelRange ?? "");
      setModelCode(codes[0] ?? "");
    }
  }, [open, initialSeriesId, familyMembers]);

  // 键盘 ESC 关闭
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // 切换客户时同步其默认含税口径
  const handleCustomerChange = (nextCid: string) => {
    setCustomerId(nextCid);
    const c = customers.find((x) => String(x.id) === nextCid);
    if (c) setTaxIncluded(c.taxIncluded);
  };

  // 切换家族内变体
  const handleSelectVariant = (member: DrawerSeriesSummary) => {
    initializedSeriesRef.current = null;
    setActiveId(member.id);
    setThickness("");
    setWidth("");
    setUnit(member.pricingUnit === "平方米" ? "平方米" : "米");
    const codes = expandModelCodes(member.modelRange ?? "");
    setModelCode(codes[0] ?? "");
  };

  // 实时请求服务端查价 API（防抖 120ms）
  useEffect(() => {
    if (!open || !activeId) return;
    const ctrl = new AbortController();
    setLoading(true);
    setErr("");
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ seriesId: String(activeId), taxIncluded: taxIncluded ? "1" : "0" });
        if (thickness.trim()) qs.set("thickness", thickness.trim());
        if (width.trim() && unit !== "平方米") qs.set("width", width.trim());
        if (qty.trim()) qs.set("qty", qty.trim());
        if (unit) qs.set("unit", unit);
        if (customerId) qs.set("customerId", customerId);
        if (modelCode.trim()) qs.set("modelCode", modelCode.trim());

        const res = await fetch(`/api/products/quote?${qs.toString()}`, { signal: ctrl.signal });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          setErr(j.error ?? "查价失败");
          setData(null);
          return;
        }
        const json = (await res.json()) as QuoteResponse;
        setData(json);
        // 仅在首次加载该系列时回填服务端默认厚度/宽度，不干扰用户清空重写非标宽度
        if (initializedSeriesRef.current !== activeId) {
          initializedSeriesRef.current = activeId;
          if (json.input.thickness != null) setThickness(String(json.input.thickness));
          if (json.input.width != null && json.series.pricingUnit === "米") setWidth(String(json.input.width));
        }
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
        setErr("查价请求异常，请重试");
      } finally {
        setLoading(false);
      }
    }, 120);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, activeId, thickness, width, taxIncluded, qty, unit, customerId, modelCode]);

  if (!open || !activeSummary) return null;

  const cat = categoryMeta(activeSummary.standardCategory);
  const pricingUnit = data?.series.pricingUnit ?? activeSummary.pricingUnit;
  const isSqm = pricingUnit === "平方米";
  const quote = data?.quote;
  const activeSwatch = colorSwatchStyle(activeSummary.variantLabel);

  // 构建微信快捷报价文案（严格不含成本和系数，可放心发给客户）
  const quoteCopyText = (() => {
    if (!data || !quote || quote.suggestedPrice <= 0) return "";
    const title = data.series.variantLabel
      ? `${data.series.displayName}（${data.series.variantLabel}）`
      : data.series.displayName;
    const codePart = modelCode ? ` ${modelCode}` : data.series.cleanModelRange !== "—" ? `（${data.series.cleanModelRange}）` : "";
    const specPart = isSqm
      ? `${data.input.thickness ?? ""}mm 整幅`
      : `${data.input.thickness ?? ""}×${data.input.width ?? ""}mm`;
    const taxPart = data.input.taxIncluded ? "含税" : "不含税";
    const qtyPart =
      data.input.qty > 0
        ? `，${data.input.qty}${data.input.unit}${data.input.unit === "盘" && data.input.meters ? `（合${data.input.meters}米）` : ""}合计 ¥${quote.totalAmount.toFixed(2)}`
        : "";
    return `${title}${codePart} ${specPart}，${taxPart}参考价 ¥${quote.suggestedPrice}/${pricingUnit}${qtyPart}`;
  })();

  const handleCopyQuote = async () => {
    if (!quoteCopyText) return;
    try {
      await navigator.clipboard.writeText(quoteCopyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErr("浏览器未允许写入剪贴板，请手动复制");
    }
  };

  // 构建“按此规格去开单”链接
  const orderHref = (() => {
    const qs = new URLSearchParams({ seriesId: String(activeSummary.id), taxIncluded: taxIncluded ? "1" : "0" });
    if (customerId) qs.set("customer", customerId);
    if (modelCode.trim()) qs.set("modelCode", modelCode.trim().toUpperCase());
    if (data?.input.thickness != null) qs.set("thickness", String(data.input.thickness));
    if (!isSqm && data?.input.width != null) qs.set("width", String(data.input.width));
    if (activeSummary.variantLabel) qs.set("color", activeSummary.variantLabel);
    if (Number(qty) > 0) qs.set("qty", qty);
    qs.set("unit", unit);
    return `/orders/new?${qs.toString()}`;
  })();

  const sourceBadge =
    quote?.source === "价格表"
      ? { label: "价格表直取", cls: "b-grn" }
      : quote?.source === "最小宽度计价"
        ? { label: "最小宽度计价", cls: "b-yel" }
        : quote?.source === "整幅价推算"
          ? { label: "非标宽度 · 自动推算", cls: "b-blue" }
          : { label: "暂无匹配规格", cls: "b-gray" };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1.5px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="快速查价试算抽屉"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题区 */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`badge ${cat.tone}`}>{activeSummary.standardCategory}</span>
              <span className="text-xs text-slate-500">{activeSummary.supplierName}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {activeSwatch && (
                <span
                  className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-slate-300"
                  style={{ background: activeSwatch }}
                />
              )}
              <h2 className="text-[17px] font-semibold tracking-tight text-[#12304A]">
                {activeSummary.displayName}
                {activeSummary.variantLabel && (
                  <span className="ml-1.5 text-[14px] font-medium text-[#0B6E78]">（{activeSummary.variantLabel}）</span>
                )}
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11.5px] text-slate-700 ring-1 ring-slate-200">
                {activeSummary.cleanModelRange}
              </code>
              <span>计价：元/{pricingUnit}</span>
              {activeSummary.minWidth && <span className="text-amber-700">· 起算 ≥{activeSummary.minWidth}mm</span>}
              {!isSqm && activeSummary.metersPerRoll && <span>· {activeSummary.metersPerRoll}米/盘</span>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link href={`/products/${activeSummary.id}`} className="btn btn-sm">
              完整价表 ↗
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              aria-label="关闭抽屉"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 主体可滚动内容 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* 同族颜色 / 变体快切条 */}
          {familyMembers.length > 1 && (
            <div>
              <div className="label">切换同系列颜色 / 子款（{familyMembers.length}）</div>
              <div className="flex flex-wrap gap-1.5">
                {familyMembers.map((m) => {
                  const selected = m.id === activeSummary.id;
                  const sw = colorSwatchStyle(m.variantLabel);
                  const chipLabel = m.variantLabel ?? (m.id === familyMembers[0].id ? "基础款" : m.cleanModelRange);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectVariant(m)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? "border-[#00A6A6] bg-[#E6F6F6] text-[#12304A]"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {sw && (
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                          style={{ background: sw }}
                        />
                      )}
                      <span>{chipLabel}</span>
                      <span className="font-mono text-[10.5px] opacity-70">{m.cleanModelRange}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 试算参数区 */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">指定客户（自动带专属系数与历史价）</label>
                <select
                  className="input bg-white"
                  value={customerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                >
                  <option value="">不限客户（按系列默认报价）</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}（{c.taxIncluded ? "含税" : "不含税"} · {c.settlement}）
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">型号（用于匹配历史成交与带入开单）</label>
                <input
                  className="input bg-white font-mono"
                  value={modelCode}
                  onChange={(e) => setModelCode(e.target.value.toUpperCase())}
                  placeholder="如 MC-305"
                />
              </div>
            </div>

            {/* 厚度快速选择 */}
            <div>
              <div className="flex items-center justify-between">
                <label className="label">厚度 mm</label>
                {data?.options.thicknesses.length ? (
                  <span className="text-[11px] text-slate-400">点击常用厚度或手填</span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(data?.options.thicknesses ?? []).map((t) => {
                  const on = thickness !== "" && Math.abs(Number(thickness) - t) < 1e-6;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setThickness(String(t))}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                        on
                          ? "border-[#12304A] bg-[#12304A] text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {t}mm
                    </button>
                  );
                })}
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={thickness}
                  onChange={(e) => setThickness(e.target.value)}
                  className="input w-24 bg-white text-xs tabular-nums"
                  placeholder="厚度"
                  aria-label="厚度 mm"
                />
              </div>
            </div>

            {/* 宽度输入（支持非标宽度自动推算） */}
            {!isSqm && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="label">宽度 mm（支持输入非标宽度，如 21）</label>
                  {activeSummary.minWidth && (
                    <span className="text-[11px] text-amber-700">低于 {activeSummary.minWidth}mm 按 {activeSummary.minWidth}mm 计价</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(data?.options.widths ?? []).slice(0, 12).map((w) => {
                    const on = width !== "" && Math.abs(Number(width) - w) < 1e-6;
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setWidth(String(w))}
                        className={`cursor-pointer rounded-md border px-2 py-1 text-xs font-medium tabular-nums transition-colors ${
                          on
                            ? "border-[#00A6A6] bg-[#00A6A6] text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        {w}mm
                      </button>
                    );
                  })}
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={width}
                    onChange={(e) => setWidth(e.target.value)}
                    className="input w-28 bg-white text-xs tabular-nums"
                    placeholder="任意宽度 mm"
                    aria-label="宽度 mm"
                  />
                </div>
              </div>
            )}

            {/* 数量 + 单位 + 含税切换 */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="label">试算数量</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="input bg-white tabular-nums"
                />
              </div>
              <div>
                <label className="label">单位</label>
                {isSqm ? (
                  <input className="input bg-slate-100 text-slate-600" value="平方米" disabled />
                ) : (
                  <select className="input bg-white" value={unit} onChange={(e) => setUnit(e.target.value)}>
                    <option value="米">米</option>
                    <option value="盘">盘（{activeSummary.metersPerRoll ?? 100}米/盘）</option>
                  </select>
                )}
              </div>
              <div>
                <label className="label">计税口径</label>
                <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setTaxIncluded(true)}
                    className={`cursor-pointer rounded-md py-1.5 font-medium transition-colors ${
                      taxIncluded ? "bg-[#12304A] text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    含税
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaxIncluded(false)}
                    className={`cursor-pointer rounded-md py-1.5 font-medium transition-colors ${
                      !taxIncluded ? "bg-[#12304A] text-white" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    不含税
                  </button>
                </div>
              </div>
            </div>
            {!taxIncluded && data && !data.options.hasNoTax && (
              <div className="text-[11.5px] text-amber-700">
                提示：该系列报价单未单独录不含税价，当前按含税价口径展示。
              </div>
            )}
          </div>

          {/* 试算结果主卡片 */}
          {err ? (
            <div className="err">⚠ {err}</div>
          ) : (
            <div className="rounded-xl border border-[#00A6A6]/30 bg-gradient-to-br from-[#F4FBFB] via-white to-slate-50/70 p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {data?.input.customerName ? `${data.input.customerName} · 报价试算` : "快速报价试算"}
                  {loading && <span className="ml-2 text-[#00A6A6]">计算中…</span>}
                </span>
                <span className={`badge ${sourceBadge.cls}`}>{sourceBadge.label}</span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <div className="text-[11.5px] text-slate-500">
                    建议售价（{taxIncluded ? "含税" : "不含税"}）
                  </div>
                  <div className="mt-0.5 text-2xl font-bold tracking-tight text-[#12304A] tabular-nums">
                    {fmtPrice(quote?.suggestedPrice)}
                    <span className="ml-1 text-xs font-normal text-slate-500">/{pricingUnit}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11.5px] text-slate-500">
                    预估总金额
                    {unit === "盘" && data?.input.meters != null ? `（合 ${data.input.meters} 米）` : ""}
                  </div>
                  <div className="mt-0.5 text-2xl font-bold tracking-tight text-[#0B6E78] tabular-nums">
                    {quote && quote.totalAmount > 0 ? `¥${quote.totalAmount.toFixed(2)}` : "—"}
                  </div>
                </div>
              </div>

              {quote?.note && (
                <div className="mt-2.5 rounded-lg border border-amber-200/80 bg-amber-50/80 px-2.5 py-1.5 text-xs text-amber-900">
                  计价说明：{quote.note}
                </div>
              )}

              {/* 成本与毛利透视（仅老板/财务角色可见） */}
              {canSeeCost && quote?.listPrice != null && quote.listPrice > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-200/80 bg-white/90 px-3 py-2 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-400">价格表价（成本）</div>
                    <div className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                      {fmtPrice(quote.listPrice)}/{pricingUnit}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">加价系数</div>
                    <div className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                      ×{quote.markup}
                      <span className="ml-1 text-[10.5px] font-normal text-slate-400">
                        {quote.markupSource}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-400">预计毛利</div>
                    <div className="mt-0.5 font-semibold text-emerald-700 tabular-nums">
                      {quote.grossProfit != null ? `¥${quote.grossProfit.toFixed(2)}` : "—"}
                      {quote.grossMarginPct != null ? ` (${quote.grossMarginPct}%)` : ""}
                    </div>
                  </div>
                </div>
              )}

              {/* 该客户历史成交价 */}
              {data?.lastOrder && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
                  <span>
                    该客户最近成交：<b>¥{data.lastOrder.price}/{data.lastOrder.unit}</b>（{data.lastOrder.modelCode}
                    {data.lastOrder.thickness ? ` ${data.lastOrder.thickness}${data.lastOrder.width ? `×${data.lastOrder.width}` : ""}mm` : ""}）
                  </span>
                  <span className="text-[11px] text-sky-700">
                    {data.lastOrder.date} · {data.lastOrder.orderNo}
                  </span>
                </div>
              )}

              {/* 一键动作条 */}
              <div className="mt-3.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyQuote}
                  disabled={!quoteCopyText}
                  className="btn flex-1"
                >
                  {copied ? "✓ 已复制报价文案" : "复制微信报价文案"}
                </button>
                <Link href={orderHref} className="btn btn-primary flex-1">
                  按此规格去开单 →
                </Link>
              </div>
            </div>
          )}

          {/* 同厚度标准规格速查表 */}
          {data && data.matrixRows.length > 0 && (
            <div className="rounded-xl border border-slate-200/90 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-[#12304A]">
                  {data.input.thickness != null ? `${data.input.thickness}mm ` : ""}标准规格速查（点击切换）
                </span>
                <span className="text-[11px] text-slate-400">共 {data.matrixRows.length} 档</span>
              </div>
              <div className="max-h-52 overflow-y-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{isSqm ? "幅宽说明" : "宽度"}</th>
                      {canSeeCost && <th className="text-right">表价（{taxIncluded ? "含税" : "不含税"}）</th>}
                      <th className="text-right">建议售价</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.matrixRows.map((row) => {
                      const isCurrent = !isSqm && row.width != null && width !== "" && Math.abs(row.width - Number(width)) < 1e-6;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => !isSqm && row.width != null && setWidth(String(row.width))}
                          className={`${!isSqm ? "cursor-pointer" : ""} ${isCurrent ? "bg-[#E6F6F6]/70 font-medium" : ""}`}
                        >
                          <td className="tabular-nums">{row.width != null ? `${row.width}mm` : row.widthLabel ?? "整幅"}</td>
                          {canSeeCost && (
                            <td className="text-right text-slate-600 tabular-nums">
                              {fmtPrice(row.listPrice)}
                            </td>
                          )}
                          <td className="text-right font-medium text-[#12304A] tabular-nums">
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

          {/* 报价单备注 / 附加规则 */}
          {data?.series.notes && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5">
              <div className="mb-1 text-xs font-semibold text-amber-900">附加规则 / 报价单备注</div>
              <div className="whitespace-pre-wrap text-xs leading-relaxed text-amber-900/90">
                {data.series.notes}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
