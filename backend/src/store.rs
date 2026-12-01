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
//!   own unique temp file — see `tmp_path`). The one deliberate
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
//! # The SQLite seam (read this before reaching for sqlx)
//!
//! `Store` is the trait a storage backend implements: `get()` the
//! whole dataset and `update(f)` (mutate under a lock, then persist
//! atomically). `JsonFileStore` implements it; `SqliteStore` below is
//! a stub with the same shape and `todo!()` bodies — no sqlx
//! dependency yet, on purpose. When the move happens, `SqliteStore`
//! implements `get`/`update` over one SQLite table per section (same
//! field names, same `#[serde(default)]` rules), `AppState` holds it
//! instead of `JsonFileStore`, and no handler changes — handlers only
//! ever see `JsonStore<T>` section views. The migration path is the
//! JSON file itself: dump `admindash4.json` into the new tables once.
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
        SiteConfig, TreeFile, WidgetHistoryEntry, WidgetsFile, normalize_tree,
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
        vec![
            // v0.0.20 (row) / v0.0.23 (navbar_anon off): the
            // Button Board visualiser over the bookmark trees.
            // First by default — the board is the home page's
            // first section, so it heads the Pages & sections
            // table too.
            AppEntry { id: "buttonboard".into(), name: "Button Board".into(), route: "/buttonboard".into(), visibility: V { homepage: false, navbar_anon: false, navbar_logged_in: true }, order: 1 },
            AppEntry { id: "copypasta".into(), name: "CopyPasta".into(), route: "/copypasta".into(), visibility: V { homepage: false, navbar_anon: true, navbar_logged_in: true }, order: 2 },
            AppEntry { id: "remoteshell".into(), name: "RemoteShell".into(), route: "/remoteshell".into(), visibility: V { homepage: false, navbar_anon: false, navbar_logged_in: true }, order: 3 },
            AppEntry { id: "board".into(), name: "Message Board".into(), route: "/board".into(), visibility: V { homepage: true, navbar_anon: true, navbar_logged_in: true }, order: 4 },
            AppEntry { id: "widgets".into(), name: "Widgets".into(), route: "/widgets".into(), visibility: V { homepage: true, navbar_anon: false, navbar_logged_in: true }, order: 5 },
            AppEntry { id: "kanban".into(), name: "Kanban".into(), route: "/kanban".into(), visibility: V { homepage: false, navbar_anon: true, navbar_logged_in: true }, order: 6 },
            AppEntry { id: "links".into(), name: "Links".into(), route: "/links".into(), visibility: V { homepage: false, navbar_anon: false, navbar_logged_in: true }, order: 7 },
            // v0.0.27 §3: the webapp-as-a-page template example.
            // v0.0.30: ALL OFF by default — hidden until an admin
            // checks a box in Manage (was navbar_logged_in: true,
            // which claimed "on" while the master-flag nav filter
            // hid it anyway). Existing installs get their row from
            // the v13->v14 migration step.
            AppEntry { id: "dns-dhcp-cleaner".into(), name: "DNS/DHCP Cleaner".into(), route: "/dns-dhcp-cleaner".into(), visibility: V { homepage: false, navbar_anon: false, navbar_logged_in: false }, order: 8 },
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
        if !path.exists() {
            fs::write(&path, seed).with_context(|| format!("writing seed {}", path.display()))?;
        }
        let (value, changed, raw) = Self::load(&path, steps)?;
        let store = JsonFileStore {
            path: path.clone(),
            data_dir: data_dir.to_path_buf(),
            history_dir: data_dir.join("history").join("admindash4"),
            history_keep,
            steps,
            state: RwLock::new(State { value: Arc::new(value), mtime: mtime_of(&path), error: None }),
            write_lock: Mutex::new(()),
            // The merge base for every later write (see `raw`).
            raw: RwLock::new(raw),
        };
        tracing::info!(
            "[store] opened {} (schema v{}, {} nodes, {} admin nodes)",
            path.display(),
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
        let mut v: Value = serde_json::from_str(&text).map_err(|e| {
            anyhow!("{}: invalid JSON at line {}, column {}: {}", path.display(), e.line(), e.column(), e)
        })?;
        let migrated = schema::migrate(&mut v, steps).with_context(|| path.display().to_string())?;
        let mut t: AdmindashData = serde_json::from_value(v.clone()).map_err(|e| anyhow!("{}: {}", path.display(), e))?;
        if t.apps.is_empty() {
            t.apps = AdmindashData::default_apps();
        }
        let normalized = normalize_tree(&mut t.tree);
        Ok((t, migrated || normalized, v))
    }

    /// Current data. Cheap; re-reads the file when its mtime changed.
    pub fn get(&self) -> Arc<AdmindashData> {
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
        let unchanged = matches!(
            (serde_json::to_value(&*cur), serde_json::to_value(&next)),
            (Ok(a), Ok(b)) if a == b
        );
        if unchanged {
            return Ok(out);
        }
        if !cheap {
            self.snapshot()?;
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
        // §10: every (non-cheap) mutation also writes a full-system
        // backup (data/backups/<stamp>/, newest 100 kept).
        // Best-effort: a backup failure must never fail the
        // mutation it follows. Called with the write lock held —
        // see `system_snapshot_locked`.
        if !cheap {
            self.system_snapshot_locked();
        }
        Ok(out)
    }

    /// Take a system snapshot AND record its metadata in
    /// `backup_meta` (v0.0.28). Called with the write lock held
    /// (from `update_impl` / `restore`), so the metadata write
    /// below cannot race another update.
    fn system_snapshot_locked(&self) {
        match crate::backup::snapshot_system(&self.data_dir) {
            Ok(dest) => self.record_backup_meta_locked(&dest),
            Err(e) => tracing::warn!("[store] system backup failed: {e:#}"),
        }
    }

    /// A system snapshot taken on demand (the "Backup now"
    /// button), with its metadata recorded — the public form of
    /// `system_snapshot_locked`, acquiring the write lock itself.
    pub fn snapshot_system_recorded(&self) -> Result<PathBuf> {
        let _guard = self.write_lock.lock().unwrap();
        let dest = crate::backup::snapshot_system(&self.data_dir)?;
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

    /// A temp file name unique to this process + write, so two
    /// concurrent writers can never share (and corrupt) one temp file
    /// (v0.0.6: the old fixed `admindash4.json.tmp` was shared by every
    /// writer — `update`, the `get()` migration write below, and the
    /// backup restores in backup.rs — so two writers in the same
    /// instant wrote interleaved bytes into one file and the rename
    /// swapped in garbage). Ends in `.tmp` so `backup::data_files`
    /// keeps skipping a leftover after a crash.
    fn tmp_path(&self) -> PathBuf {
        static N: AtomicU64 = AtomicU64::new(0);
        let n = N.fetch_add(1, Ordering::SeqCst);
        self.path
            .with_file_name(format!("{DATA_FILE}.{}-{n}.tmp", std::process::id()))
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
        let mut merged = merge_preserving_unknowns(base, known);
        if let Value::Object(ref mut m) = merged {
            m.insert("schema_version".into(), schema::current_version(self.steps).into());
        }
        let text = format!("{}\n", serde_json::to_string_pretty(&merged)?);
        let tmp = self.tmp_path();
        fs::write(&tmp, &text)?;
        if fs::rename(&tmp, &self.path).is_err() {
            // e.g. a single file bind-mounted into Docker cannot be replaced; write in place.
            fs::write(&self.path, &text)?;
            let _ = fs::remove_file(&tmp);
        }
        Ok(())
    }

    fn snapshot(&self) -> Result<()> {
        if self.history_keep == 0 || !self.path.exists() {
            return Ok(());
        }
        fs::create_dir_all(&self.history_dir)?;
        let stamp = chrono::Utc::now().format("%Y%m%d_%H%M%S_%3f").to_string();
        let mut dest = self.history_dir.join(format!("{stamp}.json"));
        let mut n = 1;
        while dest.exists() {
            dest = self.history_dir.join(format!("{stamp}_{n:02}.json"));
            n += 1;
        }
        fs::copy(&self.path, &dest)?;
        tracing::debug!("[store] history snapshot {}", dest.display());
        let mut names = self.history();
        names.reverse(); // oldest first
        while names.len() > self.history_keep {
            let _ = fs::remove_file(self.history_dir.join(names.remove(0)));
        }
        Ok(())
    }

    /// Snapshot file names, newest first.
    pub fn history(&self) -> Vec<String> {
        let mut v: Vec<String> = fs::read_dir(&self.history_dir)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|e| e.file_name().into_string().ok())
            .filter(|n| n.ends_with(".json"))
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
        let (t, _, raw) = Self::load(&self.history_dir.join(snap), self.steps)?;
        let _guard = self.write_lock.lock().unwrap();
        // The merge base switches to the SNAPSHOT's raw before the
        // write: merging the restored struct over the pre-restore
        // raw would leak the old file's unknown keys into the
        // restored file (a restore must bring the file back
        // exactly, unknowns included — and unknowns NOT in the
        // snapshot must not survive it).
        *self.raw.write().unwrap() = raw;
        self.snapshot()?;
        self.write_file(&t)?;
        tracing::info!("[store] restored snapshot {snap} (whole dataset)");
        let mut s = self.state.write().unwrap();
        s.value = Arc::new(t);
        s.mtime = mtime_of(&self.path);
        s.error = None;
        drop(s);
        self.system_snapshot_locked();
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
        let restored = crate::backup::restore_backup_folder(&self.data_dir, name)?;
        tracing::info!("[store] restored backup folder {name}: {}", restored.join(", "));
        self.reload_restored()?;
        Ok(restored)
    }

    /// Same, for an uploaded backup zip (POST /admin/backup/restore).
    pub fn restore_backup_zip(&self, bytes: &[u8]) -> Result<Vec<String>> {
        let _guard = self.write_lock.lock().unwrap();
        let restored = crate::backup::restore_backup(&self.data_dir, bytes)?;
        tracing::info!("[store] restored backup zip: {}", restored.join(", "));
        self.reload_restored()?;
        Ok(restored)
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
            self.write_file(&t)?;
        }
        let mut s = self.state.write().unwrap();
        s.value = Arc::new(t);
        s.mtime = mtime_of(&self.path);
        s.error = None;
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

/// The future SQLite backend — a stub, on purpose.
///
/// Same shape as `JsonFileStore` (one table per section, same field
/// names, same `#[serde(default)]` rules), `todo!()` bodies, and NO
/// sqlx dependency yet. It exists so the seam is visible in the code
/// a beginner reads: when the move happens, this struct grows a real
/// implementation, `AppState` holds it instead of `JsonFileStore`,
/// and no handler changes. Do NOT start the migration by editing
/// handlers — start here.
#[allow(dead_code)] // stub on purpose — see the doc comment below
pub struct SqliteStore {
    #[allow(dead_code)]
    path: PathBuf,
}

impl SqliteStore {
    /// TODO(sqlite): open/create `<data>/admindash4.db`, create one
    /// table per `AdmindashData` section, and import the JSON file
    /// once (see `scripts/import_admindash3.py` for the shape).
    #[allow(dead_code)] // stub on purpose — see the doc comment below
    pub fn open(data_dir: &Path) -> Result<Self> {
        let _ = data_dir;
        todo!("SqliteStore is not implemented yet — admindash4 v0.0.1 stores everything in data/admindash4.json; see store.rs")
    }
}

impl Store for SqliteStore {
    fn get(&self) -> Arc<AdmindashData> {
        todo!("SqliteStore is not implemented yet — see store.rs")
    }
    fn update<R>(&self, _f: impl FnOnce(&mut AdmindashData) -> Result<R>) -> Result<R> {
        todo!("SqliteStore is not implemented yet — see store.rs")
    }
    fn last_error(&self) -> Option<String> {
        todo!("SqliteStore is not implemented yet — see store.rs")
    }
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
    const SEED: &str = r#"{"schema_version":22,"site":{"site_title":"admindash4"},"apps":[]}"#;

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
        assert!(data.users.users.iter().any(|u| u.username == "sas" && u.password == "operator" && u.role == crate::auth::Role::User), "v0.0.16: sas/operator is the seed operator user (was bob, v0.0.3)");
    }

    #[test]
    fn apps_toggle_persists_in_the_single_file() {
        let d = tmpdir("apps");
        let store = Arc::new(JsonFileStore::open(&d, SEED).unwrap());
        assert!(crate::model::AppEntry::is_reachable("copypasta", &store.get().apps));
        store.update(|data| {
            for a in &mut data.apps {
                if a.id == "copypasta" {
                    a.visibility = crate::model::AppVisibility { homepage: false, navbar_anon: false, navbar_logged_in: false };
                }
            }
            Ok(())
        }).unwrap();
        assert!(!crate::model::AppEntry::is_reachable("copypasta", &store.get().apps));
        let v: Value = serde_json::from_str(&fs::read_to_string(d.join(DATA_FILE)).unwrap()).unwrap();
        let cp = v["apps"].as_array().unwrap().iter().find(|a| a["id"] == "copypasta").unwrap();
        assert_eq!(cp["visibility"], json!({"homepage": false, "navbar_anon": false, "navbar_logged_in": false}));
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
        assert_eq!(fs::read_to_string(d.join(DATA_FILE)).unwrap(), before, "the file must be byte-identical to the pre-mutation state");
        assert_eq!(store.get().site.site_title, "before", "in-memory state must follow the restore");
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
        assert_eq!(v["schema_version"], 22, "restored file is migrated to v22 on disk");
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
}




