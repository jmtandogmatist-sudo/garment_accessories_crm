import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { CLOSED, risk } from "./orders";

export const ORDER_TABS = ["进行中", "我负责的", "待客户确认", "逾期", "已完成", "已取消", "全部"] as const;

/** 订单列表筛选（列表页和导出共用） */
export async function queryOrders(tabRaw: string | undefined, q: string | undefined, userId: number) {
  const tab = (ORDER_TABS as readonly string[]).includes(tabRaw ?? "") ? tabRaw! : "进行中";
  const where: Prisma.OrderWhereInput = {};
  if (tab === "进行中" || tab === "逾期") where.status = { notIn: CLOSED };
  if (tab === "我负责的") Object.assign(where, { status: { notIn: CLOSED }, OR: [{ followerId: userId }, { salesId: userId }] });
  if (tab === "待客户确认") where.status = "待客户确认";
  if (tab === "已完成") where.status = { in: ["全部发货", "已完成"] };
  if (tab === "已取消") where.status = "已取消";
  if (q) {
    where.AND = [{ OR: [{ no: { contains: q } }, { customer: { name: { contains: q } } }, { styleNo: { contains: q } }, { poNo: { contains: q } }, { items: { some: { modelCode: { contains: q.toUpperCase() } } } }] }];
  }
  let orders = await db.order.findMany({
    where,
    include: { customer: true, factory: true, supplier: true, follower: true, sales: true, items: { orderBy: { sort: "asc" } }, shipments: { include: { items: true } }, purchases: true },
    orderBy: { dueDate: "asc" },
    take: 500,
  });
  if (tab === "逾期") orders = orders.filter((o) => risk(o).level === "red");
  if (["已完成", "已取消", "全部"].includes(tab)) orders.reverse();
  return { tab, orders };
}

export async function queryExperiments(q: string | undefined) {
  return db.experiment.findMany({
    where: q ? { OR: [{ no: { contains: q } }, { fabric: { contains: q } }, { modelCode: { contains: q.toUpperCase() } }, { styleNo: { contains: q } }, { customer: { name: { contains: q } } }] } : {},
    include: { customer: true, schemes: true, tests: { include: { testItem: true } } },
    orderBy: { testDate: "desc" },
  });
}
