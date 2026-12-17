# Role access: groups + per-webapp read-only / read-write (v0.0.73, defaults tightened v0.0.74, board/kanban two modes v0.0.75)

Every local user belongs to one of three **groups**:

- **admin** — read/write everywhere, always. The admin column
  is not stored in the dataset and cannot be unticked, so an
  admin can never lock themselves (or every admin) out.
- **power user** (`power`) — the old *editor* role. The seed
  `sas` account is a power user (v0.0.74).
- **none** — the old *user* role. The seed `none`/`none`
  account is in this group (v0.0.74). "None" means no
  *extra* rights beyond what the matrix below grants; it is
  still a logged-in account.

Manage → Pages & sections → **Role access** is the matrix:
one row per webapp, one checkbox column per group. Ticked =
**read/write**, unticked = **read only** (the page still
opens; edit buttons disappear or a read-only note shows, and
the server refuses writes — see Enforcement). Only admins
can change the matrix; saving it is undoable from the toast.

## Default matrix (what an upgrade gives you)

v0.0.74 tightened the defaults to Lock's model: **power
users write only the Message Board and Kanban; none is
read-only everywhere** (least privilege).

| Webapp | admin | power user | none |
|---|---|---|---|
| Navbar (link trees) | read/write | read only | read only |
| Button Board | read/write | read only | read only |
| Message Board | read/write | **read/write** | read only |
| Widgets | read/write | read only | read only |
| Links | read/write | read only | read only |
| Kanban | read/write | **read/write** | read only |
| CopyPasta | read/write | read only | read only |
| RemoteShell | read/write | read only | read only |
| DNS/DHCP Cleaner | read/write | read only | read only |
| Sync | read/write | read only | read only |
| Manage | read/write | read only | read only |

So: log in as **sas** (power) — no navbar pencils, widgets
read-only, but the Message Board accepts posts and Kanban
cards move. Log in as **none** (password `none`) — read-only
everywhere.

## Message Board + Kanban: two modes only (v0.0.75)

For these two webapps the matrix row is the WHOLE story —
there is no older admin-only layer underneath any more:

- **Read/write ticked = full board/kanban admin.** Every icon
  shows and works: Message Board new post, edit ANY post,
  delete ANY post (a protected post asks twice first — that
  second confirm is a safety catch, not a permission), pin,
  clone, protect/unprotect, drag re-order, mark-as-new, Excel
  export, search; Kanban cards, columns (delete included)
  and boards. sas and editor (power) are board/kanban admins
  by default; admin-group users always are.
- **Read-only unticked = view only.** No write icons, and
  the server refuses writes with 403. Anonymous visitors are
  the same, with 401 on a write attempt (unchanged).

Before v0.0.75 a leftover non-admin restriction layer sat on
top of the matrix (board delete/protect/protected-edit/move
admin-only, edit author-or-admin, kanban column delete
admin-only), so sas/editor had board read/write yet no
Delete icon. That layer is removed; unticking power →
Message Board makes sas read-only, ticking none → Message
Board makes none a board admin — the matrix decides, not the
group name. Editing a post never changes its author. **editor** stays in the power group, so editor
can no longer edit trees/widgets by default; tick
power→Navbar in the matrix (or move editor to admin) if you
want that back.

Two consequences worth knowing:

- **Domain (Windows auto-login) users resolve to none**, so
  they are read-only everywhere until an admin ticks a box
  for none (e.g. Message Board) in Manage → Role access.
- My Bookmarks is still not a matrix row: your own lists
  stay yours to write, whatever your group.

### How the new defaults reach an existing dataset

Schema v36 → v37, once, per matrix column (power, none):

- Column **absent**, or still exactly the v0.0.73 defaults
  (never customized) → replaced with the new defaults
  above. This is how an untouched install gets Lock's
  tightening automatically.
- Column **customized** under v0.0.73 (differs anywhere) →
  left exactly as the admin set it, and the server log says
  so. The app never silently overwrites an admin's matrix.

The same step moves **sas** from none to power (only from
none — a sas an admin made admin is never silently demoted;
password untouched; a missing sas is re-added once with the
seed password) and adds the **none**/**none** account when
no account of that name exists (an existing one is left
completely alone). Deleting either afterwards sticks: the
step runs once.

## Where it is stored

In the dataset, like everything else, so it **syncs and
backs up** with the rest:

- `users.users[].group` — `"admin"`, `"power"` or `"none"`
  per user. The old `role` field is kept alongside and kept
  in sync (admin→admin, editor→power, user→none) so older
  code paths and hand-edited files keep working.
- `access` — `{ "power": { "navbar": true, … }, "none": { … } }`.
  `true` = read/write. A missing row means "use the shipped
  default above", so a hand-trimmed file still behaves.

In **SQLite mode** nothing special happens: `access` is one
more row in the generic `sections` table (name `access`,
JSON in the `json` column), and `group` rides inside the
`users` section JSON. Switch modes in Manage → Storage and
both travel with the dataset. Verify with the sqlite3 CLI:

```sql
sqlite3 -readonly data/admindash4.sqlite3 \
  "select name from sections; select json from sections where name='access';"
```

## Migration (schema v35 → v36)

On first start with a v35 dataset the migrator
(`backend/src/schema.rs`, `ad4_v35_to_v36`) does three
things, once:

1. Fills each user's `group` from their old `role`
   (admin→admin, editor→power, user→none).
2. Creates the `access` section with the default matrix
   (an existing custom matrix is kept).
3. Adds the second admin account **`admin2`** (password
   `admin2`, following the seed convention) if no user of
   that name exists — Lock asked for it "just in case admin1
   doesn't work". The existing `admin` account is untouched.
   If you delete admin2 later it stays deleted; the migrator
   only runs on the v35→v36 step. (Reset-to-seed preserves
   your users, so it does not re-add admin2 either.)

Fresh installs get the same from the seed: admin + admin2
(admin group), editor + sas (power), none (none).

**Sync warning:** v37 data is refused by older copies, as
designed — upgrade every syncing copy to v0.0.74 before
turning sync back on between them. See
`notes/SCHEMA-UPGRADES.md` for the whole upgrade contract.

## Enforcement (server-side, not just hidden buttons)

One middleware (`acl_guard` in `backend/src/main.rs`) sits
in front of every route. For a **logged-in** write request
(POST/PUT/PATCH/DELETE) it maps the path to a webapp
(`acl_app_for_path`) and, if the caller's group is read-only
there, answers **403** before the handler runs. The group
and matrix are resolved fresh from the dataset on every
request, so changing a user's group — or deleting the
account — takes effect on their very next request; a session
whose account was deleted or renamed away is logged out.

Path → webapp, in brief: `/admin/nodes…` + `/tags…` = navbar,
`/admin/trees…` and other `/admin/…` = Manage,
`/admin/sync…` + `/sync` = Sync, `/buttonboard…` = Button
Board, `/panels/board…` + `/board` = Message Board, widget
paths = Widgets, `/kanban…` = Kanban, CopyPasta paths =
CopyPasta, RemoteShell paths = RemoteShell,
`/dns-dhcp-cleaner…` = Cleaner. Icon uploads check navbar
or Widgets write inside the handler (the favicon stays
admin-only).

Deliberate exemptions, unchanged from before:

- **Anonymous** requests are not touched by the matrix —
  the existing per-handler rules decide (public board
  viewing, CopyPasta/RemoteShell visibility gates, login
  redirects). The `none` group is about logged-in users.
- **Login/logout, your own preferences, and My Bookmarks**
  are always writable by their owner. My Bookmarks is
  deliberately *not* a matrix row: your own lists are
  yours. (The open "My Bookmarks per-user vs admin-only"
  decision is untouched by this round.)
- **Undo** (`/api/undo/{token}`) keeps its token-as-
  authorisation model: whoever holds the 5-minute token
  from the toast can undo that one change, whatever their
  group. The token is only ever handed to the user who made
  the change.
- **Sync peer traffic** (`/api/sync/…`) authenticates with
  the shared secret, not a user session, so the matrix does
  not apply to it. The Sync *page* actions are matrix-gated.

The matrix is a **restriction layer on top of** the older
admin-only guards, not a replacement: ticking Manage or
Sync read/write for power users lets them use those pages'
ordinary saves, but user management, the access matrix
itself, backups/reset, storage switching, the sync token and
Cleaner connection settings stay admin-only no matter what
the matrix says. The Message Board and Kanban are the
exception (v0.0.75, above): no admin-only layer remains
there.

Domain (AD) users resolve to the **none** group; remote-SSO
users keep the group matching their mapped role; the
env-var admin override is admin. Manage itself opens for
anyone who may write the navbar trees or Manage (the old
editor gate); a read-only-everywhere group gets the login
redirect, as sas always did, and a navbar-read-only viewer
who can open Manage sees the tree list read-only with a
note instead of edit buttons.

## Users (Manage → Users)

Create / edit / clone / delete all live in modals, as
before, now with a **Group** select (admin / power user /
none) instead of the old role select. Safeguards:

- Duplicate usernames are blocked, case-insensitively.
- You cannot delete yourself, and you cannot delete or
  demote the **last admin**.
- Delete asks for confirmation first and is undoable from
  the toast; deleting revokes the user's sessions
  immediately.
- A deleted user's **My Bookmarks lists are kept** in the
  dataset: undo the delete, or recreate the same username,
  and their lists come back with them. Nothing is silently
  destroyed.
