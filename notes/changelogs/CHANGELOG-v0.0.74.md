# admindash4 v0.0.74 — power = board+kanban, schema contract, sync minidiff, navbar spacing

Schema **v36 → v37** (migration below). **JSON is still the
default storage.** v37 data is refused by older copies as
designed — upgrade every syncing copy before turning sync
back on between them. The two open decisions (My Bookmarks
per-user vs admin-only, migration A vs B) are still open and
still not implemented either way.

Verified: cargo **382 passed** (372 baseline + 10 new),
frontend build + typecheck clean, node harnesses
**198/214 effective** (16 persistent failures, same names
as the v0.0.73 baseline; new `v074-items` 70/70 in real
Chromium), Playwright **58 passed / 24 failed / 5 did not
run** (same failure names as baseline). Home page fresh
seed: 775,998 B anonymous / 842,828 B logged in (v0.0.73:
772,088 / 838,924 — the diff CSS + new strings).

## Reading order — smallest change first

1. **Navbar spacing** (`frontend/src/styles/app.css`
   `.side-bookmarks` / head / list) — item 4, three rules.
2. **New defaults** (`backend/src/model.rs`
   `access_default` + frozen `access_default_v36`) — item
   1's whole model in two functions.
3. **Migration** (`backend/src/schema.rs`
   `ad4_v36_to_v37`) — untouched-vs-customized matrix rule,
   sas→power, none/none.
4. **Upgrade contract** (`backend/src/schema.rs` module
   comment + `migrate()` guards; `backend/src/store.rs`
   SQLite layout guard; `notes/SCHEMA-UPGRADES.md`) — item 2.
5. **Describer lines** (`backend/src/describe.rs`
   `describe_change_lines` + `describe_access`) — the
   History describer, uncapped, for the conflict panel.
6. **Sync minidiff + export** (`backend/src/sync.rs`
   base snapshot, `common_ancestor`, `conflict_report`,
   `admin_conflict_export`, panel cards;
   `frontend/src/styles/panels.css` `.sync-diff`) — item 3.
7. **Notes**: `notes/SCHEMA-UPGRADES.md` (new),
   `notes/ROLE-ACCESS.md`, `notes/SYNC.md`.

## 1. Role defaults: power writes board + kanban only

Lock: "i want the power user to be read only access to
navbar and buttonboard and WIDGETS etc.. they should ONLY
have readwrite access to messageboard, kanban. Please make
sure the sas user is power user, and make a new "none/none"
user as well."

New default matrix:

| Webapp | admin | power | none |
|---|---|---|---|
| Navbar, Button Board, Widgets, Links, CopyPasta, RemoteShell, Cleaner, Sync, Manage | read/write | read only | read only |
| Message Board, Kanban | read/write | **read/write** | read only |

- **sas** is a power user (password still `operator`):
  no navbar pencils, widgets read-only (server 403s the
  writes too), Message Board + Kanban writable.
- **none**/**none** is a new seed login in the none group:
  read-only everywhere (least privilege).
- **editor stays power**, so editor loses tree/widget
  editing by default — the stated consequence of the model.
  Tick power→Navbar in Manage → Role access, or move editor
  to admin, to give it back.
- **Domain (Windows auto-login) users are none group**, so
  they are read-only everywhere until an admin ticks a none
  box (e.g. Message Board). My Bookmarks is still not a
  matrix row: your own lists stay yours.

How existing datasets get the new defaults (v36 → v37,
once, per column): a column that is absent or still exactly
the v0.0.73 defaults was never customized, so it is replaced
with the new defaults; a column an admin customized differs
somewhere and is **left exactly as set**, with a log line
saying so. The app never silently overwrites an admin's
matrix. The same step moves sas none→power (never demoting
a sas an admin made admin; password untouched; a missing
sas is re-added once) and adds none/none when absent (an
existing `none` account is left completely alone). Deleting
either afterwards sticks.

## 2. Schema upgrade safety

Lock: "As I update versions and copy the ./data from older
versions to new versions the schema is OK always… ensure
its documented in the README and the notes, and in the
backend code comments as well so i can study it."

Audit result: the step chain itself was sound (every
version 1→current migrates, exact-shape steps, unknown
fields preserved, pre-upgrade snapshot in History, atomic
writes, both storage modes, sync/storage/history/backup/
attachment side files tolerant). Three gaps found + fixed:

- `schema_version: 0` underflowed the step index (crash);
  a non-integer version (`"36"`, `36.0`, `-1`, `null`)
  silently read as v1 and re-ran every step over live data.
  Now: present-but-invalid = clear error, file untouched.
  Missing field still means v1. Non-object dataset refused
  with a clear message.
- SQLite table-layout version was never checked, and the
  write path stamped it back down to 1 — a future layout
  would have been silently downgraded. Now a newer layout
  is refused untouched, same rule as the dataset schema.
- The contract was implicit. It is now written down in
  three places: `notes/SCHEMA-UPGRADES.md` (operator steps:
  copy whole ./data, start, watch the log line; what else
  is in ./data; downgrade refusal; sync-copies-upgrade-
  together; recovery), the module comment in
  `backend/src/schema.rs`, and the README.

Regression tests: every schema version 1..37 migrates to
current keeping unknown fields; garbage/newer versions
refused with nothing mutated; the v074 harness boots real
servers on v33/v35/v36-shaped datasets (history snapshot is
the pre-upgrade original) and on garbage datasets (refuses
to boot, file byte-identical).

## 3. Sync conflict minidiff + export zip

Lock's scenario — 01/02 in sync, 02 down, admin adds on 01,
01 down, 02 up, other admin adds on 02, 01 up — now shows
on the Sync page as one card per candidate (every tip, so
three-way forks show three), each listing **what that side
changed since the last version every copy agreed on**, in
plain language with items named (added / edited / deleted),
first 8 lines visible, the rest behind "Show N more".

Mechanism: each copy keeps `data/sync/base.json`, the last
dataset it knows a peer also held. The base advances only
on proven agreement (peer reporting the same version,
fast-forward, identical merge, resolution) — never on a
local save while peers are down, or the diff would start
from your own divergent tip and show nothing. Peers can
serve their base, so a copy missing the common ancestor's
content fetches it on the next check. No usable base (a
pre-v0.0.74 conflict, reset identity): cards diff against
this copy's version and the panel says so. Attribution is
origin copy + named changes; the version tree does not
record which user saved.

**Export all versions (zip)** beside the cards downloads
every candidate dataset JSON + the ancestor dataset +
`conflict.json` metadata (origin, version id, timestamps,
parents, minidiff lines) + a README with the secrets
warning and `diff -u` recipes. Admin-only; contains
passwords/secrets like the data file. Resolution is
unchanged: Keep this version → merge version → propagates;
losers stay in History & backups.

## 4. Left-navbar tree spacing

Measured in Chromium: collapsed tree heads pitched ~10px
further apart than the webapp rows (`.25rem` section margins
+ the nav gap + 6.4px head padding vs 6px row padding).
Now tree sections carry no margin (the nav's 2px gap is the
only spacing, like `.side-apps`), heads pad `6px .55rem`
byte-identical to `.side-link`, and expanded children use
the same 2px flex gap as webapp rows. Tree pitch = webapp
pitch, head height = row height, both themes (v074 harness
measures it). Hover clusters, chevrons, drag, collapsed
rail and top-nav are untouched; the section break before
the webapps stays.

## Try first

1. Log in **sas**/`operator`: no navbar pencils, Widgets
   read-only, post to the Message Board, add a Kanban card.
   Log in **none**/`none`: read-only everywhere.
2. **editor**/`editor`: trees read-only now — Manage →
   Role access, tick power→Navbar if you want editor
   editing back. Domain users: tick a none box if they
   should post.
3. Copy `./data` from an older version, start v0.0.74,
   watch for `[migrate] schema v36 -> v37` in the log;
   History holds the pre-upgrade snapshot.
4. Sync conflict: shutdown 02, add a post on 01, shutdown
   01, poweron 02, add a post on 02, poweron 01, open
   `/sync` — both cards list their changes; Export all
   versions (zip); Keep this version; both converge.
5. Left navbar: Bookmarks/2/3 spacing now matches the
   Button Board rows below (your photo).

## Not verified here

- Real Docker/nginx/LAN sync peers, short hostnames,
  Firefox by eye, layouts at your width/zoom.
- Real Windows/AD domain login (domain users land in none
  by the same code path as v0.0.73, untested on a domain).
- More than 3 syncing copies; kill-mid-sync-apply;
  conflict where the ancestor content exists on no copy
  (pairwise fallback is unit-tested, not live-tested).
- Your live data directory itself — copies of v33/v35/v36
  data dirs and synthetic v1..v37 datasets were migrated
  here; your copy is the verdict.
