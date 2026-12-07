/**
 * 把报价单上的型号写法展开成单个标准大写型号：
 *  "MC-301至MC-319"    → MC-301 … MC-319
 *  "MC-445/454B/455"   → MC-445, MC-454B, MC-455
 *  "MC-363.//363C/364" → MC-363, MC-363C, MC-364
 *  "Y-208 Y-21 Y-209"  → Y-208, Y-21, Y-209
 *  "Y-351A，352A，354A" → Y-351A, Y-352A, Y-354A
 *  "Y-483/484 柔丝纺"  → Y-483, Y-484
 */
export function expandModelCodes(raw: string): string[] {
  if (!raw?.trim()) return [];
  const norm = raw
    .normalize("NFKC")
    .toUpperCase()
    .replace(/([^\x00-\x7F])(?=[A-Z]+-\d)/g, "$1 ")
    .replace(/\s*(?:至|~|～)\s*/g, "至")
    .replace(/[，,、；;]+/g, "/")
    .trim();

  const out: string[] = [];
  let prefix = "";

  for (const token of norm.split(/[\s/]+/).filter(Boolean)) {
    const cleaned = token.replace(/\.+$/g, "");
    if (!cleaned) continue;

    const range = cleaned.match(/^([A-Z]+-)(\d+)([A-Z]*)至(?:[A-Z]+-)?(\d+)([A-Z]*)$/);
    if (range) {
      const [, pfx, a, suffixA, b, suffixB] = range;
      const start = parseInt(a, 10);
      const end = parseInt(b, 10);
      prefix = pfx;
      const suffix = suffixA || suffixB;
      if (end >= start && end - start < 200) {
        for (let i = start; i <= end; i++) {
          out.push(`${pfx}${String(i).padStart(a.length, "0")}${suffix}`);
        }
        continue;
      }
    }

    // 排除像 "7D尼龙" / "10D鱼鳞纹" 这类纤维旦数，避免误当型号
    if (/^\d+D/.test(cleaned)) continue;

    // 处理 "MC-363." 或 "406" 或 "Y-351A" 或 "408军工专用"
    const m = cleaned.match(/^([A-Z]+-)?(\d+[A-Z0-9]*)/);
    if (!m) continue;
    if (m[1]) prefix = m[1];
    out.push(`${m[1] ?? prefix}${m[2]}`);
  }

  return [...new Set(out)];
}

export function pad(n: number, len = 2) {
  return String(n).padStart(len, "0");
}
