# admindash4 v0.0.71 — search filter row, tree icon editor, tree-drag fix, divider rows

Schema **stays v35**, no migration. **JSON is still the
default storage**; sync and SQLite mode are untouched, and
the v0.0.70 exclusive `DEFAULT_SITE_BOARD` model is
unchanged except that search now defaults its filter to
that tree. The two open decisions (My Bookmarks per-user
vs admin-only, migration A vs B) are still open and still
not implemented either way.

Cargo: **364 passed** (360 at the v0.0.70 baseline; +4 new:
divider autosort segments, partial-order merge, and two
more around them), 0 failed. Frontend: build +
`tsc --noEmit` clean. New harness
`frontend/tests/v071-items.test.mjs` (**42 checks, all
pass**) in real Chromium against three real server
processes (`DEFAULT_SITE_BOARD=Tree1`, unset, and a
minimal seed for the exact clone-then-drag reproduction).
Full battery, working tree and again from the extracted
zip built from scratch: node harnesses **195/211**
(working tree) and **194/211** (extracted zip) after
rerunning the failures — baseline 193/210, and the
persistent failures are exactly the baseline's 17
(`v052-visibility-banner` is flaky between runs),
Playwright **58 passed / 24 failed / 5 did not run** in
both, the identical failure set as the baseline. One existing harness expectation changed,
documented below. Home page 753,257 bytes anonymous /
820,087 logged in (`DEFAULT_SITE_BOARD=Bookmarks` smoke,
same method as v0.0.70; growth is the filter row code,
divider rows and new i18n copy). Smoke: every page 200,
with the expected 303s (`/links`, `/admin/tree`, `/sync`
anonymous).

## Reading order — smallest change first

1. **Wording** (`docker-compose.yml`, `notes/SYNC.md`,
   `notes/RUNBOOK.md`, i18n `admin.dsb_*`) — recreate, not
   restart, for env changes (item 5).
2. **Partial-order merge** (`model.rs`
   `merge_partial_order` + tests) — the whole item 3 fix
   in one small function; `admin.rs` `trees_reorder` and
   `apply_app_order` call it.
3. **Divider model** (`model.rs` — autosort segments,
   `divider_label`, duplicate-title exemption;
   `bookmarks.rs` `sorted_level`) — dividers stop moving.
4. **Divider rows** (`layout.rs` `menu_item`,
   `bookmarks.rs` `my_menu_item`, ButtonBoard grid +
   folder modal, Links; CSS `.sep-row` / `.sep-line` /
   `.sep-label`).
5. **Tree icon editor** (`layout.rs` `icon_picker_tree`,
   `admin.rs` rename form/POST, `trash.rs` undo,
   ButtonBoard heading icons, app.ts toggle).
6. **Search filter** (`layout.rs`
   `search_default_tree_key`, `frontend/src/search.ts`
   filter state + pill row, CSS `.res-filter*`).

## 1. Search results filter row (ALL / per tree)

The results dropdown gains one compact sticky pill row at
its top: **ALL** plus one pill per searchable tree, each
with its match count. The result rows below are untouched
— same heights, highlight, icon slot, keyboard flow.

**Design, and why not a hover flyout:** the row lives
*inside* `#results` in both navbar modes. In top mode the
dropdown already hangs absolutely below the search pill,
so the strip only grows the dropdown downward — the bar's
height and layout never change (measured in the harness).
In left mode it is simply the first row of the in-flow
hero panel. A hover flyout would hide the filter until
hover, which is worse for mouse and keyboard alike; the
strip costs about 40px only while results are open. Many
trees scroll the row sideways instead of wrapping it
taller, and it sticks while ArrowDown scrolls rows under
it (selected rows get `scroll-margin-top` so they never
park underneath it).

**Default:** the server stamps the default on the input
(`data-search-default-tree`). `DEFAULT_SITE_BOARD` naming
an existing tree defaults the filter to **that tree**;
unset/empty/unmatched defaults to **ALL** — search has
followed the whole navbar since v0.0.39, and silently
hiding Tree1/Tree2 results on a copy with no env var
would read as broken search. (The home-page ButtonBoard
keeps its Bookmarks-only rule; that is a board choice,
not a search choice.) If the named tree has no entries in
this viewer's index (logged-in-only tree, anonymous
viewer), the filter falls back to ALL — it can never widen
what a viewer may find.

**Mechanics:** filtering is purely client-side over the
existing index — entries already carry their tree mark
(`tr`), so the index does not grow by a byte. Pill options
come from the entries actually in this viewer's index, in
registry order, labeled from the breadcrumb: anonymous
viewers see only public trees, the scope toggle narrowing
the index narrows the pills with it, each My Bookmarks
list gets its own pill, and a tree with nothing searchable
has no pill. The row renders only when more than one tree
is searchable. Counts are over **all** matches, and
filtering happens **before** the 40-row cap, so a pill
never understates its tree and matches ranked below 40 in
ALL are not lost. A query with matches only in other
trees keeps the box open with the pill row and a "No
results in {tree}" line, so ALL is one click away; no
matches anywhere keeps the old no-box behavior. The
empty-query history list filters the same way.

**Persistence:** a pill click is remembered for the tab
session only (`sessionStorage`, stored with the server
default it was chosen under). A fresh browser/session
always starts on the env default, and changing the env
var invalidates a remembered choice instead of fighting
it. Clicking a pill never steals focus or the text
selection from the search box; the pills are real buttons,
so Tab + Enter works too.

One bug found by the harness and fixed in the same round:
clicking a pill re-rendered the list, and the document
click-outside handler then saw a *detached* click target,
concluded the click was outside, and closed the box. The
pill handler stops propagation and the outside handler
ignores detached targets.

## 2. Tree rename modal: Edit tree icon

Hovering a top-level tree and clicking the pencil opened
"Rename the … tree" with no way to edit the tree's icon —
it could only be picked when the tree was created, then
never changed. The modal now has an **Edit tree icon**
button (showing the current icon) that expands the shared
Icon editor *inside* the modal, preselected with the
current icon, so an unsaved name/autosort edit is never
thrown away by opening it. The icon saves in the same
Rename submit, and the Undo toast restores the old icon
with the old name and autosort.

The picker is Lucide-only, no upload row: a tree entry
stores an icon *name* and has no custom-image field. (The
new-tree modal used to show the upload row and silently
ignore an uploaded file; it now uses the same no-upload
picker.) Picking "None" clears back to the built-in
fallback (bookmark/shield). An invalid icon name is the
same `?error=` toast as a duplicate tree name — never a
white page. ButtonBoard section headings now read the
registry icon instead of hardcoded bookmark/shield, so an
icon edit shows there exactly as in the navbar.

## 3. BUG: tree drag reorder always "out of date"

**Root cause.** The navbar drag submits the ids of the
trees it can *see* — the rendered sections. The server
demanded that list be exactly the whole tree registry.
But Administrative is hidden from the navbar by default
(`show_in_navbar=false`), so it sits in the registry and
is never submitted. Every drag therefore failed the
exact-set check with "That tree order is out of date (a
tree was added or removed) — reload and try again", F5 or
not, because the page was never stale — the two sides
were counting different sets. Cloning Bookmarks to Tree1
and Tree2 just made the drag worth trying. The old
reorder harness masked this by ticking Administrative
visible before dragging.

**Fix.** The submitted list is now read as what it is:
the *visible* trees in their new relative order.
`model::merge_partial_order` refills the submitted trees'
registry slots in submitted order and leaves every
unsubmitted tree (hidden ones, or one added since the
page loaded) in its exact slot. A submitted id that no
longer exists, a duplicate, or an empty list is still
the stale-order error. The same audit found the navbar
*app* drag had the sibling bug — hidden apps were pushed
to the end on every app drag — and it uses the same
merge now. Manage's full-order submissions are unchanged
(a full order merges to itself).

Regression coverage: the exact Lock scenario in real
Chromium (clone Bookmarks → Tree1, → Tree2 with
Administrative hidden, real-mouse drag Tree2 above Tree1,
confirm — POST 200, navbar reordered, Administrative's
registry slot preserved), drag again after deleting a
tree, plus cargo tests for the merge (hidden slots, full
order, empty/duplicate/unknown refusal). Tree drag is
unaffected by per-tree node autosort, as before.

## 4. Dividers: rendering + hover pencil

**Root causes, two of them.** (a) *Autosort sorted
dividers as if they were links.* A divider was a sortable
leaf ordered by its title among the URLs, so several
dividers clustered wherever the alphabet put "Divider…"
and destroyed the grouping they were placed for — the
stacked lines and big gaps in the photo (reproduced:
`zebra, Divider, apple, Divider2, mango, Divider3,
Divider4, banana` rendered as `apple, banana, sep, sep,
sep, sep, mango, zebra`). The sibling duplicate-title
rule made it worse by forcing distinct divider titles.
(b) *A divider was a bare 1px line* (`li.sep`) with no
id, no actions and no drag identity — hence no hover
pencil, and no way to edit/delete it from the navbar;
ButtonBoard filtered dividers out entirely, so one
between tiles simply vanished there.

**Model now:** a divider is a **section boundary**.
Autosort sorts each run between dividers independently
and never moves a divider (My Bookmarks pinned items stay
first within their run). Divider titles are exempt from
the duplicate-title rule in both directions — several
"Divider"s may sit side by side — and the live duplicate
check in the node form clears when the kind is Divider.

**Rendering now:** a divider is a real compact row
(18px) everywhere — navbar tree, flyout, collapsed-rail
flyout, top-nav dropdown, My Bookmarks, ButtonBoard grid
(full-width line row), ButtonBoard folder modal, Links
panel. Placeholder titles (empty, `DIVIDER…`, a bare
rule) render as a plain line; a real title like "Servers"
renders as a small muted section label on the line (one
shared rule, `model::divider_label`). Consecutive,
first and last dividers each render as their own row —
nothing is collapsed or hidden. Editors get the same
hover cluster as URL/folder rows (pencil / + / clone,
same styling, same portal in left mode, same overlay in
top mode): the pencil opens the node editor, where the
kind can switch back to URL/folder or the divider can be
deleted. With autosort off a divider drags like any row
and other rows drop before/after it. Anonymous viewers
see the clean line with no actions. A divider that has
children keeps them stored (switch it back to a folder to
reveal them). Dividers remain excluded from search —
confirmed, and now harness-checked.

**Harness expectation changed (not weakened):**
`v062-items` measured flyout icon/label column alignment
over every `.tree-row`; divider rows are `.tree-row` now
but carry no icon/label column by design, so the geometry
check excludes `.sep-row` and still asserts one uniform
icon offset and label offset for link/folder rows.

## 5. Wording: recreate, not restart

`DEFAULT_SITE_BOARD` (and `AD4_MAIN_HOST`) docs said
"restart" — for Docker that must be **recreate**:
`docker compose up -d app`. A plain
`docker compose restart` reuses the old container
environment and the variable silently never applies.
Fixed in the docker-compose.yml comment, `notes/SYNC.md`,
`notes/RUNBOOK.md`, and the Manage read-only/warning
lines (EN+JA). Historical TODO/changelog entries keep
their original wording; the v0.0.71 try-first steps below
say recreate. (Restarting the *nginx* container for an
nginx config change is still correct and unchanged.)

## Try first

1. **Tree drag:** duplicate Bookmarks to Tree1 and Tree2,
   drag Tree2 above Tree1 in the left navbar, confirm —
   it moves now, no out-of-date error.
2. **Search filter:** type a word that exists in several
   trees. With `DEFAULT_SITE_BOARD` set (recreate:
   `docker compose up -d app`) the row starts on that
   tree; click ALL / Tree1 / Tree2 and watch the counts.
   Try it in top-navbar mode too — the bar does not move.
3. **Dividers:** open a folder with several dividers
   (autosort on): each group sorts in place, dividers
   stay put. Hover a divider — pencil / + / clone appear;
   pencil → switch it back to a URL, or delete it.
4. **Tree icon:** hover Bookmarks → pencil → **Edit tree
   icon** → pick one → Rename. Navbar and ButtonBoard
   heading change; Undo restores the old icon.
5. **Wording:** Manage → Default site board section now
   says recreate with `docker compose up -d app`.

## Not verified in the sandbox

Real Docker Compose/nginx/LAN hosts and short hostnames
(including the recreate wording against a real compose
file), Firefox by eye, layouts at Lock's width/zoom,
physical mouse/keyboard and clipboard, more than 2–3
syncing copies, musl on Rocky/CachyOS, the sqlite3 CLI in
Lock's container, kill-mid-sync-apply. Search filter and
divider rows were measured in Chromium in both navbar
modes at 1440px and eyeballed from screenshots (light
theme); other themes use the same theme tokens but were
not each eyeballed. The 16 persistent node-harness
failures and 24 Playwright failures are the pre-existing
baseline set, unchanged.
