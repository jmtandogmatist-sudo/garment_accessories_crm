import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import AppShell from "@/components/AppShell";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/policy";
import { logout } from "@/actions/auth";
import { computeReminders } from "@/lib/reminders";

// 提醒聚合涉及订单、库存、问题和财务多张表；短缓存避免每个页面导航都重复全量计算。
const cachedReminders = unstable_cache(computeReminders, ["navigation-reminders"], { revalidate: 30 });

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  const path = (await headers()).get("x-pathname") ?? "";
  // 首次登录 / 密码被重置：先改密码
  if (u.mustChangePassword && path !== "/account/password") redirect("/account/password?first=1");

  const mine = (await cachedReminders()).filter((r) => r.ownerIds.includes(u.id));
  const environment = process.env.CRM_ENVIRONMENT;
  const bannerText =
    environment === "acceptance" || environment === "regression"
      ? `${environment === "acceptance" ? "验收环境" : "回归测试环境"} · 模拟业务数据`
      : undefined;

  return (
    <AppShell
      userName={u.name}
      roles={u.roles}
      isAdmin={u.isAdmin}
      canSeeCost={u.canSeeCost}
      permissions={{
        canWriteOrder: can(u, "order:write"),
        canManageInquiry: can(u, "inquiry:manage"),
        canWriteExp: can(u, "experiment:write"),
        canWriteInv: can(u, "inventory:write"),
      }}
      logout={logout}
      reminders={mine.length}
      urgent={mine.filter((r) => r.level === "red").length}
      reminderPreview={mine.slice(0, 6).map((r) => ({
        key: r.key,
        level: r.level,
        kind: r.kind,
        title: r.title,
        href: r.href,
      }))}
      bannerText={bannerText}
    >
      {children}
    </AppShell>
  );
}
