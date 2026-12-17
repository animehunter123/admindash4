# admindash4 v0.0.73 — tree export/import zip + role ACL groups

Schema **v35 → v36** (migration below). **JSON is still the
default storage**; the new access matrix is a dataset
section, so it syncs, backs up, and works in SQLite mode
(verified: `access` row in the `sections` table, sas board
post in SQLite mode). Sync itself is untouched, but **v36
data is refused by older copies** as designed — upgrade
every syncing copy before turning sync back on between
them. The two open decisions (My Bookmarks per-user vs
admin-only, migration A vs B) are still open and still not
implemented either way; My Bookmarks is deliberately not a
matrix row (your own lists stay writable).

Cargo: **372 passed** (366 at the v0.0.72 baseline), 0
failed. Frontend: build + `tsc --noEmit` clean. New harness
`frontend/tests/v073-items.test.mjs` (**45 checks, all
pass**) in real Chromium against a real server, starting
from a v35 dataset so the migration is exercised: admin2
login, matrix UI, export/import-as-new/import-over with
confirm + Undo both ways, corrupt zip rejected, Alt-drag
divider renumber, sas navbar-refused/board-allowed, power
tree-write but users/access refused, matrix change taking
effect, user create/duplicate/delete safeguards.
Full battery, working tree: node harnesses **197/213**
effective after rerunning the failures (baseline 194/211;
the 16 persistent failures are a strict subset of the
baseline's 17 — `v052-visibility-banner` passes now; two
harness expectations were updated for the new UI:
`manage-greyed-toast` allows the matrix's 11 disabled
admin boxes, `v057-items` expects the Import button in
the tree button group), Playwright **58 passed / 24
failed / 5 did not run** (baseline 56/26/5, failure names
a strict subset). The same battery from the extracted zip
built from scratch: cargo 372 passed, frontend build +
typecheck clean, node harnesses **196/213** effective
(the 17 persistent failures are exactly the baseline's
17), Playwright **58/24/5**. Home page 772,088 bytes
anonymous / 838,924 logged in (fresh-seed smoke; growth
is the new i18n copy plus the matrix/import UI). Smoke:
`/`, `/board`, `/buttonboard`, `/kanban`, `/copypasta`,
`/login` 200 anonymous, expected 303s (`/links`,
`/remoteshell`, `/admin/tree`, `/sync`); admin2 and sas
log in with groups admin/none; Manage 200 as admin2.

## Reading order — smallest change first

1. **Divider renumber helper** (`backend/src/model.rs`
   `renumber_placeholder_dividers` + tests; `clone_node`
   now uses it) — item 4's core, ~30 lines.
2. **Group + matrix types** (`backend/src/model.rs`
   `Group` / `ACCESS_APPS` / `AccessFile` + defaults test)
   — the whole ACL data model in one place.
3. **Migration** (`backend/src/schema.rs`
   `ad4_v35_to_v36` + test) — groups from roles, access
   defaults, admin2 once.
4. **Viewer + guard** (`backend/src/auth.rs` fresh group
   resolution, `Viewer::can_write`; `backend/src/main.rs`
   `acl_guard` + `acl_app_for_path`) — enforcement.
5. **Manage UI** (`backend/src/admin.rs` Role access block
   in Pages & sections, tree Export/Import buttons, user
   Group select) and the import/export handlers
   (`tree_export` / `tree_import_form` / `parse_tree_zip` /
   `tree_import`).
6. **Frontend** (`frontend/src/app.ts`
   `form[data-ask-import-tree]` confirm) — the only
   frontend change besides i18n.
7. **Notes**: `notes/ROLE-ACCESS.md`,
   `notes/TREE-IMPORT-EXPORT.md` — the models in plain
   words, with the matrix table.

## 1. Manage: export tree zip / import tree

With a tree selected in Manage, **Export tree zip**
downloads `admindash4-tree-<slug>-YYYYMMDD-HHMMSS.zip`
containing `tree.json` (format `admindash4-tree` v1: name,
icon, admin_only, expand/navbar/buttonboard/autosort
switches, nodes verbatim, schema + exported-from version +
date) and a `README.txt` warning that secrets travel with
it. **Import tree zip** opens a modal: pick the file, then
**import over** the selected tree or **as a new tree**.

- Import-over replaces the contents; the target keeps its
  name/icon/switches unless **Use the file's name and
  icon** is ticked (name must then be unique). A confirm
  modal names the tree being replaced first.
- Import-as-new takes the file's name (made unique
  `Name2`, `Name3`, …), icon and switches, fresh registry
  entry.
- Both are undoable from the toast.
- Validation is total before any write: readable zip,
  `tree.json` present (≤ 20 MB), format/version match,
  schema not newer than this copy, name 1–80, valid icon.
  A bad file changes nothing and says why.
- On the way in: node ids regenerated, depth/count capped,
  invalid icons dropped, custom icons only under
  `/uploads/icons/`, duplicate `DIVIDERnn` renumbered,
  duplicate sibling titles get ` (copy)`.
- Admin-only, like the rest of tree administration.

Format documented in `notes/TREE-IMPORT-EXPORT.md`.

## 2. Role ACL: admin / power user / none × read-only / read-write

Every user is in one of three groups. Manage → Pages &
sections → **Role access** is the matrix Lock asked for:
one row per webapp (Navbar, Button Board, Message Board,
Widgets, Links, Kanban, CopyPasta, RemoteShell, Cleaner,
Sync, Manage), checkbox columns per group — ticked =
read/write, unticked = read only. (It is a block inside
Pages & sections rather than a literal extra column in the
apps table: the apps table is per-webapp visibility/order,
the matrix is per-group, and one table with three checkbox
columns reads better than eleven rows × three columns
squeezed into the apps grid.) The admin column is checked
and disabled and is not stored — admin is always
read/write and cannot be locked out.

Defaults preserve the old roles: **power user** (old
editor) writes all content, read-only Manage/Sync;
**none** (old user, sas) read-only navbar/ButtonBoard/
Widgets/Links/Cleaner/Sync/Manage, read/write Message
Board/Kanban/CopyPasta/RemoteShell. So sas has no navbar
pencils but can post to the board, as asked. One deliberate
tightening: none is read-only for the Cleaner (any
logged-in user could run its read-only steps before; step
3 was already admin-only).

Enforcement is server-side: one middleware
(`acl_guard`) maps each logged-in write request to its
webapp and answers 403 before the handler if the group is
read-only there. Group + matrix resolve fresh per request,
so a group change or account deletion bites on the next
request (deleted/renamed accounts' sessions log out).
Anonymous behaviour is unchanged; login/logout, own
preferences and My Bookmarks are always writable by their
owner; Undo keeps its 5-minute token model (only the
changer ever holds the token); sync peer traffic keeps its
shared-secret auth. The matrix restricts on top of the
older admin-only guards — ticking Manage/Sync read/write
for power does not grant user management, the matrix
itself, backups/reset, storage switching, the sync token,
Cleaner settings, board protect/delete or Kanban column
delete. Read-only pages hide edit affordances or show a
read-only note (CopyPasta/RemoteShell/Cleaner).

Stored in the dataset: `users[].group` (old `role` kept in
sync) + the `access` section — so it syncs and backs up,
and in SQLite mode it is one `sections` row. Full model:
`notes/ROLE-ACCESS.md`.

**admin2** (password `admin2`, seed convention; login
hints stay hidden) is in the seed and added once by the
v35→v36 migration if absent. `admin` is untouched.
Deleting admin2 later sticks.

## 3. Create/delete user modal

The existing Manage Users modals (create/edit/clone/delete)
now carry a **Group** select (admin / power user / none)
instead of the role select, and the table shows the group.
Duplicate usernames blocked case-insensitively; you cannot
delete yourself or delete/demote the last admin; delete
confirms first, is undoable, and revokes the user's
sessions immediately. A deleted user's My Bookmarks lists
are kept — undo, or recreate the username, and they return.

## 4. Alt-drag DIVIDERnn renumbering (folded-in fix)

Alt-drag clone bypassed the renumbering the row clone and
clone modal do: a plain divider became `DIVIDER02 (copy)`,
a folder containing `DIVIDER01` duplicated the name. One
shared pass (`model::renumber_placeholder_dividers`) now
runs for clone, same-tree Alt-drag clone, cross-tree
Alt-drag clone and cross-tree move (drag and move-submit):
placeholder dividers whose number is taken in the
destination get the next free number, `(copy)` is never
added to a placeholder, labelled dividers are untouched.

## Migration v35 → v36

Once, on first start: each user's `group` is filled from
their old `role` (admin→admin, editor→power, user→none; an
existing valid group is kept and `role` re-synced), the
`access` section is created with the defaults above (a
custom matrix is kept), and `admin2` is added if absent.
Older copies refuse v36 data — upgrade all syncing copies
together.

## Not verified in the sandbox

Real Docker Compose/nginx/LAN peers and short hostnames;
Firefox by eye; layouts at Lock's width/zoom; more than
2–3 syncing copies (and mixed-version refusal on real
hosts); musl build on Rocky/CachyOS; sqlite3 CLI in Lock's
container; AD/domain-user group resolution on a real
domain (code path: domain → none); kill-mid-sync-apply.
