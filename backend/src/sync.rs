//! Multi-instance sync (v0.0.65): two or more admindash4 copies
//! keep ONE `admindash4.json` dataset in step with each other.
//!
//! # The mental model (read this first)
//!
//! Think of every save as a new **version** of the dataset, and
//! of the versions as a family tree (a DAG — directed acyclic
//! graph, the same shape `git` uses for commits):
//!
//! * Each version has an id (`vid`), the SHA-256 **content hash**
//!   of the dataset it holds, the **parent** version(s) it was
//!   made from, and the **origin** — which instance made it
//!   (its node id + human name) and that instance's own counter
//!   (`seq`). Timestamps are recorded for humans, but NO decision
//!   ever trusts a clock: two machines with skewed clocks cannot
//!   overwrite each other, because lineage decides, not time.
//! * Normally there is exactly one **tip**: a version that is
//!   nobody's parent — the newest state. Every instance holding
//!   an older version fast-forwards to the tip.
//! * If two instances save while they cannot see each other,
//!   the tree forks: two tips, neither an ancestor of the
//!   other. That is a **conflict**. Nothing is overwritten
//!   anywhere; every candidate version is kept on disk, the
//!   Sync page shows them — since v0.0.74 each with a
//!   **minidiff**: the plain-language list of what that side
//!   changed since the last version every copy agreed on
//!   (the same describer the History page uses, uncapped),
//!   plus an **export zip** of every candidate dataset for a
//!   manual JSON diff — and a human picks the winner.
//!   Picking creates a **merge version** whose parents are ALL
//!   the tips, so the resolution itself fast-forwards to every
//!   instance — including ones that only ever talked to a
//!   third instance (versions are relayed: an instance serves
//!   any tip it holds, not only ones it made).
//! * The one automatic merge: if every tip holds byte-identical
//!   content (the classic case is two fresh installs with the
//!   same seed), there is nothing for a human to choose, so the
//!   merge version is created automatically. Its id is derived
//!   deterministically from the parents + content, so every
//!   instance computes the SAME merge version independently
//!   and they converge instead of merging each other's merges
//!   forever.
//!
//! # Transport: plain HTTP to the peer's own dashboard port
//!
//! Instances talk to each other over the SAME HTTP port the
//! dashboard already serves — no new port, no SSH keys to
//! generate and distribute, no helper binary to install and
//! version, nothing to configure in Docker beyond what already
//! works for opening the dashboard in a browser. The peer URL
//! an admin types is simply the other copy's dashboard address
//! (`http://other-host:8080`, or `http://localhost:9998` for a
//! second `dev.sh` copy). Three endpoints, all under
//! `/api/sync/`, all requiring the shared secret token in the
//! `X-Admindash4-Sync-Token` header:
//!
//! * `GET /api/sync/head` — "who are you, and what are your
//!   tips?" (small; this is the periodic check, every
//!   `poll_secs`, 5 s by default).
//! * `GET /api/sync/versions` — the full version family tree
//!   (only fetched when a peer advertises a tip we do not know).
//! * `GET /api/sync/version/{vid}` — one version's dataset.
//! * `POST /api/sync/nudge` — "I just changed; check me now"
//!   (best-effort; the periodic check is the safety net).
//!
//! Pull, not push: an instance only ever REPLACES its own file
//! with a version it fetched and validated itself. A peer can
//! never write into this instance directly. The HTTP client is
//! a small hand-rolled HTTP/1.1 reader (below) — no new
//! dependency for the 10-year container story, and the peer is
//! this same program on a homelab LAN. Its honest limits:
//! `http://` peer URLs only (no TLS client), no redirects (the
//! URL must be the dashboard's real address), and the token
//! travels in plain HTTP — the same stance as the rest of this
//! homelab app today (plaintext JSON, HTTP logins). If HTTPS
//! arrives later, `http_request` is the one function to swap.
//!
//! # What syncs, and what deliberately does not
//!
//! The synced content is the canonical form of
//! `admindash4.json` MINUS three sections that are per-instance
//! machine state, preserved locally on every apply:
//!
//! * `backup_meta` — which backup folder THIS instance last
//!   wrote. Syncing it would make every save look like two
//!   changes (the save, then the metadata stamp) and ping-pong
//!   forever.
//! * `widget_history` — console telemetry appended by the cheap
//!   write path. Syncing it would toast every logged-in user
//!   for every widget console line.
//! * `trash` — pending Undo entries. An Undo token is shown to
//!   one user on one instance; the delete syncs, the undo
//!   stays where the user is.
//! * `user_prefs` — per-user preferences (theme, board page
//!   size, panel layout). A theme is a per-device choice, and
//!   `prefs::ensure_prefs` creates the record on first login:
//!   syncing it would make two fresh installs "differ" merely
//!   because an admin logged into one of them to configure
//!   sync, defeating the identical-seed automatic merge.
//!
//! Everything else syncs: trees, posts, widgets, kanban,
//! users, domain users, AD settings, apps, tags,
//! CopyPasta cards, RemoteShell, DNS/DHCP config, My
//! Bookmarks. NOT synced (documented in the GUI and in
//! notes/SYNC.md): CopyPasta attachment FILES and uploads
//! (the card syncs, its file does not — yet), history
//! snapshots, backup folders, login sessions, and this sync
//! configuration itself.
//!
//! # Where the state lives
//!
//! `data/sync/config.json` (enabled, node identity, token,
//! peer list) and `data/sync/state.json` (the version tree,
//! peer status, recent log), plus `data/sync/candidates/`
//! holding conflict candidate datasets, and (v0.0.74)
//! `data/sync/base.json`: the last dataset version this copy
//! KNOWS at least one peer also held — the diff base for the
//! conflict minidiff. The base only advances on confirmed
//! agreement (a peer reporting the same local version, a
//! fast-forward apply, an identical-content merge, a human
//! resolution) — never on a purely local save, or a copy
//! editing while its peers are down would move its own base
//! to its divergent tip and the minidiff would show nothing.
//! A peer can also serve its base (`/api/sync/version/{vid}`
//! answers for the base vid), so a copy that lacks the common
//! ancestor's content fetches it during the next check. When
//! no usable base exists (a conflict carried over from before
//! v0.0.74, a reset identity), the panel falls back to
//! diffing each candidate against this copy's version and
//! says so — it never invents an ancestor. A SUBdirectory on
//! purpose: `backup::data_files` sweeps every top-level file
//! in `data/` into backups, and the sync token/identity must
//! never ride along in a backup zip or be resurrected by a
//! restore. The config is NOT part of `admindash4.json`, so
//! enabling sync on one instance never propagates the setting
//! (or the peer list, or the token) to the others — each
//! instance is configured on purpose, by hand, in its own
//! Manage page.
//!
//! # Off means off (and where the switch lives, v0.0.66)
//!
//! With sync disabled (the default): no `data/sync/` directory
//! is created, the background task parks on a notification with
//! no timer, the `/api/sync/*` endpoints answer 404, no page
//! carries the sync marker, and no network traffic happens.
//!
//! Since v0.0.66 the on/off switch is the **Enable Sync** toggle
//! in Manage → Site settings (the AD/DNS tools pattern), and the
//! sync controls live on their own admin-only page, `/sync`
//! (greyed in the navbar while disabled, its fields grey and
//! unclickable). There is still exactly ONE flag: `enabled` in
//! `data/sync/config.json`. The Site settings toggle and the
//! Sync page both read and write that same flag (`set_enabled`
//! below) — there is no second flag in the dataset that could
//! disagree with it, and enabling/disabling never loses the
//! peers, token or identity already saved. The sync settings
//! themselves stay OUT of the synced dataset, so turning sync
//! on here never turns it on (or leaks the token) over there.
//!
//! # Applying a received version
//!
//! The candidate is validated BEFORE anything is replaced,
//! with the same loader a backup restore uses
//! (`store::JsonFileStore::validate_candidate_text`): it must
//! parse, its schema must be one this build understands (a
//! newer schema is refused, never mangled — upgrade the older
//! instance), it must fit the data model, and its canonical
//! content hash must match the version metadata that
//! advertised it. Then, under the store's write lock (so a
//! local save can never interleave): history snapshot +
//! system backup of the current state, described as the sync
//! that follows them (so History/minidiff show the sync and
//! restoring that row undoes it), then the atomic
//! temp+fsync+rename write, then the in-memory reload.
//! Logged-in browsers are told over SSE (`/api/sync/events`)
//! and show the "data changed, reloading in 30 s" toast;
//! anonymous visitors are never told (the endpoint requires
//! a login and the shell only stamps the marker for logged-in
//! viewers).

use anyhow::{Context, Result, anyhow, bail};
use axum::{
    Form, Router,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Redirect, Response, sse::{Event, KeepAlive, Sse}},
    routing::{get, post},
};
use maud::html;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    io::{Read, Write},
    net::TcpStream,
    path::{Path as FsPath, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::Duration,
};
use tokio::sync::{Notify, broadcast};
use tokio_stream::{StreamExt, wrappers::BroadcastStream};

use crate::{AppState, auth::Viewer, error::AppError, layout::{self, Shell}, store::JsonFileStore};

/// Sections of `admindash4.json` that are per-instance machine
/// state and never sync (see the module docs for why each one
/// is on this list). They are stripped before hashing/serving
/// and preserved from the local file on every apply.
pub const LOCAL_ONLY_SECTIONS: [&str; 4] = ["backup_meta", "widget_history", "trash", "user_prefs"];

const TOKEN_HEADER: &str = "x-admindash4-sync-token";
const NODE_HEADER: &str = "x-admindash4-sync-node";
/// Refuse a peer dataset bigger than this (the file is
/// kilobytes-to-megabytes; this is a sanity cap, not a limit
/// anyone should meet).
const MAX_VERSION_BYTES: usize = 64 * 1024 * 1024;
const MAX_PEERS: usize = 20;
const LOG_KEEP: usize = 100;

// ---------------------------------------------------------------------------
// SHA-256 (hand-rolled: the content hash must be stable across
// instances and versions, and a new crypto dependency for one
// hash is not worth it in the 10-year container story. This is
// the textbook FIPS 180-4 algorithm; the tests pin it against
// the published test vectors.)
// ---------------------------------------------------------------------------

const SHA256_K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

pub fn sha256_hex(data: &[u8]) -> String {
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    // Pad: 0x80, zeros, then the bit length as u64 BE, to a
    // multiple of 64 bytes.
    let bit_len = (data.len() as u64).wrapping_mul(8);
    let mut msg = data.to_vec();
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());
    for chunk in msg.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([chunk[i * 4], chunk[i * 4 + 1], chunk[i * 4 + 2], chunk[i * 4 + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let (mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh) =
            (h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7]);
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let t1 = hh.wrapping_add(s1).wrapping_add(ch).wrapping_add(SHA256_K[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);
            hh = g; g = f; f = e; e = d.wrapping_add(t1);
            d = c; c = b; b = a; a = t1.wrapping_add(t2);
        }
        h[0] = h[0].wrapping_add(a); h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c); h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e); h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g); h[7] = h[7].wrapping_add(hh);
    }
    h.iter().map(|x| format!("{x:08x}")).collect()
}

// ---------------------------------------------------------------------------
// Canonical content: what a version's hash actually covers.
// ---------------------------------------------------------------------------

/// The dataset with the per-instance sections removed.
pub fn canonical_value(v: &Value) -> Value {
    let mut out = v.clone();
    if let Value::Object(ref mut m) = out {
        for key in LOCAL_ONLY_SECTIONS {
            m.remove(key);
        }
    }
    out
}

/// Serialise with object keys sorted at every depth, so two
/// instances holding the same dataset hash identically even if
/// their files order keys differently (a hand edit, an older
/// writer). Arrays keep their order — order is data there.
fn stringify_sorted(v: &Value, out: &mut String) {
    match v {
        Value::Object(m) => {
            let mut keys: Vec<&String> = m.keys().collect();
            keys.sort();
            out.push('{');
            for (i, k) in keys.iter().enumerate() {
                if i > 0 { out.push(','); }
                out.push_str(&serde_json::to_string(k).unwrap_or_default());
                out.push(':');
                stringify_sorted(&m[*k], out);
            }
            out.push('}');
        }
        Value::Array(a) => {
            out.push('[');
            for (i, item) in a.iter().enumerate() {
                if i > 0 { out.push(','); }
                stringify_sorted(item, out);
            }
            out.push(']');
        }
        other => out.push_str(&serde_json::to_string(other).unwrap_or_default()),
    }
}

pub fn content_hash(v: &Value) -> String {
    let mut s = String::new();
    stringify_sorted(&canonical_value(v), &mut s);
    sha256_hex(s.as_bytes())
}

fn is_hex64(s: &str) -> bool {
    s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

fn short(id: &str) -> String {
    id.chars().take(8).collect()
}

fn now_rfc3339() -> String {
    chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string()
}

/// Constant-time token comparison (lengths may leak; content
/// must not, byte by byte).
fn token_matches(given: &str, expected: &str) -> bool {
    if expected.is_empty() || given.len() != expected.len() {
        return false;
    }
    let mut diff = 0u8;
    for (a, b) in given.bytes().zip(expected.bytes()) {
        diff |= a ^ b;
    }
    diff == 0
}

// ---------------------------------------------------------------------------
// Config + state (data/sync/*.json — see the module docs for
// why this is a subdirectory and not part of admindash4.json).
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct PeerConfig {
    #[serde(default)]
    pub name: String,
    pub url: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SyncConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub node_id: String,
    #[serde(default)]
    pub node_name: String,
    #[serde(default)]
    pub token: String,
    #[serde(default)]
    pub peers: Vec<PeerConfig>,
    /// Seconds between peer checks (the periodic check Lock
    /// suggested; a nudge usually beats it).
    #[serde(default = "default_poll_secs")]
    pub poll_secs: u64,
    /// Seconds a logged-in browser counts down before it
    /// reloads itself after a synced change lands.
    #[serde(default = "default_reload_secs")]
    pub reload_secs: u64,
}

fn default_poll_secs() -> u64 { 5 }
fn default_reload_secs() -> u64 { 30 }

impl Default for SyncConfig {
    fn default() -> Self {
        SyncConfig {
            enabled: false,
            node_id: String::new(),
            node_name: String::new(),
            token: String::new(),
            peers: vec![],
            poll_secs: default_poll_secs(),
            reload_secs: default_reload_secs(),
        }
    }
}

/// One version of the dataset in the family tree.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct VersionMeta {
    pub vid: String,
    pub content_hash: String,
    #[serde(default)]
    pub parents: Vec<String>,
    /// Which instance made this version ("" for the
    /// deterministic automatic merge of identical copies).
    #[serde(default)]
    pub origin_id: String,
    #[serde(default)]
    pub origin_name: String,
    /// The origin instance's own counter at creation.
    #[serde(default)]
    pub seq: u64,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub schema_version: u32,
    #[serde(default)]
    pub app_version: String,
    /// Plain-language note ("first version", "conflict
    /// resolved keeping …"), shown in Manage.
    #[serde(default)]
    pub note: String,
}

impl VersionMeta {
    fn shape_ok(&self) -> bool {
        is_hex64(&self.vid)
            && is_hex64(&self.content_hash)
            && self.parents.len() <= 64
            && self.parents.iter().all(|p| is_hex64(p))
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct PeerStatus {
    #[serde(default)]
    pub node_id: String,
    #[serde(default)]
    pub node_name: String,
    #[serde(default)]
    pub app_version: String,
    #[serde(default)]
    pub last_check: String,
    #[serde(default)]
    pub last_ok: String,
    #[serde(default)]
    pub last_result: String,
    #[serde(default)]
    pub last_error: String,
    #[serde(default)]
    pub peer_vid: String,
    /// "received" | "sent" | "" — the last data movement with
    /// this peer.
    #[serde(default)]
    pub last_direction: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct LogEntry {
    pub at: String,
    pub kind: String,
    pub message: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct SyncState {
    /// The version whose content this instance's file holds.
    #[serde(default)]
    pub local_vid: Option<String>,
    #[serde(default)]
    pub seq: u64,
    #[serde(default)]
    pub versions: BTreeMap<String, VersionMeta>,
    /// Keyed by peer URL.
    #[serde(default)]
    pub peers: BTreeMap<String, PeerStatus>,
    #[serde(default)]
    pub log: Vec<LogEntry>,
    #[serde(default)]
    pub last_sync_at: String,
    #[serde(default)]
    pub last_sync_direction: String,
    #[serde(default)]
    pub last_sync_result: String,
    /// Signature of the conflict already logged/broadcast, so
    /// a standing conflict does not spam every poll.
    #[serde(default)]
    pub notified_conflict: String,
}

impl SyncState {
    /// Versions that are nobody's parent — the newest state(s).
    pub fn tips(&self) -> Vec<String> {
        let parents: BTreeSet<&str> = self
            .versions
            .values()
            .flat_map(|m| m.parents.iter().map(|p| p.as_str()))
            .collect();
        self.versions
            .keys()
            .filter(|vid| !parents.contains(vid.as_str()))
            .cloned()
            .collect()
    }

    /// Is `anc` an ancestor of `desc` (or the same version)?
    pub fn is_ancestor(&self, anc: &str, desc: &str) -> bool {
        let mut stack = vec![desc.to_string()];
        let mut seen: BTreeSet<String> = BTreeSet::new();
        while let Some(vid) = stack.pop() {
            if vid == anc {
                return true;
            }
            if !seen.insert(vid.clone()) {
                continue;
            }
            if let Some(meta) = self.versions.get(&vid) {
                stack.extend(meta.parents.iter().cloned());
            }
        }
        false
    }

    /// Every ancestor of `vid`, including `vid` itself.
    pub fn ancestors_inclusive(&self, vid: &str) -> BTreeSet<String> {
        let mut out: BTreeSet<String> = BTreeSet::new();
        let mut stack = vec![vid.to_string()];
        while let Some(v) = stack.pop() {
            if !out.insert(v.clone()) {
                continue;
            }
            if let Some(meta) = self.versions.get(&v) {
                stack.extend(meta.parents.iter().cloned());
            }
        }
        out
    }

    /// v0.0.74: the deepest version that is an ancestor of
    /// EVERY tip — the point the copies last agreed, which is
    /// what each candidate's minidiff is computed against.
    /// "Deepest" = not a strict ancestor of any other common
    /// ancestor. A criss-cross history can have several
    /// deepest common ancestors; the tie-break (latest
    /// created_at, then vid) is deterministic so every copy
    /// picks the same one. None when the tips share no
    /// ancestor at all (unrelated roots — e.g. two fresh
    /// installs that never merged).
    pub fn common_ancestor(&self, tips: &[String]) -> Option<String> {
        let mut iter = tips.iter();
        let mut common = self.ancestors_inclusive(iter.next()?);
        for tip in iter {
            let anc = self.ancestors_inclusive(tip);
            common.retain(|v| anc.contains(v));
            if common.is_empty() {
                return None;
            }
        }
        let deepest: Vec<&String> = common
            .iter()
            .filter(|cand| {
                !common.iter().any(|other| {
                    other != *cand && self.is_ancestor(cand, other)
                })
            })
            .collect();
        deepest
            .into_iter()
            .max_by(|a, b| {
                let at = self.versions.get(*a).map(|m| m.created_at.as_str()).unwrap_or("");
                let bt = self.versions.get(*b).map(|m| m.created_at.as_str()).unwrap_or("");
                at.cmp(bt).then_with(|| a.cmp(b))
            })
            .cloned()
    }

    fn push_log(&mut self, kind: &str, message: String) {
        tracing::info!("[sync] {message}");
        self.log.push(LogEntry { at: now_rfc3339(), kind: kind.to_string(), message });
        if self.log.len() > LOG_KEEP {
            let excess = self.log.len() - LOG_KEEP;
            self.log.drain(..excess);
        }
    }
}

/// What reconciliation decided, given the current tree.
#[derive(Debug, PartialEq)]
pub enum Decision {
    UpToDate,
    /// One tip, ahead of us: apply it.
    Apply(String),
    /// Several tips, all identical content: merge silently.
    AutoMerge(Vec<String>),
    /// Several tips with different content: human decides.
    Conflict(Vec<String>),
}

pub fn decide(state: &SyncState) -> Decision {
    let tips = state.tips();
    match tips.len() {
        0 => Decision::UpToDate,
        1 => {
            let tip = &tips[0];
            match &state.local_vid {
                Some(local) if local == tip => Decision::UpToDate,
                Some(local) if state.is_ancestor(local, tip) => Decision::Apply(tip.clone()),
                // Our file holds a version the tree does not
                // know as an ancestor of the tip (state was
                // reset, or ancestry was lost). Never guess:
                // surface it as a conflict of one — the GUI
                // shows it and a human looks. (In practice
                // refresh_local re-registers the local version
                // first, which turns this into a real fork.)
                _ => Decision::Conflict(tips),
            }
        }
        _ => {
            let hashes: BTreeSet<&str> = tips
                .iter()
                .filter_map(|t| state.versions.get(t))
                .map(|m| m.content_hash.as_str())
                .collect();
            if hashes.len() == 1 {
                Decision::AutoMerge(tips)
            } else {
                Decision::Conflict(tips)
            }
        }
    }
}

/// The deterministic automatic-merge version for identical
/// tips: every instance derives the same vid from the same
/// parents + content, so they converge (see module docs).
fn auto_merge_meta(state: &SyncState, tips: &[String]) -> VersionMeta {
    let mut parents = tips.to_vec();
    parents.sort();
    let hash = state
        .versions
        .get(&parents[0])
        .map(|m| m.content_hash.clone())
        .unwrap_or_default();
    let vid = sha256_hex(format!("ad4-sync-automerge\0{}\0{}", parents.join(","), hash).as_bytes());
    let created = parents
        .iter()
        .filter_map(|p| state.versions.get(p))
        .map(|m| m.created_at.clone())
        .max()
        .unwrap_or_default();
    let schema = parents
        .iter()
        .filter_map(|p| state.versions.get(p))
        .map(|m| m.schema_version)
        .max()
        .unwrap_or(0);
    VersionMeta {
        vid,
        content_hash: hash,
        parents,
        origin_id: String::new(),
        origin_name: "automatic merge (identical copies)".to_string(),
        seq: 0,
        created_at: created,
        schema_version: schema,
        app_version: env!("EU_VERSION").to_string(),
        note: "identical copies merged automatically".to_string(),
    }
}

// ---------------------------------------------------------------------------
// Peer URLs + the small HTTP client.
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, PartialEq)]
pub struct PeerUrl {
    pub host: String,
    pub port: u16,
    /// Path prefix when the dashboard sits behind a reverse
    /// proxy under a sub-path ("" normally).
    pub prefix: String,
}

impl PeerUrl {
    pub fn display(&self) -> String {
        if self.port == 80 {
            format!("http://{}{}", self.host, self.prefix)
        } else {
            format!("http://{}:{}{}", self.host, self.port, self.prefix)
        }
    }
    fn path(&self, suffix: &str) -> String {
        format!("{}{}", self.prefix, suffix)
    }
}

/// Parse + validate an admin-typed peer URL. Plain language
/// errors: this text lands in the Manage banner.
pub fn parse_peer_url(raw: &str) -> Result<PeerUrl> {
    let raw = raw.trim().trim_end_matches('/');
    if raw.is_empty() {
        bail!("a peer address is empty");
    }
    if let Some(rest) = raw.strip_prefix("https://") {
        let _ = rest;
        bail!("\"{raw}\" starts with https:// — sync speaks plain http:// to the other copy's dashboard port for now (see notes/SYNC.md). Use the http:// address of the other copy.");
    }
    let rest = raw.strip_prefix("http://").ok_or_else(|| {
        anyhow!("\"{raw}\" does not start with http:// — a peer address looks like http://other-host:8080")
    })?;
    if rest.contains('@') || rest.contains('?') || rest.contains('#') || rest.contains(char::is_whitespace) {
        bail!("\"{raw}\" is not a plain dashboard address (no login, query or spaces allowed)");
    }
    let (authority, prefix) = match rest.find('/') {
        Some(i) => (&rest[..i], rest[i..].trim_end_matches('/').to_string()),
        None => (rest, String::new()),
    };
    if authority.is_empty() {
        bail!("\"{raw}\" has no host name");
    }
    // IPv6 literal [::1]:8080, or host[:port].
    let (host, port) = if let Some(end) = authority.find(']') {
        let host = &authority[..=end];
        let port = match authority[end + 1..].strip_prefix(':') {
            Some(p) => p.parse::<u16>().map_err(|_| anyhow!("\"{raw}\" has a bad port"))?,
            None if authority.len() == end + 1 => 80,
            None => bail!("\"{raw}\" is not a plain dashboard address"),
        };
        (host.to_string(), port)
    } else {
        match authority.rsplit_once(':') {
            Some((h, p)) if !h.is_empty() && p.chars().all(|c| c.is_ascii_digit()) && !p.is_empty() => {
                (h.to_string(), p.parse::<u16>().map_err(|_| anyhow!("\"{raw}\" has a bad port"))?)
            }
            _ => (authority.to_string(), 80),
        }
    };
    if host.is_empty() || port == 0 {
        bail!("\"{raw}\" is not a plain dashboard address");
    }
    Ok(PeerUrl { host, port, prefix })
}

struct HttpResponse {
    status: u16,
    body: Vec<u8>,
}

/// One HTTP/1.1 request to a peer, `Connection: close`, no
/// redirects, no compression (we never offer Accept-Encoding,
/// so the peer answers identity). Handles both Content-Length
/// and chunked bodies — nginx in front of the peer may chunk.
/// Blocking I/O with timeouts: callers run it in
/// `spawn_blocking` or in the sync task's blocking cycle.
fn http_request(
    peer: &PeerUrl,
    method: &str,
    path: &str,
    token: &str,
    node_id: &str,
    node_name: &str,
    read_timeout: Duration,
) -> Result<HttpResponse> {
    let addr = format!("{}:{}", peer.host, peer.port);
    let mut stream = TcpStream::connect(&addr)
        .with_context(|| format!("cannot connect to {} — is the other copy running, and is that its dashboard address?", peer.display()))?;
    stream.set_read_timeout(Some(read_timeout)).ok();
    stream.set_write_timeout(Some(Duration::from_secs(5))).ok();
    let host_header = if peer.port == 80 { peer.host.clone() } else { format!("{}:{}", peer.host, peer.port) };
    let req = format!(
        "{method} {path} HTTP/1.1\r\nHost: {host_header}\r\nConnection: close\r\nAccept: application/json\r\n{TOKEN_HEADER}: {token}\r\n{NODE_HEADER}: {node_id}\r\nX-Admindash4-Sync-Name: {}\r\nContent-Length: 0\r\n\r\n",
        node_name.replace(['\r', '\n'], " ")
    );
    stream.write_all(req.as_bytes()).context("sending the sync request failed")?;
    let mut raw = Vec::new();
    let mut buf = [0u8; 16384];
    loop {
        match stream.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => {
                raw.extend_from_slice(&buf[..n]);
                if raw.len() > MAX_VERSION_BYTES + 65536 {
                    bail!("the peer's answer is larger than {} MB — refusing it", MAX_VERSION_BYTES / (1024 * 1024));
                }
            }
            Err(e) => bail!("reading the peer's answer failed: {e}"),
        }
    }
    parse_http_response(&raw)
}

fn parse_http_response(raw: &[u8]) -> Result<HttpResponse> {
    let split = find_subslice(raw, b"\r\n\r\n").ok_or_else(|| anyhow!("the peer's answer was not HTTP"))?;
    let head = String::from_utf8_lossy(&raw[..split]).into_owned();
    let mut lines = head.lines();
    let status_line = lines.next().unwrap_or_default();
    let status: u16 = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| anyhow!("the peer's answer was not HTTP (\"{status_line}\")"))?;
    let mut chunked = false;
    let mut content_length: Option<usize> = None;
    for line in lines {
        if let Some((name, value)) = line.split_once(':') {
            let value = value.trim();
            match name.trim().to_ascii_lowercase().as_str() {
                "transfer-encoding" if value.to_ascii_lowercase().contains("chunked") => chunked = true,
                "content-length" => content_length = value.parse().ok(),
                _ => {}
            }
        }
    }
    let body_raw = &raw[split + 4..];
    let body = if chunked {
        dechunk(body_raw)?
    } else if let Some(len) = content_length {
        body_raw[..len.min(body_raw.len())].to_vec()
    } else {
        body_raw.to_vec()
    };
    Ok(HttpResponse { status, body })
}

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|w| w == needle)
}

fn dechunk(raw: &[u8]) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    let mut rest = raw;
    loop {
        let line_end = find_subslice(rest, b"\r\n").ok_or_else(|| anyhow!("broken chunked answer from the peer"))?;
        let size_str = String::from_utf8_lossy(&rest[..line_end]).into_owned();
        let size = usize::from_str_radix(size_str.split(';').next().unwrap_or("").trim(), 16)
            .map_err(|_| anyhow!("broken chunked answer from the peer"))?;
        rest = &rest[line_end + 2..];
        if size == 0 {
            break;
        }
        if rest.len() < size + 2 {
            bail!("broken chunked answer from the peer (short chunk)");
        }
        out.extend_from_slice(&rest[..size]);
        rest = &rest[size + 2..]; // chunk + CRLF
    }
    Ok(out)
}

/// Turn a peer's HTTP status into a plain-language error.
fn peer_status_error(peer: &PeerUrl, status: u16, body: &[u8]) -> anyhow::Error {
    let text = String::from_utf8_lossy(body).trim().chars().take(200).collect::<String>();
    match status {
        401 | 403 => anyhow!(
            "{} refused the sync token — the token must be IDENTICAL on every copy (the Sync page on both).",
            peer.display()
        ),
        404 => anyhow!(
            "{} answered 404 — sync is turned off there, or that copy does not offer sync, or the address is not an admindash4 dashboard.",
            peer.display()
        ),
        301 | 302 | 303 | 307 | 308 => anyhow!(
            "{} redirects — sync does not follow redirects; use the other copy's real dashboard address.",
            peer.display()
        ),
        _ => anyhow!("{} answered HTTP {status}: {text}", peer.display()),
    }
}

// ---------------------------------------------------------------------------
// The sync core: config + state + the poll cycle.
// ---------------------------------------------------------------------------

#[derive(Serialize, Deserialize)]
struct HeadResponse {
    node_id: String,
    node_name: String,
    app_version: String,
    schema_version: u32,
    local_vid: Option<String>,
    tips: Vec<VersionMeta>,
    version_count: usize,
}

struct Inner {
    config: SyncConfig,
    state: SyncState,
}

pub struct SyncCore {
    dir: PathBuf,
    store: Arc<JsonFileStore>,
    inner: Mutex<Inner>,
    enabled: AtomicBool,
    /// v0.0.66: true while a check cycle is running — the Sync
    /// page's status badge shows "syncing" (blue) from this.
    cycle_running: AtomicBool,
    wake: Notify,
    cycle_lock: Mutex<()>,
    events: broadcast::Sender<String>,
}

impl SyncCore {
    /// Load config/state if they exist. Creates NOTHING: a
    /// fresh install that never enables sync has no data/sync
    /// directory at all (off means off). A corrupt config or
    /// state file never breaks boot — sync stays off and the
    /// log says why.
    pub fn open(data_dir: &FsPath, store: Arc<JsonFileStore>) -> Arc<Self> {
        let dir = data_dir.join("sync");
        let config: SyncConfig = match fs::read_to_string(dir.join("config.json")) {
            Ok(text) => serde_json::from_str(&text).unwrap_or_else(|e| {
                tracing::warn!("[sync] data/sync/config.json is not readable ({e}) — sync stays OFF until it is fixed or saved again from Manage");
                SyncConfig::default()
            }),
            Err(_) => SyncConfig::default(),
        };
        let state: SyncState = match fs::read_to_string(dir.join("state.json")) {
            Ok(text) => serde_json::from_str(&text).unwrap_or_else(|e| {
                tracing::warn!("[sync] data/sync/state.json is not readable ({e}) — starting with an empty version tree; the next sync may ask a human to resolve, nothing is overwritten");
                SyncState::default()
            }),
            Err(_) => SyncState::default(),
        };
        let enabled = config.enabled && !config.token.is_empty();
        if enabled {
            tracing::info!(
                "[sync] enabled as \"{}\" ({}) with {} peer(s), checking every {}s",
                config.node_name,
                short(&config.node_id),
                config.peers.len(),
                config.poll_secs
            );
        }
        let (events, _) = broadcast::channel(32);
        Arc::new(SyncCore {
            dir,
            store,
            inner: Mutex::new(Inner { config, state }),
            enabled: AtomicBool::new(enabled),
            cycle_running: AtomicBool::new(false),
            wake: Notify::new(),
            cycle_lock: Mutex::new(()),
            events,
        })
    }

    pub fn enabled(&self) -> bool {
        self.enabled.load(Ordering::SeqCst)
    }

    fn candidates_dir(&self) -> PathBuf {
        self.dir.join("candidates")
    }

    fn save_config_locked(&self, inner: &Inner) -> Result<()> {
        fs::create_dir_all(&self.dir)?;
        let text = serde_json::to_string_pretty(&inner.config)?;
        crate::store::write_atomic(&self.dir.join("config.json"), format!("{text}\n").as_bytes())
    }

    fn save_state_locked(&self, inner: &Inner) {
        if let Err(e) = fs::create_dir_all(&self.dir)
            .and_then(|_| serde_json::to_string_pretty(&inner.state).map_err(std::io::Error::other))
            .and_then(|text| {
                crate::store::write_atomic(&self.dir.join("state.json"), format!("{text}\n").as_bytes())
                    .map_err(std::io::Error::other)
            })
        {
            tracing::warn!("[sync] could not save data/sync/state.json: {e}");
        }
    }

    /// The local dataset as a Value + its canonical hash.
    /// v0.0.66: read through the store seam, not the JSON file,
    /// so sync versions the DATASET in either storage mode —
    /// a JSON-mode copy and a SQLite-mode copy hold the same
    /// versions and sync with each other (mixed-mode groups,
    /// which is how copies will migrate one at a time). In JSON
    /// mode `store.get()` still picks up hand edits by mtime,
    /// so a `vi` edit still becomes a version exactly as before.
    fn local_value(&self) -> Result<(Value, String)> {
        if let Some(e) = self.store.last_error() {
            bail!("the local dataset has an error on disk ({e}) — sync is paused until it is fixed");
        }
        let value = self.store.current_value();
        let hash = content_hash(&value);
        Ok((value, hash))
    }

    /// If the local file changed since the version we hold,
    /// register a new version for it (parent: the version we
    /// held). Returns the new meta when one was created. This
    /// is how EVERY local change becomes a version — a GUI
    /// save, a restore, a reset, a hand edit with vi — without
    /// touching a single CRUD handler.
    fn refresh_local_locked(&self, inner: &mut Inner) -> Result<Option<VersionMeta>> {
        let (value, hash) = self.local_value()?;
        if let Some(local) = &inner.state.local_vid {
            if let Some(meta) = inner.state.versions.get(local) {
                if meta.content_hash == hash {
                    return Ok(None);
                }
            }
        }
        inner.state.seq += 1;
        let parents: Vec<String> = inner.state.local_vid.iter().cloned().collect();
        let note = if parents.is_empty() {
            "first version from this copy".to_string()
        } else {
            String::new()
        };
        let vid = sha256_hex(
            format!(
                "ad4-sync-v1\0{hash}\0{}\0{}\0{}",
                parents.join(","),
                inner.config.node_id,
                inner.state.seq
            )
            .as_bytes(),
        );
        let meta = VersionMeta {
            vid: vid.clone(),
            content_hash: hash,
            parents,
            origin_id: inner.config.node_id.clone(),
            origin_name: inner.config.node_name.clone(),
            seq: inner.state.seq,
            created_at: now_rfc3339(),
            schema_version: value.get("schema_version").and_then(Value::as_u64).unwrap_or(0) as u32,
            app_version: env!("EU_VERSION").to_string(),
            note,
        };
        inner.state.versions.insert(vid.clone(), meta.clone());
        inner.state.local_vid = Some(vid);
        inner.state.push_log(
            "local",
            format!(
                "local change on \"{}\" is now version {} (content {})",
                inner.config.node_name,
                short(&meta.vid),
                short(&meta.content_hash)
            ),
        );
        self.save_state_locked(inner);
        Ok(Some(meta))
    }

    fn broadcast(&self, event: Value) {
        let _ = self.events.send(event.to_string());
    }

    /// Apply a version's content to the local file (validated,
    /// backed up, atomic — see store::apply_external_value),
    /// preserving this instance's local-only sections.
    fn apply_version_locked(
        &self,
        inner: &mut Inner,
        meta: &VersionMeta,
        content: &Value,
        description: crate::describe::HistoryText,
    ) -> Result<()> {
        let (local, _) = self.local_value()?;
        let mut merged = canonical_value(content);
        if let Value::Object(m) = &mut merged {
            if let Value::Object(local_map) = &local {
                for key in LOCAL_ONLY_SECTIONS {
                    if let Some(v) = local_map.get(key) {
                        m.insert(key.to_string(), v.clone());
                    }
                }
            }
        }
        self.store.apply_external_value(merged, &description)?;
        inner.state.local_vid = Some(meta.vid.clone());
        inner.state.last_sync_at = now_rfc3339();
        inner.state.last_sync_direction = "received".to_string();
        inner.state.last_sync_result = format!(
            "received version {} from \"{}\"",
            short(&meta.vid),
            meta.origin_name
        );
        inner.state.notified_conflict.clear();
        self.save_state_locked(inner);
        // v0.0.74: a peer held this version and now we do too —
        // proven agreement, so it becomes the minidiff base.
        self.store_base(&meta.vid, content);
        self.broadcast(serde_json::json!({
            "type": "data-changed",
            "origin": meta.origin_name,
            "reload_secs": inner.config.reload_secs,
        }));
        Ok(())
    }

    fn candidate_path(&self, vid: &str) -> PathBuf {
        self.candidates_dir().join(format!("{vid}.json"))
    }

    fn store_candidate(&self, vid: &str, content: &Value) -> Result<()> {
        fs::create_dir_all(self.candidates_dir())?;
        let text = serde_json::to_string_pretty(&canonical_value(content))?;
        crate::store::write_atomic(&self.candidate_path(vid), format!("{text}\n").as_bytes())
    }

    fn load_candidate(&self, vid: &str) -> Option<Value> {
        if !is_hex64(vid) {
            return None;
        }
        fs::read_to_string(self.candidate_path(vid))
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
    }

    fn prune_candidates(&self, inner: &Inner) {
        // Keep candidate files only for current tips we do not
        // hold locally — plus (v0.0.74) the common ancestor of
        // a standing conflict, whose content the minidiff
        // needs; everything else is history's job now.
        let mut keep: BTreeSet<String> = inner.state.tips().into_iter().collect();
        if let Decision::Conflict(tips) = decide(&inner.state) {
            if let Some(anc) = inner.state.common_ancestor(&tips) {
                keep.insert(anc);
            }
        }
        if let Ok(entries) = fs::read_dir(self.candidates_dir()) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().into_owned();
                if let Some(vid) = name.strip_suffix(".json") {
                    if !keep.contains(vid) || inner.state.local_vid.as_deref() == Some(vid) {
                        let _ = fs::remove_file(entry.path());
                    }
                }
            }
        }
    }

    // -----------------------------------------------------------------
    // v0.0.74: the last-agreed base snapshot (conflict minidiff).
    // -----------------------------------------------------------------

    fn base_path(&self) -> PathBuf {
        self.dir.join("base.json")
    }

    /// Remember `content` as the dataset of version `vid` that
    /// this copy knows a peer also held (or that a resolution
    /// just made canonical). Callers decide WHEN agreement is
    /// proven — see the module docs; this just persists it.
    /// Best-effort: a failed write only means a future
    /// conflict falls back to the pairwise diff.
    fn store_base(&self, vid: &str, content: &Value) {
        let payload = serde_json::json!({
            "vid": vid,
            "saved_at": now_rfc3339(),
            "dataset": canonical_value(content),
        });
        let write = fs::create_dir_all(&self.dir).and_then(|_| {
            serde_json::to_string_pretty(&payload)
                .map_err(std::io::Error::other)
                .and_then(|text| {
                    crate::store::write_atomic(&self.base_path(), format!("{text}\n").as_bytes())
                        .map_err(std::io::Error::other)
                })
        });
        if let Err(e) = write {
            tracing::warn!("[sync] could not save data/sync/base.json: {e}");
        }
    }

    /// The stored base: (vid, canonical dataset), when present
    /// and readable. A corrupt base is ignored, never fatal —
    /// the conflict panel falls back to a pairwise diff.
    fn load_base(&self) -> Option<(String, Value)> {
        let text = fs::read_to_string(self.base_path()).ok()?;
        let v: Value = serde_json::from_str(&text).ok()?;
        let vid = v.get("vid").and_then(Value::as_str)?.to_string();
        if !is_hex64(&vid) {
            return None;
        }
        let dataset = v.get("dataset")?.clone();
        Some((vid, dataset))
    }

    /// Advance the base to the version this copy currently
    /// holds. Only call when agreement is proven (peer
    /// confirmed the same local version, apply, automerge,
    /// resolution) — never after a purely local save.
    fn remember_base_locked(&self, inner: &Inner) {
        if let Some(vid) = &inner.state.local_vid {
            if let Ok((value, _)) = self.local_value() {
                self.store_base(vid, &value);
            }
        }
    }
}

/// v0.0.74: what one conflict candidate is diffed against.
#[derive(Clone, Debug, PartialEq)]
pub enum DiffBasis {
    /// The common ancestor / last-agreed base version.
    Ancestor(String),
    /// No usable ancestor content: diffed against this
    /// copy's own candidate (the panel says so).
    ThisCopy,
    /// The candidate's content is not fetched yet.
    Unavailable,
}

/// One candidate in the conflict panel / export zip.
#[derive(Clone, Debug)]
pub struct ConflictCandidate {
    pub meta: VersionMeta,
    pub is_local: bool,
    pub dataset: Option<Value>,
    pub diff_lines: Vec<String>,
    pub basis: DiffBasis,
}

/// The whole conflict, ready to render or export.
#[derive(Clone, Debug)]
pub struct ConflictReport {
    pub candidates: Vec<ConflictCandidate>,
    /// The ancestor version the diffs run against, when its
    /// content is available (exact common ancestor, or the
    /// last-agreed base when that is an ancestor of every tip).
    pub ancestor_meta: Option<VersionMeta>,
    pub ancestor_dataset: Option<Value>,
}

impl SyncCore {
    /// Build the conflict report: every tip (two or more —
    /// multi-host forks list them all), each with its dataset
    /// and its minidiff. Diff basis, in order of preference:
    ///   1. the exact common ancestor's content, when held
    ///      (fetched as a candidate, or the base snapshot);
    ///   2. the last-agreed base, when it is an ancestor of
    ///      every tip (diffs then include any changes between
    ///      the base and the true fork point — still exactly
    ///      "what changed since we last agreed", and the panel
    ///      names the base version);
    ///   3. this copy's candidate (pairwise), labelled as such.
    /// Returns None when there is no conflict.
    fn conflict_report(&self, inner: &Inner) -> Option<ConflictReport> {
        let Decision::Conflict(tips) = decide(&inner.state) else {
            return None;
        };
        let local_vid = inner.state.local_vid.clone();
        let dataset_of = |vid: &str| -> Option<Value> {
            if local_vid.as_deref() == Some(vid) {
                self.local_value().ok().map(|(v, _)| canonical_value(&v))
            } else {
                self.load_candidate(vid)
            }
        };
        // Ancestor content hunt (preference order above).
        let ancestor_vid = inner.state.common_ancestor(&tips);
        let base = self.load_base();
        let (ancestor_meta, ancestor_dataset) = {
            let exact = ancestor_vid.as_ref().and_then(|vid| {
                let content = self
                    .load_candidate(vid)
                    .or_else(|| match &base {
                        Some((bvid, data)) if bvid == vid => Some(data.clone()),
                        _ => None,
                    })
                    .or_else(|| dataset_of(vid));
                content.map(|data| (vid.clone(), data))
            });
            let usable_base = match (&exact, &base) {
                (None, Some((bvid, data)))
                    if tips.iter().all(|t| inner.state.is_ancestor(bvid, t)) =>
                {
                    Some((bvid.clone(), data.clone()))
                }
                _ => None,
            };
            match exact.or(usable_base) {
                Some((vid, data)) => (
                    inner.state.versions.get(&vid).cloned(),
                    Some(data),
                ),
                None => (None, None),
            }
        };
        // Pairwise fallback base: this copy's candidate, else
        // the first candidate whose content we hold.
        let local_dataset = local_vid.as_ref().and_then(|v| dataset_of(v));
        let mut candidates: Vec<ConflictCandidate> = tips
            .iter()
            .filter_map(|vid| {
                let meta = inner.state.versions.get(vid)?.clone();
                let is_local = local_vid.as_deref() == Some(vid.as_str());
                let dataset = dataset_of(vid);
                let (diff_lines, basis) = match (&dataset, &ancestor_dataset) {
                    (Some(data), Some(anc)) => (
                        crate::describe::describe_change_lines(anc, data),
                        DiffBasis::Ancestor(
                            ancestor_meta
                                .as_ref()
                                .map(|m| m.vid.clone())
                                .unwrap_or_default(),
                        ),
                    ),
                    (Some(data), None) => match &local_dataset {
                        Some(local) if !is_local => (
                            crate::describe::describe_change_lines(local, data),
                            DiffBasis::ThisCopy,
                        ),
                        _ => (vec![], DiffBasis::ThisCopy),
                    },
                    (None, _) => (vec![], DiffBasis::Unavailable),
                };
                Some(ConflictCandidate { meta, is_local, dataset, diff_lines, basis })
            })
            .collect();
        // Human order: oldest first, this copy's card marked.
        candidates.sort_by(|a, b| {
            a.meta
                .created_at
                .cmp(&b.meta.created_at)
                .then_with(|| a.meta.origin_name.cmp(&b.meta.origin_name))
                .then_with(|| a.meta.vid.cmp(&b.meta.vid))
        });
        Some(ConflictReport { candidates, ancestor_meta, ancestor_dataset })
    }
}

struct ExchangeOutcome {
    message: String,
    head: HeadResponse,
    new_metas: Vec<VersionMeta>,
    fetched: Vec<(VersionMeta, Value)>,
    unknown_tips: Vec<VersionMeta>,
}

impl SyncCore {
    /// Fetch + validate one version's content from a peer.
    /// The content hash MUST match the advertised metadata —
    /// a peer (or a middlebox) serving different bytes than it
    /// advertised is refused, never applied.
    fn fetch_version(
        &self,
        peer: &PeerUrl,
        config: &SyncConfig,
        meta: &VersionMeta,
    ) -> Result<Value> {
        let resp = http_request(
            peer,
            "GET",
            &peer.path(&format!("/api/sync/version/{}", meta.vid)),
            &config.token,
            &config.node_id,
            &config.node_name,
            Duration::from_secs(30),
        )?;
        if resp.status != 200 {
            return Err(peer_status_error(peer, resp.status, &resp.body));
        }
        let text = String::from_utf8(resp.body)
            .map_err(|_| anyhow!("{} sent a version that is not UTF-8 text — refusing it", peer.display()))?;
        // Same validation as a backup restore candidate:
        // parses, schema understood, fits the model.
        let value = self
            .store
            .validate_candidate_text(&text, &format!("sync version {} from {}", short(&meta.vid), peer.display()))
            .map_err(|e| anyhow!("{} sent version {} but it does not load here ({e:#}) — nothing was changed. If it says the schema is newer, upgrade this copy to the same admindash4 version as the others.", peer.display(), short(&meta.vid)))?;
        let hash = content_hash(&value);
        if hash != meta.content_hash {
            bail!(
                "{} sent version {} whose content hash ({}) does not match its metadata ({}) — refusing it, nothing was changed",
                peer.display(),
                short(&meta.vid),
                short(&hash),
                short(&meta.content_hash)
            );
        }
        Ok(value)
    }

    /// One peer check: head, then (only when it advertises a
    /// tip we do not know) the version tree + the unknown
    /// tips' contents. Runs WITHOUT the state lock held —
    /// holding it across network I/O would deadlock two peers
    /// that check each other at the same moment (each waiting
    /// for the other's head handler to take its lock). The
    /// caller merges the outcome under the lock.
    fn exchange_peer(
        &self,
        config: &SyncConfig,
        known: &BTreeSet<String>,
        missing_content: &[VersionMeta],
        local_hash: &str,
        peer_cfg: &PeerConfig,
    ) -> Result<ExchangeOutcome> {
        let peer = parse_peer_url(&peer_cfg.url)?;
        let resp = http_request(
            &peer,
            "GET",
            &peer.path("/api/sync/head"),
            &config.token,
            &config.node_id,
            &config.node_name,
            Duration::from_secs(10),
        )?;
        if resp.status != 200 {
            return Err(peer_status_error(&peer, resp.status, &resp.body));
        }
        let head: HeadResponse = serde_json::from_slice(&resp.body)
            .map_err(|_| anyhow!("{} answered, but not like an admindash4 sync peer — is that address really another admindash4 copy?", peer.display()))?;
        if head.node_id == config.node_id {
            bail!(
                "{} has the SAME sync identity as this copy — its data directory was probably copied from here. On one of the two, open the Sync page and press \"This is a copy — give it a new identity\". Nothing was synced with it.",
                peer.display()
            );
        }
        let unknown_tips: Vec<VersionMeta> = head
            .tips
            .iter()
            .filter(|t| t.shape_ok() && !known.contains(&t.vid))
            .cloned()
            .collect();
        if unknown_tips.is_empty() && missing_content.is_empty() {
            return Ok(ExchangeOutcome {
                message: format!("\"{}\" is in step (version {})", head.node_name, short(head.local_vid.as_deref().unwrap_or("-"))),
                head,
                new_metas: vec![],
                fetched: vec![],
                unknown_tips,
            });
        }
        // Fetch the family tree + contents BEFORE merging
        // anything, so a failure mid-way changes nothing.
        let mut new_metas: Vec<VersionMeta> = vec![];
        if !unknown_tips.is_empty() {
            let resp = http_request(
                &peer,
                "GET",
                &peer.path("/api/sync/versions"),
                &config.token,
                &config.node_id,
                &config.node_name,
                Duration::from_secs(15),
            )?;
            if resp.status != 200 {
                return Err(peer_status_error(&peer, resp.status, &resp.body));
            }
            let all: Vec<VersionMeta> = serde_json::from_slice(&resp.body)
                .map_err(|_| anyhow!("{} sent a version list this copy cannot read", peer.display()))?;
            new_metas = all
                .into_iter()
                .filter(|m| m.shape_ok() && !known.contains(&m.vid))
                .collect();
        }
        let mut fetched: Vec<(VersionMeta, Value)> = vec![];
        for meta in unknown_tips.iter().chain(missing_content.iter()) {
            if meta.content_hash == local_hash {
                continue;
            }
            match self.fetch_version(&peer, config, meta) {
                Ok(value) => fetched.push((meta.clone(), value)),
                Err(e) => {
                    // A missing-content retry failing on THIS
                    // peer is fine (another peer may hold it);
                    // an unknown tip we cannot fetch blocks
                    // the merge — its ancestry without content
                    // could strand a conflict we cannot show.
                    if unknown_tips.iter().any(|t| t.vid == meta.vid) {
                        return Err(e);
                    }
                }
            }
        }
        Ok(ExchangeOutcome {
            message: format!("\"{}\" checked", head.node_name),
            head,
            new_metas,
            fetched,
            unknown_tips,
        })
    }

    /// After exchanging with every peer: fast-forward, merge
    /// identical tips, or surface the conflict. Returns true
    /// when our head changed (peers should be nudged so a
    /// change relays A → B → C without waiting for C's poll).
    fn reconcile(&self, inner: &mut Inner) -> Result<bool> {
        match decide(&inner.state) {
            Decision::UpToDate => Ok(false),
            Decision::AutoMerge(tips) => {
                let meta = auto_merge_meta(&inner.state, &tips);
                let local_hash = self.local_value()?.1;
                inner.state.versions.insert(meta.vid.clone(), meta.clone());
                if local_hash == meta.content_hash {
                    inner.state.local_vid = Some(meta.vid.clone());
                    inner.state.push_log(
                        "merged",
                        format!(
                            "identical copies merged automatically into version {} ({} parents, nothing to choose)",
                            short(&meta.vid),
                            tips.len()
                        ),
                    );
                    inner.state.notified_conflict.clear();
                    self.save_state_locked(inner);
                    self.remember_base_locked(inner);
                    self.prune_candidates(inner);
                    Ok(true)
                } else {
                    // Our content is not the tips' content
                    // (we were behind AND the tips forked):
                    // apply the shared content like a normal
                    // fast-forward to the merge version.
                    let content = tips
                        .iter()
                        .find_map(|t| self.load_candidate(t))
                        .ok_or_else(|| anyhow!("the identical versions' content is not stored here yet — will retry next check"))?;
                    let desc = sync_history_description(&meta, "desc.sync_merged");
                    self.apply_version_locked(inner, &meta, &content, desc)?;
                    inner.state.push_log(
                        "merged",
                        format!("identical copies merged automatically; applied version {}", short(&meta.vid)),
                    );
                    self.save_state_locked(inner);
                    self.prune_candidates(inner);
                    Ok(true)
                }
            }
            Decision::Apply(vid) => {
                let meta = inner
                    .state
                    .versions
                    .get(&vid)
                    .cloned()
                    .ok_or_else(|| anyhow!("version {} vanished from the tree", short(&vid)))?;
                let content = match self.load_candidate(&vid) {
                    Some(v) => v,
                    None => {
                        // Content equals what we already hold
                        // (e.g. a resolution keeping our copy,
                        // made elsewhere): just move the marker.
                        let (_local, hash) = self.local_value()?;
                        if hash == meta.content_hash {
                            inner.state.local_vid = Some(vid.clone());
                            inner.state.push_log(
                                "received",
                                format!(
                                    "version {} from \"{}\" holds the same content as this copy — now in step, no reload needed",
                                    short(&vid),
                                    meta.origin_name
                                ),
                            );
                            inner.state.notified_conflict.clear();
                            self.save_state_locked(inner);
                            self.remember_base_locked(inner);
                            self.prune_candidates(inner);
                            return Ok(true);
                        }
                        bail!("version {} content is not stored here yet — will fetch it on the next check", short(&vid));
                    }
                };
                let desc = sync_history_description(&meta, "desc.sync_received");
                self.apply_version_locked(inner, &meta, &content, desc)?;
                inner.state.push_log(
                    "received",
                    format!(
                        "applied version {} from \"{}\" (content {}); logged-in browsers were told to reload",
                        short(&meta.vid),
                        meta.origin_name,
                        short(&meta.content_hash)
                    ),
                );
                self.save_state_locked(inner);
                self.prune_candidates(inner);
                Ok(true)
            }
            Decision::Conflict(tips) => {
                let signature = tips.join(",");
                if inner.state.notified_conflict != signature {
                    inner.state.notified_conflict = signature;
                    let names: Vec<String> = tips
                        .iter()
                        .filter_map(|t| inner.state.versions.get(t))
                        .map(|m| format!("{} from \"{}\" ({})", short(&m.vid), m.origin_name, m.created_at))
                        .collect();
                    inner.state.push_log(
                        "conflict",
                        format!(
                            "CONFLICT: {} versions diverged ({}). Nothing was overwritten anywhere — an admin picks the winner in the Sync page.",
                            tips.len(),
                            names.join("; ")
                        ),
                    );
                    inner.state.last_sync_at = now_rfc3339();
                    inner.state.last_sync_result =
                        "conflict — waiting for an admin to pick a version in the Sync page".to_string();
                    self.save_state_locked(inner);
                    self.broadcast(serde_json::json!({ "type": "conflict" }));
                }
                Ok(false)
            }
        }
    }

    fn nudge_peers(&self, config: &SyncConfig) {
        for peer_cfg in &config.peers {
            if let Ok(peer) = parse_peer_url(&peer_cfg.url) {
                let _ = http_request(
                    &peer,
                    "POST",
                    &peer.path("/api/sync/nudge"),
                    &config.token,
                    &config.node_id,
                    &config.node_name,
                    Duration::from_secs(3),
                );
            }
        }
    }

    /// One full check: register local changes, exchange with
    /// every peer, reconcile, nudge peers when our head moved.
    /// Blocking (HTTP + file I/O) — call from spawn_blocking
    /// or the sync task. Returns a plain-language summary.
    pub fn run_cycle(&self) -> String {
        let _guard = match self.cycle_lock.try_lock() {
            Ok(g) => g,
            Err(_) => return "a sync check is already running".to_string(),
        };
        self.cycle_running.store(true, Ordering::SeqCst);
        let out = self.run_cycle_locked();
        self.cycle_running.store(false, Ordering::SeqCst);
        out
    }

    fn run_cycle_locked(&self) -> String {
        let mut summary: Vec<String> = vec![];
        let mut head_changed = false;
        // Phase 1 (locked): register local changes, snapshot
        // what the exchanges need.
        let (config, known, missing_content, local_hash) = {
            let mut inner = self.inner.lock().unwrap();
            if !inner.config.enabled || inner.config.token.is_empty() {
                return "sync is off".to_string();
            }
            match self.refresh_local_locked(&mut inner) {
                Ok(Some(meta)) => {
                    head_changed = true;
                    summary.push(format!("local version {} registered", short(&meta.vid)));
                }
                Ok(None) => {}
                Err(e) => {
                    let msg = format!("{e:#}");
                    inner.state.last_sync_result = msg.clone();
                    self.save_state_locked(&inner);
                    return msg;
                }
            }
            let mut missing: Vec<VersionMeta> = inner
                .state
                .tips()
                .iter()
                .filter(|vid| inner.state.local_vid.as_deref() != Some(vid.as_str()))
                .filter(|vid| self.load_candidate(vid).is_none())
                .filter_map(|vid| inner.state.versions.get(vid).cloned())
                .collect();
            // v0.0.74: in a conflict, also fetch the common
            // ancestor's content when we do not hold it (a peer
            // serves it from its base snapshot) — that is what
            // the minidiff diffs each candidate against.
            if let Decision::Conflict(tips) = decide(&inner.state) {
                if let Some(anc) = inner.state.common_ancestor(&tips) {
                    let have = self.load_candidate(&anc).is_some()
                        || self.load_base().is_some_and(|(bvid, _)| bvid == anc)
                        || inner.state.local_vid.as_deref() == Some(anc.as_str());
                    if !have {
                        if let Some(meta) = inner.state.versions.get(&anc).cloned() {
                            missing.push(meta);
                        }
                    }
                }
            }
            let local_hash = self.local_value().map(|(_, h)| h).unwrap_or_default();
            (
                inner.config.clone(),
                inner.state.versions.keys().cloned().collect::<BTreeSet<String>>(),
                missing,
                local_hash,
            )
        };
        // Phase 2 (unlocked): talk to peers. No state lock is
        // held across the network (see exchange_peer).
        let mut outcomes: Vec<(PeerConfig, Result<ExchangeOutcome>)> = vec![];
        for peer_cfg in &config.peers {
            let outcome = self.exchange_peer(&config, &known, &missing_content, &local_hash, peer_cfg);
            outcomes.push((peer_cfg.clone(), outcome));
        }
        // Phase 3 (locked): merge outcomes, reconcile.
        let mut inner = self.inner.lock().unwrap();
        // A local save may have landed while we were talking;
        // register it before deciding anything.
        match self.refresh_local_locked(&mut inner) {
            Ok(Some(_)) => head_changed = true,
            Ok(None) => {}
            Err(e) => summary.push(format!("{e:#}")),
        }
        let mut peer_local_vids: Vec<Option<String>> = vec![];
        for (peer_cfg, outcome) in outcomes {
            let at = now_rfc3339();
            match outcome {
                Ok(out) => {
                    for meta in out.new_metas {
                        inner.state.versions.insert(meta.vid.clone(), meta);
                    }
                    for (meta, value) in &out.fetched {
                        if let Err(e) = self.store_candidate(&meta.vid, value) {
                            tracing::warn!("[sync] could not store candidate {}: {e:#}", short(&meta.vid));
                        }
                    }
                    if !out.unknown_tips.is_empty() {
                        inner.state.push_log(
                            "received",
                            format!(
                                "learned {} new version(s) from \"{}\" ({}), newest {} from \"{}\"",
                                out.unknown_tips.len(),
                                out.head.node_name,
                                peer_cfg.url,
                                short(&out.unknown_tips[0].vid),
                                out.unknown_tips[0].origin_name
                            ),
                        );
                    }
                    let status = inner.state.peers.entry(peer_cfg.url.clone()).or_default();
                    status.node_id = out.head.node_id.clone();
                    status.node_name = out.head.node_name.clone();
                    status.app_version = out.head.app_version.clone();
                    status.peer_vid = out.head.local_vid.clone().unwrap_or_default();
                    status.last_check = at.clone();
                    status.last_ok = at;
                    status.last_result = out.message.clone();
                    status.last_error.clear();
                    peer_local_vids.push(out.head.local_vid.clone());
                    summary.push(out.message);
                }
                Err(e) => {
                    let msg = format!("{e:#}");
                    let is_new_error = inner
                        .state
                        .peers
                        .get(&peer_cfg.url)
                        .map(|st| st.last_error != msg)
                        .unwrap_or(true);
                    if is_new_error {
                        inner.state.push_log("error", format!("peer {}: {msg}", peer_cfg.url));
                    }
                    let status = inner.state.peers.entry(peer_cfg.url.clone()).or_default();
                    status.last_check = at;
                    status.last_error = msg.clone();
                    status.last_result = "check failed".to_string();
                    summary.push(msg);
                }
            }
        }
        match self.reconcile(&mut inner) {
            Ok(changed) => {
                head_changed |= changed;
                if changed {
                    summary.push("head updated".to_string());
                }
            }
            Err(e) => {
                let msg = format!("{e:#}");
                inner.state.push_log("error", msg.clone());
                summary.push(msg);
            }
        }
        if matches!(decide(&inner.state), Decision::Conflict(_)) {
            summary.push("CONFLICT waiting on the Sync page".to_string());
        }
        // v0.0.74: proven agreement advances the minidiff base.
        // A peer reporting the SAME local version we hold, with
        // no conflict standing, means that version is common
        // ground. A purely local save while peers are down
        // never reaches this (no peer reported it), so the
        // base stays at the fork point — exactly what the
        // conflict minidiff needs.
        if matches!(decide(&inner.state), Decision::UpToDate)
            && inner.state.local_vid.is_some()
            && peer_local_vids
                .iter()
                .any(|v| v.is_some() && *v == inner.state.local_vid)
        {
            self.remember_base_locked(&inner);
        }
        self.save_state_locked(&inner);
        let config = inner.config.clone();
        drop(inner);
        if head_changed {
            self.nudge_peers(&config);
        }
        summary.join("; ")
    }

    /// Human resolution: keep `winner_vid`'s content, merge
    /// every tip into one new version, propagate. The losing
    /// versions stay in History & backups (the apply backs up
    /// first) and in the version tree forever.
    pub fn resolve_conflict(&self, winner_vid: &str) -> Result<String> {
        let _guard = self.cycle_lock.lock().unwrap();
        let mut inner = self.inner.lock().unwrap();
        if !inner.config.enabled {
            bail!("sync is off");
        }
        self.refresh_local_locked(&mut inner)?;
        let tips = inner.state.tips();
        if tips.len() < 2 {
            bail!("there is no conflict to resolve right now");
        }
        let winner = inner
            .state
            .versions
            .get(winner_vid)
            .cloned()
            .ok_or_else(|| anyhow!("that version is not known here"))?;
        if !tips.contains(&winner_vid.to_string()) {
            bail!("that version is not one of the conflicting tips");
        }
        let (_, local_hash) = self.local_value()?;
        inner.state.seq += 1;
        let mut parents = tips.clone();
        parents.sort();
        let vid = sha256_hex(
            format!(
                "ad4-sync-v1\0{}\0{}\0{}\0{}",
                winner.content_hash,
                parents.join(","),
                inner.config.node_id,
                inner.state.seq
            )
            .as_bytes(),
        );
        let meta = VersionMeta {
            vid: vid.clone(),
            content_hash: winner.content_hash.clone(),
            parents,
            origin_id: inner.config.node_id.clone(),
            origin_name: inner.config.node_name.clone(),
            seq: inner.state.seq,
            created_at: now_rfc3339(),
            schema_version: winner.schema_version,
            app_version: env!("EU_VERSION").to_string(),
            note: format!(
                "conflict resolved on \"{}\" keeping the version from \"{}\" ({})",
                inner.config.node_name,
                winner.origin_name,
                short(&winner.vid)
            ),
        };
        inner.state.versions.insert(vid.clone(), meta.clone());
        let desc = sync_history_description(&meta, "desc.sync_resolved");
        if local_hash != winner.content_hash {
            let content = self
                .load_candidate(winner_vid)
                .ok_or_else(|| anyhow!("the winning version's content is not stored here yet — press \"Check peers now\" and try again"))?;
            self.apply_version_locked(&mut inner, &meta, &content, desc)?;
        } else {
            inner.state.local_vid = Some(vid.clone());
            inner.state.notified_conflict.clear();
            inner.state.last_sync_at = now_rfc3339();
            inner.state.last_sync_direction = "resolved".to_string();
            inner.state.last_sync_result = format!("conflict resolved keeping version {}", short(winner_vid));
        }
        let resolved_msg = format!(
            "conflict resolved on \"{}\" keeping version {} from \"{}\"; merge version {} will propagate to every copy",
            inner.config.node_name,
            short(winner_vid),
            winner.origin_name,
            short(&vid)
        );
        inner.state.push_log("resolved", resolved_msg);
        self.save_state_locked(&inner);
        // v0.0.74: the resolution is the new common ground
        // (it propagates to every copy), so it becomes the
        // minidiff base for any future fork.
        self.remember_base_locked(&inner);
        self.prune_candidates(&inner);
        let config = inner.config.clone();
        drop(inner);
        self.nudge_peers(&config);
        Ok(format!(
            "Conflict resolved: kept the version from \"{}\". The other version(s) are still in History & backups. Every copy will converge on the next check.",
            winner.origin_name
        ))
    }
}

/// The History/backup description for a sync apply.
/// v0.0.65 stored ONE bilingual string ("Sync: … / 同期: …")
/// because the poll loop has no acting request whose language
/// it could borrow — and Lock duly saw English and Japanese
/// on one History line (v0.0.77). Now both languages are
/// stored structured (HistoryText) and History renders only
/// the viewing browser's; old bilingual entries are split at
/// render time (describe::legacy_render).
fn sync_history_description(meta: &VersionMeta, key: &str) -> crate::describe::HistoryText {
    crate::describe::HistoryText::from_keyf(
        key,
        &[
            ("version", &short(&meta.vid)),
            ("origin", meta.origin_name.as_str()),
            ("created", meta.created_at.as_str()),
            ("content", &short(&meta.content_hash)),
        ],
    )
}

impl SyncCore {
    /// Save config from the Manage form (validated by the
    /// handler). Generates the node identity on first save.
    pub fn save_config(&self, mut config: SyncConfig) -> Result<()> {
        let mut inner = self.inner.lock().unwrap();
        if config.node_id.is_empty() {
            config.node_id = if inner.config.node_id.is_empty() {
                uuid::Uuid::new_v4().simple().to_string()
            } else {
                inner.config.node_id.clone()
            };
        }
        if config.node_name.trim().is_empty() {
            config.node_name = format!("admindash4-{}", short(&config.node_id));
        }
        let was_enabled = inner.config.enabled;
        inner.config = config;
        self.save_config_locked(&inner)?;
        self.enabled
            .store(inner.config.enabled && !inner.config.token.is_empty(), Ordering::SeqCst);
        let saved_msg = format!(
            "sync settings saved on \"{}\": {}, {} peer(s), check every {}s, browser reload after {}s",
            inner.config.node_name,
            if inner.config.enabled { "ON" } else { "OFF" },
            inner.config.peers.len(),
            inner.config.poll_secs,
            inner.config.reload_secs
        );
        inner.state.push_log("config", saved_msg);
        if was_enabled && !inner.config.enabled {
            inner.state.push_log("config", "sync turned OFF — this copy no longer checks peers and refuses sync requests; its data is untouched".to_string());
        }
        self.save_state_locked(&inner);
        drop(inner);
        self.wake.notify_waiters();
        Ok(())
    }

    pub fn config(&self) -> SyncConfig {
        self.inner.lock().unwrap().config.clone()
    }

    /// v0.0.66: the Enable Sync toggle (Manage → Site settings).
    /// Flips the ONE `enabled` flag in data/sync/config.json,
    /// preserving peers/token/identity/settings exactly. Turning
    /// it on before a token/peers exist is allowed: the Sync
    /// page then shows "needs setup" and no traffic happens
    /// until both exist (the peer endpoints keep answering 404
    /// while the token is empty).
    pub fn set_enabled(&self, enabled: bool) -> Result<()> {
        let mut inner = self.inner.lock().unwrap();
        if inner.config.enabled == enabled {
            return Ok(());
        }
        inner.config.enabled = enabled;
        if inner.config.node_id.is_empty() {
            inner.config.node_id = uuid::Uuid::new_v4().simple().to_string();
        }
        if inner.config.node_name.trim().is_empty() {
            inner.config.node_name = format!("admindash4-{}", short(&inner.config.node_id));
        }
        self.save_config_locked(&inner)?;
        self.enabled
            .store(inner.config.enabled && !inner.config.token.is_empty(), Ordering::SeqCst);
        inner.state.push_log(
            "config",
            if enabled {
                "sync ENABLED (Manage / Sync page toggle; configure peers + token on the Sync page)".to_string()
            } else {
                "sync DISABLED (Manage / Sync page toggle) — this copy no longer checks peers and refuses sync requests; peers, token and data are kept".to_string()
            },
        );
        self.save_state_locked(&inner);
        drop(inner);
        self.wake.notify_waiters();
        Ok(())
    }

    /// v0.0.66: remove one peer by URL (the Sync page's Remove
    /// button). This copy simply stops checking that address.
    /// Versions already received from it stay in the version
    /// tree and in the dataset — removing a peer is not an undo.
    /// The other copy is not told; remove this copy there too if
    /// it should stop checking back. Re-adding the address is
    /// the undo.
    pub fn remove_peer(&self, url: &str) -> Result<String> {
        let mut inner = self.inner.lock().unwrap();
        let before = inner.config.peers.len();
        inner.config.peers.retain(|p| p.url != url);
        if inner.config.peers.len() == before {
            bail!("no peer with address {url} is listed");
        }
        inner.state.peers.remove(url);
        self.save_config_locked(&inner)?;
        inner.state.push_log("config", format!("peer {url} removed — this copy no longer checks it; versions already received from it stay"));
        self.save_state_locked(&inner);
        drop(inner);
        self.wake.notify_waiters();
        Ok(format!("Peer {url} removed. This copy no longer checks it. Data already received from it stays; re-add the address to undo."))
    }

    /// v0.0.66: one-word status for the Sync page badge:
    /// "off" | "setup" | "syncing" | "conflict" | "error" | "ok".
    pub fn status_word(&self) -> &'static str {
        let inner = self.inner.lock().unwrap();
        self.status_word_locked(&inner)
    }

    fn status_word_locked(&self, inner: &Inner) -> &'static str {
        if !inner.config.enabled {
            return "off";
        }
        if matches!(decide(&inner.state), Decision::Conflict(_)) {
            return "conflict";
        }
        if self.cycle_running.load(Ordering::SeqCst) {
            return "syncing";
        }
        if inner.config.token.is_empty() || inner.config.peers.is_empty() {
            return "setup";
        }
        if inner.config.peers.iter().any(|p| {
            inner.state.peers.get(&p.url).is_some_and(|st| !st.last_error.is_empty())
        }) {
            return "error";
        }
        "ok"
    }

    /// v0.0.76 (item 3): the home-page banner for an admin
    /// when sync is enabled but NOT green — Lock asked for
    /// the same treatment the data-file error gets
    /// (pages.rs `tree_error`: a `div.banner.error` at the
    /// top of home, seen after logging in): "if the system
    /// is not in a GREEN sync state ... that should be shown
    /// on the admindash after logging in as admin in kinda
    /// the same location as if there was a admindash4.json
    /// conflict".
    ///
    /// Which states banner (the judgement call, documented):
    ///   * "conflict" — YES. A human must pick a version;
    ///     this is exactly the not-green state that must not
    ///     wait until someone visits /sync.
    ///   * "error" (peer problem) — YES, with the peer's own
    ///     last error message, so the admin sees WHAT is
    ///     wrong, not just that something is.
    ///   * "setup" (enabled, no token/peers yet) — YES. Sync
    ///     was switched on but is not syncing anything; that
    ///     is not green either, and the fix is on /sync.
    ///   * "syncing" — NO. A check running right now is
    ///     transient and usually ends green seconds later;
    ///     bannering it would flash an alarm on healthy
    ///     copies. If it ends in conflict/error, THAT state
    ///     banners on the next home load.
    ///   * "off" / "ok" — NO. Off is a choice (the Sync page
    ///     and navbar already hide sync entirely), ok is
    ///     green.
    /// The banner is NOT dismissible, exactly like the
    /// data-file banner it mirrors: it stands while the
    /// state stands and is gone by itself once sync is
    /// green again — no dismissal state to go stale.
    /// Returns (status word, detail): detail is the
    /// respective error message when there is one (the
    /// conflict note / the peer error); empty means the
    /// caller shows the badge's explanation sentence.
    /// Admin-only is the CALLER's gate (pages.rs), like the
    /// Sync page itself.
    pub fn home_banner(&self) -> Option<(&'static str, String)> {
        let inner = self.inner.lock().unwrap();
        match self.status_word_locked(&inner) {
            "conflict" => Some(("conflict", inner.state.last_sync_result.clone())),
            "error" => {
                let detail = inner
                    .config
                    .peers
                    .iter()
                    .find_map(|p| {
                        inner
                            .state
                            .peers
                            .get(&p.url)
                            .filter(|st| !st.last_error.is_empty())
                            .map(|st| format!("{} — {}", p.url, st.last_error))
                    })
                    .unwrap_or_default();
                Some(("error", detail))
            }
            "setup" => Some(("setup", String::new())),
            _ => None,
        }
    }

    /// Test one peer address with a token (the form's, so it
    /// works before saving). Blocking HTTP.
    pub fn test_peer(&self, url: &str, token: &str) -> Result<String> {
        let peer = parse_peer_url(url)?;
        let config = self.config();
        let resp = http_request(
            &peer,
            "GET",
            &peer.path("/api/sync/head"),
            token,
            &config.node_id,
            &config.node_name,
            Duration::from_secs(10),
        )?;
        if resp.status != 200 {
            return Err(peer_status_error(&peer, resp.status, &resp.body));
        }
        let head: HeadResponse = serde_json::from_slice(&resp.body)
            .map_err(|_| anyhow!("{} answered, but not like an admindash4 sync peer", peer.display()))?;
        if !config.node_id.is_empty() && head.node_id == config.node_id {
            bail!("that address is THIS copy (same sync identity) — a peer must be a different copy");
        }
        Ok(format!(
            "Connection OK: \"{}\" (admindash4 {}, schema v{}) at {}, current version {}, {} version(s) known there.",
            head.node_name,
            head.app_version,
            head.schema_version,
            peer.display(),
            short(head.local_vid.as_deref().unwrap_or("-")),
            head.version_count
        ))
    }

    /// "This is a copy — give it a new identity": for a data
    /// directory cloned from another instance. New node id,
    /// empty version tree; peers/token/settings kept. The
    /// next check registers this copy's content as a fresh
    /// first version — if it differs from the others, that is
    /// a conflict a human resolves, never an overwrite.
    pub fn new_identity(&self) -> Result<String> {
        let _guard = self.cycle_lock.lock().unwrap();
        let mut inner = self.inner.lock().unwrap();
        inner.config.node_id = uuid::Uuid::new_v4().simple().to_string();
        if inner.config.node_name.is_empty() {
            inner.config.node_name = format!("admindash4-{}", short(&inner.config.node_id));
        }
        inner.state = SyncState::default();
        self.save_config_locked(&inner)?;
        let identity_msg = format!(
            "new sync identity {} for \"{}\" (cloned-copy reset); version tree cleared, peers and token kept",
            short(&inner.config.node_id),
            inner.config.node_name
        );
        inner.state.push_log("config", identity_msg);
        self.save_state_locked(&inner);
        let _ = fs::remove_dir_all(self.candidates_dir());
        drop(inner);
        self.wake.notify_waiters();
        Ok("New identity created. Press \"Check peers now\": if this copy's data differs from the others you will get a conflict to resolve (nothing is overwritten); if it is identical, the copies merge automatically.".to_string())
    }

    pub fn wake(&self) {
        self.wake.notify_waiters();
    }

    /// The background task. Parked on a notification while
    /// sync is off (no timer, no traffic — off means off);
    /// while on, one cycle per poll interval, woken early by
    /// a nudge, a config save, or "Check peers now".
    pub fn spawn(self: &Arc<Self>) {
        let core = self.clone();
        tokio::spawn(async move {
            loop {
                let (enabled, poll) = {
                    let inner = core.inner.lock().unwrap();
                    (inner.config.enabled && !inner.config.token.is_empty(), inner.config.poll_secs.max(2))
                };
                if !enabled {
                    core.wake.notified().await;
                    continue;
                }
                let c = core.clone();
                let _ = tokio::task::spawn_blocking(move || c.run_cycle()).await;
                tokio::select! {
                    _ = tokio::time::sleep(Duration::from_secs(poll)) => {}
                    _ = core.wake.notified() => {}
                }
            }
        });
    }
}

// ---------------------------------------------------------------------------
// HTTP handlers: peer endpoints + Manage actions.
// ---------------------------------------------------------------------------

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/sync", get(sync_page))
        .route("/api/sync/head", get(peer_head))
        .route("/api/sync/versions", get(peer_versions))
        .route("/api/sync/version/{vid}", get(peer_version))
        .route("/api/sync/nudge", post(peer_nudge))
        .route("/api/sync/events", get(sync_events))
        .route("/admin/sync/save", post(admin_save))
        .route("/admin/sync/test", post(admin_test))
        .route("/admin/sync/now", post(admin_now))
        .route("/admin/sync/toggle", post(admin_toggle))
        .route("/admin/sync/resolve", post(admin_resolve))
        .route("/admin/sync/conflict-export.zip", get(admin_conflict_export))
        .route("/admin/sync/new-identity", post(admin_new_identity))
        .route("/admin/sync/remove-peer", post(admin_remove_peer))
}

/// Gate for peer endpoints: sync off → 404 (the endpoints do
/// not exist), wrong token → 401. Returns the config clone.
fn peer_gate(st: &AppState, headers: &HeaderMap) -> Result<SyncConfig, Response> {
    let config = st.sync.config();
    if !config.enabled || config.token.is_empty() {
        return Err(StatusCode::NOT_FOUND.into_response());
    }
    let given = headers
        .get(TOKEN_HEADER)
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    if !token_matches(given, &config.token) {
        return Err((StatusCode::UNAUTHORIZED, "sync token does not match").into_response());
    }
    Ok(config)
}

async fn peer_head(State(st): State<AppState>, headers: HeaderMap) -> Response {
    let config = match peer_gate(&st, &headers) {
        Ok(c) => c,
        Err(r) => return r,
    };
    // Register a just-saved local change before answering, so
    // a peer's check sees it immediately instead of one poll
    // later. Cheap: one file read + hash.
    let core = st.sync.clone();
    let head = tokio::task::spawn_blocking(move || {
        let mut inner = core.inner.lock().unwrap();
        let _ = core.refresh_local_locked(&mut inner);
        let tips = inner
            .state
            .tips()
            .iter()
            .filter_map(|vid| inner.state.versions.get(vid).cloned())
            .collect();
        HeadResponse {
            node_id: config.node_id.clone(),
            node_name: config.node_name.clone(),
            app_version: env!("EU_VERSION").to_string(),
            schema_version: crate::schema::current_version(crate::schema::AD4_STEPS),
            local_vid: inner.state.local_vid.clone(),
            tips,
            version_count: inner.state.versions.len(),
        }
    })
    .await;
    match head {
        Ok(head) => axum::Json(head).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn peer_versions(State(st): State<AppState>, headers: HeaderMap) -> Response {
    if let Err(r) = peer_gate(&st, &headers) {
        return r;
    }
    let versions: Vec<VersionMeta> = {
        let inner = st.sync.inner.lock().unwrap();
        inner.state.versions.values().cloned().collect()
    };
    axum::Json(versions).into_response()
}

async fn peer_version(State(st): State<AppState>, headers: HeaderMap, Path(vid): Path<String>) -> Response {
    let config = match peer_gate(&st, &headers) {
        Ok(c) => c,
        Err(r) => return r,
    };
    if !is_hex64(&vid) {
        return StatusCode::NOT_FOUND.into_response();
    }
    let core = st.sync.clone();
    let from_node = headers
        .get(NODE_HEADER)
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default()
        .to_string();
    let from_name = headers
        .get("x-admindash4-sync-name")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default()
        .to_string();
    let result = tokio::task::spawn_blocking(move || -> Option<String> {
        let mut inner = core.inner.lock().unwrap();
        let _ = core.refresh_local_locked(&mut inner);
        let content = if inner.state.local_vid.as_deref() == Some(vid.as_str()) {
            core.local_value().ok().map(|(v, _)| canonical_value(&v))
        } else {
            // v0.0.74: also serve the last-agreed base, so a
            // peer in conflict can fetch the common ancestor's
            // content for its minidiff. The requester still
            // verifies the content hash against the version
            // metadata, so a stale base can never be applied
            // as something it is not.
            core.load_candidate(&vid).or_else(|| match core.load_base() {
                Some((bvid, data)) if bvid == vid => Some(data),
                _ => None,
            })
        }?;
        // Record the sending direction for the status table.
        let peer_url = inner
            .state
            .peers
            .iter()
            .find(|(_, s)| s.node_id == from_node)
            .map(|(url, _)| url.clone());
        if let Some(url) = peer_url {
            if let Some(status) = inner.state.peers.get_mut(&url) {
                status.last_direction = "sent".to_string();
            }
        }
        inner.state.last_sync_at = now_rfc3339();
        inner.state.last_sync_direction = "sent".to_string();
        inner.state.last_sync_result = format!(
            "sent version {} to \"{}\"",
            short(&vid),
            if from_name.is_empty() { "a peer" } else { &from_name }
        );
        inner.state.push_log(
            "sent",
            format!(
                "sent version {} to \"{}\" ({})",
                short(&vid),
                if from_name.is_empty() { "a peer" } else { &from_name },
                short(&from_node)
            ),
        );
        core.save_state_locked(&inner);
        let _ = config;
        serde_json::to_string_pretty(&content).ok()
    })
    .await;
    match result {
        Ok(Some(text)) => (
            [(axum::http::header::CONTENT_TYPE, "application/json")],
            text,
        )
            .into_response(),
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn peer_nudge(State(st): State<AppState>, headers: HeaderMap) -> Response {
    if let Err(r) = peer_gate(&st, &headers) {
        return r;
    }
    st.sync.wake();
    StatusCode::NO_CONTENT.into_response()
}

/// SSE for logged-in browsers: data-changed / conflict
/// events. Anonymous → 404 (they are never told), sync off
/// → 404.
async fn sync_events(State(st): State<AppState>, v: Viewer) -> Response {
    if !v.logged_in() || !st.sync.enabled() {
        return StatusCode::NOT_FOUND.into_response();
    }
    let rx = st.sync.events.subscribe();
    let stream = BroadcastStream::new(rx).filter_map(|res| match res {
        Ok(text) => Some(Ok::<Event, std::convert::Infallible>(Event::default().data(text))),
        Err(_) => None,
    });
    Sse::new(stream)
        .keep_alive(KeepAlive::new().interval(Duration::from_secs(25)).text("heartbeat"))
        .into_response()
}

fn require_admin(v: &Viewer) -> Result<(), AppError> {
    if v.is_admin() {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}

fn redirect_msg(msg: &str, is_error: bool) -> Response {
    let key = if is_error { "sync_error" } else { "sync_msg" };
    let encoded: String = msg
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();
    Redirect::to(&format!("/sync?{key}={encoded}")).into_response()
}

/// Parse an application/x-www-form-urlencoded body into
/// (name, value) pairs, preserving repeats. The peer rows
/// repeat `peer_name`/`peer_url`, and serde_urlencoded
/// cannot collect repeated keys into a Vec — so this form is
/// parsed by hand (small, and the pairing rule is visible:
/// the i-th peer_url belongs with the i-th peer_name).
fn parse_form_pairs(body: &str) -> Vec<(String, String)> {
    fn decode(s: &str) -> String {
        let bytes = s.as_bytes();
        let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
        let mut i = 0;
        while i < bytes.len() {
            match bytes[i] {
                b'+' => { out.push(b' '); i += 1; }
                b'%' if i + 2 < bytes.len() => {
                    let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("");
                    match u8::from_str_radix(hex, 16) {
                        Ok(b) => { out.push(b); i += 3; }
                        Err(_) => { out.push(bytes[i]); i += 1; }
                    }
                }
                b => { out.push(b); i += 1; }
            }
        }
        String::from_utf8_lossy(&out).into_owned()
    }
    body.split('&')
        .filter(|pair| !pair.is_empty())
        .map(|pair| match pair.split_once('=') {
            Some((k, v)) => (decode(k), decode(v)),
            None => (decode(pair), String::new()),
        })
        .collect()
}

async fn admin_save(State(st): State<AppState>, v: Viewer, body: String) -> Result<Response, AppError> {
    require_admin(&v)?;
    let pairs = parse_form_pairs(&body);
    let field = |name: &str| {
        pairs.iter().find(|(k, _)| k == name).map(|(_, v)| v.clone()).unwrap_or_default()
    };
    // v0.0.66: on/off is the Enable Sync toggle in Manage →
    // Site settings (the one flag in data/sync/config.json);
    // this form only edits the settings and preserves it.
    let enabled = st.sync.config().enabled;
    if !enabled {
        return Ok(redirect_msg(
            "Sync is disabled — tick Sync on/off at the top of this page (or Enable Sync in Manage → Site settings) first.",
            true,
        ));
    }
    let token = field("token").trim().to_string();
    if !token.is_empty() && token.chars().count() < 16 {
        return Ok(redirect_msg(
            "The shared secret token needs at least 16 characters — press \"Generate a token\", then paste the SAME token into every copy.",
            true,
        ));
    }
    if token.chars().any(char::is_whitespace) {
        return Ok(redirect_msg("The token must not contain spaces.", true));
    }
    let names: Vec<String> = pairs.iter().filter(|(k, _)| k == "peer_name").map(|(_, v)| v.clone()).collect();
    let urls: Vec<String> = pairs.iter().filter(|(k, _)| k == "peer_url").map(|(_, v)| v.clone()).collect();
    let mut peers: Vec<PeerConfig> = vec![];
    for (i, url) in urls.iter().enumerate() {
        let url = url.trim();
        if url.is_empty() {
            continue;
        }
        match parse_peer_url(url) {
            Ok(parsed) => {
                let normalized = parsed.display();
                if peers.iter().any(|p: &PeerConfig| p.url == normalized) {
                    continue;
                }
                peers.push(PeerConfig {
                    name: names.get(i).map(|s| s.trim().to_string()).unwrap_or_default(),
                    url: normalized,
                });
            }
            Err(e) => return Ok(redirect_msg(&format!("{e:#}"), true)),
        }
    }
    if peers.len() > MAX_PEERS {
        return Ok(redirect_msg(&format!("At most {MAX_PEERS} peers — that is plenty for a homelab."), true));
    }
    // Saving with no peers / no token yet is allowed (the
    // beginner flow fills this page in over a few visits); the
    // status badge says "needs setup" and nothing syncs until
    // both exist. The save message below says so plainly.
    let poll_secs = field("poll_secs").trim().parse::<u64>().unwrap_or(5).clamp(2, 300);
    let reload_secs = field("reload_secs").trim().parse::<u64>().unwrap_or(30).clamp(5, 300);
    let node_name = field("node_name").trim().chars().take(60).collect::<String>();
    let current = st.sync.config();
    let config = SyncConfig {
        enabled,
        node_id: current.node_id,
        node_name,
        token,
        peers,
        poll_secs,
        reload_secs,
    };
    match st.sync.save_config(config) {
        Ok(()) => {
            // Check right away so the status below is fresh.
            let core = st.sync.clone();
            let summary = tokio::task::spawn_blocking(move || core.run_cycle()).await.unwrap_or_default();
            Ok(redirect_msg(
                &format!("Sync settings saved. First check: {summary}"),
                false,
            ))
        }
        Err(e) => Ok(redirect_msg(&format!("Could not save sync settings: {e:#}"), true)),
    }
}

#[derive(Deserialize)]
struct TestForm {
    peer_url: String,
    token: Option<String>,
}

async fn admin_test(State(st): State<AppState>, v: Viewer, Form(f): Form<TestForm>) -> Result<Response, AppError> {
    require_admin(&v)?;
    let token = f.token.unwrap_or_default().trim().to_string();
    let token = if token.is_empty() { st.sync.config().token } else { token };
    let core = st.sync.clone();
    let url = f.peer_url.clone();
    let result = tokio::task::spawn_blocking(move || core.test_peer(&url, &token)).await;
    match result {
        Ok(Ok(msg)) => Ok(redirect_msg(&msg, false)),
        Ok(Err(e)) => Ok(redirect_msg(&format!("{e:#}"), true)),
        Err(_) => Ok(redirect_msg("The connection test did not finish.", true)),
    }
}

async fn admin_now(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    let core = st.sync.clone();
    let summary = tokio::task::spawn_blocking(move || core.run_cycle()).await.unwrap_or_default();
    Ok(redirect_msg(&format!("Check finished: {summary}"), false))
}

/// v0.0.68 (item 1): the Sync page's own on/off checkbox at
/// the top, beside the status badge. It flips the SAME one
/// `enabled` flag in data/sync/config.json as Manage → Site
/// settings → Enable Sync (SyncCore::set_enabled) — two
/// controls, one truth, so changing either is reflected in
/// the other on its next render. Admin-only, like the page.
#[derive(Deserialize)]
struct ToggleForm {
    sync_enabled: Option<String>,
}

async fn admin_toggle(State(st): State<AppState>, v: Viewer, Form(f): Form<ToggleForm>) -> Result<Response, AppError> {
    require_admin(&v)?;
    let enabled = f.sync_enabled.is_some();
    match st.sync.set_enabled(enabled) {
        Ok(()) => Ok(redirect_msg(
            if enabled {
                "Sync turned ON. Configure the token and peers below if you have not yet."
            } else {
                "Sync turned OFF. This copy no longer checks peers; peers, token and data are kept."
            },
            false,
        )),
        Err(e) => Ok(redirect_msg(&format!("Could not change sync on/off: {e:#}"), true)),
    }
}

#[derive(Deserialize)]
struct ResolveForm {
    vid: String,
}

async fn admin_resolve(State(st): State<AppState>, v: Viewer, Form(f): Form<ResolveForm>) -> Result<Response, AppError> {
    require_admin(&v)?;
    let core = st.sync.clone();
    let vid = f.vid.clone();
    let result = tokio::task::spawn_blocking(move || core.resolve_conflict(&vid)).await;
    match result {
        Ok(Ok(msg)) => Ok(redirect_msg(&msg, false)),
        Ok(Err(e)) => Ok(redirect_msg(&format!("{e:#}"), true)),
        Err(_) => Ok(redirect_msg("Resolving did not finish.", true)),
    }
}

/// v0.0.74: GET /admin/sync/conflict-export.zip — every
/// conflict candidate's full dataset JSON plus metadata, for
/// a manual diff before choosing (Lock's ask). Admin-only,
/// like the Sync page itself: the datasets contain user
/// passwords and item secrets, exactly like admindash4.json,
/// and the README inside says so. Contents:
///   * `README.txt` — what this is, the secrets warning, how
///     to diff (candidate vs ancestor, candidate vs candidate);
///   * `conflict.json` — machine-readable metadata: exported
///     from/at, the ancestor version, and per candidate the
///     version metadata, its file name, its minidiff lines;
///   * `ancestor-<vid>.json` — the last-agreed dataset the
///     minidiffs run against, when its content is held;
///   * `candidate-<vid>-<origin>.json` — one per tip (a
///     `NOT-FETCHED.txt` note instead when a candidate's
///     content has not been fetched yet).
/// Datasets are the canonical synced form (per-instance
/// sections stripped — the same bytes sync versions).
async fn admin_conflict_export(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    let core = st.sync.clone();
    let bytes = tokio::task::spawn_blocking(move || -> Result<Vec<u8>, String> {
        let (report, node_name, node_id) = {
            let inner = core.inner.lock().unwrap();
            let report = core
                .conflict_report(&inner)
                .ok_or_else(|| "there is no sync conflict right now".to_string())?;
            (report, inner.config.node_name.clone(), inner.config.node_id.clone())
        };
        let slug = |name: &str| -> String {
            let s: String = name
                .chars()
                .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' })
                .collect();
            let s = s.trim_matches('-').to_string();
            if s.is_empty() { "copy".to_string() } else { s }
        };
        let mut candidate_meta = vec![];
        let mut files: Vec<(String, Vec<u8>)> = vec![];
        for cand in &report.candidates {
            let file = match &cand.dataset {
                Some(data) => {
                    let name = format!(
                        "candidate-{}-{}.json",
                        short(&cand.meta.vid),
                        slug(&cand.meta.origin_name)
                    );
                    let text = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
                    files.push((name.clone(), format!("{text}\n").into_bytes()));
                    Some(name)
                }
                None => None,
            };
            candidate_meta.push(serde_json::json!({
                "vid": cand.meta.vid,
                "content_hash": cand.meta.content_hash,
                "parents": cand.meta.parents,
                "origin_name": cand.meta.origin_name,
                "origin_id": cand.meta.origin_id,
                "seq": cand.meta.seq,
                "created_at": cand.meta.created_at,
                "schema_version": cand.meta.schema_version,
                "app_version": cand.meta.app_version,
                "note": cand.meta.note,
                "is_this_copy": cand.is_local,
                "file": file,
                "diff_basis": match &cand.basis {
                    DiffBasis::Ancestor(vid) => format!("ancestor:{vid}"),
                    DiffBasis::ThisCopy => "this-copy".to_string(),
                    DiffBasis::Unavailable => "unavailable".to_string(),
                },
                "minidiff": cand.diff_lines,
            }));
        }
        let ancestor_file = match (&report.ancestor_meta, &report.ancestor_dataset) {
            (Some(meta), Some(data)) => {
                let name = format!("ancestor-{}.json", short(&meta.vid));
                let text = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
                files.push((name.clone(), format!("{text}\n").into_bytes()));
                Some(name)
            }
            _ => None,
        };
        let meta_json = serde_json::json!({
            "format": "admindash4-sync-conflict",
            "format_version": 1,
            "exported_at": now_rfc3339(),
            "exported_from": {
                "node_name": node_name,
                "node_id": node_id,
                "app_version": env!("EU_VERSION"),
            },
            "ancestor": report.ancestor_meta.as_ref().map(|m| serde_json::json!({
                "vid": m.vid,
                "content_hash": m.content_hash,
                "origin_name": m.origin_name,
                "created_at": m.created_at,
                "schema_version": m.schema_version,
                "file": ancestor_file,
            })),
            "candidates": candidate_meta,
        });
        let readme = format!(
            "admindash4 sync conflict export\n===============================\n\nExported from \"{}\" at {} (UTC).\n\nWARNING: every candidate file is a complete admindash4 dataset —\nit contains user passwords and item secrets, exactly like\ndata/admindash4.json. Treat this zip like the data file itself:\ndo not email it, do not commit it, delete it when you are done.\n\nWhat is inside:\n  conflict.json          metadata + the minidiff lines from the Sync page\n  candidate-*.json       one full dataset per conflicting version\n  ancestor-*.json        the last version every copy agreed on\n                         (when this copy holds its content)\n\nHow to compare by hand:\n  diff -u ancestor-*.json candidate-<a>.json   what side A changed\n  diff -u ancestor-*.json candidate-<b>.json   what side B changed\n  diff -u candidate-<a>.json candidate-<b>.json  the two sides directly\n\nNothing here changes the conflict: pick the winner on the Sync\npage (\"Keep this version\"). The versions you do not keep stay\nin History & backups on each copy.\n",
            node_name,
            now_rfc3339()
        );
        let mut w = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        let opts = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        let add = |w: &mut zip::ZipWriter<std::io::Cursor<Vec<u8>>>, name: &str, bytes: &[u8]| -> Result<(), String> {
            use std::io::Write as _;
            w.start_file(name, opts).map_err(|e| e.to_string())?;
            w.write_all(bytes).map_err(|e| e.to_string())?;
            Ok(())
        };
        add(&mut w, "README.txt", readme.as_bytes())?;
        let meta_text = serde_json::to_string_pretty(&meta_json).map_err(|e| e.to_string())?;
        add(&mut w, "conflict.json", format!("{meta_text}\n").as_bytes())?;
        for (name, bytes) in &files {
            add(&mut w, name, bytes)?;
        }
        if report.candidates.iter().any(|c| c.dataset.is_none()) {
            add(
                &mut w,
                "NOT-FETCHED.txt",
                b"One or more candidates' content has not been fetched to this copy yet,\nso no candidate-*.json is included for them. Press \"Check peers now\"\non the Sync page and export again.\n",
            )?;
        }
        w.finish().map(|c| c.into_inner()).map_err(|e| e.to_string())
    })
    .await
    .map_err(|_| AppError::bad("export did not finish".to_string()))?
    .map_err(AppError::bad)?;
    let stamp = chrono::Utc::now().format("%Y%m%d-%H%M%S");
    let filename = format!("admindash4-sync-conflict-{stamp}.zip");
    Ok((
        [
            (
                axum::http::header::CONTENT_TYPE,
                axum::http::HeaderValue::from_static("application/zip"),
            ),
            (
                axum::http::header::CONTENT_DISPOSITION,
                axum::http::HeaderValue::from_str(&format!(
                    "attachment; filename=\"{filename}\""
                ))
                .map_err(|_| AppError::bad("download filename".to_string()))?,
            ),
        ],
        bytes,
    )
        .into_response())
}

async fn admin_new_identity(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    match st.sync.new_identity() {
        Ok(msg) => Ok(redirect_msg(&msg, false)),
        Err(e) => Ok(redirect_msg(&format!("{e:#}"), true)),
    }
}

fn summarize_dataset(v: &Value) -> String {
    fn count_nodes(nodes: Option<&Vec<Value>>) -> usize {
        nodes
            .map(|list| {
                list.iter()
                    .map(|n| 1 + count_nodes(n.get("children").and_then(Value::as_array)))
                    .sum()
            })
            .unwrap_or(0)
    }
    let title = v
        .get("site")
        .and_then(|s| s.get("site_title"))
        .and_then(Value::as_str)
        .unwrap_or("-");
    let tree = count_nodes(v.get("tree").and_then(|t| t.get("nodes")).and_then(Value::as_array));
    let posts = v.get("posts").and_then(|p| p.get("posts")).and_then(Value::as_array).map(|a| a.len()).unwrap_or(0);
    let widgets = v.get("widgets").and_then(|w| w.get("widgets")).and_then(Value::as_array).map(|a| a.len()).unwrap_or(0);
    crate::i18n::tf(
        "sync.candidate_summary",
        &[
            ("title", title),
            ("tree", &tree.to_string()),
            ("posts", &posts.to_string()),
            ("widgets", &widgets.to_string()),
        ],
    )
}

// ---------------------------------------------------------------------------
// The Sync page (v0.0.66): its own admin-only webapp page at
// /sync, moved out of Manage. It reads top to bottom as the
// beginner flow Lock asked for: status badge (subnav, like
// CopyPasta/RemoteShell/Kanban), "is this the first copy?",
// "is there already a first copy?", "after setup every copy
// can edit", then the settings, peers, conflict choice, log,
// and the SQLite CLI how-to at the bottom. While sync is
// disabled the whole settings area is one disabled <fieldset>
// — grey and unclickable — and the banner points at the Enable
// Sync toggle in Manage → Site settings.
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct SyncQuery {
    sync_msg: Option<String>,
    sync_error: Option<String>,
}

#[derive(Deserialize)]
struct RemovePeerForm {
    peer_url: String,
}

async fn admin_remove_peer(State(st): State<AppState>, v: Viewer, Form(f): Form<RemovePeerForm>) -> Result<Response, AppError> {
    require_admin(&v)?;
    match st.sync.remove_peer(f.peer_url.trim()) {
        Ok(msg) => Ok(redirect_msg(&msg, false)),
        Err(e) => Ok(redirect_msg(&format!("{e:#}"), true)),
    }
}

async fn sync_page(State(st): State<AppState>, v: Viewer, Query(q): Query<SyncQuery>) -> Response {
    if !v.is_admin() {
        // Admin-only, same gating as Manage: anonymous and
        // non-admin viewers never see token or peer addresses.
        return Redirect::to("/login?next=/sync").into_response();
    }
    let core = &st.sync;
    // v0.0.74: the conflict report (candidates + minidiffs) is
    // built under the lock, once — the page then renders plain
    // data, no candidate files are re-read per card.
    let (config, state, conflict) = {
        let inner = core.inner.lock().unwrap();
        (
            inner.config.clone(),
            inner.state.clone(),
            core.conflict_report(&inner),
        )
    };
    let head_meta = state
        .local_vid
        .as_ref()
        .and_then(|vid| state.versions.get(vid).cloned());
    let mut rows: Vec<PeerConfig> = config.peers.clone();
    while rows.len() < 3 {
        rows.push(PeerConfig::default());
    }
    rows.push(PeerConfig::default());
    let log_tail: Vec<LogEntry> = state.log.iter().rev().take(15).cloned().collect();
    let status = core.status_word();
    let (storage_mode, json_size, sqlite_size, sqlite_updated) = st.data.storage_summary();
    let title = crate::i18n::t("sync.heading");
    layout::shell(
        &st,
        &v,
        Shell { title: &title, current: "/sync", search_index: None, async_css: false, frame_page: false },
        html! {
            main.wide.sync-page id="sync-page" {
                // v0.0.69 (item 1): the floating subnav, like
                // CopyPasta's — and now actually floating. The
                // .cp-subnav rules live in pages.css, which this
                // page never loaded (CopyPasta and RemoteShell
                // each link it at the bottom of their page), so
                // the bar rendered as a plain static block with
                // every control crammed onto wrapped lines next
                // to the badge (measured: position:static, 147px
                // tall at 1440px). The link at the bottom of
                // this page + placeSubnav in sync.ts (the same
                // top-offset logic copypasta.ts uses) make it
                // the same sticky floating bar. Layout inside:
                // title + badge on the left, the controls
                // (on/off, sync-now icon, Check peers now,
                // Manage) as their own group on the right with
                // real spacing, and the badge's explanation
                // sentence on its own full-width row below —
                // nothing sits tight against the badge any more.
                div.cp-subnav.sync-subnav #sync-subnav {
                    div.cp-nav-group.sync-subnav-status {
                        h1.cp-title { (layout::icon("refresh-cw")) " " (crate::i18n::t("sync.nav")) }
                        span class=(format!("sync-badge sync-badge-{status}")) data-sync-status=(status) {
                            (crate::i18n::t(&format!("sync.badge_{status}")))
                        }
                    }
                    div.cp-nav-group.sync-subnav-controls {
                        // v0.0.68 (item 1): the on/off checkbox
                        // beside the badge — the same switch as
                        // Manage → Site settings → Enable Sync
                        // (one flag, data/sync/config.json).
                        // sync.ts submits on change; without JS
                        // the noscript button applies it.
                        form.sync-toggle-form method="post" action="/admin/sync/toggle" {
                            label.inline.sync-toggle title=(crate::i18n::t("sync.toggle_title")) {
                                input type="checkbox" name="sync_enabled" value="1" checked[config.enabled] data-sync-toggle="1";
                                (crate::i18n::t("sync.toggle"))
                            }
                            noscript { button.btn.small type="submit" { (crate::i18n::t("sync.toggle")) } }
                        }
                        // v0.0.68 (item 1): force-sync icon —
                        // the same run_cycle as "Check peers
                        // now" below, just at the top and as an
                        // icon. Disabled (greyed) while sync is
                        // off or not set up (no token / no
                        // peers); sync.ts spins it while the
                        // check runs, and the result lands in
                        // the banner + badge after the redirect.
                        @let force_ready = config.enabled && !config.token.is_empty() && !config.peers.is_empty();
                        form.sync-force-form method="post" action="/admin/sync/now" {
                            button.btn.sync-force type="submit" disabled[!force_ready]
                                title=(crate::i18n::t(if force_ready { "sync.force_title" } else { "sync.force_unavailable" }))
                                aria-label=(crate::i18n::t("sync.force")) data-sync-force="1" {
                                (layout::icon("refresh-cw"))
                            }
                        }
                        form method="post" action="/admin/sync/now" {
                            button.btn type="submit" disabled[!config.enabled] { (crate::i18n::t("sync.check_now")) }
                        }
                        a.btn href="/admin/tree#manage-site" { (crate::i18n::t("sync.manage_link")) }
                    }
                    span.muted.sync-badge-msg {
                        (crate::i18n::t(&format!("sync.badge_{status}_msg")))
                    }
                }
                @if let Some(msg) = &q.sync_msg {
                    div.banner { strong { (crate::i18n::t("sync.heading")) } " — " (msg) }
                }
                @if let Some(msg) = &q.sync_error {
                    div.banner.error { strong { (crate::i18n::t("sync.heading")) } " — " (msg) }
                }
                p.muted { (crate::i18n::t("sync.intro")) }
                @if !config.enabled {
                    div.banner.error.sync-disabled-banner {
                        strong { (crate::i18n::t("sync.disabled_heading")) }
                        " " (crate::i18n::t("sync.disabled_text"))
                        " " a href="/admin/tree#manage-site" { (crate::i18n::t("sync.disabled_link")) }
                    }
                }
                section.sync-step {
                    h2 { (crate::i18n::t("sync.step1_heading")) }
                    p { (crate::i18n::t("sync.step1_text")) }
                }
                section.sync-step {
                    h2 { (crate::i18n::t("sync.step2_heading")) }
                    p { (crate::i18n::t("sync.step2_text")) }
                }
                section.sync-step {
                    h2 { (crate::i18n::t("sync.step3_heading")) }
                    p { (crate::i18n::t("sync.step3_text")) }
                    p { (crate::i18n::t("sync.safety_text")) }
                    p { (crate::i18n::t("sync.when_text")) }
                    p { (crate::i18n::t("sync.countdown_text")) }
                    p { (crate::i18n::t("sync.limits_text")) }
                }
                @if config.enabled {
                    @if let Some(report) = &conflict {
                    div.banner.error {
                        strong { (crate::i18n::t("sync.conflict_heading")) }
                        " " (crate::i18n::t("sync.conflict_intro"))
                    }
                    // v0.0.74: say what the minidiffs are
                    // measured against — the last version every
                    // copy agreed on, or (fallback) this copy.
                    @if let Some(anc) = &report.ancestor_meta {
                        p.muted.sync-conflict-basis {
                            (crate::i18n::tf("sync.conflict_basis_ancestor", &[
                                ("vid", &short(&anc.vid)),
                                ("name", &anc.origin_name),
                                ("at", &anc.created_at),
                            ]))
                        }
                    } @else {
                        p.muted.sync-conflict-basis { (crate::i18n::t("sync.conflict_basis_this_copy")) }
                    }
                    @for cand in &report.candidates {
                        @let meta = &cand.meta;
                        @let summary = cand.dataset.as_ref().map(summarize_dataset)
                            .unwrap_or_else(|| crate::i18n::t("sync.candidate_not_stored"));
                        div.sync-candidate data-sync-candidate=(short(&meta.vid)) {
                            p {
                                strong {
                                    (crate::i18n::tf("sync.candidate_from", &[("name", &meta.origin_name)]))
                                    @if cand.is_local { " " (crate::i18n::t("sync.candidate_this_copy")) }
                                }
                                br;
                                (crate::i18n::tf("sync.candidate_meta", &[
                                    ("vid", &short(&meta.vid)),
                                    ("hash", &short(&meta.content_hash)),
                                    ("at", &meta.created_at),
                                ]))
                                br;
                                (summary)
                                @if !meta.note.is_empty() { br; (meta.note) }
                            }
                            // The minidiff: every change this
                            // side made since the basis version,
                            // named (added / edited / deleted),
                            // first lines visible, the rest one
                            // click away in <details>.
                            @if cand.basis == DiffBasis::Unavailable {
                                p.muted { (crate::i18n::t("sync.candidate_diff_unavailable")) }
                            } @else if cand.diff_lines.is_empty() {
                                p.muted.sync-diff-none {
                                    @if cand.is_local && report.ancestor_meta.is_none() {
                                        (crate::i18n::t("sync.candidate_diff_this_copy"))
                                    } @else {
                                        (crate::i18n::t("sync.candidate_diff_none"))
                                    }
                                }
                            } @else {
                                p.sync-diff-count {
                                    strong {
                                        (crate::i18n::tf("sync.candidate_diff_count", &[
                                            ("n", &cand.diff_lines.len().to_string()),
                                        ]))
                                    }
                                }
                                ul.sync-diff {
                                    @for line in cand.diff_lines.iter().take(8) {
                                        li { (line) }
                                    }
                                }
                                @if cand.diff_lines.len() > 8 {
                                    details.sync-diff-more {
                                        summary {
                                            (crate::i18n::tf("sync.candidate_diff_more", &[
                                                ("n", &(cand.diff_lines.len() - 8).to_string()),
                                            ]))
                                        }
                                        ul.sync-diff {
                                            @for line in cand.diff_lines.iter().skip(8) {
                                                li { (line) }
                                            }
                                        }
                                    }
                                }
                            }
                            form method="post" action="/admin/sync/resolve" data-sync-resolve="1" {
                                input type="hidden" name="vid" value=(meta.vid);
                                button.btn.primary type="submit" { (crate::i18n::t("sync.keep_this")) }
                            }
                        }
                    }
                    p.sync-conflict-export {
                        a.btn href="/admin/sync/conflict-export.zip" data-sync-conflict-export="1" {
                            (crate::i18n::t("sync.conflict_export"))
                        }
                        " "
                        span.muted { (crate::i18n::t("sync.conflict_export_note")) }
                    }
                    p.muted { (crate::i18n::t("sync.conflict_keep_note")) }
                    } @else {
                    p {
                        strong { (crate::i18n::t("sync.status_on")) }
                        " "
                        @if let Some(meta) = &head_meta {
                            (crate::i18n::tf("sync.status_head", &[
                                ("vid", &short(&meta.vid)),
                                ("hash", &short(&meta.content_hash)),
                                ("name", &meta.origin_name),
                                ("at", &meta.created_at),
                            ]))
                        }
                    }
                    @if !state.last_sync_at.is_empty() {
                        p.muted {
                            (crate::i18n::tf("sync.status_last", &[
                                ("at", &state.last_sync_at),
                                ("result", &state.last_sync_result),
                            ]))
                        }
                    }
                    }
                }
                fieldset.sync-settings disabled[!config.enabled] {
                    form.stack method="post" action="/admin/sync/save" id="sync-settings-form" {
                        label { (crate::i18n::t("sync.node_name"))
                            input type="text" name="node_name" value=(config.node_name) maxlength="60" placeholder="kitchen-pc";
                            span.muted { (crate::i18n::t("sync.node_name_hint")) }
                        }
                        @if !config.node_id.is_empty() {
                            p.muted {
                                (crate::i18n::tf("sync.node_id", &[("id", &short(&config.node_id))]))
                            }
                        }
                        label { (crate::i18n::t("sync.token"))
                            span.sync-token-row {
                                input type="text" name="token" id="sync-token" value=(config.token) autocomplete="off" spellcheck="false";
                                button.btn type="button" id="sync-generate-token" { (crate::i18n::t("sync.generate_token")) }
                            }
                            span.muted { (crate::i18n::t("sync.token_hint")) }
                        }
                        div.sync-numbers {
                            label { (crate::i18n::t("sync.poll_secs"))
                                input type="number" name="poll_secs" value=(config.poll_secs) min="2" max="300";
                            }
                            label { (crate::i18n::t("sync.reload_secs"))
                                input type="number" name="reload_secs" value=(config.reload_secs) min="5" max="300";
                            }
                        }
                        h3 { (crate::i18n::t("sync.peers_heading")) }
                        p.muted { (crate::i18n::t("sync.peers_hint")) }
                        p.muted { (crate::i18n::t("sync.remove_peer_note")) }
                        table.sync-peers {
                            thead { tr {
                                th { (crate::i18n::t("sync.peer_name")) }
                                th { (crate::i18n::t("sync.peer_url")) }
                                th { "" }
                                th { "" }
                            } }
                            tbody id="sync-peer-rows" {
                                @for (i, row) in rows.iter().enumerate() {
                                    tr.sync-peer-row {
                                        td { input type="text" name="peer_name" value=(row.name) placeholder="office-pc" maxlength="60"; }
                                        td { input type="text" name="peer_url" value=(row.url) placeholder="http://other-host:8080" autocomplete="off" spellcheck="false"; }
                                        td { button.btn type="button" data-sync-test="1" { (crate::i18n::t("sync.test")) } }
                                        td {
                                            @if config.peers.iter().any(|p| p.url == row.url) && !row.url.is_empty() {
                                                button.btn.danger type="submit" form=(format!("sync-remove-peer-{i}")) data-sync-remove=(row.url) {
                                                    (crate::i18n::t("sync.remove_peer"))
                                                }
                                            } @else {
                                                button.btn type="button" data-sync-clear-row="1" { (crate::i18n::t("sync.remove_peer")) }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        div.actions {
                            button.btn type="button" id="sync-add-peer" { (crate::i18n::t("sync.add_peer")) }
                            span.actions-right {
                                button.btn.primary type="submit" id="sync-save-settings" { (crate::i18n::t("sync.save")) }
                            }
                        }
                    }
                    // Remove-peer forms live OUTSIDE the save form
                    // (forms cannot nest); each row's Remove button
                    // points at its form with the `form` attribute,
                    // so it works with no JavaScript at all. sync.js
                    // adds the confirm dialog.
                    @for (i, row) in rows.iter().enumerate() {
                        @if config.peers.iter().any(|p| p.url == row.url) && !row.url.is_empty() {
                            form method="post" action="/admin/sync/remove-peer" id=(format!("sync-remove-peer-{i}")) data-sync-remove-form=(row.url) {
                                input type="hidden" name="peer_url" value=(row.url);
                            }
                        }
                    }
                    div.actions {
                        form method="post" action="/admin/sync/now" {
                            button.btn type="submit" { (crate::i18n::t("sync.check_now")) }
                        }
                        form method="post" action="/admin/sync/new-identity" data-sync-new-identity="1" {
                            button.btn type="submit" title=(crate::i18n::t("sync.new_identity_title")) { (crate::i18n::t("sync.new_identity")) }
                        }
                    }
                }
                @if !config.peers.is_empty() {
                    h3 { (crate::i18n::t("sync.peer_status_heading")) }
                    table.sync-status {
                        thead { tr {
                            th { (crate::i18n::t("sync.peer_url")) }
                            th { (crate::i18n::t("sync.peer_seen")) }
                            th { (crate::i18n::t("sync.peer_last_check")) }
                            th { (crate::i18n::t("sync.peer_result")) }
                        } }
                        tbody {
                            @for peer in &config.peers {
                                @let status = state.peers.get(&peer.url);
                                tr {
                                    td { code { (peer.url) } }
                                    td {
                                        @if let Some(s) = status {
                                            @if !s.node_name.is_empty() {
                                                (s.node_name) " (" (s.app_version) ")"
                                            } @else { "—" }
                                        } @else { "—" }
                                    }
                                    td {
                                        @if let Some(s) = status {
                                            @if !s.last_check.is_empty() { (s.last_check) } @else { "—" }
                                        } @else { "—" }
                                    }
                                    td {
                                        @if let Some(s) = status {
                                            @if !s.last_error.is_empty() {
                                                span.sync-error { (s.last_error) }
                                            } @else if !s.last_result.is_empty() {
                                                (s.last_result)
                                                @if !s.last_direction.is_empty() {
                                                    " · " (crate::i18n::t(if s.last_direction == "sent" { "sync.direction_sent" } else { "sync.direction_received" }))
                                                }
                                            } @else { "—" }
                                        } @else { "—" }
                                    }
                                }
                            }
                        }
                    }
                }
                div.banner {
                    strong { (crate::i18n::t("sync.what_syncs_heading")) }
                    " " (crate::i18n::t("sync.what_syncs"))
                }
                section.sync-storage {
                    h2 { (crate::i18n::t("sync.storage_heading")) }
                    p {
                        (crate::i18n::tf("sync.storage_current", &[
                            ("mode", storage_mode.as_str()),
                            ("json", &json_size.map(|n| n.to_string()).unwrap_or_else(|| "-".into())),
                            ("sqlite", &sqlite_size.map(|n| n.to_string()).unwrap_or_else(|| "-".into())),
                            ("updated", sqlite_updated.as_deref().unwrap_or("-")),
                        ]))
                        " " a href="/admin/tree#manage-site" { (crate::i18n::t("sync.storage_manage_link")) }
                    }
                    p { (crate::i18n::t("sync.sqlite_cli_intro")) }
                    pre.sync-cli { (crate::i18n::t("sync.sqlite_cli_commands")) }
                    p { (crate::i18n::t("sync.sqlite_cli_warning")) }
                }
                @if !log_tail.is_empty() {
                    h3 { (crate::i18n::t("sync.log_heading")) }
                    ul.sync-log {
                        @for entry in &log_tail {
                            li { code { (entry.at) } " " (entry.message) }
                        }
                    }
                }
                p.muted { (crate::i18n::t("sync.docs_pointer")) }
                // v0.0.69 (item 1): pages.css carries the
                // .cp-subnav floating-bar rules (see the subnav
                // comment at the top) — same link CopyPasta and
                // RemoteShell emit. Without it the bar is static.
                link rel="stylesheet" href=(format!("/static/pages.css?v={}", env!("EU_VERSION")));
                script src=(format!("/static/sync.js?v={}", env!("EU_VERSION"))) defer {}
            }
        },
    )
    .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn sha256_matches_published_vectors() {
        // FIPS 180-4 examples.
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            sha256_hex(b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
        // One million 'a' — exercises many blocks + padding.
        assert_eq!(
            sha256_hex(&vec![b'a'; 1_000_000]),
            "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"
        );
    }

    #[test]
    fn content_hash_ignores_key_order_and_local_sections() {
        let a = json!({"tree": {"nodes": []}, "site": {"site_title": "x"}, "backup_meta": {"a": 1}, "trash": [1], "widget_history": [2]});
        let b = json!({"site": {"site_title": "x"}, "tree": {"nodes": []}, "backup_meta": {"a": 999}, "trash": [], "widget_history": []});
        assert_eq!(content_hash(&a), content_hash(&b));
        let c = json!({"tree": {"nodes": [{"title": "漢字 🎉"}]}, "site": {"site_title": "x"}});
        assert_ne!(content_hash(&a), content_hash(&c));
    }

    fn meta(vid: &str, hash: &str, parents: &[&str]) -> VersionMeta {
        // Pad short test ids to hex64 shape.
        let pad = |s: &str| format!("{s:0>64}");
        VersionMeta {
            vid: pad(vid),
            content_hash: pad(hash),
            parents: parents.iter().map(|p| pad(p)).collect(),
            origin_id: "node".into(),
            origin_name: "test".into(),
            seq: 1,
            created_at: "2026-12-12T00:00:00Z".into(),
            schema_version: 33,
            app_version: "0.0.65".into(),
            note: String::new(),
        }
    }

    fn state_with(metas: Vec<VersionMeta>, local: &str) -> SyncState {
        let mut state = SyncState::default();
        for m in metas {
            state.versions.insert(m.vid.clone(), m);
        }
        state.local_vid = Some(format!("{local:0>64}"));
        state
    }

    #[test]
    fn decide_fast_forward_conflict_and_automerge() {
        // a -> b, we hold a: apply b.
        let s = state_with(vec![meta("a", "1", &[]), meta("b", "2", &["a"])], "a");
        assert_eq!(decide(&s), Decision::Apply(format!("{:0>64}", "b")));
        // a -> b, we hold b: up to date.
        let s = state_with(vec![meta("a", "1", &[]), meta("b", "2", &["a"])], "b");
        assert_eq!(decide(&s), Decision::UpToDate);
        // Fork a->b, a->c different content: conflict.
        let s = state_with(
            vec![meta("a", "1", &[]), meta("b", "2", &["a"]), meta("c", "3", &["a"])],
            "b",
        );
        assert!(matches!(decide(&s), Decision::Conflict(t) if t.len() == 2));
        // Fork with identical content: automatic merge, and
        // the merge vid is deterministic (same on every node).
        let s = state_with(
            vec![meta("a", "1", &[]), meta("b", "2", &["a"]), meta("c", "2", &["a"])],
            "b",
        );
        let tips = s.tips();
        assert!(matches!(decide(&s), Decision::AutoMerge(_)));
        let m1 = auto_merge_meta(&s, &tips);
        let mut reversed = tips.clone();
        reversed.reverse();
        let m2 = auto_merge_meta(&s, &reversed);
        assert_eq!(m1.vid, m2.vid);
        // After inserting the merge, one tip remains.
        let mut s2 = s.clone();
        s2.versions.insert(m1.vid.clone(), m1);
        assert_eq!(s2.tips().len(), 1);
    }

    #[test]
    fn peer_url_parsing() {
        assert_eq!(
            parse_peer_url("http://other-host:8080").unwrap(),
            PeerUrl { host: "other-host".into(), port: 8080, prefix: String::new() }
        );
        assert_eq!(parse_peer_url("http://localhost:9998/").unwrap().port, 9998);
        assert_eq!(parse_peer_url("http://host").unwrap().port, 80);
        assert_eq!(parse_peer_url("http://host/dash").unwrap().prefix, "/dash");
        assert_eq!(parse_peer_url("http://[::1]:8080").unwrap().host, "[::1]");
        assert!(parse_peer_url("https://host:8080").is_err());
        assert!(parse_peer_url("host:8080").is_err());
        assert!(parse_peer_url("http://user@host").is_err());
        assert!(parse_peer_url("").is_err());
    }

    #[test]
    fn http_response_parsing_content_length_and_chunked() {
        let r = parse_http_response(b"HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nhello").unwrap();
        assert_eq!(r.status, 200);
        assert_eq!(r.body, b"hello");
        let r = parse_http_response(
            b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n",
        )
        .unwrap();
        assert_eq!(r.body, b"hello world");
        let r = parse_http_response(b"HTTP/1.1 401 Unauthorized\r\nContent-Length: 2\r\n\r\nno").unwrap();
        assert_eq!(r.status, 401);
    }

    #[test]
    fn token_comparison() {
        assert!(token_matches("0123456789abcdef", "0123456789abcdef"));
        assert!(!token_matches("0123456789abcdeg", "0123456789abcdef"));
        assert!(!token_matches("short", "0123456789abcdef"));
        assert!(!token_matches("", ""));
    }

    /// v0.0.66: the Enable Sync toggle flips the one flag and
    /// preserves peers/token/identity; removing a peer drops
    /// only that peer (and its status), versions stay.
    #[test]
    fn enable_toggle_preserves_config_and_remove_peer() {
        let d = std::env::temp_dir().join(format!("ad4-sync-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        let store = Arc::new(JsonFileStore::open(&d, include_str!("../seed/admindash4.json")).unwrap());
        let core = SyncCore::open(&d, store);
        assert!(!core.config().enabled, "sync is off by default");
        assert_eq!(core.status_word(), "off");
        assert!(!d.join("sync").exists(), "off means off: no data/sync dir");
        core.set_enabled(true).unwrap();
        assert!(core.config().enabled);
        assert_eq!(core.status_word(), "setup", "enabled but no token/peers yet");
        let id = core.config().node_id.clone();
        assert!(!id.is_empty());
        core.save_config(SyncConfig {
            enabled: true,
            node_id: id.clone(),
            node_name: "test-node".into(),
            token: "0123456789abcdef0123".into(),
            peers: vec![
                PeerConfig { name: "a".into(), url: "http://127.0.0.1:1".into() },
                PeerConfig { name: "b".into(), url: "http://127.0.0.1:2".into() },
            ],
            poll_secs: 5,
            reload_secs: 30,
        }).unwrap();
        core.set_enabled(false).unwrap();
        let cfg = core.config();
        assert!(!cfg.enabled && cfg.peers.len() == 2 && cfg.token.len() == 20 && cfg.node_id == id,
            "disabling keeps peers, token and identity");
        core.set_enabled(true).unwrap();
        let msg = core.remove_peer("http://127.0.0.1:1").unwrap();
        assert!(msg.contains("removed"), "{msg}");
        assert_eq!(core.config().peers.len(), 1);
        assert!(core.remove_peer("http://127.0.0.1:1").is_err(), "removing twice errors plainly");
        let _ = fs::remove_dir_all(&d);
    }

    /// v0.0.74: the common ancestor of a fork — two tips,
    /// three tips (multi-host), a deeper chain, and unrelated
    /// roots (no ancestor).
    #[test]
    fn common_ancestor_of_forks() {
        let pad = |s: &str| format!("{s:0>64}");
        // a -> b -> {c, d}, plus e forked from b too.
        let s = state_with(
            vec![
                meta("a", "1", &[]),
                meta("b", "2", &["a"]),
                meta("c", "3", &["b"]),
                meta("d", "4", &["b"]),
                meta("e", "5", &["b"]),
            ],
            "c",
        );
        assert_eq!(s.common_ancestor(&[pad("c"), pad("d")]), Some(pad("b")));
        assert_eq!(
            s.common_ancestor(&[pad("c"), pad("d"), pad("e")]),
            Some(pad("b")),
            "three-way fork: still b"
        );
        // Unrelated roots share nothing.
        let s = state_with(vec![meta("a", "1", &[]), meta("x", "9", &[])], "a");
        assert_eq!(s.common_ancestor(&[pad("a"), pad("x")]), None);
    }

    /// v0.0.74: the conflict report diffs every candidate
    /// against the last-agreed base and NAMES each side's
    /// changes (Lock's container01/02 scenario in miniature);
    /// without a base it falls back to pairwise-vs-this-copy.
    #[test]
    fn conflict_report_minidiff_names_each_side() {
        let d = std::env::temp_dir().join(format!("ad4-sync-conflict-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        let store = Arc::new(JsonFileStore::open(&d, include_str!("../seed/admindash4.json")).unwrap());
        let core = SyncCore::open(&d, store);
        let pad = |s: &str| format!("{s:0>64}");
        let base_data = json!({
            "schema_version": 37,
            "site": {"site_title": "admindash4"},
            "posts": {"posts": [{"id": "p1", "title": "Welcome", "body": "hi"}]},
            "widgets": {"widgets": []}
        });
        let mut side_a = base_data.clone();
        side_a["posts"]["posts"].as_array_mut().unwrap()
            .push(json!({"id": "p2", "title": "From container01", "body": "a"}));
        let mut side_b = base_data.clone();
        side_b["widgets"]["widgets"].as_array_mut().unwrap()
            .push(json!({"id": "w1", "title": "From container02"}));
        side_b["posts"]["posts"].as_array_mut().unwrap().clear();
        {
            let mut inner = core.inner.lock().unwrap();
            for m in [
                meta("a", "1", &[]),
                meta("b", "2", &["a"]),
                meta("c", "3", &["a"]),
            ] {
                inner.state.versions.insert(m.vid.clone(), m);
            }
            // We hold side B (c); side A (b) is the candidate.
            inner.state.local_vid = Some(pad("c"));
            core.store_candidate(&pad("b"), &side_a).unwrap();
            // No base yet: pairwise fallback, labelled ThisCopy.
            let report = core.conflict_report(&inner).unwrap();
            assert!(report.ancestor_meta.is_none());
            let cand_a = report.candidates.iter().find(|c| c.meta.vid == pad("b")).unwrap();
            assert_eq!(cand_a.basis, DiffBasis::ThisCopy);
            // With the base stored: ancestor diffs naming both.
            core.store_base(&pad("a"), &base_data);
            // Local dataset is the seed, not side_b — point the
            // local candidate at side_b via a candidate file is
            // not possible (local reads the store), so assert
            // on side A's lines and the ancestor identification.
            let report = core.conflict_report(&inner).unwrap();
            assert_eq!(report.ancestor_meta.as_ref().unwrap().vid, pad("a"));
            let cand_a = report.candidates.iter().find(|c| c.meta.vid == pad("b")).unwrap();
            assert_eq!(cand_a.basis, DiffBasis::Ancestor(pad("a")));
            assert!(
                cand_a.diff_lines.iter().any(|l| l.contains("From container01")),
                "side A minidiff names its post: {:?}", cand_a.diff_lines
            );
            assert_eq!(report.candidates.len(), 2, "every tip listed");
        }
        let _ = fs::remove_dir_all(&d);
    }
}
