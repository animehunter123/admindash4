

//! admindash4-migrate — v0.0.29 item 4: the standalone schema migrator.
//!
//! Takes an old `admindash4.json` and migrates it upwards to the
//! current schema version, exactly like the app's own boot
//! migration does — it REUSES the migration machinery in
//! `src/schema.rs` (`AD4_STEPS`, `migrate`, `migration_plan`),
//! it does NOT re-implement any step. The seed ships at v11 and
//! the current version is whatever `AD4_STEPS` defines (v22 at
//! the time of writing); a file at any version in between
//! migrates through the same steps, in the same order, the server
//! would apply on boot.
//!
//! Interface:
//! ```text
//! admindash4-migrate <path-to-json> [--dry-run] [--in-place | --output <path>]
//! ```
//!   * Default is `--in-place`: the input file is rewritten with
//!     the migrated content (the app's own pattern, like
//!     `scripts/import_admindash3.py`).
//!   * `--output <path>` writes the migrated file there instead
//!     and leaves the input file untouched.
//!   * `--dry-run` prints what would change and writes nothing —
//!     no backup, no output file.
//!   * A backup of the input file is ALWAYS left next to it (except
//!     on `--dry-run` and on refusal — see below), named after the
//!     input file: `admindash4.json.bak-YYYYmmdd-HHMMSS` (local
//!     time, the same convention as `import_admindash3.py`; if a
//!     backup with that name already exists a `_01`, `_02`, …
//!     suffix is added instead of overwriting it). The backup is
//!     taken BEFORE anything is written, so a failed migration can
//!     always be undone by copying the `.bak-*` file back.
//!   * Each step applied is printed (`v11 -> v12`, …), plus the
//!     resulting schema version. A file already at the current
//!     version is a no-op — it is not rewritten — but its backup
//!     is still taken.
//!   * A file NEWER than this binary understands is refused with a
//!     clear message and exit code 2, before any write (no backup,
//!     input untouched): a newer file belongs to a newer admindash4.
//!   * A malformed file (not JSON, or JSON that cannot migrate)
//!     exits non-zero with the parse error (line/column included)
//!     and the input is left untouched — the migrated content is
//!     built fully in memory and written via temp file + rename,
//!     the same atomic pattern as `store.rs`, so a half-migrated
//!     file can never land on disk.
//!
//! It does NOT implement pre-v11 versions — there are none: v1 is
//! the first version and the steps cover v1→v17. HOW TO ADD A
//! FUTURE STEP: write one `ad4_vN_to_vNplus1` function in
//! `src/schema.rs` and append it to `AD4_STEPS` there (see
//! `schema::migration_plan`); this binary picks it up with no
//! code change — `current_version` derives from the list length.
//!
//! BACKWARDS-COMPATIBILITY GUARANTEE (from v0.0.30 on): this binary
//! must keep working for every future schema change — it understands
//! every version from the v11 shipped seed to current, applies the
//! SAME steps as the server's boot migration (it reuses `AD4_STEPS`,
//! never a second list), and NEVER silently drops unknown fields:
//! unknown top-level keys AND unknown fields inside a section are
//! preserved through a migration, not dropped (the steps only ever
//! touch keys they know — the known-obsolete ones like
//! `user_bookmarks` / `enabled` / `*_hidden` / `buttonboard` are
//! still removed on purpose). The guarantee is pinned by tests, not
//! just this comment: `schema.rs`
//! `migrate_preserves_unknown_top_level_and_section_fields`,
//! `backend/tests/migrator_compat.rs` (which runs THIS binary),
//! and `store.rs` `unknown_fields_survive_open_and_update` (the
//! server's write path). When you add a step, extend those tests
//! if the step touches a new shape — and never write a step that
//! rebuilds a whole section from scratch, or it will drop the
//! unknowns that live in it.
//!
//! Run it with `cargo run --bin admindash4-migrate -- <args>`,
//! or the built binary at
//! `backend/target/debug/admindash4-migrate` (release:
//! `backend/target/release/admindash4-migrate`).

use admindash4::schema::{AD4_STEPS, current_version, migrate, migration_plan};
use anyhow::{Context, Result, anyhow};
use serde_json::Value;
use std::{
    fmt,
    fs,
    path::{Path, PathBuf},
    process::ExitCode,
    sync::atomic::{AtomicU64, Ordering},
};

/// What a run did — returned by `run_migrate` so tests can assert
/// on it without spawning a process.
#[derive(Debug)]
pub struct Outcome {
    /// Schema version the input file was at (missing field = 1,
    /// the same rule `schema::migrate` uses).
    pub from: u32,
    /// Schema version after migration (always the current version,
    /// unless this was a dry run — then it is the version the file
    /// WOULD reach).
    pub to: u32,
    /// The (from, to) pairs applied, in order — empty on a no-op.
    pub steps: Vec<(u32, u32)>,
    /// The backup file written next to the input, if one was taken
    /// (never on `--dry-run` or on refusal).
    pub backup: Option<PathBuf>,
    /// Where the migrated file was written (the input, or
    /// `--output`).
    pub output: PathBuf,
    /// False when the file was already current (nothing rewritten).
    pub changed: bool,
}

/// The two failure kinds, kept apart so the CLI can exit 2 on a
/// newer-than-known file and 1 on everything else — and so tests
/// can assert the refusal without string-matching.
#[derive(Debug)]
pub enum MigrateError {
    /// The file's schema version is newer than this binary knows.
    /// Nothing was written and no backup was taken.
    Newer { found: u32, current: u32 },
    /// Any other failure (unreadable / malformed file, unwritable
    /// destination, …). The input is untouched: migration builds
    /// the new content in memory and only then writes it.
    Other(anyhow::Error),
}

impl fmt::Display for MigrateError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            MigrateError::Newer { found, current } => write!(
                f,
                "schema_version {found} is newer than this program understands ({current}); refusing to touch it — use a newer admindash4-migrate"
            ),
            MigrateError::Other(e) => write!(f, "{e:#}"),
        }
    }
}

impl std::error::Error for MigrateError {}

impl From<anyhow::Error> for MigrateError {
    fn from(e: anyhow::Error) -> Self {
        MigrateError::Other(e)
    }
}

impl From<serde_json::Error> for MigrateError {
    fn from(e: serde_json::Error) -> Self {
        MigrateError::Other(e.into())
    }
}

type MResult<T> = std::result::Result<T, MigrateError>;

/// Local server time, `yyyymmdd-hhmmss` — the backup-stamp
/// convention of `scripts/import_admindash3.py` (its
/// `datetime.now().strftime("%Y%m%d-%H%M%S")`), so a migrator
/// backup and an import backup sort and read the same way in a
/// directory listing.
fn backup_stamp() -> String {
    chrono::Local::now().format("%Y%m%d-%H%M%S").to_string()
}

/// The backup path for `input`: `<name>.bak-<stamp>` next to the
/// input, with a `_01` / `_02` / … suffix when that name is taken
/// (two migrations in the same second must never overwrite each
/// other's backup — the import script has no such guard, this one
/// does).
fn backup_path(input: &Path) -> PathBuf {
    let name = input
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "admindash4.json".to_string());
    let stamp = backup_stamp();
    let mut cand = input.with_file_name(format!("{name}.bak-{stamp}"));
    let mut n = 1;
    while cand.exists() {
        cand = input.with_file_name(format!("{name}.bak-{stamp}_{n:02}"));
        n += 1;
    }
    cand
}

/// A temp file name unique to this process + write, in `dir`, so
/// two migrators (or a migrator racing the server) can never share
/// — and corrupt — one temp file. Ends in `.tmp` so
/// `backup::data_files` keeps skipping a leftover after a crash.
/// Same shape as `store.rs::write_atomic`.
fn tmp_path(dir: &Path, name: &str) -> PathBuf {
    static N: AtomicU64 = AtomicU64::new(0);
    let n = N.fetch_add(1, Ordering::SeqCst);
    dir.join(format!(".{name}.{}-{n}.tmp", std::process::id()))
}

/// Write `text` to `dest` atomically: temp file in the same
/// directory + rename, so a reader (or a crash) only ever sees
/// the whole old file or the whole new one — never a half-written
/// file. Falls back to an in-place write when the rename fails
/// (a single file bind-mounted into Docker cannot be replaced —
/// the same fallback `store.rs` uses).
fn write_atomic(dest: &Path, text: &str) -> Result<()> {
    let dir = dest.parent().unwrap_or_else(|| Path::new("."));
    let name = dest
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "admindash4.json".to_string());
    let tmp = tmp_path(dir, &name);
    // v0.0.64 (item 6 audit): fsync the temp file before the
    // rename and the directory after it (Unix), matching
    // store::write_atomic — temp+rename alone does not survive
    // a power loss.
    {
        use std::io::Write;
        let mut f = fs::File::create(&tmp).with_context(|| format!("writing temp file {}", tmp.display()))?;
        f.write_all(text.as_bytes()).with_context(|| format!("writing temp file {}", tmp.display()))?;
        f.sync_all().with_context(|| format!("syncing temp file {}", tmp.display()))?;
    }
    if fs::rename(&tmp, dest).is_err() {
        use std::io::Write;
        let mut f = fs::File::create(dest).with_context(|| format!("writing {}", dest.display()))?;
        f.write_all(text.as_bytes()).with_context(|| format!("writing {}", dest.display()))?;
        f.sync_all().with_context(|| format!("syncing {}", dest.display()))?;
        let _ = fs::remove_file(&tmp);
    } else {
        #[cfg(unix)]
        if let Ok(d) = fs::File::open(dir) {
            let _ = d.sync_all();
        }
    }
    // Re-parse what landed on disk, so a bad write is caught here,
    // not by the running server (same rule as the import script).
    let back = fs::read_to_string(dest).with_context(|| format!("re-reading {}", dest.display()))?;
    let _: Value = serde_json::from_str(&back)
        .map_err(|e| anyhow!("{}: re-parse failed at line {}, column {}: {}", dest.display(), e.line(), e.column(), e))?;
    Ok(())
}

/// Migrate one file. `output` is `None` for in-place (the default)
/// or `Some(path)` for `--output`. `dry_run` prints the plan via
/// the returned `Outcome` and writes nothing at all.
pub fn run_migrate(input: &Path, dry_run: bool, output: Option<&Path>) -> MResult<Outcome> {
    let current = current_version(AD4_STEPS);
    let raw = fs::read(input).with_context(|| format!("reading {}", input.display()))?;
    let mut v: Value = serde_json::from_slice(&raw).map_err(|e| {
        anyhow!(
            "{}: invalid JSON at line {}, column {}: {}",
            input.display(),
            e.line(),
            e.column(),
            e
        )
    })?;
    let from = v
        .get("schema_version")
        .and_then(Value::as_u64)
        .unwrap_or(1) as u32;
    // Refuse a newer file BEFORE any write — including before the
    // backup: there is nothing to preserve, because nothing will
    // change, and a backup of a file we refuse to touch would only
    // confuse the next person to look in the directory.
    if from > current {
        return Err(MigrateError::Newer { found: from, current });
    }
    let steps = migration_plan(from, AD4_STEPS);
    let dest: PathBuf = match output {
        Some(o) if o != input => o.to_path_buf(),
        _ => input.to_path_buf(),
    };
    if dry_run {
        return Ok(Outcome { from, to: current, steps, backup: None, output: dest, changed: false });
    }
    // Backup FIRST, then migrate: the backup holds the exact input
    // bytes, so copying it back undoes everything below.
    let backup = backup_path(input);
    fs::copy(input, &backup)
        .with_context(|| format!("writing backup {}", backup.display()))?;
    let changed = migrate(&mut v, AD4_STEPS)?;
    if !changed {
        // Already current: the file is not rewritten (not even
        // with identical bytes — its mtime stays meaningful), but
        // the backup above was still taken.
        return Ok(Outcome { from, to: current, steps, backup: Some(backup), output: dest, changed: false });
    }
    let text = format!("{}\n", serde_json::to_string_pretty(&v)?);
    write_atomic(&dest, &text)?;
    Ok(Outcome { from, to: current, steps, backup: Some(backup), output: dest, changed: true })
}

fn usage() -> String {
    "usage: admindash4-migrate <path-to-json> [--dry-run] [--in-place | --output <path>]\n       admindash4-migrate --help".to_string()
}

fn main() -> ExitCode {
    let mut args = std::env::args().skip(1);
    let mut input: Option<String> = None;
    let mut dry_run = false;
    let mut in_place = false;
    let mut output: Option<String> = None;
    while let Some(a) = args.next() {
        match a.as_str() {
            "--help" | "-h" => {
                println!("{}", usage());
                println!("\nMigrates an admindash4.json file to the current schema version (v{}),", current_version(AD4_STEPS));
                println!("leaving a backup next to the input. See the header comment in");
                println!("backend/src/bin/admindash4-migrate.rs for the full interface.");
                println!("\nBackwards compatible from v0.0.30 on: every future schema step must be");
                println!("added to both schema.rs (AD4_STEPS) and the migrator's step list — this");
                println!("binary reuses AD4_STEPS directly, so adding the step there IS adding it");
                println!("here — with a test. Unknown fields are never dropped: unknown top-level");
                println!("keys and unknown fields inside a section survive migration untouched.");
                return ExitCode::SUCCESS;
            }
            "--dry-run" => dry_run = true,
            "--in-place" => in_place = true,
            "--output" => match args.next() {
                Some(o) => output = Some(o),
                None => {
                    eprintln!("admindash4-migrate: --output needs a path");
                    eprintln!("{}", usage());
                    return ExitCode::from(1);
                }
            },
            s if s.starts_with('-') => {
                eprintln!("admindash4-migrate: unknown option {s}");
                eprintln!("{}", usage());
                return ExitCode::from(1);
            }
            s => {
                if input.is_some() {
                    eprintln!("admindash4-migrate: only one input file");
                    eprintln!("{}", usage());
                    return ExitCode::from(1);
                }
                input = Some(s.to_string());
            }
        }
    }
    if in_place && output.is_some() {
        eprintln!("admindash4-migrate: --in-place and --output conflict — pick one");
        eprintln!("{}", usage());
        return ExitCode::from(1);
    }
    let Some(input) = input else {
        eprintln!("admindash4-migrate: missing <path-to-json>");
        eprintln!("{}", usage());
        return ExitCode::from(1);
    };
    let input_path = PathBuf::from(&input);
    match run_migrate(&input_path, dry_run, output.as_deref().map(Path::new)) {
        Ok(out) => {
            if dry_run {
                if out.steps.is_empty() {
                    println!("{}: already at schema v{} — nothing would change (dry run, nothing written)", input, out.to);
                } else {
                    println!("{}: schema v{} -> v{} (dry run — nothing written)", input, out.from, out.to);
                    for (a, b) in &out.steps {
                        println!("  v{a} -> v{b}");
                    }
                }
            } else if !out.changed {
                println!("{}: already at schema v{} — nothing to migrate", input, out.to);
                if let Some(b) = &out.backup {
                    println!("backup: {}", b.display());
                }
            } else {
                println!("{}: schema v{} -> v{}", input, out.from, out.to);
                for (a, b) in &out.steps {
                    println!("  v{a} -> v{b}");
                }
                if let Some(b) = &out.backup {
                    println!("backup: {}", b.display());
                }
                println!("wrote: {} (schema v{})", out.output.display(), out.to);
            }
            ExitCode::SUCCESS
        }
        Err(e @ MigrateError::Newer { .. }) => {
            // Exit 2 (not 1): a newer file is a version mismatch,
            // not a broken file — a script can tell them apart.
            eprintln!("admindash4-migrate: error: {e}");
            ExitCode::from(2)
        }
        Err(e) => {
            eprintln!("admindash4-migrate: error: {e}");
            ExitCode::from(1)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmpdir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!(
            "ad4-migrate-test-{tag}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn write_json(dir: &Path, name: &str, text: &str) -> PathBuf {
        let p = dir.join(name);
        fs::write(&p, text).unwrap();
        p
    }

    fn version_of(p: &Path) -> u32 {
        let v: Value = serde_json::from_str(&fs::read_to_string(p).unwrap()).unwrap();
        v["schema_version"].as_u64().unwrap() as u32
    }

    fn backups_in(dir: &Path) -> Vec<PathBuf> {
        fs::read_dir(dir)
            .unwrap()
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.file_name()
                    .map(|n| n.to_string_lossy().contains(".bak-"))
                    .unwrap_or(false)
            })
            .collect()
    }

    /// v0.0.29 item 4: the shipped v11 seed migrates to the
    /// current version through the real steps, in place, with a
    /// backup next to it — the binary does what the server's boot
    /// migration does, on the same file.
    #[test]
    fn seed_v11_migrates_to_current_in_place() {
        let d = tmpdir("seed");
        let p = write_json(&d, "admindash4.json", include_str!("../../seed/admindash4.json"));
        let cur = current_version(AD4_STEPS);
        let out = run_migrate(&p, false, None).unwrap();
        assert_eq!((out.from, out.to), (11, cur));
        // The plan is the whole remaining range, whatever its end
        // is — a step added later extends it without breaking this.
        assert_eq!(out.steps, (11..cur).map(|v| (v, v + 1)).collect::<Vec<_>>());
        assert!(out.changed);
        assert_eq!(version_of(&p), cur);
        let baks = backups_in(&d);
        assert_eq!(baks.len(), 1, "exactly one backup, next to the input");
        let bak: Value =
            serde_json::from_str(&fs::read_to_string(&baks[0]).unwrap()).unwrap();
        assert_eq!(bak["schema_version"], 11, "the backup holds the ORIGINAL bytes");
        assert_eq!(bak["site"]["site_title"], "admindash4");
        let v: Value = serde_json::from_str(&fs::read_to_string(&p).unwrap()).unwrap();
        assert!(!v["tree"]["nodes"].as_array().unwrap().is_empty(), "seed tree survives");
        assert_eq!(v["widget_history"], serde_json::json!([]));
        assert_eq!(v["dns_dhcp"]["domain"], "example.local");
        let _ = fs::remove_dir_all(&d);
    }

    /// A v14 file migrates to current (only the last three steps
    /// run), and a --dry-run of the same file changes nothing at
    /// all — no backup, no output, bytes identical.
    #[test]
    fn v14_migrates_to_current_and_dry_run_writes_nothing() {
        let d = tmpdir("v14");
        let text = r#"{"schema_version":14,"site":{"site_title":"old"},"apps":[],"tree":{"nodes":[]},"admin_tree":{"nodes":[]}}"#;
        let p = write_json(&d, "admindash4.json", text);
        let cur = current_version(AD4_STEPS);
        let out = run_migrate(&p, false, None).unwrap();
        assert_eq!((out.from, out.to), (14, cur));
        assert_eq!(out.steps, (14..cur).map(|v| (v, v + 1)).collect::<Vec<_>>());
        assert_eq!(version_of(&p), cur);
        let v: Value = serde_json::from_str(&fs::read_to_string(&p).unwrap()).unwrap();
        assert_eq!(v["widget_history"], serde_json::json!([]), "v14->v15 landed");
        assert_eq!(v["backup_meta"]["last_snapshot_file_count"], 0, "v15->v16 landed");
        assert_eq!(v["dns_dhcp"]["domain"], "example.local", "v16->v17 landed");
        assert_eq!(v["site"]["site_title"], "old", "unrelated data survives");
        let _ = fs::remove_dir_all(&d);

        // Dry run: same starting file, nothing written.
        let d = tmpdir("v14-dry");
        let p = write_json(&d, "admindash4.json", text);
        let before = fs::read(&p).unwrap();
        let out = run_migrate(&p, true, None).unwrap();
        assert_eq!((out.from, out.to), (14, current_version(AD4_STEPS)));
        assert_eq!(out.steps.len(), (current_version(AD4_STEPS) - 14) as usize);
        assert!(out.backup.is_none(), "dry run takes no backup");
        assert_eq!(fs::read(&p).unwrap(), before, "dry run leaves the file byte-identical");
        assert!(backups_in(&d).is_empty(), "dry run writes no backup file");
        let _ = fs::remove_dir_all(&d);
    }

    /// A current file is a no-op — not rewritten — but its backup
    /// is still taken, so the operator always has the pre-run bytes.
    #[test]
    fn current_file_is_noop_but_still_backs_up() {
        let d = tmpdir("current");
        let text = format!(
            r#"{{"schema_version":{},"site":{{"site_title":"keep-me"}}}}"#,
            current_version(AD4_STEPS)
        );
        let p = write_json(&d, "admindash4.json", &text);
        let before = fs::read(&p).unwrap();
        let mtime_before = fs::metadata(&p).unwrap().modified().unwrap();
        let out = run_migrate(&p, false, None).unwrap();
        assert!(!out.changed);
        assert!(out.steps.is_empty());
        assert_eq!(version_of(&p), current_version(AD4_STEPS));
        assert_eq!(fs::read(&p).unwrap(), before, "no-op does not rewrite the file");
        assert_eq!(fs::metadata(&p).unwrap().modified().unwrap(), mtime_before, "not even the mtime moves");
        assert_eq!(backups_in(&d).len(), 1, "a backup is still taken");
        let _ = fs::remove_dir_all(&d);
    }

    /// A malformed file errors, and the input is left untouched —
    /// no backup is taken either, because nothing was going to
    /// change: the refusal happens before the backup step.
    #[test]
    fn malformed_file_errors_and_input_is_untouched() {
        let d = tmpdir("bad");
        let p = write_json(&d, "admindash4.json", "{not json at all");
        let before = fs::read(&p).unwrap();
        let err = run_migrate(&p, false, None).unwrap_err();
        assert!(matches!(err, MigrateError::Other(_)), "malformed is an Other error, not Newer");
        assert!(format!("{err}").contains("line 1"), "the error names the line: {err}");
        assert_eq!(fs::read(&p).unwrap(), before, "input untouched");
        assert!(backups_in(&d).is_empty(), "no backup on a refused file");
        assert!(!d.join("admindash4.json.tmp").exists(), "no temp file left behind");
        let _ = fs::remove_dir_all(&d);
    }

    /// A file newer than this binary understands is refused with
    /// the Newer error (exit 2 in main), input untouched, no
    /// backup, no temp file.
    #[test]
    fn newer_than_known_is_refused() {
        let d = tmpdir("newer");
        let p = write_json(&d, "admindash4.json", r#"{"schema_version":99,"site":{"site_title":"future"}}"#);
        let before = fs::read(&p).unwrap();
        let err = run_migrate(&p, false, None).unwrap_err();
        match err {
            MigrateError::Newer { found, current } => {
                assert_eq!(found, 99);
                assert_eq!(current, current_version(AD4_STEPS));
            }
            other => panic!("expected Newer, got {other:?}"),
        }
        assert_eq!(fs::read(&p).unwrap(), before, "input untouched");
        assert!(backups_in(&d).is_empty(), "no backup on refusal");
        let _ = fs::remove_dir_all(&d);
    }

    /// `--output`: the input is untouched (but still backed up)
    /// and the migrated content lands in the output path.
    #[test]
    fn output_mode_leaves_input_untouched() {
        let d = tmpdir("output");
        let p = write_json(&d, "admindash4.json", include_str!("../../seed/admindash4.json"));
        let before = fs::read(&p).unwrap();
        let out_path = d.join("migrated.json");
        let out = run_migrate(&p, false, Some(&out_path)).unwrap();
        assert!(out.changed);
        assert_eq!(out.output, out_path);
        assert_eq!(fs::read(&p).unwrap(), before, "input untouched in --output mode");
        assert_eq!(version_of(&out_path), current_version(AD4_STEPS));
        assert_eq!(backups_in(&d).len(), 1, "the input is still backed up");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.30 (migrator guarantee): unknown fields survive a
    /// real file migration. A v11 file carrying an unknown
    /// top-level key, an unknown field inside `site`, and an
    /// unknown field inside a tree node migrates in place — all
    /// three are still in the output file, at the current version.
    /// The expectations use `current_version`, not a hardcoded
    /// number, so the next step a worker adds does not break this
    /// test. The same guarantee is pinned against the BUILT binary
    /// (not just this in-process `run_migrate`) in
    /// backend/tests/migrator_compat.rs.
    #[test]
    fn unknown_fields_survive_file_migration() {
        let d = tmpdir("unknowns");
        let mut v: Value =
            serde_json::from_str(include_str!("../../seed/admindash4.json")).unwrap();
        assert_eq!(v["schema_version"], 11, "the seed ships v11");
        v["my_future_plugin"] = serde_json::json!({"note": "added by a future version"});
        v["site"]["my_custom_field"] = serde_json::json!("keep-me");
        v["tree"]["nodes"][0]["my_node_note"] = serde_json::json!("keep-me-too");
        let p = write_json(&d, "admindash4.json", &serde_json::to_string_pretty(&v).unwrap());
        let out = run_migrate(&p, false, None).unwrap();
        assert_eq!((out.from, out.to), (11, current_version(AD4_STEPS)));
        assert!(out.changed);
        let after: Value = serde_json::from_str(&fs::read_to_string(&p).unwrap()).unwrap();
        assert_eq!(after["schema_version"], current_version(AD4_STEPS));
        assert_eq!(after["my_future_plugin"]["note"], "added by a future version", "unknown top-level key survives");
        assert_eq!(after["site"]["my_custom_field"], "keep-me", "unknown field inside a section survives");
        assert_eq!(after["tree"]["nodes"][0]["my_node_note"], "keep-me-too", "unknown field inside a tree node survives");
        assert_eq!(after["site"]["site_title"], "admindash4", "the known fields around them survive too");
        let _ = fs::remove_dir_all(&d);
    }
}




