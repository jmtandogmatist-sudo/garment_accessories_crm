import "server-only";
import { db } from "./db";
import { CLOSED, risk, stuckAt, unmadeHours, UNMADE_HOURS } from "./orders";
import { OPEN_ISSUE } from "./issues";
import { dayDiff, fmtDate, fmtDateFull } from "./dates";
import { stockLots, skuKey, skuLabel, EXPIRY_WARN_DAYS } from "./inventory";

export type Reminder = {
  level: "red" | "yel";
  kind: string; // 提醒类别
  key: string; // 去重用：同一件事一个 key
  title: string;
  detail: string;
  href: string;
  ownerIds: number[]; // 负责人（跟单 / 业务 / 问题负责人）
  ownerNames: string;
};

export const CONFIRM_WAIT_HOURS = 24; // 确认单发出多久没回要提醒
export const PURCHASE_WAIT_HOURS = 24; // 客户确认后多久没下采购要提醒
export const SIGN_WAIT_DAYS = 3; // 全部发货后多久没签收要提醒

/** 按规则算出当前所有提醒（不存库，每次实时计算） */
export async function computeReminders(now = new Date()): Promise<Reminder[]> {
  const [orders, issues, inquiries, users, statements, customers, suppliers, lots, safety, tasks] = await Promise.all([
    db.order.findMany({
      where: { status: { notIn: CLOSED } },
      select: {
        id: true, no: true, kind: true, status: true, dueDate: true, receivedAt: true, confirmSentAt: true, confirmedAt: true,
        shipMode: true, returnHandling: true, note: true, followerId: true, salesId: true,
        customer: { select: { name: true } },
        items: { select: { id: true, qty: true, unit: true } },
        shipments: { select: { shipDate: true, signed: true, items: { select: { orderItemId: true, qty: true } } } },
        purchases: { select: { status: true } },
      },
    }),
    db.issue.findMany({
      where: { status: { in: OPEN_ISSUE } },
      select: { id: true, no: true, title: true, status: true, severity: true, ownerId: true, dueDate: true },
    }),
    db.inquiry.findMany({
      where: { status: "新线索" },
      select: { id: true, no: true, type: true, company: true, contact: true, phone: true, ownerId: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true, roles: true } }),
    db.statement.findMany({
      where: { status: { in: ["已发送", "已确认"] } },
      select: { id: true, no: true, partyType: true, customerId: true, supplierId: true, amount: true, dueDate: true, payments: { select: { amount: true } } },
    }),
    db.customer.findMany({ select: { id: true, name: true, salesId: true } }),
    db.supplier.findMany({ select: { id: true, name: true } }),
    stockLots(),
    db.safetyStock.findMany(),
    db.workTask.findMany({ where: { status: { not: "已验证" } } }),
  ]);
  const name = (ids: (number | null)[]) => [...new Set(ids.filter(Boolean))].map((i) => users.find((u) => u.id === i)?.name).filter(Boolean).join(" / ") || "未指定";
  const out: Reminder[] = [];
  const hours = (d: Date | null) => (d ? (now.getTime() - d.getTime()) / 3600000 : 0);

  for (const o of orders) {
    const owners = [o.followerId, o.salesId].filter(Boolean) as number[];
    const base = { href: `/orders/${o.id}`, ownerIds: owners, ownerNames: name(owners) };
    const r = risk(o, now);
    const where = stuckAt(o, now);
    if (r.level === "red") out.push({ ...base, level: "red", kind: o.kind === "退换货" ? "退货逾期未到" : "订单逾期", key: `overdue:${o.id}`, title: `${o.no} ${o.customer.name} ${r.label}`, detail: `交期 ${fmtDateFull(o.dueDate)}，卡在：${where}` });
    else if (r.level === "yel") out.push({ ...base, level: "yel", kind: "3 天内到期", key: `soon:${o.id}`, title: `${o.no} ${o.customer.name} ${r.label}到期`, detail: `卡在：${where}` });
    const h = unmadeHours(o, now);
    if (h > UNMADE_HOURS) out.push({ ...base, level: "red", kind: "接单未制单", key: `unmade:${o.id}`, title: `${o.no} ${o.customer.name} 接单 ${h.toFixed(1)} 小时还没制单`, detail: o.note ? `客户原话：${o.note.slice(0, 40)}` : "" });
    if (o.status === "待客户确认" && hours(o.confirmSentAt) > CONFIRM_WAIT_HOURS) out.push({ ...base, level: "yel", kind: "客户未确认", key: `confirm:${o.id}`, title: `${o.no} ${o.customer.name} 确认单发出 ${Math.floor(hours(o.confirmSentAt))} 小时未回复`, detail: "请跟客户确认型号、数量" });
    if (o.status === "已确认" && hours(o.confirmedAt) > PURCHASE_WAIT_HOURS) out.push({ ...base, level: "yel", kind: "未下采购", key: `purchase:${o.id}`, title: `${o.no} ${o.customer.name} 客户已确认 ${Math.floor(hours(o.confirmedAt))} 小时还没下采购`, detail: "" });
    if (o.status === "全部发货") {
      const last = o.shipments.reduce<Date | null>((a, s) => (!a || s.shipDate > a ? s.shipDate : a), null);
      const unsigned = o.shipments.filter((s) => !s.signed).length;
      if (last && unsigned && dayDiff(now, last) >= SIGN_WAIT_DAYS) out.push({ ...base, level: "yel", kind: "未签收", key: `sign:${o.id}`, title: `${o.no} ${o.customer.name} 发货 ${dayDiff(now, last)} 天还有 ${unsigned} 批没签收`, detail: "请跟工厂确认签收，然后完成订单" });
    }
  }

  for (const i of issues) {
    const base = { href: `/issues/${i.id}`, ownerIds: i.ownerId ? [i.ownerId] : [], ownerNames: name([i.ownerId]) };
    const overdue = i.dueDate && dayDiff(i.dueDate, now) < 0;
    const level = overdue || i.severity === "紧急" || i.status === "待处理" ? "red" : "yel";
    out.push({
      ...base, level, kind: "生产问题", key: `issue:${i.id}`,
      title: `${i.no} ${i.title}（${i.severity}，${i.status}）`,
      detail: overdue ? `要求 ${fmtDate(i.dueDate)} 前答复，已超期` : i.dueDate ? `要求 ${fmtDate(i.dueDate)} 前答复` : "",
    });
  }
  // 对账：应收逾期（提醒业务员和财务）、应付 3 天内到期（提醒财务）
  const finance = users.filter((u) => /老板|财务/.test(u.roles)).map((u) => u.id);
  for (const st of statements) {
    const left = Number(st.amount) - st.payments.reduce((a, p) => a + Number(p.amount), 0);
    if (left <= 0.005 || !st.dueDate) continue;
    const d = dayDiff(st.dueDate, now);
    if (st.partyType === "customer" && d < 0) {
      const c = customers.find((x) => x.id === st.customerId);
      const owners = [...new Set([c?.salesId ?? 0, ...finance].filter(Boolean))];
      out.push({ level: "red", kind: "应收逾期", key: `ar:${st.id}`, title: `${st.no} ${c?.name ?? ""} 还有 ${left.toFixed(2)} 元未收，已过期 ${-d} 天`, detail: `收款日期 ${fmtDateFull(st.dueDate)}`, href: `/finance/statements/${st.id}`, ownerIds: owners, ownerNames: name(owners) });
    }
    if (st.partyType === "supplier" && d <= 3) {
      const sname = suppliers.find((x) => x.id === st.supplierId)?.name ?? "";
      out.push({ level: d < 0 ? "red" : "yel", kind: "应付到期", key: `ap:${st.id}`, title: `${st.no} ${sname} 应付 ${left.toFixed(2)} 元${d < 0 ? `，已过期 ${-d} 天` : d === 0 ? "，今天到期" : `，${d} 天后到期`}`, detail: `付款日期 ${fmtDateFull(st.dueDate)}`, href: `/finance/statements/${st.id}`, ownerIds: finance, ownerNames: name(finance) });
    }
  }

  // 官网新线索：已分配负责人则精准提醒负责人，否则提醒业务员和老板（超 2 小时标红）
  const salesAndBoss = users.filter((u) => /业务|老板/.test(u.roles)).map((u) => u.id);
  for (const inq of inquiries) {
    const h = hours(inq.createdAt);
    const owners = inq.ownerId ? [inq.ownerId] : salesAndBoss;
    out.push({
      level: h >= 2 ? "red" : "yel",
      kind: "官网新线索",
      key: `inquiry:${inq.id}`,
      title: `${inq.no} ${inq.company}（${inq.type}）待联系`,
      detail: `联系人：${inq.contact} ${inq.phone}${h >= 2 ? `，已提交 ${Math.floor(h)} 小时` : ""}`,
      href: "/inquiries?tab=%E6%96%B0%E7%BA%BF%E7%B4%A2",
      ownerIds: owners,
      ownerNames: name(owners),
    });
  }

  // 库存：低于安全库存、临期 / 过期（提醒仓库和老板）
  const keepers = users.filter((u) => /仓库|老板/.test(u.roles)).map((u) => u.id);
  for (const x of safety) {
    const sku = { modelCode: x.modelCode, thickness: x.thickness || null, width: x.width || null, color: x.color || null, unit: x.unit };
    const have = lots.filter((l) => skuKey(l) === skuKey(sku)).reduce((a, l) => a + l.qty, 0);
    if (have < x.minQty) out.push({ level: "yel", kind: "库存不足", key: `low:${skuKey(sku)}`, title: `${skuLabel(sku)} 库存 ${Math.round(have * 100) / 100}${x.unit}，低于安全库存 ${x.minQty}${x.unit}`, detail: "请安排补货", href: `/inventory?q=${encodeURIComponent(x.modelCode)}`, ownerIds: keepers, ownerNames: name(keepers) });
  }
  for (const l of lots) {
    if (!l.expiryDate || l.qty <= 1e-6) continue;
    const d = dayDiff(l.expiryDate, now);
    if (d > EXPIRY_WARN_DAYS) continue;
    out.push({ level: d < 0 ? "red" : "yel", kind: "库存临期", key: `exp:${l.warehouseId}:${skuKey(l)}:${l.batchNo}`, title: `${skuLabel(l)} 批次 ${l.batchNo} 还有 ${Math.round(l.qty * 100) / 100}${l.unit}，${d < 0 ? `已过期 ${-d} 天` : `${d} 天后到期`}`, detail: d < 0 ? "过期胶条不要再发给客户，请处理（报废 / 退供应商）" : "优先安排使用", href: `/inventory?view=lot&q=${encodeURIComponent(l.batchNo)}`, ownerIds: keepers, ownerNames: name(keepers) });
  }

  for (const t of tasks) {
    const left = dayDiff(t.dueDate, now);
    const verifying = t.status === "待验证";
    if (!verifying && left > 3) continue;
    const ownerIds = [verifying ? t.assignedBy : t.ownerId];
    out.push({ key: `task:${t.id}`, kind: "跟进任务", level: left < 0 ? "red" : "yel",
      href: `/tasks?id=${t.id}`, title: `${t.title} · ${t.status}`, detail: `截止 ${fmtDateFull(t.dueDate)}`, ownerIds, ownerNames: name(ownerIds) });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "red" ? -1 : 1));
}

export const KIND_ORDER = ["跟进任务", "订单逾期", "退货逾期未到", "接单未制单", "生产问题", "官网新线索", "应收逾期", "3 天内到期", "客户未确认", "未下采购", "未签收", "应付到期", "库存不足", "库存临期"];

// ---------- 设置 ----------
export type NotifySettings = {
  webhook: string; // 企业微信群机器人地址
  appUrl: string; // 系统网址，用来在消息里放链接
  digestEnabled: boolean;
  digestTime: string; // HH:MM
  urgentEnabled: boolean;
};

const DEFAULTS: NotifySettings = { webhook: "", appUrl: "", digestEnabled: true, digestTime: "08:30", urgentEnabled: true };

export async function getNotifySettings(): Promise<NotifySettings> {
  const rows = await db.setting.findMany({ where: { key: { startsWith: "notify." } } });
  const m = Object.fromEntries(rows.map((r) => [r.key.slice(7), r.value]));
  return {
    webhook: m.webhook ?? DEFAULTS.webhook,
    appUrl: m.appUrl ?? DEFAULTS.appUrl,
    digestEnabled: (m.digestEnabled ?? "1") === "1",
    digestTime: m.digestTime ?? DEFAULTS.digestTime,
    urgentEnabled: (m.urgentEnabled ?? "1") === "1",
  };
}

export async function saveNotifySettings(s: NotifySettings) {
  const pairs: [string, string][] = [
    ["webhook", s.webhook], ["appUrl", s.appUrl], ["digestEnabled", s.digestEnabled ? "1" : "0"], ["digestTime", s.digestTime], ["urgentEnabled", s.urgentEnabled ? "1" : "0"],
  ];
  for (const [k, v] of pairs) await db.setting.upsert({ where: { key: `notify.${k}` }, create: { key: `notify.${k}`, value: v }, update: { value: v } });
}

// ---------- 消息内容（企业微信 markdown） ----------
const link = (appUrl: string, r: Reminder) => (appUrl ? `[${r.title}](${appUrl.replace(/\/$/, "")}${r.href})` : r.title);

export function digestText(list: Reminder[], appUrl: string, now = new Date()) {
  const red = list.filter((r) => r.level === "red").length;
  const lines = [`## 胶条辅料 · 今日提醒 ${fmtDateFull(now)}`, `> 共 <font color="warning">${list.length}</font> 条，其中紧急 <font color="warning">${red}</font> 条`];
  if (!list.length) lines.push("今天没有需要处理的提醒 👍");
  for (const kind of KIND_ORDER) {
    const g = list.filter((r) => r.kind === kind);
    if (!g.length) continue;
    lines.push("", `**${kind}（${g.length}）**`);
    for (const r of g.slice(0, 8)) lines.push(`- ${link(appUrl, r)} · 负责：${r.ownerNames}${r.detail ? `\n  ${r.detail}` : ""}`);
    if (g.length > 8) lines.push(`- ……还有 ${g.length - 8} 条，请到系统查看`);
  }
  if (appUrl) lines.push("", `[打开提醒中心](${appUrl.replace(/\/$/, "")}/reminders)`);
  return truncate(lines.join("\n"));
}

export function urgentText(r: Reminder, appUrl: string) {
  return truncate([`## <font color="warning">紧急提醒 · ${r.kind}</font>`, link(appUrl, r), r.detail ? `> ${r.detail}` : "", `负责：${r.ownerNames}`].filter(Boolean).join("\n"));
}

// 企业微信 markdown 最长 4096 字节
function truncate(s: string) {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= 4000) return s;
  let out = s;
  while (enc.encode(out).length > 3950) out = out.slice(0, -50);
  return out + "\n……（内容太长，已截断，请到系统查看）";
}

/** 发到企业微信群机器人，并记日志 */
export async function sendWecom(content: string, kind: string, dedupeKey?: string) {
  const { webhook } = await getNotifySettings();
  if (!webhook) {
    await db.reminderLog.create({ data: { kind, dedupeKey, content, ok: false, error: "还没有设置企业微信机器人地址" } });
    return { ok: false, error: "还没有设置企业微信机器人地址" };
  }
  try {
    const res = await fetch(webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ msgtype: "markdown", markdown: { content } }), signal: AbortSignal.timeout(10000) });
    const body = await res.json().catch(() => ({}));
    const ok = res.ok && (body.errcode === undefined || body.errcode === 0);
    const error = ok ? null : `HTTP ${res.status} ${body.errmsg ?? ""}`.trim();
    await db.reminderLog.create({ data: { kind, dedupeKey, content, ok, error } });
    return { ok, error };
  } catch (e) {
    const error = e instanceof Error ? e.message : "发送失败";
    await db.reminderLog.create({ data: { kind, dedupeKey, content, ok: false, error } });
    return { ok: false, error };
  }
}

// ---------- 定时任务 ----------
// 紧急提醒只推这几类，并且同一件事只推一次
const URGENT_KINDS = ["接单未制单", "订单逾期", "生产问题", "官网新线索"];

export async function runScheduledReminders(now = new Date()) {
  const s = await getNotifySettings();
  if (!s.webhook) return;
  const hm = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit" });
  const today = now.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });

  // 每日汇总：到点后发一次（服务器在那个时间点重启过也会补发）
  if (s.digestEnabled && hm >= s.digestTime) {
    const sent = await db.reminderLog.findFirst({ where: { kind: "每日汇总", dedupeKey: `digest:${today}`, ok: true } });
    if (!sent) await sendWecom(digestText(await computeReminders(now), s.appUrl, now), "每日汇总", `digest:${today}`);
  }

  // 紧急提醒：工作时间 8:00–20:00 内，新出现的才推
  if (s.urgentEnabled && hm >= "08:00" && hm <= "20:00") {
    const list = (await computeReminders(now)).filter((r) => r.level === "red" && URGENT_KINDS.includes(r.kind));
    for (const r of list) {
      // 逾期每天提醒一次；其他同一件事只提醒一次
      const key = r.kind === "订单逾期" ? `${r.key}:${today}` : r.key;
      const done = await db.reminderLog.findFirst({ where: { dedupeKey: key, ok: true } });
      if (!done) await sendWecom(urgentText(r, s.appUrl), "紧急提醒", key);
    }
  }
}
