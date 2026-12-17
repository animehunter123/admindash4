# admindash4 v0.0.68 — Sync toggle + force-sync icon, hidden login hints, Sync navbar follows the Cleaner, Cleaner before Sync, search-result icons

Schema **v34 → v35**, one migration (`ad4_v34_to_v35` in
`backend/src/schema.rs`). It only renumbers the webapp
registry `order` fields so the DNS/DHCP Cleaner sits before
Sync; no new fields. A v0.0.67 copy refuses v35 data, as
mixed versions always have — upgrade every syncing copy.
**JSON is still the default storage**; sync and SQLite mode
are otherwise untouched.

Cargo: **358 passed** (356 baseline + 1 new test, counted in both lib and bin suites), 0 warnings.
Frontend: build + `tsc --noEmit` clean. New harness
`frontend/tests/v068-items.test.mjs` in real Chromium
against two real server processes covers all five items
(see the delivery note for the full battery counts).

**Heads-up, one visible change:** while Enable Sync is off,
the Sync entry no longer appears in the navbar at all (it
used to show greyed to admins). That is item 3 below —
Sync now behaves exactly like the DNS/DHCP Cleaner. The
Sync page itself is still at `/sync` (admin-only) and
linked from Manage, and it now has its own on/off checkbox
at the top.

## Reading order — smallest change first

1. **Webapp order** (`model::NAV_APP_ORDER`, one constant;
   `store::default_apps`; the v34→v35 renumbering) — the
   Cleaner moves ahead of Sync.
2. **Hidden login hints** (`auth.rs` `login_markup` +
   `login_fragment`) — two render spots commented out, the
   text kept in `i18n/catalog.json`.
3. **Sync navbar visibility** (`layout::nav_apps`, one
   filter line next to the Cleaner's) — off means absent.
4. **Sync toggle + force-sync icon** (`sync.rs`
   `admin_toggle` + the badge row, `frontend/src/pages/sync.ts`,
   `panels.css`) — two controls, one flag; one icon, the
   existing check.
5. **Search-result icons** (`pages.rs` search index `i`/`ci`
   keys, `frontend/src/search.ts` render, `app.css`
   `.res-main` / `.res-icon`) — a fixed slot at the end of
   the line.

## 1. Sync page top: on/off checkbox + force-sync icon

Beside the status badge there is now a **Sync on/off**
checkbox. It flips the *same* single `enabled` flag in
`data/sync/config.json` as Manage → Site settings →
Enable Sync (`SyncCore::set_enabled`) — there is no second
setting to drift. Tick it here and Manage shows it ticked;
untick it in Manage and this box shows unticked. Changing
it submits immediately (a plain form POST to
`/admin/sync/toggle`, admin-only like the page; without
JavaScript a small button appears to apply it).

Next to it, a round **sync icon** forces a check right now
instead of waiting for the automatic interval (5 seconds
by default). It is not a second sync path: it posts to the
same `/admin/sync/now` handler as the "Check peers now"
buttons, which runs the same `run_cycle`. States:

- **Greyed/disabled** while sync is off, or on but not set
  up yet (no token or no peers) — its tooltip says which.
- **Spinning + disabled** while the check runs, so a double
  click cannot queue a second cycle.
- The result lands where it always did: the banner after
  the redirect ("Check finished: …") and the badge colour.

Verified with two copies polling every 300 seconds: edit
on A, click the icon on B, B has the edit immediately.

## 2. Default-accounts / Windows auto-login hints hidden

The paragraphs Lock quoted — "Default accounts live in
data/admindash4.json (admin / admin, …)" and "Windows
auto-login is not configured on this server yet…" — no
longer render anywhere in the browser. Every render site
was grepped:

- the `/login` page (`auth.rs` `login_markup`) — both
  paragraphs (default accounts + configured/not-configured
  Windows note) are commented out, with the original lines
  kept in the comment;
- the login modal fragment (`login_fragment`) — its hint
  kept only "Press \ again or Esc to close." (new key
  `chrome.login_hint_short`); the Windows sentence is gone
  from the browser.

The text itself stays in the source, as asked: keys
`auth.default_accounts`, `auth.sso_configured_note`,
`auth.sso_not_configured_note` and `chrome.login_hint` are
unchanged in `i18n/catalog.json`, so re-showing a hint is
putting its render line back. The default accounts, the
auto-login behaviour and `/auth/whoami`'s reason field are
unchanged. The login page/modal otherwise look and work
exactly as before — no empty gap where the text was.

## 3. Sync navbar entry follows the Cleaner

The bug: with Enable Sync unchecked *and* all four Sync
visibility boxes unchecked, Sync still appeared in the
navbar (greyed, for admins — v0.0.67 did that on purpose).
The DNS/DHCP Cleaner correctly did not appear in the same
state, because `layout::nav_apps` filters it out entirely
while its master switch is off.

Sync now gets the identical filter, one line next to the
Cleaner's: **while Enable Sync is off, there is no Sync
navbar entry for anyone, whatever the four boxes say.**
With sync **on**, the boxes decide exactly as for every
other webapp: all-off shows a greyed row to admins only,
Navbar Logged-in shows it to logged-in users, Navbar
Logged-out shows it to visitors, and so on — the same
matrix as the Cleaner with its master on. `/sync` itself
stays admin-only regardless of the boxes (it displays the
token), and while sync is off you reach it by address or
from Manage — where the new on/off checkbox (item 1) is
the quick way back on.

## 4. Webapp order

Default order is now exactly: **Button Board, CopyPasta,
Message Board, Widgets, Kanban, RemoteShell, Links,
DNS/DHCP Cleaner, Sync, Manage** — both navbar modes,
greyed/hidden entries keeping their place. The v34→v35
migration renumbers the stored `order` fields once (unknown
webapps keep their relative order after Sync, visibility
untouched); afterwards the order is still yours to
rearrange in Manage or by dragging.

## 5. Search results show the item's icon, at the end

Search result rows now carry the item's icon in a fixed
slot at the **end of the line**, so the left edge (title,
path, tags) stays clean and symmetrical. The mechanism,
carefully:

- The search index (`pages.rs`) adds `i` (Lucide name) or
  `ci` (custom uploaded image) per entry — custom wins,
  same precedence as the navbar, and only values passing
  the navbar's own validators ride the index. Widget /
  navitemjs items with no icon of their own get the
  navbar's `zap` fallback, so search shows what the navbar
  shows.
- The row (`search.ts` + `app.css`) is now
  `[ .res-main | .res-icon ]`: everything that was a flex
  item of `.res` (title, iframe badge, URL/comment lines,
  chips, secret) moved into `.res-main`, which wraps with
  the same gap and baseline alignment as before. The icon
  slot is a fixed 1.25rem sibling rendered on **every**
  row — empty when the item has no icon — so icon and
  no-icon rows share the same content width, the same
  right edge and the same height; no text shifts. On a
  two-line row the icon is vertically centred.
- The hover pencil now overlays that same end slot
  (centred on it, with a background) instead of reserving
  its own right padding, so editable rows align with the
  rest and nothing moves on hover.
- Keyboard navigation, highlighting, click targets and
  row heights are unchanged (the row is still one
  link/button; the slot is inside it, `aria-hidden`).

There is exactly one search-results dropdown in the app —
the `#search-wrap` / `#results` component — and it is the
same component in left-nav hero mode, top-nav mode and on
ButtonBoard (app.ts moves the one node), so all of them
get the icon. The other search boxes (Message Board,
Widgets, CopyPasta, RemoteShell, Manage filters) filter
lists in place; they have no results dropdown to change.

## Schema v34 → v35

One migration, idempotent, unknown fields preserved:
renumbers webapp `order` to Lock's sequence (Cleaner
before Sync), re-sorts the apps array to match, and puts
back an all-off Sync row if a hand-edited file lost it.
Visibility, names and routes are never touched. Backup /
restore, history, undo and sync carry the renumbered order
like any other dataset change. The seed file still ships
at its old schema and migrates up on first boot, as in
previous rounds.

## Try first

1. With Sync unticked in Manage, reload: no Sync entry in
   the navbar (same as the Cleaner). Open `/sync` by
   address, tick **Sync on/off** at the top — Manage →
   Site settings shows Enable Sync ticked too.
2. Edit something on another copy, then click the round
   sync icon on this copy's Sync page: it should arrive
   immediately, badge green.
3. Open `/login` (and the `\` login modal): no
   default-accounts or Windows auto-login hint text.
4. Check the navbar order ends … Links, DNS/DHCP Cleaner,
   Sync, Manage (tick their visibility boxes if hidden).
5. Search for a mix of items with and without icons, in
   left-nav and top-nav mode: icons sit at the right end,
   every row's right edge lines up, ArrowDown/Enter and
   the hover pencil still work.

## Not verified in the sandbox

Real Docker/nginx hosts and LAN peers (sync verified as
localhost processes, force-sync included); Firefox by eye
(the sandbox is Chromium); the search icon slot at Lock's
exact width/zoom and in every theme by eye (measured in
Chromium at 1440/800, left + top nav, admin + anonymous);
more than two syncing copies this round. The My Bookmarks
per-user vs admin-only decision is still open and still
not implemented either way; the database migration path
(section storage vs relational tables) is still unchosen
and no migration work was done.
