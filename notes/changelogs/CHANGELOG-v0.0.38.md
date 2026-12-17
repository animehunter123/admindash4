
# admindash4 v0.0.38 — Kanban 415 fixed, navbar drag really fixed, tree headers clone/rename/delete, every Undo asks, resets restore names, notes mega-expansion

Built on Figa's own v0.0.36 source via the delivered v0.0.37.
Schema **v23 → v24**. cargo **272 tests pass**; the full frontend
suite battery (115 suites, incl. 5 new ones) is green — see
"Verification" for exactly what was and was not eyeballed.

## 1. Kanban: board create/rename 415, clone confirm, one-row toolbar

- **The 415**: `frontend/src/apps/kanban.ts` sent the board
  create and rename forms as `FormData` (multipart), but the
  Axum `Form` handlers accept only
  `application/x-www-form-urlencoded` — the exact bug class
  fixed for Manage in v0.0.11. Both handlers now build a
  `URLSearchParams` body with the urlencoded content type,
  mirroring the add-column handler in the same file. Every other
  `FormData` use in every bundle was audited: the rest are file
  uploads, which are legitimately multipart and untouched.
- **Clone asks first**: the Clone board button now opens the
  shared EUConfirm ("Are you sure you want to clone the "…"
  board? Every column and card is copied into a new board.")
  before POSTing — canceling clones nothing.
- **One-row toolbar**: New board / Rename / Clone board /
  Delete board now live in a single no-wrap cluster
  (`.kanban-board-actions`: tinted, bordered, New board is the
  primary button) in the boards subnav. A browser suite measures
  all four buttons sharing one top edge.
- **Found by the new suite**: board tabs rendered TWO `class`
  attributes (maud shorthand + `class=`), so the active tab
  never got its `.active` style and the clone dialog couldn't
  read the current board's name. Fixed in `boards_subnav`, and
  the same dual-class bug in CopyPasta's expiring-text span.
- **Regression coverage**: `kanban-multiboard.test.mjs` now
  renames over the real urlencoded path and asserts a multipart
  POST is still refused 415; the new
  `kanban-boards-browser.test.mjs` drives the actual UI forms
  (the gap that let the bug ship: the old suite posted
  urlencoded by hand).

## 2. Navbar drag-and-drop: dead in left mode — root cause found

v0.0.37's arming refused to arm a row when the mousedown landed
on a `button, a, input, select, textarea` — but a nav row's
entire surface IS an `<a>` or a `<button class="menu-btn">`, so
drags never armed for a real user (the jsdom/source suites
couldn't see it). Arming now excludes only the row's action
controls (pencil / clone / plus / submenu toggle) and form
fields; a delegated mouseup disarms a press that didn't become
a drag.

The new `navbar-drag-browser.test.mjs` performs REAL mouse
drags in headless Chromium, in LEFT mode: a root folder, a root
link, a nested URL inside a folder flyout, and a
Bookmarks → Administrative cross-tree drag — each asserting the
blue insertion line, the EUConfirm modal, and the data file's
new order. Probing the cross-tree case exposed a second, subtler
bug, also fixed: the drop handler trusted the last `dragover`'s
recorded row/mode, but Chrome delivers no `dragover` in the
first few px under a `<details>` summary, so a drop at the top
of the Administrative list acted on the last Bookmarks row
instead. The drop now recomputes its target and mode from the
drop event itself.

## 3. Navbar "+" adds: needed F5 in Administrative + alignment

- **F5 root cause**: the nav-refresh trigger compared request
  paths literally, but the Administrative and cloned-tree forms
  post to `/admin/nodes?tree=admin` / `?tree=clone:…` — the `?`
  failed both comparisons, so no refresh fired (Bookmarks, which
  posts to the bare path, worked). Paths are now compared after
  stripping the query.
- **Still looked missing**: the refresh swapped in fresh markup
  whose Administrative section renders CLOSED, snapping the
  section shut over the new item. Open tree sections are now
  snapshotted before the swap and restored after, and refreshed
  `<details>` get their sidebar-memory listeners rebound.
- **Alignment**: measured in Chromium — root rows in both trees
  now share one label left edge (spread 0px across folders and
  links, including a just-added link). The "?" in the report
  photo is the server's default `circle-question-mark` icon for
  icon-less top-level items, in the same 16px slot seeded items
  use. `navbar-refresh-align.test.mjs` proves instant render,
  section-stays-open, geometry, and header cloning end to end.
- Manage's tree editor is server-rendered per request, so it
  always shows current data on its next load; the navbar (the
  always-on-screen surface) is the one that refreshes live, and
  it now does so for adds, clones, renames and drags alike.

## 4. Tree headers: CLONE button, rename modal, cloned-tree delete

Built on the existing v0.0.27 tree registry (no parallel data
model — the design note in the task brief predated a close read
of §11):

- Every tree header (Bookmarks / Administrative / clones, both
  nav modes) has a hover **clone** button next to the pencil —
  headers only; rows keep pencil + plus only. It opens the same
  clone modal as Manage (new name → deep clone, fresh ids,
  visibility inherited: a clone of Administrative stays
  logged-in-only). From the navbar, clone/rename return you to
  the page you were on.
- The header pencil's rename modal for a **cloned** tree also
  carries a **Delete tree** button (inside the modal, behind the
  shared confirm) — deleting stashes the whole tree in the undo
  history, so it is one Undo away from coming back. Built-in
  Bookmarks/Administrative never show the button and the server
  refuses their deletion outright. Renames move no data (a cargo
  test pins node ids across rename + clone + delete + refusal).
- **My Bookmarks** gets the same treatment per user: the header
  pencil renames the list, the clone button creates an extra
  list (rendered as its own sidebar section / top-nav block),
  and an extra list's rename modal can delete it (undoable;
  the default list can never be deleted). New model fields are
  all serde-defaulted: `admin_bookmarks.lists` plus a `list_id`
  on each bookmark.
- Extra trees render in the navbar after the built-ins, are
  editable with the same row machinery, appear as Manage tree
  editor tabs, and join search under their own scope rules —
  all via the existing `TreeSel`, extended not replaced.

## 5. Undo audit: EVERY Undo asks first

The toast's confirm is no longer opt-in for two verbs. Every
undoable action in the app — deletes, edits, adds, moves,
clones, kanban boards/cards/columns, widgets, posts, tree
nodes, tree deletes, bookmark lists — now opens EUConfirm with
wording for its specific change ("Are you sure you want to undo
this delete? This will restore …", "…undo this add? This will
remove …", etc.) before anything is undone. Canceling leaves
the toast (and its 20 s window) untouched. The undo-sweep suite
now confirms the modal for all ~15 of its flows, and
undo-confirm pins the per-verb wording. Server side, kanban
board create/clone now label their undo tokens `add`/`clone`
so their wording is exact.

## 6. Manage resets: unambiguous labels, names restored

The three buttons are now **Reset to defaults (seed data)…**,
**Erase seeded examples…**, **Reset to empty trees…**, with
help text to match. Both tree-affecting resets restore the
default tree names — "Bookmarks" and "Administrative" — even if
they were renamed: the seed reset replaces everything (cloned
trees dropped, as a full reset should), while empty-trees
empties the two built-in trees and every My Bookmarks list but
leaves cloned trees (and their names) alone. Double-modal +
backup-first unchanged; the reset-defaults browser suite now
renames both trees first and asserts the names come back.

## 7. notes/ mega-expansion

- **Guides**: ADMIN-BOOKMARKS, DEVELOPER-ONBOARDING-RUST-NEWBIE,
  DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE, DNS-DHCP-CLEANER,
  FUTURE-IDEAS, MEMORY (the JSON store, schema migrations,
  sessions, undo history), OPERATOR-GUIDE, README (notes index),
  REMOTESHELL-MODEL, RUNBOOK, TODO-FUTURE-IDEAS-FOR-NEXT-VERSION,
  WEBAPP-AS-A-PAGE, WINDOWS-ACTIVE-DIRECTORY (restored/updated),
  SYSTEM-ADMINISTRATOR (updated to v0.0.38 / schema v24), plus
  `templates/webapp-as-a-page/` (a reusable skeleton for adding
  an app page) and `importing/IMPORTING.md` with worked example
  payloads for admindash3 and eudashboard2.
- **Exercises — every track at 100**: six new basics tracks
  (axum-basic, htmx-basic, maud-basic, rust-basic,
  typescript-basic, typescript-intermediate), the four language
  tracks topped 50 → 100, the four app-stack tracks topped
  25 → 100, and future-extra's sqlx / sqlite (sqlite3) /
  postgres / react topped 10 → 100 plus a NEW mongodb track at
  100. **19 tracks × 100 = 1,900 exercises**, each in its own
  folder with a hints-only README (no solutions), generated from
  curated definitions in `notes/exercise-defs/` by
  `notes/exercises-generator.py` — run it with `--verify` to
  audit every count. Course maps: `notes/exercises/README.md`
  and `notes/future-extra/README.md`.

## Schema v24

One step, `ad4_v23_to_v24`: registry hygiene (built-in entries
guaranteed present, in nav order, names filled, Administrative
`admin_only`) + `admin_bookmarks.lists` created when absent.
Idempotent; preserves renames (resets restore names, migrations
don't). The migrator-compat suite covers the step range, and a
v23 backup restores and migrates like any older file.

## Verification

- `cargo test`: **272 passed** (incl. new
  `tree_rename_and_delete_are_data_safe`,
  `bookmark_lists_round_trip`, `list_names_are_unique_per_user`,
  `ad4_v23_to_v24_makes_registry_whole`, and extended reset
  fixtures).
- Frontend: `node build.mjs` + `tsc --noEmit` clean; **all 115
  frontend suites pass**, incl. the 5 new ones
  (navbar-drag-browser, navbar-refresh-align,
  kanban-boards-browser, tree-headers + the extended
  kanban-multiboard / undo-confirm / undo-sweep /
  reset-defaults / navbar-plus-drag).
- Live HTTP smoke on a throwaway data dir: kanban create/rename
  via the real urlencoded path (200, and multipart still 415),
  tree clone/rename/delete + undo, reset name restoration,
  backup → restore at v24, and a v23 backup migrating to v24.
- Exercises verified by script: 19 tracks × 100 folders, every
  folder has a README, no solution sections.
- **Not verified by eye**: there is no interactive browser in
  this environment. Everything above was proven with headless
  Chromium (real mouse drags, real geometry), HTTP and cargo —
  the v0.0.38 eye-check list in TODO.md is the by-eye pass.


