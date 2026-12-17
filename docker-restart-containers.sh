#!/bin/bash
# docker-restart-containers.sh — restart the admindash4 Docker
# deployment: `docker compose down` then `docker compose up -d`,
# then show the containers. Equivalent of the old cron line:
#   crontab -e  ->  @reboot cd /opt/admindash4 && ./docker-restart-containers.sh
#
# v0.0.77: renamed from restart-docker-containers.sh so all the
# docker-*.sh helpers sort together (docker-stop-containers.sh,
# docker-upgrade-inplace.sh). Same behaviour as the old name.
# NOTE: `docker compose down` + `up -d` RECREATES the containers,
# so environment changes in docker-compose.yml (AD4_MAIN_HOST,
# DEFAULT_SITE_BOARD, ...) DO apply — unlike a plain
# `docker compose restart`, which reuses the old environment.
# ./data is a bind mount and is not touched.
set -eu
cd "$(dirname "$0")"
mkdir -p data
docker compose down
docker compose up -d
docker compose ps
