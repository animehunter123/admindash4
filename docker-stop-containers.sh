#!/bin/bash
# docker-stop-containers.sh — stop the admindash4 Docker
# deployment and remove its containers (v0.0.77, the twin of
# docker-restart-containers.sh).
#
# What it does, in order:
#   1. `docker compose down` in this script's directory (stops
#      the app + nginx containers and removes them; the compose
#      network goes too).
#   2. `docker rm -f admindash4` and `docker rm -f
#      admindash4-nginx` — best-effort, catches containers
#      compose no longer knows about (started by hand, or left
#      behind by an older compose file). Same forceful teardown
#      stop-dev.sh has done since v0.0.64.
# ./data is a bind mount and is NOT touched — your dataset,
# history and backups stay exactly as they are. Start again
# with ./docker-restart-containers.sh (or `docker compose up -d`).
set -eu
cd "$(dirname "$0")"
docker compose down
docker rm -f admindash4 || echo "note: no container named admindash4 to remove (already gone)."
docker rm -f admindash4-nginx || echo "note: no container named admindash4-nginx to remove (already gone)."
echo "admindash4 containers stopped and removed. ./data untouched."
echo "Start again with: ./docker-restart-containers.sh"
