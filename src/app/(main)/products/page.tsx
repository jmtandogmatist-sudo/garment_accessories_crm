import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; msg?: string; all?: string }> }) {
  const u = await requireUser();
  const { q: rawQ, msg, all } = await searchParams;
  const q = rawQ?.trim();
  const showAll = all === "1";
  const series = await db.productSeries.findMany({
    where: {
      ...(showAll ? {} : { active: true }),
      ...(q ? { OR: [{ name: { contains: q } }, { modelRange: { contains: q } }, { category: { contains: q } }, { models: { some: { code: { contains: q.toUpperCase() } } } }] } : {}),
    },
    include: { supplier: true, _count: { select: { models: true, prices: true } } },
    orderBy: [{ supplierId: "asc" }, { id: "asc" }],
  });
  const inactive = await db.productSeries.count({ where: { active: false } });
  const suppliers = await db.supplier.findMany({ orderBy: { id: "asc" }, include: { _count: { select: { series: true } } } });
  const groups = new Map<string, typeof series>();
  for (const s of series) groups.set(s.supplier.name, [...(groups.get(s.supplier.name) ?? []), s]);
  const empty = suppliers.filter((s) => !s._count.series);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">产品价格</h1>
          <p className="sub">{series.length} 个系列{inactive && !showAll ? `（另有 ${inactive} 个已停用）` : ""}。价格随时可改，改价不影响已下的订单，并保留调价记录。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <form className="flex gap-2"><input name="q" defaultValue={q} className="input w-56" placeholder="型号 / 系列名，如 MC-305" /><button className="btn">搜索</button></form>
          {inactive > 0 && <Link href={showAll ? "/products" : "/products?all=1"} className="btn">{showAll ? "隐藏已停用" : "显示已停用"}</Link>}
          {u.canSeeCost && <>
            <a href="/api/products/template" className="btn">下载导入模板</a>
            <Link href="/products/import" className="btn">导入报价单</Link>
            <Link href="/products/new" className="btn btn-primary">+ 新增系列</Link>
          </>}
        </div>
      </div>
      {msg && <div className="warn mb-4">✓ {msg}</div>}
      {u.canSeeCost && empty.length > 0 && (
        <div className="warn mb-4">以下供应商还没有产品：{empty.map((s, i) => <span key={s.id}>{i > 0 && "、"}{s.name}（<Link href={`/products/new?supplier=${s.id}`} className="link">手工新增</Link> / <Link href={`/products/import?supplier=${s.id}`} className="link">导入报价单</Link>）</span>)}</div>
      )}
      {[...groups].map(([sup, list]) => (
        <div key={sup} className="card mb-4 overflow-x-auto">
          <h3 className="card-title">{sup}</h3>
          <table className="tbl">
            <thead><tr><th>系列</th><th>分类</th><th>型号</th><th>计价</th><th>规格价格</th><th>最小计价宽度</th><th>每盘</th>{u.canSeeCost && <th>默认系数</th>}</tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className={s.active ? "" : "text-gray-400"}>
                  <td><Link href={`/products/${s.id}`} className="link">{s.name}</Link>{!s.active && <span className="badge b-gray ml-1">已停用</span>}</td>
                  <td className="sub">{s.category}</td>
                  <td>{s.modelRange}<span className="sub"> （{s._count.models} 个）</span></td>
                  <td>元/{s.pricingUnit}</td>
                  <td>{s._count.prices ? `${s._count.prices} 条` : <span className="text-amber-700">还没有价格</span>}</td>
                  <td>{s.minWidth ? `${s.minWidth}mm` : "—"}</td>
                  <td>{s.metersPerRoll ? `${s.metersPerRoll} 米` : "—"}</td>
                  {u.canSeeCost && <td>{s.defaultMarkup}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {!series.length && <div className="card text-center text-gray-400">没有找到</div>}
    </div>
  );
}
