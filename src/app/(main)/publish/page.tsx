import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { fmtDateTime } from "@/lib/dates";
import {
  draftFromSeries,
  draftFromIssue,
  savePublishedContent,
  setPublishStatus,
  deletePublishedContent,
} from "@/actions/publish";

const KIND_LABELS: Record<string, string> = {
  product: "产品体系",
  case: "脱敏案例",
  knowledge: "胶条知识",
};

export default async function PublishCenterPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireAdminPage();
  const { msg, err } = await searchParams;

  const [contents, series, solvedIssues] = await Promise.all([
    db.publishedContent.findMany({ orderBy: [{ status: "asc" }, { updatedAt: "desc" }] }),
    db.productSeries.findMany({ where: { active: true }, orderBy: { id: "asc" }, take: 80 }),
    db.issue.findMany({ where: { status: "已解决", inLibrary: true }, orderBy: { solvedAt: "desc" }, take: 50 }),
  ]);

  const publishedCount = contents.filter((c) => c.status === "已发布").length;

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#12304A]">官网内容发布中心</h1>
          <p className="sub mt-0.5">
            公私域严格隔离：内部产品与生产问题库永不直接暴露给公网，须经此处脱敏生成公开副本并人工复核后才会上线官网。当前已发布 <b>{publishedCount}</b> 条。
          </p>
        </div>
        <a href="/website" target="_blank" className="btn btn-teal">预览公开官网 ↗</a>
      </div>

      {msg && <div className="warn">✓ {msg}</div>}
      {err && <div className="err">⚠ {err}</div>}

      {/* 一键生成脱敏草稿 */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form action={draftFromSeries} className="card space-y-3">
          <div className="card-title mb-0">从产品库生成脱敏草稿</div>
          <p className="sub">自动剥离供应商名称、采购价与加价系数，仅带出产品系列与应用场景说明。</p>
          <div className="flex gap-2">
            <select name="seriesId" className="input" required defaultValue="">
              <option value="" disabled>选择一个在用产品系列…</option>
              {series.map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.modelRange ? `（${s.modelRange}）` : ""}</option>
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
              <option value="" disabled>{solvedIssues.length ? "选择一个已解决的生产问题…" : "暂无已解决且收入问题库的记录"}</option>
              {solvedIssues.map((i) => (
                <option key={i.id} value={i.id}>{i.no} · {i.problemType} · {i.title}</option>
              ))}
            </select>
            <button className="btn btn-primary shrink-0" disabled={!solvedIssues.length}>生成案例草稿</button>
          </div>
        </form>
      </div>

      {/* 手工新增公开知识/内容 */}
      <details className="card">
        <summary className="cursor-pointer text-[14px] font-semibold text-[#12304A]">+ 手工撰写胶条知识 / 产品 / 案例草稿</summary>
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
            <textarea name="body" rows={3} maxLength={4000} className="input" placeholder="确认无客户名称、价格、订单号等敏感信息" />
          </div>
          <div>
            <button className="btn btn-primary">保存为草稿</button>
          </div>
        </form>
      </details>

      {/* 内容审核与发布列表 */}
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead>
            <tr>
              <th>类型 / 标签</th>
              <th>标题与摘要</th>
              <th>状态</th>
              <th>发布记录</th>
              <th className="text-right">审核操作</th>
            </tr>
          </thead>
          <tbody>
            {contents.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap">
                  <span className="badge b-blue">{KIND_LABELS[c.kind] ?? c.kind}</span>
                  {c.tag && <div className="sub mt-1">{c.tag}</div>}
                </td>
                <td className="max-w-lg">
                  <div className="font-semibold text-slate-900">{c.title}</div>
                  <div className="mt-0.5 text-xs text-slate-600">{c.summary}</div>
                  {c.body && <div className="mt-1 line-clamp-2 whitespace-pre-wrap text-[11.5px] text-slate-400">{c.body}</div>}
                </td>
                <td className="whitespace-nowrap">
                  <span className={`badge ${c.status === "已发布" ? "b-grn" : c.status === "草稿" ? "b-yel" : "b-gray"}`}>{c.status}</span>
                </td>
                <td className="whitespace-nowrap text-xs text-slate-500">
                  {c.publishedAt ? (
                    <>
                      <div>{c.publishedBy}</div>
                      <div className="sub">{fmtDateTime(c.publishedAt)}</div>
                    </>
                  ) : (
                    "尚未发布"
                  )}
                </td>
                <td className="whitespace-nowrap text-right">
                  <div className="flex justify-end gap-1.5">
                    {c.status !== "已发布" ? (
                      <form action={setPublishStatus.bind(null, c.id, "已发布")}>
                        <button className="btn btn-sm btn-teal">发布到官网</button>
                      </form>
                    ) : (
                      <form action={setPublishStatus.bind(null, c.id, "已下架")}>
                        <button className="btn btn-sm">下架</button>
                      </form>
                    )}
                    <form action={deletePublishedContent.bind(null, c.id)}>
                      <button className="btn btn-sm btn-danger">删除</button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
            {!contents.length && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-400">
                  还没有公开发布内容。可在上方从产品库或问题库一键生成脱敏草稿，确认无敏感信息后发布到官网。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
