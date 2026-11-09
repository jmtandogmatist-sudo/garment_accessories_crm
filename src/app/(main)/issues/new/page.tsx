import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/dates";
import { localDateTime } from "@/lib/orderInitial";
import { spec, fmtNum } from "@/lib/orders";
import { PROBLEM_TYPES, SEVERITIES } from "@/lib/issues";
import { createIssue } from "@/actions/issues";

export default async function NewIssue({ searchParams }: { searchParams: Promise<{ order?: string; customer?: string; experiment?: string; err?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const order = sp.order ? await db.order.findUnique({ where: { id: Number(sp.order) }, include: { customer: true, factory: true, items: { include: { scheme: true } }, shipments: { orderBy: { batchNo: "asc" }, include: { items: true } } } }) : null;
  const [customers, users, experiments, factories] = await Promise.all([
    db.customer.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true } }),
    db.experiment.findMany({ orderBy: { testDate: "desc" }, include: { customer: true }, take: 200 }),
    db.factory.findMany({ orderBy: { name: "asc" } }),
  ]);
  const back = `/issues/new${sp.order ? `?order=${sp.order}` : ""}`;
  return (
    <form action={createIssue} className="space-y-4">
      <input type="hidden" name="back" value={back} />
      <div className="sub"><Link href="/issues" className="link">生产问题</Link> / 登记</div>
      <h1 className="text-xl font-semibold">登记生产问题</h1>
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <div className="card grid gap-3 md:grid-cols-4">
        <h3 className="card-title md:col-span-4">问题</h3>
        <div className="md:col-span-2"><label className="label">问题标题 *</label><input name="title" className="input" placeholder="如：冲锋衣压胶处水洗 5 次后开胶" required /></div>
        <div><label className="label">问题类型 *</label><select name="problemType" className="input" required>{PROBLEM_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><label className="label">严重程度</label><select name="severity" className="input">{SEVERITIES.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div className="md:col-span-4"><label className="label">问题描述 *（什么现象、在哪个工序、比例多少）</label><textarea name="description" rows={3} className="input" required /></div>
        <div><label className="label">谁反馈的</label><input name="reportedBy" className="input" placeholder="如：工厂张师傅" defaultValue={order?.factory?.contact ? `工厂${order.factory.contact}` : ""} /></div>
        <div><label className="label">反馈时间</label><input name="reportedAt" type="datetime-local" className="input" defaultValue={localDateTime(new Date())} /></div>
        <div><label className="label">影响数量</label><input name="qtyAffected" className="input" placeholder="如：约 300 件 / 2 卷" /></div>
        <div><label className="label">负责人</label><select name="ownerId" className="input" defaultValue={u.id}>{users.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        <div><label className="label">要求答复日期</label><input name="dueDate" type="date" className="input" /></div>
      </div>

      <div className="card grid gap-3 md:grid-cols-4">
        <h3 className="card-title md:col-span-4">追溯（从订单登记时自动带出）</h3>
        {order ? (
          <>
            <input type="hidden" name="orderId" value={order.id} />
            <div className="md:col-span-2 text-[13px]">订单：<Link href={`/orders/${order.id}`} className="link">{order.no}</Link> · {order.customer.name}{order.factory ? ` → ${order.factory.name}` : ""}</div>
            <div><label className="label">出问题的型号</label><select name="modelCode" className="input">{order.items.map((it) => <option key={it.id} value={it.modelCode}>{it.modelCode} {spec(it)} {it.color ?? ""}{it.scheme ? `（方案 ${it.scheme.code}）` : ""}</option>)}</select></div>
            <div><label className="label">哪一批货</label><select name="shipmentId" className="input"><option value="">不确定</option>{order.shipments.map((s) => <option key={s.id} value={s.id}>第 {s.batchNo} 批 · {fmtDate(s.shipDate)} · {s.items.map((x) => fmtNum(x.qty)).join("/")}</option>)}</select></div>
          </>
        ) : (
          <>
            <div><label className="label">客户 *</label><select name="customerId" className="input" defaultValue={sp.customer ?? ""} required><option value="">请选择</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div><label className="label">收货工厂</label><select name="factoryId" className="input"><option value="">—</option>{factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
            <div><label className="label">胶条型号</label><input name="modelCode" className="input" /></div>
            <div><label className="label">面料</label><input name="fabric" className="input" /></div>
          </>
        )}
        <div className="md:col-span-2"><label className="label">关联实验（用来对比实验条件和工厂条件）</label>
          <select name="experimentId" className="input" defaultValue={sp.experiment ?? ""}>
            <option value="">{order ? "按订单型号的方案自动关联" : "—"}</option>
            {experiments.map((e) => <option key={e.id} value={e.id}>{e.no} · {e.customer.name} · {e.modelCode} · {e.fabric}</option>)}
          </select></div>
      </div>

      <div className="card grid gap-3 md:grid-cols-5">
        <h3 className="card-title md:col-span-5">工厂实际条件（知道的先填，后面可以补）</h3>
        <div><label className="label">压烫温度</label><input name="factoryTemperature" className="input" placeholder="145℃" /></div>
        <div><label className="label">时间</label><input name="factoryPressTime" className="input" placeholder="12 秒" /></div>
        <div><label className="label">压力</label><input name="factoryPressure" className="input" placeholder="3 kg" /></div>
        <div><label className="label">设备</label><input name="factoryEquipment" className="input" /></div>
        <div><label className="label">面料批次 / 其他</label><input name="factoryFabricNote" className="input" placeholder="大货第 2 缸" /></div>
      </div>
      <div className="flex justify-end"><button className="btn btn-primary">登记问题</button></div>
      <p className="sub text-right">登记后可以上传现场照片、视频。</p>
    </form>
  );
}
