#!/usr/bin/env bash
# Applies supabase/migrations/*.sql that are not yet recorded in
# public.web_schema_migrations, through the Supabase Management API
# (POST /v1/projects/{ref}/database/query). No database password needed.
#
#   SUPABASE_PROJECT_REF=<ref> supabase/apply-migrations.sh [--dry-run]
#
# The access token comes from SUPABASE_ACCESS_TOKEN, or is added by the
# session's network proxy (then any placeholder value works).
# Only web_ objects are created; the CLI's own migration history
# (supabase_migrations schema) is not used or touched.
set -euo pipefail
ref="${SUPABASE_PROJECT_REF:?set SUPABASE_PROJECT_REF}"
token="${SUPABASE_ACCESS_TOKEN:-injected-by-proxy}"
dir="$(cd "$(dirname "$0")" && pwd)/migrations"
dry=false; [ "${1:-}" = "--dry-run" ] && dry=true

sql() {
  python3 -c 'import json,sys; print(json.dumps({"query": sys.stdin.read()}))' |
    curl -sS --fail-with-body -X POST "https://api.supabase.com/v1/projects/$ref/database/query" \
      -H "Authorization: Bearer $token" -H 'Content-Type: application/json' --data-binary @-
}

exists="$(sql <<< "select to_regclass('public.web_schema_migrations') is not null as e" |
  python3 -c 'import json,sys; print(json.load(sys.stdin)[0]["e"])')"
if [ "$exists" != "True" ] && ! $dry; then
sql <<'Q' >/dev/null
create table if not exists public.web_schema_migrations (
  version    text primary key,
  applied_at timestamptz not null default now()
);
alter table public.web_schema_migrations enable row level security;
revoke all on table public.web_schema_migrations from anon, authenticated;
Q
exists=True
fi

applied=""
[ "$exists" = "True" ] && applied="$(sql <<< 'select version from public.web_schema_migrations order by 1' |
  python3 -c 'import json,sys; print("\n".join(r["version"] for r in json.load(sys.stdin)))')"

for f in "$dir"/*.sql; do
  v="$(basename "$f" .sql)"
  case "$v" in *web_*) ;; *) echo "stop at $v: migration names must contain web_" >&2; exit 1 ;; esac
  if grep -qx "$v" <<< "$applied"; then echo "applied  $v"; continue; fi
  if $dry; then echo "pending  $v"; continue; fi
  echo "applying $v"
  sql < "$f" >/dev/null
  sql <<< "insert into public.web_schema_migrations(version) values ('$v')" >/dev/null
done
