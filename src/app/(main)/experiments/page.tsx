import Link from "next/link";
import { queryExperiments } from "@/lib/orderQuery";
import { quickReceive } from "@/actions/experiments";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/dates";

export default async function ExperimentsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const q = (await searchParams).q?.trim();
  const list = await queryExperiments(q);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-semibold">实验记录</h1><p className="sub">按客户、面料、型号、款号都能查到以前的实验。</p></div>
        <div className="flex gap-2">
          <form className="flex gap-2"><input name="q" defaultValue={q} className="input w-56" placeholder="客户 / 面料 / 型号 / 款号" /><button className="btn">搜索</button></form>
          <a href={`/api/export/experiments?format=pdf${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="btn">导出 PDF</a>
          <a href={`/api/export/experiments?format=docx${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="btn">导出 Word</a>
          <Link href="/experiments/new" className="btn btn-primary">+ 新建实验</Link>
        </div>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>编号</th><th>客户</th><th>面料</th><th>胶条</th><th>工艺</th><th>执行方</th><th>测试项</th><th>结论</th><th>方案</th><th>日期</th><th></th></tr></thead>
          <tbody>
            {list.map((e) => (
              <tr key={e.id}>
                <td><Link href={`/experiments/${e.id}`} className="link">{e.no}</Link></td>
                <td>{e.customer.name}{e.styleNo && <div className="sub">{e.styleNo}</div>}</td>
                <td>{e.fabric}</td>
                <td>{e.modelCode} <span className="sub">{e.thickness}×{e.width}mm {e.color}</span></td>
                <td className="sub">{[e.temperature, e.pressTime, e.pressure].filter(Boolean).join(" / ")}</td>
                <td>{e.executor}</td>
                <td>{e.tests.filter((t) => t.verdict === "通过").length}/{e.tests.length} 通过</td>
                <td><span className={`badge ${e.conclusion === "通过" ? "b-grn" : e.conclusion === "不通过" ? "b-red" : "b-yel"}`}>{e.conclusion}</span></td>
                <td>{e.schemes.map((s) => s.code).join("、") || "—"}</td>
                <td>{fmtDate(e.testDate)}</td>
                <td>{e.conclusion === "通过" && <form action={quickReceive.bind(null, e.id)}><button className="btn btn-sm whitespace-nowrap">一键接单</button></form>}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={11} className="py-6 text-center text-gray-400">没有记录</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
