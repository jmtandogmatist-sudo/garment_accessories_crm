import { requireUser } from "@/lib/auth";
import { loadOrderFormData } from "@/lib/orderFormData";
import { initialFromOrder, localDateTime } from "@/lib/orderInitial";
import OrderForm, { type OrderInitial } from "@/components/OrderForm";
import { saveOrder } from "@/actions/orders";
import { lookupListPrice, round } from "@/lib/pricing";
import { parseId } from "@/lib/params";

export default async function NewOrderPage({
  searchParams,
}: {
  searchParams: Promise<{
    copy?: string;
    parent?: string;
    kind?: string;
    customer?: string;
    seriesId?: string;
    modelCode?: string;
    thickness?: string;
    width?: string;
    color?: string;
    qty?: string;
    unit?: string;
    taxIncluded?: string;
  }>;
}) {
  const u = await requireUser();
  const sp = await searchParams;
  const data = await loadOrderFormData(u.canSeeCost);
  let initial: OrderInitial = { followerId: u.id, salesId: u.id };
  let title = "新建订单";
  if (sp.copy) {
    initial = await initialFromOrder(Number(sp.copy), "copy");
    title = "复制为新订单";
  } else if (sp.parent && (sp.kind === "补货" || sp.kind === "退换货")) {
    initial = await initialFromOrder(Number(sp.parent), sp.kind);
    title = `新建${sp.kind}单`;
  } else {
    if (sp.customer) {
      const cid = parseId(sp.customer);
      const cust = cid ? data.customers.find((c) => c.id === cid) : undefined;
      if (cust) {
        initial.customerId = cust.id;
        initial.settlement = cust.settlement;
        initial.taxIncluded = cust.taxIncluded;
        if (cust.factories[0]) initial.factoryId = cust.factories[0].id;
        if (cust.salesId) initial.salesId = cust.salesId;
      }
    }
    if (sp.taxIncluded === "0") initial.taxIncluded = false;
    else if (sp.taxIncluded === "1") initial.taxIncluded = true;

    const sid = parseId(sp.seriesId);
    const chosenSeries = sid ? data.series.find((s) => s.id === sid) : undefined;
    if (chosenSeries) {
      const th = sp.thickness && Number.isFinite(Number(sp.thickness)) ? Number(sp.thickness) : null;
      const wd = chosenSeries.pricingUnit === "平方米" ? null : sp.width && Number.isFinite(Number(sp.width)) ? Number(sp.width) : null;
      const qty = sp.qty && Number.isFinite(Number(sp.qty)) && Number(sp.qty) > 0 ? Number(sp.qty) : 0;
      const unit = chosenSeries.pricingUnit === "平方米" ? "平方米" : sp.unit === "盘" ? "盘" : "米";
      const taxInc = initial.taxIncluded ?? true;
      const lp = lookupListPrice(chosenSeries, th, wd, taxInc);
      const cust = initial.customerId ? data.customers.find((c) => c.id === initial.customerId) : undefined;
      const mk = cust?.markups[chosenSeries.id] ?? chosenSeries.defaultMarkup;
      const sug = lp.price > 0 ? Math.round(round(lp.price * mk) * 100) / 100 : 0;
      const modelCode = (sp.modelCode ?? "").trim().toUpperCase();
      initial.items = [
        {
          modelCode,
          seriesId: chosenSeries.id,
          thickness: th,
          width: wd,
          color: (sp.color ?? "").trim(),
          qty,
          unit,
          price: sug > 0 ? String(sug) : "",
          schemeId: cust?.schemes.find((x) => x.modelCode === modelCode)?.id ?? null,
          mismatchReason: "",
        },
      ];
    }
  }
  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold">{title}</h1>
      <p className="sub mb-4">接到微信 / 电话后在这里录单。可以先"仅登记接单"，系统会提醒 4 小时内完成制单。</p>
      <OrderForm {...data} canSeeCost={u.canSeeCost} initial={initial} action={saveOrder} nowLocal={localDateTime(new Date())} />
    </div>
  );
}
