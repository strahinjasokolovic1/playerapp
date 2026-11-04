#!/usr/bin/env bash
# Rebuilds and restarts the backend on the Oracle VM. Run from the repo root, after pulling.
# The old container keeps serving during the build; if the new one isn't healthy, the old image comes back.
set -euo pipefail

NAME=ibo

current_env() {
  docker inspect "$NAME" --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n "s/^$1=//p"
}

run_container() {
  docker run -d --name "$NAME" --restart unless-stopped \
    -p 3000:3000 -e HOST=0.0.0.0 -e PORT=3000 "$1" >/dev/null
}

is_healthy() {
  for _ in $(seq 1 30); do
    curl -fsS --max-time 3 http://localhost:3000/api/health >/dev/null 2>&1 && return 0
    sleep 2
  done
  return 1
}

echo "Building image…"
# --quiet: these logs may be public. The Supabase values are carried over from the running container.
docker build --quiet \
  --build-arg VITE_SUPABASE_URL="$(current_env VITE_SUPABASE_URL)" \
  --build-arg VITE_SUPABASE_ANON_KEY="$(current_env VITE_SUPABASE_ANON_KEY)" \
  -t "$NAME:next" . >/dev/null

docker tag "$NAME" "$NAME:prev"

echo "Replacing container…"
docker rm -f "$NAME" >/dev/null

if run_container "$NAME:next" && is_healthy; then
  docker tag "$NAME:next" "$NAME"
  docker image prune -f >/dev/null
  echo "Deployed $(git rev-parse --short HEAD)"
else
  echo "New container is not healthy, rolling back" >&2
  docker logs --tail 30 "$NAME" >&2 || true
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  run_container "$NAME:prev"
  exit 1
fi
