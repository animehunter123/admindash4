# admindash4 v0.0.77 — history in your browser's language only, docker helpers, expand-all closes first

Schema stays **v38**, no migration. JSON is still the default
storage; SQLite mode holds the same schema. Sync is still off
by default. History descriptions change shape on disk
(metadata only — see §3): old manifests/sidecars load
unchanged, and an older copy reading a v0.0.77 backup folder
would fail to parse its manifest description — upgrade every
syncing copy together, as always.

CopyPasta protect/remove-all and Widgets owner-only
restrictions are deliberately **untouched** (Lock is still
thinking). My Bookmarks per-user vs admin-only and migration
A vs B also remain open, not implemented either way.

Verified: baseline (untouched v0.0.76 copy) cargo 386,
node harnesses 200/216 effective (16 persistent failures),
Playwright 58 passed / 24 failed / 5 did not run. v0.0.77
working tree: cargo 388 (+2 HistoryText tests), frontend
build + typecheck clean, node harnesses 201/217 effective
(same 16 persistent failure names; the new v077-items
harness passes 50/50 in real Chromium with a stubbed
docker, incl. EN/JA history, sync-conflict resolve, undo
toast, AD4_MAIN_HOST, expand-all, upgrade-script reuse/
diff/retag), Playwright 58/24/5 with failure names
identical to baseline. Fresh-seed smoke: anon home
786,406 bytes, admin home 853,279 (v0.0.76: 778,468 /
845,341 — the growth is the 15 new i18n keys and the
Manage env note), schema 38, seed users/roles unchanged.
Extracted-zip battery: see the delivery message.

## Reading order — smallest change first

1. **Expand-all rule** (`frontend/src/app.ts`
   `initNavExpandAll`) — anything open → Close all.
2. **Docker scripts** (`docker-restart-containers.sh`,
   `docker-stop-containers.sh`, `docker-upgrade-inplace.sh`)
   — plain bash, read top to bottom.
3. **Load notes** (`Dockerfile_BuildContainer_from_cwd.sh`
   generator) — the echo block is the file Lock cats.
4. **AD4_MAIN_HOST display** (`backend/src/admin.rs` main
   hostname fieldset, `backend/src/config.rs`,
   `backend/src/main.rs` boot log, `docker-compose.yml`).
5. **HistoryText** (`backend/src/describe.rs`,
   `backend/src/i18n.rs` `with_lang_sync`/`tf_in`) — the
   structured bilingual description + legacy split.
6. **History producers/render** (`backend/src/store.rs`,
   `backend/src/backup.rs`, `backend/src/sync.rs`,
   `backend/src/admin.rs` history tables, undo toast in
   `frontend/src/app.ts`).

## The requests

Lock: "Can we move all the CHANGELOG MD files into
./notes/changelogs from now on? … just to keep the top
level clean." "Can we rename ./restart-docker-containers.sh
to docker-restart-containers.sh, and make a
docker-stop-containers.sh similarly at same level."

"I noticed in the history undo logs, for example when syncs
are occuring or some various messages that they are
appearing in both english and japanese on one-line. Can
this only be in english if the browser is english, and
japanese if japanese… Can you check this carefully without
breaking anything in the app."

"I want a ./docker-upgrade-inplace.sh script now to be
added, and this will 'cp -rpv /opt/admindash4/ to
/opt/admindash4.bak.YYYYMMDD-HHMM' and then do a docker
compose down and docker compose up…. (THIS IS SAFEST
BECAUSE IF I HAVE A ISSUE I WANNA ROLLBACK RIGHT? ALSO MAKE
IT ECHO TO REMEMBER TO DO THIS ON ALL SYNC SERVERS
SIMULATANEOUSLY to be safe right?)… (also this script maybe
should sleep for 5 seconds after docker compose ran, then
tail the logs to make sure the ./data DIDNT HAVE ANY
STARTUP errors, maybe grep it, and if there was a error say
hey i saw this error or warning, make sure you are cool
with it before going on)" — plus the load-notes reorder
(blank line, `# 1. Load it`, `# 2. Start it` with the
`or...` upgrade-script line, `# 3. Optionally install
compile environment`, blank line, easy to highlight).

"I noticed in the docker compose, if i setup a sync#2, then
got them syncd… then in #2 i set … AD4_MAIN_HOST: … It
didnt show up in sync#2 page (i think the environment
variable should just override the frontend appearance BUT
NOT OVERRIDE what is set in the manage page and syncd so
this can be just superficial, can we fix and also update
the comments in the docker compose to explain this.)"

"I want the default behaviour of the nav-expand-all to be
the opposite on initial load… basically right now when you
click it on first load it didnt close all the drawers (it
functions correct just takes 2 clicks on initial webpage
load to minimize, where i want it to do 1… does that make
sense?)"

## 1. Changelogs moved to notes/changelogs/

All 40 existing `CHANGELOG-v*.md` files (v0.0.37–v0.0.76)
moved to `notes/changelogs/`; this file is the first born
there. Every reference updated (README version list + grep
map, TODO.md, notes/STORAGE.md, the Rust onboarding guide,
code comments, the US-spelling guard's allowlist path).
Inside the old changelogs, bare `CHANGELOG-vX.md` mentions
still resolve — they are neighbours now. The top level is
clean: no `CHANGELOG*.md` at the root.

## 2. Docker scripts: rename + stop + upgrade-in-place

- `restart-docker-containers.sh` →
  `docker-restart-containers.sh` (same down + up -d + ps;
  header notes the rename and that recreate applies compose
  env changes, unlike plain restart).
- New `docker-stop-containers.sh`: compose down, then
  best-effort `docker rm -f admindash4` /
  `admindash4-nginx` (the stop-dev.sh teardown semantics —
  catches hand-started containers). `./data` untouched,
  start hint printed.
- Backup-before-overwrite ordering (the subtle part):
  load-notes step 1 now STARTS by tagging the current image
  `admindash4:prev-YYYYMMDD-HHMM` and `cp -rpv`-copying the
  whole install to `/opt/admindash4.bak.YYYYMMDD-HHMM`
  (skipped gracefully on first install), leaving a marker
  (`.ad4-upgrade-backup`). That order matters: `docker
  load` replaces `admindash4:latest` and the source tar
  overwrites `docker-compose.yml` (your AD4_MAIN_HOST /
  DEFAULT_SITE_BOARD / port edits), so a backup taken in
  step 2 would hold the NEW compose and a rollback would
  restart the NEW image. The backup preserves compose
  edits only because it now runs before the overwrite.
- New `docker-upgrade-inplace.sh`: echoes the
  upgrade-ALL-sync-servers-simultaneously reminder first,
  REUSES the step-1 pre-overwrite backup when the marker
  is fresh (< 24h; standalone it tags prev-… and copies
  the whole install itself, refusing if the .bak name
  already exists — never merges into or deletes a backup),
  diffs `docker-compose.yml` against the backup and warns
  loudly with the diff if your edits were overwritten
  (re-apply deliberately), compose down + up -d + ps,
  sleeps 5, tails
  the last 300 log lines and greps for
  WARN/ERROR/panic/refusing/failed: found → prints them
  loudly with "make sure you are cool with the above
  BEFORE going on"; clean → says so. Rollback steps printed
  (down, move the bad dir aside, move the .bak back, RETAG
  `admindash4:prev-…` as `latest` — without that line
  compose restarts the new image — then up -d). It never
  rolls back by itself and never deletes backups.
  `AD4_APP_DIR` overrides the install dir (default: the
  script's own directory) so it can be dry-run tested with
  a stubbed docker — which the v077 harness does (clean
  logs, WARN logs, existing-backup refusal, marker reuse +
  compose-diff warning + rollback retag).
- Load notes reordered into Lock's exact shape (blank line
  before `# 1. Load it`, the backup line then the five load
  lines, `# 2. Start
  it` with `docker compose up -d` / `or...` /
  `./docker-upgrade-inplace.sh`, `# 3. Optionally install
  compile environment`, blank line), then the notes that
  used to be interleaved (bzcat, what the upgrade script
  does, toolchain enable/check, DATA rule, reboot cron,
  static binary). The generator was executed and the
  produced file read end to end; the script's final summary
  echo mirrors the same three blocks.

Yes, Lock: the backup-first upgrade is the safest shape —
the .bak copy (taken before the overwrite) holds code,
compose file with your edits, and `./data`, and the prev
image tag means rollback is putting one directory back
plus one retag line.
And yes, all sync servers simultaneously: an older copy
refuses newer-schema data untouched by design, so mixed
versions will not sync until every copy is upgraded.

## 3. History/undo language: one language per browser

Root cause, found by audit: exactly one producer stored
two languages in one string — the sync apply description
(`sync.rs`, since v0.0.65: "Sync: … / 同期: …", because
the poll loop has no acting request whose language it
could borrow). Ordinary mutation descriptions were stored
in the acting browser's language only, so the other
language's browser read foreign history; restore
descriptions were hardcoded English; the undo toast verb
("Deleted …") was hardcoded English in a Japanese UI.

Fix — structured storage, render-time choice
(`describe::HistoryText`):

- Producers store `{en, ja}`: the mutation describer runs
  in both languages (`describe_change_bilingual`, via a new
  synchronous i18n override — no await inside), and sync /
  restore / manual-backup / reset / cleaner stamps build
  both from catalog keys (`desc.sync_*`, `desc.restored_*`).
- The History page renders ONLY the viewing browser's
  language (`render()`).
- Old entries are plain strings (serde untagged — every
  pre-v0.0.77 manifest and descriptions sidecar loads
  unchanged). The one bilingual shape is split at the
  " / 同期:" seam at render, and the English "what" phrase
  the old Japanese half embedded is translated, so old
  sync entries also show one language. Other old strings
  render as stored (their writer's language is the only
  one they have).
- Undo toast: the verb stays an internal code (confirm
  switch key), the displayed line is a catalog template
  (`ui.undo_toast_*`), so Japanese word order is right.
- Descriptions are metadata only: restore, undo, minidiff
  and sync behaviour are unchanged. The sync conflict
  minidiff already rendered in the request language.
  Sync page log lines remain English (operator log, like
  the server log) — unchanged, deliberately.

15 new i18n keys (catalog 2784 → 2799, appended to
catalog + frag-admin/frag-frontend; no blind merge).

## 4. AD4_MAIN_HOST: superficial, visible, not synced

The env value already won for the home link — but nothing
showed it: the Manage field displayed the synced dataset
value, so setting it on sync copy #2 looked like a no-op.
Lock's model is now explicit everywhere:

- Effective main host = `AD4_MAIN_HOST` if set, else the
  Manage value. The env value changes only this copy's
  frontend appearance (brand/home link from short
  hostnames); it is never written into the dataset, never
  synced, and saving the Manage form does not change it.
- Manage shows it read-only above the field when set
  (`data-main-host-env`), with the field still holding the
  synced value; an invalid value (path, spaces) warns
  instead of silently falling back.
- The boot log prints which source won (like
  DEFAULT_SITE_BOARD), so `docker logs` proves the
  container received the variable — remember a compose
  change needs `docker compose up -d app` (recreate), not
  restart.
- The value is now trimmed (it was the one env var that
  was not). docker-compose.yml, dev.sh (now passes it
  through), RUNBOOK and SYNC.md comments explain the
  superficial/per-deployment model.

## 5. nav-expand-all: first click closes

Old rule: "open all unless everything is already open" —
on a fresh load (Bookmarks open, the rest closed) the
first click opened everything; minimizing took two. New
rule: anything open → label "Close all", click closes
all; nothing open → "Open all", click opens all. That
covers fresh load, a stored partially-open sidebar, and
the DEFAULT_SITE_BOARD exclusive start alike. Manual
toggles follow the same rule; the label/aria/chevrons
stay state-aware. `nav-extras` harness updated to the new
rule.

## Try first

1. Sync copy #2: set `AD4_MAIN_HOST` in compose, recreate
   (`docker compose up -d app`), open Manage — the env
   value shows read-only, the field still shows the synced
   value; brand link from `http://cp/` points at it; copy
   #1 unaffected.
2. `./docker-upgrade-inplace.sh` on one copy: backup dir,
   sync reminder, log check; roll back once on a scratch
   copy to feel the steps.
3. History in English and Japanese browsers — old sync
   entries included — one language each.
4. Fresh load: one click on Close all minimizes the
   sidebar; second click opens all.
5. Cat the load notes: three highlightable blocks.

## Not verified in the sandbox

Real Docker (no Docker here — scripts syntax-checked and
dry-run with a stubbed docker in the harness), real
nginx short hostnames, Firefox by eye, layouts at Lock's
width/zoom, more than two syncing copies, real
Windows/AD login. The upgrade script's log grep was
tested against stubbed log lines, not a real container's
first boot.
