type Bucket = { hits: number[] };
const g = globalThis as unknown as { __rateLimits?: Map<string, Bucket> };
const store = g.__rateLimits ?? (g.__rateLimits = new Map());

/**
 * 内存滑动窗口限流器：在 windowMs 毫秒内最多允许 limit 次请求。
 * 返回 { ok: true } 表示放行，{ ok: false, retryAfterSec } 表示触发限流。
 */
export function checkRateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = store.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t: number) => t > cutoff);
  if (bucket.hits.length >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.hits[0] + windowMs - now) / 1000));
    store.set(key, bucket);
    return { ok: false, retryAfterSec };
  }
  bucket.hits.push(now);
  store.set(key, bucket);
  // 防止长运行内存泄漏
  if (store.size > 5000) {
    for (const [k, b] of store) {
      if (!b.hits.length || b.hits[b.hits.length - 1] <= cutoff) store.delete(k);
    }
  }
  return { ok: true, retryAfterSec: 0 };
}
