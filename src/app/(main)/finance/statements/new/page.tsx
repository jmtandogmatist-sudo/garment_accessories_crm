import Link from "next/link";
import { db } from "@/lib/db";
import { requireCostPage } from "@/lib/auth";
import { dayKey, parseDay, fmtDate } from "@/lib/dates";
import { fmtNum } from "@/lib/orders";
import { customerCandidates, supplierCandidates, r2, type Party } from "@/lib/finance";
import { createStatement } from "@/actions/finance";

export default async function NewStatement({ searchParams }: { searchParams: Promise<{ party?: string; id?: string; start?: string; end?: string; orderNos?: string; err?: string }> }) {
  await requireCostPage();
  const sp = await searchParams;
  const party: Party = sp.party === "supplier" ? "supplier" : "customer";
  const isC = party === "customer";
  const parties = isC ? await db.customer.findMany({ orderBy: { name: "asc" } }) : await db.supplier.findMany({ orderBy: { id: "asc" } });
  const today = new Date();
  const start = sp.start ?? dayKey(today).slice(0, 8) + "01";
  const end = sp.end ?? dayKey(today);
  const id = sp.id ? Number(sp.id) : null;
  const me = parties.find((p) => p.id === id);
  const orderNos = (sp.orderNos ?? "").split(/[\s,，、]+/).filter(Boolean);
  const preview = id && sp.start && sp.end
    ? isC ? await customerCandidates(id, parseDay(start), new Date(parseDay(end).getTime() + 86400000 - 1), orderNos) : await supplierCandidates(id, parseDay(start), new Date(parseDay(end).getTime() + 86400000 - 1))
    : null;
  return (
    <div className="space-y-4">
      <div className="sub"><Link href={`/finance?party=${party}`} className="link">对账结算</Link> / 生成对账单</div>
      <h1 className="text-xl font-semibold">生成{isC ? "客户" : "供应商"}对账单</h1>
      {sp.err && <div className="err">⚠ {sp.err}</div>}
      <form className="card grid gap-3 md:grid-cols-5 md:items-end">
        <input type="hidden" name="party" value={party} />
        <div><label className="label">{isC ? "客户" : "供应商"}</label><select name="id" className="input" defaultValue={id ?? ""} required><option value="">请选择</option>{parties.map((p) => <option key={p.id} value={p.id}>{p.name}（{p.settlement}）</option>)}</select></div>
        <div><label className="label">开始日期</label><input type="date" name="start" className="input" defaultValue={start} /></div>
        <div><label className="label">结束日期</label><input type="date" name="end" className="input" defaultValue={end} /></div>
        {isC && <div><label className="label">只对这些订单（按单结时填，选填）</label><input name="orderNos" className="input" defaultValue={sp.orderNos ?? ""} placeholder="SO-…，多个用逗号" /></div>}
        <div><button className="btn">预览</button></div>
      </form>
      {me && <p className="sub">{me.name}：{me.settlement}{"termDays" in me && me.termDays ? `，账期 ${me.termDays} 天` : ""}。{me.settlement === "月结" ? "月结一般选上个月 1 号到月底。" : "按单结 / 预付可以只填订单号。"}</p>}
      {preview && (
        <div className="card space-y-3">
          <h3 className="card-title">预览：{preview.length} 条，合计 {fmtNum(r2(preview.reduce((a, l) => a + l.amount, 0)))} 元</h3>
          {preview.length ? (
            <div className="max-h-[480px] overflow-auto">
              <table className="tbl">
                <thead><tr><th>日期</th><th>类型</th><th>订单</th><th>内容</th><th className="text-right">数量</th><th className="text-right">单价</th><th className="text-right">金额</th></tr></thead>
                <tbody>{preview.map((l, i) => (
                  <tr key={i}><td>{fmtDate(l.date)}</td><td>{l.type}</td><td>{l.orderNo ?? "—"}</td><td>{l.description}{l.warn && <div className="text-xs text-amber-700">⚠ {l.warn}</div>}</td>
                    <td className="text-right">{l.qty != null ? `${fmtNum(l.qty)}${l.unit ?? ""}` : "—"}</td><td className="text-right">{l.unitPrice ?? "—"}</td><td className={`text-right ${l.amount < 0 ? "text-red-600" : ""}`}>{fmtNum(l.amount)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="sub">这段时间没有还没对账的{isC ? "发货" : "到货"}记录。</div>}
          {preview.length > 0 && (
            <form action={createStatement} className="flex items-center justify-between gap-3 border-t pt-3">
              <input type="hidden" name="party" value={party} /><input type="hidden" name="partyId" value={id!} />
              <input type="hidden" name="start" value={start} /><input type="hidden" name="end" value={end} />
              <input type="hidden" name="orderNos" value={sp.orderNos ?? ""} />
              <span className="sub">生成后是草稿，可以删行、加运费 / 返点 / 调整，确认没问题再发给对方。</span>
              <button className="btn btn-primary">生成对账单</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
