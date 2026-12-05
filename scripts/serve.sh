#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# Resolve a setting the way Compose does: shell environment first, then the
# root .env file. Caddy publishes on HOST_PORT, not the web container port.
read_setting() {
  local key="$1"
  local value="${!key:-}"

  if [[ -z "$value" && -f "$ROOT_DIR/.env" ]]; then
    value="$(grep -E "^[[:space:]]*${key}[[:space:]]*=" "$ROOT_DIR/.env" | tail -n 1 | cut -d= -f2- | tr -d '[:space:]')"
    value="${value%\"}"; value="${value#\"}"
    value="${value%\'}"; value="${value#\'}"
  fi

  printf '%s' "$value"
}

PUBLIC_PORT="$(read_setting HOST_PORT)"
PUBLIC_PORT="${PUBLIC_PORT:-3000}"
CMS_PORT="$(read_setting CMS_HOST_PORT)"
CMS_PORT="${CMS_PORT:-3001}"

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
  printf '%s\n' "${BLUE}[serve]${RESET} $*"
}

ok() {
  printf '%s\n' "${GREEN}[serve OK]${RESET} $*"
}

fail() {
  printf '%s\n' "${RED}[serve FAIL]${RESET} $*" >&2
  exit 1
}

for command_name in docker pnpm curl; do
  command -v "$command_name" >/dev/null 2>&1 || fail "Required command not found: $command_name"
done

docker info >/dev/null 2>&1 || fail "Docker daemon is not running."
[[ -d "$ROOT_DIR/web/node_modules" ]] || fail "web/node_modules is missing. Run 'pnpm install' first."
[[ -f "$ROOT_DIR/cms/.env" ]] || fail "cms/.env is missing — copy cms/.env.example and set PAYLOAD_SECRET before running the production stack."

if [[ ! -f "$ROOT_DIR/.env" ]]; then
  log "WARNING: root .env is missing; using Compose defaults and existing environment variables."
fi

log "Starting MongoDB and Payload CMS so the static build can read content..."
docker compose up -d --build mongodb cms

cms_ready=false
for ((attempt = 1; attempt <= 180; attempt++)); do
  if curl -sf -m 5 "http://127.0.0.1:$CMS_PORT/admin" >/dev/null; then
    cms_ready=true
    break
  fi
  sleep 1
done

if [[ "$cms_ready" != "true" ]]; then
  fail "CMS did not respond at http://127.0.0.1:$CMS_PORT/admin within 180 seconds. Inspect it with 'docker compose logs cms'."
fi
ok "Payload CMS is ready."

log "Building the static Astro site against http://127.0.0.1:$CMS_PORT..."
PAYLOAD_CMS_URL="http://127.0.0.1:$CMS_PORT" \
  PUBLIC_PAYLOAD_CMS_URL="${PUBLIC_PAYLOAD_CMS_URL:-}" \
  GA_ID="${GA_ID:-}" \
  pnpm -C web build
ok "Static site build completed."

ok "Site:  http://localhost:$PUBLIC_PORT"
ok "Admin: http://localhost:$PUBLIC_PORT/admin (proxied)"

log "Starting the full Caddy stack in the foreground..."
docker compose up --build
