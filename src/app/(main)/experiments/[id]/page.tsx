import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDateFull } from "@/lib/dates";
import Attachments from "@/components/Attachments";
import { issueColor } from "@/lib/issues";
import { saveResults, addTestToExperiment, removeTest, createScheme, toggleScheme } from "@/actions/experiments";

export default async function ExperimentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; msg?: string }> }) {
  const { err, msg } = await searchParams;
  await requireUser();
  const id = Number((await params).id);
  const e = await db.experiment.findUnique({ where: { id }, include: { customer: true, schemes: true, tests: { include: { testItem: true }, orderBy: { id: "asc" } } } });
  if (!e) notFound();
  const issues = await db.issue.findMany({ where: { experimentId: e.id }, orderBy: { reportedAt: "desc" } });
  const items = await db.testItem.findMany({ where: { active: true, id: { notIn: e.tests.map((t) => t.testItemId) } }, orderBy: { sort: "asc" } });
  const cmp: [string, string | null, string, string | null][] = [
    ["压烫温度", e.temperature, "factoryTemperature", e.factoryTemperature],
    ["时间", e.pressTime, "factoryPressTime", e.factoryPressTime],
    ["压力", e.pressure, "factoryPressure", e.factoryPressure],
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="sub"><Link href="/experiments" className="link">实验记录</Link> / {e.no}</div>
          <h1 className="text-xl font-semibold">{e.no} · <Link href={`/customers/${e.customerId}`} className="link">{e.customer.name}</Link></h1>
          <div className="sub">执行方：{e.executor} · 实验人：{e.tester ?? "—"} · {fmtDateFull(e.testDate)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/api/export/experiment/${e.id}?format=pdf`} className="btn">导出 PDF</a>
          <a href={`/api/export/experiment/${e.id}?format=docx`} className="btn">导出 Word</a>
          {e.schemes.map((s) => (
            <span key={s.id} className={`badge ${s.active ? "b-grn" : "b-gray"}`}>方案 {s.code}{s.active ? "" : "（已停用）"}
              <form action={toggleScheme.bind(null, s.id)} className="ml-1 inline"><button className="underline">{s.active ? "停用" : "启用"}</button></form>
            </span>
          ))}
          {e.conclusion === "通过" && !e.schemes.length && <form action={createScheme.bind(null, e.id)}><button className="btn btn-primary">形成确认方案</button></form>}
        </div>
      </div>

      {err && <div className="err">⚠ {err}</div>}
      {msg && <div className="warn">✓ {msg}</div>}
      <form action={saveResults.bind(null, e.id)} className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card text-[13px]">
            <h3 className="card-title">来料信息</h3>
            <dl className="grid grid-cols-[80px_1fr] gap-y-1.5">
              <dt className="sub">面料</dt><dd>{e.fabric}</dd>
              <dt className="sub">客户款号</dt><dd>{e.styleNo ?? "—"}</dd>
              <dt className="sub">客户要求</dt><dd>{e.requirement ?? "—"}</dd>
              <dt className="sub">胶条</dt><dd><b>{e.modelCode}</b> · {e.thickness}×{e.width}mm · {e.color}</dd>
              <dt className="sub">照片/报告</dt><dd><a href="#attachments" className="link">见下方附件</a></dd>
            </dl>
          </div>
          <div className="card">
            <h3 className="card-title">工艺参数</h3>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">压烫温度</label><input name="temperature" className="input" defaultValue={e.temperature ?? ""} /></div>
              <div><label className="label">时间</label><input name="pressTime" className="input" defaultValue={e.pressTime ?? ""} /></div>
              <div><label className="label">压力</label><input name="pressure" className="input" defaultValue={e.pressure ?? ""} /></div>
              <div><label className="label">设备</label><input name="equipment" className="input" defaultValue={e.equipment ?? ""} /></div>
            </div>
          </div>
        </div>

        <div className="card overflow-x-auto">
          <h3 className="card-title">测试结果</h3>
          <table className="tbl">
            <thead><tr><th>测试项目</th><th>参考标准</th><th>客户要求</th><th>结果</th><th>判定</th><th></th></tr></thead>
            <tbody>
              {e.tests.map((t) => (
                <tr key={t.id}>
                  <td>{t.testItem.name}<div className="sub">{t.testItem.category}</div></td>
                  <td className="sub">{t.testItem.standard}</td>
                  <td><input name={`req_${t.id}`} className="input" defaultValue={t.requirement ?? ""} /></td>
                  <td><input name={`res_${t.id}`} className="input" defaultValue={t.result ?? ""} placeholder={t.testItem.unit ?? ""} /></td>
                  <td><select name={`ver_${t.id}`} className="input" defaultValue={t.verdict}>{["未测", "通过", "不通过", "待客户判断"].map((v) => <option key={v}>{v}</option>)}</select></td>
                  <td><button formAction={removeTest.bind(null, t.id)} className="text-xs text-red-500">移除</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card overflow-x-auto">
          <h3 className="card-title">工厂实际条件对比（工厂出问题时填写，不一致的标红）</h3>
          <table className="tbl">
            <thead><tr><th>项目</th><th>实验时</th><th>工厂实际</th></tr></thead>
            <tbody>
              {cmp.map(([label, lab, field, fac]) => (
                <tr key={field}><td>{label}</td><td>{lab ?? "—"}</td>
                  <td><input name={field} className={`input ${fac && lab && fac.replace(/\s/g, "") !== lab.replace(/\s/g, "") ? "border-red-400 font-semibold text-red-600" : ""}`} defaultValue={fac ?? ""} /></td></tr>
              ))}
              <tr><td>面料批次 / 其他</td><td>来样</td><td><input name="factoryFabricNote" className={`input ${e.factoryFabricNote ? "border-red-400 text-red-600" : ""}`} defaultValue={e.factoryFabricNote ?? ""} placeholder="如：大货第 2 缸，手感偏硬" /></td></tr>
            </tbody>
          </table>
        </div>

        <div className="card flex flex-wrap items-end gap-3">
          <div><label className="label">结论</label><select name="conclusion" className="input w-36" defaultValue={e.conclusion}>{["进行中", "通过", "不通过"].map((v) => <option key={v}>{v}</option>)}</select></div>
          <div className="flex-1"><label className="label">备注</label><input name="note" className="input" defaultValue={e.note ?? ""} /></div>
          <button className="btn btn-primary">保存</button>
        </div>
      </form>

      {items.length > 0 && (
        <form action={addTestToExperiment.bind(null, e.id)} className="card flex gap-2">
          <select name="testItemId" className="input">{items.map((i) => <option key={i.id} value={i.id}>{i.category} · {i.name}</option>)}</select>
          <button className="btn">添加测试项</button>
        </form>
      )}
      <Attachments ownerType="experiment" ownerId={e.id} back={`/experiments/${e.id}`} title="照片 / 测试报告" defaultKind="测试报告" />

      <div className="card">
        <h3 className="card-title">用这个实验方案后出过的生产问题（{issues.length}）</h3>
        {issues.length ? (
          <ul className="space-y-1 text-[13px]">{issues.map((x) => <li key={x.id}><a href={`/issues/${x.id}`} className="link">{x.no} {x.title}</a> <span className={`badge ${issueColor[x.status]}`}>{x.status}</span></li>)}</ul>
        ) : <div className="sub">没有。</div>}
      </div>
    </div>
  );
}
