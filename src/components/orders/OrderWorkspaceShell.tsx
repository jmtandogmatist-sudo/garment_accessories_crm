"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type OrderTabId = "all" | "plans" | "purchases" | "shipments" | "collab";

type OrderTabContextValue = {
  active: OrderTabId;
  setActive: (tab: OrderTabId) => void;
};

const OrderTabCtx = createContext<OrderTabContextValue | null>(null);

interface OrderWorkspaceShellProps {
  isReturn: boolean;
  counts: {
    plans: number;
    purchases: number;
    pendingReceipts: number;
    shipments: number;
    unsignedShipments: number;
    collab: number;
  };
  children: React.ReactNode;
}

const ANCHOR_TAB_MAP: Record<string, OrderTabId> = {
  "#delivery-plan": "plans",
  "#purchase-batches": "purchases",
  "#shipment-batches": "shipments",
  "#attachments": "collab",
};

export function OrderWorkspaceShell({ isReturn, counts, children }: OrderWorkspaceShellProps) {
  // 新打开订单详情默认「全部展开」，防止跟单漏看下游风险预警
  const [active, setActive] = useState<OrderTabId>("all");

  useEffect(() => {
    const onHashOrJump = (e: Event) => {
      const target = (e.target as HTMLElement | null)?.closest("a[href^='#']") as HTMLAnchorElement | null;
      if (!target) return;
      const hash = target.getAttribute("href") ?? "";
      if (hash.startsWith("#shipment-")) {
        if (active !== "all" && active !== "shipments") setActive("shipments");
        return;
      }
      const mapped = ANCHOR_TAB_MAP[hash];
      if (mapped && active !== "all" && active !== mapped) {
        setActive(mapped);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      if (e.key === "1") setActive("all");
      else if (e.key === "2" && !isReturn) setActive("plans");
      else if (e.key === "3" && !isReturn) setActive("purchases");
      else if (e.key === "4" && !isReturn) setActive("shipments");
      else if (e.key === (isReturn ? "2" : "5")) setActive("collab");
    };

    document.addEventListener("click", onHashOrJump);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onHashOrJump);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [active, isReturn]);

  const tabs: {
    id: OrderTabId;
    label: string;
    shortcut: string;
    badge?: number | string;
    alert?: boolean;
  }[] = isReturn
    ? [
        { id: "all", label: "全部展开", shortcut: "1" },
        { id: "collab", label: "跟进 · 实验 · 附件 · 问题", shortcut: "2", badge: counts.collab },
      ]
    : [
        { id: "all", label: "全部展开", shortcut: "1" },
        { id: "plans", label: "交付计划", shortcut: "2", badge: counts.plans },
        {
          id: "purchases",
          label: "采购质检",
          shortcut: "3",
          badge: counts.pendingReceipts > 0 ? `${counts.purchases} · 待检${counts.pendingReceipts}` : counts.purchases,
          alert: counts.pendingReceipts > 0,
        },
        {
          id: "shipments",
          label: "发货物流",
          shortcut: "4",
          badge: counts.unsignedShipments > 0 ? `${counts.shipments} · 待签${counts.unsignedShipments}` : counts.shipments,
          alert: counts.unsignedShipments > 0,
        },
        { id: "collab", label: "跟进 · 实验 · 附件 · 问题", shortcut: "5", badge: counts.collab },
      ];

  return (
    <OrderTabCtx.Provider value={{ active, setActive }}>
      <div className="space-y-4">
        <div
          className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          role="tablist"
          aria-label="订单作业区视角切换"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => {
              const selected = active === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActive(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all ${
                    selected
                      ? "bg-brand-navy text-white shadow-xs"
                      : "text-ink-secondary hover:bg-surface-ice hover:text-brand-navy"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums ${
                        selected
                          ? "bg-white/18 text-white"
                          : tab.alert
                            ? "bg-amber-100 text-amber-800 font-semibold"
                            : "bg-surface-ice text-muted"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <span className="hidden xl:inline-flex items-center gap-1.5 font-mono text-[11px] text-muted">
            <span>快捷键</span>
            <kbd className="rounded border border-border-subtle bg-canvas px-1.5 py-0.5 text-[10px]">1–{tabs.length}</kbd>
            <span>切换视角</span>
          </span>
        </div>

        {children}
      </div>
    </OrderTabCtx.Provider>
  );
}

/**
 * 保留所有子节点挂载在 SSR HTML 中（仅用 CSS 控制可见性），
 * 以同时支持极速聚焦切换、Browser Print 自动全展开及 E2E HTML 表单定位。
 */
export function OrderTabPanel({
  tab,
  children,
}: {
  tab: Exclude<OrderTabId, "all">;
  children: React.ReactNode;
}) {
  const ctx = useContext(OrderTabCtx);
  const visible = !ctx || ctx.active === "all" || ctx.active === tab;
  return (
    <div className={`order-tab-panel space-y-4 ${visible ? "" : "hidden"}`}>
      {children}
    </div>
  );
}
