import fs from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const root = process.cwd();
const databaseDir = path.join(root, ".local-postgres", "data");
const port = Number(process.env.LOCAL_PG_PORT || 55432);
const user = "crm";
const password = "local-crm-password";
const databases = ["garment_crm", "garment_crm_test"];

const pg = new EmbeddedPostgres({
  databaseDir,
  port,
  user,
  password,
  persistent: true,
  autoRehydrateSymlinks: true,
  onLog: () => {},
});

if (!fs.existsSync(path.join(databaseDir, "PG_VERSION"))) {
  console.log("正在初始化项目专用 PostgreSQL 16…");
  await pg.initialise();
}

await pg.start();

const admin = pg.getPgClient("postgres", "127.0.0.1");
await admin.connect();
for (const database of databases) {
  const found = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
  if (!found.rowCount) {
    await admin.query(`CREATE DATABASE "${database}"`);
    console.log(`已创建数据库 ${database}`);
  }
}
await admin.end();

console.log(`PostgreSQL 16 已启动：127.0.0.1:${port}`);
console.log("开发库 garment_crm；测试库 garment_crm_test。按 Ctrl+C 停止。\n");

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await pg.stop().catch(() => {});
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
await new Promise(() => {});
