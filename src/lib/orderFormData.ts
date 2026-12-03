import "server-only";
import { db } from "./db";
import type { SeriesPriceInfo } from "./pricing";

export type FormSeries = SeriesPriceInfo & { name: string; supplier: string; modelRange: string | null };
export type FormSpec = {
  id: number; code: string; modelCode: string; seriesId: number | null; thickness: number | null;
  width: number | null; color: string | null; unit: string; metersPerRoll: number | null;
  substituteId: number | null; useConditions: string | null;
  aliases: { partyId: number; alias: string }[];
};
export type FormCustomer = {
  id: number;
  name: string;
  settlement: string;
  taxIncluded: boolean;
  salesId: number | null;
  factories: { id: number; name: string }[];
  markups: Record<number, number>;
  schemes: { id: number; code: string; modelCode: string; thickness: number | null; width: number | null; color: string | null; fabric: string }[];
  recent: { modelCode: string; seriesId: number | null; thickness: number | null; width: number | null; color: string | null; price: number; unit: string; date: string; orderNo: string }[];
};

export async function loadOrderFormData(canSeeCost: boolean) {
  const [series, customers, users, suppliers, specs] = await Promise.all([
    db.productSeries.findMany({ where: { active: true }, include: { prices: true, fullWidths: true, supplier: true }, orderBy: { id: "asc" } }),
    db.customer.findMany({
      include: {
        factories: { include: { factory: true } },
        markups: true,
        schemes: { where: { active: true } },
        orders: {
          where: { status: { not: "已取消" } },
          orderBy: { receivedAt: "desc" },
          take: 30,
          include: { items: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    db.user.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    db.supplier.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true } }),
    db.productSpec.findMany({ where: { active: true }, orderBy: { code: "asc" }, include: {
      aliases: { where: { partyType: "customer" }, orderBy: { id: "asc" }, select: { partyId: true, alias: true } },
    } }),
  ]);

  const fSeries: FormSeries[] = series.map((s) => ({
    id: s.id, name: s.name, supplier: s.supplier.name, pricingUnit: s.pricingUnit, minWidth: s.minWidth,
    metersPerRoll: s.metersPerRoll, defaultMarkup: s.defaultMarkup,
    prices: s.prices.map((p) => ({ thickness: p.thickness, width: p.width, priceTax: Number(p.priceTax), priceNoTax: p.priceNoTax == null ? null : Number(p.priceNoTax) })),
    fullWidths: s.fullWidths.map((f) => ({ thickness: f.thickness, pricePerSqm: Number(f.pricePerSqm) })),
    modelRange: s.modelRange,
  }));

  const fCustomers: FormCustomer[] = customers.map((c) => {
    // 最近成交：同型号+规格+颜色只取最新一次
    const seen = new Set<string>();
    const recent: FormCustomer["recent"] = [];
    for (const o of c.orders) {
      for (const it of o.items) {
        const k = `${it.modelCode}|${it.thickness}|${it.width}|${it.color}`;
        if (seen.has(k)) continue;
        seen.add(k);
        recent.push({ modelCode: it.modelCode, seriesId: it.seriesId, thickness: it.thickness, width: it.width, color: it.color, price: Number(it.price), unit: it.unit, date: o.receivedAt.toISOString().slice(0, 10), orderNo: o.no });
      }
    }
    return {
      id: c.id, name: c.name, settlement: c.settlement, taxIncluded: c.taxIncluded, salesId: c.salesId,
      factories: c.factories.map((f) => ({ id: f.factory.id, name: f.factory.name })),
      markups: Object.fromEntries(c.markups.map((m) => [m.seriesId, m.markup])),
      schemes: c.schemes.map((s) => ({ id: s.id, code: s.code, modelCode: s.modelCode, thickness: s.thickness, width: s.width, color: s.color, fabric: s.fabric })),
      recent: recent.slice(0, 8),
    };
  });

  // 没有成本权限的人：页面里不下发原始价格表价，只下发"已乘默认系数"的建议售价，
  // 客户专属系数换算成相对默认系数的比例，算出来的建议价不变
  if (!canSeeCost) {
    for (const s of fSeries) {
      const k = s.defaultMarkup;
      s.prices = s.prices.map((p) => ({ ...p, priceTax: Number(p.priceTax) * k, priceNoTax: p.priceNoTax == null ? null : Number(p.priceNoTax) * k }));
      s.fullWidths = s.fullWidths.map((f) => ({ ...f, pricePerSqm: Number(f.pricePerSqm) * k }));
      for (const c of fCustomers) if (c.markups[s.id]) c.markups[s.id] = c.markups[s.id] / k;
      s.defaultMarkup = 1;
    }
  }
  return { series: fSeries, customers: fCustomers, suppliers, specs: specs.filter(x => fSeries.some(s => s.id === x.seriesId)) as FormSpec[], users: users.map((u) => ({ id: u.id, name: u.name, roles: u.roles })) };
}
