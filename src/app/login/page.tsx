import { login } from "@/actions/auth";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#1f2a44] p-4">
      <form action={login} className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-xl">
        <h1 className="text-lg font-semibold">胶条辅料管理系统</h1>
        <p className="sub mb-6">订单跟单 · 实验记录 · 产品价格</p>
        {e && <div className="err mb-4">手机号或密码不正确</div>}
        <label className="label">手机号</label>
        <input name="phone" className="input mb-4" inputMode="numeric" autoComplete="username" required />
        <label className="label">密码</label>
        <input name="password" type="password" className="input mb-6" autoComplete="current-password" required />
        <button className="btn btn-primary w-full py-2">登录</button>
        <p className="sub mt-4">试用账号见项目里的 README.md</p>
      </form>
    </div>
  );
}
