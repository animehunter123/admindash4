# Developer Onboarding — Rust Newbie

You are learning Rust. This guide explains the backend in plain terms.
Read it in order; every section assumes only the one before it.
The hands-on version of this guide is
[exercises/README.md](exercises/README.md) (Track A: Rust →
Axum → Maud/htmx). If a term here is new, do the matching exercise
first — it is faster than re-reading this file.

## 0. What the backend is

One Rust program (`backend/`, binary `admindash4`, edition 2024)
built on three crates:

- **Axum** (0.8) — the web framework: routes, handlers, extractors.
- **Maud** (0.27) — HTML templates written as Rust code (`html!`).
- **Tokio** — async runtime (`async fn`, `await`).

Plus **htmx** on the frontend: the browser asks the server for
small HTML fragments instead of whole pages, and swaps them in.
The frontend is TypeScript (see the TypeScript onboarding guide);
the backend only returns HTML and JSON.

Run it: `./dev.sh` → http://localhost:9999. Test it:
`cargo test` in `backend/`. Build the frontend first if you
changed it: `npm run build` in `frontend/`.

## 1. A request's journey

```
browser → Axum router (main.rs) → handler (pages.rs / apps/* / admin.rs …)
        → store (store.rs) reads data/admindash4.json
        → Maud template builds HTML (layout.rs shell + page markup)
        → HTML back to the browser
```

1. **Router** — `backend/src/main.rs`, `router()`. Every route
   is one `.route(...)` line. Sub-routers live in their modules
   (`apps/mod.rs`, `panels/mod.rs`, `bookmarks.rs`, `admin.rs`,
   `uploads.rs`, `ad.rs`,
   `prefs.rs`) and are merged in with `.merge(...)`.
2. **Handler** — an `async fn` that takes extractors (things
   Axum pulls out of the request: `State<AppState>` for shared
   state, `Viewer` for who is logged in, `Path`/`Query`/`Form`
   for inputs) and returns something Axum can turn into a
   response (`Markup` for HTML, `Json` for JSON, `Redirect`).
3. **Store** — `backend/src/store.rs`. The whole data file is
   loaded into memory (`AppState`), handlers clone it, change
   the clone, and write it back atomically (temp file + rename).
   One `write_lock` mutex serialises all writes.
4. **Template** — Maud. `layout::shell(...)` wraps page content
   in the nav + theme + footer. Page functions return `Markup`.

## 2. The files (backend/src/)

| File | Owns |
| --- | --- |
| `main.rs` | `router()`, server startup, `/healthz`, `/favicon.ico`, static + uploads mounts, logging init (`init_logging`, request-logging middleware) |
| `model.rs` | The data shapes: `SiteConfig`, `SearchScope`, `Node` (tree node), `AppEntry`, tree operations (`locate`, …) |
| `schema.rs` | Migrations: `AD4_STEPS`, 19 steps, current version **20** |
| `store.rs` | Loading/saving `data/admindash4.json`, backups, history, the write lock, unknown-field preservation on write (`merge_preserving_unknowns`) |
| `layout.rs` | The shell: `shell`, `topbar`, `topnav`, nav items, brand/favicon |
| `pages.rs` | Home, help, `search_index`, `/api/search-index` (the shared page helpers `app_disabled` / `section_hidden` live here too) |
| `apps/` | One folder per webapp: `board/`, `links/`, `widgets/`, `kanban/`, `copypasta/`, `remoteshell/`, `buttonboard/`, `dnsdhcp/` (each a `mod.rs`: page + API routes) |
| `panels/` | Home-panel registry only (`REGISTRY`, `enabled`, `router()`); re-exports the panel apps from `apps/` |
| `admin.rs` | Manage pages + all `/admin/*` POSTs (site, apps, users, shortcuts, backups, tree editor, favicon validation) |
| `auth.rs` | Login, sessions (`eu_session` cookie), roles, SSO (`Viewer`) |
| `config.rs` | Every env var, in one place (`Config::from_env`) — including `RUST_LOG` / `LOG_LEVEL` (default `debug`) |
| `bookmarks.rs` | My Bookmarks: page + API routes (a core page, not an `apps/` webapp) |
| `uploads.rs` | `POST /api/uploads` (50 MB max; favicon uploads capped at 2 MB) |
| `events.rs` | CopyPasta live updates (SSE, `/api/copypasta/events`) |
| `prefs.rs` | Per-user prefs (theme, board view) |
| `ad.rs` | AD settings page (`/admin/ad`, `/admin/ad/test`) |
| `trash.rs` | Undo: the server-side trash (`stash` → `restore`, `POST /api/undo/{token}`); `data/trash.json` holds short-lived entries (v0.0.30) |
| `error.rs` | `AppError` — how handlers report failure |

## 3. The data file

`data/admindash4.json`, 16 top-level keys in the seed file
(`widget_history`, `backup_meta` and `dns_dhcp` are added by
migration steps, so a live file has 19), `schema_version: 19`
after the first boot (the seed ships at v11). The keys:
`ad`, `admin_bookmarks`, `admin_tree`, `apps`, `copypasta`,
`domain_users`, `kanban`, `posts`, `remoteshell`,
`schema_version`, `site`, `tags`, `tree`, `user_prefs`,
`users`, `widgets`.

The important shapes:

- `site` — `SiteConfig`: title, `favicon_url` (default
  `/static/icons/home.svg`), `search_placeholder` ("Search…"),
  `navbar_position` (default `"left"`),
  `navbar_position_user` (`""` = same as visitors),
  `search_scope_anon` / `search_scope_user` (default
  `"bookmarks"`), `search_scope_toggle` (default `false`),
  `default_theme` (`"system"`), `shortcuts`, `panels`,
  `autosort`.
- `tree` / `admin_tree` — `{ "nodes": [...] }`; a node is a
  link, a divider, or a `navitemjs` leaf, and may have
  `children`.
- `apps` — one row per app: `id`, `name`, `route`,
  `visibility: { homepage, navbar_anon, navbar_logged_in }`,
  `order`. 8 rows in the seed. Since v0.0.30 a new app ships
  all-off — hidden until an admin checks a box.
- `users` — `admin`/`admin` (admin), `editor`/`editor`
  (editor), `sas`/`operator` (user). Demo credentials — change
  them on a real install.
- `kanban` — 3 columns, 4 cards. Since v0.0.30 a card has
  `contents` (rich text, was `desc`) and `color` (`#rrggbb` or
  `""`); a column has `color` too.

Never change a key's shape without a migration step in
`schema.rs` (one step per version bump, `vN→vN+1`). The
migrator binary (`admindash4-migrate`) reuses the same steps,
and since v0.0.30 unknown fields must survive a migration —
a file with unknown keys round-trips intact (tested in
`backend/tests/migrator_compat.rs`). The latest step is
v20→v21 (v0.0.33): it rewrites a stored `site.favicon_url` of
exactly `/static/icons/home.svg` (the old default) to
`/static/favicon.ico` — and nothing else. It is the model of a
narrow step: match the exact old value, leave every other
value (including custom uploads) alone, and make it
idempotent. The latest step is v21→v22 (v0.0.34): same model,
rewriting exactly `/static/favicon.ico` (or empty) to
`/static/favicon.png` — the tab icon moved to a new PNG URL
so long-lived Brave profiles fetch a fresh icon. v0.0.35
added no step: the cleaner AD-account default changed
(`false` now), but that is a default for absent data, not a
stored shape — the v16→v17 literal that inserts a fresh
cleaner section was updated to match, and no migration
was needed.

## Logging (v0.0.30, quieter third-party crates v0.0.31)

The backend logs with `tracing` (`main.rs` `init_logging`).
The level comes from `RUST_LOG` (alias `LOG_LEVEL`), default
`debug` — set in `dev.sh`, `docker-compose.yml` and the
`Dockerfile`. Log lines carry a component tag: `[boot]`,
`[http]` (every request), `[migrate]`, `[store]`, `[backup]`,
`[auth]`, `[cleaner]`, `[remoteshell]`. Rule: log targets,
counts and outcomes — **never passwords, hashes, or tokens**.
`[http]` logs the path only, never the query string. See
[RUNBOOK.md](RUNBOOK.md) "Logging".

**A plain level is expanded, not used verbatim
(`main.rs` `build_log_filter`, v0.0.31).** `RUST_LOG=debug`
means "admindash4 at debug, the noisy third-party crates at
WARN": `admindash4=debug,winrm_rs=warn,reqwest=warn,
hyper=warn,hyper_util=warn,html5ever=warn`. Before this,
`debug` turned on winrm-rs's own DEBUG logs — every SOAP
request and connection-pool event, with full base64-encoded
commands — and drowned the useful `[cleaner]` lines. A value
that already contains per-target directives (`=`) is used
exactly as given, so the escape hatch for SOAP-level detail
is `RUST_LOG=admindash4=debug,winrm_rs=debug`. A plain level
quieter than WARN caps the third-party crates at that level
too — the filter never logs *more* than the level asked for.

## Undo (v0.0.30)

Deleting something does not destroy it immediately: the delete
handler stashes the whole item in the server-side trash
(`trash.rs`, `data/trash.json`, one-time token) **before**
removing it, and the browser shows an Undo toast for 20 s
(`POST /api/undo/{token}` restores it whole). If you add a
delete path, follow the same 3-line pattern (capture whole
item + index → `trash::stash(...)` → delete as before) and add
a harness case to `frontend/tests/undo-sweep.test.mjs`.

## 4. How a page is added

See [WEBAPP-AS-A-PAGE.md](WEBAPP-AS-A-PAGE.md) — the short
version: one route in `main.rs`, one page function returning
`layout::shell(...)`, one row in the `apps` registry. Develop
the page standalone first, bring it in when it works.

### v0.0.36 — Axum `fallback`, and a gate that must not trust visibility alone

- **Unknown URLs: `Router::fallback`.** Axum matches routes in
  registration order; `.fallback(handler)` registers the handler
  that runs only when NO route matched the path at all — so it
  goes last, after every real route. Our `unknown_route`
  (`main.rs`) 303s page URLs to `/` and answers a real 404 for
  `/api/*` (a `fetch` client needs a status, not an HTML page).
  `/static/*` never reaches it: the nested ServeDir matches the
  prefix first and answers its own 404. (`main.rs` tests +
  `cleaner-login-redirect.test.mjs`, 23/23.)
- **A page gate must not trust the visibility row for a
  logged-in-only page.** The cleaner gate only asked
  `reachable_for` — so an admin ticking Homepage for the cleaner
  served the page, with its step-3 writer, to anonymous visitors.
  v0.0.36 adds an explicit `!v.logged_in()` check in `page_gate`
  (after the master check, before the visibility checks) that
  keeps the `why` of the gate that would have fired. Lesson: a
  visibility row is a *display* setting an admin can tick any
  way they like; a security property ("logged in only") needs its
  own check that no combination of ticks can defeat. The first
  version dropped the `why` and Playwright caught it — 3
  failures in `cleaner-gates.spec.ts` — which is why the `why`
  is preserved.
- **A default order is stored data, not code.** The Pages and
  sections list order is `apps[].order` in the JSON. Making
  ButtonBoard first by default meant changing the seed order,
  the `default_apps()` fallback, and the migration steps that
  re-add a missing row (order 0, so it sorts first without
  touching any other row) — and deliberately NOT re-sorting a
  live file, so existing installs keep their saved order.
  (`pages-sections-order.test.mjs`, 8/8.)

## 5. How to change something safely

1. Find the owner with the grep map in the top-level README.
2. Read the handler + its tests before touching it.
3. Change the smallest thing that teaches the most; run
   `cargo test` (offline: `cargo test --offline`) after every
   change.
4. If the data shape changed, add a schema step + a test that
   migrates an old file.
5. Update the operator guide if a user-visible behaviour
   changed; update MEMORY.md if a fact changed.

## 6. Common Rust ideas in this codebase (with exercises)

- **Ownership / borrowing** — handlers clone the data, mutate
  the clone, write it back. (Exercises A02–A03.)
- **`Result` / `Option`** — every fallible thing returns
  `Result<…, AppError>`; missing things are `Option`. (A04.)
- **Structs / enums / serde** — the JSON file is Rust structs
  with `#[derive(Serialize, Deserialize)]`. (A05.)
- **Axum extractors** — `State`, `Path`, `Query`, `Form`,
  `Json`. (A09–A13.)
- **Maud** — `html!`, conditionals, loops, escaping. (A17–A20.)
- **htmx fragments** — a handler returns a fragment, the
  browser swaps it in. (A21–A24.)
