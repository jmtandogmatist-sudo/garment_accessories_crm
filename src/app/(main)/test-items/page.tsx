import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addTestItem, toggleTestItem } from "@/actions/master";

export default async function TestItemsPage() {
  await requireUser();
  const items = await db.testItem.findMany({ orderBy: [{ sort: "asc" }, { id: "asc" }] });
  const cats = [...new Set(items.map((i) => i.category))];
  const activeCount = items.filter((i) => i.active).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">测试项目库</h1>
          <p className="sub mt-0.5 tabular-nums">
            行业常用测试项目与国际标准初始清单（启用 {activeCount} 项 / 共 {items.length} 项）。具体判定标准按客户要求在实验中填写。
          </p>
        </div>
      </div>

      <form action={addTestItem} className="card grid gap-2.5 md:grid-cols-5 md:items-end">
        <div>
          <label className="label">分类</label>
          <input name="category" className="input h-8 py-1 text-xs" placeholder="如：物理 / 耐久" list="cats" />
          <datalist id="cats">
            {cats.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label">测试项目名称 *</label>
          <input name="name" className="input h-8 py-1 text-xs" placeholder="测试项目 *" required />
        </div>
        <div>
          <label className="label">参考标准</label>
          <input name="standard" className="input h-8 py-1 font-mono text-xs" placeholder="如：ISO 105-B02" />
        </div>
        <div>
          <label className="label">单位 / 结果形式</label>
          <input name="unit" className="input h-8 py-1 text-xs" placeholder="如：mmH₂O / N / 等级" />
        </div>
        <div>
          <button className="btn btn-primary h-8 w-full">添加项目</button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[68vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">类别</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">测试项目</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">常用标准</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">单位 / 结果形式</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {cats.flatMap((c) =>
                items
                  .filter((i) => i.category === c)
                  .map((i, idx) => (
                    <tr
                      key={i.id}
                      className={`group transition-colors hover:bg-[#F8FAFC] ${
                        i.active ? "" : "bg-slate-50/60 text-slate-400"
                      }`}
                    >
                      <td className="whitespace-nowrap">
                        {idx === 0 ? <span className="badge b-blue">{c}</span> : ""}
                      </td>
                      <td className="font-medium text-[#0F172A]">{i.name}</td>
                      <td className="font-mono text-xs text-[#475569]">{i.standard || "—"}</td>
                      <td className="text-xs text-[#475569]">{i.unit || "—"}</td>
                      <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                        <form action={toggleTestItem.bind(null, i.id)}>
                          <button
                            className={`text-xs font-medium hover:underline ${
                              i.active ? "text-[#0284C7]" : "text-slate-500"
                            }`}
                          >
                            {i.active ? "停用" : "启用"}
                          </button>
                        </form>
                      </td>
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
