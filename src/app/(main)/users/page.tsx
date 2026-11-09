import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { createUser, updateUserRoles, toggleUser } from "@/actions/master";
import { resetPassword } from "@/actions/auth";
import { fmtDateTime } from "@/lib/dates";

const ROLES = ["老板", "业务", "跟单", "实验", "财务", "仓库"];

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const me = await requireAdminPage();
  const sp = await searchParams;
  const users = await db.user.findMany({ orderBy: { id: "asc" } });
  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-semibold">账号管理</h1><p className="sub">一个人可以有多个角色。"老板""财务"能看到价格表价、采购价、系数和毛利；"老板"能管理账号。</p></div>
      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>姓名</th><th>手机号（登录账号）</th><th>角色</th><th>密码</th><th>状态</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "text-gray-400"}>
                <td>{u.name}</td><td>{u.phone}</td>
                <td>
                  <form action={updateUserRoles.bind(null, u.id)} className="flex flex-wrap items-center gap-2">
                    {ROLES.map((r) => <label key={r} className="flex items-center gap-1 text-[13px]"><input type="checkbox" name="roles" value={r} defaultChecked={u.roles.split(",").includes(r)} />{r}</label>)}
                    <button className="btn btn-sm">保存</button>
                  </form>
                </td>
                <td>
                  <div className="sub mb-1">{u.mustChangePassword ? <span className="badge b-yel">待本人改密码</span> : u.passwordChangedAt ? `上次修改 ${fmtDateTime(u.passwordChangedAt)}` : "初始密码"}</div>
                  {u.id !== me.id && <form action={resetPassword.bind(null, u.id)} className="flex gap-1"><input name="pw" type="text" minLength={6} className="input w-28" placeholder="临时密码" autoComplete="off" /><button className="btn btn-sm">重置</button></form>}
                </td>
                <td>{u.id !== me.id && <form action={toggleUser.bind(null, u.id)}><button className="text-xs text-blue-600">{u.active ? "停用" : "启用"}</button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form action={createUser} className="card grid gap-2 md:grid-cols-4">
        <h3 className="card-title md:col-span-4">新增账号</h3>
        <input name="name" className="input" placeholder="姓名" required />
        <input name="phone" className="input" placeholder="手机号" required />
        <input name="password" type="text" minLength={6} className="input" placeholder="初始密码（对方首次登录要改）" autoComplete="off" required />
        <div className="flex flex-wrap items-center gap-2">{ROLES.map((r) => <label key={r} className="flex items-center gap-1 text-[13px]"><input type="checkbox" name="roles" value={r} />{r}</label>)}</div>
        <div><button className="btn btn-primary">新增</button></div>
      </form>
    </div>
  );
}
