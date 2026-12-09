"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_DOMAINS, type NavIconName, type NavItemDef } from "@/lib/navigation";

export interface NavProps {
  readonly userName: string;
  readonly roles: readonly string[];
  readonly isAdmin: boolean;
  readonly canSeeCost: boolean;
  readonly logout: () => Promise<void>;
  readonly reminders: number;
  readonly urgent: number;
  readonly collapsed: boolean;
  readonly mobileOpen: boolean;
  readonly onToggleCollapse: () => void;
  readonly onCloseMobile: () => void;
}

function NavIcon({ name, active }: { name: NavIconName; active?: boolean }) {
  const cls = `h-4 w-4 shrink-0 transition-colors ${active ? "text-[#38BDF8]" : "text-slate-400 group-hover:text-slate-200"}`;
  switch (name) {
    case "cockpit":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "bell":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M6 15V10a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 5a2 2 0 0 0 4 0" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "inbox":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 13h4l2 3h4l2-3h4" />
          <rect x="3" y="5" width="18" height="14" rx="2" />
        </svg>
      );
    case "clipboard":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4V3h6v1M9 10h6M9 14h6" strokeLinecap="round" />
        </svg>
      );
    case "wallet":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="6" width="18" height="13" rx="2" />
          <path d="M16 12.5h5" strokeLinecap="round" />
        </svg>
      );
    case "tag":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 4h7l9 9-7 7-9-9V4Z" />
          <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
        </svg>
      );
    case "box":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" />
          <path d="M3 7.5V16.5L12 21l9-4.5V7.5" />
          <path d="M12 12v9" />
        </svg>
      );
    case "truck":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 6h11v10H3zM14 9h4l3 3v4h-7V9Z" />
          <circle cx="7" cy="18" r="2" />
          <circle cx="17" cy="18" r="2" />
        </svg>
      );
    case "users":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="9" cy="8" r="3" />
          <path d="M3 19a6 6 0 0 1 12 0M16 11a2.5 2.5 0 1 0 0-5M21 19a4.5 4.5 0 0 0-4-4.4" strokeLinecap="round" />
        </svg>
      );
    case "check":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M9 11l3 3L20 6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" strokeLinecap="round" />
        </svg>
      );
    case "flask":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M9 3h6M10 3v5.5L5.5 17a2 2 0 0 0 1.8 3h9.4a2 2 0 0 0 1.8-3L14 8.5V3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "alert":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 9v4m0 4h.01" strokeLinecap="round" />
          <path d="M10.3 4.3 2.9 17.1A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.9L13.7 4.3a2 2 0 0 0-3.4 0Z" />
        </svg>
      );
    case "globe":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    case "key":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="8" cy="15" r="4" />
          <path d="M10.85 12.15 19 4m0 0h-3m3 0v3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "shield":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" />
        </svg>
      );
  }
}

export default function Nav({
  userName,
  roles,
  isAdmin,
  canSeeCost,
  logout,
  reminders,
  urgent,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
}: NavProps) {
  const path = usePathname() || "/";

  const isItemActive = (item: NavItemDef) => {
    const matched = item.exact
      ? path === item.href
      : path === item.href || path.startsWith(item.href + "/");
    if (matched) return true;
    return item.matchPrefixes?.some((prefix) => path === prefix || path.startsWith(prefix + "/")) ?? false;
  };

  const visibleDomains = NAV_DOMAINS.map((domain) => ({
    ...domain,
    items: domain.items.filter(
      (item) => (!item.costOnly || canSeeCost) && (!item.adminOnly || isAdmin),
    ),
  })).filter((domain) => domain.items.length > 0);

  return (
    <>
      <aside
        aria-label="主导航栏"
        className={`no-print fixed inset-y-0 left-0 z-30 flex flex-col border-r border-white/[0.08] bg-[#0F172A] text-slate-200 transition-[width] duration-200 md:flex ${
          collapsed ? "w-[232px] md:w-[68px]" : "w-[232px]"
        } ${mobileOpen ? "flex" : "hidden"}`}
      >
        {/* Brand Header */}
        <div
          className={`flex h-14 shrink-0 items-center border-b border-white/[0.08] ${
            collapsed ? "justify-between px-3 md:justify-center md:px-2" : "justify-between px-4"
          }`}
        >
          <Link
            href="/"
            onClick={onCloseMobile}
            className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-[#0EA5E9]"
            title="衣凡达业务系统 · 经营驾驶舱"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0284C7] shadow-sm">
              <svg
                className="h-4 w-4 text-white"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 5l7 8 7-8" />
                <path d="M12 13v7" />
                <path d="M7.5 19.5h9" strokeDasharray="2 2.2" />
              </svg>
            </span>
            <span className={collapsed ? "min-w-0 md:hidden" : "min-w-0"}>
              <span className="block truncate text-[13.5px] font-semibold tracking-tight text-white">
                衣凡达业务系统
              </span>
              <span className="block font-mono text-[10px] font-medium tracking-[0.14em] text-[#38BDF8] uppercase">
                YIFANDA · SEAM
              </span>
            </span>
          </Link>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
            title={collapsed ? "展开侧边栏" : "折叠侧边栏"}
            className={`hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white md:inline-flex ${
              collapsed ? "md:hidden" : ""
            }`}
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
              <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="关闭菜单"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white md:hidden"
          >
            ✕
          </button>
        </div>

        {/* 5 Core Business Domains */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3.5">
          {visibleDomains.map((domain) => (
            <div key={domain.id}>
              <div
                className={`px-2.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.08em] text-slate-500 uppercase ${
                  collapsed ? "md:hidden" : ""
                }`}
              >
                {domain.label}
              </div>
              {collapsed && <div className="mx-2 mb-1.5 hidden border-t border-white/[0.06] md:block" />}

              <div className="space-y-0.5">
                {domain.items.map((item) => {
                  const active = isItemActive(item);
                  if (item.isReminders) {
                    /* 注意：保留 span:last-child 为纯数字未读徽标以匹配 E2E M14-02 选择器断言 */
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onCloseMobile}
                        title={
                          collapsed
                            ? `${item.label}${reminders > 0 ? ` (${reminders})` : ""}`
                            : undefined
                        }
                        className={`group relative flex items-center rounded-lg py-2 text-[13px] transition-colors duration-150 ${
                          collapsed ? "gap-2.5 px-3 md:justify-center md:px-2" : "gap-2.5 px-3"
                        } ${
                          active
                            ? "bg-[rgba(14,165,233,0.12)] font-medium text-white shadow-[inset_3px_0_0_#0EA5E9]"
                            : "text-slate-300/90 hover:bg-white/[0.06] hover:text-white"
                        }`}
                      >
                        <NavIcon name={item.icon} active={active} />
                        <span className={collapsed ? "min-w-0 flex-1 truncate md:sr-only" : "min-w-0 flex-1 truncate"}>
                          {item.label}
                        </span>
                        {reminders > 0 && (
                          <span
                            className={`rounded-full font-semibold tabular-nums ${
                              collapsed
                                ? "px-1.5 py-0.5 text-[11px] leading-none md:absolute md:top-1 md:right-1 md:flex md:h-4 md:min-w-4 md:items-center md:justify-center md:px-1 md:text-[10px]"
                                : "px-1.5 py-0.5 text-[11px] leading-none"
                            } ${
                              urgent > 0 ? "bg-[#EF4444] text-white" : "bg-[#F59E0B] text-slate-950"
                            }`}
                          >
                            {reminders}
                          </span>
                        )}
                      </Link>
                    );
                  }

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onCloseMobile}
                      title={collapsed ? item.label : undefined}
                      className={`group flex items-center rounded-lg py-2 text-[13px] transition-colors duration-150 ${
                        collapsed ? "gap-2.5 px-3 md:justify-center md:px-2" : "gap-2.5 px-3"
                      } ${
                        active
                          ? "bg-[rgba(14,165,233,0.12)] font-medium text-white shadow-[inset_3px_0_0_#0EA5E9]"
                          : "text-slate-300/90 hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      <NavIcon name={item.icon} active={active} />
                      <span className={collapsed ? "min-w-0 truncate md:hidden" : "min-w-0 truncate"}>
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar Footer */}
        <div className="shrink-0 border-t border-white/[0.08] bg-slate-950/35 p-3">
          {collapsed && (
            <div className="mb-2 hidden justify-center md:flex">
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="展开侧边栏"
                title="展开侧边栏"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          )}

          <a
            href="/website"
            target="_blank"
            rel="noreferrer"
            title="访问品牌官网"
            className={`mb-2.5 flex items-center rounded-lg border border-sky-400/25 bg-sky-400/10 text-xs font-medium text-sky-300 transition-colors hover:bg-sky-400/20 hover:text-white ${
              collapsed ? "justify-between px-2.5 py-1.5 md:justify-center md:px-0 md:py-2" : "justify-between px-2.5 py-1.5"
            }`}
          >
            <span className={collapsed ? "md:hidden" : ""}>访问品牌官网</span>
            <span aria-hidden="true">↗</span>
          </a>

          <div className={`flex items-center gap-2 ${collapsed ? "md:justify-center" : ""}`}>
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0284C7]/25 text-xs font-semibold text-[#38BDF8]"
              title={`${userName} · ${roles.join("/")}`}
            >
              {userName.slice(0, 1)}
            </div>
            <div className={collapsed ? "min-w-0 flex-1 md:hidden" : "min-w-0 flex-1"}>
              <div className="truncate text-[12.5px] font-medium text-slate-100">{userName}</div>
              <div className="truncate text-[11px] text-slate-400">{roles.join(" / ")}</div>
            </div>
          </div>

          <div
            className={`mt-2.5 flex items-center gap-3 text-[11.5px] text-slate-400 ${
              collapsed ? "md:justify-center md:gap-0" : ""
            }`}
          >
            <Link
              href="/account/password"
              onClick={onCloseMobile}
              className={`hover:text-white ${collapsed ? "md:hidden" : ""}`}
            >
              修改密码
            </Link>
            <form action={logout}>
              <button
                type="submit"
                title="退出登录"
                className="cursor-pointer hover:text-white"
              >
                <span className={collapsed ? "md:hidden" : ""}>退出登录</span>
                {collapsed && (
                  <svg className="hidden h-4 w-4 md:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </form>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-20 bg-slate-950/45 backdrop-blur-[1px] md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
    </>
  );
}
