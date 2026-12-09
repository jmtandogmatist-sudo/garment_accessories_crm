import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { updateFactory, deleteFactory } from "@/actions/master";
import { fmtDate } from "@/lib/dates";
import { sumMoney } from "@/lib/money";
import { statusColor } from "@/lib/orders";
import ConfirmButton from "@/components/ConfirmButton";
import CustomersWorkbench from "@/components/customers/CustomersWorkbench";
import type { CustomerPreviewItem } from "@/components/customers/CustomerPreviewDrawer";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const u = await requireUser();
  const now = new Date();
  const activeCutoff = now.getTime() - 90 * 86400000;

  const [list, factories, allMarkups] = await Promise.all([
    db.customer.findMany({
      include: {
        sales: { select: { id: true, name: true } },
        contacts: { orderBy: { id: "asc" } },
        factories: { include: { factory: true } },
        schemes: { where: { active: true }, orderBy: { id: "desc" }, take: 8 },
        orders: {
          where: { status: { not: "已取消" } },
          orderBy: { receivedAt: "desc" },
          take: 6,
          include: { items: { select: { modelCode: true, amount: true } } },
        },
        _count: { select: { orders: true, schemes: true } },
      },
      orderBy: { name: "asc" },
    }),
    db.factory.findMany({
      include: { customers: { include: { customer: true } } },
      orderBy: { name: "asc" },
    }),
    u.canSeeCost
      ? db.customerMarkup.findMany({
          include: {
            series: {
              select: {
                id: true,
                name: true,
                displayName: true,
                modelRange: true,
                defaultMarkup: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const markupsByCustomer = new Map<
    number,
    {
      seriesId: number;
      seriesName: string;
      modelRange: string | null;
      markup: number;
      defaultMarkup: number;
    }[]
  >();
  for (const m of allMarkups) {
    const arr = markupsByCustomer.get(m.customerId) ?? [];
    arr.push({
      seriesId: m.seriesId,
      seriesName: m.series.displayName ?? m.series.name,
      modelRange: m.series.modelRange,
      markup: m.markup,
      defaultMarkup: m.series.defaultMarkup,
    });
    markupsByCustomer.set(m.customerId, arr);
  }

  const customersData: CustomerPreviewItem[] = list.map((c) => {
    const modelSet = new Set<string>();
    for (const sc of c.schemes) if (sc.modelCode) modelSet.add(sc.modelCode);
    for (const o of c.orders) {
      for (const it of o.items) if (it.modelCode) modelSet.add(it.modelCode);
    }

    const latestOrderDate = c.orders[0]?.receivedAt?.getTime() ?? 0;
    const activityStatus: CustomerPreviewItem["activityStatus"] =
      latestOrderDate >= activeCutoff
        ? "近90天活跃"
        : c._count.orders > 0 || c._count.schemes > 0
          ? "历史合作"
          : "待激活";

    const rawMarkups = u.canSeeCost ? (markupsByCustomer.get(c.id) ?? []) : null;

    return {
      id: c.id,
      name: c.name,
      settlement: c.settlement,
      termDays: c.termDays,
      taxIncluded: c.taxIncluded,
      salesName: c.sales?.name ?? null,
      invoiceInfo: c.invoiceInfo,
      note: c.note,
      contacts: c.contacts.map((ct) => ({
        id: ct.id,
        name: ct.name,
        title: ct.title,
        phone: ct.phone,
        wechat: ct.wechat,
      })),
      factories: c.factories.map((f) => ({
        id: f.factory.id,
        name: f.factory.name,
        address: f.factory.address,
        contact: f.factory.contact,
        phone: f.factory.phone,
      })),
      frequentModels: [...modelSet].slice(0, 4),
      orderCount: c._count.orders,
      schemeCount: c._count.schemes,
      activityStatus,
      schemes: c.schemes.map((sc) => ({
        id: sc.id,
        code: sc.code,
        fabric: sc.fabric,
        modelCode: sc.modelCode,
        thickness: sc.thickness,
        width: sc.width,
        color: sc.color,
        params: sc.params,
      })),
      recentOrders: c.orders.map((o) => ({
        id: o.id,
        no: o.no,
        dueDate: fmtDate(o.dueDate),
        status: o.status,
        statusTone: statusColor[o.status] ?? "b-gray",
        models: [...new Set(o.items.map((i) => i.modelCode))].join("、"),
        amount: Number(sumMoney(o.items.map((i) => i.amount)).toFixed(2)),
      })),
      markups: rawMarkups,
    };
  });

  const salesOptions = [...new Set(list.map((c) => c.sales?.name).filter((x): x is string => !!x))];
  const monthlyCount = list.filter((c) => c.settlement === "月结").length;

  return (
    <div className="animate-fade-up space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">客户与工厂</h1>
          <p className="sub mt-0.5 tabular-nums">
            共 {list.length} 家客户（月结 {monthlyCount} 家）· 关联 {factories.length} 家收货加工厂
          </p>
        </div>
        <Link href="/customers/new" className="btn btn-sm btn-primary">
          + 新建客户
        </Link>
      </div>

      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <CustomersWorkbench
        customers={customersData}
        salesOptions={salesOptions}
        canSeeCost={u.canSeeCost}
      />

      {/* 收货工厂直管区：保留表单 DOM 同级结构以兼容 E2E M05-03 / M05-05 工厂编辑与删除校验 */}
      <div className="card overflow-x-auto">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="card-title mb-0">收货工厂（服装加工厂）</h2>
            <p className="sub mt-0.5">可直接行内修改工厂地址、联系人并保存；有订单关联的工厂受保护不可删除。</p>
          </div>
          <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 font-mono text-xs font-medium text-[#475569] tabular-nums">
            共 {factories.length} 家
          </span>
        </div>
        <table className="tbl">
          <thead>
            <tr>
              <th colSpan={4}>工厂名称 / 收货地址 / 联系人 / 联系电话 / 服务客户</th>
            </tr>
          </thead>
          <tbody>
            {factories.map((f) => (
              <tr key={f.id}>
                <td colSpan={4}>
                  <div className="flex flex-wrap items-center gap-2">
                    <form
                      action={updateFactory.bind(null, f.id, "/customers")}
                      className="grid flex-1 grid-cols-2 gap-2 md:grid-cols-[1.2fr_2fr_0.8fr_1fr_1.4fr_auto] md:items-center"
                    >
                      <input name="name" className="input" defaultValue={f.name} />
                      <input name="address" className="input" defaultValue={f.address ?? ""} placeholder="地址" />
                      <input name="contact" className="input" defaultValue={f.contact ?? ""} placeholder="联系人" />
                      <input name="phone" className="input" defaultValue={f.phone ?? ""} placeholder="电话" />
                      <span className="sub truncate">
                        服务：{f.customers.map((c) => c.customer.name).join("、") || "—"}
                      </span>
                      <button className="btn btn-sm">保存</button>
                    </form>
                    {u.isAdmin && (
                      <form action={deleteFactory.bind(null, f.id, "/customers")}>
                        <ConfirmButton className="btn btn-sm btn-danger" message={`删除工厂"${f.name}"？`}>
                          删除
                        </ConfirmButton>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
