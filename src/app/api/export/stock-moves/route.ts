import * as XLSX from "xlsx";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateFull } from "@/lib/dates";
import { movesWhere, skuLabel } from "@/lib/inventory";

export async function GET(req: Request) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const [moves, wh] = await Promise.all([db.stockMove.findMany({ where: movesWhere(sp), orderBy: [{ date: "asc" }, { id: "asc" }] }), db.warehouse.findMany()]);
  const head = ["日期", "单号", "类型", "方向", "型号", "规格", "批次", "仓库", "数量", "单位", ...(u.canSeeCost ? ["成本单价"] : []), "订单号", "备注"];
  const rows = moves.map((m) => [fmtDateFull(m.date), m.voucherNo, m.type, m.direction === "in" ? "入" : "出", m.modelCode, skuLabel(m).replace(m.modelCode, "").trim(), m.batchNo, wh.find((w) => w.id === m.warehouseId)?.name ?? "", m.direction === "in" ? m.qty : -m.qty, m.unit, ...(u.canSeeCost ? [m.unitCost ?? ""] : []), m.orderNo ?? "", m.note ?? ""]);
  const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "出入库流水");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="stock.xlsx"; filename*=UTF-8''${encodeURIComponent("出入库流水.xlsx")}` } });
}
