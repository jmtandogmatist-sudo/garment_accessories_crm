"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";

const NAV_LINKS = [
  { href: "/website#applications", label: "选型向导", match: "applications" },
  { href: "/website/products", label: "产品中心", match: "/website/products" },
  { href: "/website#lab", label: "实验验证", match: "lab" },
  { href: "/website#knowledge", label: "工程笔记", match: "/website/knowledge" },
] as const;

export function WebsiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (match: string) => {
    if (!pathname) return false;
    return match.startsWith("/") ? pathname.startsWith(match) : false;
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0B1E30]/95 backdrop-blur-md border-b border-white/10 text-white">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 h-16 sm:h-[70px] flex items-center justify-between gap-4">
        <Link
          href="/website"
          className="inline-flex items-center gap-3 shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#65D3CF] rounded"
          aria-label="衣凡达官网首页"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-white p-1 shadow-sm transition-transform group-hover:scale-[1.03]">
            <Image
              src="/brand/yifanda-mark.svg"
              alt=""
              width={32}
              height={32}
              className="h-full w-full object-contain"
              priority
            />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-[16px] font-bold tracking-tight text-white">
              衣凡达
            </span>
            <span className="mt-1 font-mono text-[10px] tracking-[0.18em] text-[#65D3CF] uppercase">
              YIFANDA · SEAM LAB
            </span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-1 lg:gap-2" aria-label="官网主导航">
          {NAV_LINKS.map((item) => {
            const active = isActive(item.match);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`px-3.5 py-2 rounded-md text-[14px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-white/12 text-white"
                    : "text-[#CBD7E0] hover:text-white hover:bg-white/6"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <Link
            href="/login"
            className="text-[13.5px] font-medium text-[#CBD7E0] hover:text-white px-3 py-2 rounded-md border border-white/15 hover:border-white/35 transition-colors whitespace-nowrap"
          >
            进入业务系统
          </Link>
          <Link
            href="/website#contact"
            className="inline-flex items-center justify-center rounded-md bg-[#00A6A6] hover:bg-[#19B8B8] px-4 py-2 text-[13.5px] font-bold text-[#071726] shadow-sm transition-colors whitespace-nowrap"
          >
            申请试样 / 选型
          </Link>
        </div>

        <div className="flex md:hidden items-center gap-2">
          <Link
            href="/website#contact"
            className="inline-flex items-center justify-center rounded-md bg-[#00A6A6] px-3 py-1.5 text-[12.5px] font-bold text-[#071726] whitespace-nowrap"
          >
            提交需求
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="website-mobile-nav"
            aria-label={mobileOpen ? "关闭菜单" : "打开导航菜单"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/20 text-white hover:bg-white/10 transition-colors"
          >
            {mobileOpen ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="website-mobile-nav"
          className="md:hidden border-t border-white/10 bg-[#081624] px-4 py-4 space-y-2"
        >
          <nav className="flex flex-col gap-1" aria-label="移动端导航">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-md text-[15px] font-medium text-[#E2E8F0] hover:bg-white/10 hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="w-full text-center px-3 py-2.5 rounded-md border border-white/20 text-[14px] font-medium text-[#CBD7E0]"
            >
              进入业务系统
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
