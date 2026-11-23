/**
 * 进程内按键串行互斥队列。
 * 与数据库事务配合，防止同一订单/库存/序列号在并发请求下产生竞态（如双人同时发货超发、并发预留库存）。
 * 多实例部署到 PostgreSQL 时，应同时在事务内配合行级锁（SELECT ... FOR UPDATE）。
 */
const g = globalThis as unknown as { __mutexTails?: Map<string, Promise<unknown>> };
const tails = g.__mutexTails ?? (g.__mutexTails = new Map());

export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = tails.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  tails.set(key, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (tails.get(key) === chained) tails.delete(key);
  }
}
