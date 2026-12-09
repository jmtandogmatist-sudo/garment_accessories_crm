import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { createUser, updateUserRoles, toggleUser } from "@/actions/master";
import { resetPassword } from "@/actions/auth";
import { fmtDateTime } from "@/lib/dates";
import CopyTextButton from "@/components/CopyTextButton";

const ROLES = ["老板", "业务", "跟单", "实验", "财务", "仓库"];

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const me = await requireAdminPage();
  const sp = await searchParams;
  const users = await db.user.findMany({ orderBy: { id: "asc" } });
  const activeCount = users.filter((u) => u.active).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">账号与权限管理</h1>
          <p className="sub mt-0.5 tabular-nums">
            在用 {activeCount} 人 / 共 {users.length} 人。支持一人多角色并集授权：“老板”“财务”可看价格表价、进价、系数与毛利；仅“老板”可管理账号。
          </p>
        </div>
      </div>

      {sp.msg && <div className="warn">✓ {sp.msg}</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}

      <form action={createUser} className="card grid gap-2.5 md:grid-cols-12 md:items-end">
        <div className="md:col-span-12">
          <h3 className="card-title mb-0">新增账号</h3>
        </div>
        <div className="md:col-span-2">
          <label className="label">姓名 *</label>
          <input name="name" className="input h-8 py-1 text-xs" placeholder="姓名" required />
        </div>
        <div className="md:col-span-2">
          <label className="label">手机号 *</label>
          <input
            name="phone"
            className="input h-8 py-1 font-mono text-xs tabular-nums"
            placeholder="登录手机号"
            required
          />
        </div>
        <div className="md:col-span-3">
          <label className="label">初始密码（首次登录强制改）*</label>
          <input
            name="password"
            type="text"
            minLength={6}
            className="input h-8 py-1 font-mono text-xs"
            placeholder="至少 6 位字母+数字"
            autoComplete="off"
            required
          />
        </div>
        <div className="md:col-span-4">
          <label className="label">分配角色 *</label>
          <div className="flex flex-wrap items-center gap-2.5 py-1">
            {ROLES.map((r) => (
              <label key={r} className="flex items-center gap-1 text-xs text-[#334155]">
                <input type="checkbox" name="roles" value={r} />
                {r}
              </label>
            ))}
          </div>
        </div>
        <div className="md:col-span-1">
          <button className="btn btn-primary h-8 w-full">新增</button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-h-[68vh] overflow-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
              <tr>
                <th className="bg-[#F8FAFC] whitespace-nowrap">姓名</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">手机号（登录账号）</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">角色权限（并集生效）</th>
                <th className="bg-[#F8FAFC] whitespace-nowrap">密码状态 / 重置</th>
                <th className="sticky right-0 z-20 bg-[#F8FAFC] text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)]">
                  账号状态
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr
                  key={u.id}
                  className={`group transition-colors hover:bg-[#F8FAFC] ${
                    u.active ? "" : "bg-slate-50/70 text-slate-400"
                  }`}
                >
                  <td className="font-semibold whitespace-nowrap text-[#0F172A]">
                    {u.name}
                    {u.id === me.id && (
                      <span className="ml-1.5 rounded bg-[#E0F2FE] px-1.5 py-0.5 text-[10.5px] font-medium text-[#0369A1]">
                        当前
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    <div className="flex items-center gap-1 font-mono text-xs tabular-nums">
                      <span>{u.phone}</span>
                      <CopyTextButton text={u.phone} label="复制手机号" />
                    </div>
                  </td>
                  <td>
                    <form
                      action={updateUserRoles.bind(null, u.id)}
                      className="flex flex-wrap items-center gap-2.5"
                    >
                      {ROLES.map((r) => (
                        <label key={r} className="flex items-center gap-1 text-xs text-[#334155]">
                          <input
                            type="checkbox"
                            name="roles"
                            value={r}
                            defaultChecked={u.roles.split(",").includes(r)}
                          />
                          {r}
                        </label>
                      ))}
                      <button className="btn btn-sm h-7">保存</button>
                    </form>
                  </td>
                  <td>
                    <div className="sub mb-1 font-mono tabular-nums">
                      {u.mustChangePassword ? (
                        <span className="badge b-yel">待本人改密码</span>
                      ) : u.passwordChangedAt ? (
                        `上次修改 ${fmtDateTime(u.passwordChangedAt)}`
                      ) : (
                        "初始密码"
                      )}
                    </div>
                    {u.id !== me.id && (
                      <form action={resetPassword.bind(null, u.id)} className="flex items-center gap-1">
                        <input
                          name="pw"
                          type="text"
                          minLength={6}
                          className="input h-7 w-28 py-0.5 font-mono text-xs"
                          placeholder="临时密码"
                          autoComplete="off"
                        />
                        <button className="btn btn-sm h-7">重置</button>
                      </form>
                    )}
                  </td>
                  <td className="sticky right-0 z-10 bg-white text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.06)] group-hover:bg-[#F8FAFC]">
                    {u.id !== me.id ? (
                      <form action={toggleUser.bind(null, u.id)}>
                        <button
                          className={`text-xs font-medium hover:underline ${
                            u.active ? "text-[#EF4444]" : "text-[#0284C7]"
                          }`}
                        >
                          {u.active ? "停用" : "启用"}
                        </button>
                      </form>
                    ) : (
                      <span className="badge b-grn">启用中</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
