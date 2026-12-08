import { Decimal } from "@prisma/client/runtime/index-browser";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { cents, decimal } from "@/lib/money";
import { amountOf, lookupListPrice, toMeters, type SeriesPriceInfo } from "@/lib/pricing";
import { parseId } from "@/lib/params";
import { formatModelRange } from "@/lib/productTaxonomy";

export const dynamic = "force-dynamic";

const numParam = (v: string | null): number | null => {
  if (v == null || !v.trim()) return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

/**
 * 服务端受控的快速查价 / 试算接口：
 *  - 复用 pricing.ts 纯函数（精确查表 / 最小计价宽度 / 非标宽度整幅价推算 / 盘米换算）
 *  - 结合客户专属系数与最近历史成交价
 *  - 严格按 RBAC 裁剪：非成本角色仅返回建议售价与参考总额，绝不泄露价格表原价、整幅成本价、系数与毛利
 */
export async function GET(req: Request) {
  const u = await getUser();
  if (!u) return Response.json({ error: "请先登录" }, { status: 401 });

  const sp = new URL(req.url).searchParams;
  const seriesId = parseId(sp.get("seriesId"));
  if (!seriesId) return Response.json({ error: "缺少有效的系列 ID" }, { status: 400 });

  const series = await db.productSeries.findUnique({
    where: { id: seriesId },
    include: {
      supplier: { select: { id: true, name: true } },
      prices: { orderBy: [{ thickness: "asc" }, { width: "asc" }] },
      fullWidths: { orderBy: { thickness: "asc" } },
    },
  });
  if (!series) return Response.json({ error: "产品系列不存在" }, { status: 404 });

  const customerId = parseId(sp.get("customerId"));
  const thicknessParam = numParam(sp.get("thickness"));
  const widthParam = numParam(sp.get("width"));
  const qty = Math.max(0, numParam(sp.get("qty")) ?? 100);
  const unitParam = sp.get("unit")?.trim();
  const unit =
    series.pricingUnit === "平方米"
      ? "平方米"
      : unitParam === "盘" || unitParam === "米"
        ? unitParam
        : "米";
  const modelCodeParam = sp.get("modelCode")?.trim().toUpperCase() || null;

  const [customer, customerMarkup, lastOrderItem] = await Promise.all([
    customerId
      ? db.customer.findUnique({
          where: { id: customerId },
          select: { id: true, name: true, taxIncluded: true, settlement: true },
        })
      : Promise.resolve(null),
    customerId
      ? db.customerMarkup.findUnique({
          where: { customerId_seriesId: { customerId, seriesId } },
        })
      : Promise.resolve(null),
    customerId
      ? db.orderItem.findFirst({
          where: {
            order: { customerId, status: { not: "已取消" } },
            OR: [
              { seriesId },
              ...(modelCodeParam ? [{ modelCode: { equals: modelCodeParam, mode: "insensitive" as const } }] : []),
            ],
            ...(thicknessParam != null ? { thickness: thicknessParam } : {}),
            ...(series.pricingUnit === "米" && widthParam != null ? { width: widthParam } : {}),
          },
          orderBy: { order: { receivedAt: "desc" } },
          include: { order: { select: { no: true, receivedAt: true, taxIncluded: true } } },
        })
      : Promise.resolve(null),
  ]);

  const taxParam = sp.get("taxIncluded");
  const taxIncluded =
    taxParam === "0" ? false : taxParam === "1" ? true : customer ? customer.taxIncluded : true;

  const thicknesses = [...new Set(series.prices.map((p) => p.thickness))].sort((a, b) => a - b);
  const effectiveThickness = thicknessParam ?? thicknesses[0] ?? null;

  const widthsForThickness = [
    ...new Set(
      series.prices
        .filter((p) => effectiveThickness != null && Math.abs(p.thickness - effectiveThickness) < 1e-6 && p.width != null)
        .map((p) => p.width as number),
    ),
  ].sort((a, b) => a - b);
  const effectiveWidth =
    series.pricingUnit === "平方米" ? null : widthParam ?? widthsForThickness[0] ?? series.minWidth ?? null;

  const info: SeriesPriceInfo = {
    id: series.id,
    pricingUnit: series.pricingUnit,
    minWidth: series.minWidth,
    metersPerRoll: series.metersPerRoll,
    defaultMarkup: series.defaultMarkup,
    prices: series.prices.map((p) => ({
      thickness: p.thickness,
      width: p.width,
      priceTax: Number(p.priceTax),
      priceNoTax: p.priceNoTax == null ? null : Number(p.priceNoTax),
    })),
    fullWidths: series.fullWidths.map((f) => ({
      thickness: f.thickness,
      pricePerSqm: Number(f.pricePerSqm),
    })),
  };

  const lp = lookupListPrice(info, effectiveThickness, effectiveWidth, taxIncluded);
  const markup = customerMarkup?.markup ?? series.defaultMarkup;
  const markupSource = customerMarkup ? "客户专属" : "系列默认";
  const suggestedPrice =
    lp.price > 0
      ? decimal(lp.price).times(decimal(markup)).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber()
      : 0;
  const meters = toMeters(qty, unit, series.metersPerRoll);
  const totalAmount = suggestedPrice > 0 ? amountOf(qty, unit, suggestedPrice, series.metersPerRoll) : 0;

  // 对非成本角色过滤掉含整幅成本价的 note，只保留规则说明
  const safeNote = u.canSeeCost
    ? lp.note
    : lp.source === "最小宽度计价"
      ? lp.note
      : lp.source === "整幅价推算"
        ? "非标宽度，按整幅标准自动推算"
        : undefined;

  // 当前所选厚度的全部标准规格速查表（非成本角色仅下发已乘系数的参考售价）
  const matrixRows = series.prices
    .filter((p) => effectiveThickness != null && Math.abs(p.thickness - effectiveThickness) < 1e-6)
    .map((p) => {
      const baseTax = Number(p.priceTax);
      const baseNoTax = p.priceNoTax == null ? null : Number(p.priceNoTax);
      const chosenBase = taxIncluded ? baseTax : baseNoTax ?? baseTax;
      return {
        id: p.id,
        thickness: p.thickness,
        width: p.width,
        widthLabel: p.widthLabel,
        ...(u.canSeeCost ? { listPrice: chosenBase, priceTax: baseTax, priceNoTax: baseNoTax } : {}),
        suggestedPrice: decimal(chosenBase)
          .times(decimal(markup))
          .toDecimalPlaces(3, Decimal.ROUND_HALF_UP)
          .toNumber(),
      };
    });

  const costAmount = u.canSeeCost && lp.price > 0 ? amountOf(qty, unit, lp.price, series.metersPerRoll) : null;
  const grossProfit =
    u.canSeeCost && costAmount != null
      ? cents(decimal(totalAmount).minus(decimal(costAmount))).toNumber()
      : null;
  const grossMarginPct =
    u.canSeeCost && grossProfit != null && totalAmount > 0
      ? decimal(grossProfit).div(decimal(totalAmount)).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber()
      : null;

  return Response.json({
    series: {
      id: series.id,
      name: series.name,
      displayName: series.displayName ?? series.name,
      variantLabel: series.variantLabel,
      standardCategory: series.standardCategory,
      supplierName: series.supplier.name,
      modelRange: series.modelRange,
      cleanModelRange: formatModelRange(series.modelRange, series.name, series.supplier.name),
      pricingUnit: series.pricingUnit,
      minWidth: series.minWidth,
      metersPerRoll: series.metersPerRoll,
      notes: series.notes,
    },
    input: {
      thickness: effectiveThickness,
      width: effectiveWidth,
      taxIncluded,
      qty,
      unit,
      meters,
      customerId: customer?.id ?? null,
      customerName: customer?.name ?? null,
    },
    options: {
      thicknesses,
      widths: widthsForThickness,
      hasNoTax: series.prices.some((p) => p.priceNoTax != null),
    },
    quote: {
      source: lp.source,
      note: safeNote,
      suggestedPrice,
      totalAmount,
      ...(u.canSeeCost
        ? {
            listPrice: lp.price,
            markup,
            markupSource,
            costAmount,
            grossProfit,
            grossMarginPct,
          }
        : {}),
    },
    lastOrder: lastOrderItem
      ? {
          price: Number(lastOrderItem.price),
          unit: lastOrderItem.unit,
          modelCode: lastOrderItem.modelCode,
          thickness: lastOrderItem.thickness,
          width: lastOrderItem.width,
          orderNo: lastOrderItem.order.no,
          date: lastOrderItem.order.receivedAt.toISOString().slice(0, 10),
          taxIncluded: lastOrderItem.order.taxIncluded,
        }
      : null,
    matrixRows,
    canSeeCost: u.canSeeCost,
  });
}
