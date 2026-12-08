import "server-only";
// 确认单 / 送货单 / 采购单上显示的公司信息。地址和联系方式发布前需核准。
// 实验"执行方"里代表我们自己公司的名称
export const OUR_COMPANY = "北京衣凡达服装贸易有限公司";

export const COMPANY = {
  name: OUR_COMPANY,
  address: process.env.COMPANY_ADDRESS?.trim() || "北京市朝阳区xxxx",
  phone: process.env.COMPANY_PHONE?.trim() || "待补充",
  logoText: "LOGO",
};
