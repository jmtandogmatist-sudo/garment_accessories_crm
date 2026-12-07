import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatModelRange } from "@/lib/productTaxonomy";

export const dynamic = "force-dynamic";

type Hit = { kind: string; title: string; subtitle: string; href: string; badge?: string };

/** 全局 Cmd+K 极速跨模块搜索接口（PostgreSQL 全字段大小写不敏感 + 展开型号检索） */
export async function GET(req: Request) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (!q) return Response.json({ items: [] });

  const qNorm = q.normalize("NFKC");
  const ci = { contains: qNorm, mode: "insensitive" as const };

  const [matchedItemOrders, customers, experiments, issues, series] = await Promise.all([
    db.orderItem.findMany({ where: { modelCode: ci }, select: { orderId: true }, distinct: ["orderId"], take: 8 }),
    db.customer.findMany({ where: { name: ci }, select: { id: true, name: true, settlement: true }, take: 5 }),
    db.experiment.findMany({
      where: { OR: [{ no: ci }, { modelCode: ci }, { fabric: ci }, { styleNo: ci }] },
      select: { id: true, no: true, modelCode: true, fabric: true, conclusion: true, customer: { select: { name: true } } },
      orderBy: { id: "desc" },
      take: 5,
    }),
    db.issue.findMany({
      where: { OR: [{ no: ci }, { title: ci }, { modelCode: ci }, { fabric: ci }] },
      select: { id: true, no: true, title: true, status: true, problemType: true },
      orderBy: { id: "desc" },
      take: 5,
    }),
    db.productSeries.findMany({
      where: {
        active: true,
        OR: [
          { name: ci },
          { displayName: ci },
          { modelRange: ci },
          { modelCodes: ci },
          { standardCategory: ci },
          { category: ci },
          { variantLabel: ci },
          { tags: ci },
        ],
      },
      select: {
        id: true,
        name: true,
        displayName: true,
        variantLabel: true,
        standardCategory: true,
        modelRange: true,
        pricingUnit: true,
        supplier: { select: { name: true } },
      },
      take: 8,
    }),
  ]);

  const orderOr: Record<string, unknown>[] = [{ no: ci }, { styleNo: ci }, { poNo: ci }];
  if (customers.length) orderOr.push({ customerId: { in: customers.map((c) => c.id) } });
  if (matchedItemOrders.length) orderOr.push({ id: { in: matchedItemOrders.map((i) => i.orderId) } });

  const orders = await db.order.findMany({
    where: { OR: orderOr },
    select: { id: true, no: true, status: true, styleNo: true, customer: { select: { name: true } } },
    orderBy: { id: "desc" },
    take: 6,
  });

  const items: Hit[] = [
    ...orders.map((o) => ({
      kind: "订单",
      title: `${o.no} · ${o.customer.name}`,
      subtitle: o.styleNo ? `款号 ${o.styleNo}` : "订单详情",
      href: `/orders/${o.id}`,
      badge: o.status,
    })),
    ...customers.map((c) => ({
      kind: "客户",
      title: c.name,
      subtitle: `结算方式：${c.settlement}`,
      href: `/customers/${c.id}`,
    })),
    ...experiments.map((e) => ({
      kind: "实验",
      title: `${e.no} · ${e.modelCode}`,
      subtitle: `${e.customer.name} · ${e.fabric}`,
      href: `/experiments/${e.id}`,
      badge: e.conclusion,
    })),
    ...issues.map((i) => ({
      kind: "生产问题",
      title: `${i.no} · ${i.title}`,
      subtitle: i.problemType,
      href: `/issues/${i.id}`,
      badge: i.status,
    })),
    ...series.map((s) => {
      const label = s.displayName ?? s.name;
      const range = formatModelRange(s.modelRange, s.name, s.supplier.name);
      return {
        kind: "产品系列",
        title: s.variantLabel ? `${label}（${s.variantLabel}）` : label,
        subtitle: `${s.standardCategory ?? s.supplier.name} · ${s.supplier.name}${range !== "—" ? ` · ${range}` : ""}`,
        href: `/products/${s.id}`,
        badge: `元/${s.pricingUnit}`,
      };
    }),
  ];

  return Response.json({ items });
}
