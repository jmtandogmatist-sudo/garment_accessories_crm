/**
 * 幂等回填产品系列的规范化字段：displayName / standardCategory / modelCodes / familyKey / variantLabel / tags。
 * 不改写原始 name 与 modelRange，确保历史报价单重导匹配与订单引用零风险。
 *
 * 运行：npx tsx scripts/normalize-products.ts
 * 强制覆盖已有手工值：npx tsx scripts/normalize-products.ts --force
 */
import { PrismaClient } from "@prisma/client";
import { normalizeSeriesProfile } from "../src/lib/productTaxonomy";

const db = new PrismaClient();
const force = process.argv.includes("--force");

async function main() {
  const list = await db.productSeries.findMany({
    include: { supplier: { select: { name: true } } },
    orderBy: { id: "asc" },
  });
  let updated = 0;
  for (const s of list) {
    const p = normalizeSeriesProfile({
      name: s.name,
      category: s.category,
      modelRange: s.modelRange,
      pricingUnit: s.pricingUnit,
      notes: s.notes,
      supplierName: s.supplier.name,
    });
    const next = {
      displayName: force || !s.displayName ? p.displayName : s.displayName,
      standardCategory: force || !s.standardCategory ? p.standardCategory : s.standardCategory,
      modelCodes: p.modelCodes || null,
      familyKey: force || !s.familyKey ? p.familyKey : s.familyKey,
      variantLabel: force || s.variantLabel === null ? p.variantLabel : s.variantLabel,
      tags: force || s.tags === null ? p.tags : s.tags,
    };
    const changed =
      next.displayName !== s.displayName ||
      next.standardCategory !== s.standardCategory ||
      next.modelCodes !== s.modelCodes ||
      next.familyKey !== s.familyKey ||
      next.variantLabel !== s.variantLabel ||
      next.tags !== s.tags;
    if (changed) {
      await db.productSeries.update({ where: { id: s.id }, data: next });
      updated++;
    }
  }
  console.log(`产品规范化回填完成：共扫描 ${list.length} 个系列，更新 ${updated} 个。`);
}

main().finally(() => db.$disconnect());
