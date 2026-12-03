#!/usr/bin/env bash
set -euo pipefail
if [[ -z "${TEST_DATABASE_URL:-}" && -f .env ]]; then
  TEST_DATABASE_URL="$(node --env-file=.env -p 'process.env.TEST_DATABASE_URL || ""')"
  export TEST_DATABASE_URL
fi
: "${TEST_DATABASE_URL:?Set TEST_DATABASE_URL in the environment or .env to an isolated PostgreSQL database ending in _test}"
node -e '
const url = new URL(process.env.TEST_DATABASE_URL);
if (!["postgresql:", "postgres:"].includes(url.protocol) || !/^\/[a-zA-Z0-9_]+_test$/.test(url.pathname)) {
  throw new Error("Expected a PostgreSQL database ending in _test");
}
if (![...url.searchParams.keys()].every(k => k === "schema") || (url.searchParams.get("schema") ?? "public") !== "public") {
  throw new Error("Only the public schema may be used on the isolated test database");
}
if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
  throw new Error("Regression commands require a local PostgreSQL server");
}
const fs = require("node:fs");
const { parseEnv } = require("node:util");
const saved = fs.existsSync(".env") ? parseEnv(fs.readFileSync(".env", "utf8")).DATABASE_URL : undefined;
for (const configured of [process.env.DATABASE_URL, saved]) {
  if (!configured) continue;
  const daily = new URL(configured);
  if (daily.pathname === url.pathname) throw new Error("Test database name matches the daily database");
}
'
export DATABASE_URL="$TEST_DATABASE_URL"
export CRM_ENVIRONMENT="${CRM_ENVIRONMENT:-regression}"
exec "$@"
