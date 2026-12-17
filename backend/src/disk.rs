

//! Disk usage for the Manage page (v3.16 §1).
//!
//! Two questions, both answered without a new dependency and without
//! leaving the process for long:
//!   * How full is the partition the app runs on? — `df` on Unix
//!     (`wmic logicaldisk` on Windows). The app runs in Docker on
//!     Debian in production, so `df` is the path that matters; the
//!     Windows branch is best-effort and the route degrades to
//!     "unavailable" if neither answers.
//!   * Which `./data/*` entries are eating the space? — a plain
//!     recursive walk that sums file sizes (no `du` call, so it
//!     works the same on every OS and cannot be confused by a
//!     missing binary). Symlinks are skipped, so a linked folder
//!     cannot loop the walk, and a file-count cap keeps a pathological
//!     directory from stalling the request.
//!
//! The numbers are a snapshot at request time, not a monitor — the
//! Manage page loads them once (htmx `hx-trigger="load"`), which is
//! all a "keep an eye on it" panel needs. The walk is over the live
//! `./data` directory, so it includes the JSON files themselves as
//! well as `backups/`, `history/` and `uploads/` — the three
//! directories most likely to fill up (backups are capped at 100
//! system snapshots, history grows with every mutation, uploads
//! hold up to 50 MB per file).

use std::path::Path;

/// One filesystem: the partition holding the data directory.
pub struct PartitionUsage {
    /// Where it is mounted (e.g. `/` or `C:`).
    pub mount: String,
    /// Total bytes.
    pub total: u64,
    /// Used bytes.
    pub used: u64,
    /// Free bytes.
    pub free: u64,
}

/// One immediate child of `./data` (a directory or a file).
pub struct DataEntry {
    pub name: String,
    pub size: u64,
    pub is_dir: bool,
}

pub struct DiskReport {
    pub partition: Option<PartitionUsage>,
    /// Immediate children of the data dir, largest first.
    pub entries: Vec<DataEntry>,
}

/// Human-readable size: "842 B", "1.5 KB", "2.3 MB", "45.2 GB".
/// One decimal, dropping the ".0" — the point is a glanceable
/// number, not precision.
pub fn human_bytes(n: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    let mut v = n as f64;
    let mut u = 0;
    while v >= 1024.0 && u < UNITS.len() - 1 {
        v /= 1024.0;
        u += 1;
    }
    if u == 0 {
        format!("{} B", n)
    } else if v >= 100.0 {
        format!("{:.0} {}", v, UNITS[u])
    } else {
        format!("{:.1} {}", v, UNITS[u])
    }
}

/// Size of a file or a directory tree, in bytes. A file is its own
/// length; a directory is the sum of everything under it. Symlinks
/// are skipped (a linked folder cannot loop the walk), unreadable
/// entries count as zero, and the walk stops after 100,000 files so
/// a pathological directory cannot stall the request.
pub fn entry_size(path: &Path) -> u64 {
    let mut total: u64 = 0;
    let mut files: usize = 0;
    let mut stack: Vec<std::path::PathBuf> = vec![path.to_path_buf()];
    while let Some(p) = stack.pop() {
        let md = match std::fs::symlink_metadata(&p) {
            Ok(m) => m,
            Err(_) => continue,
        };
        if md.file_type().is_symlink() {
            continue;
        }
        if md.is_file() {
            total = total.saturating_add(md.len());
            files += 1;
            if files > 100_000 {
                break;
            }
        } else if md.is_dir() {
            if let Ok(rd) = std::fs::read_dir(&p) {
                for e in rd.flatten() {
                    stack.push(e.path());
                }
            }
        }
    }
    total
}

/// Partition usage for the filesystem holding `path` (`df` on Unix,
/// `wmic` on Windows). Returns `None` when the tool is missing or
/// its output cannot be parsed — the caller renders "unavailable"
/// instead of failing the page.
pub fn partition_usage(path: &Path) -> Option<PartitionUsage> {
    #[cfg(unix)]
    {
        partition_usage_unix(path)
    }
    #[cfg(windows)]
    {
        partition_usage_windows(path)
    }
    #[cfg(not(any(unix, windows)))]
    {
        let _ = path;
        None
    }
}

#[cfg(unix)]
fn partition_usage_unix(path: &Path) -> Option<PartitionUsage> {
    // `df -k <path>` prints one line for the filesystem holding the
    // path: Filesystem 1K-blocks Used Available Use% Mounted-on.
    // The mount point is the last field(s) — it can contain spaces,
    // so the numbers are taken by position (fields 1-3) and the rest
    // is the mount. `df` is coreutils, present on every Linux/macOS
    // install the app runs on.
    let out = std::process::Command::new("df")
        .arg("-k")
        .arg(path)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let line = text.lines().nth(1)?;
    let mut fields = line.split_whitespace();
    let _fs = fields.next()?;
    let total_kb: u64 = fields.next()?.parse().ok()?;
    let used_kb: u64 = fields.next()?.parse().ok()?;
    let free_kb: u64 = fields.next()?.parse().ok()?;
    let _use_pct = fields.next()?;
    let mount: String = fields.collect::<Vec<_>>().join(" ");
    if total_kb == 0 || mount.is_empty() {
        return None;
    }
    Some(PartitionUsage {
        mount,
        total: total_kb.saturating_mul(1024),
        used: used_kb.saturating_mul(1024),
        free: free_kb.saturating_mul(1024),
    })
}

#[cfg(windows)]
fn partition_usage_windows(path: &Path) -> Option<PartitionUsage> {
    // `wmic logicaldisk where "DeviceID='C:'" get FreeSpace,Size
    // /value` prints `FreeSpace=...` and `Size=...` in bytes. The
    // drive letter comes from the path itself (e.g. `C:\data`).
    use std::ffi::OsStr;
    let drive = path
        .components()
        .next()
        .and_then(|c| match c {
            std::path::Component::Prefix(p) => Some(p.as_os_str().to_string_lossy().into_owned()),
            _ => None,
        })
        .unwrap_or_else(|| "C:".to_string());
    let out = std::process::Command::new("wmic")
        .args(["logicaldisk", "where", &format!("DeviceID='{}'", drive), "get", "FreeSpace,Size", "/value"])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut free: Option<u64> = None;
    let mut size: Option<u64> = None;
    for line in text.lines() {
        let line = line.trim();
        if let Some(v) = line.strip_prefix("FreeSpace=") {
            free = v.trim().parse().ok();
        } else if let Some(v) = line.strip_prefix("Size=") {
            size = v.trim().parse().ok();
        }
    }
    let total = size?;
    let free = free?;
    if total == 0 {
        return None;
    }
    Some(PartitionUsage {
        mount: drive,
        total,
        used: total.saturating_sub(free),
        free,
    })
}

/// The whole report: the partition plus every immediate child of
/// the data directory, largest first.
pub fn disk_report(data_dir: &Path) -> DiskReport {
    let partition = partition_usage(data_dir);
    let mut entries: Vec<DataEntry> = vec![];
    if let Ok(rd) = std::fs::read_dir(data_dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            let is_dir = e.path().is_dir();
            let size = entry_size(&e.path());
            entries.push(DataEntry { name, size, is_dir });
        }
    }
    entries.sort_by(|a, b| b.size.cmp(&a.size));
    DiskReport { partition, entries }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn human_bytes_units() {
        assert_eq!(human_bytes(0), "0 B");
        assert_eq!(human_bytes(842), "842 B");
        assert_eq!(human_bytes(1024), "1.0 KB");
        assert_eq!(human_bytes(1536), "1.5 KB");
        assert_eq!(human_bytes(2_500_000), "2.4 MB");
        assert_eq!(human_bytes(45_200_000_000), "42.1 GB");
    }

    #[test]
    fn entry_size_sums_a_tree() {
        let dir = std::env::temp_dir().join(format!("eu-disk-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        std::fs::write(dir.join("a.txt"), vec![b'x'; 100]).unwrap();
        std::fs::write(dir.join("sub").join("b.txt"), vec![b'y'; 250]).unwrap();
        assert_eq!(entry_size(&dir), 350);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn partition_usage_answers_on_this_machine() {
        // `df` is present on the Linux sandbox and on the Debian VM;
        // the point is only that the call does not panic and returns
        // a sane partition when the tool exists.
        if let Some(p) = partition_usage(&std::env::temp_dir()) {
            assert!(p.total > 0);
            assert!(p.used <= p.total);
            assert!(!p.mount.is_empty());
        }
    }
}








