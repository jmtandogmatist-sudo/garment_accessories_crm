import { requireUser } from "@/lib/auth";
import { loadOrderFormData } from "@/lib/orderFormData";
import { initialFromOrder, localDateTime } from "@/lib/orderInitial";
import OrderForm, { type OrderInitial } from "@/components/OrderForm";
import { saveOrder } from "@/actions/orders";

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ copy?: string; parent?: string; kind?: string; customer?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const data = await loadOrderFormData(u.canSeeCost);
  let initial: OrderInitial = { followerId: u.id, salesId: u.id };
  let title = "新建订单";
  if (sp.copy) { initial = await initialFromOrder(Number(sp.copy), "copy"); title = "复制为新订单"; }
  else if (sp.parent && (sp.kind === "补货" || sp.kind === "退换货")) { initial = await initialFromOrder(Number(sp.parent), sp.kind); title = `新建${sp.kind}单`; }
  else if (sp.customer) initial.customerId = Number(sp.customer);
  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold">{title}</h1>
      <p className="sub mb-4">接到微信 / 电话后在这里录单。可以先"仅登记接单"，系统会提醒 4 小时内完成制单。</p>
      <OrderForm {...data} canSeeCost={u.canSeeCost} initial={initial} action={saveOrder} nowLocal={localDateTime(new Date())} />
    </div>
  );
}
