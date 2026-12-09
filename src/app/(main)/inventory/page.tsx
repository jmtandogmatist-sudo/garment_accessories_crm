import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, dayDiff, dayKey, fmtDate, parseDay } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { cents, decimal, sumMoney } from "@/lib/money";
import { expandModelCodes } from "@/lib/codes";
import {
  isHeldLot,
  isExpired,
  stockLots,
  skuKey,
  skuLabel,
  EXPIRY_WARN_DAYS,
  type Lot,
} from "@/lib/inventory";
import { setSafetyStock } from "@/actions/inventory";
import CopyTextButton from "@/components/CopyTextButton";
import InvTabs from "./InvTabs";

interface SeriesMeta {
  id: number;
  name: string;
  tags: string[];
  metersPerRoll: number;
  category: string | null;
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; wh?: string; view?: string; low?: string; msg?: string; err?: string }>;
}) {
  const u = await requireUser();
  const sp = await searchParams;
  const q = sp.q?.trim().toUpperCase();
  const wh = sp.wh ? Number(sp.wh) : undefined;
  const byLot = sp.view === "lot";
  const lowOnly = sp.low === "1" && !byLot;
  const now = new Date();
  const sevenDaysAgo = addDays(parseDay(dayKey(now)), -6);
  const sevenDaysFrom = dayKey(sevenDaysAgo);

  const [lotsAll, warehouses, safety, recentVouchers, seriesList] = await Promise.all([
    stockLots({
      ...(wh ? { warehouseId: wh } : {}),
      ...(q
        ? {
            OR: [
              { modelCode: { contains: q } },
              { productName: { contains: sp.q!.trim() } },
              { batchNo: { contains: q } },
            ],
          }
        : {}),
    }),
    db.warehouse.findMany({ orderBy: { id: "asc" } }),
    db.safetyStock.findMany(),
    db.stockMove.findMany({
      where: { date: { gte: sevenDaysAgo } },
      select: { voucherNo: true, direction: true },
      distinct: ["voucherNo", "direction"],
    }),
    db.productSeries.findMany({
      where: { active: true },
      select: {
        id: true,
        name: true,
        displayName: true,
        standardCategory: true,
        modelCodes: true,
        modelRange: true,
        tags: true,
        metersPerRoll: true,
      },
    }),
  ]);

  // 建立型号 -> 产品系列元数据索引（零成本字段）
  const seriesByModel = new Map<string, SeriesMeta>();
  for (const sr of seriesList) {
    const meta: SeriesMeta = {
      id: sr.id,
      name: sr.displayName || sr.name,
      tags: (sr.tags ?? "")
        .split(/[,，、]/)
        .map((t) => t.trim())
        .filter(Boolean),
      metersPerRoll: sr.metersPerRoll ?? 100,
      category: sr.standardCategory,
    };
    const codes = new Set<string>();
    if (sr.modelCodes) {
      for (const c of sr.modelCodes.split(/\s+/)) {
        if (c.trim()) codes.add(c.trim().toUpperCase());
      }
    }
    if (sr.modelRange) {
      for (const c of expandModelCodes(sr.modelRange)) codes.add(c.toUpperCase());
    }
    for (const code of codes) {
      if (!seriesByModel.has(code)) seriesByModel.set(code, meta);
    }
  }

  const inVouchers7d = recentVouchers.filter((v) => v.direction === "in").length;
  const outVouchers7d = recentVouchers.filter((v) => v.direction === "out").length;

  const lots = lotsAll.filter((l) => l.qty > 1e-6);
  const whName = (id: number) => warehouses.find((w) => w.id === id)?.name ?? "—";
  const minOf = (l: Lot) =>
    safety.find(
      (x) =>
        x.modelCode === l.modelCode &&
        x.thickness === (l.thickness ?? 0) &&
        x.width === (l.width ?? 0) &&
        x.color === (l.color ?? "") &&
        x.unit === l.unit,
    )?.minQty ?? null;

  // 按规格汇总（金额严格按 Decimal 累加）
  const skus = new Map<
    string,
    {
      s: Lot;
      qty: number;
      held: number;
      usable: number;
      value: ReturnType<typeof decimal>;
      lots: number;
      expiring: number;
      lastIn: Date | null;
      whNames: Set<string>;
    }
  >();

  for (const l of lots) {
    const k = skuKey(l);
    const g = skus.get(k) ?? {
      s: l,
      qty: 0,
      held: 0,
      usable: 0,
      value: decimal(),
      lots: 0,
      expiring: 0,
      lastIn: null,
      whNames: new Set<string>(),
    };
    if (isHeldLot(l)) g.held += l.qty;
    if (!isHeldLot(l) && !isExpired(l.expiryDate, now)) g.usable += l.qty;
    g.qty += l.qty;
    if (u.canSeeCost && l.avgCost != null) {
      g.value = g.value.plus(decimal(l.qty).times(l.avgCost));
    }
    g.lots++;
    if (l.warehouseId) g.whNames.add(whName(l.warehouseId));
    if (l.expiryDate && dayDiff(l.expiryDate, now) <= EXPIRY_WARN_DAYS) g.expiring++;
    if (!g.lastIn || (l.lastIn && l.lastIn > g.lastIn)) g.lastIn = l.lastIn;
    skus.set(k, g);
  }

  // 设了安全库存但已经没货的规格也要显示
  for (const x of safety) {
    const s = {
      modelCode: x.modelCode,
      thickness: x.thickness || null,
      width: x.width || null,
      color: x.color || null,
      unit: x.unit,
    };
    const k = skuKey(s);
    if (!skus.has(k) && (!q || x.modelCode.includes(q))) {
      skus.set(k, {
        s: {
          ...s,
          warehouseId: 0,
          batchNo: "",
          supplierLot: null,
          receiptId: null,
          inspectionStatus: "免检",
          supplierId: null,
          qty: 0,
          expiryDate: null,
          firstIn: null,
          lastIn: null,
          avgCost: null,
          productName: null,
        },
        qty: 0,
        held: 0,
        usable: 0,
        value: decimal(),
        lots: 0,
        expiring: 0,
        lastIn: null,
        whNames: new Set<string>(),
      });
    }
  }

  const skuRows = [...skus.values()].sort((a, b) => a.s.modelCode.localeCompare(b.s.modelCode));
  const liveSkuCount = skuRows.filter((g) => g.qty > 0).length;
  const lowRows = skuRows.filter((g) => {
    const m = minOf(g.s);
    return m != null && g.usable < m;
  });
  const expiringLots = lots.filter((l) => l.expiryDate && dayDiff(l.expiryDate, now) <= EXPIRY_WARN_DAYS);
  const displayedSkuRows = lowOnly ? lowRows : skuRows;

  const totalValue = u.canSeeCost
    ? Number(
        cents(
          sumMoney(
            lots.map((l) => (l.avgCost != null ? decimal(l.qty).times(l.avgCost) : 0)),
          ),
        ).toFixed(2),
      )
    : null;

  const exp = (d: Date | null) => {
    if (!d) return "—";
    const dd = dayDiff(d, now);
    if (dd < 0) {
      return <span className="badge b-red font-mono tabular-nums">{fmtDate(d)} 已过期</span>;
    }
    if (dd <= EXPIRY_WARN_DAYS) {
      return <span className="badge b-yel font-mono tabular-nums">{fmtDate(d)} 剩 {dd} 天</span>;
    }
    return <span className="font-mono text-[#475569] tabular-nums">{fmtDate(d)}</span>;
  };

  const link = (p: Record<string, string | undefined>) => {
    const qs = new URLSearchParams(
      Object.entries({ q: sp.q, wh: sp.wh, view: sp.view, low: sp.low, ...p }).filter(
        ([, v]) => v,
      ) as [string, string][],
    ).toString();
    return qs ? `/inventory?${qs}` : "/inventory";
  };

  const inUrl = (s: Lot) => {
    const qs = new URLSearchParams(
      Object.entries({
        model: s.modelCode,
        thickness: s.thickness != null ? String(s.thickness) : "",
        width: s.width != null ? String(s.width) : "",
        color: s.color ?? "",
        unit: s.unit,
      }).filter(([, v]) => v),
    ).toString();
    return `/inventory/in?${qs}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">库存管理</h1>
          <p className="sub mt-0.5">
            胶条按米、整幅按平方米核算；按盘入库自动折算米数，发货出库遵循“先到期、先入库先出”。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/inventory/in" className="btn btn-primary">
            + 入库登记
          </Link>
          <Link href="/inventory/out" className="btn">
            出库 / 调拨
          </Link>
        </div>
      </div>

      <InvTabs active="/inventory" />

      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      {/* 顶部紧凑型 4 状态 KPI 卡片 */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Link
          href={link({ low: undefined, view: undefined })}
          className={`flex items-center justify-between rounded-xl border border-t-2 px-3.5 py-2.5 transition-all ${
            !lowOnly && !byLot
              ? "border-[#0284C7]/45 border-t-[#0284C7] bg-[#F0F9FF]/70 shadow-[0_1px_2px_rgba(2,132,199,0.08)]"
              : "border-[#E2E8F0] border-t-[#0284C7] bg-white hover:border-slate-300"
          }`}
        >
          <div>
            <div className="text-[11.5px] font-medium text-[#64748B]">在库总款数</div>
            <div className="mt-0.5 text-xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {liveSkuCount}
            </div>
            <div className="text-[11px] text-[#64748B] tabular-nums">
              在库 {lots.length} 批次{expiringLots.length > 0 ? ` · ${expiringLots.length} 批临期/过期` : ""}
            </div>
          </div>
          <span className="badge b-blue">台账</span>
        </Link>

        <Link
          href={link({ low: lowOnly ? undefined : "1", view: undefined })}
          className={`flex items-center justify-between rounded-xl border border-t-2 px-3.5 py-2.5 transition-all ${
            lowOnly
              ? "border-[#EF4444] border-t-[#EF4444] bg-red-50/70 shadow-[0_1px_2px_rgba(239,68,68,0.12)]"
              : lowRows.length > 0
                ? "border-[#E2E8F0] border-t-[#EF4444] bg-white hover:border-[#EF4444]/60"
                : "border-[#E2E8F0] border-t-slate-300 bg-white hover:border-slate-300"
          }`}
        >
          <div>
            <div className="text-[11.5px] font-medium text-[#64748B]">低于安全库存预警</div>
            <div
              className={`mt-0.5 text-xl font-bold tracking-tight tabular-nums ${
                lowRows.length > 0 ? "text-[#EF4444]" : "text-[#0F172A]"
              }`}
            >
              {lowRows.length}
            </div>
            <div className="text-[11px] text-[#64748B]">
              {lowOnly ? "点击返回全部库存" : "点击仅看缺货 / 低库存"}
            </div>
          </div>
          <span className={`badge ${lowRows.length > 0 ? "b-red" : "b-grn"}`}>
            {lowRows.length > 0 ? "预警" : "充足"}
          </span>
        </Link>

        <Link
          href={`/inventory/moves?dir=in&from=${sevenDaysFrom}`}
          className="flex items-center justify-between rounded-xl border border-[#E2E8F0] border-t-2 border-t-[#10B981] bg-white px-3.5 py-2.5 transition-all hover:border-slate-300"
        >
          <div>
            <div className="text-[11.5px] font-medium text-[#64748B]">近 7 日入库单数</div>
            <div className="mt-0.5 text-xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {inVouchers7d}
            </div>
            <div className="text-[11px] text-[#64748B]">含采购入库、调拨入、期初</div>
          </div>
          <span className="badge b-grn">入库</span>
        </Link>

        <Link
          href={`/inventory/moves?dir=out&from=${sevenDaysFrom}`}
          className="flex items-center justify-between rounded-xl border border-[#E2E8F0] border-t-2 border-t-[#F59E0B] bg-white px-3.5 py-2.5 transition-all hover:border-slate-300"
        >
          <div>
            <div className="text-[11.5px] font-medium text-[#64748B]">近 7 日出库单数</div>
            <div className="mt-0.5 text-xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {outVouchers7d}
            </div>
            <div className="text-[11px] text-[#64748B]">含发货出库、领样、调拨出</div>
          </div>
          <span className="badge b-yel">出库</span>
        </Link>
      </div>

      {/* 紧凑单行筛选工具栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={link({ view: undefined, low: undefined })}
            className={`inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium transition-colors ${
              !byLot && !lowOnly
                ? "bg-[#0F172A] text-white"
                : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            }`}
          >
            按规格汇总
          </Link>
          <Link
            href={link({ view: undefined, low: lowOnly ? undefined : "1" })}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors ${
              lowOnly
                ? "bg-[#EF4444] text-white"
                : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            }`}
          >
            <span>低库存预警</span>
            {lowRows.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.25 font-mono text-[10.5px] tabular-nums ${
                  lowOnly ? "bg-white/20 text-white" : "bg-red-100 text-[#EF4444]"
                }`}
              >
                {lowRows.length}
              </span>
            )}
          </Link>
          <Link
            href={link({ view: "lot", low: undefined })}
            className={`inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium transition-colors ${
              byLot
                ? "bg-[#0F172A] text-white"
                : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            }`}
          >
            按批次明细
          </Link>
          {u.canSeeCost && totalValue != null && (
            <span className="ml-2 hidden items-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#475569] lg:inline-flex">
              库存金额（加权平均成本）：
              <b className="ml-1 font-mono font-semibold text-[#0F172A] tabular-nums">
                ¥{fmtNum(totalValue)}
              </b>
            </span>
          )}
        </div>

        <form method="get" action="/inventory" className="flex w-full flex-wrap items-center gap-1.5 xl:w-auto">
          {byLot && <input type="hidden" name="view" value="lot" />}
          {lowOnly && <input type="hidden" name="low" value="1" />}
          <select
            name="wh"
            aria-label="按仓库筛选"
            className="input h-8 w-auto min-w-[116px] py-1 text-xs"
            defaultValue={sp.wh ?? ""}
          >
            <option value="">全部仓库</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <input
            name="q"
            defaultValue={sp.q}
            className="input h-8 min-w-[190px] flex-1 py-1 text-xs xl:w-52 xl:flex-none"
            placeholder="型号 / 品名 / 批次"
          />
          <button type="submit" className="btn btn-sm h-8">
            筛选
          </button>
          {(sp.q || sp.wh || sp.low) && (
            <Link href={byLot ? "/inventory?view=lot" : "/inventory"} className="btn btn-sm h-8">
              重置
            </Link>
          )}
        </form>
      </div>

      {u.canSeeCost && totalValue != null && (
        <p className="sub lg:hidden">
          库存金额（加权平均成本）：<b className="font-mono text-[#0F172A] tabular-nums">¥{fmtNum(totalValue)}</b> 元
        </p>
      )}

      {/* 高密度库存台账表（保持 按规格汇总 td[2] 为库存总量数字以兼容 E2E M08-01） */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[68vh] overflow-auto">
          {!byLot ? (
            <table className="tbl">
              <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
                <tr>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">产品型号 / 规格</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">系列特性 / 仓库</th>
                  <th className="bg-[#F8FAFC] text-right whitespace-nowrap">库存总量</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">整卷 / 散剪可用</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">批次 / 最近入库</th>
                  {u.canSeeCost && (
                    <>
                      <th className="bg-[#F8FAFC] text-right whitespace-nowrap">成本均价</th>
                      <th className="bg-[#F8FAFC] text-right whitespace-nowrap">库存金额</th>
                    </>
                  )}
                  <th className="bg-[#F8FAFC] whitespace-nowrap">安全库存阈值</th>
                  <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {displayedSkuRows.map((g) => {
                  const min = minOf(g.s);
                  const isLow = min != null && g.usable < min;
                  const sr = seriesByModel.get(g.s.modelCode.toUpperCase()) ?? null;
                  const perRoll = sr?.metersPerRoll ?? 100;
                  const wholeRolls = g.s.unit === "米" ? Math.floor(g.usable / perRoll) : 0;
                  const looseMeters =
                    g.s.unit === "米"
                      ? Math.round((g.usable - wholeRolls * perRoll) * 1000) / 1000
                      : 0;
                  const avgCost =
                    u.canSeeCost && g.qty > 0
                      ? Number(g.value.div(g.qty).toDecimalPlaces(4).toString())
                      : null;
                  const skuVal = u.canSeeCost ? Number(cents(g.value).toFixed(2)) : null;

                  return (
                    <tr
                      key={skuKey(g.s)}
                      className={`group transition-colors ${
                        isLow
                          ? "border-l-[3px] border-l-[#EF4444] bg-red-50/45 hover:bg-red-50/75"
                          : "hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Link
                            href={`/inventory/moves?q=${encodeURIComponent(g.s.modelCode)}`}
                            className="link font-mono font-semibold"
                          >
                            {skuLabel(g.s)}
                          </Link>
                          <CopyTextButton text={g.s.modelCode} label="复制型号" />
                          {g.expiring > 0 && (
                            <span className="badge b-yel ml-0.5 tabular-nums">{g.expiring} 批临期</span>
                          )}
                        </div>
                      </td>

                      <td>
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-medium text-[#0F172A]">
                            {sr?.name ?? g.s.productName ?? "自填 / 通用型号"}
                          </span>
                          {[...g.whNames].map((w) => (
                            <span
                              key={w}
                              className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[10.5px] text-[#475569]"
                            >
                              {w}
                            </span>
                          ))}
                        </div>
                        {sr && sr.tags.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {sr.tags.slice(0, 3).map((t) => (
                              <span
                                key={t}
                                className="rounded bg-sky-50 px-1.5 py-0.5 text-[10.5px] font-medium text-[#0369A1]"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td
                        className={`text-right font-mono font-semibold whitespace-nowrap tabular-nums ${
                          isLow ? "text-[#EF4444]" : "text-[#0F172A]"
                        }`}
                      >
                        {fmtNum(g.qty)} {g.s.unit}
                        {g.held > 0 && (
                          <div className="sub font-normal text-amber-700">
                            质检隔离 {fmtNum(g.held)} {g.s.unit}
                          </div>
                        )}
                      </td>

                      <td className="whitespace-nowrap tabular-nums">
                        {g.s.unit === "米" ? (
                          <div className="font-mono text-xs text-[#0F172A]">
                            <span className="font-semibold">整 {wholeRolls} 盘</span>
                            <span className="mx-1 text-slate-300">·</span>
                            <span>散 {fmtNum(looseMeters)} 米</span>
                            <div className="sub">可用 {fmtNum(g.usable)} 米（{perRoll}m/盘）</div>
                          </div>
                        ) : (
                          <div className="font-mono text-xs text-[#0F172A]">
                            可用 {fmtNum(g.usable)} {g.s.unit}
                          </div>
                        )}
                      </td>

                      <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                        <div>{g.lots} 批</div>
                        <div className="sub">{fmtDate(g.lastIn)}</div>
                      </td>

                      {u.canSeeCost && (
                        <>
                          <td className="text-right font-mono whitespace-nowrap tabular-nums">
                            {avgCost != null ? fmtNum(avgCost, 4) : "—"}
                          </td>
                          <td className="text-right font-mono font-medium whitespace-nowrap text-[#0F172A] tabular-nums">
                            {skuVal != null ? fmtNum(skuVal) : "—"}
                          </td>
                        </>
                      )}

                      <td className="whitespace-nowrap">
                        <form action={setSafetyStock} className="flex items-center gap-1">
                          {(["modelCode", "thickness", "width", "color", "unit"] as const).map((k) => (
                            <input key={k} type="hidden" name={k} value={String(g.s[k] ?? "")} />
                          ))}
                          <input
                            name="minQty"
                            type="number"
                            step="any"
                            className="input h-7 w-20 py-0.5 font-mono text-xs tabular-nums"
                            defaultValue={min ?? ""}
                            placeholder="不设"
                          />
                          <button className="btn btn-sm h-7">保存</button>
                          {isLow && <span className="badge b-red">不足</span>}
                        </form>
                      </td>

                      <td
                        className={`sticky right-0 z-10 text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] ${
                          isLow ? "bg-red-50/90 group-hover:bg-red-50" : "bg-white group-hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={inUrl(g.s)}
                            className="btn btn-sm border-[#0284C7]/35 bg-[#E0F2FE]/55 font-medium text-[#0284C7] hover:border-[#0284C7] hover:bg-[#0284C7] hover:text-white"
                          >
                            入库登记
                          </Link>
                          <Link
                            href={`/inventory/out?model=${encodeURIComponent(g.s.modelCode)}`}
                            className="inline-flex h-7 items-center rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#64748B] hover:text-[#0F172A]"
                          >
                            出库登记
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!displayedSkuRows.length && (
                  <tr>
                    <td colSpan={u.canSeeCost ? 9 : 7} className="py-10 text-center text-sm text-[#64748B]">
                      {lowOnly ? (
                        "当前没有低于安全库存阈值的物料。"
                      ) : (
                        <>
                          暂无库存记录。
                          <Link href="/inventory/in" className="link ml-1">
                            前往入库登记 →
                          </Link>
                        </>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="tbl">
              <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
                <tr>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">型号 / 规格</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">批次号</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">所属仓库</th>
                  <th className="bg-[#F8FAFC] text-right whitespace-nowrap">现存数量</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">首次入库 / 库龄</th>
                  <th className="bg-[#F8FAFC] whitespace-nowrap">保质期状态</th>
                  {u.canSeeCost && (
                    <>
                      <th className="bg-[#F8FAFC] text-right whitespace-nowrap">成本</th>
                      <th className="bg-[#F8FAFC] text-right whitespace-nowrap">金额</th>
                    </>
                  )}
                  <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {lots
                  .sort(
                    (a, b) =>
                      a.modelCode.localeCompare(b.modelCode) ||
                      (a.firstIn?.getTime() ?? 0) - (b.firstIn?.getTime() ?? 0),
                  )
                  .map((l, i) => {
                    const expired = isExpired(l.expiryDate, now);
                    const lotVal =
                      u.canSeeCost && l.avgCost != null
                        ? Number(cents(decimal(l.qty).times(l.avgCost)).toFixed(2))
                        : null;
                    return (
                      <tr
                        key={`${l.warehouseId}-${l.modelCode}-${l.batchNo}-${i}`}
                        className={`group transition-colors ${
                          expired
                            ? "border-l-[3px] border-l-[#EF4444] bg-red-50/35 hover:bg-red-50/65"
                            : "hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <td>
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-semibold text-[#0F172A]">{skuLabel(l)}</span>
                            <CopyTextButton text={l.modelCode} label="复制型号" />
                          </div>
                          {l.productName && <div className="sub">{l.productName}</div>}
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <Link
                              href={`/inventory/moves?q=${encodeURIComponent(l.batchNo)}`}
                              className="link font-mono"
                            >
                              {l.batchNo || "—"}
                            </Link>
                            {l.batchNo && <CopyTextButton text={l.batchNo} label="复制批次号" />}
                          </div>
                          {l.inspectionStatus !== "免检" && (
                            <span className="badge b-yel mt-0.5">{l.inspectionStatus}</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-[#475569]">{whName(l.warehouseId)}</td>
                        <td className="text-right font-mono font-semibold whitespace-nowrap text-[#0F172A] tabular-nums">
                          {fmtNum(l.qty)} {l.unit}
                        </td>
                        <td className="font-mono whitespace-nowrap text-xs text-[#475569] tabular-nums">
                          <div>{fmtDate(l.firstIn)}</div>
                          <div className="sub">{l.firstIn ? `库龄 ${dayDiff(now, l.firstIn)} 天` : "—"}</div>
                        </td>
                        <td className="whitespace-nowrap">{exp(l.expiryDate)}</td>
                        {u.canSeeCost && (
                          <>
                            <td className="text-right font-mono whitespace-nowrap tabular-nums">
                              {l.avgCost ?? "—"}
                            </td>
                            <td className="text-right font-mono font-medium whitespace-nowrap text-[#0F172A] tabular-nums">
                              {lotVal != null ? fmtNum(lotVal) : "—"}
                            </td>
                          </>
                        )}
                        <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link href={inUrl(l)} className="btn btn-sm">
                              入库登记
                            </Link>
                            <Link
                              href={`/inventory/out?model=${encodeURIComponent(l.modelCode)}`}
                              className="btn btn-sm"
                            >
                              出库登记
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                {!lots.length && (
                  <tr>
                    <td colSpan={u.canSeeCost ? 9 : 7} className="py-10 text-center text-sm text-[#64748B]">
                      没有符合条件的库存批次
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
