import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { CLOSED, NOT_DUE } from "./orders";
import { normalizeAlias } from "./productSpec";
import { dayKey, parseDay } from "./dates";

export const ORDER_TABS = ["进行中", "我负责的", "已接单", "待客户确认", "逾期", "已完成", "已取消", "全部"] as const;

const ORDER_INCLUDE = {
  customer: true,
  factory: true,
  supplier: true,
  follower: true,
  sales: true,
  items: { orderBy: { sort: "asc" as const } },
  shipments: { include: { items: true } },
  purchases: true,
} satisfies Prisma.OrderInclude;

async function buildOrderWhere(
  tabRaw: string | undefined,
  qRaw: string | undefined,
  userId: number,
  now = new Date(),
  followerId?: number,
) {
  const tab = (ORDER_TABS as readonly string[]).includes(tabRaw ?? "") ? tabRaw! : "进行中";
  const where: Prisma.OrderWhereInput = {};
  if (tab === "进行中") where.status = { notIn: CLOSED };
  if (tab === "逾期") {
    where.status = { notIn: NOT_DUE };
    where.dueDate = { lt: parseDay(dayKey(now)) };
  }
  if (tab === "我负责的") Object.assign(where, { status: { notIn: CLOSED }, OR: [{ followerId: userId }, { salesId: userId }] });
  if (tab === "已接单") where.status = "已接单";
  if (tab === "待客户确认") where.status = "待客户确认";
  if (tab === "已完成") where.status = { in: ["全部发货", "已完成"] };
  if (tab === "已取消") where.status = "已取消";
  if (followerId) where.followerId = followerId;

  const q = qRaw?.trim();
  if (q) {
    // 预查匹配客户与明细型号的 ID，避免 Prisma 生成慢速相关子查询
    const [matchedCustomers, matchedItems, matchedLots] = await Promise.all([
      db.customer.findMany({ where: { name: { contains: q } }, select: { id: true } }),
      db.orderItem.findMany({ where: { modelCode: { contains: q.toUpperCase() } }, select: { orderId: true }, distinct: ["orderId"] }),
      db.stockMove.findMany({ where: { supplierLot: q, orderId: { not: null } }, select: { orderId: true }, distinct: ["orderId"] }),
    ]);
    const orConds: Prisma.OrderWhereInput[] = [
      { no: { contains: q } },
      { styleNo: { contains: q } },
      { poNo: { contains: q } },
      { items: { some: { OR: [
        { customerAlias: { contains: q, mode: "insensitive" } },
        { substituteFor: { contains: normalizeAlias(q) } },
        { productSpec: { code: { contains: normalizeAlias(q) } } },
      ] } } },
      { purchases: { some: { items: { some: { supplierAlias: { contains: q, mode: "insensitive" } } } } } },
      { purchases: { some: { items: { some: { receipts: { some: { supplierLot: q } } } } } } },
      { shipments: { some: { items: { some: { supplierLot: q } } } } },
    ];
    if (matchedCustomers.length) orConds.push({ customerId: { in: matchedCustomers.map((c) => c.id) } });
    if (matchedItems.length) orConds.push({ id: { in: matchedItems.map((i) => i.orderId) } });
    const lotOrderIds = matchedLots.flatMap(i => i.orderId === null ? [] : [i.orderId]);
    if (lotOrderIds.length) orConds.push({ id: { in: lotOrderIds } });
    where.AND = [{ OR: orConds }];
  }

  const desc = ["已完成", "已取消", "全部"].includes(tab);
  const orderBy: Prisma.OrderOrderByWithRelationInput[] = desc ? [{ dueDate: "desc" }, { id: "desc" }] : [{ dueDate: "asc" }, { id: "asc" }];
  return { tab, where, orderBy };
}

/** 订单列表真分页查询（数据库层 skip/take + count） */
export async function queryOrdersPage(
  tabRaw: string | undefined,
  q: string | undefined,
  userId: number,
  pageRaw: number,
  size: number,
  followerId?: number,
) {
  const { tab, where, orderBy } = await buildOrderWhere(tabRaw, q, userId, new Date(), followerId);
  const total = await db.order.count({ where });
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, pageRaw || 1));
  const orders = await db.order.findMany({
    where,
    include: ORDER_INCLUDE,
    orderBy,
    skip: (page - 1) * size,
    take: size,
  });
  return { tab, orders, total, page, pages };
}

/** 订单全量查询（用于按当前筛选导出全部订单） */
export async function queryOrders(tabRaw: string | undefined, q: string | undefined, userId: number) {
  const { tab, where, orderBy } = await buildOrderWhere(tabRaw, q, userId);
  const orders = await db.order.findMany({ where, include: ORDER_INCLUDE, orderBy });
  return { tab, orders };
}

export async function queryExperiments(q: string | undefined) {
  return db.experiment.findMany({
    where: q ? { OR: [{ no: { contains: q } }, { fabric: { contains: q } }, { modelCode: { contains: q.toUpperCase() } }, { styleNo: { contains: q } }, { customer: { name: { contains: q } } }] } : {},
    include: { customer: true, schemes: true, tests: { include: { testItem: true } } },
    orderBy: { testDate: "desc" },
  });
}
