# admindash4 v0.0.75 — Message Board read/write = board admin (two modes only)

Schema **stays v37** — no migration, no dataset change. JSON
is still the default storage. The two open decisions (My
Bookmarks per-user vs admin-only, migration A vs B) are still
open and still not implemented either way.

Verified: cargo **383 passed** (382 baseline + 1 new),
frontend build + typecheck clean, node harnesses
**198/215 effective** (17 persistent failures, same names
as the v0.0.75 baseline run on the untouched v0.0.74 tree,
which was 197/214; new `v075-items` 53/53 in real
Chromium), Playwright **58 passed / 24 failed / 5 did not
run** (same failure names as baseline). Home page fresh
seed: 777,334 B anonymous / 844,207 B logged in (v0.0.74:
775,998 / 842,828 — the new help/read-only strings).

## Reading order — smallest change first

1. **Kanban column delete** (`backend/src/apps/kanban/mod.rs`
   `board_markup` + `delete_column`) — two lines, the same
   leftover in miniature.
2. **Board icons** (`backend/src/apps/board/mod.rs`
   `icon_row` + `post_markup`) — one `can_write` decides
   every icon.
3. **Board handlers** (same file: `require_board_write`,
   `remove`, `toggle_protect`, `edit_form`, `update_post`,
   `move_post`) — the server side of the same rule.
4. **Help text + i18n** (`render_panel` help line,
   `i18n/catalog.json` + fragments) — the words now name the
   viewer's mode, EN + JA.
5. **Notes**: `notes/ROLE-ACCESS.md` (new two-modes
   section), `notes/OPERATOR-GUIDE.md`, the ACL model
   comment in `backend/src/model.rs`.

## The request

Lock: "Can you make sas and editor even though they have
read/write, i noticed on the messageboard they didnt have
access to DELETE for messageboard posts, make them be admin
so that they can do whatever to the messageboard. I think
we had like a nonadmin acces thingy, can you clean it up
and make sure that there are 2 modes for the mesagboard
readonly and admins which meaans "read/write" on the
managepage to the messageboard. Thanks! This way, when sas
or editor login, they can see all the icons and click
delete on a message to delete it."

He was right about the "nonadmin acces thingy": the
v0.0.73/74 role matrix said sas/editor (power) had Message
Board read/write, but an older restriction layer still sat
on top of it. The matrix let them post; the old layer hid
Delete and the lock, and refused protected-post edits.

## Two modes only

The Manage → Role access row for the Message Board is now
the single source of truth (`Viewer::can_write("board")`):

- **Read/write ticked = board admin.** Every icon shows and
  works, on the home panel and on `/board`, in single-line
  and full view: New post, edit ANY post, delete ANY post,
  pin, clone, protect/unprotect, drag re-order,
  mark-as-new, Excel export, search, per-page/sort controls.
  Exactly what an admin-group user could always do — admin
  is unchanged, because admins are read/write everywhere.
  sas and editor are board admins by default.
- **Read-only unticked = view only.** No post/edit/delete/
  pin/clone/protect/drag icons and no New post button; the
  read controls (search, sort, per-page, single-line toggle,
  Excel export) stay. The server refuses writes: 403 for a
  logged-in read-only user (`require_board_write` in every
  handler, plus the `acl_guard` middleware in `main.rs`
  refusing even earlier), 401 for anonymous — anonymous is
  exactly as before, read-only with no icons. none/none
  shows this mode.
- **The matrix decides, not the group name.** Untick
  power → Message Board and sas becomes read-only on the
  board; tick none → Message Board and none becomes a board
  admin who can delete. The harness proves both flips live.

Protected posts: protection is now only a safety catch, not
a permission. A board admin can edit, move, unprotect and
delete a protected post; deleting one still asks twice
(the shared two-step confirm, cancel at the second modal
keeps the post), and the Undo toast restores a delete
whoever made it. Editing someone else's post never changes
its author: the Author field stays locked in the form and
the submitted value is not applied.

## Old non-admin checks removed (the cleanup)

Every Message Board permission check was audited (Maud
templates, handlers, `acl_guard`, frontend TS — the TS had
no permission checks of its own, only the confirm flow).
Removed, all in `backend/src/apps/board/mod.rs` unless
named:

- `icon_row`: `can_delete = v.is_admin()` (Delete icon
  admin-only) → board read/write.
- `icon_row`: protect/lock button rendered only for admins
  → board read/write; the dead "protected, only an admin
  can delete" hint branch (unreachable: it needed
  not-admin and admin at once) deleted.
- `icon_row`: edit icon required admin-or-unprotected →
  board read/write, protected included.
- `post_markup` (both views): drag grip hidden on protected
  posts for non-admins, lock badge admin-only → grip and
  badge follow board read/write.
- `edit_form`: protected post refused (403) for non-admins
  even to open the form → removed; the composer's Delete
  button now keys on `can_write("board")`, not `is_admin()`.
- `update_post`: author-match rule (edit only your own
  posts unless admin) and protected-post admin check →
  both removed.
- `remove` (DELETE): `if !v.is_admin()` 403 → the one
  `require_board_write` gate (401 anonymous, 403 read-only).
- `toggle_protect`: admin-only → `require_board_write`.
- `move_post`: protected post movable only by admin →
  removed.
- `require_login` renamed `require_board_write`: it is the
  board's one write gate, used by compose/edit forms and
  every mutation (create, update, delete, clone, pin,
  protect, move).
- The module doc, `model.rs` ACL comment and a stale
  `app.ts` comment rewritten so the old layer is not
  re-added by accident. There is now no `is_admin` left in
  the board module at all.

What deliberately did NOT change: anonymous access (still
read-only, no anonymous posting), the visibility banner on
`/board` (still shown to navbar writers — it is about app
visibility config, not board writing), Widgets protect and
CopyPasta protect (their own rules, not asked about), and
every other admin-only guard (users, backups, storage,
sync settings, the matrix itself).

## Kanban: same leftover, same fix

Kanban had the identical mechanism in exactly one place:
column delete was admin-only (button in `board_markup`,
check in `delete_column`), while card delete and whole-
board delete already followed the kanban matrix row — a
power user could delete a whole board but not one column.
That is clearly the same "2 modes" intent, so column
delete now follows kanban read/write too, and the kanban
intro text and column-delete tooltip no longer say "admin
only" (EN + JA). No `is_admin` remains in the kanban module
either.

## Words updated (EN + JA, append-only)

Catalog 2778 → 2779 keys, none dropped; fragments updated
to match (no blind merge). Changed values: board help
(read/write wording; logged-out line drops "Only admins
can delete"), new `board.help_read_only` shown to
read-only logins so the help line names your mode,
protect tooltip ("deleting it then asks twice"), the
protected-delete hint and the now-unused protected/own-post
error strings (kept, reworded to read/write), Manage
Role access note (board/kanban have no admin-only layer),
kanban intro + column-delete tooltip.

## Tests

- New cargo test `board_read_write_is_board_admin` through
  the real router: none delete 403, anonymous 401, sas
  unprotects/edits/deletes admin's protected post, author
  preserved. The old `delete_button_is_admin_only` unit
  test is rewritten as `board_icons_follow_the_matrix`
  (admin + power see every icon on a protected post;
  read-only + anonymous see none).
- New harness `frontend/tests/v075-items.test.mjs` (53
  checks, real Chromium): sas/editor/admin/none/anonymous
  icons on home + `/board`, sas UI delete + Undo restore,
  protected delete second confirm (cancel keeps, confirm
  deletes), edit/protect/pin/clone/move, kanban column
  create+delete as sas and 403 as none, read-only write
  refusals (create/edit/delete/protect/pin/clone/compose/
  edit-form all 403), matrix flips both ways.
- One existing expectation changed on purpose: the
  Playwright editor spec "editor editing a post sees no
  Delete button (admin-only)" is now "editor editing a post
  sees Delete (board read/write = board admin, v0.0.75)"
  and expects the composer Delete button. No other harness
  expectations changed.

## Try first

1. Login sas/operator → home and `/board`: every post,
   including a protected one, shows grip, pin, copy,
   pencil, lock and X. Delete a post; Undo brings it back.
   Delete a protected post: it asks twice.
2. Login editor/editor: same icons.
3. Login none/none: no write icons, read-only help line,
   search/sort/Excel still there.
4. Manage → Role access: untick power → Message Board,
   login sas again — read-only board. Re-tick. Tick
   none → Message Board, login none — full board admin.
   Untick again to restore the defaults.
5. Kanban as sas: each column head has the X; delete a
   throwaway column (Undo restores it).

Not verified in the sandbox: Firefox by eye, layouts at
your width/zoom, real Docker/nginx/LAN hosts, domain
(Windows auto-login) users — they resolve to the none
group, so they are board read-only until you tick
none → Message Board, and then they are board admins like
anyone else with the tick.
