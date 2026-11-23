"use client";
import { createContext, useContext, useEffect, useState } from "react";

/**
 * 导出模块勾选：每个模块卡片左侧有一个勾选框，右上角的导出按钮只导出勾选的模块。
 * 勾选结果会记在浏览器里，下次打开同类页面沿用。
 */
type Ctx = { selected: Set<string>; toggle: (k: string) => void; setAll: (on: boolean) => void; all: [string, string][] };
const ExportCtx = createContext<Ctx | null>(null);

export function ExportProvider({ storageKey, sections, children }: { storageKey: string; sections: [string, string][]; children: React.ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(sections.map(([k]) => k)));
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`export:${storageKey}`) || "null");
      if (Array.isArray(saved)) setSelected(new Set(saved.filter((k: string) => sections.some(([a]) => a === k))));
    } catch {}
  }, [storageKey, sections]);
  const save = (s: Set<string>) => {
    setSelected(s);
    localStorage.setItem(`export:${storageKey}`, JSON.stringify([...s]));
  };
  const toggle = (k: string) => {
    const s = new Set(selected);
    if (s.has(k)) s.delete(k); else s.add(k);
    save(s);
  };
  const setAll = (on: boolean) => save(new Set(on ? sections.map(([k]) => k) : []));
  return <ExportCtx.Provider value={{ selected, toggle, setAll, all: sections }}>{children}</ExportCtx.Provider>;
}

/** 放在模块卡片里：宽屏显示在卡片左侧空白处，窄屏显示在卡片标题前 */
export function ExportCheck({ k }: { k: string }) {
  const ctx = useContext(ExportCtx);
  if (!ctx) return null;
  const label = ctx.all.find(([a]) => a === k)?.[1] ?? k;
  const on = ctx.selected.has(k);
  const box = (cls: string) => (
    <label className={`no-print cursor-pointer select-none items-center gap-1 text-xs ${cls}`} title={on ? `导出时包含"${label}"` : `导出时不包含"${label}"`}>
      <input type="checkbox" checked={on} onChange={() => ctx.toggle(k)} className="h-4 w-4 accent-blue-600" />
    </label>
  );
  return (
    <>
      {box("absolute -left-9 top-4 hidden 2xl:flex")}
      {box("float-left mr-2 mt-0.5 flex 2xl:hidden")}
    </>
  );
}

/** 导出按钮 + 模块清单（也可以在这里勾选） */
export function ExportButtons({ base }: { base: string }) {
  const ctx = useContext(ExportCtx);
  const [open, setOpen] = useState(false);
  if (!ctx) return null;
  const keys = ctx.all.map(([k]) => k).filter((k) => ctx.selected.has(k));
  const href = (fmt: string) => `${base}?format=${fmt}&sections=${keys.join(",")}`;
  const none = keys.length === 0;
  return (
    <div className="relative flex items-center gap-2">
      <button type="button" className="btn" onClick={() => setOpen(!open)}>导出模块（{keys.length}/{ctx.all.length}）▾</button>
      <a href={none ? undefined : href("pdf")} className={`btn ${none ? "pointer-events-none opacity-40" : ""}`}>导出 PDF</a>
      <a href={none ? undefined : href("docx")} className={`btn ${none ? "pointer-events-none opacity-40" : ""}`}>导出 Word</a>
      {open && (
        <div className="absolute right-0 top-10 z-20 w-60 rounded-lg border border-gray-200 bg-white p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-gray-500">勾选要导出的模块</span>
            <span className="space-x-2"><button type="button" className="link" onClick={() => ctx.setAll(true)}>全选</button><button type="button" className="link" onClick={() => ctx.setAll(false)}>全不选</button></span>
          </div>
          {ctx.all.map(([k, l]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 py-1 text-[13px]">
              <input type="checkbox" checked={ctx.selected.has(k)} onChange={() => ctx.toggle(k)} className="h-4 w-4 accent-blue-600" />{l}
            </label>
          ))}
          <p className="sub mt-2">页面上每个模块左侧也有勾选框，和这里同步。</p>
        </div>
      )}
    </div>
  );
}
