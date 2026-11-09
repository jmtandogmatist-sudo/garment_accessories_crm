"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const ITEMS = [
  { href: "/", label: "首页看板", exact: true },
  { href: "/orders", label: "订单跟单" },
  { href: "/experiments", label: "实验记录" },
  { href: "/issues", label: "生产问题" },
  { href: "/products", label: "产品价格" },
  { href: "/customers", label: "客户 / 工厂" },
  { href: "/suppliers", label: "供应商" },
  { href: "/test-items", label: "测试项目库" },
];

export default function Nav({ userName, roles, isAdmin, canSeeCost, logout, reminders, urgent }: { userName: string; roles: string[]; isAdmin: boolean; canSeeCost: boolean; logout: () => Promise<void>; reminders: number; urgent: number }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (h: string, exact?: boolean) => (exact ? path === h : path === h || path.startsWith(h + "/"));
  const base = canSeeCost ? [...ITEMS.slice(0, 4), { href: "/finance", label: "对账结算" }, ...ITEMS.slice(4)] : ITEMS;
  const items = isAdmin ? [...base, { href: "/users", label: "账号管理" }, { href: "/settings/notify", label: "提醒设置" }] : base;
  const bell = (
    <Link href="/reminders" onClick={() => setOpen(false)} className={`flex items-center justify-between rounded-md px-3 py-2 text-[14px] ${active("/reminders") ? "bg-white/15 font-medium" : "text-white/75 hover:bg-white/10"}`}>
      <span>🔔 我的提醒</span>
      {reminders > 0 && <span className={`rounded-full px-1.5 text-xs font-semibold ${urgent ? "bg-red-500 text-white" : "bg-amber-400 text-gray-900"}`}>{reminders}</span>}
    </Link>
  );
  return (
    <>
      <header className="no-print sticky top-0 z-20 flex items-center gap-3 bg-[#1f2a44] px-4 py-3 text-white md:hidden">
        <button onClick={() => setOpen(!open)} className="text-xl leading-none" aria-label="菜单">☰</button>
        <span className="font-semibold">胶条辅料管理系统</span>
        <Link href="/reminders" className="ml-auto text-sm">🔔{reminders > 0 && <span className={`ml-1 rounded-full px-1.5 text-xs font-semibold ${urgent ? "bg-red-500" : "bg-amber-400 text-gray-900"}`}>{reminders}</span>}</Link>
      </header>
      <aside className={`no-print fixed inset-y-0 left-0 z-30 w-52 flex-col bg-[#1f2a44] text-white md:flex ${open ? "flex" : "hidden"}`}>
        <div className="px-5 py-5">
          <div className="font-semibold">胶条辅料管理系统</div>
          <div className="mt-1 text-xs text-white/60">原型 v0.1</div>
        </div>
        <nav className="flex-1 space-y-0.5 px-2">
          {bell}
          <div className="my-1 border-t border-white/10" />
          {items.map((it) => (
            <Link key={it.href} href={it.href} onClick={() => setOpen(false)}
              className={`block rounded-md px-3 py-2 text-[14px] ${active(it.href, it.exact) ? "bg-white/15 font-medium" : "text-white/75 hover:bg-white/10"}`}>
              {it.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/10 px-5 py-4 text-sm">
          <div>{userName}</div>
          <div className="text-xs text-white/60">{roles.join(" · ")}</div>
          <div className="mt-2 flex gap-3 text-xs text-white/70"><Link href="/account/password" className="hover:text-white">修改密码</Link><form action={logout}><button className="hover:text-white">退出登录</button></form></div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={() => setOpen(false)} />}
    </>
  );
}
