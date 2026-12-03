import * as XLSX from "xlsx";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { COMPANY } from "@/lib/company";
import { fmtDateFull, fmtDateTime } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { paidOf, r2, rmbUpper } from "@/lib/finance";
import { exportResponse, type Block } from "@/lib/export/render";
import { parseId } from "@/lib/params";

/** 对账单导出：PDF / Word（发给对方核对）/ Excel（财务做账） */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  if (!u.canSeeCost) return new Response("没有权限", { status: 403 });
  const id = parseId((await params).id);
  if (!id) return new Response("对账单不存在", { status: 404 });
  const st = await db.statement.findUnique({ where: { id }, include: { lines: { orderBy: [{ sort: "asc" }, { id: "asc" }] }, payments: true, invoices: true } });
  if (!st) return new Response("对账单不存在", { status: 404 });
  const isC = st.partyType === "customer";
  const who = isC ? await db.customer.findUnique({ where: { id: st.customerId! } }) : await db.supplier.findUnique({ where: { id: st.supplierId! } });
  const paid = paidOf(st);
  const format = new URL(req.url).searchParams.get("format");
  const name = `对账单_${st.no}_${who?.name ?? ""}`;
  const head = ["日期", "类型", "订单号", "内容", "数量", "单价", "金额"];
  const rows = st.lines.map((l) => [fmtDateFull(l.date), l.type, l.orderNo ?? "", l.description, l.qty != null ? `${fmtNum(l.qty)}${l.unit ?? ""}` : "", l.unitPrice != null ? String(l.unitPrice) : "", fmtNum(l.amount)]);

  if (format === "xlsx") {
    const aoa: (string | number)[][] = [
      [`${COMPANY.name} 对账单`], [`对账单号：${st.no}`, "", `${isC ? "客户" : "供应商"}：${who?.name ?? ""}`], [`期间：${fmtDateFull(st.periodStart)} 至 ${fmtDateFull(st.periodEnd)}`, "", `状态：${st.status}`], [],
      head, ...st.lines.map((l) => [fmtDateFull(l.date), l.type, l.orderNo ?? "", l.description, l.qty ?? "", l.unit ?? "", l.unitPrice == null ? "" : Number(l.unitPrice), Number(l.amount)]),
      [], ["", "", "", `合计（大写：${rmbUpper(st.amount)}）`, "", "", "", r2(st.amount)], ["", "", "", `已${isC ? "收" : "付"}`, "", "", "", paid], ["", "", "", `未${isC ? "收" : "付"}`, "", "", "", r2(Number(st.amount) - paid)],
    ];
    aoa[4] = ["日期", "类型", "订单号", "内容", "数量", "单位", "单价", "金额"];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 12 }, { wch: 8 }, { wch: 15 }, { wch: 46 }, { wch: 10 }, { wch: 6 }, { wch: 10 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "对账单");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="statement.xlsx"; filename*=UTF-8''${encodeURIComponent(name + ".xlsx")}` } });
  }

  const blocks: Block[] = [
    { type: "title", text: `${COMPANY.name} · 对账单`, sub: `${st.no}　导出时间 ${fmtDateTime(new Date())}` },
    { type: "meta", rows: [
      [isC ? "客户" : "供应商", who?.name ?? ""], ["对账期间", `${fmtDateFull(st.periodStart)} 至 ${fmtDateFull(st.periodEnd)}`],
      ["结算方式", who?.settlement ?? ""], [`${isC ? "收" : "付"}款日期`, fmtDateFull(st.dueDate)],
      ["对账金额", `${fmtNum(st.amount)} 元`], [`已${isC ? "收" : "付"}`, `${fmtNum(paid)} 元`],
    ] },
    { type: "table", head, widths: [1, 0.8, 1.3, 3.6, 0.9, 0.8, 1], rows },
    { type: "text", text: `合计：${fmtNum(st.amount)} 元　　大写：${rmbUpper(st.amount)}` },
    ...(st.note ? [{ type: "text", text: `备注：${st.note}` } as Block] : []),
    { type: "text", text: isC ? `请核对以上明细，如无异议请回复确认。${COMPANY.name}　电话 ${COMPANY.phone}` : `请核对以上到货及金额，如有出入请告知。${COMPANY.name}` },
  ];
  return exportResponse({ blocks, footer: `${COMPANY.name} · ${st.no}` }, name, format);
}
