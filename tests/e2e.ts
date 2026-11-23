/**
 * 端到端测试：对着测试服务器（端口 3100、独立数据库）把各模块流程走一遍。
 * 运行前：npm run test:db（重建测试数据）并启动 npm run test:server
 * 运行：npm run test:e2e
 */
import fs from "fs";
import { results } from "./client";
import { db, loginAll } from "./e2e/ctx";
import { runBasics } from "./e2e/a-basics";

const only = process.argv[2];

(async () => {
  const t0 = Date.now();
  const mods: [string, () => Promise<void>][] = [["a", runBasics]];
  try {
    const more = await import("./e2e/modules");
    mods.push(...more.modules);
  } catch (e) {
    if (!String(e).includes("Cannot find module")) throw e;
  }
  await loginAll();
  for (const [k, fn] of mods) if (!only || only.includes(k)) await fn();
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n共 ${results.length} 条：通过 ${pass}，失败 ${results.length - pass}，用时 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
  fs.mkdirSync("tests/results", { recursive: true });
  fs.writeFileSync(`tests/results/e2e${only ? "-" + only : ""}.json`, JSON.stringify({ at: new Date().toISOString(), seconds: (Date.now() - t0) / 1000, results }, null, 2));
  await db.$disconnect();
  process.exit(results.length === pass ? 0 : 1);
})();
