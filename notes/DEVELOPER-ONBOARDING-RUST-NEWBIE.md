
# Developer Onboarding — Rust Backend (for Rust newbies)

Welcome. admindash4's backend is one Rust binary built on
**Axum + Tokio + Maud + serde_json**, with **no database** — all
state is one JSON file. This guide takes you from "never touched
this repo" to "can make and test a small backend change". It assumes
you know basic Rust syntax (the Rust Book's early chapters); where
the code uses something trickier, it says so.

## 1. Toolchain

- Rust **1.85+**, edition **2024** (`backend/Cargo.toml`:
  `rust-version = "1.85"`, `edition = "2024"`).
- Node 20+ is also needed — the frontend must be built before the
  server has anything to serve (see the TypeScript guide).
- `./dev.sh` installs both for you when missing (dnf/apt/pacman for
  Node, rustup for Cargo) and is the normal way to run everything.
- Building RemoteShell's `ssh2` dependency needs a C compiler and
  OpenSSL headers on the host (`libssl-dev` / `build-essential` on
  Debian) — the vendored libssh2 C sources are compiled by `cc`.

```bash
./dev.sh                 # → http://localhost:9999
./dev.sh --clean         # full rebuild (slow; only when needed)
cd backend && cargo test # the whole Rust test suite
```

## 2. Project layout

```
backend/
  Cargo.toml          dependencies + the admindash4-migrate bin
  build.rs            bakes EU_VERSION (from ../VERSION) into the binary
  seed/admindash4.json  the seed copied to data/ on first run
  seed/legacy/        old eudashboard2 per-file seeds (reference only)
  src/
    main.rs           AppState, the top-level Router, main(), logging
    lib.rs            the library half (model etc.) used by the migrator bin
    config.rs         Config::from_env — every env var, documented
    model.rs          ALL data shapes (Node, Post, KanbanFile, …)
    store.rs          the single-file JSON store + section views
    schema.rs         schema migrations (raw-JSON steps)
    auth.rs           users, roles, sessions, the Viewer extractor
    layout.rs         the HTML shell (nav, sidebar) — Maud
    pages.rs          home / board / widgets / links / help pages, search index
    admin.rs          the Manage pages + tree editor (the biggest file)
    bookmarks.rs      My Bookmarks
    panels/mod.rs     home-page panel registry (re-exports apps)
    apps/             one folder per webapp: board, buttonboard,
                      copypasta, dnsdhcp, kanban, links,
                      remoteshell, widgets — each with mod.rs
                      (dnsdhcp also has pure.rs, see §7)
    backup.rs trash.rs uploads.rs prefs.rs events.rs disk.rs
    error.rs          AppError — the one error type handlers return
    ad.rs             Active Directory settings page (/admin/ad)
    bin/admindash4-migrate.rs  standalone schema migrator CLI
  tests/migrator_compat.rs     integration test for the migrator
```

Rule of thumb: **data shapes in `model.rs`, persistence in
`store.rs`, HTML shell in `layout.rs`, one folder per app in
`apps/`, everything else is a cross-cutting module.**

## 3. The mental model: one file, section views

`AppState` (in `main.rs`) is what every handler receives via
`State(st)`. It holds one `Arc<JsonFileStore>` (the file
`data/admindash4.json`) plus one `JsonStore<T>` **section view** per
section of that file:

```rust
pub struct AppState {
    pub cfg: Arc<Config>,
    pub data: Arc<JsonFileStore>,
    pub tree: Arc<JsonStore<TreeFile>>,
    pub admin_tree: Arc<JsonStore<TreeFile>>,
    pub posts: Arc<JsonStore<PostsFile>>,
    pub kanban: Arc<JsonStore<KanbanFile>>,
    // … users, prefs, widgets, copypasta, remoteshell, dnsdhcp, ad …
    pub sessions: Arc<Sessions>,   // in-memory only — NOT in the file
    pub assets: Arc<Assets>,
}
```

So a handler reads and writes like this (this pattern is everywhere):

```rust
let posts = st.posts.get();                    // a Clone of the section
st.posts.update(|p| { p.posts.push(new_post); Ok(()) })?;  // mutate + persist
```

`update` clones the dataset, runs your closure under a write lock,
writes the file atomically, and takes history + system-backup
snapshots. Never write the JSON file from a handler yourself.
The full storage story is in `notes/MEMORY.md`.

To add a new section: add a field to `AdmindashData` in `store.rs`,
a `JsonStore::section(...)` line in `AppState::open`, and (only if
old files need shaping) a schema step.

## 4. Handlers and routing

Routes are registered in two places: the top-level `router()` in
`main.rs` (core pages, auth, fallbacks) and each app's own
`pub fn router() -> Router<AppState>`, merged in with `.merge(...)`.

A typical handler — note the extractors in the signature:

```rust
async fn create(
    State(st): State<AppState>,
    v: Viewer,                       // who is asking (auth.rs)
    Form(f): Form<NodeForm>,         // URL-encoded form body
) -> Result<Response, AppError> {
    if !v.can_edit() { return Err(AppError::forbidden()); }  // gate first
    // … mutate via st.<section>.update(…) …
    Ok(Redirect::to("/admin/tree").into_response())
}
```

Things new Rustaceans trip over here:

- **`Viewer` is an extractor, not middleware.** `auth.rs` implements
  `FromRequestParts` for it; it never rejects (anonymous is a valid
  Viewer), so each handler gates explicitly:
  `v.is_admin()`, `v.can_edit()`, `v.logged_in()`, etc.
- **Form vs Json is a contract.** Handlers taking `Form<T>` require
  `application/x-www-form-urlencoded`; posting JSON (or a `fetch`
  with the wrong content type) to one fails with **415 Unsupported
  Media Type**. The frontend bug class this caused is in RUNBOOK.md.
  Handlers that want JSON take `Json<T>` — pick one per endpoint and
  match the caller.
- **`Result<_, AppError>` everywhere.** `error.rs` defines
  `AppError` with constructors like `AppError::bad(...)`,
  `AppError::forbidden()`; `?` plus `From` impls convert `anyhow`
  and store errors into it.
- **The fallback is last on purpose.** `Router::fallback` in
  `main.rs` redirects unknown *page* URLs home (303) but keeps real
  404s for `/api/*`, `/static/*`, `/uploads/*`.

## 5. Maud — HTML in Rust

Pages are not template files; they are Rust functions returning
`maud::Markup`, built with the `html!` macro:

```rust
use maud::html;
fn greeting(name: &str) -> Markup {
    html! { p { "Hello, " (name) "!" } }   // (expr) inserts, escaped
}
```

- Plain string literals are text; `(expr)` splices a value in
  **HTML-escaped**. `PreEscaped(...)` splices raw HTML — grep for it
  before using it; it is the XSS door and is used sparingly
  (e.g. the icon sprite `<use>` in `layout.rs::icon`).
- Control flow is Rust: `@if`, `@for`, `@match` inside the macro.
- Every full page goes through `layout::shell(st, &v, Shell{…}, body)`
  — it adds the nav, sidebar, search box and script tags. Handlers
  that return *fragments* for htmx swaps return bare `Markup`
  without the shell (see panels).
- User HTML (board posts, kanban card contents) is sanitized with
  `ammonia` before rendering — never splice stored HTML raw.

## 6. Model, serde and schema — changing data safely

`model.rs` types derive `Serialize`/`Deserialize` with
`#[serde(default)]` on nearly every field. That is the first line of
backwards compatibility: **a missing field loads as its default
instead of failing**. Two more mechanisms exist — know which one
your change needs:

1. **Serde default / alias** — new optional field, or a renamed
   field (e.g. kanban `contents` keeps `alias = "desc"`). No schema
   step needed.
2. **A schema step** — when stored *values* must be rewritten
   (renaming a section key, restructuring kanban into multi-board).
   Steps are raw-`serde_json::Value` functions in `schema.rs`,
   appended to `AD4_STEPS`; the file's `schema_version` is
   `1 + steps.len()`. Current chain: 22 steps, schema **v23** in the
   code you are reading (v0.0.38 targets v24 — a new step appends,
   never edits an old one). Steps must be **idempotent** and must
   only rewrite exact known-old shapes, never "anything that looks
   close". See MEMORY.md §3.

```rust
// schema.rs — the shape of a step (simplified)
fn ad4_v22_to_v23(v: &mut Value) {
    let Some(kb) = v.get_mut("kanban").and_then(Value::as_object_mut)
        else { return };            // no section → nothing to do
    // … wrap kb["columns"] into kb["boards"][0] …
}
pub const AD4_STEPS: &[Step] = &[ad4_v1_to_v2, /* …, */ ad4_v22_to_v23];
```

The standalone migrator (`cargo run --bin admindash4-migrate`) runs
the same steps over a file offline, and
`backend/tests/migrator_compat.rs` proves old backups still migrate.

## 7. A pattern to copy: pure logic in its own file

`apps/dnsdhcp/pure.rs` holds all the DNS/DHCP comparison logic as
deterministic functions with unit tests; `mod.rs` only fetches data
(over WinRM) and calls them. When you add logic that *decides*
something, try to shape it like this: pure function in, unit test
next to it, handler stays thin. In-module tests live in
`#[cfg(test)] mod tests` at the bottom of the file they test —
`model.rs`'s tree-surgery tests and `schema.rs`'s per-step tests are
good examples to imitate.

## 8. Running and testing

```bash
./dev.sh                              # build frontend + run on :9999 (DEV=1)
cd backend && cargo run --bin admindash4          # backend only
cd backend && cargo run --bin admindash4 check    # validate the data file, print counts
cd backend && cargo run --bin admindash4 healthcheck
cd backend && cargo test                          # unit + integration tests
cd backend && cargo test schema                   # just tests with "schema" in the name
```

- `DEV=1` makes the server re-read inlined CSS/JS per request and
  disables asset caching — that's why dev.sh sets it.
- Useful env vars (all in `config.rs`): `PORT` (default 8080,
  dev.sh uses 9999), `DATA_DIR` (default `./data`), `STATIC_DIR`,
  `BIND`, `RUST_LOG` (default `debug`; see RUNBOOK.md "Logging").
- The boot log line is your friend: it prints bind, data dir,
  static dir, schema version and log level. If the schema version
  surprises you, you are running an old binary.

## 9. Your first change (suggested)

1. Add an optional field to a small struct in `model.rs` with
   `#[serde(default)]`; load the seed in a unit test and assert the
   default.
2. Show it somewhere small with Maud.
3. `cargo test`, then `./dev.sh` and look at it.
4. Read the diff of a recent version's changelog
   (`changelogs/CHANGELOG-v0.0.37.md`) to see how changes here are described.

## Where to look in the code

| Topic | File |
|---|---|
| Boot, AppState, top-level routes | `backend/src/main.rs` |
| Every env var | `backend/src/config.rs` |
| Data shapes | `backend/src/model.rs` |
| Store semantics | `backend/src/store.rs` (+ `notes/MEMORY.md`) |
| Migrations | `backend/src/schema.rs` |
| Auth / Viewer / roles | `backend/src/auth.rs` |
| Shell / nav HTML | `backend/src/layout.rs` |
| Error type | `backend/src/error.rs` |
| A small complete app | `backend/src/apps/links/mod.rs` |
| Pure-logic + tests pattern | `backend/src/apps/dnsdhcp/pure.rs` |


