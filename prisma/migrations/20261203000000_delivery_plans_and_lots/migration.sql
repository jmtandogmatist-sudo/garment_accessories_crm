-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "planId" INTEGER,
ADD COLUMN     "signedAt" TIMESTAMP(3),
ADD COLUMN     "signedBy" TEXT;

-- AlterTable
ALTER TABLE "ShipmentItem" ADD COLUMN     "supplierLot" TEXT;

-- AlterTable
ALTER TABLE "StockMove" ADD COLUMN     "supplierLot" TEXT;

-- CreateTable
CREATE TABLE "PurchaseReceipt" (
    "id" SERIAL NOT NULL,
    "purchaseItemId" INTEGER NOT NULL,
    "receivedOn" TIMESTAMP(3) NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL,
    "supplierLot" TEXT,

    CONSTRAINT "PurchaseReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryPlan" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "note" TEXT,

    CONSTRAINT "DeliveryPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryPlanItem" (
    "planId" INTEGER NOT NULL,
    "orderItemId" INTEGER NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "DeliveryPlanItem_pkey" PRIMARY KEY ("planId","orderItemId")
);

-- CreateIndex
CREATE INDEX "PurchaseReceipt_purchaseItemId_supplierLot_idx" ON "PurchaseReceipt"("purchaseItemId", "supplierLot");

-- CreateIndex
CREATE INDEX "DeliveryPlan_orderId_dueDate_idx" ON "DeliveryPlan"("orderId", "dueDate");

-- CreateIndex
CREATE INDEX "DeliveryPlanItem_orderItemId_idx" ON "DeliveryPlanItem"("orderItemId");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_planId_key" ON "Shipment"("planId");

-- CreateIndex
CREATE INDEX "StockMove_supplierLot_idx" ON "StockMove"("supplierLot");

-- AddForeignKey
ALTER TABLE "PurchaseReceipt" ADD CONSTRAINT "PurchaseReceipt_purchaseItemId_fkey" FOREIGN KEY ("purchaseItemId") REFERENCES "PurchaseItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlan" ADD CONSTRAINT "DeliveryPlan_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlanItem" ADD CONSTRAINT "DeliveryPlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "DeliveryPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlanItem" ADD CONSTRAINT "DeliveryPlanItem_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "DeliveryPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

