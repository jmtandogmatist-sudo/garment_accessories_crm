import Link from "next/link";
import { db } from "@/lib/db";
import { experimentsForOrder, ordersForExperiment } from "@/lib/links";
import { fmtDate } from "@/lib/dates";
import { statusColor } from "@/lib/orders";
import { linkOrderExperiment, unlinkOrderExperiment } from "@/actions/links";

const verdictColor = (c: string) => (c === "通过" ? "b-grn" : c === "不通过" ? "b-red" : "b-yel");

/** 订单页：关联的实验 */
export async function OrderExperimentsCard({ orderId, customerId, prefix }: { orderId: number; customerId: number; prefix?: React.ReactNode }) {
  const list = await experimentsForOrder(orderId);
  const candidates = await db.experiment.findMany({ where: { customerId, id: { notIn: list.map((x) => x.e.id) } }, orderBy: { testDate: "desc" }, take: 50 });
  const back = `/orders/${orderId}`;
  return (
    <div className="card relative">
      {prefix}
      <h3 className="card-title">关联实验（{list.length}）</h3>
      {list.length > 0 ? (
        <ul className="mb-3 space-y-1.5 text-[13px]">
          {list.map(({ e, manual, note, viaScheme }) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2">
              <span><Link href={`/experiments/${e.id}`} className="link">{e.no}</Link> · {e.fabric} · {e.modelCode} <span className={`badge ${verdictColor(e.conclusion)}`}>{e.conclusion}</span>
                <span className="sub ml-1">{viaScheme.length ? `来自方案：${viaScheme.join("、")}` : ""}{manual ? `${viaScheme.length ? "；" : ""}手工关联${note ? `：${note}` : ""}` : ""}</span></span>
              {manual && <form action={unlinkOrderExperiment.bind(null, orderId, e.id, back)}><button className="text-xs text-red-500">取消关联</button></form>}
            </li>
          ))}
        </ul>
      ) : <p className="sub mb-3">还没有关联实验。订单型号来自实验方案时会自动关联。</p>}
      <form action={linkOrderExperiment.bind(null, back)} className="flex flex-wrap gap-2">
        <input type="hidden" name="orderId" value={orderId} />
        <select name="experimentId" className="input max-w-72"><option value="">选择这个客户的实验…</option>{candidates.map((e) => <option key={e.id} value={e.id}>{e.no} · {e.modelCode} · {e.fabric} · {fmtDate(e.testDate)}</option>)}</select>
        <input name="note" className="input max-w-48" placeholder="说明，如：大货复测" />
        <button className="btn">关联</button>
        <Link href={`/experiments/new?order=${orderId}`} className="btn">+ 为这张订单新建实验</Link>
      </form>
    </div>
  );
}

/** 实验页：关联的订单 */
export async function ExperimentOrdersCard({ experimentId, customerId }: { experimentId: number; customerId: number }) {
  const list = await ordersForExperiment(experimentId);
  const candidates = await db.order.findMany({ where: { customerId, id: { notIn: list.map((x) => x.o.id) }, status: { not: "已取消" } }, orderBy: { receivedAt: "desc" }, take: 50, include: { items: true } });
  const back = `/experiments/${experimentId}`;
  return (
    <div className="card">
      <h3 className="card-title">关联订单（{list.length}）</h3>
      {list.length > 0 ? (
        <ul className="mb-3 space-y-1.5 text-[13px]">
          {list.map(({ o, manual, note, viaScheme }) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2">
              <span><Link href={`/orders/${o.id}`} className="link">{o.no}</Link> · {o.items.map((i) => i.modelCode).join("、") || "未制单"} · 交期 {fmtDate(o.dueDate)} <span className={`badge ${statusColor[o.status]}`}>{o.status}</span>
                <span className="sub ml-1">{viaScheme.length ? `用了本实验方案：${viaScheme.join("、")}` : ""}{manual ? `${viaScheme.length ? "；" : ""}手工关联${note ? `：${note}` : ""}` : ""}</span></span>
              {manual && <form action={unlinkOrderExperiment.bind(null, o.id, experimentId, back)}><button className="text-xs text-red-500">取消关联</button></form>}
            </li>
          ))}
        </ul>
      ) : <p className="sub mb-3">还没有订单关联这个实验。</p>}
      <form action={linkOrderExperiment.bind(null, back)} className="flex flex-wrap gap-2">
        <input type="hidden" name="experimentId" value={experimentId} />
        <select name="orderId" className="input max-w-80"><option value="">选择这个客户的订单…</option>{candidates.map((o) => <option key={o.id} value={o.id}>{o.no} · {o.items.map((i) => i.modelCode).join("、") || "未制单"} · {o.status}</option>)}</select>
        <input name="note" className="input max-w-48" placeholder="说明，如：大货面料复测" />
        <button className="btn">关联</button>
      </form>
    </div>
  );
}
