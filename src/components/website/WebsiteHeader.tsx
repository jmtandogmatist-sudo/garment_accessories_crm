"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";

const NAV_LINKS = [
  { href: "/website#applications", label: "选型向导", sectionId: "applications", routePrefix: "" },
  { href: "/website/products", label: "产品中心", sectionId: "", routePrefix: "/website/products" },
  { href: "/website#lab", label: "实验验证", sectionId: "lab", routePrefix: "" },
  { href: "/website/knowledge", label: "工程笔记", sectionId: "knowledge", routePrefix: "/website/knowledge" },
] as const;

export function WebsiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("");

  useEffect(() => {
    if (pathname !== "/website") {
      setActiveSection("");
      return;
    }

    const syncHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (hash === "applications" || hash === "lab" || hash === "knowledge") {
        setActiveSection(hash);
      } else if (!hash || hash === "top" || hash === "contact") {
        setActiveSection("");
      }
    };

    syncHash();
    window.addEventListener("hashchange", syncHash);

    const targets = ["applications", "lab", "knowledge"]
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    let observer: IntersectionObserver | null = null;
    if (targets.length > 0 && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          if (visible[0]?.target.id) {
            setActiveSection(visible[0].target.id);
          }
        },
        { rootMargin: "-28% 0px -55% 0px", threshold: [0.1, 0.35] },
      );
      targets.forEach((el) => observer?.observe(el));
    }

    return () => {
      window.removeEventListener("hashchange", syncHash);
      observer?.disconnect();
    };
  }, [pathname]);

  const isActive = (item: (typeof NAV_LINKS)[number]) => {
    if (!pathname) return false;
    if (item.routePrefix && pathname.startsWith(item.routePrefix)) return true;
    return pathname === "/website" && Boolean(item.sectionId) && activeSection === item.sectionId;
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#DCE5EB] text-[#0F172A]">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 h-16 sm:h-[68px] flex items-center justify-between gap-2 sm:gap-4">
        <Link
          href="/website"
          onClick={() => setActiveSection("")}
          className="inline-flex items-center gap-2.5 sm:gap-3 min-w-0 group rounded py-1"
          aria-label="衣凡达官网首页"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#F7F9FB] border border-[#DCE5EB] p-1 transition-transform group-hover:scale-[1.03]">
            <Image
              src="/brand/yifanda-mark.svg"
              alt=""
              width={32}
              height={32}
              className="h-full w-full object-contain"
              priority
            />
          </span>
          <span className="flex flex-col leading-none min-w-0">
            <span className="text-[16px] font-bold tracking-tight text-[#0F172A]">
              衣凡达
            </span>
            <span className="hidden sm:block mt-1 font-mono text-[12px] font-medium tracking-[0.12em] text-[#087F7D] uppercase whitespace-nowrap">
              YIFANDA | SEAM SOLUTIONS
            </span>
            <span className="sm:hidden mt-0.5 font-mono text-[12px] font-medium tracking-[0.06em] text-[#087F7D] uppercase">
              YIFANDA
            </span>
          </span>
        </Link>

        <nav className="hidden md:flex h-full items-center gap-1 lg:gap-2" aria-label="官网主导航">
          {NAV_LINKS.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (item.sectionId && pathname === "/website") {
                    setActiveSection(item.sectionId);
                  }
                }}
                aria-current={active ? "page" : undefined}
                className={`relative inline-flex items-center h-full px-3.5 text-[14.5px] tracking-[0.015em] whitespace-nowrap transition-colors ${
                  active
                    ? "text-[#0F172A] font-semibold"
                    : "text-[#475569] font-medium hover:text-[#0F172A]"
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-3 right-3 bottom-0 h-[2.5px] rounded-t bg-[#00A6A6]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <Link
            href="/login"
            className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-md border border-[#CBD7E0] bg-white hover:border-[#12304A] hover:bg-[#F8FAFC] text-[14px] font-medium text-[#12304A] transition-colors whitespace-nowrap"
          >
            进入业务系统
          </Link>
          <Link
            href="/website#contact"
            className="inline-flex items-center justify-center min-h-[40px] rounded-md bg-[#087F7D] hover:bg-[#066765] px-4 text-[14px] font-semibold text-white shadow-xs transition-colors whitespace-nowrap"
          >
            寄布试压
          </Link>
        </div>

        <div className="flex md:hidden items-center gap-2 shrink-0">
          <Link
            href="/website#contact"
            className="inline-flex items-center justify-center min-h-[38px] rounded-md bg-[#087F7D] hover:bg-[#066765] px-3 text-[13px] font-semibold text-white whitespace-nowrap"
          >
            寄布试压
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="website-mobile-nav"
            aria-label={mobileOpen ? "关闭菜单" : "打开导航菜单"}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#CBD7E0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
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
          className="md:hidden border-t border-[#DCE5EB] bg-white px-4 py-4 space-y-3"
        >
          <nav className="flex flex-col gap-1.5" aria-label="移动端导航">
            {NAV_LINKS.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    if (item.sectionId && pathname === "/website") {
                      setActiveSection(item.sectionId);
                    }
                    setMobileOpen(false);
                  }}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-md text-[15px] transition-colors ${
                    active
                      ? "bg-[#E6F6F6] border-l-2 border-l-[#087F7D] text-[#0F172A] font-semibold"
                      : "text-[#334155] font-medium hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="font-mono text-[12px] font-medium text-[#087F7D]">当前页</span>
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="pt-3 border-t border-[#DCE5EB] flex flex-col gap-2.5">
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="w-full text-center px-3.5 py-2.5 rounded-md border border-[#CBD7E0] bg-white text-[14.5px] font-medium text-[#12304A]"
            >
              进入业务系统
            </Link>
            <Link
              href="/website#contact"
              onClick={() => setMobileOpen(false)}
              className="w-full text-center px-3.5 py-2.5 rounded-md bg-[#087F7D] text-[14.5px] font-semibold text-white"
            >
              寄布试压
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
