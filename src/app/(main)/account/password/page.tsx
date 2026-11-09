import { requireUser } from "@/lib/auth";
import { changePassword } from "@/actions/auth";

export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string; first?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  return (
    <form action={changePassword} className="card mx-auto mt-6 max-w-md space-y-3">
      <h1 className="text-lg font-semibold">修改密码</h1>
      {(u.mustChangePassword || sp.first) && !sp.ok && <div className="warn">这是你第一次登录（或密码被重置过），请先设置自己的密码再使用系统。</div>}
      {sp.ok && <div className="warn">✓ 密码已修改。其他设备上的登录已失效，需要用新密码重新登录。</div>}
      {sp.err && <div className="err">⚠ {sp.err}</div>}
      <div><label className="label">原密码{u.mustChangePassword ? "（老板给你的临时密码）" : ""}</label><input name="old" type="password" className="input" autoComplete="current-password" required /></div>
      <div><label className="label">新密码（至少 6 位，不要用 123456 这类）</label><input name="pw" type="password" className="input" autoComplete="new-password" minLength={6} required /></div>
      <div><label className="label">再输一次新密码</label><input name="pw2" type="password" className="input" autoComplete="new-password" minLength={6} required /></div>
      <button className="btn btn-primary w-full">确认修改</button>
      <p className="sub">忘记密码：请老板在"账号管理"里重置。</p>
    </form>
  );
}
