export interface BrandPhotoPreset {
  key: string;
  label: string;
  categoryLabel: string;
  photoSrc: string;
  detailSrc?: string;
  applicationSrc?: string;
}

/** 公开图库白名单：仅允许引用已审核且存放在 /brand/ 下的无纠纷素材 */
export const BRAND_PHOTO_PRESETS: readonly BrandPhotoPreset[] = [
  {
    key: "mesh-seam-tape",
    label: "三层网布防水压胶带",
    categoryLabel: "防水胶条",
    photoSrc: "/brand/products/mesh-seam-tape-product.webp",
    detailSrc: "/brand/products/mesh-seam-tape-detail.webp",
    applicationSrc: "/brand/products/mesh-seam-tape-application.webp",
  },
  {
    key: "elastic-seam-tape",
    label: "单面布 · 弹力布压胶条",
    categoryLabel: "防水胶条",
    photoSrc: "/brand/products/elastic-seam-tape-detail.webp",
    detailSrc: "/brand/products/elastic-seam-tape-detail.webp",
    applicationSrc: "/brand/products/elastic-seam-tape-application.webp",
  },
  {
    key: "placket-hot-melt",
    label: "门襟无痕热熔胶膜",
    categoryLabel: "热熔胶膜",
    photoSrc: "/brand/products/placket-hot-melt-product.webp",
    detailSrc: "/brand/products/placket-hot-melt-detail.webp",
    applicationSrc: "/brand/products/placket-hot-melt-application.webp",
  },
  {
    key: "matte-decoration-film",
    label: "TPU 哑光装饰饰面膜",
    categoryLabel: "装饰膜",
    photoSrc: "/brand/products/matte-decoration-film-product.webp",
    detailSrc: "/brand/products/matte-decoration-film-detail.webp",
    applicationSrc: "/brand/products/matte-decoration-film-application.webp",
  },
  {
    key: "hero-seam-lab",
    label: "热风压胶与静水压实测",
    categoryLabel: "实验室工艺",
    photoSrc: "/brand/hero-seam-lab.webp",
    applicationSrc: "/brand/hero-seam-lab.webp",
  },
] as const;

const COVER_LINE_RE = /^\s*\[\[cover:([a-z0-9-]+)\]\]\s*(?:\r?\n)?/i;

export function encodePublishBodyWithCover(rawBody: string, coverKey: string | null | undefined): string {
  const cleanedBody = rawBody.replace(COVER_LINE_RE, "").trim();
  const normalizedKey = (coverKey ?? "").trim();
  const matched = BRAND_PHOTO_PRESETS.find((item) => item.key === normalizedKey);
  if (!matched) return cleanedBody;
  return `[[cover:${matched.key}]]\n${cleanedBody}`.trim();
}

export function extractPublishCoverAndBody(rawBody: string): {
  coverKey: string | null;
  cleanBody: string;
} {
  const match = rawBody.match(COVER_LINE_RE);
  if (!match) {
    return { coverKey: null, cleanBody: rawBody };
  }
  const candidate = match[1].toLowerCase();
  const matched = BRAND_PHOTO_PRESETS.find((item) => item.key === candidate);
  return {
    coverKey: matched ? matched.key : null,
    cleanBody: rawBody.slice(match[0].length),
  };
}

export interface ParsedMarkdownTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface ParsedMarkdownCallout {
  tone: "info" | "warn";
  title: string;
  text: string;
}

export interface ParsedMarkdownSection {
  heading: string;
  paragraphs: string[];
  bullets: string[];
  table?: ParsedMarkdownTable;
  callout?: ParsedMarkdownCallout;
}

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isMarkdownDividerRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

/** 将后台录入的轻量 Markdown（## 小标题、- 列表、> 提示框、| 表格 |）解析为官网工程笔记结构 */
export function parseKnowledgeMarkdown(rawText: string): {
  introParagraphs: string[];
  sections: ParsedMarkdownSection[];
} {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const introParagraphs: string[] = [];
  const sections: ParsedMarkdownSection[] = [];
  let current: ParsedMarkdownSection | null = null;
  let paragraphBuf: string[] = [];
  let quoteBuf: string[] = [];

  const flushParagraph = () => {
    const text = paragraphBuf.join(" ").trim();
    paragraphBuf = [];
    if (!text) return;
    if (current) current.paragraphs.push(text);
    else introParagraphs.push(text);
  };

  const flushQuote = () => {
    if (!quoteBuf.length) return;
    const firstLine = quoteBuf[0]?.trim() ?? "";
    const ghAlert = firstLine.match(/^\[!(WARN|WARNING|CAUTION|IMPORTANT|NOTE|INFO|TIP)\]\s*(.*)$/i);

    let isWarn = false;
    let title = "";
    let text = "";

    if (ghAlert) {
      const kind = ghAlert[1].toUpperCase();
      isWarn = kind === "WARN" || kind === "WARNING" || kind === "CAUTION";
      const headerRemainder = ghAlert[2].trim();
      const bodyRemainder = quoteBuf.slice(1).join(" ").trim();
      title = headerRemainder || (isWarn ? "工艺警示" : "工程备注");
      text = bodyRemainder || headerRemainder;
      quoteBuf = [];
    } else {
      const raw = quoteBuf.join(" ").trim();
      quoteBuf = [];
      if (!raw) return;
      isWarn = /^(?:警示|注意|工艺警示|异常提醒|[!！])/.test(raw);
      const colonIdx = raw.search(/[:：]/);
      title = colonIdx > 0 && colonIdx <= 24 ? raw.slice(0, colonIdx).trim() : isWarn ? "工艺提示" : "工程备注";
      text = colonIdx > 0 && colonIdx <= 24 ? raw.slice(colonIdx + 1).trim() : raw;
    }

    if (!text) return;
    const target = current ?? {
      heading: "工艺要点说明",
      paragraphs: [],
      bullets: [],
    };
    if (!current) {
      current = target;
      sections.push(current);
    }
    target.callout = { tone: isWarn ? "warn" : "info", title, text };
  };

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      flushQuote();
      continue;
    }

    if (/^#{2,3}\s+/.test(line)) {
      flushParagraph();
      flushQuote();
      const heading = line.replace(/^#{2,3}\s+/, "").trim();
      if (heading) {
        current = { heading, paragraphs: [], bullets: [] };
        sections.push(current);
      }
      continue;
    }

    if (line.startsWith(">")) {
      flushParagraph();
      quoteBuf.push(line.replace(/^>\s*/, ""));
      continue;
    }

    flushQuote();

    if (line.startsWith("|") && i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
      flushParagraph();
      const headerCells = splitMarkdownTableRow(line);
      const nextCells = splitMarkdownTableRow(lines[i + 1]);
      if (headerCells.length >= 2 && isMarkdownDividerRow(nextCells)) {
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim().startsWith("|")) {
          const rowCells = splitMarkdownTableRow(lines[j]);
          if (rowCells.length > 0 && !isMarkdownDividerRow(rowCells)) {
            rows.push(headerCells.map((_, idx) => rowCells[idx] ?? ""));
          }
          j += 1;
        }
        i = j - 1;
        if (!current) {
          current = { heading: "工艺参数对照表", paragraphs: [], bullets: [] };
          sections.push(current);
        }
        current.table = {
          title: `${current.heading}对照表`,
          headers: headerCells,
          rows,
        };
        continue;
      }
    }

    if (/^(?:[-*•]|\d+[.、)])\s+/.test(line)) {
      flushParagraph();
      const bulletText = line.replace(/^(?:[-*•]|\d+[.、)])\s+/, "").trim();
      if (bulletText) {
        if (!current) {
          current = { heading: "核心工艺要点", paragraphs: [], bullets: [] };
          sections.push(current);
        }
        current.bullets.push(bulletText);
      }
      continue;
    }

    paragraphBuf.push(line);
  }

  flushParagraph();
  flushQuote();

  return { introParagraphs, sections };
}
