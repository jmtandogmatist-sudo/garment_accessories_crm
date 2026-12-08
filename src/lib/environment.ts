import "server-only";

export function sampleEnvironmentLabel() {
  if (process.env.CRM_ENVIRONMENT === "acceptance") return "验收样例";
  if (process.env.CRM_ENVIRONMENT === "regression") return "回归样例";
  return "";
}
