
# Webapp as a Page — wiring an "app" end to end (v0.0.38)

admindash4 grows by adding **apps**: self-contained pages (Kanban,
CopyPasta, RemoteShell, the DNS/DHCP Cleaner…) that live inside the
one binary and the one shell. This guide is the pattern, end to
end. A copyable skeleton lives in
[`templates/webapp-as-a-page/`](templates/webapp-as-a-page/README.md).

The smallest real example is `backend/src/apps/links/mod.rs`
(~150 lines). The most recent full example is the DNS/DHCP Cleaner
(`backend/src/apps/dnsdhcp/`), which was built by following this
very pattern.

## The five places you touch

### 1. The backend module — `backend/src/apps/<name>/mod.rs`

One folder per app. Declare it in `backend/src/apps/mod.rs`:

```rust
pub mod mything;
```

The module owns its routes via a `router()` function:

```rust
pub fn router() -> Router<AppState> {
    Router::new()
        .route("/mything", get(page))
        .route("/api/mything/items", get(list).post(create))
}
```

Handlers follow the house shape (see the Rust onboarding guide):
`State(st): State<AppState>`, a `Viewer` for auth, `Form<T>` or
`Json<T>` extractors (pick deliberately — the 415 rule), and
`Result<_, AppError>`.

### 2. Route registration — `backend/src/main.rs`

Merge the app's router into the top-level `router()`:

```rust
.merge(apps::mything::router())
```

Order matters for one thing only: `.fallback(unknown_route)` stays
**last**. Anything registered after the fallback is unreachable.

### 3. Data — a section of the single file (only if you need state)

Apps do not get their own files. If the app persists anything:

1. Add the shape to `backend/src/model.rs` (serde defaults on every
   field).
2. Add a field to `AdmindashData` in `backend/src/store.rs`.
3. Add a `JsonStore::section(...)` line and an `AppState` field in
   `backend/src/main.rs` (`AppState::open` — its doc comment is the
   recipe).
4. Add a **schema step** in `backend/src/schema.rs` only if old
   files need stored *values* reshaped (adding a section with serde
   defaults usually doesn't — the v16→v17 cleaner step exists
   because the section needed seeded placeholder content, not just
   an empty default).

Stateless apps (Links) skip this entirely.

### 4. The page — shell, subnav, visibility

Render the full page through the shell:

```rust
async fn page(State(st): State<AppState>, v: Viewer) -> Result<Markup, AppError> {
    // gate first (below), then:
    Ok(layout::shell(&st, &v,
        Shell { title: "My Thing", current: "/mything", search_index: None, async_css: false },
        body_markup))
}
```

- `Shell.current` is the request path; the nav highlights the
  matching app link from it.
- **Subnav:** pages with sections copy the Manage "On this page"
  pattern — a sticky mini-navbar of anchor links
  (`data-manage-nav` attributes + the matching section ids), as the
  cleaner does (`#ddc-connect`, `#ddc-steps`, …). Kanban's board
  tabs are the same idea used for state switching instead of
  anchors.
- **Visibility / gating is three layers — use all that apply:**
  1. The **apps row** (`AppEntry` in `data.apps`, edited in Manage
     → Page & sections): navbar-anon / navbar-user / homepage /
     enabled. Page handlers gate on the *viewer in front of them*
     (`app_visibility(id).reachable_for(...)`), so an app that is
     logged-in-only 404s (or redirects to the login flow) for
     anonymous visitors **by URL too**, not just in the nav.
     `AppState::app_reachable` (any-column-on) is for API endpoints,
     not pages.
  2. **Role gates** in the handler (`v.is_admin()`, `v.can_edit()`,
     `v.logged_in()`) for what the page *does*.
  3. App-specific master switches when the app is sensitive — the
     cleaner's `ad.ad_tools_enabled` master flag is the model:
     fail closed, default off, settable from Manage because the
     app's own page is hidden while it's off.
- **Home panel (optional):** to appear on the home page, add a
  `PanelDef` to `panels/mod.rs`'s `REGISTRY` and a
  `render_panel` fragment + `GET /panels/<id>` route. Home renders
  panels **inline** in the first response (`pages::home` calls
  `render_panel` directly); the `/panels/<id>` endpoint exists for
  later htmx swaps. `panels::enabled` enforces the homepage flag
  and ordering — do not re-implement it.

### 5. The frontend bundle

- Add `frontend/src/apps/<name>.ts` (or `src/pages/<name>.ts` for a
  Manage-style page) and an entry point in `frontend/build.mjs`'s
  `jobs` list. The bundle name is the file's key in `entryPoints`.
- Load it from your page's markup (a `<script src="/static/<name>.js">`
  alongside the shell's own tags — look at how an existing app page
  does it in its module).
- CSS goes in one of the four existing stylesheets, or a new entry
  point in the same `build.mjs` jobs list if the app is big.
- Use the shell globals instead of inventing new ones:
  `EUConfirm`, `Ad4Toast`, `Ad4Undo` (see the TypeScript onboarding
  guide §3). If your app deletes things, stash via the trash and
  return the undo headers so `Ad4Undo.fromResponse` just works.

## Tests — the app is not done without them

- **Rust unit tests** in the module (`#[cfg(test)] mod tests`) for
  pure logic and gate decisions; extract pure logic into its own
  file (the `dnsdhcp/pure.rs` pattern) when there's real logic.
- **A frontend harness** in `frontend/tests/<name>.test.mjs` —
  jsdom for bundle behavior, or a real-browser suite (spawn the
  server on a **random** port, drive headless Chromium) for
  end-to-end flows. The header comment states what it guards.
- **Playwright** specs in `frontend/tests-playwright/` when the
  flow is a core user journey.
- After a schema step: `backend/tests/migrator_compat.rs` must
  still pass — old backups are the compatibility contract.

## Checklist

```text
[ ] backend/src/apps/<name>/mod.rs + `pub mod` in apps/mod.rs
[ ] .merge(apps::<name>::router()) in main.rs (before the fallback)
[ ] model/store/AppState section + schema step (only if stateful)
[ ] page through layout::shell, Shell.current set, subnav if sectioned
[ ] apps-row visibility + role gates (+ master switch if sensitive)
[ ] home PanelDef + /panels/<id> (only if it belongs on home)
[ ] frontend bundle entry in build.mjs + <script> on the page
[ ] deletes go through the trash (undo toast works)
[ ] cargo test + a frontend/tests harness + typecheck clean
[ ] VERSION-facing docs updated (README feature table, this folder)
```

## Anti-patterns this codebase has already paid for

- **A visibility flag nobody reads.** The cleaner once had a
  "Shown on Homepage" checkbox flipping a flag no panel read, and
  ButtonBoard had the same class of bug. If you add a toggle, wire
  the reader in the same change and test the reader.
- **Checking "the app is on" for a page.** Pages gate on the
  viewer; APIs gate on any-on. Mixing them leaks logged-in-only
  pages to anonymous URLs (or locks out legitimate API calls).
- **Posting the wrong content type** to a `Form<T>` handler → 415
  and a silent no-op save. Match the extractor (RUNBOOK.md §6).
- **Selecting the sidebar's copy of a shell element while in top
  nav mode.** Scope selectors by `body.nav-top` (the v0.0.16
  user-menu bug).

## Where to look in the code

| Piece | File |
|---|---|
| Smallest complete app | `backend/src/apps/links/mod.rs` |
| Panel registry + rules | `backend/src/panels/mod.rs` (header is the recipe) |
| App module registry | `backend/src/apps/mod.rs` |
| Visibility model | `backend/src/model.rs` (`AppEntry`, `AppVisibility`), `main.rs` (`app_visibility`) |
| Shell signature | `backend/src/layout.rs` (`Shell`, `shell`) |
| Full modern example | `backend/src/apps/dnsdhcp/` + `notes/DNS-DHCP-CLEANER.md` |
| Skeleton to copy | `notes/templates/webapp-as-a-page/` |


