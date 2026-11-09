"use client";
import { useActionState } from "react";
import { previewImport, applyImport, type ImportPreview } from "@/actions/products";

export default function ImportForm({ suppliers, defaultSupplier }: { suppliers: { id: number; name: string }[]; defaultSupplier?: string }) {
  const [state, action, pending] = useActionState<ImportPreview | null, FormData>(previewImport, null);
  const p = state && !state.error ? state : null;
  const tot = p ? p.rows.reduce((a, r) => ({ s: a.s + (r.status === "新系列" ? 1 : 0), n: a.n + r.newPrices, c: a.c + r.changed.length, same: a.same + r.same, m: a.m + r.newModels }), { s: 0, n: 0, c: 0, same: 0, m: 0 }) : null;
  return (
    <div className="space-y-4">
      <form action={action} className="card space-y-3">
        <h3 className="card-title">① 选择供应商和文件</h3>
        <div className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
          <div><label className="label">这份报价单是哪个供应商的</label>
            <select name="supplierId" className="input" defaultValue={defaultSupplier ?? ""}><option value="">请选择</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label className="label">Excel 文件（.xls / .xlsx）</label><input type="file" name="file" accept=".xls,.xlsx" className="input" /></div>
          <button className="btn btn-primary" disabled={pending}>{pending ? "解析中…" : "解析并预览"}</button>
        </div>
        <p className="sub">支持：系统标准模板（推荐，<a href="/api/products/template" className="link">下载模板</a>）；以及现有两种报价单格式（"产品名称 / 型号 / 规格 / 单价"竖排、雅寅那种横排）。导入前会先预览，不会直接改数据。</p>
        {state?.error && <div className="err">⚠ {state.error}{state.format && `（识别结果：${state.format}）`}</div>}
      </form>

      {p && tot && (
        <div className="card space-y-3">
          <h3 className="card-title">② 预览：{p.supplier} · {p.format}</h3>
          <div className="flex flex-wrap gap-2 text-[13px]">
            <span className="badge b-blue">新系列 {tot.s}</span><span className="badge b-grn">新增价格 {tot.n}</span>
            <span className="badge b-yel">调价 {tot.c}</span><span className="badge b-gray">不变 {tot.same}</span><span className="badge b-gray">新型号 {tot.m}</span>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="tbl">
              <thead><tr><th>系列</th><th>型号</th><th>状态</th><th>新增价格</th><th>调价（含税，旧 → 新）</th><th>不变</th><th>新型号</th></tr></thead>
              <tbody>
                {p.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.name}</td><td className="sub">{r.modelRange}</td>
                    <td><span className={`badge ${r.status === "新系列" ? "b-blue" : "b-gray"}`}>{r.status}</span></td>
                    <td>{r.newPrices || "—"}</td>
                    <td className="text-[12px]">{r.changed.length ? <>{r.changed.slice(0, 4).map((c) => <div key={c.spec}>{c.spec}：{c.old} → <b className={c.now > c.old ? "text-red-600" : "text-emerald-700"}>{c.now}</b></div>)}{r.changed.length > 4 && <div className="sub">…共 {r.changed.length} 条</div>}</> : "—"}</td>
                    <td>{r.same || "—"}</td><td>{r.newModels || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {p.footer.length > 0 && <div className="sub whitespace-pre-wrap">文件里的附加条款（会写进供应商的返点 / 运费规则）：{"\n"}{p.footer.join("\n")}</div>}
          <form action={applyImport.bind(null, p.jobId)} className="flex items-center justify-between gap-3 border-t pt-3">
            <span className="sub">文件里没有的旧价格不会被删除。调价会记入调价记录；已下的订单价格不受影响。</span>
            <button className="btn btn-primary">确认导入</button>
          </form>
        </div>
      )}
    </div>
  );
}
