import fs from "fs";
import { ImageResponse } from "next/og";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { confirmationFields, confirmationView } from "@/lib/orderConfirmation";
import { sampleEnvironmentLabel } from "@/lib/environment";
import { fmtDateFull } from "@/lib/dates";
import { fmtNum, spec } from "@/lib/orders";
import { parseId } from "@/lib/params";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FONT_CANDIDATES = [
  process.env.CONFIRM_FONT_PATH,
  process.env.PDF_FONT_PATH,
  "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
  "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.otf",
  "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.otf",
  "/usr/share/fonts/truetype/noto/NotoSansSC-Regular.ttf",
  "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
  "C:\\Windows\\Fonts\\simhei.ttf",
].filter(Boolean) as string[];

const g = globalThis as unknown as { __confirmFontData?: ArrayBuffer | null };

function loadFont(): ArrayBuffer | null {
  if (g.__confirmFontData !== undefined) return g.__confirmFontData;
  for (const p of FONT_CANDIDATES) {
    if (fs.existsSync(p) && !p.toLowerCase().endsWith(".ttc")) {
      const buf = fs.readFileSync(p);
      g.__confirmFontData = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      return g.__confirmFontData;
    }
  }
  g.__confirmFontData = null;
  return null;
}

/** 服务端一键生成微信适配高清确认单 PNG 图片 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return new Response("请先登录", { status: 401 });
  const id = parseId((await params).id);
  if (!id) return new Response("订单不存在", { status: 404 });

  const order = await db.order.findUnique({ where: { id }, select: confirmationFields });
  if (!order) return new Response("订单不存在", { status: 404 });
  const version = new URL(req.url).searchParams.get("version");
  const archive = version || order.confirmSentAt ? await db.orderConfirmation.findFirst({
    where: { orderId: id, ...(version ? { version: parseId(version) ?? -1 } : { sentAt: order.confirmSentAt! }) },
  }) : null;
  if (version && !archive) return new Response("确认单版本不存在", { status: 404 });
  const o = confirmationView(order, archive?.snapshot);
  const company = o.company;
  const total = o.total;
  const notes = o.items.filter((it) => it.mismatchReason).map((it) => `${it.customerAlias ? `${it.modelCode} / ${it.customerAlias}` : it.modelCode}：${it.mismatchReason}，请核对`);
  const fontData = loadFont();
  const width = 820;
  // 按明细和备注条数动态计算画布高度，避免长订单被裁切
  const height = Math.max(760, 560 + o.items.length * 64 + (o.poNo ? 34 : 0) + notes.length * 42);

  const img = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#FFFFFF",
          color: "#20262B",
          fontFamily: fontData ? "BrandSans" : "sans-serif",
          border: "2px solid #D9E4EA",
        }}
      >
        {/* 顶栏：深海蓝 + 高山青装饰 */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "#12304A",
            color: "#FFFFFF",
            padding: "28px 36px",
            borderBottom: "6px solid #00A6A6",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <div style={{ display: "flex", fontSize: 28, fontWeight: 700 }}>{company.name} · 订单确认单</div>
            {sampleEnvironmentLabel() && <div style={{ display: "flex", fontSize: 18, color: "#fde68a" }}>{sampleEnvironmentLabel()} · 模拟单据</div>}
            <div style={{ display: "flex", fontSize: 18, color: "#B8D4DF" }}>
              单号 {o.no} · 制单日期 {fmtDateFull(o.madeAt ?? o.receivedAt)}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              padding: "8px 14px",
              borderRadius: "8px",
              backgroundColor: "rgba(0, 166, 166, 0.22)",
              border: "1px solid #00A6A6",
            }}
          >
            <div style={{ display: "flex", fontSize: 18, fontWeight: 700, color: "#6EE7DF" }}>YIFANDA</div>
            <div style={{ display: "flex", fontSize: 12, color: "#DCEEEF" }}>SEAM SOLUTIONS</div>
          </div>
        </div>

        {/* 基本信息区 */}
        <div style={{ display: "flex", flexDirection: "column", padding: "24px 36px 12px 36px", gap: "10px", fontSize: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <div style={{ display: "flex" }}>客户：{o.customer.name}</div>
            {o.styleNo ? <div style={{ display: "flex", color: "#4A5A67" }}>款号：{o.styleNo}</div> : <div style={{ display: "flex" }} />}
          </div>
          {o.poNo ? <div style={{ display: "flex", color: "#4A5A67" }}>客户 PO：{o.poNo}</div> : null}
          <div style={{ display: "flex", color: "#364552" }}>
            收货工厂：{o.factory ? `${o.factory.name}${o.factory.contact ? `（${o.factory.contact} ${o.factory.phone ?? ""}）` : ""}` : "—"}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "4px" }}>
            <div style={{ display: "flex", fontWeight: 700, color: "#12304A" }}>要求交期：{fmtDateFull(o.dueDate)}</div>
            <div style={{ display: "flex", color: "#4A5A67" }}>发货方式：{o.shipMode}</div>
          </div>
        </div>

        {/* 明细表 */}
        <div style={{ display: "flex", flexDirection: "column", padding: "12px 36px" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              backgroundColor: "#EAF1F3",
              color: "#12304A",
              padding: "12px 14px",
              fontSize: 17,
              fontWeight: 700,
              borderRadius: "6px 6px 0 0",
            }}
          >
            <div style={{ display: "flex", width: "22%" }}>型号</div>
            <div style={{ display: "flex", width: "24%" }}>规格</div>
            <div style={{ display: "flex", width: "14%" }}>颜色</div>
            <div style={{ display: "flex", width: "24%" }}>数量</div>
            <div style={{ display: "flex", width: "16%", justifyContent: "flex-end" }}>单价</div>
          </div>

          {o.items.map((it, idx) => (
            <div
              key={it.id}
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                padding: "14px 14px",
                fontSize: 19,
                backgroundColor: idx % 2 === 1 ? "#F8FAFB" : "#FFFFFF",
                borderBottom: "1px solid #E5ECEF",
              }}
            >
              <div style={{ display: "flex", width: "22%", fontSize: 22, fontWeight: 700, color: "#12304A" }}>{it.customerAlias ? `${it.modelCode} / ${it.customerAlias}` : it.modelCode}</div>
              <div style={{ display: "flex", width: "24%", fontWeight: 600 }}>{spec(it)}</div>
              <div style={{ display: "flex", width: "14%" }}>{it.color || "—"}</div>
              <div style={{ display: "flex", flexDirection: "column", width: "24%" }}>
                <div style={{ display: "flex", fontWeight: 600 }}>
                  {fmtNum(it.qty)}
                  {it.unit}
                </div>
                {it.unit === "盘" ? (
                  <div style={{ display: "flex", fontSize: 14, color: "#64748B" }}>（{fmtNum(it.meters)}米）</div>
                ) : null}
              </div>
              <div style={{ display: "flex", width: "16%", justifyContent: "flex-end", fontWeight: 600 }}>{it.price.toString()}</div>
            </div>
          ))}

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "baseline",
              padding: "16px 14px 8px 14px",
              fontSize: 22,
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", color: "#475569", fontSize: 18 }}>合计（{o.taxIncluded ? "含税" : "不含税"}）：</div>
            <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: "#12304A" }}>{fmtNum(total)} 元</div>
          </div>
        </div>

        {/* 型号偏离方案提醒 */}
        {notes.length > 0 ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              margin: "0 36px 12px 36px",
              padding: "14px 18px",
              backgroundColor: "#FFF5F0",
              borderLeft: "5px solid #F26A3D",
              borderRadius: "4px",
              gap: "6px",
              fontSize: 17,
              color: "#9A3412",
            }}
          >
            <div style={{ display: "flex", fontWeight: 700 }}>特别核对提示（与历史确认方案存在差异）：</div>
            {notes.map((line, i) => (
              <div key={i} style={{ display: "flex" }}>
                • {line}
              </div>
            ))}
          </div>
        ) : null}

        {/* 底部条款与联系方式 */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: "auto",
            padding: "14px 36px 18px 36px",
            borderTop: "1px dashed #CBD5E1",
            gap: "6px",
            fontSize: 17,
            color: "#475569",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <div style={{ display: "flex" }}>
              付款方式：{o.settlement}
              {o.customer.termDays ? ` ${o.customer.termDays} 天` : ""}
            </div>
            <div style={{ display: "flex" }}>
              业务员：{o.sales?.name ?? "—"} · {company.phone}
            </div>
          </div>
          <div style={{ display: "flex" }}>地址：{company.address}</div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#FEF8E8",
            color: "#92400E",
            padding: "16px 36px",
            fontSize: 17,
            gap: "4px",
          }}
        >
          <div style={{ display: "flex", fontWeight: 700 }}>请核对型号、规格、颜色、数量，无误请微信回复“确认”。</div>
          <div style={{ display: "flex" }}>确认后立即安排采购与备货；型号或规格如有误差，请在确认前告知。</div>
        </div>
      </div>
    ),
    {
      width,
      height,
      fonts: fontData
        ? [{ name: "BrandSans", data: fontData, style: "normal", weight: 400 }]
        : undefined,
    },
  );

  const buf = await img.arrayBuffer();
  const dl = new URL(req.url).searchParams.get("dl") === "1";
  const fileName = `订单确认单_${o.no}_${o.customer.name}.png`;
  return new Response(buf, {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `${dl ? "attachment" : "inline"}; filename="confirm.png"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
