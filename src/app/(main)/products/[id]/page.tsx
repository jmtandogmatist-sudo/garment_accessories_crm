import Link from "next/link";
import { notFound } from "next/navigation";
import { Decimal } from "@prisma/client/runtime/index-browser";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDateTime } from "@/lib/dates";
import { decimal } from "@/lib/money";
import { round } from "@/lib/pricing";
import { buildPriceMatrix } from "@/lib/productMatrix";
import { updatePrice, adjustSeriesPrices } from "@/actions/master";
import {
  updateSeriesInfo, toggleSeries, deleteSeries, addPrice, deletePrice, generatePrices, saveFullWidth, deleteFullWidth,
} from "@/actions/products";
import ConfirmButton from "@/components/ConfirmButton";
import { SeriesPriceMatrix } from "@/components/products/SeriesPriceMatrix";
import { parseId } from "@/lib/params";
import { STANDARD_CATEGORIES, categoryMeta, formatModelRange, normalizeSeriesProfile } from "@/lib/productTaxonomy";

export default async function SeriesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; msg?: string }> }) {
  const u = await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const { err, msg } = await searchParams;
  const s = await db.productSeries.findUnique({
    where: { id },
    include: {
      supplier: true,
      prices: { orderBy: [{ thickness: "asc" }, { width: "asc" }] },
    },
  });
  if (!s) notFound();
  const [changes, suppliers, fullWidths, used] = await Promise.all([
    u.canSeeCost ? db.priceChange.findMany({ where: { priceEntry: { seriesId: id } }, include: { user: true, priceEntry: true }, orderBy: { createdAt: "desc" }, take: 20 }) : Promise.resolve([]),
    u.canSeeCost ? db.supplier.findMany({ orderBy: { id: "asc" } }) : Promise.resolve([]),
    u.canSeeCost ? db.fullWidthPrice.findMany({ where: { seriesId: id }, orderBy: { thickness: "asc" } }) : Promise.resolve([]),
    db.orderItem.count({ where: { seriesId: id } }),
  ]);
  const thicknesses = [...new Set(s.prices.map((p) => p.thickness))];
  const perMeter = s.pricingUnit === "米";
  // 系列现有含税 / 不含税比例，作为批量生成的默认税率
  const pairs = s.prices.filter((p) => p.priceNoTax && decimal(p.priceNoTax).gt(0));
  const avgRatio = pairs.length
    ? pairs.reduce((sum, p) => sum.plus(decimal(p.priceTax).div(decimal(p.priceNoTax!))), decimal(0)).div(decimal(pairs.length))
    : decimal(1.06);
  const defaultRate = avgRatio.minus(1).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber();
  const fallback = normalizeSeriesProfile({ name: s.name, category: s.category, modelRange: s.modelRange, pricingUnit: s.pricingUnit, notes: s.notes, supplierName: s.supplier.name });
  const displayName = s.displayName ?? fallback.displayName;
  const standardCategory = s.standardCategory ?? fallback.standardCategory;
  const cleanRange = formatModelRange(s.modelRange, s.name, s.supplier.name);
  const tagList = (s.tags ?? fallback.tags ?? "").split(/[,，]/).map((x) => x.trim()).filter(Boolean);
  const catStyle = categoryMeta(standardCategory);
  const matrix = buildPriceMatrix({
    prices: s.prices,
    pricingUnit: s.pricingUnit,
    defaultMarkup: s.defaultMarkup,
    canSeeCost: u.canSeeCost,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="sub">
            <Link href="/products" className="link">产品价格</Link> / {standardCategory} / {s.supplier.name}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-brand-navy">{displayName}</h1>
            {s.variantLabel && <span className="badge b-blue">{s.variantLabel}</span>}
            <span className={`badge ${catStyle.tone}`}>{standardCategory}</span>
            {!s.active && <span className="badge b-gray">已停用</span>}
          </div>
          <div className="sub mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              型号：
              <code className="rounded bg-surface-ice px-1.5 py-0.5 font-mono text-xs text-brand-navy ring-1 ring-border-subtle">
                {cleanRange}
              </code>
            </span>
            <span>· 计价：元/{s.pricingUnit}</span>
            <span className="tabular-nums">· 已用于 <span className="font-mono font-medium text-ink">{used}</span> 条订单明细</span>
            {displayName !== s.name && <span className="text-muted">· 原始报价名：{s.name}</span>}
          </div>
          {tagList.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {tagList.map((tg) => (
                <span
                  key={tg}
                  className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-[11px] text-ink-secondary"
                >
                  {tg}
                </span>
              ))}
            </div>
          )}
        </div>
        {u.canSeeCost && (
          <div className="flex flex-wrap gap-2">
            <form action={toggleSeries.bind(null, s.id)}>
              <button className="btn">{s.active ? "停用（录单时不再出现）" : "重新启用"}</button>
            </form>
            <form action={deleteSeries.bind(null, s.id)}>
              <ConfirmButton
                className="btn btn-danger"
                message={`确定删除系列"${s.name}"及其全部价格和型号？此操作不能恢复。`}
              >
                删除系列
              </ConfirmButton>
            </form>
          </div>
        )}
      </div>

      {err && (
        <div className="err flex items-center gap-2">
          <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-red-600" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 6a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
              clipRule="evenodd"
            />
          </svg>
          <span>{err}</span>
        </div>
      )}
      {msg && (
        <div className="warn flex items-center gap-2">
          <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-700" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
              clipRule="evenodd"
            />
          </svg>
          <span>{msg}</span>
        </div>
      )}

      {u.canSeeCost ? (
        <form action={updateSeriesInfo.bind(null, s.id)} className="card grid gap-2 md:grid-cols-4">
          <h3 className="card-title md:col-span-4">系列设置</h3>
          <div className="md:col-span-2"><label className="label">规范展示名称（列表页显示；同供应商同名自动归组）</label><input name="displayName" className="input" defaultValue={displayName} /></div>
          <div><label className="label">标准产品大类</label>
            <select name="standardCategory" className="input" defaultValue={standardCategory}>
              {STANDARD_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.key}</option>)}
            </select>
          </div>
          <div><label className="label">颜色 / 子款变体标签</label><input name="variantLabel" className="input" defaultValue={s.variantLabel ?? ""} placeholder="如：白色、黑色、MC-208H" /></div>
          <div className="md:col-span-2"><label className="label">报价单原始名称（保留以便供应商新报价单自动匹配）</label><input name="name" className="input" defaultValue={s.name} /></div>
          <div><label className="label">供应商</label><select name="supplierId" className="input" defaultValue={s.supplierId}>{suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <div><label className="label">原始来源分类</label><input name="category" className="input" defaultValue={s.category ?? ""} /></div>
          <div className="md:col-span-2"><label className="label">报价单上的型号写法（自动展开支持型号搜索，如 MC-301至MC-319）</label><input name="modelRange" className="input font-mono" defaultValue={s.modelRange ?? ""} /></div>
          <div className="md:col-span-2"><label className="label">工艺 / 表面特性标签（逗号分隔）</label><input name="tags" className="input" defaultValue={s.tags ?? fallback.tags ?? ""} placeholder="如：高水压,7D尼龙,磨砂" /></div>
          <div><label className="label">计价单位</label><select name="pricingUnit" className="input" defaultValue={s.pricingUnit}><option value="米">元/米</option><option value="平方米">元/平方米</option></select></div>
          <div><label className="label">默认加价系数</label><input name="defaultMarkup" type="number" step="0.01" className="input font-mono tabular-nums" defaultValue={s.defaultMarkup} /></div>
          <div><label className="label">最小计价宽度 mm</label><input name="minWidth" type="number" step="0.5" className="input font-mono tabular-nums" defaultValue={s.minWidth ?? ""} /></div>
          <div><label className="label">每盘米数</label><input name="metersPerRoll" type="number" className="input font-mono tabular-nums" defaultValue={s.metersPerRoll ?? ""} /></div>
          <div className="md:col-span-4"><label className="label">报价单备注 / 附加规则</label><textarea name="notes" rows={3} className="input" defaultValue={s.notes ?? ""} /></div>
          <div><button className="btn btn-primary">保存设置</button></div>
        </form>
      ) : (
        <div className="card space-y-1 text-[13px]">
          <div className="tabular-nums">
            最小计价宽度：<span className="font-mono font-medium text-brand-navy">{s.minWidth ? `${s.minWidth}mm` : "—"}</span>
            　每盘：<span className="font-mono font-medium text-brand-navy">{s.metersPerRoll ?? "—"}</span> 米
          </div>
          {s.notes && <div className="whitespace-pre-wrap text-ink-secondary">{s.notes}</div>}
        </div>
      )}

      {/* 厚度 × 宽度 二维规格总览矩阵（按 canSeeCost 脱敏） */}
      <SeriesPriceMatrix matrix={matrix} pricingUnit={s.pricingUnit} canSeeCost={u.canSeeCost} />

      <div className="card overflow-x-auto">
        <h3 className="card-title">{u.canSeeCost ? "价格表（直接改，点保存）" : "参考售价（价格表价 × 默认系数）"}</h3>
        {!s.prices.length && <div className="warn mb-3">这个系列还没有价格。{u.canSeeCost && "可以在下面逐条添加，或者按整幅价批量生成。"}</div>}
        {thicknesses.map((t) => (
          <div key={t} className="mb-4">
            <div className="mb-1.5 font-mono text-[13px] font-semibold text-brand-navy tabular-nums">
              {perMeter ? "厚度 " : ""}{t ? `${t}mm` : "—"}
            </div>
            <table className="tbl">
              <thead className="sticky top-0 z-10 bg-surface-ice">
                <tr>
                  <th>{perMeter ? "宽度" : "幅宽"}</th>
                  {u.canSeeCost ? (
                    <>
                      <th>含税价 / 不含税价 / 更新时间</th>
                      <th></th>
                    </>
                  ) : (
                    <th className="text-right">参考售价（含税）</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {s.prices.filter((p) => p.thickness === t).map((p) => (
                  <tr key={p.id} id={`price-row-${p.id}`} className="scroll-mt-16">
                    <td className="w-28 font-mono tabular-nums">{p.width ? `${p.width}mm` : p.widthLabel ?? "整幅"}</td>
                    {u.canSeeCost ? (
                      <>
                        <td>
                          <form action={updatePrice.bind(null, p.id)} className="flex flex-wrap items-center gap-2">
                            <input name="priceTax" type="number" step="0.001" className="input w-28 font-mono tabular-nums" defaultValue={p.priceTax.toString()} />
                            <input name="priceNoTax" type="number" step="0.001" className="input w-28 font-mono tabular-nums" defaultValue={p.priceNoTax?.toString() ?? ""} placeholder="—" />
                            <span className="sub w-28 font-mono tabular-nums">{fmtDateTime(p.updatedAt)}</span>
                            <button className="btn btn-sm">保存</button>
                          </form>
                        </td>
                        <td className="w-16">
                          <form action={deletePrice.bind(null, p.id)}>
                            <ConfirmButton className="text-xs text-red-600 hover:text-red-700" message={`删除 ${t}mm${p.width ? ` × ${p.width}mm` : ""} 这条价格？`}>删除</ConfirmButton>
                          </form>
                        </td>
                      </>
                    ) : (
                      <td className="text-right font-mono font-medium text-brand-navy tabular-nums">
                        {round(decimal(p.priceTax).times(decimal(s.defaultMarkup)).toNumber())}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {u.canSeeCost && (
          <div className="grid gap-4 border-t border-border-subtle pt-3 lg:grid-cols-2">
            <form action={addPrice.bind(null, s.id)} className="space-y-2">
              <div className="text-[13px] font-medium text-brand-navy">添加一条价格</div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                <div><label className="label">厚度 mm</label><input name="thickness" type="number" step="0.01" className="input font-mono tabular-nums" /></div>
                {perMeter ? <div><label className="label">宽度 mm</label><input name="width" type="number" step="0.5" className="input font-mono tabular-nums" /></div>
                  : <div><label className="label">幅宽说明</label><input name="widthLabel" className="input" placeholder="1000mm/1400mm" /></div>}
                <div><label className="label">含税价</label><input name="priceTax" type="number" step="0.001" className="input font-mono tabular-nums" /></div>
                <div><label className="label">不含税价（选填）</label><input name="priceNoTax" type="number" step="0.001" className="input font-mono tabular-nums" /></div>
              </div>
              <button className="btn">添加</button>
            </form>
            {perMeter && (
              <form action={generatePrices.bind(null, s.id)} className="space-y-2 rounded-lg border border-brand-teal/25 bg-brand-teal-soft/45 p-3">
                <div className="text-[13px] font-medium text-brand-navy">按整幅价批量生成（每米不含税价 = 整幅价 × 宽度 ÷ 1000）</div>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                  <div><label className="label">厚度 mm</label><input name="thickness" type="number" step="0.01" className="input bg-surface font-mono tabular-nums" /></div>
                  <div><label className="label">整幅价（不含税，元/㎡）</label><input name="pricePerSqm" type="number" step="0.01" className="input bg-surface font-mono tabular-nums" /></div>
                  <div><label className="label">税率 %</label><input name="taxRate" type="number" step="0.1" className="input bg-surface font-mono tabular-nums" defaultValue={defaultRate} /></div>
                  <div className="col-span-2 md:col-span-3"><label className="label">宽度（逗号分隔，可写区间）</label><input name="widths" className="input bg-surface font-mono" defaultValue="10-20,22,25,30" /></div>
                </div>
                <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="overwrite" value="1" />已有的宽度也按新价格覆盖（会记入调价记录）</label>
                <button className="btn btn-primary">批量生成</button>
              </form>
            )}
          </div>
        )}
      </div>

      {u.canSeeCost && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card">
            <h3 className="card-title">整幅价（用于推算非标宽度）</h3>
            {fullWidths.length ? (
              <ul className="space-y-1 text-[13px] tabular-nums">{fullWidths.map((f) => (
                <li key={f.id} className="flex items-center justify-between">
                  <span>
                    <span className="font-mono font-medium">{f.thickness}mm</span> 整幅{" "}
                    <span className="font-mono font-medium text-brand-navy">{f.pricePerSqm.toString()}</span> 元/㎡ → 每毫米宽{" "}
                    <span className="font-mono font-medium text-brand-teal-dark">
                      {round(decimal(f.pricePerSqm).div(1000).toNumber(), 4)}
                    </span>{" "}
                    元/米
                  </span>
                  <form action={deleteFullWidth.bind(null, f.id)}><button className="text-xs text-red-600 hover:text-red-700">删除</button></form>
                </li>
              ))}</ul>
            ) : <div className="sub">没有整幅价。非标宽度会按同厚度每毫米均价推算。</div>}
            <form action={saveFullWidth.bind(null, s.id)} className="mt-3 flex flex-wrap items-end gap-2 border-t border-border-subtle pt-3">
              <div><label className="label">厚度 mm</label><input name="thickness" type="number" step="0.01" className="input w-28 font-mono tabular-nums" /></div>
              <div><label className="label">整幅价 元/㎡</label><input name="pricePerSqm" type="number" step="0.01" className="input w-28 font-mono tabular-nums" /></div>
              <button className="btn">添加 / 修改</button>
            </form>
          </div>
          <div className="card">
            <h3 className="card-title">整个系列统一调价</h3>
            <form action={adjustSeriesPrices.bind(null, s.id)} className="flex items-end gap-2">
              <div><label className="label">调整比例（%）</label><input name="pct" type="number" step="0.1" className="input w-32 font-mono tabular-nums" placeholder="如 5 或 -3" /></div>
              <ConfirmButton className="btn" message="确定按比例调整这个系列的全部价格？">按比例调整全部价格</ConfirmButton>
            </form>
            <p className="sub mt-2">供应商统一涨价时用。每条都会记入调价记录。</p>
          </div>
        </div>
      )}

      {u.canSeeCost && changes.length > 0 && (
        <div className="card">
          <h3 className="card-title">调价记录（最近 20 条）</h3>
          <ul className="space-y-1 text-[13px] tabular-nums">
            {changes.map((c) => (
              <li key={c.id}>
                <span className="sub mr-2 font-mono">{fmtDateTime(c.createdAt)}</span>
                {c.user.name}：
                <span className="font-mono">{c.priceEntry.thickness}×{c.priceEntry.width ?? "整幅"}</span>{" "}
                含税 <span className="font-mono">{c.oldPriceTax.toString()}</span> →{" "}
                <b className="font-mono text-brand-navy">{c.newPriceTax.toString()}</b>
                {c.oldPriceNoTax != null || c.newPriceNoTax != null
                  ? `，不含税 ${c.oldPriceNoTax ?? "—"} → ${c.newPriceNoTax ?? "—"}`
                  : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
