

//! v0.0.30 — migrator backwards-compatibility, tested against the
//! REAL built binary (`cargo build --bins`), not just the in-process
//! `run_migrate` unit tests in `src/bin/admindash4-migrate.rs`.
//! The contract pinned here (see the binary's `--help`):
//!   * understands every schema version from the v11 shipped seed
//!     to current, applying the SAME steps as boot migration
//!     (it reuses `AD4_STEPS` — never a second list);
//!   * a current file is a no-op, but its backup is still written;
//!   * a malformed file errors (exit 1) with the input untouched;
//!   * a newer-than-known file is refused (exit 2), input untouched;
//!   * unknown fields are NEVER silently dropped.
//!
//! Every expectation derives from `current_version(AD4_STEPS)`,
//! never a hardcoded version number, so the next step a worker
//! adds (kanban v18->v19 landed while this file was written)
//! does not break these tests — the range just grows.

use admindash4::schema::{AD4_STEPS, current_version};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

fn bin() -> PathBuf {
    PathBuf::from(env!("CARGO_BIN_EXE_admindash4-migrate"))
}

fn tmpdir(tag: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!(
        "ad4-migrator-compat-{tag}-{}-{}",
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

fn read_json(p: &Path) -> Value {
    serde_json::from_str(&fs::read_to_string(p).unwrap()).unwrap()
}

fn version_of(p: &Path) -> u32 {
    read_json(p)["schema_version"].as_u64().unwrap() as u32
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

fn run(args: &[&str]) -> (i32, String, String) {
    let out = Command::new(bin()).args(args).output().unwrap();
    (
        out.status.code().unwrap(),
        String::from_utf8_lossy(&out.stdout).into_owned(),
        String::from_utf8_lossy(&out.stderr).into_owned(),
    )
}

/// The v11 shipped seed migrates to the current version through the
/// real binary, in place, with a backup next to it — the same file
/// the server's boot migration would upgrade.
#[test]
fn binary_seed_v11_migrates_to_current() {
    let d = tmpdir("seed");
    let p = write_json(&d, "admindash4.json", include_str!("../seed/admindash4.json"));
    let cur = current_version(AD4_STEPS);
    let (code, stdout, _stderr) = run(&[p.to_str().unwrap()]);
    assert_eq!(code, 0, "stdout:\n{stdout}");
    assert!(stdout.contains(&format!("schema v11 -> v{cur}")), "stdout:\n{stdout}");
    assert!(stdout.contains("v11 -> v12"), "the first step is printed: {stdout}");
    assert!(stdout.contains(&format!("v{} -> v{cur}", cur - 1)), "the last step is printed: {stdout}");
    assert_eq!(version_of(&p), cur);
    assert_eq!(backups_in(&d).len(), 1, "exactly one backup, next to the input");
    assert_eq!(read_json(&backups_in(&d)[0])["schema_version"], 11, "the backup holds the ORIGINAL bytes");
    assert_eq!(read_json(&p)["site"]["site_title"], "admindash4");
    let _ = fs::remove_dir_all(&d);
}

/// A v18 file (one step behind current at the time of writing)
/// migrates to current — and the test does not care that the
/// version is 18: it derives "one behind current" from the
/// constant, so it stays valid after the next step lands.
#[test]
fn binary_previous_version_migrates_to_current() {
    let cur = current_version(AD4_STEPS);
    assert!(cur >= 2, "needs at least one step to test against");
    let d = tmpdir("prev");
    let text = format!(
        r#"{{"schema_version":{},"site":{{"site_title":"old"}},"apps":[],"tree":{{"nodes":[]}},"admin_tree":{{"nodes":[]}}}}"#,
        cur - 1
    );
    let p = write_json(&d, "admindash4.json", &text);
    let (code, stdout, _stderr) = run(&[p.to_str().unwrap()]);
    assert_eq!(code, 0, "stdout:\n{stdout}");
    assert!(stdout.contains(&format!("schema v{} -> v{cur}", cur - 1)), "stdout:\n{stdout}");
    assert_eq!(version_of(&p), cur);
    assert_eq!(read_json(&p)["site"]["site_title"], "old", "unrelated data survives");
    let _ = fs::remove_dir_all(&d);
}

/// A current file is a no-op — not rewritten, not even the mtime —
/// but its backup is still taken.
#[test]
fn binary_current_file_is_noop_but_still_backs_up() {
    let cur = current_version(AD4_STEPS);
    let d = tmpdir("current");
    let text = format!(
        r#"{{"schema_version":{},"site":{{"site_title":"keep-me"}}}}"#,
        cur
    );
    let p = write_json(&d, "admindash4.json", &text);
    let before = fs::read(&p).unwrap();
    let mtime_before = fs::metadata(&p).unwrap().modified().unwrap();
    let (code, stdout, _stderr) = run(&[p.to_str().unwrap()]);
    assert_eq!(code, 0, "stdout:\n{stdout}");
    assert!(stdout.contains(&format!("already at schema v{cur}")), "stdout:\n{stdout}");
    assert_eq!(fs::read(&p).unwrap(), before, "no-op does not rewrite the file");
    assert_eq!(
        fs::metadata(&p).unwrap().modified().unwrap(),
        mtime_before,
        "not even the mtime moves"
    );
    assert_eq!(backups_in(&d).len(), 1, "a backup is still taken");
    let _ = fs::remove_dir_all(&d);
}

/// A malformed file exits 1, input untouched, no backup.
#[test]
fn binary_malformed_file_errors_and_input_is_untouched() {
    let d = tmpdir("bad");
    let p = write_json(&d, "admindash4.json", "{not json at all");
    let before = fs::read(&p).unwrap();
    let (code, _stdout, stderr) = run(&[p.to_str().unwrap()]);
    assert_eq!(code, 1, "malformed must exit 1, stderr:\n{stderr}");
    assert!(stderr.contains("line 1"), "the error names the line: {stderr}");
    assert_eq!(fs::read(&p).unwrap(), before, "input untouched");
    assert!(backups_in(&d).is_empty(), "no backup on a refused file");
    let _ = fs::remove_dir_all(&d);
}

/// A file newer than this binary understands is refused with exit
/// 2 (not 1 — a script can tell a version mismatch from a broken
/// file), input untouched, no backup.
#[test]
fn binary_newer_than_known_is_refused() {
    let cur = current_version(AD4_STEPS);
    let d = tmpdir("newer");
    let p = write_json(
        &d,
        "admindash4.json",
        &format!(r#"{{"schema_version":{},"site":{{"site_title":"future"}}}}"#, cur + 1),
    );
    let before = fs::read(&p).unwrap();
    let (code, _stdout, stderr) = run(&[p.to_str().unwrap()]);
    assert_eq!(code, 2, "newer-than-known must exit 2, stderr:\n{stderr}");
    assert!(stderr.contains(&format!("newer than this program understands ({cur})")), "stderr:\n{stderr}");
    assert_eq!(fs::read(&p).unwrap(), before, "input untouched");
    assert!(backups_in(&d).is_empty(), "no backup on refusal");
    let _ = fs::remove_dir_all(&d);
}

/// Unknown fields survive a real binary migration: an unknown
/// top-level key, an unknown field inside `site`, and an unknown
/// field inside a tree node are all still in the output file.
#[test]
fn binary_unknown_fields_survive_migration() {
    let d = tmpdir("unknowns");
    let mut v: Value = serde_json::from_str(include_str!("../seed/admindash4.json")).unwrap();
    assert_eq!(v["schema_version"], 11, "the seed ships v11");
    v["my_future_plugin"] = serde_json::json!({"note": "added by a future version"});
    v["site"]["my_custom_field"] = serde_json::json!("keep-me");
    v["tree"]["nodes"][0]["my_node_note"] = serde_json::json!("keep-me-too");
    let p = write_json(&d, "admindash4.json", &serde_json::to_string_pretty(&v).unwrap());
    let (code, _stdout, _stderr) = run(&[p.to_str().unwrap()]);
    assert_eq!(code, 0);
    let after = read_json(&p);
    assert_eq!(after["schema_version"], current_version(AD4_STEPS));
    assert_eq!(after["my_future_plugin"]["note"], "added by a future version");
    assert_eq!(after["site"]["my_custom_field"], "keep-me");
    assert_eq!(after["tree"]["nodes"][0]["my_node_note"], "keep-me-too");
    let _ = fs::remove_dir_all(&d);
}

/// `--help` states the backwards-compatibility guarantee, so the
/// promise is visible where an operator looks for it.
#[test]
fn binary_help_states_the_guarantee() {
    let (code, stdout, _stderr) = run(&["--help"]);
    assert_eq!(code, 0);
    assert!(stdout.contains("Backwards compatible from v0.0.30 on"), "stdout:\n{stdout}");
    assert!(stdout.contains("never dropped") || stdout.contains("Never dropped"), "stdout:\n{stdout}");
}




