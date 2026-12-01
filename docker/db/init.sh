#!/bin/sh
# Runs once, on the first start of an empty database volume.
# Prepares a Supabase-like database: API roles, then migrations (in order), then the seed.
set -eu
PSQL="psql -v ON_ERROR_STOP=1 --username $POSTGRES_USER --dbname $POSTGRES_DB"

echo "init: creating Supabase API roles (anon, authenticated)"
$PSQL <<'SQL'
create role anon nologin;
create role authenticated nologin;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
SQL

for f in $(ls /supabase/migrations/*.sql | sort); do
  echo "init: applying migration $(basename "$f")"
  $PSQL -f "$f"
done

echo "init: seeding catalog"
$PSQL -f /supabase/seed.sql

echo "init: verifying catalog"
$PSQL -f /supabase/tests/verify_catalog.sql
if $PSQL -tA -f /supabase/tests/verify_catalog.sql | grep -q '|f$'; then
  echo "init: catalog verification FAILED" >&2
  exit 1
fi
