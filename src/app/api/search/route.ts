import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

type Hit = { kind: string; title: string; subtitle: string; href: string; badge?: string };

/** 全局 Cmd+K 极速跨模块搜索接口 */
export async function GET(req: Request) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (!q) return Response.json({ items: [] });

  const qUp = q.toUpperCase();
  const [matchedItemOrders, customers, experiments, issues, series] = await Promise.all([
    db.orderItem.findMany({ where: { modelCode: { contains: qUp } }, select: { orderId: true }, distinct: ["orderId"], take: 8 }),
    db.customer.findMany({ where: { name: { contains: q } }, select: { id: true, name: true, settlement: true }, take: 5 }),
    db.experiment.findMany({
      where: { OR: [{ no: { contains: qUp } }, { modelCode: { contains: qUp } }, { fabric: { contains: q } }, { styleNo: { contains: q } }] },
      select: { id: true, no: true, modelCode: true, fabric: true, conclusion: true, customer: { select: { name: true } } },
      orderBy: { id: "desc" },
      take: 5,
    }),
    db.issue.findMany({
      where: { OR: [{ no: { contains: qUp } }, { title: { contains: q } }, { modelCode: { contains: qUp } }, { fabric: { contains: q } }] },
      select: { id: true, no: true, title: true, status: true, problemType: true },
      orderBy: { id: "desc" },
      take: 5,
    }),
    db.productSeries.findMany({
      where: { OR: [{ name: { contains: q } }, { modelRange: { contains: qUp } }, { category: { contains: q } }] },
      select: { id: true, name: true, modelRange: true, pricingUnit: true, supplier: { select: { name: true } } },
      take: 5,
    }),
  ]);

  const orderOr: Record<string, unknown>[] = [{ no: { contains: qUp } }, { styleNo: { contains: q } }, { poNo: { contains: q } }];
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
    ...series.map((s) => ({
      kind: "产品系列",
      title: s.name,
      subtitle: `${s.supplier.name}${s.modelRange ? ` · ${s.modelRange}` : ""}`,
      href: `/products/${s.id}`,
      badge: s.pricingUnit,
    })),
  ];

  return Response.json({ items });
}
