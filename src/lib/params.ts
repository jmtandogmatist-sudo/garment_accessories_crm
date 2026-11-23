/** 严格解析路由参数中的正整数 ID；非法值（非数字、负数、0、小数、路径穿越串）一律返回 null */
export function parseId(raw: string | null | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
