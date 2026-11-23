import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import Nav from "@/components/Nav";
import { requireUser } from "@/lib/auth";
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
  return (
    <div className="min-h-screen">
      <Nav userName={u.name} roles={u.roles} isAdmin={u.isAdmin} canSeeCost={u.canSeeCost} logout={logout} reminders={mine.length} urgent={mine.filter((r) => r.level === "red").length} />
      <main className="md:pl-52"><div className="mx-auto max-w-[1200px] p-4 md:p-6">{children}</div></main>
    </div>
  );
}
