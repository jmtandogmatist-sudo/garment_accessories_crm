export const processFields = {
  requirementSource: "客户要求来源及版本",
  sample: "面料批号、接缝结构及试样编号",
  tapeLot: "胶条批号",
  equipment: "设备型号、喷嘴及设置",
  temperature: "温度范围（°C）",
  pressure: "压力范围及单位",
  speed: "速度范围（m/min）",
  protocol: "试验方法及版本、调湿／洗涤与干燥条件",
  evidence: "每个试样的原始结果、单位和判定标准",
  scope: "适用面料、缝型、款号及试产范围",
  revalidation: "必须复验的变更及试产放行条件",
} as const;

export type ValidationProcess = Record<keyof typeof processFields, string>;

export function readProcess(value: unknown): Partial<ValidationProcess> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Partial<ValidationProcess> : {};
}
