
# admindash4 v0.0.39 — search follows the navbar, My Bookmarks is a real tree, undo + history everywhere

Built on Figa's v0.0.38 (the delivered zip). Schema **v24 → v25**.
Cargo: **282 tests pass** (272 at v0.0.38 + 10 new). Frontend:
**119 suites** (115 at v0.0.38 + 4 new/extended — see §10).

Everything below answers the nine asks in Figa's v0.0.39 list, in
his order.

---

## 1. Kanban page layout

The boards subnav is now two stacked rows:

- **Row 1 — the control toolbar**: New board / Rename / Clone
  board / Delete board (unchanged cluster, still one no-wrap row).
- **Row 2 — the board list**: one tab per board, **centered**, wraps
  tidily as boards come and go.
- The **selected board's tab is yellow** (`#ffd23f` background,
  dark text, amber border — readable on every theme, light or
  dark), so it is unmistakable which board Rename / Clone /
  Delete will act on. The v0.0.38 duplicate-class fix is kept and
  the tab now also carries `aria-current="page"`.

Proven in headless Chromium (`kanban-boards-browser` suite, new
assertions): toolbar bottom ≤ list top, list center == subnav
center (838px == 838px), active tab's computed background is
exactly `rgb(255, 210, 63)`.

## 2. notes/ exercises — ONE clean tree

Everything exercise-related now lives under `notes/exercises/`
and nowhere else. `notes/exercise-defs/`,
`notes/exercises-generator.py` and `notes/future-extra/` no
longer exist.

```
notes/exercises/
  README.md                  <- the single course map
  <language>/                (javascript, python, rust, axum,
    <level>/                   maud, typescript, htmx)
      NNN-slug/README.md       level = beginner | intermediate | advanced
  future/<technology>/NNN-slug/README.md
                               (sqlx, sqlite, postgres, mongodb, react)
  generator/
    exercises-generator.py     (paths updated; --verify checks the NEW layout)
    defs/*.json                (one per track, `path` field per def)
```

Move map (all **1,900 exercises preserved**, slugs/numbering kept):

| v0.0.38 track | v0.0.39 location |
|---|---|
| javascript-beginner | javascript/beginner |
| javascript-advanced | javascript/advanced |
| python-beginner | python/beginner |
| python-advanced | python/advanced |
| rust-basic | rust/beginner |
| rust | rust/advanced |
| axum-basic | axum/beginner |
| axum | axum/advanced |
| maud-basic | maud/beginner |
| maud | maud/advanced |
| typescript-basic | typescript/beginner |
| typescript-intermediate | typescript/intermediate |
| typescript | typescript/advanced |
| htmx-basic | htmx/beginner |
| future-extra/{sqlx,sqlite,postgres,mongodb,react} | future/{same} |

Verified by script after the move: 19 tracks × 100 folders,
every folder has a README, no solutions anywhere,
`exercises-generator.py --verify` passes against the new layout.
Each language folder gained an index README; references in
`notes/README.md`, `notes/FUTURE-IDEAS.md` and the root
`README.md` were updated. (Top-level notes guides are unchanged,
as asked.)

## 3. Cloned trees closed by default

A cloned tree's navbar section no longer renders `open` — clones
start **closed** on clone and on every fresh page load, whatever
the source tree's state. (If YOU open one, the sidebar's existing
open-state memory still remembers your own choice; a brand-new
clone is never in that memory.) Asserted in the new
`my-bookmarks-tree` browser suite. Cloned My Bookmarks lists
already behaved this way and still do.

## 4. SEARCH — the box searches what the navbar shows

The old model is gone. Previously, site settings
(`search_scope_anon` / `search_scope_user`:
bookmarks/administrative/both) decided the index, the defaults
were wrong for both login states (visitors got Bookmarks only;
logged-in users got Administrative only), and Manage offered
"Bookmarks only / Administrative only / Both lists" choices that
did not match what anyone could see.

**Now (exactly Figa's spec):**

- **Logged out**: the index covers the **public trees** —
  Bookmarks + every public cloned tree — and **never**
  Administrative, admin-only clones, or anyone's My Bookmarks.
- **Logged in**: the index covers **everything in your own
  navbar** — Bookmarks, Administrative, every cloned tree per
  its visibility, and **your own My Bookmarks trees**. Another
  user's My Bookmarks are never in your index.
- The rule is derived from visibility at index-build time
  (`pages::search_visibility` / `build_search_index`, shared by
  the home page embed, `/api/search-index`, and the ButtonBoard
  page). The in-bar scope toggle (kept, renamed to **"Public
  trees" / "Admin" / "Everything"**) can only **narrow** a
  logged-in user's own search — never widen it.
- **Security invariant**: the stored `search_scope_anon` /
  `search_scope_user` values are now **inert** (kept in the
  file for compatibility, read by nothing). Even a data file
  that says visitors search "both" cannot leak Administrative
  into the logged-out index. The new
  `search-visibility` suite proves this by writing the hostile
  values straight into the data file and re-reading the index.
- Manage's search settings card now says this in plain words
  ("Search follows the navbar…") instead of the two selects.
- Breadcrumbs use the trees' **current names** (registry), and
  My Bookmarks entries carry the `my:<list>` mark, so the search
  pencil opens the My Bookmarks node editor. Secrets rules are
  unchanged (editors/admins see them; everyone else gets the
  has-secret flag). Edits re-index instantly as before.

Fixture proof (`search-visibility.test.mjs`, 21 checks): terms
unique to Bookmarks / Administrative / a public clone / an
admin-only clone / admin's My Bookmarks / sas's My Bookmarks,
read as anon, admin and sas — every visibility rule above holds,
including under the hostile stored settings.

## 5. My Bookmarks is a REAL tree (schema v24 → v25)

- **Migration** (`ad4_v24_to_v25`): each per-user list becomes a
  Node tree. Existing flat bookmarks become root-level link
  nodes, preserving **id, title, URL, tags, comments, order,
  list membership and the pin** (the pin rides in the node's
  `extra` map as `"pinned": true` — Node has no pinned field).
  The flat array stays in the file, emptied. Idempotent.
- **Same editor**: My Bookmarks add/edit now uses the same node
  editor shape as the site trees — kind (Link/Folder/Divider),
  title, URL (a bare domain becomes `https://…`, exactly like
  Bookmarks — no more forced `http://` typing), tags, keywords,
  comments, new-window, in-navbar, icon picker; Clone and Delete
  live in the modal, like the other trees.
- **Same rows**: the navbar renders My Bookmarks with the shared
  `.tree-node` / `.tree-row` markup, flyouts, hover pin + pencil
  + plus. Drag works **within** a My Bookmarks list (same
  endpoint family as before, now on nodes). Cross-tree drag
  between My Bookmarks and the site trees is **not** included —
  the lists are per-user data; the site-tree drag never touches
  them (stated plainly, as agreed).
- **Backup/restore compat**: a v24 backup with flat bookmarks
  restores and migrates to v25 (cargo test
  `v24_backup_with_flat_bookmarks_restores_and_migrates`); old
  trash entries (flat `bookmark` / `bookmark-list` payloads)
  restore into the node trees.

## 6. My Bookmarks "+" alignment

With the shared row markup, root-level link rows and folder rows
line up exactly. Headless-Chromium geometry
(`my-bookmarks-tree` suite): in **all three** trees the root
folder label and root link label both start at **x = 41px**
(0px spread — the same standard v0.0.38 set for Administrative).

## 7. Tree rename modal — the built-in note

In the header pencil (rename) modal for the three default trees
— **Bookmarks**, **Administrative**, and the **My Bookmarks**
default list — the Delete button stays absent, and an italic
note now explains why, named per tree:

> *The “Bookmarks” tree is one of the built-in trees, so it
> can't be deleted. (You can rename it, and Reset to empty
> trees can empty it.)*

Cloned trees keep their working Delete button (unchanged), and
the server still refuses built-in deletion. Asserted in the
`my-bookmarks-tree` suite (note present + no Delete for the
built-ins; Delete present for a clone).

## 8. UNDO + HISTORY mega-sweep

### 8a. Undo — every mutation

New in v0.0.39 (each with stash + toast + the universal
EUConfirm from v0.0.38, and the right verb — redirect undos now
carry `undo_action`, so a rename toasts "Renamed", not
"Deleted"):

| Action | Undo kind | Verb |
|---|---|---|
| Tree node clone | `tree-node-added` (removes the copy) | Cloned |
| Tree node edit (modal save) | `tree-node-edited` (restores the previous node) | Edited |
| Tree rename | `tree-renamed` | Renamed |
| Tree clone | `tree-added` (removes the clone) | Cloned |
| My Bookmarks node add/edit/delete/clone/drag/pin | `my-node*` kinds | per action |
| My Bookmarks list clone/rename | `my-list-added` / `my-list-renamed` | Cloned / Renamed |
| Kanban card create | `kanban-card-new` | Added |
| Kanban column create | `kanban-column-new` | Added |
| Kanban board rename | `kanban-board-renamed` | Renamed |
| Widget create / clone | `widget-new` | Added / Cloned |
| Message-board post create | `board-post-new` | Added |
| CopyPasta note create | `copypasta-item-new` | Added |

Already covered before v0.0.39 (unchanged): every delete
everywhere (nodes, trees, cards, columns, boards, posts,
widgets, CopyPasta items + delete-all, hosts, users, shortcuts,
backups, tags), node/tree drags and moves, board create/clone,
card/column/post/widget edits and moves (whole-item stashes),
RemoteShell creates/edits (host/group/command stashes),
ButtonBoard = tree nodes (same machinery), DNS/DHCP cleaner
restores.

**Not toast-undoable, deliberately** (fallback named): Manage
settings saves and user-account edits (multi-field forms —
the fallback is **History**: every save is snapshotted +
described, §8b), DNS/DHCP config saves (same fallback), and the
three resets (backup-first + double-confirm by design).

Proof: new `undo-v039.test.mjs` — 46 checks driving the real
HTTP APIs: token present, action kind correct, and
`POST /api/undo/<token>` actually reversing each change above.

### 8b. History — plain-language descriptions

Every store mutation now computes a description from its
before/after data (`backend/src/describe.rs`) at mutation time
and records it as **metadata**:

- in the system backup's `manifest.json` (`description` field),
- in a `descriptions.json` sidecar next to the per-file history
  snapshots (keyed by snapshot name; pruned with them;
  `history()` never lists it as a snapshot, restores reject it).

Manage → History shows the description **prominently above the
minidiff** in the backups table, and the per-file table gained
a **"What changed"** column ("restoring this snapshot undoes
exactly that change"). Entries from before v0.0.39 (or manual
"Backup now") show a clear fallback note instead of a blank.
Descriptions cover: node add/edit/delete/drag/rename in every
tree (site, clones, My Bookmarks, per list), tree clone /
rename / delete, kanban boards (create/clone — clone is
recognized by content — /rename/delete), columns and cards
(incl. card drags between columns), board posts, widgets,
CopyPasta, RemoteShell hosts/groups/commands, users, tags,
Pages & sections, site settings (friendly names), DNS/DHCP
runs and settings, and restores themselves. **Restores behave
exactly as before** — descriptions are never part of the
restored payload (cargo test:
`mutation_records_history_description_and_restore_still_works`).

Proof: describe.rs unit tests per app area + the store
round-trip test + `history-descriptions.test.mjs` asserting
the rendered page ("Renamed tree “Bookmarks” to
“ZqxRenamedLinks”", "Added “ZqxHistoryNode” to …",
"Created the kanban board “ZqxHistoryBoard”").

## 9. Manage resets — unmistakable

- Button 1 now reads exactly **“Reset to defaults…”** (was
  “Reset to #example seeded defaults…”); button 3 reads
  **“Reset to empty trees…”** (was “Empty trees…”). Behavior
  unchanged where it already matched.
- Each button's help paragraph starts with the button's exact
  name and one plain sentence of what it does.
- The `history-descriptions` suite confirms over HTTP:
  reset-to-seed restores the names “Bookmarks”/“Administrative”
  and drops clones; reset-to-empty-trees empties the built-ins,
  keeps them present, and restores renamed names.

## 10. Version, tests, verification

- Version **0.0.39** in VERSION, `backend/Cargo.toml`,
  `frontend/package.json` + lockfile, README title. Schema
  **v25** (migration + tests, incl. the v24-backup restore).
- **Cargo: 282 passed, 0 failed.**
- **Frontend: build + `tsc --noEmit` clean; 119 suites** —
  115 pre-existing (all still green, assertions never weakened;
  the pages.rs search unit tests and three schema tests were
  updated to the new My Bookmarks model with comments) plus
  new/extended: `search-visibility` (21), `undo-v039` (44),
  `history-descriptions` (18), `my-bookmarks-tree` (browser,
  12), and new layout assertions in `kanban-boards-browser`.
- Live HTTP smoke: anon vs logged-in search fixture terms
  (the search-visibility suite IS that smoke, against the real
  server), My Bookmarks add via the unified modal's endpoint +
  search finds it, kanban endpoints unchanged.

**Verification caveat (the usual one)**: no interactive browser
on this machine — visual items are verified at served-HTML +
built-CSS + headless-Chromium (puppeteer) level, which includes
real geometry for the kanban rows and the navbar alignment.
The eye-check list is appended to TODO.md as always.


