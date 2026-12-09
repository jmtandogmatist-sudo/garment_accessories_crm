import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDateFull } from "@/lib/dates";
import Attachments from "@/components/Attachments";
import CopyTextButton from "@/components/CopyTextButton";
import { ExperimentOrdersCard } from "@/components/OrderExperiments";
import { issueColor } from "@/lib/issues";
import { ExportProvider, ExportCheck, ExportButtons } from "@/components/ExportPicker";
import { EXPERIMENT_SECTIONS } from "@/lib/export/sections";
import { parseId } from "@/lib/params";
import { processFields, readProcess } from "@/lib/validationProcess";
import {
  saveValidationProcess,
  quickReceive,
  saveResults,
  addTestToExperiment,
  removeTest,
  createScheme,
  toggleScheme,
} from "@/actions/experiments";

export default async function ExperimentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string; msg?: string }>;
}) {
  const { err, msg } = await searchParams;
  await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const e = await db.experiment.findUnique({
    where: { id },
    include: {
      customer: true,
      schemes: { orderBy: [{ version: "desc" }, { id: "desc" }] },
      tests: { include: { testItem: true }, orderBy: { id: "asc" } },
    },
  });
  if (!e) notFound();
  const issues = await db.issue.findMany({ where: { experimentId: e.id }, orderBy: { reportedAt: "desc" } });
  const items = await db.testItem.findMany({
    where: { active: true, id: { notIn: e.tests.map((t) => t.testItemId) } },
    orderBy: { sort: "asc" },
  });
  const cmp: [string, string | null, string, string | null][] = [
    ["压烫温度", e.temperature, "factoryTemperature", e.factoryTemperature],
    ["时间", e.pressTime, "factoryPressTime", e.factoryPressTime],
    ["压力", e.pressure, "factoryPressure", e.factoryPressure],
  ];
  const tally = (k: string) => e.tests.filter((t) => t.verdict === k).length;
  const allPass = e.tests.length > 0 && tally("通过") === e.tests.length;
  const anyFail = tally("不通过") > 0;

  return (
    <ExportProvider storageKey="experiment" sections={EXPERIMENT_SECTIONS}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="sub">
              <Link href="/experiments" className="link">
                实验记录
              </Link>{" "}
              / {e.no}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <h1 className="font-mono text-xl font-semibold tracking-tight text-[#0F172A]">
                {e.no}
              </h1>
              <CopyTextButton text={e.no} label="复制实验编号" />
              <span className="text-xl font-semibold text-[#0F172A]">
                ·{" "}
                <Link href={`/customers/${e.customerId}`} className="link">
                  {e.customer.name}
                </Link>
              </span>
            </div>
            <div className="sub mt-0.5 font-mono tabular-nums">
              执行方：{e.executor} · 实验人：{e.tester ?? "—"} · {fmtDateFull(e.testDate)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExportButtons base={`/api/export/experiment/${e.id}`} />
            {e.schemes.map((s) => (
              <span key={s.id} className={`badge ${s.active ? "b-grn" : "b-gray"}`}>
                方案 {s.code}
                {s.active ? "" : "（已停用）"}
                <span className="ml-1">
                  第 {s.version} 版 · {s.processSnapshot ? "含工艺验证" : "基础选型"}
                </span>
                {s.id === e.schemes[0]?.id && (
                  <form action={toggleScheme.bind(null, s.id)} className="ml-1 inline">
                    <button className="underline">{s.active ? "停用" : "启用"}</button>
                  </form>
                )}
              </span>
            ))}
            {e.conclusion === "通过" && !e.schemes.length && (
              <form action={createScheme.bind(null, e.id, false)}>
                <button className="btn">形成确认方案</button>
              </form>
            )}
            {e.conclusion === "通过" && e.process && e.schemes.length > 0 && (
              <form action={createScheme.bind(null, e.id, true)}>
                <button className="btn">发布新版工艺方案</button>
              </form>
            )}
            {e.conclusion === "通过" && (
              <form action={quickReceive.bind(null, e.id)}>
                <button className="btn btn-primary">一键接单</button>
              </form>
            )}
          </div>
        </div>

        {err && <div className="err">⚠ {err}</div>}
        {msg && <div className="warn">✓ {msg}</div>}

        <section className="card">
          <h2 className="card-title">工艺验证记录</h2>
          <form action={saveValidationProcess.bind(null, e.id)} className="grid gap-3 md:grid-cols-2">
            {Object.entries(processFields).map(([k, label]) => (
              <label key={k} className="block">
                <span className="label">{label}</span>
                <textarea
                  className="input"
                  rows={2}
                  name={k}
                  maxLength={3000}
                  defaultValue={readProcess(e.process)[k as keyof typeof processFields]}
                />
              </label>
            ))}
            <div className="md:col-span-2">
              <button className="btn">保存工艺验证记录</button>
            </div>
          </form>

          {e.schemes
            .filter((sc) => sc.processSnapshot)
            .map((sc) => {
              const snap = sc.processSnapshot as unknown as {
                process: ReturnType<typeof readProcess>;
                tester: string | null;
                testDate: string;
                tests: { name: string; result: string; verdict: string }[];
              };
              return (
                <details key={sc.id} className="mt-4 border-t border-[#E2E8F0] pt-3">
                  <summary className="cursor-pointer font-mono text-sm font-medium text-[#0F172A]">
                    {sc.code} · 第 {sc.version} 版验证档案
                  </summary>
                  <dl className="mt-2 grid gap-2 text-sm md:grid-cols-2">
                    {Object.entries(processFields).map(([k, label]) => (
                      <div key={k}>
                        <dt className="sub">{label}</dt>
                        <dd className="whitespace-pre-wrap text-[#334155]">
                          {snap.process[k as keyof typeof processFields]}
                        </dd>
                      </div>
                    ))}
                    <div>
                      <dt className="sub">测试结果</dt>
                      <dd className="text-[#334155]">
                        {snap.tests.map((t) => `${t.name} · ${t.result} · ${t.verdict}`).join("；")}
                      </dd>
                    </div>
                  </dl>
                </details>
              );
            })}
        </section>

        <form action={saveResults.bind(null, e.id)} className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card relative text-[13px]">
              <ExportCheck k="info" />
              <h3 className="card-title">来料信息</h3>
              <dl className="grid grid-cols-[80px_1fr] gap-y-1.5">
                <dt className="sub">面料</dt>
                <dd className="text-[#0F172A]">{e.fabric}</dd>
                <dt className="sub">客户款号</dt>
                <dd className="font-mono text-[#334155]">{e.styleNo ?? "—"}</dd>
                <dt className="sub">客户要求</dt>
                <dd className="text-[#334155]">{e.requirement ?? "—"}</dd>
                <dt className="sub">胶条</dt>
                <dd className="font-mono tabular-nums">
                  <b className="text-[#0F172A]">{e.modelCode}</b> · {e.thickness}×{e.width}mm · {e.color}
                </dd>
                <dt className="sub">照片/报告</dt>
                <dd>
                  <a href="#attachments" className="link">
                    见下方附件
                  </a>
                </dd>
              </dl>
            </div>

            <div className="card relative">
              <ExportCheck k="process" />
              <h3 className="card-title">工艺参数</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="label">压烫温度</label>
                  <input name="temperature" className="input font-mono" defaultValue={e.temperature ?? ""} />
                </div>
                <div>
                  <label className="label">时间</label>
                  <input name="pressTime" className="input font-mono" defaultValue={e.pressTime ?? ""} />
                </div>
                <div>
                  <label className="label">压力</label>
                  <input name="pressure" className="input font-mono" defaultValue={e.pressure ?? ""} />
                </div>
                <div>
                  <label className="label">设备</label>
                  <input name="equipment" className="input" defaultValue={e.equipment ?? ""} />
                </div>
              </div>
            </div>
          </div>

          <div className="card relative overflow-x-auto 2xl:overflow-visible">
            <ExportCheck k="tests" />
            <h3 className="card-title">
              测试结果{" "}
              <span className="text-[13px] font-normal text-[#64748B]">
                （每个测试项各自判定；整个实验结论请在下方“实验总结论”设定）
              </span>
            </h3>
            <table className="tbl">
              <thead>
                <tr>
                  <th>测试项目</th>
                  <th>参考标准</th>
                  <th>客户要求</th>
                  <th>结果</th>
                  <th>判定</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {e.tests.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8FAFC]">
                    <td>
                      <div className="font-medium text-[#0F172A]">{t.testItem.name}</div>
                      <div className="sub">{t.testItem.category}</div>
                    </td>
                    <td className="sub font-mono">{t.testItem.standard}</td>
                    <td>
                      <input name={`req_${t.id}`} className="input h-8 py-1 text-xs" defaultValue={t.requirement ?? ""} />
                    </td>
                    <td>
                      <input
                        name={`res_${t.id}`}
                        className="input h-8 py-1 font-mono text-xs"
                        defaultValue={t.result ?? ""}
                        placeholder={t.testItem.unit ?? ""}
                      />
                    </td>
                    <td>
                      <select name={`ver_${t.id}`} className="input h-8 py-1 text-xs" defaultValue={t.verdict}>
                        {["未测", "通过", "不通过", "待客户判断"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </td>
                    <td className="text-right">
                      <button
                        formAction={removeTest.bind(null, t.id)}
                        className="text-xs font-medium text-[#EF4444] hover:underline"
                      >
                        移除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card relative border-sky-200 bg-[#F0F9FF]/45">
            <ExportCheck k="conclusion" />
            <h3 className="card-title">
              实验总结论{" "}
              <span className="text-[13px] font-normal text-[#64748B]">
                （决定能否形成确认方案与一键接单）
              </span>
            </h3>
            <div className="mb-2.5 text-[13px] tabular-nums">
              测试项 {e.tests.length} 项：
              <span className="font-medium text-[#059669]">通过 {tally("通过")}</span> ·{" "}
              <span className="font-medium text-[#EF4444]">不通过 {tally("不通过")}</span> · 待客户判断{" "}
              {tally("待客户判断")} · 未测 {tally("未测")}
              {allPass && e.conclusion !== "通过" && (
                <span className="ml-2 font-medium text-[#0284C7]">
                  → 测试项都通过了，可以把总结论定为“通过”
                </span>
              )}
              {anyFail && e.conclusion === "通过" && (
                <span className="ml-2 font-medium text-amber-700">
                  ⚠ 有测试项不通过，但总结论是“通过”，请确认（例如客户同意让步接收，可在备注里写明）
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="label">总结论</label>
                <select name="conclusion" className="input w-36" defaultValue={e.conclusion}>
                  {["进行中", "通过", "不通过"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="label">备注</label>
                <input
                  name="note"
                  className="input"
                  defaultValue={e.note ?? ""}
                  placeholder="如：客户确认可以接受轻微透胶印"
                />
              </div>
              <button className="btn btn-primary">保存本页修改</button>
            </div>
            <p className="sub mt-2">“保存本页修改”会同步保存工艺参数、测试结果与下方工厂条件对比。</p>
          </div>

          <div className="card relative overflow-x-auto 2xl:overflow-visible">
            <ExportCheck k="factory" />
            <h3 className="card-title">工厂实际条件对比（工厂出问题时填写，不一致标红）</h3>
            <table className="tbl">
              <thead>
                <tr>
                  <th>项目</th>
                  <th>实验时</th>
                  <th>工厂实际</th>
                </tr>
              </thead>
              <tbody>
                {cmp.map(([label, lab, field, fac]) => (
                  <tr key={field}>
                    <td className="font-medium text-[#0F172A]">{label}</td>
                    <td className="font-mono text-xs text-[#475569]">{lab ?? "—"}</td>
                    <td>
                      <input
                        name={field}
                        className={`input font-mono ${
                          fac && lab && fac.replace(/\s/g, "") !== lab.replace(/\s/g, "")
                            ? "border-[#EF4444] font-semibold text-[#EF4444]"
                            : ""
                        }`}
                        defaultValue={fac ?? ""}
                      />
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="font-medium text-[#0F172A]">面料批次 / 其他</td>
                  <td className="text-xs text-[#475569]">来样</td>
                  <td>
                    <input
                      name="factoryFabricNote"
                      className={`input ${e.factoryFabricNote ? "border-[#EF4444] text-[#EF4444]" : ""}`}
                      defaultValue={e.factoryFabricNote ?? ""}
                      placeholder="如：大货第 2 缸，手感偏硬"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <button className="btn btn-primary">保存本页修改</button>
          </div>
        </form>

        {items.length > 0 && (
          <form action={addTestToExperiment.bind(null, e.id)} className="card flex flex-wrap gap-2">
            <select name="testItemId" className="input min-w-[240px] flex-1">
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.category} · {i.name}
                </option>
              ))}
            </select>
            <button className="btn">添加测试项</button>
          </form>
        )}

        <div className="relative">
          <ExportCheck k="orders" />
          <ExperimentOrdersCard experimentId={e.id} customerId={e.customerId} />
        </div>

        <div className="relative">
          <ExportCheck k="attachments" />
          <Attachments
            ownerType="experiment"
            ownerId={e.id}
            back={`/experiments/${e.id}`}
            title="照片 / 测试报告"
            defaultKind="测试报告"
          />
        </div>

        <div className="card relative">
          <ExportCheck k="issues" />
          <h3 className="card-title tabular-nums">
            用这个实验方案后出过的生产问题（{issues.length}）
          </h3>
          {issues.length ? (
            <ul className="space-y-1.5 text-[13px]">
              {issues.map((x) => (
                <li key={x.id}>
                  <a href={`/issues/${x.id}`} className="link font-mono">
                    {x.no}
                  </a>{" "}
                  <a href={`/issues/${x.id}`} className="link">
                    {x.title}
                  </a>{" "}
                  <span className={`badge ${issueColor[x.status]}`}>{x.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="sub">没有关联生产问题。</div>
          )}
        </div>
      </div>
    </ExportProvider>
  );
}
