/* 解析报价单（MC 格式、雅寅格式、系统标准模板），输出统一的"系列 + 价格"结构 */
import * as XLSX from "xlsx";
import { expandModelCodes } from "./codes";

export type QuoteSource = string | Buffer;

export type ParsedSeries = {
  name: string;
  category: string;
  modelRange: string;
  models: string[];
  pricingUnit: "米" | "平方米";
  minWidth?: number;
  metersPerRoll?: number;
  notes: string[];
  prices: { thickness: number; width: number | null; widthLabel?: string; priceTax: number; priceNoTax: number | null }[];
  fullWidths: { thickness: number; pricePerSqm: number }[];
};

type Cell = string | number | null;
const txt = (v: Cell) => (v == null ? "" : String(v).trim());
const num = (v: Cell) => (typeof v === "number" ? v : null);
const FULLWIDTH_RE = /(\d+(?:\.\d+)?)\s*mm\s*整幅\s*(\d+(?:\.\d+)?)\s*元/g;

function readRows(file: QuoteSource, sheet?: string): { name: string; rows: Cell[][] }[] {
  const wb = typeof file === "string" ? XLSX.readFile(file) : XLSX.read(file, { type: "buffer" });
  return wb.SheetNames.filter((n) => !sheet || n === sheet).map((n) => ({
    name: n,
    rows: XLSX.utils.sheet_to_json<Cell[]>(wb.Sheets[n], { header: 1, defval: null, raw: true }),
  }));
}

/** MC 系列报价单：每个工作表一张或多张"产品名称 | 型号 | 规格 | 含税 | 不含税"表 */
export function parseMcWorkbook(file: QuoteSource): ParsedSeries[] {
  const out = new Map<string, ParsedSeries>();
  for (const { name: sheetName, rows } of readRows(file)) {
    // 找出所有表头位置
    const headers: { r: number; c: number }[] = [];
    rows.forEach((row, r) => row.forEach((v, c) => txt(v) === "产品名称" && headers.push({ r, c })));
    for (const h of headers) {
      const hdr = rows[h.r];
      const col: Record<string, number> = {};
      for (let c = h.c; c < Math.min(hdr.length, h.c + 8); c++) {
        const t = txt(hdr[c]);
        if (c > h.c && t === "产品名称") break;
        if (t === "型号") col.model = c;
        else if (t.startsWith("规格")) col.spec = c;
        else if (t === "幅宽") col.width = c;
        else if (t.startsWith("单价（含税")) { col.tax = c; col.sqm = t.includes("平米") ? 1 : 0; }
        else if (t.startsWith("单价（不含税")) col.noTax = c;
      }
      if (col.tax == null || col.spec == null) continue;
      const nextHeader = headers.filter((x) => x.c === h.c && x.r > h.r).map((x) => x.r).sort((a, b) => a - b)[0] ?? rows.length;
      let last: ParsedSeries | null = null;
      let lastName = "";
      let lastModel = "";
      for (let r = h.r + 1; r < nextHeader; r++) {
        const row = rows[r] || [];
        const tax = num(row[col.tax]);
        const spec = txt(row[col.spec]);
        if (tax != null && spec) {
          const name = txt(row[h.c]) || lastName;
          const model = txt(row[col.model]) || lastModel;
          lastName = name;
          lastModel = model;
          const key = `${sheetName}|${name}|${model}`;
          let s = out.get(key);
          if (!s) {
            s = {
              name, category: sheetName, modelRange: model, models: expandModelCodes(model),
              pricingUnit: col.sqm ? "平方米" : "米", notes: [], prices: [], fullWidths: [],
            };
            out.set(key, s);
          }
          last = s;
          const m = spec.replace(/\s/g, "").match(/^(?:(\d+(?:\.\d+)?)\*)?(\d+(?:\.\d+)?)mm$/i);
          let thickness = 0;
          let width: number | null = null;
          if (m) {
            if (m[1]) { thickness = parseFloat(m[1]); width = parseFloat(m[2]); }
            else if (s.pricingUnit === "平方米") thickness = parseFloat(m[2]);
            else width = parseFloat(m[2]);
          }
          s.prices.push({
            thickness, width,
            widthLabel: col.width != null ? txt(row[col.width]) || undefined : undefined,
            priceTax: tax, priceNoTax: col.noTax != null ? num(row[col.noTax]) : null,
          });
        } else {
          // 备注行：整幅价、起订量、加价规则等
          const end = Math.max(col.noTax ?? col.tax, col.tax) + 3;
          for (let c = h.c; c <= end; c++) {
            const t = txt(row[c]);
            if (!t || !last) continue;
            let matched = false;
            for (const fm of t.matchAll(FULLWIDTH_RE)) {
              matched = true;
              last.fullWidths.push({ thickness: parseFloat(fm[1]), pricePerSqm: parseFloat(fm[2]) });
            }
            if (!matched && !/^(产品名称|型号)$/.test(t)) last.notes.push(t);
          }
        }
      }
    }
  }
  for (const s of out.values()) s.notes = [...new Set(s.notes)];
  return [...out.values()];
}

/** 雅寅报价单：横向排列，每列一个产品，行是宽度，最后一行是厚度 */
export function parseYayinWorkbook(file: QuoteSource): { series: ParsedSeries[]; footer: string[] } {
  const { rows } = readRows(file)[0];
  const series = new Map<string, ParsedSeries>();
  const footer: string[] = [];
  let r = 0;
  const norm = (s: string) => s.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0)).replace(/／/g, "/");
  while (r < rows.length) {
    const row = rows[r] || [];
    if (txt(row[0]) !== "名称") {
      const t = row.map(txt).filter(Boolean).join(" ");
      if (t && r > 2) footer.push(t);
      r++;
      continue;
    }
    // 名称行：向右补齐合并单元格
    const names: string[] = [];
    let cur = "";
    for (let c = 1; c < row.length; c++) {
      const t = txt(row[c]).replace(/\s+/g, " ");
      if (t) cur = t;
      names[c] = cur;
    }
    const priceRows: { width: number; cells: Cell[] }[] = [];
    let thickRow: Cell[] = [];
    r++;
    for (; r < rows.length; r++) {
      const rr = rows[r] || [];
      const h = txt(rr[0]);
      const wm = h.match(/^(\d+)mm$/i);
      if (wm) priceRows.push({ width: parseInt(wm[1], 10), cells: rr });
      else if (h.startsWith("厚度")) { thickRow = rr; r++; break; }
    }
    const blockSeries: ParsedSeries[] = [];
    for (let c = 1; c < names.length; c++) {
      const name = names[c];
      if (!name) continue;
      const thickness = parseFloat(txt(thickRow[c]));
      if (isNaN(thickness)) continue;
      let s = series.get(name);
      if (!s) {
        const codes = norm(name).match(/Y-\d+[A-Z]*(?:\s*[\/，,]\s*\d+[A-Z]*)*/g);
        s = {
          name, category: "雅寅报价单", modelRange: codes?.join(" ") ?? name,
          models: codes ? codes.flatMap(expandModelCodes) : [name.replace(/\s+/g, "")],
          pricingUnit: "米", notes: [], prices: [], fullWidths: [],
        };
        series.set(name, s);
        blockSeries.push(s);
      }
      const material = txt(thickRow[c]).replace(/^[\d.]+/, "");
      if (material) s.notes.push(`${thickness}mm 为${material}`);
      for (const pr of priceRows) {
        const v = num(pr.cells[c]);
        if (v != null) s.prices.push({ thickness, width: pr.width, priceTax: v, priceNoTax: null });
      }
    }
    // 紧跟着的说明行
    while (r < rows.length && txt((rows[r] || [])[0]) === "" && (rows[r] || []).some((v) => txt(v))) {
      const notes = (rows[r] || []).map(txt).filter(Boolean);
      if (notes.some((n) => n.includes("返点"))) break;
      for (const n of notes) {
        const nn = norm(n);
        const targets = nn.includes("三层带") ? blockSeries.filter((s) => s.name.includes("三层带")) : blockSeries;
        const min = nn.match(/(?:低于|以下[^0-9]*?)?(\d+)MM(?:以下)?[^0-9]*统一按(\d+)MM/i) || nn.match(/统一按(\d+)MM/i);
        const roll = nn.match(/(\d+)米\/盘/);
        for (const s of targets.length ? targets : blockSeries) {
          s.notes.push(n);
          if (min) s.minWidth = parseInt(min[min.length - 1], 10);
          if (roll) s.metersPerRoll = parseInt(roll[1], 10);
        }
      }
      r++;
    }
  }
  for (const s of series.values()) s.notes = [...new Set(s.notes)];
  return { series: [...series.values()], footer };
}

// ---------- 系统标准模板：一行一个价格 ----------
export const TEMPLATE_HEADERS = [
  "系列名称", "报价单分类", "型号（可写范围，如 MC-301至MC-319）", "计价单位（米/平方米）", "厚度mm", "宽度mm", "幅宽说明",
  "含税价", "不含税价", "整幅价（元/㎡，选填）", "最小计价宽度mm（选填）", "每盘米数（选填）", "备注（选填）",
];

export function parseTemplateWorkbook(file: QuoteSource): ParsedSeries[] {
  const { rows } = readRows(file)[0];
  const hi = rows.findIndex((r) => txt(r[0]) === "系列名称");
  if (hi < 0) return [];
  const out = new Map<string, ParsedSeries>();
  for (const r of rows.slice(hi + 1)) {
    const name = txt(r[0]);
    const tax = num(r[7]);
    if (!name || tax == null) continue;
    const model = txt(r[2]);
    const key = `${name}|${model}`;
    let s = out.get(key);
    if (!s) {
      s = {
        name, category: txt(r[1]) || "导入", modelRange: model || name, models: model ? expandModelCodes(model) : [],
        pricingUnit: txt(r[3]) === "平方米" ? "平方米" : "米", notes: [], prices: [], fullWidths: [],
      };
      out.set(key, s);
    }
    const thickness = num(r[4]) ?? (parseFloat(txt(r[4])) || 0);
    const width = num(r[5]) ?? (parseFloat(txt(r[5])) || null);
    s.prices.push({ thickness, width: s.pricingUnit === "平方米" ? null : width, widthLabel: txt(r[6]) || undefined, priceTax: tax, priceNoTax: num(r[8]) });
    const fw = num(r[9]);
    if (fw != null && !s.fullWidths.some((f) => f.thickness === thickness)) s.fullWidths.push({ thickness, pricePerSqm: fw });
    if (num(r[10]) != null) s.minWidth = num(r[10]) as number;
    if (num(r[11]) != null) s.metersPerRoll = num(r[11]) as number;
    if (txt(r[12])) s.notes.push(txt(r[12]));
  }
  for (const s of out.values()) s.notes = [...new Set(s.notes)];
  return [...out.values()];
}

/** 自动识别格式 */
export function parseAnyQuote(file: QuoteSource): { format: string; series: ParsedSeries[]; footer: string[] } {
  const sheets = readRows(file);
  const flat = (rows: Cell[][]) => rows.slice(0, 6).flat().map(txt);
  if (flat(sheets[0].rows).includes("系列名称")) return { format: "系统标准模板", series: parseTemplateWorkbook(file), footer: [] };
  if (sheets.some((s) => s.rows.some((r) => r.map(txt).includes("产品名称")))) return { format: "按产品名称 / 型号 / 规格排列的报价单", series: parseMcWorkbook(file), footer: [] };
  if (sheets[0].rows.some((r) => txt(r[0]) === "名称")) {
    const y = parseYayinWorkbook(file);
    return { format: "横向排列（每列一个产品）的报价单", series: y.series, footer: y.footer };
  }
  return { format: "无法识别", series: [], footer: [] };
}
