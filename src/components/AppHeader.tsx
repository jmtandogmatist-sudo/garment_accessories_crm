"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { resolveBreadcrumbs } from "@/lib/navigation";

export interface ReminderPreviewItem {
  readonly key: string;
  readonly level: "red" | "yel";
  readonly kind: string;
  readonly title: string;
  readonly href: string;
}

export interface AppHeaderProps {
  readonly userName: string;
  readonly roles: readonly string[];
  readonly isAdmin: boolean;
  readonly canSeeCost: boolean;
  readonly permissions: {
    readonly canWriteOrder: boolean;
    readonly canManageInquiry: boolean;
    readonly canWriteExp: boolean;
    readonly canWriteInv: boolean;
  };
  readonly reminders: number;
  readonly urgent: number;
  readonly reminderPreview: readonly ReminderPreviewItem[];
  readonly collapsed: boolean;
  readonly onToggleCollapse: () => void;
  readonly onOpenMobile: () => void;
  readonly logout: () => Promise<void>;
}

export default function AppHeader({
  userName,
  roles,
  isAdmin,
  canSeeCost,
  permissions,
  reminders,
  urgent,
  reminderPreview,
  collapsed,
  onToggleCollapse,
  onOpenMobile,
  logout,
}: AppHeaderProps) {
  const pathname = usePathname() || "/";
  const breadcrumbs = resolveBreadcrumbs(pathname);
  const [menuOpen, setMenuOpen] = useState<"create" | "notify" | "user" | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const openCmdK = () => {
    setMenuOpen(null);
    window.dispatchEvent(new Event("open-cmd-k"));
  };

  const quickCreateItems = [
    ...(permissions.canWriteOrder
      ? [{ href: "/orders/new", label: "+ 新建订单", desc: "登记客户接单或直接制单" }]
      : []),
    ...(permissions.canManageInquiry
      ? [{ href: "/inquiries?tab=%E6%96%B0%E7%BA%BF%E7%B4%A2", label: "+ 处理官网线索", desc: "跟进试样需求并转化客户/实验" }]
      : []),
    ...(permissions.canWriteExp
      ? [{ href: "/experiments/new", label: "+ 新建实验记录", desc: "录入面料、胶条型号与压烫参数" }]
      : []),
    ...(permissions.canWriteOrder || permissions.canWriteExp
      ? [{ href: "/issues/new", label: "+ 登记生产问题", desc: "追踪压胶开胶、起泡与工厂工艺偏差" }]
      : []),
    ...(permissions.canWriteInv
      ? [{ href: "/inventory/in", label: "+ 仓库手工入库", desc: "无订单采购、期初或样品入仓" }]
      : []),
    ...(canSeeCost
      ? [{ href: "/finance/statements", label: "+ 财务对账单", desc: "按客户/供应商周期生成结算单" }]
      : []),
  ];

  const primaryQuickHref = permissions.canWriteOrder
    ? "/orders/new"
    : permissions.canManageInquiry
      ? "/inquiries"
      : canSeeCost
        ? "/finance"
        : "/reminders";

  return (
    <header
      ref={containerRef}
      className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/95 px-4 backdrop-blur-sm md:px-6"
    >
      {/* 左侧：折叠开关 + 动态面包屑 */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="打开导航菜单"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-600 transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] md:hidden"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "展开左侧导航" : "折叠左侧导航"}
          title={collapsed ? "展开左侧导航" : "折叠左侧导航"}
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-500 transition-colors hover:border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#0F172A] md:inline-flex"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M9 4v16" />
          </svg>
        </button>

        <nav aria-label="面包屑导航" className="flex min-w-0 items-center gap-1.5 text-[13px]">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && <span className="text-slate-300 select-none">/</span>}
                {crumb.href && !isLast ? (
                  <Link
                    href={crumb.href}
                    className="hidden truncate text-[#64748B] transition-colors hover:text-[#0F172A] sm:inline"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className={`truncate ${isLast ? "font-semibold text-[#0F172A]" : "text-[#64748B]"}`}>
                    {crumb.label}
                  </span>
                )}
              </Fragment>
            );
          })}
        </nav>
      </div>

      {/* 中间：全局跨模块快捷搜索框 (⌘K) */}
      <div className="hidden max-w-md flex-1 justify-center md:flex">
        <button
          type="button"
          onClick={openCmdK}
          aria-label="打开全局快捷搜索"
          className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#64748B] transition-all hover:border-[#CBD5E1] hover:bg-white hover:text-[#0F172A]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
            <span className="truncate">搜索型号 MC-305 / 订单号 / 客户名称...</span>
          </span>
          <kbd className="shrink-0 rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-500">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* 右侧：快捷新建 + 消息通知中心 + 操作员头像角色标签 */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={openCmdK}
          aria-label="快速搜索"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-600 md:hidden"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
        </button>

        {/* 快捷新建 */}
        <div className="relative">
          {quickCreateItems.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => (prev === "create" ? null : "create"))}
                aria-expanded={menuOpen === "create"}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0284C7] px-3 text-[12.5px] font-medium whitespace-nowrap text-white shadow-[0_1px_2px_rgba(2,132,199,0.25)] transition-colors hover:bg-[#0369A1]"
              >
                <span>+ 新建订单 / 线索</span>
                <svg className="hidden h-3.5 w-3.5 opacity-80 sm:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              {menuOpen === "create" && (
                <div className="animate-modal-in absolute right-0 mt-2 w-64 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    快捷新建入口
                  </div>
                  {quickCreateItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMenuOpen(null)}
                      className="block rounded-lg px-2.5 py-2 transition-colors hover:bg-[#F8FAFC]"
                    >
                      <div className="text-[13px] font-medium text-[#0F172A]">{item.label}</div>
                      <div className="text-[11.5px] text-[#64748B]">{item.desc}</div>
                    </Link>
                  ))}
                </div>
              )}
            </>
          ) : (
            <Link
              href={primaryQuickHref}
              className="inline-flex h-8 items-center rounded-lg bg-[#0284C7] px-3 text-[12.5px] font-medium text-white hover:bg-[#0369A1]"
            >
              工作台概览
            </Link>
          )}
        </div>

        {/* 消息通知中心 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => (prev === "notify" ? null : "notify"))}
            aria-label="消息通知中心"
            aria-expanded={menuOpen === "notify"}
            className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-600 transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
              <path d="M6 15V10a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 5a2 2 0 0 0 4 0" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {reminders > 0 && (
              <span
                className={`absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums ${
                  urgent > 0 ? "bg-[#EF4444] text-white" : "bg-[#F59E0B] text-slate-950"
                }`}
              >
                {reminders > 99 ? "99+" : reminders}
              </span>
            )}
          </button>

          {menuOpen === "notify" && (
            <div className="animate-modal-in absolute right-0 mt-2 w-80 rounded-xl border border-[#E2E8F0] bg-white shadow-lg">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-3.5 py-2.5">
                <div className="text-[13px] font-semibold text-[#0F172A]">
                  消息通知中心 <span className="ml-1 font-mono text-xs text-slate-500">({reminders})</span>
                </div>
                <Link
                  href="/reminders"
                  onClick={() => setMenuOpen(null)}
                  className="text-xs font-medium text-[#0284C7] hover:underline"
                >
                  全部提醒 →
                </Link>
              </div>
              <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {reminderPreview.length > 0 ? (
                  reminderPreview.map((r) => (
                    <Link
                      key={r.key}
                      href={r.href}
                      onClick={() => setMenuOpen(null)}
                      className="block px-3.5 py-2.5 transition-colors hover:bg-[#F8FAFC]"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            r.level === "red" ? "bg-[#EF4444]" : "bg-[#F59E0B]"
                          }`}
                        />
                        <span className="text-[11px] font-medium text-slate-500">{r.kind}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[12.5px] font-medium text-[#0F172A]">{r.title}</div>
                    </Link>
                  ))
                ) : (
                  <div className="px-4 py-6 text-center text-xs text-slate-400">
                    当前没有待处理的个人提醒
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs">
                <Link href="/tasks" onClick={() => setMenuOpen(null)} className="font-medium text-slate-600 hover:text-[#0F172A]">
                  跟进任务看板
                </Link>
                {isAdmin && (
                  <Link href="/settings/notify" onClick={() => setMenuOpen(null)} className="font-medium text-[#0284C7] hover:underline">
                    企业微信推送设置
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 当前操作员头像与角色标签 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => (prev === "user" ? null : "user"))}
            aria-expanded={menuOpen === "user"}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white py-1 pr-2.5 pl-1.5 text-left transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0284C7]/12 text-[11.5px] font-semibold text-[#0284C7]">
              {userName.slice(0, 1)}
            </span>
            <span className="hidden text-[12.5px] font-medium text-[#0F172A] sm:inline">
              {userName}
              <span className="mx-1 text-slate-300">·</span>
              <span className="text-[#64748B]">{roles.join("/")}</span>
            </span>
          </button>

          {menuOpen === "user" && (
            <div className="animate-modal-in absolute right-0 mt-2 w-52 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
              <div className="border-b border-slate-100 px-2.5 py-2">
                <div className="text-[13px] font-semibold text-[#0F172A]">{userName}</div>
                <div className="text-[11.5px] text-[#64748B]">角色：{roles.join(" / ")}</div>
              </div>
              <Link
                href="/account/password"
                onClick={() => setMenuOpen(null)}
                className="mt-1 block rounded-lg px-2.5 py-1.5 text-[13px] text-slate-700 hover:bg-[#F8FAFC]"
              >
                修改登录密码
              </Link>
              <a
                href="/website"
                target="_blank"
                rel="noreferrer"
                onClick={() => setMenuOpen(null)}
                className="block rounded-lg px-2.5 py-1.5 text-[13px] text-slate-700 hover:bg-[#F8FAFC]"
              >
                打开品牌官网 ↗
              </a>
              <form action={logout} className="mt-1 border-t border-slate-100 pt-1">
                <button
                  type="submit"
                  className="w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-[13px] text-red-600 hover:bg-red-50"
                >
                  退出登录
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
