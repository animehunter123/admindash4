

//! System backups: a snapshot of the whole dataset + rolling history (§9/§10).
//!
//! Storage-agnostic by design: this module snapshots **the data directory**,
//! not a hardcoded list of JSON files. It copies every regular file sitting
//! directly under `data/` — today that is the `*.json` dataset; when the
//! SQLite migration lands, the `.db` file lives in the same directory and
//! is included automatically, with no code change here. The three
//! subdirectories under `data/` are deliberately NOT included:
//! `history/` (per-file snapshots, kept separately), `backups/` (these
//! very snapshots — including them would recurse) and `uploads/` (user files,
//! up to 50 MB each — a dataset backup is not a media backup).
//!
//! On-disk format (v3.3 §6): one FOLDER per backup in `data/backups/`,
//! named `yyyymmdd-hhmmss-millisecond` in local server time, e.g.
//! `20261121-210909-042`. Each folder holds the dataset files plus a
//! `manifest.json` (app version, timestamp, file list + sizes + SHA-256
//! fingerprints, minidiff). Old `<stamp>.zip` backups from v3.2 are still
//! listed and restorable — the history code reads both kinds.
//!
//! Two entry points share one snapshot builder:
//!   * §9  "Download backup": `download_zip()` builds a zip in memory
//!     (manifest first, then one entry per data file, deflated) and
//!     hands the bytes to the admin handler — nothing is written.
//!   * §10 system backups: `snapshot_system()` writes the same snapshot
//!     as a folder to `data/backups/<stamp>/` on EVERY store mutation
//!     (called from `JsonStore::update` / `restore` in store.rs — never
//!     on a GET) and prunes to the newest 100.
//!   * §6  "Backup now": `POST /admin/backups/now` calls
//!     `snapshot_system()` immediately, on demand.
//!
//! The manifest lists each file with its size + mtime (a cheap change
//! fingerprint) and a **minidiff**: for each file that changed vs the
//! previous backup, the first few changed lines (line-based, ≤5 lines
//! per file, ≤20 lines total), so the history page can show "what
//! changed" without opening the snapshot.
//!
//! Restore validates the snapshot first (must contain `manifest.json` +
//! only known `.json` filenames — anything else is refused), snapshots
//! the CURRENT state first (so a restore can itself be undone, exactly
//! like the per-file tree-history restore), then replaces the data files.
//! The stores pick the restored files up automatically: `JsonStore::get`
//! re-reads a file when its mtime changed, so there is no explicit
//! "reload the stores" step.
//!
//! Cost guard (§10): the dataset is a handful of kilobyte JSON files,
//! so copying it on every write is a few small file writes — far cheaper
//! than the JSON write it follows. It never runs on a GET, and the write
//! path stays synchronous and simple (no background task, no queue to lose).

use anyhow::{Context, Result, anyhow, bail};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::{Cursor, Read, Write},
    path::{Path, PathBuf},
    sync::atomic::{AtomicU64, Ordering},
    time::SystemTime,
};
use zip::{CompressionMethod, ZipArchive, ZipWriter, write::SimpleFileOptions};

/// Newest N system backups kept in `data/backups/` (§10).
pub const BACKUP_KEEP: usize = 100;

/// Refuse any backup whose uncompressed payload is bigger than this —
/// the dataset is kilobytes; a giant zip is a zip bomb, not a backup.
const MAX_UNCOMPRESSED_BYTES: u64 = 100_000_000;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ManifestFile {
    pub name: String,
    pub size: u64,
    /// Seconds + nanoseconds of the file's mtime (the change fingerprint).
    pub mtime_secs: u64,
    pub mtime_nanos: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BackupManifest {
    pub app_version: String,
    /// UTC, RFC 3339 (`2026-11-21T20:00:00Z`).
    pub timestamp: String,
    pub files: Vec<ManifestFile>,
    /// Line-based "what changed vs the previous backup" (§10).
    /// `file.json: + the changed line`, ≤5 per file, ≤20 total.
    #[serde(default)]
    pub minidiff: Vec<String>,
    /// v0.0.39: plain-language description of the change that
    /// produced this backup's state ("Renamed tree … to …"),
    /// written by the store at mutation time. METADATA ONLY:
    /// restores never read it. Empty for backups written before
    /// v0.0.39 or taken manually — the History page falls back
    /// to a derived label.
    /// v0.0.77: stored in both languages (`{en, ja}`); a
    /// pre-v0.0.77 manifest's plain string still loads.
    #[serde(default)]
    pub description: crate::describe::HistoryText,
    /// v0.0.41: what the backup's payload is RELATIVE to the
    /// change its `description` names. Two values:
    ///   * `"before"` — the payload is the state from BEFORE
    ///     the described change (mutation backups since
    ///     v0.0.41 are taken before the write, and a restore's
    ///     safety snapshot is the state from before the
    ///     restore). Restoring such a backup UNDOES the
    ///     described change — the semantics the History page
    ///     promises for every row.
    ///   * `"exact"` — the payload is a state in its own right
    ///     (a manual "Backup now", a reset's pre-backup, the
    ///     DNS/DHCP cleaner's snapshots): restoring returns to
    ///     exactly that state; the description (if any) names
    ///     the change that PRODUCED it.
    /// Backups written by v0.0.40 and earlier have no field
    /// (serde default "") — they are all "exact" (their payload
    /// is the state after the described change), and the
    /// History page says so on those rows. Before v0.0.41 the
    /// mutation backups were "exact" too, which made the
    /// History page's Restore button appear broken: restoring
    /// the row that said "Renamed X to Y" restored the state
    /// WITH the rename already in it.
    #[serde(default)]
    pub semantics: String,
}

/// One row of the history page (§10): read from the snapshot's
/// manifest, so listing backups never has to open a payload.
#[derive(Clone, Debug)]
pub struct BackupEntry {
    /// Name in `data/backups/`: a folder stamp like
    /// `20261121-210909-042`, or a legacy zip like
    /// `20261121_200000_123.zip`.
    pub name: String,
    /// True for the v3.3 folder format, false for a legacy `.zip`.
    pub is_folder: bool,
    pub timestamp: String,
    pub file_count: usize,
    pub size_bytes: u64,
    pub minidiff: Vec<String>,
    /// v0.0.39: the manifest's plain-language description
    /// (empty when the backup predates descriptions).
    /// v0.0.77: both languages; render() picks the browser's.
    pub description: crate::describe::HistoryText,
    /// v0.0.41: the manifest's `semantics` ("before" / "exact";
    /// "" for backups written before the field existed, which
    /// are all "exact" — see BackupManifest::semantics).
    pub semantics: String,
    /// App version that wrote the backup, from its manifest
    /// (v3.4 §6 — the Backups page shows it per row).
    pub app_version: String,
}

/// Local server time, `yyyymmdd-hhmmss-millisecond` (v3.3 §6) —
/// e.g. `20261121-210909-042`. Local time, not UTC, because the
/// folder name is something a human reads in a directory listing
/// on their own server; the manifest's RFC 3339 timestamp is
/// still UTC (see `build_snapshot`).
fn stamp() -> String {
    chrono::Local::now().format("%Y%m%d-%H%M%S-%3f").to_string()
}

fn backups_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("backups")
}

/// Every regular file directly under `data/`, sorted by name — the
/// dataset, whatever it happens to be today. Subdirectories
/// (`history/`, `backups/`, `uploads/`) and temp files are skipped.
/// v0.0.28: `widget-history.json` is skipped too — it is the
/// RETIRED separate history file (its entries now live in
/// `admindash4.json`'s `widget_history` section). The file itself
/// is deliberately left on disk as a backup (see store.rs
/// `import_legacy_widget_history`), but it is no longer part of
/// the dataset: snapshotting it would back the history up twice
/// and a post-merge manifest could never list only
/// `admindash4.json`. Pre-merge backups that still list it
/// restore it (see `restore_backup_folder`) and the open-time
/// import picks its entries up again — it is just never
/// snapshotted forward.
/// v0.0.42: the same treatment for the retired trash stores —
/// `trash.json` / `trashcan.json` (their entries now live in
/// `admindash4.json`'s `trash` section; see store.rs
/// `import_legacy_trash`) and for any `*.migrated` retirement
/// rename. Since v0.0.42 the ONLY data file a fresh snapshot
/// lists is `admindash4.json` itself.
/// v0.0.49 (item 8): `usage-video.mp4` is excluded too — it is
/// data-dir MEDIA (the visitor help video, served by main.rs
/// from `DATA_DIR/usage-video.mp4`), not backup data. Before
/// this it was swept into every backup folder, and restore
/// validation then refused those very backups ("backup folder
/// contains a file that is not allowed: usage-video.mp4").
/// Audit of the rest of the data dir: everything else directly
/// under `data/` is either the dataset (`admindash4.json`), a
/// retired file excluded above, a temp file, or a subdirectory
/// (`history/`, `backups/`, `uploads/`) — subdirectories are
/// never swept in. The video is the only media file, so it is
/// the only name exempted (see `RESTORE_EXEMPT_NAMES`).
pub fn data_files(data_dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(data_dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            let ok = e.file_type().map(|t| t.is_file()).unwrap_or(false)
                && !name.ends_with(".tmp")
                && !name.ends_with(".migrated")
                // v0.0.66: SQLite WAL sidecars are never backup
                // data — the store checkpoints the WAL into
                // admindash4.sqlite3 after every write, so the
                // .sqlite3 file alone is complete, and a stale
                // -wal restored beside it could replay old pages.
                && !name.ends_with(".sqlite3-wal")
                && !name.ends_with(".sqlite3-shm")
                && name != "widget-history.json"
                && name != "trash.json"
                && name != "trashcan.json"
                && !is_restore_exempt(&name);
            ok.then_some(p)
        })
        .collect();
    v.sort();
    v
}

/// v0.0.49 (item 8): file names that are NOT backup data but
/// may legitimately sit inside an OLD backup folder/zip —
/// exempted BY NAME in restore validation, so backups written
/// before the `data_files` exclusion above still restore.
/// Exactly one name qualifies: `usage-video.mp4`, the help
/// video (data-dir media, never dataset). Everything else
/// stays strict: any other non-`.json` file in a backup is
/// still refused with the protective error.
pub const RESTORE_EXEMPT_NAMES: &[&str] = &["usage-video.mp4"];

/// Whether `name` is one of the restore-exempt media names
/// (`RESTORE_EXEMPT_NAMES`).
pub fn is_restore_exempt(name: &str) -> bool {
    RESTORE_EXEMPT_NAMES.contains(&name)
}

fn file_meta(path: &Path) -> Result<ManifestFile> {
    let m = fs::metadata(path)?;
    let (secs, nanos) = m
        .modified()
        .ok()
        .and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok())
        .map(|d| (d.as_secs(), d.subsec_nanos()))
        .unwrap_or((0, 0));
    Ok(ManifestFile {
        name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        size: m.len(),
        mtime_secs: secs,
        mtime_nanos: nanos,
    })
}

/// Line-based minidiff vs the previous backup's contents (§10).
/// A line counts as "changed" when it is in the new file and not in the
/// old one (set difference, new-file order kept) — good enough to show
/// "added a tree node / changed a title" on the history page, and
/// deliberately dumb: no diff library, no extra dependency.
fn compute_minidiff(prev: &HashMap<String, String>, current: &[(String, String)]) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for (name, text) in current {
        if out.len() >= 20 {
            break;
        }
        match prev.get(name) {
            None => {
                let n = text.lines().count();
                out.push(crate::i18n::tf("backup.minidiff_new_file", &[("name", name), ("n", &n.to_string())]));
            }
            Some(old) if old != text => {
                let old_lines: HashSet<&str> = old.lines().collect();
                let mut shown = 0;
                for line in text.lines() {
                    if shown >= 5 || out.len() >= 20 {
                        break;
                    }
                    if !old_lines.contains(line) {
                        let line = line.trim();
                        if line.is_empty() {
                            continue;
                        }
                        let short: String = line.chars().take(120).collect();
                        out.push(format!("{name}: + {short}"));
                        shown += 1;
                    }
                }
                if shown == 0 {
                    out.push(crate::i18n::tf("backup.minidiff_changed", &[("name", name)]));
                }
            }
            _ => {}
        }
    }
    for name in prev.keys() {
        if out.len() >= 20 {
            break;
        }
        if !current.iter().any(|(n, _)| n == name) {
            out.push(crate::i18n::tf("backup.minidiff_removed", &[("name", name)]));
        }
    }
    out
}

/// Build the snapshot itself (the dataset files + manifest) — the
/// part shared by the folder writer (`snapshot_system`) and the zip
/// builder (`build_zip`). `prev` is the previous backup's manifest +
/// file contents (when there is one) — only used for the minidiff.
pub fn build_snapshot(
    data_dir: &Path,
    prev: Option<(&BackupManifest, &HashMap<String, String>)>,
) -> Result<(Vec<(String, Vec<u8>, ManifestFile)>, BackupManifest)> {
    let mut files: Vec<(String, Vec<u8>, ManifestFile)> = vec![];
    for path in data_files(data_dir) {
        let bytes = fs::read(&path).with_context(|| format!("reading {}", path.display()))?;
        let meta = file_meta(&path)?;
        files.push((meta.name.clone(), bytes, meta));
    }
    // v0.0.66: the minidiff reads text files only — a backup in
    // SQLite mode also carries admindash4.sqlite3 (binary), and
    // the JSON mirror beside it already describes the dataset.
    let current_text: Vec<(String, String)> = files
        .iter()
        .filter(|(n, _, _)| n.ends_with(".json"))
        .map(|(n, b, _)| (n.clone(), String::from_utf8_lossy(b).into_owned()))
        .collect();
    let minidiff = match prev {
        Some((_, prev_contents)) => compute_minidiff(prev_contents, &current_text),
        None => vec![],
    };
    let manifest = BackupManifest {
        // v0.0.39: the store stamps the description into the
        // manifest after the snapshot (it knows the change; this
        // builder only sees files). Starts empty.
        description: crate::describe::HistoryText::default(),
        // v0.0.41: a snapshot built straight from the data dir
        // is an "exact" state; the store re-stamps the mutation
        // and restore snapshots it takes to "before" (see
        // `retcon_manifest`).
        semantics: "exact".to_string(),
        app_version: env!("EU_VERSION").to_string(),
        timestamp: chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true),
        files: files.iter().map(|(_, _, m)| m.clone()).collect(),
        minidiff,
    };
    Ok((files, manifest))
}

/// Build the backup zip (manifest first, then one entry per data file)
/// and return the bytes + the manifest. A download with no previous
/// backup gets an empty diff.
pub fn build_zip(
    data_dir: &Path,
    prev: Option<(&BackupManifest, &HashMap<String, String>)>,
) -> Result<(Vec<u8>, BackupManifest)> {
    let (files, manifest) = build_snapshot(data_dir, prev)?;
    let manifest_json = serde_json::to_string_pretty(&manifest)?;
    let mut w = ZipWriter::new(Cursor::new(Vec::new()));
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    w.start_file("manifest.json", opts)?;
    w.write_all(manifest_json.as_bytes())?;
    for (name, bytes, _) in &files {
        w.start_file(name, opts)?;
        w.write_all(bytes)?;
    }
    let bytes = w.finish()?.into_inner();
    Ok((bytes, manifest))
}

/// Read a backup zip's manifest + its data files' contents (as text,
/// lossy — binary files simply never diff line-by-line).
fn read_zip(bytes: &[u8]) -> Result<(BackupManifest, HashMap<String, String>)> {
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context(crate::i18n::t("backup.err_not_zip"))?;
    let mut manifest: Option<BackupManifest> = None;
    let mut contents: HashMap<String, String> = HashMap::new();
    for i in 0..archive.len() {
        let mut f = archive.by_index(i)?;
        let name = f.name().to_string();
        let mut buf = Vec::new();
        f.read_to_end(&mut buf)?;
        if name == "manifest.json" {
            manifest = Some(serde_json::from_slice(&buf).context(crate::i18n::t("backup.err_manifest_json"))?);
        } else if is_restore_exempt(&name) || !name.ends_with(".json") {
            // v0.0.49: exempt media in an old zip — never part
            // of the dataset contents (it would only pollute
            // the minidiff with lossy binary text).
            continue;
        } else {
            contents.insert(name, String::from_utf8_lossy(&buf).into_owned());
        }
    }
    let manifest = manifest.ok_or_else(|| anyhow!(crate::i18n::t("backup.err_zip_no_manifest")))?;
    Ok((manifest, contents))
}

/// Read a backup FOLDER's manifest + its data files' contents (as
/// text, lossy — binary files simply never diff line-by-line).
fn read_folder(path: &Path) -> Result<(BackupManifest, HashMap<String, String>)> {
    let manifest_bytes =
        fs::read(path.join("manifest.json")).context(crate::i18n::t("backup.err_folder_no_manifest"))?;
    let manifest: BackupManifest =
        serde_json::from_slice(&manifest_bytes).context(crate::i18n::t("backup.err_manifest_json"))?;
    let mut contents: HashMap<String, String> = HashMap::new();
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let p = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        // v0.0.66: text contents only — admindash4.sqlite3 is
        // binary and the JSON mirror beside it is the diffable
        // copy of the same dataset.
        if name == "manifest.json" || !name.ends_with(".json") || !entry.file_type()?.is_file() || is_restore_exempt(&name) {
            // v0.0.49: exempt media (usage-video.mp4) in an old
            // folder backup is skipped like the manifest — it
            // is not dataset content.
            continue;
        }
        let bytes = fs::read(&p)?;
        contents.insert(name, String::from_utf8_lossy(&bytes).into_owned());
    }
    Ok((manifest, contents))
}

/// Only a backup's manifest (not its payload) — used to order and
/// list entries without opening whole zips or reading whole folders.
fn read_zip_manifest(bytes: &[u8]) -> Result<BackupManifest> {
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context(crate::i18n::t("backup.err_not_zip"))?;
    let mut f = archive.by_name("manifest.json").context(crate::i18n::t("backup.err_zip_no_manifest"))?;
    let mut buf = Vec::new();
    f.read_to_end(&mut buf)?;
    let manifest: BackupManifest =
        serde_json::from_slice(&buf).context(crate::i18n::t("backup.err_manifest_json"))?;
    Ok(manifest)
}

/// One entry of `data/backups/`, either kind, with its manifest
/// timestamp (RFC 3339 sorts chronologically as a string). Used by
/// latest/list/prune so folders and legacy zips are ordered and
/// counted TOGETHER — the rolling 100 spans both kinds.
struct ScannedBackup {
    name: String,
    is_folder: bool,
    timestamp: String,
}

fn scan_backups(data_dir: &Path) -> Vec<ScannedBackup> {
    let dir = backups_dir(data_dir);
    let mut out: Vec<ScannedBackup> = vec![];
    let Ok(rd) = fs::read_dir(&dir) else { return out };
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        // v0.0.64 (item 6): a leftover snapshot temp folder from a
        // crash mid-write is not a backup (see write_folder).
        if name.contains(".tmp-") {
            continue;
        }
        let Ok(ft) = entry.file_type() else { continue };
        if ft.is_dir() {
            // A v3.3 folder backup: manifest.json inside decides.
            if let Ok(bytes) = fs::read(dir.join(&name).join("manifest.json")) {
                if let Ok(m) = serde_json::from_slice::<BackupManifest>(&bytes) {
                    out.push(ScannedBackup { name, is_folder: true, timestamp: m.timestamp });
                }
            }
        } else if ft.is_file() && name.ends_with(".zip") {
            // A legacy v3.2 zip backup.
            if let Ok(bytes) = fs::read(dir.join(&name)) {
                if let Ok(m) = read_zip_manifest(&bytes) {
                    out.push(ScannedBackup { name, is_folder: false, timestamp: m.timestamp });
                }
            }
        }
    }
    // Newest first.
    out.sort_by(|a, b| b.timestamp.cmp(&a.timestamp).then(b.name.cmp(&a.name)));
    out
}

/// The newest system backup in `data/backups/`, either kind, if any parses.
fn latest_backup(data_dir: &Path) -> Option<(PathBuf, BackupManifest, HashMap<String, String>)> {
    let newest = scan_backups(data_dir).into_iter().next()?;
    let path = backups_dir(data_dir).join(&newest.name);
    let (m, c) = if newest.is_folder {
        read_folder(&path).ok()?
    } else {
        let bytes = fs::read(&path).ok()?;
        read_zip(&bytes).ok()?
    };
    Some((path, m, c))
}

/// Delete all but the newest `keep` backups in `data/backups/` —
/// folders and legacy zips counted together, oldest first.
pub fn prune_backups(data_dir: &Path, keep: usize) -> Result<()> {
    let dir = backups_dir(data_dir);
    let mut scanned = scan_backups(data_dir);
    scanned.reverse(); // oldest first
    while scanned.len() > keep {
        let entry = scanned.remove(0);
        let path = dir.join(&entry.name);
        if entry.is_folder {
            let _ = fs::remove_dir_all(&path);
        } else {
            let _ = fs::remove_file(&path);
        }
    }
    Ok(())
}

/// Write one snapshot folder's files (manifest + dataset) to disk.
/// v0.0.64 (item 6 audit): built in a sibling `<dest>.tmp-<pid>-<n>`
/// directory — dataset files first, manifest LAST — then renamed
/// into place, so a crash mid-snapshot can never leave a
/// half-written folder that scan_backups lists as a real backup
/// (the old code wrote the manifest FIRST, into the final folder:
/// a crash left a listed backup whose payload was missing or
/// truncated; restore refused it on size mismatch, safely, but
/// the History page showed a backup that could never work).
/// scan_backups skips `.tmp-` names, so a leftover temp folder
/// from a crash is invisible (and prune never counts it).
fn write_folder(dest: &Path, files: &[(String, Vec<u8>, ManifestFile)], manifest: &BackupManifest) -> Result<()> {
    static N: AtomicU64 = AtomicU64::new(0);
    let n = N.fetch_add(1, Ordering::SeqCst);
    let tmp = dest.with_file_name(format!(
        "{}.tmp-{}-{n}",
        dest.file_name().map(|f| f.to_string_lossy().into_owned()).unwrap_or_default(),
        std::process::id()
    ));
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&tmp)?;
    let write = |tmp: &Path| -> Result<()> {
        for (name, bytes, _) in files {
            crate::store::write_atomic(&tmp.join(name), bytes)?;
        }
        let manifest_json = serde_json::to_string_pretty(manifest)?;
        crate::store::write_atomic(&tmp.join("manifest.json"), manifest_json.as_bytes())?;
        Ok(())
    };
    if let Err(e) = write(&tmp) {
        let _ = fs::remove_dir_all(&tmp);
        return Err(e);
    }
    if let Err(e) = fs::rename(&tmp, dest) {
        let _ = fs::remove_dir_all(&tmp);
        return Err(e.into());
    }
    Ok(())
}

/// v0.0.64 (item 6 audit): one entry's bytes from a backup zip, or
/// None when the zip has no such entry. The store uses this to
/// prove the candidate admindash4.json loads BEFORE a restore
/// replaces the live file.
pub fn backup_zip_entry(bytes: &[u8], name: &str) -> Result<Option<Vec<u8>>> {
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context(crate::i18n::t("backup.err_not_zip"))?;
    match archive.by_name(name) {
        Ok(mut f) => {
            if f.size() > MAX_UNCOMPRESSED_BYTES {
                bail!(crate::i18n::t("backup.err_zip_too_large_uncompressed"));
            }
            let mut buf = Vec::new();
            f.read_to_end(&mut buf)?;
            Ok(Some(buf))
        }
        Err(zip::result::ZipError::FileNotFound) => Ok(None),
        Err(e) => Err(e.into()),
    }
}

/// §10 + §6: write a full-system snapshot to
/// `data/backups/<yyyymmdd-hhmmss-mmm>/` and prune to the newest 100.
/// Called from `JsonStore::update`/`restore` (store.rs) — i.e. on
/// every mutation, never on a GET — and from the "Backup now" button.
pub fn snapshot_system(data_dir: &Path) -> Result<PathBuf> {
    let dir = backups_dir(data_dir);
    fs::create_dir_all(&dir)?;
    let prev = latest_backup(data_dir);
    let prev_ref = prev.as_ref().map(|(_, m, c)| (m, c));
    let (files, manifest) = build_snapshot(data_dir, prev_ref)?;
    let base = stamp();
    let mut dest = dir.join(&base);
    let mut n = 1;
    while dest.exists() {
        // Two backups in the same millisecond (or a clock that went
        // backwards): suffix, don't overwrite.
        dest = dir.join(format!("{base}_{n:02}"));
        n += 1;
    }
    write_folder(&dest, &files, &manifest)?;
    // v0.0.51 (item 2): every snapshot leaves here DESCRIBED.
    // Until now a snapshot nobody stamped kept the manifest's
    // empty description + a minidiff against the PREVIOUS
    // backup — which is how a pin toggle (described properly
    // on its own mutation backup) could still appear in
    // History as "No description for this backup" with raw
    // `"pinned": true` diff lines: the unstamped snapshot
    // taken after it diffed against its predecessor. The
    // default stamp says what this is and recomputes the
    // minidiff snapshot-vs-live (empty at birth); callers
    // with a more specific story (mutations, restores,
    // resets, the cleaner) re-stamp over it. The legacy
    // "taken before descriptions existed" fallback now only
    // ever matches genuinely old backups.
    let current: Vec<(String, String)> = data_files(data_dir)
        .iter()
        .filter_map(|p| {
            let name = p.file_name()?.to_string_lossy().into_owned();
            let text = fs::read_to_string(p).ok()?;
            Some((name, text))
        })
        .collect();
    if let Err(e) = retcon_manifest(&dest, &crate::describe::HistoryText::from_key("desc.snapshot_system"), "exact", &current) {
        tracing::warn!("[backup] could not stamp snapshot {}: {e:#}", dest.display());
    }
    prune_backups(data_dir, BACKUP_KEEP)?;
    // v0.0.30: one INFO line per snapshot — this fires on every
    // store mutation, so at info level the log shows the backup
    // cadence (and a runaway mutation loop is visible as a runaway
    // backup loop). The file count comes from the manifest.
    tracing::info!("[backup] snapshot {} ({} file(s))", dest.display(), manifest.files.len());
    Ok(dest)
}

/// v0.0.41: re-stamp a snapshot folder's manifest AFTER the fact
/// — set its `description` + `semantics` and recompute its
/// minidiff as "the snapshot's own contents vs `current`" (the
/// state that replaced it). The store uses this for the two
/// snapshots it takes BEFORE a change: a mutation's backup
/// (payload = pre-change state, description = the change, so
/// the minidiff must be pre-vs-post, not prev-backup-vs-pre) and
/// a restore's safety snapshot (payload = pre-restore state,
/// description = the restore). The snapshot's data files are
/// never touched — manifest only, exactly like the v0.0.39
/// description stamping it replaces (that stamping lived in
/// store.rs and rewrote the manifest with serde_json::Value;
/// this is the same rewrite, done here where the minidiff
/// computer lives).
pub fn retcon_manifest(
    dest: &Path,
    description: &crate::describe::HistoryText,
    semantics: &str,
    current: &[(String, String)],
) -> Result<()> {
    let (mut manifest, contents) = read_folder(dest)?;
    manifest.description = description.clone();
    manifest.semantics = semantics.to_string();
    manifest.minidiff = compute_minidiff(&contents, current);
    let manifest_json = serde_json::to_string_pretty(&manifest)?;
    crate::store::write_atomic(&dest.join("manifest.json"), manifest_json.as_bytes())?;
    Ok(())
}

/// v0.0.51 (item 2): stamp an existing snapshot folder with a
/// specific description + semantics, computing the "current"
/// side of the minidiff from the live data files. The
/// DNS/DHCP cleaner's before/after safety snapshots use this
/// (they call `snapshot_system` directly, outside the store).
pub fn stamp_snapshot(data_dir: &Path, dest: &Path, description: &crate::describe::HistoryText, semantics: &str) -> Result<()> {
    let current: Vec<(String, String)> = data_files(data_dir)
        .iter()
        .filter_map(|p| {
            let name = p.file_name()?.to_string_lossy().into_owned();
            let text = fs::read_to_string(p).ok()?;
            Some((name, text))
        })
        .collect();
    retcon_manifest(dest, description, semantics, &current)
}

/// §9: build the download zip in memory (nothing written to disk).
pub fn download_zip(data_dir: &Path) -> Result<(Vec<u8>, BackupManifest)> {
    let prev = latest_backup(data_dir);
    let prev_ref = prev.as_ref().map(|(_, m, c)| (m, c));
    build_zip(data_dir, prev_ref)
}

/// §10: every system backup, newest first — folders and legacy zips
/// together, read from each snapshot's manifest (no payload is opened
/// to list them).
pub fn list_backups(data_dir: &Path) -> Vec<BackupEntry> {
    let dir = backups_dir(data_dir);
    let mut out = vec![];
    for entry in scan_backups(data_dir) {
        let path = dir.join(&entry.name);
        // Full manifest for file count + minidiff; size is the
        // on-disk size (folder: sum of its files; zip: the file).
        let (manifest, size_bytes) = if entry.is_folder {
            match read_folder(&path) {
                Ok((m, _)) => {
                    let size = fs::read_dir(&path)
                        .map(|rd| {
                            rd.flatten()
                                .filter_map(|e| e.metadata().ok())
                                .filter(|m| m.is_file())
                                .map(|m| m.len())
                                .sum()
                        })
                        .unwrap_or(0);
                    (m, size)
                }
                Err(_) => continue,
            }
        } else {
            let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
            let Ok(bytes) = fs::read(&path) else { continue };
            let Ok((manifest, _)) = read_zip(&bytes) else { continue };
            (manifest, size)
        };
        out.push(BackupEntry {
            name: entry.name,
            is_folder: entry.is_folder,
            timestamp: manifest.timestamp,
            file_count: manifest.files.len(),
            size_bytes,
            minidiff: manifest.minidiff,
            description: manifest.description,
            semantics: manifest.semantics,
            app_version: manifest.app_version,
        });
    }
    out
}

/// §6 (v3.4): a backup name is safe to touch iff it is a bare
/// top-level name — letters, digits, `_`, `.`, `-`, no `/`, `\` or
/// `..`. Anything else is refused before any filesystem access, so
/// a crafted name can never escape `data/backups/`.
pub fn validate_backup_name(name: &str) -> Result<()> {
    if name.is_empty()
        || name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.' || c == '-')
    {
        bail!("invalid backup name");
    }
    Ok(())
}

/// §6 (v3.4): delete one backup — a folder (recursively) or a legacy
/// `.zip`. Admin-only at the handler. Deleting a backup removes it
/// and NOTHING else: it deliberately does NOT call
/// `snapshot_system`, so no new backup is written by a delete.
pub fn delete_backup(data_dir: &Path, name: &str) -> Result<()> {
    validate_backup_name(name)?;
    let path = backups_dir(data_dir).join(name);
    if path.is_dir() {
        fs::remove_dir_all(&path).with_context(|| crate::i18n::tf("backup.err_delete_failed", &[("name", name)]))?;
    } else if path.is_file() && name.ends_with(".zip") {
        fs::remove_file(&path).with_context(|| crate::i18n::tf("backup.err_delete_failed", &[("name", name)]))?;
    } else {
        bail!("backup not found");
    }
    tracing::info!("[backup] deleted backup {name}");
    Ok(())
}

/// §6 (v3.4): the bytes of ONE backup as a zip, for Download.
/// A folder backup is zipped in memory (manifest first, then its
/// files, deflated — same layout as `build_zip`); a legacy `.zip`
/// is served as-is. The second return value is the download file
/// name. Nothing is written to disk.
pub fn backup_zip_bytes(data_dir: &Path, name: &str) -> Result<(Vec<u8>, String)> {
    validate_backup_name(name)?;
    let path = backups_dir(data_dir).join(name);
    if path.is_dir() {
        let mut entries: Vec<String> = fs::read_dir(&path)?
            .flatten()
            .filter_map(|e| {
                let n = e.file_name().to_string_lossy().into_owned();
                // v0.0.49: exempt media is not backup data — a
                // download zip of an old folder backup does not
                // carry the help video along.
                ((e.file_type().map(|t| t.is_file()).unwrap_or(false)) && !is_restore_exempt(&n)).then_some(n)
            })
            .collect();
        entries.sort();
        if !entries.contains(&"manifest.json".to_string()) {
            bail!(crate::i18n::t("backup.err_folder_no_manifest_zip"));
        }
        let mut w = ZipWriter::new(Cursor::new(Vec::new()));
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        // manifest.json first, like build_zip.
        let manifest_bytes = fs::read(path.join("manifest.json"))?;
        w.start_file("manifest.json", opts)?;
        w.write_all(&manifest_bytes)?;
        for entry in &entries {
            if entry == "manifest.json" {
                continue;
            }
            let bytes = fs::read(path.join(entry))?;
            w.start_file(entry, opts)?;
            w.write_all(&bytes)?;
        }
        let bytes = w.finish()?.into_inner();
        Ok((bytes, format!("admindash4-backup-{name}.zip")))
    } else if path.is_file() && name.ends_with(".zip") {
        let bytes = fs::read(&path)?;
        Ok((bytes, name.to_string()))
    } else {
        bail!("backup not found");
    }
}

/// A file name is safe to restore iff it is a bare top-level name
/// (no `/`, `\` or `..`) ending in `.json` — or, since v0.0.66,
/// exactly `admindash4.sqlite3` (the SQLite-mode database; the
/// store validates the backup's JSON mirror and writes THAT into
/// the database on restore, so this file is carried for
/// completeness, never trusted blindly). Directories, absolute
/// paths and any other extension are refused — a backup must
/// never be a way to write outside `data/` or to smuggle in an
/// executable.
fn allowed_restore_name(name: &str) -> bool {
    !name.is_empty()
        && name != "manifest.json"
        && !name.contains('/')
        && !name.contains('\\')
        && !name.contains("..")
        && (name.ends_with(".json") || name == crate::store::SQLITE_FILE)
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-')
}

/// §9: validate a backup zip. Must contain `manifest.json` + only
/// allowed `.json` filenames, and the manifest's file list must match
/// the zip's entries exactly (names + sizes).
pub fn validate_backup_zip(bytes: &[u8]) -> Result<BackupManifest> {
    if bytes.len() as u64 > MAX_UNCOMPRESSED_BYTES {
        bail!(crate::i18n::t("backup.err_zip_too_large"));
    }
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context(crate::i18n::t("backup.err_not_zip"))?;
    let mut names: Vec<String> = vec![];
    let mut total: u64 = 0;
    for i in 0..archive.len() {
        let f = archive.by_index(i)?;
        let name = f.name().to_string();
        if f.is_dir() || name.ends_with('/') {
            bail!(crate::i18n::tf("backup.err_zip_dir_entry", &[("name", &name)]));
        }
        // v0.0.49 (item 8): exempt media (usage-video.mp4) in an
        // OLD backup zip is allowed by name and simply ignored —
        // it is not dataset, so it takes no part in the manifest
        // comparison below. Any OTHER disallowed name still
        // refuses the whole backup.
        if is_restore_exempt(&name) {
            continue;
        }
        if name != "manifest.json" && !allowed_restore_name(&name) {
            bail!(crate::i18n::tf("backup.err_zip_bad_file", &[("name", &name)]));
        }
        total += f.size();
        if total > MAX_UNCOMPRESSED_BYTES {
            bail!(crate::i18n::t("backup.err_zip_too_large_uncompressed"));
        }
        names.push(name);
    }
    if !names.contains(&"manifest.json".to_string()) {
        bail!(crate::i18n::t("backup.err_zip_no_manifest"));
    }
    let mut manifest_file = archive.by_name("manifest.json")?;
    let mut buf = Vec::new();
    manifest_file.read_to_end(&mut buf)?;
    drop(manifest_file);
    let manifest: BackupManifest =
        serde_json::from_slice(&buf).context(crate::i18n::t("backup.err_manifest_json"))?;
    // v0.0.49: an old manifest may itself LIST the exempt
    // video (backups written before the data_files exclusion
    // swept it in) — exempt names are filtered from BOTH sides
    // of the comparison, and from the size check.
    let mut listed: Vec<String> = manifest
        .files
        .iter()
        .map(|f| f.name.clone())
        .filter(|n| !is_restore_exempt(n))
        .collect();
    listed.sort();
    let mut in_zip: Vec<String> = names.into_iter().filter(|n| n != "manifest.json").collect();
    in_zip.sort();
    if listed != in_zip {
        bail!(crate::i18n::t("backup.err_manifest_mismatch_zip"));
    }
    for f in &manifest.files {
        if is_restore_exempt(&f.name) {
            continue;
        }
        let entry = archive.by_name(&f.name)?;
        if entry.size() != f.size {
            bail!(crate::i18n::tf("backup.err_manifest_size_zip", &[("name", &f.name)]));
        }
    }
    Ok(manifest)
}

/// §6/§10 restore from a FOLDER backup: validate the folder's
/// manifest + contents the same way a zip is validated (only allowed
/// `.json` names, manifest list must match the folder exactly, sizes
/// must match), snapshot the CURRENT state first, then copy the files
/// back into `data/`. Returns the restored file names AND the path
/// of the safety snapshot taken first (v0.0.41: the store stamps
/// that snapshot's manifest with the restore's description, so the
/// History page gains an entry that describes the restore itself).
///
/// Handlers must call this through `JsonFileStore::restore_backup_folder`
/// (store.rs), which serialises the restore with the store's write
/// lock — calling this directly races a concurrent store `update()`.
pub fn restore_backup_folder(data_dir: &Path, name: &str) -> Result<(Vec<String>, PathBuf)> {
    let path = backups_dir(data_dir).join(name);
    let (manifest, _contents) = read_folder(&path)?;
    // Same validation as validate_backup_zip, against the folder's
    // actual entries instead of a zip's.
    let mut in_folder: Vec<String> = vec![];
    let mut total: u64 = 0;
    for entry in fs::read_dir(&path)? {
        let entry = entry?;
        let fname = entry.file_name().to_string_lossy().into_owned();
        if fname == "manifest.json" {
            continue;
        }
        if !entry.file_type()?.is_file() {
            bail!(crate::i18n::tf("backup.err_folder_dir_entry", &[("name", &fname)]));
        }
        // v0.0.49 (item 8): exempt media (usage-video.mp4) in
        // an OLD backup folder is allowed by name and ignored —
        // old backups contain it because backup creation used
        // to sweep it in, and they must restore. Any OTHER
        // disallowed file still refuses the whole restore
        // with the protective error, before anything changes.
        if is_restore_exempt(&fname) {
            continue;
        }
        if !allowed_restore_name(&fname) {
            bail!(crate::i18n::tf("backup.err_folder_bad_file", &[("name", &fname)]));
        }
        total += entry.metadata()?.len();
        if total > MAX_UNCOMPRESSED_BYTES {
            bail!(crate::i18n::t("backup.err_folder_too_large"));
        }
        in_folder.push(fname);
    }
    // v0.0.49: an old manifest may itself list the exempt
    // video — it is filtered from the comparison, the size
    // check and the restore loop (the video is never written
    // back as dataset; the live copy in the data dir stays).
    let mut listed: Vec<String> = manifest
        .files
        .iter()
        .map(|f| f.name.clone())
        .filter(|n| !is_restore_exempt(n))
        .collect();
    listed.sort();
    in_folder.sort();
    if listed != in_folder {
        bail!(crate::i18n::t("backup.err_manifest_mismatch_folder"));
    }
    for f in &manifest.files {
        if is_restore_exempt(&f.name) {
            continue;
        }
        let size = fs::metadata(path.join(&f.name))?.len();
        if size != f.size {
            bail!(crate::i18n::tf("backup.err_manifest_size_folder", &[("name", &f.name)]));
        }
    }
    let safety = snapshot_system(data_dir)
        .context(crate::i18n::t("backup.err_snapshot_before_restore"))?;
    let mut restored: Vec<String> = vec![];
    for file in &manifest.files {
        if is_restore_exempt(&file.name) {
            continue;
        }
        let buf = fs::read(path.join(&file.name))?;
        let dest = data_dir.join(&file.name);
        // v0.0.64 (item 6): durable atomic write (fsync + rename).
        crate::store::write_atomic(&dest, &buf)?;
        restored.push(file.name.clone());
    }
    // v0.0.30: a restore is a destructive act — log what came back.
    // (store.rs logs the same restore at the store level with the
    // backup's name; this line names the files, so the two lines
    // together answer "what did that restore do".)
    tracing::info!("[backup] restored folder {}: {}", path.display(), restored.join(", "));
    Ok((restored, safety))
}
///
/// Handlers must call this through `JsonFileStore::restore_backup_zip`
/// (store.rs), which serialises the restore with the store's write
/// lock — calling this directly races a concurrent store `update()`.
/// Returns the restored file names AND the safety snapshot's path
/// (see `restore_backup_folder`).
pub fn restore_backup(data_dir: &Path, bytes: &[u8]) -> Result<(Vec<String>, PathBuf)> {
    let manifest = validate_backup_zip(bytes)?;
    let safety = snapshot_system(data_dir)
        .context(crate::i18n::t("backup.err_snapshot_before_restore"))?;
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context(crate::i18n::t("backup.err_not_zip"))?;
    let mut restored: Vec<String> = vec![];
    for file in &manifest.files {
        // v0.0.49: exempt media listed by an old manifest is
        // never written back as dataset.
        if is_restore_exempt(&file.name) {
            continue;
        }
        let mut entry = archive.by_name(&file.name)?;
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf)?;
        drop(entry);
        let dest = data_dir.join(&file.name);
        // v0.0.64 (item 6): durable atomic write (fsync + rename).
        crate::store::write_atomic(&dest, &buf)?;
        restored.push(file.name.clone());
    }
    // v0.0.30: same as the folder restore above — a restore is a
    // destructive act, log what came back.
    tracing::info!("[backup] restored zip: {}", restored.join(", "));
    Ok((restored, safety))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static N: AtomicUsize = AtomicUsize::new(0);

    fn tmp_data() -> PathBuf {
        let n = N.fetch_add(1, Ordering::SeqCst);
        let d = std::env::temp_dir().join(format!("eu-backup-test-{}-{}", std::process::id(), n));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn write(d: &Path, name: &str, text: &str) {
        fs::write(d.join(name), text).unwrap();
    }

    #[test]
    fn roundtrip_and_minidiff() {
        let d = tmp_data();
        write(&d, "a.json", "{\n  \"x\": 1\n}\n");
        write(&d, "b.json", "hello\n");
        let (bytes, m) = download_zip(&d).unwrap();
        assert_eq!(m.files.len(), 2);
        assert!(m.minidiff.is_empty()); // no previous backup yet
        validate_backup_zip(&bytes).unwrap();
        // A system snapshot, then a change, then another snapshot:
        // the second manifest's minidiff names the changed line.
        // Snapshots are FOLDERS now (v3.3 §6), named
        // yyyymmdd-hhmmss-millisecond.
        let p1 = snapshot_system(&d).unwrap();
        assert!(p1.is_dir());
        let name1 = p1.file_name().unwrap().to_string_lossy().into_owned();
        assert_eq!(name1.len(), 19, "stamp is 8+1+6+1+3 chars: {name1}");
        assert_eq!(&name1[8..9], "-");
        assert_eq!(&name1[15..16], "-");
        assert!(name1[..8].chars().all(|c| c.is_ascii_digit()));
        assert!(p1.join("manifest.json").exists());
        write(&d, "a.json", "{\n  \"x\": 1,\n  \"y\": 2\n}\n");
        let p = snapshot_system(&d).unwrap();
        assert!(p.exists());
        let entries = list_backups(&d);
        assert_eq!(entries.len(), 2);
        assert!(entries.iter().all(|e| e.is_folder));
        assert_eq!(entries[0].file_count, 2);
        // v0.0.51 (item 2): a snapshot now leaves
        // `snapshot_system` already stamped — described, with
        // its minidiff recomputed snapshot-vs-live (empty at
        // birth: the snapshot IS the live state). The old
        // prev-backup minidiff is gone on purpose: it made
        // unstamped snapshots narrate earlier changes (a pin
        // toggle) under a "No description" heading. The
        // minidiff machinery itself is unchanged — a re-stamp
        // against another state still names the changed line.
        assert_eq!(entries[0].description.en(), "System snapshot taken.");
        assert!(entries[0].minidiff.is_empty(), "exact snapshot minidiff is empty: {:?}", entries[0].minidiff);
        let after_texts = vec![
            ("a.json".to_string(), fs::read_to_string(p.join("a.json")).unwrap()),
            ("b.json".to_string(), fs::read_to_string(p.join("b.json")).unwrap()),
        ];
        retcon_manifest(&p1, &crate::describe::HistoryText::plain("test change"), "before", &after_texts).unwrap();
        let entries = list_backups(&d);
        assert!(entries[1].minidiff.iter().any(|l| l.contains("a.json") && l.contains("y")));
        // Restore the first backup (a folder): a.json goes back, and
        // the restore itself snapshots the pre-restore state first
        // (3 backups now).
        let (restored, _safety) = restore_backup_folder(&d, &entries[1].name).unwrap();
        assert_eq!(restored, vec!["a.json".to_string(), "b.json".to_string()]);
        assert!(fs::read_to_string(d.join("a.json")).unwrap().contains("\"x\": 1"));
        assert!(!fs::read_to_string(d.join("a.json")).unwrap().contains("\"y\""));
        assert_eq!(list_backups(&d).len(), 3);
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn validate_refuses_anything_else() {
        let d = tmp_data();
        write(&d, "a.json", "{}\n");
        let (bytes, _) = download_zip(&d).unwrap();
        validate_backup_zip(&bytes).unwrap();
        // A zip with a stray .txt file is refused.
        let mut w = ZipWriter::new(Cursor::new(Vec::new()));
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        let manifest = serde_json::json!({"app_version":"3.2.0","timestamp":"2026-11-21T00:00:00Z","files":[{"name":"evil.txt","size":1,"mtime_secs":0,"mtime_nanos":0}],"minidiff":[]});
        w.start_file("manifest.json", opts).unwrap();
        w.write_all(serde_json::to_string(&manifest).unwrap().as_bytes()).unwrap();
        w.start_file("evil.txt", opts).unwrap();
        w.write_all(b"x").unwrap();
        let bad = w.finish().unwrap().into_inner();
        assert!(validate_backup_zip(&bad).is_err());
        // A zip with no manifest at all is refused.
        let mut w = ZipWriter::new(Cursor::new(Vec::new()));
        w.start_file("a.json", opts).unwrap();
        w.write_all(b"{}").unwrap();
        let bad = w.finish().unwrap().into_inner();
        assert!(validate_backup_zip(&bad).is_err());
        // A traversal name is refused.
        let mut w = ZipWriter::new(Cursor::new(Vec::new()));
        let manifest = serde_json::json!({"app_version":"3.2.0","timestamp":"2026-11-21T00:00:00Z","files":[{"name":"../evil.json","size":1,"mtime_secs":0,"mtime_nanos":0}],"minidiff":[]});
        w.start_file("manifest.json", opts).unwrap();
        w.write_all(serde_json::to_string(&manifest).unwrap().as_bytes()).unwrap();
        w.start_file("../evil.json", opts).unwrap();
        w.write_all(b"x").unwrap();
        let bad = w.finish().unwrap().into_inner();
        assert!(validate_backup_zip(&bad).is_err());
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.49 (item 8): usage-video.mp4 is data-dir media, not
    /// backup data. (1) A fresh snapshot never contains it.
    /// (2) An OLD backup folder that DOES contain it (and whose
    /// manifest lists it, as pre-v0.0.49 backups did) restores
    /// successfully. (3) A backup folder with a genuinely
    /// disallowed file still fails, and changes nothing.
    /// (4) The same exemption holds for zips.
    #[test]
    fn usage_video_exempt_from_backup_and_restore() {
        let d = tmp_data();
        write(&d, "admindash4.json", "{\"x\": 1}\n");
        write(&d, "usage-video.mp4", "not a real video");
        // (1) fresh backups exclude the video.
        let names: Vec<String> = data_files(&d).iter().map(|p| p.file_name().unwrap().to_string_lossy().into_owned()).collect();
        assert_eq!(names, vec!["admindash4.json".to_string()], "data_files excludes the video: {names:?}");
        let p = snapshot_system(&d).unwrap();
        assert!(!p.join("usage-video.mp4").exists(), "fresh snapshot folder has no video");
        let (zip_bytes, m) = download_zip(&d).unwrap();
        assert!(m.files.iter().all(|f| f.name != "usage-video.mp4"), "download zip manifest excludes the video");
        validate_backup_zip(&zip_bytes).unwrap();

        // (2) an old-style folder backup WITH the video restores.
        write(&d, "admindash4.json", "{\"x\": 2}\n");
        let old_dir = backups_dir(&d).join("20260101-000000-000");
        fs::create_dir_all(&old_dir).unwrap();
        let payload = "{\"x\": 1}\n";
        fs::write(old_dir.join("admindash4.json"), payload).unwrap();
        fs::write(old_dir.join("usage-video.mp4"), "not a real video").unwrap();
        let manifest = serde_json::json!({
            "app_version": "0.0.48", "timestamp": "2026-01-01T00:00:00Z",
            "files": [
                {"name": "admindash4.json", "size": payload.len(), "mtime_secs": 0, "mtime_nanos": 0},
                {"name": "usage-video.mp4", "size": 15, "mtime_secs": 0, "mtime_nanos": 0}
            ],
            "minidiff": []
        });
        fs::write(old_dir.join("manifest.json"), serde_json::to_string(&manifest).unwrap()).unwrap();
        let (restored, _safety) = restore_backup_folder(&d, "20260101-000000-000").unwrap();
        assert_eq!(restored, vec!["admindash4.json".to_string()], "only the dataset file is restored");
        assert!(fs::read_to_string(d.join("admindash4.json")).unwrap().contains("\"x\": 1"), "restore applied the backup payload");
        assert_eq!(fs::read_to_string(d.join("usage-video.mp4")).unwrap(), "not a real video", "the live video file is untouched");

        // (3) a genuinely disallowed file still refuses, changing nothing.
        let bad_dir = backups_dir(&d).join("20260102-000000-000");
        fs::create_dir_all(&bad_dir).unwrap();
        fs::write(bad_dir.join("admindash4.json"), payload).unwrap();
        fs::write(bad_dir.join("evil.txt"), "x").unwrap();
        fs::write(bad_dir.join("manifest.json"), serde_json::to_string(&manifest).unwrap()).unwrap();
        let before = fs::read_to_string(d.join("admindash4.json")).unwrap();
        let err = restore_backup_folder(&d, "20260102-000000-000").unwrap_err();
        assert!(format!("{err}").contains("evil.txt"), "the protective error names the disallowed file: {err}");
        assert_eq!(fs::read_to_string(d.join("admindash4.json")).unwrap(), before, "a refused restore changes nothing");

        // (4) a zip carrying the video validates + restores.
        let mut w = ZipWriter::new(Cursor::new(Vec::new()));
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        w.start_file("manifest.json", opts).unwrap();
        w.write_all(serde_json::to_string(&manifest).unwrap().as_bytes()).unwrap();
        w.start_file("admindash4.json", opts).unwrap();
        w.write_all(payload.as_bytes()).unwrap();
        w.start_file("usage-video.mp4", opts).unwrap();
        w.write_all(b"not a real video").unwrap();
        let zip = w.finish().unwrap().into_inner();
        validate_backup_zip(&zip).unwrap();
        let (restored, _safety) = restore_backup(&d, &zip).unwrap();
        assert_eq!(restored, vec!["admindash4.json".to_string()]);
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn minidiff_is_capped() {
        let prev: HashMap<String, String> =
            [("a.json".to_string(), (0..30).map(|i| format!("old {i}")).collect::<Vec<_>>().join("\n"))]
                .into_iter()
                .collect();
        let cur = vec![(
            "a.json".to_string(),
            (0..30).map(|i| format!("new {i}")).collect::<Vec<_>>().join("\n"),
        )];
        let diff = compute_minidiff(&prev, &cur);
        assert_eq!(diff.len(), 5); // ≤5 lines per file
    }

    #[test]
    fn legacy_zip_still_listed_and_restorable() {
        // A v3.2-style .zip sitting next to v3.3 folders must still
        // be listed and restorable (§6 back-compat).
        let d = tmp_data();
        write(&d, "a.json", "{\n  \"x\": 1\n}\n");
        let (bytes, _) = download_zip(&d).unwrap();
        let dir = backups_dir(&d);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("20260101_000000_000.zip"), &bytes).unwrap();
        // One folder snapshot on top.
        write(&d, "a.json", "{\n  \"x\": 2\n}\n");
        snapshot_system(&d).unwrap();
        let entries = list_backups(&d);
        assert_eq!(entries.len(), 2);
        assert!(entries.iter().any(|e| !e.is_folder && e.name.ends_with(".zip")));
        assert!(entries.iter().any(|e| e.is_folder));
        // Restoring the legacy zip brings a.json back to x=1.
        let legacy = entries.iter().find(|e| !e.is_folder).unwrap();
        let zip_bytes = fs::read(dir.join(&legacy.name)).unwrap();
        let (restored, _safety) = restore_backup(&d, &zip_bytes).unwrap();
        assert_eq!(restored, vec!["a.json".to_string()]);
        assert!(fs::read_to_string(d.join("a.json")).unwrap().contains("\"x\": 1"));
        let _ = fs::remove_dir_all(&d);
    }

    fn fake_folder(dir: &Path, name: &str, timestamp: &str) {
        let p = dir.join(name);
        fs::create_dir_all(&p).unwrap();
        let manifest = serde_json::json!({"app_version":"3.3.0","timestamp":timestamp,"files":[],"minidiff":[]});
        fs::write(p.join("manifest.json"), serde_json::to_string(&manifest).unwrap()).unwrap();
    }

    #[test]
    fn prune_keeps_newest_100_across_both_kinds() {
        let d = tmp_data();
        let dir = backups_dir(&d);
        fs::create_dir_all(&dir).unwrap();
        // 60 folders + 45 legacy zips (105 total, mixed kinds).
        for i in 0..60 {
            fake_folder(&dir, &format!("20260101-0000{i:02}-000"), &format!("2026-01-01T00:00:{i:02}Z"));
        }
        for i in 0..45 {
            // A minimal valid zip: manifest only.
            let mut w = ZipWriter::new(Cursor::new(Vec::new()));
            let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
            let manifest = serde_json::json!({"app_version":"3.2.0","timestamp":format!("2026-01-02T00:00:{i:02}Z"),"files":[],"minidiff":[]});
            w.start_file("manifest.json", opts).unwrap();
            w.write_all(serde_json::to_string(&manifest).unwrap().as_bytes()).unwrap();
            let bytes = w.finish().unwrap().into_inner();
            fs::write(dir.join(format!("20260102_0000{i:02}_000.zip")), bytes).unwrap();
        }
        prune_backups(&d, 100).unwrap();
        let left = fs::read_dir(&dir).unwrap().count();
        assert_eq!(left, 100);
        // The 5 oldest (the first 5 folders, 00:00:00–00:00:04 on
        // Jan 1) are gone; the newest zip survives.
        assert!(!dir.join("20260101-000000-000").exists());
        assert!(!dir.join("20260101-000004-000").exists());
        assert!(dir.join("20260101-000005-000").exists());
        assert!(dir.join("20260102_000044_000.zip").exists());
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn delete_backup_removes_one_and_writes_no_new_backup() {
        // §6 (v3.4): deleting a backup removes exactly that entry
        // and must NOT snapshot the current state first — the count
        // drops by one, not stays the same (a snapshot would add
        // one back).
        let d = tmp_data();
        write(&d, "a.json", "{}\n");
        let p1 = snapshot_system(&d).unwrap();
        let name1 = p1.file_name().unwrap().to_string_lossy().into_owned();
        write(&d, "a.json", "{\"x\": 1}\n");
        let p2 = snapshot_system(&d).unwrap();
        let name2 = p2.file_name().unwrap().to_string_lossy().into_owned();
        assert_eq!(list_backups(&d).len(), 2);
        delete_backup(&d, &name1).unwrap();
        let left = list_backups(&d);
        assert_eq!(left.len(), 1);
        assert_eq!(left[0].name, name2);
        assert!(!backups_dir(&d).join(&name1).exists());
        // A traversal name is refused, and a missing name 404s
        // (as an error, not a silent no-op).
        assert!(delete_backup(&d, "../evil").is_err());
        assert!(delete_backup(&d, "no-such-backup").is_err());
        assert!(delete_backup(&d, "20260101-000000-000.zip").is_err());
        // Deleting the last one leaves an empty list, still no
        // new backup written.
        delete_backup(&d, &name2).unwrap();
        assert!(list_backups(&d).is_empty());
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn backup_zip_bytes_roundtrips_folder_and_zip() {
        // §6 (v3.4): Download zips a folder backup into a zip that
        // validates, and serves a legacy zip back byte-for-byte.
        let d = tmp_data();
        write(&d, "a.json", "{\n  \"x\": 1\n}\n");
        let p = snapshot_system(&d).unwrap();
        let folder_name = p.file_name().unwrap().to_string_lossy().into_owned();
        let (bytes, filename) = backup_zip_bytes(&d, &folder_name).unwrap();
        assert!(filename.ends_with(".zip"));
        assert!(filename.contains(&folder_name));
        validate_backup_zip(&bytes).unwrap();
        // Legacy zip: same bytes back, same name.
        let (orig, _) = download_zip(&d).unwrap();
        let dir = backups_dir(&d);
        fs::write(dir.join("20260101_000000_000.zip"), &orig).unwrap();
        let (back, name) = backup_zip_bytes(&d, "20260101_000000_000.zip").unwrap();
        assert_eq!(back, orig);
        assert_eq!(name, "20260101_000000_000.zip");
        // Traversal / missing names are refused.
        assert!(backup_zip_bytes(&d, "../evil.zip").is_err());
        assert!(backup_zip_bytes(&d, "no-such.zip").is_err());
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.52 (item 6) — the standing NODE FIELD-MATRIX
    /// guard: a node with EVERY field populated (site tree
    /// and My Bookmarks, incl. children and an unknown
    /// forward-compat key in `extra`) must come back
    /// field-identical through (a) snapshot → restore folder
    /// and (b) ZIP download → restore, and must survive the
    /// Node struct round-trip (serialize → deserialize →
    /// serialize) without losing a field. If a future change
    /// drops or renames a node field anywhere on the
    /// create → backup → restore path, this test fails.
    #[test]
    fn node_field_matrix_survives_backup_restore_and_zip() {
        use crate::model::{Node, NodeKind};
        // One node with every field set to a non-default
        // value. `extra` carries an unknown key on purpose:
        // forward-compatible fields must ride along too.
        let mut full = Node::new("Matrix Node");
        full.id = "matrix01".into();
        full.kind = NodeKind::Link;
        full.url = Some("https://matrix.example:8443/ui".into());
        full.new_window = false;
        full.open_in_iframe = true;
        full.in_navbar = false;
        full.in_cards = false;
        full.tags = vec!["matrix".into(), "audit".into()];
        full.keywords = vec!["mx".into(), "fieldmatrix".into()];
        full.comments = "matrix comment".into();
        full.secret = "matrixuser/matrixpass".into();
        full.icon = Some("server".into());
        full.custom_icon = Some("/uploads/icons/matrix.png".into());
        full.widget_id = Some("matrixwidget".into());
        full.html = "<p>matrix</p>".into();
        full.css = ".mx { color: red; }".into();
        full.js = "console.log('matrix');".into();
        full.updated_at = "2026-12-07T01:02:03Z".into();
        full.is_new = true;
        full.new_set_at = "2026-12-07T00:00:00Z".into();
        full.new_duration_hours = 72;
        full.extra.insert("matrix_extra".into(), serde_json::json!({"nested": true, "n": 42}));
        let mut child = Node::new("Matrix Child");
        child.id = "matrix02".into();
        child.url = Some("https://child.example/".into());
        child.open_in_iframe = true;
        full.children = vec![child];

        let full_json = serde_json::to_value(&full).unwrap();
        let data = serde_json::json!({
            "schema_version": crate::schema::current_version(crate::schema::AD4_STEPS),
            "tree": { "nodes": [full_json.clone()] },
            "admin_bookmarks": { "lists": [{
                "id": "default", "username": "alice", "name": "My Bookmarks",
                "nodes": [full_json.clone()],
            }]},
        });
        let original = serde_json::to_string(&data).unwrap();

        // Extract the two matrix nodes from a parsed data
        // file and demand canonical-JSON identity with the
        // original, field by field (the failure message
        // names the first differing field).
        let assert_matrix = |text: &str, stage: &str| {
            let v: serde_json::Value = serde_json::from_str(text).unwrap();
            for (where_, node) in [
                ("site tree", &v["tree"]["nodes"][0]),
                ("My Bookmarks", &v["admin_bookmarks"]["lists"][0]["nodes"][0]),
            ] {
                let want = full_json.as_object().unwrap();
                let got = node.as_object().unwrap();
                for (k, wv) in want {
                    assert_eq!(got.get(k), Some(wv), "{stage}: {where_} node field `{k}` changed");
                }
                assert_eq!(got.len(), want.len(), "{stage}: {where_} node gained/lost fields: {got:?}");
                // The struct round-trip: deserialize → the
                // typed fields → serialize must be identical.
                let typed: Node = serde_json::from_value(node.clone()).unwrap();
                assert!(typed.open_in_iframe, "{stage}: {where_} open_in_iframe lost in struct");
                assert_eq!(typed.children.len(), 1, "{stage}: {where_} child lost");
                assert!(typed.children[0].open_in_iframe, "{stage}: {where_} child open_in_iframe lost");
                assert_eq!(
                    serde_json::to_value(&typed).unwrap(),
                    *node,
                    "{stage}: {where_} node changed across the struct round-trip"
                );
            }
        };

        let d = tmp_data();
        write(&d, "admindash4.json", &original);
        // (a) snapshot → wipe → restore folder.
        let snap = snapshot_system(&d).unwrap();
        let snap_name = snap.file_name().unwrap().to_string_lossy().into_owned();
        write(&d, "admindash4.json", "{\"schema_version\": 30}\n");
        restore_backup_folder(&d, &snap_name).unwrap();
        assert_matrix(&fs::read_to_string(d.join("admindash4.json")).unwrap(), "folder restore");
        // (b) ZIP download → wipe → restore ZIP bytes.
        let (zip_bytes, _manifest) = download_zip(&d).unwrap();
        write(&d, "admindash4.json", "{\"schema_version\": 30}\n");
        restore_backup(&d, &zip_bytes).unwrap();
        assert_matrix(&fs::read_to_string(d.join("admindash4.json")).unwrap(), "zip restore");
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn list_backups_carries_app_version() {
        // §6 (v3.4): every row knows which app version wrote it.
        let d = tmp_data();
        write(&d, "a.json", "{}\n");
        snapshot_system(&d).unwrap();
        let entries = list_backups(&d);
        assert_eq!(entries.len(), 1);
        assert!(!entries[0].app_version.is_empty());
        assert_eq!(entries[0].app_version, env!("EU_VERSION"));
        let _ = fs::remove_dir_all(&d);
    }
}








