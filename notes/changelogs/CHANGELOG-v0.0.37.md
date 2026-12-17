
# admindash4 v0.0.37 — changelog

Built on Figa's own v0.0.36 source (paste of 2026-12-02).
Schema **v22 → v23**. Versions bumped everywhere (VERSION,
backend/Cargo.toml, frontend/package.json + package-lock.json,
README title).

## 1. Kanban: multiple boards

- The kanban page now holds **multiple boards**. A subnav in
  the CopyPasta style (`.cp-subnav`) shows one tab per board;
  each board is fully independent (its own columns and cards).
- **Create** (title form in the subnav; a starter "To do"
  column), **rename** (pencil in the subnav, modal form),
  **clone** (TRUE CLONE: columns and cards copied with fresh
  ids for board, columns and cards, so the clone is fully
  independent), and **delete** (shared EUConfirm modal; the
  last remaining board cannot be deleted).
- Card/column routes gained an optional board selector
  (`?board=<id>` query, `board_id` form field, `board` in the
  move JSON). With none given they act on the FIRST board, so
  every pre-v0.0.37 URL, form and test keeps working unchanged.
- **Storage, corrected**: the module doc used to claim a
  separate `data/kanban.json` file. There is none — kanban has
  lived in the single `data/admindash4.json` (`kanban` section,
  `JsonStore::section`) since the single-file merge. The
  comment now says so.
- **Schema v22→v23** (`ad4_v22_to_v23` in
  `backend/src/schema.rs`): a file whose kanban still has the
  single-board shape (`kanban.columns`) is wrapped — those
  columns become `kanban.boards[0]` (`id: "main"`, title
  **"Main Board"**) and the legacy key is removed. The seed
  ships the new shape. The standalone migrator
  (`admindash4-migrate`) reuses the same steps, and
  `backend/tests/migrator_compat.rs` still derives every
  expectation from `current_version(AD4_STEPS)`.
- **Backup/restore**: backups are whole-file, so old backups
  (single-board kanban) restore and then migrate to boards on
  boot, and new backups round-trip all boards unchanged —
  covered by the migration test below and the live smoke.
- **Undo**: board delete stashes the whole board
  (trash kind `kanban-board`, restored at its original slot);
  board create/clone stash a `kanban-board-new` entry whose
  undo *removes* the board that was just made. Card/column
  deletes stash their `board_id`, so undo lands in the right
  board; a legacy stash without one is searched across boards
  by column id. All other kanban undos keep working.

## 2. Documentation overhaul

Every markdown file in the tree was re-read against the code
and updated: `README.md` (schema v23, three resets, import
default, seed counts corrected — the tree table said 23 nodes,
the seed has 16 per tree — kanban boards row, new grep-map rows
for kanban boards / navbar "+" / drag / resets; references to
notes files that are not in this zip now say so instead of
pointing at dead files), `notes/SYSTEM-ADMINISTRATOR.md`
(restored from the last copy in the tree and updated: schema
v23 + migrator, kanban boards storage, the three resets,
tracing logs, dev.sh dependency installs; the damaged-JSON
recovery section kept), `backend/seed/legacy/README.md`
(legacy kanban shape note), `frontend/tests-playwright/README.md`
(verified as-is), root `TODO.md` (Figa's own notes untouched;
the v0.0.37 eye-check list is appended at the end). The stale
kanban storage comment in `backend/src/apps/kanban/mod.rs` was
fixed (see §1). This changelog is the release write-up.

## 3. Exercises course (`notes/exercises/`, `notes/future-extra/`)

A proper course, every exercise in its own folder with its own
README.md (concept intro, task, starter snippet, **minor hints
only — no solutions**, per the standing rule):

- `javascript-beginner` — 50 exercises (variables → DOM, events,
  fetch, JSON, error handling).
- `javascript-advanced` — 50 exercises (closures, promises,
  async/await, modules, generators, Map/Set, classes, fetch
  wrappers, drag-and-drop, modals, undo/history, SSE, search
  indexing, tree recursion, form handling).
- `python-beginner` — 50; `python-advanced` — 50 (decorators,
  generators, typing, dataclasses, asyncio, pytest, …).
- `rust` — 25; `axum` — 25 (routing, extractors, state, error
  handling, testing); `maud` — 25 (the `html!` macro, escaping,
  components); `typescript` — 25, with the utility types
  covered thoroughly (Partial, Required, Readonly, Pick, Omit,
  Record, Exclude, Extract, NonNullable, ReturnType,
  Parameters, Awaited, InstanceType), type guards, generics,
  DOM/fetch/drag-event typing.
- Each track has an index README listing its exercises in
  learning order; `notes/exercises/README.md` maps the course.
- `notes/future-extra/` — sqlx, sqlite, postgres, react: an
  explanatory README per technology plus 10 starter exercises
  each (own README each), for technologies the app does not
  use yet.

Totals: 340 exercise folders, each with its own README.md.

## 4. Navbar tree: hover "+" button

Design (settled by the lead, as requested): hovering a navbar
tree row shows **only** the pencil and a new **+** — no trash
icon anywhere (deletion stays in the pencil modal's Delete
button, as before). The "+" opens the existing node form in
create mode with the placement prefilled, and the modal states
the placement in plain text:

- **Folder** (has children, or no URL): the new item lands
  *inside* that folder.
- **Link**: the new item lands as its *sibling, directly after
  it* (the server inserts at the link's slot + 1 in the link's
  parent list; `NodeForm.after`).
- **Tree root headers** ("Bookmarks" / "Administrative" /
  cloned trees, both nav modes): top level of that tree.
  My Bookmarks' headers already carried their "＋ Add" button
  and keep it; a "+" was also added next to each My Bookmarks
  row's edit pencil (its rows keep their long-standing
  pin/clone/delete icon row — that flat per-user list is not a
  tree and its pattern predates this design).

The modal's Link/Folder type choice stays available in every
case — choosing Folder on a link creates a sibling folder, not
a child; the placement note in the modal says exactly that.
Gating matches the pencil exactly (`can_edit`; anonymous
visitors see neither icon).

## 5. Navbar tree: drag-and-drop

- Tree rows (folders and links, any depth) are draggable for
  editors: mousedown on the row's non-button area arms the
  drag (the board/kanban pattern, so clicks and text selection
  still work). Blue insertion lines (before/after, like the
  Message Board) show the landing slot; the middle band of a
  folder row highlights as drop-*into*.
- Drops can cross trees (Bookmarks ↔ Administrative, and
  cloned trees). My Bookmarks rows do not drag: that list is
  per-user and flat, and the drag endpoint moves tree nodes.
- On drop, an **EUConfirm modal** asks "Are you sure you want
  to move 'X' to … in this position?" — only a confirmed drop
  POSTs. It reuses the existing `POST /admin/nodes/{id}/drag`
  endpoint; because the navbar renders only `in_navbar` rows,
  the client sends a **`before` anchor sibling id** (+ `after`
  flag) instead of a raw index, and the server resolves the
  anchor to an exact (parent, index) — ButtonBoard and Manage
  drags, which send raw indexes, are untouched.
- Expand/collapse, flyouts and the search index are unaffected:
  a confirmed move reloads the page, and node edits/adds were
  already re-indexed instantly (v0.0.15 behavior kept).

## 6. Undo-confirm mechanism (shared)

`Ad4Undo` gained an **optional** confirm step. A pending undo
can carry a verb ("Added" / "Moved") and a confirm
title/message; clicking Undo then opens EUConfirm first and
only undoes on confirm — canceling leaves the toast and its
pending entry untouched. The server marks node creates with
`X-Ad4-Undo-Action: add` and drag answers with
`undo_action: "drag"`; `undoOptsForAction` in app.ts turns
those into:

- "+ ADD": *"Are you sure you want to undo the + ADD
  operation? This will remove '<name>'."*
- "DRAG": *"Are you sure you want to undo the DRAG operation?
  This will move '<name>' back to where it was."*

Server side, undoing an add removes the created node
(trash kind `tree-node-added`, stashed at create and at
clone-drag) and undoing a drag moves the node back to its
original tree/parent/slot (`tree-node-moved`, stashed before
the move). **Every other undo in the app keeps its instant
behavior** — deletes carry no action header and no confirm;
the `undo-sweep` suite passes unchanged (97 checks).

## 7. dev.sh dependency checks

`./dev.sh` now checks for node/npm and cargo/rustc before
starting. Missing npm → installs Node via the detected
package manager (`dnf` / `apt-get` / `pacman`, with sudo).
Missing cargo → installs Rust via rustup
(`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs |
sh -s -- -y`), then sources `$HOME/.cargo/env` for the rest of
the script. No supported package manager or no curl → a clear
error and exit, before anything else runs. The `scripts/`
variants do not duplicate this startup path (they are
tmux/no-tmux wrappers around the same steps) and were left
alone.

## 8. import_admindash3.py default tree

The default `--target` is now **`tree`** — the normal
Bookmarks tree — so imported data is immediately searchable in
the default bookmarks. `--target admin_tree` keeps the
v0.0.14–v0.0.36 behavior explicitly. Header docs, the
`merge_tree` docstring and the `--help` text were updated;
idempotency and the `.bak` backup behavior are unchanged
(and now covered by `frontend/tests/import-default-tree.test.mjs`).

## 9. Manage page: three reset buttons

The `#manage-reset` section is now the **last** section of
the Manage page and holds three admin-only buttons, each
behind a **double** EUConfirm (a second "Are you absolutely
sure?" modal) and each taking a full system backup first:

1. **Reset database to defaults** (`POST /admin/reset/seed`,
   as before) — the seeded defaults.
2. **Erase seeded examples** (`POST /admin/reset/erase-examples`,
   NEW) — removes ONLY seeded example data. Identification
   rule: an item is a seed example when its tags contain
   `example` or `#example`. Applied to: tree nodes (all trees,
   recursively — an example folder goes with its subtree; a
   folder holding only examples stays, emptied), My Bookmarks,
   message-board posts, widgets, and kanban cards on every
   board; the `#example` entry is also removed from the site
   tag list. Everything else — user-created data, tree
   structure, users, settings — is preserved. (CopyPasta is
   not touched: its seed ships no items and `CopyItem` has no
   tags, so nothing there is identifiable as a seed example.)
3. **Reset to empty trees** (`POST /admin/reset/empty-trees`,
   as before) — empties Bookmarks + Administrative + My
   Bookmarks, leaves the rest of the site data in place.

## Verification

- `cargo test`: **267 passed** (lib 49, bin 204 incl. the new
  erase-examples test, migrator integration 7, doc/other 7) —
  including new tests for the v22→v23 kanban wrap and the
  updated v18→v19 chain assertion (columns now read under
  `boards[0]`).
- Frontend build + `tsc --noEmit`: clean.
- New suites, all passing: `kanban-multiboard` (legacy
  migration, CRUD, clone independence, per-board isolation,
  delete/create undo, last-board refusal),
  `navbar-plus-drag` (anon gating, placement notes, in-folder
  and after-link creation, add-undo, cross-tree drag +
  drag-undo), `undo-confirm` (confirm wiring in source and
  bundle; delete keeps NO action header), `import-default-tree`.
- `reset-defaults` extended for all three resets + the double
  modal + last-section placement: passes.
- Full frontend sweep: see the delivery report — every suite
  in `frontend/tests/*.test.mjs` was run.
- Live HTTP smoke (throwaway DATA_DIR): boot + admin login;
  kanban subnav served; board create/clone/delete + undo;
  navbar "+" add with `X-Ad4-Undo-Action: add`; erase-examples
  removed only the tagged seed data and kept user data;
  backup download + restore round-trip with multi-board data.

**Not verified by eye**: there is no interactive browser for
localhost in this environment, so the visual siting of the
subnav tabs, the hover "+" reveal, the blue drag lines and the
confirm modals' wording in a real browser are on the eye-check
list appended to TODO.md. All of the above was verified at
served-HTML / built-bundle / headless-suite / live-HTTP level.


