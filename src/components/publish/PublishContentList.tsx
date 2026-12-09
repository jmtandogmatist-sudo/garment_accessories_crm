"use client";

import { Fragment, useState } from "react";
import ConfirmButton from "@/components/ConfirmButton";
import {
  deletePublishedContent,
  savePublishedContent,
  setPublishStatus,
} from "@/actions/publish";
import { detectPublishLeakRisks } from "@/lib/publishSanitize";
import { BRAND_PHOTO_PRESETS } from "@/lib/publishFormat";

export interface PublishItemRow {
  id: number;
  kind: string;
  slug: string;
  title: string;
  tag: string | null;
  summary: string;
  body: string;
  coverKey: string | null;
  sort: number;
  status: string;
  publishedBy: string | null;
  publishedAtText: string | null;
}

const KIND_LABELS: Record<string, string> = {
  product: "产品体系",
  case: "脱敏案例",
  knowledge: "胶条知识",
};

function publicPreviewUrl(kind: string, slug: string) {
  return kind === "product" ? `/website/products/${slug}` : `/website/knowledge/${slug}`;
}

function RiskAlert({
  fields,
}: {
  fields: { title: string; tag: string; summary: string; body: string };
}) {
  const risks = detectPublishLeakRisks(fields);
  if (!risks.length) return null;
  const hasHigh = risks.some((r) => r.level === "high");

  return (
    <div
      className={`mt-2 rounded-lg border px-2.5 py-2 text-xs ${
        hasHigh
          ? "border-red-200 bg-red-50/80 text-red-900"
          : "border-amber-200 bg-amber-50/80 text-amber-900"
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5 font-semibold">
        <svg aria-hidden="true" className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="currentColor">
          <path
            fillRule="evenodd"
            d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 6a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
            clipRule="evenodd"
          />
        </svg>
        <span>{hasHigh ? "脱敏预警：检测到疑似内部敏感信息，建议修改后再发布" : "人工复核提示"}</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {risks.map((r, i) => (
          <span
            key={`${r.label}-${i}`}
            className={`rounded border px-1.5 py-0.5 text-[11px] ${
              r.level === "high"
                ? "border-red-300 bg-white text-red-800"
                : "border-amber-300 bg-white text-amber-800"
            }`}
          >
            {r.label}：<code className="font-mono font-semibold">{r.sample}</code>
          </span>
        ))}
      </div>
    </div>
  );
}

function InlineEditPanel({
  item,
  onCancel,
}: {
  item: PublishItemRow;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState(item.kind);
  const [tag, setTag] = useState(item.tag ?? "");
  const [title, setTitle] = useState(item.title);
  const [summary, setSummary] = useState(item.summary);
  const [body, setBody] = useState(item.body);
  const [coverKey, setCoverKey] = useState(item.coverKey ?? "");
  const [sort, setSort] = useState(String(item.sort ?? 0));

  return (
    <form
      action={savePublishedContent.bind(null, item.id)}
      className="space-y-3 rounded-xl border border-[#0284C7]/35 bg-white p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
        <div className="text-xs font-semibold text-[#0F172A]">
          编辑内容草稿（<code className="font-mono text-[#64748B]">{item.slug}</code>）
        </div>
        <button type="button" onClick={onCancel} className="btn btn-sm">
          收起编辑
        </button>
      </div>

      <RiskAlert fields={{ title, tag, summary, body }} />

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="label">内容类型 *</label>
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="input">
            <option value="knowledge">胶条知识</option>
            <option value="product">产品体系</option>
            <option value="case">脱敏案例</option>
          </select>
        </div>
        <div>
          <label className="label">标签（选填）</label>
          <input name="tag" value={tag} onChange={(e) => setTag(e.target.value)} maxLength={40} className="input" />
        </div>
        <div>
          <label className="label">标准实景封面（仅白名单公开图）</label>
          <select name="coverKey" value={coverKey} onChange={(e) => setCoverKey(e.target.value)} className="input">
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
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="input font-mono"
          />
        </div>
        <div className="md:col-span-2">
          <label className="label">标题 *</label>
          <input
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={120}
            className="input"
          />
        </div>
        <div className="md:col-span-2">
          <label className="label">官网卡片摘要 *</label>
          <input
            name="summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            required
            maxLength={300}
            className="input"
          />
        </div>
        <div className="md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="label">正文详情（支持 Markdown，请确认已脱敏）</label>
            <span className="text-[11px] font-mono text-[#64748B]">
              支持 ## 小节、- 列表、&gt; [!WARN]、| 表头 | 表头 |
            </span>
          </div>
          <textarea
            name="body"
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={3900}
            className="input"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="btn">
          取消
        </button>
        <button type="submit" className="btn btn-primary">
          保存修改
        </button>
      </div>
    </form>
  );
}

export function PublishContentList({ items }: { items: PublishItemRow[] }) {
  const [editingId, setEditingId] = useState<number | null>(null);

  return (
    <>
      {/* 桌面端内容审核与发布台账 */}
      <div className="hidden overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:block">
        <div className="max-h-[70vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">类型 / 标签</th>
                <th className="bg-[#F8FAFC]">标题与摘要（含脱敏预检）</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">状态</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">发布记录</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  审核操作
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => {
                const isEditing = editingId === c.id;
                const previewHref = publicPreviewUrl(c.kind, c.slug);
                return (
                  <Fragment key={c.id}>
                    <tr className="group align-top transition-colors hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap">
                        <span className="badge b-blue">{KIND_LABELS[c.kind] ?? c.kind}</span>
                        {c.tag && <div className="sub mt-1">{c.tag}</div>}
                        {c.sort !== 0 && (
                          <div className="mt-1 font-mono text-[11px] text-[#087F7D]">
                            权重 {c.sort}
                          </div>
                        )}
                      </td>
                      <td className="max-w-lg">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#0F172A]">{c.title}</span>
                          {c.status === "已发布" && (
                            <a
                              href={previewHref}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 text-xs font-medium text-[#0284C7] hover:underline"
                            >
                              官网页面 ↗
                            </a>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#475569]">{c.summary}</div>
                        {c.body && (
                          <div className="mt-1 line-clamp-2 whitespace-pre-wrap text-[11.5px] text-[#64748B]">
                            {c.body}
                          </div>
                        )}
                        <RiskAlert
                          fields={{
                            title: c.title,
                            tag: c.tag ?? "",
                            summary: c.summary,
                            body: c.body,
                          }}
                        />
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={`badge ${
                            c.status === "已发布"
                              ? "b-grn"
                              : c.status === "草稿"
                                ? "b-yel"
                                : "b-gray"
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#475569]">
                        {c.publishedAtText ? (
                          <>
                            <div className="font-medium text-[#0F172A]">{c.publishedBy}</div>
                            <div className="sub font-mono tabular-nums">{c.publishedAtText}</div>
                          </>
                        ) : (
                          <span className="text-slate-400">尚未发布</span>
                        )}
                      </td>
                      <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(isEditing ? null : c.id)}
                            className={`btn btn-sm ${
                              isEditing ? "border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]" : ""
                            }`}
                          >
                            {isEditing ? "收起" : "编辑"}
                          </button>
                          {c.status !== "已发布" ? (
                            <form action={setPublishStatus.bind(null, c.id, "已发布")}>
                              <button className="btn btn-sm btn-primary">发布到官网</button>
                            </form>
                          ) : (
                            <form action={setPublishStatus.bind(null, c.id, "已下架")}>
                              <button className="btn btn-sm">下架</button>
                            </form>
                          )}
                          <form action={deletePublishedContent.bind(null, c.id)}>
                            <ConfirmButton
                              className="btn btn-sm btn-danger"
                              message={`确定永久删除公开内容「${c.title}」？此操作不可恢复。`}
                            >
                              删除
                            </ConfirmButton>
                          </form>
                        </div>
                      </td>
                    </tr>
                    {isEditing && (
                      <tr className="bg-[#F8FAFC]">
                        <td colSpan={5} className="p-3">
                          <InlineEditPanel item={c} onCancel={() => setEditingId(null)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!items.length && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-[#64748B]">
                    还没有公开发布内容。可在上方从产品库或问题库一键生成脱敏草稿，确认无敏感信息后发布到官网。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 移动端卡片视图（<768px） */}
      <div className="divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white md:hidden">
        {items.map((c) => {
          const isEditing = editingId === c.id;
          const previewHref = publicPreviewUrl(c.kind, c.slug);
          return (
            <article key={c.id} className="space-y-2.5 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="badge b-blue">{KIND_LABELS[c.kind] ?? c.kind}</span>
                  {c.tag && <span className="sub">{c.tag}</span>}
                </div>
                <span
                  className={`badge ${
                    c.status === "已发布" ? "b-grn" : c.status === "草稿" ? "b-yel" : "b-gray"
                  }`}
                >
                  {c.status}
                </span>
              </div>

              <div>
                <div className="font-semibold text-[#0F172A]">{c.title}</div>
                <p className="mt-0.5 text-xs text-[#475569]">{c.summary}</p>
                {c.status === "已发布" && (
                  <a
                    href={previewHref}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs font-medium text-[#0284C7] hover:underline"
                  >
                    打开已发布官网页 ↗
                  </a>
                )}
                <RiskAlert
                  fields={{ title: c.title, tag: c.tag ?? "", summary: c.summary, body: c.body }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E2E8F0] pt-2">
                <button
                  type="button"
                  onClick={() => setEditingId(isEditing ? null : c.id)}
                  className="btn btn-sm"
                >
                  {isEditing ? "收起" : "编辑"}
                </button>
                {c.status !== "已发布" ? (
                  <form action={setPublishStatus.bind(null, c.id, "已发布")}>
                    <button className="btn btn-sm btn-primary">发布到官网</button>
                  </form>
                ) : (
                  <form action={setPublishStatus.bind(null, c.id, "已下架")}>
                    <button className="btn btn-sm">下架</button>
                  </form>
                )}
                <form action={deletePublishedContent.bind(null, c.id)}>
                  <ConfirmButton
                    className="btn btn-sm btn-danger"
                    message={`确定永久删除公开内容「${c.title}」？此操作不可恢复。`}
                  >
                    删除
                  </ConfirmButton>
                </form>
              </div>

              {isEditing && <InlineEditPanel item={c} onCancel={() => setEditingId(null)} />}
            </article>
          );
        })}
        {!items.length && (
          <div className="py-10 text-center text-sm text-[#64748B]">还没有公开发布内容。</div>
        )}
      </div>
    </>
  );
}
