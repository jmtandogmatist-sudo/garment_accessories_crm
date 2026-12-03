import "server-only";
import { db } from "../db";
import { COMPANY } from "../company";
import { fmtDateFull, fmtDateTime, dayKey } from "../dates";
import { fmtNum, spec, shippedByItem, stuckAt, risk, isOpen } from "../orders";
import { queryOrders, queryExperiments } from "../orderQuery";
import { experimentsForOrder, ordersForExperiment } from "../links";
import { ORDER_SECTIONS, EXPERIMENT_SECTIONS, pickSections } from "./sections";
import fs from "fs/promises";
import { filePath } from "../files";
import { imageSize, type ExportDoc, type Block } from "./render";

const v = (x: unknown) => (x == null || x === "" ? "—" : String(x));
const now = () => fmtDateTime(new Date());

/**
 * 附件：先列清单；withImages 时把照片（PNG / JPG）直接放进文件里。
 * PDF 报告、视频等无法放进去的，只在清单里列出。
 */
async function attachmentBlocks(ownerType: string, ownerId: number, always = false, withImages = false, title = "附件"): Promise<Block[]> {
  const list = await db.attachment.findMany({ where: { ownerType, ownerId }, orderBy: { createdAt: "asc" } });
  if (!list.length && !always) return [];
  const blocks: Block[] = [{ type: "heading", text: title }, { type: "table", head: ["类型", "文件名", "说明", "上传时间"], widths: [0.8, 3, 2, 1.2], rows: list.map((a) => [a.kind, a.fileName, v(a.note), fmtDateTime(a.createdAt)]) }];
  if (!withImages) return blocks;
  const skipped: string[] = [];
  for (const a of list.filter((x) => x.mime.startsWith("image/"))) {
    let buf: Buffer;
    try { buf = await fs.readFile(filePath(a.storeKey)); } catch { skipped.push(`${a.fileName}（文件丢失）`); continue; }
    const size = imageSize(buf);
    if (!size) { skipped.push(`${a.fileName}（格式不支持放进文件，请在系统里查看）`); continue; }
    blocks.push({ type: "image", data: buf, ...size, caption: `${a.kind}：${a.fileName}${a.note ? ` · ${a.note}` : ""}` });
  }
  if (skipped.length) blocks.push({ type: "text", text: `未放入文件的照片：${skipped.join("、")}` });
  return blocks;
}

async function issueBlocks(where: { orderId?: number; experimentId?: number }, always = false): Promise<Block[]> {
  const list = await db.issue.findMany({ where, orderBy: { reportedAt: "asc" } });
  if (!list.length && !always) return [];
  return [{ type: "heading", text: "生产问题" }, { type: "table", head: ["编号", "问题", "类型", "状态", "原因", "解决方案"], widths: [1.1, 1.8, 0.8, 0.7, 2, 2], rows: list.map((i) => [i.no, i.title, i.problemType, i.status, v(i.cause), v(i.solution)]) }];
}

export async function orderDoc(id: number, canSeeCost: boolean, sectionsRaw?: string | null): Promise<{ doc: ExportDoc; name: string } | null> {
  const o = await db.order.findUnique({
    where: { id },
    include: {
      customer: true, factory: true, supplier: true, sales: true, follower: true, parent: true, children: true,
      items: { orderBy: { sort: "asc" }, include: { scheme: true } },
      purchases: { include: { supplier: true, items: true } },
      shipments: { include: { items: true }, orderBy: { batchNo: "asc" } },
      followUps: { include: { user: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!o) return null;
  const want = pickSections(sectionsRaw, ORDER_SECTIONS);
  const shipped = shippedByItem(o);
  const total = o.items.reduce((a, i) => a + Number(i.amount), 0);
  const r = risk(o);
  const sections: Record<string, () => Promise<Block[]> | Block[]> = {
    info: () => [
      { type: "heading", text: "基本信息" },
      { type: "meta", rows: [
        ["订单号", o.no], ["状态", `${o.status}${r.level ? `（${r.label}）` : ""}`],
        ["客户", o.customer.name], ["收货工厂", o.factory ? `${o.factory.name} ${o.factory.contact ?? ""} ${o.factory.phone ?? ""}` : "—"],
        ["收货地址", v(o.factory?.address)], ["供应商", o.supplier?.name ?? "按产品自动判断"],
        ["客户款号", v(o.styleNo)], ["客户 PO", v(o.poNo)],
        ["交期", fmtDateFull(o.dueDate)], ["发货方式", o.shipMode],
        ["业务员", v(o.sales?.name)], ["跟单", v(o.follower?.name)],
        ["接单时间", fmtDateTime(o.receivedAt)], ["制单时间", fmtDateTime(o.madeAt)],
        ["结算方式", `${o.settlement} · ${o.taxIncluded ? "含税" : "不含税"}`], ["订单类型", o.kind + (o.parent ? `（原单 ${o.parent.no}）` : "")],
        ...(o.kind === "退换货" ? ([["退换货原因", v(o.returnReason)], ["处理 / 责任方", `${v(o.returnHandling)} / ${v(o.returnResponsible)}`]] as [string, string][]) : []),
        ["客户确认", o.confirmedAt ? `${o.confirmedBy ?? ""} ${fmtDateTime(o.confirmedAt)}` : o.confirmSentAt ? `已发出 ${fmtDateTime(o.confirmSentAt)}，未确认` : "未发确认单"],
        ["当前卡点", isOpen(o.status) ? stuckAt(o) : "—"],
      ] },
      ...(o.note ? [{ type: "text", text: `备注：${o.note}` } as Block] : []),
      ...(o.children.length ? [{ type: "text", text: `关联补货 / 退换货单：${o.children.map((c) => `${c.no}（${c.kind}，${c.status}）`).join("、")}` } as Block] : []),
    ],
    items: () => [
      { type: "heading", text: "订单明细" },
      {
        type: "table",
        head: ["型号", "品名", "规格", "颜色", "数量", "已发", "成交价", ...(canSeeCost ? ["价格表价×系数"] : []), "金额", "备注"],
        widths: [1.1, 1.8, 1.1, 0.7, 1, 0.8, 0.8, ...(canSeeCost ? [1.1] : []), 1, 1.6],
        rows: o.items.map((it) => [
          it.modelCode, v(it.productName), spec(it), v(it.color),
          `${fmtNum(it.qty)}${it.unit}${it.unit === "盘" ? `\n(${fmtNum(it.meters)}米)` : ""}`,
          fmtNum(shipped.get(it.id) ?? 0), String(it.price),
          ...(canSeeCost ? [`${it.listPrice ?? "—"} × ${it.markup ?? "—"}`] : []),
          fmtNum(it.amount),
          [it.scheme ? `方案 ${it.scheme.code}` : "", it.mismatchReason ? `与方案不一致：${it.mismatchReason}` : ""].filter(Boolean).join("\n"),
        ]),
      },
      { type: "text", text: `合计：${fmtNum(total)} 元（${o.taxIncluded ? "含税" : "不含税"}）` },
    ],
    purchases: () => [
      { type: "heading", text: "采购单" },
      {
        type: "table",
        head: ["采购单号", "供应商", "内容", ...(canSeeCost ? ["进价"] : []), "状态", "下单日期"],
        widths: [1.3, 2, 3, ...(canSeeCost ? [0.8] : []), 0.9, 1],
        rows: o.purchases.map((p) => [
          p.no, p.supplier.name, p.items.map((i) => `${i.modelCode} ${i.spec ?? ""} ${fmtNum(i.qty)}${i.unit}`).join("\n"),
          ...(canSeeCost ? [p.items.map((i) => v(i.unitCost)).join("\n")] : []), p.status, fmtDateFull(p.createdAt),
        ]),
      },
    ],
    shipments: () => [
      { type: "heading", text: "发货批次" },
      {
        type: "table", head: ["批次", "日期", "内容", "物流", "单号", "签收"], widths: [0.7, 1, 2.6, 1, 1.5, 0.7],
        rows: o.shipments.map((s) => [
          `第 ${s.batchNo} 批`, fmtDateFull(s.shipDate),
          s.items.map((si) => { const it = o.items.find((x) => x.id === si.orderItemId); return `${it?.modelCode ?? ""} ${fmtNum(si.qty)}${it?.unit ?? ""}`; }).join("\n"),
          v(s.carrier), v(s.trackingNo), s.signed ? "已签收" : "未签收",
        ]),
      },
    ],
    experiments: async () => {
      const ex = await experimentsForOrder(o.id);
      return [{ type: "heading", text: "关联实验" }, { type: "table", head: ["实验编号", "面料", "型号", "结论", "关联方式"], widths: [1.2, 2.2, 1, 0.7, 2.4], rows: ex.map(({ e, manual, note, viaScheme }) => [e.no, e.fabric, e.modelCode, e.conclusion, [viaScheme.length ? `方案：${viaScheme.join("、")}` : "", manual ? `手工${note ? `：${note}` : ""}` : ""].filter(Boolean).join("；")]) }];
    },
    attachments: () => attachmentBlocks("order", o.id, true, true),
    issues: () => issueBlocks({ orderId: o.id }, true),
    followups: () => [
      { type: "heading", text: "跟进记录" },
      { type: "table", head: ["时间", "人员", "内容"], widths: [1.2, 0.8, 5], rows: o.followUps.map((f) => [fmtDateTime(f.createdAt), f.user?.name ?? "系统", f.content]) },
    ],
  };
  const blocks: Block[] = [{ type: "title", text: `${COMPANY.name} · 订单`, sub: `${o.no} · ${o.customer.name}　导出时间 ${now()}` }];
  for (const [k] of ORDER_SECTIONS) if (want.has(k)) blocks.push(...(await sections[k]()));
  return { doc: { blocks, footer: `${COMPANY.name} · ${o.no}` }, name: `订单_${o.no}_${o.customer.name}` };
}

export async function experimentDoc(id: number, sectionsRaw?: string | null): Promise<{ doc: ExportDoc; name: string } | null> {
  const e = await db.experiment.findUnique({ where: { id }, include: { customer: true, schemes: true, tests: { include: { testItem: true }, orderBy: { id: "asc" } } } });
  if (!e) return null;
  const want = pickSections(sectionsRaw, EXPERIMENT_SECTIONS);
  const diff = (a?: string | null, b?: string | null) => (a && b && a.replace(/\s/g, "") !== b.replace(/\s/g, "") ? `${b}（不一致）` : v(b));
  const tally = (k: string) => e.tests.filter((t) => t.verdict === k).length;
  const sections: Record<string, () => Promise<Block[]> | Block[]> = {
    info: () => [
      { type: "heading", text: "来料信息" },
      { type: "meta", rows: [
        ["实验编号", e.no], ["客户", e.customer.name],
        ["客户款号", v(e.styleNo)], ["面料", e.fabric],
        ["客户要求", v(e.requirement)], ["胶条型号", e.modelCode],
        ["规格 / 颜色", `${v(e.thickness)}×${v(e.width)}mm ${e.color ?? ""}`], ["执行方", e.executor],
        ["实验人", v(e.tester)], ["实验日期", fmtDateFull(e.testDate)],
      ] },
    ],
    process: () => [
      { type: "heading", text: "工艺参数" },
      { type: "meta", rows: [["压烫温度", v(e.temperature)], ["时间", v(e.pressTime)], ["压力", v(e.pressure)], ["设备", v(e.equipment)]] },
    ],
    tests: () => [
      { type: "heading", text: "测试结果（每个测试项的判定）" },
      { type: "table", head: ["类别", "测试项目", "参考标准", "客户要求", "结果", "判定"], widths: [0.8, 1.8, 1.8, 1.3, 1.2, 0.8], rows: e.tests.map((t) => [t.testItem.category, t.testItem.name, v(t.testItem.standard), v(t.requirement), v(t.result), t.verdict]) },
      { type: "text", text: "注：参考标准为行业常用标准，具体版本和判定值以客户 / 品牌要求为准。" },
    ],
    conclusion: () => [
      { type: "heading", text: "实验总结论" },
      { type: "meta", rows: [
        ["总结论", e.conclusion], ["测试项", `${e.tests.length} 项：通过 ${tally("通过")}，不通过 ${tally("不通过")}，待客户判断 ${tally("待客户判断")}，未测 ${tally("未测")}`],
        ["确认方案", e.schemes.map((s) => `${s.code}${s.params ? `（${s.params}）` : ""}`).join("、") || "—"], ["备注", v(e.note)],
      ] },
    ],
    factory: () => [
      { type: "heading", text: "工厂条件对比" },
      { type: "table", head: ["项目", "实验时", "工厂实际"], widths: [1, 2, 2], rows: [
        ["压烫温度", v(e.temperature), diff(e.temperature, e.factoryTemperature)],
        ["时间", v(e.pressTime), diff(e.pressTime, e.factoryPressTime)],
        ["压力", v(e.pressure), diff(e.pressure, e.factoryPressure)],
        ["面料批次 / 其他", "来样", v(e.factoryFabricNote)],
      ] },
    ],
    orders: async () => {
      const os = await ordersForExperiment(e.id);
      return [{ type: "heading", text: "关联订单" }, { type: "table", head: ["订单号", "型号", "状态", "关联方式"], widths: [1.3, 2, 0.8, 2.5], rows: os.map(({ o, manual, note, viaScheme }) => [o.no, o.items.map((i) => i.modelCode).join("、"), o.status, [viaScheme.length ? `方案：${viaScheme.join("、")}` : "", manual ? `手工${note ? `：${note}` : ""}` : ""].filter(Boolean).join("；")]) }];
    },
    attachments: () => attachmentBlocks("experiment", e.id, true, true, "照片 / 测试报告"),
    issues: () => issueBlocks({ experimentId: e.id }, true),
  };
  const blocks: Block[] = [{ type: "title", text: `${COMPANY.name} · 实验记录`, sub: `${e.no} · ${e.customer.name}　导出时间 ${now()}` }];
  for (const [k] of EXPERIMENT_SECTIONS) if (want.has(k)) blocks.push(...(await sections[k]()));
  return { doc: { blocks, footer: `${COMPANY.name} · ${e.no}` }, name: `实验记录_${e.no}_${e.customer.name}` };
}

export async function ordersListDoc(tab: string | undefined, q: string | undefined, userId: number, canSeeCost: boolean): Promise<{ doc: ExportDoc; name: string }> {
  const { tab: t, orders } = await queryOrders(tab, q, userId);
  const total = orders.reduce((a, o) => a + o.items.reduce((b, i) => b + Number(i.amount), 0), 0);
  const blocks: Block[] = [
    { type: "title", text: `${COMPANY.name} · 订单列表`, sub: `筛选：${t}${q ? ` · 搜索"${q}"` : ""}　共 ${orders.length} 张　导出时间 ${now()}` },
    {
      type: "table",
      head: ["订单号", "客户", "收货工厂", "型号 / 数量", "交期", "状态", "跟单", "卡在哪", "金额"],
      widths: [1.2, 1, 1.2, 2.2, 0.9, 0.9, 0.6, 2, 0.9],
      rows: orders.map((o) => {
        const r = risk(o);
        return [
          o.no + (o.kind !== "普通" ? `\n(${o.kind})` : ""), o.customer.name, v(o.factory?.name),
          o.items.map((i) => `${i.modelCode} ${spec(i)} ${fmtNum(i.qty)}${i.unit}`).join("\n") || "未制单",
          `${fmtDateFull(o.dueDate)}${r.level ? `\n${r.label}` : ""}`, o.status, v(o.follower?.name),
          isOpen(o.status) ? stuckAt(o) : "—", fmtNum(o.items.reduce((a, i) => a + Number(i.amount), 0)),
        ];
      }),
    },
    { type: "text", text: `金额合计：${fmtNum(total)} 元` },
  ];
  void canSeeCost;
  return { doc: { blocks, landscape: true, footer: COMPANY.name }, name: `订单列表_${t}_${dayKey(new Date())}` };
}

export async function experimentsListDoc(q: string | undefined): Promise<{ doc: ExportDoc; name: string }> {
  const list = await queryExperiments(q);
  const blocks: Block[] = [
    { type: "title", text: `${COMPANY.name} · 实验记录列表`, sub: `${q ? `搜索"${q}"　` : ""}共 ${list.length} 条　导出时间 ${now()}` },
    {
      type: "table",
      head: ["编号", "客户", "面料", "胶条", "工艺", "执行方", "测试结果", "结论", "方案", "日期"],
      widths: [1.1, 0.9, 1.6, 1.3, 1.3, 0.7, 2.2, 0.6, 0.6, 0.9],
      rows: list.map((e) => [
        e.no, e.customer.name, e.fabric, `${e.modelCode}\n${v(e.thickness)}×${v(e.width)}mm ${e.color ?? ""}`,
        [e.temperature, e.pressTime, e.pressure].filter(Boolean).join(" / ") || "—", e.executor,
        e.tests.map((t) => `${t.testItem.name}：${v(t.result)}（${t.verdict}）`).join("\n") || "—",
        e.conclusion, e.schemes.map((s) => s.code).join("、") || "—", fmtDateFull(e.testDate),
      ]),
    },
  ];
  return { doc: { blocks, landscape: true, footer: COMPANY.name }, name: `实验记录列表_${dayKey(new Date())}` };
}
