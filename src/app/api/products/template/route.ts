import * as XLSX from "xlsx";
import { getUser } from "@/lib/auth";
import { TEMPLATE_HEADERS } from "@/lib/quoteParser";

/** 下载系统标准报价单模板（一行一个价格） */
export async function GET() {
  if (!(await getUser())) return new Response("请先登录", { status: 401 });
  const rows = [
    ["填写说明：每行一个价格。同一系列多行时，系列名称和型号要一致。按平方米计价的产品，宽度留空、填幅宽说明。带（选填）的列可以不填。"],
    TEMPLATE_HEADERS,
    ["三层网布热封胶带", "三层网布胶带", "MC-301至MC-319", "米", 0.25, 10, "", 0.26, 0.25, 25, "", 100, ""],
    ["三层网布热封胶带", "三层网布胶带", "MC-301至MC-319", "米", 0.25, 12, "", 0.32, 0.30, 25, "", 100, ""],
    ["热熔双面胶", "双面胶", "MC-3108", "平方米", 0.1, "", "1000mm/1400mm", 4.8, 4.5, "", "", "", ""],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(10, h.length * 2) }));
  ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: TEMPLATE_HEADERS.length - 1 } }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "报价单");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="template.xlsx"; filename*=UTF-8''${encodeURIComponent("报价单导入模板.xlsx")}`,
    },
  });
}
