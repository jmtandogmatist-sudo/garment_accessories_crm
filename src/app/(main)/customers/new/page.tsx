import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { createCustomer } from "@/actions/master";

export default async function NewCustomer() {
  const u = await requireUser();
  const users = await db.user.findMany({ where: { active: true } });
  return (
    <form action={createCustomer} className="card max-w-2xl space-y-3">
      <h1 className="text-lg font-semibold">新建客户</h1>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2"><label className="label">客户名称 *</label><input name="name" className="input" required /></div>
        <div><label className="label">结算方式</label><select name="settlement" className="input"><option>月结</option><option>按单结</option><option>预付</option></select></div>
        <div><label className="label">账期（天）</label><input name="termDays" type="number" className="input" placeholder="月结填写，如 30" /></div>
        <div><label className="label">含税</label><select name="taxIncluded" className="input"><option value="1">含税</option><option value="0">不含税</option></select></div>
        <div><label className="label">业务员</label><select name="salesId" className="input" defaultValue={u.id}>{users.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        <div><label className="label">联系人</label><input name="contactName" className="input" /></div>
        <div><label className="label">联系电话</label><input name="contactPhone" className="input" /></div>
        <div><label className="label">微信</label><input name="contactWechat" className="input" /></div>
        <div className="md:col-span-2"><label className="label">备注</label><textarea name="note" className="input" rows={2} /></div>
      </div>
      <button className="btn btn-primary">保存</button>
    </form>
  );
}
