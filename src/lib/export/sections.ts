// 导出时可勾选的模块（页面和导出接口共用）
export const ORDER_SECTIONS: [string, string][] = [
  ["info", "基本信息"], ["items", "订单明细"], ["purchases", "采购单"], ["shipments", "发货批次"],
  ["experiments", "关联实验"], ["attachments", "附件（含照片）"], ["issues", "生产问题"], ["followups", "跟进记录"],
];
export const EXPERIMENT_SECTIONS: [string, string][] = [
  ["info", "来料信息"], ["process", "工艺参数"], ["tests", "测试结果"], ["conclusion", "实验总结论"],
  ["factory", "工厂条件对比"], ["orders", "关联订单"], ["attachments", "照片 / 测试报告"], ["issues", "生产问题"],
];

/** 解析 ?sections=a,b,c；没传就是全部 */
export function pickSections(raw: string | null | undefined, all: [string, string][]) {
  const keys = (raw ?? "").split(",").map((s) => s.trim()).filter((k) => all.some(([a]) => a === k));
  return new Set(keys.length ? keys : all.map(([k]) => k));
}
