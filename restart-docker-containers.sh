#!/bin/bash
# Equivalent of your "docker compose down ; docker compose up -d" cron line.
# crontab -e  ->  @reboot cd /opt/admindash4 && ./restart.sh
cd "$(dirname "$0")"
mkdir -p data
/usr/bin/docker compose down
/usr/bin/docker compose up -d
docker compose ps




