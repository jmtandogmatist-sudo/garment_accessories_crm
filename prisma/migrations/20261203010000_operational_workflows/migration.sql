-- AlterTable
ALTER TABLE "Experiment" ADD COLUMN     "process" JSONB;

-- AlterTable
ALTER TABLE "FullWidthPrice" ALTER COLUMN "pricePerSqm" SET DATA TYPE DECIMAL(18,6);

-- AlterTable
ALTER TABLE "Invoice" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "Order" ALTER COLUMN "refundAmount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "customerAlias" TEXT,
ADD COLUMN     "productSpecId" INTEGER,
ADD COLUMN     "substituteFor" TEXT,
ADD COLUMN     "substitutionNote" TEXT,
ALTER COLUMN "listPrice" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "suggestedPrice" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "price" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "amount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "Payment" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "PriceChange" ALTER COLUMN "oldPriceTax" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "newPriceTax" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "oldPriceNoTax" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "newPriceNoTax" SET DATA TYPE DECIMAL(18,6);

-- AlterTable
ALTER TABLE "PriceEntry" ALTER COLUMN "priceTax" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "priceNoTax" SET DATA TYPE DECIMAL(18,6);

-- AlterTable
ALTER TABLE "PurchaseItem" ADD COLUMN     "supplierAlias" TEXT,
ALTER COLUMN "unitCost" SET DATA TYPE DECIMAL(18,6);

-- AlterTable
ALTER TABLE "PurchaseReceipt" ADD COLUMN     "inspectedAt" TIMESTAMP(3),
ADD COLUMN     "inspectionNote" TEXT,
ADD COLUMN     "inspectionStatus" TEXT NOT NULL DEFAULT '免检',
ADD COLUMN     "inspectorId" INTEGER;

-- AlterTable
ALTER TABLE "Scheme" ADD COLUMN     "processSnapshot" JSONB,
ADD COLUMN     "supersedesId" INTEGER,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Statement" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "StatementLine" ADD COLUMN     "purchaseReceiptId" INTEGER,
ALTER COLUMN "unitPrice" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "amount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "StockMove" ADD COLUMN     "receiptId" INTEGER,
ALTER COLUMN "unitCost" SET DATA TYPE DECIMAL(18,6);

-- CreateTable
CREATE TABLE "OrderConfirmation" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "snapshot" JSONB NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "confirmedBy" TEXT,
    "confirmNote" TEXT,
    "channel" TEXT,

    CONSTRAINT "OrderConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductSpec" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "modelCode" TEXT NOT NULL,
    "seriesId" INTEGER,
    "thickness" DOUBLE PRECISION,
    "width" DOUBLE PRECISION,
    "color" TEXT,
    "unit" TEXT NOT NULL,
    "metersPerRoll" DOUBLE PRECISION,
    "substituteId" INTEGER,
    "useConditions" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ProductSpec_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductAlias" (
    "id" SERIAL NOT NULL,
    "specId" INTEGER NOT NULL,
    "partyType" TEXT NOT NULL,
    "partyId" INTEGER NOT NULL,
    "alias" TEXT NOT NULL,
    "key" TEXT NOT NULL,

    CONSTRAINT "ProductAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkTask" (
    "id" SERIAL NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" INTEGER,
    "title" TEXT NOT NULL,
    "sourceHref" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "assignedBy" INTEGER NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT '待处理',
    "result" TEXT,
    "verifiedBy" INTEGER,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkTaskEvent" (
    "id" SERIAL NOT NULL,
    "taskId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkTaskEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrderConfirmation_orderId_version_key" ON "OrderConfirmation"("orderId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "OrderConfirmation_orderId_sentAt_key" ON "OrderConfirmation"("orderId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProductSpec_code_key" ON "ProductSpec"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAlias_partyType_partyId_key_key" ON "ProductAlias"("partyType", "partyId", "key");

-- CreateIndex
CREATE INDEX "WorkTask_sourceKey_status_idx" ON "WorkTask"("sourceKey", "status");

-- CreateIndex
CREATE INDEX "WorkTask_ownerId_status_dueDate_idx" ON "WorkTask"("ownerId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "WorkTaskEvent_taskId_createdAt_idx" ON "WorkTaskEvent"("taskId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Scheme_supersedesId_key" ON "Scheme"("supersedesId");

-- CreateIndex
CREATE INDEX "StatementLine_purchaseReceiptId_idx" ON "StatementLine"("purchaseReceiptId");

-- CreateIndex
CREATE INDEX "StockMove_receiptId_idx" ON "StockMove"("receiptId");

-- AddForeignKey
ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_supersedesId_fkey" FOREIGN KEY ("supersedesId") REFERENCES "Scheme"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productSpecId_fkey" FOREIGN KEY ("productSpecId") REFERENCES "ProductSpec"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderConfirmation" ADD CONSTRAINT "OrderConfirmation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSpec" ADD CONSTRAINT "ProductSpec_substituteId_fkey" FOREIGN KEY ("substituteId") REFERENCES "ProductSpec"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAlias" ADD CONSTRAINT "ProductAlias_specId_fkey" FOREIGN KEY ("specId") REFERENCES "ProductSpec"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkTaskEvent" ADD CONSTRAINT "WorkTaskEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "WorkTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatementLine" ADD CONSTRAINT "StatementLine_purchaseReceiptId_fkey" FOREIGN KEY ("purchaseReceiptId") REFERENCES "PurchaseReceipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "PurchaseReceipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

