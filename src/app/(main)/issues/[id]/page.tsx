import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtDateFull, fmtDateTime, dayKey } from "@/lib/dates";
import { spec } from "@/lib/orders";
import {
  CAUSES,
  PROBLEM_TYPES,
  RESPONSIBLE,
  SEVERITIES,
  OPEN_ISSUE,
  issueColor,
  severityColor,
  differs,
} from "@/lib/issues";
import { updateIssue, setIssueStatus, addIssueLog } from "@/actions/issues";
import Attachments from "@/components/Attachments";
import CopyTextButton from "@/components/CopyTextButton";
import { parseId } from "@/lib/params";

const FLOW = ["待处理", "处理中", "待验证", "已解决"];

export default async function IssuePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string; msg?: string }>;
}) {
  const user = await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const { err, msg } = await searchParams;
  const i = await db.issue.findUnique({
    where: { id },
    include: { logs: { orderBy: { createdAt: "desc" } } },
  });
  if (!i) notFound();

  const [customer, factory, order, shipment, experiment, scheme, users] = await Promise.all([
    db.customer.findUnique({ where: { id: i.customerId } }),
    i.factoryId ? db.factory.findUnique({ where: { id: i.factoryId } }) : null,
    i.orderId
      ? db.order.findUnique({
          where: { id: i.orderId },
          include: { items: true, purchases: { include: { supplier: true } } },
        })
      : null,
    i.shipmentId ? db.shipment.findUnique({ where: { id: i.shipmentId } }) : null,
    i.experimentId ? db.experiment.findUnique({ where: { id: i.experimentId } }) : null,
    i.schemeId ? db.scheme.findUnique({ where: { id: i.schemeId } }) : null,
    db.user.findMany({ where: { active: true } }),
  ]);

  const similar = await db.issue.findMany({
    where: {
      id: { not: i.id },
      status: "已解决",
      inLibrary: true,
      OR: [...(i.modelCode ? [{ modelCode: i.modelCode }] : []), { problemType: i.problemType }],
    },
    orderBy: { solvedAt: "desc" },
    take: 5,
  });

  const uname = (uid: number | null) => users.find((x) => x.id === uid)?.name ?? "—";
  const item = order?.items.find((x) => x.modelCode === i.modelCode);
  const open = OPEN_ISSUE.includes(i.status);
  const step = FLOW.indexOf(i.status);
  const cmp: [string, string | null | undefined, string, string | null][] = [
    ["压烫温度", experiment?.temperature, "factoryTemperature", i.factoryTemperature],
    ["时间", experiment?.pressTime, "factoryPressTime", i.factoryPressTime],
    ["压力", experiment?.pressure, "factoryPressure", i.factoryPressure],
    ["设备", experiment?.equipment, "factoryEquipment", i.factoryEquipment],
  ];
  const diffs = cmp.filter(([, a, , b]) => differs(a, b)).map(([l]) => l);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="sub">
            <Link href="/issues" className="link">
              生产问题
            </Link>{" "}
            / {i.no}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">{i.title}</h1>
            <CopyTextButton text={i.no} label="复制问题编号" />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className={`badge ${issueColor[i.status]}`}>{i.status}</span>
            <span className={`badge ${severityColor[i.severity]}`}>{i.severity}</span>
            <span className="badge b-gray">{i.problemType}</span>
            <span className="sub font-mono tabular-nums">
              {i.no} · {i.reportedBy ?? ""} {fmtDateTime(i.reportedAt)} 反馈 · 负责人{" "}
              {uname(i.ownerId)}
              {i.dueDate ? ` · 要求 ${fmtDate(i.dueDate)} 前答复` : ""}
            </span>
          </div>
        </div>
        {open && (user.isAdmin || i.ownerId === user.id) && (
          <Link href={`/tasks?source=issue:${i.id}`} className="btn btn-sm">
            创建跟进任务
          </Link>
        )}
      </div>

      {err && <div className="err">⚠ {err}</div>}
      {msg && <div className="warn">✓ {msg}</div>}

      {i.status !== "已关闭" && (
        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex min-w-[420px] gap-1">
            {FLOW.map((s, k) => (
              <div
                key={s}
                className={`flex-1 rounded-lg py-2 text-center text-xs ${
                  k < step
                    ? "bg-[#E0F2FE] font-medium text-[#0369A1]"
                    : k === step
                      ? "bg-[#0F172A] font-semibold text-white"
                      : "bg-[#F8FAFC] text-[#64748B]"
                }`}
              >
                {s}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 当前流程步骤操作条 */}
      <div className="rounded-xl border border-sky-200 bg-[#F0F9FF] p-4 text-[13px] text-[#0F172A]">
        {i.status === "待处理" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>下一步：联系工厂了解现场情况，补充工厂实际条件与现场照片，然后开始分析。</span>
            <form action={setIssueStatus.bind(null, i.id, "处理中")}>
              <button className="btn btn-primary">开始处理</button>
            </form>
          </div>
        )}
        {i.status === "处理中" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>下一步：在下方填写归因与解决方案并保存，随后把方案交给工厂验证。</span>
            <form action={setIssueStatus.bind(null, i.id, "待验证")}>
              <button className="btn btn-primary">方案已给工厂，等验证</button>
            </form>
          </div>
        )}
        {i.status === "待验证" && (
          <div className="space-y-2">
            <div>
              工厂按方案试做中。验证通过：填写“验证结果”并保存，再点击“已解决”。没通过：写明情况退回处理中。
            </div>
            <div className="flex flex-wrap gap-2">
              <form action={setIssueStatus.bind(null, i.id, "已解决")}>
                <button className="btn btn-primary">验证通过，已解决</button>
              </form>
              <form action={setIssueStatus.bind(null, i.id, "处理中")} className="flex gap-2">
                <input name="note" className="input w-72" placeholder="验证没通过的情况" />
                <button className="btn">没通过，继续处理</button>
              </form>
            </div>
          </div>
        )}
        {i.status === "已解决" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              已于 {fmtDateTime(i.solvedAt)} 解决。
              {i.inLibrary ? "已收入问题库，后续同类问题可直接检索参考。" : "尚未收入问题库。"}
            </span>
            <form action={setIssueStatus.bind(null, i.id, "处理中")}>
              <button className="btn">问题又出现了，重新打开</button>
            </form>
          </div>
        )}
        {i.status === "已关闭" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>已关闭（无需继续处理）。</span>
            <form action={setIssueStatus.bind(null, i.id, "处理中")}>
              <button className="btn">重新打开</button>
            </form>
          </div>
        )}
        {open && (
          <form
            action={setIssueStatus.bind(null, i.id, "已关闭")}
            className="mt-2.5 flex flex-wrap gap-2 border-t border-sky-200 pt-2.5"
          >
            <input
              name="note"
              className="input max-w-md"
              placeholder="关闭原因，如：工厂误报 / 客户不再追究"
            />
            <button className="btn">关闭问题</button>
          </form>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h3 className="card-title">问题描述</h3>
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-[#0F172A]">
            {i.description}
          </p>
          {i.qtyAffected && (
            <p className="sub mt-2 font-mono tabular-nums">影响数量：{i.qtyAffected}</p>
          )}
        </div>
        <div className="card">
          <h3 className="card-title">全链路追溯</h3>
          <dl className="grid grid-cols-[72px_1fr] gap-y-1.5 text-[13px]">
            <dt className="sub">客户</dt>
            <dd>
              {customer ? (
                <Link href={`/customers/${customer.id}`} className="link">
                  {customer.name}
                </Link>
              ) : (
                "—"
              )}
            </dd>
            <dt className="sub">工厂</dt>
            <dd className="text-[#334155]">
              {factory ? `${factory.name} ${factory.contact ?? ""} ${factory.phone ?? ""}` : "—"}
            </dd>
            <dt className="sub">订单</dt>
            <dd>
              {order ? (
                <Link href={`/orders/${order.id}`} className="link font-mono">
                  {order.no}
                </Link>
              ) : (
                "—"
              )}
            </dd>
            <dt className="sub">批次</dt>
            <dd className="font-mono text-xs text-[#334155]">
              {shipment
                ? `第 ${shipment.batchNo} 批 · ${fmtDate(shipment.shipDate)} · ${shipment.carrier ?? ""} ${shipment.trackingNo ?? ""}`
                : "—"}
            </dd>
            <dt className="sub">型号</dt>
            <dd className="font-mono text-[#0F172A]">
              {i.modelCode ?? "—"}
              {item ? ` · ${spec(item)} ${item.color ?? ""}` : ""}
            </dd>
            <dt className="sub">供应商</dt>
            <dd className="text-[#334155]">
              {order?.purchases
                .filter((p) => p.status !== "已作废")
                .map((p) => p.supplier.name)
                .join("、") || "—"}
            </dd>
            <dt className="sub">面料</dt>
            <dd className="text-[#334155]">{i.fabric ?? "—"}</dd>
            <dt className="sub">方案</dt>
            <dd className="font-mono text-xs text-[#334155]">
              {scheme ? `${scheme.code} · ${scheme.params ?? ""}` : "—"}
            </dd>
            <dt className="sub">实验</dt>
            <dd>
              {experiment ? (
                <Link href={`/experiments/${experiment.id}`} className="link font-mono">
                  {experiment.no}（{experiment.conclusion}）
                </Link>
              ) : (
                "—"
              )}
            </dd>
          </dl>
        </div>
      </div>

      <form action={updateIssue.bind(null, i.id)} className="space-y-4">
        <div className="card overflow-x-auto">
          <h3 className="card-title">
            实验条件 vs 工厂实际条件
            {diffs.length > 0 && (
              <span className="ml-2 text-[13px] font-normal text-[#EF4444]">
                不一致：{diffs.join("、")}
              </span>
            )}
          </h3>
          {!experiment && (
            <div className="warn mb-2">
              没有关联实验，无法自动对比。可在订单中选用绑定方案的型号，或登记时关联实验。
            </div>
          )}
          <table className="tbl">
            <thead>
              <tr>
                <th>项目</th>
                <th>实验时{experiment ? `（${experiment.no}）` : ""}</th>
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
                        differs(lab, fac) ? "border-[#EF4444] font-semibold text-[#EF4444]" : ""
                      }`}
                      defaultValue={fac ?? ""}
                    />
                  </td>
                </tr>
              ))}
              <tr>
                <td className="font-medium text-[#0F172A]">面料批次 / 其他</td>
                <td className="text-xs text-[#475569]">
                  {experiment ? `来样：${experiment.fabric}` : "—"}
                </td>
                <td>
                  <input
                    name="factoryFabricNote"
                    className="input"
                    defaultValue={i.factoryFabricNote ?? ""}
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="card grid gap-3 md:grid-cols-4">
          <h3 className="card-title md:col-span-4">原因分析与解决处置</h3>
          <div>
            <label className="label">原因分类</label>
            <select name="causeCategory" className="input" defaultValue={i.causeCategory ?? ""}>
              <option value="">—</option>
              {CAUSES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">责任方</label>
            <select name="responsible" className="input" defaultValue={i.responsible ?? ""}>
              <option value="">—</option>
              {RESPONSIBLE.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">负责人</label>
            <select name="ownerId" className="input" defaultValue={i.ownerId ?? ""}>
              {users.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">要求答复日期</label>
            <input
              name="dueDate"
              type="date"
              className="input font-mono tabular-nums"
              defaultValue={i.dueDate ? dayKey(i.dueDate) : ""}
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">原因</label>
            <textarea
              name="cause"
              rows={3}
              className="input"
              defaultValue={i.cause ?? ""}
              placeholder="如：工厂压烫温度 145℃，比实验时低 15℃，胶没有完全熔透"
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">解决方案</label>
            <textarea
              name="solution"
              rows={3}
              className="input"
              defaultValue={i.solution ?? ""}
              placeholder="如：温度调到 160℃、压力 4kg；已压好的返工重压"
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">工厂验证结果</label>
            <textarea
              name="verifyResult"
              rows={2}
              className="input"
              defaultValue={i.verifyResult ?? ""}
              placeholder="如：11/12 工厂按新参数试压 20 件，水洗 5 次无开胶"
            />
          </div>
          <div className="md:col-span-2">
            <label className="label">损失 / 费用说明</label>
            <textarea
              name="costNote"
              rows={2}
              className="input"
              defaultValue={i.costNote ?? ""}
              placeholder="如：返工 300 件，补货 2 卷，费用由工厂承担"
            />
          </div>
          <div>
            <label className="label">问题类型</label>
            <select name="problemType" className="input" defaultValue={i.problemType}>
              {PROBLEM_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">严重程度</label>
            <select name="severity" className="input" defaultValue={i.severity}>
              {SEVERITIES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="label">影响数量</label>
            <input name="qtyAffected" className="input" defaultValue={i.qtyAffected ?? ""} />
          </div>
          <input type="hidden" name="title" value={i.title} />
          <input type="hidden" name="description" value={i.description} />
          <label className="flex items-center gap-1.5 text-[13px] text-[#334155] md:col-span-3">
            <input type="checkbox" name="inLibrary" value="1" defaultChecked={i.inLibrary} />
            解决后收入问题库（以后同类问题可以查到）
          </label>
          <div className="text-right">
            <button className="btn btn-primary">保存</button>
          </div>
        </div>
      </form>

      <Attachments
        ownerType="issue"
        ownerId={i.id}
        back={`/issues/${i.id}`}
        title="现场照片 / 视频 / 资料"
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="card-title">处理记录</h3>
          <form action={addIssueLog.bind(null, i.id)} className="mb-3 flex gap-2">
            <input
              name="content"
              className="input"
              placeholder="如：已电话联系张师傅，明天去工厂查看"
            />
            <button className="btn btn-primary">添加</button>
          </form>
          <ul className="space-y-1.5 text-[13px]">
            {i.logs.map((l) => (
              <li key={l.id} className="text-[#334155]">
                <span className="sub mr-2 font-mono tabular-nums">{fmtDateTime(l.createdAt)}</span>
                <span className="font-medium text-[#0F172A]">{uname(l.userId)}</span>：{l.content}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <div className="card">
            <h3 className="card-title">后续动作</h3>
            <div className="flex flex-wrap gap-2">
              {order && (
                <Link href={`/orders/new?parent=${order.id}&kind=补货`} className="btn btn-sm">
                  + 补货单
                </Link>
              )}
              {order && (
                <Link href={`/orders/new?parent=${order.id}&kind=退换货`} className="btn btn-sm">
                  + 退换货单
                </Link>
              )}
              <Link
                href={
                  i.orderId
                    ? `/experiments/new?order=${i.orderId}`
                    : `/experiments/new?customer=${i.customerId}`
                }
                className="btn btn-sm"
              >
                + 新建复测实验
              </Link>
            </div>
            <p className="sub mt-2">
              需要补货、退换货或重做实验时可直接在此建单，系统会自动关联原订单或客户。
            </p>
          </div>

          <div className="card">
            <h3 className="card-title">问题库里的类似问题</h3>
            {similar.length ? (
              <ul className="space-y-2 text-[13px]">
                {similar.map((x) => (
                  <li key={x.id} className="border-b border-slate-100 pb-2 last:border-b-0 last:pb-0">
                    <Link href={`/issues/${x.id}`} className="link font-medium">
                      {x.title}
                    </Link>{" "}
                    <span className="sub font-mono tabular-nums">
                      · {x.problemType} · {x.modelCode ?? ""} · {fmtDateFull(x.solvedAt)}
                    </span>
                    <div className="text-xs text-[#475569]">方案：{x.solution}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="sub">还没有同型号或同类型的已解决问题。</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
