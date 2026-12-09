"use client";

import { useEffect, useState } from "react";
import AppHeader, { type ReminderPreviewItem } from "./AppHeader";
import CommandPalette from "./CommandPalette";
import Nav from "./Nav";

export interface AppShellProps {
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
  readonly logout: () => Promise<void>;
  readonly reminders: number;
  readonly urgent: number;
  readonly reminderPreview: readonly ReminderPreviewItem[];
  readonly bannerText?: string;
  readonly children: React.ReactNode;
}

const STORAGE_KEY = "yifanda.sidebar.collapsed";

export default function AppShell({
  userName,
  roles,
  isAdmin,
  canSeeCost,
  permissions,
  logout,
  reminders,
  urgent,
  reminderPreview,
  bannerText,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore storage access issues
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage access issues
      }
      return next;
    });
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC]">
      <CommandPalette canSeeCost={canSeeCost} isAdmin={isAdmin} />

      <Nav
        userName={userName}
        roles={roles}
        isAdmin={isAdmin}
        canSeeCost={canSeeCost}
        logout={logout}
        reminders={reminders}
        urgent={urgent}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapse={toggleCollapse}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={`flex min-h-[100dvh] flex-col transition-[padding-left] duration-200 print:pl-0 ${
          collapsed ? "md:pl-[68px]" : "md:pl-[232px]"
        }`}
      >
        <AppHeader
          userName={userName}
          roles={roles}
          isAdmin={isAdmin}
          canSeeCost={canSeeCost}
          permissions={permissions}
          reminders={reminders}
          urgent={urgent}
          reminderPreview={reminderPreview}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
          onOpenMobile={() => setMobileOpen(true)}
          logout={logout}
        />

        <main className="flex-1">
          <div className="mx-auto max-w-[1400px] px-4 py-5 md:px-6">
            {bannerText && (
              <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-[13px] font-medium text-amber-900">
                {bannerText}
              </p>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
