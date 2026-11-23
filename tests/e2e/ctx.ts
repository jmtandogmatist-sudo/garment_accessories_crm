import { PrismaClient } from "@prisma/client";
import { Session } from "../client";

/** 测试只用数据库来"核对结果"和查编号，不用它改数据 */
export const db = new PrismaClient();

export const boss = new Session("陈晓燕（老板）");
export const li = new Session("小李（业务）");
export const wang = new Session("王姐（财务）");
export const fang = new Session("阿芳（跟单/仓库）");
export const PW = "123456"; // 测试库的示例密码，见 prisma/seed.ts

export async function loginAll() {
  await boss.login("13800000001", PW);
  await li.login("13800000002", PW);
  await fang.login("13800000003", PW);
  await wang.login("13800000005", PW);
}

export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
export const dayOffset = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });

export async function ids() {
  const [customers, suppliers, series, factories, users] = await Promise.all([db.customer.findMany(), db.supplier.findMany(), db.productSeries.findMany(), db.factory.findMany(), db.user.findMany()]);
  const c = (n: string) => customers.find((x) => x.name.includes(n))!.id;
  const s = (n: string, model?: string) => series.find((x) => x.name === n && (!model || x.modelRange === model))!.id;
  return {
    hj: c("华锦"), sd: c("盛达"), hy: c("恒裕"),
    yayin: suppliers.find((x) => x.name.includes("雅寅"))!.id, mc: suppliers.find((x) => x.name.startsWith("MC"))!.id,
    s301: s("三层网布热封胶带", "MC-301至MC-319"), s481: s("单面布热封胶带", "MC-481至MC-489"), s208: s("复合纯PU热封胶带", "MC-208"),
    s3108: s("热熔双面胶", "MC-3108"), sY46: series.find((x) => x.name.includes("Y-46"))!.id,
    fDG: factories.find((x) => x.name.includes("誉丰"))!.id, fGZ: factories.find((x) => x.name.includes("番禺"))!.id,
    uLi: users.find((x) => x.name === "小李")!.id, uFang: users.find((x) => x.name === "阿芳")!.id,
  };
}
export type Ids = Awaited<ReturnType<typeof ids>>;

export const orderIdOf = (url: string) => Number(url.match(/\/orders\/(\d+)/)?.[1]);
export const lastOrder = () => db.order.findFirstOrThrow({ orderBy: { id: "desc" }, include: { items: true, purchases: { include: { items: true } }, shipments: { include: { items: true } } } });
export const order = (id: number) => db.order.findUniqueOrThrow({ where: { id }, include: { items: true, purchases: { include: { items: true, supplier: true } }, shipments: { include: { items: true } }, followUps: true } });
