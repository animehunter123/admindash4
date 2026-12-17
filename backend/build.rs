

//! Build info for the shell footer and `<meta name="eu-version">`.
//!
//! The `VERSION` file at the project root is the single source of truth
//! for the version (Cargo.toml is kept in sync for package tooling).
//! build.rs reads it, plus the short git rev
//! (fallback `"unknown"` when there is no `.git` — e.g. a source zip)
//! and the UTC build date, and exposes them as env vars `EU_VERSION`,
//! `EU_BUILD_DATE` and `EU_GIT_REV` (consumed in layout.rs via `env!`).
//! It re-runs whenever `VERSION` changes.
use std::{env, fs, path::PathBuf, process::Command};

/// Short git rev of the project root, or `"unknown"` when the project
/// is not inside a git checkout (or git is missing / fails).
fn git_rev(project_root: &PathBuf) -> String {
    // Only trust a rev when the project itself has a .git dir: the
    // workspace above it might be a different repo entirely.
    if !project_root.join(".git").exists() {
        return "unknown".to_string();
    }
    let out = Command::new("git")
        .args(["-C", &project_root.to_string_lossy(), "rev-parse", "--short", "HEAD"])
        .output();
    match out {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
            if s.is_empty() { "unknown".to_string() } else { s }
        }
        _ => "unknown".to_string(),
    }
}

/// UTC build date (`YYYY-MM-DD`), or `"unknown"` if `date` is missing.
fn build_date() -> String {
    let out = Command::new("date").args(["-u", "+%Y-%m-%d"]).output();
    match out {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
            if s.is_empty() { "unknown".to_string() } else { s }
        }
        _ => "unknown".to_string(),
    }
}

fn main() {
    let manifest_dir = env::var("CARGO_MANIFEST_DIR").unwrap_or_else(|_| ".".to_string());
    // Candidate project roots, nearest first. build.rs lives in
    // backend/, so the project root (the shipped tree, which holds
    // VERSION) is ONE level up: backend/../VERSION. backend/../../VERSION
    // (the folder holding SPEC.md) is tried as a fallback, so a checkout
    // that keeps VERSION next to the spec still works. Trying only
    // ../../VERSION would read outside the shipped tree — and the zip
    // of the tree would then build with the wrong version.
    let roots = [
        PathBuf::from(&manifest_dir).join(".."),
        PathBuf::from(&manifest_dir).join("../.."),
    ];
    // Re-run this build script whenever either VERSION changes.
    for r in &roots {
        println!("cargo:rerun-if-changed={}", r.join("VERSION").display());
    }
    let version = roots
        .iter()
        .find_map(|r| {
            fs::read_to_string(r.join("VERSION"))
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
        })
        .unwrap_or_else(|| {
            // No VERSION file (e.g. a partial copy): fall back to the
            // package version rather than failing the build.
            env::var("CARGO_PKG_VERSION").unwrap_or_else(|_| "0.0.0".to_string())
        });
    println!("cargo:rustc-env=EU_VERSION={version}");
    println!("cargo:rustc-env=EU_BUILD_DATE={}", build_date());
    // Git rev from the first root that is itself a checkout.
    let rev = roots
        .iter()
        .find(|r| r.join(".git").exists())
        .map(|r| git_rev(r))
        .unwrap_or_else(|| "unknown".to_string());
    println!("cargo:rustc-env=EU_GIT_REV={rev}");
}








