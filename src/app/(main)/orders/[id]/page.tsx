import { notFound } from "next/navigation";
import { ExportProvider } from "@/components/ExportPicker";
import { OrderCollabSection } from "@/components/orders/OrderCollabSection";
import { OrderDecisionHeader, type StockNeedInfo } from "@/components/orders/OrderDecisionHeader";
import { OrderFulfillmentPanels } from "@/components/orders/OrderFulfillmentPanels";
import { OrderItemsTable } from "@/components/orders/OrderItemsTable";
import { OrderRightRail } from "@/components/orders/OrderRightRail";
import { OrderWorkspaceShell } from "@/components/orders/OrderWorkspaceShell";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ORDER_SECTIONS } from "@/lib/export/sections";
import { availableQty, toBase } from "@/lib/inventory";
import { computeOrderMetrics } from "@/lib/orderMetrics";
import { FLOW, RETURN_FLOW, isOpen, risk, shippedByItem, stuckAt } from "@/lib/orders";
import { parseId } from "@/lib/params";
import { can } from "@/lib/policy";

export default async function OrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string; msg?: string }>;
}) {
  const u = await requireUser();
  const id = parseId((await params).id);
  if (!id) notFound();
  const { err, msg } = await searchParams;

  const o = await db.order.findUnique({
    where: { id },
    include: {
      customer: true,
      factory: true,
      supplier: true,
      sales: true,
      follower: true,
      parent: true,
      children: true,
      items: { orderBy: { sort: "asc" }, include: { scheme: true } },
      purchases: {
        include: { supplier: true, items: { include: { receipts: { orderBy: { id: "asc" } } } } },
        orderBy: { id: "asc" },
      },
      shipments: { include: { items: true }, orderBy: { batchNo: "asc" } },
      deliveryPlans: {
        include: { items: true, shipment: { include: { items: true } } },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      },
      followUps: { include: { user: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!o) notFound();

  const isReturn = o.kind === "退换货";
  const [issues, stLines, dispatchMoves] = await Promise.all([
    db.issue.findMany({ where: { orderId: o.id }, orderBy: { reportedAt: "desc" } }),
    u.canSeeCost
      ? db.statementLine.findMany({
          where: { orderId: o.id, statement: { status: { not: "已作废" } } },
          include: { statement: true },
        })
      : Promise.resolve([]),
    db.stockMove.findMany({
      where: { orderId: o.id, shipmentId: { not: null }, direction: "out" },
      orderBy: { id: "asc" },
    }),
  ]);

  const stList = [...new Map(stLines.map((l) => [l.statement.id, l.statement])).values()];
  const riskInfo = risk(o);
  const shipped = shippedByItem(o);
  const livePurchases = o.purchases.filter((p) => p.status !== "已作废");

  const metrics = computeOrderMetrics({
    items: o.items,
    purchases: o.purchases,
    canSeeCost: u.canSeeCost,
    isReturn,
  });

  const arrivedByItem = new Map<number, number>();
  for (const p of livePurchases) {
    for (const pi of p.items) {
      if (pi.orderItemId) {
        arrivedByItem.set(pi.orderItemId, (arrivedByItem.get(pi.orderItemId) ?? 0) + pi.arrivedQty);
      }
    }
  }

  const flow = isReturn ? RETURN_FLOW : FLOW;
  const step = (flow as readonly string[]).indexOf(o.status === "库存备货" ? "已下采购" : o.status);

  // 每行的可用库存（换算回订单单位）：用于"用库存备货"和"经我方仓库"发货校验
  const stockByItem = new Map<number, StockNeedInfo>();
  if (!isReturn && ["已确认", "已下采购", "库存备货", "部分发货"].includes(o.status)) {
    for (const it of o.items) {
      const need = toBase(it.qty, it.unit, it);
      const have = await availableQty(
        { modelCode: it.modelCode, thickness: it.thickness, width: it.width, color: it.color, unit: need.unit },
        undefined,
        db,
        { excludeOrderId: o.id },
      );
      const factor = need.qty && it.qty ? need.qty / it.qty : 1;
      stockByItem.set(it.id, {
        have,
        need: need.qty,
        unit: need.unit,
        inOrderUnit: Math.floor((have / factor) * 1000) / 1000,
      });
    }
  }

  const stockEnough =
    o.items.length > 0 &&
    o.items.every(
      (it) => (stockByItem.get(it.id)?.have ?? 0) >= (stockByItem.get(it.id)?.need ?? Infinity) - 1e-6,
    );

  const stepTime: Record<string, Date | null> = {
    已接单: o.receivedAt,
    已制单: o.madeAt,
    待客户确认: o.confirmSentAt,
    已确认: o.confirmedAt,
    已下采购: livePurchases[0]?.createdAt ?? o.confirmedAt ?? null,
    部分发货: o.shipments[0]?.shipDate ?? null,
    待退回: o.madeAt,
    已收退货: o.returnReceivedAt,
  };

  const canChange = ["已确认", "已下采购", "库存备货"].includes(o.status) && !o.shipments.length;
  const canCancel = isOpen(o.status) && !o.shipments.length;
  const arrLabel = o.shipMode === "经我方仓库" ? "到仓" : "供应商已发";
  const mayWrite = can(u, "order:write");
  const canWriteInventory = can(u, "inventory:write");
  const mayPlan = mayWrite && !isReturn && ["已确认", "已下采购", "库存备货", "部分发货"].includes(o.status);
  const pendingPlans = o.deliveryPlans.filter((p) => !p.shipment);
  const nextStep =
    o.status === "已完成"
      ? "交付已完成"
      : o.status === "已取消"
        ? "订单已取消"
        : o.status === "全部发货"
          ? o.shipments.every((s) => s.signed)
            ? "完成订单"
            : "核对未签收批次"
          : stuckAt(o);

  const pendingReceipts = livePurchases
    .flatMap((p) => p.items)
    .flatMap((pi) => pi.receipts)
    .filter((r) => ["待检", "不合格"].includes(r.inspectionStatus)).length;

  const unsignedShipments = o.shipments.filter((s) => !s.signed).length;

  return (
    <ExportProvider storageKey="order" sections={ORDER_SECTIONS}>
      <div className="space-y-5">
        <OrderDecisionHeader
          order={o}
          isReturn={isReturn}
          mayWrite={mayWrite}
          riskInfo={riskInfo}
          flow={flow}
          step={step}
          stepTime={stepTime}
          nextStep={nextStep}
          nextPlanDate={pendingPlans[0]?.dueDate ?? null}
          stockByItem={stockByItem}
          stockEnough={stockEnough}
          livePurchaseCount={livePurchases.length}
          err={err}
          msg={msg}
        />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_336px] items-start">
          <div className="min-w-0 space-y-4">
            <OrderWorkspaceShell
              isReturn={isReturn}
              counts={{
                plans: o.deliveryPlans.length,
                purchases: o.purchases.length,
                pendingReceipts,
                shipments: o.shipments.length,
                unsignedShipments,
                collab: o.followUps.length + issues.length,
              }}
            >
              <OrderItemsTable
                items={o.items}
                isReturn={isReturn}
                hasShipments={o.shipments.length > 0}
                hasLivePurchases={livePurchases.length > 0}
                arrLabel={arrLabel}
                taxIncluded={o.taxIncluded}
                canSeeCost={u.canSeeCost}
                shipped={shipped}
                arrivedByItem={arrivedByItem}
                metrics={metrics}
              />

              {!isReturn && (
                <OrderFulfillmentPanels
                  order={o}
                  pendingPlans={pendingPlans}
                  livePurchases={livePurchases}
                  dispatchMoves={dispatchMoves}
                  shipped={shipped}
                  stockByItem={stockByItem}
                  mayWrite={mayWrite}
                  mayPlan={mayPlan}
                  canWriteInventory={canWriteInventory}
                  canSeeCost={u.canSeeCost}
                  arrLabel={arrLabel}
                />
              )}

              <OrderCollabSection
                orderId={o.id}
                customerId={o.customerId}
                followUps={o.followUps}
                issues={issues}
              />
            </OrderWorkspaceShell>
          </div>

          <OrderRightRail
            order={o}
            isReturn={isReturn}
            canSeeCost={u.canSeeCost}
            metrics={metrics}
            statements={stList}
            livePurchases={livePurchases}
            canChange={canChange}
            canCancel={canCancel}
          />
        </div>
      </div>
    </ExportProvider>
  );
}
