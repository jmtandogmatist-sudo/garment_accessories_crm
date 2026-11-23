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
if (url.searchParams.has("dbname") || url.searchParams.has("database")) {
  throw new Error("Put the test database name in the URL path");
}
'
export DATABASE_URL="$TEST_DATABASE_URL"
exec "$@"
