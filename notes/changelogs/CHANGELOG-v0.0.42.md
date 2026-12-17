
# admindash4 v0.0.42 — drag the navbar itself, one-file database

Built on v0.0.41 (schema v25, cargo 284, 130 frontend suites).
This release: **schema v25 → v26** (the trash merge, §5),
cargo __TESTS__, __SUITES__ frontend suites.

Every item below was driven through the REAL UI in headless
Chromium (real mouse drags, real clicks, real form submits) —
see "Verification" at the end for what is browser-proven and
what is not.

---

## 1. Drag whole TREES and WEBAPPS in the navbar to reorder them

The navbar itself is now draggable at the section level, with
the same mechanics as the row drag (arm on mousedown — never on
the action buttons — blue insertion line, EUConfirm on drop,
undo toast afterwards):

- **Trees** — grab a tree section by its header (the sidebar
  summary, or the topnav dropdown's trigger row) and drop it
  above/below another tree. Works in BOTH nav modes. The drop
  POSTs the full new order to `POST /admin/trees/reorder`,
  which rewrites the §11 tree registry's Vec order — there is
  no second order store: both navs and the Manage tree editor
  render by walking that registry, and they all follow.
  - One root cause had to go first: `ensure_tree_registry`
    ended with a stable sort forcing Bookmarks →
    Administrative → clones, so every render "repaired" any
    other order away. The sort is gone; repair now means
    dedupe + filling in a missing built-in (inserted at the
    front, which is where a legacy file gets the historical
    arrangement).
  - **My Bookmarks is not part of this**: it is a per-user
    list, not a registry tree, so its position stays fixed
    after the site trees — there is no shared order to write.
- **Webapps** — grab any app link (CopyPasta, Kanban, …) in
  the sidebar or the topbar and drop it above/below another.
  The drop POSTs to `POST /admin/apps/reorder`, which applies
  the order through `apply_app_order` — the very helper the
  Manage "Pages & sections" save uses (extracted from
  `update_apps`, both call it) — so the navbar drag and the
  Manage table can never disagree. Per-user panel orders are
  cleared, exactly as a Manage save clears them.
- **Manage follows**: a fresh Manage load renders the new
  order (tabs and table are server-rendered from the same
  data — verified), and if Manage is OPEN when the drag
  happens (the navbar is right there on the Manage page),
  app.ts's `ad4:changed` event makes manage.ts fetch
  `GET /admin/nav-order` and re-order the table rows and the
  tree-switcher tabs in place. Only row order moves — a field
  you were mid-edit on keeps its value (suite-proven with a
  sentinel value).
- **Undo**: both endpoints stash the previous order
  (`trees-order` / the existing `apps-config` kind), so the
  toast's Undo — through its confirm modal, like every undo —
  puts the order back. A stale page dragging against a tree
  set that changed since gets a 400, never a partial reorder.
- Suite: `nav-reorder-browser` — real drags for a tree and an
  app, sidebar + data file + Manage agreement, undo restores,
  and the live Manage sync.

## 2. Top-mode hover scrollbar — root-caused and fixed

Your photo: hovering the pencil on a tree flyout sprouted a
horizontal scrollbar in the topbar and shifted the layout.

Root cause (measured in real Chromium): the hover-revealed
action buttons (`.nav-edit` / `.nav-clone` / `.nav-add`) were
`display: none` until hover, so revealing them GREW the row.
A topnav trigger row carries three of them — hovering
"Bookmarks" grew its row 55px → 139px and the topnav's
scrollWidth by +84px. `checkTopNavFit` trims the bar to just
fit WITHOUT those buttons, so at near-full widths the +84px
became real overflow (reproduced at 1024px: scrollWidth 446
vs clientWidth 399, the apps strip shoved out — your photo).
The same mechanism resized open flyouts (220px → 260px as
rows were hovered).

Fix (CSS, in the two content-sized contexts only —
`.topnav-root > .tree-row` and `.tree-flyout .tree-row`): the
buttons keep their layout box at rest (`visibility: hidden`)
and reveal via `visibility` on hover/focus. Hover now changes
no size anywhere; flyouts open at their final width; keyboard
focus still reveals the buttons. Sidebar rows keep the
display-reveal (a fixed-width container with truncating
labels — measured stable, and reserving 84px there would
permanently truncate sidebar labels).

One honest trade-off: the topbar's true width is now ~168px
larger (two dropdowns × 84px of always-reserved button
space). At ≥1280px it fits with zero rest overflow; below
~1200px with the full logged-in bar, the topnav uses its
DESIGNED internal horizontal scroll at rest (the v0.0.9
behavior) instead of only sprouting it on hover. Hover never
adds overflow at any width — that was the bug, and the new
suite (`nav-hover-scrollbars`, 61 checks over both modes)
proves it stays fixed.

## 3. "Backup now" no longer lands on a dead page

Root cause: the Manage button is a fetch form, and manage.ts
fetched with `redirect: "manual"`. An opaque redirect's URL
is unreadable, so on success it navigated to `r.url` — which
for that fetch is the POST's own URL, `/admin/backups/now`, a
POST-only route. The browser landed there and showed a dead
page.

Fix, both sides:
- The server now answers by caller: a fetch (Sec-Fetch-Mode:
  cors) gets `200 {ok, name, next}`; a plain form POST gets a
  303. Both land on `/admin/backups?backed_up=<name>`.
- manage.ts follows the JSON's `next` (with a hard fallback to
  `/admin/backups` — never the POST URL), after the success
  toast.
- The Backups page has its OWN ⧉ Backup now button now, and
  the landing shows a "Backup written ✓" banner with the new
  backup's row highlighted at the top of the list.

Suite: `backup-now` drives both real buttons and asserts the
URL, the banner, the highlighted row, and the folder on disk.

## 4. Kanban: creating the first board no longer white-screens

Your repro was exact, and your guess was right — it was an
htmx-era reactivity mistake, one level down. Root cause:
`page()` rendered the zero-boards state WITHOUT the
`<div id="kanban-board">` wrapper. `kanban.ts`'s
`initKanban()` early-returns when that element is missing —
and ALL the board handlers (including the New-board submit
handler) bind inside it. So from the empty state, the toolbar
form did a plain browser POST to /kanban/boards, and the
response is a page FRAGMENT (no layout, no CSS) — the
unstyled white page with giant raw SVG icons from your photo.
F5 loaded /kanban fresh — by then a board existed, the
wrapper rendered, and everything looked fine.

Fix, both sides:
- The empty state now renders INSIDE `#kanban-board` (in
  `page()` and in the post-action fragment alike) — one
  wrapper, always, so the handlers always bind.
- Defense in depth: the board POST handlers (create, rename,
  clone, delete) now check `Sec-Fetch-Mode` — a plain form
  navigation (JS off, handler unbound, any future regression)
  gets a 303 redirect to the real /kanban page with the undo
  parameters riding along, instead of landing on a fragment.

Suite: `kanban-empty-state` is your exact repro through the
real UI — delete every board via the subnav, create "test01"
from the empty state, and assert the styled page, the board
tab, and the URL (/kanban?board=…, never /kanban/boards)
with no manual reload.

## 5. One-file database: the trash lives in admindash4.json now

You asked whether trashcan.json should exist at all when
admindash4.json is meant to be the whole database in a file.
It shouldn't — and now it doesn't. The second file was
exactly how a backup could silently be incomplete: backups
copy admindash4.json, and anything outside it was a gap.

- **Schema v25 → v26**: `admindash4.json` gains a `trash`
  section holding the trash entries (the old TrashFile
  contents). The migration step just adds the empty section;
  the entries arrive by import (next point).
- **Import, nothing lost**: at startup, if `data/trash.json`
  or `data/trashcan.json` exists (both names have shipped),
  its entries merge into the store's trash — ids/tokens
  preserved, duplicates skipped — and the file is renamed to
  `<name>.migrated`, never deleted outright. The same import
  runs after a restore, so restoring a pre-v0.0.42 backup
  folder that still carries a standalone trash file imports
  it too (cargo-tested with a hand-built v25 backup).
- **All trash operations read/write the store now** (delete-
  to-trash, undo/restore, pruning, backup-delete fallback).
  Trash writes use the store's cheap path — no snapshot or
  backup per trash change, same as widget-history appends.
- **Backups are complete by construction**: a fresh backup
  folder now contains admindash4.json and nothing else (the
  manifest lists exactly one file). The v0.0.41 restore matrix
  still passes, extended with a trash round-trip: delete a
  node → backup → delete another → restore → trash contents
  byte-identical (`single-json` suite + store cargo tests).

### Every file the server touches in DATA_DIR (the audit)

| File | What it is | Class |
|---|---|---|
| `admindash4.json` | THE database: every page's data, users, per-user prefs, widget history, backup metadata, and (v26) the trash entries | **the data** |
| `backups/<stamp>/` | backup folders: a copy of admindash4.json + manifest.json + minidiff (legacy .zip backups too) | copies of the data |
| `history/admindash4/` | per-change whole-file snapshots (the History page's restore source) + `descriptions.json`, the plain-language descriptions sidecar | copies + metadata |
| `copypasta/files/` | CopyPasta attachment bytes | uploaded BYTES |
| `uploads/` (`icons/`, `favicons/`) | uploaded images/icons | uploaded BYTES |
| `trash/<token>/` | file bytes stashed for a pending undo (the entries are in admindash4.json) | stashed BYTES |
| `ssh_keys/id_rsa` | the RemoteShell server key | operator credential |
| `trash.json`, `trashcan.json` | the old standalone trash store | **migrated away** (imported, renamed `*.migrated`) |
| `widget-history.json` | the old standalone widget history | migrated away in v0.0.28 (imported, left in place) |
| sessions | login sessions | in-memory only, by design |

So the goal you stated holds: copy `admindash4.json` and you
have every page's data; the byte stores are attachments, not
data. RUNBOOK §3 and the Operator Guide say the same now.

## 6. Navbar row clone asks first

Clicking Clone on a navbar row (your "Virtualization" folder)
cloned instantly. Now the row clone buttons — site trees and
My Bookmarks rows, folders, links and nested rows alike — ask
EUConfirm first: "Clone 'Virtualization'?", and for a folder
the message says it clones the whole subtree, with the item
count ("…everything inside it (4 items)"). Cancel clones
nothing; confirm clones exactly once (suite-proven both
ways). The tree-HEADER clone keeps its name modal as its
confirmation, and the edit modal's own Clone button stays
one-click (you already opened that modal on purpose).

Sweep of the rest of the navbar for instant mutations: the
only other one is the My Bookmarks pin toggle. It stays
instant on purpose — it is a reversible toggle whose undo is
clicking it again (like expand/collapse, which is not a data
change at all), and a modal on every pin would be noise.
Everything else in the navbar either opens a modal (pencil,
+) or already confirmed (row delete has always confirmed).

## 7. Open all / Close all trees (left navbar)

One new control, and nothing else in the navbar changed: a
labeled row "Open all" directly under the "Toggle navbar"
row in the sidebar head — same box, same typography — shown
only in left mode with the sidebar expanded (hidden in the
collapsed rail; not rendered at all on a top-mode page).

- It flips the TOP-LEVEL tree sections (Bookmarks,
  Administrative, cloned trees, My Bookmarks + your extra
  lists) open or closed together. Nested folders inside the
  trees keep their own state — this is a tree-level toggle.
- The label is state-aware: "Open all" while anything is
  closed, "Close all" when everything is open, and it follows
  manual summary toggles live too.
- The choice persists like a manual toggle does (the sidebar
  memory), and the v0.0.40 nav-refresh snapshot restores it
  across CRUD re-renders — Open-all state survives edits.

Suite: `nav-extras` (with §6 and §8) — flips both ways, label
follows a manual toggle, hidden in the rail, absent in top
mode (client-switched AND server-rendered).

## 8. Separator after My Bookmarks

A subtle `hr.side-sep` between the My Bookmarks section (the
last bookmark section) and the first webapp in the expanded
left navbar: a 1px line in the theme's border color, minimal
vertical space, both themes. Hidden in the collapsed rail.
Presence + computed style asserted in `nav-extras`.

## 9. Responsive sweep — new matrix suite, four real fixes

New suite `responsive-viewports`: 8 pages (home, kanban,
message board, CopyPasta, Button Board, Manage, History, and
the nav-discovered /board) × widths 360 / 768 / 1024 / 1366 /
1920 / 2560 / 3440 in left mode, spot checks in top mode, and
a genuine 5120 super-ultrawide probe — asserting no document
horizontal overflow (with the culprit elements named), no
topbar/sidebar control overlap, modals fitting, and the
kanban floater staying in the viewport. Final result:
**271 passed, 0 failed**. The first run found four genuine
breaks, all at phone widths, all fixed:

- **Top mode, 360px: the user chip was off-screen entirely**
  (left=407px at a 360px viewport — Logout unreachable). The
  nowrap topbar's fixed items alone are ~520px of
  min-content. Fix (the fit stages' own icon-only philosophy):
  at ≤560px the brand text and the chip's name hide and the
  bar's gaps tighten; the bar stays one row and everything
  fits.
- **The wide listing tables scrolled the whole page.** The
  `table.history` tables (Pages & sections ≈664px, History
  ≈488px) had no scroller, so the document overflowed at
  360px — and Manage leaked 16px even at 768px. At ≤1024px
  the table is now its own internal scroller
  (`display:block; overflow-x:auto; position:relative` — the
  relative positioning matters: the apps table's `.sr-only`
  labels are absolutely positioned, and without a positioned
  ancestor their static spots inside the table's wide layout
  landed on the root's scrollable overflow; the document
  measured 608px at a 360px viewport until the table became
  their containing block).
- **Manage tree editor at 360px**: the tree-switcher tabs
  didn't wrap, and long unbroken URLs in tree rows' meta
  couldn't shrink — both now wrap/break.
- **CopyPasta's subnav at 360px**: its groups are `flex:none`
  children, so a 404px group could neither shrink nor wrap;
  at ≤560px the groups may shrink (their buttons already wrap
  inside them).

Intentional internal scrollers were verified AS internal
scrollers, not document overflow: the kanban board's column
strip and the kanban actions group. Modals fit at every
width; no control overlaps anywhere; 5120px is clean.

## Housekeeping

- `ensure_tree_registry`'s forced built-in-first sort removed
  (§1) — the one deliberate behavior change under the hood.
- Three stale schema-version guards in tests now assert
  against the current version instead of a pinned number
  (schema.rs, store.rs ×2) — same properties, no more rotting
  constants; the single-json suite's guard bumped 25 → 26 the
  same way.
- The Manage page's Backup description no longer claims the
  backup is "the *.json files"; RUNBOOK §3 and the Operator
  Guide's backup sections describe the one-file reality.
- Dead code: none removed this time beyond the sort above.

## Also fixed: RemoteShell command names in History

The undo-matrix suite caught a plain-language-history bug:
saving a RemoteShell command produced the History description
'Saved the RemoteShell command "".' — the description
generator's name lookup knew `title` and `name`, but commands
carry their name in `label` (and the minidiff truncates before
the label line, so the name showed nowhere). `title_of` now
falls back to `label` too; the descriptions read properly.

## Verification

- cargo test: __CARGO__ passed.
- Frontend: build + `tsc --noEmit` clean; __SUITES__
  frontend suites pass (including the 6 new/changed ones:
  nav-reorder-browser, nav-hover-scrollbars,
  responsive-viewports, kanban-empty-state, backup-now,
  nav-extras, and the extended single-json).
- Real-browser proven: every item above, via the suites
  named in each section (real mouse drags for §1, real hover
  measurement for §2, your exact repro for §4).
- Suites adapted to intended behavior changes (same
  assertion strength, reasons in each file): manage-save §5
  and undo-sweep §14 model the §3 Backup-now JSON contract;
  navbar-actions-matrix's row-clone step goes through the §6
  confirm; cleaner-recursive-fetch, favicon and
  kanban-multiboard had their version/schema pins moved
  0.0.41→0.0.42 / 25→26; v018-features' layout-source regex
  follows the §1 single-loop section builder; nav-reveal (i)
  measures the revealed row against the viewport it is
  actually centered in (its flyout — the old .side-nav-centre
  comparison passed in v0.0.41 only because the two centers
  sat within tolerance of each other, and §7's approved
  Open-all row moved the nav's center ~18px).
- NOT eye-verified (headless Chromium only, as always): the
  separator's exact visual weight, the Open-all row's
  spacing against the toggle row, the highlighted backup
  row's tint, and the topbar's rest-state internal scroll
  below ~1200px (§2's trade-off). The eye-check list is in
  TODO.md, marked v0.0.42.


