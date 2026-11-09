const TZ = "Asia/Shanghai";

/** YYYY-MM-DD（上海时区） */
export function dayKey(d: Date) {
  return d.toLocaleDateString("sv-SE", { timeZone: TZ });
}

/** 把 YYYY-MM-DD 解析为上海时区当天 0 点 */
export function parseDay(s: string) {
  return new Date(`${s}T00:00:00+08:00`);
}

/** a - b 相差的自然日数 */
export function dayDiff(a: Date, b: Date) {
  return Math.round((Date.parse(dayKey(a)) - Date.parse(dayKey(b))) / 86400000);
}

export function fmtDate(d?: Date | null) {
  if (!d) return "—";
  return d.toLocaleDateString("zh-CN", { timeZone: TZ, month: "2-digit", day: "2-digit" });
}

export function fmtDateFull(d?: Date | null) {
  if (!d) return "—";
  return dayKey(d);
}

export function fmtDateTime(d?: Date | null) {
  if (!d) return "—";
  return d.toLocaleString("zh-CN", { timeZone: TZ, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}

export function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86400000);
}
