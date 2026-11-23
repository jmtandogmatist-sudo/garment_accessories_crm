/**
 * 细粒度 6 角色 RBAC 策略矩阵（一人多角色取所有角色权限的并集）。
 */
export const ALL_ROLES = ["老板", "业务", "跟单", "实验", "财务", "仓库"] as const;
export type Role = (typeof ALL_ROLES)[number];

export type Permission =
  | "cost:read"        // 查看价格表价、采购进价、系数、毛利、库存成本
  | "cost:write"       // 修改产品价格、客户系数、采购进价、导入报价单
  | "finance:manage"   // 对账单、发票、收付款管理
  | "users:manage"     // 账号创建、角色分配、重置密码、停用
  | "notify:manage"    // 企业微信提醒配置
  | "audit:read"       // 查看全局操作审计日志
  | "inventory:write"  // 出入库、调拨、盘点、撤销手工单据、设置安全库存
  | "experiment:write" // 新建/编辑实验、形成确认方案
  | "order:write"      // 录单、确认、采购、发货、变更、退换货
  | "inquiry:manage";  // 官网线索分配、状态更新与转化

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  老板: [
    "cost:read", "cost:write", "finance:manage", "users:manage", "notify:manage",
    "audit:read", "inventory:write", "experiment:write", "order:write", "inquiry:manage",
  ],
  财务: ["cost:read", "cost:write", "finance:manage"],
  业务: ["order:write", "inquiry:manage"],
  跟单: ["order:write", "inventory:write"],
  实验: ["experiment:write", "inquiry:manage"],
  仓库: ["inventory:write", "order:write"],
};

export function rolePermissions(roles: readonly string[]): Set<Permission> {
  const out = new Set<Permission>();
  for (const r of roles) {
    const perms = ROLE_PERMISSIONS[r as Role];
    if (perms) for (const p of perms) out.add(p);
  }
  return out;
}

export function can(user: { roles: readonly string[] } | null | undefined, perm: Permission): boolean {
  if (!user) return false;
  return rolePermissions(user.roles).has(perm);
}
