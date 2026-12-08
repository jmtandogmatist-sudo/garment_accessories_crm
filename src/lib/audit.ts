import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient | typeof db;

export type AuditInput = {
  user?: { id: number; name: string } | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  summary: string;
  detail?: unknown;
};

/** 记录关键业务操作审计日志；传入 tx 时随主事务原子落库 */
export async function recordAudit(input: AuditInput, tx: Tx = db) {
  const detail = input.detail == null ? null : typeof input.detail === "string" ? input.detail : JSON.stringify(input.detail);
  await tx.auditLog.create({
    data: {
      userId: input.user?.id ?? null,
      userName: input.user?.name ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      summary: input.summary,
      detail,
    },
  });
}

export const ENTITY_LABELS: Record<string, string> = {
  order: "订单",
  purchase: "采购单",
  statement: "对账单",
  payment: "收付款",
  stock: "库存",
  product: "产品价格",
  user: "账号",
  inquiry: "官网线索",
  publish: "官网发布",
};
