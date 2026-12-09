import Link from "next/link";
import { queryExperiments } from "@/lib/orderQuery";
import { quickReceive } from "@/actions/experiments";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/dates";
import CopyTextButton from "@/components/CopyTextButton";

export default async function ExperimentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireUser();
  const q = (await searchParams).q?.trim();
  const list = await queryExperiments(q);
  const passCount = list.filter((e) => e.conclusion === "通过").length;
  const openCount = list.filter((e) => e.conclusion === "进行中").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">实验记录</h1>
          <p className="sub mt-0.5 tabular-nums">
            共 {list.length} 条记录（通过 {passCount} · 进行中 {openCount}），支持按客户、面料、胶条型号与款号快速检索历史工艺与测试档案。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/export/experiments?format=pdf${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className="btn btn-sm"
          >
            导出 PDF
          </a>
          <a
            href={`/api/export/experiments?format=docx${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className="btn btn-sm"
          >
            导出 Word
          </a>
          <Link href="/experiments/new" className="btn btn-sm btn-primary">
            + 新建实验
          </Link>
        </div>
      </div>

      {/* 紧凑单行筛选栏 */}
      <form className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          <input
            name="q"
            defaultValue={q}
            className="input h-8 min-w-[240px] max-w-md flex-1 py-1 text-xs"
            placeholder="搜实验号 / 客户 / 面料 / 胶条型号 / 客户款号..."
          />
          <button className="btn btn-sm h-8">搜索</button>
          {q && (
            <Link href="/experiments" className="btn btn-sm h-8">
              重置
            </Link>
          )}
        </div>
        <span className="font-mono text-xs text-[#64748B] tabular-nums">共 {list.length} 项</span>
      </form>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[70vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">实验编号</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">客户 / 款号</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">来样面料</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">测试胶条与规格</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">压烫工艺条件</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">执行方</th>
                <th className="bg-[#F8FAFC] text-right whitespace-nowrap">测试通过</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">总结论</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">确认方案</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">日期</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id} className="group transition-colors hover:bg-[#F8FAFC]">
                  <td className="whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <Link href={`/experiments/${e.id}`} className="link font-mono font-semibold">
                        {e.no}
                      </Link>
                      <CopyTextButton text={e.no} label="复制实验编号" />
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-[#0F172A]">{e.customer.name}</div>
                    {e.styleNo && <div className="sub font-mono">{e.styleNo}</div>}
                  </td>
                  <td className="max-w-[200px] text-xs text-[#334155]">{e.fabric}</td>
                  <td className="whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span className="font-mono font-semibold text-[#0F172A]">{e.modelCode}</span>
                      <CopyTextButton text={e.modelCode} label="复制型号" />
                    </div>
                    <div className="sub font-mono tabular-nums">
                      {e.thickness ?? "—"}×{e.width ?? "—"}mm {e.color ?? ""}
                    </div>
                  </td>
                  <td className="sub max-w-[160px] font-mono tabular-nums">
                    {[e.temperature, e.pressTime, e.pressure].filter(Boolean).join(" / ") || "—"}
                  </td>
                  <td className="max-w-[150px] truncate text-xs text-[#475569]" title={e.executor}>
                    {e.executor}
                  </td>
                  <td className="text-right font-mono whitespace-nowrap text-xs tabular-nums">
                    <span className="font-semibold text-[#0F172A]">
                      {e.tests.filter((t) => t.verdict === "通过").length}
                    </span>
                    <span className="text-[#64748B]">/{e.tests.length} 通过</span>
                  </td>
                  <td className="whitespace-nowrap">
                    <span
                      className={`badge ${
                        e.conclusion === "通过"
                          ? "b-grn"
                          : e.conclusion === "不通过"
                            ? "b-red"
                            : "b-yel"
                      }`}
                    >
                      {e.conclusion}
                    </span>
                  </td>
                  <td className="font-mono text-xs text-[#0369A1]">
                    {e.schemes.map((s) => s.code).join("、") || "—"}
                  </td>
                  <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                    {fmtDate(e.testDate)}
                  </td>
                  <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {e.conclusion === "通过" && (
                        <form action={quickReceive.bind(null, e.id)}>
                          <button className="btn btn-sm btn-primary whitespace-nowrap">一键接单</button>
                        </form>
                      )}
                      <Link href={`/experiments/${e.id}`} className="btn btn-sm">
                        详情
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
              {!list.length && (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-sm text-[#64748B]">
                    没有符合条件的实验记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
