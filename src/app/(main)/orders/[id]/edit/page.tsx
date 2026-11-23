import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadOrderFormData } from "@/lib/orderFormData";
import { initialFromOrder, localDateTime } from "@/lib/orderInitial";
import { EDITABLE } from "@/lib/orders";
import OrderForm from "@/components/OrderForm";
import { saveOrder } from "@/actions/orders";
import { parseId } from "@/lib/params";

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const o = await db.order.findUnique({ where: { id } });
  if (!o) notFound();
  if (!EDITABLE.includes(o.status)) {
    return <div className="card">订单 {o.no} 当前状态为"{o.status}"，客户确认后不能直接改。请回到订单页，用"变更订单"。<Link href={`/orders/${id}`} className="link ml-2">返回订单</Link></div>;
  }
  const data = await loadOrderFormData(u.canSeeCost);
  const initial = await initialFromOrder(id, "edit");
  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold">{o.status === "已接单" ? "制单" : "修改订单"} · {o.no}</h1>
      {o.status === "待客户确认" && <div className="warn mb-4">这张订单的确认单已经发给客户。修改后需要重新发确认单。</div>}
      <OrderForm {...data} canSeeCost={u.canSeeCost} initial={initial} action={saveOrder} nowLocal={localDateTime(new Date())} />
    </div>
  );
}
