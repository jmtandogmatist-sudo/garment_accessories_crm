"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import CommandPalette from "./CommandPalette";

type NavItem = { href: string; label: string; exact?: boolean; icon: string };

const CORE_ITEMS: NavItem[] = [
  { href: "/", label: "首页看板", exact: true, icon: "grid" },
  { href: "/inquiries", label: "官网线索", icon: "inbox" },
  { href: "/orders", label: "订单跟单", icon: "clipboard" },
  { href: "/inventory", label: "库存", icon: "box" },
];

const LAB_ITEMS: NavItem[] = [
  { href: "/experiments", label: "实验记录", icon: "flask" },
  { href: "/issues", label: "生产问题", icon: "alert" },
  { href: "/products", label: "产品价格", icon: "tag" },
  { href: "/customers", label: "客户 / 工厂", icon: "users" },
  { href: "/suppliers", label: "供应商", icon: "truck" },
  { href: "/test-items", label: "测试项目库", icon: "check" },
];

function Icon({ name }: { name: string }) {
  const cls = "h-4 w-4 shrink-0 opacity-75";
  switch (name) {
    case "grid":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>;
    case "inbox":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 13h4l2 3h4l2-3h4" /><rect x="3" y="5" width="18" height="14" rx="2" /></svg>;
    case "clipboard":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 10h6M9 14h6" strokeLinecap="round" /></svg>;
    case "box":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" /><path d="M3 7.5V16.5L12 21l9-4.5V7.5" /><path d="M12 12v9" /></svg>;
    case "chart":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20h16M7 16v-5M12 16V7M17 16v-8" strokeLinecap="round" /></svg>;
    case "wallet":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M16 12.5h5" strokeLinecap="round" /></svg>;
    case "flask":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 3h6M10 3v5.5L5.5 17a2 2 0 0 0 1.8 3h9.4a2 2 0 0 0 1.8-3L14 8.5V3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
    case "alert":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 9v4m0 4h.01" strokeLinecap="round" /><path d="M10.3 4.3 2.9 17.1A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.9L13.7 4.3a2 2 0 0 0-3.4 0Z" /></svg>;
    case "tag":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 4h7l9 9-7 7-9-9V4Z" /><circle cx="8.5" cy="8.5" r="1" fill="currentColor" /></svg>;
    case "users":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="8" r="3" /><path d="M3 19a6 6 0 0 1 12 0M16 11a2.5 2.5 0 1 0 0-5M21 19a4.5 4.5 0 0 0-4-4.4" strokeLinecap="round" /></svg>;
    case "truck":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7V9Z" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>;
    case "globe":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>;
    case "shield":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" /></svg>;
    case "bell":
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 15V10a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 5a2 2 0 0 0 4 0" strokeLinecap="round" strokeLinejoin="round" /></svg>;
    default:
      return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m5 12 4 4L19 6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  }
}

export default function Nav({ userName, roles, isAdmin, canSeeCost, logout, reminders, urgent }: { userName: string; roles: string[]; isAdmin: boolean; canSeeCost: boolean; logout: () => Promise<void>; reminders: number; urgent: number }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (h: string, exact?: boolean) => (exact ? path === h : path === h || path.startsWith(h + "/"));

  const financeItems: NavItem[] = canSeeCost
    ? [
        { href: "/analytics", label: "经营驾驶舱", icon: "chart" },
        { href: "/finance", label: "对账结算", icon: "wallet" },
      ]
    : [];

  const adminItems: NavItem[] = isAdmin
    ? [
        { href: "/publish", label: "官网发布", icon: "globe" },
        { href: "/users", label: "账号管理", icon: "users" },
        { href: "/settings/notify", label: "提醒设置", icon: "bell" },
        { href: "/audit", label: "操作日志", icon: "shield" },
      ]
    : [];

  const renderGroup = (title: string, items: NavItem[]) =>
    items.length > 0 && (
      <div className="pt-2">
        <div className="px-3 pb-1 text-[10.5px] font-medium tracking-wider text-slate-400/75 uppercase">{title}</div>
        <div className="space-y-0.5">
          {items.map((it) => {
            const on = active(it.href, it.exact);
            return (
              <Link
                key={it.href}
                href={it.href}
                onClick={() => setOpen(false)}
                className={`group flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13.5px] transition-all duration-150 ${
                  on
                    ? "bg-[#00A6A6]/20 font-medium text-white shadow-[inset_2px_0_0_#00A6A6]"
                    : "text-slate-300/85 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Icon name={it.icon} />
                <span className="truncate">{it.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    );

  // 注意：保留 span:last-child 为纯数字徽标以匹配 E2E M14-02 断言
  const bell = (
    <Link
      href="/reminders"
      onClick={() => setOpen(false)}
      className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-[13.5px] transition-all duration-150 ${
        active("/reminders")
          ? "bg-[#00A6A6]/20 font-medium text-white shadow-[inset_2px_0_0_#00A6A6]"
          : "text-slate-300/85 hover:bg-white/[0.06] hover:text-white"
      }`}
    >
      <span>🔔 我的提醒</span>
      {reminders > 0 && <span className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${urgent ? "bg-red-500 text-white" : "bg-amber-400 text-slate-900"}`}>{reminders}</span>}
    </Link>
  );

  const openCmdK = () => {
    setOpen(false);
    window.dispatchEvent(new Event("open-cmd-k"));
  };

  return (
    <>
      <CommandPalette canSeeCost={canSeeCost} isAdmin={isAdmin} />

      <header className="no-print sticky top-0 z-20 flex items-center gap-3 border-b border-white/10 bg-[#0B1E30] px-4 py-3 text-white md:hidden">
        <button onClick={() => setOpen(!open)} className="text-xl leading-none" aria-label="菜单">☰</button>
        <Image src="/brand/yifanda-mark.svg" alt="" width={24} height={24} />
        <span className="text-[14px] font-semibold tracking-tight">衣凡达业务系统</span>
        <button type="button" onClick={openCmdK} className="ml-auto rounded-md border border-white/15 bg-white/10 px-2 py-1 text-xs text-slate-200">搜索</button>
        <Link href="/reminders" className="text-sm">🔔{reminders > 0 && <span className={`ml-1 rounded-full px-1.5 text-xs font-semibold ${urgent ? "bg-red-500" : "bg-amber-400 text-slate-900"}`}>{reminders}</span>}</Link>
      </header>

      <aside className={`no-print fixed inset-y-0 left-0 z-30 w-52 flex-col border-r border-white/[0.06] bg-gradient-to-b from-[#0E263D] via-[#0B1E30] to-[#081624] text-white md:flex ${open ? "flex" : "hidden"}`}>
        <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3.5">
          <Image src="/brand/yifanda-mark.svg" alt="" width={32} height={32} className="shrink-0" />
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold tracking-tight">衣凡达业务系统</div>
            <div className="text-[10.5px] font-medium tracking-wider text-[#6ee7df]">YIFANDA · SEAM</div>
          </div>
        </div>

        <div className="px-2.5 pt-2.5 pb-1">
          <button
            type="button"
            onClick={openCmdK}
            className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:border-white/20 hover:bg-white/[0.09] hover:text-white"
          >
            <span className="flex items-center gap-1.5">
              <svg className="h-3.5 w-3.5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" /></svg>
              快速搜索…
            </span>
            <kbd className="rounded bg-white/10 px-1 py-0.5 font-mono text-[10px] text-slate-300">⌘K</kbd>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-3">
          <div className="pt-1.5">{bell}</div>
          {renderGroup("日常业务", CORE_ITEMS)}
          {renderGroup("经营财务", financeItems)}
          {renderGroup("研发与资料", LAB_ITEMS)}
          {renderGroup("治理与发布", adminItems)}
        </nav>

        <div className="border-t border-white/[0.08] bg-black/15 px-4 py-3 text-sm">
          <a href="/website" target="_blank" className="mb-2.5 flex items-center justify-between rounded-md border border-[#00A6A6]/30 bg-[#00A6A6]/10 px-2.5 py-1 text-xs text-[#79EFE7] transition-colors hover:bg-[#00A6A6]/20 hover:text-white">
            <span>打开品牌官网</span>
            <span>↗</span>
          </a>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#00A6A6]/25 text-xs font-semibold text-[#79EFE7]">
              {userName.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium">{userName}</div>
              <div className="truncate text-[11px] text-slate-400">{roles.join(" · ")}</div>
            </div>
          </div>
          <div className="mt-2 flex gap-3 text-[11.5px] text-slate-400">
            <Link href="/account/password" className="hover:text-white">修改密码</Link>
            <form action={logout}><button className="hover:text-white">退出登录</button></form>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-20 bg-slate-950/40 backdrop-blur-[1px] md:hidden" onClick={() => setOpen(false)} />}
    </>
  );
}
