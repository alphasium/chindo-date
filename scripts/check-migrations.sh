#!/usr/bin/env bash
#
# Fail if the Payload config describes a schema that src/migrations/ cannot produce.
#
# WHY THIS EXISTS
#
# Outside CI the Postgres adapter pushes schema changes straight into the local database
# (`push` in src/payload.config.ts). That is convenient and it means a new collection or
# field WORKS LOCALLY WITHOUT A MIGRATION EVER BEING WRITTEN. A server builds its schema
# from src/migrations/ alone, so anything pushed and never recorded simply does not exist
# there — and the failure appears at deploy time, far from the commit that caused it.
#
# HOW IT WORKS
#
# `payload migrate:create` diffs the schema derived from the config against the newest
# .json snapshot in src/migrations/. It needs no database connection. With --skip-empty it
# exits without writing anything when the two agree. So: if this command produces a file,
# there is an unrecorded schema change.
#
# The generated files are deleted again — this is a check, not a generator. To record a
# real change, run `npm run db:migrate:create -- <name>`.
#
# Usage: bash scripts/check-migrations.sh

set -euo pipefail

cd "$(dirname "$0")/.."

MIGRATIONS_DIR='src/migrations'
INDEX_FILE="${MIGRATIONS_DIR}/index.ts"

if [[ ! -d "$MIGRATIONS_DIR" ]]; then
  echo "[MIGRATE][ERROR] $MIGRATIONS_DIR not found. Wrong directory?" >&2
  exit 1
fi

# A dirty migrations directory makes the result unreadable: a file left over from a real
# `migrate:create` is indistinguishable from one this check generated, and the cleanup
# below would delete the developer's work. Refuse rather than guess.
if [[ -n "$(git status --porcelain -- "$MIGRATIONS_DIR")" ]]; then
  echo "[MIGRATE][ERROR] $MIGRATIONS_DIR has uncommitted changes:" >&2
  git status --short -- "$MIGRATIONS_DIR" >&2
  echo "[MIGRATE][ERROR] Commit or stash them, then re-run. This check refuses to run" >&2
  echo "[MIGRATE][ERROR] against a dirty directory because it deletes what it generates." >&2
  exit 1
fi

# src/payload.config.ts refuses to boot without these. migrate:create never opens a
# connection (payload init runs with disableDBConnect), so the values only have to exist.
# Anything already set — a real .env, CI — wins.
export DATABASE_URL="${DATABASE_URL:-postgres://unused:unused@127.0.0.1:5432/unused}"
export PAYLOAD_SECRET="${PAYLOAD_SECRET:-migration-drift-check-placeholder}"

# index.ts is rewritten in place when a migration is generated. Keep a byte-exact copy so
# the working tree can be restored without touching git. Command substitution would strip
# the trailing newline and leave a spurious diff behind.
INDEX_BACKUP="$(mktemp)"
trap 'rm -f "$INDEX_BACKUP"' EXIT
cp "$INDEX_FILE" "$INDEX_BACKUP"

before="$(find "$MIGRATIONS_DIR" -maxdepth 1 -type f | sort)"

echo "[MIGRATE] Checking the config against $MIGRATIONS_DIR ..."
# --skip-empty makes "no changes" exit 0 without writing. Do NOT add
# --force-accept-warning: it bypasses that check and writes a blank migration, which
# would make this script report drift every single time.
npm run --silent payload -- migrate:create drift_check --skip-empty

after="$(find "$MIGRATIONS_DIR" -maxdepth 1 -type f | sort)"
new_files="$(comm -13 <(echo "$before") <(echo "$after"))"

if [[ -z "$new_files" ]]; then
  echo "[MIGRATE][OK] Schema matches the committed migrations."
  exit 0
fi

echo >&2
echo "[MIGRATE][ERROR] The Payload config describes schema changes that no migration" >&2
echo "[MIGRATE][ERROR] records. A server would not have these tables or columns." >&2
echo >&2
echo "[MIGRATE][ERROR] The SQL that is missing:" >&2
echo >&2
while IFS= read -r f; do
  [[ "$f" == *.ts ]] || continue
  sed 's/^/    /' "$f" >&2
done <<< "$new_files"
echo >&2
echo "[MIGRATE][ERROR] Fix: run  npm run db:migrate:create -- <name>  and commit the" >&2
echo "[MIGRATE][ERROR] generated files alongside the schema change." >&2

# Clean up: this is a check, and it must leave the tree exactly as it found it.
while IFS= read -r f; do
  [[ -n "$f" ]] && rm -f "$f"
done <<< "$new_files"
cp "$INDEX_BACKUP" "$INDEX_FILE"

exit 1
