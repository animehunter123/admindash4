
# Memory — how admindash4 models and stores state (v0.0.38)

> This is a **project document about the application's** memory:
> where admindash4 keeps its data, how that data changes shape over
> versions, and what is deliberately *not* persisted. It is not
> about any person's memory.

admindash4's storage philosophy fits in one line: **one JSON file,
read into memory, written atomically, snapshotted on every
mutation.** Everything below is a consequence of that choice.

## 1. The single JSON store

All data lives in **one file**: `data/admindash4.json`
(`DATA_DIR` + that name; seed: `backend/seed/admindash4.json`,
copied there on first run). One file to `vi`, one file to back up,
one file to restore — that is the point. The old eudashboard2
per-table files (`tree.json`, `config.json`, …) are gone at
runtime; their seeds survive under `backend/seed/legacy/` for
reference only.

Top-level sections of the file (the `AdmindashData` struct in
`backend/src/store.rs`, in file order):

`schema_version, site, tree, admin_tree, posts, widgets, kanban,
admin_bookmarks, users, domain_users, user_prefs, ad, apps, tags,
copypasta, remoteshell, widget_history, backup_meta, dns_dhcp`

### How reads and writes work (`store.rs`)

- **Reads are served from memory.** The file's mtime is checked on
  every read, so edits made with `vi` are picked up automatically.
  A bad edit keeps the old in-memory data and surfaces the parse
  error (with line/column) instead of taking the app down.
- **Writes are atomic** (unique temp file + rename) and serialized
  on one `write_lock` held for the whole
  clone → mutate → write → snapshot sequence, so two admins editing
  at once cannot lose each other's change.
- **Every normal mutation snapshots twice:** the previous file goes
  to `data/history/admindash4/` (newest **50** kept) and a
  full-system backup folder is written to `data/backups/` (newest
  **100** kept — see §6).
- **The cheap write path** (`update_cheap`) exists for widget
  console history appends: same lock, same atomic write, but *no*
  snapshots — a noisy widget must not create a full-system backup
  per console line. Trade-off, stated in the code: a crash loses at
  most the not-yet-snapshotted history tail (telemetry, not
  critical data).

### Section views — why handlers never see the file

The old per-table code had ~150 call sites like `st.tree.get()` /
`st.posts.update(|p| …)`. They still work: `JsonStore<T>` is now a
**section view** onto the one file — an `Arc<JsonFileStore>` plus a
getter/getter-mut pair, built in `AppState::open` (`main.rs`):

```rust
tree: Arc::new(JsonStore::section(data.clone(), "tree",
    |x| &x.tree, |x| &mut x.tree, model::normalize_tree)),
```

Two deliberate consequences: `history()` lists snapshots of the
**whole file** (there is only one file), so restoring one restores
the whole dataset — the Manage history page says so.

### What lives outside the JSON file

| Thing | Where | Why |
|---|---|---|
| Uploads (post/card images & files, icons, favicons) | `data/uploads/…`, served at `/uploads` | Binary, up to 50 MB each; not dataset |
| CopyPasta file payloads | `data/copypasta/…` | Same reason |
| SSH keys | `data/ssh_keys/` | Referenced by path, never embedded |
| Trash entries + stashed file bytes | `data/trash.json`, `data/trash/…` | See §5 |
| Sessions | **Memory only** | See §4 |
| The seed | `backend/seed/admindash4.json` | Only read when the data file does not exist |

## 2. The model layer

`backend/src/model.rs` is the single home of data shapes. Habits
that keep old files loading:

- `#[serde(default)]` on nearly every field — a missing field is a
  default, not an error.
- Renames keep the old name as a serde **alias** (kanban card
  `contents` ← `desc`; My Bookmarks `comments` ← `desc`).
- Unknown fields on `Node` are preserved via a flattened `extra`
  map, so hand-edits don't lose data on the next save.
- `serde_json` is built with `preserve_order`, so hand-edited files
  keep their key layout when the app rewrites them.
- Caps are constants next to the types: widget history 500
  (`WIDGET_HISTORY_KEEP`), RemoteShell jobs 50, cleaner runs 50 /
  findings 1,000 (`DNS_DHCP_RUNS_KEEP` / `DNS_DHCP_FINDINGS_KEEP`).

## 3. Schema migrations (`schema.rs`)

The file carries `schema_version`. The current version is computed,
never hard-coded: `current_version(steps) = 1 + steps.len()`.
In the code this guide was written against, `AD4_STEPS` has 22
steps → **schema v23**; v0.0.38 appends the next step (v24) rather
than editing history.

How a migration runs:

1. On store open / read, `schema::migrate(&mut value, AD4_STEPS)`
   looks at the file's version and applies each missing step in
   order, logging one `[migrate]` line per step.
2. Each step is a plain `fn(&mut serde_json::Value)` — it works on
   **raw JSON**, not on the typed model, so it can reshape sections
   the current model no longer has.
3. The migrated value is written back (opportunistically, under
   `try_lock` — if a write is in flight, the in-memory data is
   already migrated and the next update persists it).

Step-writing rules, learned the hard way and visible in the chain:

- **Idempotent.** Running a step twice changes nothing the second
  time (most steps match an *exact* old shape/string and only
  rewrite that).
- **Conservative.** A step rewrites only the exact known-old value
  (e.g. the favicon steps rewrite only the exact old default URL —
  a customized value is the admin's choice and is left alone).
- **Defaults can be flipped once.** Several steps exist purely to
  change a default for existing installs (ButtonBoard navbar
  default off, Links homepage off, seed user `bob` → `sas`) — the
  step runs once per file, so a later admin change is never
  overridden.
- **Some migrations aren't steps.** Field renames handled by serde
  aliases, and the one-time import of the legacy
  `widget-history.json` file (in `store.rs`), need no step at all.

Recent steps as examples: v12→v13 builds the trees registry;
v14→v15 / v15→v16 / v16→v17 add the `widget_history`,
`backup_meta` and `dns_dhcp` sections; v22→v23 wraps the single
kanban board into `boards[0]` ("Main Board").

The standalone migrator applies the same steps offline:

```bash
cd backend && cargo run --bin admindash4-migrate -- --help
```

`backend/tests/migrator_compat.rs` proves a backup from an old
schema still migrates and restores cleanly — run it after adding a
step.

## 4. Sessions — memory only, on purpose

Sessions live in `auth.rs`'s `Sessions`: a
`Mutex<HashMap<token, (User, Instant)>>`, **never written to disk**.

- Token: two concatenated UUIDv4s, stored in the `eu_session`
  cookie. TTL **12 hours**; expired entries are pruned on create.
- A server restart logs everyone out. That is accepted (and
  documented in `auth.rs`'s header: "passwords … are plain text and
  sessions live in memory. That is fine for a personal dashboard;
  swap in argon2 + persistent sessions before sharing it.").
- Renaming a user rewrites their live sessions in place
  (`Sessions::rename_user`) instead of logging them out.
- SSO identity (trusted proxy header) creates **no** session at
  all — identity is re-derived from the header on every request.
  See WINDOWS-ACTIVE-DIRECTORY.md.

Per-user *preferences* (theme, panel order, board view) are **not**
session state: they persist in the `user_prefs` section
(`prefs.rs`), created server-side on first sight of a user.

## 5. Undo — two different systems, do not confuse them

### 5a. The trash (per-item undo, `trash.rs`)

Every delete handler **stashes the whole deleted item** — serialized
JSON, original id, original position — in `data/trash.json`
*before* removing it, and returns a one-time capability token
(response headers `x-ad4-undo-token` / `x-ad4-undo-label`). The
frontend shows the Undo toast for 20 s (`Ad4Undo`); clicking Undo
posts `POST /api/undo/{token}`, which re-inserts the item exactly
where it was, every field intact (the TRUE-CLONE rule applied to
restores).

- **The token is the permission** — the endpoint takes no login.
  It is a random 128-bit UUID, shown only to the browser that did
  the delete. One-shot: a successful restore consumes it.
- Entries live **5 minutes** on disk (longer than the toast, to
  cover a reload inside the window), max 50 entries, pruned lazily.
- Deleted *files* (CopyPasta payloads, orphaned post uploads) are
  copied to `data/trash/<token>/` and copied back on restore —
  only when the destination is missing, never clobbering a
  re-upload. A deleted *backup* is moved (renamed) into
  `data/trash/backups/` and moved back.
- Undoing a **+ ADD** or a **DRAG** additionally asks first
  (EUConfirm modal) — a frontend rule in `app.ts`; ordinary deletes
  undo instantly.
- Deliberately **no** toast for: Manage resets (their undo is the
  backup taken first), shortcut reset (history is the backstop),
  tag renames (not a delete), and anything deleted outside the app.

### 5b. History (whole-file undo, `store.rs` + Manage)

Every mutation snapshots the previous whole file into
`data/history/admindash4/` (50 kept). Manage → History restores a
snapshot — and therefore reverts **everything** since, not one
item. The trash is the scalpel; history is the time machine.

## 6. Backups (`backup.rs`)

A backup is a **folder** in `data/backups/`, named by local-time
stamp (`20261121-210909-042`), holding a copy of every regular file
directly under `data/` plus a `manifest.json` (app version, UTC
timestamp, per-file size + SHA-256, and a *minidiff* — the first
changed lines vs the previous backup). Old `<stamp>.zip` backups
are still listed and restorable.

- `snapshot_system()` runs on **every store mutation** (never on a
  GET) and prunes to the newest **100**. "Backup now"
  (`POST /admin/backups/now`) calls it on demand; "Download backup"
  builds the same snapshot as an in-memory zip instead.
- Deliberately **not** in a backup: `history/`, `backups/` itself
  (recursion), and `uploads/` (a dataset backup is not a media
  backup).
- The snapshot's stamp/time/count/version are recorded back into
  the file's `backup_meta` section by a low-level locked write —
  *not* through `update()`, which would trigger a second snapshot.
  The metadata may therefore lag one mutation behind. Documented
  trade-off, not a bug.
- **Restore validates first** (must contain `manifest.json` + only
  known `.json` filenames), snapshots the current state first (so a
  restore can itself be undone), then replaces the files. Stores
  pick the restored files up automatically via the mtime check.
  Handlers must restore through the store wrappers, never by
  calling `backup::restore_*` directly — the wrappers hold the
  write lock.

## 7. Other in-memory state

- **CopyPasta live updates:** a Tokio broadcast channel
  (`events.rs`, `AppState.copypasta_events`). Mutations publish
  after their store write; the SSE endpoint
  (`GET /api/copypasta/events`) fans out to open pages. Nothing is
  persisted — a missed event just means a stale list until reload.
- **Cleaner jobs:** in-progress DNS/DHCP jobs live in memory
  (`CleanerJob` in `dnsdhcp/mod.rs`, polled by id); only finished
  **runs** persist (`dns_dhcp.runs`). A restart mid-step-1 keeps
  the already-saved partial results — the resume message says so.
- **Assets:** `layout::Assets` caches the built CSS/JS; with
  `DEV=1` it re-reads from disk per request instead.

## Where to look in the code

| Topic | File |
|---|---|
| Store, section views, cheap path, write lock | `backend/src/store.rs` (module header is the design doc) |
| The dataset struct | `store.rs` (`AdmindashData`) |
| Schema steps + migrate | `backend/src/schema.rs` |
| Sessions | `backend/src/auth.rs` (`Sessions`, `SESSION_TTL`) |
| Trash / undo tokens | `backend/src/trash.rs` |
| Backups + manifests | `backend/src/backup.rs` |
| Per-user prefs | `backend/src/prefs.rs` |
| SSE hub | `backend/src/events.rs` |


