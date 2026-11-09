"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireUser, requireCost, requireAdmin } from "@/lib/auth";

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || null;
};
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  return v == null ? null : Number(v);
};

// ---------- 产品与价格 ----------
export async function updateModel(id: number, f: FormData) {
  await requireUser();
  const m = await db.productModel.update({
    where: { id },
    data: { fabric: s(f, "fabric"), color: s(f, "color"), temperature: s(f, "temperature"), performance: s(f, "performance"), note: s(f, "note") },
  });
  revalidatePath(`/products/${m.seriesId}`);
}

export async function updatePrice(id: number, f: FormData) {
  const u = await requireCost();
  const old = await db.priceEntry.findUniqueOrThrow({ where: { id } });
  const priceTax = n(f, "priceTax");
  const priceNoTax = n(f, "priceNoTax");
  if (priceTax == null || priceTax <= 0) return;
  if (priceTax === old.priceTax && priceNoTax === old.priceNoTax) return;
  await db.$transaction([
    db.priceEntry.update({ where: { id }, data: { priceTax, priceNoTax } }),
    db.priceChange.create({ data: { priceEntryId: id, oldPriceTax: old.priceTax, newPriceTax: priceTax, oldPriceNoTax: old.priceNoTax, newPriceNoTax: priceNoTax, userId: u.id } }),
  ]);
  revalidatePath(`/products/${old.seriesId}`);
}

/** 整个系列按比例调价（如供应商统一涨价 5%） */
export async function adjustSeriesPrices(seriesId: number, f: FormData) {
  const u = await requireCost();
  const pct = n(f, "pct");
  if (!pct) return;
  const k = 1 + pct / 100;
  const rows = await db.priceEntry.findMany({ where: { seriesId } });
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  await db.$transaction(
    rows.flatMap((p) => [
      db.priceEntry.update({ where: { id: p.id }, data: { priceTax: r3(p.priceTax * k), priceNoTax: p.priceNoTax == null ? null : r3(p.priceNoTax * k) } }),
      db.priceChange.create({ data: { priceEntryId: p.id, oldPriceTax: p.priceTax, newPriceTax: r3(p.priceTax * k), oldPriceNoTax: p.priceNoTax, newPriceNoTax: p.priceNoTax == null ? null : r3(p.priceNoTax * k), userId: u.id } }),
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
  await requireUser();
  const data = { name: s(f, "name") ?? "未命名供应商", contact: s(f, "contact"), phone: s(f, "phone"), address: s(f, "address"), settlement: s(f, "settlement") ?? "月结", rebateRule: s(f, "rebateRule"), shippingRule: s(f, "shippingRule"), note: s(f, "note") };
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
  await requireAdmin();
  const name = s(f, "name");
  const phone = s(f, "phone");
  const password = s(f, "password");
  const roles = f.getAll("roles").map(String).join(",");
  if (!name || !phone || !password || !roles) throw new Error("请填写姓名、手机号、初始密码，并至少选一个角色");
  await db.user.create({ data: { name, phone, roles, passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } });
  revalidatePath("/users");
}

export async function updateUserRoles(id: number, f: FormData) {
  await requireAdmin();
  const roles = f.getAll("roles").map(String).join(",");
  if (roles) await db.user.update({ where: { id }, data: { roles } });
  revalidatePath("/users");
}

export async function toggleUser(id: number) {
  const me = await requireAdmin();
  if (me.id === id) return;
  const u = await db.user.findUniqueOrThrow({ where: { id } });
  await db.user.update({ where: { id }, data: { active: !u.active } });
  revalidatePath("/users");
}
