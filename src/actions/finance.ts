"use server";
import type { Prisma } from "@prisma/client";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCost } from "@/lib/auth";
import { addDays, dayKey, parseDay } from "@/lib/dates";
import { customerCandidates, supplierCandidates, suggestRebate, type Party } from "@/lib/finance";
import { withLock } from "@/lib/mutex";
import { lockKeys } from "@/lib/dbLock";
import { nextCode, parseTailSeq } from "@/lib/seq";
import { cents, sumMoney } from "@/lib/money";
import { recordAudit } from "@/lib/audit";

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const num = (f: FormData, k: string) => {
  const v = s(f, k);
  if (v == null) return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

function readAmount(f: FormData) {
  const raw = s(f, "amount");
  if (!raw || !/^-?\d{1,13}(?:\.\d{1,8})?$/.test(raw)) return null;
  const amount = cents(raw);
  return amount.abs().lt("10000000000000") ? amount : null;
}

async function guard(path: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    unstable_rethrow(e);
    redirect(`${path}${path.includes("?") ? "&" : "?"}err=${encodeURIComponent(e instanceof Error ? e.message : "操作失败")}`);
  }
  revalidatePath(path.split("?")[0]);
  revalidatePath("/finance");
}

async function recalc(statementId: number, tx: Prisma.TransactionClient) {
  const lines = await tx.statementLine.findMany({ where: { statementId } });
  await tx.statement.update({ where: { id: statementId }, data: { amount: sumMoney(lines.map((l) => l.amount)) } });
}

async function draft(id: number, tx: Prisma.TransactionClient) {
  const st = await tx.statement.findUniqueOrThrow({ where: { id } });
  if (st.status !== "草稿") throw new Error(`对账单是"${st.status}"状态，要先"撤回修改"才能改明细`);
  return st;
}

/** 生成对账单：把期间内还没对账的发货（或到货）全部拉进来，草稿状态下可以再删改 */
export async function createStatement(f: FormData) {
  let id = 0;
  const party = (s(f, "party") === "supplier" ? "supplier" : "customer") as Party;
  const partyId = num(f, "partyId");
  const back = `/finance/statements/new?party=${party}${partyId ? `&id=${partyId}` : ""}`;
  await guard(back, async () => {
    const u = await requireCost();
    const start = s(f, "start");
    const end = s(f, "end");
    if (!partyId || !start || !end) throw new Error(`请选择${party === "customer" ? "客户" : "供应商"}和对账期间`);
    const from = parseDay(start);
    const to = new Date(parseDay(end).getTime() + 86400000 - 1);
    if (from > to) throw new Error("开始日期不能晚于结束日期");
    const orderNos = (s(f, "orderNos") ?? "").split(/[\s,，、]+/).filter(Boolean);
    id = await db.$transaction(async tx => {
      await lockKeys(tx, `statement-party:${party}:${partyId}`);
      const lines = party === "customer" ? await customerCandidates(partyId, from, to, orderNos, tx) : await supplierCandidates(partyId, from, to, tx);
      if (!lines.length) throw new Error("这段时间没有还没对账的" + (party === "customer" ? "发货" : "到货") + "记录");
      let due: Date;
      if (party === "customer") {
        const c = await tx.customer.findUniqueOrThrow({ where: { id: partyId } });
        due = addDays(parseDay(end), c.termDays ?? (c.settlement === "月结" ? 30 : 0));
      } else due = addDays(parseDay(end), 30);
      const ym = dayKey(parseDay(end)).slice(2, 7).replace("-", "");
      const prefix = `ST-${party === "customer" ? "C" : "S"}${ym}-`;
      const no = await nextCode(prefix, 2, async (t) => {
        const last = await t.statement.findFirst({ where: { no: { startsWith: prefix } }, orderBy: { no: "desc" }, select: { no: true } });
        return parseTailSeq(last?.no, prefix);
      }, tx);
      const st = await tx.statement.create({
        data: {
          no, partyType: party, customerId: party === "customer" ? partyId : null, supplierId: party === "supplier" ? partyId : null,
          periodStart: from, periodEnd: to, dueDate: due, userId: u.id, note: orderNos.length ? `按单对账：${orderNos.join("、")}` : null,
          amount: sumMoney(lines.map((l) => l.amount)),
          lines: { create: lines.map((l, i) => ({ type: l.type, date: l.date, orderId: l.orderId, orderNo: l.orderNo, shipmentItemId: l.shipmentItemId, purchaseItemId: l.purchaseItemId, purchaseReceiptId: l.purchaseReceiptId, description: l.description, qty: l.qty, unit: l.unit, unitPrice: l.unitPrice, amount: l.amount, sort: i })) },
        },
      });
      return st.id;
    });
  });
  redirect(`/finance/statements/${id}`);
}

export async function removeLine(lineId: number) {
  const l = await db.statementLine.findUniqueOrThrow({ where: { id: lineId } });
  await guard(`/finance/statements/${l.statementId}`, async () => {
    await requireCost();
    await db.$transaction(async tx => {
      await lockKeys(tx, `statement:${l.statementId}`);
      await draft(l.statementId, tx);
      await tx.statementLine.delete({ where: { id: lineId } });
      await recalc(l.statementId, tx);
    });
  });
}

/** 加一行调整：运费、返点、其他（金额可正可负） */
export async function addAdjustment(statementId: number, f: FormData) {
  await guard(`/finance/statements/${statementId}`, async () => {
    await requireCost();
    await db.$transaction(async tx => {
      await lockKeys(tx, `statement:${statementId}`);
      await draft(statementId, tx);
      const amount = readAmount(f);
      const description = s(f, "description");
      if (amount == null || amount.isZero() || !description) throw new Error("请填写说明和金额（扣减填负数）");
      const count = await tx.statementLine.count({ where: { statementId } });
      await tx.statementLine.create({ data: { statementId, type: s(f, "type") ?? "调整", date: new Date(), description, amount, sort: count } });
      await recalc(statementId, tx);
    });
  });
}

/** 按供应商的返点规则，自动算出返点并加一行 */
export async function addRebate(statementId: number) {
  await guard(`/finance/statements/${statementId}`, async () => {
    await requireCost();
    await db.$transaction(async tx => {
      await lockKeys(tx, `statement:${statementId}`);
      const st = await draft(statementId, tx);
      if (st.partyType !== "supplier" || !st.supplierId) throw new Error("只有供应商对账单有返点");
      const sup = await tx.supplier.findUniqueOrThrow({ where: { id: st.supplierId } });
      const lines = await tx.statementLine.findMany({ where: { statementId } });
      if (lines.some((l) => l.type === "返点")) throw new Error("已经有返点行了，要重算请先删掉");
      const total = Number(sumMoney(lines.filter((l) => l.type === "到货").map((l) => l.amount)));
      const sug = suggestRebate(sup.rebateRule, total);
      if (!sug) throw new Error("这个供应商没有设置返点规则，或规则格式识别不了，请手工加一行");
      if (!sug.rebate) throw new Error(sug.text);
      await tx.statementLine.create({ data: { statementId, type: "返点", date: new Date(), description: `月度返点：${sug.text}`, amount: -sug.rebate, sort: lines.length } });
      await recalc(statementId, tx);
    });
  });
}

export async function updateStatementMeta(id: number, f: FormData) {
  await guard(`/finance/statements/${id}`, async () => {
    await requireCost();
    await db.statement.update({ where: { id }, data: { dueDate: s(f, "dueDate") ? parseDay(s(f, "dueDate")!) : null, note: s(f, "note") } });
  });
}

/**
 * 状态：草稿 → 已发送（发给客户 / 供应商核对）→ 已确认
 *       已发送 / 已确认 → 草稿（撤回修改，没有收付款时）；没有收付款和发票时可以作废（明细释放，可重新对账）
 */
export async function setStatementStatus(id: number, to: string, f: FormData) {
  await guard(`/finance/statements/${id}`, async () => {
    const u = await requireCost();
    await db.$transaction(async tx => {
      await lockKeys(tx, `statement:${id}`);
      const st = await tx.statement.findUniqueOrThrow({ where: { id }, include: { lines: true, payments: true, invoices: true } });
      const ok: Record<string, string[]> = { 草稿: ["已发送", "已作废"], 已发送: ["已确认", "草稿", "已作废"], 已确认: ["草稿", "已作废"], 已作废: [] };
      if (!ok[st.status]?.includes(to)) throw new Error(`"${st.status}"不能变成"${to}"`);
      if (to === "已发送" && !st.lines.length) throw new Error("对账单没有明细");
      if ((to === "草稿" || to === "已作废") && st.payments.length) throw new Error(`已经登记了${st.partyType === "customer" ? "收款" : "付款"}，不能${to === "草稿" ? "撤回修改" : "作废"}。请先删除收付款记录`);
      if (to === "已作废" && st.invoices.length) throw new Error("已经登记了发票，不能作废。请先删除发票记录");
      await tx.statement.update({
        where: { id },
        data: {
          status: to,
          ...(to === "已发送" ? { sentAt: new Date() } : {}),
          ...(to === "已确认" ? { confirmedAt: new Date(), confirmedBy: s(f, "confirmedBy") ?? "对方" } : {}),
          ...(to === "草稿" ? { confirmedAt: null, confirmedBy: null } : {}),
        },
      });
      if (to === "已作废" || to === "草稿") {
        await recordAudit({ user: u, action: to === "已作废" ? "statement.void" : "statement.reopen", entityType: "statement", entityId: id, summary: `对账单 ${st.no} 状态变更为 ${to}` }, tx);
      }
    });
  });
}

// ---------- 发票 ----------
export async function addInvoice(statementId: number, f: FormData) {
  await guard(`/finance/statements/${statementId}`, async () => {
    const u = await requireCost();
    await db.$transaction(async tx => {
      await lockKeys(tx, `statement:${statementId}`);
      const st = await tx.statement.findUniqueOrThrow({ where: { id: statementId } });
      if (st.status === "已作废") throw new Error("对账单已作废");
      const amount = readAmount(f);
      const invoiceNo = s(f, "invoiceNo");
      if (!invoiceNo || !amount || amount.lte(0)) throw new Error("请填写发票号和正数金额");
      await tx.invoice.create({
        data: {
          direction: st.partyType === "customer" ? "开出" : "收到", partyType: st.partyType, customerId: st.customerId, supplierId: st.supplierId, statementId,
          invoiceNo, kind: s(f, "kind") ?? "增值税专用发票", date: parseDay(s(f, "date") ?? dayKey(new Date())), amount, note: s(f, "note"), userId: u.id,
        },
      });
    });
  });
}

export async function deleteInvoice(id: number) {
  const inv = await db.invoice.findUniqueOrThrow({ where: { id } });
  await guard(inv.statementId ? `/finance/statements/${inv.statementId}` : "/finance", async () => {
    await requireCost();
    await db.invoice.delete({ where: { id } });
  });
}

// ---------- 收付款 ----------
/** 登记收款 / 付款。可以对应到某张对账单，也可以先作为预收 / 预付 */
export async function addPayment(f: FormData) {
  const statementId = num(f, "statementId");
  const back = s(f, "back") ?? (statementId ? `/finance/statements/${statementId}` : "/finance/payments");
  await guard(back, async () => {
    const u = await requireCost();
    const amount = readAmount(f);
    if (!amount || amount.lte(0)) throw new Error("请填写金额");
    let party = (s(f, "party") === "supplier" ? "supplier" : "customer") as Party;
    let customerId = party === "customer" ? num(f, "partyId") : null;
    let supplierId = party === "supplier" ? num(f, "partyId") : null;
    if (statementId) {
      await withLock(`statement:${statementId}`, () =>
        db.$transaction(async (tx) => {
          await lockKeys(tx, `statement:${statementId}`);
          const st = await tx.statement.findUniqueOrThrow({ where: { id: statementId } });
          if (st.status === "已作废") throw new Error("对账单已作废");
          if (st.status === "草稿") throw new Error("对账单还是草稿，请先发给对方核对");
          party = st.partyType as Party;
          customerId = st.customerId;
          supplierId = st.supplierId;
          const paid = sumMoney((await tx.payment.findMany({ where: { statementId } })).map((x) => x.amount));
          const left = st.amount.minus(paid);
          if (amount.gt(left)) throw new Error(`金额超过未${party === "customer" ? "收" : "付"}的 ${left} 元。多出的部分请到"收付款记录"登记为预${party === "customer" ? "收" : "付"}款`);
          await tx.payment.create({
            data: {
              direction: party === "customer" ? "收款" : "付款", partyType: party, customerId, supplierId, statementId,
              date: parseDay(s(f, "date") ?? dayKey(new Date())), amount, method: s(f, "method") ?? "银行转账", note: s(f, "note"), userId: u.id,
            },
          });
        }),
      );
      return;
    }
    if (!customerId && !supplierId) throw new Error(`请选择${party === "customer" ? "客户" : "供应商"}`);
    await db.payment.create({
      data: {
        direction: party === "customer" ? "收款" : "付款", partyType: party, customerId, supplierId, statementId,
        date: parseDay(s(f, "date") ?? dayKey(new Date())), amount, method: s(f, "method") ?? "银行转账", note: s(f, "note"), userId: u.id,
      },
    });
  });
}

export async function deletePayment(id: number, back: string) {
  await guard(back, async () => {
    const u = await requireCost();
    const p = await db.payment.delete({ where: { id } });
    await recordAudit({ user: u, action: "payment.delete", entityType: "payment", entityId: id, summary: `删除${p.direction}记录 ${p.amount} 元` });
  });
}

/** 把预收 / 预付款对应到对账单 */
export async function allocatePayment(paymentId: number, f: FormData) {
  const back = s(f, "back") ?? "/finance/payments";
  await guard(back, async () => {
    await requireCost();
    const statementId = num(f, "statementId");
    if (!statementId) throw new Error("请选择对账单");
    await withLock(`statement:${statementId}`, () =>
      db.$transaction(async (tx) => {
        await lockKeys(tx, `statement:${statementId}`, `payment:${paymentId}`);
        const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
        if (p.statementId) throw new Error("这笔款已经对应到对账单了");
        const st = await tx.statement.findUniqueOrThrow({ where: { id: statementId } });
        if (st.partyType !== p.partyType || st.customerId !== p.customerId || st.supplierId !== p.supplierId) throw new Error("对账单和这笔款不是同一个客户 / 供应商");
        if (!["已发送", "已确认"].includes(st.status)) throw new Error("只能对应到已发送或已确认的对账单");
        const paid = sumMoney((await tx.payment.findMany({ where: { statementId } })).map((x) => x.amount));
        const left = st.amount.minus(paid);
        if (left.lte(0)) throw new Error("这张对账单已经结清了");
        if (p.amount.gt(left)) {
          // 预收款比未收金额多：拆成两笔，多出的继续留作预收
          await tx.payment.update({ where: { id: paymentId }, data: { statementId, amount: left, note: [p.note, `（从 ${p.amount} 元预收款中抵扣）`].filter(Boolean).join("") } });
          await tx.payment.create({ data: { direction: p.direction, partyType: p.partyType, customerId: p.customerId, supplierId: p.supplierId, date: p.date, method: p.method, amount: p.amount.minus(left), note: `${p.note ?? "预收款"}（抵扣 ${st.no} 后剩余）`, userId: p.userId } });
        } else {
          await tx.payment.update({ where: { id: paymentId }, data: { statementId } });
        }
      }),
    );
  });
}
