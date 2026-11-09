/**
 * 把报价单上的型号写法展开成单个型号：
 *  "MC-301至MC-319"  → MC-301 … MC-319
 *  "MC-445/454B/455" → MC-445, MC-454B, MC-455
 *  "Y-483/484 柔丝纺" → Y-483, Y-484
 */
export function expandModelCodes(raw: string): string[] {
  const s = raw.replace(/\s+/g, "").replace(/[，,]/g, "/");
  const range = s.match(/^([A-Za-z]+-)(\d+)([A-Za-z]*)至(?:[A-Za-z]+-)?(\d+)([A-Za-z]*)$/);
  if (range) {
    const [, prefix, a, suffix, b] = range;
    const start = parseInt(a, 10);
    const end = parseInt(b, 10);
    if (end >= start && end - start < 200) {
      return Array.from({ length: end - start + 1 }, (_, i) => `${prefix}${String(start + i).padStart(a.length, "0")}${suffix}`);
    }
  }
  const out: string[] = [];
  let prefix = "";
  for (const part of s.split(/[\/.]+/)) {
    const m = part.match(/^([A-Za-z]+-)?(\d+[A-Za-z0-9]*)/);
    if (!m) continue;
    if (m[1]) prefix = m[1];
    out.push(`${m[1] ?? prefix}${m[2]}`);
  }
  return [...new Set(out)];
}

export function pad(n: number, len = 2) {
  return String(n).padStart(len, "0");
}
