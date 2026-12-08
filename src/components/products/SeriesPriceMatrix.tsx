import { matrixCellKey, type PriceMatrixResult } from "@/lib/productMatrix";

export function SeriesPriceMatrix({
  matrix,
  pricingUnit,
  canSeeCost,
}: {
  matrix: PriceMatrixResult;
  pricingUnit: string;
  canSeeCost: boolean;
}) {
  if (!matrix.thicknesses.length || !matrix.columns.length) return null;

  const perMeter = pricingUnit === "米";

  return (
    <section className="card overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-ice/80 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-tight text-brand-navy">
            二维价格矩阵（{perMeter ? "厚度 × 宽度" : "厚度 × 幅宽"}）
          </h2>
          <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-ink-secondary ring-1 ring-border-subtle tabular-nums">
            元/{pricingUnit} · {matrix.thicknesses.length}×{matrix.columns.length} 规格
          </span>
        </div>
        <span className="text-xs text-ink-secondary">
          {canSeeCost
            ? "含税 / 不含税表价 · 点击单元格跳转下方行内修改"
            : "含税参考售价 · 点击规格可在下方明细行核对"}
        </span>
      </div>

      <div className="max-h-[420px] overflow-auto">
        <table className="tbl">
          <thead className="sticky top-0 z-20 bg-surface-ice shadow-[0_1px_0_var(--border-subtle)]">
            <tr>
              <th className="sticky left-0 z-30 min-w-[96px] border-r border-border-subtle bg-surface-ice whitespace-nowrap text-brand-navy">
                厚度 \ {perMeter ? "宽度" : "幅宽"}
              </th>
              {matrix.columns.map((col) => (
                <th
                  key={col.key}
                  className="bg-surface-ice text-right font-mono whitespace-nowrap tabular-nums"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.thicknesses.map((t) => (
              <tr key={t} className="hover:bg-canvas/70">
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-r border-border-subtle bg-surface-ice/95 text-left font-mono text-[12.5px] font-semibold whitespace-nowrap text-brand-navy tabular-nums"
                >
                  {t ? `${t}mm` : "标准"}
                </th>
                {matrix.columns.map((col) => {
                  const cell = matrix.cells[matrixCellKey(t, col.key)];
                  if (!cell) {
                    return (
                      <td
                        key={col.key}
                        className="text-right font-mono text-xs text-muted/60 tabular-nums"
                      >
                        —
                      </td>
                    );
                  }
                  return (
                    <td key={col.key} className="text-right whitespace-nowrap tabular-nums">
                      <a
                        href={`#price-row-${cell.id}`}
                        className="inline-block rounded px-1.5 py-0.5 transition-colors hover:bg-brand-teal-soft/75"
                      >
                        {canSeeCost ? (
                          <>
                            <div className="font-mono text-[13px] font-semibold text-brand-navy">
                              ¥{cell.priceTax}
                            </div>
                            {cell.priceNoTax && (
                              <div className="font-mono text-[11px] text-muted">
                                未税 ¥{cell.priceNoTax}
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="font-mono text-[13px] font-semibold text-brand-navy">
                            {cell.refPriceTax != null ? `¥${cell.refPriceTax}` : "—"}
                          </div>
                        )}
                      </a>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
