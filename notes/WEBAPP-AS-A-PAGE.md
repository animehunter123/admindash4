# Webapp as a page — template (admindash4 v0.0.27)

Lock's worry, in his own words: the site is working SO WELL and
he is scared to change the code. This template is the answer to
that worry: a new webapp is developed **outside** the dashboard
first, as its own small Axum/Maud/htmx project, and brought in
only when it works — through exactly five places, each one line. (v0.0.28: the
page function moved into its own folder — see place 2.)
Nothing else in the dashboard changes.

> Design decision: five places, no more — and no wide refactor to
> make it one. A page is a route, a handler in `apps/<app>/`, a
> nav row, an icon, and (only if it ships its own TypeScript) a
> frontend entry in `build.mjs`. There is no plugin system, no
> dynamic loading, no registry to learn. A genuinely one-place
> registration would need a page table threaded through `main.rs`,
> `layout.rs` and `apps/` — a wide refactor
> of the working shell for a problem this checklist already solves.
> If a page needs more than these five places, it is not a page —
> it is a redesign, and it gets its own discussion first.

## The five places

### 1. A route — `backend/src/main.rs`, `router()`

```rust
.route("/dns-dhcp-cleaner", get(apps::dnsdhcp::dns_dhcp_cleaner_page))
```

One line, next to the other page routes (`/board`,
`/widgets`, `/links`, `/kanban`, `/buttonboard`). If the page
needs POST endpoints, they go in the page's own module router
(see `backend/src/apps/board/mod.rs` for the router pattern;
panel routers merge in `backend/src/panels/mod.rs`) — not
in `main.rs`.

### 2. A handler — `backend/src/apps/<your-app>/mod.rs`

The handler lives in its own folder under `backend/src/apps/`
(one folder per webapp — see `backend/src/apps/mod.rs`). It takes
the app state + the viewer and returns Maud markup inside the
shared shell. Copy this shape, do not invent your own shell:

```rust
// NOTE (v0.0.27 audit): the shell call below is the real one —
// `layout::shell` takes a `Shell { title, current, search_index,
// async_css }` struct, not a bare title string, and page handlers
// return `Response` (see the shipped example in
// `backend/src/apps/dnsdhcp/mod.rs`).
pub async fn dns_dhcp_cleaner_page(
    State(st): State<AppState>,
    v: Viewer,
) -> Response {
    // Gate first: who may even see this page?
    if !v.logged_in() {
        return section_hidden("DNS/DHCP Cleaner"); // pages.rs helper: a 404 that names Manage
    }
    layout::shell(
        &st,
        &v,
        Shell { title: "DNS/DHCP Cleaner", current: "/dns-dhcp-cleaner",
                search_index: None, async_css: true },
        html! {
            main.wide {
                h1 { "DNS / DHCP cleaner" }
                p.muted { "Your page content goes here." }
            }
        },
    )
    .into_response()
}
```

Rules for the handler:

- **Always render through `layout::shell`** (or the page helper
  your sibling pages use). That is what gives you the nav, the
  theme, the search box placement and the footer for free. A page
  that builds its own `<html>` will look wrong in both themes.
- **Use the shared components** in `layout.rs`
  (buttons, cards, modals, tables) instead of inventing markup.
  Same classes = same look in light and dark, and the same
  behaviour (modal drag/resize, Esc to close) comes along.
- **Gate first, render second.** Decide public / logged-in /
  admin before building any markup. The visibility flags
  (`apps[].visibility`) control the *nav*; the handler controls
  the *route* — both must agree (see "The route rule" below).
- **Fragments over full pages for updates.** A button that
  refreshes part of the page should `hx-get`/`hx-post` to a
  fragment endpoint that returns just that fragment's markup,
  not a whole page. That is the htmx pattern the rest of the
  site uses (see exercise A21–A24 in `notes/exercises/`).

### 3. A nav registration — the `apps` registry

Add one row to the `apps` array in the data file (or seed, for a
page that ships by default). Since v0.0.30 a new page ships
**all off** — hidden until an admin checks at least one box
(the dns-dhcp-cleaner row shipped `navbar_logged_in: true`
while its master flag shipped off, so the row *claimed* "on"
while the nav hid it and the checkbox looked broken; see
[CHANGELOG.md](CHANGELOG.md) §2):

```json
{
  "id": "dns-dhcp-cleaner",
  "name": "DNS / DHCP cleaner",
  "route": "/dns-dhcp-cleaner",
  "visibility": { "homepage": false, "navbar_anon": false, "navbar_logged_in": false },
  "order": 8
}
```

That one row drives the nav, the Manage → Pages & sections
toggles and the active-page highlight. Do not hand-edit nav markup
in `layout.rs` to add a link — the registry is the nav.

The row does NOT put the page in the search index — that is
place 5 below, and most pages do not need it. And the row reaches
existing installs only through a schema step: the seed only
reaches fresh installs, and `default_apps()` only fills an
*empty* `apps` list. An existing install gets the row neither
way — it needs an admin to add it in Manage (Pages & sections
renders from the registry, no code change), or a schema step in
`backend/src/schema.rs` that appends it once (the v10→v11 step
did exactly this for the Button Board row; the v13→v14 step does
it for dns-dhcp-cleaner — copy that pattern, with a test
asserting the migration).

### 4. An icon — `backend/src/layout.rs`, `app_icon(id)`

One match arm:

```rust
"dns-dhcp-cleaner" => "network",
```

Unknown ids fall back to `layout-dashboard`, so this is optional
on day one. Icon names must exist in `frontend/static/icons.svg`
(`scripts/check-icons.sh` fails loudly on a typo).

### 5. Frontend entry — `frontend/build.mjs` (only if the page ships its own TypeScript)

Most pages need no JavaScript of their own (htmx + the shell cover
it — the dns-dhcp-cleaner example has none). If yours does, put the
page script in `frontend/src/apps/<your-app>.ts` and add one line to
the entry points in `frontend/build.mjs`:

```js
myapp: "src/apps/myapp.ts",
```

The bundle lands in `dist/` as `myapp.js`; the page includes it with
`<script src="/static/myapp.js?v={ver}" defer>` (see
`backend/src/apps/copypasta/mod.rs` for the pattern). `app.ts` stays
the shared shell — do not split it to add a page.

Search is not a registration place: the search index covers tree
nodes, user bookmarks, and widget launchers — app pages are not in
it by themselves. A page becomes findable when a tree node links to
it (add the node in the tree editor, or seed one). If the page must
never be found, do nothing: that is the default. (`search_index`
lives in `backend/src/pages.rs`.)

And do not add a search *box* to a new page: it lives only on `/`
and (logged-in) `/buttonboard` — the box is `search_index:
Some(...)` in the `Shell` (top mode renders it in the top-bar
slot, left mode renders the hero in `<main>` — see `pages.rs`
`home()` and `apps/buttonboard/mod.rs` `buttonboard_page()`), and
Manage passes `None` (the v0.0.7 "no search on Manage" rule).

## The route rule (do not get this wrong)

A page is reachable when its `homepage` flag OR that viewer's
navbar flag is set. That is deliberate: "any flag serves" would
let anyone bypass the nav by typing the URL. So:

- Public page: `navbar_anon: true`.
- Logged-in only: `navbar_anon: false`, `navbar_logged_in: true`,
  **and** a login check in the handler.
- Hidden from everyone except admins: handler checks
  `viewer.is_admin()` and the Manage toggles reflect it.

If the handler and the registry disagree, the registry wins in
the nav and the handler wins on the URL — a user will see a link
that 404s, or no link to a page that exists. Check both.

## Development order (the safe way)

1. **Standalone first.** Build the webapp as its own tiny
   project (`cargo new`, one Axum server, Maud templates) using
   the exercises in `notes/exercises/` as the pattern
   (Track A, exercises 25–28 build exactly this shape). Prove it
   works on its own port.
2. **Copy the page function in.** One file (or one module) at a
   time. Do not move its data model into `admindash4.json` yet —
   keep its state in memory or its own file until the page is
   proven inside the dashboard.
3. **Wire the five places.** Route, handler, apps row,
   icon, frontend entry if needed. Run `cargo test`, run the
   frontend build, open the page logged out and logged in.
4. **Move the data in (only if it needs to be).** If the page's
   data belongs in the single JSON file, add a top-level key and
   a schema migration step (`backend/src/schema.rs`) — never
   silently change the shape of an existing key. Bump
   `schema_version` by exactly one per step.
5. **Checklist before calling it done:**
   - [ ] Page renders in top mode and left mode.
   - [ ] Page renders logged out and logged in (and the gate
         behaves — 404 or login redirect, not a crash).
   - [ ] Light theme and dark theme both readable.
   - [ ] Backups still restore (the new key survives a
         backup → mutate → restore round-trip).
   - [ ] `cargo test` passes; `npm run build` passes.
   - [ ] The new page is in the operator guide's page list
         (or the change is small enough that it does not need
         to be).

## Testing a new page

- Unit-test the pure parts (`cargo test` in `backend/` — the
  template's `dns_check_fragment` is pure, so its tests assert on
  the fragment with no server).
- `cargo build` in `backend/` BEFORE any smoke test that spawns
  the binary (the v0.0.8 stale-binary trap: `cargo test` alone
  does not rebuild `target/debug/admindash4`).
- `npm run build && npm run typecheck` in `frontend/`.
- A browser harness copied from
  `frontend/tests/buttonboard-modal.test.mjs` (real Chromium, temp
  `DATA_DIR`, 200 logged in / 404 logged out, form posts and the
  fragment lands).
- Smoke URLs: `/` 200, your page 200 logged in, and
  `/api/search-index` 200.

## Worked example: dns-dhcp-cleaner (full page since v0.0.28)

The candidate Lock named. In v0.0.27 the shipped example was
deliberately smaller than the first sketch: a page listing three
stale DHCP leases, each with a **Check** button (one POST
endpoint, `/dns-dhcp-cleaner/api/check`, that reports whether
the hostname still resolves — "still live, do not remove" or
"stale, safe to remove"). The check was read-only on purpose:
wiring a real clean-up (removing the DHCP reservation) was the
follow-up the template left out.

In **v0.0.28 the stub became the real thing** — the full
DNS/DHCP Cleaner page, and the worked example of a complete
webapp in `apps/dnsdhcp/`: an 11-step page with its own Settings
section, a `dns_dhcp` section in the single JSON store
(`model.rs` type + `store.rs` field + `main.rs` section view +
schema step v16→v17), a background-job pattern for long steps,
a dry-run + confirm flow for the one mutating step, and a
TypeScript island (`frontend/src/apps/dnsdhcp.ts`, bundled as
`dist/dnsdhcp.js`). See `notes/DNS-DHCP-CLEANER.md` for the
full guide — it is the reference for "my page needs stored
config, background jobs, and a mutating action with a confirm".

That maps to exercises A23 (list + fragment) and A24 (form POST)
— build those first, then follow the five places above. The
small standalone example is still copy-pasteable:
`notes/templates/webapp-as-a-page/dns-dhcp-cleaner.rs` keeps the
v0.0.27 minimal shape (in-memory seed list, one check endpoint)
— start a new page from the minimal
`notes/templates/webapp-as-a-page/hello-webapp.rs` instead, and
reach for the full cleaner only when your page needs stored
config or background work. Moving data into the store (a field
on `AdmindashData` in `store.rs` + a section type in `model.rs`
+ a line in `AppState::open` in `main.rs`) is exactly what the
cleaner did — the guide above shows how. A second file under
`data/` is the middle path for **ephemeral** data only
(`data/trash.json` is the pattern since v0.0.30 — short-lived
undo entries with a TTL, not user data) — note `backup.rs`
snapshots every file directly under `data/`, so a file there IS
backed up and a subdirectory is not. Durable user data belongs
in the single JSON file (the old `widget_history.rs` second
file was merged into it in v0.0.28 — do not copy that pattern).

The shipped, tested code is `backend/src/apps/dnsdhcp/mod.rs`
(page + API routes + gates + jobs) and
`backend/src/apps/dnsdhcp/pure.rs` (the pure comparison logic).
The exact wiring (route in `main.rs`, apps row in `store.rs`
`default_apps()` + the seed, icon in `layout.rs` `app_icon`, and
the v13->v14 migration step that appends the row for existing
installs) is in `notes/CHANGELOG.md` §3.

> Testing note (from the v0.0.27 stub, kept for the template
> file): this sandbox's DNS resolver answers every name (even
> `.invalid`), so the live check proves only the "still live"
> branch here; the "stale" branch fires on NXDOMAIN on a real
> LAN. Do not "fix" it by faking a DNS failure. The full
> cleaner does not use that check at all — its tests run against
> the fake WinRM executor (`AD4_CLEANER_FAKE_WINRM=1`).

## What not to do

- Do not add a page by editing `layout.rs` nav markup directly.
- Do not add a second data file "just for this page" without
  discussing it — the one-file rule exists so backups stay
  trivial.
- Do not copy a whole other project's frontend in (no WASM, no
  heavy dependencies — the first-paint budget is the whole point
  of this dashboard).
- Do not widen a gate to make testing easier and forget to put
  it back. Test the gate as a visitor.

## Autofocus rule for new modals (v0.0.33, one override v0.0.34)

Every "New …" modal must autofocus on its first sensible field
when it opens — Title, Label, Name, Username, or the
equivalent. The rule is shared, not per-modal: `focusDialogFirstField()` in
`frontend/src/app.ts` focuses an `[autofocus]` field first, else
the first visible field, and it is called from the `#modal-body`
`htmx:afterSwap` branch (which is how most modals open) and
from `editNodeFromSearch`, plus the `#widget-form` branch.

Why shared: before v0.0.33 the shared `#modal` was shown by the
`afterSwap` handler calling `showModal()` directly, never via
`openDialog`, so its forms never got `openDialog`'s first-field
rule — that is why Widgets "New widget" opened on the Body
field and Kanban's New-card modal opened on a button. If your
new page opens a creation modal through the shared `#modal`,
focus comes free; if it opens its own dialog, call
`focusDialogFirstField()` after showing it.

Exceptions, deliberate and documented: always-visible inline
forms (Manage tree Rename/Clone, Manage Add shortcut) focus
nothing — focusing them would swallow the global shortcuts;
Kanban "Add column" inline focuses nothing for the same
reason; the Login modal focuses Username and the Confirm modal
focuses Cancel. **v0.0.34 override:** a new CopyPasta NOTE
focuses its Contents field (`#cp-new-content`), not Title —
the modal's whole point is typing free text, so the body is
the first field that matters (file rename still focuses
Title). The full table of every modal and its focus target is
in the v0.0.34 entry of [CHANGELOG.md](CHANGELOG.md)
("Autofocus table — updated").

## Search + tag autocomplete patterns for new pages (v0.0.34)

- **Page search:** if your page lists things (cards, widgets,
  notes), add a filter that matches title + contents + tags
  and lets Enter jump to the first match (scroll + highlight
  + open). See `#kb-search` (Kanban), `#ad4-widget-search`
  (Widgets), `#cp-search-btn` + `#cp-search-wrap`
  (CopyPasta). Do NOT steal `/` — the global search box
  owns it on every page. Esc clears and restores.
- **Tag fields:** do not hand-roll autocomplete. Reuse
  `window.Ad4TagAutocomplete.attach` in
  `frontend/src/app.ts` (`TagAutocompleteOptions`: `format`
  "hash"/"bare", `separator`, `single`, `onPick?`). List on
  focus AND click, narrow as you type, Enter/Tab picks,
  free text still allowed on no match. Tag pool comes from
  the DOM + cached `GET /api/search-index`.
- **Page-local `n`:** if your page has a "New …" action,
  `n` may open it (Kanban, Widgets) — capture phase +
  `stopImmediatePropagation`, bare `n` only, guarded against
  typing/modal/modifiers, gated on the page's pathname so it
  never leaks onto the board's `n`.

## One-row subnav pattern (v0.0.35)

A subnav (`display: flex; flex-wrap: wrap`) must stay exactly
one row at desktop width, with every panel closed AND open.
Never put a toggled panel in the subnav flow as a full-width
row (`flex: 1 1 100%`): it adds a second row even when closed,
because author `display: flex` beats the UA stylesheet's
`[hidden] { display: none }` — that was the CopyPasta bug in
v0.0.34 (two rows at 1440px from first paint, three at 360px).
Instead, make the panel a **popover over an overlay**:

- The toggle button sits in the button group; the panel is a
  child of that group (NOT of the subnav), so it is out of the
  subnav flow entirely.
- The group gets `position: relative`; the panel is
  `position: absolute; top: calc(100% + 6px); right: 0;
  width: min(420px, calc(100vw - 16px))` with surface
  background, border, radius and shadow — it overlays the
  content below and never pushes it or wraps the subnav.
- Reinforce hidden: `#cp-search-wrap[hidden] { display: none; }`
  (the v0.0.31 lesson — `[hidden]` loses to any author
  `display` rule, so say it explicitly next to the rule).
- Close on outside click with a `document` `mousedown`
  handler (like the filter dropdown), Esc clears + closes +
  refocuses the toggle button. Same pattern as
  `.cp-filter-menu` — a popover, never a row.

Reference: `#cp-search-btn` + `#cp-search-wrap` (CopyPasta,
`frontend/src/apps/copypasta.ts`, `frontend/src/styles/app.css`),
harness `frontend/tests/copypasta-subnav-one-row.test.mjs`.

## LocalStorage toggle pattern (v0.0.36)

Every view control on a webapp page — toggles, selects, view
modes, per-page, sort, filters — must stick per browser, so an
anonymous visitor's setting survives a refresh exactly like a
logged-in user's server-persisted one does. The rule for the
whole app: **logged in → the server value wins; anonymous →
localStorage wins.** Never let localStorage fight the server:
the restore skips logged-in users entirely (the server renders
their saved prefs), and the save writes localStorage only when
anonymous (or writes both: the server POST for logged-in users,
localStorage for anonymous ones — see `saveBoardPrefs`).

- **Keys are namespaced per page** (`eu_board_*`,
  `ad4_widget_search`, `ad4_kb_search`, `ad4_rs_tag_filter`,
  `cp_filter`, `cp_view`, `cp_preview`) — one key per control,
  never a shared blob, so a stale value for one control cannot
  poison the others.
- **Restore on load, before first paint matters:** apply the
  saved value to the controls first (so the page never flashes
  the old values), then re-run the filter / re-fetch the list in
  that view. A restored value the control does not offer (a stale
  per-page size) falls back to the rendered value — never leave
  a select blank.
- **Clearing clears the save:** Esc on a search box clears the
  text AND removes the key, so the next load does not resurrect
  a query the user deliberately cleared.
- **What is NOT persisted, and why:** transient query text that
  lives in a popover or a row that clears on close (the board
  search, the CopyPasta search popover) — a restored query would
  filter the list with no visible search box open. Form inputs
  for a run (RemoteShell pickers, cleaner Step 0 drafts) are not
  view settings. Per-step result filters on the cleaner are
  transient table filters. The full audit table is
  [CHANGELOG.md](CHANGELOG.md) §9; the harness is
  `frontend/tests/localstorage-toggles.test.mjs` (set → reload →
  still applied, anonymous AND logged in).

## Status badges go in the instructions, not the subnav (v0.0.36)

A subnav carries controls only — never live status text. The
CopyPasta "Total Size / Disk / Live updates" badges lived in
`#cp-subnav` and made it wrap; in v0.0.36 they moved into the
`p.muted #cp-instructions` paragraph below the subnav, keeping
the same element ids so the live updates keep working. A new
page puts its status lines in the same instructions paragraph
and keeps its subnav to one row of buttons.
