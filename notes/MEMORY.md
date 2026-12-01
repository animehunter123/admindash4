# Memory — admindash4 (v0.0.36)

Agent memory for future sessions working on admindash4. Facts only;
check the code before contradicting any of these. Rewritten for
v0.0.27 and updated for v0.0.36 (schema v22 unchanged, greyed
cleaner checkbox toasts "save first", dev.sh/Docker repair assets
only when check-icons fails, Lucide renamed `bike` to
`person-cycling`, CopyPasta badges live in the instructions,
Bookmarks pencil right-aligned in left mode, ButtonBoard first in
Pages and sections, ButtonBoard secrets red, home ButtonBoard is
the full board in navbar order, every webapp toggle persists in
localStorage for anonymous visitors, cleaner page requires login
even when homepage-ticked, unknown routes 303 home) — the previous
version of this file was v0.0.9-era and
several of its "facts" had gone stale (schema v7, "System" tree,
ButtonBoard home section). When in doubt, the code wins:
`backend/src/model.rs`, `backend/src/schema.rs`,
`backend/src/main.rs`, `backend/seed/admindash4.json`.

## v0.0.36 facts (new this round)

- Home page, fresh seed, plain curl: 97,849 bytes logged in /
  36,302 anon. The v0.0.35 changelog's 155,100 / 93,553 do NOT
  reproduce (a from-scratch v0.0.35 zip build measures 97,849 /
  36,302) — those figures are withdrawn in the v0.0.36 changelog.
- Cleaner page gate order in `page_gate` (dnsdhcp/mod.rs):
  master → **login required** (v0.0.36: an anonymous visitor
  never gets the page, even if an admin ticked Homepage or
  navbar_anon for the cleaner) → apps row → per-viewer rule → AD
  switch → own switch. The login redirect keeps the `why` of the
  gate that would have fired (apps / ad-switch / own-switch).
- Unknown routes: `Router::fallback` in main.rs, registered
  after all real routes — 303 to `/` for page URLs, real 404 for
  `/api/*`; `/static/*` and `/uploads/*` never reach it (their
  nested ServeDir answers its own 404).
- Asset gate: `scripts/check-icons.sh` verifies every manifest
  icon file + favicon magic; dev.sh, Dockerfile_Build* and
  build-container.sh run `download-assets.sh` ONLY when it
  fails, then re-check. The scripts are NOT +x — call sites use
  `bash`.
- Lucide renamed `bike` → `person-cycling` (PR #5340,
  2026-11-30); `scripts/download-assets.sh` maps it in
  `upstream_name()`. Manifest id stays `bike`.
- Seed apps order (fresh installs only): ButtonBoard 1,
  CopyPasta 2, RemoteShell 3, Message Board 4, Widgets 5, Kanban
  6, Links 7, DNS/DHCP Cleaner 8. Stored `apps[].order` is never
  re-sorted by a migration; a re-added ButtonBoard row gets
  order 0.
- Toggle persistence rule: logged in → the server value wins;
  anonymous → localStorage wins. Board view keys `eu_board_*`
  (restored by `restoreBoardViewPrefs` in app.ts); Widgets
  `ad4_widget_search`; Kanban `ad4_kb_search`; RemoteShell tag
  filter `ad4_rs_tag_filter`; CopyPasta filter `cp_filter`.
  Board search text, CopyPasta search text and cleaner table
  filters are NOT persisted, by design (see CHANGELOG §9).
- ButtonBoard secrets render in red (`var(--bad)`,
  panels.css `.bb-row-secret`); home ButtonBoard with
  `buttonboard_open_full_default` ON (default) is one grid in
  navbar order, no `<details>`.

## What admindash4 is

- Homelab dashboard: Rust/Axum + Maud + htmx backend, TypeScript
  frontend. Copied from eudashboard2 v3.17, extended with
  CopyPasta + RemoteShell + admindash3 button data.
- One data file: `data/admindash4.json` (seed
  `backend/seed/admindash4.json`). Backups under `data/backups/`
  (newest 100), history snapshots under `data/history/` (newest
  50). All writes serialise on one `write_lock` in
  `backend/src/store.rs`; each write uses a unique temp file +
  atomic rename.
- **Schema v22** (21 steps, `AD4_STEPS` in
  `backend/src/schema.rs`). The seed ships at **v11** and migrates
  to v22 on first boot. Migration history: v1→v2 rename
  `user_bookmarks` → `admin_bookmarks`; v2→v3 move Admindash3/cp/
  nodes out of the tree; v3→v4 replace seed user `alice` with
  `bob`; v4→v5 rewrite the alert-only widget; v5→v6 replace
  per-app `enabled` + `*_hidden` flags with `apps[].visibility`;
  v6→v7 rewrite the search placeholder default to "Search…";
  v7→v8 refresh widget examples, flip nav default to left,
  ButtonBoard home default off; v8→v9 convert ButtonBoard into
  the Administrative tree, Links home default off; v9→v10 rename
  seed operator `bob` → `sas`, password `operator`; v10→v11
  re-add the ButtonBoard app row; v11→v12 normalise the apps
  registry; v12→v13 create the trees registry; v13→v14 append
  the dns-dhcp-cleaner apps row (all-off since v0.0.30); v14→v15 add `widget_history`;
  v15→v16 add `backup_meta`; v16→v17 add `dns_dhcp` (cleaner
  config + runs, placeholders only) and turn
  `ad.cleaner_enabled` on; v17→v18 set the AD/DNS master flag
  (`ad.ad_tools_enabled`, default false) from the cleaner's
  enabled state — on only when both `ad.cleaner_enabled` and
  `dns_dhcp.enabled` were explicitly true; v18→v19 rename kanban
  card `desc` → `contents` and add `color: ""` to every card and
  column; v19→v20 store the fetched cleaner records in
  `dns_dhcp.baseline` (A / PTR / reservation / lease vecs +
  found zones + missing zones), counts preserved; v20→v21
  rewrite a stored `site.favicon_url` of exactly
  `/static/icons/home.svg` to `/static/favicon.ico`, nothing
  else touched; v21→v22 rewrite a stored `site.favicon_url`
  of exactly `/static/favicon.ico` (the v0.0.33 default) or
  empty to `/static/favicon.png`, nothing else touched.
- Dev server: `./dev.sh` → http://localhost:9999
  (`DEV=1`, `DATA_DIR=$ROOT/data`, `STATIC_DIR=$ROOT/frontend/dist`,
  `PORT` env, default 9999; the app itself defaults to port 8080
  when run without `PORT`). Since v0.0.30 dev.sh runs
  `cargo run --bin admindash4`, exports `RUST_LOG=debug` by
  default, and no longer `cargo clean`s on every start
  (`./dev.sh --clean` / `AD4_CLEAN=1` for one). Docker: app on
  :8080, nginx on :80 (`cp` → `/copypasta/`, `remoteshell` →
  `/remoteshell/`).
- **Logging (v0.0.30):** `tracing` + `tracing-subscriber`
  (`main.rs` `init_logging`); level from `RUST_LOG` / `LOG_LEVEL`,
  default `debug` (dev.sh, docker-compose.yml, Dockerfile).
  Tags: `[boot] [http] [migrate] [store] [backup] [auth]
  [cleaner] [remoteshell]`. Never log passwords, hashes, tokens.
- **Migrator guarantee (v0.0.30 on):** `admindash4-migrate`
  reuses `AD4_STEPS` and never silently drops unknown fields
  (server write path merges the struct over the original file:
  `store.rs` `merge_preserving_unknowns`). Tests in
  `backend/tests/migrator_compat.rs`.
- **Undo (v0.0.30):** every delete stashes the whole item in
  the server-side trash (`backend/src/trash.rs`,
  `data/trash.json`, one-time token) before removing it; the
  browser shows an Undo toast for 20 s
  (`POST /api/undo/{token}`). Manage reset has no toast — its
  undo is the backup it takes first.
- **True-clone rule (v0.0.30):** a clone copies every field +
  every flag, regenerating only id + timestamp, disambiguating a
  colliding name with " (copy)". Column clone is column-only
  (never its cards) — the documented exception.

## Names that changed (say them right)

- **Bookmarks** tree = data key `tree`. Called "System" before
  v0.0.14. Public (visitors see it).
- **Administrative** tree = data key `admin_tree`. Called "Admin"
  before v0.0.14. Logged-in only, red-tinted. Its data is the old
  ButtonBoard data, converted by schema step v8→v9.
- **ButtonBoard**: the home section and app are gone (v0.0.14).
  The **page** `/buttonboard` exists (re-added v0.0.20) as a
  visualiser over the two trees; default `navbar_anon: false`
  (v0.0.23), `navbar_logged_in: true`, `homepage: false`.
- **Admin Bookmarks** = the per-user plain-URL list (data key
  `admin_bookmarks`, 2 seed rows). **My Bookmarks** is the nav
  name for it; since v0.0.27 it is a tree in Manage, shown in
  both nav modes with the same styling as the other trees.
- Nav default is **left** (v0.0.13). `site.navbar_position` is the
  visitor default; `site.navbar_position_user` (`""` = same as
  visitors) is the logged-in position.

## Seed counts (counted from `backend/seed/admindash4.json`)

Tree 23 nodes; admin_tree 23 nodes; admin_bookmarks 2; users 3
(`admin`/`admin` admin, `editor`/`editor` editor,
`sas`/`operator` user); domain_users 1 (`bob`, Bob); posts 1;
widgets 3 (`clock001`, `alert001`, `async001`); apps 8; tags 6
(`#dioxus`, `#docs`, `#rust`, `#tests`, `#ubuntu`, `#example`); kanban 3
columns / 4 cards; copypasta 0 items; remoteshell 2 groups
(Example Linux 6 commands, Example Windows 2 commands), 0 jobs,
`ssh_key_path: null`. Top-level JSON keys: 16
(`ad`, `admin_bookmarks`, `admin_tree`, `apps`, `copypasta`,
`domain_users`, `kanban`, `posts`, `remoteshell`,
`schema_version`, `site`, `tags`, `tree`, `user_prefs`,
`users`, `widgets`).

## Search (the part most often mis-stated)

- Index built server-side in `backend/src/pages.rs`
  (`search_index`), served at `GET /api/search-index`, consumed
  by `frontend/src/search.ts`.
- Scope is per login state: `site.search_scope_anon` and
  `site.search_scope_user`, each `"bookmarks"`,
  `"administrative"` or `"both"` (`SearchScope` in
  `backend/src/model.rs`). **Both default to `"bookmarks"`**
  (logged-in default changed v0.0.20; it was Administrative
  before). `site.search_scope_toggle` (default `false`) hides
  the scope toggle in the search box.
- Logged-in search box turns **red** when the scope is
  Administrative. Search is autofocused on the home page in
  both nav modes (`autofocusHomeSearch` in `frontend/src/app.ts`).
- History keys `eu_freq` / `eu_recent` / `eu_last_query` in
  localStorage — never rename them.
- v0.0.27: after opening a result in a new tab and coming back,
  the listbox stays open and the query is fully re-highlighted
  (so typing replaces it).

## Gates and visibility (do not "fix" these away)

- Board mutations need a login since v0.0.16
  (`require_login`, `backend/src/panels/board.rs`); reading the
  board is public. Anonymous gets 401 → frontend sends them to
  login.
- Widget visibility: `visible_to` in
  `backend/src/panels/widgets.rs` =
  `(enabled || admin) && (!login_only || logged_in)`. A
  `login_only` widget is hidden from visitors in the list, the
  nav and search; admins see it as a Disabled card with an
  enable/disable toggle.
- Apps visibility is three flags per app:
  `homepage` / `navbar_anon` / `navbar_logged_in`
  (`apps[].visibility`). Route rule: a page is reachable when
  its homepage flag OR that viewer's navbar flag is set — never
  "any flag serves" (that would let anyone bypass the nav by
  typing the URL). Seed defaults: homepage board + widgets;
  navbar anon copypasta/board/kanban; navbar logged-in all 7
  except the cleaner (all-off since v0.0.30 — hidden until an
  admin checks a box; while the master flag is off its Manage
  checkboxes render disabled). The cleaner also has the master
  flag (`ad.ad_tools_enabled`, default false) outranking all
  four gates.
- Kanban (v0.0.30): cards have `contents` (rich text, was
  `desc`) + `color`; columns have `color`; whole card is the
  drag handle; Ctrl+Enter saves + closes (capture-phase, so
  ProseMirror's Mod-Enter hard-break never eats the text —
  same trap in the board composer, fixed the same way).
- Protected delete (v0.0.30): deleting a protected
  CopyPasta card / board post / widget asks twice (normal
  confirm, then a protection-specific one naming the item).
  Kanban cards and tree nodes have no `protected` field, so no
  second confirm there.
- Roles: `user` < `editor` < `admin` (`backend/src/auth.rs`).
  SSO: trusted reverse proxy sets the header named by
  `TRUST_REMOTE_USER_HEADER`; `REMOTE_ADMINS` /
  `REMOTE_DEFAULT_ROLE` in `backend/src/config.rs`. Never expose
  the app directly to the network while the trust header is set.
- Navitemjs leaves run in an **unsandboxed** iframe modal — Lock
  explicitly wants it insecure. Keep the warnings in the editor,
  modal and code comments; do not quietly sandbox it.

## Favicon / branding

- `site.favicon_url` code default is `/static/icons/home.svg`
  (`default_favicon_url`, `backend/src/model.rs`); the seed has
  no `favicon_url` key. "Reset default" in Manage writes
  `/static/favicon.ico`.
- `/static/favicon.ico` + `apple-touch-icon.png` are generated by
  `python3 scripts/make-favicon.py` into `frontend/static/`;
  `frontend/build.mjs` copies `static/` into `dist/`. Served at
  `/static/favicon.ico` and `/favicon.ico` (`main.rs`).
- Uploads: `POST /api/uploads`, 2 MB max, ICO/PNG/JPG/GIF/WEBP,
  stored under `data/uploads/favicons/`, validated in
  `backend/src/admin.rs` (`validate_favicon_url` — local assets
  and `/uploads/favicons/` only, no remote URLs).

## Offline toolchain export

- `Dockerfile_BuildContainer_from_cwd.sh` exports
  `admindash4_rustnpmenviron_<version>.tar` (renamed from
  `rustenviron` in v0.0.27). It contains `~/.cargo`,
  `~/.rustup`, `~/.npm`, `~/.local/admindash4-toolchain`
  (node binary + npm package + wrappers + `env.sh` /
  `env.fish` / `enable-bash.sh`) and the Fish conf.d file.
- v0.0.27 fixes: the old script copied the npm binary's whole
  parent directory (`cp -a "$npm_modules_root/."`), which breaks
  when npm is not under a literal `node_modules/npm` layout
  (wrong wrapper path, and it drags in unrelated tools — 493 MB
  on the dev VM) and aborts under `set -e` when `cp -a` cannot
  preserve ownership. It now copies the npm package directory
  itself to `lib/node_modules/npm`, copies only Debian-style
  sibling packages named in npm's own `package.json`
  dependencies, uses `--no-preserve=ownership`, and smoke-tests
  the staged `node`/`npm` before tarring. Verified in the VM by
  simulation: stage → tar (135 MB here) → extract into a fresh
  home → fresh shell gives cargo 1.100.0, rustc 1.100.0, node
  v24.22.1, npm 10.9.4. NOT tested: the full script end to end
  (needs Docker), the Fish auto-load (no fish in the VM), or the
  Debian `/usr/share/nodejs` sibling path (no Debian host here).

## Verification status (v0.0.30, VM)

- `cargo test` in `backend/`: run during the v0.0.30
  integration — **223 passed, 0 failed**, 0 warnings (45 lib +
  164 bin + 7 migrator bin + 7 migrator-compat). The count
  moves; re-run it rather than quoting this number later.
- Node harnesses (`frontend/tests/*.test.mjs`): **65 files,
  all pass** (incl. cleaner-navbar 34/34, dnsdhcp-cleaner
  57/57, dnsdhcp-cleaner-mininav 59/59, ad-tools-master 30/30,
  hidden-redirect 24/24, collapsed-login-icon 21/21,
  buttonboard-stale 16/16, reset-defaults 30/30, yen-key 35/35,
  undo-sweep 97/97, protected-delete 36/36,
  remoteshell-ctrl-enter 42/42).
- Playwright (`frontend/tests-playwright/`, `npm run
  test:playwright`): **87 passed, 0 skipped, 0 failed**
  (35 admin + 5 editor + 47 public). The suite starts its own
  server on port 10099 and reuses the real Chrome from the
  puppeteer cache (no Playwright CDN in this VM).
- DNS/DHCP Cleaner harness
  `frontend/tests/dnsdhcp-cleaner.test.mjs`: **57/57** in real
  headless Chromium against the fake WinRM executor
  (`AD4_CLEANER_FAKE_WINRM=1`). Live-AD testing is Lock's job
  (snapshot the DCs first — see `notes/DNS-DHCP-CLEANER.md`).
- Dev-server smoke (PORT=9999, temp DATA_DIR,
  `RUST_LOG=debug`): `/` 200 (93,250 anon / 154,797 logged in),
  `/board` `/widgets` `/kanban` `/help` `/copypasta`
  `/buttonboard` `/api/search-index` 200; `/links` and
  `/admin/tree` 303 anon; cleaner 303 anon / 303 master-off /
  200 enabled; draft-creds test-connection → 200 with the
  `[cleaner] … creds=draft form values (override)` log line;
  step-3 dry-run without fetch → 400; backup download sha256
  byte-identical to the live file. Fresh boot logs all 11
  `[migrate]` steps v11→v22.
- Frontend build (`npm run build`): clean; generated favicon
  lands in `dist/favicon.ico` + `dist/apple-touch-icon.png`.
- Exercises: 150 in six subfolders (rust-basic / axum-basic /
  maud-basic / htmx-basic / typescript-basic /
  typescript-intermediate), each with question/ + solution/;
  first, one middle and last of each track actually run — see
  `notes/exercises/README.md` for which ones and the results.
- Still unverified in a real browser (carried over): two-computer
  SSE live updates + reconnect + 25 s heartbeat, upload progress
  and Ctrl+Enter by hand, favourited star gold by eye in both
  themes, flyout pinning with a real mouse, RemoteShell
  wizard/dialogs by hand, Manage search + floating bar by hand,
  flyout delay felt by hand, modal drag with a real pointer,
  physical CopyPasta keys + real-clipboard paste, WinRM on a real
  Windows box, Docker build, nginx CNAMEs, AD login. New in
  v0.0.30: a real JP Mac keyboard for the ¥ tests, master-off
  POST /admin/ad save path (code inspection only), the editor
  same-context re-login quirk (reproduced twice, works in a
  fresh context, cause unknown), live AD steps for the cleaner
  Step 0 flow, physical mouse/keyboard kanban drags, felt
  copy-flash softness by eye, popup-blocker behaviour in a real
  user browser, physical keyboard `c`, editor at narrow widths,
  the users-table staleness after delete-from-edit-modal (known,
  left alone — follow-up ticket).

## Working rules (learned the hard way)

- Reproduce a reported bug in a real browser (or the same
  conditions Lock hit it) before explaining it. Never reproduce
  a browser-form bug with `curl -d` — a `<select name="action">`
  shadowing `form.action` (v0.0.9) is invisible to curl.
- A fix is not done until it is measured in the same conditions
  Lock hit it, not reasoned. Counts, routes and defaults in docs
  must match the code — re-count from the seed, re-grep the
  routes, re-read the serde defaults.
- Lock learns by studying full changed files + clear patch notes.
  Prefer that over terse summaries. Reading order for a change:
  smallest change that teaches the most first.
- Do not mirror Lock's familiar address back at him. Address
  Lock by name only; no pet names, no personal evaluation of his
  learning. Praise stays tied to checkable work.
- `notes/CHANGELOG.md` is assembled by the release coordinator;
  do not edit it in a feature round.

## DNS/DHCP Cleaner (v0.0.28, fixed in v0.0.30)

- Full web version of the PS1 cleanup script at
  `/dns-dhcp-cleaner` (logged-in only): `backend/src/apps/
  dnsdhcp/mod.rs` (page + API + gates + WinRM scripts + jobs +
  fake executor) + `pure.rs` (pure comparison logic) +
  `frontend/src/apps/dnsdhcp.ts` (`dist/dnsdhcp.js`).
- Safety: steps 1, 2, 4–10 read-only; step 3 is the ONLY writer
  (dry-run → type-the-scope + backup-checkbox confirm → one by
  one, failover once at the end, only if all applied); step 11
  info-only. Fail-closed fetch (unparseable = failure, never
  empty data). PS1 bugs fixed: step 5 never checked, step 9
  missed a single wrong PTR, stub-MAC uniqueness was one-scope
  only, scope was guessed as /24, step-3 guard was "empty lists".
  Step 2 is a native WinRM ping sweep, NOT AngryIP.
- Gates (all must allow; v0.0.29 denials are redirects home +
  toast, API keeps 404s): master flag (`ad.ad_tools_enabled`,
  default false) outranks everything; apps row (explicit
  `default_visibility` arm — all-off since v0.0.30, deleting
  the row can never make it public), AD switch
  (`ad.cleaner_enabled` on `/admin/ad`), own switch
  (`dns_dhcp.enabled`). Settings API stays reachable for admins
  while the own switch is off (the recovery path).
- Config in `admindash4.json` (`dns_dhcp` section, plaintext
  homelab rule): placeholders only (`example.local`,
  `dc01.example.local`, `dhcp01.example.local`, scan default
  `192.168.0.0/24` since v0.0.30, scope `10.0.1.0/24`).
  Credentials default to the cleaner's own typed
  username/password (the AD service account from `/admin/ad`
  is opt-in since v0.0.35 — check "Use the AD service account").
  Runs in `dns_dhcp.runs` (cap 50), findings capped at 1000/run,
  mark-reviewed persisted.
- v0.0.30 fixes: Test connection sends the draft credentials
  from the page (no save needed, never persists the draft);
  missing credentials are named on the page; errors stay in a
  dismissable banner; step 3 takes a real snapshot (fresh
  DNS + DHCP export + system backup) before creating anything
  and the browser downloads a backup before AND after the
  change; the run record carries the snapshot + both backup
  stamps. Default subnet `192.168.0.0/24`.
- Test-only fake WinRM: `AD4_CLEANER_FAKE_WINRM=1` (read at
  startup in `config.rs`). Harness
  `frontend/tests/dnsdhcp-cleaner.test.mjs` 57/57 in real
  Chromium (v0.0.30). Live-AD testing is Lock's job (snapshot DCs first).
