import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { pad } from "./codes";
import { withLock } from "./mutex";

type Tx = Prisma.TransactionClient | typeof db;

/**
 * 基于 CodeSequence 的原子递增单号生成。
 * 若该 prefix 尚未初始化，先通过 seedCurrent() 读取已有数据中的最大序号，再原子 +1。
 */
export async function nextCode(
  prefix: string,
  width: number,
  seedCurrent: (tx: Tx) => Promise<number>,
  tx: Tx = db,
): Promise<string> {
  const run = async () => {
    const existing = await tx.codeSequence.findUnique({ where: { prefix } });
    if (existing) {
      const updated = await tx.codeSequence.update({
        where: { prefix },
        data: { value: { increment: 1 } },
      });
      return `${prefix}${pad(updated.value, width)}`;
    }
    const base = await seedCurrent(tx);
    const created = await tx.codeSequence.upsert({
      where: { prefix },
      create: { prefix, value: base + 1 },
      update: { value: { increment: 1 } },
    });
    return `${prefix}${pad(created.value, width)}`;
  };
  return tx === db ? withLock(`seq:${prefix}`, run) : run();
}

/** 从类似 "SO-261121-05" 提取末尾序号 */
export function parseTailSeq(code: string | null | undefined, prefix: string): number {
  if (!code || !code.startsWith(prefix)) return 0;
  const n = parseInt(code.slice(prefix.length), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
