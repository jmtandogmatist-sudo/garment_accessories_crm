import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDateTime } from "@/lib/dates";
import { round } from "@/lib/pricing";
import { updateModel, updatePrice, adjustSeriesPrices } from "@/actions/master";
import {
  updateSeriesInfo, toggleSeries, deleteSeries, addPrice, deletePrice, generatePrices, saveFullWidth, deleteFullWidth,
  addModels, deleteModel, bulkModelAttrs,
} from "@/actions/products";
import ConfirmButton from "@/components/ConfirmButton";

export default async function SeriesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; msg?: string }> }) {
  const u = await requireUser();
  const id = Number((await params).id);
  const { err, msg } = await searchParams;
  const s = await db.productSeries.findUnique({
    where: { id },
    include: {
      supplier: true, models: { orderBy: { code: "asc" } }, fullWidths: { orderBy: { thickness: "asc" } },
      prices: { orderBy: [{ thickness: "asc" }, { width: "asc" }] },
    },
  });
  if (!s) notFound();
  const [changes, suppliers, used] = await Promise.all([
    u.canSeeCost ? db.priceChange.findMany({ where: { priceEntry: { seriesId: id } }, include: { user: true, priceEntry: true }, orderBy: { createdAt: "desc" }, take: 20 }) : Promise.resolve([]),
    u.canSeeCost ? db.supplier.findMany({ orderBy: { id: "asc" } }) : Promise.resolve([]),
    db.orderItem.count({ where: { seriesId: id } }),
  ]);
  const thicknesses = [...new Set(s.prices.map((p) => p.thickness))];
  const perMeter = s.pricingUnit === "米";
  // 系列现有含税 / 不含税比例，作为批量生成的默认税率
  const pairs = s.prices.filter((p) => p.priceNoTax);
  const ratio = pairs.length ? pairs.reduce((a, p) => a + p.priceTax / (p.priceNoTax as number), 0) / pairs.length : 1.06;
  const defaultRate = Math.round((ratio - 1) * 1000) / 10;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="sub"><Link href="/products" className="link">产品价格</Link> / {s.supplier.name}</div>
          <h1 className="text-xl font-semibold">{s.name}{!s.active && <span className="badge b-gray ml-2 align-middle">已停用</span>}</h1>
          <div className="sub">分类：{s.category ?? "—"} · 型号：{s.modelRange ?? "—"} · 计价：元/{s.pricingUnit} · 已用于 {used} 条订单明细</div>
        </div>
        {u.canSeeCost && (
          <div className="flex gap-2">
            <form action={toggleSeries.bind(null, s.id)}><button className="btn">{s.active ? "停用（录单时不再出现）" : "重新启用"}</button></form>
            <form action={deleteSeries.bind(null, s.id)}><ConfirmButton className="btn btn-danger" message={`确定删除系列"${s.name}"及其全部价格和型号？此操作不能恢复。`}>删除系列</ConfirmButton></form>
          </div>
        )}
      </div>
      {err && <div className="err">⚠ {err}</div>}
      {msg && <div className="warn">✓ {msg}</div>}

      {u.canSeeCost ? (
        <form action={updateSeriesInfo.bind(null, s.id)} className="card grid gap-2 md:grid-cols-4">
          <h3 className="card-title md:col-span-4">系列设置</h3>
          <div className="md:col-span-2"><label className="label">系列名称</label><input name="name" className="input" defaultValue={s.name} /></div>
          <div><label className="label">供应商</label><select name="supplierId" className="input" defaultValue={s.supplierId}>{suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <div><label className="label">分类</label><input name="category" className="input" defaultValue={s.category ?? ""} /></div>
          <div className="md:col-span-2"><label className="label">型号写法（报价单上的，如 MC-301至MC-319）</label><input name="modelRange" className="input" defaultValue={s.modelRange ?? ""} /></div>
          <div><label className="label">计价单位</label><select name="pricingUnit" className="input" defaultValue={s.pricingUnit}><option value="米">元/米</option><option value="平方米">元/平方米</option></select></div>
          <div><label className="label">默认加价系数</label><input name="defaultMarkup" type="number" step="0.01" className="input" defaultValue={s.defaultMarkup} /></div>
          <div><label className="label">最小计价宽度 mm</label><input name="minWidth" type="number" step="0.5" className="input" defaultValue={s.minWidth ?? ""} /></div>
          <div><label className="label">每盘米数</label><input name="metersPerRoll" type="number" className="input" defaultValue={s.metersPerRoll ?? ""} /></div>
          <div className="md:col-span-4"><label className="label">报价单备注 / 附加规则</label><textarea name="notes" rows={3} className="input" defaultValue={s.notes ?? ""} /></div>
          <div><button className="btn btn-primary">保存设置</button></div>
        </form>
      ) : (
        <div className="card space-y-1 text-[13px]">
          <div>最小计价宽度：{s.minWidth ? `${s.minWidth}mm` : "—"}　每盘：{s.metersPerRoll ?? "—"} 米</div>
          <div className="whitespace-pre-wrap text-gray-600">{s.notes}</div>
        </div>
      )}

      <div className="card overflow-x-auto">
        <h3 className="card-title">{u.canSeeCost ? "价格表（直接改，点保存）" : "参考售价（价格表价 × 默认系数）"}</h3>
        {!s.prices.length && <div className="warn mb-3">这个系列还没有价格。{u.canSeeCost && "可以在下面逐条添加，或者按整幅价批量生成。"}</div>}
        {thicknesses.map((t) => (
          <div key={t} className="mb-4">
            <div className="mb-1 text-[13px] font-medium">{perMeter ? "厚度 " : ""}{t ? `${t}mm` : "—"}</div>
            <table className="tbl">
              <thead><tr><th>{perMeter ? "宽度" : "幅宽"}</th>{u.canSeeCost ? <><th>含税价 / 不含税价 / 更新时间</th><th></th></> : <th>参考售价（含税）</th>}</tr></thead>
              <tbody>
                {s.prices.filter((p) => p.thickness === t).map((p) => (
                  <tr key={p.id}>
                    <td className="w-28">{p.width ? `${p.width}mm` : p.widthLabel ?? "整幅"}</td>
                    {u.canSeeCost ? (
                      <>
                        <td>
                          <form action={updatePrice.bind(null, p.id)} className="flex items-center gap-2">
                            <input name="priceTax" type="number" step="0.001" className="input w-28" defaultValue={p.priceTax} />
                            <input name="priceNoTax" type="number" step="0.001" className="input w-28" defaultValue={p.priceNoTax ?? ""} placeholder="—" />
                            <span className="sub w-28">{fmtDateTime(p.updatedAt)}</span>
                            <button className="btn btn-sm">保存</button>
                          </form>
                        </td>
                        <td className="w-16"><form action={deletePrice.bind(null, p.id)}><ConfirmButton className="text-xs text-red-500" message={`删除 ${t}mm${p.width ? ` × ${p.width}mm` : ""} 这条价格？`}>删除</ConfirmButton></form></td>
                      </>
                    ) : <td>{round(p.priceTax * s.defaultMarkup)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {u.canSeeCost && (
          <div className="grid gap-4 border-t pt-3 lg:grid-cols-2">
            <form action={addPrice.bind(null, s.id)} className="space-y-2">
              <div className="text-[13px] font-medium">添加一条价格</div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                <div><label className="label">厚度 mm</label><input name="thickness" type="number" step="0.01" className="input" /></div>
                {perMeter ? <div><label className="label">宽度 mm</label><input name="width" type="number" step="0.5" className="input" /></div>
                  : <div><label className="label">幅宽说明</label><input name="widthLabel" className="input" placeholder="1000mm/1400mm" /></div>}
                <div><label className="label">含税价</label><input name="priceTax" type="number" step="0.001" className="input" /></div>
                <div><label className="label">不含税价（选填）</label><input name="priceNoTax" type="number" step="0.001" className="input" /></div>
              </div>
              <button className="btn">添加</button>
            </form>
            {perMeter && (
              <form action={generatePrices.bind(null, s.id)} className="space-y-2 rounded-lg bg-blue-50 p-3">
                <div className="text-[13px] font-medium">按整幅价批量生成（每米不含税价 = 整幅价 × 宽度 ÷ 1000）</div>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                  <div><label className="label">厚度 mm</label><input name="thickness" type="number" step="0.01" className="input" /></div>
                  <div><label className="label">整幅价（不含税，元/㎡）</label><input name="pricePerSqm" type="number" step="0.01" className="input" /></div>
                  <div><label className="label">税率 %</label><input name="taxRate" type="number" step="0.1" className="input" defaultValue={defaultRate} /></div>
                  <div className="col-span-2 md:col-span-3"><label className="label">宽度（逗号分隔，可写区间）</label><input name="widths" className="input" defaultValue="10-20,22,25,30" /></div>
                </div>
                <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="overwrite" value="1" />已有的宽度也按新价格覆盖（会记入调价记录）</label>
                <button className="btn btn-primary">批量生成</button>
              </form>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="card-title">整幅价（用于推算非标宽度）</h3>
          {s.fullWidths.length ? (
            <ul className="space-y-1 text-[13px]">{s.fullWidths.map((f) => (
              <li key={f.id} className="flex items-center justify-between">
                <span>{f.thickness}mm 整幅 {f.pricePerSqm} 元/㎡ → 每毫米宽 {round(f.pricePerSqm / 1000, 4)} 元/米</span>
                {u.canSeeCost && <form action={deleteFullWidth.bind(null, f.id)}><button className="text-xs text-red-500">删除</button></form>}
              </li>
            ))}</ul>
          ) : <div className="sub">没有整幅价。非标宽度会按同厚度每毫米均价推算。</div>}
          {u.canSeeCost && (
            <form action={saveFullWidth.bind(null, s.id)} className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
              <div><label className="label">厚度 mm</label><input name="thickness" type="number" step="0.01" className="input w-28" /></div>
              <div><label className="label">整幅价 元/㎡</label><input name="pricePerSqm" type="number" step="0.01" className="input w-28" /></div>
              <button className="btn">添加 / 修改</button>
            </form>
          )}
        </div>
        {u.canSeeCost && (
          <div className="card">
            <h3 className="card-title">整个系列统一调价</h3>
            <form action={adjustSeriesPrices.bind(null, s.id)} className="flex items-end gap-2">
              <div><label className="label">调整比例（%）</label><input name="pct" type="number" step="0.1" className="input w-32" placeholder="如 5 或 -3" /></div>
              <ConfirmButton className="btn" message="确定按比例调整这个系列的全部价格？">按比例调整全部价格</ConfirmButton>
            </form>
            <p className="sub mt-2">供应商统一涨价时用。每条都会记入调价记录。</p>
          </div>
        )}
      </div>

      {u.canSeeCost && changes.length > 0 && (
        <div className="card">
          <h3 className="card-title">调价记录（最近 20 条）</h3>
          <ul className="space-y-1 text-[13px]">
            {changes.map((c) => (
              <li key={c.id}><span className="sub mr-2">{fmtDateTime(c.createdAt)}</span>{c.user.name}：{c.priceEntry.thickness}×{c.priceEntry.width ?? "整幅"} 含税 {c.oldPriceTax} → <b>{c.newPriceTax}</b>{c.oldPriceNoTax != null || c.newPriceNoTax != null ? `，不含税 ${c.oldPriceNoTax ?? "—"} → ${c.newPriceNoTax ?? "—"}` : ""}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="card overflow-x-auto">
        <h3 className="card-title">型号属性（录单和实验时用来筛选合适型号） · {s.models.length} 个型号</h3>
        <form action={bulkModelAttrs.bind(null, s.id)} className="mb-4 space-y-2 rounded-lg bg-gray-50 p-3">
          <div className="text-[13px] font-medium">批量填写：同系列型号属性相同时，一次填到所有型号</div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <input name="fabric" className="input" placeholder="适用面料" />
            <input name="color" className="input" placeholder="颜色" />
            <input name="temperature" className="input" placeholder="压烫温度 / 熔点" />
            <input name="performance" className="input" placeholder="性能（耐水洗 / 水压…）" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" name="overwrite" value="1" />覆盖已填的内容（不勾只填空白）</label>
            <button className="btn btn-sm">填到全部型号</button>
          </div>
        </form>
        <table className="tbl">
          <thead><tr><th>型号</th><th>适用面料</th><th>颜色</th><th>压烫温度 / 熔点</th><th>性能（耐水洗 / 水压…）</th><th>备注</th><th></th></tr></thead>
          <tbody>
            {s.models.map((m) => (
              <tr key={m.id}>
                <td colSpan={7}>
                  <div className="flex items-center gap-2">
                    <form action={updateModel.bind(null, m.id)} className="grid flex-1 grid-cols-[90px_1fr_80px_1fr_1.4fr_1fr_60px] items-center gap-2">
                      <b>{m.code}</b>
                      <input name="fabric" className="input" defaultValue={m.fabric ?? ""} placeholder="如 尼龙、涤纶" />
                      <input name="color" className="input" defaultValue={m.color ?? ""} />
                      <input name="temperature" className="input" defaultValue={m.temperature ?? ""} placeholder="如 150–160℃" />
                      <input name="performance" className="input" defaultValue={m.performance ?? ""} />
                      <input name="note" className="input" defaultValue={m.note ?? ""} />
                      <button className="btn btn-sm">保存</button>
                    </form>
                    <form action={deleteModel.bind(null, m.id)}><ConfirmButton className="text-xs text-red-500" message={`删除型号 ${m.code}？`}>删除</ConfirmButton></form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={addModels.bind(null, s.id)} className="mt-3 flex flex-wrap gap-2">
          <input name="codes" className="input max-w-md" placeholder="新增型号：MC-320，或 MC-320至MC-325，或 MC-330/331" />
          <button className="btn">添加型号</button>
        </form>
      </div>
    </div>
  );
}
