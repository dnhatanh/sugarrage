#!/usr/bin/env bash
# Tạo Postgres tạm, nạp schema (2 lần để chắc chạy lại được) và chạy test.
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1 || true)
[ -n "$BIN" ] && PATH="$BIN:$PATH"
DIR=$(mktemp -d); chmod 755 "$DIR"
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "PATH=$PATH; $*"; else bash -c "$*"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$DIR"
run "initdb -D $DIR/db -A trust -U postgres" >/dev/null
run "pg_ctl -D $DIR/db -o '-p 54329 -k $DIR -c listen_addresses=' -l $DIR/log -w start" >/dev/null
trap 'run "pg_ctl -D $DIR/db -m immediate stop" >/dev/null; rm -rf "$DIR"' EXIT
export DATABASE_URL="postgresql://postgres@/postgres?host=$DIR&port=54329"
psql "$DATABASE_URL" -q -c "create role anon; create role authenticated; create role service_role;" 
for i in 1 2; do psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -f supabase/schema.sql >/dev/null 2>&1 || { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/schema.sql; exit 1; }; done
if [ $# -eq 0 ]; then node --test test/api.test.js; else "$@"; fi
