-- AlterTable
ALTER TABLE "ProductSeries"
ADD COLUMN "displayName" TEXT,
ADD COLUMN "standardCategory" TEXT,
ADD COLUMN "modelCodes" TEXT,
ADD COLUMN "familyKey" TEXT,
ADD COLUMN "variantLabel" TEXT,
ADD COLUMN "tags" TEXT;

-- CreateIndex
CREATE INDEX "ProductSeries_standardCategory_idx" ON "ProductSeries"("standardCategory");

-- CreateIndex
CREATE INDEX "ProductSeries_familyKey_idx" ON "ProductSeries"("familyKey");
