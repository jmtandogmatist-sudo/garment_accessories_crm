import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addTestItem, toggleTestItem } from "@/actions/master";

export default async function TestItemsPage() {
  await requireUser();
  const items = await db.testItem.findMany({ orderBy: [{ sort: "asc" }, { id: "asc" }] });
  const cats = [...new Set(items.map((i) => i.category))];
  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-semibold">测试项目库</h1><p className="sub">行业常用测试项目和国际标准，作为初始清单。具体判定值按客户 / 品牌要求在每次实验里填写；标准版本以客户指定为准。</p></div>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>类别</th><th>测试项目</th><th>常用标准</th><th>单位 / 结果形式</th><th></th></tr></thead>
          <tbody>
            {cats.flatMap((c) => items.filter((i) => i.category === c).map((i, idx) => (
              <tr key={i.id} className={i.active ? "" : "text-gray-400"}>
                <td>{idx === 0 ? <b>{c}</b> : ""}</td><td>{i.name}</td><td>{i.standard}</td><td>{i.unit}</td>
                <td><form action={toggleTestItem.bind(null, i.id)}><button className="text-xs text-blue-600">{i.active ? "停用" : "启用"}</button></form></td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
      <form action={addTestItem} className="card grid gap-2 md:grid-cols-5">
        <input name="category" className="input" placeholder="类别" list="cats" />
        <datalist id="cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
        <input name="name" className="input" placeholder="测试项目 *" required />
        <input name="standard" className="input" placeholder="标准" />
        <input name="unit" className="input" placeholder="单位" />
        <button className="btn btn-primary">添加项目</button>
      </form>
    </div>
  );
}
