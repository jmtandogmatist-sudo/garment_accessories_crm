import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, fmtDateFull } from "@/lib/dates";
import { cents, decimal, sumMoney, unitPrice } from "@/lib/money";
import {
  categoryMeta,
  categoryOrder,
  formatModelRange,
  inferStandardCategory,
} from "@/lib/productTaxonomy";
import SuppliersWorkbench from "@/components/suppliers/SuppliersWorkbench";
import type { SupplierPreviewItem } from "@/components/suppliers/SupplierPreviewDrawer";

export default async function SuppliersPage() {
  const u = await requireUser();
  const now = new Date();
  const cutoff90 = addDays(now, -90);

  const list = await db.supplier.findMany({
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      name: true,
      contact: true,
      phone: true,
      address: true,
      settlement: true,
      shippingRule: true,
      note: true,
      series: {
        where: { active: true },
        orderBy: { id: "asc" },
        select: {
          id: true,
          name: true,
          displayName: true,
          standardCategory: true,
          category: true,
          modelRange: true,
          pricingUnit: true,
        },
      },
      purchases: {
        where: { status: { not: "已作废" } },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true,
          no: true,
          orderId: true,
          status: true,
          createdAt: true,
          order: { select: { no: true } },
          items: {
            select: {
              modelCode: true,
              spec: true,
              qty: true,
              unit: true,
            },
          },
        },
      },
      _count: {
        select: {
          series: { where: { active: true } },
          purchases: { where: { status: { not: "已作废" } } },
        },
      },
    },
  });

  // 严格遵守 cost:read 红线：非成本角色绝不查询、也不向客户端下发返点规则与采购进价金额
  const rebateBySupplier = new Map<number, string | null>();
  const purchaseAmountById = new Map<number, number | null>();

  if (u.canSeeCost && list.length > 0) {
    const supplierIds = list.map((s) => s.id);
    const purchaseIds = list.flatMap((s) => s.purchases.map((p) => p.id));

    const [rebateRows, purchaseCostRows] = await Promise.all([
      db.supplier.findMany({
        where: { id: { in: supplierIds } },
        select: { id: true, rebateRule: true },
      }),
      purchaseIds.length > 0
        ? db.purchaseOrder.findMany({
            where: { id: { in: purchaseIds } },
            select: {
              id: true,
              items: {
                select: {
                  qty: true,
                  unit: true,
                  unitCost: true,
                  orderItem: { select: { meters: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    for (const r of rebateRows) {
      rebateBySupplier.set(r.id, r.rebateRule);
    }

    for (const po of purchaseCostRows) {
      if (po.items.length === 0 || po.items.some((it) => it.unitCost == null)) {
        purchaseAmountById.set(po.id, null);
        continue;
      }
      const lineTotals = po.items.map((it) => {
        const basisQty =
          it.unit === "盘" ? (it.orderItem?.meters ?? decimal(it.qty).times(100)) : it.qty;
        return cents(decimal(basisQty).times(unitPrice(it.unitCost!)));
      });
      purchaseAmountById.set(po.id, Number(sumMoney(lineTotals).toFixed(2)));
    }
  }

  const categoryMap = new Map<string, string>();

  const items: SupplierPreviewItem[] = list
    .map((s) => {
      const catSet = new Map<string, { key: string; short: string; tone: string }>();
      const modelSet = new Set<string>();

      const seriesList = s.series.map((sr) => {
        const stdKey =
          sr.standardCategory ||
          inferStandardCategory({
            name: sr.name,
            category: sr.category,
            pricingUnit: sr.pricingUnit,
          });
        const meta = categoryMeta(stdKey);
        if (!catSet.has(meta.key)) {
          catSet.set(meta.key, { key: meta.key, short: meta.short, tone: meta.tone });
          categoryMap.set(meta.key, meta.short);
        }
        const cleanedRange = formatModelRange(sr.modelRange, sr.name, s.name);
        if (cleanedRange && modelSet.size < 6) {
          modelSet.add(cleanedRange);
        }
        return {
          id: sr.id,
          name: sr.displayName || sr.name,
          categoryShort: meta.short,
          categoryTone: meta.tone,
          modelRange: cleanedRange,
          pricingUnit: sr.pricingUnit,
        };
      });

      const categories = [...catSet.values()].sort(
        (a, b) => categoryOrder(a.key) - categoryOrder(b.key),
      );

      const latestPurchase = s.purchases[0] ?? null;
      const activityStatus: SupplierPreviewItem["activityStatus"] = latestPurchase
        ? latestPurchase.createdAt >= cutoff90
          ? "近90天采购"
          : "历史供货"
        : s._count.series > 0
          ? "目录已建档"
          : "待建档";

      const recentPurchases = s.purchases.map((po) => {
        const summary = po.items
          .slice(0, 3)
          .map((it) => `${it.modelCode}${it.spec ? ` ${it.spec}` : ""} ×${it.qty}${it.unit}`)
          .join("；");
        return {
          id: po.id,
          no: po.no,
          orderId: po.orderId,
          orderNo: po.order.no,
          status: po.status,
          createdAt: fmtDateFull(po.createdAt),
          itemsSummary: po.items.length > 3 ? `${summary} 等${po.items.length}项` : summary,
          totalAmount: u.canSeeCost ? (purchaseAmountById.get(po.id) ?? null) : null,
        };
      });

      const hasIncompleteProfile = !s.contact?.trim() || !s.phone?.trim() || !s.address?.trim();

      return {
        id: s.id,
        name: s.name,
        contact: s.contact,
        phone: s.phone,
        address: s.address,
        settlement: s.settlement,
        rebateRule: u.canSeeCost ? (rebateBySupplier.get(s.id) ?? null) : null,
        shippingRule: s.shippingRule,
        note: s.note,
        categories,
        modelHighlights: [...modelSet],
        seriesCount: s._count.series,
        purchaseCount: s._count.purchases,
        lastPurchaseAt: latestPurchase ? fmtDateFull(latestPurchase.createdAt) : null,
        activityStatus,
        hasIncompleteProfile,
        seriesList,
        recentPurchases,
      };
    })
    .sort((a, b) => b.purchaseCount - a.purchaseCount || b.seriesCount - a.seriesCount || a.name.localeCompare(b.name, "zh-CN"));

  const categoryOptions = [...categoryMap.entries()]
    .sort((a, b) => categoryOrder(a[0]) - categoryOrder(b[0]))
    .map(([key, short]) => ({ key, short }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">供应商管理</h1>
          <p className="sub mt-0.5">
            管理合作供应商联系与工厂地址、结算账期、代发运费规则及主营胶膜目录
            {u.canSeeCost ? "与月度返点政策" : ""}
          </p>
        </div>
        <Link href="/suppliers/new" className="btn btn-primary">
          + 新建供应商
        </Link>
      </div>

      <SuppliersWorkbench
        suppliers={items}
        categoryOptions={categoryOptions}
        canSeeCost={u.canSeeCost}
      />
    </div>
  );
}
