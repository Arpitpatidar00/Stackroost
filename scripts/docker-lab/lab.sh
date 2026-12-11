#!/bin/sh
# One-command runner for Stackroost's local Docker & Databases lab.
#   sh scripts/docker-lab/lab.sh up     # start seeded containers and wait for DBs/web
#   sh scripts/docker-lab/lab.sh down   # tear down containers and volumes
#   sh scripts/docker-lab/lab.sh test   # up -> verify health/ports -> down
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
COMPOSE="docker compose -f $HERE/docker-compose.yml"

up() {
  $COMPOSE up -d
  docker pause stackroost-lab-paused-1 >/dev/null 2>&1 || true
  for svc in web postgres mysql mongo redis; do
    i=0
    until [ "$(docker inspect --format='{{.State.Health.Status}}' "stackroost-lab-${svc}-1" 2>/dev/null || echo starting)" = "healthy" ]; do
      i=$((i + 1))
      [ "$i" -gt 60 ] && { echo "stackroost-lab-${svc}-1 never became healthy" >&2; exit 1; }
      sleep 1
    done
  done
}

down() {
  $COMPOSE down -v --remove-orphans
}

run_test() {
  rc=0
  up || rc=$?
  if [ "$rc" -eq 0 ]; then
    $COMPOSE ps || rc=$?
  fi
  down
  exit "$rc"
}

case "${1:-}" in
  up) up ;;
  down) down ;;
  test) run_test ;;
  *) echo "usage: lab.sh up|down|test" >&2; exit 2 ;;
esac
