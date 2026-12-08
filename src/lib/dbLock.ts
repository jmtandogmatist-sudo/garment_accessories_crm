import "server-only";
import type { Prisma } from "@prisma/client";

/**
 * PostgreSQL transaction-scoped advisory locks.
 * They serialize critical business mutations across Node processes and servers;
 * locks are released automatically on transaction commit/rollback.
 */
export async function lockKeys(tx: Prisma.TransactionClient, ...keys: string[]) {
  for (const key of [...new Set(keys)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }
}
