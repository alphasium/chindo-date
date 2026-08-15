#!/usr/bin/env bash
#
# Local Postgres for development.
#
# Uses plain `docker run` rather than `docker compose` because the Compose plugin
# is not installed on every dev machine. docker-compose.yml is kept as the
# equivalent for deploy targets that do have it — keep the two in sync.
#
# All connection values come from .env; nothing here is hardcoded.
#
# Usage: scripts/db.sh up | down | wait | psql | logs

set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -f .env ]]; then
  echo "[DB][ERROR] .env not found. Copy .env.example to .env first." >&2
  exit 1
fi

# Read .env without executing it: only KEY=VALUE lines, no command substitution.
set -a
# shellcheck disable=SC1091
source <(grep -E '^[A-Z_][A-Z0-9_]*=' .env)
set +a

: "${POSTGRES_USER:?[DB][ERROR] POSTGRES_USER missing from .env}"
: "${POSTGRES_PASSWORD:?[DB][ERROR] POSTGRES_PASSWORD missing from .env}"
: "${POSTGRES_DB:?[DB][ERROR] POSTGRES_DB missing from .env}"
: "${POSTGRES_PORT:?[DB][ERROR] POSTGRES_PORT missing from .env}"

CONTAINER="chindo-date-postgres"
IMAGE="postgres:16-alpine"
VOLUME="chindo-date-pgdata"

cmd_up() {
  if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
    # A container's port binding is fixed at create time. If POSTGRES_PORT changed
    # in .env, the existing container would silently keep listening on the old port
    # and DATABASE_URL would point at nothing. Recreate it. The data lives in the
    # named volume, which is not touched, so this loses nothing.
    bound="$(docker inspect -f '{{range $p, $c := .HostConfig.PortBindings}}{{range $c}}{{.HostPort}}{{end}}{{end}}' "$CONTAINER" 2>/dev/null || true)"
    if [[ -n "$bound" && "$bound" != "$POSTGRES_PORT" ]]; then
      echo "[DB][WARN] Container is bound to port $bound but .env asks for $POSTGRES_PORT."
      echo "[DB][WARN] Recreating container. Volume $VOLUME is preserved."
      docker rm -f "$CONTAINER" >/dev/null
      cmd_up
      return
    fi
    docker start "$CONTAINER" >/dev/null
    echo "[DB] Started existing container $CONTAINER on port $POSTGRES_PORT"
  else
    docker run -d \
      --name "$CONTAINER" \
      --restart unless-stopped \
      -e POSTGRES_USER="$POSTGRES_USER" \
      -e POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
      -e POSTGRES_DB="$POSTGRES_DB" \
      -p "${POSTGRES_PORT}:5432" \
      -v "${VOLUME}:/var/lib/postgresql/data" \
      "$IMAGE" >/dev/null
    echo "[DB] Created container $CONTAINER on port $POSTGRES_PORT (db=$POSTGRES_DB user=$POSTGRES_USER)"
  fi
  cmd_wait
}

cmd_wait() {
  echo -n "[DB] Waiting for Postgres to accept connections"
  for i in $(seq 1 60); do
    if docker exec "$CONTAINER" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
      echo " — ready after ${i}s"
      return 0
    fi
    echo -n "."
    sleep 1
  done
  echo
  echo "[DB][ERROR] Postgres did not become ready within 60s. Container logs:" >&2
  docker logs --tail 30 "$CONTAINER" >&2
  exit 1
}

cmd_down() {
  docker stop "$CONTAINER" >/dev/null 2>&1 && echo "[DB] Stopped $CONTAINER" \
    || echo "[DB][WARN] $CONTAINER was not running"
}

cmd_psql() {
  docker exec -it "$CONTAINER" psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
}

cmd_logs() {
  docker logs --tail 50 -f "$CONTAINER"
}

case "${1:-up}" in
  up) cmd_up ;;
  down) cmd_down ;;
  wait) cmd_wait ;;
  psql) cmd_psql ;;
  logs) cmd_logs ;;
  *)
    echo "Usage: scripts/db.sh up | down | wait | psql | logs" >&2
    exit 1
    ;;
esac
