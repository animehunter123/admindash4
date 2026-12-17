# admindash4 v0.0.65 — sync between copies (two, three, or more)

Schema **stays v33 — no migration**. Sync needed no new
stored field in `admindash4.json`: its settings and version
tree live in a new `data/sync/` folder on each copy, so
v0.0.64 data files load unchanged, and the migrator,
backup/restore and history keep working exactly as they
did. Sync is **off by default**; a copy that never turns it
on behaves exactly like v0.0.64 (no checks, no traffic, no
new files, `/api/sync/*` answers 404).

Cargo: **343 passed** (337 baseline + 6 sync unit tests),
0 warnings. Frontend: build + `tsc --noEmit` clean.
New harness `frontend/tests/v065-items.test.mjs`: **41/41**
in a real Chromium against four real server processes
(three syncing copies + one disabled).

Operator guide: **notes/SYNC.md** — read that to set it up
(2-copy and 3-copy examples, Docker and dev.sh). This
changelog explains the design and the mechanism.

## Reading order — smallest change first

1. **The toast** (`frontend/src/app.ts`, last IIFE + the
   `.toast.sync` block in `panels.css`) — an SSE stream that
   only exists when the shell stamps `data-sync="1"`
   (sync on + logged in), a countdown that refuses to yank
   unsaved work.
2. **The store seam** (`store.rs`:
   `validate_candidate_text` + `apply_external_value`) —
   how a received dataset is proven loadable, backed up
   with a description, and swapped in atomically under the
   write lock, reusing the v0.0.64 restore validation.
3. **The version tree** (`sync.rs`: `VersionMeta`, `decide`,
   `auto_merge_meta`) — pure functions, unit-tested: tips,
   ancestry, fast-forward vs identical-merge vs conflict.
4. **The poll cycle** (`sync.rs`: `run_cycle`,
   `exchange_peer`, `reconcile`) — pull-only HTTP to each
   peer's own dashboard port, no lock held across the
   network, candidates validated before anything merges.
5. **The Manage section** (`sync.rs::manage_section` +
   the small helpers at the end of `manage.ts`) — config,
   per-peer status, conflict candidates, recent log.
6. **notes/SYNC.md** — the beginner guide + design
   rationale in full.

## The design in plain words

Every save is a **version** of the dataset. Versions form a
family tree: each records its parent version(s), the
**origin** copy that made it (identity + name + that copy's
counter), and the SHA-256 **content hash** of the dataset.
Copies check each other every few seconds (5 s default,
plus an immediate "nudge" when a copy changes) over plain
HTTP to the peer's own dashboard port, authenticated by a
shared secret token. Normally there is one newest version
and everyone fast-forwards to it. If two copies save while
they cannot see each other, the tree forks: **conflict** —
nothing is overwritten anywhere, every candidate is kept,
logged-in users are notified, and an admin picks the winner
in Manage → Sync. The pick is a merge version whose parents
are all the fork tips, so the resolution propagates to
every copy, including copies that only ever talked to a
third one (versions are relayed). The one automatic merge:
fork tips with byte-identical content (two fresh installs)
merge silently, via a deterministically-derived merge
version every copy computes identically, so they converge
instead of merging each other's merges forever.

Decisions never trust clocks — lineage + content hash only.
A copy only ever replaces its own file with a version it
fetched and validated itself (parses, schema understood,
fits the model, hash matches the advertised metadata),
after a described history snapshot + system backup, via the
atomic temp+fsync+rename write under the store write lock.
Receiving a change notifies logged-in browsers over SSE:
toast with press-F5 / auto-reload countdown (30 s default,
cancellable), never yanking unsaved Manage work or an open
dirty dialog; anonymous visitors are never notified.

**Topology:** full mesh recommended (every copy lists every
other; 3-host example in notes/SYNC.md). Chains also work
because versions relay — A→B→C propagates even if A and C
never list each other — but a chain stops at a copy that is
off. There is no hub and no special copy.

**Transport choice, and why not SSH:** SSH needs key pairs
per host, an sshd reachable from inside each container, and
file-path knowledge of the other machine; a helper binary
is another artifact to version-match. The dashboard port
already works from every browser on the LAN, so sync rides
it, configured entirely from the GUI, with a small
hand-rolled HTTP/1.1 client (no new dependency). Honest
costs: plain `http://` peer addresses only, no redirects,
token + dataset unencrypted on the LAN — the same stance
as the rest of this homelab app today. `http_request` in
sync.rs is the one function to swap if HTTPS arrives.

**What syncs:** the whole `admindash4.json` dataset minus
four per-copy sections preserved locally on apply —
`backup_meta` (would ping-pong every save),
`widget_history` (console telemetry; would toast per line),
`trash` (Undo belongs to the user who clicked), and
`user_prefs` (theme/board layout are per-device; syncing
them would also make fresh installs "differ" merely because
an admin logged into one to configure sync, defeating the
identical-seed automatic merge). **Not
synced:** CopyPasta attachment files and uploads (the card
syncs, its file does not — stated in the GUI and the
guide), history snapshots, backup folders, login sessions,
and the sync settings themselves (`data/sync/config.json`,
a subdirectory precisely so backups — which sweep top-level
`data/` files — never carry the token or identity).

**Logging + history:** every registration, receive, send,
merge, conflict, resolution, config change and peer error
is a `[sync]` server-log line and an entry in the Manage
recent-sync log with timestamp + direction. Each applied
version also lands in History & backups as a described row
(EN + JA in one stored sentence, since the poll loop has no
acting user's language) with a minidiff; restoring that row
undoes the sync.

## Verification

Baseline (v0.0.64 tree, before changes): cargo 337 passed
0 warnings; node harnesses 204 files, 182 pass / 22 fail in
parallel; Playwright 58 passed / 24 failed / 5 did not run.

v0.0.65: cargo **343 passed** 0 warnings (6 new sync tests:
SHA-256 vectors, canonical hash key-order + local sections,
decide fast-forward / conflict / identical-automerge
determinism, peer URL parsing, HTTP response parsing
content-length + chunked, token compare). Frontend build +
`tsc --noEmit` clean. Node harnesses **205 files** (204 +
v065-items): 180 pass / 25 fail in parallel; standalone
re-runs of the 25 (plus the cleaner version-pin fix below)
give an effective **190 pass / 15 fail**, every remaining
failure pre-existing at baseline (cleaner-login-redirect,
download-assets-bike, favicon, history-live-browser,
kanban-undo-browser, nav-reveal-browser,
navbar-actions-matrix-browser — the open My Bookmarks
decision, deliberately untouched — restore-browser,
search-pill-browser, us-spelling-guard — UK spellings in
CHANGELOG-v0.0.54.md, pre-existing — v049-restore-video,
v052-iframe-open, v052-visibility-banner known flake,
v053-tag-review-confirm, v056-trees-manage). One harness
needed its release pin moved: cleaner-recursive-fetch
asserted app version 0.0.64 in the Excel summary; pin now
0.0.65, passes standalone. Playwright **58 passed /
24 failed / 5 did not run** — identical to baseline.

v065-items (41 checks, real Chromium, three syncing copies
A/B/C on separate ports + data dirs, A configured through
the actual Manage GUI, plus a disabled copy D): disabled
copy answers 404 on /api/sync/head, home has no data-sync
marker, no data/sync directory is created; Manage → Sync
renders with the attachment limit stated; GUI save banner;
three identical seeds converge to one version by automatic
merge; wrong token refused 401; logged-in B carries the
marker; edit on A reaches B and C; toast names the origin
and counts down; Stay cancels; countdown reloads B by
itself; anonymous has no marker and no toast; dirty Manage
form gets a no-countdown toast and is not reloaded; save
on B reaches A and C; History shows the Sync entry in EN
and JA; conflict — C stopped, A edited, C's file hand-
edited, C restarted — B sees 2 tips, A and C are not
overwritten, B keeps its data, conflict panel lists both
candidates, Keep (with confirmation) on B converges all
three, losing version leaves live data; C stopped again —
B still receives, peer-down error recorded in status, C
rejoins and catches up without overwriting newer work;
sync log records received/sent/conflict/resolved kinds.

Smoke (fresh seed, sync off): `/ /board /widgets /kanban
/help /copypasta /buttonboard /api/search-index` 200,
`/links` and `/admin/tree` 303 to login when anonymous;
home 692,339 bytes anonymous / 757,395 logged in (v0.0.64:
674,914 / 739,970 — the delta is the sync toast code +
58 i18n keys in the inlined bundle/catalog; the page
itself is unchanged when sync is off: no data-sync marker,
zero type=password fields, no data/sync directory).

## Honest limits / not verified

- Real Docker Compose hosts and real LAN hostnames were
  not available in the sandbox: the three-instance scenario
  ran as three processes on localhost ports (the same code
  path a Docker host uses — peer URL is just an address).
  Try-first list in the delivery message.
- Plain HTTP only; no TLS peer URLs, no redirect following.
- Attachment files do not sync yet (above).
- Whole-dataset granularity: simultaneous edits to
  *different* items on different copies still fork and need
  one resolution. Field-level merging is future-database
  work; the version-tree model carries over.
- Keep all copies on the same admindash4 version: a copy
  refuses newer-schema data rather than mangling it.
