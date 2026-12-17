
# admindash4 v0.0.41 — Restore actually restores; kanban delete + floater; navbar clone is back

Schema unchanged (v25). Cargo 284 tests. Frontend: build +
tsc clean, all 130 suites pass, including five new ones
(`restore-matrix`, `restore-browser`,
`nav-reveal-closed-flyout-browser`,
`navbar-actions-matrix-browser`, `history-diff-highlight`).

Existing suites updated for the new behavior, each with an
in-file comment: `kanban-multiboard` (last-board delete now
succeeds), `kanban-contents` (its restore scenario now uses
the delete's own pre-change backup — the old capture relied
on post-change backups), `single-json` + the store cargo
test (byte-identical comparisons now set `backup_meta`
aside: a restore legitimately advances that bookkeeping
pointer to its safety snapshot), `navbar-pencil-align`
(the row chain is pencil → plus → clone → toggle now),
`cleaner-recursive-fetch` (version pin 0.0.41), and
`kanban-boards-browser` (comments: Delete renders from the
first board on).

## 1. CRITICAL FIX — History / Backup restore did not restore

**Figa's repro (v0.0.40):** renamed the kanban board "Main
Board" → "main stuff duties01"; Manage → History showed the
change; clicked **Restore folder**; it said restored; the
board name was UNCHANGED — and History gained a new entry
described as the original rename, as if the restore had
re-logged it.

**Root cause (reproduced first, then read from the code):**
the system backup behind each History row was a
**post-change snapshot** — `store.rs` wrote the file first
and snapshotted afterwards, and the manifest was then
stamped with the description of the change that had just
been made. The row *described* the change, but the backup
*contained* the state WITH the change, so "Restore folder"
faithfully put back the renamed state. The per-file history
snapshots one table below had the **opposite** semantics
(they are taken before each write) — two restore layers,
opposite conventions, one page. And a restore's own safety
snapshot was left with an empty description, so after a
restore the newest *described* entry was still the original
change — the restore appeared to have re-logged it.

**The fix (backup.rs + store.rs):**

- A mutation's system backup is now taken **BEFORE** the
  write, exactly like the per-file snapshot, then stamped
  via a new `backup::retcon_manifest`: the manifest gains
  the change's plain-language description, a recomputed
  minidiff (snapshot-vs-new-state), and a new field
  `semantics: "before"` — "this backup holds the state from
  BEFORE the change its description names; restoring it
  undoes that change."
- Restores stamp their safety snapshot the same way:
  *"Restored the state saved in backup folder "X". This
  backup (stamp) holds the state from BEFORE that
  restore — restoring it undoes the restore."* — so the
  newest History entry after a restore describes the
  RESTORE, and a restore is itself undoable from the same
  table.
- The History page copy now says this out loud, and rows
  whose backup predates the convention (legacy, taken
  after their change) carry a muted note saying so.
- **No schema bump, no backup breakage:** `semantics` is an
  additive manifest field with a serde default (`""` =
  legacy "exact state this backup holds"). A pre-v0.0.41
  backup still restores byte-for-byte what it contains
  (proven by a cargo test that strips the field).

**Field coverage audit:** the data file is ONE JSON file
and every snapshot/backup copies the whole data directory,
so coverage is by construction — but it is now also
*proven* per area (below). Top-level `AdmindashData`
fields, all in `admindash4.json`, all in every snapshot,
backup folder and backup ZIP, all applied on restore:
`site`, `apps`, `tree` (incl. the tree registry),
`admin_tree`, `posts`, `widgets`, `kanban`,
`admin_bookmarks`, `users`, `domain_users`, `user_prefs`,
`ad`, `tags`, `copypasta`, `remoteshell`,
`widget_history`, `backup_meta`, `dns_dhcp`,
`schema_version`. The one documented exclusion is file
*bytes* that live outside the JSON by design — CopyPasta
file payloads under `data/copypasta/` and uploads under
`data/uploads/` ("a dataset backup is not a media backup",
RUNBOOK §3); their metadata is in the JSON and restores.

**Restore coverage matrix** — every cell is an automated
check in `frontend/tests/restore-matrix.test.mjs` (95
checks) or `restore-browser.test.mjs`:

| App area | History → Restore folder | Backups page → Restore | ZIP download → upload restore | Per-file snapshot restore |
|---|---|---|---|---|
| Kanban board rename (Figa's repro) | ✅ byte-identical + `/kanban` serves the old name at once + later mutation doesn't resurrect | ✅ byte-identical | — | — |
| Bookmarks tree: add node | ✅ | — | — | ✅ |
| Administrative tree: add node | ✅ | — | — | — |
| Tree rename (registry name) | ✅ | — | — | — |
| My Bookmarks: add item | ✅ | — | — | — |
| Message board: edit post | ✅ | — | — | — |
| CopyPasta: edit note | ✅ | — | — | — |
| Widgets: edit widget | ✅ | — | — | — |
| RemoteShell: edit host | ✅ | — | — | — |
| DNS/DHCP: config save | ✅ | — | — | — |
| Site settings: save | ✅ | — | ✅ (state A → download → state B → upload → A) | — |
| Users: create user | ✅ | — | — | — |
| Restore of a restore | ✅ restoring the safety entry re-applies the change | — | — | — |

Every History-mechanism row also asserts: the newest backup
is stamped `semantics: "before"`, and after the restore the
newest entry describes the restore itself. The browser
suite drives Figa's exact repro through the real UI
(rename modal → History → Restore folder → confirm modal →
name reverted on the page and in the file → restore the
restore → rename re-applied). Store-level cargo tests:
`mutation_backup_is_pre_change_and_restore_undoes_the_change`,
`legacy_backup_without_semantics_field_still_restores`.

**Dead code removed in this area:** the store's
`pending_description` field and `system_snapshot_locked`
(the post-write snapshotting path) are gone; the History
page's two near-identical table renderers (full page vs
live fragment, ~200 duplicated lines in admin.rs) are now
ONE shared `history_tables_markup` used by both.

## 2. Kanban

- **Delete board is always in the subnav.** Until now the
  button was gated on `boards.len() > 1` and the handler
  refused the last board ("You cannot delete the only
  board"), so a one-board kanban appeared to have no
  Delete anywhere. **Deleting the LAST board is now
  allowed**: /kanban shows a friendly empty state ("No
  boards yet — create your first board with the New board
  form above") and a fresh board can be created right
  there. One delete flow, unchanged: EUConfirm → DELETE →
  undo toast (confirm-modal undo) → history entry. The
  matching guard in the board-create undo (trash.rs) is
  removed too — undoing the creation of the only board
  lands on the same empty state.
  - Root support: `KanbanFile::effective_boards` /
    `normalise_boards` no longer synthesize a phantom
    "Main Board" when `boards` is empty — the legacy
    columns fold only fires when legacy columns actually
    exist. `board_mut` returns `Option` now: card/column
    mutations against a zero-board file fail cleanly
    instead of panicking on `boards[0]`.
- **The subnav is a floater**, like CopyPasta's and
  RemoteShell's: sticky (`top: 52px` under the top bar,
  `top: 8px` in left mode), surface background, border,
  radius and shadow — carried in kanban.css itself,
  because the kanban page does not load pages.css (the
  v0.0.40 lesson).
- **Rename modals select the whole name.** The board
  rename, column rename (when editing) and tree rename
  forms now carry `data-select-all` next to `autofocus`;
  the shared modal focus helper in app.ts selects the
  text after focusing, so typing immediately replaces
  the name. (One helper does this for every modal — see
  the audit note in §3.)

## 3. Navbar

- **Clone is BACK on rows** (Figa explicitly reverses the
  rows-stay-clean rule for clone): every folder row, URL row
  and nested row in Bookmarks, Administrative, cloned trees
  and My Bookmarks now shows the copy/clone hover button
  alongside pencil and +. One new shared helper renders it
  for the site trees (`layout.rs::clone_new`, in
  `menu_item`, same `can_edit` gate as pencil/plus); My
  Bookmarks' separate row renderer got the identical button
  (its clone posts to `/bookmarks/{id}/clone?list=…`). It
  runs through the existing document-delegated clone-item
  handler — Undo toast, reveal, history entry, as before.
  Two handler bugs had to be fixed for rows to work at all:
  the nav-edit guard's `stopPropagation` would have starved
  the delegated clone handler (clone buttons are now
  excluded from it), and the clone toast's fallback label
  could read a STALE title out of the closed modal's
  leftover form (it now only reads the modal while it is
  actually open).
- **My Bookmarks list clone fixed ("list not found").**
  Cloning the default list 400'd whenever the user had no
  stored default-list entry yet — the entry is created
  lazily on first add, and `list_clone` looked the source
  up with the strict finder while the form handler
  fabricated the default list regardless. The clone now
  resolves the default list with the same ensure-semantics
  as rename (an absent default entry clones as an empty
  list); an unknown EXTRA list still 404s. Verified live:
  fresh user → clone default list → 303, new "(copy)"
  section in the navbar and the data file. (Rename/delete
  were audited for the same trap: rename already ensured,
  delete refuses the default before any lookup.)
- **Reveal after + add from a closed folder — root-caused
  (two bugs).** (1) The flyout click handler stepped aside
  for pencil/clone clicks but NOT for **+** clicks: clicking
  a folder's own + *closed its pinned flyout before the add
  modal even opened* (or spuriously opened a closed one), so
  the nav refresh's snapshot of "which flyouts were open"
  came up empty and the new row landed in a closed pane.
  The handler now steps aside for `.nav-add`/`.nav-pin`,
  and + gets the same event guard as the pencil.
  (2) The two nav refreshes (sidebar + topbar) raced:
  `refreshTopNav`'s first act is `closeAllFlyouts()`, so
  the second refresh could close the chain the first one
  had just revealed. A new `refreshBothNavs(reveal)` runs
  them serialized with the ACTIVE nav last, and is now
  used by the modal-save, tree-button, post-change and
  drag paths — the parallel implementations are gone.
  Proven by `nav-reveal-closed-flyout-browser.test.mjs`:
  hover-open a closed folder → + on a child row → submit →
  the new row is inside the open flyout AND the viewport
  with `.nav-changed`; pinned flyout + the folder's own +
  → flyout still open while the modal is up (the pre-fix
  failure), still open 1.5 s later.
- **Delete red flash (new, Figa's ask).** In the shared
  delete flow, after the confirm and BEFORE the fetch, the
  row gains `.nav-deleting` — a ~600 ms red flash/fade
  (`@keyframes nav-deleting-flash`, next to `.nav-changed`)
  — then the delete proceeds exactly as before (Undo toast
  unchanged). Scoped to navbar node deletes (site trees +
  My Bookmarks); a 40 ms-interval recorder in the browser
  suite proves the class is on the row, in the DOM, before
  removal.
- **My Bookmarks + wording fix** (found by the matrix): a
  nested link's + carries both `parent` and `after`; the
  add form's text said "inside the folder" while the insert
  lands AFTER the clicked sibling. `after` now wins, like
  the site trees.
- **Audit matrix** — `navbar-actions-matrix-browser.test.mjs`
  (96 checks, all through the real UI): for {Bookmarks,
  Administrative, My Bookmarks default} × {root folder,
  root URL, nested folder, nested URL} — pencil, + and
  clone all present; pencil opens the edit modal with the
  right title; + opens the add modal with the right
  placement text; clone creates a copy with a FRESH id that
  appears in the nav and the data file; plus the header
  clone of the My Bookmarks default list end-to-end.
  (Cloned trees render through the same `menu_item` as the
  built-ins — covered by construction and by the tree
  suites; the My Bookmarks EXTRA list is covered by the
  default-list clone test creating one and by
  `my-bookmarks-tree`.)

## 4. History minidiff highlighting

Changed lines in a History row's minidiff are now wrapped
in `<span class="diff-hl">` — a translucent amber
(`rgba(255, 213, 79, .45)`) that reads as light yellow in
both themes; the `file.json: + ` prefix stays plain so the
eye lands on the changed VALUE. One shared renderer
(`minidiff_line_markup`) serves the full page and the live
fragment. Proven by `frontend/tests/history-diff-highlight.test.mjs`
(16 checks, markup-level, both tables).

## 5. Duplicate / dead code audit (Figa's meta-request)

- History tables: two parallel renderers → one shared
  function (above).
- Store: post-write backup path (`pending_description`,
  `system_snapshot_locked`) deleted; one pre-write backup
  convention for BOTH restore layers now.
- Kanban: the "only board" rule lived in THREE places
  (subnav gate, delete handler, create-undo guard) — all
  three removed together; the empty state is one shared
  markup function used by the page and the fragment.
- app.ts modal focus: the "[autofocus] wins, else first
  field, then .focus()" logic existed in THREE places
  (dialog open, the #modal-body swap helper, the
  dirty-guard refocus) — all three now share
  `focusWithSelectAll`, which is also what makes the
  rename forms' `data-select-all` work everywhere at once.
  (Two other focus sites — the widget-form "n" shortcut and
  the inline widget-form swap — are not modal dialogs and
  were deliberately left alone.)
- Navbar refresh: the sidebar/topbar refresh pair had
  parallel orderings in four call paths — unified into
  `refreshBothNavs` (see §3).
- Navbar row renderers: site trees and My Bookmarks still
  render through two functions (`menu_item` /
  `my_menu_item`) because their row ACTIONS genuinely
  differ (different clone/delete endpoints), but the row
  action SET is now identical and matrix-tested on both;
  the v0.0.39 note stands that a full merge would need the
  per-user list model folded into the tree model.


