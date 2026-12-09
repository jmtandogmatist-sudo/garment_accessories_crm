import Link from "next/link";

/** 翻页：显示总数、每页条数、页码 */
export default function Pager({
  total,
  page,
  size,
  href,
}: {
  total: number;
  page: number;
  size: number;
  href: (p: Record<string, string>) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (total === 0) return null;
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs text-[#475569] shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <span className="font-mono tabular-nums">
        共 {total} 条，第 {page} / {pages} 页
      </span>
      <div className="flex flex-wrap items-center gap-1">
        {page > 1 ? (
          <Link href={href({ page: String(page - 1) })} className="btn btn-sm h-7">
            上一页
          </Link>
        ) : (
          <span className="btn btn-sm h-7 cursor-default opacity-40">上一页</span>
        )}
        {nums.map((n, i) => (
          <span key={n} className="flex items-center gap-1">
            {i > 0 && n - nums[i - 1] > 1 && <span className="sub px-1">…</span>}
            <Link
              href={href({ page: String(n) })}
              className={`btn btn-sm h-7 min-w-7 font-mono tabular-nums ${
                n === page ? "border-[#0F172A] bg-[#0F172A] text-white hover:bg-[#1E293B]" : ""
              }`}
            >
              {n}
            </Link>
          </span>
        ))}
        {page < pages ? (
          <Link href={href({ page: String(page + 1) })} className="btn btn-sm h-7">
            下一页
          </Link>
        ) : (
          <span className="btn btn-sm h-7 cursor-default opacity-40">下一页</span>
        )}
        <span className="sub ml-2">每页</span>
        {[20, 50, 100].map((n) => (
          <Link
            key={n}
            href={href({ size: String(n), page: "1" })}
            className={`btn btn-sm h-7 font-mono tabular-nums ${
              n === size ? "border-[#0F172A] bg-[#0F172A] text-white hover:bg-[#1E293B]" : ""
            }`}
          >
            {n}
          </Link>
        ))}
      </div>
    </div>
  );
}
