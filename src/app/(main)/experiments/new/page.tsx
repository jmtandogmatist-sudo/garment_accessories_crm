import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/dates";
import { createExperiment } from "@/actions/experiments";
import { OUR_COMPANY } from "@/lib/company";

export default async function NewExperiment({
  searchParams,
}: {
  searchParams: Promise<{ customer?: string; order?: string }>;
}) {
  const u = await requireUser();
  const sp0 = await searchParams;
  const cid = sp0.customer;
  const order = sp0.order
    ? await db.order.findUnique({
        where: { id: Number(sp0.order) },
        include: { items: { orderBy: { sort: "asc" } } },
      })
    : null;
  const it0 = order?.items[0];
  const [customers, items] = await Promise.all([
    db.customer.findMany({ orderBy: { name: "asc" } }),
    db.testItem.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { id: "asc" }] }),
  ]);
  const cats = [...new Set(items.map((i) => i.category))];

  return (
    <form action={createExperiment} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="sub">
            <Link href="/experiments" className="link">
              实验记录
            </Link>{" "}
            / 新建实验
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">新建实验</h1>
        </div>
        <Link href="/experiments" className="btn btn-sm">
          返回列表
        </Link>
      </div>

      {order && (
        <>
          <input type="hidden" name="orderId" value={order.id} />
          <div className="warn">
            为订单 {order.no} 新建实验，保存后将自动关联该订单。型号与规格已按订单首行预填，可按需修改。
          </div>
        </>
      )}

      <div className="card grid gap-3 md:grid-cols-4">
        <h3 className="card-title md:col-span-4">来料信息</h3>
        <div>
          <label className="label">客户 *</label>
          <select
            name="customerId"
            className="input"
            defaultValue={order ? String(order.customerId) : cid}
            required
          >
            <option value="">请选择</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">客户款号</label>
          <input name="styleNo" className="input font-mono" defaultValue={order?.styleNo ?? ""} />
        </div>
        <div className="md:col-span-2">
          <label className="label">面料 *</label>
          <input
            name="fabric"
            className="input"
            placeholder="如：尼龙 400T 涂层，黑色"
            required
          />
        </div>
        <div className="md:col-span-4">
          <label className="label">客户要求</label>
          <input
            name="requirement"
            className="input"
            placeholder="如：水洗 20 次不开胶；耐水压 ≥ 10000mm"
          />
        </div>
      </div>

      <div className="card grid gap-3 md:grid-cols-4">
        <h3 className="card-title md:col-span-4">胶条与工艺</h3>
        <div>
          <label className="label">胶条型号 *</label>
          <input
            name="modelCode"
            className="input font-mono"
            placeholder="自填，如 MC-305"
            defaultValue={it0?.modelCode ?? ""}
            required
          />
        </div>
        <div>
          <label className="label">厚度 mm</label>
          <input
            name="thickness"
            type="number"
            step="0.01"
            className="input font-mono tabular-nums"
            defaultValue={it0?.thickness ?? ""}
          />
        </div>
        <div>
          <label className="label">宽度 mm</label>
          <input
            name="width"
            type="number"
            step="0.5"
            className="input font-mono tabular-nums"
            defaultValue={it0?.width ?? ""}
          />
        </div>
        <div>
          <label className="label">颜色</label>
          <input name="color" className="input" defaultValue={it0?.color ?? ""} />
        </div>
        <div>
          <label className="label">压烫温度</label>
          <input name="temperature" className="input font-mono" placeholder="160℃" />
        </div>
        <div>
          <label className="label">时间</label>
          <input name="pressTime" className="input font-mono" placeholder="12 秒" />
        </div>
        <div>
          <label className="label">压力</label>
          <input name="pressure" className="input font-mono" placeholder="4 kg" />
        </div>
        <div>
          <label className="label">设备</label>
          <input name="equipment" className="input" />
        </div>
        <div>
          <label className="label">执行方</label>
          <select name="executor" className="input">
            <option>{OUR_COMPANY}</option>
            <option>供应商</option>
            <option>第三方检测</option>
          </select>
        </div>
        <div>
          <label className="label">实验人</label>
          <input name="tester" className="input" defaultValue={u.name} />
        </div>
        <div>
          <label className="label">日期</label>
          <input name="testDate" type="date" className="input font-mono tabular-nums" defaultValue={dayKey(new Date())} />
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">选择测试项目（按客户要求勾选，可填判定标准）</h3>
        <div className="space-y-3">
          {cats.map((c) => (
            <div key={c} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="mb-2 text-xs font-semibold text-[#0F172A]">{c}</div>
              <div className="space-y-1.5">
                {items
                  .filter((i) => i.category === c)
                  .map((i) => (
                    <div
                      key={i.id}
                      className="grid grid-cols-[24px_1fr_1fr] items-center gap-2 text-[13px] md:grid-cols-[24px_260px_220px_1fr]"
                    >
                      <input type="checkbox" name="tests" value={i.id} />
                      <span className="font-medium text-[#0F172A]">{i.name}</span>
                      <span className="sub hidden font-mono md:block">{i.standard}</span>
                      <input
                        name={`req_${i.id}`}
                        className="input h-7 bg-white py-0.5 text-xs"
                        placeholder={`客户要求（${i.unit ?? ""}）`}
                      />
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Link href="/experiments" className="btn">
          取消
        </Link>
        <button className="btn btn-primary">保存实验</button>
      </div>
    </form>
  );
}
