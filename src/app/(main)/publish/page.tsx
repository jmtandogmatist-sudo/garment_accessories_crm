import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { fmtDateTime } from "@/lib/dates";
import { draftFromSeries, draftFromIssue, savePublishedContent } from "@/actions/publish";
import { BRAND_PHOTO_PRESETS, extractPublishCoverAndBody } from "@/lib/publishFormat";
import { PublishContentList, type PublishItemRow } from "@/components/publish/PublishContentList";

export default async function PublishCenterPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  await requireAdminPage();
  const { msg, err } = await searchParams;

  const [contents, series, solvedIssues] = await Promise.all([
    db.publishedContent.findMany({
      orderBy: [{ status: "asc" }, { sort: "desc" }, { updatedAt: "desc" }],
    }),
    db.productSeries.findMany({ where: { active: true }, orderBy: { id: "asc" }, take: 80 }),
    db.issue.findMany({
      where: { status: "已解决", inLibrary: true },
      orderBy: { solvedAt: "desc" },
      take: 50,
    }),
  ]);

  const publishedCount = contents.filter((c) => c.status === "已发布").length;
  const draftCount = contents.filter((c) => c.status === "草稿").length;

  const rows: PublishItemRow[] = contents.map((c) => {
    const { coverKey, cleanBody } = extractPublishCoverAndBody(c.body);
    return {
      id: c.id,
      kind: c.kind,
      slug: c.slug,
      title: c.title,
      tag: c.tag,
      summary: c.summary,
      body: cleanBody,
      coverKey,
      sort: c.sort,
      status: c.status,
      publishedBy: c.publishedBy,
      publishedAtText: c.publishedAt ? fmtDateTime(c.publishedAt) : null,
    };
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">官网内容发布中心</h1>
          <p className="sub mt-0.5 tabular-nums">
            公私域严格隔离：内部产品与生产问题库永不直接暴露给公网，须经此处脱敏生成公开副本并人工复核后才会上线官网。当前已发布{" "}
            <b className="font-mono text-[#0F172A]">{publishedCount}</b> 条 · 待审核草稿{" "}
            <b className="font-mono text-[#0F172A]">{draftCount}</b> 条。
          </p>
        </div>
        <a href="/website" target="_blank" className="btn">
          预览公开官网 ↗
        </a>
      </div>

      {msg && <div className="warn">✓ {msg}</div>}
      {err && <div className="err">⚠ {err}</div>}

      {/* 一键生成脱敏草稿 */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form action={draftFromSeries} className="card space-y-2.5">
          <div className="card-title mb-0">从产品库生成脱敏草稿</div>
          <p className="sub">
            自动剥离供应商名称、采购价与加价系数，仅带出产品系列与应用场景说明（如有内部备注需行内编辑脱敏）。
          </p>
          <div className="flex gap-2">
            <select name="seriesId" className="input h-8 py-1 text-xs" required defaultValue="">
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
            <button className="btn btn-sm btn-primary h-8 shrink-0">生成产品草稿</button>
          </div>
        </form>

        <form action={draftFromIssue} className="card space-y-2.5">
          <div className="card-title mb-0">从问题库生成脱敏案例</div>
          <p className="sub">
            自动剥离客户名、加工厂、订单号与反馈人，仅保留面料类型、工艺归因与解决验证路径。
          </p>
          <div className="flex gap-2">
            <select name="issueId" className="input h-8 py-1 text-xs" required defaultValue="">
              <option value="" disabled>
                {solvedIssues.length ? "选择一个已解决的生产问题…" : "暂无已解决且收入问题库的记录"}
              </option>
              {solvedIssues.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.no} · {i.problemType} · {i.title}
                </option>
              ))}
            </select>
            <button className="btn btn-sm btn-primary h-8 shrink-0" disabled={!solvedIssues.length}>
              生成案例草稿
            </button>
          </div>
        </form>
      </div>

      {/* 手工新增公开知识 / 内容 */}
      <details className="card">
        <summary className="cursor-pointer text-sm font-semibold text-[#0F172A]">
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
          <div>
            <label className="label">标准实景封面（仅白名单公开图）</label>
            <select name="coverKey" className="input" defaultValue="">
              <option value="">默认按产品/分类自动匹配</option>
              {BRAND_PHOTO_PRESETS.map((preset) => (
                <option key={preset.key} value={preset.key}>
                  {preset.categoryLabel} · {preset.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">展示排序权重（整数，越大越靠前）</label>
            <input
              name="sort"
              type="number"
              min={-999}
              max={9999}
              defaultValue={0}
              className="input font-mono"
              placeholder="0"
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">标题 *</label>
            <input name="title" required maxLength={120} className="input" placeholder="简明、专业的标题" />
          </div>
          <div className="md:col-span-2">
            <label className="label">官网卡片摘要 *</label>
            <input
              name="summary"
              required
              maxLength={300}
              className="input"
              placeholder="展示在官网卡片上的一句话核心说明"
            />
          </div>
          <div className="md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="label">正文详情（支持轻量 Markdown）</label>
              <span className="text-[11px] font-mono text-[#64748B]">
                支持 ## 小节、- 列表、&gt; [!WARN] 警示框、| 参数 | 指标 | 表格
              </span>
            </div>
            <textarea
              name="body"
              rows={4}
              maxLength={3900}
              className="input"
              placeholder="确认无客户名称、价格、订单号等敏感信息；可用 ## 拆分子标题并用 Markdown 表格排版参数"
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
