/**
 * 测试用的小型"浏览器"：带登录 Cookie 访问页面、像用户一样提交页面上的表单。
 * 只走系统对外的 HTTP 接口，不直接改数据库。
 */
import { parse, type HTMLElement } from "node-html-parser";

export type OrderItemInput = { modelCode: string; qty: number; price: number; seriesId?: number | null; thickness?: number | null; width?: number | null; color?: string; unit?: string; schemeId?: number | null; mismatchReason?: string; productSpecId?: number; substituteFromId?: number; substitutionNote?: string };

export const BASE = process.env.TEST_BASE || "http://localhost:3100";

export type Page = { status: number; url: string; html: string; root: HTMLElement; err: string | null; msg: string | null; text: string; ms: number };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export class Session {
  cookie = "";
  constructor(public label = "") {}

  private async raw(url: string, init: RequestInit = {}) {
    // 开发模式的服务器内存占用高时会自动重启几秒钟：连接失败就等一等再试
    let res: Response | undefined;
    for (let i = 0; ; i++) {
      try {
        res = await fetch(url.startsWith("http") ? url : BASE + url, { ...init, redirect: "manual", headers: { ...(init.headers ?? {}), ...(this.cookie ? { cookie: this.cookie } : {}) } });
        break;
      } catch (e) {
        if (i >= 10) throw e;
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) {
      const [kv] = c.split(";");
      const [k, v] = kv.split("=");
      if (k === "sid") this.cookie = v ? `sid=${v}` : "";
    }
    return res;
  }

  /** 访问页面，自动跟随跳转 */
  async get(url: string, init: RequestInit = {}): Promise<Page> {
    const t0 = Date.now();
    let res = await this.raw(url, init);
    let final = url;
    for (let i = 0; i < 6 && [301, 302, 303, 307, 308].includes(res.status); i++) {
      final = new URL(res.headers.get("location")!, BASE).toString().replace(BASE, "");
      res = await this.raw(final);
    }
    const html = await res.text();
    const root = parse(html);
    const main = root.querySelector("main") ?? root;
    return {
      status: res.status, url: decodeURIComponent(final), html, root, ms: Date.now() - t0,
      err: root.querySelector(".err") ? clean(root.querySelector(".err")!.text) : null,
      msg: main.querySelector(".warn") ? clean(main.querySelector(".warn")!.text) : null,
      text: clean(main.text),
    };
  }

  /** 下载接口（导出、附件），返回状态、类型和内容 */
  async download(url: string) {
    const res = await this.raw(url);
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, type: res.headers.get("content-type") ?? "", size: buf.length, buf, location: res.headers.get("location") };
  }

  /** 请求 JSON API */
  async json<T = unknown>(url: string) {
    const res = await this.raw(url);
    const text = await res.text();
    return { status: res.status, data: JSON.parse(text) as T };
  }

  /**
   * 提交页面上的一个表单。pick 用来选表单（按钮文字或自定义条件），vals 覆盖字段值。
   * 找不到表单时返回 null（常用来断言"这个按钮不应该出现"）。
   */
  async submit(pageUrl: string, pick: string | ((f: HTMLElement) => boolean), vals: Record<string, string | string[] | File> = {}): Promise<Page | null> {
    const page = await this.get(pageUrl);
    const match = typeof pick === "string" ? (f: HTMLElement) => f.querySelectorAll("button").some((b) => clean(b.text).startsWith(pick)) : pick;
    const form = page.root.querySelectorAll("form").find(match);
    if (!form) return null;
    const fd = new FormData();
    for (const el of form.querySelectorAll("input,select,textarea")) {
      const name = el.getAttribute("name");
      const type = el.getAttribute("type");
      if (!name || type === "file") continue;
      if ((type === "checkbox" || type === "radio") && el.getAttribute("checked") === undefined) continue;
      if (el.tagName === "SELECT") {
        const o = el.querySelector("option[selected]") ?? el.querySelector("option");
        fd.append(name, o ? o.getAttribute("value") ?? o.text : "");
      } else fd.append(name, el.tagName === "TEXTAREA" ? el.text : el.getAttribute("value") ?? "");
    }
    for (const [k, v] of Object.entries(vals)) {
      fd.delete(k);
      if (Array.isArray(v)) v.forEach((x) => fd.append(k, x));
      else fd.append(k, v as string | File);
    }
    const action = form.getAttribute("action");
    const target = action && action.startsWith("/api") ? action : page.url.split("#")[0];
    return this.get(target, { method: "POST", body: fd });
  }

  /** 在已经拿到的页面上提交表单（用于提交后才出现的表单，如导入预览后的"确认导入"） */
  async submitOn(page: Page, pick: string | ((f: HTMLElement) => boolean), vals: Record<string, string | string[] | File> = {}): Promise<Page | null> {
    const match = typeof pick === "string" ? (f: HTMLElement) => f.querySelectorAll("button").some((b) => clean(b.text).startsWith(pick)) : pick;
    const form = page.root.querySelectorAll("form").find(match);
    if (!form) return null;
    const fd = new FormData();
    for (const el of form.querySelectorAll("input,select,textarea")) {
      const name = el.getAttribute("name");
      const type = el.getAttribute("type");
      if (!name || type === "file") continue;
      if ((type === "checkbox" || type === "radio") && el.getAttribute("checked") === undefined) continue;
      if (el.tagName === "SELECT") {
        const o = el.querySelector("option[selected]") ?? el.querySelector("option");
        fd.append(name, o ? o.getAttribute("value") ?? o.text : "");
      } else fd.append(name, el.tagName === "TEXTAREA" ? el.text : el.getAttribute("value") ?? "");
    }
    for (const [k, v] of Object.entries(vals)) {
      fd.delete(k);
      if (Array.isArray(v)) v.forEach((x) => fd.append(k, x));
      else fd.append(k, v as string | File);
    }
    return this.get(page.url.split("#")[0], { method: "POST", body: fd });
  }

  /**
   * 保存订单（录单页是前端组件，这里按浏览器实际提交的内容调用同一个保存动作）。
   * 返回保存后的页面；被系统拒绝时返回 err。
   */
  async saveOrder(pageUrl: string, header: Record<string, string | number | null | undefined>, items: OrderItemInput[]): Promise<Page> {
    const page = await this.get(pageUrl);
    const id = [...page.html.matchAll(/\\"id\\":\\"(40[0-9a-f]{30,})\\",\\"bound\\":null/g)].map((m) => m[1])[0];
    if (!id) throw new Error(`在 ${pageUrl} 找不到保存订单的动作（页面：${page.url}）`);
    const fd = new FormData();
    const editId = page.root.querySelector("input[name=id]")?.getAttribute("value");
    if (editId) fd.append("id", editId);
    for (const [k, v] of Object.entries({ taxIncluded: "1", shipMode: "供应商直发", settlement: "月结", ...header })) if (v != null) fd.append(k, String(v));
    fd.append("items", JSON.stringify(items.map((it) => ({ seriesId: null, thickness: null, width: null, color: "", unit: "米", schemeId: null, mismatchReason: "", ...it }))));
    fd.append(`$ACTION_ID_${id}`, "");
    const res = await this.get(page.url.split("?")[0] + (pageUrl.includes("?") ? "?" + pageUrl.split("?")[1] : ""), { method: "POST", body: fd });
    if (res.status >= 500) {
      const m = res.html.match(/(第 \d+ 行[^"<\\]{0,80}|请填写[^"<\\]{0,40}|客户已确认[^"<\\]{0,60})/);
      return { ...res, err: m ? m[1] : `HTTP ${res.status}` };
    }
    return res;
  }

  async login(phone: string, password: string) {
    return this.submit("/login", (f) => !!f.querySelector("input[name=phone]"), { phone, password });
  }
}

// ---------- 结果记录 ----------
export type Result = { module: string; id: string; name: string; ok: boolean; detail: string; ms: number };
export const results: Result[] = [];
let current = "";
let counter = 0;

export function moduleStart(name: string) {
  current = name;
  counter = 0;
  console.log(`\n▶ ${name}`);
}

/** 记录一条用例：fn 返回说明文字，抛异常算失败 */
export async function check(name: string, fn: () => Promise<string | void> | string | void) {
  const id = `${current.split(" ")[0]}-${String(++counter).padStart(2, "0")}`;
  const t0 = Date.now();
  try {
    const detail = (await fn()) ?? "";
    results.push({ module: current, id, name, ok: true, detail, ms: Date.now() - t0 });
    console.log(`  ✔ ${id} ${name}${detail ? `  → ${detail}` : ""}`);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    results.push({ module: current, id, name, ok: false, detail, ms: Date.now() - t0 });
    console.log(`  ✘ ${id} ${name}\n      ${detail}`);
  }
}

export function expect(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

/** 表单选择：按钮文字 + 所在区域包含某段文字 */
export const inRow = (button: string, rowText: string) => (f: HTMLElement) => {
  if (!f.querySelectorAll("button").some((b) => clean(b.text).startsWith(button))) return false;
  let p: HTMLElement | null = f;
  for (let i = 0; i < 4 && p; i++) {
    if (clean(p.text).includes(rowText)) return true;
    p = p.parentNode as HTMLElement | null;
  }
  return false;
};
