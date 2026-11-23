import Link from "next/link";

/** 翻页：显示总数、每页条数、页码 */
export default function Pager({ total, page, size, href }: { total: number; page: number; size: number; href: (p: Record<string, string>) => string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (total === 0) return null;
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
      <span className="sub">共 {total} 条，第 {page} / {pages} 页</span>
      <div className="flex flex-wrap items-center gap-1">
        {page > 1 ? <Link href={href({ page: String(page - 1) })} className="btn btn-sm">上一页</Link> : <span className="btn btn-sm opacity-40">上一页</span>}
        {nums.map((n, i) => (
          <span key={n} className="flex items-center gap-1">
            {i > 0 && n - nums[i - 1] > 1 && <span className="sub px-1">…</span>}
            <Link href={href({ page: String(n) })} className={`btn btn-sm ${n === page ? "btn-primary" : ""}`}>{n}</Link>
          </span>
        ))}
        {page < pages ? <Link href={href({ page: String(page + 1) })} className="btn btn-sm">下一页</Link> : <span className="btn btn-sm opacity-40">下一页</span>}
        <span className="sub ml-2">每页</span>
        {[20, 50, 100].map((n) => <Link key={n} href={href({ size: String(n), page: "1" })} className={`btn btn-sm ${n === size ? "btn-primary" : ""}`}>{n}</Link>)}
      </div>
    </div>
  );
}
