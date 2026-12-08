"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { categoryMeta, colorSwatchStyle } from "@/lib/productTaxonomy";
import { expandModelCodes } from "@/lib/codes";
import DrawerQuoteCard, { type QuoteResponse } from "./products/DrawerQuoteCard";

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

  const handleCustomerChange = (nextCid: string) => {
    setCustomerId(nextCid);
    const c = customers.find((x) => String(x.id) === nextCid);
    if (c) setTaxIncluded(c.taxIncluded);
  };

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

  const quoteCopyText = (() => {
    if (!data || !quote || quote.suggestedPrice <= 0) return "";
    const title = data.series.variantLabel
      ? `${data.series.displayName}（${data.series.variantLabel}）`
      : data.series.displayName;
    const codePart = modelCode
      ? ` ${modelCode}`
      : data.series.cleanModelRange !== "—"
        ? `（${data.series.cleanModelRange}）`
        : "";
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

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-brand-navy-deep/45 backdrop-blur-[1.5px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="快速查价试算抽屉"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题区 */}
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle bg-surface-ice/80 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`badge ${cat.tone}`}>{activeSummary.standardCategory}</span>
              <span className="text-xs text-ink-secondary">{activeSummary.supplierName}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {activeSwatch && (
                <span
                  className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-border-strong"
                  style={{ background: activeSwatch }}
                />
              )}
              <h2 className="text-[17px] font-semibold tracking-tight text-brand-navy">
                {activeSummary.displayName}
                {activeSummary.variantLabel && (
                  <span className="ml-1.5 text-[14px] font-medium text-brand-teal-dark">
                    （{activeSummary.variantLabel}）
                  </span>
                )}
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11.5px] text-ink ring-1 ring-border-subtle">
                {activeSummary.cleanModelRange}
              </code>
              <span>计价：元/{pricingUnit}</span>
              {activeSummary.minWidth && (
                <span className="font-mono text-amber-700 tabular-nums">· 起算 ≥{activeSummary.minWidth}mm</span>
              )}
              {!isSqm && activeSummary.metersPerRoll && (
                <span className="font-mono tabular-nums">· {activeSummary.metersPerRoll}米/盘</span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link href={`/products/${activeSummary.id}`} className="btn btn-sm">
              完整价表 ↗
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-secondary hover:bg-surface-ice hover:text-brand-navy"
              aria-label="关闭抽屉"
            >
              <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
              </svg>
            </button>
          </div>
        </div>

        {/* 主体可滚动内容 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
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
                          ? "border-brand-teal bg-brand-teal-soft text-brand-navy"
                          : "border-border-subtle bg-surface text-ink-secondary hover:border-border-strong hover:bg-surface-ice"
                      }`}
                    >
                      {sw && (
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-border-strong"
                          style={{ background: sw }}
                        />
                      )}
                      <span>{chipLabel}</span>
                      <span className="font-mono text-[10.5px] opacity-75">{m.cleanModelRange}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 试算参数区 */}
          <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-ice/60 p-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">指定客户（自动带专属系数与历史价）</label>
                <select
                  className="input bg-surface"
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
                  className="input bg-surface font-mono"
                  value={modelCode}
                  onChange={(e) => setModelCode(e.target.value.toUpperCase())}
                  placeholder="如 MC-305"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="label">厚度 mm</label>
                {data?.options.thicknesses.length ? (
                  <span className="text-[11px] text-muted">点击常用厚度或手填</span>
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
                      className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors ${
                        on
                          ? "border-brand-navy bg-brand-navy text-white"
                          : "border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-surface-ice"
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
                  className="input w-24 bg-surface font-mono text-xs tabular-nums"
                  placeholder="厚度"
                  aria-label="厚度 mm"
                />
              </div>
            </div>

            {!isSqm && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="label">宽度 mm（支持输入非标宽度，如 21）</label>
                  {activeSummary.minWidth && (
                    <span className="text-[11px] text-amber-700">
                      低于 {activeSummary.minWidth}mm 按 {activeSummary.minWidth}mm 计价
                    </span>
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
                        className={`cursor-pointer rounded-md border px-2 py-1 font-mono text-xs font-medium tabular-nums transition-colors ${
                          on
                            ? "border-brand-teal bg-brand-teal text-white"
                            : "border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-surface-ice"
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
                    className="input w-28 bg-surface font-mono text-xs tabular-nums"
                    placeholder="任意宽度 mm"
                    aria-label="宽度 mm"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="label">试算数量</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="input bg-surface font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="label">单位</label>
                {isSqm ? (
                  <input className="input bg-surface-ice text-ink-secondary" value="平方米" disabled />
                ) : (
                  <select className="input bg-surface" value={unit} onChange={(e) => setUnit(e.target.value)}>
                    <option value="米">米</option>
                    <option value="盘">盘（{activeSummary.metersPerRoll ?? 100}米/盘）</option>
                  </select>
                )}
              </div>
              <div>
                <label className="label">计税口径</label>
                <div className="grid grid-cols-2 rounded-lg border border-border-subtle bg-surface p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setTaxIncluded(true)}
                    className={`cursor-pointer rounded-md py-1.5 font-medium transition-colors ${
                      taxIncluded ? "bg-brand-navy text-white" : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    含税
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaxIncluded(false)}
                    className={`cursor-pointer rounded-md py-1.5 font-medium transition-colors ${
                      !taxIncluded ? "bg-brand-navy text-white" : "text-ink-secondary hover:text-ink"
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

          <DrawerQuoteCard
            data={data}
            err={err}
            loading={loading}
            taxIncluded={taxIncluded}
            pricingUnit={pricingUnit}
            isSqm={isSqm}
            unit={unit}
            width={width}
            canSeeCost={canSeeCost}
            copied={copied}
            quoteCopyText={quoteCopyText}
            orderHref={orderHref}
            onCopyQuote={handleCopyQuote}
            onSelectWidth={setWidth}
          />

          {data?.series.notes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/55 p-3.5">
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
