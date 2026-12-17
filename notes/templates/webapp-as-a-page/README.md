
# Template: webapp-as-a-page

A minimal skeleton for adding a new app page to admindash4, in the
shape described by [`../../WEBAPP-AS-A-PAGE.md`](../../WEBAPP-AS-A-PAGE.md).
This is a **skeleton, not a working app** — every file has TODO
placeholders where your app's real content goes.

## How to copy it

Pick a short lowercase id first (it becomes the URL, the bundle
name and the apps-row id — e.g. `mything`):

```bash
APP=mything
mkdir -p backend/src/apps/$APP frontend/src/apps
cp notes/templates/webapp-as-a-page/module.rs.txt  backend/src/apps/$APP/mod.rs
cp notes/templates/webapp-as-a-page/page.ts.txt    frontend/src/apps/$APP.ts
cp notes/templates/webapp-as-a-page/page.css.txt   frontend/src/styles/$APP.css   # or append to an existing stylesheet
cp notes/templates/webapp-as-a-page/test.mjs.txt   frontend/tests/$APP.test.mjs
# then replace every TODO / `mything` placeholder with your app's name
```

## Then wire the five places (checklist from the guide)

1. `backend/src/apps/mod.rs` — add `pub mod mything;`
2. `backend/src/main.rs` — add `.merge(apps::mything::router())`
   **before** `.fallback(unknown_route)`.
3. Data (only if stateful) — shape in `model.rs`, field in
   `store.rs`'s `AdmindashData`, section line in
   `AppState::open`, schema step only if stored values must change.
4. `frontend/build.mjs` — add `mything: "src/apps/mything.ts"` to
   the JS entry points (and the CSS entry if you made a stylesheet).
5. Visibility — the apps row is seeded/edited in Manage → Page &
   sections; gate the page on the viewer
   (`app_visibility(id).reachable_for(...)`), and add a `PanelDef`
   in `backend/src/panels/mod.rs` only if it belongs on the home page.

## Files in this template

| File | Becomes | Contains |
|---|---|---|
| `module.rs.txt` | `backend/src/apps/<app>/mod.rs` | Router, a gated page handler through `layout::shell`, one fragment endpoint, one form POST demonstrating the Form/415 rule, gate + render unit-test stubs |
| `page.ts.txt` | `frontend/src/apps/<app>.ts` | Bundle entry: EUConfirm-guarded delete, Ad4Undo from response headers, Ad4Toast feedback — the shell-global patterns |
| `page.css.txt` | a styles entry or an existing stylesheet | Namespaced class skeletons (`.mything-*`) using the theme variables |
| `test.mjs.txt` | `frontend/tests/<app>.test.mjs` | Harness skeleton: random port, server spawn, wait-for-health, one page assertion, cleanup |

## Rules the skeleton follows (keep them)

- Deletes go through the trash and return the undo headers.
- No new modal/toast/confirm — use `EUConfirm`, `Ad4Toast`, `Ad4Undo`.
- Pure decision logic goes in functions the Rust unit tests can call
  without a server (the `dnsdhcp/pure.rs` pattern when it grows).
- Placeholder names only (`example.local`) in examples and tests.


