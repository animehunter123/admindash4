# admindash4 — v0.0.36

The new admindash4 upgrade to admindash3, importing capabilities
from eudashboard2 / CopyPasta / RemoteShell — an all-in-one
homelab dashboard. Rust/Axum + Maud + htmx backend, TypeScript
frontend. Fully offline in the lab, super fast on 3G/4G: the first
paint is server-rendered with the CSS and search JS inlined, no
WASM, no heavy dependencies.

- **Home** is the Message Board and the Widgets panel by default
  (Links is one Manage tick away — "Shown on Homepage").
- **Two tree lists live in the nav** (v0.0.14): **Bookmarks** —
  the public tree (data key `tree`; it was called "System" before
  v0.0.14) — and **Administrative** — the imported admindash3
  groups as a tree (data key `admin_tree`; it was called "Admin"
  before), logged-in only and red-tinted. They replaced the
  ButtonBoard home section and app: its data became the
  Administrative tree in v0.0.14. The ButtonBoard did **not**
  disappear entirely — v0.0.20 re-added it as a **page**
  (`/buttonboard`) that visualises the two trees as buttons, and
  v0.0.23 made it hidden from the navbar until login by default.
  Your own per-user bookmarks ride along as "My Bookmarks"
  (a tree in Manage since v0.0.27, shown in both nav modes).
- **The nav defaults to the left sidebar** (v0.0.13; the two
  trees, enabled apps with icons, Login) — the toggle button (or
  Manage → Site settings) moves the whole nav to a top bar
  instead, and in top mode there is no sidebar at all. The
  position can also differ per login state
  (`site.navbar_position_user`). Every icon button has a
  mouse-over hint. Theme and shortcuts live on Manage now
  (shortcuts are editable by admins). Search lives on the home
  page — an always-open box at the top of the page in left mode,
  an expandable magnifier in the top bar in top mode — and it is
  autofocused on load in both. WHICH list the search searches is
  a Manage setting per login state
  (`site.search_scope_anon`, `site.search_scope_user`):
  **both default to Bookmarks** (the logged-in default was
  Administrative until v0.0.20 changed it to Bookmarks). A
  logged-in user can flip scope from the search box itself; a
  Manage setting (`site.search_scope_toggle`, off by default)
  hides that toggle. When the scope is Administrative the
  logged-in search box turns red to say so.
- **CopyPasta** (`/copypasta`, or `http://cp/`) and **RemoteShell**
  (`/remoteshell`, or `http://remoteshell/`) are enableable pages,
  managed from **Manage** (`/admin/tree`, or `/manage`). Message
  Board, Widgets, Links, Kanban and Button Board are real pages
  too (`/board`, `/widgets`, `/links`, `/kanban`,
  `/buttonboard`). **DNS/DHCP Cleaner** (`/dns-dhcp-cleaner`,
  logged-in only) is the full web version of the PowerShell
  cleanup script: 11 steps, read-only except step 3 (stub DHCP
  reservations — dry-run + typed-scope confirm + backup checkbox
  first). It now opens with Step 0 · Connect (domain, admin test
  account, servers, subnet — all marked required), then Fetch DNS
  / Fetch DHCP, and only then do the steps unlock. See
  `notes/DNS-DHCP-CLEANER.md`.
- **Active Directory / DNS tools are hidden by default, even for
  admins** (v0.0.29): `/admin/ad` and `/dns-dhcp-cleaner` do not
  exist until the "Active Directory / DNS tools" switch in Manage
  → Site settings is turned on (or `ad.ad_tools_enabled: true`
  in `admindash4.json`). Upgrades keep access only if the cleaner
  was already fully enabled (schema step v17→v18).
- **A hidden app no longer 404s** (v0.0.29): visiting e.g.
  `/remoteshell` while logged out redirects to home with a toast
  ("You tried to access RemoteShell, but it requires a login")
  and opens the login modal; a logged-in viewer gets a toast
  naming the blocker instead ("…is disabled — enable it in
  Manage") and no modal.
- **Tests are three layers now** (v0.0.29): cargo tests, the node
  harnesses in `frontend/tests/`, and a Playwright suite in
  `frontend/tests-playwright/` (admin / editor / public projects,
  self-contained server, `npm run test:playwright`). Japanese Mac
  keyboards work too: **¥ behaves exactly like backslash**
  everywhere backslash does (login shortcut, first character in
  the search box, help text shows `\` / `¥`).
- **Manage → Reset** (v0.0.29): two admin-only resets, each
  behind a confirm modal and each taking a backup first — "Reset
  to #example seeded defaults" and "Empty trees" (Bookmarks,
  Administrative, My Bookmarks, nothing else).
- **Real backend logging** (v0.0.30): `tracing` everywhere,
  `RUST_LOG=debug` by default in `./dev.sh` and in
  `docker-compose.yml` (overridable) — every request, every
  WinRM call, every cleaner step, every migration step, every
  backup/restore, every login. `./dev.sh` runs the server as
  `cargo run --bin admindash4` and no longer wipes the build
  cache on every start (`./dev.sh --clean` when you really want
  one).
- **Undo everywhere** (v0.0.30): deleting anything — a kanban
  card or column, a board post, a widget, a CopyPasta card (or
  all of them), a tree node, a shortcut, a RemoteShell host, a
  user, a backup — shows an **Undo** toast for 20 s. Undo puts
  the item back whole, same id, same place, same data. The
  mechanism is a server-side trash (`data/trash.json`,
  one-time tokens, `POST /api/undo/{token}`); Manage reset is
  the one exception — its undo path is the full backup it takes
  first.
- **True clone** (v0.0.30): a clone copies *everything* — every
  field, every flag (pinned, protected, colour, tags, comments,
  secrets, icon, widget code) — regenerating only the id and
  the timestamp, disambiguating a colliding name with
  " (copy)". The board post clone and the CopyPasta duplicate
  used to reset pinned/protected to false; they don't any more.
- **Kanban, grown up** (v0.0.30): drag any card from anywhere
  on the card (not just the grip); **Contents** replaces
  Description — rich text (bold, colour, …) in the board's own
  Tiptap editor, no new dependency; every card and every column
  can have a colour (palette + picker); columns have an edit
  pencil (rename, colour, clone — column-only, never its cards);
  Ctrl+Enter saves + closes; every change is in history and a
  deleted card restores from Manage history.
- **Widgets from a template** (v0.0.30): next to "+New widget"
  there is "+New widget from template" — pick one of the three
  shipped templates (Server time, Alert demo, Async demo) and
  the New-widget form opens pre-filled from the same seed
  constants the shipped widgets come from, so a template cannot
  drift.
- **CopyPasta** (v0.0.30, flash fixed v0.0.31, green glow v0.0.32, 1s v0.0.33): "open note content in a new tab"
  now opens the note's *content* as a URL (`google.com` → a new
  tab at `https://google.com/`; non-URL content gets a toast
  and no tab); pressing `c` glows the card that was actually
  copied GREEN for **1 second** (was 5s in v0.0.32 — Lock asked
  for 1s) — a green outer ring + halo + gentle green tint,
  alongside the toast. v0.0.31 made the old accent tint clearly
  visible (32% mix, linear fade, outline ring), but Lock still
  saw toast-only: two causes — the glow was still a blue tint
  that read as "selected" and faded by ~2 s, and under
  `prefers-reduced-motion` the code added no class at all. The
  green glow now shows even with reduced motion on (it fades
  opacity only, nothing moves); deleting a **protected** card,
  post or widget asks twice — the normal confirm, then "Are you
  really sure? It was marked as protected."
- **RemoteShell** (v0.0.30, Run confirm v0.0.31): Ctrl+Enter asks first ("Are you
  sure you want to run "…" on …?") and validates first when
  fields are missing — and since v0.0.31 the blue ▶ Run button,
  the subnav ▶ Run, plain Enter and saved-command ▶ Run rows
  all ask the SAME confirm (one shared `confirmAndRun` path);
  the Script block is typeable only when
  "Run as a script" is checked (Tab walks host → command →
  ▶ Run otherwise).
- **Cleaner, fixed where it hurt** (v0.0.30, Fetch DHCP fixed v0.0.31): the apps row
  ships **all off** and the Manage checkboxes do what they say
  now (the row used to claim "on" while the master flag hid the
  link, and the Homepage box flipped a flag no panel read);
  **Test connection uses the credentials on the page** — the
  draft values, no save needed — and a missing field is named
  on the page ("Username is empty — enter it in Step 0 ·
  Connect"); errors stay in a dismissable banner instead of a
  vanishing toast; the "subnet to ping" default is
  `192.168.0.0/24`; step 3 takes a real snapshot (fresh DNS +
  DHCP export + system backup) before creating anything, and
  the browser downloads a backup **before and after** the
  change. v0.0.31: **Fetch DHCP no longer fails on leases with
  no hostname** — null fields in real Windows data (null
  HostName, MAC, AddressState, reservation name/description,
  DNS name, PTR target) parse as empty instead of failing the
  whole fetch, on both the Rust and the PowerShell side; a
  fetch that does fail now says which fetch, which record and
  which field, in plain words, with no raw serde text. And the
  backend log is quiet now: `RUST_LOG=debug` means
  "admindash4 debug, third-party crates at WARN", so the
  winrm-rs SOAP chatter is gone unless you ask for it with
  `RUST_LOG=admindash4=debug,winrm_rs=debug`.
  v0.0.32: **Fetch DNS now enumerates every forward zone** on
  the server (it used to query only the two configured zones,
  so a zone whose name did not match them returned 0 A records
  while PTR found every reverse zone); the status line shows
  per-zone counts, and a configured zone that does not exist is
  named in plain words instead of silently returning 0. The
  baseline now stores the fetched records themselves (schema
  v20), which is what makes per-zone counts survive a reload
  and what the new **Excel backup** exports: a "Download Excel
  backup (.xlsx)" button on the cleaner page (DNS A / PTR /
  DHCP reservations / leases / Summary sheets), and the step-3
  confirm stays blocked until that download has happened, so
  you always have the records in hand before the first write.
  Running steps show a **spinner on the step row** — run-all
  spins every runnable step, a single run spins only that step,
  and every exit path clears it, so a spinner can never stick.
  v0.0.33: the spinner is now a **CSS ring** (the old ⟳ glyph
  was nearly rotationally symmetric, so its rotation barely
  read) plus a **determinate run-all progress bar** ("Batch
  step N of 9 running — … · N%", ending "Run-all done — 9 of
  9"); under reduced motion the ring pulses instead of
  rotating and the bar + text carry the progress. **Step 1
  ping is parallel now (v0.0.34)** — v0.0.33 chunked it 50 at
  a time but still pinged sequentially inside the batch, so a
  batch with dead hosts hit the 15 s WinRM kill (50 × (2 + ~3)
  ≈ 250 s worst case). Now a PowerShell 5.1 runspace pool
  pings up to `ping_concurrency` (default 20) at once, one
  probe per distinct IP, batches of 25, and the WinRM budget
  is **computed** from the settings (25 s at the defaults) so
  the arithmetic can never outgrow it; a killed batch saves
  its finished work and the next run pings only the remainder.
  Every other cleaner timeout was audited too (fetch 60 s,
  /24 scan 30 s, failover 60 s; RemoteShell's 15 s cap
  untouched). **Two Excel buttons (v0.0.34): Phase 1** ("Before
  starting — Download Excel backup") **and Phase 2** ("After
  running — Download DNS/DHCP Recommendations"), in the page
  AND in the floating "On this page:" navbar. Phase 2 is
  disabled until a step has run and says which steps it covers
  ("Covers steps 1, 2, 4"); re-running a step re-arms its
  pulse. **The suggestions workbook (v0.0.34)** is a coloured
  working list: 13-column Summary + one sheet per step with
  findings, every row with hostname, IP, MAC, record type,
  zone/scope, current value, what is wrong, the exact value to
  create/fix, and Reviewed — Ctrl-F-able in Excel and in the
  Windows DNS/DHCP GUI — with action cells coloured red =
  delete, green = create, blue = fix, amber = review
  manually. **The Excel backup button pulses amber** ("★ Save
  this first") once tests pass, settings are saved and a
  baseline exists, and stops once downloaded. And after the
  steps run there is a **second spreadsheet — "Download
  Suggestions (.xlsx)"** — Summary first, then one sheet per
  step with findings, each row with a reason, a suggested
  action (delete / fix / create stub / review manually) and a
  real Reviewed column, so it is the admin's working list.
- **Favicon** (v0.0.33, reworked v0.0.34): the tab icon is a
  plain PNG at a NEW URL, `/static/favicon.png` — v0.0.33
  fixed the wrong default (the Lucide "home" SVG) by moving
  to the real indigo ICO, but Brave still showed nothing
  while Firefox was fine. A decisive experiment in real Brave
  exonerated the ICO file itself (fresh and upgraded profiles
  both store it correctly), so the cause is a stale favicon
  mapping in a long-lived Brave profile — and the fix
  sidesteps it: a new URL forces every browser to fetch a
  fresh icon, and PNG is decoded identically everywhere. The
  ICO was also regenerated BMP-encoded (no PNG-compressed
  entries) and stays served at `/favicon.ico`. A schema step
  (v21→v22) rewrites the old default out of existing installs;
  custom uploads and deliberately picked icons are never
  touched. No cache clearing needed — just open the dashboard
  in Brave.
- **Autofocus everywhere** (v0.0.33, one deliberate override
  v0.0.34): every "New …" modal focuses its first field
  (Title / Label / Name / Username) when it opens — one
  shared rule, not per-modal patches — and the board composer
  focuses Title when Author is already filled, Author when it
  is blank. **CopyPasta new note** is the exception that proves
  the rule: it focuses the Contents field (`#cp-new-content`)
  so you type the note and Ctrl+Enter. **Kanban `n`** opens a
  new card in the first column (or creates a "To do" column
  first when there are none); **Widgets `n`** opens New Widget
  the same way; typing `n` in an editor just types `n`.
  **Search** (v0.0.34): Kanban, Widgets and CopyPasta each
  have their own filter (Kanban matches title + contents +
  tags, Enter jumps to the first match and opens it); `/`
  still opens the global search everywhere. **Tag
  autocomplete** (v0.0.34): one shared helper
  (`window.Ad4TagAutocomplete`) on every tag field —
  RemoteShell filter/host/group/command tags, Kanban card
  tags, Manage node tags, My Bookmarks tags, ButtonBoard tag
  editor — list on click, narrows as you type, Enter picks.
  **RemoteShell spacing** (v0.0.33): Maud emits no
  whitespace between sibling elements, so the Commands &
  scripts rows read "lsssh-key · command" — a literal space
  node now separates name and method, on command, host and
  group rows alike. **Links** (v0.0.34): the "Links are not
  shown in the navbar…" sentence was rendered twice (pages.rs
  AND links/mod.rs) — now once, after the heading. **My
  Bookmarks** (v0.0.34): the seed ships empty (the admindash3
  and cp/ defaults are gone); existing installs keep their
  own bookmarks. **Admin tree** (v0.0.34): the Administrative
  tree starts CLOSED on login (server no longer renders
  `open`, and app.ts only opens it on your click, remembered
  in localStorage); the Bookmarks tree still starts open.
- **ButtonBoard + home, live** (v0.0.30): the item editor now
  reads Title, URL, Comments, Secret, Icon picker, Launch
  widget; launching a widget updates "Recent widget activity"
  on home immediately (no F5), and the whole home page was
  swept for the same staleness (Links edits, clones, deletes —
  all live now).
- **Migrator guarantee** (v0.0.30): `admindash4-migrate`
  understands every schema from v11 to current, reuses the
  server's own steps, and never silently drops unknown fields —
  a file with unknown keys round-trips intact (tested).
- **Kanban modal, fixed** (v0.0.31): the New-card modal no
  longer shows two "Choose File" rows above the Contents
  toolbar — those were the Tiptap editor's own hidden Img /
  Attach pickers, revealed by a descendant CSS selector
  (`.kanban-form label input { display: block }`) beating the
  `[hidden]` attribute. The rule is now direct-child only, and
  `.tt-bar input[hidden]` is reinforced, so every editor
  instance is protected.
- **Schema v22.** The seed file ships at schema v11 and the
  server migrates it to v22 on first boot (21 steps in
  `backend/src/schema.rs`, `AD4_STEPS`). Do not trust any doc
  that says v7 — that was v0.0.6-era. v16→v17 adds the
  `dns_dhcp` section (the DNS/DHCP Cleaner config + run
  history) and turns the AD page's `cleaner_enabled` switch on.
  v21→v22 rewrites a stored `site.favicon_url` of exactly
  `/static/favicon.ico` (the v0.0.33 default) or empty to
  `/static/favicon.png`; any other value is never touched.
  v20→v21 rewrites a stored `site.favicon_url` of exactly
  `/static/icons/home.svg` (the old default) to
  `/static/favicon.ico`; any other value is never touched.
  v19→v20 stores the fetched cleaner records in the baseline
  (per-zone counts + the Excel export read from them).
  v17→v18 sets the AD/DNS master flag (`ad.ad_tools_enabled`)
  from the cleaner's enabled state. v18→v19 renames kanban
  card `desc` → `contents` and adds `color: ""` to every card
  and column. The same steps are available as a standalone
  binary, `admindash4-migrate`
  (`backend/src/bin/admindash4-migrate.rs`, see
  `notes/RUNBOOK.md` "Upgrades"), which migrates a data file
  by hand and always leaves a `.bak-<timestamp>` backup next
  to it — and since v0.0.30 it guarantees unknown fields
  survive the migration (see `notes/RUNBOOK.md`).
- **All data lives in one file**: `data/admindash4.json` — one file
  to `vi`, one file to back up, one file to restore. The code is
  written so SQLite/sqlx can replace it later (see
  `backend/src/store.rs`). Importing is documented in
  `notes/importing/` (real admindash3 + eudashboard2 examples).
  One exception to the one-file rule, new in v0.0.30:
  `data/trash.json` holds short-lived undo entries (20 s toast,
  5 min server TTL) — ephemeral, not user data.

## Seed data (verified against `backend/seed/admindash4.json`)

| Thing | Seed count |
| --- | --- |
| Bookmarks tree (`tree`) | 23 nodes |
| Administrative tree (`admin_tree`) | 23 nodes |
| Admin Bookmarks (per-user list) | 2 (`Admindash3`, `cp/`) |
| Login users | 3 — `admin`/`admin` (admin), `editor`/`editor` (editor), `sas`/`operator` (user) |
| Domain users | 1 — `bob` (Bob). Note: `bob` the *domain* user is not a login user; the old login user `bob` was renamed to `sas` in v0.0.16 |
| Message-board posts | 1 (`Welcome!`) |
| Widgets | 3 (`clock001`, `alert001`, `async001`) |
| Apps in the registry | 8 (copypasta, remoteshell, board, widgets, kanban, links, buttonboard, dns-dhcp-cleaner) |
| Tags | 6 (`#dioxus`, `#docs`, `#rust`, `#tests`, `#ubuntu`, `#example`) |
| Kanban | 3 columns (To do / Doing / Done), 4 cards |
| CopyPasta items | 0 |
| RemoteShell | 2 groups (Example Linux: 6 commands, Example Windows: 2 commands), 0 jobs, no SSH key configured |

Board mutations (new post, edit, pin, delete, drag) need a login
since v0.0.16 (`require_login` in `backend/src/apps/board/mod.rs`);
reading the board does not. Widgets can be marked "Only show
when logged in" (`login_only`); a hidden widget is invisible to
visitors everywhere (list, nav, search) and shows to an admin as
a Disabled card with an enable/disable toggle.

## Start here

```bash
./dev.sh        # http://localhost:9999 (no Docker, no nginx)
```

Docker: `./Dockerfile_BuildContainer_from_cwd.sh`, then
`docker compose up -d` (app on :8080, nginx on :80 for the
`cp` / `remoteshell` hostnames — see `nginx/nginx.conf`).

## Read the guides

Everything else lives in [`notes/`](notes/README.md): operator
guide, Rust + TypeScript onboarding for beginners, runbook,
changelog, agent memory, exercises, and the TODO list. Start
with `notes/README.md` — it has the reading order. Setting up
Windows domain auto-login (SSO) is its own guide:
[`notes/WINDOWS-ACTIVE-DIRECTORY.md`](notes/WINDOWS-ACTIVE-DIRECTORY.md).
Ideas for where the project goes next live in
[`notes/FUTURE-IDEAS.md`](notes/FUTURE-IDEAS.md). Adding a new
"webapp as a page" has a template:
[`notes/WEBAPP-AS-A-PAGE.md`](notes/WEBAPP-AS-A-PAGE.md).
Learning exercises (Rust → Axum → Maud/htmx, and TypeScript
from zero) live in [`notes/exercises/`](notes/exercises/README.md).

## Find it fast (grep map)

The codebase is organised so one grep lands you on the owner of a
feature. Start points:

| You want… | Grep / file |
| --- | --- |
| A page or endpoint | `grep -rn "\.route(" backend/src/` — every router in one list |
| All routes at a glance | `backend/src/main.rs` (`router()`), plus `backend/src/apps/mod.rs` (one folder per webapp), `backend/src/panels/mod.rs` (home-panel registry), `bookmarks.rs`, `admin.rs`, `uploads.rs`, `ad.rs`, `prefs.rs` |
| Message board (posts, paging, search filter, Excel export, file attachments) | `backend/src/apps/board/mod.rs` (`export_xlsx`, `post_matches`, `file_attachments`, `MAX_FILE_ATTACHMENTS`) |
| The two tree lists (Bookmarks / Administrative) | data keys `tree` / `admin_tree`; rendering in `backend/src/layout.rs` (`menu_item`, `topnav`), editor in `backend/src/admin.rs` (`TreeSel`) |
| Migrating a data file by hand (old `admindash4.json` → current schema) | `admindash4-migrate` — `backend/src/bin/admindash4-migrate.rs`, `[[bin]]` in `backend/Cargo.toml`; reuses `AD4_STEPS` in `backend/src/schema.rs`, never re-implements a step; runbook: `notes/RUNBOOK.md` ("Upgrades") |
| Reset to defaults (seeded defaults / empty trees) | Manage → Reset (`#manage-reset` in `backend/src/admin.rs`, routes `POST /admin/reset/seed` + `POST /admin/reset/empty-trees`); confirm modals in `frontend/src/app.ts` (`form[data-ask-reset-*]`); seed helper `model::seeded_value`; harness `frontend/tests/reset-defaults.test.mjs` |
| The ButtonBoard page (tree visualiser) | `backend/src/apps/buttonboard/mod.rs` (`buttonboard_page`), routes `/buttonboard`, `/buttonboard/autosort`, `/buttonboard/tags*` in `backend/src/main.rs` |
| Search scope (which list is searched) | `backend/src/model.rs` (`SearchScope`, `SiteConfig::search_scope`, `search_scope_anon`, `search_scope_user`, `search_scope_toggle`), index built in `backend/src/pages.rs` (`search_index`) |
| Search-index refresh endpoint (after an edit) | `GET /api/search-index` (`pages::search_index_json`); re-fetched by `frontend/src/search.ts` (`EURefreshSearchIndex`) |
| Navbar position per login state | `backend/src/model.rs` (`SiteConfig::navbar_top`, `navbar_position_user`), cards in `backend/src/admin.rs` |
| Editor paste/save race (the submit gate) | `frontend/src/editor.ts` (`installSubmitGate`, `pendingUploads`); test `frontend/tests/v015-editor.test.mjs` |
| Board login gate (v0.0.16) | `backend/src/apps/board/mod.rs` (`require_login`); the seed operator account is `sas`/`operator` (schema step `ad4_v9_to_v10` in `backend/src/schema.rs`) |
| Widget login-only visibility | `backend/src/apps/widgets/mod.rs` (`visible_to`, `hidden_ids`, `all_hidden`); enforced in the panel, `layout.rs` nav items and `pages.rs` (`search_index`, home panel filter) |
| Widgets + the workbench + example widgets | `backend/src/apps/widgets/mod.rs` (`fn launch`); the example-widget seed constants (`CLOCK001_`, `ALERT001_`, `ASYNC001_`) live in `backend/src/model.rs` |
| Widget-callable API | `grep -rn "/api/widget" backend/src/` |
| Who is logged in / SSO / roles | `backend/src/auth.rs` (`Viewer`, `clean_remote_user`), env in `backend/src/config.rs` |
| Active Directory settings page | `backend/src/ad.rs` (`/admin/ad`) — see also `notes/WINDOWS-ACTIVE-DIRECTORY.md` |
| DNS/DHCP Cleaner (page + API + pure logic) | `backend/src/apps/dnsdhcp/mod.rs` (`router()`, `dns_dhcp_cleaner_page`), `backend/src/apps/dnsdhcp/pure.rs`, `frontend/src/apps/dnsdhcp.ts` — guide in `notes/DNS-DHCP-CLEANER.md`. Test connection sends the draft credentials from the page (v0.0.30); step 3 takes a snapshot + before/after backups |
| Undo (server-side trash) | `backend/src/trash.rs` (`stash` → `restore`, `POST /api/undo/{token}`), `frontend/src/app.ts` (`Ad4Undo` toast) — every delete stashes whole, Undo restores whole for 20 s |
| True clone rule | every `clone`/`duplicate` handler copies the whole record, flags included (see `notes/CHANGELOG.md` §9); harness `frontend/tests/true-clone.test.mjs` |
| Kanban contents (rich text) + colour | `backend/src/apps/kanban/mod.rs` (`sanitize_html`, `scrub_span_styles`, `KANBAN_COLORS`), `frontend/src/apps/kanban.ts` (Tiptap via `window.EUEditor.mount`, colour field), `frontend/src/editor.ts` (kanban-gated TextStyle + Color extensions) |
| Backend logging | `tracing` + `tracing-subscriber` (`backend/src/main.rs` `init_logging`, `log_requests` middleware); level from `RUST_LOG` / `LOG_LEVEL` via `backend/src/config.rs` (`log_level`, default `debug`); tags `[boot] [http] [migrate] [store] [backup] [auth] [cleaner] [remoteshell]` |
| dev.sh | `./dev.sh` — `cargo run --bin admindash4`, `RUST_LOG=debug` by default, `--clean` / `AD4_CLEAN=1` for a clean build |
| Primary JSON data (everything in one file since v0.0.28) | `backend/src/store.rs`, `backend/src/model.rs`, `backend/src/schema.rs` — widget history and backup metadata are sections of `admindash4.json` now (`widget_history`, `backup_meta`); the old `widget_history.rs` / `data/widget-history.json` are gone (the file is left on disk untouched on upgrade, never read again) |
| Playwright suite (admin / editor / public) | `frontend/playwright.config.ts`, `frontend/tests-playwright/` (README, `fixtures.ts`, `global.setup.ts`, `start-server.mjs`, `specs/<role>/`); `npm run test:playwright`; reuses the puppeteer-cache Chrome (see the config + suite README) |
| ¥ key = backslash (JP Mac keyboards) | `frontend/src/app.ts` (`isBackslashKey`, `eventShortcutKey`, `normalizeShortcutKey`), `frontend/src/search.ts` (first-character), help text in `app.ts` `SHORTCUT_ACTION_LABELS` + `backend/src/model.rs` `SHORTCUT_ACTIONS`; harness `frontend/tests/yen-key.test.mjs`, spec `frontend/tests-playwright/yen-key.spec.ts` |
| Hidden-app redirect + toast (no more bare 404) | `backend/src/pages.rs` (`hidden_app_redirect`, `hidden_app_redirect_why`), `frontend/src/app.ts` (`handleDeniedRedirect`); harnesses `frontend/tests/hidden-redirect.test.mjs`, `frontend/tests/ad-tools-master.test.mjs` |
| AD/DNS master flag (hidden by default) | data key `ad.ad_tools_enabled` (default false); switch in Manage → Site settings (`backend/src/admin.rs` `SiteForm.ad_tools_enabled`); gates in `backend/src/ad.rs` + `backend/src/apps/dnsdhcp/mod.rs` (`page_gate`); migration v17→v18 in `backend/src/schema.rs` |
| Nav (top bar / left sidebar), shell HTML | `backend/src/layout.rs` (`fn shell`, `fn topbar`, `fn topnav`) |
| Instant search (index, ranking, history) | `frontend/src/search.ts`, index built in `backend/src/pages.rs` (`search_index`) |
| Board / widget / nav behaviour in the browser | `frontend/src/app.ts` (`boardViewFromPage`, `initWidgetWorkbench`, `checkTopNavFit`, `autofocusHomeSearch`) |
| Manage page (settings saves) | `backend/src/admin.rs` + `frontend/src/pages/manage.ts` (`submitManageForm`) |
| Per-user prefs (theme, board view) | `backend/src/prefs.rs` (`BOARD_PAGE_SIZES`) |
| Import admindash3 buttons/tags (into the Administrative tree) | `scripts/import_admindash3.py`, guide in `notes/importing/IMPORTING.md` |
| A config knob (env vars) | `backend/src/config.rs` (`Config::from_env`) — every env var is read there |
| Why something changed | `notes/CHANGELOG.md` (the version history; the coordinator assembles it per release) |

## v0.0.19 site branding and offline developer toolchain

Manage → Site settings lets an administrator choose a built-in
local SVG icon or upload a PNG/JPG/GIF/WEBP/ICO favicon (2 MB
maximum, `MAX_ICON_BYTES` in `backend/src/uploads.rs`). The
selected image is used for the browser favicon and the top/side
navigation brand mark; the brand mark is constrained to a 20×20 px
box with `object-fit: contain`, so uploaded dimensions do not
change navbar layout. Uploads are stored under
`data/uploads/favicons/` and are included with the normal data
backup. The stored setting is `site.favicon_url`.

Two defaults to know (both easy to confuse):

- The **code default** for `site.favicon_url` is
  `/static/icons/home.svg` (`default_favicon_url` in
  `backend/src/model.rs`) — a fresh seed has no `favicon_url`
  key, so the brand mark is the home icon until an admin picks
  something else. Choosing "Reset default" in Manage writes
  `/static/favicon.ico`.
- `/static/favicon.ico` itself is the **generated default file**:
  `python3 scripts/make-favicon.py` draws it (indigo rounded
  square, dashboard glyph, amber dot) into `frontend/static/`
  together with `apple-touch-icon.png`; `frontend/build.mjs`
  copies `frontend/static/` into `dist/`, so it is served at
  `/static/favicon.ico` and at `/favicon.ico` (route in
  `backend/src/main.rs`). Generating it does not touch uploads:
  if an admin uploaded a favicon, `site.favicon_url` still
  points at the upload and wins.

The optional `admindash4_rustnpmenviron_<version>.tar` export
from `Dockerfile_BuildContainer_from_cwd.sh` includes the Node
executable, the npm CLI package and the npm dependencies it
needs, plus Bash/Fish environment helpers. Extract it into
`$HOME`. For Bash, run
`~/.local/admindash4-toolchain/enable-bash.sh` once (it appends
a managed block to `~/.bashrc`); for Fish, the archive places a
startup file in `~/.config/fish/conf.d/`. Then open a new shell
and check `cargo --version`, `rustc --version`, `node --version`,
and `npm --version`. The destination must use a compatible Linux
CPU architecture and glibc baseline. The archive includes the
npm command-line runtime and the user's `.npm` cache, not the
project's `frontend/node_modules`; run `npm ci` (or
`npm ci --offline` when the cache is complete) to restore
project dependencies. The export smoke-tests the staged copies
before tarring (`node --version` / `npm --version` from the
staging tree), so a broken staging fails on the build machine
instead of shipping a dead archive. See
`notes/RUNBOOK.md` for the full export/restore steps and what
was verified.

The admin homepage now includes the same Recent widget activity
history shown on `/widgets`, directly below the Widgets list.
