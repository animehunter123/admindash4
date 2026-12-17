# admindash4 v0.0.69 — Sync floating subnav, DEFAULT_SITE_BOARD per-site default tree

Schema **stays v35**, no migration. Item 2 is environment
configuration, so by design nothing about it is stored in
the dataset — that is what lets synced copies disagree
about their default tree. **JSON is still the default
storage**; sync and SQLite mode are untouched.

Cargo: **360 passed** (358 baseline + 1 new resolution test, counted in both lib and bin suites),
0 warnings. Frontend: build + `tsc --noEmit` clean. New
harness `frontend/tests/v069-items.test.mjs` (38 checks,
all pass) in real Chromium against three real server
processes (OR copy, SW copy, unset copy; A↔B syncing)
covers both items — see the delivery note for the full
battery counts. Home page 743,007 bytes anonymous /
808,099 logged in (growth is the new i18n banner text +
the app.ts seen-marker).

## Reading order — smallest change first

1. **Sync subnav stylesheet** (`sync.rs` — one `pages.css`
   link; the regrouped markup in the same function) — the
   root cause and the fix are both here.
2. **Subnav placement + spacing** (`frontend/src/pages/sync.ts`
   `placeSubnav`, `panels.css` `.sync-subnav` rules) — the
   CopyPasta pattern, copied.
3. **The env var** (`config.rs` `default_site_board`,
   `docker-compose.yml`, `dev.sh`) — read once at startup,
   trimmed, exactly like `AD4_MAIN_HOST`.
4. **The resolution** (`model::resolve_default_site_board`,
   `AppState::default_site_board` in `main.rs`, the boot log
   line) — one matching place for every surface.
5. **The two surfaces** (`layout.rs` sidebar `open` + marker,
   `frontend/src/app.ts` seen-marker, `apps/buttonboard`
   `prepare_bb`/`bb_sections` section order) — expanded in
   the left navbar, first on the home ButtonBoard.
6. **Manage banner** (`admin.rs` top of `tree_page`, i18n
   `admin.dsb_*`) — set/unset/unmatched, effective lists,
   source, warnings.

## 1. Sync controls in a floating subnav

The controls were already *marked up* as a subnav
(`div.cp-subnav.sync-subnav`, since v0.0.66) — but the bar
was never actually floating. The `.cp-subnav` rules
(sticky, surface, shadow, flex groups) live in
`frontend/src/styles/pages.css`, and each page that uses
them links that stylesheet itself: CopyPasta and
RemoteShell do, `/sync` never did. Measured in Chromium on
the v0.0.68 build at 1440px: `position: static`, the bar
147px tall, title/badge/message/toggle/icon wrapped onto
several lines tight against each other — exactly the
"too close to the badge, same line" Lock reported.

The fix reuses the CopyPasta component as-is:

- `/sync` now links `/static/pages.css` (the same link
  CopyPasta/RemoteShell emit, beside the existing
  `sync.js` script tag).
- `sync.ts` runs the same `placeSubnav` as `copypasta.ts`:
  measure the sticky top bar and pin the subnav 8px below
  it in top-nav mode, pin to 8px in left-nav mode, re-run
  on resize and on a live nav-mode switch (body-class
  observer).
- Inside the bar: **title + status badge** on the left;
  **Sync on/off, the sync-now icon, Check peers now and
  Manage** as their own group on the right with real gaps;
  the badge's explanation sentence on its own full-width
  row below. Nothing sits tight against the badge.
- Every control is the same control: the checkbox flips
  the one `enabled` flag in `data/sync/config.json`, the
  icon and "Check peers now" post to the same
  `/admin/sync/now`, badge states/colours unchanged.
- Measured after: sticky in both nav modes (pins at 8px
  left mode; top-bar height + 8px top mode, verified after
  scrolling), 70px tall at 1440px (two rows), badge→toggle
  gap ~569px, no horizontal overflow at 1440/800/390, both
  themes follow the surface colour. One pre-existing phone
  bug fell out of the width check: the peers table pushed
  the page sideways at 390px (412px wide) — it now scrolls
  inside its own box under 640px.

## 2. DEFAULT_SITE_BOARD — a different default tree per site

Yes, it makes sense, and the model is exactly the one Lock
described: `DEFAULT_SITE_BOARD` is a **per-deployment**
environment variable. It lives in `docker-compose.yml`
(app service `environment:`, commented example included)
or the dev.sh environment (`DEFAULT_SITE_BOARD=OR
./dev.sh`, commented at the launch line) — **not** in the
dataset, and it is **not synced**. Site #1 sets `OR`,
Site #2 sets `SW`; both copies sync the same data, each
defaults to its own tree.

One clarification the code forced: there is no single
Manage "default tree" setting to override. Manage has
per-tree switches (Manage → Trees: *Expanded by default*,
*Show in navbar*, *Show in buttonboard*). So the override
is narrow and additive:

1. **Left navbar:** the named tree starts expanded (in
   addition to whatever Manage already expands — nothing
   else collapses).
2. **Home page:** the named tree's ButtonBoard section
   comes **first** (every other section keeps its order).

Unset, empty, or naming no existing tree = behaviour is
exactly today's Manage settings. With the variable unset
the rendered sidebar/ButtonBoard are unchanged (no marker
attribute, same section order).

### Every default-tree usage site, checked

- **Left-navbar expanded state** (`layout.rs` sidebar,
  `expand_by_default`) — override applies (above). The
  browser's stored sidebar state (`eu_sidebar_open` in
  app.ts) normally wins over the server default, so the
  server marks the env tree (`data-default-site-board`)
  and app.ts opens it **once** per browser
  (`ad4_default_site_board_seen`); after that, collapsing
  it sticks like any other tree. Changing the variable to
  a different tree opens that one once.
- **Home ButtonBoard panel** (`apps/buttonboard`
  `home_buttonboard_panel`/`prepare_bb`/`bb_sections`) —
  override applies: section first, in DOM order (the live
  refresh swaps the same server-rendered order).
- **`/buttonboard` page** — deliberately unchanged: Lock
  asked for the main page, and the full page keeps registry
  order on every copy.
- **Top navbar** — trees are dropdowns there; there is no
  expanded state to override. The named tree appears as
  usual (its Show-in-navbar switch governs).
- **Collapsed rail / mobile** — same sidebar sections;
  the marker/open state ride along, flyouts unchanged.
- **Search** — no default tree exists: the index covers
  every tree the viewer may see (hidden trees included,
  per the Manage intro), so nothing to override.
- **Manage tree editor preselection** — opens on Bookmarks
  when no `?tree=` is given. That is an *editor* default,
  not a site-board default, so it is deliberately not
  changed (an admin editing on Site #1 still lands where
  they always land; the banner at the top tells them the
  site default).
- **Anonymous vs logged-in** — access rules still win:
  Administrative and admin-only clones stay logged-in-only
  even when named; a public named tree (OR) shows first +
  expanded for anonymous visitors too.
- **My Bookmarks** — per-user lists are not matched (a
  site-wide default cannot name a per-user list). An env
  value of `My Bookmarks` only matches a site tree
  literally called that; otherwise it falls back with the
  warning. The open My Bookmarks per-user vs admin-only
  decision is untouched.

### Edge cases, decided

- **Matching:** trimmed + case-insensitive (`or`, ` Or `
  match the OR tree) — safe because tree names are already
  unique case-insensitively. Exact-case wins first if a
  hand-edited file somehow holds two.
- **Renamed/deleted tree:** resolution reads the live
  registry on every page load, so the override stops
  matching cleanly (Manage fallback + warning), and
  creating/renaming a tree to the named value starts
  applying it — no restart either way. Changing the
  variable itself needs a restart (read once at startup).
- **Hidden tree:** the visibility switches win. A named
  tree with Show-in-navbar/ButtonBoard unticked stays
  hidden there — the override changes the *default*, it
  does not resurrect a deliberately hidden tree. Manage
  warns and names the box to tick. (This also means: tick
  OR and SW shown on both copies, and each site's variable
  picks which one is expanded/first.)
- **Startup log:** one `[boot]` line says which source won
  — matched tree, unmatched-name warning, or not set — so
  `docker logs` answers it without opening Manage.
- **Sync/backup/history:** the variable is never written
  anywhere. Proven in the harness: after an A→B sync, the
  string `DEFAULT_SITE_BOARD` is absent from both datasets
  and from B's history snapshots, and each copy kept its
  own default.

### Manage shows it at the top

Admin-only, read-only banner above the Manage nav:
whether the override is set and which tree it matched
(or the unmatched-name warning), the effective
"Left navbar starts expanded: …" list, the effective
"Home-page ButtonBoard section order: …", hidden-tree /
logged-in-only notes when they apply, and where to change
it (compose/dev.sh + restart; never synced). Editors do
not see deployment configuration.

Worked example + full rules: `notes/SYNC.md`
("A different default board per site").

## Try first

1. Open `/sync`, scroll down: the badge/controls bar
   floats and pins like CopyPasta's, in left-nav and
   top-nav mode. Tick Sync on/off and click the round
   sync icon — same behaviour as v0.0.68.
2. Two copies (or two dev.sh folders): make trees named
   `OR` and `SW` (ticked Show in navbar + Show in
   buttonboard), set `DEFAULT_SITE_BOARD=OR` on copy 1
   and `DEFAULT_SITE_BOARD=SW` on copy 2, restart both.
   Each home page expands its own tree and puts it first
   on the ButtonBoard; edit a bookmark on one and watch
   it sync to the other without changing either default.
3. Open Manage on both: the top banner names each copy's
   override and effective defaults. Then try
   `DEFAULT_SITE_BOARD=NOPE` on a scratch copy: Manage
   warns, the page works, Manage settings apply.

## Not verified in the sandbox

Real Docker Compose hosts (the compose variable was
verified as a process environment + the commented YAML,
not by `docker compose up` — no Docker in the sandbox);
Firefox by eye (Chromium measured); the subnav at Lock's
exact width/zoom; more than two syncing copies with
different defaults (two proven). The My Bookmarks
per-user vs admin-only decision is still open and still
not implemented either way; the database migration path
is still unchosen and no migration work was done.
