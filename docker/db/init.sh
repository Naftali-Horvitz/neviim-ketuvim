#!/bin/sh
# Runs once, on the first start of an empty database volume.
# Prepares a Supabase-like database: API roles, then migrations, seeds and verifications (in order).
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

for f in $(ls /supabase/seeds/*.sql | sort); do
  echo "init: seeding $(basename "$f")"
  $PSQL -f "$f"
done

for f in $(ls /supabase/tests/verify_*.sql | sort); do
  echo "init: verifying $(basename "$f")"
  $PSQL -f "$f"
  if $PSQL -tA -f "$f" | grep -q '|f$'; then
    echo "init: verification FAILED: $(basename "$f")" >&2
    exit 1
  fi
done
