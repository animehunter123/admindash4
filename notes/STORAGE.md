# Storage: JSON mode and SQLite mode (v0.0.66)

admindash4's dataset can live in **two storage modes**. JSON
is the default and stays fully supported; SQLite is the new
option. This page is the operator guide; the design notes
for studying are in `backend/src/store.rs` (module comment)
and `changelogs/CHANGELOG-v0.0.66.md`.

## The two modes

| | JSON mode (default) | SQLite mode |
|---|---|---|
| Truth | `data/admindash4.json` | `data/admindash4.sqlite3` |
| Every save | one atomic file write (temp + fsync + rename) | one SQLite transaction (`BEGIN IMMEDIATE` … `COMMIT`, WAL, `synchronous=FULL`) |
| `admindash4.json` | the dataset, hand-editable with `vi` (picked up live by mtime) | a readable **mirror export**, rewritten after every save — hand edits to it are ignored and overwritten |
| `admindash4.sqlite3` | absent, or frozen from an earlier SQLite period | the dataset (see schema below) |

Everything else is identical in both modes, because handlers
never see the storage layer: all CRUD, undo/trash, History &
backups (snapshots, minidiff, restore), and sync behave the
same. **Sync works between copies in different modes** — the
dataset syncs, not the file — so switch copies one at a time.

Which mode is live is recorded in `data/storage/mode.json`
(`{"mode": "json"}` / `{"mode": "sqlite"}`; no file = JSON).
It lives in a subdirectory so backup folders never carry it:
restoring an old backup must not silently flip the mode.

## Switching modes

Manage → Site settings → **Storage (JSON / SQLite)**: pick
the mode, press **Switch storage mode**, confirm. What
happens, in order:

1. A **safety backup** is taken first (History & backups;
   it contains both files, so whatever older copy the target
   store held is in that backup).
2. The **current dataset is copied into the other store**,
   replacing the older copy there.
3. Only then is `data/storage/mode.json` flipped — a crash
   mid-switch leaves the old mode live with its data intact.

Nothing is deleted: the store you switch away from keeps its
file, frozen at the switch moment. Switching back copies the
then-current dataset over it the same way. There is no
forced migration: stay on JSON as long as you like, switch
one copy to SQLite to debug it, switch back if you want.

**Divergent stores:** if the JSON and the database hold
different data (you edited in one mode, switched, edited
more), the switch still copies the *current* (live) dataset
over the other store — the confirm dialog says so, and the
safety backup from step 1 holds the replaced copy.

## The SQLite schema

Two tables, deliberately boring (this round builds the seam;
normalising every nested tree into relational tables is a
later round's migration, if ever):

```sql
CREATE TABLE meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE sections (
    position   INTEGER NOT NULL,
    name       TEXT PRIMARY KEY,
    json       TEXT NOT NULL,
    bytes      INTEGER NOT NULL,
    updated_at TEXT NOT NULL
);
```

- `sections`: one row per top-level dataset section (`site`,
  `tree`, `admin_tree`, `posts`, `widgets`, `kanban`,
  `users`, …), in file order, holding that section as JSON.
  Unknown top-level keys are preserved as rows too — the same
  rule the JSON write path applies to unknown fields.
- `meta`: `storage_layout_version` (the table layout version,
  also `PRAGMA user_version`; currently 1 — separate from the
  dataset schema version), `dataset_schema_version` (34 since v0.0.67),
  `app_version`, `updated_at`.
- Every save replaces all section rows in **one transaction**,
  so a crash or `kill -9` mid-write leaves the whole old
  dataset or the whole new one, never a mixture. WAL journal
  mode + `synchronous=FULL`; the WAL is checkpointed into the
  main file after each write, so a plain copy of
  `admindash4.sqlite3` is complete on its own.

The crate is `rusqlite` with the `bundled` feature: the
SQLite amalgamation is compiled from source like the vendored
OpenSSL, so there is no system `libsqlite3` to match and the
musl static binary stays static. No database server, no pool,
no async sqlx — the store already serialises writes.

**Why not Postgres (+ pgAdmin)?** It needs a server to run,
secure, back up and keep version-matched on every host —
exactly the operational weight the single-file design avoids,
and it would break the "one folder to copy" container story.
SQLite is one file next to the JSON, debugs with one CLI,
and the dataset-level sync does not care which mode a copy
is in. If a future round needs multi-writer SQL, the seam in
`store.rs` is where it would go.

## Looking inside with the sqlite3 CLI

Read-only first — this cannot break anything:

```sh
sqlite3 -readonly data/admindash4.sqlite3
.tables
.schema
SELECT key, value FROM meta;
SELECT name, bytes, updated_at FROM sections ORDER BY position;
SELECT json_extract(json, '$.site_title') FROM sections WHERE name = 'site';
PRAGMA integrity_check;
.quit
```

- `.tables` lists the tables (`meta`, `sections`).
- `.schema` shows the exact table definitions.
- The `sections` query lists every dataset section with its
  size and last-write time — a quick "is my data there?".
- `json_extract` peeks inside one section's JSON.
- `PRAGMA integrity_check;` should answer `ok`.

Rules: do not edit the database by hand while admindash4 is
running, and never without a backup — use the dashboard or
Manage. To look with zero risk, copy the file and open the
copy. External edits (if you ever make them with the server
stopped) are picked up on the next start, not live.

## Backups, restore, corruption

- Backup folders/zips in SQLite mode contain **both**
  `admindash4.sqlite3` and the `admindash4.json` mirror.
  Restore validates the JSON (the same candidate check as
  always) and writes that dataset into whichever mode is
  live — so a JSON-only backup from before SQLite mode
  restores into a SQLite-mode copy, and vice versa. The
  `.sqlite3` in a backup is carried for completeness and is
  never trusted over the validated JSON. WAL sidecars
  (`-wal`, `-shm`) are never backed up or restored.
- If the database is **corrupt or missing** while SQLite
  mode is on, admindash4 **refuses to start** and leaves the
  bytes untouched — it never silently falls back to the JSON
  mirror, which could resurrect older data. Recover by
  restoring a backup, or edit `data/storage/mode.json` to
  `{"mode": "json"}` to run from the mirror again (the error
  message says exactly this).
- History snapshots stay JSON text in both modes, so the
  minidiff checker and snapshot restore are unchanged.


## Debugging a dataset without sharing it (v0.0.67)

`scripts/export-admindash4-json.py --data ../data/admindash4.json`
(or point it at `admindash4.sqlite3`) writes
`/tmp/admindash4-cleaned.json`: every value replaced by a
UUID, keys/nesting/array lengths and `schema_version`
preserved, history snapshots skeletonised too. See
`--help` and changelogs/CHANGELOG-v0.0.67.md §4. For where storage
goes next, see `notes/MIGRATION-MAP.md`.
