
# admindash4 v0.0.40 — undo everywhere (for real this time), kanban spacing, search pill setting, navbar reveal, live history

Schema: **unchanged (v25)** — no migration needed. Cargo: 282
tests pass. Frontend: build + `tsc` clean, 125 suites pass
(119 previous + 6 new, listed at the bottom).

## 1. The kanban card undo bug — root cause found, then a full sweep

**Your repro** (v0.0.39): board `test01`, add a card → saved;
add ANOTHER card → only a "saved" toast, no Undo.

Reproduced through the real UI before touching anything: the
backend was innocent — every card-create response carried
`x-ad4-undo-token` + `x-ad4-undo-action: add` (that half landed
in v0.0.39), and History described both cards. The bug was in
`frontend/src/apps/kanban.ts`: its fetch handlers showed their
own "Card saved" toast and **threw the response — headers and
all — away**. The v0.0.39 suite had only driven the HTTP API,
so it never saw the missing toast. That is the third
shipped-but-broken UI path in a row (kanban 415, navbar drag,
this), and it is why every fix below is proven by a browser
suite driving the actual UI, not by requests.

Fix: kanban's save handlers now hand the response to the shared
`Ad4Undo.fromResponse(...)` like everyone else (plain toast only
when a response genuinely carries no token).

### The sweep

Every CRUD mutation in every app was then audited and tested
against three properties: **(a)** persisted atomically to
`admindash4.json`, **(b)** a toast WITH an Undo button whose
click opens the confirm modal and confirming actually reverts,
**(c)** a History entry with the plain-language description.
The gaps were almost all in the last mile (no stash, or a
frontend flow discarding the token). All of these were **broken
or missing before v0.0.40 and are fixed now**:

- Kanban: card edit, card clone, card move (drag), column
  rename/**color** edit, column clone, column move — no undo
  stash existed at all; the frontend also discarded the tokens
  for card create (above), column create, and board rename.
- Message Board: post edit, clone, pin, protect, drag-move —
  stashes added; the list buttons/move now surface the toast.
- Widgets: edit, enable/disable, pin, protect, drag-move —
  stashes added; workbench save + move now surface the toast.
- CopyPasta: note create and note edit discarded the undo
  redirect (a bare reload); upload, duplicate, favorite and
  protect landed without surfacing it; item edit had no stash.
  All fixed — and undoing a file upload now also removes the
  uploaded bytes from `copypasta/files/`.
- RemoteShell: host / host-group / command create + edit had
  no stash; the save flow discarded response headers. Fixed.
- Tree nodes: Move (modal), ↑/↓ buttons and the Manage tree
  drag had no undo; moving a node **into My Bookmarks** was
  one-way; "Clean up" (delete-all-matching, both scopes) said
  *"This cannot be undone"* — it can now (the confirm text no
  longer claims otherwise).
- Manage: user create/clone/edit (incl. rename) had no undo;
  **site settings save, Pages & sections save, shortcut
  create/edit, AD settings save and the default-theme save are
  undoable for the first time** (v0.0.39 named Manage saves as
  the non-undoable remainder — that half is now closed).
- ButtonBoard: tag add and the Autosort toggle had no undo;
  the tile drag threw away the response body that carried the
  token. Fixed.
- DNS/DHCP: config save and "mark reviewed" had no undo. Fixed.

### The verified matrix

Driven by `frontend/tests/undo-matrix.test.mjs` (HTTP level,
~210 checks: mutation → token → persisted in the data file →
`POST /api/undo` → reverted → description present on
/admin/history) plus the browser suites below for the real UI
paths. ✓ = all three properties hold.

| Area | Mutations verified ✓ |
|---|---|
| Kanban | board create/rename/clone/delete · column create, edit (title **and color**), clone, move, delete · card create, edit, clone, move (drag), delete |
| Message Board | post create, edit, clone, delete, pin, protect, drag-move (the board has no separate comment feature) |
| Widgets | create, edit, clone, delete, move, pin, protect, enable/disable |
| CopyPasta | note create, edit, duplicate, delete, favorite, protect · file upload (undo also deletes the bytes) |
| RemoteShell | host, host group, saved command — create, edit, delete |
| Trees & nodes | create, edit, clone, delete, ↑/↓, drag (same-tree, cross-tree Bookmarks↔Administrative), modal move, move **into My Bookmarks**, cleanup-all (tree scope and My-Bookmarks scope), tree rename, tree clone, tree delete |
| My Bookmarks | list create/rename/clone/delete · node create, edit, clone, delete, drag within its list |
| Manage | user create, edit (incl. rename), clone, delete · site settings save · default theme save · Pages & sections (apps) save · shortcut create, edit, delete · AD settings save |
| ButtonBoard | tag add, tag delete (v0.0.30), autosort toggle, tile drag |
| DNS/DHCP | config save, mark-reviewed |
| Backups & history | backup delete (moved to trash, undo moves it back) · history restore |

Also proven by the matrix suite: **history descriptions
survive backup → restore** (add a node, back up, add another,
restore — the first entry still shows its description and the
second node is gone).

Two footnotes, honestly noted:

- Undoing a Pages & sections (apps) save restores the app
  list/order/visibility, but does not re-apply the per-user
  panel-order clear the save performed (a one-way tidy-up).
- Undoing a user rename restores the account under its old
  name; a session already logged in under the new name is not
  renamed back.

### Deliberately NOT undoable (named, with the fallback)

- **Manage resets** (defaults / erase-examples / empty-trees):
  each takes a full backup first — that backup is the undo
  path (Manage → Backups → Restore).
- **Shortcut reset**: rewrites the whole table; History
  restores it.
- **ButtonBoard tag rename**: nothing is lost by a rename.
- **DNS/DHCP cleaner runs** and the step-3 execute: they write
  to the system (Pi-hole/dnsmasq), not to this file; pre/post
  system snapshots are taken instead.
- **CopyPasta clean-expired sweep**: automatic housekeeping;
  History still records it.
- **Widget run history**: append-only log, no delete endpoint.
- **Per-user preferences** (panel order, board view, personal
  theme): per-user UI state on the cheap write path.
- **Backup delete when the trash move itself fails** (e.g. a
  cross-device rename): falls back to a plain delete so the
  backup stays deletable (v0.0.30 decision). The normal path
  always offers Undo.

## 2. Kanban header spacing (your photo)

The toolbar row and the centered board-list row touched. Root
cause, found by the new geometry assertion: `.kanban-subnav`
relied on `.cp-subnav`'s `display:flex` from `pages.css` — a
stylesheet the kanban page never loads — so the subnav was
`display:block`, the flex column and its gap never applied,
and the rows stacked flush. The rule now carries its own
`display:flex`, the row gap is a full `.9rem`, and the box
breathes `.6rem` top/bottom. The v0.0.39 layout is unchanged
(controls first, list centered below, yellow active board).
`kanban-boards-browser.test.mjs` now asserts
list-top − toolbar-bottom ≥ 10px (it measured 0px before).

## 3. Search scope pill: below the box, hidden by default

The "Searching: …" label now renders **below** the search box
and is **hidden by default**. New Manage setting (Site
settings → "What the search searches"): *"Show the 'Searching:'
scope label under the search box"* — default OFF; when off,
nothing is rendered (no empty gap). When on:

- Left/hero mode: the label is an in-flow row under the box;
  the results popup is positioned over the sidebar as before —
  the label never pushes it or shows through it.
- Topbar mode: the label sits in the same slot the results
  drop into, at a lower z-index and out of flow — when results
  open they cover it completely; it never shifts them.

Both login states (logged out it names the public scope),
both nav modes. Proven by `search-pill-browser.test.mjs`
(default-absent for both login states; enabled → below the
box; results render and the element at their center is the
results list, in both modes). The old above-the-box topbar
rule is gone (the v0.0.17-era CSS guard was updated to match,
with a comment).

## 4. Navbar CRUD: state preserved, changed item revealed

The navbar re-render after any CRUD (navbar, Manage and
ButtonBoard mutations alike) now:

- **Preserves** the nav scroll position and the open/closed
  state of every tree section **and nested folder flyout**
  (the v0.0.38 snapshot/restore, extended from top-level
  sections to flyout chains + `scrollTop`).
- **Reveals the changed item**: its identity travels in the
  mutation response (the existing `X-EU-Node-Id` header; tree
  clone/rename landings carry `?hl=section:<id>`). If the item
  sits inside closed folders, only its ancestor chain opens;
  the item is scrolled to the **center** of the nav viewport
  and flashed with a ~3s fading highlight (`.nav-changed`).
  A cloned tree lands closed (per v0.0.39) with its header
  highlighted in view.
- **Deletes** (documented choice): no scroll, no flash — the
  item is gone; scroll and open state are simply preserved.

Proven by `nav-reveal-browser.test.mjs`: (i) add inside the
nested Docs → Guides folder via its + — chain still open,
item centered + highlighted, highlight gone after the fade;
(ii) clone a tree while scrolled down — land on the new
closed tree's highlighted header; (iii) editing a visible
item preserves every section's open state and roughly the
scroll position.

Also fixed en route: My Bookmarks rows could be drag-targets
for the site-tree endpoint (a `clone:my:…` tree that doesn't
exist — every such drag failed). My Bookmarks drags now stay
within their own list, as designed in v0.0.39, with a clear
message when a cross-list drop is attempted.

## 5. History page live refresh

Staying on `/admin/history` no longer means stale data: the
shared mutation handling now dispatches an `ad4:changed`
client event after every successful mutation, and the History
page listens and re-fetches its tables from the new
`GET /admin/history/fragment` endpoint — in place, no reload,
no timer polling. The fresh top row flashes briefly, and its
Restore button works immediately (the restore confirm/submit
was already document-delegated). Proven by
`history-live-browser.test.mjs`: add from the navbar while on
the History page → the new description appears without a
reload (a page-global marker survives) → Restore on the fresh
entry reverts the add.

## Tests

New suites kept in `frontend/tests/`:

- `undo-matrix.test.mjs` — the HTTP matrix above (~210 checks)
  incl. the backup→restore description probe.
- `kanban-undo-browser.test.mjs` — your repro, driven through
  the real UI: two consecutive card creates, card edit, column
  color edit, and a real-mouse card drag — each with Undo
  toast → confirm modal → actual revert.
- `undo-sweep-browser.test.mjs` — Board post, Widget,
  CopyPasta note and RemoteShell host creation through their
  real UIs, each surfacing its Undo toast.
- `search-pill-browser.test.mjs`, `nav-reveal-browser.test.mjs`,
  `history-live-browser.test.mjs` — requests 3, 4, 5 above.
- `kanban-boards-browser.test.mjs` — gained the ≥10px spacing
  assertion.

Two Rust test guards updated, not weakened: the shortcut-create
tests asserted the pre-undo redirect target; they now assert
the same target **with** the undo token the fix adds.


