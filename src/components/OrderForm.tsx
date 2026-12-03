"use client";
import { useMemo, useState } from "react";
import { lookupListPrice, amountOf, round } from "@/lib/pricing";
import { sumMoney } from "@/lib/money";
import { normalizeAlias } from "@/lib/productSpec";
import type { FormCustomer, FormSeries, FormSpec } from "@/lib/orderFormData";

type Item = {
  key: number;
  productSpecId?: number | null;
  metersPerRoll?: number | null;
  substituteFromId?: number | null;
  substitutionNote?: string;
  modelCode: string;
  seriesId: number | null;
  thickness: number | null;
  width: number | null;
  color: string;
  qty: number;
  unit: string;
  price: string;
  priceTouched: boolean;
  schemeId: number | null;
  mismatchReason: string;
};

export type OrderInitial = {
  id?: number;
  customerId?: number;
  factoryId?: number | null;
  supplierId?: number | null;
  dueDate?: string;
  receivedAt?: string;
  shipMode?: string;
  settlement?: string;
  taxIncluded?: boolean;
  salesId?: number | null;
  followerId?: number | null;
  styleNo?: string | null;
  poNo?: string | null;
  note?: string | null;
  kind?: string;
  parentId?: number;
  returnReason?: string | null;
  returnHandling?: string | null;
  returnResponsible?: string | null;
  items?: Omit<Item, "key" | "priceTouched">[];
};

let K = 1;
const blank = (): Item => ({ key: K++, modelCode: "", seriesId: null, thickness: null, width: null, color: "", qty: 0, unit: "米", price: "", priceTouched: false, schemeId: null, mismatchReason: "" });

export default function OrderForm({
  series, customers, users, suppliers, specs, canSeeCost, initial, action, nowLocal,
}: {
  series: FormSeries[];
  specs: FormSpec[];
  customers: FormCustomer[];
  users: { id: number; name: string; roles: string }[];
  suppliers: { id: number; name: string }[];
  canSeeCost: boolean;
  initial: OrderInitial;
  action: (f: FormData) => Promise<void>;
  nowLocal: string;
}) {
  const [customerId, setCustomerId] = useState<number | "">(initial.customerId ?? "");
  const customer = customers.find((c) => c.id === customerId);
  const [taxIncluded, setTaxIncluded] = useState(initial.taxIncluded ?? true);
  const [factoryId, setFactoryId] = useState<string>(initial.factoryId ? String(initial.factoryId) : "");
  const [settlement, setSettlement] = useState(initial.settlement ?? "月结");
  const [salesId, setSalesId] = useState<string>(initial.salesId ? String(initial.salesId) : "");
  const [items, setItems] = useState<Item[]>(
    initial.items?.length ? initial.items.map((it) => ({ ...it, key: K++, priceTouched: true })) : [blank()],
  );
  const [skuSearch, setSkuSearch] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // 产品系列按供应商分组，录单时选系列来带出价格（型号是自由填写的）
  const bySupplier = useMemo(() => {
    const m = new Map<string, FormSeries[]>();
    for (const s of series) m.set(s.supplier, [...(m.get(s.supplier) ?? []), s]);
    return [...m];
  }, [series]);
  const seriesById = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);

  const onCustomer = (id: number | "") => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setSettlement(c.settlement);
      setTaxIncluded(c.taxIncluded);
      setFactoryId(c.factories[0] ? String(c.factories[0].id) : "");
      if (c.salesId) setSalesId(String(c.salesId));
    }
  };

  const calc = (it: Item) => {
    const s = it.seriesId ? seriesById.get(it.seriesId) : undefined;
    if (!s) return { s, lp: null as null | ReturnType<typeof lookupListPrice>, mk: null as null | number, sug: null as null | number };
    const lp = lookupListPrice(s, it.thickness, it.width, taxIncluded);
    const mk = customer?.markups[s.id] ?? s.defaultMarkup;
    return { s, lp, mk, sug: lp.price ? round(lp.price * mk) : null };
  };

  const lastPrice = (it: Item) =>
    customer?.recent.find((r) => r.modelCode === it.modelCode && r.thickness === it.thickness && r.width === it.width && (r.color ?? "") === it.color);

  const autoPrice = (it: Item): Item => {
    if (it.priceTouched) return it;
    const last = lastPrice(it);
    if (last) return { ...it, price: String(last.price) };
    const { sug } = calc(it);
    return { ...it, price: sug ? String(Math.round(sug * 100) / 100) : "" };
  };

  const update = (key: number, patch: Partial<Item>) =>
    setItems((list) =>
      list.map((it) => {
        if (it.key !== key) return it;
        let next = { ...it, ...patch };
        if (it.productSpecId && ["modelCode", "seriesId", "thickness", "width", "color", "unit"].some(k => k in patch)) {
          next = { ...next, productSpecId: null, metersPerRoll: null, substituteFromId: null, substitutionNote: "" };
        }
        if (patch.modelCode !== undefined) {
          const sc = customer?.schemes.find((x) => x.modelCode === patch.modelCode);
          next.schemeId = sc?.id ?? null;
          // 这个客户以前下过同型号：沿用当时的产品系列
          if (!next.seriesId) next.seriesId = customer?.recent.find((r) => r.modelCode === patch.modelCode && r.seriesId)?.seriesId ?? null;
        }
        if (patch.seriesId !== undefined) {
          const s = patch.seriesId ? seriesById.get(patch.seriesId) : undefined;
          const ths = [...new Set(s?.prices.map((p) => p.thickness) ?? [])];
          if (next.thickness == null || !ths.includes(next.thickness)) next.thickness = ths.length === 1 ? ths[0] : null;
          if (s?.pricingUnit === "平方米") { next.unit = "平方米"; next.width = null; }
          else if (next.unit === "平方米") next.unit = "米";
        }
        if (!("price" in patch)) next = autoPrice(next);
        return next;
      }),
    );

  const metersPerRoll = (it: Item) => it.metersPerRoll ?? calc(it).s?.metersPerRoll ?? null;
  const aliasOf = (s: FormSpec) => s.aliases.find(a => a.partyId === customerId)?.alias;
  const addSpec = (s: FormSpec, insteadOf?: FormSpec) => {
    const it = autoPrice({
      ...blank(), modelCode: s.modelCode, seriesId: s.seriesId, thickness: s.thickness, width: s.width, color: s.color ?? "",
      unit: s.unit, productSpecId: s.id, metersPerRoll: s.metersPerRoll, substituteFromId: insteadOf?.id,
      schemeId: customer?.schemes.find(x => x.modelCode === s.modelCode)?.id ?? null,
    });
    setItems(list => [...list.filter(x => x.modelCode || x.qty), it]);
    setSkuSearch("");
  };
  const key = normalizeAlias(skuSearch);
  const matchedSpecs = key ? specs.filter(s => [s.code, s.modelCode, ...s.aliases.filter(a => a.partyId === customerId).map(a => a.alias)].some(v => normalizeAlias(v).includes(key))).slice(0, 12) : [];

  const addFrom = (src: { modelCode: string; seriesId?: number | null; thickness: number | null; width: number | null; color: string | null; schemeId?: number; unit?: string }) => {
    const sid = src.seriesId ?? customer?.recent.find((r) => r.modelCode === src.modelCode && r.seriesId)?.seriesId ?? null;
    const s = sid ? seriesById.get(sid) : undefined;
    const it = autoPrice({
      ...blank(), modelCode: src.modelCode, seriesId: s?.id ?? null, thickness: src.thickness, width: src.width, color: src.color ?? "",
      schemeId: src.schemeId ?? customer?.schemes.find((x) => x.modelCode === src.modelCode)?.id ?? null,
      unit: src.unit ?? (s?.pricingUnit === "平方米" ? "平方米" : "米"),
    });
    setItems((list) => [...list.filter((x) => x.modelCode || x.qty), it]);
  };

  const isPlain = !initial.kind || initial.kind === "普通";
  const needsReason = (it: Item) => isPlain && !!customer?.schemes.length && !!it.modelCode && !customer.schemes.some((x) => x.modelCode === it.modelCode);
  const firstUse = (it: Item) => isPlain && !!customer && !!it.modelCode && !customer.schemes.length && !customer.recent.some((r) => r.modelCode === it.modelCode);

  const valid = items.filter((it) => it.modelCode && it.qty > 0);
  const total = sumMoney(valid.map(it => amountOf(it.qty, it.unit, parseFloat(it.price) || 0, metersPerRoll(it))));

  const submit = async (fd: FormData, onlyReceive: boolean) => {
    setError("");
    if (!customerId) return setError("请选择客户");
    if (!fd.get("dueDate")) return setError("请填写交期");
    if (!onlyReceive) {
      if (!valid.length) return setError("请至少填写一行型号和数量；只登记接单请点\"仅登记接单\"");
      const bad = valid.find((it) => !(parseFloat(it.price) > 0) && !(!isPlain && parseFloat(it.price) === 0));
      if (bad) return setError(`型号 ${bad.modelCode} 还没有成交价`);
      const noReason = valid.find((it) => needsReason(it) && !it.mismatchReason.trim());
      if (noReason) return setError(`型号 ${noReason.modelCode} 与已确认方案不一致，请填写原因`);
    }
    if (!onlyReceive && valid.some(it => it.substituteFromId && !it.substitutionNote?.trim())) return setError("请填写采用替代规格的确认依据");
    fd.set("items", JSON.stringify(onlyReceive ? [] : valid.map((it) => ({ ...it, price: parseFloat(it.price) || 0 }))));
    fd.set("taxIncluded", taxIncluded ? "1" : "0");
    setSubmitting(true);
    try {
      await action(fd);
    } catch (e) {
      // redirect 也会以异常形式抛出，交给 Next 处理
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
      setError(e instanceof Error ? e.message : "保存失败");
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        submit(new FormData(e.currentTarget), submitter?.value === "receive");
      }}
      className="space-y-4"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {initial.parentId && <input type="hidden" name="parentId" value={initial.parentId} />}
      {initial.kind && <input type="hidden" name="kind" value={initial.kind} />}

      {initial.kind === "退换货" && (
        <div className="card">
          <h3 className="card-title">退换货信息</h3>
          <div className="grid gap-3 md:grid-cols-3">
            <div><label className="label">原因 *</label>
              <select name="returnReason" className="input" defaultValue={initial.returnReason ?? "型号错（客户说错型号）"}>
                {["型号错（客户说错型号）", "型号错（我方发错）", "质量问题", "数量差异", "客户原因", "其他"].map((x) => <option key={x}>{x}</option>)}
              </select></div>
            <div><label className="label">处理方式 *</label>
              <select name="returnHandling" className="input" defaultValue={initial.returnHandling ?? "换货"}>{["退货", "换货", "补差价"].map((x) => <option key={x}>{x}</option>)}</select></div>
            <div><label className="label">责任方 *</label>
              <select name="returnResponsible" className="input" defaultValue={initial.returnResponsible ?? "客户"}>{["我方", "客户", "供应商"].map((x) => <option key={x}>{x}</option>)}</select></div>
          </div>
        </div>
      )}

      <div className="card">
        <h3 className="card-title">基本信息</h3>
        <div className="grid gap-3 md:grid-cols-4">
          <div><label className="label">客户 *</label>
            <select name="customerId" className="input" value={customerId} onChange={(e) => onCustomer(e.target.value ? Number(e.target.value) : "")} required>
              <option value="">请选择</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div><label className="label">收货工厂</label>
            <select name="factoryId" className="input" value={factoryId} onChange={(e) => setFactoryId(e.target.value)}>
              <option value="">{customer ? "（新工厂请在右侧填写）" : "先选客户"}</option>
              {customer?.factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select></div>
          {!factoryId && <div><label className="label">新收货工厂名称</label><input name="newFactory" className="input" placeholder="可选" /></div>}
          <div><label className="label">{initial.kind === "退换货" ? "预计退回日期 *" : "客户要求交期 *"}</label><input type="date" name="dueDate" className="input" defaultValue={initial.dueDate} required /></div>
          <div><label className="label">供应商（选填）</label>
            <select name="supplierId" className="input" defaultValue={initial.supplierId ? String(initial.supplierId) : ""}>
              <option value="">按产品自动判断</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
          <div><label className="label">发货方式</label>
            <select name="shipMode" className="input" defaultValue={initial.shipMode ?? "供应商直发"}><option>供应商直发</option><option>经我方仓库</option></select></div>
          <div><label className="label">接单时间</label><input type="datetime-local" name="receivedAt" className="input" defaultValue={initial.receivedAt ?? nowLocal} /></div>
          <div><label className="label">业务员</label>
            <select name="salesId" className="input" value={salesId} onChange={(e) => setSalesId(e.target.value)}>
              <option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select></div>
          <div><label className="label">跟单负责人</label>
            <select name="followerId" className="input" defaultValue={initial.followerId ? String(initial.followerId) : ""}>
              <option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select></div>
          <div><label className="label">结算方式</label>
            <select name="settlement" className="input" value={settlement} onChange={(e) => setSettlement(e.target.value)}>{["月结", "按单结", "预付"].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label className="label">含税</label>
            <select className="input" value={taxIncluded ? "1" : "0"} onChange={(e) => setTaxIncluded(e.target.value === "1")}><option value="1">含税</option><option value="0">不含税</option></select></div>
          <div><label className="label">客户款号（选填）</label><input name="styleNo" className="input" defaultValue={initial.styleNo ?? ""} /></div>
          <div><label className="label">客户 PO 号（选填）</label><input name="poNo" className="input" defaultValue={initial.poNo ?? ""} /></div>
          <div className="md:col-span-4"><label className="label">备注（选填，可粘贴客户微信原话）</label><textarea name="note" rows={2} className="input" defaultValue={initial.note ?? ""} /></div>
        </div>
      </div>

      {customer && (customer.schemes.length > 0 || customer.recent.length > 0) && (
        <div className="card">
          <h3 className="card-title">快速添加</h3>
          {customer.schemes.length > 0 && (
            <>
              <div className="sub mb-1.5">{customer.name} 已确认的实验方案：</div>
              <div className="mb-3 flex flex-wrap gap-2">
                {customer.schemes.map((s) => (
                  <button type="button" key={s.id} onClick={() => addFrom({ ...s, schemeId: s.id })} className="rounded-full border border-blue-300 bg-blue-50 px-3 py-1 text-xs text-blue-700 hover:bg-blue-100">
                    + {s.code}：{s.fabric} · {s.modelCode} · {s.thickness}×{s.width}mm · {s.color}
                  </button>
                ))}
              </div>
            </>
          )}
          {customer.recent.length > 0 && (
            <>
              <div className="sub mb-1.5">最近下过的型号（价格沿用上次成交价）：</div>
              <div className="flex flex-wrap gap-2">
                {customer.recent.map((r, i) => (
                  <button type="button" key={i} onClick={() => addFrom(r)} className="rounded-full border border-gray-300 bg-gray-50 px-3 py-1 text-xs hover:bg-gray-100">
                    {r.modelCode} {r.width ? `${r.thickness}×${r.width}mm` : `${r.thickness}mm`} {r.color} · 上次 {Math.round(r.price * 10000) / 10000} · {r.date.slice(5)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {specs.length > 0 && <div className="card space-y-2">
        <label><span className="label">按内部规格或客户别名添加</span><input className="input max-w-80" value={skuSearch} onChange={e => setSkuSearch(e.target.value)} placeholder="输入内部编码、型号或当前客户别名" /></label>
        {key && !matchedSpecs.length && <p className="sub">没有匹配的启用规格。</p>}
        {matchedSpecs.map(s => {
          const alt = specs.find(x => x.id === s.substituteId);
          return <div key={s.id} className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-sm" onClick={() => addSpec(s)}>添加 {s.code} · {s.modelCode}{aliasOf(s) && ` · ${aliasOf(s)}`} · {s.thickness ?? "—"}×{s.width ?? "整幅"} · {s.color ?? "—"}</button>
            {alt && <button type="button" className="btn btn-sm" onClick={() => addSpec(alt, s)}>选替代 {alt.code}（{s.useConditions}）</button>}
          </div>;
        })}
      </div>}

      <div className="card">
        <h3 className="card-title">订单明细</h3>
        <div className="space-y-3">
          {items.map((it, idx) => {
            const { s, lp, mk, sug } = calc(it);
            const ths = [...new Set(s?.prices.map((p) => p.thickness) ?? [])].sort((a, b) => a - b);
            const ws = [...new Set(s?.prices.filter((p) => p.thickness === it.thickness && p.width).map((p) => p.width as number) ?? [])].sort((a, b) => a - b);
            const last = lastPrice(it);
            const amt = amountOf(it.qty || 0, it.unit, parseFloat(it.price) || 0, metersPerRoll(it));
            return (
              <div key={it.key} className="rounded-lg border border-gray-200 p-3">
                <div className="grid grid-cols-2 gap-2 md:grid-cols-8">
                  <div className="col-span-2 md:col-span-2"><label className="label">型号 {idx + 1}（自填）</label>
                    <input className="input" value={it.modelCode} placeholder="如 MC-305" onChange={(e) => update(it.key, { modelCode: e.target.value.toUpperCase() })} />
                    <select className="input mt-1" value={it.seriesId ?? ""} onChange={(e) => update(it.key, { seriesId: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">选产品系列（带出价格）…</option>
                      {bySupplier.map(([sup, list]) => <optgroup key={sup} label={sup}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.modelRange ? `（${x.modelRange}）` : ""}</option>)}</optgroup>)}
                    </select>
                    {!s && it.modelCode && <div className="mt-1 text-xs text-amber-700">没选产品系列，价格需要手填</div>}
                  </div>
                  <div><label className="label">厚度 mm</label>
                    {ths.length ? (
                      <select className="input" value={it.thickness ?? ""} onChange={(e) => update(it.key, { thickness: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">—</option>{ths.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    ) : <input type="number" step="0.01" className="input" value={it.thickness ?? ""} onChange={(e) => update(it.key, { thickness: e.target.value ? Number(e.target.value) : null })} />}
                  </div>
                  <div><label className="label">宽度 mm</label>
                    <input type="number" step="0.5" list={`w-${idx}`} className="input" value={it.width ?? ""} disabled={s?.pricingUnit === "平方米"}
                      placeholder={s?.pricingUnit === "平方米" ? "整幅" : ""} onChange={(e) => update(it.key, { width: e.target.value ? Number(e.target.value) : null })} />
                    <datalist id={`w-${idx}`}>{ws.map((w) => <option key={w} value={w} />)}</datalist>
                  </div>
                  <div><label className="label">颜色</label><input className="input" value={it.color} onChange={(e) => update(it.key, { color: e.target.value })} /></div>
                  <div><label className="label">数量</label><input type="number" step="any" className="input" value={it.qty || ""} onChange={(e) => update(it.key, { qty: Number(e.target.value) })} /></div>
                  <div><label className="label">单位</label>
                    <select className="input" value={it.unit} onChange={(e) => update(it.key, { unit: e.target.value })}><option>米</option><option>盘</option><option>平方米</option></select>
                    {it.unit === "盘" && <div className="sub mt-1">= {(it.qty || 0) * (metersPerRoll(it) || 100)} 米</div>}
                  </div>
                  <div><label className="label">成交价（元/{s?.pricingUnit ?? "米"}）</label>
                    <input type="number" step="0.000001" min="0" className="input font-semibold" value={it.price} onChange={(e) => update(it.key, { price: e.target.value, priceTouched: true })} />
                    <div className="sub mt-1">
                      {last ? `沿用 ${last.date.slice(5)} 成交价` : sug ? `建议 ${sug}` : ""}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {canSeeCost && lp && <span>价格表价 {lp.price || "—"}{lp.source !== "价格表" && lp.source !== "无" ? `（${lp.source}${lp.note ? "：" + lp.note : ""}）` : ""}</span>}
                    {canSeeCost && mk && <span>系数 {mk}{customer?.markups[s!.id] ? "（客户专属）" : "（系列默认）"}</span>}
                    {!canSeeCost && sug && lp?.source === "整幅价推算" && <span>非标宽度，按整幅价推算</span>}
                    {it.schemeId && <span className="text-blue-600">✓ 来自方案 {customer?.schemes.find((x) => x.id === it.schemeId)?.code}</span>}
                    <span>金额 <b className="text-gray-800">{amt.toFixed(2)}</b></span>
                  </div>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => setItems((l) => (l.length > 1 ? l.filter((x) => x.key !== it.key) : [blank()]))}>删除</button>
                </div>
                {it.productSpecId && <div className="sub mt-1">内部规格 {specs.find(s => s.id === it.productSpecId)?.code ?? it.productSpecId}
                  <button type="button" className="link ml-2" onClick={() => update(it.key, { productSpecId: null, metersPerRoll: null, substituteFromId: null, substitutionNote: "" })}>取消规格绑定</button>
                </div>}
                {it.substituteFromId && <label className="mt-2 block"><span className="label">替代确认依据</span><input className="input" value={it.substitutionNote ?? ""} onChange={e => update(it.key, { substitutionNote: e.target.value })} maxLength={500} required /></label>}
                {needsReason(it) && (
                  <div className="warn mt-2">
                    ⚠ {it.modelCode} 与 {customer?.name} 已确认的方案（{customer?.schemes.map((x) => x.modelCode).join("、")}）不一致。可以继续，但必须填写原因（会显示在确认单上提醒客户核对）：
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      <input className="input flex-1" list="reasons" value={it.mismatchReason} placeholder="如：客户微信指定更换，已截图" onChange={(e) => update(it.key, { mismatchReason: e.target.value })} />
                    </div>
                  </div>
                )}
                {firstUse(it) && <div className="warn mt-2">⚠ {customer?.name} 首次使用 {it.modelCode}，建议在确认单里提醒客户核对。</div>}
              </div>
            );
          })}
        </div>
        <datalist id="reasons">{["客户指定更换", "新款面料", "方案升级", "原型号缺货，客户同意替代", "其他"].map((r) => <option key={r} value={r} />)}</datalist>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn" onClick={() => setItems((l) => [...l, blank()])}>+ 添加一行</button>
          <div className="text-[15px]">合计 <b>{total.toFixed(2)}</b> 元（{taxIncluded ? "含税" : "不含税"}）</div>
        </div>
      </div>

      {error && <div className="err">{error}</div>}
      <div className="flex flex-wrap justify-end gap-2">
        {!initial.items?.length && !initial.kind && <button type="submit" value="receive" className="btn" disabled={submitting}>仅登记接单（稍后制单）</button>}
        <button type="submit" value="save" className="btn btn-primary" disabled={submitting}>{submitting ? "保存中…" : "保存订单 →"}</button>
      </div>
      {!canSeeCost && <p className="sub text-right">价格表价和系数只有老板 / 财务能看到。</p>}
    </form>
  );
}
