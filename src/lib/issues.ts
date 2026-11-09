export const PROBLEM_TYPES = ["开胶", "起泡", "渗胶 / 透胶印", "皱缩 / 起皱", "水洗后脱落", "压烫不牢", "漏水 / 耐水压不够", "色差", "其他"];
export const SEVERITIES = ["一般", "严重", "紧急"];
export const CAUSES = ["工艺参数（温度 / 时间 / 压力）", "面料批次 / 涂层变化", "胶条质量", "工人操作", "选型不合适", "设备问题", "其他"];
export const RESPONSIBLE = ["我方", "客户", "工厂", "供应商", "待定"];
export const ISSUE_STATUSES = ["待处理", "处理中", "待验证", "已解决", "已关闭"];
export const OPEN_ISSUE = ["待处理", "处理中", "待验证"];

export const issueColor: Record<string, string> = {
  待处理: "b-red", 处理中: "b-yel", 待验证: "b-blue", 已解决: "b-grn", 已关闭: "b-gray",
};
export const severityColor: Record<string, string> = { 一般: "b-gray", 严重: "b-yel", 紧急: "b-red" };

/** 去掉空格后比较，判断工厂条件和实验条件是否一致 */
export const differs = (a?: string | null, b?: string | null) => !!a && !!b && a.replace(/\s/g, "") !== b.replace(/\s/g, "");
