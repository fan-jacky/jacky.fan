#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

WEB_PORT=3000
CMS_PORT=3001

if [[ -t 1 ]]; then
  BLUE=$'\033[0;34m'
  GREEN=$'\033[0;32m'
  RED=$'\033[0;31m'
  RESET=$'\033[0m'
else
  BLUE=''
  GREEN=''
  RED=''
  RESET=''
fi

log() {
  printf '%s\n' "${BLUE}[dev]${RESET} $*"
}

ok() {
  printf '%s\n' "${GREEN}[dev OK]${RESET} $*"
}

fail() {
  printf '%s\n' "${RED}[dev FAIL]${RESET} $*" >&2
  exit 1
}

port_pid() {
  lsof -ti ":$1" -sTCP:LISTEN 2>/dev/null || true
}

kill_tree() {
  local pid="${1:-}"
  local child

  [[ -z "$pid" ]] && return 0

  for child in $(pgrep -P "$pid" 2>/dev/null || true); do
    kill_tree "$child"
  done

  kill "$pid" 2>/dev/null || true
}

for command_name in docker pnpm nc; do
  command -v "$command_name" >/dev/null 2>&1 || fail "Required command not found: $command_name"
done

docker info >/dev/null 2>&1 || fail "Docker daemon is not running."
[[ -d "$ROOT_DIR/web/node_modules" ]] || fail "web/node_modules is missing. Run 'pnpm install' first."
[[ -d "$ROOT_DIR/cms/node_modules" ]] || fail "cms/node_modules is missing. Run 'pnpm install' first."
ok "Pre-flight checks passed."

log "Starting MongoDB..."
docker compose up -d mongodb

mongo_healthy=false
for ((attempt = 1; attempt <= 30; attempt++)); do
  container_id="$(docker compose ps -q mongodb)"
  health_status="unknown"
  if [[ -n "$container_id" ]]; then
    health_status="$(docker inspect --format '{{.State.Health.Status}}' "$container_id" 2>/dev/null || true)"
    health_status="${health_status:-unknown}"
  fi

  if [[ "$health_status" == "healthy" ]]; then
    mongo_healthy=true
    break
  fi
  sleep 1
done

[[ "$mongo_healthy" == "true" ]] || fail "MongoDB did not become healthy within 30 seconds."
ok "MongoDB is healthy."

CMS_PID=""
WEB_PID=""
SHUTTING_DOWN=false

cleanup() {
  if [[ "$SHUTTING_DOWN" == "true" ]]; then
    return 0
  fi
  SHUTTING_DOWN=true

  log "Shutting down CMS and web development servers..."
  kill_tree "$WEB_PID"
  kill_tree "$CMS_PID"
  wait "$WEB_PID" 2>/dev/null || true
  wait "$CMS_PID" 2>/dev/null || true
  ok "Development servers stopped. MongoDB is still running (use 'docker compose down' to stop the stack)."
}

trap cleanup EXIT INT TERM

start_cms() {
  log "Starting Payload CMS on port $CMS_PORT..."
  (cd "$ROOT_DIR/cms" && PORT="$CMS_PORT" LIVE_PREVIEW_URL="http://localhost:$WEB_PORT" NODE_OPTIONS=--no-deprecation pnpm dev) &
  CMS_PID=$!
}

existing_cms_pids="$(port_pid "$CMS_PORT")"
if [[ -n "$existing_cms_pids" ]]; then
  if curl -sf -m 5 "http://127.0.0.1:$CMS_PORT/admin" >/dev/null; then
    ok "Reusing the responsive CMS already listening on port $CMS_PORT."
  else
    log "Port $CMS_PORT is held by an unresponsive process; stopping its process tree."
    for pid in $existing_cms_pids; do
      kill_tree "$pid"
    done
    sleep 2
    start_cms
  fi
else
  start_cms
fi

cms_ready=false
for ((attempt = 1; attempt <= 90; attempt++)); do
  if nc -z 127.0.0.1 "$CMS_PORT" 2>/dev/null && curl -sf -m 5 "http://127.0.0.1:$CMS_PORT/admin" >/dev/null; then
    cms_ready=true
    break
  fi

  if [[ -n "$CMS_PID" ]] && ! kill -0 "$CMS_PID" 2>/dev/null; then
    fail "CMS process exited before http://127.0.0.1:$CMS_PORT/admin became ready."
  fi
  sleep 1
done

[[ "$cms_ready" == "true" ]] || fail "CMS did not respond at http://127.0.0.1:$CMS_PORT/admin within 90 seconds."
ok "Payload CMS is ready at http://localhost:$CMS_PORT/admin."

existing_web_pids="$(port_pid "$WEB_PORT")"
if [[ -n "$existing_web_pids" ]]; then
  fail "Port $WEB_PORT is already in use by PID(s) $existing_web_pids. Stop that listener before running 'pnpm dev'."
fi

log "Starting Astro on port $WEB_PORT..."
(cd "$ROOT_DIR/web" && PAYLOAD_CMS_URL="http://127.0.0.1:$CMS_PORT" PUBLIC_PAYLOAD_CMS_URL="" pnpm dev) &
WEB_PID=$!

ok "Site:  http://localhost:$WEB_PORT"
ok "Admin: http://localhost:$WEB_PORT/admin (proxied)"

wait "$WEB_PID"
