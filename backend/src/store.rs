

//! The single-file JSON store (admindash4 v0.0.1).
//!
//! ALL data lives in ONE file: `data/admindash4.json` (seed:
//! `backend/seed/admindash4.json`). One file to `vi`, one file to
//! back up, one file to restore — that is the point. The old
//! eudashboard2 per-table files (`tree.json`, `config.json`, …) are
//! gone at runtime; their seeds are kept under `backend/seed/legacy/`
//! for reference only and are never loaded.
//!
//! Layout of the file (top-level keys, in order):
//! `schema_version, site, tree, admin_tree, posts, widgets, kanban,
//! admin_bookmarks, users, domain_users, user_prefs, ad, apps, tags,
//! copypasta, remoteshell` — see `AdmindashData` below.
//!
//! * reads are served from memory; the file's mtime is checked on
//!   every read so edits made with `vi` are picked up automatically
//!   (bad edits keep the old data and surface the parse error with
//!   line/column);
//! * writes are atomic (temp file + rename) and snapshot the previous
//!   version into `data/history/admindash4/` (newest 50 kept);
//! * every mutation also writes a full-system backup folder into
//!   `data/backups/` (newest 100 kept, via `backup::snapshot_system`)
//!   — taken BEFORE the write since v0.0.41, so the backup holds the
//!   state from before the change its manifest describes and
//!   restoring it undoes exactly that change, the same semantics as
//!   the per-file history snapshots (before v0.0.41 the backup was
//!   taken after the write and restoring the row that described a
//!   change restored the state WITH the change — see
//!   `backup::BackupManifest::semantics`);
//!   — the backup module snapshots the data directory, so with one
//!   file it now snapshots exactly that file (+ any copypasta files
//!   under `data/copypasta/`, which live in a subdirectory and are
//!   NOT part of the JSON backup — same rule as `uploads/` before).
//!   After the snapshot, the snapshot's stamp/time/file count/
//!   app version are recorded back into the file's `backup_meta`
//!   section by a low-level locked write (see
//!   `record_backup_meta_locked`): it must NOT go through
//!   `update()`, or it would re-enter the write path and trigger a
//!   second snapshot. The metadata may therefore lag one mutation
//!   behind the newest backup folder — that is the documented
//!   tradeoff, not a bug.
//!
//! * the CHEAP write path (v0.0.28): widget history appends use
//!   `update_cheap`, which writes the merged file atomically under
//!   the same lock but SKIPS the history snapshot and the
//!   system snapshot. The old separate `widget-history.json`
//!   existed for exactly this reason — "a noisy widget must not
//!   create a full-system backup for every console line" — and a
//!   naive merge would have done exactly that. The cheap path
//!   answers it: a console line is one whole-file rewrite (cheap,
//!   kilobytes) and no backup folder. The history is still in the
//!   single file and is picked up by the NEXT normal snapshot.
//!   Tradeoff, stated plainly: a crash loses at most the
//!   not-yet-snapshotted history tail — telemetry, not critical
//!   data. Normal (non-history) updates keep the snapshot
//!   behaviour unchanged.
//!
//! * concurrency (v0.0.6): every write path — `update`, `restore`,
//!   and the backup restores (`restore_backup_folder` /
//!   `restore_backup_zip`) — serialises on one `write_lock:
//!   Mutex<()>` held for the whole clone-mutate-write-snapshot
//!   sequence, so two admins editing at once can never lose one
//!   another's change or corrupt the file (each write also uses its
//!   own unique temp file — see `write_atomic`). The one deliberate
//!   exception is the `get()` migration write for a hand-edited
//!   file: it only writes when `try_lock` succeeds and skips
//!   otherwise — the data is already migrated in memory and the
//!   next update persists it. Handlers must restore backups through
//!   the store wrappers, never through `backup::restore_*`
//!   directly: those write the file themselves and would race a
//!   concurrent `update()`.
//!
//! # How the old per-table code survived (read this first)
//!
//! eudashboard2 had one `JsonStore<T>` per file and ~150 call sites
//! (`st.tree.get()`, `st.site.update(|s| …)`, …). Rewriting every
//! handler would have been a rewrite, not a migration, so
//! `JsonStore<T>` is still here — but it is now a *section view* onto
//! the one file: it holds an `Arc<JsonFileStore>` plus two tiny
//! functions (section getter / section getter-mut) and its `get` /
//! `update` / `last_error` / `history` / `restore` behave exactly as
//! before from a caller's point of view. Two deliberate changes:
//!   * `history()` lists snapshots of the WHOLE file, not of one
//!     section (there is only one file to snapshot any more);
//!   * `restore(snap)` therefore restores the whole dataset, not
//!     just one section — the Manage history page says so.
//!
//! # Two storage modes (v0.0.66): JSON (default) and SQLite
//!
//! The dataset model (`AdmindashData`) sits above ONE storage seam:
//! this store's `get` / `update` / `write_value`. Handlers never
//! know which mode is live — they see `JsonStore<T>` section views
//! either way, so every CRUD path, the undo trash, history,
//! backup/restore and sync behave identically in both modes.
//!
//! * **JSON mode (the default, unchanged):** `data/admindash4.json`
//!   is the truth, written atomically (temp + fsync + rename).
//! * **SQLite mode:** `data/admindash4.sqlite3` is the truth. Every
//!   write is ONE SQLite transaction (`BEGIN IMMEDIATE` … `COMMIT`,
//!   WAL journal, `synchronous=FULL`) replacing the rows of the
//!   `sections` table (one row per top-level dataset section —
//!   `site`, `tree`, `posts`, … — plus a `meta` table; see
//!   `sqlite_write_value`). A crash mid-write therefore leaves
//!   either the whole old dataset or the whole new one, never a
//!   mixture. After the commit the store ALSO rewrites
//!   `admindash4.json` as a plain-text mirror export, so history
//!   snapshots, backup folders, the minidiff and `vi` debugging
//!   keep working exactly as in JSON mode. The mirror is NOT the
//!   truth in SQLite mode: hand-editing it while SQLite mode is on
//!   does nothing (the next write overwrites it; boot rewrites it
//!   from the database). That is deliberate for this transition
//!   round — Lock can debug the database against a readable copy,
//!   and switching back to JSON mode loses nothing because the
//!   mirror is already current.
//!
//! Which mode is live is recorded OUTSIDE the dataset, in
//! `data/storage/mode.json` (`{"mode":"json"}` /
//! `{"mode":"sqlite"}`; absent = JSON). A subdirectory on purpose,
//! like `data/sync/`: backup folders sweep top-level `data/` files,
//! and restoring an old backup must never silently flip the mode.
//! Switching modes (Manage → Site settings → Storage) copies the
//! CURRENT dataset into the other store — replacing whatever older
//! copy sits there — after taking a system backup first; see
//! `switch_storage_mode`. Postgres was considered and rejected for
//! now: it needs a server to run, secure and back up, while SQLite
//! is one file next to the JSON, fits the container, syncs as a
//! dataset (not a file), and debugs with one CLI (`sqlite3`).
use anyhow::{Context, Result, anyhow, bail};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, RwLock,
        atomic::{AtomicU64, Ordering},
    },
    time::SystemTime,
};

use crate::{
    ad::AdFile,
    auth::{DomainUsersFile, UsersFile},
    bookmarks::UserBookmarksFile,
    model::{
        AppEntry, BackupMeta, CopyPastaFile, DnsDhcpFile, KanbanFile, PostsFile, RemoteShellFile,
        SiteConfig, TreeFile, WidgetHistoryEntry, WidgetsFile, normalize_nodes, normalize_tree,
    },
    prefs::PrefsFile,
    schema::{self, Step},
};

/// The whole dataset, in the exact shape of `data/admindash4.json`.
/// Field order here is the file's key order (serde_json
/// `preserve_order` keeps it when writing).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct AdmindashData {
    #[serde(default)]
    pub site: SiteConfig,
    #[serde(default)]
    pub tree: TreeFile,
    /// v0.0.14: the Administrative tree — the second tree list
    /// (the old ButtonBoard data, converted by schema v8 -> v9).
    /// Same shape as `tree` on purpose: one node model, one
    /// editor, one renderer for both lists.
    #[serde(default)]
    pub admin_tree: TreeFile,
    #[serde(default)]
    pub posts: PostsFile,
    #[serde(default)]
    pub widgets: WidgetsFile,
    #[serde(default)]
    pub kanban: KanbanFile,
    /// Admin Bookmarks (v0.0.3): renamed from `user_bookmarks` — the
    /// Rust type is still `UserBookmarksFile` / `UserBookmark`, only
    /// the JSON key changed. See `schema.rs` (`ad4_v1_to_v2`) for the
    /// migration that renames the key in old data files.
    #[serde(default)]
    pub admin_bookmarks: UserBookmarksFile,
    #[serde(default)]
    pub users: UsersFile,
    #[serde(default)]
    pub domain_users: DomainUsersFile,
    #[serde(default)]
    pub user_prefs: PrefsFile,
    #[serde(default)]
    pub ad: AdFile,
    #[serde(default)]
    pub apps: Vec<AppEntry>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub copypasta: CopyPastaFile,
    #[serde(default)]
    pub remoteshell: RemoteShellFile,
    /// v0.0.28: widget launch/console history, newest first,
    /// capped at 500 (model::WIDGET_HISTORY_KEEP). Was a separate
    /// `data/widget-history.json` (see the deleted
    /// `widget_history.rs`); now part of the single file, so it is
    /// in every backup automatically. Appends use the cheap write
    /// path (`update_cheap`) — no history/system snapshot per
    /// console line — see the module docs.
    #[serde(default)]
    pub widget_history: Vec<WidgetHistoryEntry>,
    /// v0.0.28: metadata about the last system backup (stamp,
    /// time, file count, app version). NOT the manifest itself —
    /// manifests stay in the backup folders (backup.rs).
    #[serde(default)]
    pub backup_meta: BackupMeta,
    /// v0.0.28: the DNS/DHCP Cleaner config + run history
    /// (model::DnsDhcpFile). Config saves go through the normal
    /// store + history/backup path (`update`); run records are
    /// normal store data too (not per-line telemetry — the cheap
    /// path is only for widget console lines).
    #[serde(default)]
    pub dns_dhcp: DnsDhcpFile,
    /// v0.0.42: the undo trash (trash.rs) — deletes stashed for
    /// their 5-minute Undo window. Was a separate
    /// `data/trash.json` file until this version; it is the LAST
    /// JSON store folded into the single file (see
    /// `import_legacy_trash` and the schema v25 -> v26 step), so
    /// a backup of admindash4.json now carries pending undos too.
    /// Writes go through the CHEAP path (`update_cheap`): a stash
    /// or consume rides along with a mutation that is itself
    /// snapshotted + backed up, and must not mint snapshots of
    /// its own.
    #[serde(default)]
    pub trash: Vec<crate::model::TrashEntry>,
    /// v0.0.73: the role-ACL matrix (auth::AccessFile) — per-group
    /// read-only vs read/write per webapp. A normal top-level
    /// section, so JSON mode stores it in admindash4.json, SQLite
    /// mode stores it as one `sections` row, backups carry it and
    /// sync replicates it (it is not in sync::LOCAL_ONLY_SECTIONS).
    /// Absent in a pre-v36 file: the v35 -> v36 migration writes
    /// the shipped defaults, and serde's default is those same
    /// defaults, so the two paths agree.
    #[serde(default)]
    pub access: crate::model::AccessFile,
}

impl AdmindashData {
    /// Total nav-tree nodes (all depths), for `check` / tests.
    pub fn tree_node_count(&self) -> usize {
        let mut flat = vec![];
        crate::model::flatten(&self.tree.nodes, &mut vec![], &mut flat);
        flat.len()
    }
    /// v0.0.14: total node count of the Administrative tree
    /// (groups + their entries + deeper), for the boot log.
    pub fn admin_tree_node_count(&self) -> usize {
        fn count(nodes: &[crate::model::Node]) -> usize {
            nodes.iter().map(|n| 1 + count(&n.children)).sum()
        }
        count(&self.admin_tree.nodes)
    }
    /// The seed's apps, when a hand-edited file has none yet.
    /// Visibility is the shipped default per id (see
    /// `model::AppEntry::default_visibility`).
    /// v0.0.36 §6: ButtonBoard is FIRST by default (order 1) —
    /// the order below IS the shipped Manage > Pages & sections
    /// order (Manage sorts by stored `order`, it is not derived
    /// from this list's position at runtime). Existing installs
    /// keep whatever order they already saved — nothing here
    /// re-sorts a live file; this only shapes a file that has no
    /// apps at all, exactly like the seed file.
    pub fn default_apps() -> Vec<AppEntry> {
        use crate::model::AppVisibility as V;
        // v0.0.68 (item 4): Lock's webapp order, exactly —
        // Button Board, CopyPasta, Message Board, Widgets,
        // Kanban, RemoteShell, Links, DNS/DHCP Cleaner, Sync
        // (Manage renders after the apps). The v34 -> v35
        // migration renumbers existing files to the same
        // sequence (model::NAV_APP_ORDER).
        vec![
            AppEntry { id: "buttonboard".into(), name: "Button Board".into(), route: "/buttonboard".into(), visibility: V { homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: true }, order: 1 },
            AppEntry { id: "copypasta".into(), name: "CopyPasta".into(), route: "/copypasta".into(), visibility: V { homepage_anon: false, homepage_user: false, navbar_anon: true, navbar_logged_in: true }, order: 2 },
            AppEntry { id: "board".into(), name: "Message Board".into(), route: "/board".into(), visibility: V { homepage_anon: true, homepage_user: true, navbar_anon: true, navbar_logged_in: true }, order: 3 },
            AppEntry { id: "widgets".into(), name: "Widgets".into(), route: "/widgets".into(), visibility: V { homepage_anon: true, homepage_user: true, navbar_anon: false, navbar_logged_in: true }, order: 4 },
            AppEntry { id: "kanban".into(), name: "Kanban".into(), route: "/kanban".into(), visibility: V { homepage_anon: false, homepage_user: false, navbar_anon: true, navbar_logged_in: true }, order: 5 },
            AppEntry { id: "remoteshell".into(), name: "RemoteShell".into(), route: "/remoteshell".into(), visibility: V { homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: true }, order: 6 },
            AppEntry { id: "links".into(), name: "Links".into(), route: "/links".into(), visibility: V { homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: true }, order: 7 },
            // v0.0.27 §3 / v0.0.30: DNS/DHCP Cleaner — ALL
            // OFF by default, boxes disabled while its master
            // flag is off (see model::default_visibility).
            // v0.0.68 (item 4): it sits before Sync now.
            AppEntry { id: "dns-dhcp-cleaner".into(), name: "DNS/DHCP Cleaner".into(), route: "/dns-dhcp-cleaner".into(), visibility: V { homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: false }, order: 8 },
            // v0.0.67 (item 2): Sync — ALL FOUR boxes off by
            // default (Lock's ask, like the cleaner above).
            // The boxes only show/hide the navbar entry;
            // /sync stays admin-only regardless. v0.0.68
            // (item 3): while Enable Sync is off the entry is
            // hidden entirely, like the Cleaner while its
            // master flag is off (layout::nav_apps).
            AppEntry { id: "sync".into(), name: "Sync".into(), route: "/sync".into(), visibility: V { homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: false }, order: 9 },
        ]
    }
}

/// The storage seam: everything a backend must do. Handlers never
/// see this trait — they see `JsonStore<T>` section views — but a
/// future `SqliteStore` implements exactly this surface.
#[allow(dead_code)] // the seam: implemented by JsonFileStore today, SqliteStore later
pub trait Store: Send + Sync {
    fn get(&self) -> Arc<AdmindashData>;
    fn update<R>(&self, f: impl FnOnce(&mut AdmindashData) -> Result<R>) -> Result<R>;
    fn last_error(&self) -> Option<String>;
}

/// The JSON implementation of `Store`: one file, `admindash4.json`.
pub struct JsonFileStore {
    path: PathBuf,
    data_dir: PathBuf,
    /// v0.0.66: which storage mode is live (see module docs).
    /// Behind a lock because Manage can switch it at runtime;
    /// every write path reads it under `write_lock`.
    mode: RwLock<StorageMode>,
    history_dir: PathBuf,
    history_keep: usize,
    steps: &'static [Step],
    state: RwLock<State>,
    write_lock: Mutex<()>,
    /// v0.0.30 — the last MIGRATED `Value` loaded from disk
    /// (post-migration, pre-struct: `load` returns it alongside
    /// the parsed `AdmindashData`). `write_file` merges the struct
    /// back over this value instead of serialising the struct
    /// alone — see `merge_preserving_unknowns`. It is a SEPARATE
    /// lock from `state` on purpose: `get()` calls `write_file`
    /// while holding `state`'s write guard, so `write_file` must
    /// never lock `state` (deadlock). Lock order, for the record:
    /// `write_lock` -> `raw`, and `state` -> `raw`, never the
    /// reverse — no path takes `raw` and then `state` or
    /// `write_lock`.
    raw: RwLock<Value>,
}

/// v0.0.30 — merge the struct-serialised `known` value over the
/// `base` Value last loaded from disk, so a write NEVER silently
/// drops a field the Rust structs do not know about (the migrator
/// guarantee, applied to the server's own write path: the
/// pre-v0.0.30 `write_file` serialised the struct alone, so an
/// unknown top-level key or an unknown field inside a section —
/// e.g. a field a future version adds — vanished the first time
/// the server wrote the file after a migration).
///
/// Rules, deliberately boring:
///   * objects merge recursively, key by key; a key present in
///     `known` overwrites the base value at the same position
///     (key order on disk is preserved for keys that already
///     existed there);
///   * a key present ONLY in the base survives untouched — that is
///     the unknown field being preserved;
///   * a key present ONLY in `known` is appended (a new field the
///     code added, e.g. a defaulted section);
///   * arrays and scalars are REPLACED wholesale by `known` —
///     the merge never tries to line array elements up. That is
///     the documented limit: an unknown field inside an ARRAY
///     element (a widget object, an apps row, a user record) is
///     still dropped by the server's struct round-trip — the
///     migrator (Value-level, no structs) preserves those, and a
///     struct that needs its own unknowns uses the
///     `#[serde(flatten)] extra` pattern `Node` already has.
///     Tree nodes are therefore safe: `Node.extra` round-trips
///     them through the struct itself.
///   * the merge base is ALWAYS the post-migration Value, so a
///     key a migration step deliberately deleted (the
///     known-obsolete `user_bookmarks`, `enabled`, `*_hidden`,
///     `buttonboard`) is already gone from the base and can never
///     come back through the merge.
fn merge_preserving_unknowns(base: Value, known: Value) -> Value {
    match (base, known) {
        (Value::Object(mut b), Value::Object(k)) => {
            for (key, kval) in k {
                match b.get_mut(&key) {
                    // Both objects: recurse (keeps the base key's
                    // position in the file — remove + re-insert
                    // would move every known key to the end).
                    Some(bval) if bval.is_object() && kval.is_object() => {
                        let old = std::mem::replace(bval, Value::Null);
                        *bval = merge_preserving_unknowns(old, kval);
                    }
                    Some(bval) => *bval = kval,
                    None => {
                        b.insert(key, kval);
                    }
                }
            }
            Value::Object(b)
        }
        (_, known) => known,
    }
}

/// v0.0.64 (item 6 audit): repair empty/duplicate ids in one flat
/// list (posts, widgets, …) — later duplicates get a fresh id, the
/// first occurrence keeps its id (undo payloads and links that
/// name it keep working). Returns whether anything changed.
fn dedupe_ids<'a>(ids: impl Iterator<Item = &'a mut String>) -> bool {
    let mut seen = std::collections::HashSet::new();
    let mut changed = false;
    for id in ids {
        if id.is_empty() || !seen.insert(id.clone()) {
            loop {
                *id = crate::model::new_id();
                if seen.insert(id.clone()) {
                    break;
                }
            }
            changed = true;
        }
    }
    changed
}

/// v0.0.64 (item 6 audit): does any string in this JSON value
/// contain a NUL character? serde_json happily stores it as
/// `\u0000` (valid JSON), but a NUL in a title/body breaks HTML
/// rendering (parsers substitute U+FFFD), Excel cells, filenames
/// and C-string consumers downstream — and no keyboard produces
/// one, so it can only arrive via a crafted API request or a hand
/// edit. `update_impl` refuses a mutation that INTRODUCES one.
fn contains_nul(v: &Value) -> bool {
    match v {
        Value::String(s) => s.contains('\0'),
        Value::Array(a) => a.iter().any(contains_nul),
        Value::Object(m) => m.values().any(contains_nul),
        _ => false,
    }
}

/// v0.0.64 (item 6 audit): write `bytes` to `dest` atomically AND
/// durably: write a unique temp file in the same directory, fsync
/// it, rename over `dest`, then fsync the directory (Unix) so the
/// rename itself survives a power loss. Temp+rename alone (the
/// pre-v0.0.64 write) is atomic against a process crash, but
/// without fsync a power cut can still leave the renamed file
/// empty or the rename lost — the classic "file exists but is
/// zero bytes after the VM died" corruption. If the rename fails
/// (a single file bind-mounted into Docker cannot be replaced),
/// fall back to writing in place + fsync, exactly the old
/// fallback, now durable as far as an in-place write can be.
pub(crate) fn write_atomic(dest: &Path, bytes: &[u8]) -> Result<()> {
    static N: AtomicU64 = AtomicU64::new(0);
    let n = N.fetch_add(1, Ordering::SeqCst);
    let name = dest
        .file_name()
        .map(|f| f.to_string_lossy().into_owned())
        .unwrap_or_default();
    let tmp = dest.with_file_name(format!("{name}.{}-{n}.tmp", std::process::id()));
    {
        use std::io::Write;
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    if fs::rename(&tmp, dest).is_err() {
        use std::io::Write;
        let mut f = fs::File::create(dest)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        let _ = fs::remove_file(&tmp);
        return Ok(());
    }
    // Fsync the parent directory so the rename is durable. Unix
    // only: Windows has no directory fsync (FlushFileBuffers on a
    // directory handle is not a thing), and the file fsync above
    // is the best available there.
    #[cfg(unix)]
    if let Some(parent) = dest.parent() {
        if let Ok(dir) = fs::File::open(parent) {
            let _ = dir.sync_all();
        }
    }
    Ok(())
}

struct State {
    value: Arc<AdmindashData>,
    mtime: Option<SystemTime>,
    error: Option<String>,
}

fn mtime_of(p: &Path) -> Option<SystemTime> {
    fs::metadata(p).and_then(|m| m.modified()).ok()
}

/// The single file's name, everywhere (data dir + seed + history).
pub const DATA_FILE: &str = "admindash4.json";

impl JsonFileStore {
    /// Open (creating from `seed` if missing). A broken file at
    /// startup is fatal — same rule as the old per-file stores.
    pub fn open(data_dir: &Path, seed: &str) -> Result<Self> {
        Self::open_with_steps(data_dir, seed, schema::AD4_STEPS, 50)
    }

    pub fn open_with_steps(data_dir: &Path, seed: &str, steps: &'static [Step], history_keep: usize) -> Result<Self> {
        fs::create_dir_all(data_dir)?;
        let path = data_dir.join(DATA_FILE);
        let mode = read_storage_mode(data_dir)?;
        // v0.0.66: in SQLite mode the database is the truth and a
        // missing/corrupt one is FATAL — never a silent fall-back
        // to the JSON mirror, which could resurrect older data
        // without anyone noticing. The error names the recovery
        // paths; the bytes on disk are left untouched.
        let (value, changed, raw) = if mode == StorageMode::Sqlite {
            let db = data_dir.join(SQLITE_FILE);
            if !db.exists() {
                bail!(
                    "storage mode is SQLite (data/storage/mode.json) but {} does not exist — refusing to fall back to the JSON mirror silently. Restore a backup, or edit data/storage/mode.json to {{\"mode\": \"json\"}} to run from admindash4.json again.",
                    db.display()
                );
            }
            let text = sqlite_read_text(&db).with_context(|| {
                format!("reading {} (storage mode is SQLite; the file was left untouched — restore a backup, or edit data/storage/mode.json to {{\"mode\": \"json\"}} to run from admindash4.json again)", db.display())
            })?;
            Self::load_text(&text, &db.display().to_string(), steps)?
        } else {
            if !path.exists() {
                write_atomic(&path, seed.as_bytes()).with_context(|| format!("writing seed {}", path.display()))?;
            }
            Self::load(&path, steps)?
        };
        let store = JsonFileStore {
            path: path.clone(),
            data_dir: data_dir.to_path_buf(),
            mode: RwLock::new(mode),
            history_dir: data_dir.join("history").join("admindash4"),
            history_keep,
            steps,
            state: RwLock::new(State { value: Arc::new(value), mtime: mtime_of(&path), error: None }),
            write_lock: Mutex::new(()),
            // The merge base for every later write (see `raw`).
            raw: RwLock::new(raw),
        };
        tracing::info!(
            "[store] opened {} in {} storage mode (schema v{}, {} nodes, {} admin nodes)",
            if mode == StorageMode::Sqlite { data_dir.join(SQLITE_FILE).display().to_string() } else { path.display().to_string() },
            mode.as_str(),
            schema::current_version(steps),
            store.state.read().unwrap().value.tree_node_count(),
            store.state.read().unwrap().value.admin_tree_node_count()
        );
        if changed {
            let cur = store.state.read().unwrap().value.clone();
            store.snapshot()?;
            store.write_file(&cur)?;
            store.state.write().unwrap().mtime = mtime_of(&path);
        }
        // v0.0.28: one-time import of the old separate history
        // file (see `import_legacy_widget_history`): only when
        // the new section is empty, never deletes the old file.
        store.import_legacy_widget_history();
        // v0.0.42: same one-time import for the retired
        // standalone trash file(s) — see `import_legacy_trash`.
        store.import_legacy_trash();
        Ok(store)
    }

    /// v0.0.28 — open-time import of `data/widget-history.json`
    /// into the new `widget_history` section. Runs once, at open:
    /// if the old file exists AND the section is empty, its
    /// entries (already newest-first, truncated to 500) are written
    /// into the section with ONE normal update (so they are
    /// snapshotted + backed up like any other change). The old
    /// file is LEFT IN PLACE, untouched, as a backup — the app
    /// simply stops reading or writing it afterwards. Malformed
    /// old file: warn in the server log, keep the file, never
    /// delete unread data. Section non-empty: skip (it already
    /// ran, or an admin put history there by hand). Returns true
    /// when an import happened.
    pub fn import_legacy_widget_history(&self) -> bool {
        let old_path = self.data_dir.join("widget-history.json");
        if !old_path.exists() {
            return false;
        }
        if !self.get().widget_history.is_empty() {
            return false;
        }
        let raw = match fs::read_to_string(&old_path) {
            Ok(r) => r,
            Err(e) => {
                tracing::warn!("[store] could not read legacy widget history {}: {e:#} — leaving the file in place", old_path.display());
                return false;
            }
        };
        let mut entries: Vec<WidgetHistoryEntry> = match serde_json::from_str(&raw) {
            Ok(v) => v,
            Err(e) => {
                tracing::warn!("[store] legacy widget history {} is not valid JSON ({e}) — leaving the file in place, nothing imported", old_path.display());
                return false;
            }
        };
        entries.truncate(crate::model::WIDGET_HISTORY_KEEP);
        if entries.is_empty() {
            return false;
        }
        let count = entries.len();
        match self.update(|data| {
            // Re-check under the write lock: a concurrent append
            // (impossible at open, but cheap to be safe) must win
            // over the import, never be overwritten by it.
            if !data.widget_history.is_empty() {
                return Ok(false);
            }
            data.widget_history = entries;
            Ok(true)
        }) {
            Ok(true) => {
                tracing::info!("[store] imported {count} widget history entries from {} into admindash4.json (old file left in place)", old_path.display());
                true
            }
            Ok(false) => false,
            Err(e) => {
                tracing::warn!("[store] could not import legacy widget history: {e:#} — leaving the file in place");
                false
            }
        }
    }

    /// The retired standalone trash files, newest name last:
    /// `trash.json` (the live store until v0.0.42) and
    /// `trashcan.json` (an even older name Figa's install still
    /// carried in its backups). Both hold `{"entries": [...]}`.
    const LEGACY_TRASH_FILES: [&str; 2] = ["trashcan.json", "trash.json"];

    /// Read every legacy trash file in the data dir. Returns
    /// (path, entries) per file that exists and parses; a file
    /// that exists but does NOT parse is warned about and left
    /// out (never deleted unread — the widget-history rule).
    fn legacy_trash_files(&self) -> Vec<(PathBuf, Vec<crate::model::TrashEntry>)> {
        let mut out = vec![];
        for name in Self::LEGACY_TRASH_FILES {
            let path = self.data_dir.join(name);
            if !path.exists() {
                continue;
            }
            let parsed = fs::read_to_string(&path)
                .ok()
                .and_then(|text| serde_json::from_str::<Value>(&text).ok())
                .and_then(|v| {
                    let arr = v.get("entries")?.as_array()?;
                    let mut entries = Vec::with_capacity(arr.len());
                    for e in arr {
                        entries.push(serde_json::from_value::<crate::model::TrashEntry>(e.clone()).ok()?);
                    }
                    Some(entries)
                });
            match parsed {
                Some(entries) => out.push((path, entries)),
                None => tracing::warn!(
                    "[store] legacy trash file {} is not valid trash JSON — leaving it in place, nothing imported",
                    path.display()
                ),
            }
        }
        out
    }

    /// Rename a consumed legacy trash file out of the dataset:
    /// `trash.json` -> `trash.json.migrated`. The bytes stay on
    /// disk as a backup (the widget-history precedent), but the
    /// name no longer matches the backup snapshot's file set or
    /// the restore allow-list, so the retired file can never be
    /// resurrected into the live dataset by a later restore.
    fn retire_legacy_trash_file(path: &Path) {
        let dest = path.with_extension("json.migrated");
        match fs::rename(path, &dest) {
            Ok(()) => tracing::info!("[store] retired legacy trash file {} -> {}", path.display(), dest.display()),
            Err(e) => tracing::warn!("[store] could not retire legacy trash file {}: {e}", path.display()),
        }
    }

    /// v0.0.42 — import the retired standalone trash store(s)
    /// into the single file's `trash` section. Runs at open
    /// (like `import_legacy_widget_history`) and after a backup
    /// restore (a pre-v0.0.42 backup brings its `trash.json`
    /// back into the data dir — `reload_restored` calls the
    /// locked variant). Merge rule: entries whose token is not
    /// already in the section are appended (ids/tokens preserved,
    /// nothing lost); the legacy file is then renamed to
    /// `<name>.migrated`. Entries past their TTL are imported
    /// anyway — the trash's lazy prune drops them on the next
    /// stash/undo, exactly as if the file had stayed live.
    /// Returns true when any file was consumed.
    pub fn import_legacy_trash(&self) -> bool {
        let files = self.legacy_trash_files();
        if files.is_empty() {
            return false;
        }
        let total: usize = files.iter().map(|(_, e)| e.len()).sum();
        let merged = self.update_cheap(|data| {
            let mut added = 0usize;
            for (_, entries) in &files {
                for e in entries {
                    if !data.trash.iter().any(|x| x.token == e.token) {
                        data.trash.push(e.clone());
                        added += 1;
                    }
                }
            }
            Ok(added)
        });
        match merged {
            Ok(added) => {
                for (path, _) in &files {
                    Self::retire_legacy_trash_file(path);
                }
                tracing::info!("[store] imported {added} of {total} legacy trash entries into admindash4.json (schema v26 trash section)");
                true
            }
            Err(e) => {
                tracing::warn!("[store] could not import legacy trash: {e:#} — leaving the file(s) in place");
                false
            }
        }
    }

    /// The same import with the write lock ALREADY held (the
    /// backup-restore path — `reload_restored` runs under the
    /// guard, and `update_cheap` would deadlock re-taking it).
    /// Merges straight into the in-memory state and writes the
    /// file once, like `reload_restored` itself does.
    fn import_legacy_trash_locked(&self) -> Result<()> {
        let files = self.legacy_trash_files();
        if files.is_empty() {
            return Ok(());
        }
        let cur = self.state.read().unwrap().value.clone();
        let mut next = (*cur).clone();
        let mut added = 0usize;
        for (_, entries) in &files {
            for e in entries {
                if !next.trash.iter().any(|x| x.token == e.token) {
                    next.trash.push(e.clone());
                    added += 1;
                }
            }
        }
        if added > 0 {
            self.write_file(&next)?;
            let mut s = self.state.write().unwrap();
            s.value = Arc::new(next);
            s.mtime = mtime_of(&self.path);
            s.error = None;
            drop(s);
        }
        for (path, _) in &files {
            Self::retire_legacy_trash_file(path);
        }
        tracing::info!("[store] imported {added} legacy trash entries after a restore");
        Ok(())
    }

    pub fn data_dir(&self) -> &Path {
        &self.data_dir
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Load + migrate one file. Returns the parsed data, whether
    /// anything changed (migration applied or tree normalised),
    /// and the MIGRATED raw `Value` — the third return is the
    /// merge base `write_file` needs (see `raw` /
    /// `merge_preserving_unknowns`): it is the file AFTER the
    /// steps ran, so unknown fields in it are fields the migration
    /// kept, and known-obsolete keys the steps deleted are already
    /// gone from it.
    fn load(path: &Path, steps: &[Step]) -> Result<(AdmindashData, bool, Value)> {
        let text = fs::read_to_string(path).with_context(|| format!("reading {}", path.display()))?;
        Self::load_text(&text, &path.display().to_string(), steps)
    }

    /// v0.0.64 (item 6 audit): `load` over an in-memory text, so a
    /// backup restore can prove the CANDIDATE file parses, migrates
    /// and fits the model BEFORE anything on disk is replaced
    /// (see `validate_restore_candidate`). `label` names the source
    /// in error messages (a path, or "backup zip" etc.).
    fn load_text(text: &str, label: &str, steps: &[Step]) -> Result<(AdmindashData, bool, Value)> {
        let mut v: Value = serde_json::from_str(text).map_err(|e| {
            anyhow!("{}: invalid JSON at line {}, column {}: {}", label, e.line(), e.column(), e)
        })?;
        let migrated = schema::migrate(&mut v, steps).with_context(|| label.to_string())?;
        let mut t: AdmindashData = serde_json::from_value(v.clone()).map_err(|e| anyhow!("{}: {}", label, e))?;
        if t.apps.is_empty() {
            t.apps = AdmindashData::default_apps();
        }
        // v0.0.64 (item 6 audit): unique-id repair for EVERY tree,
        // not just Bookmarks — Administrative, cloned trees and
        // per-user My Bookmarks lists too (see
        // model::normalize_nodes) — plus the flat id lists whose
        // handlers address items by id (posts, widgets, CopyPasta
        // items, kanban boards/columns/cards). A duplicate id from
        // a hand edit (or an 8-hex-char collision) otherwise makes
        // edit/delete hit the first match instead of the clicked
        // item. Usernames are identity, not ids, and are NOT
        // touched here.
        let mut normalized = normalize_tree(&mut t.tree);
        normalized |= normalize_tree(&mut t.admin_tree);
        for entry in t.tree.trees.iter_mut() {
            normalized |= normalize_nodes(&mut entry.nodes);
        }
        for list in t.admin_bookmarks.lists.iter_mut() {
            normalized |= normalize_nodes(&mut list.nodes);
        }
        normalized |= dedupe_ids(t.posts.posts.iter_mut().map(|p| &mut p.id));
        normalized |= dedupe_ids(t.widgets.widgets.iter_mut().map(|w| &mut w.id));
        normalized |= dedupe_ids(t.copypasta.items.iter_mut().map(|i| &mut i.id));
        normalized |= dedupe_ids(t.kanban.boards.iter_mut().map(|b| &mut b.id));
        for board in t.kanban.boards.iter_mut() {
            normalized |= dedupe_ids(board.columns.iter_mut().map(|c| &mut c.id));
            for col in board.columns.iter_mut() {
                normalized |= dedupe_ids(col.cards.iter_mut().map(|c| &mut c.id));
            }
        }
        Ok((t, migrated || normalized, v))
    }

    /// Current data. Cheap; re-reads the file when its mtime changed.
    pub fn get(&self) -> Arc<AdmindashData> {
        // v0.0.66: SQLite mode serves the in-memory dataset.
        // External edits to the .sqlite3 file (sqlite3 CLI) are
        // picked up on restart, not live — the JSON mirror is an
        // export, so its mtime must not trigger a reload either.
        if self.storage_mode() == StorageMode::Sqlite {
            return self.state.read().unwrap().value.clone();
        }
        let disk = mtime_of(&self.path);
        {
            let s = self.state.read().unwrap();
            if s.mtime == disk {
                return s.value.clone();
            }
        }
        let mut s = self.state.write().unwrap();
        if s.mtime == disk {
            return s.value.clone();
        }
        match Self::load(&self.path, self.steps) {
            Ok((t, changed, raw)) => {
                s.value = Arc::new(t);
                s.error = None;
                s.mtime = disk;
                // The merge base follows the file on disk (see
                // `raw`): a hand edit that added an unknown field
                // must be the base the next write merges over.
                *self.raw.write().unwrap() = raw;
                if changed {
                    // Persist the migrated value — but only when no
                    // update is in flight (v0.0.6): `update()` calls
                    // `get()` while holding `write_lock`, and a
                    // migration write here would race its own write
                    // (a stale clone written back over the update).
                    // `try_lock` never blocks, so this path can
                    // never deadlock: when it fails the data is
                    // already migrated in memory and the next
                    // update persists it. The pre-write snapshot
                    // matches `open_with_steps` — an external edit
                    // that triggers a migration must not overwrite
                    // the file without a history copy first.
                    if let Ok(_guard) = self.write_lock.try_lock() {
                        let _ = self.snapshot();
                        if self.write_file(&s.value).is_ok() {
                            s.mtime = mtime_of(&self.path);
                        }
                    }
                }
            }
            Err(e) => {
                s.error = Some(format!("{e:#}"));
                s.mtime = disk; // don't re-parse until the file changes again
                tracing::warn!("[store] {} is invalid on disk ({e:#}) — keeping the last good data until it is fixed", self.path.display());
            }
        }
        s.value.clone()
    }

    /// Parse error of the file on disk, if the last edit was invalid.
    pub fn last_error(&self) -> Option<String> {
        self.get();
        self.state.read().unwrap().error.clone()
    }

    /// Apply a mutation and persist it (whole file, atomically).
    /// Serialised with every other write by `write_lock`, so two
    /// concurrent updates can never lose one another (see the
    /// module docs) — the clone happens under the lock, from the
    /// latest state.
    pub fn update<R>(&self, f: impl FnOnce(&mut AdmindashData) -> Result<R>) -> Result<R> {
        self.update_impl(f, false)
    }

    /// The CHEAP write path (v0.0.28): same atomic whole-file
    /// write under the same lock, but NO history snapshot and NO
    /// system snapshot. For widget history appends only — a noisy
    /// widget must not create a full-system backup folder per
    /// console line (the reason the old separate file existed).
    /// The history is still in the single file and is picked up
    /// by the next normal snapshot. Do NOT use this for real data
    /// changes: a crash loses at most the unsnapshotted tail.
    pub fn update_cheap<R>(&self, f: impl FnOnce(&mut AdmindashData) -> Result<R>) -> Result<R> {
        self.update_impl(f, true)
    }

    fn update_impl<R>(&self, f: impl FnOnce(&mut AdmindashData) -> Result<R>, cheap: bool) -> Result<R> {
        let _guard = self.write_lock.lock().unwrap();
        let cur = self.get();
        if let Some(e) = self.last_error() {
            bail!("{DATA_FILE} currently has an error on disk - fix it (or restore history) first: {e}");
        }
        let mut next = (*cur).clone();
        let out = f(&mut next)?;
        // No-op guard (eudashboard2 §10): some callers update
        // unconditionally — `prefs::ensure_prefs` runs on EVERY
        // authenticated request. A mutation that changes nothing
        // writes nothing (and snapshots nothing).
        let cur_v = serde_json::to_value(&*cur);
        let next_v = serde_json::to_value(&next);
        let unchanged = matches!((&cur_v, &next_v), (Ok(a), Ok(b)) if a == b);
        if unchanged {
            return Ok(out);
        }
        // v0.0.64 (item 6 audit): refuse a mutation that introduces
        // a NUL character into any stored string (see
        // contains_nul). Checked here, once, so every CRUD path —
        // all ~218 update() call sites — is covered without
        // touching each handler. A file that ALREADY contains a
        // NUL (hand-edited) does not block unrelated updates: the
        // guard only fires when the current data is clean and the
        // new data is not. Nothing has been written or snapshotted
        // yet at this point, so refusing is free.
        if let (Ok(a), Ok(b)) = (&cur_v, &next_v) {
            if !contains_nul(a) && contains_nul(b) {
                bail!("refusing to store a NUL character (\\u0000) in {DATA_FILE} — it breaks rendering and exports; remove it and save again");
            }
        }
        // v0.0.39: the plain-language description of THIS change,
        // recorded as metadata on the history snapshot taken
        // below and on the system backup taken after the write
        // (see describe.rs). Cheap writes (widget launches)
        // snapshot nothing, so they describe nothing.
        // v0.0.77: described in BOTH languages, so History
        // renders the viewing browser's language only.
        let description = match (&cur_v, &next_v) {
            (Ok(a), Ok(b)) => crate::describe::describe_change_bilingual(a, b),
            _ => None,
        };
        // v0.0.41: BOTH snapshots are taken BEFORE the write, and
        // both are described by the change that FOLLOWS them —
        // restoring either one undoes exactly this change. Until
        // v0.0.40 the system backup was taken AFTER the write, so
        // its payload held the state WITH this change already in
        // it, while its description named the change: clicking
        // "Restore folder" on the History row that said
        // "Renamed the kanban board X to Y" restored the renamed
        // state and the rename survived — the restore looked
        // broken because the two history layers had opposite
        // semantics. Now they agree. The backup's manifest is
        // re-stamped after the write (description + "before"
        // semantics + a minidiff of pre-vs-post) — see
        // `stamp_mutation_backup`.
        let mut backup_dest: Option<PathBuf> = None;
        if !cheap {
            let snap = self.snapshot()?;
            if let (Some(name), Some(desc)) = (&snap, &description) {
                self.record_history_description(name, desc);
            }
            match crate::backup::snapshot_system(&self.data_dir) {
                Ok(dest) => backup_dest = Some(dest),
                Err(e) => tracing::warn!("[store] system backup failed: {e:#}"),
            }
        }
        self.write_file(&next)?;
        tracing::debug!(
            "[store] wrote {} ({})",
            self.path.display(),
            if cheap { "cheap: no history snapshot, no system backup" } else { "snapshotted + system backup follows" }
        );
        let mut s = self.state.write().unwrap();
        s.value = Arc::new(next);
        s.mtime = mtime_of(&self.path);
        s.error = None;
        drop(s);
        // §10: the pre-write system backup gets its metadata
        // (description, semantics, backup_meta) now that the new
        // state is on disk. Best-effort, like the snapshot
        // itself: a stamping failure never fails the mutation.
        if !cheap {
            if let Some(dest) = &backup_dest {
                self.stamp_mutation_backup(dest, description.as_ref());
            }
        }
        Ok(out)
    }

    /// v0.0.41: finish a system backup that was taken BEFORE a
    /// write (see `update_impl`): stamp its manifest with the
    /// change's plain-language description + `"before"`
    /// semantics + a minidiff computed snapshot-vs-live (the
    /// change itself), then record its metadata in `backup_meta`
    /// (which writes the file once more — the documented
    /// one-mutation lag, unchanged). Called with the write lock
    /// held. Best-effort: failures only warn.
    fn stamp_mutation_backup(&self, dest: &Path, description: Option<&crate::describe::HistoryText>) {
        let current = self.current_file_texts();
        let empty = crate::describe::HistoryText::default();
        if let Err(e) = crate::backup::retcon_manifest(
            dest,
            description.unwrap_or(&empty),
            "before",
            &current,
        ) {
            tracing::warn!("[store] could not stamp backup {}: {e:#}", dest.display());
        }
        self.record_backup_meta_locked(dest);
    }

    /// The live data files' current contents as (name, text)
    /// pairs — the "after" side of a minidiff. Today that is the
    /// one JSON file; read from disk so the diff describes the
    /// file as written, not the struct as serialised.
    fn current_file_texts(&self) -> Vec<(String, String)> {
        crate::backup::data_files(&self.data_dir)
            .iter()
            // v0.0.66: the minidiff is line-based text; the
            // .sqlite3 binary in a backup folder must not feed it
            // (the JSON mirror carries the same dataset as text).
            .filter(|p| p.extension().is_some_and(|e| e == "json"))
            .filter_map(|p| {
                let name = p.file_name()?.to_string_lossy().into_owned();
                let text = fs::read_to_string(p).ok()?;
                Some((name, text))
            })
            .collect()
    }

    /// A system snapshot taken on demand (the "Backup now"
    /// button), with its metadata recorded — acquiring the write
    /// lock itself. The snapshot holds the CURRENT state
    /// (semantics "exact": restoring it returns to exactly this
    /// state; no change is described by it).
    pub fn snapshot_system_recorded(&self) -> Result<PathBuf> {
        let _guard = self.write_lock.lock().unwrap();
        let dest = crate::backup::snapshot_system(&self.data_dir)?;
        self.record_backup_meta_locked(&dest);
        Ok(dest)
    }

    /// v0.0.50 (item 4): a manual "Backup now" snapshot that
    /// carries its own History description. The unified
    /// History & backups page lists every snapshot as a change
    /// row, and a hand-taken backup used to land there with an
    /// empty description ("taken before descriptions existed,
    /// or by hand") — indistinguishable from a legacy backup.
    /// Stamping "Manual backup created." with `"exact"`
    /// semantics makes the row say what it is; the minidiff
    /// recomputes snapshot-vs-live, which is empty (the
    /// snapshot IS the live state), exactly as an exact
    /// snapshot should read. The snapshot's data files are
    /// untouched (retcon rewrites the manifest only), so
    /// restore semantics do not change. Best-effort stamping,
    /// like every other stamp here: the backup exists either
    /// way.
    pub fn snapshot_system_recorded_described(&self, description: &crate::describe::HistoryText) -> Result<PathBuf> {
        self.snapshot_system_recorded_described_semantics(description, "exact")
    }

    /// v0.0.51 (item 2): as above, with explicit semantics.
    /// The three Manage resets take their safety snapshot
    /// BEFORE the reset mutation, so theirs carries
    /// `"before"` semantics (restoring it undoes the reset)
    /// and a description naming the reset it guards. Until
    /// now the resets used the undescribed
    /// `snapshot_system_recorded`, leaving a "No description"
    /// History row whose prev-backup minidiff showed whatever
    /// changed before it — pin toggles included.
    pub fn snapshot_system_recorded_described_semantics(&self, description: &crate::describe::HistoryText, semantics: &str) -> Result<PathBuf> {
        let _guard = self.write_lock.lock().unwrap();
        let dest = crate::backup::snapshot_system(&self.data_dir)?;
        let current = self.current_file_texts();
        if let Err(e) = crate::backup::retcon_manifest(&dest, description, semantics, &current) {
            tracing::warn!("[store] could not stamp described backup {}: {e:#}", dest.display());
        }
        self.record_backup_meta_locked(&dest);
        Ok(dest)
    }

    /// Record one snapshot's metadata in the single file — the
    /// non-reentrant half of the backup_meta design (v0.0.28).
    /// The snapshot was taken AFTER the mutation's write, so
    /// writing the metadata back through `update()` would
    /// re-enter the write path and trigger ANOTHER snapshot (an
    /// infinite ping-pong of snapshots). Instead this writes the
    /// file directly with the low-level `write_file` under the
    /// already-held write lock: no history snapshot, no second
    /// system snapshot, no re-entry. Consequence, documented in
    /// the changelog: `backup_meta` may lag one mutation behind
    /// — the snapshot folder it describes holds the file as it
    /// was BEFORE this metadata write, and the metadata itself is
    /// only picked up by the next snapshot. Best-effort: a
    /// failure here only warns; the backup itself already exists.
    fn record_backup_meta_locked(&self, dest: &Path) {
        let manifest_path = dest.join("manifest.json");
        let manifest: crate::backup::BackupManifest = match fs::read_to_string(&manifest_path)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
        {
            Some(m) => m,
            None => {
                tracing::warn!("[store] could not read backup manifest {} — backup_meta not recorded", manifest_path.display());
                return;
            }
        };
        let stamp = dest.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let mut next = (*self.state.read().unwrap().value).clone();
        next.backup_meta = BackupMeta {
            last_snapshot_at: manifest.timestamp,
            last_snapshot_stamp: stamp,
            last_snapshot_file_count: manifest.files.len(),
            last_snapshot_app_version: manifest.app_version,
        };
        if let Err(e) = self.write_file(&next) {
            tracing::warn!("[store] could not record backup_meta: {e:#}");
            return;
        }
        let mut s = self.state.write().unwrap();
        s.value = Arc::new(next);
        s.mtime = mtime_of(&self.path);
        s.error = None;
    }

    /// Write the whole dataset, atomically (temp file + rename).
    /// The serialised struct is merged over the last loaded raw
    /// Value (`merge_preserving_unknowns`) instead of written
    /// alone, so unknown fields survive the write — see `raw`.
    /// `schema_version` is forced to the current version (the
    /// struct carries no such field; the merged map keeps the
    /// base's key order, so the stamp stays first).
    fn write_file(&self, t: &AdmindashData) -> Result<()> {
        let known = serde_json::to_value(t)?;
        let base = self.raw.read().unwrap().clone();
        let merged = merge_preserving_unknowns(base, known);
        self.write_value(&merged)
    }

    /// v0.0.66: persist one whole dataset Value in the live
    /// storage mode — THE storage seam every write path funnels
    /// through (update, restore, sync apply, mode switch).
    /// `schema_version` is forced to the current version.
    ///
    /// JSON mode: atomic whole-file write, as always.
    /// SQLite mode: ONE transaction replaces the `sections` rows,
    /// then the JSON mirror is rewritten. Order matters for crash
    /// safety: the mirror is written FIRST, so a crash before the
    /// commit leaves the database holding the old (true) dataset
    /// and boot rewrites the mirror from it; a crash after the
    /// commit leaves both current. The mirror can therefore never
    /// be newer than the truth after a restart.
    fn write_value(&self, value: &Value) -> Result<()> {
        let mut merged = value.clone();
        if let Value::Object(ref mut m) = merged {
            m.insert("schema_version".into(), schema::current_version(self.steps).into());
        }
        let text = format!("{}\n", serde_json::to_string_pretty(&merged)?);
        // v0.0.64 (item 6): temp + fsync + rename + dir fsync
        // (write_atomic) — durable across power loss, not just
        // atomic across a process crash.
        write_atomic(&self.path, text.as_bytes())?;
        if self.storage_mode() == StorageMode::Sqlite {
            sqlite_write_value(&self.data_dir.join(SQLITE_FILE), &merged, schema::current_version(self.steps))?;
        }
        Ok(())
    }

    /// v0.0.66: the live storage mode.
    pub fn storage_mode(&self) -> StorageMode {
        *self.mode.read().unwrap()
    }

    /// v0.0.66: the current dataset as a Value (unknown fields
    /// preserved, schema_version stamped) — what sync versions
    /// and hashes, in EITHER mode. Sync versions the dataset,
    /// not the file, which is why a JSON-mode copy and a
    /// SQLite-mode copy sync with each other unchanged.
    pub fn current_value(&self) -> Value {
        let known = serde_json::to_value(&*self.get()).unwrap_or(Value::Null);
        let base = self.raw.read().unwrap().clone();
        let mut merged = merge_preserving_unknowns(base, known);
        if let Value::Object(ref mut m) = merged {
            m.insert("schema_version".into(), schema::current_version(self.steps).into());
        }
        merged
    }

    /// v0.0.66: switch the live storage mode, copying the current
    /// dataset into the other store. Semantics, deliberately
    /// boring and safe:
    /// * a system backup is taken FIRST (it contains both files,
    ///   so whatever older copy the target store held is in that
    ///   backup folder);
    /// * the current dataset is then written to the target store
    ///   (SQLite: one transaction replacing its sections; JSON:
    ///   the mirror is already current and is rewritten to prove
    ///   it), replacing the target's older copy — the Manage
    ///   confirm dialog says exactly this before it happens;
    /// * only then is `data/storage/mode.json` flipped, so a
    ///   crash mid-switch leaves the OLD mode live with its data
    ///   intact, and the switch can simply be tried again.
    /// Nothing is deleted: the store you switch away from keeps
    /// its file, frozen at the switch moment.
    pub fn switch_storage_mode(&self, target: StorageMode) -> Result<String> {
        let _guard = self.write_lock.lock().unwrap();
        let current = self.storage_mode();
        if current == target {
            return Ok(format!("Storage is already in {} mode — nothing changed.", target.as_str()));
        }
        if let Some(e) = self.last_error() {
            bail!("{DATA_FILE} currently has an error on disk - fix it first: {e}");
        }
        let value = self.current_value();
        // Validate the exact bytes being copied before touching
        // either store (the restore-candidate rule).
        let text = format!("{}\n", serde_json::to_string_pretty(&value)?);
        Self::load_text(&text, "storage mode switch", self.steps)?;
        let backup = crate::backup::snapshot_system(&self.data_dir)
            .context("taking the safety backup before the storage mode switch")?;
        match target {
            StorageMode::Sqlite => {
                sqlite_write_value(&self.data_dir.join(SQLITE_FILE), &value, schema::current_version(self.steps))?;
            }
            StorageMode::Json => {
                write_atomic(&self.path, text.as_bytes())?;
            }
        }
        write_storage_mode(&self.data_dir, target)?;
        *self.mode.write().unwrap() = target;
        {
            let mut s = self.state.write().unwrap();
            s.mtime = mtime_of(&self.path);
            s.error = None;
        }
        let stamp = backup.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        tracing::info!("[store] storage mode switched {} -> {} (safety backup {stamp})", current.as_str(), target.as_str());
        Ok(format!(
            "Storage switched from {} to {}. The current dataset was copied into {} (replacing the older copy there); a safety backup was taken first ({stamp}). The {} file is kept, frozen as it was.",
            current.as_str(),
            target.as_str(),
            if target == StorageMode::Sqlite { SQLITE_FILE } else { DATA_FILE },
            if target == StorageMode::Sqlite { DATA_FILE } else { SQLITE_FILE },
        ))
    }

    /// v0.0.66: human summary of both stores for the Manage
    /// storage section: (mode, json exists+size, sqlite
    /// exists+size, sqlite meta updated_at if readable).
    pub fn storage_summary(&self) -> (StorageMode, Option<u64>, Option<u64>, Option<String>) {
        let json_size = fs::metadata(&self.path).ok().map(|m| m.len());
        let db = self.data_dir.join(SQLITE_FILE);
        let sqlite_size = fs::metadata(&db).ok().map(|m| m.len());
        let updated = if sqlite_size.is_some() { sqlite_meta(&db, "updated_at") } else { None };
        (self.storage_mode(), json_size, sqlite_size, updated)
    }

    /// Returns the written snapshot's file name (v0.0.39:
    /// callers attach the mutation's description to it).
    fn snapshot(&self) -> Result<Option<String>> {
        if self.history_keep == 0 || !self.path.exists() {
            return Ok(None);
        }
        fs::create_dir_all(&self.history_dir)?;
        let stamp = chrono::Utc::now().format("%Y%m%d_%H%M%S_%3f").to_string();
        let mut name = format!("{stamp}.json");
        let mut dest = self.history_dir.join(&name);
        let mut n = 1;
        while dest.exists() {
            name = format!("{stamp}_{n:02}.json");
            dest = self.history_dir.join(&name);
            n += 1;
        }
        // v0.0.64 (item 6): a history snapshot is written
        // atomically too — a crash mid-copy used to leave a
        // truncated snapshot in the list (restore of it then
        // failed, safely, but the snapshot was useless).
        write_atomic(&dest, &fs::read(&self.path)?)?;
        tracing::debug!("[store] history snapshot {}", dest.display());
        let mut names = self.history();
        names.reverse(); // oldest first
        while names.len() > self.history_keep {
            let _ = fs::remove_file(self.history_dir.join(names.remove(0)));
        }
        Ok(Some(name))
    }

    /// v0.0.39: the sidecar holding plain-language descriptions
    /// for the per-file history snapshots, keyed by snapshot
    /// file name. It lives INSIDE history_dir as
    /// `descriptions.json` — metadata only: `history()` never
    /// lists it as a snapshot and restores never read it.
    fn descriptions_path(&self) -> PathBuf {
        self.history_dir.join("descriptions.json")
    }

    /// All recorded snapshot descriptions (empty when the
    /// sidecar is absent or unreadable — the History page then
    /// falls back to a derived label per entry).
    pub fn history_descriptions(
        &self,
    ) -> std::collections::HashMap<String, crate::describe::HistoryText> {
        fs::read_to_string(self.descriptions_path())
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default()
    }

    /// Record `desc` for the snapshot `name`, pruning entries
    /// whose snapshot has been pruned away. Best effort.
    fn record_history_description(&self, name: &str, desc: &crate::describe::HistoryText) {
        let keep: std::collections::HashSet<String> =
            self.history().into_iter().collect();
        let mut map = self.history_descriptions();
        map.retain(|k, _| keep.contains(k));
        map.insert(name.to_string(), desc.clone());
        if let Ok(text) = serde_json::to_string_pretty(&map) {
            let _ = write_atomic(&self.descriptions_path(), text.as_bytes());
        }
    }

    /// Snapshot file names, newest first.
    pub fn history(&self) -> Vec<String> {
        let mut v: Vec<String> = fs::read_dir(&self.history_dir)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|e| e.file_name().into_string().ok())
            // v0.0.39: the descriptions sidecar is metadata,
            // never a snapshot.
            .filter(|n| n.ends_with(".json") && n != "descriptions.json")
            .collect();
        v.sort();
        v.reverse();
        v
    }

    /// Replace the live file with a snapshot (the current state is
    /// snapshotted first, so a restore can itself be undone).
    /// This restores the WHOLE dataset — there is only one file.
    pub fn restore(&self, snap: &str) -> Result<()> {
        if !snap.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.') || snap.contains("..") {
            bail!("invalid snapshot name");
        }
        // v0.0.39: the descriptions sidecar is metadata, never a
        // restorable snapshot.
        if snap == "descriptions.json" {
            bail!("invalid snapshot name");
        }
        let (t, _, raw) = Self::load(&self.history_dir.join(snap), self.steps)?;
        let _guard = self.write_lock.lock().unwrap();
        // The merge base switches to the SNAPSHOT's raw before the
        // write: merging the restored struct over the pre-restore
        // raw would leak the old file's unknown keys into the
        // restored file (a restore must bring the file back
        // exactly, unknowns included — and unknowns NOT in the
        // snapshot must not survive it).
        *self.raw.write().unwrap() = raw;
        let pre_restore_snap = self.snapshot()?;
        if let Some(name) = &pre_restore_snap {
            self.record_history_description(
                name,
                &crate::describe::HistoryText::from_keyf(
                    "desc.restored_snapshot",
                    &[("snap", snap)],
                ),
            );
        }
        // v0.0.41: the system backup for a restore is ALSO taken
        // before the write and described by the restore itself,
        // like every mutation backup since this version — the
        // pre-v0.0.41 code snapshotted AFTER the write, so the
        // newest backup held the restored state while claiming
        // to describe the restore, and restoring IT was a no-op.
        let backup_dest = match crate::backup::snapshot_system(&self.data_dir) {
            Ok(dest) => Some(dest),
            Err(e) => {
                tracing::warn!("[store] system backup before restore failed: {e:#}");
                None
            }
        };
        self.write_file(&t)?;
        tracing::info!("[store] restored snapshot {snap} (whole dataset)");
        let mut s = self.state.write().unwrap();
        s.value = Arc::new(t);
        s.mtime = mtime_of(&self.path);
        s.error = None;
        drop(s);
        if let Some(dest) = &backup_dest {
            self.stamp_mutation_backup(
                dest,
                Some(&crate::describe::HistoryText::from_keyf(
                    "desc.restored_snapshot_backup",
                    &[("snap", snap)],
                )),
            );
        }
        Ok(())
    }

    /// Restore a whole-system backup FOLDER through the store lock
    /// (v0.0.6): the Manage handlers must call this, NOT
    /// `backup::restore_backup_folder` directly. The backup function
    /// writes `data/admindash4.json` itself, so a restore racing a
    /// concurrent `update()` could silently lose one of them — the
    /// update clones pre-restore data and writes it back over the
    /// restore (or the restore's pre-restore snapshot misses the
    /// in-flight update). Under the lock the restore is serialised
    /// with every mutation, and the in-memory state is reloaded
    /// from the restored file before this returns, so no request
    /// after the restore can see stale data. Returns the restored
    /// file names.
    pub fn restore_backup_folder(&self, name: &str) -> Result<Vec<String>> {
        let _guard = self.write_lock.lock().unwrap();
        // v0.0.64 (item 6 audit): prove the candidate dataset
        // loads BEFORE replacing the live file. Until now the
        // restore validated only the manifest (names + sizes),
        // copied the files over the live data, and only then
        // discovered an unparseable admindash4.json in
        // reload_restored — leaving the corrupt file live, every
        // update blocked, and the next boot fatal (the safety
        // snapshot existed, but the user had to know to restore
        // IT). A corrupt backup is now refused with the live
        // file untouched.
        crate::backup::validate_backup_name(name)?;
        let candidate = self.data_dir.join("backups").join(name).join(DATA_FILE);
        let text = fs::read_to_string(&candidate).map_err(|e| {
            anyhow!("backup folder {name} has no readable {DATA_FILE} ({e}) — refusing to restore it")
        })?;
        Self::load_text(&text, &format!("backup folder {name}/{DATA_FILE}"), self.steps)
            .map_err(|e| anyhow!("backup folder {name} would not load ({e:#}) — refusing to restore it; the live data is untouched"))?;
        let (restored, safety) = crate::backup::restore_backup_folder(&self.data_dir, name)?;
        tracing::info!("[store] restored backup folder {name}: {}", restored.join(", "));
        self.reload_restored()?;
        self.stamp_restore_backup(&safety, "desc.restored_from_backup_folder", Some(name));
        Ok(restored)
    }

    /// Same, for an uploaded backup zip (POST /admin/backup/restore).
    pub fn restore_backup_zip(&self, bytes: &[u8]) -> Result<Vec<String>> {
        let _guard = self.write_lock.lock().unwrap();
        // v0.0.64 (item 6 audit): same pre-validation as the
        // folder restore above, for an uploaded zip.
        let entry = crate::backup::backup_zip_entry(bytes, DATA_FILE)?
            .ok_or_else(|| anyhow!("the uploaded backup zip has no {DATA_FILE} — refusing to restore it"))?;
        let text = String::from_utf8(entry)
            .map_err(|_| anyhow!("the uploaded backup zip's {DATA_FILE} is not valid UTF-8 — refusing to restore it"))?;
        Self::load_text(&text, &format!("uploaded backup zip/{DATA_FILE}"), self.steps)
            .map_err(|e| anyhow!("the uploaded backup zip would not load ({e:#}) — refusing to restore it; the live data is untouched"))?;
        let (restored, safety) = crate::backup::restore_backup(&self.data_dir, bytes)?;
        tracing::info!("[store] restored backup zip: {}", restored.join(", "));
        self.reload_restored()?;
        self.stamp_restore_backup(&safety, "desc.restored_from_backup_zip", None);
        Ok(restored)
    }

    /// v0.0.65 (sync): prove a candidate dataset text loads —
    /// parses, schema understood (a NEWER schema is refused by
    /// `schema::migrate`, never mangled), fits the model, no
    /// NUL characters — WITHOUT touching the live file, and
    /// return its raw Value (unknown fields intact). This is
    /// the same `load_text` pre-validation the v0.0.64 backup
    /// restore audit added, exposed for the sync apply path:
    /// a peer's dataset is treated exactly like a restore
    /// candidate, because that is what it is.
    pub fn validate_candidate_text(&self, text: &str, label: &str) -> Result<Value> {
        let (_, _, raw) = Self::load_text(text, label, self.steps)?;
        if contains_nul(&raw) {
            bail!("{label} contains a NUL character — refusing it");
        }
        Ok(raw)
    }

    /// v0.0.65 (sync): replace the live dataset with an
    /// already-validated external Value (a synced version),
    /// under the write lock so a local save can never
    /// interleave. The current state is snapshotted first —
    /// history snapshot + system backup, both described by
    /// `description` with "before" semantics, so History
    /// shows the sync and restoring that row undoes it — then
    /// the file is swapped atomically (temp + fsync + rename,
    /// `write_atomic`) and reloaded into memory.
    ///
    /// Deliberately NOT done here: `record_backup_meta_locked`.
    /// Every normal mutation stamps backup_meta afterwards,
    /// but a sync apply must leave the file's canonical
    /// content exactly equal to the version that was applied,
    /// or the receiver would immediately look "changed"
    /// compared with the sender and the copies would
    /// ping-pong. backup_meta is per-instance state anyway
    /// (sync.rs LOCAL_ONLY_SECTIONS); the next local mutation
    /// re-stamps it.
    pub fn apply_external_value(&self, value: Value, description: &crate::describe::HistoryText) -> Result<()> {
        let _guard = self.write_lock.lock().unwrap();
        if let Some(e) = self.last_error() {
            bail!("{DATA_FILE} currently has an error on disk - fix it (or restore history) first: {e}");
        }
        // Re-validate the exact Value being written (the
        // caller validated the wire text; this guards the
        // merged result with local sections folded back in).
        let text = format!("{}\n", serde_json::to_string_pretty(&value)?);
        let (t, _, raw) = Self::load_text(&text, "sync apply", self.steps)?;
        if contains_nul(&raw) {
            bail!("refusing to apply a dataset containing a NUL character");
        }
        let snap = self.snapshot()?;
        if let Some(name) = &snap {
            self.record_history_description(name, description);
        }
        let backup_dest = match crate::backup::snapshot_system(&self.data_dir) {
            Ok(dest) => Some(dest),
            Err(e) => {
                tracing::warn!("[store] system backup before sync apply failed: {e:#}");
                None
            }
        };
        // Write the Value as given (unknown fields preserved
        // exactly), not a struct round-trip — through the
        // storage seam, so a sync apply lands in the SQLite
        // transaction in SQLite mode and in the file in JSON
        // mode, identically (v0.0.66 mixed-mode sync).
        self.write_value(&value)?;
        *self.raw.write().unwrap() = raw;
        {
            let mut s = self.state.write().unwrap();
            s.value = Arc::new(t);
            s.mtime = mtime_of(&self.path);
            s.error = None;
        }
        if let Some(dest) = &backup_dest {
            let current = self.current_file_texts();
            if let Err(e) = crate::backup::retcon_manifest(dest, description, "before", &current) {
                tracing::warn!("[store] could not stamp sync backup {}: {e:#}", dest.display());
            }
        }
        tracing::info!("[store] applied external dataset (sync): {description}");
        Ok(())
    }

    /// v0.0.41: after a backup restore, stamp the safety
    /// snapshot (taken by backup::restore_* BEFORE the restore
    /// replaced the files) so the History page gains an entry
    /// that describes the RESTORE itself — "Restored the state
    /// saved in …; this backup holds the state from BEFORE that
    /// restore" — with `"before"` semantics, so restoring that
    /// newest entry undoes the restore. Before this, the safety
    /// snapshot's manifest kept the empty description
    /// snapshot_system built it with, and the newest described
    /// entry after a restore was still the original change —
    /// the restore appeared to have "re-logged" the change it
    /// was supposed to revert. Called with the write lock held,
    /// after `reload_restored`. Best-effort: failures only warn.
    fn stamp_restore_backup(&self, safety: &Path, desc_key: &str, name: Option<&str>) {
        let stamp = safety
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        // v0.0.77: both languages (was English-only hardcoded).
        let desc = crate::describe::HistoryText::from_keyf(
            desc_key,
            &[("name", name.unwrap_or("")), ("stamp", stamp.as_str())],
        );
        let current = self.current_file_texts();
        if let Err(e) = crate::backup::retcon_manifest(safety, &desc, "before", &current) {
            tracing::warn!("[store] could not stamp restore backup {}: {e:#}", safety.display());
        }
        self.record_backup_meta_locked(safety);
    }

    /// Re-read the live file into memory after a backup restore
    /// (called with the write lock held). A restored file at an old
    /// schema version is migrated and written back, like the
    /// open-time migration — the file on disk must never sit at a
    /// version the running code has already moved past. On a load
    /// failure the error is recorded in the state (the next `get()`
    /// surfaces it) and returned, so the handler can report it
    /// instead of redirecting as if the restore had worked.
    fn reload_restored(&self) -> Result<()> {
        let (t, changed, raw) = match Self::load(&self.path, self.steps) {
            Ok(triple) => triple,
            Err(e) => {
                let mut s = self.state.write().unwrap();
                s.error = Some(format!("{e:#}"));
                s.mtime = mtime_of(&self.path);
                return Err(e);
            }
        };
        // Same rule as `restore`: the merge base is the restored
        // file's raw from here on.
        *self.raw.write().unwrap() = raw;
        if changed {
            self.snapshot()?;
        }
        // v0.0.66: always write the restored dataset back through
        // the storage seam. In JSON mode that rewrites the same
        // file (migrated if it was old). In SQLite mode it is
        // what makes a restore land in the DATABASE: the backup's
        // JSON (the mirror export every backup carries) is the
        // candidate that was validated, and this writes it into
        // the sections transaction — so a JSON-only backup from
        // before SQLite mode restores into a SQLite-mode copy,
        // and a backup's .sqlite3 file is never trusted over the
        // validated JSON. Stale WAL sidecars from the replaced
        // database file are removed first so they cannot be
        // replayed over the restored data.
        if self.storage_mode() == StorageMode::Sqlite {
            for suffix in ["-wal", "-shm"] {
                let _ = fs::remove_file(self.data_dir.join(format!("{SQLITE_FILE}{suffix}")));
            }
        }
        self.write_file(&t)?;
        let mut s = self.state.write().unwrap();
        s.value = Arc::new(t);
        s.mtime = mtime_of(&self.path);
        s.error = None;
        drop(s);
        // v0.0.42: a pre-v0.0.42 backup restores its standalone
        // `trash.json` (or `trashcan.json`) back into the data
        // dir alongside the restored admindash4.json — fold its
        // entries into the restored file's trash section and
        // retire the file, so the restore is complete and the
        // retired store does not linger as a second dataset.
        if let Err(e) = self.import_legacy_trash_locked() {
            tracing::warn!("[store] legacy trash import after restore failed: {e:#}");
        }
        Ok(())
    }
}

impl Store for JsonFileStore {
    fn get(&self) -> Arc<AdmindashData> {
        JsonFileStore::get(self)
    }
    fn update<R>(&self, f: impl FnOnce(&mut AdmindashData) -> Result<R>) -> Result<R> {
        JsonFileStore::update(self, f)
    }
    fn last_error(&self) -> Option<String> {
        JsonFileStore::last_error(self)
    }
}

/// v0.0.66: which store holds the truth (see module docs).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StorageMode {
    Json,
    Sqlite,
}

impl StorageMode {
    pub fn as_str(self) -> &'static str {
        match self {
            StorageMode::Json => "json",
            StorageMode::Sqlite => "sqlite",
        }
    }
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim() {
            "json" => Some(StorageMode::Json),
            "sqlite" => Some(StorageMode::Sqlite),
            _ => None,
        }
    }
}

/// The SQLite file's name, beside the JSON file in `data/`.
pub const SQLITE_FILE: &str = "admindash4.sqlite3";

/// Internal SQLite layout version (`PRAGMA user_version`),
/// deliberately SEPARATE from the dataset schema version
/// (inside the data): the dataset schema versions the
/// CONTENT, this versions the TABLES holding it. Same
/// upgrade contract as the dataset schema (schema.rs): a
/// layout NEWER than this build understands is refused
/// untouched (v0.0.74 — before that, `sqlite_ensure_schema`
/// blindly stamped user_version back to 1 on write, which
/// would have silently downgraded a future layout's marker).
const SQLITE_LAYOUT_VERSION: i64 = 1;

fn storage_mode_path(data_dir: &Path) -> PathBuf {
    data_dir.join("storage").join("mode.json")
}

/// Read `data/storage/mode.json`; absent = JSON (the default —
/// a fresh install, and every pre-v0.0.66 install, has no such
/// file and behaves exactly as before). A present-but-unreadable
/// file is fatal rather than guessed at: guessing JSON when the
/// admin chose SQLite could resurrect the stale mirror.
fn read_storage_mode(data_dir: &Path) -> Result<StorageMode> {
    let path = storage_mode_path(data_dir);
    match fs::read_to_string(&path) {
        Ok(text) => {
            let v: Value = serde_json::from_str(&text)
                .with_context(|| format!("{} is not valid JSON — fix it to {{\"mode\": \"json\"}} or {{\"mode\": \"sqlite\"}}", path.display()))?;
            let mode = v.get("mode").and_then(Value::as_str).unwrap_or_default();
            StorageMode::parse(mode).ok_or_else(|| {
                anyhow!("{} says mode {mode:?}, which is neither \"json\" nor \"sqlite\" — fix it by hand", path.display())
            })
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(StorageMode::Json),
        Err(e) => Err(e).with_context(|| format!("reading {}", path.display())),
    }
}

fn write_storage_mode(data_dir: &Path, mode: StorageMode) -> Result<()> {
    let path = storage_mode_path(data_dir);
    fs::create_dir_all(path.parent().unwrap())?;
    let text = format!("{{\"mode\": \"{}\"}}\n", mode.as_str());
    write_atomic(&path, text.as_bytes())
}

/// Open the SQLite database with the durability settings every
/// connection uses: WAL journal (readers — the sqlite3 CLI, a
/// backup copy — never block the writer, and a crash recovers
/// from the WAL), `synchronous=FULL` (a commit is on disk before
/// it is acknowledged; this dataset is small, the cost is
/// nothing), and a busy timeout so a CLI session holding the
/// file briefly does not fail a dashboard save.
fn sqlite_open(path: &Path) -> Result<rusqlite::Connection> {
    let conn = rusqlite::Connection::open(path)
        .with_context(|| format!("opening {}", path.display()))?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "FULL")?;
    conn.busy_timeout(std::time::Duration::from_secs(5))?;
    Ok(conn)
}

fn sqlite_ensure_schema(conn: &rusqlite::Connection) -> Result<()> {
    // v0.0.74: never stamp the layout marker DOWN. A database
    // written by a newer admindash4 (higher user_version) is
    // refused before any table is touched.
    let layout: i64 = conn
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .unwrap_or(0);
    if layout > SQLITE_LAYOUT_VERSION {
        bail!(
            "SQLite layout version {layout} is newer than this program understands ({SQLITE_LAYOUT_VERSION}); refusing to touch the database — upgrade admindash4, or run from admindash4.json by editing data/storage/mode.json to {{\"mode\": \"json\"}}"
        );
    }
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS meta (
             key   TEXT PRIMARY KEY,
             value TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS sections (
             position   INTEGER NOT NULL,
             name       TEXT PRIMARY KEY,
             json       TEXT NOT NULL,
             bytes      INTEGER NOT NULL,
             updated_at TEXT NOT NULL
         );",
    )?;
    conn.pragma_update(None, "user_version", SQLITE_LAYOUT_VERSION)?;
    Ok(())
}

/// Write the whole dataset Value into SQLite as ONE transaction:
/// the `sections` table ends up holding exactly the dataset's
/// top-level keys (one row each, in file order, unknown keys
/// included — the same preservation rule as the JSON merge), and
/// `meta` records the layout version, the dataset schema
/// version, the app version and when this write happened. A
/// crash or kill mid-transaction rolls back: the database holds
/// the whole old dataset or the whole new one.
fn sqlite_write_value(path: &Path, value: &Value, schema_version: u32) -> Result<()> {
    let obj = value.as_object().ok_or_else(|| anyhow!("dataset is not a JSON object"))?;
    let mut conn = sqlite_open(path)?;
    sqlite_ensure_schema(&conn)?;
    let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    let now = chrono::Utc::now().to_rfc3339();
    tx.execute("DELETE FROM sections", [])?;
    {
        let mut stmt = tx.prepare(
            "INSERT INTO sections (position, name, json, bytes, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        )?;
        for (i, (name, section)) in obj.iter().enumerate() {
            let json = serde_json::to_string(section)?;
            stmt.execute(rusqlite::params![i as i64, name, json, json.len() as i64, now])?;
        }
    }
    for (key, val) in [
        ("storage_layout_version", SQLITE_LAYOUT_VERSION.to_string()),
        ("dataset_schema_version", schema_version.to_string()),
        ("app_version", env!("EU_VERSION").to_string()),
        ("updated_at", now.clone()),
    ] {
        tx.execute(
            "INSERT INTO meta (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            rusqlite::params![key, val],
        )?;
    }
    tx.commit()?;
    // Fold the WAL back into the main file so a plain copy of
    // admindash4.sqlite3 (a backup folder, an scp) is complete
    // on its own. Best-effort: the data is committed either way.
    let _ = conn.pragma_update(None, "wal_checkpoint", "TRUNCATE");
    Ok(())
}

/// Read the dataset back out of SQLite as JSON text (the exact
/// shape `load_text` validates), after an integrity check. A
/// corrupt file errors here and is left byte-for-byte untouched.
fn sqlite_read_text(path: &Path) -> Result<String> {
    let conn = sqlite_open(path)?;
    // v0.0.74: refuse a newer table layout before reading a
    // single section (see SQLITE_LAYOUT_VERSION). The dataset
    // schema_version inside the sections gets the same
    // treatment from schema::migrate in load_text.
    let layout: i64 = conn
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .context("reading PRAGMA user_version")?;
    if layout > SQLITE_LAYOUT_VERSION {
        bail!(
            "SQLite layout version {layout} is newer than this program understands ({SQLITE_LAYOUT_VERSION}); refusing to touch the database"
        );
    }
    let integrity: String = conn
        .query_row("PRAGMA integrity_check", [], |r| r.get(0))
        .context("running PRAGMA integrity_check")?;
    if integrity != "ok" {
        bail!("PRAGMA integrity_check says: {integrity}");
    }
    let mut stmt = conn
        .prepare("SELECT name, json FROM sections ORDER BY position")
        .context("reading the sections table (is this an admindash4 database?)")?;
    let rows = stmt.query_map([], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
    })?;
    let mut map = serde_json::Map::new();
    for row in rows {
        let (name, json) = row?;
        let section: Value = serde_json::from_str(&json)
            .with_context(|| format!("section {name:?} in {} is not valid JSON", path.display()))?;
        map.insert(name, section);
    }
    if map.is_empty() {
        bail!("{} has an empty sections table — not a usable admindash4 database", path.display());
    }
    Ok(format!("{}\n", serde_json::to_string_pretty(&Value::Object(map))?))
}

fn sqlite_meta(path: &Path, key: &str) -> Option<String> {
    let conn = sqlite_open(path).ok()?;
    conn.query_row("SELECT value FROM meta WHERE key = ?1", [key], |r| r.get(0)).ok()
}

// ---------------------------------------------------------------------------
// Section views: the old JsonStore<T> API, over the single file.
// ---------------------------------------------------------------------------

/// A view onto one section of the single file. From a handler's
/// point of view this IS the old `JsonStore<T>`: `get()` the section,
/// `update(|section| …)` to change it. Underneath, `update` clones
/// the whole dataset, mutates the section inside it, and persists
/// the whole file atomically — so two section updates in a row are
/// two whole-file writes, exactly like the old two-file writes.
pub struct JsonStore<T> {
    store: Arc<JsonFileStore>,
    name: &'static str,
    get_section: fn(&AdmindashData) -> &T,
    get_section_mut: fn(&mut AdmindashData) -> &mut T,
    normalize: fn(&mut T) -> bool,
}

impl<T: Serialize + DeserializeOwned + Clone> JsonStore<T> {
    pub fn section(
        store: Arc<JsonFileStore>,
        name: &'static str,
        get_section: fn(&AdmindashData) -> &T,
        get_section_mut: fn(&mut AdmindashData) -> &mut T,
        normalize: fn(&mut T) -> bool,
    ) -> Self {
        JsonStore { store, name, get_section, get_section_mut, normalize }
    }

    pub fn name(&self) -> &'static str {
        self.name
    }

    pub fn get(&self) -> Arc<T> {
        Arc::new((self.get_section)(&self.store.get()).clone())
    }

    pub fn last_error(&self) -> Option<String> {
        self.store.last_error()
    }

    pub fn update<R>(&self, f: impl FnOnce(&mut T) -> Result<R>) -> Result<R> {
        let get_mut = self.get_section_mut;
        let normalize = self.normalize;
        self.store.update(|data| {
            let sec = get_mut(data);
            let out = f(sec)?;
            normalize(sec);
            Ok(out)
        })
    }

    /// The cheap write path (v0.0.28, store.rs `update_cheap`):
    /// no history snapshot, no system snapshot. For widget
    /// history appends only.
    pub fn update_cheap<R>(&self, f: impl FnOnce(&mut T) -> Result<R>) -> Result<R> {
        let get_mut = self.get_section_mut;
        let normalize = self.normalize;
        self.store.update_cheap(|data| {
            let sec = get_mut(data);
            let out = f(sec)?;
            normalize(sec);
            Ok(out)
        })
    }

    /// Whole-file snapshots, newest first (see the module docs:
    /// there is only one file to snapshot any more).
    pub fn history(&self) -> Vec<String> {
        self.store.history()
    }

    /// Restores the WHOLE dataset from a snapshot (not just this
    /// section) — see the module docs.
    pub fn restore(&self, snap: &str) -> Result<()> {
        self.store.restore(snap)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn tmpdir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("ad4-store-test-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    // The test seed is at the CURRENT schema version (22 in
    // v0.0.34 — bumped with the v14->v15, v15->v16, v16->v17,
    // v17->v18, v18->v19, v19->v20, v20->v21 and v21->v22 steps, like every version before it): opening it must not trigger an
    // on-load migration,
    // or the migration would write the file + a history snapshot
    // before the no-op assertions below run. Migration-on-open
    // itself is covered by the schema.rs tests.
    // v0.0.37: the fixture sits at the CURRENT schema (23) — at
    // v22 the open would migrate (a real write + snapshot) and
    // the no-op assertions below could never hold.
    // v0.0.39: bumped to 25 with the v24->v25 step (same rule as
    // every bump before it — see the comment above).
    // v0.0.42: bumped to 26 with the v25->v26 step (trash section).
    // v0.0.45: bumped to 27 with the v26->v27 step (visibility split).
    // v0.0.47: bumped to 28 with the v27->v28 step (RemoteShell timeout).
    // v0.0.49: bumped to 29 with the v28->v29 step (folder kind integrity).
    // v0.0.52: schema v30 (the open_in_iframe step) — this
    // fixture is a CURRENT-version file on purpose, so opening
    // it migrates nothing and snapshots nothing (the no-op
    // assertions below depend on that).
    // v0.0.55: bumped to 31 with the v30->v31 step (new-flag
    // triple + expand_by_default).
    // v0.0.56: bumped to 32 with the v31->v32 step (per-tree
    // sidebar icon).
    // v0.0.63: bumped to 33 with the v32->v33 step (per-tree
    // show-in-navbar / show-in-buttonboard switches).
    // v0.0.67: bumped to 34 (Sync row/autosort); v0.0.68:
    // bumped to 35 (Cleaner-before-Sync order renumber);
    // v0.0.73: bumped to 36 (role ACL groups + access section);
    // v0.0.74: bumped to 37 (tightened role defaults);
    // v0.0.76: bumped to 38 (board post expanded flag).
    const SEED: &str = r#"{"schema_version":38,"site":{"site_title":"admindash4"},"apps":[],"trash":[]}"#;

    /// v0.0.45: a v26 data file (pre-split visibility: one
    /// `homepage` flag) opened by the current build migrates to
    /// v27 — the old value lands in BOTH homepage audience slots
    /// and the navbar flags carry over. This is the same code
    /// path a restored v26 BACKUP takes (restore swaps the file,
    /// then the store reopens + migrates it), so a v26 backup
    /// restores cleanly under the 2x2 model.
    #[test]
    fn v26_file_opens_migrated_to_v27_visibility() {
        let d = tmpdir("v26open");
        let v26_seed = r#"{"schema_version":26,"site":{"site_title":"admindash4"},"apps":[{"id":"board","name":"Message Board","route":"/board","visibility":{"homepage":true,"navbar_anon":false,"navbar_logged_in":true},"order":4},{"id":"kanban","name":"Kanban","route":"/kanban","visibility":{"homepage":false,"navbar_anon":true,"navbar_logged_in":true},"order":6}],"trash":[]}"#;
        let store = JsonFileStore::open(&d, v26_seed).unwrap();
        let data = store.get();
        let board = data.apps.iter().find(|a| a.id == "board").unwrap();
        assert!(board.visibility.homepage_anon && board.visibility.homepage_user, "homepage=true splits to both audiences");
        assert!(!board.visibility.navbar_anon && board.visibility.navbar_logged_in, "navbar flags carry over");
        let kanban = data.apps.iter().find(|a| a.id == "kanban").unwrap();
        assert!(!kanban.visibility.homepage_anon && !kanban.visibility.homepage_user, "homepage=false splits to both audiences off");
        let text = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        // v0.0.47: the chain continues to v28 (the RemoteShell
        // timeout step is a no-op for this fixture — it has no
        // remoteshell section); the visibility assertions above
        // are the v27 step's own proof. v0.0.52: the chain now
        // ends at v30 (the open_in_iframe step, also a no-op
        // here — this fixture has no nodes).
        // v0.0.55: the chain now ends at v31 (the v30->v31 step,
        // also a no-op here — no posts, widgets or registry).
        // v0.0.56: the chain now ends at v32 (the v31->v32 step,
        // also a no-op here).
        // v0.0.63: the chain now ends at v33 (the v32->v33 step,
        // also a no-op here — no registry, no lists).
        assert!(text.contains("\"schema_version\": 38") || text.contains("\"schema_version\":38"), "the file on disk is v38 after the open");
        assert!(!text.contains("\"homepage\":"), "the old single homepage key is gone");
    }

    #[test]
    fn single_file_round_trip_and_backup() {
        let d = tmpdir("roundtrip");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        // Exactly one data file, and it is the single file.
        assert!(d.join(DATA_FILE).exists());
        assert_eq!(store.get().site.site_title, "admindash4");
        // A no-op update writes nothing (no backup, no history).
        store.update(|_| Ok(())).unwrap();
        assert!(!d.join("backups").exists());
        assert!(!d.join("history").join("admindash4").exists());
        // A real change writes the ONE file and snapshots the system once.
        store.update(|data| { data.site.site_title = "renamed".into(); Ok(()) }).unwrap();
        assert_eq!(store.get().site.site_title, "renamed");
        let text = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        assert!(text.contains("\"renamed\""), "the single file must hold the change");
        assert!(text.contains("\"tree\""), "the single file must hold every section");
        assert_eq!(fs::read_dir(d.join("backups")).unwrap().count(), 1);
        // Repeating the same value is a no-op again — still 1 backup.
        store.update(|data| { data.site.site_title = "renamed".into(); Ok(()) }).unwrap();
        assert_eq!(fs::read_dir(d.join("backups")).unwrap().count(), 1);
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.42: the retired standalone trash files are imported
    /// at open — entries merged by token (nothing lost, tokens
    /// preserved), files renamed to `.migrated`, and the single
    /// file gains the entries under its `trash` key.
    #[test]
    fn legacy_trash_files_import_at_open() {
        let d = tmpdir("trashimport");
        let entry = |tok: &str| {
            format!(
                r#"{{"token":"{tok}","kind":"node","label":"L {tok}","payload":{{"id":"n1"}},"context":{{}},"created_unix":1700000000,"files":[]}}"#
            )
        };
        fs::write(d.join("trash.json"), format!(r#"{{"entries":[{},{}]}}"#, entry("tokA"), entry("tokB"))).unwrap();
        fs::write(d.join("trashcan.json"), format!(r#"{{"entries":[{}]}}"#, entry("tokC"))).unwrap();
        let store = JsonFileStore::open(&d, SEED).unwrap();
        let snap = store.get();
        let tokens: Vec<&str> = snap.trash.iter().map(|e| e.token.as_str()).collect();
        assert_eq!(tokens, ["tokC", "tokA", "tokB"], "both legacy files merged, tokens preserved");
        assert!(!d.join("trash.json").exists(), "the live legacy file is retired");
        assert!(d.join("trash.json.migrated").exists(), "…renamed, not deleted");
        assert!(d.join("trashcan.json.migrated").exists());
        let text = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        assert!(text.contains("\"trash\""), "the single file carries the trash section");
        assert!(text.contains("tokA"), "entries persisted in the single file");
        // A second open finds nothing to import and changes nothing.
        let store2 = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(store2.get().trash.len(), 3);
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.42: trash contents ride the single file through a
    /// backup -> restore round-trip byte-for-byte, AND a
    /// pre-v0.0.42 (v25) backup folder — whose payload is an old
    /// admindash4.json PLUS a standalone trash.json — restores
    /// with its trash entries imported into the section.
    #[test]
    fn trash_round_trips_through_backup_restore() {
        let d = tmpdir("trashrt");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        let entry = crate::model::TrashEntry {
            token: "tokRT".into(),
            kind: "kanban-card".into(),
            label: "Card X".into(),
            payload: serde_json::json!({"id": "c1", "title": "Card X"}),
            context: serde_json::json!({"index": 2}),
            created_unix: 1_700_000_000,
            files: vec![],
        };
        store.update_cheap(|data| {
            data.trash = vec![entry.clone()];
            Ok(())
        }).unwrap();
        let dest = store.snapshot_system_recorded().unwrap();
        let name = dest.file_name().unwrap().to_string_lossy().into_owned();
        // The snapshot folder lists ONLY admindash4.json now.
        let listed: Vec<String> = fs::read_dir(&dest).unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert!(listed.contains(&"admindash4.json".to_string()), "snapshot holds the single file: {listed:?}");
        assert!(!listed.contains(&"trash.json".to_string()), "no separate trash file in a v0.0.42 backup");
        // Trash emptied after the backup; restore brings it back.
        store.update_cheap(|data| {
            data.trash = vec![];
            Ok(())
        }).unwrap();
        assert!(store.get().trash.is_empty());
        store.restore_backup_folder(&name).unwrap();
        assert_eq!(store.get().trash.len(), 1, "trash restored with the file");
        assert_eq!(store.get().trash[0].token, "tokRT");
        assert_eq!(store.get().trash[0].payload, entry.payload, "payload identical after the round-trip");

        // A hand-built v25 backup: old file + standalone trash.json.
        let old_dir = d.join("backups").join("20260101-000000-000");
        fs::create_dir_all(&old_dir).unwrap();
        let old_main = r#"{"schema_version":25,"site":{"site_title":"old"},"apps":[]}"#;
        let old_trash = r#"{"entries":[{"token":"tokOld","kind":"node","label":"Old","payload":{"id":"n9"},"context":{},"created_unix":1700000000,"files":[]}]}"#;
        fs::write(old_dir.join("admindash4.json"), old_main).unwrap();
        fs::write(old_dir.join("trash.json"), old_trash).unwrap();
        let manifest = serde_json::json!({
            "app_version": "0.0.41",
            "timestamp": "2026-01-01T00:00:00Z",
            "files": [
                {"name": "admindash4.json", "size": old_main.len(), "mtime_secs": 0, "mtime_nanos": 0},
                {"name": "trash.json", "size": old_trash.len(), "mtime_secs": 0, "mtime_nanos": 0}
            ],
            "minidiff": []
        });
        fs::write(old_dir.join("manifest.json"), serde_json::to_string(&manifest).unwrap()).unwrap();
        store.restore_backup_folder("20260101-000000-000").unwrap();
        let snap = store.get();
        let toks: Vec<&str> = snap.trash.iter().map(|e| e.token.as_str()).collect();
        assert!(toks.contains(&"tokOld"), "the v25 backup's standalone trash was imported on restore: {toks:?}");
        assert!(!d.join("trash.json").exists(), "the restored legacy file is retired, not left as a second dataset");
        assert!(d.join("trash.json.migrated").exists());
        let text = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        // v0.0.45: the current version was 27 (the v26 -> v27
        // visibility split); v0.0.47: it is 28 (the v27 -> v28
        // RemoteShell timeout step) — the assertion tracks the
        // current version, as it did when it pinned 26.
        // v0.0.52: current is 30 (the open_in_iframe step).
        // v0.0.55: current is 31 (the v30->v31 step).
        // v0.0.56: current is 32 (the v31->v32 step).
        // v0.0.63: current is 33 (the v32->v33 step).
        assert!(text.contains("\"schema_version\": 38") || text.contains("\"schema_version\":38"), "restored file migrated to v38");
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn section_view_reads_and_writes_the_single_file() {
        let d = tmpdir("section");
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        let tree: JsonStore<TreeFile> = JsonStore::section(
            store.clone(),
            "tree",
            |data| &data.tree,
            |data| &mut data.tree,
            normalize_tree,
        );
        let site: JsonStore<SiteConfig> = JsonStore::section(
            store.clone(),
            "config",
            |data| &data.site,
            |data| &mut data.site,
            |_| false,
        );
        assert_eq!(tree.get().nodes.len(), 0);
        tree.update(|t| { t.nodes.push(crate::model::Node::new("Only node")); Ok(()) }).unwrap();
        assert_eq!(tree.get().nodes.len(), 1);
        // The site section is untouched, and the file holds both.
        assert_eq!(site.get().site_title, "admindash4");
        let v: Value = serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        assert_eq!(v["tree"]["nodes"][0]["title"], json!("Only node"));
        assert_eq!(v["site"]["site_title"], json!("admindash4"));
        let _ = fs::remove_dir_all(&d);
    }

    /// The admindash3 import, checked against the generated seed:
    /// the Administrative tree holds the import as TREE NODES
    /// (v0.0.14 — 7 group nodes / 16 entry nodes / 1 divider, so
    /// 23 nodes; before v0.0.14 this was the ButtonBoard section),
    /// 23 tree nodes (the eudashboard2 tree ONLY — v0.0.3 moved
    /// the two admindash3 navbar nodes out of the tree into Admin
    /// Bookmarks; the 14 top01 sample nodes were already removed
    /// in v0.0.2), 2 Admin Bookmarks (`Admindash3` -> `/`,
    /// `cp/` -> `http://cp/`), the 5 tags, autosort.
    #[test]
    fn import_counts_from_seed() {
        let data: AdmindashData =
            serde_json::from_str(include_str!("../seed/admindash4.json")).unwrap();
        assert_eq!(data.admin_tree.nodes.len(), 7, "Administrative tree groups");
        assert_eq!(data.admin_tree_node_count(), 23, "Administrative tree nodes (7 groups + 16 entries)");
        assert_eq!(
            data.admin_tree.nodes.iter().flat_map(|g| &g.children).filter(|e| e.kind == crate::model::NodeKind::Divider).count(),
            1,
            "Administrative tree dividers"
        );
        assert_eq!(data.tree_node_count(), 23, "tree nodes (eudashboard2 tree only)");
        assert_eq!(data.admin_bookmarks.bookmarks.len(), 0, "Admin Bookmarks (v0.0.34: My Bookmarks ships empty)");
        let ab = &data.admin_bookmarks.bookmarks;
        assert!(ab.iter().all(|b| b.username == "admin"), "seeded Admin Bookmarks belong to admin");
        for tag in ["#dioxus", "#docs", "#rust", "#tests", "#ubuntu"] {
            assert!(data.tags.iter().any(|t| t == tag), "tags must contain {tag}");
        }
        assert_eq!(data.tags.len(), 6, "tags"); // v0.0.27 §16: #example joined the seed tags list
        assert!(data.site.autosort, "site.autosort must come from system_preferences.json");
        assert_eq!(data.site.site_title, "admindash4");
        assert!(!data.tree.nodes.iter().any(|n| n.title == "cp/" || n.title == "Admindash3"), "v0.0.3: Admindash3/cp/ live in Admin Bookmarks now, not the tree");
        assert!(!data.tree.nodes.iter().any(|n| n.title == "top01" || n.title == "top01 (copy)"), "v0.0.2: top01 sample subtrees must be gone");
        assert!(data.apps.len() >= 6, "apps registry");
        assert!(data.apps.iter().any(|a| a.id == "buttonboard"), "v0.0.20: Button Board app is back as a tree visualiser");
        assert!(!data.users.users.iter().any(|u| u.username == "alice"), "v0.0.3: alice is gone from the seed users");
        assert!(data.users.users.iter().any(|u| u.username == "sas" && u.password == "operator" && u.role == crate::auth::Role::Editor), "sas/operator is the seed operator (bob v0.0.3, sas v0.0.16, power user v0.0.74)");
    }

    #[test]
    fn apps_toggle_persists_in_the_single_file() {
        let d = tmpdir("apps");
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        assert!(crate::model::AppEntry::is_reachable("copypasta", &store.get().apps));
        store.update(|data| {
            for a in &mut data.apps {
                if a.id == "copypasta" {
                    a.visibility = crate::model::AppVisibility { homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: false };
                }
            }
            Ok(())
        }).unwrap();
        assert!(!crate::model::AppEntry::is_reachable("copypasta", &store.get().apps));
        let v: Value = serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        let cp = v["apps"].as_array().unwrap().iter().find(|a| a["id"] == "copypasta").unwrap();
        assert_eq!(cp["visibility"], json!({"homepage_anon": false, "homepage_user": false, "navbar_anon": false, "navbar_logged_in": false}), "v0.0.45: the persisted shape is the 2x2 (four booleans, no `homepage` key)");
        assert!(cp.get("enabled").is_none(), "the old enabled flag must not be written back");
        // Re-enable, and a fresh open of the same file sees it.
        store.update(|data| {
            for a in &mut data.apps {
                if a.id == "copypasta" {
                    a.visibility = crate::model::AppEntry::default_visibility("copypasta");
                }
            }
            Ok(())
        }).unwrap();
        let reopened = JsonFileStore::open(&d, SEED).unwrap();
        assert!(crate::model::AppEntry::is_reachable("copypasta", &reopened.get().apps));
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.6: 30+ admins editing at once — concurrent updates must
    /// all land and the file must stay valid JSON. Each thread
    /// appends its own 10 tags; a lost update would show up as a
    /// missing tag, and a torn write as an unparsable file. (This
    /// is what the `write_lock` in `update` is for: the clone
    /// happens under the lock, from the latest state, so no two
    /// writers can ever base their write on the same stale copy.)
    #[test]
    fn concurrent_updates_lose_nothing() {
        let d = tmpdir("concurrent");
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        const THREADS: usize = 24;
        const PER_THREAD: usize = 10;
        std::thread::scope(|s| {
            for t in 0..THREADS {
                let st = store.clone();
                s.spawn(move || {
                    for i in 0..PER_THREAD {
                        st.update(|data| {
                            data.tags.push(format!("t{t}-{i}"));
                            Ok(())
                        })
                        .unwrap();
                    }
                });
            }
        });
        let data = store.get();
        let tags = &data.tags;
        assert_eq!(tags.len(), THREADS * PER_THREAD, "every concurrent update must land");
        for t in 0..THREADS {
            for i in 0..PER_THREAD {
                assert!(tags.iter().any(|x| x == &format!("t{t}-{i}")), "tag t{t}-{i} lost");
            }
        }
        // The file on disk parses and holds all of them too.
        let v: Value =
            serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        assert_eq!(v["tags"].as_array().unwrap().len(), THREADS * PER_THREAD);
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.6: restoring a backup folder through the store wrapper
    /// brings the file AND the in-memory state back to the
    /// snapshotted bytes — a mutation made after the backup is gone
    /// from both, and the server state matches the file on disk.
    #[test]
    fn store_restore_backup_folder_is_byte_identical() {
        let d = tmpdir("restore");
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        store.update(|data| { data.site.site_title = "before".into(); Ok(()) }).unwrap();
        let backup_dir = crate::backup::snapshot_system(&d).unwrap();
        let name = backup_dir.file_name().unwrap().to_string_lossy().into_owned();
        let before = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        store.update(|data| { data.site.site_title = "after".into(); Ok(()) }).unwrap();
        assert_ne!(fs::read_to_string(d.join(DATA_FILE)).unwrap(), before);
        let restored = store.restore_backup_folder(&name).unwrap();
        assert_eq!(restored, vec![DATA_FILE.to_string()]);
        // v0.0.41 adjustment (not a weakening): the comparison
        // now normalises `backup_meta` out of both sides. Since
        // v0.0.41 a restore records its own safety snapshot in
        // backup_meta (the store's pointer to the newest
        // backup) — bookkeeping ABOUT backups, written after
        // the payload lands, exactly like a mutation's own
        // backup record. Everything else — every user-data
        // section — must still come back byte-identical.
        let strip_meta = |s: &str| -> String {
            let mut v: serde_json::Value = serde_json::from_str(s).unwrap();
            v.as_object_mut().unwrap().remove("backup_meta");
            serde_json::to_string_pretty(&v).unwrap()
        };
        assert_eq!(strip_meta(&fs::read_to_string(d.join(DATA_FILE)).unwrap()), strip_meta(&before), "every section except backup_meta bookkeeping must be byte-identical to the pre-mutation state");
        assert_eq!(store.get().site.site_title, "before", "in-memory state must follow the restore");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.47: the RemoteShell run timeout rides the single
    /// file through backup -> restore like every other field (a
    /// stored 600 comes back), and a v27 backup — no
    /// `timeout_sec` key anywhere — opened by v28 code gains
    /// the default 15 through the reopen's migration (the same
    /// path a restored v27 backup takes).
    #[test]
    fn remoteshell_timeout_survives_backup_restore_and_v27_gains_default() {
        let d = tmpdir("rstimeout");
        let seed28 = r#"{"schema_version":28,"site":{"site_title":"admindash4"},"apps":[],"trash":[],"remoteshell":{"timeout_sec":600}}"#;
        let store = Arc::new(JsonFileStore::open(&d, seed28).unwrap());
        assert_eq!(store.get().remoteshell.timeout_sec, 600);
        let backup_dir = crate::backup::snapshot_system(&d).unwrap();
        let name = backup_dir.file_name().unwrap().to_string_lossy().into_owned();
        store.update(|data| { data.remoteshell.timeout_sec = 5; Ok(()) }).unwrap();
        assert_eq!(store.get().remoteshell.timeout_sec, 5);
        store.restore_backup_folder(&name).unwrap();
        assert_eq!(store.get().remoteshell.timeout_sec, 600, "the stored 600 comes back with the restore");
        let _ = fs::remove_dir_all(&d);

        let d2 = tmpdir("rstimeout27");
        let v27 = r#"{"schema_version":27,"site":{"site_title":"admindash4"},"apps":[],"trash":[],"remoteshell":{"hosts":[]}}"#;
        let store2 = JsonFileStore::open(&d2, v27).unwrap();
        assert_eq!(store2.get().remoteshell.timeout_sec, 15, "a v27 file gains the default 15");
        let text = fs::read_to_string(d2.join(DATA_FILE)).unwrap();
        assert!(text.contains("\"timeout_sec\": 15") || text.contains("\"timeout_sec\":15"), "the migrated file on disk carries the default");
        let _ = fs::remove_dir_all(&d2);
    }

    /// v0.0.49 (item 2c/2d): a RemoteShell saved command's new
    /// fields — `saved_at`, the captured `target` / `username` /
    /// `password`, and its tags — ride the single data file
    /// through a system backup -> restore unchanged (the ZIP
    /// restore path deserialises the same file the same way, so
    /// the fields ride it too), and a pre-v0.0.49 record with NO
    /// `saved_at` key loads with None (serde default — no schema
    /// step, no migrator action).
    #[test]
    fn remoteshell_saved_command_fields_survive_backup_restore() {
        let d = tmpdir("rssavedat");
        let seed = r#"{"schema_version":28,"site":{"site_title":"admindash4"},"apps":[],"trash":[],"remoteshell":{"saved_commands":[
            {"id":"new1","label":"New save","method":"ssh-password","command":"uptime","is_script":false,"tags":["example"],"target_host":"","target_group":"","created_at":"2026-12-06T00:00:00Z","updated_at":"2026-12-06T00:00:00Z","saved_at":"2026-12-06T01:02:03Z","target":"box1.lan:2222","username":"operator","password":"s3cret"},
            {"id":"legacy1","label":"Legacy save","method":"bash","command":"hostname","is_script":false,"tags":[],"target_host":"","target_group":"","created_at":"2026-01-01T00:00:00Z","updated_at":"2026-01-01T00:00:00Z"}
        ]}}"#;
        let store = Arc::new(JsonFileStore::open(&d, seed).unwrap());
        {
            let cmds = &store.get().remoteshell.saved_commands;
            assert_eq!(cmds.len(), 2);
            assert_eq!(cmds[0].saved_at.as_deref(), Some("2026-12-06T01:02:03Z"), "saved_at loads");
            assert_eq!(cmds[0].target, "box1.lan:2222");
            assert_eq!(cmds[0].username, "operator");
            assert_eq!(cmds[0].password, "s3cret");
            assert_eq!(cmds[1].saved_at, None, "a legacy record without saved_at loads as None");
        }
        let backup_dir = crate::backup::snapshot_system(&d).unwrap();
        let name = backup_dir.file_name().unwrap().to_string_lossy().into_owned();
        store.update(|data| {
            data.remoteshell.saved_commands.clear();
            Ok(())
        }).unwrap();
        assert!(store.get().remoteshell.saved_commands.is_empty());
        store.restore_backup_folder(&name).unwrap();
        let cmds = &store.get().remoteshell.saved_commands;
        assert_eq!(cmds.len(), 2, "both records come back with the restore");
        assert_eq!(cmds[0].saved_at.as_deref(), Some("2026-12-06T01:02:03Z"), "saved_at survives backup -> restore");
        assert_eq!(cmds[0].password, "s3cret", "the captured password survives backup -> restore");
        assert_eq!(cmds[0].tags, vec!["example".to_string()], "tags survive backup -> restore");
        assert_eq!(cmds[1].saved_at, None, "the legacy record still has no stamp after the round trip");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.41 (Figa's restore bug): a mutation's system backup
    /// holds the state from BEFORE the change, its manifest is
    /// stamped semantics="before" + the change's description,
    /// and restoring that backup through the store wrapper
    /// reverts the change in the file AND in memory — and the
    /// restore itself leaves a described backup entry, whose
    /// own restore undoes the restore. Before the fix the
    /// backup was taken after the write, so restoring the row
    /// that described a rename restored the renamed state.
    #[test]
    fn mutation_backup_is_pre_change_and_restore_undoes_the_change() {
        let d = tmpdir("v41restore");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "original".into(); Ok(()) }).unwrap();
        store.update(|data| { data.site.site_title = "renamed".into(); Ok(()) }).unwrap();
        assert_eq!(store.get().site.site_title, "renamed");
        // The newest backup describes the rename but holds the
        // PRE-rename state.
        let backups = crate::backup::list_backups(&d);
        let newest = &backups[0];
        assert_eq!(newest.semantics, "before", "mutation backups are pre-change since v0.0.41");
        assert!(newest.description.en().contains("renamed"), "description names the change: {}", newest.description);
        let payload = fs::read_to_string(d.join("backups").join(&newest.name).join(DATA_FILE)).unwrap();
        assert!(payload.contains("\"original\""), "the backup payload is the pre-change state");
        assert!(!payload.contains("\"renamed\""), "the renamed value must NOT be in the pre-change backup");
        // Restoring it reverts the change, in memory and on disk.
        store.restore_backup_folder(&newest.name).unwrap();
        assert_eq!(store.get().site.site_title, "original");
        assert!(fs::read_to_string(d.join(DATA_FILE)).unwrap().contains("\"original\""));
        // The restore left its own described entry, and a
        // subsequent unrelated update does not resurrect the
        // renamed value (no stale in-memory copy overwrote it).
        let after = crate::backup::list_backups(&d);
        assert!(after[0].description.en().contains("Restored the state saved in"), "the newest entry describes the restore itself: {}", after[0].description);
        assert_eq!(after[0].semantics, "before");
        store.update(|data| { data.tags.push("unrelated".into()); Ok(()) }).unwrap();
        assert_eq!(store.get().site.site_title, "original", "a later update must not resurrect the pre-restore value");
        // Restoring the restore's own entry undoes the restore.
        store.restore_backup_folder(&after[0].name.clone()).unwrap();
        assert_eq!(store.get().site.site_title, "renamed");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.41: a backup folder written by an OLD version (its
    /// manifest has no `semantics`/`description` fields at all)
    /// still lists and restores — the fields are additive with
    /// serde defaults, and old backups keep working untouched.
    #[test]
    fn legacy_backup_without_semantics_field_still_restores() {
        let d = tmpdir("v41legacy");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "legacy-state".into(); Ok(()) }).unwrap();
        // Hand-build a v0.0.40-style folder backup of the current
        // file: manifest with only the old fields.
        let dir = d.join("backups").join("20260101-000000-000");
        fs::create_dir_all(&dir).unwrap();
        let bytes = fs::read(d.join(DATA_FILE)).unwrap();
        fs::write(dir.join(DATA_FILE), &bytes).unwrap();
        let manifest = serde_json::json!({
            "app_version": "0.0.40",
            "timestamp": "2026-01-01T00:00:00Z",
            "files": [{ "name": DATA_FILE, "size": bytes.len(), "mtime_secs": 0, "mtime_nanos": 0 }],
            "minidiff": []
        });
        fs::write(dir.join("manifest.json"), serde_json::to_string_pretty(&manifest).unwrap()).unwrap();
        let entries = crate::backup::list_backups(&d);
        let legacy = entries.iter().find(|e| e.name == "20260101-000000-000").expect("legacy backup is listed");
        assert_eq!(legacy.semantics, "", "a pre-v0.0.41 manifest has no semantics field");
        store.update(|data| { data.site.site_title = "changed".into(); Ok(()) }).unwrap();
        store.restore_backup_folder("20260101-000000-000").unwrap();
        assert_eq!(store.get().site.site_title, "legacy-state");
        let _ = fs::remove_dir_all(&d);
    }

    fn history_entry(ts: &str, id: &str) -> WidgetHistoryEntry {
        WidgetHistoryEntry {
            timestamp: ts.into(), widget_id: id.into(), widget_title: format!("Widget {id}"),
            username: Some("admin".into()), event: "console".into(), command: String::new(),
            level: "log".into(), message: format!("line {ts}"),
        }
    }

    /// v0.0.28: open-time import — an old `widget-history.json`
    /// with N entries lands in the new section (newest first,
    /// capped at 500) and the old file is left in place, byte for
    /// byte. A malformed old file is kept + warned, never deleted
    /// and never imported. A non-empty section skips the import.
    #[test]
    fn legacy_widget_history_imports_once_and_keeps_old_file() {
        let d = tmpdir("import");
        let entries: Vec<WidgetHistoryEntry> =
            (0..3).map(|i| history_entry(&format!("2026-11-28T00:00:0{i}Z"), "w1")).collect();
        let old_text = serde_json::to_string_pretty(&entries).unwrap();
        fs::write(d.join("widget-history.json"), &old_text).unwrap();
        let store = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(store.get().widget_history.len(), 3, "the 3 old entries are imported");
        assert_eq!(store.get().widget_history[0].timestamp, "2026-11-28T00:00:00Z", "newest-first order is kept");
        assert_eq!(store.get().widget_history[2].timestamp, "2026-11-28T00:00:02Z");
        assert_eq!(fs::read_to_string(d.join("widget-history.json")).unwrap(), old_text, "the old file is untouched");
        // The imported history is in the single file, and a fresh
        // open does NOT re-import (the section is non-empty now).
        let v: Value = serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        assert_eq!(v["widget_history"].as_array().unwrap().len(), 3);
        let reopened = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(reopened.get().widget_history.len(), 3, "no duplicate import on reopen");
        let _ = fs::remove_dir_all(&d);

        // Malformed old file: kept, warned, nothing imported.
        let d = tmpdir("import-bad");
        fs::write(d.join("widget-history.json"), "{not json").unwrap();
        let store = JsonFileStore::open(&d, SEED).unwrap();
        assert!(store.get().widget_history.is_empty(), "malformed history imports nothing");
        assert_eq!(fs::read_to_string(d.join("widget-history.json")).unwrap(), "{not json", "malformed file is kept");
        let _ = fs::remove_dir_all(&d);

        // Section non-empty: the import is skipped even though
        // the old file has different entries.
        let d = tmpdir("import-skip");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.widget_history = vec![history_entry("2026-11-28T00:00:09Z", "w9")]; Ok(()) }).unwrap();
        fs::write(d.join("widget-history.json"), serde_json::to_string(&vec![history_entry("2026-11-28T00:00:01Z", "w1")]).unwrap()).unwrap();
        assert!(!store.import_legacy_widget_history(), "import must be skipped when the section is non-empty");
        assert_eq!(store.get().widget_history.len(), 1);
        assert_eq!(store.get().widget_history[0].widget_id, "w9", "the existing entry wins");
        let _ = fs::remove_dir_all(&d);

        // Over 500 old entries: truncated to the newest 500.
        let d = tmpdir("import-cap");
        let many: Vec<WidgetHistoryEntry> =
            (0..502).map(|i| history_entry(&format!("t{i:04}"), "w1")).collect();
        fs::write(d.join("widget-history.json"), serde_json::to_string(&many).unwrap()).unwrap();
        let store = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(store.get().widget_history.len(), 500, "capped at 500");
        assert_eq!(store.get().widget_history[0].timestamp, "t0000");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.28: the CHEAP append path — a history append writes
    /// the file but creates NO new `data/backups/<stamp>/`
    /// folder, while a normal update DOES. (This is the whole
    /// point of the cheap path: a noisy widget must not create a
    /// full-system backup per console line.)
    #[test]
    fn cheap_history_append_creates_no_backup_but_normal_update_does() {
        let d = tmpdir("cheap");
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        assert!(!d.join("backups").exists(), "opening creates no backup");
        store.update_cheap(|data| {
            data.widget_history.insert(0, history_entry("2026-11-28T00:00:00Z", "w1"));
            Ok(())
        }).unwrap();
        assert_eq!(store.get().widget_history.len(), 1, "the append landed in the file");
        assert!(fs::read_to_string(d.join(DATA_FILE)).unwrap().contains("line 2026-11-28T00:00:00Z"));
        assert!(!d.join("backups").exists(), "a cheap append must not snapshot the system");
        assert!(!d.join("history").join("admindash4").exists(), "a cheap append must not snapshot history either");
        // Ten more cheap appends: still no backup folder.
        for i in 1..11 {
            store.update_cheap(|data| {
                data.widget_history.insert(0, history_entry(&format!("2026-11-28T00:00:{i:02}Z"), "w1"));
                Ok(())
            }).unwrap();
        }
        assert_eq!(store.get().widget_history.len(), 11);
        assert!(!d.join("backups").exists(), "eleven cheap appends, still no backup");
        // One normal update: exactly one backup folder appears.
        store.update(|data| { data.site.site_title = "renamed".into(); Ok(()) }).unwrap();
        assert_eq!(fs::read_dir(d.join("backups")).unwrap().count(), 1, "a normal update snapshots once");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.39: a mutation records its plain-language
    /// description BOTH on the per-file history snapshot (the
    /// sidecar) and in the system backup's manifest — and
    /// restoring that snapshot still round-trips the data
    /// exactly (descriptions are metadata, never payload).
    #[test]
    fn mutation_records_history_description_and_restore_still_works() {
        let d = tmpdir("describe");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "homelab".into(); Ok(()) }).unwrap();
        // The history snapshot taken before the write carries
        // the description of the change that followed it.
        let descs = store.history_descriptions();
        assert_eq!(descs.len(), 1, "one snapshot, one description: {descs:?}");
        let (_, desc) = descs.iter().next().unwrap();
        assert!(desc.en().contains("the site title to “homelab”"), "plain-language description: {desc}");
        // The system backup's manifest carries it too.
        let entries = crate::backup::list_backups(&d);
        assert_eq!(entries.len(), 1);
        assert!(
            entries[0].description.en().contains("the site title to “homelab”"),
            "manifest description: {}",
            entries[0].description
        );
        // Restore round-trips: the title goes back, and the
        // restore itself is described on the new snapshot.
        let snap = store.history().into_iter().next().unwrap();
        store.restore(&snap).unwrap();
        assert_eq!(store.get().site.site_title, "admindash4", "restore brought the old title back");
        let descs = store.history_descriptions();
        assert!(
            descs.values().any(|d| d.en().contains("Restored the earlier state")),
            "the restore is described too: {descs:?}"
        );
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.39: a v24 BACKUP (flat My Bookmarks) restores
    /// through the store and migrates to v25 on the way in —
    /// the restored data has Node trees, and the file on disk
    /// is stamped 25.
    #[test]
    fn v24_backup_with_flat_bookmarks_restores_and_migrates() {
        let d = tmpdir("v24backup");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        // A minimal v24 backup folder: the data file (flat
        // bookmarks, one pinned) + a manifest.
        let backup_dir = d.join("backups").join("20261201-000000-000");
        fs::create_dir_all(&backup_dir).unwrap();
        let v24 = r#"{"schema_version":24,
            "site":{"site_title":"from-backup"},
            "admin_bookmarks":{"bookmarks":[
                {"id":"bk1","username":"admin","title":"Kept","url":"https://kept.example",
                 "desc":"note","tags":["ops"],"pinned":true,"new_window":true,"updated_at":"","icon":null,"custom_icon":null,"list_id":""}
            ],"lists":[]},
            "apps":[]}"#;
        fs::write(backup_dir.join(DATA_FILE), v24).unwrap();
        fs::write(
            backup_dir.join("manifest.json"),
            format!(
                r#"{{"app_version":"0.0.38","timestamp":"2026-12-01T00:00:00Z","files":[{{"name":"admindash4.json","size":{},"mtime_secs":0,"mtime_nanos":0}}],"minidiff":[]}}"#,
                v24.len()
            ),
        )
        .unwrap();
        store.restore_backup_folder("20261201-000000-000").unwrap();
        let data = store.get();
        assert_eq!(data.site.site_title, "from-backup");
        let lists = &data.admin_bookmarks.lists;
        assert_eq!(lists.len(), 1, "one list for admin: {lists:?}");
        assert_eq!(lists[0].nodes.len(), 1, "the flat bookmark became a node");
        let n = &lists[0].nodes[0];
        assert_eq!(n.title, "Kept");
        assert_eq!(n.url.as_deref(), Some("https://kept.example"));
        assert_eq!(n.comments, "note");
        assert!(crate::bookmarks::node_pinned(n), "the pin survived the restore + migration");
        assert!(data.admin_bookmarks.bookmarks.is_empty(), "no flat bookmarks remain");
        let text = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        // v0.0.42: the guard tracks the CURRENT version (26
        // since the trash merge; it pinned 25 in v0.0.39-41) —
        // the property asserted is unchanged: a restored file is
        // migrated to current on disk.
        assert!(text.contains(&format!("\"schema_version\": {}", crate::schema::current_version(crate::schema::AD4_STEPS))), "the restored file was migrated to the current version on disk");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.28: after a (normal) snapshot, admindash4.json
    /// carries the snapshot's stamp in `backup_meta` — and the
    /// stamp matches a real folder in `data/backups/`.
    #[test]
    fn backup_meta_records_last_snapshot() {
        let d = tmpdir("meta");
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        assert!(store.get().backup_meta.last_snapshot_stamp.is_empty(), "no snapshot yet");
        store.update(|data| { data.site.site_title = "snapshotted".into(); Ok(()) }).unwrap();
        let meta = store.get().backup_meta.clone();
        assert!(!meta.last_snapshot_stamp.is_empty(), "the stamp is recorded");
        assert!(!meta.last_snapshot_at.is_empty(), "the time is recorded");
        assert_eq!(meta.last_snapshot_file_count, 1, "the snapshot holds exactly the single file");
        assert!(!meta.last_snapshot_app_version.is_empty());
        assert!(d.join("backups").join(&meta.last_snapshot_stamp).is_dir(), "the stamp names a real backup folder");
        // The recorded stamp is in the file on disk too.
        let v: Value = serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        assert_eq!(v["backup_meta"]["last_snapshot_stamp"].as_str().unwrap(), meta.last_snapshot_stamp);
        // A cheap append does NOT change the recorded stamp.
        store.update_cheap(|data| {
            data.widget_history.insert(0, history_entry("2026-11-28T00:00:00Z", "w1"));
            Ok(())
        }).unwrap();
        assert_eq!(store.get().backup_meta.last_snapshot_stamp, meta.last_snapshot_stamp, "cheap appends leave backup_meta alone");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.28 (a): a PRE-merge backup — a folder whose manifest
    /// lists admindash4.json + widget-history.json — restores:
    /// history entries are preserved (in the single file now),
    /// count ≤ 500, newest-first order intact, and NO orphan
    /// widget-history.json is left behind for `data_files` to
    /// re-include in the next snapshot. (Pre-merge backups are
    /// restored by hand here the way the old code wrote them:
    /// the folder holds both files and the manifest lists both.)
    #[test]
    fn pre_merge_backup_restores_history_into_single_file() {
        let d = tmpdir("premerge");
        // A v14 file (pre-merge schema) + a separate history file.
        let old_seed = r#"{"schema_version":14,"site":{"site_title":"admindash4"},"apps":[]}"#;
        let store = Arc::new(JsonFileStore::open(&d, old_seed).unwrap());
        // The store opened at v17 and imported the history at
        // open — but this test needs the PRE-merge shape on disk
        // first, so rebuild it by hand: write the v14 file +
        // history file, then snapshot them as a backup folder.
        let _ = store;
        let entries: Vec<WidgetHistoryEntry> =
            (0..3).map(|i| history_entry(&format!("2026-11-28T00:00:0{i}Z"), "w1")).collect();
        fs::write(d.join(DATA_FILE), old_seed).unwrap();
        fs::write(d.join("widget-history.json"), serde_json::to_string_pretty(&entries).unwrap()).unwrap();
        // Build the pre-merge backup folder BY HAND (the way the
        // OLD code wrote it — snapshot_system can no longer make
        // one, because data_files now skips the retired file):
        // both files + a manifest listing both, sizes exact.
        let backup_name = "20261128-000000-000";
        let backup_dir = d.join("backups").join(backup_name);
        fs::create_dir_all(&backup_dir).unwrap();
        fs::copy(d.join(DATA_FILE), backup_dir.join(DATA_FILE)).unwrap();
        fs::copy(d.join("widget-history.json"), backup_dir.join("widget-history.json")).unwrap();
        let meta = |name: &str| -> serde_json::Value {
            let len = fs::metadata(d.join(name)).unwrap().len();
            serde_json::json!({"name": name, "size": len, "mtime_secs": 0, "mtime_nanos": 0})
        };
        let manifest = serde_json::json!({
            "app_version": "0.0.27", "timestamp": "2026-11-28T00:00:00Z",
            "files": [meta(DATA_FILE), meta("widget-history.json")], "minidiff": []
        });
        fs::write(backup_dir.join("manifest.json"), serde_json::to_string_pretty(&manifest).unwrap()).unwrap();
        let name = backup_name.to_string();
        // Sanity: the pre-merge manifest really lists both files.
        let manifest: crate::backup::BackupManifest =
            serde_json::from_str(&fs::read_to_string(backup_dir.join("manifest.json")).unwrap()).unwrap();
        assert_eq!(manifest.files.len(), 2, "pre-merge manifest lists both files");
        assert!(manifest.files.iter().any(|f| f.name == "widget-history.json"));
        // Now open the store (it migrates v14->v17 and imports
        // the history), mutate, and restore the pre-merge backup.
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        assert_eq!(store.get().widget_history.len(), 3, "import at open");
        store.update(|data| { data.site.site_title = "after".into(); Ok(()) }).unwrap();
        assert_eq!(store.get().site.site_title, "after");
        let restored = store.restore_backup_folder(&name).unwrap();
        assert_eq!(restored.len(), 2, "both files are restored by the old manifest");
        // The restore wrote the v14 file back; reload_restored
        // migrates it to v17 — and the old history file is still
        // there on disk, so a REOPEN imports it again into the
        // (now empty-after-migration) section. The store's own
        // reload already re-imported? No: reload only migrates
        // the JSON. Reopen to complete the import, like a restart.
        let reopened = JsonFileStore::open(&d, SEED).unwrap();
        let h = &reopened.get().widget_history;
        assert_eq!(h.len(), 3, "history preserved through the restore");
        assert!(h.len() <= 500);
        assert_eq!(h[0].timestamp, "2026-11-28T00:00:00Z", "newest-first order intact");
        assert_eq!(h[2].timestamp, "2026-11-28T00:00:02Z");
        // The old file is still on disk (never deleted) — but the
        // next snapshot must not re-include it as a dataset file:
        // after the import the app stops writing it, and the
        // restore path leaves it exactly as the backup had it.
        // (Deliberately left in place: it is the pre-merge backup
        // of the history itself.)
        assert!(d.join("widget-history.json").exists(), "old file left in place, never deleted");
        // …but it is no longer part of the dataset: the next
        // snapshot's manifest lists only the single file, so the
        // orphan is not re-included forever (backup.rs data_files
        // skips the retired file).
        let snap2 = crate::backup::snapshot_system(&d).unwrap();
        let m2: crate::backup::BackupManifest =
            serde_json::from_str(&fs::read_to_string(snap2.join("manifest.json")).unwrap()).unwrap();
        assert_eq!(m2.files.len(), 1, "post-restore snapshot lists only admindash4.json");
        assert_eq!(m2.files[0].name, DATA_FILE);
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.28 (b): a POST-merge backup manifest lists ONLY
    /// admindash4.json; the zip validates and the folder restore
    /// list-match passes; (c) a data/history snapshot restore
    /// migrates v14->v17 via reload_restored; (d) the history
    /// panel's last-100 view still sees the entries after a
    /// restore (the panel reads the section, capped at 100).
    #[test]
    fn post_merge_backup_manifest_lists_only_single_file_and_restore_keeps_history() {
        let d = tmpdir("postmerge");
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        store.update_cheap(|data| {
            for i in 0..150 {
                data.widget_history.push(history_entry(&format!("2026-11-28T00:{i:02}:00Z"), "w1"));
            }
            Ok(())
        }).unwrap();
        // A normal update snapshots: the manifest must list only
        // the single file (no widget-history.json anywhere).
        store.update(|data| { data.site.site_title = "snap".into(); Ok(()) }).unwrap();
        let entries = crate::backup::list_backups(&d);
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].file_count, 1, "post-merge manifest lists only admindash4.json");
        let (zip_bytes, manifest) = crate::backup::download_zip(&d).unwrap();
        assert_eq!(manifest.files.len(), 1);
        assert_eq!(manifest.files[0].name, DATA_FILE);
        crate::backup::validate_backup_zip(&zip_bytes).unwrap();
        // (c) history-snapshot restore: write a v14 file into the
        // history dir, restore it through the store, and check it
        // comes back migrated to v17 with the history intact.
        let snap_name = "20261128_000000_000.json";
        fs::create_dir_all(d.join("history").join("admindash4")).unwrap();
        let v14_with_history = serde_json::json!({
            "schema_version": 14, "site": {"site_title": "restored-v14"},
            "widget_history": [{"timestamp": "2026-11-28T00:00:00Z", "widget_id": "w1",
                "widget_title": "Widget w1", "username": "admin", "event": "launch",
                "command": "", "level": "", "message": "Opened widget workbench"}],
            "apps": []
        });
        fs::write(d.join("history").join("admindash4").join(snap_name), serde_json::to_string(&v14_with_history).unwrap()).unwrap();
        store.restore(snap_name).unwrap();
        let data = store.get();
        assert_eq!(data.site.site_title, "restored-v14");
        assert_eq!(data.widget_history.len(), 1, "history survives the history-snapshot restore");
        assert_eq!(data.widget_history[0].event, "launch");
        let v: Value = serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        // v0.0.42: same stale-guard bump as above — 25 was the
        // current version in v0.0.39-41; the trash merge made it
        // 26. Asserting against current_version keeps the guard
        // honest without pinning a number that rots every bump.
        assert_eq!(v["schema_version"], crate::schema::current_version(crate::schema::AD4_STEPS), "restored file is migrated to the current version on disk");
        // (d) the panel view: newest 100 of the section.
        let store2 = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        store2.update_cheap(|data| {
            for i in 0..150 {
                data.widget_history.insert(0, history_entry(&format!("2026-11-28T01:{i:02}:00Z"), "w2"));
            }
            Ok(())
        }).unwrap();
        let shown: Vec<_> = store2.get().widget_history.iter().take(100).cloned().collect();
        assert_eq!(shown.len(), 100, "the panel shows the last 100");
        assert_eq!(shown[0].widget_id, "w2");
        // And the cheap append path still works after a restore.
        store2.update_cheap(|data| {
            data.widget_history.insert(0, history_entry("2026-11-28T02:00:00Z", "w3"));
            Ok(())
        }).unwrap();
        assert_eq!(store2.get().widget_history[0].widget_id, "w3");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.30 (migrator guarantee, server half): unknown fields
    /// survive the server's own write path, not just the
    /// migrator. A v11 file carrying an unknown top-level key and
    /// an unknown field inside `site` is opened (boot migration
    /// v11 -> current writes the file back) and then updated
    /// through a normal `update` — both unknowns are still in the
    /// file on disk afterwards, because `write_file` merges the
    /// struct over the last loaded raw Value instead of
    /// serialising the struct alone. The unknown field inside a
    /// tree node survives too — via `Node`'s own
    /// `#[serde(flatten)] extra`, not the merge (the merge
    /// replaces arrays wholesale; see `merge_preserving_unknowns`).
    /// And the merge base is post-migration, so a key a step
    /// deliberately deleted (`user_bookmarks`, v1->v2) does NOT
    /// come back: the second half of the test opens a v1 file
    /// with that key and asserts it stays gone.
    #[test]
    fn unknown_fields_survive_open_and_update() {
        let d = tmpdir("unknowns");
        let mut seed: Value = serde_json::from_str(include_str!("../seed/admindash4.json")).unwrap();
        assert_eq!(seed["schema_version"], 11, "the seed ships v11");
        seed["my_future_plugin"] = json!({"note": "added by a future version"});
        seed["site"]["my_custom_field"] = json!("keep-me");
        seed["tree"]["nodes"][0]["my_node_note"] = json!("keep-me-too");
        fs::write(d.join(DATA_FILE), serde_json::to_string_pretty(&seed).unwrap()).unwrap();
        let store = JsonFileStore::open(&d, include_str!("../seed/admindash4.json")).unwrap();
        let after_open: Value =
            serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        assert_eq!(
            after_open["schema_version"],
            schema::current_version(schema::AD4_STEPS),
            "boot migration ran"
        );
        assert_eq!(after_open["my_future_plugin"]["note"], "added by a future version", "unknown top-level key survives the boot migration write");
        assert_eq!(after_open["site"]["my_custom_field"], "keep-me", "unknown field inside a section survives the boot migration write");
        assert_eq!(after_open["tree"]["nodes"][0]["my_node_note"], "keep-me-too", "unknown field inside a tree node survives (Node.extra)");
        // A normal update afterwards must not drop them either.
        store.update(|data| { data.site.site_title = "renamed".into(); Ok(()) }).unwrap();
        let after_update: Value =
            serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        assert_eq!(after_update["site"]["site_title"], "renamed");
        assert_eq!(after_update["my_future_plugin"]["note"], "added by a future version");
        assert_eq!(after_update["site"]["my_custom_field"], "keep-me");
        assert_eq!(after_update["tree"]["nodes"][0]["my_node_note"], "keep-me-too");
        let _ = fs::remove_dir_all(&d);

        // A deliberately deleted key stays deleted: the merge base
        // is the post-migration Value, so the v1->v2 rename's
        // removal of `user_bookmarks` is never undone by a later
        // write.
        let d = tmpdir("unknowns-obsolete");
        let v1 = json!({
            "schema_version": 1,
            "my_future_plugin": {"note": "still here"},
            "user_bookmarks": {"bookmarks": []},
            "tree": {"nodes": []},
            "users": {"users": []}
        });
        fs::write(d.join(DATA_FILE), serde_json::to_string_pretty(&v1).unwrap()).unwrap();
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "touched".into(); Ok(()) }).unwrap();
        let v: Value = serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        assert!(v.get("user_bookmarks").is_none(), "a key the migration deleted must not come back through the merge");
        assert_eq!(v["my_future_plugin"]["note"], "still here", "…while an unknown key still survives");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.30: the merge itself, at the unit level — objects
    /// merge recursively (unknown keys kept, known keys
    /// overwritten in place, new keys appended), arrays and
    /// scalars are replaced wholesale.
    #[test]
    fn merge_preserving_unknowns_keeps_unknown_keys() {
        let base = json!({
            "schema_version": 11,
            "site": {"site_title": "old", "my_custom": "keep", "nested": {"a": 1, "mine": "keep"}},
            "future": {"x": 1},
            "tags": ["a"]
        });
        let known = json!({
            "site": {"site_title": "new", "nested": {"a": 2}, "added": true},
            "tags": ["b", "c"]
        });
        let merged = merge_preserving_unknowns(base, known);
        assert_eq!(merged["site"]["site_title"], "new", "known key overwritten");
        assert_eq!(merged["site"]["my_custom"], "keep", "unknown field inside a section kept");
        assert_eq!(merged["site"]["nested"]["a"], 2);
        assert_eq!(merged["site"]["nested"]["mine"], "keep", "unknown field inside a nested object kept");
        assert_eq!(merged["site"]["added"], true, "new known key appended");
        assert_eq!(merged["future"]["x"], 1, "unknown top-level key kept");
        assert_eq!(merged["tags"], json!(["b", "c"]), "arrays are replaced, not merged");
        // Key order: known keys stay where the base had them.
        let keys: Vec<&str> = merged.as_object().unwrap().keys().map(String::as_str).collect();
        assert_eq!(keys[0], "schema_version");
        assert_eq!(keys[1], "site");
    }
    /// v0.0.64 (item 6 audit): kanji / hanzi / emoji (incl. a ZWJ
    /// family and a skin-tone modifier), RTL text, combining
    /// marks, quotes, backslashes, tabs/newlines and an HTML
    /// payload all round-trip create -> save -> reload byte-for-
    /// byte, and the file on disk stays valid JSON.
    #[test]
    fn unicode_and_hostile_strings_round_trip() {
        let d = tmpdir("unicode");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        let title = "漢字 汉字 👨‍👩‍👧‍👦 👍🏽 مرحبا e\u{301} \"q\" \\ <script>alert(1)</script>\t\nend".to_string();
        store.update(|data| { data.site.site_title = title.clone(); Ok(()) }).unwrap();
        let text = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        let v: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(v["site"]["site_title"], title);
        let store2 = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(store2.get().site.site_title, title);
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.64 (item 6 audit): a mutation introducing a NUL is
    /// refused and writes nothing; a file that already contains
    /// one (hand-edited) does not block unrelated updates.
    #[test]
    fn nul_introduction_is_refused() {
        let d = tmpdir("nul");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        let before = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        let err = store.update(|data| { data.site.site_title = "a\0b".into(); Ok(()) });
        assert!(err.is_err(), "introducing a NUL must be refused");
        assert_eq!(fs::read_to_string(d.join(DATA_FILE)).unwrap(), before, "nothing was written");
        assert!(!d.join("backups").exists(), "nothing was snapshotted either");
        // Hand-edit a NUL in, reopen, unrelated update still works.
        let edited = before.replace("admindash4", "ad\\u0000mindash4");
        fs::write(d.join(DATA_FILE), &edited).unwrap();
        let store2 = JsonFileStore::open(&d, SEED).unwrap();
        store2.update(|data| { data.site.site_title = "clean".into(); Ok(()) }).unwrap();
        assert_eq!(store2.get().site.site_title, "clean");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.64 (item 6 audit): a truncated/corrupt data file at
    /// boot is fatal and the file's bytes are left untouched
    /// (never overwritten by the seed).
    #[test]
    fn corrupt_file_at_boot_is_fatal_and_untouched() {
        let d = tmpdir("corruptboot");
        let corrupt = "{\"schema_version\":33,\"site\":{\"site_title\":\"x\"";
        fs::write(d.join(DATA_FILE), corrupt).unwrap();
        assert!(JsonFileStore::open(&d, SEED).is_err());
        assert_eq!(fs::read_to_string(d.join(DATA_FILE)).unwrap(), corrupt);
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.64 (item 6 audit): duplicate/empty ids are repaired
    /// at load in EVERY tree (Administrative, clones, My
    /// Bookmarks) and in the flat lists (posts/widgets/kanban/
    /// copypasta) — not just the Bookmarks tree.
    #[test]
    fn duplicate_ids_repaired_everywhere_at_load() {
        let d = tmpdir("dupids");
        let seed = json!({
            "schema_version": 33, "site": {"site_title": "x"}, "apps": [], "trash": [],
            "tree": {"nodes": [{"id": "dup", "title": "A", "url": "https://example.com/a"}],
                     "trees": [{"id": "t1", "name": "Clone", "nodes": [
                         {"id": "c", "title": "C1", "url": "https://example.com/c"},
                         {"id": "c", "title": "C2", "url": "https://example.com/c2"}]}]},
            "admin_tree": {"nodes": [
                {"id": "dup", "title": "B1", "url": "https://example.com/b"},
                {"id": "dup", "title": "B2", "url": "https://example.com/b2"},
                {"id": "", "title": "B3", "url": "https://example.com/b3"}]},
            "admin_bookmarks": {"lists": [{"owner": "u", "nodes": [
                {"id": "m", "title": "M1", "url": "https://example.com/m"},
                {"id": "m", "title": "M2", "url": "https://example.com/m2"}]}]},
            "posts": {"posts": [{"id": "p", "title": "P1"}, {"id": "p", "title": "P2"}]},
            "widgets": {"widgets": [{"id": "w", "title": "W1"}, {"id": "w", "title": "W2"}]},
            "copypasta": {"items": [{"id": "k", "title": "K1"}, {"id": "k", "title": "K2"}]},
            "kanban": {"boards": [{"id": "b", "title": "B", "columns": [
                {"id": "col", "title": "C", "cards": [{"id": "card", "title": "1"}, {"id": "card", "title": "2"}]},
                {"id": "col", "title": "C2", "cards": []}]}]}
        });
        fs::write(d.join(DATA_FILE), serde_json::to_string_pretty(&seed).unwrap()).unwrap();
        let store = JsonFileStore::open(&d, SEED).unwrap();
        let data = store.get();
        let uniq = |ids: Vec<&str>| {
            let mut s: Vec<&str> = ids.clone();
            s.sort(); s.dedup();
            s.len() == ids.len() && ids.iter().all(|i| !i.is_empty())
        };
        assert!(uniq(data.admin_tree.nodes.iter().map(|n| n.id.as_str()).collect()), "admin_tree ids unique");
        assert!(uniq(data.tree.trees[0].nodes.iter().map(|n| n.id.as_str()).collect()), "clone ids unique");
        assert!(uniq(data.admin_bookmarks.lists[0].nodes.iter().map(|n| n.id.as_str()).collect()), "my bookmarks ids unique");
        assert!(uniq(data.posts.posts.iter().map(|p| p.id.as_str()).collect()), "post ids unique");
        assert!(uniq(data.widgets.widgets.iter().map(|w| w.id.as_str()).collect()), "widget ids unique");
        assert!(uniq(data.copypasta.items.iter().map(|i| i.id.as_str()).collect()), "copypasta ids unique");
        assert!(uniq(data.kanban.boards[0].columns.iter().map(|c| c.id.as_str()).collect()), "column ids unique");
        assert!(uniq(data.kanban.boards[0].columns[0].cards.iter().map(|c| c.id.as_str()).collect()), "card ids unique");
        // First occurrence keeps its id (links/undo keep working).
        assert_eq!(data.admin_tree.nodes[0].id, "dup");
        assert_eq!(data.posts.posts[0].id, "p");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.64 (item 6 audit): restoring a backup folder whose
    /// admindash4.json does not load is refused BEFORE the live
    /// file is touched (manifest-consistent but corrupt payload).
    #[test]
    fn corrupt_backup_folder_restore_is_refused_live_untouched() {
        let d = tmpdir("badbackup");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "live".into(); Ok(()) }).unwrap();
        let live_before = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        // Craft a manifest-consistent folder with a corrupt payload.
        let folder = d.join("backups").join("20990101-000000-000");
        fs::create_dir_all(&folder).unwrap();
        let corrupt = "{\"schema_version\":33,\"site\":";
        fs::write(folder.join(DATA_FILE), corrupt).unwrap();
        let manifest = json!({
            "created_at": "2099-01-01T00:00:00Z", "schema_version": 33,
            "files": [{"name": DATA_FILE, "bytes": corrupt.len()}]
        });
        fs::write(folder.join("manifest.json"), serde_json::to_string_pretty(&manifest).unwrap()).unwrap();
        let err = store.restore_backup_folder("20990101-000000-000");
        assert!(err.is_err(), "corrupt candidate must be refused");
        assert_eq!(fs::read_to_string(d.join(DATA_FILE)).unwrap(), live_before, "live file untouched");
        assert_eq!(store.get().site.site_title, "live");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.64 (item 6 audit): same refusal for an uploaded zip
    /// whose admindash4.json does not load, and for a zip with no
    /// admindash4.json at all.
    #[test]
    fn corrupt_backup_zip_restore_is_refused_live_untouched() {
        use std::io::Write;
        let d = tmpdir("badzip");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "live".into(); Ok(()) }).unwrap();
        let live_before = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        let make_zip = |payload: Option<&str>| -> Vec<u8> {
            let mut buf = Vec::new();
            {
                let mut zw = zip::ZipWriter::new(std::io::Cursor::new(&mut buf));
                let opts = zip::write::SimpleFileOptions::default();
                if let Some(p) = payload {
                    zw.start_file(DATA_FILE, opts).unwrap();
                    zw.write_all(p.as_bytes()).unwrap();
                }
                let manifest = json!({
                    "created_at": "2099-01-01T00:00:00Z", "schema_version": 33,
                    "files": payload.map(|p| vec![json!({"name": DATA_FILE, "bytes": p.len()})]).unwrap_or_default()
                });
                zw.start_file("manifest.json", opts).unwrap();
                zw.write_all(serde_json::to_string_pretty(&manifest).unwrap().as_bytes()).unwrap();
                zw.finish().unwrap();
            }
            buf
        };
        assert!(store.restore_backup_zip(&make_zip(Some("{\"schema_version\":33,\"site\":"))).is_err());
        assert!(store.restore_backup_zip(&make_zip(None)).is_err());
        assert_eq!(fs::read_to_string(d.join(DATA_FILE)).unwrap(), live_before, "live file untouched");
        assert_eq!(store.get().site.site_title, "live");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.64 (item 6 audit): writes leave no .tmp leftovers and
    /// the history snapshot + descriptions sidecar land whole.
    #[test]
    fn writes_leave_no_tmp_leftovers() {
        let d = tmpdir("notmp");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "one".into(); Ok(()) }).unwrap();
        store.update(|data| { data.site.site_title = "two".into(); Ok(()) }).unwrap();
        fn walk(dir: &Path, out: &mut Vec<PathBuf>) {
            for e in fs::read_dir(dir).unwrap().flatten() {
                let p = e.path();
                if p.is_dir() { walk(&p, out); } else { out.push(p); }
            }
        }
        let mut files = Vec::new();
        walk(&d, &mut files);
        assert!(files.iter().all(|f| !f.to_string_lossy().contains(".tmp")), "no tmp leftovers: {files:?}");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.66: JSON -> SQLite -> JSON round trip with live
    /// data: switch copies the dataset, edits in SQLite mode
    /// land in the database AND the JSON mirror, reopening in
    /// SQLite mode reads the database (mirror hand-edit is
    /// ignored), switching back keeps everything.
    #[test]
    fn sqlite_mode_switch_round_trip() {
        let d = tmpdir("sqlite-roundtrip");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(store.storage_mode(), StorageMode::Json, "JSON is the default");
        store.update(|data| { data.site.site_title = "json-era".into(); Ok(()) }).unwrap();
        let msg = store.switch_storage_mode(StorageMode::Sqlite).unwrap();
        assert!(msg.contains("sqlite"), "{msg}");
        assert!(d.join(SQLITE_FILE).exists());
        assert_eq!(read_storage_mode(&d).unwrap(), StorageMode::Sqlite);
        store.update(|data| { data.site.site_title = "sqlite-era".into(); Ok(()) }).unwrap();
        // The mirror follows the database.
        let mirror = fs::read_to_string(d.join(DATA_FILE)).unwrap();
        assert!(mirror.contains("sqlite-era"), "mirror updated");
        // Sections table really holds the dataset.
        let text = sqlite_read_text(&d.join(SQLITE_FILE)).unwrap();
        assert!(text.contains("sqlite-era"));
        drop(store);
        // Hand-edit the mirror: SQLite mode must ignore it.
        fs::write(d.join(DATA_FILE), mirror.replace("sqlite-era", "mirror-lie")).unwrap();
        let store = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(store.storage_mode(), StorageMode::Sqlite);
        assert_eq!(store.get().site.site_title, "sqlite-era", "database is the truth");
        // History + backup still work in SQLite mode.
        assert!(!store.history().is_empty());
        let dest = store.snapshot_system_recorded().unwrap();
        assert!(dest.join(DATA_FILE).exists(), "backup carries the JSON mirror");
        assert!(dest.join(SQLITE_FILE).exists(), "backup carries the database");
        // Switch back: nothing lost.
        store.switch_storage_mode(StorageMode::Json).unwrap();
        store.update(|data| { data.site.site_title = "back-to-json".into(); Ok(()) }).unwrap();
        drop(store);
        let store = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(store.storage_mode(), StorageMode::Json);
        assert_eq!(store.get().site.site_title, "back-to-json");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.66: switching with DIVERGENT data in the target
    /// store replaces it with the current dataset (after the
    /// safety backup, which must contain the replaced copy).
    #[test]
    fn sqlite_switch_replaces_divergent_target_after_backup() {
        let d = tmpdir("sqlite-divergent");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "current".into(); Ok(()) }).unwrap();
        store.switch_storage_mode(StorageMode::Sqlite).unwrap();
        store.update(|data| { data.site.site_title = "sqlite-only".into(); Ok(()) }).unwrap();
        store.switch_storage_mode(StorageMode::Json).unwrap();
        store.update(|data| { data.site.site_title = "json-newer".into(); Ok(()) }).unwrap();
        // Now sqlite holds "sqlite-only", json holds
        // "json-newer": switching to sqlite must copy current.
        store.switch_storage_mode(StorageMode::Sqlite).unwrap();
        assert_eq!(store.get().site.site_title, "json-newer");
        let text = sqlite_read_text(&d.join(SQLITE_FILE)).unwrap();
        assert!(text.contains("json-newer") && !text.contains("sqlite-only"));
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.66: corrupt or missing database in SQLite mode is
    /// fatal at open and the bytes are left untouched — never a
    /// silent fall-back to the JSON mirror.
    #[test]
    fn sqlite_corrupt_or_missing_is_fatal_bytes_untouched() {
        let d = tmpdir("sqlite-corrupt");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.switch_storage_mode(StorageMode::Sqlite).unwrap();
        drop(store);
        let garbage = b"this is not a sqlite database at all, just bytes".to_vec();
        fs::write(d.join(SQLITE_FILE), &garbage).unwrap();
        for suffix in ["-wal", "-shm"] {
            let _ = fs::remove_file(d.join(format!("{SQLITE_FILE}{suffix}")));
        }
        assert!(JsonFileStore::open(&d, SEED).is_err(), "corrupt db refuses to open");
        assert_eq!(fs::read(d.join(SQLITE_FILE)).unwrap(), garbage, "bytes untouched");
        fs::remove_file(d.join(SQLITE_FILE)).unwrap();
        assert!(JsonFileStore::open(&d, SEED).is_err(), "missing db refuses to open");
        // The documented recovery: flip the mode file by hand.
        write_storage_mode(&d, StorageMode::Json).unwrap();
        let store = JsonFileStore::open(&d, SEED).unwrap();
        assert_eq!(store.storage_mode(), StorageMode::Json);
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.66: backup restore in SQLite mode, including a
    /// JSON-only backup (pre-SQLite era) restoring into the
    /// database.
    #[test]
    fn sqlite_backup_restore_and_json_only_backup() {
        let d = tmpdir("sqlite-restore");
        let store = JsonFileStore::open(&d, SEED).unwrap();
        store.update(|data| { data.site.site_title = "before".into(); Ok(()) }).unwrap();
        store.switch_storage_mode(StorageMode::Sqlite).unwrap();
        let dest = store.snapshot_system_recorded().unwrap();
        let name = dest.file_name().unwrap().to_string_lossy().into_owned();
        store.update(|data| { data.site.site_title = "after".into(); Ok(()) }).unwrap();
        store.restore_backup_folder(&name).unwrap();
        assert_eq!(store.get().site.site_title, "before");
        assert!(sqlite_read_text(&d.join(SQLITE_FILE)).unwrap().contains("before"));
        // JSON-only backup folder: drop the .sqlite3 from a
        // fresh snapshot and fix its manifest, like a v0.0.65
        // backup would look.
        let dest2 = store.snapshot_system_recorded().unwrap();
        let name2 = dest2.file_name().unwrap().to_string_lossy().into_owned();
        fs::remove_file(dest2.join(SQLITE_FILE)).unwrap();
        let manifest_path = dest2.join("manifest.json");
        let mut manifest: Value = serde_json::from_str(&fs::read_to_string(&manifest_path).unwrap()).unwrap();
        manifest["files"].as_array_mut().unwrap().retain(|f| f["name"] != SQLITE_FILE);
        fs::write(&manifest_path, serde_json::to_string_pretty(&manifest).unwrap()).unwrap();
        store.update(|data| { data.site.site_title = "changed-again".into(); Ok(()) }).unwrap();
        store.restore_backup_folder(&name2).unwrap();
        assert_eq!(store.get().site.site_title, "before", "JSON-only backup restores into SQLite mode");
        let _ = fs::remove_dir_all(&d);
    }
}
