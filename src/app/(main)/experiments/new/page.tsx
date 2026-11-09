import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey } from "@/lib/dates";
import { createExperiment } from "@/actions/experiments";

export default async function NewExperiment({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const u = await requireUser();
  const cid = (await searchParams).customer;
  const [customers, items, models] = await Promise.all([
    db.customer.findMany({ orderBy: { name: "asc" } }),
    db.testItem.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { id: "asc" }] }),
    db.productModel.findMany({ select: { code: true }, distinct: ["code"] }),
  ]);
  const cats = [...new Set(items.map((i) => i.category))];
  return (
    <form action={createExperiment} className="space-y-4">
      <h1 className="text-xl font-semibold">新建实验</h1>
      <div className="card grid gap-3 md:grid-cols-4">
        <h3 className="card-title md:col-span-4">来料信息</h3>
        <div><label className="label">客户 *</label><select name="customerId" className="input" defaultValue={cid} required><option value="">请选择</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label className="label">客户款号</label><input name="styleNo" className="input" /></div>
        <div className="md:col-span-2"><label className="label">面料 *</label><input name="fabric" className="input" placeholder="如：尼龙 400T 涂层，黑色" required /></div>
        <div className="md:col-span-4"><label className="label">客户要求</label><input name="requirement" className="input" placeholder="如：水洗 20 次不开胶；耐水压 ≥ 10000mm" /></div>
      </div>
      <div className="card grid gap-3 md:grid-cols-4">
        <h3 className="card-title md:col-span-4">胶条与工艺</h3>
        <div><label className="label">胶条型号 *</label><input name="modelCode" list="codes" className="input" required /><datalist id="codes">{models.map((m) => <option key={m.code} value={m.code} />)}</datalist></div>
        <div><label className="label">厚度 mm</label><input name="thickness" type="number" step="0.01" className="input" /></div>
        <div><label className="label">宽度 mm</label><input name="width" type="number" step="0.5" className="input" /></div>
        <div><label className="label">颜色</label><input name="color" className="input" /></div>
        <div><label className="label">压烫温度</label><input name="temperature" className="input" placeholder="160℃" /></div>
        <div><label className="label">时间</label><input name="pressTime" className="input" placeholder="12 秒" /></div>
        <div><label className="label">压力</label><input name="pressure" className="input" placeholder="4 kg" /></div>
        <div><label className="label">设备</label><input name="equipment" className="input" /></div>
        <div><label className="label">执行方</label><select name="executor" className="input"><option>我们</option><option>供应商</option><option>第三方检测</option></select></div>
        <div><label className="label">实验人</label><input name="tester" className="input" defaultValue={u.name} /></div>
        <div><label className="label">日期</label><input name="testDate" type="date" className="input" defaultValue={dayKey(new Date())} /></div>
      </div>
      <div className="card">
        <h3 className="card-title">选择测试项目（按客户要求勾选，可填客户的判定标准）</h3>
        {cats.map((c) => (
          <div key={c} className="mb-3">
            <div className="mb-1 text-[13px] font-medium">{c}</div>
            {items.filter((i) => i.category === c).map((i) => (
              <div key={i.id} className="mb-1 grid grid-cols-[24px_1fr_1fr] items-center gap-2 text-[13px] md:grid-cols-[24px_260px_220px_1fr]">
                <input type="checkbox" name="tests" value={i.id} />
                <span>{i.name}</span>
                <span className="sub hidden md:block">{i.standard}</span>
                <input name={`req_${i.id}`} className="input" placeholder={`客户要求（${i.unit ?? ""}）`} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="flex justify-end"><button className="btn btn-primary">保存实验</button></div>
    </form>
  );
}
