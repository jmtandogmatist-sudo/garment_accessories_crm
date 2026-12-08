import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { fmtDateTime } from "@/lib/dates";
import { draftFromSeries, draftFromIssue, savePublishedContent } from "@/actions/publish";
import { PublishContentList, type PublishItemRow } from "@/components/publish/PublishContentList";

export default async function PublishCenterPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  await requireAdminPage();
  const { msg, err } = await searchParams;

  const [contents, series, solvedIssues] = await Promise.all([
    db.publishedContent.findMany({ orderBy: [{ status: "asc" }, { updatedAt: "desc" }] }),
    db.productSeries.findMany({ where: { active: true }, orderBy: { id: "asc" }, take: 80 }),
    db.issue.findMany({ where: { status: "已解决", inLibrary: true }, orderBy: { solvedAt: "desc" }, take: 50 }),
  ]);

  const publishedCount = contents.filter((c) => c.status === "已发布").length;
  const draftCount = contents.filter((c) => c.status === "草稿").length;

  const rows: PublishItemRow[] = contents.map((c) => ({
    id: c.id,
    kind: c.kind,
    slug: c.slug,
    title: c.title,
    tag: c.tag,
    summary: c.summary,
    body: c.body,
    status: c.status,
    publishedBy: c.publishedBy,
    publishedAtText: c.publishedAt ? fmtDateTime(c.publishedAt) : null,
  }));

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-brand-navy">官网内容发布中心</h1>
          <p className="sub mt-0.5 tabular-nums">
            公私域严格隔离：内部产品与生产问题库永不直接暴露给公网，须经此处脱敏生成公开副本并人工复核后才会上线官网。当前已发布{" "}
            <b className="font-mono text-brand-navy">{publishedCount}</b> 条 · 待审核草稿{" "}
            <b className="font-mono text-brand-navy">{draftCount}</b> 条。
          </p>
        </div>
        <a href="/website" target="_blank" className="btn btn-teal">
          预览公开官网 ↗
        </a>
      </div>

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

      {/* 一键生成脱敏草稿 */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form action={draftFromSeries} className="card space-y-3">
          <div className="card-title mb-0">从产品库生成脱敏草稿</div>
          <p className="sub">自动剥离供应商名称、采购价与加价系数，仅带出产品系列与应用场景说明（如有内部备注需行内编辑脱敏）。</p>
          <div className="flex gap-2">
            <select name="seriesId" className="input" required defaultValue="">
              <option value="" disabled>
                选择一个在用产品系列…
              </option>
              {series.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.modelRange ? `（${s.modelRange}）` : ""}
                </option>
              ))}
            </select>
            <button className="btn btn-primary shrink-0">生成产品草稿</button>
          </div>
        </form>

        <form action={draftFromIssue} className="card space-y-3">
          <div className="card-title mb-0">从问题库生成脱敏案例</div>
          <p className="sub">自动剥离客户名、加工厂、订单号与反馈人，仅保留面料类型、工艺归因与解决验证路径。</p>
          <div className="flex gap-2">
            <select name="issueId" className="input" required defaultValue="">
              <option value="" disabled>
                {solvedIssues.length ? "选择一个已解决的生产问题…" : "暂无已解决且收入问题库的记录"}
              </option>
              {solvedIssues.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.no} · {i.problemType} · {i.title}
                </option>
              ))}
            </select>
            <button className="btn btn-primary shrink-0" disabled={!solvedIssues.length}>
              生成案例草稿
            </button>
          </div>
        </form>
      </div>

      {/* 手工新增公开知识 / 内容 */}
      <details className="card">
        <summary className="cursor-pointer text-[14px] font-semibold text-brand-navy">
          + 手工撰写胶条知识 / 产品 / 案例草稿
        </summary>
        <form action={savePublishedContent.bind(null, null)} className="mt-3 grid gap-3 md:grid-cols-2">
          <div>
            <label className="label">内容类型 *</label>
            <select name="kind" className="input" defaultValue="knowledge">
              <option value="knowledge">胶条知识</option>
              <option value="product">产品体系</option>
              <option value="case">脱敏案例</option>
            </select>
          </div>
          <div>
            <label className="label">标签（选填）</label>
            <input name="tag" className="input" placeholder="如：工艺参数 / 异常排查 / 防水压胶" />
          </div>
          <div className="md:col-span-2">
            <label className="label">标题 *</label>
            <input name="title" required maxLength={120} className="input" placeholder="简明、专业的标题" />
          </div>
          <div className="md:col-span-2">
            <label className="label">官网卡片摘要 *</label>
            <input name="summary" required maxLength={300} className="input" placeholder="展示在官网卡片上的一句话核心说明" />
          </div>
          <div className="md:col-span-2">
            <label className="label">正文详情</label>
            <textarea
              name="body"
              rows={3}
              maxLength={4000}
              className="input"
              placeholder="确认无客户名称、价格、订单号等敏感信息"
            />
          </div>
          <div>
            <button className="btn btn-primary">保存为草稿</button>
          </div>
        </form>
      </details>

      <PublishContentList items={rows} />
    </div>
  );
}
