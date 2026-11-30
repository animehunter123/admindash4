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
pub fn data_files(data_dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(data_dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            let ok = e.file_type().map(|t| t.is_file()).unwrap_or(false)
                && !p.file_name().map(|n| n.to_string_lossy().ends_with(".tmp")).unwrap_or(false)
                && p.file_name().map(|n| n != "widget-history.json").unwrap_or(false);
            ok.then_some(p)
        })
        .collect();
    v.sort();
    v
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
                out.push(format!("{name}: new file ({n} lines)"));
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
                    out.push(format!("{name}: changed"));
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
            out.push(format!("{name}: removed"));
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
    let current_text: Vec<(String, String)> = files
        .iter()
        .map(|(n, b, _)| (n.clone(), String::from_utf8_lossy(b).into_owned()))
        .collect();
    let minidiff = match prev {
        Some((_, prev_contents)) => compute_minidiff(prev_contents, &current_text),
        None => vec![],
    };
    let manifest = BackupManifest {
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
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context("not a valid zip file")?;
    let mut manifest: Option<BackupManifest> = None;
    let mut contents: HashMap<String, String> = HashMap::new();
    for i in 0..archive.len() {
        let mut f = archive.by_index(i)?;
        let name = f.name().to_string();
        let mut buf = Vec::new();
        f.read_to_end(&mut buf)?;
        if name == "manifest.json" {
            manifest = Some(serde_json::from_slice(&buf).context("manifest.json is not valid JSON")?);
        } else {
            contents.insert(name, String::from_utf8_lossy(&buf).into_owned());
        }
    }
    let manifest = manifest.ok_or_else(|| anyhow!("backup zip has no manifest.json"))?;
    Ok((manifest, contents))
}

/// Read a backup FOLDER's manifest + its data files' contents (as
/// text, lossy — binary files simply never diff line-by-line).
fn read_folder(path: &Path) -> Result<(BackupManifest, HashMap<String, String>)> {
    let manifest_bytes =
        fs::read(path.join("manifest.json")).context("folder backup has no manifest.json")?;
    let manifest: BackupManifest =
        serde_json::from_slice(&manifest_bytes).context("manifest.json is not valid JSON")?;
    let mut contents: HashMap<String, String> = HashMap::new();
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let p = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        if name == "manifest.json" || !entry.file_type()?.is_file() {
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
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context("not a valid zip file")?;
    let mut f = archive.by_name("manifest.json").context("backup zip has no manifest.json")?;
    let mut buf = Vec::new();
    f.read_to_end(&mut buf)?;
    let manifest: BackupManifest =
        serde_json::from_slice(&buf).context("manifest.json is not valid JSON")?;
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
fn write_folder(dest: &Path, files: &[(String, Vec<u8>, ManifestFile)], manifest: &BackupManifest) -> Result<()> {
    fs::create_dir_all(dest)?;
    let manifest_json = serde_json::to_string_pretty(manifest)?;
    fs::write(dest.join("manifest.json"), manifest_json)?;
    for (name, bytes, _) in files {
        fs::write(dest.join(name), bytes)?;
    }
    Ok(())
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
    prune_backups(data_dir, BACKUP_KEEP)?;
    // v0.0.30: one INFO line per snapshot — this fires on every
    // store mutation, so at info level the log shows the backup
    // cadence (and a runaway mutation loop is visible as a runaway
    // backup loop). The file count comes from the manifest.
    tracing::info!("[backup] snapshot {} ({} file(s))", dest.display(), manifest.files.len());
    Ok(dest)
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
        fs::remove_dir_all(&path).with_context(|| format!("could not delete backup {name}"))?;
    } else if path.is_file() && name.ends_with(".zip") {
        fs::remove_file(&path).with_context(|| format!("could not delete backup {name}"))?;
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
                (e.file_type().map(|t| t.is_file()).unwrap_or(false)).then_some(n)
            })
            .collect();
        entries.sort();
        if !entries.contains(&"manifest.json".to_string()) {
            bail!("backup folder has no manifest.json");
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
/// (no `/`, `\` or `..`) ending in `.json`. Directories, absolute
/// paths and any other extension are refused — a backup must never be
/// a way to write outside `data/` or to smuggle in an executable.
/// (When SQLite arrives, `.db` joins this allowlist — one line here —
/// and the rest of the module already snapshots it.)
/// A temp file name unique to this process + restore, so a restore
/// racing a store write can never share (and corrupt) one temp file
/// (v0.0.6: the old fixed `admindash4.json.tmp` was shared by every
/// writer — see `store.rs::tmp_path`). Ends in `.tmp` so
/// `data_files` keeps skipping a leftover after a crash.
fn restore_tmp_path(dest: &Path) -> PathBuf {
    static N: AtomicU64 = AtomicU64::new(0);
    let n = N.fetch_add(1, Ordering::SeqCst);
    let name = dest
        .file_name()
        .map(|f| f.to_string_lossy().into_owned())
        .unwrap_or_default();
    dest.with_file_name(format!("{name}.{}-{n}.tmp", std::process::id()))
}

fn allowed_restore_name(name: &str) -> bool {
    !name.is_empty()
        && name != "manifest.json"
        && !name.contains('/')
        && !name.contains('\\')
        && !name.contains("..")
        && name.ends_with(".json")
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-')
}

/// §9: validate a backup zip. Must contain `manifest.json` + only
/// allowed `.json` filenames, and the manifest's file list must match
/// the zip's entries exactly (names + sizes).
pub fn validate_backup_zip(bytes: &[u8]) -> Result<BackupManifest> {
    if bytes.len() as u64 > MAX_UNCOMPRESSED_BYTES {
        bail!("backup zip is too large (over 100 MB)");
    }
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context("not a valid zip file")?;
    let mut names: Vec<String> = vec![];
    let mut total: u64 = 0;
    for i in 0..archive.len() {
        let f = archive.by_index(i)?;
        let name = f.name().to_string();
        if f.is_dir() || name.ends_with('/') {
            bail!("backup zip contains a directory entry: {name}");
        }
        if name != "manifest.json" && !allowed_restore_name(&name) {
            bail!("backup zip contains a file that is not allowed: {name}");
        }
        total += f.size();
        if total > MAX_UNCOMPRESSED_BYTES {
            bail!("backup zip is too large (over 100 MB uncompressed)");
        }
        names.push(name);
    }
    if !names.contains(&"manifest.json".to_string()) {
        bail!("backup zip has no manifest.json");
    }
    let mut manifest_file = archive.by_name("manifest.json")?;
    let mut buf = Vec::new();
    manifest_file.read_to_end(&mut buf)?;
    drop(manifest_file);
    let manifest: BackupManifest =
        serde_json::from_slice(&buf).context("manifest.json is not valid JSON")?;
    let mut listed: Vec<String> = manifest.files.iter().map(|f| f.name.clone()).collect();
    listed.sort();
    let mut in_zip: Vec<String> = names.into_iter().filter(|n| n != "manifest.json").collect();
    in_zip.sort();
    if listed != in_zip {
        bail!("manifest.json file list does not match the files in the zip");
    }
    for f in &manifest.files {
        let entry = archive.by_name(&f.name)?;
        if entry.size() != f.size {
            bail!("manifest size for {} does not match the zip entry", f.name);
        }
    }
    Ok(manifest)
}

/// §6/§10 restore from a FOLDER backup: validate the folder's
/// manifest + contents the same way a zip is validated (only allowed
/// `.json` names, manifest list must match the folder exactly, sizes
/// must match), snapshot the CURRENT state first, then copy the files
/// back into `data/`. Returns the restored file names.
///
/// Handlers must call this through `JsonFileStore::restore_backup_folder`
/// (store.rs), which serialises the restore with the store's write
/// lock — calling this directly races a concurrent store `update()`.
pub fn restore_backup_folder(data_dir: &Path, name: &str) -> Result<Vec<String>> {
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
            bail!("backup folder contains a directory: {fname}");
        }
        if !allowed_restore_name(&fname) {
            bail!("backup folder contains a file that is not allowed: {fname}");
        }
        total += entry.metadata()?.len();
        if total > MAX_UNCOMPRESSED_BYTES {
            bail!("backup folder is too large (over 100 MB)");
        }
        in_folder.push(fname);
    }
    let mut listed: Vec<String> = manifest.files.iter().map(|f| f.name.clone()).collect();
    listed.sort();
    in_folder.sort();
    if listed != in_folder {
        bail!("manifest.json file list does not match the files in the backup folder");
    }
    for f in &manifest.files {
        let size = fs::metadata(path.join(&f.name))?.len();
        if size != f.size {
            bail!("manifest size for {} does not match the backup folder", f.name);
        }
    }
    snapshot_system(data_dir).context("could not snapshot the current state before restoring")?;
    let mut restored: Vec<String> = vec![];
    for file in &manifest.files {
        let buf = fs::read(path.join(&file.name))?;
        let dest = data_dir.join(&file.name);
        let tmp = restore_tmp_path(&dest);
        fs::write(&tmp, &buf)?;
        if fs::rename(&tmp, &dest).is_err() {
            // e.g. a single file bind-mounted into Docker cannot be
            // replaced; write in place (same fallback as store.rs).
            fs::write(&dest, &buf)?;
            let _ = fs::remove_file(&tmp);
        }
        restored.push(file.name.clone());
    }
    // v0.0.30: a restore is a destructive act — log what came back.
    // (store.rs logs the same restore at the store level with the
    // backup's name; this line names the files, so the two lines
    // together answer "what did that restore do".)
    tracing::info!("[backup] restored folder {}: {}", path.display(), restored.join(", "));
    Ok(restored)
}
///
/// Handlers must call this through `JsonFileStore::restore_backup_zip`
/// (store.rs), which serialises the restore with the store's write
/// lock — calling this directly races a concurrent store `update()`.
pub fn restore_backup(data_dir: &Path, bytes: &[u8]) -> Result<Vec<String>> {
    let manifest = validate_backup_zip(bytes)?;
    snapshot_system(data_dir).context("could not snapshot the current state before restoring")?;
    let mut archive = ZipArchive::new(Cursor::new(bytes)).context("not a valid zip file")?;
    let mut restored: Vec<String> = vec![];
    for file in &manifest.files {
        let mut entry = archive.by_name(&file.name)?;
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf)?;
        drop(entry);
        let dest = data_dir.join(&file.name);
        let tmp = restore_tmp_path(&dest);
        fs::write(&tmp, &buf)?;
        if fs::rename(&tmp, &dest).is_err() {
            // e.g. a single file bind-mounted into Docker cannot be
            // replaced; write in place (same fallback as store.rs).
            fs::write(&dest, &buf)?;
            let _ = fs::remove_file(&tmp);
        }
        restored.push(file.name.clone());
    }
    // v0.0.30: same as the folder restore above — a restore is a
    // destructive act, log what came back.
    tracing::info!("[backup] restored zip: {}", restored.join(", "));
    Ok(restored)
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
        assert!(entries[0].minidiff.iter().any(|l| l.contains("a.json") && l.contains("y")));
        // Restore the first backup (a folder): a.json goes back, and
        // the restore itself snapshots the pre-restore state first
        // (3 backups now).
        let restored = restore_backup_folder(&d, &entries[1].name).unwrap();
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
        let restored = restore_backup(&d, &zip_bytes).unwrap();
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




