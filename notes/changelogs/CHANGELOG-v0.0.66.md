# admindash4 v0.0.66 — Sync gets its own page, and the database arrives (SQLite mode beside JSON)

Schema **stays v33 — no migration**. Nothing in the dataset
changed shape: sync settings still live in `data/sync/`, and
the new storage mode is recorded in `data/storage/mode.json`
(absent = JSON, so every existing install boots exactly as
v0.0.65). **JSON mode is still the default and fully
supported**; SQLite mode is an option you switch into (and
back out of) from Manage. Sync is still **off by default**.

Cargo: **348 passed** (343 baseline + 4 storage + 1 sync),
0 warnings. Frontend: build + `tsc --noEmit` clean.
Harnesses in real Chromium against real server processes:
new `frontend/tests/v066-items.test.mjs` **46/46**, and the
v0.0.65 sync harness (updated to the new GUI flow) **42/42**
— sync behaviour itself did not change.

Guides: **notes/SYNC.md** (setup) and **notes/STORAGE.md**
(JSON/SQLite, switching, sqlite3 CLI). This changelog
explains the design and the mechanism.

## Reading order — smallest change first

1. **The Enable Sync toggle** (`admin.rs` Site settings
   fieldset + `sync.rs::set_enabled`) — the AD/DNS master
   switch pattern; one flag, preserved config.
2. **Peer Remove** (`sync.rs::remove_peer` + the row buttons
   in `sync_page`) — forms that cannot nest, solved with the
   `form` attribute.
3. **The Sync page** (`sync.rs::sync_page`, badge in the
   `cp-subnav`, `frontend/src/pages/sync.ts`,
   `.sync-badge-*` in `panels.css`) — guided top-to-bottom,
   disabled fieldset while off.
4. **The storage seam** (`store.rs`: `write_value`,
   `current_value`, `switch_storage_mode`) — every write in
   the app funnels through one function; that is the whole
   trick that makes two modes safe.
5. **SQLite itself** (`store.rs`: `sqlite_write_value`,
   `sqlite_read_text`) — two tables, one transaction.
6. **notes/STORAGE.md + notes/SYNC.md** — operator guides.

## 1. Enable Sync toggle + Sync is its own page

Manage → Site settings gains **Enable Sync**, modelled on
the AD/DNS tools master switch directly above it. Off by
default. While off: the Sync entry in both navbars is greyed
(the `.nav-hidden` disabled-webapp treatment, admin-only
since the page shows the token), and on the Sync page itself
every field sits in one disabled `<fieldset>` — grey and
unclickable — under a banner pointing at the toggle.

When on, **`/sync`** is a separate admin-only webapp page
with the floating sticky subnav the other webapps have
(CopyPasta/RemoteShell/Kanban): title, a **status badge**,
Check peers now, Manage link. All the v0.0.65 sync controls
moved there; Manage keeps only the toggle and a pointer.
The page reads top to bottom as the setup walkthrough:
badge → *Step 1: is this the first (primary) copy?* →
*Step 2: is there already a first copy? (joining)* →
*Step 3: after setup it is multimaster* — including plain
answers to "is it safe?", "when does a menu change appear
on the other copies?", and "who gets the reload countdown?"
(only sync-enabled **and** logged-in browsers; logged-out
visitors see new data on their next load/F5). Then conflict
choice (when there is one), settings, peers, peer status,
what-syncs, storage + sqlite3 CLI how-to, and the log.

**One flag, no disagreement:** the toggle and the page both
read/write the same `enabled` in `data/sync/config.json`.
There is deliberately no second flag in the dataset (it
would sync to other copies and could disagree). Enabling
before a token/peers exist is allowed — badge says *Needs
setup*, no traffic until both exist, `/api/sync/*` keeps
answering 404 while the token is empty. Disabling keeps
peers, token and identity exactly. (The site-settings Undo
stash does not cover this toggle: it restores dataset
sections, and this flag lives outside the dataset on
purpose so it cannot sync.)

Badge states, by colour: **off** (grey), **needs setup**
(amber), **syncing** (accent, pulsing dot, while a check
cycle runs), **in sync** (green), **peer problem** /
**conflict** (red) — each with a one-line message.

## 2. Peer Remove button

Every peer row has **Remove** (confirm dialog naming the
address). It stops this copy checking that peer; versions
already received stay (removing is not an undo); the other
copy is not told; re-adding the address is the undo. Blank
rows' Remove just clears the row. Mechanism worth studying:
the Remove button sits inside the save form but posts its
own form via the HTML `form` attribute, because forms
cannot nest — so it works with no JavaScript, and `sync.ts`
only adds the confirm.

## 3. Is sync safe? (the honest answer, also on the page)

No system is "100% safe", so the page states exactly what
is guaranteed: versions carry parents + SHA-256 content
hashes and clocks never decide; a received version is
validated before anything changes; the current state is
backed up first (History shows the sync, restoring that row
undoes it); applying is atomic (temp+fsync+rename in JSON
mode, one transaction in SQLite mode); divergent saves
overwrite **nothing** — a human picks the winner and the
loser stays in History. Not guaranteed: simultaneous edits
to *different* items on different copies still fork
(whole-dataset granularity — one resolution needed);
CopyPasta attachment files do not sync; the token travels
over plain HTTP on the LAN. A save normally reaches the
other copies within seconds (immediate nudge + 5s poll);
F5 is only about a browser already showing the old page.

## 4. The database: SQLite mode beside JSON mode

Manage → Site settings → **Storage (JSON / SQLite)**.
JSON (`data/admindash4.json`) is the default and stays
fully supported — debug with `vi` as always. SQLite
(`data/admindash4.sqlite3`) stores the same dataset in one
database file. **Postgres/pgAdmin was considered and
rejected**: a server to run, secure, back up and keep
version-matched on every host, breaking the one-folder
container story, for no benefit at this scale. SQLite is
one file next to the JSON and debugs with one CLI.

**Design — the seam first.** Handlers never knew about the
file; they see section views over `AdmindashData`. Every
write path (all CRUD, undo/trash, history, backup/restore,
sync apply, resets) already funnelled through the store.
v0.0.66 makes that funnel explicit: `write_value` persists
one whole dataset Value in the live mode, and
`current_value` reads it back. That is why every feature
works identically in both modes without touching handlers,
and why **sync versions the dataset, not the file** — a
JSON-mode copy and a SQLite-mode copy sync in a mixed
group, so copies migrate one at a time. (Sync previously
read the JSON file directly; it now reads through the
store. In JSON mode hand edits are still picked up by
mtime and become versions, exactly as before.)

**Schema** (two tables, deliberately boring — normalising
every nested tree is a later round's migration, if ever):
`sections(position, name, json, bytes, updated_at)` — one
row per top-level dataset section, unknown keys preserved;
`meta(key, value)` — `storage_layout_version` (also
`PRAGMA user_version`, currently 1; separate from the
dataset schema v33), `dataset_schema_version`,
`app_version`, `updated_at`. Every save replaces the
section rows in **one transaction** (`BEGIN IMMEDIATE`,
WAL journal, `synchronous=FULL`, WAL checkpointed after
each write so a plain file copy is complete). A crash or
`kill -9` mid-write leaves the whole old dataset or the
whole new one.

**The JSON mirror.** In SQLite mode the store also rewrites
`admindash4.json` after every save as a readable export, so
history snapshots, backup folders, the minidiff and `vi`
debugging keep working, and switching back loses nothing.
The mirror is *not* the truth in SQLite mode: hand edits to
it are ignored and overwritten (boot rewrites it from the
database). Write order is mirror-first, then commit, so
after a crash the database is never behind the mirror.

**Switching** (confirm dialog first): safety backup →
current dataset copied into the other store, **replacing
the older copy there** (the divergent-stores case: the live
dataset wins, the replaced copy is in the safety backup) →
mode file flipped last, so a crash mid-switch leaves the
old mode live. Nothing is deleted; the store you leave is
kept frozen. No forced migration — this round builds the
seam and the switch the migration round will build on.

**Backups/restore:** backup folders/zips in SQLite mode
carry both files; restore validates the JSON candidate
(the v0.0.64 rule) and writes that dataset into whichever
mode is live — JSON-only backups restore into SQLite mode
and vice versa; the `.sqlite3` in a backup is never trusted
over the validated JSON; WAL sidecars are never backed up.
**Corrupt/missing database** in SQLite mode: refuse to
start, bytes untouched, error names the recovery (restore
a backup, or flip `data/storage/mode.json` to
`{"mode": "json"}`) — never a silent fall-back to the
mirror. **Crate:** `rusqlite` with `bundled` — the SQLite
amalgamation compiled from source like the vendored
OpenSSL, no system `libsqlite3`, musl static binary
unchanged in shape (verified: see verification below).

**sqlite3 CLI how-to** is at the bottom of the Sync page
and in notes/STORAGE.md: `-readonly` open, `.tables`,
`.schema`, `meta`/`sections` queries, `json_extract`
peek, `PRAGMA integrity_check`, and what not to edit.

## Verification

- Baseline (v0.0.65 tree copied): cargo **343 passed**,
  0 warnings; frontend build + typecheck clean.
- Final: cargo **348 passed**, 0 warnings; frontend build
  + typecheck clean.
- `v066-items` **46/46** (real Chromium, real servers):
  greyed navbar + disabled fields + badge off → enable →
  badge setup → B switches to SQLite via GUI (confirm,
  sqlite3 CLI integrity/tables/sections) → mixed-mode sync
  both directions (mirror + database bytes) → badge ok →
  peer add + Remove with confirm → cross-mode conflict,
  badge conflict, resolve on the Sync page → backup
  download carries `.sqlite3` → `kill -9` during SQLite
  writes, integrity ok, restart serves → switch back to
  JSON, data intact, sqlite file kept → corrupt SQLite
  refuses to start, bytes untouched, mode-flip recovery.
- `v065-items` **42/42** (updated GUI flow): three-copy
  sync, toast/countdown/Stay, anonymous silence, dirty
  Manage protection, conflict + resolution, peer down/up.
- Cargo storage tests: switch round-trip, divergent-target
  replacement, corrupt/missing fatal + recovery, backup
  restore in SQLite mode incl. JSON-only backup.
- Node harnesses: 206 files, effective **192 pass / 14
  fail** standalone (baseline 205 files, ~190/15; the 14
  are the known baseline set incl. `navbar-actions-matrix-
  browser`, the open My Bookmarks decision, and the
  `buttonboard-stale` flake). Playwright **58 passed /
  24 failed / 5 did not run** — identical to baseline.
- Musl release build in the sandbox: static-pie, **0
  NEEDED** entries, 26,675,072 bytes (bundled SQLite
  amalgamation; no system libsqlite3).
- Extracted-zip battery: frontend build + typecheck
  clean, cargo **348 passed**, `v066-items` 46/46,
  `v065-items` 42/42, smoke 200 on `/ /board /widgets
  /links /kanban /help /copypasta /buttonboard
  /admin/tree /api/search-index /sync` logged in.
- Home sizes: **725,625 anon / 791,304 logged in**
  (v0.0.65: 692,339 / 757,395). The growth is the i18n
  catalog copy for the guided Sync page, inlined with
  search.js; gzipped the pages are 148,322 / 155,644.

## Not verified here (Lock's machines)

Docker Compose build/up and nginx hostnames; Firefox by
eye (badge colours, greyed fields at his width/zoom, both
themes); the musl binary on Rocky 9 / CachyOS (built and
checked static in the sandbox — see delivery message);
real LAN peers; sqlite3 CLI on his container/host (the
commands were run in the sandbox against a real database).
