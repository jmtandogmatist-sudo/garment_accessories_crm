"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Hit = { kind: string; title: string; subtitle: string; href: string; badge?: string };

const QUICK_ACTIONS: (Hit & { costOnly?: boolean; adminOnly?: boolean })[] = [
  { kind: "快捷动作", title: "+ 新建订单", subtitle: "登记接单或直接制单", href: "/orders/new" },
  { kind: "快捷动作", title: "+ 新建实验记录", subtitle: "记录面料、胶条型号与压烫工艺", href: "/experiments/new" },
  { kind: "快捷动作", title: "+ 登记生产问题", subtitle: "关联订单与实验，对比工厂工艺差异", href: "/issues/new" },
  { kind: "快捷动作", title: "+ 仓库手工入库", subtitle: "期初、无订单采购或样品入库", href: "/inventory/in" },
  { kind: "工作台", title: "经营驾驶舱", subtitle: "交期风险监控、营收毛利与 14 天排期", href: "/" },
  { kind: "工作台", title: "我的待办与提醒", subtitle: "查看待办预警与跟进任务", href: "/reminders" },
  { kind: "销售与履约", title: "官网线索中心", subtitle: "查看官网新需求并一键转化", href: "/inquiries" },
  { kind: "销售与履约", title: "对账结算总览", subtitle: "客户应收、供应商应付、开票与收付款", href: "/finance", costOnly: true },
  { kind: "产品与供应链", title: "产品价格库", subtitle: "按品类与规格矩阵查询热熔胶膜报价", href: "/products" },
  { kind: "系统治理", title: "官网内容发布中心", subtitle: "脱敏审核并发布产品/案例到公开官网", href: "/publish", adminOnly: true },
  { kind: "系统治理", title: "操作日志", subtitle: "追溯关键敏感写操作记录", href: "/audit", adminOnly: true },
];

export default function CommandPalette({ canSeeCost, isAdmin }: { canSeeCost: boolean; isAdmin: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const defaults = QUICK_ACTIONS.filter((a) => (!a.costOnly || canSeeCost) && (!a.adminOnly || isAdmin));
  const items = q.trim() ? results : defaults;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onCustom = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-cmd-k", onCustom);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-cmd-k", onCustom);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
      setIdx(0);
    } else {
      setQ("");
      setResults([]);
    }
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (!open || !term) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (res.ok) {
          const data = (await res.json()) as { items: Hit[] };
          setResults(data.items ?? []);
          setIdx(0);
        }
      } catch {
        // ignore abort
      } finally {
        setLoading(false);
      }
    }, 160);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, open]);

  if (!open) return null;

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="全局快速搜索与命令面板"
    >
      <div
        className="animate-modal-in w-full max-w-xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] px-4 py-3">
          <svg className="h-4 w-4 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && items[idx]) {
                e.preventDefault();
                go(items[idx].href);
              }
            }}
            placeholder="搜索型号 MC-305 / 订单号 / 客户名称..."
            className="w-full bg-transparent text-[14px] text-[#0F172A] outline-none placeholder:text-slate-400"
          />
          {loading && <span className="text-[11px] font-medium text-[#0284C7]">搜索中…</span>}
          <kbd className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] text-slate-500">ESC</kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {items.length > 0 ? (
            <ul className="space-y-0.5">
              {items.map((item, i) => (
                <li key={`${item.kind}-${item.href}-${i}`}>
                  <button
                    type="button"
                    onMouseEnter={() => setIdx(i)}
                    onClick={() => go(item.href)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      i === idx ? "bg-[#E0F2FE]/65 text-[#0F172A]" : "text-slate-700 hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600">{item.kind}</span>
                        <span className="truncate text-[13.5px] font-medium">{item.title}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[12px] text-[#64748B]">{item.subtitle}</div>
                    </div>
                    {item.badge && <span className="badge b-gray shrink-0">{item.badge}</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              {loading ? "正在跨模块检索…" : "没有找到匹配记录，换个订单号 / 型号 / 客户名试试"}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-[11px] text-[#64748B]">
          <div className="flex items-center gap-3">
            <span>↑↓ 选择</span>
            <span>↵ 打开</span>
            <span>ESC 关闭</span>
          </div>
          <span>衣凡达全局命令面板</span>
        </div>
      </div>
    </div>
  );
}
