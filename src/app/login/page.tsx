import { login } from "@/actions/auth";
import Link from "next/link";
import Image from "next/image";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <div className="grid min-h-screen bg-[#081624] lg:grid-cols-12">
      {/* 左侧：硅谷工业美学品牌视觉区 */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0E263D] via-[#0B1E30] to-[#07131F] p-12 text-white lg:col-span-7 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, rgba(110,231,223,0.35) 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-[#00A6A6]/15 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <Image src="/brand/yifanda-mark.svg" alt="" width={40} height={40} />
          <div>
            <div className="text-base font-semibold tracking-tight">衣凡达 YIFANDA</div>
            <div className="text-[11px] tracking-[0.18em] text-[#79EFE7] uppercase">Seam Solutions OS</div>
          </div>
        </div>

        <div className="relative max-w-lg space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00A6A6]/35 bg-[#00A6A6]/10 px-3 py-1 text-xs text-[#79EFE7]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00A6A6]" />
            实验验证 · 订单风控 · 批次追溯 · 财务闭环
          </div>
          <h2 className="text-3xl leading-snug font-semibold tracking-tight">
            让每一道缝，都经得住风雨。<br />
            <span className="text-slate-300">让每一笔交付，都清晰可控。</span>
          </h2>
          <p className="text-sm leading-relaxed text-slate-400">
            专为技术服务型服装辅料团队打造的一体化业务操作系统。连接实验参数、客户确认、采购库存、现场问题与经营毛利。
          </p>
        </div>

        <div className="relative flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
          <span>YIFANDA · 胶接与防水压胶解决方案</span>
          <Link href="/website" className="text-[#79EFE7] hover:underline">访问公开品牌官网 ↗</Link>
        </div>
      </div>

      {/* 右侧：极简精密登录表单 */}
      <div className="flex items-center justify-center bg-[#F8FAFC] p-6 lg:col-span-5">
        <form action={login} className="animate-fade-up w-full max-w-sm rounded-2xl border border-slate-200/90 bg-white p-8 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#12304A] p-1.5 shadow-sm">
              <Image src="/brand/yifanda-mark.svg" alt="" width={32} height={32} />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-brand-navy">衣凡达业务系统</h1>
              <p className="sub">使用团队账号登录工作台</p>
            </div>
          </div>

          {e && <div className="err mb-4">手机号或密码不正确</div>}

          <div className="space-y-4">
            <div>
              <label className="label">手机号</label>
              <input name="phone" className="input" inputMode="numeric" autoComplete="username" placeholder="请输入 11 位手机号" required />
            </div>
            <div>
              <label className="label">密码</label>
              <input name="password" type="password" className="input" autoComplete="current-password" placeholder="请输入登录密码" required />
            </div>
            <button className="btn btn-primary w-full py-2.5 text-[14px]">登录工作台</button>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4 text-center">
            <p className="sub">试用账号见项目里的 README.md</p>
            <Link href="/website" className="mt-2.5 inline-block text-xs font-medium text-brand-teal-dark hover:underline">访问衣凡达官网 ↗</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
