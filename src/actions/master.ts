"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireUser, requireCost, requireAdmin } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  return v == null ? null : Number(v);
};

// ---------- 产品与价格 ----------
export async function updatePrice(id: number, f: FormData) {
  const u = await requireCost();
  const old = await db.priceEntry.findUniqueOrThrow({ where: { id } });
  const priceTax = n(f, "priceTax");
  const priceNoTax = n(f, "priceNoTax");
  if (priceTax == null || priceTax <= 0) return;
  if (old.priceTax.eq(priceTax) && (old.priceNoTax?.eq(priceNoTax ?? -1) ?? priceNoTax === null)) return;
  await db.$transaction([
    db.priceEntry.update({ where: { id }, data: { priceTax, priceNoTax } }),
    db.priceChange.create({ data: { priceEntryId: id, oldPriceTax: old.priceTax, newPriceTax: priceTax, oldPriceNoTax: old.priceNoTax, newPriceNoTax: priceNoTax, userId: u.id } }),
  ]);
  await recordAudit({ user: u, action: "price.update", entityType: "product", entityId: old.seriesId, summary: `调价：含税 ${old.priceTax} → ${priceTax}，不含税 ${old.priceNoTax ?? "—"} → ${priceNoTax ?? "—"}` });
  revalidatePath(`/products/${old.seriesId}`);
}

/** 整个系列按比例调价（如供应商统一涨价 5%） */
export async function adjustSeriesPrices(seriesId: number, f: FormData) {
  const u = await requireCost();
  const pct = n(f, "pct");
  if (!pct) return;
  const k = 1 + pct / 100;
  const rows = await db.priceEntry.findMany({ where: { seriesId } });
  await db.$transaction(
    rows.flatMap((p) => [
      db.priceEntry.update({ where: { id: p.id }, data: { priceTax: p.priceTax.times(k).toDecimalPlaces(3), priceNoTax: p.priceNoTax == null ? null : p.priceNoTax.times(k).toDecimalPlaces(3) } }),
      db.priceChange.create({ data: { priceEntryId: p.id, oldPriceTax: p.priceTax, newPriceTax: p.priceTax.times(k).toDecimalPlaces(3), oldPriceNoTax: p.priceNoTax, newPriceNoTax: p.priceNoTax == null ? null : p.priceNoTax.times(k).toDecimalPlaces(3), userId: u.id } }),
    ]),
  );
  revalidatePath(`/products/${seriesId}`);
}

// ---------- 客户 / 工厂 ----------
export async function createCustomer(f: FormData) {
  await requireUser();
  const name = s(f, "name");
  if (!name) throw new Error("请填写客户名称");
  const c = await db.customer.create({
    data: {
      name, settlement: s(f, "settlement") ?? "月结", termDays: n(f, "termDays"), taxIncluded: f.get("taxIncluded") !== "0",
      salesId: n(f, "salesId"), note: s(f, "note"),
      contacts: s(f, "contactName") ? { create: { name: s(f, "contactName")!, phone: s(f, "contactPhone"), wechat: s(f, "contactWechat") } } : undefined,
    },
  });
  redirect(`/customers/${c.id}`);
}

export async function updateCustomer(id: number, f: FormData) {
  await requireUser();
  await db.customer.update({
    where: { id },
    data: { name: s(f, "name") ?? undefined, settlement: s(f, "settlement") ?? "月结", termDays: n(f, "termDays"), taxIncluded: f.get("taxIncluded") !== "0", salesId: n(f, "salesId"), invoiceInfo: s(f, "invoiceInfo"), note: s(f, "note") },
  });
  revalidatePath(`/customers/${id}`);
}

export async function addContact(customerId: number, f: FormData) {
  await requireUser();
  const name = s(f, "name");
  if (name) await db.customerContact.create({ data: { customerId, name, phone: s(f, "phone"), wechat: s(f, "wechat"), title: s(f, "title") } });
  revalidatePath(`/customers/${customerId}`);
}

export async function deleteContact(id: number) {
  await requireUser();
  const c = await db.customerContact.delete({ where: { id } });
  revalidatePath(`/customers/${c.customerId}`);
}

export async function addFactory(customerId: number, f: FormData) {
  await requireUser();
  const existing = n(f, "factoryId");
  if (existing) {
    await db.customerFactory.upsert({ where: { customerId_factoryId: { customerId, factoryId: existing } }, create: { customerId, factoryId: existing }, update: {} });
  } else if (s(f, "name")) {
    await db.factory.create({ data: { name: s(f, "name")!, address: s(f, "address"), contact: s(f, "contact"), phone: s(f, "phone"), customers: { create: { customerId } } } });
  }
  revalidatePath(`/customers/${customerId}`);
}

export async function unlinkFactory(customerId: number, factoryId: number) {
  await requireUser();
  await db.customerFactory.delete({ where: { customerId_factoryId: { customerId, factoryId } } });
  revalidatePath(`/customers/${customerId}`);
}

export async function setCustomerMarkup(customerId: number, f: FormData) {
  await requireCost();
  const seriesId = n(f, "seriesId");
  const markup = n(f, "markup");
  if (!seriesId) return;
  if (!markup) await db.customerMarkup.deleteMany({ where: { customerId, seriesId } });
  else await db.customerMarkup.upsert({ where: { customerId_seriesId: { customerId, seriesId } }, create: { customerId, seriesId, markup }, update: { markup } });
  revalidatePath(`/customers/${customerId}`);
}

export async function deleteCustomerMarkup(customerId: number, seriesId: number) {
  await requireCost();
  await db.customerMarkup.delete({ where: { customerId_seriesId: { customerId, seriesId } } });
  revalidatePath(`/customers/${customerId}`);
}

// ---------- 供应商 ----------
export async function saveSupplier(id: number | null, f: FormData) {
  const me = await requireUser();
  const data = {
    name: s(f, "name") ?? "未命名供应商",
    contact: s(f, "contact"),
    phone: s(f, "phone"),
    address: s(f, "address"),
    settlement: s(f, "settlement") ?? "月结",
    ...(me.canSeeCost ? { rebateRule: s(f, "rebateRule") } : {}),
    shippingRule: s(f, "shippingRule"),
    note: s(f, "note"),
  };
  if (id) await db.supplier.update({ where: { id }, data });
  else await db.supplier.create({ data });
  revalidatePath("/suppliers");
  redirect("/suppliers");
}

// ---------- 测试项目库 ----------
export async function addTestItem(f: FormData) {
  await requireUser();
  const name = s(f, "name");
  if (name) await db.testItem.create({ data: { name, category: s(f, "category") ?? "其他", standard: s(f, "standard"), unit: s(f, "unit"), sort: 999 } });
  revalidatePath("/test-items");
}

export async function toggleTestItem(id: number) {
  await requireUser();
  const t = await db.testItem.findUniqueOrThrow({ where: { id } });
  await db.testItem.update({ where: { id }, data: { active: !t.active } });
  revalidatePath("/test-items");
}

// ---------- 账号 ----------
export async function createUser(f: FormData) {
  const me = await requireAdmin();
  const name = s(f, "name");
  const phone = s(f, "phone");
  const password = s(f, "password");
  const roles = f.getAll("roles").map(String).join(",");
  if (!name || !phone || !password || !roles) throw new Error("请填写姓名、手机号、初始密码，并至少选一个角色");
  const created = await db.user.create({ data: { name, phone, roles, passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } });
  await recordAudit({ user: me, action: "user.create", entityType: "user", entityId: created.id, summary: `新建账号 ${name}（${phone}），角色：${roles}` });
  revalidatePath("/users");
}

export async function updateUserRoles(id: number, f: FormData) {
  const me = await requireAdmin();
  const roles = f.getAll("roles").map(String).join(",");
  if (roles) {
    const target = await db.user.update({ where: { id }, data: { roles } });
    await recordAudit({ user: me, action: "user.updateRoles", entityType: "user", entityId: id, summary: `修改 ${target.name} 角色为：${roles}` });
  }
  revalidatePath("/users");
}

export async function toggleUser(id: number) {
  const me = await requireAdmin();
  if (me.id === id) return;
  const u = await db.user.findUniqueOrThrow({ where: { id } });
  await db.user.update({ where: { id }, data: { active: !u.active } });
  await recordAudit({ user: me, action: u.active ? "user.disable" : "user.enable", entityType: "user", entityId: id, summary: `${u.active ? "停用" : "启用"}账号 ${u.name}` });
  revalidatePath("/users");
}

// ---------- 删除 / 编辑（客户、工厂） ----------
/** 删除客户：有业务记录的不能删，避免订单、对账对不上 */
export async function deleteCustomer(id: number) {
  await requireAdmin();
  const [orders, experiments, issues, statements, payments, schemes] = await Promise.all([
    db.order.count({ where: { customerId: id } }), db.experiment.count({ where: { customerId: id } }), db.issue.count({ where: { customerId: id } }),
    db.statement.count({ where: { customerId: id } }), db.payment.count({ where: { customerId: id } }), db.scheme.count({ where: { customerId: id } }),
  ]);
  const used = [[orders, "订单"], [experiments, "实验"], [schemes, "方案"], [issues, "生产问题"], [statements, "对账单"], [payments, "收款"]].filter(([c]) => c).map(([c, l]) => `${c} 条${l}`);
  if (used.length) redirect(`/customers/${id}?err=${encodeURIComponent(`这个客户已有 ${used.join("、")}，不能删除（删了历史记录会对不上）。如果不再合作，可以在备注里注明`)}`);
  await db.customer.delete({ where: { id } });
  revalidatePath("/customers");
  redirect(`/customers?msg=${encodeURIComponent("客户已删除")}`);
}

export async function updateFactory(id: number, back: string, f: FormData) {
  await requireUser();
  const name = s(f, "name");
  if (!name) redirect(`${back}?err=${encodeURIComponent("工厂名称不能为空")}`);
  await db.factory.update({ where: { id }, data: { name: name!, address: s(f, "address"), contact: s(f, "contact"), phone: s(f, "phone") } });
  revalidatePath(back);
  redirect(`${back}?msg=${encodeURIComponent(`已保存工厂：${name}`)}`);
}

export async function deleteFactory(id: number, back: string) {
  await requireAdmin();
  const [orders, issues] = await Promise.all([db.order.count({ where: { factoryId: id } }), db.issue.count({ where: { factoryId: id } })]);
  if (orders || issues) redirect(`${back}?err=${encodeURIComponent(`这个工厂已用在 ${orders} 张订单${issues ? `、${issues} 个生产问题` : ""}里，不能删除`)}`);
  await db.factory.delete({ where: { id } });
  revalidatePath(back);
  redirect(`${back}?msg=${encodeURIComponent("工厂已删除")}`);
}
