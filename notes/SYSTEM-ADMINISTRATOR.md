
# System Administrator Guide — admindash4 (v0.0.38)

For the person running the server. (This guide was restored in
v0.0.37 from the last copy in the tree and is updated each
release; the operator-facing companion is OPERATOR-GUIDE.md in
this folder.)

## The one-file dataset

Everything — users, both link trees, board posts, widgets, kanban,
CopyPasta, site settings — lives in ONE JSON file:

```
<DATA_DIR>/admindash4.json
```

`DATA_DIR` defaults to `./data`. Uploads live beside it in
`<DATA_DIR>/uploads/`. There is no database to administer; backing
up the data directory backs up the whole system.

Writes are atomic (write to a temp file, then rename over the
original), so a crash or power cut mid-save cannot leave a
half-written file behind.

## Backups

Three layers, all automatic except the first:

- **Manage → Backup now** (admin): takes a snapshot on demand.
- **System backups**: every store mutation snapshots the dataset
  to `<DATA_DIR>/backups/<stamp>/` (newest 100 kept).
- **History snapshots**: per-section snapshots under
  `<DATA_DIR>/history/`, used by the in-app restore points.

Since v0.0.39 every backup and history snapshot also carries a
**plain-language description** of the change that produced it
("Renamed tree 'Bookmarks' to 'Links'", "Dragged 'NAS'
underneath 'Servers' in Bookmarks") — Manage → History shows it
above the minidiff in the backups table, and in the "What
changed" column of the per-file table. Descriptions are
metadata only (a `description` field in the backup's
`manifest.json`, and a `descriptions.json` sidecar next to the
history snapshots): restores never read them, and entries from
before v0.0.39 simply show a fallback note instead. Restoring
works exactly as before.

Restoring is done from Manage → Backups: pick a snapshot and
restore. The app re-reads the file afterwards — no restart needed
for a restore done through the UI.

## Search (v0.0.39: search follows the navbar)

There is no search-scope setting any more, on purpose: the
search box searches exactly what the viewer's navbar shows.
Logged-out visitors search the public trees (Bookmarks and
public cloned trees) — never Administrative, never admin-only
clones, never anyone's My Bookmarks. Logged-in users search
everything in their own navbar, including Administrative and
their own My Bookmarks. The scope toggle in the search bar (if
enabled in Manage) only lets a logged-in user NARROW their own
search. The old `search_scope_anon` / `search_scope_user`
fields may still sit in old data files; they are ignored, and
no value in them can widen the index — that is a security
invariant, covered by `frontend/tests/search-visibility.test.mjs`.

## Recover a damaged JSON file

If `admindash4.json` will not parse (a hand edit went wrong, a
disk error, a merge conflict committed by accident), the server
refuses to boot rather than guess. Recover by hand:

1. Stop the server.
2. Keep the damaged file: `cp admindash4.json admindash4.json.broken`
   — it is evidence, and most of it is usually salvageable.
3. Find the newest good snapshot:
   `ls -t <DATA_DIR>/backups/ | head` — each folder holds a full
   copy of the dataset from that moment.
4. Copy that snapshot's `admindash4.json` over the damaged one.
5. Start the server. On boot it runs the schema migrations
   (`backend/src/schema.rs`) in order, so a snapshot written by an
   older version is upgraded in place to the current schema —
   restoring an old backup is safe.
6. If NO snapshot exists: the seed file
   `backend/seed/admindash4.json` boots a factory-fresh instance
   (default logins admin/admin, editor/editor, sas/operator —
   change them immediately). Hand-salvaged sections from the
   `.broken` file can be merged back with a text editor: the file
   is one JSON object with one top-level key per section
   (`tree`, `admin_tree`, `posts`, `widgets`, `kanban`, …), and
   `python3 -m json.tool` validates your edit before you boot.

Never edit the live file while the server is running: it holds
the dataset in memory and will overwrite your edit on the next
save. Stop, edit, start.

## Schema versions and the migrator

The dataset carries a `schema_version`. The current version is
**25** (v0.0.39: v24→v25 turns every per-user My Bookmarks list
into a Node tree — the flat `admin_bookmarks.bookmarks` entries
become root-level link nodes inside their owner's list
(`admin_bookmarks.lists[].nodes`), keeping id, title, URL,
tags, comments, order, list membership and the pin flag (the
pin rides in the node's `extra` map as `"pinned": true`); the
flat array is left in place, emptied. The step is idempotent.
v0.0.38's v23→v24 step was registry hygiene — the tree
registry at `tree.trees` is made whole: both built-in trees are
guaranteed entries, in nav order, with their names filled in
and Administrative marked logged-in-only; and
`admin_bookmarks.lists` — the per-user extra bookmark lists —
is created empty when absent. v0.0.37's v22→v23 step wrapped a
single-board kanban — `kanban.columns` — into
`kanban.boards[0]`, "Main Board".) On boot the server runs
every step in `backend/src/schema.rs` (`AD4_STEPS`) in order, so
any older file — including an old backup being restored — is
upgraded in place. The standalone binary
`admindash4-migrate` (`backend/src/bin/admindash4-migrate.rs`)
applies the same steps to a file by hand and leaves a
`.bak-<timestamp>` next to it; unknown fields are never dropped.

Kanban boards (v0.0.37) live in the same file at
`kanban.boards` — a list of `{id, title, columns}`. A backup
taken before v0.0.37 holds `kanban.columns` instead; restoring
it migrates cleanly to one "Main Board". New backups round-trip
all boards unchanged.

## Resets (Manage → Reset)

The LAST section of the Manage page holds three admin-only
resets, each behind a double confirm modal and each taking a
full system backup first: **Reset to defaults (seed data)**,
**Erase seeded examples** (only items whose tags include
`example`), and **Reset to empty trees**. The two tree-affecting
resets also restore the default tree NAMES — "Bookmarks" and
"Administrative" — even if the trees had been renamed: the seed
reset replaces everything (cloned trees are dropped, as part of
the full reset), while the empty-trees reset empties the two
built-in trees and every My Bookmarks list but leaves cloned
trees alone. All three are undoable from History via the backup
taken first.

Cloned trees (v0.0.38 tree headers can clone Bookmarks /
Administrative; Manage has the same actions) live in the tree
registry at `tree.trees`: built-in entries point at the
`tree` / `admin_tree` sections via `nodes_key`, cloned entries
carry their own `nodes` inline. Deleting a cloned tree from its
rename modal stashes a snapshot in the undo history, so a
mistaken tree delete is one Undo click away (and every Undo
site-wide now asks for confirmation first). Per-user extra
bookmark lists live at `admin_bookmarks.lists`, with each
bookmark's `list_id` naming its list (empty = the default
list).

## Users and passwords

Users are managed in Manage → Users. Passwords are stored in
PLAINTEXT in the JSON file (see the warning in `auth.rs`) — treat
read access to `admindash4.json` as password access, and swap in
a real password hash before sharing the app beyond a trusted LAN.

## Logs and health

The server logs with `tracing`: one startup line (version, data
dir, static dir, port) plus per-request and per-action lines on
stdout. The level comes from `RUST_LOG` (or `LOG_LEVEL`);
`./dev.sh` defaults it to `debug`. There is no separate log
file; run it under systemd/journald or redirect stdout if you
want history. `./dev.sh` also checks for node/npm and
cargo/rustc on start and installs them when missing (dnf /
apt / pacman for Node; rustup for Rust). A healthy boot ends with a `listening on …`
line; a schema or data problem prints the failing migration and
exits instead — see "Recover a damaged JSON file" above.


