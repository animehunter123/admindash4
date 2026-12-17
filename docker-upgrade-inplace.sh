#!/bin/bash
# docker-upgrade-inplace.sh — upgrade the admindash4 Docker
# deployment in place, with a rollback copy made BEFORE
# anything is overwritten (v0.0.77).
#
# Run it as load-notes step 2, after step 1 loaded the new
# image + source, from /opt/admindash4:
#   cd /opt/admindash4 && ./docker-upgrade-inplace.sh
#
# WHY THE BACKUP ORDER MATTERS: step 1's `docker load`
# replaces admindash4:latest, and its tar extraction
# overwrites /opt/admindash4 — including docker-compose.yml
# with your per-deployment edits (AD4_MAIN_HOST,
# DEFAULT_SITE_BOARD, ports). A backup taken after that
# would hold the NEW compose file, and a rollback restoring
# it would restart the NEW image (data rescue, not a version
# rollback). So step 1 now starts by tagging the current
# image admindash4:prev-YYYYMMDD-HHMM and copying the whole
# install to /opt/admindash4.bak.YYYYMMDD-HHMM, and leaves a
# marker (.ad4-upgrade-backup) naming both. This script
# REUSES that pre-overwrite backup when the marker is fresh
# (< 24h) and the .bak exists. Run standalone (no marker),
# it makes the backup itself and tags prev-… first — still
# before it stops/starts anything, but if you already
# extracted new source over the install by hand, your old
# compose edits are already gone from both copies; the
# backup then still protects ./data.
#
# What it does, in order:
#   1. Reuses the step-1 backup, or copies the WHOLE install
#      directory: cp -rpv /opt/admindash4/ /opt/admindash4.bak.YYYYMMDD-HHMM
#      (./data, docker-compose.yml, nginx/, everything).
#      If that exact .bak name already exists (you ran this
#      twice in the same minute), the script REFUSES and
#      stops before touching anything: it never merges into,
#      and never deletes, an existing backup.
#   2. Diffs the live docker-compose.yml against the
#      backup's. If they differ (the tar overwrote your
#      edits), it prints the diff and warns you to re-apply
#      AD4_MAIN_HOST / DEFAULT_SITE_BOARD / port edits
#      deliberately — it does not silently carry them over,
#      because the new file may also have real changes.
#   3. `docker compose down`, then `docker compose up -d`
#      (recreate, so compose environment changes apply).
#   4. Sleeps 5 seconds, then reads the fresh container logs
#      and greps them for startup trouble (WARN / ERROR /
#      panic / refusing / failed — e.g. a data file the new
#      version refuses, or a schema migration problem). If it
#      finds any, it prints them LOUDLY and tells you to check
#      before going on; if the logs are clean, it says so.
#      The script does NOT roll back by itself — that decision
#      is yours, with the backup path printed at the end.
#
# SYNC WARNING: if this copy syncs with other admindash4
# copies, upgrade ALL of them to the same version at (about)
# the same time, before turning sync back on between them.
# A newer dataset schema is refused untouched by an older
# copy, by design — mixed versions will not sync, and that
# refusal is the safety working, not a bug.
#
# Rollback (if the new version misbehaves) — note the retag
# line: without it, compose would start the NEW image again:
#   cd /opt/admindash4 && docker compose down
#   mv /opt/admindash4 /opt/admindash4.bad.YYYYMMDD-HHMM
#   mv /opt/admindash4.bak.YYYYMMDD-HHMM /opt/admindash4
#   docker image tag admindash4:prev-YYYYMMDD-HHMM admindash4:latest
#   cd /opt/admindash4 && docker compose up -d
# (Keep the .bad directory until you are sure; nothing here
# deletes backups for you. Clean old .bak directories up by
# hand when you no longer want them.)
#
# AD4_APP_DIR overrides the install directory (default: this
# script's own directory, i.e. /opt/admindash4 in production).
# It exists so the script can be dry-run tested against a
# scratch copy with a stubbed docker; normal use never sets it.
#
# LOGGING (v0.0.78, item 5): the whole run (stdout + stderr,
# exactly what you see on the terminal) is also appended to
#   ./logs/upgradeslogs/YYYYMMDD-HHMM-upgraderesults.log
# inside the install dir (created if needed; ./logs/ is in
# .gitignore so logs are never checked in, and the source
# tarball / docker build context exclude it too). Running
# twice in the same minute appends to the same file. The
# log directory is created before the backup copy, so the
# .bak also holds a (partial) copy of this run's log —
# harmless, and the finished log stays in the live install.
# If the log directory cannot be created, the script warns
# and upgrades WITHOUT a log file rather than refusing.
#
# EXIT STATUS (for CI/CD — GitLab will deploy with this):
# 0 = the upgrade ran to the end (containers recreated; a
# startup-log WARNING still exits 0, exactly as before —
# the script shouts but does not roll back or fail the
# deploy on log lines alone). Non-zero = it stopped: no
# install dir / no docker-compose.yml / no docker / an
# existing .bak it refused to overwrite (all exit 1,
# nothing touched), or a failing docker compose command
# (that command's own exit code, via set -e). The logging
# wrapper below preserves the real run's exit code exactly.
set -euo pipefail

APP_DIR="${AD4_APP_DIR:-$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)}"
# Trim a trailing slash so the .bak name is a sibling, not a child.
APP_DIR="${APP_DIR%/}"
# v0.0.78 (item 5): re-run self once under tee so the whole
# run lands in ./logs/upgradeslogs/…-upgraderesults.log as
# well as on the terminal. The guard variable stops the
# child re-wrapping itself; everything below this block is
# the original script, unchanged. Only when the install
# dir exists — creating logs/ must never conjure a missing
# install dir into existence and defeat the check below.
LOG_DIR="$APP_DIR/logs/upgradeslogs"
LOG_FILE="$LOG_DIR/$(date +%Y%m%d-%H%M)-upgraderesults.log"
if [ -z "${AD4_UPGRADE_LOGGING:-}" ] && [ -d "$APP_DIR" ]; then
  if mkdir -p "$LOG_DIR" 2>/dev/null; then
    set +e
    AD4_UPGRADE_LOGGING=1 bash "$0" "$@" 2>&1 | tee -a "$LOG_FILE"
    UPGRADE_RC=${PIPESTATUS[0]}
    set -e
    echo "Upgrade log written to $LOG_FILE" | tee -a "$LOG_FILE"
    exit "$UPGRADE_RC"
  else
    echo "WARNING: could not create $LOG_DIR — continuing WITHOUT an upgrade log file." >&2
  fi
fi
MARKER="$APP_DIR/.ad4-upgrade-backup"
BACKUP="${APP_DIR}.bak.$(date +%Y%m%d-%H%M)"
PREV_IMAGE=""
REUSED_BACKUP=0

# Step-1 marker: line 1 = pre-overwrite .bak path, line 2 =
# prev image tag. Reuse only a fresh marker naming an
# existing sibling .bak — a stale marker (plain compose up
# last time, days ago) must not skip today's backup.
if [ -f "$MARKER" ]; then
  MARKED_BACKUP="$(sed -n '1p' "$MARKER")"
  MARKED_PREV="$(sed -n '2p' "$MARKER")"
  if [ -n "$MARKED_BACKUP" ] && [ -d "$MARKED_BACKUP" ] \
     && [ "${MARKED_BACKUP#"${APP_DIR}".bak.}" != "$MARKED_BACKUP" ] \
     && [ -n "$(find "$MARKER" -mmin -1440 2>/dev/null)" ]; then
    BACKUP="$MARKED_BACKUP"
    PREV_IMAGE="$MARKED_PREV"
    REUSED_BACKUP=1
  else
    echo "NOTE: ignoring stale/invalid upgrade marker $MARKER — making a fresh backup instead."
  fi
fi

echo "=================================================================="
echo "admindash4 in-place upgrade"
echo "  install dir : $APP_DIR"
if [ "$REUSED_BACKUP" = 1 ]; then
  echo "  backup copy : $BACKUP (made in load-notes step 1, BEFORE the overwrite)"
else
  echo "  backup copy : $BACKUP (made by this script, before stopping anything)"
fi
if [ -n "$PREV_IMAGE" ]; then
  echo "  prev image  : $PREV_IMAGE (tagged in step 1, before docker load)"
fi
echo ""
echo "REMEMBER: if this copy SYNCs with other admindash4 copies,"
echo "upgrade ALL sync servers to the same version SIMULTANEOUSLY"
echo "(before turning sync back on between them). An older copy"
echo "refuses newer-schema data untouched, by design — mixed"
echo "versions will not sync until every copy is upgraded."
echo "=================================================================="

if [ ! -d "$APP_DIR" ]; then
  echo "ERROR: install directory $APP_DIR does not exist — nothing done." >&2
  exit 1
fi
if [ ! -f "$APP_DIR/docker-compose.yml" ]; then
  echo "ERROR: no docker-compose.yml in $APP_DIR — is this really the admindash4 install dir? Nothing done." >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: docker is not installed (or not on PATH) — nothing done." >&2
  exit 1
fi

if [ "$REUSED_BACKUP" = 1 ]; then
  echo ""
  echo "Step 1/4: reusing the pre-overwrite backup $BACKUP"
  echo "(no second copy — this one still holds your old docker-compose.yml edits)."
else
  if [ -e "$BACKUP" ]; then
    echo "ERROR: $BACKUP already exists — refusing to merge into or overwrite an existing backup." >&2
    echo "Wait a minute (the name is timestamped to the minute) or move the old backup aside, then run again. Nothing done." >&2
    exit 1
  fi
  echo ""
  echo "Step 1/4: tagging the current image and backing up $APP_DIR/ to $BACKUP (cp -rpv)..."
  PREV_IMAGE="admindash4:prev-$(date +%Y%m%d-%H%M)"
  if docker image tag admindash4:latest "$PREV_IMAGE" 2>/dev/null; then
    echo "Tagged current image as $PREV_IMAGE (rollback retags it as latest)."
  else
    echo "NOTE: no admindash4:latest image to tag as $PREV_IMAGE (first install?) — continuing."
    PREV_IMAGE=""
  fi
  cp -rpv "$APP_DIR/" "$BACKUP"
  echo "Backup done: $BACKUP"
fi

echo ""
echo "Step 2/4: checking docker-compose.yml against the backup..."
if [ -f "$BACKUP/docker-compose.yml" ] && ! diff -q "$BACKUP/docker-compose.yml" "$APP_DIR/docker-compose.yml" >/dev/null 2>&1; then
  echo "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"
  echo "WARNING: docker-compose.yml DIFFERS from the backup copy."
  echo "The source tarball overwrites this file, so per-deployment"
  echo "edits (AD4_MAIN_HOST, DEFAULT_SITE_BOARD, ports, ...) in the"
  echo "backup are NOT in the live file until you re-apply them."
  echo "Diff (backup -> live), first 80 lines:"
  diff -u "$BACKUP/docker-compose.yml" "$APP_DIR/docker-compose.yml" | head -n 80 || true
  echo "Re-apply your edits deliberately, then recreate with:"
  echo "  cd $APP_DIR && docker compose up -d app"
  echo "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"
else
  echo "docker-compose.yml matches the backup (no compose edits lost)."
fi

echo ""
echo "Step 3/4: docker compose down, then docker compose up -d (in $APP_DIR)..."
cd "$APP_DIR"
docker compose down
docker compose up -d
docker compose ps

echo ""
echo "Step 4/4: waiting 5 seconds, then checking the startup logs..."
sleep 5
LOGS="$(docker compose logs --tail=300 2>&1 || true)"
echo "----- last startup log lines (docker compose logs --tail=300) -----"
printf '%s\n' "$LOGS" | tail -n 40
echo "-------------------------------------------------------------------"
TROUBLE="$(printf '%s\n' "$LOGS" | grep -E 'WARN|ERROR|panic|refusing|refused|FATAL|failed to|Error:' || true)"
if [ -n "$TROUBLE" ]; then
  echo ""
  echo "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"
  echo "WARNING: the startup logs contain error/warning lines:"
  printf '%s\n' "$TROUBLE"
  echo ""
  echo "Make sure you are cool with the above BEFORE going on —"
  echo "especially anything about the data file, the schema, or a"
  echo "refusal to load. The containers are left running as-is;"
  echo "this script does not roll back by itself."
  echo "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"
else
  echo "Startup logs look clean: no WARN/ERROR/panic/refusal lines in the last 300 log lines."
fi

# The marker has done its job; a future upgrade must make
# (or be given) its own fresh pre-overwrite backup.
rm -f "$MARKER"

echo ""
echo "Upgrade finished. Backup copy kept at:"
echo "  $BACKUP"
echo "If you need to roll back (the retag line returns the OLD image):"
echo "  cd $APP_DIR && docker compose down"
echo "  mv $APP_DIR ${APP_DIR}.bad.\$(date +%Y%m%d-%H%M)"
echo "  mv $BACKUP $APP_DIR"
if [ -n "$PREV_IMAGE" ]; then
  echo "  docker image tag $PREV_IMAGE admindash4:latest"
fi
echo "  cd $APP_DIR && docker compose up -d"
echo "And remember: upgrade every syncing copy to this same version"
echo "before turning sync back on between them."
