import "server-only";
import fs from "fs";
import PDFDocument from "pdfkit";
import {
  AlignmentType, BorderStyle, Document, ImageRun, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType,
  PageOrientation, TableBorders, TableLayoutType,
} from "docx";

/**
 * 导出用的统一文档结构。PDF 和 Word 都从这里生成，
 * 以后换成你们提供的模板时，只需要替换渲染部分。
 */
export type Block =
  | { type: "title"; text: string; sub?: string }
  | { type: "heading"; text: string }
  | { type: "meta"; rows: [string, string][] }
  | { type: "table"; head: string[]; rows: string[][]; widths?: number[] }
  | { type: "text"; text: string }
  | { type: "image"; data: Buffer; format: "png" | "jpg"; w: number; h: number; caption: string };

/** 读 PNG / JPEG 的像素尺寸（用来按比例缩放），读不出返回 null */
export function imageSize(buf: Buffer): { format: "png" | "jpg"; w: number; h: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { format: "png", w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      // SOF0–SOF15（不含 DHT / JPG / DAC）里存着宽高
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { format: "jpg", h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  return null;
}

export type ExportDoc = { blocks: Block[]; landscape?: boolean; footer?: string };

// ---------- PDF ----------

// 中文字体：优先用环境变量，其次常见系统字体（macOS / Linux 服务器）
const FONT_CANDIDATES = [
  process.env.PDF_FONT_PATH,
  "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
  "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
  "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
  "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
  "C:\\Windows\\Fonts\\msyh.ttc",
].filter(Boolean) as string[];

function cjkFont() {
  const f = FONT_CANDIDATES.find((p) => fs.existsSync(p));
  if (!f) throw new Error("找不到中文字体，请设置 PDF_FONT_PATH 环境变量指向一个中文字体文件");
  return f;
}

export async function renderPdf(doc: ExportDoc): Promise<Buffer> {
  const font = cjkFont();
  const pdf = new PDFDocument({ size: "A4", layout: doc.landscape ? "landscape" : "portrait", margins: { top: 40, bottom: 50, left: 40, right: 40 }, bufferPages: true });
  const fontName = font.endsWith(".ttc") ? (font.includes("NotoSansCJK") ? "NotoSansCJKsc-Regular" : font.includes("msyh") ? "MicrosoftYaHei" : undefined) : undefined;
  pdf.registerFont("cjk", font, fontName);
  pdf.font("cjk");
  const chunks: Buffer[] = [];
  pdf.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => pdf.on("end", () => res(Buffer.concat(chunks))));

  const left = pdf.page.margins.left;
  const width = pdf.page.width - left - pdf.page.margins.right;
  const bottom = () => pdf.page.height - pdf.page.margins.bottom;
  const ensure = (h: number) => {
    if (pdf.y + h > bottom()) pdf.addPage();
  };

  for (const b of doc.blocks) {
    if (b.type === "title") {
      pdf.fontSize(16).fillColor("#111").text(b.text, left, pdf.y, { width, align: "center" });
      if (b.sub) pdf.fontSize(9).fillColor("#666").text(b.sub, { width, align: "center" });
      pdf.moveDown(0.8);
    } else if (b.type === "heading") {
      ensure(40);
      pdf.moveDown(0.4).fontSize(11.5).fillColor("#1f2a44").text(b.text, left, pdf.y, { width });
      pdf.moveTo(left, pdf.y + 1).lineTo(left + width, pdf.y + 1).lineWidth(0.6).strokeColor("#1f2a44").stroke();
      pdf.moveDown(0.4);
    } else if (b.type === "text") {
      pdf.fontSize(9.5).fillColor("#222").text(b.text, left, pdf.y, { width });
      pdf.moveDown(0.3);
    } else if (b.type === "image") {
      // 照片：按比例缩放，最宽占满版心，最高 330pt，一张放不下就换页
      const s = Math.min(width / b.w, 330 / b.h, 1);
      const dw = b.w * s;
      const dh = b.h * s;
      ensure(dh + 24);
      const y = pdf.y;
      pdf.image(b.data, left + (width - dw) / 2, y, { width: dw, height: dh });
      pdf.y = y + dh + 3;
      pdf.fontSize(8.5).fillColor("#666").text(b.caption, left, pdf.y, { width, align: "center" });
      pdf.moveDown(0.6);
    } else if (b.type === "meta") {
      // 两列键值
      pdf.fontSize(9.5);
      const colW = width / 2;
      for (let i = 0; i < b.rows.length; i += 2) {
        const pair = b.rows.slice(i, i + 2);
        const hs = pair.map(([k, v]) => pdf.heightOfString(`${k}：${v}`, { width: colW - 8 }));
        const h = Math.max(...hs);
        ensure(h + 2);
        const y = pdf.y;
        pair.forEach(([k, v], j) => {
          pdf.fillColor("#666").text(`${k}：`, left + j * colW, y, { width: colW - 8, continued: true }).fillColor("#111").text(v || "—");
        });
        pdf.y = y + h + 3;
      }
      pdf.moveDown(0.3);
    } else if (b.type === "table") {
      pdf.fontSize(8.5);
      const total = (b.widths ?? b.head.map(() => 1)).reduce((a, x) => a + x, 0);
      const ws = (b.widths ?? b.head.map(() => 1)).map((x) => (x / total) * width);
      const pad = 3;
      const drawRow = (cells: string[], header: boolean) => {
        const h = Math.max(...cells.map((c, i) => pdf.heightOfString(c || "", { width: ws[i] - pad * 2 }))) + pad * 2;
        if (pdf.y + h > bottom()) {
          pdf.addPage();
          if (!header) drawRow(b.head, true);
        }
        const y = pdf.y;
        let x = left;
        cells.forEach((c, i) => {
          if (header) pdf.rect(x, y, ws[i], h).fillColor("#eef1f6").fill();
          pdf.rect(x, y, ws[i], h).lineWidth(0.4).strokeColor("#9aa3b2").stroke();
          pdf.fillColor(header ? "#333" : "#111").text(c || "", x + pad, y + pad, { width: ws[i] - pad * 2 });
          x += ws[i];
        });
        pdf.y = y + h;
      };
      ensure(40);
      drawRow(b.head, true);
      for (const r of b.rows) drawRow(r, false);
      if (!b.rows.length) drawRow([`（无）`, ...b.head.slice(1).map(() => "")], false);
      pdf.x = left;
      pdf.moveDown(0.6);
    }
  }

  // 页脚：页码
  const range = pdf.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    pdf.switchToPage(i);
    // 页脚写在下边距里，临时去掉下边距，避免 pdfkit 自动新增空白页
    const mb = pdf.page.margins.bottom;
    pdf.page.margins.bottom = 0;
    pdf.fontSize(8).fillColor("#888").text(`${doc.footer ?? ""}    第 ${i + 1} / ${range.count} 页`, left, pdf.page.height - 35, { width, align: "right", lineBreak: false });
    pdf.page.margins.bottom = mb;
  }
  pdf.end();
  return done;
}

// ---------- Word ----------

const FONT = { ascii: "Microsoft YaHei", eastAsia: "Microsoft YaHei", hAnsi: "Microsoft YaHei" };
const run = (text: string, opts: { bold?: boolean; size?: number; color?: string } = {}) =>
  new TextRun({ text, font: FONT, size: opts.size ?? 19, bold: opts.bold, color: opts.color });
const border = { style: BorderStyle.SINGLE, size: 4, color: "9AA3B2" };
const borders = { top: border, bottom: border, left: border, right: border };
const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

export async function renderDocx(doc: ExportDoc): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [];
  // 可用版心宽度（twip）：A4 宽 11906 / 横向 16838，减去左右边距 900×2
  const W = (doc.landscape ? 16838 : 11906) - 1800;
  for (const b of doc.blocks) {
    if (b.type === "title") {
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [run(b.text, { bold: true, size: 32 })] }));
      if (b.sub) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [run(b.sub, { size: 17, color: "666666" })] }));
    } else if (b.type === "heading") {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 }, children: [run(b.text, { bold: true, size: 23, color: "1F2A44" })] }));
    } else if (b.type === "text") {
      children.push(new Paragraph({ spacing: { after: 80 }, children: [run(b.text)] }));
    } else if (b.type === "image") {
      // Word 里尺寸按像素（96dpi）：最宽占满版心，最高 440px
      const maxW = W / 15;
      const s = Math.min(maxW / b.w, 440 / b.h, 1);
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120 }, children: [new ImageRun({ type: b.format, data: b.data, transformation: { width: Math.round(b.w * s), height: Math.round(b.h * s) } })] }));
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [run(b.caption, { size: 16, color: "666666" })] }));
    } else if (b.type === "meta") {
      const rows: TableRow[] = [];
      for (let i = 0; i < b.rows.length; i += 2) {
        const pair = b.rows.slice(i, i + 2);
        while (pair.length < 2) pair.push(["", ""]);
        rows.push(new TableRow({
          children: pair.map(([k, v]) => new TableCell({
            width: { size: W / 2, type: WidthType.DXA },
            borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
            children: [new Paragraph({ children: k ? [run(`${k}：`, { color: "666666" }), run(v || "—")] : [] })],
          })),
        }));
      }
      children.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W / 2, W / 2], borders: TableBorders.NONE, rows }));
    } else if (b.type === "table") {
      const total = (b.widths ?? b.head.map(() => 1)).reduce((a, x) => a + x, 0);
      const cw = (b.widths ?? b.head.map(() => 1)).map((x) => Math.floor((x / total) * W));
      const mk = (cells: string[], header: boolean) => new TableRow({
        tableHeader: header,
        children: cells.map((c, i) => new TableCell({
          width: { size: cw[i], type: WidthType.DXA },
          borders,
          shading: header ? { fill: "EEF1F6" } : undefined,
          margins: { top: 40, bottom: 40, left: 60, right: 60 },
          children: (c || "").split("\n").map((line) => new Paragraph({ children: [run(line, { size: 17, bold: header })] })),
        })),
      });
      const rows = [mk(b.head, true), ...(b.rows.length ? b.rows.map((r) => mk(r, false)) : [mk(["（无）", ...b.head.slice(1).map(() => "")], false)])];
      children.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, layout: TableLayoutType.FIXED, rows }));
      children.push(new Paragraph({ children: [] }));
    }
  }
  const d = new Document({
    sections: [{
      properties: { page: { size: { orientation: doc.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin: { top: 900, bottom: 900, left: 900, right: 900 } } },
      children,
    }],
  });
  return Packer.toBuffer(d);
}

export async function exportResponse(doc: ExportDoc, filename: string, format: string | null) {
  const isWord = format === "docx" || format === "word";
  const buf = isWord ? await renderDocx(doc) : await renderPdf(doc);
  const name = `${filename}.${isWord ? "docx" : "pdf"}`;
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": isWord ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf",
      "Content-Disposition": `attachment; filename="export.${isWord ? "docx" : "pdf"}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });
}
