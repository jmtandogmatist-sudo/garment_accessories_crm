export type NavIconName =
  | "cockpit"
  | "bell"
  | "inbox"
  | "clipboard"
  | "wallet"
  | "tag"
  | "box"
  | "truck"
  | "users"
  | "check"
  | "flask"
  | "alert"
  | "globe"
  | "key"
  | "shield";

export type NavItemDef = {
  href: string;
  label: string;
  icon: NavIconName;
  exact?: boolean;
  matchPrefixes?: readonly string[];
  costOnly?: boolean;
  adminOnly?: boolean;
  isReminders?: boolean;
};

export type NavDomainDef = {
  id: string;
  label: string;
  items: NavItemDef[];
};

export const NAV_DOMAINS: NavDomainDef[] = [
  {
    id: "workspace",
    label: "工作台",
    items: [
      {
        href: "/",
        label: "经营驾驶舱",
        icon: "cockpit",
        exact: true,
        matchPrefixes: ["/analytics"],
      },
      {
        href: "/reminders",
        label: "我的待办与提醒",
        icon: "bell",
        matchPrefixes: ["/tasks"],
        isReminders: true,
      },
    ],
  },
  {
    id: "sales",
    label: "销售与履约",
    items: [
      { href: "/inquiries", label: "官网线索", icon: "inbox" },
      { href: "/orders", label: "订单跟单", icon: "clipboard", matchPrefixes: ["/purchases"] },
      { href: "/finance", label: "对账结算", icon: "wallet", costOnly: true },
    ],
  },
  {
    id: "supply",
    label: "产品与供应链",
    items: [
      { href: "/products", label: "产品价格库", icon: "tag" },
      { href: "/inventory", label: "库存管理", icon: "box" },
      { href: "/suppliers", label: "供应商管理", icon: "truck" },
      { href: "/customers", label: "客户与工厂", icon: "users" },
    ],
  },
  {
    id: "rnd",
    label: "研发与品控",
    items: [
      { href: "/test-items", label: "测试项目库", icon: "check" },
      { href: "/experiments", label: "实验记录", icon: "flask" },
      { href: "/issues", label: "生产问题追踪", icon: "alert" },
    ],
  },
  {
    id: "governance",
    label: "系统治理",
    items: [
      { href: "/publish", label: "官网内容发布", icon: "globe", adminOnly: true },
      { href: "/users", label: "账号与权限", icon: "key", adminOnly: true },
      { href: "/audit", label: "操作日志", icon: "shield", adminOnly: true },
    ],
  },
];

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

type RouteCrumbRule = {
  match: (pathname: string) => boolean;
  crumbs: BreadcrumbItem[];
};

const CRUMB_RULES: RouteCrumbRule[] = [
  { match: (p) => p === "/", crumbs: [{ label: "工作台", href: "/" }, { label: "经营驾驶舱" }] },
  { match: (p) => p.startsWith("/analytics"), crumbs: [{ label: "工作台", href: "/" }, { label: "经营驾驶舱", href: "/" }, { label: "经营分析明细" }] },
  { match: (p) => p === "/reminders", crumbs: [{ label: "工作台", href: "/" }, { label: "我的待办与提醒" }] },
  { match: (p) => p.startsWith("/tasks"), crumbs: [{ label: "工作台", href: "/" }, { label: "我的待办与提醒", href: "/reminders" }, { label: "跟进任务" }] },

  { match: (p) => p.startsWith("/inquiries"), crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "官网线索" }] },
  { match: (p) => p === "/orders", crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "订单跟单" }] },
  { match: (p) => p === "/orders/new", crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "订单跟单", href: "/orders" }, { label: "新建订单" }] },
  { match: (p) => /^\/orders\/\d+\/edit/.test(p), crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "订单跟单", href: "/orders" }, { label: "编辑订单" }] },
  { match: (p) => /^\/orders\/\d+\/confirm/.test(p), crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "订单跟单", href: "/orders" }, { label: "客户确认单" }] },
  { match: (p) => /^\/orders\/\d+\/delivery/.test(p), crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "订单跟单", href: "/orders" }, { label: "送货单" }] },
  { match: (p) => /^\/orders\/\d+/.test(p), crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "订单跟单", href: "/orders" }, { label: "订单详情" }] },
  { match: (p) => p.startsWith("/purchases/"), crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "订单跟单", href: "/orders" }, { label: "采购单" }] },

  { match: (p) => p === "/finance", crumbs: [{ label: "销售与履约", href: "/orders" }, { label: "对账结算" }] },
  { match: (p) => p === "/finance/statements/new", crumbs: [{ label: "销售与履约", href: "/finance" }, { label: "对账结算", href: "/finance" }, { label: "生成对账单" }] },
  { match: (p) => /^\/finance\/statements\/\d+/.test(p), crumbs: [{ label: "销售与履约", href: "/finance" }, { label: "对账结算", href: "/finance" }, { label: "对账单详情" }] },
  { match: (p) => p.startsWith("/finance/statements"), crumbs: [{ label: "销售与履约", href: "/finance" }, { label: "对账结算", href: "/finance" }, { label: "对账单列表" }] },
  { match: (p) => p.startsWith("/finance/payments"), crumbs: [{ label: "销售与履约", href: "/finance" }, { label: "对账结算", href: "/finance" }, { label: "收付款记录" }] },

  { match: (p) => p === "/products", crumbs: [{ label: "产品与供应链", href: "/products" }, { label: "产品价格库" }] },
  { match: (p) => p === "/products/specs", crumbs: [{ label: "产品与供应链", href: "/products" }, { label: "产品价格库", href: "/products" }, { label: "内部规格与别名" }] },
  { match: (p) => p === "/products/import", crumbs: [{ label: "产品与供应链", href: "/products" }, { label: "产品价格库", href: "/products" }, { label: "批量导入报价" }] },
  { match: (p) => p === "/products/new", crumbs: [{ label: "产品与供应链", href: "/products" }, { label: "产品价格库", href: "/products" }, { label: "新增产品系列" }] },
  { match: (p) => /^\/products\/\d+/.test(p), crumbs: [{ label: "产品与供应链", href: "/products" }, { label: "产品价格库", href: "/products" }, { label: "系列报价详情" }] },

  { match: (p) => p === "/inventory", crumbs: [{ label: "产品与供应链", href: "/inventory" }, { label: "库存管理" }] },
  { match: (p) => p.startsWith("/inventory/in"), crumbs: [{ label: "产品与供应链", href: "/inventory" }, { label: "库存管理", href: "/inventory" }, { label: "入库登记" }] },
  { match: (p) => p.startsWith("/inventory/out"), crumbs: [{ label: "产品与供应链", href: "/inventory" }, { label: "库存管理", href: "/inventory" }, { label: "出库登记" }] },
  { match: (p) => p.startsWith("/inventory/moves"), crumbs: [{ label: "产品与供应链", href: "/inventory" }, { label: "库存管理", href: "/inventory" }, { label: "出入库流水" }] },
  { match: (p) => p.startsWith("/inventory/count"), crumbs: [{ label: "产品与供应链", href: "/inventory" }, { label: "库存管理", href: "/inventory" }, { label: "库存盘点" }] },
  { match: (p) => p.startsWith("/inventory/warehouses"), crumbs: [{ label: "产品与供应链", href: "/inventory" }, { label: "库存管理", href: "/inventory" }, { label: "仓库管理" }] },

  { match: (p) => p === "/suppliers", crumbs: [{ label: "产品与供应链", href: "/suppliers" }, { label: "供应商管理" }] },
  { match: (p) => p === "/suppliers/new", crumbs: [{ label: "产品与供应链", href: "/suppliers" }, { label: "供应商管理", href: "/suppliers" }, { label: "新增供应商" }] },
  { match: (p) => /^\/suppliers\/\d+/.test(p), crumbs: [{ label: "产品与供应链", href: "/suppliers" }, { label: "供应商管理", href: "/suppliers" }, { label: "供应商档案" }] },

  { match: (p) => p === "/customers", crumbs: [{ label: "产品与供应链", href: "/customers" }, { label: "客户与工厂" }] },
  { match: (p) => p === "/customers/new", crumbs: [{ label: "产品与供应链", href: "/customers" }, { label: "客户与工厂", href: "/customers" }, { label: "新增客户" }] },
  { match: (p) => /^\/customers\/\d+/.test(p), crumbs: [{ label: "产品与供应链", href: "/customers" }, { label: "客户与工厂", href: "/customers" }, { label: "客户详情" }] },

  { match: (p) => p.startsWith("/test-items"), crumbs: [{ label: "研发与品控", href: "/test-items" }, { label: "测试项目库" }] },
  { match: (p) => p === "/experiments", crumbs: [{ label: "研发与品控", href: "/experiments" }, { label: "实验记录" }] },
  { match: (p) => p === "/experiments/new", crumbs: [{ label: "研发与品控", href: "/experiments" }, { label: "实验记录", href: "/experiments" }, { label: "新建实验" }] },
  { match: (p) => /^\/experiments\/\d+/.test(p), crumbs: [{ label: "研发与品控", href: "/experiments" }, { label: "实验记录", href: "/experiments" }, { label: "实验详情" }] },
  { match: (p) => p === "/issues", crumbs: [{ label: "研发与品控", href: "/issues" }, { label: "生产问题追踪" }] },
  { match: (p) => p === "/issues/new", crumbs: [{ label: "研发与品控", href: "/issues" }, { label: "生产问题追踪", href: "/issues" }, { label: "登记生产问题" }] },
  { match: (p) => /^\/issues\/\d+/.test(p), crumbs: [{ label: "研发与品控", href: "/issues" }, { label: "生产问题追踪", href: "/issues" }, { label: "问题详情" }] },

  { match: (p) => p.startsWith("/publish"), crumbs: [{ label: "系统治理", href: "/publish" }, { label: "官网内容发布" }] },
  { match: (p) => p.startsWith("/users"), crumbs: [{ label: "系统治理", href: "/users" }, { label: "账号与权限" }] },
  { match: (p) => p.startsWith("/audit"), crumbs: [{ label: "系统治理", href: "/audit" }, { label: "操作日志" }] },
  { match: (p) => p.startsWith("/settings/notify"), crumbs: [{ label: "系统治理", href: "/users" }, { label: "提醒推送设置" }] },
  { match: (p) => p.startsWith("/account/password"), crumbs: [{ label: "账号安全" }, { label: "修改密码" }] },
];

export function resolveBreadcrumbs(pathname: string): BreadcrumbItem[] {
  const cleanPath = pathname || "/";
  for (const rule of CRUMB_RULES) {
    if (rule.match(cleanPath)) return rule.crumbs;
  }
  return [{ label: "工作台", href: "/" }, { label: "经营驾驶舱" }];
}
