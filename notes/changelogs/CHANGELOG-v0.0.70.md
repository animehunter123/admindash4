# admindash4 v0.0.70 — DEFAULT_SITE_BOARD exclusive, Manage section below the subnav

Schema **stays v35**, no migration. This round is rendering
plus environment configuration: nothing about the default
board is stored in the dataset (that is what lets synced
copies disagree about it), and the home-panel rule reads
the live tree registry. **JSON is still the default
storage**; sync and SQLite mode are untouched.

Cargo: **360 passed** (same count as v0.0.69 — the existing
resolution test gained `home_board_id` assertions), 0
warnings. Frontend: build + `tsc --noEmit` clean. New
harness `frontend/tests/v070-items.test.mjs` (37 checks, all
pass) in real Chromium against three real server processes
(OR copy, SW copy, unset copy; A↔B syncing) — see the
delivery note for the full battery counts. Home page
746,221 bytes anonymous / 811,313 logged in, measured the
same way as v0.0.69 (`DEFAULT_SITE_BOARD=Bookmarks` smoke;
growth is the new i18n copy + the app.ts exclusive apply).

## Reading order — smallest change first

1. **The candidate** (`model.rs` — the rewritten model
   comment + `DefaultSiteBoard::home_board_id`) — one
   function decides which single board the home panel may
   show: the named tree, else Bookmarks.
2. **Home panel filter** (`apps/buttonboard/mod.rs`
   `prepare_bb`) — filtering in the shared prep keeps the
   other boards' tiles *and* folder-modal JSON off the
   home page; `home_no_board` drives the muted note.
3. **Left navbar** (`layout.rs` — `dsb_nav_exclusive` +
   `starts_open`, My Bookmarks closed under exclusivity).
4. **Stored sidebar state** (`frontend/src/app.ts`
   `initSidebarMemory`) — apply exclusive once per
   effective board, `v070:<id>` model marker.
5. **Manage section** (`admin.rs` — moved below
   `nav.manage-nav`, panel-head + `p.muted` formatting,
   exclusive effective-state lines; i18n `admin.dsb_*`).
6. **Wording everywhere else** (`config.rs`, `main.rs`
   boot log, `docker-compose.yml`, `dev.sh`,
   `notes/SYNC.md`, `notes/RUNBOOK.md`, README/TODO).

## 1. Exclusive, not additive

Lock on v0.0.69: perfect, but small change — with
`DEFAULT_SITE_BOARD=OR`, OR should be open and Bookmarks,
Administrative, My Bookmarks all closed; the home-page
ButtonBoard should show ONLY the OR board; unset should
show ONLY Bookmarks at home. That is exactly the model now:

- **Set and matching (e.g. OR):** left navbar starts with
  only OR open — every other site tree and My Bookmarks
  (default list and cloned lists) start closed. The
  home-page ButtonBoard panel shows only the OR board:
  no other section, and the other boards' data is not in
  the page's folder-modal JSON either.
- **Unset / empty / unmatched:** left navbar keeps the
  Manage per-tree "Expanded by default" settings exactly
  as before (unchanged), and the home panel shows only
  the Bookmarks board (changed — it used to show every
  board). My Bookmarks boards therefore no longer appear
  on the home panel; they remain on `/buttonboard`.
- **`/buttonboard` page:** unchanged, shows every board
  the viewer may see. The restriction is the main-page
  panel only. Top-navbar mode has no expanded state, so
  only the home-panel rule applies there; collapsed-rail
  flyouts are unchanged. The side ButtonBoard toggle
  still always reveals the panel — with the single board.

### Visibility and access still win — decided, documented

v0.0.69 chose "visibility + access win over the override"
and Lock approved it, so it is preserved. The single
candidate board is selected first, then the existing
filtering applies:

- Candidate hidden from the **navbar**, or logged-in-only
  while the viewer is anonymous: the left navbar falls
  back to the Manage expanded settings. It does not close
  everything around a tree this viewer cannot see.
- Candidate hidden from the **ButtonBoard**, or
  logged-in-only while anonymous: the home panel shows
  **no board at all** — heading, a short muted note ("No
  board to show here…"), and the empty sections wrapper
  the live refresh swaps. Never a substitute board. The
  same applies to Bookmarks itself when the variable is
  unset and Bookmarks is unticked from the ButtonBoard.
- Manage warns in both hidden cases and names the box to
  tick; the logged-in-only note explains the anonymous
  fallback. Administrative/admin-only data still never
  reaches an anonymous page.

Matching is unchanged: trimmed + case-insensitive, live
registry (rename/delete falls back, create/rename-to
applies, no restart), My Bookmarks cannot be named,
changing the variable itself needs a restart. The variable
is still never in the dataset, history or backups — proven
again in the harness after an A→B sync, with each copy
keeping its own exclusive default.

### Stored sidebar state

The server renders only the named tree open, but a browser
with stored sidebar state (`eu_sidebar_open`) would restore
its old mix over that. app.ts now applies the exclusive
start state **once** per effective board: close every tree
section, open only the named tree, persist that set. The
seen-marker value is now `v070:<id>`, so a browser holding
v0.0.69's bare `<id>` (additive mix) re-applies once under
the exclusive model. After that one apply, manual
opening/closing sticks across reloads — the override never
fights the user on every load. Changing the variable to a
different tree applies that tree's exclusive state once.
Unset/unmatched/hidden: no marker in the page, nothing
runs, stored/Manage behaviour unchanged.

## 2. Manage section below the floating subnav

The "Default site board (DEFAULT_SITE_BOARD)" block sat
above Manage's floating subnav in v0.0.69. It now sits
**below** it, formatted as a normal Manage section block —
`panel-head` heading + `p.muted` paragraphs, the same shape
and measured colour/size as the "Two tree lists feed the
navbar and the search…" intro text (the old `.banner`
padding/strong-inline format is gone). Content updated for
the exclusive model: effective tree and source (environment
vs fallback), "Left navbar starts with only “OR” open…",
"Home-page ButtonBoard shows only: OR" (or Bookmarks, or
(none) when the candidate is hidden), unmatched warning,
hidden/logged-in-only notes, and the read-only
deployment-config note. Admin-only, as before. Measured in
Chromium in both navbar modes: section top is below the
subnav bottom.

## Harness expectations updated (not weakened)

- `v069-items`: additive expectations rewritten to exact
  exclusive ones (only-board arrays, Bookmarks closed,
  hidden candidate = no board + navbar fallback) — still
  38/38.
- `buttonboard-fullscreen-default`, `buttonboard-modal`,
  `v045-features-browser`: home-panel all-boards assertions
  moved to the `/buttonboard` page, home asserted
  only-Bookmarks.
- `v018-features`: source regex updated for `starts_open`.

## Try first

1. Set `DEFAULT_SITE_BOARD=OR` (compose or
   `DEFAULT_SITE_BOARD=OR ./dev.sh`), restart: only OR open
   in the left navbar, only the OR board on the main page,
   `/buttonboard` still shows every board. Open Bookmarks
   by hand and reload — it stays open.
2. Unset the variable and restart: Manage navbar defaults,
   only the Bookmarks board on the main page.
3. Open Manage: the Default site board section sits below
   the floating subnav and reads like the other section
   text. Try a wrong name and read the warning.

## Not verified in the sandbox

Real Docker Compose hosts (the compose variable was
verified as a process environment + the commented YAML, not
by `docker compose up` — no Docker in the sandbox); Firefox
by eye (Chromium measured); the Manage section at Lock's
exact width/zoom; more than two syncing copies with
different defaults (two proven). The My Bookmarks per-user
vs admin-only decision is still open and still not
implemented either way; the database migration path is
still unchosen and no migration work was done.
