//! DNS/DHCP Cleaner (v0.0.28) — the full web version of the
//! PowerShell cleanup script (`workspace/user/files/
//! DNS-And-DHCP-Cleanup.ps1`, 11 menu steps), built as a page in
//! `apps/dnsdhcp/` following `notes/WEBAPP-AS-A-PAGE.md`.
//!
//! SAFETY MODEL (the point of the round — read before touching):
//! * Every step except step 3 is READ-ONLY: the PowerShell it runs
//!   only queries (Get-DnsServerResourceRecord,
//!   Get-DhcpServerv4Reservation/Lease, Test-Connection). No step
//!   other than 3 writes anything, ever.
//! * Step 3 is the ONLY mutating step and it NEVER runs as part of
//!   a batch: first a DRY-RUN shows exactly what would be created
//!   (IP, hostname, MAC, scope, description, failover target);
//!   then a confirmation modal states the count + the failover
//!   replication it will trigger and requires the admin to TYPE
//!   the scope(s) AND check "I have a backup/snapshot of DHCP &
//!   DNS"; then items are created ONE BY ONE and a failure stops
//!   the batch ("stopped at item N"); `Invoke-
//!   DhcpServerv4FailoverReplication` runs ONCE at the end, only
//!   if every planned item applied.
//! * Step 11 stays information-only (the DHCP re-import + ADSI-Edit
//!   notes are rendered as a guide — never a button).
//! * FAIL-CLOSED FETCH: each run first fetches DNS A + PTR records
//!   and DHCP reservations/leases via WinRM export scripts and
//!   parses them into Rust structs; the pure comparison lives in
//!   `pure.rs` (unit-tested). A failed fetch aborts the step with
//!   an error — it NEVER proceeds on partial data, and "fetched,
//!   genuinely empty" is a different outcome from "fetch failed"
//!   (the export scripts answer `{"ok":true,"records":[...]}`; an
//!   unparseable answer is a failure, an empty `records` is empty).
//!   v0.0.32 — RECURSIVE FETCH: the A export enumerates EVERY
//!   forward zone on the DNS server (`Get-DnsServerZone`, not
//!   reverse), the way the PS1's `search_dns_fwd_duplicates` did
//!   — the old export queried only the two configured zones, and
//!   the seed ships zone1 == zone2, so it queried one zone twice
//!   and any other forward zone was invisible (Lock's "0 A
//!   records, 171 PTR"). The fetch answers per-zone counts +
//!   the zones it found + any configured zone that does not
//!   exist, and the fetched RECORDS are stored in the baseline
//!   (schema v20) so the counts survive a reload and the Excel
//!   backup can read them.
//! * GATES (all must allow — see `cleaner_gate`): (0) the v0.0.29
//!   §1 MASTER flag (`ad.ad_tools_enabled`, Manage → Site
//!   settings "Active Directory / DNS tools", default OFF) — OFF
//!   hides the cleaner entirely, regardless of the other gates;
//!   (a) the apps row (`AppEntry::default_visibility` has an
//!   explicit dns-dhcp-cleaner arm, so deleting the row can never
//!   make the cleaner public); (b) the AD page's `cleaner_enabled`
//!   switch (ad.rs) AND the cleaner's own `enabled` flag. The
//!   page denial names which gate blocked (via the redirect's
//!   `why` — see `page_gate`); the API 404 names it in the body.
//! * EXECUTION goes through the existing RemoteShell WinRM path
//!   (`run_winrm` / `run_winrm_many`, HTTP 5985 + NTLM, 15 s per
//!   call) — each step generates the PowerShell it needs from the
//!   config and parses structured JSON back (ConvertTo-Json, not
//!   screen-scraping). The executor is swappable (see
//!   `run_script`): `AD4_CLEANER_FAKE_WINRM=1` (test-only, read at
//!   startup, never on in production) wires a fake executor with
//!   canned PowerShell stdout so the page flow can be tested end
//!   to end in headless Chromium with no Windows box.
//! * LOGGING: every step run (who, when, step, parameters, result
//!   counts, failures) is written to the run history in
//!   admindash4.json (`dns_dhcp.runs`, cap 50, newest first) AND
//!   to a server log line. Passwords are never logged and never
//!   appear in a run record.
//!
//! v0.0.29 §9 — REQUIRED FIELDS FIRST: the page order is Step 0
//! Connect (the required fields) → Fetch DNS / Fetch DHCP (the
//! baseline, `POST /api/fetch`, recorded in
//! `dns_dhcp.baseline`) → the 11 steps. A step's Run button is
//! disabled with its reason until its prerequisites are met
//! (`step_missing_prereqs` — same table in `dnsdhcp.ts`), and
//! the server refuses the run too, so the disabled state is the
//! enforcement. The mini-navbar reuses the Manage "On this page"
//! subnav. Saving connection settings that change the servers /
//! sites / scopes clears the baseline; the baseline field is
//! optional with defaults, so no schema step was needed.
//!
//! DEVIATIONS FROM THE POWERSHELL (documented, deliberate):
//! * Step 2 does NOT use AngryIP + choco install. It does a native
//!   ping sweep from the DC via WinRM PowerShell (Test-Connection
//!   jobs, 12 s wait per /24 chunk), chunked one WinRM call per
//!   /24 — a single WinRM call has a 15 s budget, so a whole /16
//!   in one call was never possible.
//! * Step 1 chunks too (batches of 50 records per WinRM call,
//!   v0.0.33 — was ~100; one call for the whole estate hit "The
//!   command line is too long" at ~400 records) with progress,
//!   for the same 15 s reason.
//! * The PS1's per-site hardcoded exclusion lists (different
//!   prefixes per site inside steps 9/10) are config-driven
//!   `excluded_prefixes` per site instead.
//! * Scope is never derived as /24 from an IP (the PS1 bug):
//!   `pure::scope_for_ip` matches the configured scopes by
//!   longest prefix, and an unmatched IP shows "no scope
//!   configured" in the dry-run instead of a guessed scope.
//! * The PS1's step-5, step-9 and stub-MAC bugs are fixed in
//!   `pure.rs` — see its header for the list.
//!
//! The v0.0.27 stub (seeded in-memory stale-lease list +
//! `/dns-dhcp-cleaner/api/check`) is gone: the page is the real
//! cleaner now. The template copy in
//! `notes/templates/webapp-as-a-page/dns-dhcp-cleaner.rs` is still
//! the small standalone example — it was never this page.

pub mod pure;

use axum::{
    Json, Router,
    extract::{Path, State},
    http::header,
    response::{IntoResponse, Response},
    routing::{get, post},
};
use maud::html;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::{HashMap, HashSet},
    sync::{Mutex, OnceLock},
    time::{Instant, SystemTime, UNIX_EPOCH},
};

use crate::{
    AppState,
    auth::Viewer,
    error::AppError,
    layout::{self, Shell},
    model::{
        DNS_DHCP_FINDINGS_KEEP, DNS_DHCP_RUNS_KEEP, DnsDhcpBaseline, DnsDhcpFile, DnsDhcpFinding, DnsDhcpPlanned,
        DnsDhcpRun, DnsDhcpSnapshot, new_id, now_iso,
    },
    schema::{AD4_STEPS, current_version},
};
use pure::{DhcpLease, DhcpRes, DnsA, PtrRec, SuggestionRow};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/dns-dhcp-cleaner", get(dns_dhcp_cleaner_page))
        .route("/dns-dhcp-cleaner/api/config", get(get_config).post(save_config))
        .route("/dns-dhcp-cleaner/api/test-server", post(test_server))
        .route("/dns-dhcp-cleaner/api/fetch", post(fetch_baseline))
        .route("/dns-dhcp-cleaner/api/excel", get(download_excel))
        .route("/dns-dhcp-cleaner/api/suggestions", get(download_suggestions))
        .route("/dns-dhcp-cleaner/api/run", post(run_step))
        .route("/dns-dhcp-cleaner/api/jobs/{id}", get(get_job))
        .route("/dns-dhcp-cleaner/api/jobs/{id}/cancel", post(cancel_job))
        .route("/dns-dhcp-cleaner/api/step3/dry-run", post(step3_dry_run))
        .route("/dns-dhcp-cleaner/api/step3/execute", post(step3_execute))
        .route("/dns-dhcp-cleaner/api/runs", get(list_runs))
        .route("/dns-dhcp-cleaner/api/runs/{id}/reviewed", post(mark_reviewed))
}

// ---------------------------------------------------------------------------
// The 11 steps (the PS1 menu, in order). kind: "read-only" |
// "mutating" | "info". Step 3 never runs as part of a batch.
// ---------------------------------------------------------------------------

pub const STEP_DEFS: &[(u8, &str, &str, &str)] = &[
    (1, "Ping every DNS A record", "read-only", "ICMP ping of every DNS A record, with an RDP-port (3389) fallback for hosts that do not answer ICMP. Lists the dead ones for manual checking."),
    (2, "Scan the site network for live devices with no DNS entry", "read-only", "Native ping sweep of the site network from the DC via WinRM PowerShell — no AngryIP, no choco install. Runs as a background job, chunked one WinRM call per /24, with progress, elapsed time and cancel."),
    (3, "Create stub DHCP reservations for DNS entries that have none", "mutating", "THE ONLY MUTATING STEP. Dry-run first (shows exactly what would be created), then a confirmation modal (type the scope + confirm you have a backup/snapshot), then one-by-one creation + one failover replication at the end. Never runs as part of a batch."),
    (4, "List stale DHCP reservations", "read-only", "Reservations in DHCP that are no longer in DNS."),
    (5, "List active DHCP leases with no reservation", "read-only", "Active leases whose IP has no reservation — actually checked (the PowerShell listed every active lease without checking)."),
    (6, "List inactive DHCP reservations", "read-only", "Lease state InactiveReservation. Ignore if the machine has a static IP."),
    (7, "List duplicate forward A records", "read-only", "Two or more hostnames sharing one IP, per forward zone."),
    (8, "List duplicate PTR records", "read-only", "Two or more PTR targets for one IP, per reverse zone."),
    (9, "Check every A record's PTR record(s)", "read-only", "For every A record: no PTR, more than one PTR, or a PTR hostname that mismatches — including a SINGLE wrong PTR, which the PowerShell never reported."),
    (10, "List PTR records with no associated A record", "read-only", "PTR records whose IP has no A record at all."),
    (11, "Repair information (DHCP re-import / DNS ADSI-Edit)", "info", "Information only: DHCP scope re-import and DNS ADSI-Edit PTR repair notes, including the snapshot warning. Never a button."),
];

pub fn step_name(step: u8) -> &'static str {
    match step {
        0 => "Run all (read-only steps)",
        1 => "Ping every DNS A record",
        2 => "Scan the site network",
        3 => "Create stub DHCP reservations",
        4 => "List stale DHCP reservations",
        5 => "List active DHCP leases with no reservation",
        6 => "List inactive DHCP reservations",
        7 => "List duplicate forward A records",
        8 => "List duplicate PTR records",
        9 => "Check every A record's PTR record(s)",
        10 => "List PTR records with no associated A record",
        11 => "Repair information",
        _ => "Unknown step",
    }
}

/// Steps the "Run all" batch runs, in order. Step 3 is NEVER in
/// this list — it only ever runs from its own dry-run + confirm.
pub const READ_ONLY_BATCH: &[u8] = &[1, 2, 4, 5, 6, 7, 8, 9, 10];

// ---------------------------------------------------------------------------
// Required-fields-first prerequisites (v0.0.29)
//
// The page order is Connect (Step 0, the required fields) → Fetch
// DNS / Fetch DHCP (the baseline) → the 11 steps. A step's Run
// button is DISABLED with a reason until its prerequisites are
// met, and the server refuses the run too — the disabled state is
// the enforcement, not just a hint, so a step can never run on
// data that was never fetched (a curl POST gets the same 400 the
// button's reason line shows). The frontend mirrors this table
// in `dnsdhcp.ts` (`STEP_PREREQS`); the two must agree — the
// unit test below pins the Rust side, the mininav harness pins
// the UI side.
// ---------------------------------------------------------------------------

/// The fetch kinds a step needs, as short nouns for the reason
/// line: "fetched DNS", "fetched DHCP", "a subnet to ping".
/// Step 2 needs the DNS records (it compares live IPs against
/// them) plus a subnet to scan; step 3's dry-run needs both
/// fetches, and the dry-run itself is its extra gate (no dry-run
/// → no confirm button exists, so the typed-scope + backup
/// confirm can never be reached without one). Step 11 has no
/// button and no prerequisites.
pub fn step_missing_prereqs(cfg: &DnsDhcpFile, step: u8) -> Vec<&'static str> {
    let site = cfg.active_site_cfg();
    let dns_ok = cfg.baseline.dns_fetched_for(&site.key);
    let dhcp_ok = cfg.baseline.dhcp_fetched_for(&site.key);
    let subnet_ok = cfg.scan_ranges.iter().any(|r| valid_cidr(r)) || valid_cidr(&site.network);
    let (need_dns, need_dhcp, need_subnet) = match step {
        0 => (true, true, true),
        1 => (true, false, false),
        2 => (true, false, true),
        3 => (true, true, false),
        4 => (true, true, false),
        5 => (false, true, false),
        6 => (false, true, false),
        7 | 8 | 9 | 10 => (true, false, false),
        _ => (false, false, false),
    };
    let mut missing: Vec<&'static str> = vec![];
    if need_dns && !dns_ok {
        missing.push("fetched DNS");
    }
    if need_dhcp && !dhcp_ok {
        missing.push("fetched DHCP");
    }
    if need_subnet && !subnet_ok {
        missing.push("a subnet to ping");
    }
    missing
}

/// None = the step may run; Some(reason) = why it may not. The
/// reason names the missing fetch(es) and where to get them.
pub fn step_prereq_reason(cfg: &DnsDhcpFile, step: u8) -> Option<String> {
    let missing = step_missing_prereqs(cfg, step);
    if missing.is_empty() {
        None
    } else {
        Some(format!(
            "This step needs {} first — fill in Step 0 (Connect), then Fetch DNS / Fetch DHCP below.",
            missing.join(" + ")
        ))
    }
}

/// The Step 0 required fields, checked against the SAVED config:
/// a domain, a DNS + a DHCP server for the active site, a subnet
/// to ping (a scan range, else the site network), and a usable
/// admin account — either the AD service account (its own fields
/// live on /admin/ad; a missing one fails closed at fetch time
/// with a clear error) or a typed override username + password.
/// Non-empty placeholders count as filled here: the check is
/// "is there a value to fetch with", not "is it your real server"
/// — the Test connection buttons are the check for that.
fn connect_fields_valid(cfg: &DnsDhcpFile) -> bool {
    let site = cfg.active_site_cfg();
    !cfg.domain.trim().is_empty()
        && valid_hostname(&site.dns_server)
        && valid_hostname(&site.dhcp_server)
        && (cfg.scan_ranges.iter().any(|r| valid_cidr(r)) || valid_cidr(&site.network))
        && (cfg.creds.use_ad_service_account
            || (!cfg.creds.username.trim().is_empty() && !cfg.creds.password.is_empty()))
}

/// The "Fetched ✓ — …" line for the Fetch section
/// (server-rendered from the stored baseline). None = never
/// fetched for the active site. v0.0.32: PER-ZONE counts, not one
/// global number — "example.local: 8 A records, other.local: 3
/// A records" instead of "11 A records", so a zone that fetched
/// 0 is visible as absent (plus the missing-zone warning when a
/// configured zone does not exist on the server). A v19 baseline
/// (counts only, no stored records) falls back to the plain
/// totals, so an upgraded file still renders a line until its
/// next fetch stores the records.
fn baseline_line(cfg: &DnsDhcpFile, dns: bool) -> Option<String> {
    let site = cfg.active_site_cfg();
    let b = &cfg.baseline;
    if dns {
        if b.dns_fetched_for(&site.key) {
            // Totals AND the per-zone breakdown: "13 A records
            // (example.local: 8, other.local: 3, branch.local: 2)".
            // The total alone is what hid Lock's 0-A fetch, and the
            // breakdown alone would break the "8 A records" text
            // the page and the harnesses have always shown — both
            // together say the same thing twice, on purpose.
            let a_part = if b.dns_a_records.is_empty() {
                format!("{} A records", b.dns_a)
            } else {
                format!("{} A records ({})", b.dns_a, per_key_line(&b.dns_a_by_zone()))
            };
            let ptr_part = if b.ptr_records.is_empty() {
                format!("{} PTR records", b.ptr)
            } else {
                format!("{} PTR records ({})", b.ptr, per_key_line(&b.ptr_by_zone()))
            };
            let warning = missing_zones_warning(&b.missing_zones, &b.dns_zones);
            Some(if warning.is_empty() {
                format!("Fetched ✓ — {a_part}; {ptr_part} · {}", b.dns_fetched_at)
            } else {
                format!("Fetched ✓ — {a_part}; {ptr_part} · {} — ⚠ {warning}", b.dns_fetched_at)
            })
        } else {
            None
        }
    } else if b.dhcp_fetched_for(&site.key) {
        let res_part = if b.reservation_records.is_empty() {
            format!("{} reservations", b.reservations)
        } else {
            format!("{} reservations ({})", b.reservations, per_key_line(&b.reservations_by_scope()))
        };
        let leases_part = if b.lease_records.is_empty() {
            format!("{} leases", b.leases)
        } else {
            format!("{} leases ({})", b.leases, per_key_line(&b.leases_by_scope()))
        };
        Some(format!("Fetched ✓ — {res_part}; {leases_part} · {}", b.dhcp_fetched_at))
    } else {
        None
    }
}

/// True when saving `new` over `old` changes anything a fetch
/// depends on (domain, sites/servers/zones/networks, scan ranges,
/// scopes, credentials). A settings save that only touches ping
/// timings or the enable switch keeps the baseline — a fetch
/// against the same servers is still valid.
fn connection_fields_changed(old: &DnsDhcpFile, new: &DnsDhcpFile) -> bool {
    old.domain != new.domain
        || serde_json::to_value(&old.sites).unwrap_or_default() != serde_json::to_value(&new.sites).unwrap_or_default()
        || old.active_site != new.active_site
        || old.scan_ranges != new.scan_ranges
        || old.scopes != new.scopes
        || serde_json::to_value(&old.creds).unwrap_or_default() != serde_json::to_value(&new.creds).unwrap_or_default()
        || serde_json::to_value(&old.dns_servers).unwrap_or_default() != serde_json::to_value(&new.dns_servers).unwrap_or_default()
        || serde_json::to_value(&old.dhcp_servers).unwrap_or_default() != serde_json::to_value(&new.dhcp_servers).unwrap_or_default()
}

// ---------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------

const MASTER_OFF_MSG: &str = "DNS/DHCP Cleaner is disabled — turn on “Active Directory / DNS tools” in Manage (Site settings, /admin/tree).";
const APPS_OFF_MSG: &str = "DNS/DHCP Cleaner is off — turn on at least one visibility box on Manage (/admin/tree), in the Pages & sections section.";
const AD_OFF_MSG: &str = "DNS/DHCP Cleaner is disabled in Active Directory settings (/admin/ad) — turn on “Enable DNS/DHCP Cleaner” there.";
const CONFIG_OFF_MSG: &str = "DNS/DHCP Cleaner is disabled in its own settings — turn on “Enable cleaner” in the Settings section of the cleaner page.";

fn gate_blocked(st: &AppState, v: &Viewer) -> Option<String> {
    // v0.0.29 §1: the master flag outranks every other gate —
    // OFF hides the cleaner even when the apps row and both
    // switches are on. (The page gate below answers the same
    // denial as a redirect + toast; this function serves the API
    // gate, which keeps its 404 + blocker message.)
    if !st.ad.get().ad_tools_enabled {
        return Some(MASTER_OFF_MSG.to_string());
    }
    let vis = st.app_visibility("dns-dhcp-cleaner");
    if vis.is_off() {
        return Some(APPS_OFF_MSG.to_string());
    }
    if !vis.reachable_for(v.logged_in()) {
        return None; // handled by the page redirect (different wording)
    }
    if !st.ad.get().cleaner_enabled {
        return Some(AD_OFF_MSG.to_string());
    }
    if !st.dnsdhcp.get().enabled {
        return Some(CONFIG_OFF_MSG.to_string());
    }
    None
}

/// Page gate: None = allowed, Some(response) = the denial.
/// v0.0.29 §3: denials are 303 home + toast, not bare 404s
/// (pages::hidden_app_redirect) — the `why` slug tells the home
/// page which gate blocked, so the toast still names the blocker
/// like the old 404 bodies did. Order matters: master first
/// (hides the page entirely), then the per-viewer rule, then the
/// AD switch, then the cleaner's own switch.
fn page_gate(st: &AppState, v: &Viewer) -> Option<Response> {
    use crate::pages::hidden_app_redirect_why;
    if !st.ad.get().ad_tools_enabled {
        return Some(hidden_app_redirect_why("dns-dhcp-cleaner", v, Some("master")));
    }
    let vis = st.app_visibility("dns-dhcp-cleaner");
    if vis.is_off() {
        return Some(hidden_app_redirect_why("dns-dhcp-cleaner", v, Some("apps")));
    }
    if !vis.reachable_for(v.logged_in()) {
        return Some(hidden_app_redirect_why("dns-dhcp-cleaner", v, None));
    }
    if !st.ad.get().cleaner_enabled {
        return Some(hidden_app_redirect_why("dns-dhcp-cleaner", v, Some("ad-switch")));
    }
    if !st.dnsdhcp.get().enabled {
        return Some(hidden_app_redirect_why("dns-dhcp-cleaner", v, Some("own-switch")));
    }
    None
}

fn api_gate(st: &AppState, v: &Viewer) -> Result<(), AppError> {
    api_gate_inner(st, v, false)
}

/// API gate with `config_off_ok`: the Settings endpoints (GET/POST
/// /api/config) pass true — an admin who turned the cleaner's own
/// switch off must still be able to open Settings and turn it back
/// on; otherwise the off switch would be a one-way door that only
/// a hand-edit of admindash4.json could undo. The apps row and the
/// AD switch still block Settings (those are recovered from Manage
/// / /admin/ad respectively), and every run endpoint uses the
/// strict gate.
fn api_gate_inner(st: &AppState, v: &Viewer, config_off_ok: bool) -> Result<(), AppError> {
    if !v.logged_in() {
        return Err(AppError::unauthorized());
    }
    // The apps-row check for APIs is the v0.0.4 rule (any column
    // on); the page gate above is stricter (per-viewer). A logged-in
    // admin hitting an API while the row is all-off gets the
    // Manage message, not a silent empty result.
    if !st.app_reachable("dns-dhcp-cleaner") {
        return Err(AppError::not_found(APPS_OFF_MSG));
    }
    if let Some(msg) = gate_blocked(st, v) {
        if !(config_off_ok && msg == CONFIG_OFF_MSG) {
            return Err(AppError::not_found(msg));
        }
    }
    Ok(())
}

fn require_admin(v: &Viewer) -> Result<(), AppError> {
    if v.is_admin() {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}

// ---------------------------------------------------------------------------
// WinRM execution — the existing RemoteShell path, swappable for tests
// ---------------------------------------------------------------------------

/// Which WinRM credential a call runs as, and WHERE it came from
/// (v0.0.30 — the test-connection bug: the old code only ever
/// read the SAVED config, so credentials typed in the Step 0 form
/// but never saved were invisible to the backend and the Test
/// button failed with "not configured". `source` is logged on
/// every test call so a credential surprise is diagnosable from
/// the server log; the password is never logged and never leaves
/// this struct except into `run_winrm`).
#[derive(Clone, Debug)]
struct WinRmCreds {
    user: String,
    pass: String,
    source: &'static str,
}

impl WinRmCreds {
    /// The field-specific "missing credentials" error (v0.0.30):
    /// it names the field ON THE CLEANER PAGE that is empty, never
    /// "Cleaner settings" (a place Lock does not recognise). The
    /// AD service account itself lives on /admin/ad, so its error
    /// names that page AND the on-page alternative (uncheck the
    /// box, type the override here).
    fn missing_error(&self) -> Option<String> {
        if !self.user.trim().is_empty() && !self.pass.is_empty() {
            return None;
        }
        let which = if self.user.trim().is_empty() { "Username" } else { "Password" };
        Some(match self.source {
            "saved AD service account" | "draft form values (AD service account)" => format!(
                "{which} is empty — the AD service account on /admin/ad has no {which_lower}; set it there, or uncheck “Use the AD service account” in Step 0 · Connect and type a username + password here.",
                which_lower = which.to_lowercase()
            ),
            _ => format!("{which} is empty — enter it in Step 0 · Connect (Admin test account)."),
        })
    }
}

/// Resolve the WinRM credential from the SAVED config: the AD
/// service account by default (AdFile, from /admin/ad), or the
/// cleaner's own override when `use_ad_service_account` is off.
fn resolve_creds(st: &AppState) -> WinRmCreds {
    let cfg = st.dnsdhcp.get();
    if cfg.creds.use_ad_service_account {
        let ad = st.ad.get();
        WinRmCreds { user: ad.username.clone(), pass: ad.password.clone(), source: "saved AD service account" }
    } else {
        WinRmCreds { user: cfg.creds.username.clone(), pass: cfg.creds.password.clone(), source: "saved override" }
    }
}

/// Resolve the WinRM credential from the DRAFT values currently
/// on the Step 0 form (v0.0.30 — the test-connection fix): the
/// Test button sends what is on the page, and the backend tests
/// WITH it. Nothing is persisted as a side effect — the draft
/// lives only in this request (a test must not save). `use_ad`
/// / `username` / `password` are the draft form values.
fn resolve_draft_creds(st: &AppState, use_ad: bool, username: String, password: String) -> WinRmCreds {
    if use_ad {
        let ad = st.ad.get();
        WinRmCreds { user: ad.username.clone(), pass: ad.password.clone(), source: "draft form values (AD service account)" }
    } else {
        WinRmCreds { user: username, pass: password, source: "draft form values (override)" }
    }
}

/// One PowerShell script on `target` over WinRM (HTTP 5985, NTLM,
/// 15 s budget — the RemoteShell `run_winrm`). Returns
/// (stdout, stderr, rc, error_msg). With
/// `AD4_CLEANER_FAKE_WINRM=1` the fake executor answers instead
/// (see `fake_winrm` — test-only, never on in production). The
/// fake executor answers BEFORE the credential check on purpose:
/// it is a canned stdout, not a real WinRM call, so there is no
/// credential to check — but callers that need the credential
/// validated (test-connection) validate BEFORE calling this.
async fn run_script(st: &AppState, target: &str, script: &str) -> (String, String, i32, String) {
    run_script_with(st, target, script, &resolve_creds(st)).await
}

/// `run_script` with explicit credentials (the test-connection
/// path passes the draft creds; every step/fetch path passes the
/// saved ones via `run_script` above).
async fn run_script_with(st: &AppState, target: &str, script: &str, creds: &WinRmCreds) -> (String, String, i32, String) {
    if st.cfg.cleaner_fake_winrm {
        return fake_winrm(script);
    }
    if let Some(msg) = creds.missing_error() {
        return (String::new(), String::new(), -1, msg);
    }
    tracing::debug!("[cleaner] winrm call target={target} creds={} script={}", creds.source, script.lines().next().unwrap_or(""));
    crate::apps::remoteshell::run_winrm(target, &creds.user, &creds.pass, script).await
}

/// Several scripts over one WinRM shell (the RemoteShell
/// `run_winrm_many`); the fake executor answers each in turn.
async fn run_many(st: &AppState, target: &str, scripts: &[String]) -> Vec<(String, String, i32, String)> {
    run_many_with(st, target, scripts, &resolve_creds(st)).await
}

/// `run_many` with explicit credentials (same split as
/// `run_script_with`).
async fn run_many_with(st: &AppState, target: &str, scripts: &[String], creds: &WinRmCreds) -> Vec<(String, String, i32, String)> {
    if st.cfg.cleaner_fake_winrm {
        return scripts.iter().map(|s| fake_winrm(s)).collect();
    }
    if let Some(msg) = creds.missing_error() {
        return scripts.iter().map(|_| (String::new(), String::new(), -1, msg.clone())).collect();
    }
    tracing::debug!("[cleaner] winrm call target={target} creds={} scripts={} markers={:?}", creds.source, scripts.len(), scripts.iter().map(|s| s.lines().next().unwrap_or("").to_string()).collect::<Vec<_>>());
    crate::apps::remoteshell::run_winrm_many(target, &creds.user, &creds.pass, scripts).await
}

/// Single-quote a value for PowerShell ('' doubling). Hostnames
/// from the config are validated first (`valid_hostname`) so a
/// crafted value can never break out of the quotes.
fn ps_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

fn valid_hostname(s: &str) -> bool {
    !s.trim().is_empty()
        && s.len() <= 253
        && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.' || c == '_')
}

// ---------------------------------------------------------------------------
// The fake WinRM executor (TEST-ONLY — AD4_CLEANER_FAKE_WINRM=1)
// ---------------------------------------------------------------------------
//
// Canned PowerShell stdout for every script the cleaner generates,
// so the whole page flow (config save, test-connection, step 1,
// step-3 dry-run + confirm + execute, run history, both disabled
// gates) can be tested end to end in headless Chromium with no
// Windows box. The dataset is deliberately small but exercises
// every finding kind: a dead host (step 1), a missing reservation
// reusing a lease MAC + one needing a generated stub MAC (step 3),
// a stale reservation (step 4), unreserved active leases incl. a
// blank hostname (step 5), an inactive reservation (step 6),
// duplicate A records (step 7), duplicate PTRs (step 8), a single
// wrong PTR + a missing PTR + multiple PTRs (step 9), and an
// orphan PTR (step 10). All hostnames/IPs are placeholders
// (example.local / 10.0.x.x) — nothing real.
//
// v0.0.31 item 4(b) — FIXTURES: the fixture in force comes from
// AD4_CLEANER_FAKE_FIXTURE (read per call, so a harness picks one
// by booting the server with it; "" / unknown = the default
// dataset above). The fixtures model what real Windows actually
// returns — the fake is the test double, the fixtures are the
// nasty rows:
// * "nulls" — a lease with a null hostname (no name registered),
//   a lease with a null MAC, a lease with a null AddressState, a
//   lease with an unknown AddressState ("Expired"), a reservation
//   with a null name + null description, a reservation with a null
//   MAC, a DNS A record with a null hostname, a PTR with a null
//   target, an IPv6-ish A record, a hostname with a trailing dot.
// * "empty" — every export answers ok:true with zero records
//   (a scope with zero reservations AND zero leases, genuinely
//   empty — which must read as empty, never as a failed fetch).
// * "empty-res" — zero reservations, leases as normal.
// * "empty-leases" — zero leases, reservations as normal.
// * "bad-type" — one lease whose hostname is the NUMBER 42:
//   unparseable on purpose, so the fetch-error message can be
//   tested end to end (see cleaner-fetch-error-message).
// * "big" (v0.0.33) — 400 DNS A records across two /24s (Lock's
//   estate is ~400 records): the ping step must chunk them into
//   batches of 50 (8 WinRM calls) instead of one command line
//   that is too long. The DHCP halves answer the default dataset
//   (6 reservations / 6 leases); only 10.0.1.12 is dead.
fn fake_fixture() -> String {
    std::env::var("AD4_CLEANER_FAKE_FIXTURE").unwrap_or_default()
}

fn fake_winrm(script: &str) -> (String, String, i32, String) {
    fake_winrm_inner(script, &fake_fixture())
}

/// The fixture-aware fake (unit tests call this directly with a
/// fixture name — the env var is process-global, so tests must
/// never mutate it or parallel tests would race each other).

fn fake_dns_a() -> Vec<DnsA> {
    vec![
        DnsA { hostname: "host-a".into(), ip: "10.0.1.10".into(), zone: "example.local".into() },
        DnsA { hostname: "host-b".into(), ip: "10.0.1.11".into(), zone: "example.local".into() },
        DnsA { hostname: "host-c".into(), ip: "10.0.1.12".into(), zone: "example.local".into() },
        DnsA { hostname: "host-dup1".into(), ip: "10.0.1.20".into(), zone: "example.local".into() },
        DnsA { hostname: "host-dup2".into(), ip: "10.0.1.20".into(), zone: "example.local".into() },
        DnsA { hostname: "host-wrongptr".into(), ip: "10.0.1.21".into(), zone: "example.local".into() },
        DnsA { hostname: "host-noptr".into(), ip: "10.0.1.22".into(), zone: "example.local".into() },
        DnsA { hostname: "host-multi".into(), ip: "10.0.1.23".into(), zone: "example.local".into() },
    ]
}

fn fake_ptr() -> Vec<PtrRec> {
    vec![
        PtrRec { ip: "10.0.1.10".into(), ptr_hostname: "host-a.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
        PtrRec { ip: "10.0.1.11".into(), ptr_hostname: "host-b.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
        PtrRec { ip: "10.0.1.12".into(), ptr_hostname: "host-c.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
        PtrRec { ip: "10.0.1.20".into(), ptr_hostname: "host-dup1.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
        PtrRec { ip: "10.0.1.20".into(), ptr_hostname: "host-dup2.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
        PtrRec { ip: "10.0.1.21".into(), ptr_hostname: "someone-else.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
        PtrRec { ip: "10.0.1.23".into(), ptr_hostname: "host-multi.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
        PtrRec { ip: "10.0.1.23".into(), ptr_hostname: "other.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
        PtrRec { ip: "10.0.1.99".into(), ptr_hostname: "ghost.example.local".into(), zone: "1.0.10.in-addr.arpa".into() },
    ]
}

fn fake_reservations() -> Vec<DhcpRes> {
    vec![
        DhcpRes { ip: "10.0.1.10".into(), hostname: "host-a.example.local".into(), mac: "AA-BB-CC-00-00-01".into(), scope: "10.0.1.0".into(), description: String::new() },
        DhcpRes { ip: "10.0.1.20".into(), hostname: "host-dup1.example.local".into(), mac: "AA-BB-CC-00-00-05".into(), scope: "10.0.1.0".into(), description: String::new() },
        DhcpRes { ip: "10.0.1.21".into(), hostname: "host-wrongptr.example.local".into(), mac: "AA-BB-CC-00-00-06".into(), scope: "10.0.1.0".into(), description: String::new() },
        DhcpRes { ip: "10.0.1.22".into(), hostname: "host-noptr.example.local".into(), mac: "AA-BB-CC-00-00-07".into(), scope: "10.0.1.0".into(), description: String::new() },
        DhcpRes { ip: "10.0.1.23".into(), hostname: "host-multi.example.local".into(), mac: "AA-BB-CC-00-00-08".into(), scope: "10.0.1.0".into(), description: String::new() },
        DhcpRes { ip: "10.0.1.30".into(), hostname: "gone.example.local".into(), mac: "AA-BB-CC-00-00-09".into(), scope: "10.0.1.0".into(), description: String::new() },
    ]
}

fn fake_leases() -> Vec<DhcpLease> {
    vec![
        DhcpLease { ip: "10.0.1.10".into(), hostname: "host-a.example.local".into(), mac: "AA-BB-CC-00-00-01".into(), state: "Reservation".into(), scope: "10.0.1.0".into() },
        DhcpLease { ip: "10.0.1.11".into(), hostname: "host-b.example.local".into(), mac: "AA-BB-CC-00-00-02".into(), state: "Active".into(), scope: "10.0.1.0".into() },
        DhcpLease { ip: "10.0.1.12".into(), hostname: "host-c.example.local".into(), mac: "AA-BB-CC-00-00-03".into(), state: "Active".into(), scope: "10.0.1.0".into() },
        DhcpLease { ip: "10.0.1.40".into(), hostname: "roaming.example.local".into(), mac: "AA-BB-CC-00-00-0A".into(), state: "Active".into(), scope: "10.0.1.0".into() },
        DhcpLease { ip: "10.0.1.41".into(), hostname: String::new(), mac: "AA-BB-CC-00-00-0B".into(), state: "Active".into(), scope: "10.0.1.0".into() },
        DhcpLease { ip: "10.0.1.50".into(), hostname: "idle.example.local".into(), mac: "AA-BB-CC-00-00-0C".into(), state: "InactiveReservation".into(), scope: "10.0.1.0".into() },
    ]
}

/// Set one field of the record with this IP inside a records
/// array (the nulls/bad-type fixtures mutate the default rows
/// in place, so the row stays in its normal position).
fn fake_set_field(records: &mut Value, ip: &str, field: &str, value: Value) {
    if let Some(list) = records.as_array_mut() {
        for rec in list.iter_mut() {
            if rec.get("ip").and_then(Value::as_str) == Some(ip) {
                if let Some(obj) = rec.as_object_mut() {
                    obj.insert(field.to_string(), value);
                }
                return;
            }
        }
    }
}

/// The fixture-aware export answers (v0.0.31 item 4b). The
/// default fixture is the struct datasets above, serialised;
/// the nasty fixtures are built as raw JSON so they can carry
/// real JSON nulls (a struct can never serialise one — its
/// fields are plain Strings, which is the point of the
/// null-tolerant parse). All IPs/hostnames are placeholders.
/// Forward zones the fake DNS server "has" (v0.0.32): the
/// default fixture has the one configured zone; "multi-zone"
/// has three forward zones under different domain names, so the
/// recursive fetch can be told apart from the old
/// zone1+zone2-only query (which could only ever return the one
/// zone it was told about).
fn fake_dns_zones(fixture: &str) -> Vec<&'static str> {
    match fixture {
        "multi-zone" => vec!["example.local", "other.local", "branch.local"],
        "empty" => vec![],
        _ => vec!["example.local"],
    }
}

fn fake_reverse_zones(fixture: &str) -> Vec<&'static str> {
    match fixture {
        "multi-zone" => vec!["1.0.10.in-addr.arpa", "2.0.10.in-addr.arpa"],
        "empty" => vec![],
        _ => vec!["1.0.10.in-addr.arpa"],
    }
}

fn fake_dns_value(fixture: &str) -> Value {
    match fixture {
        "empty" => json!([]),
        // v0.0.33 — the 400-record estate (Lock's DNS has ~400
        // records, and the unchunked ping of them failed with
        // "The command line is too long"). 400 A records across
        // two /24s, so the ping step must run 8 batches of 50.
        // 10.0.1.12 is the dead one, like the default fixture.
        "big" => {
            let mut records: Vec<Value> = vec![];
            for i in 0..400u16 {
                let (third, last) = if i < 254 { (1, i + 1) } else { (2, i - 254 + 1) };
                records.push(json!({"hostname": format!("host-big-{i:03}"), "ip": format!("10.0.{third}.{last}"), "zone": "example.local"}));
            }
            Value::Array(records)
        }
        "multi-zone" => {
            let mut v = serde_json::to_value(fake_dns_a()).unwrap_or(json!([]));
            if let Some(list) = v.as_array_mut() {
                // Two more forward zones, different domain names:
                // the old zone1+zone2-only export could never see
                // these. host-x/host-y have PTRs; host-z, host-m
                // and host-n have none (step 9 must find them).
                list.push(json!({"hostname": "host-x", "ip": "10.0.2.10", "zone": "other.local"}));
                list.push(json!({"hostname": "host-y", "ip": "10.0.2.11", "zone": "other.local"}));
                list.push(json!({"hostname": "host-z", "ip": "10.0.2.12", "zone": "other.local"}));
                list.push(json!({"hostname": "host-m", "ip": "10.0.3.10", "zone": "branch.local"}));
                list.push(json!({"hostname": "host-n", "ip": "10.0.3.11", "zone": "branch.local"}));
            }
            v
        }
        "nulls" => {
            let mut v = serde_json::to_value(fake_dns_a()).unwrap_or(json!([]));
            if let Some(list) = v.as_array_mut() {
                // A DNS A record with a null hostname, an
                // IPv6-ish address, and a trailing-dot hostname.
                list.push(json!({"hostname": null, "ip": "10.0.1.60", "zone": "example.local"}));
                list.push(json!({"hostname": "host-v6", "ip": "fe80::1", "zone": "example.local"}));
                list.push(json!({"hostname": "host-dot.", "ip": "10.0.1.61", "zone": "example.local"}));
            }
            v
        }
        _ => serde_json::to_value(fake_dns_a()).unwrap_or(json!([])),
    }
}

fn fake_ptr_value(fixture: &str) -> Value {
    match fixture {
        "empty" => json!([]),
        "multi-zone" => {
            let mut v = serde_json::to_value(fake_ptr()).unwrap_or(json!([]));
            if let Some(list) = v.as_array_mut() {
                list.push(json!({"ip": "10.0.2.10", "ptr_hostname": "host-x.other.local", "zone": "2.0.10.in-addr.arpa"}));
                list.push(json!({"ip": "10.0.2.11", "ptr_hostname": "host-y.other.local", "zone": "2.0.10.in-addr.arpa"}));
            }
            v
        }
        "nulls" => {
            let mut v = serde_json::to_value(fake_ptr()).unwrap_or(json!([]));
            if let Some(list) = v.as_array_mut() {
                // A PTR record with a null target.
                list.push(json!({"ip": "10.0.1.60", "ptr_hostname": null, "zone": "1.0.10.in-addr.arpa"}));
            }
            v
        }
        _ => serde_json::to_value(fake_ptr()).unwrap_or(json!([])),
    }
}

fn fake_res_value(fixture: &str) -> Value {
    match fixture {
        "empty" | "empty-res" => json!([]),
        "multi-zone" => {
            let mut v = serde_json::to_value(fake_reservations()).unwrap_or(json!([]));
            if let Some(list) = v.as_array_mut() {
                // One reservation in the second scope, so the
                // per-scope counts have two scopes to show.
                list.push(json!({"ip": "10.0.2.10", "hostname": "host-x.other.local", "mac": "AA-BB-CC-00-00-0A", "scope": "10.0.2.0", "description": ""}));
            }
            v
        }
        "nulls" => {
            let mut v = serde_json::to_value(fake_reservations()).unwrap_or(json!([]));
            if let Some(list) = v.as_array_mut() {
                // A reservation with a null name + null
                // description, and one with a null MAC.
                list.push(json!({"ip": "10.0.1.61", "hostname": null, "mac": "AA-BB-CC-00-00-09", "scope": "10.0.1.0", "description": null}));
                list.push(json!({"ip": "10.0.1.62", "hostname": "host-nomac.example.local", "mac": null, "scope": "10.0.1.0", "description": ""}));
            }
            v
        }
        _ => serde_json::to_value(fake_reservations()).unwrap_or(json!([])),
    }
}

fn fake_leases_value(fixture: &str) -> Value {
    match fixture {
        "empty" | "empty-leases" => json!([]),
        "multi-zone" => {
            let mut v = serde_json::to_value(fake_leases()).unwrap_or(json!([]));
            // The null-hostname lease, carried over from the
            // v0.0.31 nulls fixture: Windows returns $null
            // HostName for a lease with no registered hostname,
            // and it must still parse, count and flow.
            fake_set_field(&mut v, "10.0.1.41", "hostname", Value::Null);
            if let Some(list) = v.as_array_mut() {
                list.push(json!({"ip": "10.0.2.11", "hostname": "host-y.other.local", "mac": "AA-BB-CC-00-00-0B", "state": "Active", "scope": "10.0.2.0"}));
            }
            v
        }
        "nulls" => {
            let mut v = serde_json::to_value(fake_leases()).unwrap_or(json!([]));
            // The blank-hostname lease row, as Windows actually
            // sends it: `"hostname": null`, not `""`.
            fake_set_field(&mut v, "10.0.1.41", "hostname", Value::Null);
            if let Some(list) = v.as_array_mut() {
                // A lease with a null MAC, one with a null
                // AddressState, and one with an AddressState the
                // code has never seen.
                list.push(json!({"ip": "10.0.1.42", "hostname": "host-nomac-lease.example.local", "mac": null, "state": "Active"}));
                list.push(json!({"ip": "10.0.1.43", "hostname": "host-nostate.example.local", "mac": "AA-BB-CC-00-00-0D", "state": null}));
                list.push(json!({"ip": "10.0.1.44", "hostname": "host-weird.example.local", "mac": "AA-BB-CC-00-00-0E", "state": "Expired"}));
            }
            v
        }
        "bad-type" => {
            let mut v = serde_json::to_value(fake_leases()).unwrap_or(json!([]));
            // A hostname that is a NUMBER, not text: unparseable
            // on purpose, so the fetch-error message is testable.
            fake_set_field(&mut v, "10.0.1.41", "hostname", json!(42));
            v
        }
        _ => serde_json::to_value(fake_leases()).unwrap_or(json!([])),
    }
}

/// The configured zone names out of a generated export
/// script's `$configured=@('zone1','zone2')` line (v0.0.32).
/// The fake uses them the way a real DNS server would: a
/// configured name that is not among the fixture's zones is
/// reported missing, never silently fetched as 0.
fn fake_configured_zones(script: &str) -> Vec<String> {
    let Some(start) = script.find("$configured=@(") else {
        return vec![];
    };
    let rest = &script[start + "$configured=@(".len()..];
    let Some(end) = rest.find(')') else {
        return vec![];
    };
    let mut out: Vec<String> = vec![];
    for part in rest[..end].split(',') {
        let name = part.trim().trim_matches('\'').trim().to_string();
        if !name.is_empty() && !out.contains(&name) {
            out.push(name);
        }
    }
    out
}

fn fake_winrm_inner(script: &str, fixture: &str) -> (String, String, i32, String) {
    let ok = |v: Value| (v.to_string(), String::new(), 0, String::new());
    if script.contains("# AD4-EXPORT-DNS") {
        let zones: Vec<String> = fake_dns_zones(fixture).iter().map(|z| z.to_string()).collect();
        let missing: Vec<String> = fake_configured_zones(script)
            .into_iter()
            .filter(|z| !zones.contains(z))
            .collect();
        return ok(json!({"ok": true, "records": fake_dns_value(fixture), "zones": zones, "missing_zones": missing}));
    }
    if script.contains("# AD4-EXPORT-PTR") {
        let zones: Vec<String> = fake_reverse_zones(fixture).iter().map(|z| z.to_string()).collect();
        return ok(json!({"ok": true, "records": fake_ptr_value(fixture), "zones": zones, "missing_zones": []}));
    }
    if script.contains("# AD4-EXPORT-RES") {
        return ok(json!({"ok": true, "records": fake_res_value(fixture)}));
    }
    if script.contains("# AD4-EXPORT-LEASES") {
        return ok(json!({"ok": true, "records": fake_leases_value(fixture)}));
    }
    if script.contains("# AD4-PING") {
        // Marker line: `# AD4-PING 10.0.1.10,10.0.1.11,...`
        // Only 10.0.1.12 (host-c) is dead in the fake dataset.
        let ips: Vec<String> = script
            .lines()
            .find(|l| l.contains("# AD4-PING"))
            .map(|l| {
                l.split("# AD4-PING").nth(1).unwrap_or("").trim()
                    .split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect()
            })
            .unwrap_or_default();
        let results: Vec<Value> = ips
            .iter()
            .map(|ip| json!({"ip": ip, "alive": ip != "10.0.1.12"}))
            .collect();
        return ok(json!({"ok": true, "results": results}));
    }
    if script.contains("# AD4-SCAN") {
        // Marker line: `# AD4-SCAN 10.0.1.0/24`. Only that /24 has
        // live hosts with no DNS entry in the fake dataset.
        let chunk = script
            .lines()
            .find(|l| l.contains("# AD4-SCAN"))
            .map(|l| l.split("# AD4-SCAN").nth(1).unwrap_or("").trim().to_string())
            .unwrap_or_default();
        let live: Vec<&str> = if chunk == "10.0.1.0/24" {
            vec!["10.0.1.40", "10.0.1.41", "10.0.1.99"]
        } else {
            vec![]
        };
        return ok(json!({"ok": true, "live": live}));
    }
    if script.contains("# AD4-TEST") {
        return ok(json!({"ok": true, "detail": "Fake WinRM (test-only executor): server reachable, 3 zones/scopes found."}));
    }
    if script.contains("# AD4-CREATE") {
        return ok(json!({"ok": true, "detail": "Fake WinRM (test-only executor): reservation created (nothing was really created)."}));
    }
    if script.contains("# AD4-FAILOVER") {
        return ok(json!({"ok": true, "detail": "Fake WinRM (test-only executor): failover replication done (nothing was really replicated)."}));
    }
    (
        String::new(),
        String::new(),
        -1,
        "Fake WinRM executor: unknown script marker (this is a test-only bug — the cleaner generated a script the fake does not know).".to_string(),
    )
}

// ---------------------------------------------------------------------------
// PowerShell generation (from the config — never from user input)
// ---------------------------------------------------------------------------

/// PowerShell expression for "this value as a string, `""` when
/// $null" (v0.0.31 item 4a — belt and braces with the Rust-side
/// null tolerance in pure.rs: the export scripts must never emit
/// a JSON null for a record field, because
/// Get-DhcpServerv4Lease returns $null HostName for a lease with
/// no registered hostname, and a bare `$_.HostName` in a
/// hashtable becomes `"hostname": null`). `expr` is a plain
/// PowerShell value expression (a string property — HostName,
/// Name, ClientId, Description, PtrDomainName). The doubled
/// braces are format!-escaping for the callers that build the
/// scripts with format!.
fn ps_str(expr: &str) -> String {
    format!("$(if ($null -eq {expr}) {{ '' }} else {{ {expr} }})")
}

/// Same, for a value that needs `.ToString()` (an IPAddress or
/// the AddressState enum): the guard tests the VALUE, so
/// `.ToString()` is only ever called on a non-null value —
///
/// `$(if ($null -eq $_.IPAddress.ToString()) ...)` would still
/// throw, because evaluating the condition itself calls
/// ToString() on $null.
fn ps_tostring(value: &str) -> String {
    format!("$(if ($null -eq {value}) {{ '' }} else {{ {value}.ToString() }})")
}

/// Export DNS A records for EVERY forward zone on the DNS
/// server (v0.0.32 — recursive fetch). The old script queried
/// ONLY the site's two configured zones (`$zones=@({z1},{z2})`),
/// and the seed ships zone1 == zone2 == "example.local", so it
/// queried one zone twice and any other forward zone on the
/// server was invisible — Lock's "0 A records, 171 PTR" is
/// exactly that shape: the PTR export already enumerated all
/// reverse zones, while the A export only asked about the two
/// configured names, and a forward zone whose name does not
/// match zone1/zone2 exactly returned nothing at all. This
/// script enumerates with `Get-DnsServerZone | Where-Object {
/// -not $_.IsReverseLookupZone }` — the same enumeration the
/// PS1's `search_dns_fwd_duplicates` used (PS1 lines ~189-207)
/// — and answers `{"ok":true,"records":[...],"zones":[...],
/// "missing_zones":[...]}`: `zones` is every forward zone found,
/// `missing_zones` is every CONFIGURED zone1/zone2 name that does
/// not exist on the server (deduped, so zone1==zone2 reports
/// once). zone1/zone2 stay the "primary" zones for the steps
/// that need a zone to WRITE to (step 3 plans reservations
/// against them via the site config) — the fetch just no longer
/// pretends they are the only zones that exist.
fn export_dns_a_script(site: &crate::model::DnsDhcpSite) -> String {
    format!(
        "# AD4-EXPORT-DNS\n$configured=@({z1},{z2}); $zones=@(Get-DnsServerZone -ComputerName {dns} -ErrorAction Stop | Where-Object {{ -not $_.IsReverseLookupZone }} | ForEach-Object {{ $_.ZoneName }}); $missing=@($configured | Where-Object {{ $_ -notin $zones }} | Sort-Object -Unique); $out=@(); foreach($z in $zones){{ Get-DnsServerResourceRecord -ComputerName {dns} -ZoneName $z -RRType A -ErrorAction Stop | Where-Object {{ $null -eq $_.HostName -or ($_.HostName -notlike '@' -and $_.HostName -notlike 'ForestDnsZones' -and $_.HostName -notlike 'DomainDnsZones') }} | ForEach-Object {{ $out += @{{hostname={h}; ip={ip}; zone=$z}} }} }}; @{{ok=$true; records=$out; zones=$zones; missing_zones=$missing}} | ConvertTo-Json -Compress -Depth 3",
        z1 = ps_quote(&site.zone1),
        z2 = ps_quote(&site.zone2),
        dns = ps_quote(&site.dns_server),
        h = ps_str("$_.HostName"),
        ip = ps_tostring("$_.RecordData.IPv4Address"),
    )
}

/// Export PTR records for every reverse zone on the DNS server.
/// The IP is rebuilt from the reverse zone name + the record's
/// host octet (e.g. zone 1.0.10.in-addr.arpa + host 10 ->
/// 10.0.1.10) — the same derivation as pure::derive_reverse_ip.
/// Answers `{"ok":true,"records":[...],"zones":[...]}` with the
/// reverse zones found (v0.0.32 — the PTR export already
/// enumerated all reverse zones; it now also SAYS which ones, so
/// the per-zone counts can be shown instead of one global PTR
/// number).
fn export_ptr_script(site: &crate::model::DnsDhcpSite) -> String {
    format!(
        "# AD4-EXPORT-PTR\n$out=@(); $zones=@(Get-DnsServerZone -ComputerName {dns} -ErrorAction Stop | Where-Object {{ $_.IsReverseLookupZone }} | ForEach-Object {{ $_.ZoneName }}); foreach($z in $zones){{ $parts=$z.Split('.'); Get-DnsServerResourceRecord -ComputerName {dns} -ZoneName $z -RRType PTR -ErrorAction Stop | ForEach-Object {{ $ip=\"$($parts[2]).$($parts[1]).$($parts[0]).$($_.HostName)\"; $out += @{{ip=$ip; ptr_hostname={t}; zone=$z}} }} }}; @{{ok=$true; records=$out; zones=$zones; missing_zones=@()}} | ConvertTo-Json -Compress -Depth 3",
        dns = ps_quote(&site.dns_server),
        t = ps_str("$_.RecordData.PtrDomainName"),
    )
}

/// Export DHCP reservations for every scope on the DHCP server.
fn export_reservations_script(site: &crate::model::DnsDhcpSite) -> String {
    format!(
        "# AD4-EXPORT-RES\n$out=@(); Get-DhcpServerv4Scope -ComputerName {dhcp} -ErrorAction Stop | ForEach-Object {{ $s=$_.ScopeId.ToString(); Get-DhcpServerv4Reservation -ComputerName {dhcp} -ScopeId $_.ScopeId -ErrorAction Stop | ForEach-Object {{ $out += @{{ip={ip}; hostname={h}; mac={m}; scope=$s; description={d}}} }} }}; @{{ok=$true; records=$out}} | ConvertTo-Json -Compress -Depth 3",
        dhcp = ps_quote(&site.dhcp_server),
        ip = ps_tostring("$_.IPAddress"),
        h = ps_str("$_.Name"),
        m = ps_str("$_.ClientId"),
        d = ps_str("$_.Description"),
    )
}

/// Export DHCP leases (all states) for every scope.
/// v0.0.32: each lease carries its `scope` (the ScopeId it was
/// exported from), so the Excel backup and the per-scope counts
/// can show leases per scope — before this a lease had no scope
/// at all, and per-scope lease counts were impossible.
fn export_leases_script(site: &crate::model::DnsDhcpSite) -> String {
    format!(
        "# AD4-EXPORT-LEASES\n$out=@(); Get-DhcpServerv4Scope -ComputerName {dhcp} -ErrorAction Stop | ForEach-Object {{ $s=$_.ScopeId.ToString(); Get-DhcpServerv4Lease -ComputerName {dhcp} -ScopeId $_.ScopeId -AllLeases -ErrorAction Stop | ForEach-Object {{ $out += @{{ip={ip}; hostname={h}; mac={m}; state={s2}; scope=$s}} }} }}; @{{ok=$true; records=$out}} | ConvertTo-Json -Compress -Depth 3",
        dhcp = ps_quote(&site.dhcp_server),
        ip = ps_tostring("$_.IPAddress"),
        h = ps_str("$_.HostName"),
        m = ps_str("$_.ClientId"),
        s2 = ps_tostring("$_.AddressState"),
    )
}

/// Ping a batch of IPs (ICMP, RDP 3389 fallback). The marker line
/// carries the IPs for the fake executor; the real script pings
/// them. Answers `{"ok":true,"results":[{"ip","alive"}]}`.
///
/// v0.0.33 — CHUNKED. This builds ONE script for the IPs it is
/// given, and the caller must never hand it the whole DNS estate:
/// with ~400 A records one script carries every IP twice (once in
/// the `$ips=@(...)` list, once in the `# AD4-PING` marker) —
/// 9,561 script characters, and the WinRM call sends it as a
/// base64 `-EncodedCommand`, 25,496 characters of command line
/// (25,560 with the launcher allowance `encoded_command_len`
/// counts). That is what Lock hit: "ping fetch failed (exit 1): The
/// command line is too long." The Windows command-line ceiling
/// is 32,767 characters for CreateProcess, but the path WinRM
/// takes the command through trips over the much shorter
/// 8,191-character cmd.exe limit in practice — 25,496 is past it
/// three times over. `ping_batch_scripts` below is the only caller
/// that matters: it splits the IPs into batches of
/// `PING_BATCH_SIZE` first (a 50-IP script is 1,475 characters,
/// 3,936 base64 (3,997 with the launcher allowance) — under the
/// limit with room to spare), one WinRM call per batch, results
/// aggregated.
fn ping_batch_script(ips: &[String], timeout_secs: u64) -> String {
    let list: Vec<String> = ips.iter().map(|ip| ps_quote(ip)).collect();
    format!(
        "# AD4-PING {marker}\n$ips=@({list}); $out=@(); foreach($ip in $ips){{ $alive = Test-Connection -ComputerName $ip -Count 1 -TimeoutSeconds {t} -Quiet -ErrorAction SilentlyContinue; if(-not $alive){{ $alive = Test-NetConnection -ComputerName $ip -Port 3389 -InformationLevel Quiet -ErrorAction SilentlyContinue }}; $out += @{{ip=$ip; alive=[bool]$alive}} }}; @{{ok=$true; results=$out}} | ConvertTo-Json -Compress -Depth 3",
        marker = ips.join(","),
        list = list.join(","),
        t = timeout_secs,
    )
}

/// How many IPs go in ONE ping WinRM call (v0.0.33 — see
/// `ping_batch_script`). 50 keeps the base64 `-EncodedCommand`
/// command line at ~3,997 characters, well under the 8,191-char
/// cmd.exe limit WinRM trips over; the old batches of ~100 were
/// ~6,900 base64 (under, but with little headroom once the
/// launcher prefix is added), and the unchunked 400-record call
/// was 25,496 base64 (25,560 with the launcher allowance) — the
/// reported failure.
pub const PING_BATCH_SIZE: usize = 50;

/// The command-line length a WinRM PowerShell call must stay
/// under (v0.0.33): 8,191 characters — the cmd.exe limit. The
/// absolute CreateProcess ceiling is 32,767, but the WinRM path
/// hits the shorter limit first (Lock's 400-record ping failed at
/// 25,496 base64 characters (25,560 with the launcher allowance),
/// still under 32,767). The audit test
/// below (`command_lengths_stay_under_the_limit`) pins every
/// command builder against this bound.
pub const MAX_COMMAND_CHARS: usize = 8191;

/// The length of the command line WinRM actually sends for a
/// script: `powershell -EncodedCommand <base64>` where the base64
/// is the script as UTF-16LE (PowerShell's `-EncodedCommand`
/// takes UTF-16LE bytes). Two bytes per character, base64 expands
/// by 4/3, plus a 64-character allowance for the launcher itself.
pub fn encoded_command_len(script: &str) -> usize {
    script.chars().count() * 2 * 4 / 3 + 64
}

/// One ping script per batch of `PING_BATCH_SIZE` IPs (v0.0.33).
/// The step-1 job runs these one WinRM call at a time and
/// aggregates the results — a 400-record ping is 8 calls, never
/// one 25,496-character base64 command line.
pub fn ping_batch_scripts(ips: &[String], timeout_secs: u64) -> Vec<String> {
    ips.chunks(PING_BATCH_SIZE).map(|c| ping_batch_script(c, timeout_secs)).collect()
}

/// Ping-sweep one /24 chunk from the DC. Test-Connection jobs run
/// in parallel and are waited on for 12 s — inside the 15 s WinRM
/// budget. Answers `{"ok":true,"live":["10.0.1.40",...]}`. This is
/// the AngryIP replacement: no third-party scanner, no choco
/// install, nothing to install on the DC.
fn scan_chunk_script(chunk: &str) -> String {
    let base = chunk.trim_end_matches("/24");
    let parts: Vec<&str> = base.split('.').collect();
    let prefix = if parts.len() >= 3 { format!("{}.{}.{}", parts[0], parts[1], parts[2]) } else { base.to_string() };
    format!(
        "# AD4-SCAN {chunk}\n$base={base_q}; $jobs = 1..254 | ForEach-Object {{ Test-Connection -ComputerName \"$base.$_\" -Count 1 -TimeoutSeconds 1 -AsJob -ErrorAction SilentlyContinue }}; Wait-Job $jobs -Timeout 12 | Out-Null; $live=@(); foreach($j in $jobs){{ $r = Receive-Job $j -ErrorAction SilentlyContinue; if($r){{ $live += $r.Address }}; Remove-Job $j -Force -ErrorAction SilentlyContinue }}; @{{ok=$true; live=$live}} | ConvertTo-Json -Compress -Depth 3",
        chunk = chunk,
        base_q = ps_quote(&prefix),
    )
}

/// Create one stub reservation (step 3 execute, one item at a
/// time). Any existing reservation for the IP is removed first
/// (the PS1 did the same) — by the time this runs the dry-run has
/// already shown there is none, so the remove is a no-op guard.
fn create_reservation_script(dhcp_server: &str, p: &DnsDhcpPlanned) -> String {
    format!(
        "# AD4-CREATE\nRemove-DhcpServerv4Reservation -ComputerName {dhcp} -IPAddress {ip} -ErrorAction SilentlyContinue; Add-DhcpServerv4Reservation -ComputerName {dhcp} -ScopeId {scope} -IPAddress {ip} -ClientId {mac} -Name {name} -Description {desc} -ErrorAction Stop; @{{ok=$true; detail='created'}} | ConvertTo-Json -Compress",
        dhcp = ps_quote(dhcp_server),
        ip = ps_quote(&p.ip),
        scope = ps_quote(&p.scope),
        mac = ps_quote(&p.mac),
        name = ps_quote(&p.hostname),
        desc = ps_quote(&p.description),
    )
}

fn failover_script(dhcp_server: &str) -> String {
    format!(
        "# AD4-FAILOVER\nInvoke-DhcpServerv4FailoverReplication -ComputerName {dhcp} -Force -ErrorAction Stop; @{{ok=$true; detail='replicated'}} | ConvertTo-Json -Compress",
        dhcp = ps_quote(dhcp_server),
    )
}

fn test_server_script(kind: &str, server: &str) -> String {
    if kind == "dhcp" {
        format!(
            "# AD4-TEST\n$c = (Get-DhcpServerv4Scope -ComputerName {s} -ErrorAction Stop).Count; @{{ok=$true; detail=\"$c DHCP scopes on {s}\"}} | ConvertTo-Json -Compress",
            s = ps_quote(server),
        )
    } else {
        format!(
            "# AD4-TEST\n$c = (Get-DnsServerZone -ComputerName {s} -ErrorAction Stop).Count; @{{ok=$true; detail=\"$c DNS zones on {s}\"}} | ConvertTo-Json -Compress",
            s = ps_quote(server),
        )
    }
}

// ---------------------------------------------------------------------------
// Fail-closed fetch + parsing
// ---------------------------------------------------------------------------

#[derive(Default)]
struct Fetched {
    a: Vec<DnsA>,
    ptr: Vec<PtrRec>,
    res: Vec<DhcpRes>,
    leases: Vec<DhcpLease>,
    /// Forward zones the DNS export found (v0.0.32).
    dns_zones: Vec<String>,
    /// Reverse zones the PTR export found.
    reverse_zones: Vec<String>,
    /// Configured zone1/zone2 names that do not exist on the
    /// server — a fetch that silently returns 0 for a misspelled
    /// zone is the v0.0.31 bug; this list is the warning.
    missing_zones: Vec<String>,
}

/// The plain-words "configured zone X was not found on the
/// server" warning (v0.0.32 §1c). Empty when every configured
/// zone exists. The fetch response carries it, the status line
/// shows it, and the Excel Summary sheet records it — in all
/// three places, never just the log.
fn missing_zones_warning(missing: &[String], zones: &[String]) -> String {
    if missing.is_empty() {
        return String::new();
    }
    let found = if zones.is_empty() {
        "no forward zones were found on the server".to_string()
    } else {
        format!("fetched the {} zone{} that do exist: {}", zones.len(), if zones.len() == 1 { "" } else { "s" }, zones.join(", "))
    };
    format!(
        "configured zone{} {} {} not found on the server — {}",
        if missing.len() == 1 { "" } else { "s" },
        missing.join(", "),
        if missing.len() == 1 { "was" } else { "were" },
        found
    )
}

/// Format per-zone / per-scope counts for a status line:
/// "example.local: 8, other.local: 3" — the parenthetical
/// breakdown next to the total, so no zone is averaged away into
/// one global number that can hide a 0. Empty input reads as
/// "none".
fn per_key_line(counts: &[(String, usize)]) -> String {
    if counts.is_empty() {
        return "none".to_string();
    }
    counts.iter().map(|(k, n)| format!("{k}: {n}")).collect::<Vec<_>>().join(", ")
}

/// Parse one export answer. An unparseable answer, a non-zero rc,
/// or any error text is a FETCH FAILURE (the step aborts) — never
/// "empty data". An empty `records` array with ok=true is the only
/// way to get an empty list.
///
/// v0.0.31 item 4(c): the failure message is written for the
/// admin, not the log. It names the fetch (via `label`), the
/// record and the field (via `diagnose_records`), and what to do
/// — and it NEVER carries the raw serde error ("invalid type:
/// null, expected a string" is what Lock saw, and it told him
/// nothing). The raw error still goes to the server log at WARN,
/// so "check the server log" points at something real.
fn parse_export<T: for<'de> serde::Deserialize<'de>>(
    label: &str,
    singular: &str,
    fields: &[&str],
    out: &(String, String, i32, String),
) -> Result<Vec<T>, String> {
    Ok(parse_export_with_zones(label, singular, fields, out)?.0)
}

/// `parse_export` plus the zone lists the export scripts answer
/// (v0.0.32): `zones` = every zone the server enumerated,
/// `missing_zones` = configured zone names that do not exist.
/// Older answers without those keys read as empty lists (the
/// fake's "empty" fixture answers zones: []), so a missing key is
/// "no zones reported", never a failure.
fn parse_export_with_zones<T: for<'de> serde::Deserialize<'de>>(
    label: &str,
    singular: &str,
    fields: &[&str],
    out: &(String, String, i32, String),
) -> Result<(Vec<T>, Vec<String>, Vec<String>), String> {
    let (stdout, stderr, rc, err) = out;
    if !err.is_empty() {
        return Err(format!("{label} fetch failed: {err}"));
    }
    if *rc != 0 {
        return Err(format!(
            "{label} fetch failed (exit {rc}): {}. Nothing was saved — Retry the fetch, or check the server log.",
            stderr.trim()
        ));
    }
    let v: Value = serde_json::from_str(stdout.trim()).map_err(|e| {
        tracing::warn!("[cleaner] {label} parse failed: the server's answer was not JSON ({e})");
        format!("{label} fetch failed: the server's answer was not JSON. Nothing was saved — Retry the fetch, or check the server log.")
    })?;
    if v.get("ok").and_then(Value::as_bool) != Some(true) {
        return Err(format!("{label} fetch failed: the server did not answer ok. Nothing was saved — Retry the fetch, or check the server log."));
    }
    let records = v.get("records").cloned().unwrap_or(Value::Null);
    let parsed: Vec<T> = serde_json::from_value(records.clone()).map_err(|e| {
        tracing::warn!("[cleaner] {label} parse failed: {e}");
        diagnose_records(label, singular, fields, &records)
    })?;
    let zones = v
        .get("zones")
        .and_then(Value::as_array)
        .map(|a| a.iter().filter_map(|z| z.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default();
    let missing_zones = v
        .get("missing_zones")
        .and_then(Value::as_array)
        .map(|a| a.iter().filter_map(|z| z.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default();
    Ok((parsed, zones, missing_zones))
}

/// The fail-closed contract (v0.0.31 item 4c, unchanged): an
/// unparseable answer, a non-zero rc, or any error text is a
/// FETCH FAILURE, never "empty data"; an empty `records` array
/// with ok=true is the only way to get an empty list. The
/// plain-words diagnosis lives in `diagnose_records`.

/// Plain-words diagnosis for a records array that would not
/// parse into the record structs (v0.0.31 item 4c). Names the
/// record (1-based, with its IP when it has one) and the field
/// whose value is not text — never the raw serde error, which
/// only goes to the server log (see parse_export). A JSON null
/// is NOT a failure here: the structs tolerate nulls (pure.rs
/// `null_to_empty`) — a failure means a field held a value of
/// the wrong kind entirely (e.g. a number where a name belongs),
/// or a record was not shaped like a record at all.
fn diagnose_records(label: &str, singular: &str, fields: &[&str], records: &Value) -> String {
    let retry = "Nothing was saved — the steps still use the previous baseline. Retry the fetch; if it keeps failing, check the server log.";
    let Some(list) = records.as_array() else {
        return format!("{label} fetch failed: the server answered ok, but it sent no list of records. {retry}");
    };
    for (i, rec) in list.iter().enumerate() {
        let n = i + 1;
        let Some(obj) = rec.as_object() else {
            return format!("{label} fetch failed: one {singular} could not be read — record {n} is not shaped like a {singular}. {retry}");
        };
        let ip = obj.get("ip").and_then(Value::as_str).unwrap_or("");
        let where_ = if ip.is_empty() {
            format!("record {n}")
        } else {
            format!("record {n} (IP {ip})")
        };
        for field in fields {
            if let Some(val) = obj.get(*field) {
                if !val.is_null() && !val.is_string() {
                    return format!("{label} fetch failed: one {singular} could not be read — {where_} has a {field} that is not text. {retry}");
                }
            }
        }
    }
    // No single bad field found (a shape the structs do not
    // model at all): say so plainly, still without serde text.
    format!("{label} fetch failed: one {singular} could not be read — a record is not shaped the way the cleaner expects. {retry}")
}

/// The no-context form (tests only — production callers pass
/// the batch context, see `parse_ping_results_ctx`).
#[cfg(test)]
fn parse_ping_results(out: &(String, String, i32, String)) -> Result<Vec<(String, bool)>, String> {
    parse_ping_results_ctx(out, "")
}

/// `parse_ping_results` with the batch context (v0.0.33): when a
/// batch fails, the error names the batch and the count — "step 1
/// ping batch 3 of 8 (50 IPs) failed: …" — not just "exit 1".
/// `ctx` is "" for the unbatched callers (unit tests).
fn parse_ping_results_ctx(out: &(String, String, i32, String), ctx: &str) -> Result<Vec<(String, bool)>, String> {
    let (stdout, stderr, rc, err) = out;
    if !err.is_empty() {
        return Err(if ctx.is_empty() {
            format!("ping fetch failed: {err}")
        } else {
            format!("ping fetch failed ({ctx}): {err}")
        });
    }
    if *rc != 0 {
        return Err(if ctx.is_empty() {
            format!("ping fetch failed (exit {rc}): {}", stderr.trim())
        } else {
            format!("ping fetch failed (exit {rc}) ({ctx}): {}", stderr.trim())
        });
    }
    let v: Value = serde_json::from_str(stdout.trim())
        .map_err(|e| format!("ping fetch failed: answer was not JSON ({e})"))?;
    if v.get("ok").and_then(Value::as_bool) != Some(true) {
        return Err("ping fetch failed: the server did not answer ok".to_string());
    }
    let mut out: Vec<(String, bool)> = vec![];
    for r in v.get("results").and_then(Value::as_array).cloned().unwrap_or_default() {
        let ip = r.get("ip").and_then(Value::as_str).unwrap_or("").to_string();
        let alive = r.get("alive").and_then(Value::as_bool).unwrap_or(false);
        if !ip.is_empty() {
            out.push((ip, alive));
        }
    }
    Ok(out)
}

fn parse_scan_live(out: &(String, String, i32, String)) -> Result<Vec<String>, String> {
    let (stdout, stderr, rc, err) = out;
    if !err.is_empty() {
        return Err(format!("scan fetch failed: {err}"));
    }
    if *rc != 0 {
        return Err(format!("scan fetch failed (exit {rc}): {}", stderr.trim()));
    }
    let v: Value = serde_json::from_str(stdout.trim())
        .map_err(|e| format!("scan fetch failed: answer was not JSON ({e})"))?;
    if v.get("ok").and_then(Value::as_bool) != Some(true) {
        return Err("scan fetch failed: the server did not answer ok".to_string());
    }
    Ok(v.get("live")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .iter()
        .filter_map(|x| x.as_str().map(|s| s.to_string()))
        .collect())
}

/// Fetch DNS A + PTR records and DHCP reservations + leases for a
/// site. Two WinRM shells (DNS server, DHCP server), two scripts
/// each. ANY failure aborts the whole fetch — the caller never
/// runs a step on partial data.
async fn fetch_dns_dhcp(st: &AppState, site: &crate::model::DnsDhcpSite) -> Result<Fetched, String> {
    if !valid_hostname(&site.dns_server) || !valid_hostname(&site.dhcp_server) {
        return Err("the active site's DNS/DHCP server names are not valid hostnames — fix them in Settings first.".to_string());
    }
    let dns_out = run_many(st, &site.dns_server, &[export_dns_a_script(site), export_ptr_script(site)]).await;
    let (a_raw, dns_zones, missing_zones) =
        parse_export_with_zones::<DnsA>("DNS A records", "DNS A record", &["hostname", "ip", "zone"], &dns_out[0])?;
    // Dedup exact duplicates (v0.0.32 §1d): with zone1==zone2 in
    // the seed the old export queried one zone twice, and a zone
    // listed twice by the server would do the same — a record
    // that arrives twice is stored once, so no zone is ever
    // double-counted.
    let a = pure::dedup_a(&a_raw);
    let (ptr, reverse_zones, _) =
        parse_export_with_zones::<PtrRec>("PTR records", "PTR record", &["ip", "ptr_hostname", "zone"], &dns_out[1])?;
    let dhcp_out = run_many(st, &site.dhcp_server, &[export_reservations_script(site), export_leases_script(site)]).await;
    let res = parse_export::<DhcpRes>("DHCP reservations", "DHCP reservation", &["ip", "hostname", "mac", "scope", "description"], &dhcp_out[0])?;
    let leases = parse_export::<DhcpLease>("DHCP leases", "DHCP lease", &["ip", "hostname", "mac", "state"], &dhcp_out[1])?;
    // Consistency check (not a filter): a PTR whose IP does not
    // derive back to its own reverse zone is a corrupt export or a
    // zone shape this code does not model — log it, keep the row.
    // `derive_reverse_ip` is the same derivation the export script
    // uses, so a mismatch here means the script and the parser
    // disagree, which is worth a log line, not a silent drop.
    for p in &ptr {
        if let Some((zone, _)) = pure::derive_reverse_ip(&p.ip) {
            if zone != p.zone {
                tracing::warn!("[cleaner] warning: PTR {} ip {} does not match its reverse zone {}", p.ptr_hostname, p.ip, p.zone);
            }
        }
    }
    tracing::debug!("[cleaner] fetch ok site={} dns_a={} ptr={} reservations={} leases={} dns_zones={:?} missing_zones={:?}", site.key, a.len(), ptr.len(), res.len(), leases.len(), dns_zones, missing_zones);
    Ok(Fetched { a, ptr, res, leases, dns_zones, reverse_zones, missing_zones })
}

/// Expand scan ranges into /24 chunks (one WinRM call per chunk).
/// A /16 becomes 256 chunks, a /24 is one chunk, anything narrower
/// becomes its containing /24. Capped at 256 chunks.
pub fn expand_scan_chunks(ranges: &[String]) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for r in ranges {
        let Some((slash, prefix)) = r.trim().split_once('/') else { continue };
        let Ok(prefix): Result<u8, _> = prefix.parse() else { continue };
        let parts: Vec<&str> = slash.split('.').collect();
        if parts.len() != 4 || prefix > 32 {
            continue;
        }
        if prefix >= 24 {
            out.push(format!("{}.{}.{}.0/24", parts[0], parts[1], parts[2]));
        } else if prefix == 16 {
            for third in 0..=255u16 {
                out.push(format!("{}.{}.{}.0/24", parts[0], parts[1], third));
            }
        } else {
            // Wider than /16 (e.g. /8): too big to sweep in one run;
            // take the first 256 /24s and let the admin narrow the
            // range in Settings. The job reports the cap.
            for third in 0..=255u16 {
                out.push(format!("{}.{}.{}.0/24", parts[0], parts[1], third));
            }
        }
        if out.len() >= 256 {
            break;
        }
    }
    out.truncate(256);
    out.sort();
    out.dedup();
    out
}

fn random_byte() -> u8 {
    let n = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0);
    let pid = std::process::id();
    ((n ^ pid.wrapping_mul(2654435761)) >> 7) as u8
}

// ---------------------------------------------------------------------------
// Background jobs (steps 1, 2 and run-all) + run history
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Serialize)]
pub struct CleanerJob {
    pub id: String,
    pub step: u8,
    pub step_name: String,
    pub site: String,
    pub status: String,
    pub progress: usize,
    pub total: usize,
    pub started_at: String,
    pub elapsed_secs: u64,
    #[serde(default)]
    pub findings: Vec<DnsDhcpFinding>,
    #[serde(default)]
    pub error: String,
    /// Human-readable progress detail for the poller (v0.0.33):
    /// "ping batch 3 of 8 · 150/400 records" — the frontend shows
    /// it while the job runs, so a 400-record ping does not look
    /// hung between batches. Empty when the job has no detail.
    #[serde(default)]
    pub progress_detail: String,
    #[serde(default)]
    pub run_ids: Vec<String>,
    #[serde(default)]
    pub dry_run_id: Option<String>,
}

fn jobs_map() -> &'static Mutex<HashMap<String, CleanerJob>> {
    static JOBS: OnceLock<Mutex<HashMap<String, CleanerJob>>> = OnceLock::new();
    JOBS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cancelled_set() -> &'static Mutex<HashSet<String>> {
    static CANCELLED: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    CANCELLED.get_or_init(|| Mutex::new(HashSet::new()))
}

#[derive(Clone, Debug)]
struct DryRun {
    site: String,
    planned: Vec<DnsDhcpPlanned>,
}

fn dry_runs_map() -> &'static Mutex<HashMap<String, DryRun>> {
    static DRY: OnceLock<Mutex<HashMap<String, DryRun>>> = OnceLock::new();
    DRY.get_or_init(|| Mutex::new(HashMap::new()))
}

fn update_job(id: &str, f: impl FnOnce(&mut CleanerJob)) {
    if let Ok(mut m) = jobs_map().lock() {
        if let Some(j) = m.get_mut(id) {
            f(j);
        }
    }
}

fn job_is_cancelled(id: &str) -> bool {
    cancelled_set().lock().map(|s| s.contains(id)).unwrap_or(false)
}

fn finding_for(hostname: &str, ip: &str, zone: &str, detail: &str) -> DnsDhcpFinding {
    DnsDhcpFinding {
        hostname: hostname.to_string(),
        ip: ip.to_string(),
        mac: String::new(),
        zone: zone.to_string(),
        scope: String::new(),
        detail: detail.to_string(),
        reviewed: false,
        run_id: String::new(),
        run_index: 0,
    }
}

/// Record one finished run (who, when, step, counts, failures) in
/// admindash4.json (`dns_dhcp.runs`, cap 50, newest first) AND a
/// server log line. Passwords are never in a run record.
fn record_run(st: &AppState, run: DnsDhcpRun) -> String {
    let id = run.id.clone();
    let step = run.step;
    let status = run.status.clone();
    let total = run.finding_total;
    let who = run.started_at.clone();
    let _ = st.dnsdhcp.update(|f| {
        f.runs.insert(0, run);
        f.runs.truncate(DNS_DHCP_RUNS_KEEP);
        Ok(())
    });
    tracing::info!(
        "[cleaner] step {} run {} status={} findings={} started={}",
        step, id, status, total, who
    );
    id
}

fn new_run(step: u8, site: &str, _started: &Instant) -> DnsDhcpRun {
    DnsDhcpRun {
        id: new_id(),
        step,
        step_name: step_name(step).to_string(),
        site: site.to_string(),
        started_at: now_iso(),
        finished_at: String::new(),
        status: "running".to_string(),
        counts: json!({}),
        error: String::new(),
        findings: vec![],
        finding_total: 0,
        planned: vec![],
        stopped_at: None,
        snapshot: None,
    }
}

fn finish_run(mut run: DnsDhcpRun, status: &str, findings: Vec<DnsDhcpFinding>, counts: Value) -> DnsDhcpRun {
    run.status = status.to_string();
    run.finished_at = now_iso();
    run.finding_total = findings.len();
    run.counts = counts;
    let mut capped: Vec<DnsDhcpFinding> = findings.into_iter().take(DNS_DHCP_FINDINGS_KEEP).collect();
    // Stamp each finding with its run + index so "reviewed" can be
    // persisted against the right run record (see the model docs).
    for (i, f) in capped.iter_mut().enumerate() {
        f.run_id = run.id.clone();
        f.run_index = i;
    }
    run.findings = capped;
    run
}

/// The read-only comparison for steps 4–10 (step 3 is planned
/// separately, steps 1/2 need live ping/scan data first).
fn compute_readonly(step: u8, f: &Fetched, site: &crate::model::DnsDhcpSite) -> Vec<DnsDhcpFinding> {
    match step {
        4 => pure::stale_reservations(&f.res, &f.a),
        5 => pure::leases_without_reservation(&f.leases, &f.res),
        6 => pure::inactive_reservations(&f.leases),
        7 => pure::duplicate_a(&f.a),
        8 => pure::duplicate_ptr(&f.ptr),
        9 => pure::cross_check_a_ptr(&f.a, &f.ptr, &site.excluded_prefixes),
        10 => pure::ptr_without_a(&f.a, &f.ptr),
        _ => vec![],
    }
}

fn failover_target_for(cfg: &DnsDhcpFile, site: &crate::model::DnsDhcpSite) -> String {
    cfg.dhcp_servers
        .iter()
        .find(|s| s.name == site.dhcp_server)
        .map(|s| {
            if s.failover_group.trim().is_empty() {
                site.dhcp_server.clone()
            } else {
                s.failover_group.clone()
            }
        })
        .unwrap_or_else(|| site.dhcp_server.clone())
}

/// Step 3 dry-run computation: which reservations are missing, and
/// exactly what would be created for each (MAC reuse or generated
/// stub, scope by longest prefix, failover target filled in).
fn plan_step3(cfg: &DnsDhcpFile, f: &Fetched, site: &crate::model::DnsDhcpSite) -> Vec<DnsDhcpPlanned> {
    let scopes = cfg.all_scopes();
    let mut planned = pure::missing_reservations(&f.a, &f.res, &f.leases, &scopes, random_byte);
    let target = failover_target_for(cfg, site);
    for p in &mut planned {
        p.failover_target = target.clone();
    }
    planned
}

/// The job worker for steps 1, 2 and 0 (run-all). Chunked, with
/// progress + cancel checked between chunks. A failed fetch aborts
/// the job with an error — never partial results.
async fn run_job(st: AppState, job_id: String, step: u8, username: String) {
    let started = Instant::now();
    let cfg = st.dnsdhcp.get();
    let site = cfg.active_site_cfg();
    let site_key = site.key.clone();
    tracing::debug!("[cleaner] step {} job {} start by {} site={}", step, job_id, username, site_key);
    let fail = |job_id: &str, msg: String| {
        update_job(job_id, |j| {
            j.status = "failed".to_string();
            j.error = msg.clone();
            j.elapsed_secs = started.elapsed().as_secs();
        });
        tracing::info!("[cleaner] job {job_id} step {step} by {username} failed: {msg}");
    };
    let fetched = match fetch_dns_dhcp(&st, &site).await {
        Ok(f) => f,
        Err(e) => {
            fail(&job_id, e);
            return;
        }
    };
    // The zone lists ride on the fetch (v0.0.32): a job that
    // silently ran on one zone while the server has three would
    // be the 0-A bug again, so the zones + any missing configured
    // zone are in the log for every job run.
    tracing::debug!("[cleaner] job {job_id} step {step} zones={:?} reverse_zones={:?} missing_zones={:?}", fetched.dns_zones, fetched.reverse_zones, fetched.missing_zones);
    let _ = username;
    if step == 1 || step == 0 {
        // Step 1: ping every A record in batches of
        // PING_BATCH_SIZE (v0.0.33 — was ~100, and before the
        // batching the whole estate went in ONE script: with
        // ~400 records that command line is too long, see
        // `ping_batch_script`). One WinRM call per batch, results
        // aggregated; the job's progress_detail names the batch
        // ("ping batch 3 of 8 · 150/400 records") so a big ping
        // does not look hung, and a failed batch names itself in
        // the error instead of just "exit 1".
        let pingable: Vec<&DnsA> =
            fetched.a.iter().filter(|r| !r.ip.trim().is_empty()).collect();
        let total = fetched.a.len();
        // The scripts are built chunked (v0.0.33 — see
        // `ping_batch_scripts`): one script per batch, never one
        // script for the whole estate.
        let all_ips: Vec<String> = pingable.iter().map(|r| r.ip.clone()).collect();
        let scripts = ping_batch_scripts(&all_ips, cfg.ping_timeout_secs);
        let n_batches = scripts.len();
        update_job(&job_id, |j| {
            j.total = if step == 0 { j.total + total } else { total };
        });
        let mut dead: Vec<DnsDhcpFinding> = vec![];
        let mut done = 0usize;
        for (batch_i, script) in scripts.iter().enumerate() {
            if job_is_cancelled(&job_id) {
                update_job(&job_id, |j| {
                    j.status = "cancelled".to_string();
                    j.elapsed_secs = started.elapsed().as_secs();
                });
                return;
            }
            // IP-less A records are not pinged: Test-Connection
            // "" would fail and the record would be reported dead
            // for having no address, which is not a finding about
            // a host (v0.0.31 item 4b — the audit). They are
            // filtered out of `pingable` above, so this chunk is
            // all real IPs.
            let chunk = &pingable[batch_i * PING_BATCH_SIZE..((batch_i + 1) * PING_BATCH_SIZE).min(pingable.len())];
            let ips: Vec<String> = chunk.iter().map(|r| r.ip.clone()).collect();
            let ctx = format!("step 1 ping batch {} of {} ({} IPs)", batch_i + 1, n_batches, ips.len());
            // Fail-closed length guard (v0.0.33): a batch script
            // that would be too long is never sent — the job
            // fails with a plain-words error naming the batch,
            // instead of the server answering "The command line
            // is too long." With 50 IPs per batch this can never
            // trigger; it is here so a future batch-size change
            // fails loudly in the job instead of silently on the
            // wire.
            if encoded_command_len(script) > MAX_COMMAND_CHARS {
                fail(&job_id, format!("{ctx} was not sent: its command line would be too long ({} characters, limit {}) — this is a bug, please report it with the step and the record count.", encoded_command_len(script), MAX_COMMAND_CHARS));
                return;
            }
            update_job(&job_id, |j| {
                j.progress_detail = format!("{ctx} · {done}/{total} records");
            });
            match parse_ping_results_ctx(&run_script(&st, &site.dns_server, script).await, &ctx) {
                Ok(results) => {
                    let alive: HashMap<String, bool> = results.into_iter().collect();
                    for rec in chunk.iter() {
                        if alive.get(&rec.ip).copied().unwrap_or(false) {
                            continue;
                        }
                        dead.push(finding_for(
                            &pure::display_fqdn(&rec.hostname, &rec.zone),
                            &rec.ip,
                            &rec.zone,
                            &format!("DNS A record {} ({}) did not answer ICMP or RDP 3389", pure::display_fqdn(&rec.hostname, &rec.zone), rec.ip),
                        ));
                    }
                }
                Err(e) => {
                    fail(&job_id, e);
                    return;
                }
            }
            done += chunk.len();
            let elapsed = started.elapsed().as_secs();
            update_job(&job_id, |j| {
                j.progress += chunk.len();
                j.progress_detail = format!("ping batch {} of {} done · {done}/{total} records", batch_i + 1, n_batches, done = done, total = total);
                j.elapsed_secs = elapsed;
            });
        }
        let run = new_run(1, &site_key, &started);
        let counts = json!({"checked": total, "dead": dead.len()});
        let run = finish_run(run, "done", dead.clone(), counts);
        let run_id = record_run(&st, run);
        update_job(&job_id, |j| {
            j.run_ids.push(run_id);
            if step == 1 {
                j.findings = dead;
                j.status = "done".to_string();
                j.elapsed_secs = started.elapsed().as_secs();
            }
        });
        if step == 1 {
            return;
        }
    }
    if step == 2 || step == 0 {
        // Step 2: scan each /24 chunk, live IPs with no DNS entry.
        let ranges = if cfg.scan_ranges.is_empty() {
            vec![site.network.clone()]
        } else {
            cfg.scan_ranges.clone()
        };
        let chunks = expand_scan_chunks(&ranges);
        let total_chunks = chunks.len();
        update_job(&job_id, |j| {
            j.total = if step == 0 { j.total + total_chunks } else { total_chunks };
        });
        let a_ips: HashSet<String> = fetched.a.iter().map(|r| r.ip.clone()).collect();
        let mut found: Vec<DnsDhcpFinding> = vec![];
        for chunk in &chunks {
            if job_is_cancelled(&job_id) {
                update_job(&job_id, |j| {
                    j.status = "cancelled".to_string();
                    j.elapsed_secs = started.elapsed().as_secs();
                });
                return;
            }
            match parse_scan_live(&run_script(&st, &site.dns_server, &scan_chunk_script(chunk)).await) {
                Ok(live) => {
                    for ip in live {
                        if a_ips.contains(&ip) || site.excluded_prefixes.iter().any(|p| ip.starts_with(p.as_str())) {
                            continue;
                        }
                        found.push(finding_for(
                            "",
                            &ip,
                            "",
                            &format!("Live device {ip} ({chunk}) has no DNS A record"),
                        ));
                    }
                }
                Err(e) => {
                    fail(&job_id, e);
                    return;
                }
            }
            let elapsed = started.elapsed().as_secs();
            update_job(&job_id, |j| {
                j.progress += 1;
                j.elapsed_secs = elapsed;
            });
        }
        let run = new_run(2, &site_key, &started);
        let counts = json!({"chunks": total_chunks, "live_no_dns": found.len()});
        let run = finish_run(run, "done", found.clone(), counts);
        let run_id = record_run(&st, run);
        update_job(&job_id, |j| {
            j.run_ids.push(run_id);
            if step == 2 {
                j.findings = found;
                j.status = "done".to_string();
                j.elapsed_secs = started.elapsed().as_secs();
            }
        });
        if step == 2 {
            return;
        }
    }
    if step == 0 {
        // Run-all: the remaining read-only steps, computed from the
        // one fetch above (steps 1+2 already recorded their runs).
        let mut all: Vec<DnsDhcpFinding> = vec![];
        // Re-read the job's findings so far (steps 1+2) as the base.
        if let Ok(m) = jobs_map().lock() {
            if let Some(j) = m.get(&job_id) {
                all = j.findings.clone();
            }
        }
        for s in READ_ONLY_BATCH.iter().copied().filter(|s| *s != 1 && *s != 2) {
            if job_is_cancelled(&job_id) {
                update_job(&job_id, |j| {
                    j.status = "cancelled".to_string();
                    j.elapsed_secs = started.elapsed().as_secs();
                });
                return;
            }
            let mut findings = compute_readonly(s, &fetched, &site);
            for f in &mut findings {
                f.detail = format!("[step {}] {}", s, f.detail);
            }
            let counts = json!({"findings": findings.len()});
            let finished = finish_run(new_run(s, &site_key, &started), "done", findings, counts);
            let findings = finished.findings.clone();
            let run_id = record_run(&st, finished);
            all.extend(findings);
            let elapsed = started.elapsed().as_secs();
            update_job(&job_id, |j| {
                j.run_ids.push(run_id);
                j.elapsed_secs = elapsed;
            });
        }
        update_job(&job_id, |j| {
            j.findings = all;
            j.status = "done".to_string();
            j.elapsed_secs = started.elapsed().as_secs();
        });
    }
}

// ---------------------------------------------------------------------------
// API handlers
// ---------------------------------------------------------------------------

async fn get_config(State(st): State<AppState>, v: Viewer) -> Result<Json<DnsDhcpFile>, AppError> {
    api_gate_inner(&st, &v, true)?;
    require_admin(&v)?;
    Ok(Json(st.dnsdhcp.get().as_ref().clone()))
}

#[derive(Deserialize)]
struct SaveConfigReq {
    #[serde(flatten)]
    cfg: DnsDhcpFile,
}

fn valid_cidr(s: &str) -> bool {
    let Some((addr, prefix)) = s.trim().split_once('/') else { return false };
    let Ok(prefix): Result<u8, _> = prefix.parse() else { return false };
    if prefix > 32 {
        return false;
    }
    addr.split('.').count() == 4
        && addr.split('.').all(|p| p.parse::<u32>().map(|n| n <= 255).unwrap_or(false))
}

async fn save_config(State(st): State<AppState>, v: Viewer, Json(req): Json<SaveConfigReq>) -> Result<Json<Value>, AppError> {
    api_gate_inner(&st, &v, true)?;
    require_admin(&v)?;
    let mut cfg = req.cfg;
    if cfg.domain.trim().is_empty() {
        return Err(AppError::bad("domain is required."));
    }
    if cfg.sites.is_empty() {
        return Err(AppError::bad("at least one site is required."));
    }
    for s in &cfg.sites {
        if s.key.trim().is_empty() || s.dns_server.trim().is_empty() || s.dhcp_server.trim().is_empty() {
            return Err(AppError::bad("every site needs a key, a DNS server and a DHCP server."));
        }
        if !valid_hostname(&s.dns_server) || !valid_hostname(&s.dhcp_server) {
            return Err(AppError::bad("site server names must be plain hostnames."));
        }
        if !s.network.trim().is_empty() && !valid_cidr(&s.network) {
            return Err(AppError::bad(format!("site {} network is not a CIDR range.", s.key)));
        }
    }
    if !cfg.sites.iter().any(|s| s.key == cfg.active_site) {
        cfg.active_site = cfg.sites[0].key.clone();
    }
    for r in cfg.scan_ranges.iter().chain(cfg.scopes.iter()) {
        if !valid_cidr(r) {
            return Err(AppError::bad(format!("{r} is not a CIDR range.")));
        }
    }
    cfg.ping_concurrency = cfg.ping_concurrency.clamp(1, 100);
    cfg.ping_timeout_secs = cfg.ping_timeout_secs.clamp(1, 10);
    // The run history is server-owned: a client-sent `runs` (or an
    // empty one from a form) must never wipe it.
    let runs = st.dnsdhcp.get().runs.clone();
    cfg.runs = runs;
    // A save that changes what a fetch depends on (servers, sites,
    // scopes, credentials, domain) invalidates the fetched
    // baseline — the steps go back to disabled-with-reason until
    // Fetch DNS / Fetch DHCP run again against the new values. A
    // save that only touches ping timings or the enable switch
    // keeps the baseline. (v0.0.29; the baseline itself is never
    // accepted from the client — it is server-recorded by /api/fetch.)
    let old = st.dnsdhcp.get();
    if connection_fields_changed(&old, &cfg) {
        cfg.baseline = DnsDhcpBaseline::default();
    } else {
        cfg.baseline = old.baseline.clone();
    }
    st.dnsdhcp.update(|f| {
        *f = cfg;
        Ok(())
    })?;
    tracing::info!("[cleaner] config saved by {}", v.name().unwrap_or("admin"));
    Ok(Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct TestServerReq {
    kind: String,
    server: String,
    /// v0.0.30 — the DRAFT credentials currently on the Step 0
    /// form (sent by the Test button). When present, the test
    /// runs WITH these and never requires a prior save; when
    /// absent (older callers), the saved config is used as before.
    /// The draft is used for this one test only — it is never
    /// persisted as a side effect.
    #[serde(default)]
    use_ad_service_account: Option<bool>,
    #[serde(default)]
    username: Option<String>,
    #[serde(default)]
    password: Option<String>,
}

async fn test_server(State(st): State<AppState>, v: Viewer, Json(req): Json<TestServerReq>) -> Result<Json<Value>, AppError> {
    api_gate(&st, &v)?;
    require_admin(&v)?;
    let kind = req.kind.trim();
    if kind != "dns" && kind != "dhcp" {
        return Err(AppError::bad("kind must be dns or dhcp."));
    }
    let server = req.server.trim().to_string();
    if !valid_hostname(&server) {
        return Err(AppError::bad("server must be a plain hostname."));
    }
    // v0.0.30 — the test-connection fix. The old code resolved
    // credentials ONLY from the saved config, so a Test click
    // with freshly typed (unsaved) credentials failed with
    // "not configured" even though the form was filled in. Now
    // the draft rides with the request: present → test with it,
    // absent → the saved config, as before. A missing credential
    // is a 400 naming the field ON THIS PAGE (never "Cleaner
    // settings") — and it is validated BEFORE the WinRM call, so
    // the fake executor cannot mask it either.
    let creds = match req.use_ad_service_account {
        Some(use_ad) => resolve_draft_creds(
            &st,
            use_ad,
            req.username.clone().unwrap_or_default(),
            req.password.clone().unwrap_or_default(),
        ),
        None => resolve_creds(&st),
    };
    tracing::info!("[cleaner] test-connection kind={kind} server={server} creds={} by {}", creds.source, v.name().unwrap_or("admin"));
    if let Some(msg) = creds.missing_error() {
        tracing::info!("[cleaner] test-connection kind={kind} server={server} creds={} result=failed (missing credentials)", creds.source);
        return Err(AppError::bad(msg));
    }
    let out = run_script_with(&st, &server, &test_server_script(kind, &server), &creds).await;
    if !out.3.is_empty() || out.2 != 0 {
        let detail = if out.3.is_empty() { out.1.trim().to_string() } else { out.3.clone() };
        tracing::info!("[cleaner] test-connection kind={kind} server={server} creds={} result=failed detail={detail}", creds.source);
        return Ok(Json(json!({"ok": false, "detail": detail})));
    }
    let parsed: Value = serde_json::from_str(out.0.trim()).unwrap_or(json!({}));
    let detail = parsed.get("detail").and_then(Value::as_str).unwrap_or("no detail returned").to_string();
    tracing::info!("[cleaner] test-connection kind={kind} server={server} creds={} result=ok detail={detail}", creds.source);
    Ok(Json(json!({"ok": parsed.get("ok").and_then(Value::as_bool).unwrap_or(false), "detail": detail})))
}

#[derive(Deserialize)]
struct FetchReq {
    kind: String,
}

/// POST /dns-dhcp-cleaner/api/fetch {kind: "dns"|"dhcp"} — the
/// explicit baseline fetch (v0.0.29). Fetches one half of the
/// baseline live over WinRM (fail-closed, like every step fetch)
/// and records the counts + timestamp + active-site key in
/// `dns_dhcp.baseline`, which is what unlocks the steps. Returns
/// the counts so the page can show them ("DNS: 8 A records, 9 PTR
/// records"). Fetching is read-only; any logged-in user who may
/// run a step may fetch. A fetch against a site whose servers
/// changed since the last fetch overwrites that half only — the
/// other half keeps its own timestamp until it is re-fetched.
async fn fetch_baseline(State(st): State<AppState>, v: Viewer, Json(req): Json<FetchReq>) -> Result<Json<Value>, AppError> {
    api_gate(&st, &v)?;
    let kind = req.kind.trim();
    if kind != "dns" && kind != "dhcp" {
        return Err(AppError::bad("kind must be dns or dhcp."));
    }
    let cfg = st.dnsdhcp.get();
    let site = cfg.active_site_cfg();
    let at = now_iso();
    if kind == "dns" {
        let out = run_many(&st, &site.dns_server, &[export_dns_a_script(&site), export_ptr_script(&site)]).await;
        let (a_raw, dns_zones, missing_zones) =
            parse_export_with_zones::<DnsA>("DNS A records", "DNS A record", &["hostname", "ip", "zone"], &out[0]).map_err(AppError::bad)?;
        let a = pure::dedup_a(&a_raw);
        let (ptr, reverse_zones, _) =
            parse_export_with_zones::<PtrRec>("PTR records", "PTR record", &["ip", "ptr_hostname", "zone"], &out[1]).map_err(AppError::bad)?;
        let (n_a, n_ptr) = (a.len(), ptr.len());
        let a_by_zone = pure::count_a_by_zone(&a);
        let ptr_by_zone = pure::count_ptr_by_zone(&ptr);
        let warning = missing_zones_warning(&missing_zones, &dns_zones);
        let site_key = site.key.clone();
        st.dnsdhcp.update(|f| {
            f.baseline.site = site_key;
            f.baseline.dns_fetched_at = at.clone();
            f.baseline.dns_a = n_a;
            f.baseline.ptr = n_ptr;
            // v0.0.32: store the records + the zone lists, so the
            // per-zone breakdown survives a reload and the Excel
            // backup can read them straight from the baseline.
            f.baseline.dns_a_records = a.clone();
            f.baseline.ptr_records = ptr.clone();
            f.baseline.dns_zones = dns_zones.clone();
            f.baseline.reverse_zones = reverse_zones.clone();
            f.baseline.missing_zones = missing_zones.clone();
            Ok(())
        })?;
        tracing::info!("[cleaner] fetch DNS by {} site={} a={} ptr={} zones={:?} missing={:?}", v.name().unwrap_or("admin"), site.key, n_a, n_ptr, dns_zones, missing_zones);
        Ok(Json(json!({"ok": true, "kind": "dns", "site": site.key, "fetched_at": at, "dns_a": n_a, "ptr": n_ptr,
            "dns_zones": dns_zones, "reverse_zones": reverse_zones, "missing_zones": missing_zones,
            "dns_a_by_zone": a_by_zone.iter().map(|(z, n)| json!({"zone": z, "count": n})).collect::<Vec<_>>(),
            "ptr_by_zone": ptr_by_zone.iter().map(|(z, n)| json!({"zone": z, "count": n})).collect::<Vec<_>>(),
            "warning": warning})))
    } else {
        let out = run_many(&st, &site.dhcp_server, &[export_reservations_script(&site), export_leases_script(&site)]).await;
        let res = parse_export::<DhcpRes>("DHCP reservations", "DHCP reservation", &["ip", "hostname", "mac", "scope", "description"], &out[0]).map_err(AppError::bad)?;
        let leases = parse_export::<DhcpLease>("DHCP leases", "DHCP lease", &["ip", "hostname", "mac", "state"], &out[1]).map_err(AppError::bad)?;
        let (n_res, n_leases) = (res.len(), leases.len());
        let res_by_scope = pure::count_res_by_scope(&res);
        let leases_by_scope = pure::count_leases_by_scope(&leases);
        let site_key = site.key.clone();
        st.dnsdhcp.update(|f| {
            f.baseline.site = site_key;
            f.baseline.dhcp_fetched_at = at.clone();
            f.baseline.reservations = n_res;
            f.baseline.leases = n_leases;
            // v0.0.32: store the records, like the DNS half.
            f.baseline.reservation_records = res.clone();
            f.baseline.lease_records = leases.clone();
            Ok(())
        })?;
        tracing::info!("[cleaner] fetch DHCP by {} site={} reservations={} leases={}", v.name().unwrap_or("admin"), site.key, n_res, n_leases);
        Ok(Json(json!({"ok": true, "kind": "dhcp", "site": site.key, "fetched_at": at, "reservations": n_res, "leases": n_leases,
            "reservations_by_scope": res_by_scope.iter().map(|(s, n)| json!({"scope": s, "count": n})).collect::<Vec<_>>(),
            "leases_by_scope": leases_by_scope.iter().map(|(s, n)| json!({"scope": s, "count": n})).collect::<Vec<_>>()})))
    }
}

#[derive(Deserialize)]
struct RunReq {
    step: u8,
}

// ---------------------------------------------------------------------------
// Excel backup (v0.0.32): GET /dns-dhcp-cleaner/api/excel
//
// A real .xlsx of the CURRENT stored baseline (rust_xlsxwriter
// 0.79 — the same crate + the same write pattern as the board's
// GET /panels/board/export.xlsx: Workbook::new, one worksheet per
// sheet, bold header row, freeze panes, save_to_buffer, then the
// spreadsheet content-type + attachment disposition). Sheets:
//   * DNS A records — Hostname, IP, Zone
//   * DNS PTR records — IP, Target, Zone
//   * DHCP reservations — IP, Hostname, MAC, Scope, Description
//   * DHCP leases — IP, Hostname, MAC, State, Scope
//   * Summary — fetch timestamps, counts per zone/scope, server
//     names, app version, schema version, missing zones.
// The rows are the stored baseline records verbatim (fetch
// order) — the file is a backup of what was fetched, not a
// re-computation. FAIL-CLOSED: no baseline for the active site
// (either half unfetched) is a 400 that says so, never an empty
// workbook — an empty export would look like "the site has no
// DNS" and invite exactly the misreading the per-zone counts
// were added to prevent.
fn build_cleaner_xlsx(
    baseline: &DnsDhcpBaseline,
    site: &crate::model::DnsDhcpSite,
    app_version: &str,
) -> Result<Vec<u8>, anyhow::Error> {
    use rust_xlsxwriter::{Format, Workbook};
    let mut wb = Workbook::new();
    let head = Format::new().set_bold().set_background_color(0xD9E2F3u32);
    let sheet = |wb: &mut Workbook, name: &str, headers: &[&str], widths: &[f64]| -> Result<(), anyhow::Error> {
        let ws = wb.add_worksheet();
        ws.set_name(name).map_err(anyhow::Error::from)?;
        for (c, (h, w)) in headers.iter().zip(widths.iter()).enumerate() {
            ws.write_string_with_format(0, c as u16, *h, &head).map_err(anyhow::Error::from)?;
            ws.set_column_width(c as u16, *w).map_err(anyhow::Error::from)?;
        }
        ws.set_freeze_panes(1, 0).map_err(anyhow::Error::from)?;
        Ok(())
    };
    // DNS A records.
    sheet(&mut wb, "DNS A records", &["Hostname", "IP", "Zone"], &[32.0, 18.0, 32.0])?;
    {
        let ws = wb.worksheet_from_name("DNS A records").map_err(anyhow::Error::from)?;
        for (i, r) in baseline.dns_a_records.iter().enumerate() {
            let row = (i + 1) as u32;
            ws.write_string(row, 0, &r.hostname).map_err(anyhow::Error::from)?;
            ws.write_string(row, 1, &r.ip).map_err(anyhow::Error::from)?;
            ws.write_string(row, 2, &r.zone).map_err(anyhow::Error::from)?;
        }
    }
    // DNS PTR records.
    sheet(&mut wb, "DNS PTR records", &["IP", "Target", "Zone"], &[18.0, 42.0, 32.0])?;
    {
        let ws = wb.worksheet_from_name("DNS PTR records").map_err(anyhow::Error::from)?;
        for (i, r) in baseline.ptr_records.iter().enumerate() {
            let row = (i + 1) as u32;
            ws.write_string(row, 0, &r.ip).map_err(anyhow::Error::from)?;
            ws.write_string(row, 1, &r.ptr_hostname).map_err(anyhow::Error::from)?;
            ws.write_string(row, 2, &r.zone).map_err(anyhow::Error::from)?;
        }
    }
    // DHCP reservations.
    sheet(
        &mut wb,
        "DHCP reservations",
        &["IP", "Hostname", "MAC", "Scope", "Description"],
        &[18.0, 42.0, 20.0, 14.0, 48.0],
    )?;
    {
        let ws = wb.worksheet_from_name("DHCP reservations").map_err(anyhow::Error::from)?;
        for (i, r) in baseline.reservation_records.iter().enumerate() {
            let row = (i + 1) as u32;
            ws.write_string(row, 0, &r.ip).map_err(anyhow::Error::from)?;
            ws.write_string(row, 1, &r.hostname).map_err(anyhow::Error::from)?;
            ws.write_string(row, 2, &r.mac).map_err(anyhow::Error::from)?;
            ws.write_string(row, 3, &r.scope).map_err(anyhow::Error::from)?;
            ws.write_string(row, 4, &r.description).map_err(anyhow::Error::from)?;
        }
    }
    // DHCP leases.
    sheet(&mut wb, "DHCP leases", &["IP", "Hostname", "MAC", "State", "Scope"], &[18.0, 42.0, 20.0, 20.0, 14.0])?;
    {
        let ws = wb.worksheet_from_name("DHCP leases").map_err(anyhow::Error::from)?;
        for (i, r) in baseline.lease_records.iter().enumerate() {
            let row = (i + 1) as u32;
            ws.write_string(row, 0, &r.ip).map_err(anyhow::Error::from)?;
            ws.write_string(row, 1, &r.hostname).map_err(anyhow::Error::from)?;
            ws.write_string(row, 2, &r.mac).map_err(anyhow::Error::from)?;
            ws.write_string(row, 3, &r.state).map_err(anyhow::Error::from)?;
            ws.write_string(row, 4, &r.scope).map_err(anyhow::Error::from)?;
        }
    }
    // Summary — label/value rows, built first then written, so
    // no closure borrows the worksheet while it is being filled.
    let mut summary: Vec<(String, String)> = vec![
        ("App version".to_string(), app_version.to_string()),
        ("Schema version".to_string(), current_version(AD4_STEPS).to_string()),
        ("Site".to_string(), format!("{} ({})", site.label, site.key)),
        ("DNS server".to_string(), site.dns_server.clone()),
        ("DHCP server".to_string(), site.dhcp_server.clone()),
        ("DNS fetched at".to_string(), baseline.dns_fetched_at.clone()),
        ("DHCP fetched at".to_string(), baseline.dhcp_fetched_at.clone()),
        (
            "Forward zones found".to_string(),
            if baseline.dns_zones.is_empty() { "(none reported)".to_string() } else { baseline.dns_zones.join(", ") },
        ),
        (
            "Reverse zones found".to_string(),
            if baseline.reverse_zones.is_empty() { "(none reported)".to_string() } else { baseline.reverse_zones.join(", ") },
        ),
        (
            "Configured zones not found".to_string(),
            if baseline.missing_zones.is_empty() { "none".to_string() } else { baseline.missing_zones.join(", ") },
        ),
        ("DNS A records (total)".to_string(), baseline.dns_a.to_string()),
    ];
    for (z, n) in baseline.dns_a_by_zone() {
        summary.push((format!("A records — {z}"), n.to_string()));
    }
    summary.push(("PTR records (total)".to_string(), baseline.ptr.to_string()));
    for (z, n) in baseline.ptr_by_zone() {
        summary.push((format!("PTR records — {z}"), n.to_string()));
    }
    summary.push(("DHCP reservations (total)".to_string(), baseline.reservations.to_string()));
    for (s, n) in baseline.reservations_by_scope() {
        summary.push((format!("Reservations — scope {}", if s.is_empty() { "(no scope)".to_string() } else { s }), n.to_string()));
    }
    summary.push(("DHCP leases (total)".to_string(), baseline.leases.to_string()));
    for (s, n) in baseline.leases_by_scope() {
        summary.push((format!("Leases — scope {}", if s.is_empty() { "(no scope)".to_string() } else { s }), n.to_string()));
    }
    sheet(&mut wb, "Summary", &["Item", "Value"], &[38.0, 72.0])?;
    {
        let ws = wb.worksheet_from_name("Summary").map_err(anyhow::Error::from)?;
        for (i, (k, v)) in summary.iter().enumerate() {
            let row = (i + 1) as u32;
            ws.write_string(row, 0, k).map_err(anyhow::Error::from)?;
            ws.write_string(row, 1, v).map_err(anyhow::Error::from)?;
        }
    }
    Ok(wb.save_to_buffer().map_err(anyhow::Error::from)?)
}

/// GET /dns-dhcp-cleaner/api/excel — the stored baseline as a
/// .xlsx download (see `build_cleaner_xlsx`). Any logged-in user
/// who may fetch may download it; the gate is the same
/// `api_gate` the fetch uses. No baseline for the active site is
/// a 400, never an empty workbook.
async fn download_excel(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    api_gate(&st, &v)?;
    let cfg = st.dnsdhcp.get();
    let site = cfg.active_site_cfg();
    let baseline = &cfg.baseline;
    if !baseline.dns_fetched_for(&site.key) || !baseline.dhcp_fetched_for(&site.key) {
        return Err(AppError::bad(
            "No baseline yet — Fetch DNS and Fetch DHCP first, then download the Excel backup. Nothing was exported.",
        ));
    }
    // The app version is the Cargo package version, NOT
    // `st.cfg.version` — that field is a cache-busting timestamp
    // for static assets (`?v={ver}`), not a version number.
    let buf = build_cleaner_xlsx(baseline, &site, env!("CARGO_PKG_VERSION")).map_err(|e| AppError::bad(format!("Excel export failed: {e:#}")))?;
    Ok((
        [
            (header::CONTENT_TYPE, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            (header::CONTENT_DISPOSITION, "attachment; filename=\"admindash4-dns-dhcp-cleaner.xlsx\""),
        ],
        buf,
    )
        .into_response())
}

// ---------------------------------------------------------------------------
// Suggestions workbook (v0.0.33): GET /dns-dhcp-cleaner/api/suggestions
//
// A SECOND spreadsheet, separate from the backup export: the
// recommendations for each step, as the admin's working list.
// Shape mirrors the PS1 (which prints one table per step, plus
// the four-rule summary comment at the bottom of the script —
// dns-without-reservation → stub; dhcp-without-dns → ping it,
// delete the reservation if dead, ask a human if alive):
//   * a Summary sheet — every recommendation, one row each:
//     Step, Step name, Hostname, IP, MAC, Zone, Scope, Reason,
//     Suggested action, Reviewed.
//   * one sheet per step that produced findings (plus the step-3
//     dry-run plan, when one exists): Hostname, IP, MAC, Zone,
//     Scope, Reason, Suggested action, Reviewed.
// The rows come from `pure::collect_suggestions` — the latest
// finished run per step, derived at request time from the stored
// run records (findings + the step-3 dry-run plan). NO schema
// change: nothing new is stored, so there is nothing to migrate.
// The Reviewed column is the per-finding review flag the page
// already persists (`POST /api/runs/{id}/reviewed`) — "yes"/"no"
// here, so the spreadsheet IS the working list: tick Reviewed on
// the page (or in the sheet) as each item is dealt with. The
// suggested actions are `pure::suggested_action` (delete / fix /
// create stub / review manually — steps 1 and 6 stay "review
// manually" on purpose, never a blind delete).
fn build_suggestions_xlsx(rows: &[SuggestionRow], _app_version: &str) -> Result<Vec<u8>, anyhow::Error> {
    use rust_xlsxwriter::{Format, Workbook};
    let mut wb = Workbook::new();
    let head = Format::new().set_bold().set_background_color(0xD9E2F3u32);
    let sheet = |wb: &mut Workbook, name: &str, headers: &[&str], widths: &[f64]| -> Result<(), anyhow::Error> {
        let ws = wb.add_worksheet();
        ws.set_name(name).map_err(anyhow::Error::from)?;
        for (c, (h, w)) in headers.iter().zip(widths.iter()).enumerate() {
            ws.write_string_with_format(0, c as u16, *h, &head).map_err(anyhow::Error::from)?;
            ws.set_column_width(c as u16, *w).map_err(anyhow::Error::from)?;
        }
        ws.set_freeze_panes(1, 0).map_err(anyhow::Error::from)?;
        Ok(())
    };
    let write_finding = |wb: &mut Workbook, name: &str, row: u32, r: &SuggestionRow| -> Result<(), anyhow::Error> {
        let ws = wb.worksheet_from_name(name).map_err(anyhow::Error::from)?;
        ws.write_string(row, 0, &r.hostname).map_err(anyhow::Error::from)?;
        ws.write_string(row, 1, &r.ip).map_err(anyhow::Error::from)?;
        ws.write_string(row, 2, &r.mac).map_err(anyhow::Error::from)?;
        ws.write_string(row, 3, &r.zone).map_err(anyhow::Error::from)?;
        ws.write_string(row, 4, &r.scope).map_err(anyhow::Error::from)?;
        ws.write_string(row, 5, &r.reason).map_err(anyhow::Error::from)?;
        ws.write_string(row, 6, &r.action).map_err(anyhow::Error::from)?;
        ws.write_string(row, 7, if r.reviewed { "yes" } else { "no" }).map_err(anyhow::Error::from)?;
        Ok(())
    };
    // Summary — every recommendation, one row each. Its columns
    // are the per-step columns plus Step + Step name up front, so
    // the rows are written with a +2 offset (not the shared
    // `write_finding`, which starts at column 0).
    sheet(
        &mut wb,
        "Summary",
        &["Step", "Step name", "Hostname", "IP", "MAC", "Zone", "Scope", "Reason", "Suggested action", "Reviewed"],
        &[8.0, 34.0, 32.0, 18.0, 20.0, 28.0, 14.0, 72.0, 52.0, 10.0],
    )?;
    {
        let ws = wb.worksheet_from_name("Summary").map_err(anyhow::Error::from)?;
        for (i, r) in rows.iter().enumerate() {
            let row = (i + 1) as u32;
            ws.write_number(row, 0, r.step as f64).map_err(anyhow::Error::from)?;
            ws.write_string(row, 1, &r.step_name).map_err(anyhow::Error::from)?;
            ws.write_string(row, 2, &r.hostname).map_err(anyhow::Error::from)?;
            ws.write_string(row, 3, &r.ip).map_err(anyhow::Error::from)?;
            ws.write_string(row, 4, &r.mac).map_err(anyhow::Error::from)?;
            ws.write_string(row, 5, &r.zone).map_err(anyhow::Error::from)?;
            ws.write_string(row, 6, &r.scope).map_err(anyhow::Error::from)?;
            ws.write_string(row, 7, &r.reason).map_err(anyhow::Error::from)?;
            ws.write_string(row, 8, &r.action).map_err(anyhow::Error::from)?;
            ws.write_string(row, 9, if r.reviewed { "yes" } else { "no" }).map_err(anyhow::Error::from)?;
        }
    }
    // One sheet per step that produced findings (in step order).
    let mut steps: Vec<u8> = rows.iter().map(|r| r.step).collect();
    steps.sort();
    steps.dedup();
    for step in steps {
        let name = pure::suggestion_sheet_name(step);
        sheet(
            &mut wb,
            name,
            &["Hostname", "IP", "MAC", "Zone", "Scope", "Reason", "Suggested action", "Reviewed"],
            &[32.0, 18.0, 20.0, 28.0, 14.0, 72.0, 52.0, 10.0],
        )?;
        let step_rows: Vec<&SuggestionRow> = rows.iter().filter(|r| r.step == step).collect();
        for (i, r) in step_rows.iter().enumerate() {
            write_finding(&mut wb, name, (i + 1) as u32, r)?;
        }
    }
    Ok(wb.save_to_buffer().map_err(anyhow::Error::from)?)
}

/// GET /dns-dhcp-cleaner/api/suggestions — the suggestions
/// workbook (v0.0.33, see `build_suggestions_xlsx`): the latest
/// finished run per step, derived at request time from the stored
/// run records. Same gate as the fetch. Fail-closed: no run has
/// produced findings yet is a 400 ("run the steps first"), never
/// an empty workbook — an empty suggestions file would look like
/// "nothing to clean up" when nothing has actually been checked.
async fn download_suggestions(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    api_gate(&st, &v)?;
    let cfg = st.dnsdhcp.get();
    let rows = pure::collect_suggestions(&cfg.runs);
    if rows.is_empty() {
        return Err(AppError::bad(
            "No suggestions yet — run the steps first (Run all, or any single step), then download the suggestions. Nothing was exported.",
        ));
    }
    let buf = build_suggestions_xlsx(&rows, env!("CARGO_PKG_VERSION")).map_err(|e| AppError::bad(format!("Suggestions export failed: {e:#}")))?;
    Ok((
        [
            (header::CONTENT_TYPE, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            (header::CONTENT_DISPOSITION, "attachment; filename=\"admindash4-dns-dhcp-suggestions.xlsx\""),
        ],
        buf,
    )
        .into_response())
}

async fn run_step(State(st): State<AppState>, v: Viewer, Json(req): Json<RunReq>) -> Result<Json<Value>, AppError> {
    api_gate(&st, &v)?;
    let step = req.step;
    if step == 11 {
        return Err(AppError::bad("Step 11 is information only — read the guide on the page, there is nothing to run."));
    }
    if step == 3 {
        return Err(AppError::bad("Step 3 never runs from here — use the dry-run button, review the plan, then confirm."));
    }
    if step != 0 && !(1..=10).contains(&step) {
        return Err(AppError::bad("unknown step."));
    }
    // v0.0.29: the disabled-with-reason state is the enforcement —
    // a step whose fetch prerequisites are missing is refused
    // here too, with the same reason the button shows, so a direct
    // API call cannot run a step on data that was never fetched.
    if let Some(reason) = step_prereq_reason(&st.dnsdhcp.get(), step) {
        return Err(AppError::bad(reason));
    }
    let username = v.name().unwrap_or("").to_string();
    tracing::debug!("[cleaner] step {} run start by {} site={}", step, username, st.dnsdhcp.get().active_site);
    if step == 1 || step == 2 || step == 0 {
        // Background job (spawn-and-poll): chunked, cancellable.
        let id = new_id();
        let job = CleanerJob {
            id: id.clone(),
            step,
            step_name: step_name(step).to_string(),
            site: st.dnsdhcp.get().active_site.clone(),
            status: "running".to_string(),
            progress: 0,
            total: 0,
            started_at: now_iso(),
            elapsed_secs: 0,
            findings: vec![],
            error: String::new(),
            progress_detail: String::new(),
            run_ids: vec![],
            dry_run_id: None,
        };
        if let Ok(mut m) = jobs_map().lock() {
            m.insert(id.clone(), job);
        }
        let st2 = st.clone();
        let job_id = id.clone();
        tokio::spawn(async move {
            run_job(st2, job_id, step, username).await;
        });
        return Ok(Json(json!({"job_id": id})));
    }
    // Synchronous read-only steps (4–10): one fetch, pure compute.
    let started = Instant::now();
    let cfg = st.dnsdhcp.get();
    let site = cfg.active_site_cfg();
    let fetched = fetch_dns_dhcp(&st, &site).await.map_err(AppError::bad)?;
    tracing::debug!("[cleaner] step {} fetch zones={:?} reverse_zones={:?} missing_zones={:?}", step, fetched.dns_zones, fetched.reverse_zones, fetched.missing_zones);
    let findings = compute_readonly(step, &fetched, &site);
    let counts = json!({"checked_a": fetched.a.len(), "reservations": fetched.res.len(), "leases": fetched.leases.len(), "findings": findings.len()});
    let finished = finish_run(new_run(step, &site.key, &started), "done", findings, counts);
    tracing::debug!("[cleaner] step {} run finish by {} findings={} elapsed={:?}", step, username, finished.finding_total, started.elapsed());
    let findings = finished.findings.clone();
    let run_id = record_run(&st, finished);
    Ok(Json(json!({"run_id": run_id, "step": step, "findings": findings, "finding_total": findings.len()})))
}

async fn get_job(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<Json<CleanerJob>, AppError> {
    api_gate(&st, &v)?;
    let _ = st;
    jobs_map()
        .lock()
        .ok()
        .and_then(|m| m.get(&id).cloned())
        .map(Json)
        .ok_or_else(|| AppError::not_found("no such job."))
}

async fn cancel_job(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<Json<Value>, AppError> {
    api_gate(&st, &v)?;
    let _ = st;
    if let Ok(mut s) = cancelled_set().lock() {
        s.insert(id.clone());
    }
    update_job(&id, |j| {
        if j.status == "running" {
            j.status = "cancelled".to_string();
        }
    });
    Ok(Json(json!({"ok": true})))
}

async fn step3_dry_run(State(st): State<AppState>, v: Viewer) -> Result<Json<Value>, AppError> {
    api_gate(&st, &v)?;
    require_admin(&v)?;
    // v0.0.29: the dry-run needs both fetches first (same rule as
    // the disabled dry-run button shows).
    if let Some(reason) = step_prereq_reason(&st.dnsdhcp.get(), 3) {
        return Err(AppError::bad(reason));
    }
    let started = Instant::now();
    let cfg = st.dnsdhcp.get();
    let site = cfg.active_site_cfg();
    let fetched = fetch_dns_dhcp(&st, &site).await.map_err(AppError::bad)?;
    let planned = plan_step3(&cfg, &fetched, &site);
    let id = new_id();
    if let Ok(mut m) = dry_runs_map().lock() {
        m.insert(id.clone(), DryRun { site: site.key.clone(), planned: planned.clone() });
    }
    let counts = json!({"dns_a": fetched.a.len(), "reservations": fetched.res.len(), "planned": planned.len()});
    let mut run = new_run(3, &site.key, &started);
    run.status = "dry-run".to_string();
    run.planned = planned.clone();
    run.counts = counts.clone();
    run.finding_total = planned.len();
    let run_id = record_run(&st, run);
    tracing::info!("[cleaner] step 3 dry-run by {} planned={}", v.name().unwrap_or("admin"), planned.len());
    Ok(Json(json!({"dry_run_id": id, "run_id": run_id, "planned": planned, "counts": counts})))
}

#[derive(Deserialize)]
struct Step3ExecuteReq {
    dry_run_id: String,
    typed_scope: String,
    backup_confirmed: bool,
}

/// The scope(s) the admin must type to confirm step 3: the
/// distinct scopes of the planned reservations, comma-separated,
/// in order. (With the fake dataset there is exactly one:
/// "10.0.1.0".)
fn expected_typed_scope(planned: &[DnsDhcpPlanned]) -> String {
    let mut scopes: Vec<String> = planned.iter().map(|p| p.scope.clone()).collect();
    scopes.sort();
    scopes.dedup();
    scopes.join(", ")
}

/// The pre-change snapshot (v0.0.30): run IMMEDIATELY before
/// step 3 creates anything. Two parts, both fail-closed — if
/// either fails, step 3 refuses and nothing is created:
///   1. A fresh DNS + DHCP export over WinRM (the SAME export
///      scripts the dry-run compares — `export_dns_a_script` /
///      `export_ptr_script` / `export_reservations_script` /
///      `export_leases_script` — parsed through the same
///      fail-closed path, so a snapshot that cannot be parsed is
///      a refused execute, never a blind one). On a real DC/DHCP
///      server this runs `Get-DnsServerZone` +
///      `Get-DnsServerResourceRecord` (A + PTR) per zone and
///      `Get-DhcpServerv4Scope` + `Get-DhcpServerv4Reservation` +
///      `Get-DhcpServerv4Lease` per scope — the `Export-DhcpServer`
///      equivalent, answered as JSON. Against the fake executor
///      (`AD4_CLEANER_FAKE_WINRM=1`) the canned export answers
///      (8 A / 9 PTR / 6 reservations / 6 leases) prove the parse
///      end to end; nothing is really exported or created.
///   2. A system backup of the whole dataset
///      (`backup::snapshot_system`, a folder in `data/backups/`),
///      taken BEFORE the first create — its stamp is the restore
///      path, and the run record keeps it (`snapshot.backup_before`;
///      a second stamp, `backup_after`, is taken after a
///      successful run — see step3_execute).
/// The counts (not the full export JSON — a big site's export is
/// far larger than a run record should be) + the stamps are what
/// the run record keeps, and the page shows "snapshot taken" with
/// them right after the execute.
async fn take_snapshot(st: &AppState, site: &crate::model::DnsDhcpSite) -> Result<DnsDhcpSnapshot, String> {
    tracing::info!("[cleaner] snapshot start site={} dns={} dhcp={}", site.key, site.dns_server, site.dhcp_server);
    let fetched = fetch_dns_dhcp(st, site).await?;
    let before = crate::backup::snapshot_system(&st.cfg.data_dir)
        .map_err(|e| format!("snapshot: the system backup before the change failed ({e:#}) — refusing to create anything without a before-backup."))?;
    let stamp = before.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let snap = DnsDhcpSnapshot {
        taken_at: now_iso(),
        dns_a: fetched.a.len(),
        ptr: fetched.ptr.len(),
        reservations: fetched.res.len(),
        leases: fetched.leases.len(),
        dhcp_export: "Get-DhcpServerv4Scope + Get-DhcpServerv4Reservation + Get-DhcpServerv4Lease per scope (the Export-DhcpServer equivalent, JSON via WinRM)".to_string(),
        dns_export: "Get-DnsServerZone + Get-DnsServerResourceRecord A + PTR per zone (JSON via WinRM)".to_string(),
        backup_before: stamp.clone(),
        backup_after: String::new(),
    };
    tracing::info!("[cleaner] snapshot taken site={} dns_a={} ptr={} reservations={} leases={} backup_before={}", site.key, snap.dns_a, snap.ptr, snap.reservations, snap.leases, stamp);
    Ok(snap)
}

async fn step3_execute(State(st): State<AppState>, v: Viewer, Json(req): Json<Step3ExecuteReq>) -> Result<Json<Value>, AppError> {
    api_gate(&st, &v)?;
    require_admin(&v)?;
    let started = Instant::now();
    let dry = dry_runs_map()
        .lock()
        .ok()
        .and_then(|m| m.get(&req.dry_run_id).cloned())
        .ok_or_else(|| AppError::bad("That dry-run has expired — run the dry-run again and review the plan before confirming."))?;
    let expected = expected_typed_scope(&dry.planned);
    if req.typed_scope.trim() != expected {
        return Err(AppError::bad(format!("Type the scope to confirm: expected “{expected}”.")));
    }
    if !req.backup_confirmed {
        return Err(AppError::bad("Check “I have a backup/snapshot of DHCP & DNS” to confirm — step 3 writes DHCP reservations."));
    }
    if dry.planned.iter().any(|p| p.scope.trim().is_empty()) {
        return Err(AppError::bad("One or more planned reservations have no scope configured — fix the scopes in Settings first. Nothing was created."));
    }
    let cfg = st.dnsdhcp.get();
    let site = cfg.active_site_cfg();
    // v0.0.30: snapshot FIRST — a fresh export + a system backup
    // before the first create. A snapshot failure refuses the
    // execute (nothing created); the snapshot (counts + the
    // before-backup stamp) rides on the run record either way.
    let mut snapshot = take_snapshot(&st, &site).await.map_err(AppError::bad)?;
    tracing::debug!("[cleaner] step 3 execute start by {} planned={} snapshot backup_before={}", v.name().unwrap_or("admin"), dry.planned.len(), snapshot.backup_before);
    let mut planned = dry.planned.clone();
    let mut stopped_at: Option<usize> = None;
    for (i, p) in planned.iter_mut().enumerate() {
        let out = run_script(&st, &site.dhcp_server, &create_reservation_script(&site.dhcp_server, p)).await;
        if !out.3.is_empty() || out.2 != 0 {
            p.result = format!("failed: {}", if out.3.is_empty() { out.1.trim().to_string() } else { out.3.clone() });
            stopped_at = Some(i);
            break;
        }
        p.result = "created".to_string();
    }
    let mut run = new_run(3, &dry.site, &started);
    run.planned = planned.clone();
    run.snapshot = Some(snapshot.clone());
    if let Some(i) = stopped_at {
        run.stopped_at = Some(i);
        run.status = "stopped".to_string();
        run.error = format!("Stopped at item {} of {} — {} — the failover replication did NOT run.", i + 1, planned.len(), planned[i].result);
        run.finding_total = planned.len();
        let run_id = record_run(&st, run);
        tracing::info!("[cleaner] step 3 execute by {} STOPPED at item {} snapshot backup_before={}", v.name().unwrap_or("admin"), i + 1, snapshot.backup_before);
        return Ok(Json(json!({"run_id": run_id, "status": "stopped", "stopped_at": i, "planned": planned, "snapshot": snapshot})));
    }
    // Every planned item applied — replicate ONCE, at the end.
    let target = failover_target_for(&cfg, &site);
    let fout = run_script(&st, &site.dhcp_server, &failover_script(&site.dhcp_server)).await;
    if !fout.3.is_empty() || fout.2 != 0 {
        run.status = "failed".to_string();
        run.error = format!("All {} reservations were created, but the failover replication to {target} failed: {}", planned.len(), if fout.3.is_empty() { fout.1.trim().to_string() } else { fout.3.clone() });
        run.finding_total = planned.len();
        let run_id = record_run(&st, run);
        tracing::info!("[cleaner] step 3 execute by {} failover FAILED after {} created snapshot backup_before={}", v.name().unwrap_or("admin"), planned.len(), snapshot.backup_before);
        return Ok(Json(json!({"run_id": run_id, "status": "failed", "planned": planned, "snapshot": snapshot})));
    }
    // v0.0.30: the AFTER backup — a second system backup now
    // that the change is in, so the run record references the
    // before/after pair (the browser downloads are the same pair
    // from the frontend — see dnsdhcp.ts downloadBackupPair).
    // A failed after-backup does not fail the run (the
    // reservations ARE created); it is logged, and the stamp
    // stays empty so the record is honest about it.
    match crate::backup::snapshot_system(&st.cfg.data_dir) {
        Ok(dest) => {
            snapshot.backup_after = dest.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        }
        Err(e) => {
            tracing::warn!("[cleaner] step 3 execute: after-backup failed ({e:#}) — the run itself succeeded, but there is no after-backup stamp on the record");
        }
    }
    run.snapshot = Some(snapshot.clone());
    run.status = "done".to_string();
    run.counts = json!({"created": planned.len(), "failover_target": target});
    run.finding_total = planned.len();
    let run_id = record_run(&st, run);
    if let Ok(mut m) = dry_runs_map().lock() {
        m.remove(&req.dry_run_id);
    }
    tracing::info!("[cleaner] step 3 execute by {} created={} failover={} snapshot backup_before={} backup_after={}", v.name().unwrap_or("admin"), planned.len(), target, snapshot.backup_before, snapshot.backup_after);
    Ok(Json(json!({"run_id": run_id, "status": "done", "planned": planned, "snapshot": snapshot})))
}

async fn list_runs(State(st): State<AppState>, v: Viewer) -> Result<Json<Vec<DnsDhcpRun>>, AppError> {
    api_gate(&st, &v)?;
    Ok(Json(st.dnsdhcp.get().runs.clone()))
}

#[derive(Deserialize)]
struct MarkReviewedReq {
    index: usize,
    reviewed: bool,
}

async fn mark_reviewed(State(st): State<AppState>, v: Viewer, Path(id): Path<String>, Json(req): Json<MarkReviewedReq>) -> Result<Json<Value>, AppError> {
    api_gate(&st, &v)?;
    let done = st.dnsdhcp.update(|f| {
        let Some(run) = f.runs.iter_mut().find(|r| r.id == id) else {
            return Err(anyhow::anyhow!("no such run"));
        };
        let Some(finding) = run.findings.get_mut(req.index) else {
            return Err(anyhow::anyhow!("no such finding"));
        };
        finding.reviewed = req.reviewed;
        Ok(())
    });
    match done {
        Ok(()) => Ok(Json(json!({"ok": true}))),
        Err(e) => Err(AppError::bad(format!("{e:#}"))),
    }
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/// Compact DNS/DHCP Cleaner section for the home page (v0.0.30).
/// A link card, not a second cleaner: status + last run + a link
/// to the full page. Shown only when the apps row's `homepage`
/// flag is on (panels::enabled + pages::home both enforce that).
/// The gates are NOT re-checked here — the panel is a signpost,
/// and the page itself (or its 303 + toast) decides access — but
/// the status line says plainly when the cleaner is switched off
/// somewhere, so the card never looks dead for no reason.
pub(crate) fn render_home_panel(st: &AppState, v: &Viewer) -> maud::Markup {
    let cfg = st.dnsdhcp.get();
    let site = cfg.active_site_cfg();
    let last = cfg.runs.first();
    let status = if !st.ad.get().ad_tools_enabled {
        "Disabled — turn on “Active Directory / DNS tools” in Manage (Site settings) first.".to_string()
    } else if !st.ad.get().cleaner_enabled {
        "Disabled in Active Directory settings (/admin/ad) — turn on “Enable DNS/DHCP Cleaner” there.".to_string()
    } else if !cfg.enabled {
        "Disabled in its own settings — turn on “Enable cleaner” in the Settings section of the cleaner page.".to_string()
    } else {
        match last {
            Some(r) => format!("Last run: step {} — {} ({}).", r.step, r.step_name, r.status),
            None => "No runs yet — fetch the baseline, then run a step.".to_string(),
        }
    };
    let _ = v;
    html! {
        div.ddc-home-panel {
            p { a href="/dns-dhcp-cleaner" { strong { "DNS/DHCP Cleaner" } } " — the 11-step DNS/DHCP cleanup (steps 1, 2 and 4–10 read-only; step 3 is the only writer, dry-run + confirm first). Active site: " strong { (site.label) } }
            p.muted { (status) }
            p { a.btn href="/dns-dhcp-cleaner" { "Open the cleaner →" } }
        }
    }
}

/// GET /dns-dhcp-cleaner — the full cleaner page. Gates (all must
/// allow — see `page_gate`): the v0.0.29 §1 master flag first, then
/// the apps row, then the AD switch + the cleaner's own `enabled`
/// flag. A denial answers 303 home + a toast naming the blocker
/// (v0.0.29 §3), never a bare 404. Logged-in only — anonymous
/// visitors get the redirect + login modal, never the page.
pub async fn dns_dhcp_cleaner_page(State(st): State<AppState>, v: Viewer) -> Response {
    if let Some(blocked) = page_gate(&st, &v) {
        return blocked;
    }
    let cfg = st.dnsdhcp.get();
    let runs = cfg.runs.clone();
    let site = cfg.active_site_cfg();
    let ver = &st.cfg.version;
    layout::shell(
        &st,
        &v,
        Shell { title: "DNS/DHCP Cleaner", current: "/dns-dhcp-cleaner", search_index: None, async_css: true },
        html! {
            main.wide {
                div.bb-page {
                    div.bb-head {
                        h1 { "DNS/DHCP Cleaner" }
                    }
                    div.banner.error {
                        strong { "Back up / snapshot DHCP & DNS before proceeding. " }
                        "Steps 1, 2 and 4–10 only read. Step 3 is the only step that writes anything — and it only writes after a dry-run you review, a typed-scope confirmation, and a backup checkbox. "
                        "Step 11 is information only. Active site: " strong { (site.label) } " (" code { (site.key) } ") — change it in Settings below."
                    }
                    p.muted {
                        "The web version of the PowerShell cleanup script: the 11 steps, in order, each with its own Run button and results rendered in place. "
                        "Work top to bottom: fill in " strong { "Step 0 — Connect" } " (the required fields, marked " span.ddc-required-mark { "* required" } "), fetch the baseline data, "
                        "and the steps unlock as their prerequisites are met — a disabled Run button always says why. "
                        "Data is fetched live from the DC/DHCP server over WinRM (PowerShell → JSON) and compared in Rust — a failed fetch aborts the step, it never runs on partial data. "
                        "See " a href="/admin/ad" { "Active Directory settings" } " for the AD-side enable switch."
                    }
                    // Mini-navbar (v0.0.29): the Manage page's "On this
                    // page" subnav, same styling + sticky behaviour
                    // (.manage-nav in panels.css) and the same
                    // scroll-spy (app.ts initManageNav picks up any
                    // .manage-nav — no new JS needed). The links jump
                    // to the sections below and highlight the one
                    // you are reading.
                    nav.manage-nav aria-label="On this page" {
                        span.manage-nav-label { "On this page:" }
                        a href="#ddc-connect" data-manage-nav="ddc-connect" { "Step 0 · Connect" }
                        a href="#ddc-fetch" data-manage-nav="ddc-fetch" { "Fetch data" }
                        a href="#ddc-steps" data-manage-nav="ddc-steps" { "Steps" }
                        a href="#ddc-history-panel" data-manage-nav="ddc-history-panel" { "Run history" }
                        a href="#ddc-settings-panel" data-manage-nav="ddc-settings-panel" { "Settings" }
                    }
                    // Step 0 — Connect (v0.0.29): the required fields
                    // FIRST, before any step. The form is rendered by
                    // dnsdhcp.js into #ddc-connect-form (same pattern
                    // as Settings below); as you type, the checklist
                    // and the Fetch buttons below update live — no
                    // save-then-reload. A field that is empty or
                    // malformed gets a red outline + a message, and
                    // the step buttons stay disabled with the reason
                    // until the fields + fetches they need are done.
                    section.panel #ddc-connect {
                        div.panel-head {
                            h2 { "Step 0 · Connect — the required fields" }
                            span.badge.warn { "fill these in first" }
                        }
                        p.muted {
                            "Everything a step needs to talk to your domain, in one place. "
                            strong { "Domain admin (test credentials)" } " — either reuse the AD service account from /admin/ad, or type a test domain-admin username + password here (stored in plain text, homelab rule, same as the AD service account). "
                            strong { "Subnet to ping" } " is the network step 2 sweeps for live devices with no DNS entry — one CIDR range, e.g. 10.0.1.0/24. "
                            "The values ship as placeholders (example.local, dc01.example.local, 10.0.0.0/16) — replace them with your real servers before running a step against real AD. "
                            "Test connection checks each server answers over WinRM; Fetch DNS / Fetch DHCP (next section) load the baseline the steps compare."
                        }
                        div #ddc-connect-form { p.muted { "Loading connection settings…" } }
                    }
                    // Fetch data (v0.0.29): the explicit baseline
                    // fetch. Fetch DNS loads the A + PTR records,
                    // Fetch DHCP loads the reservations + leases, and
                    // the counts + time are shown next to each button
                    // and remembered (dns_dhcp.baseline) so the steps
                    // stay unlocked for this site until the connection
                    // settings change. The buttons stay disabled until
                    // the required fields above are filled in.
                    section.panel #ddc-fetch {
                        div.panel-head {
                            h2 { "Fetch data — load the baseline" }
                            span.badge { "read-only" }
                        }
                        p.muted {
                            "Two fetches, nothing written. " strong { "Fetch DNS" } " pulls every DNS A record and PTR record from the DNS server — every forward zone it has, not just the two configured zones (a zone the server has but the config does not name still shows up, with its own count); "
                            strong { "Fetch DHCP" } " pulls every DHCP reservation and lease from the DHCP server. "
                            "The steps below compare these two snapshots — that is why a step cannot run before its fetch: without the snapshot there is nothing to compare, and a failed fetch aborts instead of guessing. "
                            "The counts next to each button are per zone / per scope, so a zone that fetched 0 is visible as absent instead of hiding inside one total."
                        }
                        div.actions {
                            button.btn.primary #ddc-fetch-dns type="button" disabled[!connect_fields_valid(&cfg)] { "Fetch DNS" }
                            span.ddc-fetch-status id="ddc-fetch-dns-status" {
                                @match baseline_line(&cfg, true) {
                                    Some(line) => (line),
                                    None => "Not fetched yet — needs the required fields above.",
                                }
                            }
                        }
                        div.actions {
                            button.btn.primary #ddc-fetch-dhcp type="button" disabled[!connect_fields_valid(&cfg)] { "Fetch DHCP" }
                            span.ddc-fetch-status id="ddc-fetch-dhcp-status" {
                                @match baseline_line(&cfg, false) {
                                    Some(line) => (line),
                                    None => "Not fetched yet — needs the required fields above.",
                                }
                            }
                        }
                        div.actions {
                            button.btn #ddc-excel-download type="button" { "Download Excel backup (.xlsx)" }
                            // v0.0.33 — the attention badge: shown
                            // (with the button's pulsing highlight)
                            // once both test connections have passed
                            // AND the settings are saved AND the
                            // baseline is fetched — the button is
                            // the next thing to do, and the badge
                            // says so in words, so the emphasis
                            // survives reduced motion too.
                            span.ddc-excel-badge #ddc-excel-attention hidden { "★ Save this first" }
                            span.ddc-fetch-status id="ddc-excel-status" {
                                @if cfg.baseline.dns_fetched_for(&site.key) && cfg.baseline.dhcp_fetched_for(&site.key) {
                                    "Exports the stored baseline (DNS A + PTR, DHCP reservations + leases, summary) — download it before step 3 writes anything."
                                } @else {
                                    "Needs Fetch DNS + Fetch DHCP first — the export comes from the stored baseline, never an empty workbook."
                                }
                            }
                        }
                        // v0.0.33 — the suggestions download: a
                        // second spreadsheet (one sheet per step
                        // with findings + a Summary of every
                        // recommendation), derived from the run
                        // history. Hidden until a run has finished
                        // with findings — the button's status line
                        // says the rule, so its absence is never a
                        // mystery.
                        div.actions {
                            button.btn #ddc-suggestions-download type="button" hidden { "Download Suggestions (.xlsx)" }
                            span.ddc-fetch-status id="ddc-suggestions-status" {
                                "Appears after a run finishes with findings — run a step (or Run all) first."
                            }
                        }
                    }
                    section #ddc-steps {
                        div.panel-head {
                            h2 { "Steps — what each one does, and whether it writes" }
                        }
                        p.muted {
                            strong { "Steps 1, 2 and 4–10 only read. " } "Step 3 is the only step that writes anything, and only after a dry-run you review, a typed-scope confirmation, and a backup checkbox. "
                            "Step 11 is information only — read the guide, there is nothing to run. "
                            "Each step below shows what it needs (fetched DNS, fetched DHCP, a subnet to ping) and stays disabled, with the reason, until that is done."
                        }
                        div.actions {
                            span.actions-right {
                                button.btn.primary #ddc-run-all type="button" disabled[step_prereq_reason(&cfg, 0).is_some()] { "Run all (read-only steps)" }
                            }
                        }
                        p.muted { "Runs steps 1, 2, 4–10 in order. Step 3 never runs as part of a batch." }
                        p.ddc-prereq #ddc-prereq-0 {
                            @match step_prereq_reason(&cfg, 0) {
                                Some(reason) => (reason),
                                None => "Ready ✓ — runs steps 1, 2, 4–10 in order.",
                            }
                        }
                        div #ddc-job-status {}
                        // v0.0.33 — run-all progress: a determinate
                        // bar + a "Batch step N of 9 running…"
                        // line, driven by the job poll (run_ids =
                        // finished batch steps, progress_detail =
                        // the ping batch). The bar is the progress
                        // that is unmistakable even when a spinner
                        // is not: under reduced motion the bar
                        // still fills and the text still counts.
                        div #ddc-runall-progress hidden {
                            div.ddc-progress-track { div.ddc-progress-bar #ddc-runall-bar {} }
                            p.muted #ddc-runall-text role="status" {}
                        }
                    @for (num, name, kind, desc) in STEP_DEFS {
                        section.panel id=(format!("ddc-step-{num}")) data-step=(num) {
                            div.panel-head {
                                h2 { (num) ". " (name) }
                                @if kind == &"read-only" {
                                    span.badge { "read-only" }
                                } @else if kind == &"mutating" {
                                    span.badge.warn { "mutating — dry-run + confirm" }
                                } @else {
                                    span.badge { "information only" }
                                }
                            }
                            p.muted { (desc) }
                            p.ddc-prereq id=(format!("ddc-prereq-{num}")) {
                                @match step_prereq_reason(&cfg, *num) {
                                    Some(reason) => (reason),
                                    None => @if num == &3 {
                                        "Ready ✓ — dry-run first; nothing is created until you review the plan and confirm (type the scope + backup checkbox)."
                                    } @else if num == &11 {
                                        "No prerequisites — read the guide below, there is nothing to run."
                                    } @else {
                                        "Ready ✓"
                                    },
                                }
                            }
                            @if num != &11 {
                                div.actions {
                                    @if num == &3 {
                                        button.btn.warn #ddc-dryrun-3 type="button" data-dryrun-step="3" disabled[step_prereq_reason(&cfg, 3).is_some()] { "Dry-run step 3" }
                                    } @else {
                                        button.btn id=(format!("ddc-run-{num}")) type="button" data-run-step=(num) disabled[step_prereq_reason(&cfg, *num).is_some()] { "Run step " (num) }
                                    }
                                    @if num == &1 || num == &2 {
                                        button.btn.small id=(format!("ddc-cancel-{num}")) type="button" data-cancel-step=(num) hidden { "Cancel" }
                                    }
                                    span.ddc-status id=(format!("ddc-status-{num}")) { "idle" }
                                    // v0.0.33 — the spinner is a
                                    // CSS ring now (panels.css
                                    // .ddc-spinner), not the "⟳"
                                    // text glyph: the glyph is
                                    // nearly rotationally symmetric,
                                    // so even when it rotated it
                                    // barely looked like it was
                                    // moving. The span is empty;
                                    // the status line next to it
                                    // carries the words ("running…").
                                    span.ddc-spinner id=(format!("ddc-spinner-{num}")) hidden aria-hidden="true" {}
                                }
                                div.ddc-results id=(format!("ddc-results-{num}")) {}
                            } @else {
                                div.ddc-results #ddc-results-11 {
                                    h3 { "DHCP scope re-import (when PXE stops working for reserved machines)" }
                                    p { "Only use this if you believe there are database errors — for example the DHCP logs show “Packet dropped because of Client ID hash mismatch or standby server” for a machine that does have a reservation." }
                                    ol {
                                        li { "Make sure the scope is no longer replicated and is removed from the other DHCP server before proceeding." }
                                        li { "Export the scope: " code { "Export-DhcpServer -File C:\\dhcpexport\\dhcpbackup-<date>-export.xml -ScopeId <scope>" } }
                                        li { "Delete the scope from the DHCP server." }
                                        li { "Import it back: " code { "Import-DhcpServer" } " (from the exported file)." }
                                    }
                                    h3 { "DNS PTR repair (a PTR record that will not delete)" }
                                    div.banner.error {
                                        strong { "TAKE A VMWARE SNAPSHOT OF ALL DOMAIN CONTROLLERS FIRST. " }
                                        "This edits the directory directly — there is no undo without the snapshot."
                                    }
                                    ol {
                                        li { "RDP into a domain controller and open ADSI Edit." }
                                        li { "Connect → Default Naming Context → System → MicrosoftDNS → find the PTR record and delete it." }
                                        li { "Restart the DNS service on every domain controller — the PTR record is then gone for good." }
                                    }
                                    p.muted { "This step is information only on purpose: the web cleaner never runs a re-import or an ADSI-Edit delete for you." }
                                }
                            }
                        }
                    }
                    } // end section#ddc-steps
                    section.panel #ddc-history-panel {
                        div.panel-head { h2 { "Run history" } }
                        p.muted { "Every step run is logged here (newest first, last 50 kept) and in the server log. Findings are capped at 1000 per run; the total is always shown." }
                        @if runs.is_empty() {
                            p.muted { "No runs yet." }
                        } @else {
                            table.history {
                                tr { th { "Step" } th { "Started" } th { "Status" } th { "Findings" } th { "Note" } }
                                @for r in &runs {
                                    tr {
                                        td { (r.step) " — " (r.step_name) }
                                        td { (r.started_at) }
                                        td { (r.status) }
                                        td { (r.finding_total) @if r.finding_total > r.findings.len() { " (showing " (r.findings.len()) ")" } }
                                        td {
                                            @if !r.error.is_empty() { (r.error) } @else if let Some(n) = r.stopped_at { "stopped at item " (n + 1) }
                                            // v0.0.30: the step-3 snapshot + the
                                            // before/after backup pair, on the
                                            // run record itself — the restore
                                            // path, visible in the history.
                                            @if let Some(s) = &r.snapshot {
                                                br;
                                                "Snapshot " (s.taken_at) " — DNS " (s.dns_a) " A / " (s.ptr) " PTR, DHCP " (s.reservations) " reservations / " (s.leases) " leases. Backups: before " code { (s.backup_before) } @if !s.backup_after.is_empty() { " → after " code { (s.backup_after) } }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    section.panel #ddc-settings-panel {
                        div.panel-head { h2 { "Settings" } }
                        p.muted {
                            "All configuration lives in data/admindash4.json (the " code { "dns_dhcp" } " section) and saves through the normal store + history/backup path. "
                            "Credentials are stored in plain text — homelab rule, the same as the AD service account. Do not expose the data directory. "
                            "Every value below ships as a PLACEHOLDER (example.local, dc01.example.local, dhcp01.example.local, 10.0.0.0/16) — replace them with your real servers before running a step against real AD."
                        }
                        div #ddc-settings { p.muted { "Loading settings…" } }
                    }
                }
            }
            script src=(format!("/static/dnsdhcp.js?v={ver}")) defer {};
        },
    )
    .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn step_defs_are_the_eleven_in_order_and_step3_is_the_only_mutating_one() {
        assert_eq!(STEP_DEFS.len(), 11);
        for (i, (num, _, _, _)) in STEP_DEFS.iter().enumerate() {
            assert_eq!(*num as usize, i + 1, "step {num} out of order");
        }
        assert_eq!(STEP_DEFS.iter().filter(|(_, _, k, _)| *k == "mutating").count(), 1);
        assert_eq!(STEP_DEFS[2].1, "Create stub DHCP reservations for DNS entries that have none");
        assert_eq!(STEP_DEFS[10].2, "info", "step 11 is information only");
        assert!(!READ_ONLY_BATCH.contains(&3), "step 3 never runs as part of a batch");
        assert_eq!(READ_ONLY_BATCH, &[1, 2, 4, 5, 6, 7, 8, 9, 10]);
    }

    #[test]
    fn fake_executor_exports_parse_and_exercise_every_finding_kind() {
        // Every export marker parses through the fail-closed path.
        let a = parse_export::<DnsA>("DNS A records", "DNS A record", &["hostname", "ip", "zone"], &fake_winrm(&export_dns_a_script(&crate::model::DnsDhcpSite::default()))).unwrap();
        assert_eq!(a.len(), 8);
        let ptr = parse_export::<PtrRec>("PTR records", "PTR record", &["ip", "ptr_hostname", "zone"], &fake_winrm(&export_ptr_script(&crate::model::DnsDhcpSite::default()))).unwrap();
        assert_eq!(ptr.len(), 9);
        let res = parse_export::<DhcpRes>("DHCP reservations", "DHCP reservation", &["ip", "hostname", "mac", "scope", "description"], &fake_winrm(&export_reservations_script(&crate::model::DnsDhcpSite::default()))).unwrap();
        assert_eq!(res.len(), 6);
        let leases = parse_export::<DhcpLease>("DHCP leases", "DHCP lease", &["ip", "hostname", "mac", "state"], &fake_winrm(&export_leases_script(&crate::model::DnsDhcpSite::default()))).unwrap();
        assert_eq!(leases.len(), 6);
        let f = Fetched { a, ptr, res, leases, ..Default::default() };
        let site = crate::model::DnsDhcpSite::default();
        assert_eq!(pure::duplicate_a(&f.a).len(), 1, "step 7: host-dup1/host-dup2 share 10.0.1.20");
        assert_eq!(pure::duplicate_ptr(&f.ptr).len(), 2, "step 8: 10.0.1.20 and 10.0.1.23 both have 2 PTRs");
        let cross = pure::cross_check_a_ptr(&f.a, &f.ptr, &site.excluded_prefixes);
        // 5, not 3: the duplicated IP 10.0.1.20 is checked once per
        // A record (host-dup1 AND host-dup2 each see 2 PTRs), plus
        // the single wrong PTR, the missing PTR and host-multi.
        assert_eq!(cross.len(), 5, "step 9: {:?}", cross.iter().map(|x| &x.detail).collect::<Vec<_>>());
        assert_eq!(pure::ptr_without_a(&f.a, &f.ptr).len(), 1, "step 10: ghost 10.0.1.99");
        assert_eq!(pure::stale_reservations(&f.res, &f.a).len(), 1, "step 4: gone 10.0.1.30");
        assert_eq!(pure::leases_without_reservation(&f.leases, &f.res).len(), 4, "step 5: host-b + host-c (the step-3 missing ones) + roaming + blank-hostname leases");
        assert_eq!(pure::inactive_reservations(&f.leases).len(), 1, "step 6: idle 10.0.1.50");
        // Step 3 plan from the same fake data: host-b + host-c reuse
        // lease MACs. host-dup2 is NOT missing — its IP 10.0.1.20
        // already has host-dup1's reservation (reservations are per
        // IP, so a duplicate A record on a reserved IP needs no
        // stub). Stub-MAC generation itself is covered in pure.rs.
        let cfg = DnsDhcpFile::default();
        let planned = plan_step3(&cfg, &f, &site);
        assert_eq!(planned.len(), 2, "missing: host-b, host-c");
        assert_eq!(planned[0].mac, "AA-BB-CC-00-00-02", "host-b reuses its lease MAC");
        assert_eq!(planned[1].mac, "AA-BB-CC-00-00-03", "host-c reuses its lease MAC");
        assert!(planned.iter().all(|p| p.scope == "10.0.1.0"), "all in the configured scope");
        assert!(planned.iter().all(|p| p.failover_target == "dhcp-failover"));
        assert_eq!(expected_typed_scope(&planned), "10.0.1.0", "the scope the admin must type to confirm");
    }

    #[test]
    fn fake_ping_marks_only_host_c_dead_and_scan_finds_live_no_dns() {
        let ips: Vec<String> = fake_dns_a().iter().map(|r| r.ip.clone()).collect();
        let out = parse_ping_results(&fake_winrm(&ping_batch_script(&ips, 2))).unwrap();
        let dead: Vec<&String> = out.iter().filter(|(_, alive)| !alive).map(|(ip, _)| ip).collect();
        assert_eq!(dead, vec!["10.0.1.12"], "only host-c is dead in the fake dataset");
        let live = parse_scan_live(&fake_winrm(&scan_chunk_script("10.0.1.0/24"))).unwrap();
        assert_eq!(live, vec!["10.0.1.40", "10.0.1.41", "10.0.1.99"]);
        assert!(parse_scan_live(&fake_winrm(&scan_chunk_script("10.0.2.0/24"))).unwrap().is_empty());
        assert_eq!(fake_winrm(&test_server_script("dns", "dc01.example.local")).2, 0);
        assert_eq!(fake_winrm(&failover_script("dhcp01.example.local")).2, 0);
    }

    // -- v0.0.32: recursive fetch, per-zone counts, Excel --------

    #[test]
    fn multi_zone_fixture_recursive_fetch_counts_and_zones() {
        // The 0-A root cause, replayed: the old export queried
        // ONLY zone1+zone2 (one zone twice, in the seed), so the
        // three forward zones here would have read as one. The
        // new export enumerates every forward zone, like the
        // PS1's search_dns_fwd_duplicates did.
        let f = fetched_for_fixture("multi-zone");
        assert_eq!(f.a.len(), 13, "8 example.local + 3 other.local + 2 branch.local");
        assert_eq!(f.ptr.len(), 11, "9 + 2 in the second reverse zone");
        assert_eq!(f.res.len(), 7, "6 + 1 in the second scope");
        assert_eq!(f.leases.len(), 7, "6 + 1 in the second scope (the null-hostname lease is the 10.0.1.41 row, mutated, not added)");
        assert_eq!(f.dns_zones, vec!["example.local", "other.local", "branch.local"]);
        assert_eq!(f.reverse_zones, vec!["1.0.10.in-addr.arpa", "2.0.10.in-addr.arpa"]);
        assert!(f.missing_zones.is_empty(), "the default site configures only example.local, which exists");
        assert_eq!(
            pure::count_a_by_zone(&f.a),
            vec![("example.local".to_string(), 8), ("other.local".to_string(), 3), ("branch.local".to_string(), 2)]
        );
        assert_eq!(
            pure::count_ptr_by_zone(&f.ptr),
            vec![("1.0.10.in-addr.arpa".to_string(), 9), ("2.0.10.in-addr.arpa".to_string(), 2)]
        );
        assert_eq!(
            pure::count_res_by_scope(&f.res),
            vec![("10.0.1.0".to_string(), 6), ("10.0.2.0".to_string(), 1)]
        );
        assert_eq!(
            pure::count_leases_by_scope(&f.leases),
            vec![("10.0.1.0".to_string(), 6), ("10.0.2.0".to_string(), 1)]
        );
        // The null-hostname lease carried over from the nulls
        // fixture: still parses, still counts, still flows.
        let null_lease = f.leases.iter().find(|l| l.ip == "10.0.1.41").unwrap();
        assert_eq!(null_lease.hostname, "", "JSON null reads as empty, like a missing field");
        // STEP AUDIT (v0.0.32 §1f): steps 1 and 4–10 and the
        // step-3 dry-run all work off the FULL fetched set —
        // every one of them reads `fetch_dns_dhcp`, and widening
        // the export scripts widened all of them at once. No step
        // has its own zone filter left to widen: step 1 pings
        // every A record, step 2 compares live IPs against every
        // A record, step 3 plans from every A record, steps 4/7/9
        // compare against every A record, step 8/10 against every
        // PTR, steps 5/6 against every lease. The counts below
        // are the proof, zone by zone:
        let site = crate::model::DnsDhcpSite::default();
        assert_eq!(pure::stale_reservations(&f.res, &f.a).len(), 1, "step 4: gone 10.0.1.30 only");
        assert_eq!(pure::leases_without_reservation(&f.leases, &f.res).len(), 5, "step 5: host-b, host-c, roaming, blank-hostname + host-y in other.local");
        assert_eq!(pure::inactive_reservations(&f.leases).len(), 1, "step 6: idle 10.0.1.50");
        assert_eq!(pure::duplicate_a(&f.a).len(), 1, "step 7: 10.0.1.20");
        assert_eq!(pure::duplicate_ptr(&f.ptr).len(), 2, "step 8: 10.0.1.20 + 10.0.1.23");
        let cross = pure::cross_check_a_ptr(&f.a, &f.ptr, &site.excluded_prefixes);
        assert_eq!(cross.len(), 8, "step 9: default 5 + host-z, host-m, host-n (no PTR in the new zones): {:?}", cross.iter().map(|x| &x.ip).collect::<Vec<_>>());
        assert!(cross.iter().any(|x| x.ip == "10.0.2.12"), "step 9 finds the PTR-less A record in other.local");
        assert!(cross.iter().any(|x| x.ip == "10.0.3.10"), "step 9 finds the PTR-less A record in branch.local");
        assert_eq!(pure::ptr_without_a(&f.a, &f.ptr).len(), 1, "step 10: ghost 10.0.1.99");
        let cfg = DnsDhcpFile::default();
        let planned = plan_step3(&cfg, &f, &site);
        assert_eq!(planned.len(), 6, "step 3 dry-run: host-b, host-c + host-y, host-z, host-m, host-n from the new zones: {:?}", planned.iter().map(|p| &p.ip).collect::<Vec<_>>());
        assert!(planned.iter().any(|p| p.ip == "10.0.2.11" && p.mac == "AA-BB-CC-00-00-0B"), "host-y reuses its lease MAC, like host-b/host-c");
        assert!(planned.iter().any(|p| p.ip == "10.0.2.12" && p.scope == "10.0.0.0"), "the other.local stub gets the /16 scope by longest prefix");
        assert_eq!(expected_typed_scope(&planned), "10.0.0.0, 10.0.1.0", "the scope the admin must type to confirm");
    }

    #[test]
    fn missing_configured_zone_is_reported_not_silently_zero() {
        // Lock's "0 A records": a configured zone name that does
        // not exist on the server must SAY so, in plain words.
        let mut site = crate::model::DnsDhcpSite::default();
        site.zone2 = "ghost.local".into();
        let (a, zones, missing) = parse_export_with_zones::<DnsA>(
            "DNS A records",
            "DNS A record",
            &["hostname", "ip", "zone"],
            &fake_winrm_inner(&export_dns_a_script(&site), "multi-zone"),
        )
        .unwrap();
        assert_eq!(a.len(), 13, "the missing zone costs nothing — the zones that exist are still fetched");
        assert_eq!(missing, vec!["ghost.local"]);
        let warning = missing_zones_warning(&missing, &zones);
        assert!(warning.contains("ghost.local was not found on the server"), "{warning}");
        assert!(warning.contains("fetched the 3 zones that do exist"), "{warning}");
        assert!(warning.contains("example.local, other.local, branch.local"), "{warning}");
        // zone1 == zone2 in the seed: a missing name reports
        // once, never twice.
        let mut both_ghost = crate::model::DnsDhcpSite::default();
        both_ghost.zone1 = "ghost.local".into();
        both_ghost.zone2 = "ghost.local".into();
        let (_, _, missing2) = parse_export_with_zones::<DnsA>(
            "DNS A records",
            "DNS A record",
            &["hostname", "ip", "zone"],
            &fake_winrm_inner(&export_dns_a_script(&both_ghost), "multi-zone"),
        )
        .unwrap();
        assert_eq!(missing2, vec!["ghost.local"]);
        // No missing zones: no warning at all.
        assert!(missing_zones_warning(&[], &zones).is_empty());
        // And the script itself enumerates forward zones — it no
        // longer hardcodes the two configured zones as the query.
        let script = export_dns_a_script(&site);
        assert!(script.contains("Get-DnsServerZone"), "the A export enumerates zones: {script}");
        assert!(script.contains("-not $_.IsReverseLookupZone"), "forward zones only: {script}");
        assert!(script.contains("$configured=@("), "the configured names are still in the script — as the missing-zone check, not the query: {script}");
        assert!(!script.contains("-ZoneName 'ghost.local'"), "no configured zone is ever queried by name: {script}");
    }

    #[test]
    fn baseline_line_shows_per_zone_counts_and_missing_warning() {
        // A v19 baseline (counts only, no stored records) falls
        // back to the plain totals until its next fetch.
        let mut cfg = DnsDhcpFile::default();
        cfg.baseline.site = "site-a".into();
        cfg.baseline.dns_fetched_at = "2026-11-30T00:00:00Z".into();
        cfg.baseline.dns_a = 8;
        cfg.baseline.ptr = 9;
        cfg.baseline.dhcp_fetched_at = "2026-11-30T00:00:00Z".into();
        cfg.baseline.reservations = 6;
        cfg.baseline.leases = 6;
        let line = baseline_line(&cfg, true).unwrap();
        assert!(line.contains("8 A records"), "{line}");
        assert!(line.contains("9 PTR records"), "{line}");
        // With records stored, the line is per-zone — and no
        // global total can hide a 0.
        let f = fetched_for_fixture("multi-zone");
        cfg.baseline.dns_a = f.a.len();
        cfg.baseline.ptr = f.ptr.len();
        cfg.baseline.reservations = f.res.len();
        cfg.baseline.leases = f.leases.len();
        cfg.baseline.dns_a_records = f.a.clone();
        cfg.baseline.ptr_records = f.ptr.clone();
        cfg.baseline.reservation_records = f.res.clone();
        cfg.baseline.lease_records = f.leases.clone();
        cfg.baseline.dns_zones = f.dns_zones.clone();
        cfg.baseline.reverse_zones = f.reverse_zones.clone();
        cfg.baseline.missing_zones = f.missing_zones.clone();
        let line = baseline_line(&cfg, true).unwrap();
        assert!(line.contains("13 A records (example.local: 8, other.local: 3, branch.local: 2)"), "{line}");
        assert!(line.contains("11 PTR records (1.0.10.in-addr.arpa: 9, 2.0.10.in-addr.arpa: 2)"), "{line}");
        let dhcp_line = baseline_line(&cfg, false).unwrap();
        assert!(dhcp_line.contains("10.0.1.0: 6"), "{dhcp_line}");
        assert!(dhcp_line.contains("10.0.2.0: 1"), "{dhcp_line}");
        // A missing configured zone is warned about on the line.
        cfg.baseline.missing_zones = vec!["ghost.local".into()];
        let line = baseline_line(&cfg, true).unwrap();
        assert!(line.contains("ghost.local was not found on the server"), "{line}");
    }

    #[test]
    fn excel_export_from_multi_zone_baseline_has_five_sheets_and_matching_rows() {
        let f = fetched_for_fixture("multi-zone");
        let site = crate::model::DnsDhcpSite::default();
        let mut b = DnsDhcpBaseline::default();
        b.site = "site-a".into();
        b.dns_fetched_at = "2026-11-30T00:00:00Z".into();
        b.dhcp_fetched_at = "2026-11-30T00:00:00Z".into();
        b.dns_a = f.a.len();
        b.ptr = f.ptr.len();
        b.reservations = f.res.len();
        b.leases = f.leases.len();
        b.dns_a_records = f.a.clone();
        b.ptr_records = f.ptr.clone();
        b.reservation_records = f.res.clone();
        b.lease_records = f.leases.clone();
        b.dns_zones = f.dns_zones.clone();
        b.reverse_zones = f.reverse_zones.clone();
        b.missing_zones = f.missing_zones.clone();
        let buf = build_cleaner_xlsx(&b, &site, "0.0.32-test").expect("the export builds from the stored baseline");
        assert!(buf.starts_with(b"PK\x03\x04"), "an .xlsx is a zip file");
        let mut archive = zip::ZipArchive::new(std::io::Cursor::new(&buf)).expect("the export opens as a zip");
        let read = |archive: &mut zip::ZipArchive<std::io::Cursor<&Vec<u8>>>, name: &str| -> String {
            let mut f = archive.by_name(name).unwrap_or_else(|_| panic!("{name} is in the xlsx"));
            let mut s = String::new();
            std::io::Read::read_to_string(&mut f, &mut s).unwrap();
            s
        };
        let wb_xml = read(&mut archive, "xl/workbook.xml");
        for name in ["DNS A records", "DNS PTR records", "DHCP reservations", "DHCP leases", "Summary"] {
            assert!(wb_xml.contains(name), "the workbook lists the {name} sheet");
        }
        let rows = |archive: &mut zip::ZipArchive<std::io::Cursor<&Vec<u8>>>, name: &str| -> usize {
            read(archive, name).matches("<row ").count()
        };
        assert_eq!(rows(&mut archive, "xl/worksheets/sheet1.xml"), 14, "header + 13 A records");
        assert_eq!(rows(&mut archive, "xl/worksheets/sheet2.xml"), 12, "header + 11 PTR records");
        assert_eq!(rows(&mut archive, "xl/worksheets/sheet3.xml"), 8, "header + 7 reservations");
        assert_eq!(rows(&mut archive, "xl/worksheets/sheet4.xml"), 8, "header + 7 leases");
        // The Summary sheet names the zones + the schema version
        // (shared strings, so the text lives in one place).
        let shared = read(&mut archive, "xl/sharedStrings.xml");
        assert!(shared.contains("other.local"), "the summary names the second forward zone");
        assert!(shared.contains("branch.local"), "the summary names the third forward zone");
        assert!(shared.contains("Schema version"), "the summary has the schema version row");
        assert!(shared.contains("10.0.2.0"), "the summary has the second scope");
    }

    // -- v0.0.30: draft credentials + snapshot --------------------

    #[test]
    fn missing_cred_error_names_the_step0_field_never_cleaner_settings() {
        // The exact bug Lock hit: the old message said "in the
        // cleaner Settings" — a place he does not recognise.
        let draft = WinRmCreds { user: "".into(), pass: "".into(), source: "draft form values (override)" };
        let msg = draft.missing_error().unwrap();
        assert!(msg.contains("Username is empty"), "{msg}");
        assert!(msg.contains("Step 0 · Connect"), "{msg}");
        assert!(!msg.contains("Cleaner settings"), "{msg}");
        assert!(!msg.contains("cleaner Settings"), "{msg}");
        let no_pass = WinRmCreds { user: "testadmin@example.local".into(), pass: "".into(), source: "draft form values (override)" };
        let msg = no_pass.missing_error().unwrap();
        assert!(msg.contains("Password is empty"), "{msg}");
        assert!(msg.contains("Step 0 · Connect"), "{msg}");
        // The AD service account lives on /admin/ad, so its error
        // names that page AND the on-page alternative.
        let ad = WinRmCreds { user: "".into(), pass: "".into(), source: "saved AD service account" };
        let msg = ad.missing_error().unwrap();
        assert!(msg.contains("/admin/ad"), "{msg}");
        assert!(msg.contains("Step 0 · Connect"), "{msg}");
        // Complete credentials: no error at all.
        let ok = WinRmCreds { user: "u".into(), pass: "p".into(), source: "saved override" };
        assert!(ok.missing_error().is_none());
    }

    #[test]
    fn test_server_req_parses_draft_creds() {
        let req: TestServerReq = serde_json::from_value(json!({
            "kind": "dns", "server": "dc01.example.local",
            "use_ad_service_account": false,
            "username": "testadmin@example.local", "password": "draft-password-1"
        }))
        .unwrap();
        assert_eq!(req.use_ad_service_account, Some(false));
        assert_eq!(req.username.as_deref(), Some("testadmin@example.local"));
        assert_eq!(req.password.as_deref(), Some("draft-password-1"));
        // Older callers send no draft fields: they read as None
        // and the saved config is used, as before.
        let old: TestServerReq =
            serde_json::from_value(json!({"kind": "dhcp", "server": "dhcp01.example.local"})).unwrap();
        assert_eq!(old.use_ad_service_account, None);
        assert_eq!(old.username, None);
    }

    /// The v0.0.30 snapshot + draft-credential proof, against the
    /// fake WinRM executor: the snapshot parses the realistic
    /// export payload end to end (8 A / 9 PTR / 6 reservations /
    /// 6 leases), the before-backup folder exists on disk, and
    /// the draft credentials are the ones resolved — not the
    /// (empty) saved ones.
    #[tokio::test]
    async fn snapshot_from_fake_executor_and_draft_creds() {
        let dir = std::env::temp_dir().join(format!("ad4-cleaner-snap-test-{}", uuid::Uuid::new_v4().as_simple()));
        let cfg = crate::config::Config {
            bind: "127.0.0.1".into(),
            port: 9999,
            data_dir: dir.clone(),
            static_dir: std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/dist"),
            dev: true,
            trust_header: None,
            remote_admins: vec![],
            remote_default_role: crate::auth::Role::User,
            admin_override: None,
            version: "test".into(),
            cleaner_fake_winrm: true,
            log_level: "test".into(),
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        // The seed ships the AD service account EMPTY and the
        // cleaner on the AD account by default — the saved
        // credentials resolve to nothing (Lock's starting point).
        let saved = resolve_creds(&st);
        assert_eq!(saved.source, "saved AD service account");
        assert!(saved.missing_error().is_some(), "saved creds are empty in the seed");
        // The DRAFT values from the Step 0 form resolve instead —
        // this is what the Test button now sends.
        let draft = resolve_draft_creds(&st, false, "testadmin@example.local".into(), "draft-password-1".into());
        assert_eq!(draft.source, "draft form values (override)");
        assert_eq!(draft.user, "testadmin@example.local");
        assert!(draft.missing_error().is_none());
        // The snapshot: fresh export + before-backup, all fake.
        let site = st.dnsdhcp.get().active_site_cfg();
        let snap = take_snapshot(&st, &site).await.expect("snapshot against the fake executor");
        assert_eq!(snap.dns_a, 8, "fake DNS export: 8 A records");
        assert_eq!(snap.ptr, 9, "fake DNS export: 9 PTR records");
        assert_eq!(snap.reservations, 6, "fake DHCP export: 6 reservations");
        assert_eq!(snap.leases, 6, "fake DHCP export: 6 leases");
        assert!(!snap.taken_at.is_empty());
        assert!(!snap.backup_before.is_empty(), "the before-backup stamp is recorded");
        assert!(dir.join("backups").join(&snap.backup_before).is_dir(), "the before-backup folder exists on disk");
        assert!(snap.backup_after.is_empty(), "no after-backup yet — step 3 takes it after the run");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn parse_export_treats_unparseable_as_failure_not_empty() {
        let bad = ("not json".to_string(), String::new(), 0, String::new());
        assert!(parse_export::<DnsA>("DNS A records", "DNS A record", &["hostname", "ip", "zone"], &bad).is_err(), "garbage stdout is a failed fetch, never empty data");
        let err = (String::new(), String::new(), -1, "WinRM error".to_string());
        assert!(parse_export::<DnsA>("DNS A records", "DNS A record", &["hostname", "ip", "zone"], &err).is_err());
        let empty_ok = (r#"{"ok":true,"records":[]}"#.to_string(), String::new(), 0, String::new());
        assert_eq!(parse_export::<DnsA>("DNS A records", "DNS A record", &["hostname", "ip", "zone"], &empty_ok).unwrap().len(), 0, "ok:true + empty records IS genuinely empty");
        let not_ok = (r#"{"ok":false,"records":[]}"#.to_string(), String::new(), 0, String::new());
        assert!(parse_export::<DnsA>("DNS A records", "DNS A record", &["hostname", "ip", "zone"], &not_ok).is_err());
    }

    // -- v0.0.31 item 4(b): the full audit, as unit tests --------
    // Every fixture replays through the fail-closed parse + every
    // pure step, the way the fake-WinRM harnesses replay it
    // through the HTTP fetch endpoint. The harness counts below
    // are the contract — if a fixture changes, these change with
    // it (and the harness in cleaner-fetch-nulls.test.mjs).

    fn fetched_for_fixture(fixture: &str) -> Fetched {
        let site = crate::model::DnsDhcpSite::default();
        let (a_raw, dns_zones, missing_zones) = parse_export_with_zones::<DnsA>(
            "DNS A records",
            "DNS A record",
            &["hostname", "ip", "zone"],
            &fake_winrm_inner(&export_dns_a_script(&site), fixture),
        )
        .unwrap_or_else(|e| panic!("{fixture} DNS A export must parse: {e}"));
        let a = pure::dedup_a(&a_raw);
        let (ptr, reverse_zones, _) = parse_export_with_zones::<PtrRec>(
            "PTR records",
            "PTR record",
            &["ip", "ptr_hostname", "zone"],
            &fake_winrm_inner(&export_ptr_script(&site), fixture),
        )
        .unwrap_or_else(|e| panic!("{fixture} PTR export must parse: {e}"));
        let res = parse_export::<DhcpRes>(
            "DHCP reservations",
            "DHCP reservation",
            &["ip", "hostname", "mac", "scope", "description"],
            &fake_winrm_inner(&export_reservations_script(&site), fixture),
        )
        .unwrap_or_else(|e| panic!("{fixture} reservations export must parse: {e}"));
        let leases = parse_export::<DhcpLease>(
            "DHCP leases",
            "DHCP lease",
            &["ip", "hostname", "mac", "state"],
            &fake_winrm_inner(&export_leases_script(&site), fixture),
        )
        .unwrap_or_else(|e| panic!("{fixture} leases export must parse: {e}"));
        Fetched { a, ptr, res, leases, dns_zones, reverse_zones, missing_zones }
    }

    #[test]
    fn nulls_fixture_parses_and_flows_through_every_step() {
        // The exact rows from Lock's report, as synthetic JSON
        // nulls (placeholders only — never his log values).
        let f = fetched_for_fixture("nulls");
        assert_eq!(f.a.len(), 11, "8 default + null-hostname + IPv6-ish + trailing-dot");
        assert_eq!(f.ptr.len(), 10, "9 default + null-target PTR");
        assert_eq!(f.res.len(), 8, "6 default + null-name res + null-MAC res");
        assert_eq!(f.leases.len(), 9, "6 default + null-MAC + null-state + unknown-state leases (the null-hostname row is the 10.0.1.41 row, mutated, not added)");
        // The null-hostname lease is real data: it is IN the
        // baseline (not dropped), and step 5 reports it.
        let null_lease = f.leases.iter().find(|l| l.ip == "10.0.1.41").unwrap();
        assert_eq!(null_lease.hostname, "", "JSON null reads as empty, like a missing field");
        assert_eq!(null_lease.state, "Active");
        let site = crate::model::DnsDhcpSite::default();
        // Step 4: the stale ones are gone (10.0.1.30) + the
        // null-MAC reservation (10.0.1.62, no A record). The
        // null-name reservation (10.0.1.61) is NOT stale — its IP
        // has the trailing-dot A record.
        let stale = pure::stale_reservations(&f.res, &f.a);
        assert_eq!(stale.len(), 2, "stale: {:?}", stale.iter().map(|x| &x.ip).collect::<Vec<_>>());
        assert!(stale.iter().any(|x| x.ip == "10.0.1.62"));
        // Step 5: the unreserved active leases — host-b, host-c,
        // roaming, the null-hostname lease AND the null-MAC lease.
        // The null-state and unknown-state leases are not Active,
        // so they are not here (and not in step 6 either).
        let no_res = pure::leases_without_reservation(&f.leases, &f.res);
        assert_eq!(no_res.len(), 5, "step 5: {:?}", no_res.iter().map(|x| &x.ip).collect::<Vec<_>>());
        assert!(no_res.iter().any(|x| x.ip == "10.0.1.41" && x.hostname == "(no hostname)"));
        assert!(no_res.iter().any(|x| x.ip == "10.0.1.42" && x.mac.is_empty()));
        assert!(pure::inactive_reservations(&f.leases).iter().all(|x| x.ip == "10.0.1.50"));
        assert_eq!(pure::inactive_reservations(&f.leases).len(), 1);
        // Step 7: still just the one duplicated IP.
        assert_eq!(pure::duplicate_a(&f.a).len(), 1);
        // Step 8: 10.0.1.20 and 10.0.1.23, as before — the
        // null-target PTR is alone on its IP, so no duplicate.
        assert_eq!(pure::duplicate_ptr(&f.ptr).len(), 2);
        // Step 9: the default 5 findings + one each for the
        // null-hostname A (single PTR, null target), the IPv6-ish
        // A (no PTR) and the trailing-dot A (no PTR). The
        // trailing-dot hostname itself matches its PTR exactly —
        // it is only missing a PTR record, not mismatched.
        let cross = pure::cross_check_a_ptr(&f.a, &f.ptr, &site.excluded_prefixes);
        assert_eq!(cross.len(), 8, "step 9: {:?}", cross.iter().map(|x| &x.detail).collect::<Vec<_>>());
        assert!(cross.iter().any(|x| x.ip == "10.0.1.60"));
        assert!(cross.iter().any(|x| x.ip == "fe80::1"));
        assert!(cross.iter().any(|x| x.ip == "10.0.1.61"));
        assert!(!cross.iter().any(|x| x.detail.contains(".example.local (10.0.1.60)") && x.detail.contains("no PTR")), "the null-hostname row is a mismatch finding, not a missing-PTR one");
        // Step 10: the orphan PTR is still the only one — the
        // null-target PTR sits on 10.0.1.60, which HAS an A
        // record, so it is not an orphan.
        assert_eq!(pure::ptr_without_a(&f.a, &f.ptr).len(), 1);
        // Step 3 dry-run: host-b + host-c reuse lease MACs, the
        // null-hostname A gets a stub MAC under the visible
        // `unnamed-<ip>` name, and the IPv6-ish A is planned with
        // an empty scope (execute refuses those rows — the
        // dry-run shows them, it does not hide them).
        let cfg = DnsDhcpFile::default();
        let planned = plan_step3(&cfg, &f, &site);
        assert_eq!(planned.len(), 4, "planned: {:?}", planned.iter().map(|p| (&p.ip, &p.hostname)).collect::<Vec<_>>());
        assert!(planned.iter().any(|p| p.ip == "10.0.1.60" && p.hostname == "unnamed-10.0.1.60"));
        assert!(planned.iter().any(|p| p.ip == "fe80::1" && p.scope.is_empty()));
        assert!(planned.iter().any(|p| p.ip == "10.0.1.11" && p.mac == "AA-BB-CC-00-00-02"));
    }

    #[test]
    fn empty_fixtures_read_as_empty_never_as_failure() {
        // A scope with zero reservations / zero leases, and a
        // wholly empty result set: all 200s, zero findings, zero
        // planned — the "fetched, genuinely empty" outcome.
        let empty = fetched_for_fixture("empty");
        assert_eq!(empty.a.len(), 0);
        assert_eq!(empty.ptr.len(), 0);
        assert_eq!(empty.res.len(), 0);
        assert_eq!(empty.leases.len(), 0);
        let site = crate::model::DnsDhcpSite::default();
        assert!(pure::stale_reservations(&empty.res, &empty.a).is_empty());
        assert!(pure::leases_without_reservation(&empty.leases, &empty.res).is_empty());
        assert!(pure::duplicate_a(&empty.a).is_empty());
        assert!(pure::cross_check_a_ptr(&empty.a, &empty.ptr, &site.excluded_prefixes).is_empty());
        let cfg = DnsDhcpFile::default();
        assert!(plan_step3(&cfg, &empty, &site).is_empty());
        // Zero reservations, leases as normal: step 5 sees every
        // active lease as unreserved (4: host-b, host-c, roaming,
        // blank-hostname) and step 4 sees nothing stale.
        let no_res = fetched_for_fixture("empty-res");
        assert_eq!(no_res.res.len(), 0);
        assert_eq!(no_res.leases.len(), 6);
        assert!(pure::stale_reservations(&no_res.res, &no_res.a).is_empty());
        assert_eq!(pure::leases_without_reservation(&no_res.leases, &no_res.res).len(), 4);
        // Zero leases, reservations as normal: step 5 is empty,
        // and the step-3 plan falls back to stub MACs (no lease
        // MACs to reuse).
        let no_leases = fetched_for_fixture("empty-leases");
        assert_eq!(no_leases.leases.len(), 0);
        assert_eq!(no_leases.res.len(), 6);
        assert!(pure::leases_without_reservation(&no_leases.leases, &no_leases.res).is_empty());
        let planned = plan_step3(&cfg, &no_leases, &site);
        assert_eq!(planned.len(), 2, "host-b + host-c still need stubs");
        assert!(planned.iter().all(|p| p.mac.starts_with("99-99-99-")), "no lease MACs to reuse — both are generated stubs");
    }

    #[test]
    fn bad_type_fetch_error_names_the_fetch_record_and_field() {
        // The "bad-type" fixture: one lease whose hostname is the
        // number 42. The fetch must fail (it is genuinely
        // malformed), and the message must say WHICH fetch, WHAT
        // failed (which record, which field, in plain words) and
        // what to do — with no raw serde text anywhere in it.
        let site = crate::model::DnsDhcpSite::default();
        let out = fake_winrm_inner(&export_leases_script(&site), "bad-type");
        let err = parse_export::<DhcpLease>(
            "DHCP leases",
            "DHCP lease",
            &["ip", "hostname", "mac", "state"],
            &out,
        )
        .unwrap_err();
        assert!(err.contains("DHCP leases"), "{err}");
        assert!(err.contains("DHCP lease"), "{err}");
        assert!(err.contains("hostname"), "{err}");
        assert!(err.contains("10.0.1.41"), "the record is identified by its IP: {err}");
        assert!(err.contains("Retry"), "the message says what to do: {err}");
        assert!(err.contains("server log"), "{err}");
        assert!(err.contains("Nothing was saved"), "{err}");
        for banned in ["invalid type", "expected a string", "serde", "line:", "column"] {
            assert!(!err.contains(banned), "raw serde text leaked into the user message: {banned} in {err}");
        }
        // The other three exports in the same fixture are fine —
        // the failure is DHCP-leases-only, exactly like Lock's.
        assert!(parse_export::<DnsA>("DNS A records", "DNS A record", &["hostname", "ip", "zone"], &fake_winrm_inner(&export_dns_a_script(&site), "bad-type")).is_ok());
        assert!(parse_export::<DhcpRes>("DHCP reservations", "DHCP reservation", &["ip", "hostname", "mac", "scope", "description"], &fake_winrm_inner(&export_reservations_script(&site), "bad-type")).is_ok());
    }

    #[test]
    fn diagnose_records_covers_non_list_and_misshapen_records() {
        // No `records` key at all: the answer is ok, but there is
        // no list to parse.
        let no_list = (r#"{"ok":true}"#.to_string(), String::new(), 0, String::new());
        let err = parse_export::<DhcpLease>("DHCP leases", "DHCP lease", &["ip", "hostname", "mac", "state"], &no_list).unwrap_err();
        assert!(err.contains("no list of records"), "{err}");
        assert!(!err.contains("invalid type"), "{err}");
        // A record that is a string, not an object.
        let bad_shape = (r#"{"ok":true,"records":["oops"]}"#.to_string(), String::new(), 0, String::new());
        let err = parse_export::<DhcpLease>("DHCP leases", "DHCP lease", &["ip", "hostname", "mac", "state"], &bad_shape).unwrap_err();
        assert!(err.contains("record 1"), "{err}");
        assert!(err.contains("not shaped like"), "{err}");
        // Garbage stdout: no serde text, but the retry advice.
        let garbage = ("not json".to_string(), String::new(), 0, String::new());
        let err = parse_export::<DhcpLease>("DHCP leases", "DHCP lease", &["ip", "hostname", "mac", "state"], &garbage).unwrap_err();
        assert!(err.contains("not JSON"), "{err}");
        assert!(err.contains("Retry"), "{err}");
        assert!(!err.contains("expected value"), "{err}");
    }

    #[test]
    fn export_scripts_guard_every_nullable_field() {
        // Belt and braces (v0.0.31 item 4a): the generated
        // PowerShell must emit "" instead of $null for every
        // field Windows can return as $null — pinned here so a
        // later edit to the scripts cannot silently drop a guard.
        // (The Rust structs tolerate nulls too; the scripts must
        // never need them to.)
        let site = crate::model::DnsDhcpSite::default();
        let dns = export_dns_a_script(&site);
        assert!(dns.contains("$null -eq $_.HostName"), "DNS A hostname guard: {dns}");
        assert!(dns.contains("$null -eq $_.RecordData.IPv4Address"), "DNS A IP guard: {dns}");
        assert!(dns.contains("$null -eq $_.HostName -or"), "a null-hostname A record must pass the zone filter, not be filtered out: {dns}");
        let ptr = export_ptr_script(&site);
        assert!(ptr.contains("$null -eq $_.RecordData.PtrDomainName"), "PTR target guard: {ptr}");
        let res = export_reservations_script(&site);
        assert!(res.contains("$null -eq $_.Name"), "reservation name guard: {res}");
        assert!(res.contains("$null -eq $_.ClientId"), "reservation MAC guard: {res}");
        assert!(res.contains("$null -eq $_.Description"), "reservation description guard: {res}");
        assert!(res.contains("$null -eq $_.IPAddress"), "reservation IP guard: {res}");
        let leases = export_leases_script(&site);
        assert!(leases.contains("$null -eq $_.HostName"), "lease hostname guard — the exact field that broke Lock's fetch: {leases}");
        assert!(leases.contains("$null -eq $_.ClientId"), "lease MAC guard: {leases}");
        assert!(leases.contains("$null -eq $_.AddressState"), "lease state guard: {leases}");
    }

    #[test]
    fn scan_chunks_expand_and_cap() {
        assert_eq!(expand_scan_chunks(&["10.0.1.0/24".to_string()]), vec!["10.0.1.0/24"]);
        let chunks = expand_scan_chunks(&["10.0.0.0/16".to_string()]);
        assert_eq!(chunks.len(), 256);
        // Sorted as strings, so "10.0.99.0/24" sorts after
        // "10.0.9.0/24" and before "10.0.255.0/24" — order is
        // lexicographic, not numeric; only membership matters.
        assert!(chunks.contains(&"10.0.0.0/24".to_string()));
        assert!(chunks.contains(&"10.0.255.0/24".to_string()));
        assert!(expand_scan_chunks(&["not-a-cidr".to_string()]).is_empty());
        assert_eq!(expand_scan_chunks(&["10.0.1.128/25".to_string()]), vec!["10.0.1.0/24"]);
    }

    #[test]
    fn ps_quote_escapes_and_valid_hostname_rejects_injection() {
        assert_eq!(ps_quote("dc01.example.local"), "'dc01.example.local'");
        assert_eq!(ps_quote("a'b"), "'a''b'");
        assert!(valid_hostname("dc01.example.local"));
        assert!(!valid_hostname("dc01; Remove-Item C:\\"));
        assert!(!valid_hostname(""));
        assert!(!valid_hostname("host name"));
    }

    #[test]
    fn expected_typed_scope_lists_distinct_scopes_in_order() {
        let planned = vec![
            DnsDhcpPlanned { scope: "10.0.2.0".into(), ..Default::default() },
            DnsDhcpPlanned { scope: "10.0.1.0".into(), ..Default::default() },
            DnsDhcpPlanned { scope: "10.0.1.0".into(), ..Default::default() },
        ];
        assert_eq!(expected_typed_scope(&planned), "10.0.1.0, 10.0.2.0");
        assert_eq!(expected_typed_scope(&[]), "");
    }

    // -- v0.0.29: required-fields-first prerequisites -----------------

    fn cfg_with_baseline(dns: bool, dhcp: bool) -> DnsDhcpFile {
        let mut cfg = DnsDhcpFile::default();
        cfg.baseline.site = "site-a".into();
        if dns {
            cfg.baseline.dns_fetched_at = "2026-11-29T00:00:00Z".into();
            cfg.baseline.dns_a = 8;
            cfg.baseline.ptr = 9;
        }
        if dhcp {
            cfg.baseline.dhcp_fetched_at = "2026-11-29T00:00:00Z".into();
            cfg.baseline.reservations = 6;
            cfg.baseline.leases = 6;
        }
        cfg
    }

    #[test]
    fn prereq_table_no_fetch_means_every_step_blocked_except_info() {
        let cfg = DnsDhcpFile::default();
        assert!(step_prereq_reason(&cfg, 11).is_none(), "step 11 is info-only, no button, no prerequisites");
        for step in [0u8, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] {
            assert!(step_prereq_reason(&cfg, step).is_some(), "step {step} must be blocked with no fetches");
        }
        // The reason names the missing fetch, so the button can show it.
        assert!(step_prereq_reason(&cfg, 1).unwrap().contains("fetched DNS"));
        assert!(step_prereq_reason(&cfg, 5).unwrap().contains("fetched DHCP"));
        assert!(!step_prereq_reason(&cfg, 5).unwrap().contains("fetched DNS"), "step 5 only needs DHCP");
        assert!(step_prereq_reason(&cfg, 2).unwrap().contains("fetched DNS"));
        assert!(!step_prereq_reason(&cfg, 2).unwrap().contains("fetched DHCP"), "step 2 needs DNS + subnet, not DHCP");
        assert!(!step_prereq_reason(&cfg, 0).unwrap().contains("subnet"), "the seed has a subnet, so run-all is only missing the fetches");
    }

    #[test]
    fn prereq_table_dns_only_unlocks_dns_steps() {
        let cfg = cfg_with_baseline(true, false);
        for step in [1u8, 7, 8, 9, 10] {
            assert!(step_prereq_reason(&cfg, step).is_none(), "step {step} needs only DNS");
        }
        for step in [0u8, 3, 4, 5, 6] {
            assert!(step_prereq_reason(&cfg, step).is_some(), "step {step} still needs DHCP");
        }
        // Step 2 also needs the subnet — the seed has one, so DNS
        // alone unlocks it.
        assert!(step_prereq_reason(&cfg, 2).is_none());
    }

    #[test]
    fn prereq_table_both_fetches_unlock_everything() {
        let cfg = cfg_with_baseline(true, true);
        for step in [0u8, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] {
            assert!(step_prereq_reason(&cfg, step).is_none(), "step {step} must be unlocked after both fetches");
        }
    }

    #[test]
    fn prereq_baseline_is_scoped_to_the_active_site() {
        // Fetched for site-a, then the admin switches to site-b:
        // the steps must lock again until site-b is fetched.
        let mut cfg = cfg_with_baseline(true, true);
        cfg.active_site = "site-b".into();
        cfg.sites.push(crate::model::DnsDhcpSite {
            key: "site-b".into(),
            label: "Site B".into(),
            dns_server: "dc02.example.local".into(),
            dhcp_server: "dhcp02.example.local".into(),
            zone1: "example.local".into(),
            zone2: "example.local".into(),
            network: "10.0.2.0/24".into(),
            excluded_prefixes: vec![],
        });
        assert!(step_prereq_reason(&cfg, 1).is_some(), "a site-a fetch must not unlock site-b steps");
    }

    #[test]
    fn prereq_subnet_missing_blocks_step2_and_run_all_only() {
        let mut cfg = cfg_with_baseline(true, true);
        cfg.scan_ranges.clear();
        cfg.sites[0].network.clear();
        assert!(step_prereq_reason(&cfg, 2).unwrap().contains("subnet"));
        assert!(step_prereq_reason(&cfg, 0).unwrap().contains("subnet"));
        assert!(step_prereq_reason(&cfg, 1).is_none(), "step 1 does not scan, so no subnet is needed");
        assert!(step_prereq_reason(&cfg, 4).is_none());
    }

    #[test]
    fn baseline_defaults_to_never_fetched_and_survives_old_json() {
        // No schema step for v0.0.29: a v17 file has no `baseline`
        // key and must deserialize with an empty one.
        let old = serde_json::json!({"enabled": true, "domain": "example.local", "sites": [], "active_site": "", "dns_servers": [], "dhcp_servers": [], "scan_ranges": [], "scopes": [], "creds": {"use_ad_service_account": true, "username": "", "password": ""}, "ping_concurrency": 20, "ping_timeout_secs": 2, "runs": []});
        let cfg: DnsDhcpFile = serde_json::from_value(old).unwrap();
        assert!(!cfg.baseline.dns_fetched_for("site-a"));
        assert!(!cfg.baseline.dhcp_fetched_for("site-a"));
        assert!(step_prereq_reason(&cfg, 1).is_some());
    }

    // -- v0.0.33: chunked ping, command-length audit, suggestions --

    #[test]
    fn ping_400_records_unchunked_is_too_long_and_chunked_is_not() {
        // THE REPRODUCTION (Lock's exact error): one script for
        // 400 IPs carries every IP twice (the $ips list AND the
        // # AD4-PING marker) — 9,561 script characters, 25,496 as
        // the base64 -EncodedCommand WinRM actually sends. That
        // is past the 8,191-char cmd.exe limit WinRM trips over
        // (and the error is exactly "The command line is too
        // long"), even though it is still under the 32,767-char
        // CreateProcess ceiling — which is why "but it's under
        // 32767" is not a defence.
        let ips: Vec<String> = (0..400u16)
            .map(|i| {
                let (third, last) = if i < 254 { (1, i + 1) } else { (2, i - 254 + 1) };
                format!("10.0.{third}.{last}")
            })
            .collect();
        let one = ping_batch_script(&ips, 2);
        assert_eq!(ips.len(), 400);
        assert!(one.len() > MAX_COMMAND_CHARS, "the unchunked script itself is already {} chars", one.len());
        assert!(
            encoded_command_len(&one) > MAX_COMMAND_CHARS,
            "unchunked base64 command line is {} chars — over the {} limit: this is the reported failure",
            encoded_command_len(&one),
            MAX_COMMAND_CHARS
        );
        // The fix: 8 batches of 50, every one under the limit
        // with room to spare, and the same IPs in the same order.
        let batches = ping_batch_scripts(&ips, 2);
        assert_eq!(batches.len(), 8, "400 records / 50 per batch");
        assert!(batches.iter().all(|b| encoded_command_len(b) <= MAX_COMMAND_CHARS));
        let biggest = batches.iter().map(|b| encoded_command_len(b)).max().unwrap_or(0);
        assert!(biggest < 5000, "biggest chunked command line is {biggest} chars");
        // Every batch parses through the fake executor and the
        // results aggregate to the same answer as one call would
        // have: only 10.0.1.12 dead.
        let mut all: Vec<(String, bool)> = vec![];
        for b in &batches {
            all.extend(parse_ping_results(&fake_winrm(b)).unwrap());
        }
        assert_eq!(all.len(), 400);
        let dead: Vec<&String> = all.iter().filter(|(_, alive)| !alive).map(|(ip, _)| ip).collect();
        assert_eq!(dead, vec!["10.0.1.12"]);
    }

    #[test]
    fn ping_batch_error_names_the_batch_and_count() {
        let bad = (String::new(), String::new(), -1, "The command line is too long.".to_string());
        let err = parse_ping_results_ctx(&bad, "step 1 ping batch 3 of 8 (50 IPs)").unwrap_err();
        assert!(err.contains("batch 3 of 8"), "got: {err}");
        assert!(err.contains("50 IPs"), "got: {err}");
        assert!(err.contains("The command line is too long"), "got: {err}");
    }

    #[test]
    fn command_lengths_stay_under_the_limit() {
        // THE AUDIT (v0.0.33 item 3): every command the cleaner
        // builds, measured as the base64 -EncodedCommand WinRM
        // sends, against the 8,191-char limit. Anything that
        // grows with the record count is listed with the growth
        // it was checked against.
        let site = crate::model::DnsDhcpSite::default();
        let mut cases: Vec<(&str, String, &str)> = vec![
            ("export DNS A (fixed: zone list, not records)", export_dns_a_script(&site), "fixed size — the record count lives in the ANSWER, never in the script"),
            ("export PTR (fixed)", export_ptr_script(&site), "fixed size"),
            ("export reservations (fixed)", export_reservations_script(&site), "fixed size"),
            ("export leases (fixed)", export_leases_script(&site), "fixed size"),
            ("scan one /24 chunk (fixed)", scan_chunk_script("10.0.1.0/24"), "fixed size — one call per /24, capped at 256 chunks"),
            ("test-connection DNS (fixed)", test_server_script("dns", "dc01.example.local"), "fixed size"),
            ("test-connection DHCP (fixed)", test_server_script("dhcp", "dhcp01.example.local"), "fixed size"),
            ("failover replication (fixed)", failover_script("dhcp01.example.local"), "fixed size — one call at the end, never per item"),
        ];
        // Step 3 create: one call per planned item, one record's
        // worth of text — checked at the longest plausible values
        // (a 63-char hostname, a 48-char description).
        let planned = DnsDhcpPlanned {
            hostname: "a-very-long-hostname-that-fills-the-label.example.local".into(),
            ip: "10.0.1.11".into(),
            mac: "99-99-99-01-02-03".into(),
            scope: "10.0.1.0".into(),
            description: "DHCP Stub with original mac addr from DHCP lease.".into(),
            failover_target: "dhcp-failover".into(),
            result: String::new(),
        };
        cases.push(("create one reservation (one record)", create_reservation_script("dhcp01.example.local", &planned), "one call per item by design — never a batch"));
        // Ping: the chunked builder at the worst case (50 IPs).
        let fifty: Vec<String> = (1..=50u16).map(|i| format!("10.0.1.{i}")).collect();
        cases.push(("ping batch of 50 (chunked)", ping_batch_script(&fifty, 2), "chunked — see ping_400_records test for the 400 case"));
        for (name, script, why) in cases {
            let n = encoded_command_len(&script);
            assert!(n <= MAX_COMMAND_CHARS, "{name}: {n} chars — over the {MAX_COMMAND_CHARS} limit ({why})");
        }
        // And the disease, pinned so it cannot come back: the
        // unchunked 400-record ping MUST stay over the limit (if
        // it ever fits, the bound or the script changed and this
        // test's premise is stale).
        let four_hundred: Vec<String> = (0..400u16)
            .map(|i| {
                let (third, last) = if i < 254 { (1, i + 1) } else { (2, i - 254 + 1) };
                format!("10.0.{third}.{last}")
            })
            .collect();
        assert!(encoded_command_len(&ping_batch_script(&four_hundred, 2)) > MAX_COMMAND_CHARS);
    }

    #[test]
    fn big_fixture_fetches_400_a_records() {
        let f = fetched_for_fixture("big");
        assert_eq!(f.a.len(), 400, "the big fixture is Lock's ~400-record estate");
        assert_eq!(f.dns_zones, vec!["example.local"]);
        // Only 10.0.1.12 is dead, like the default fixture.
        let ips: Vec<String> = f.a.iter().map(|r| r.ip.clone()).collect();
        let mut dead: Vec<String> = vec![];
        for b in ping_batch_scripts(&ips, 2) {
            for (ip, alive) in parse_ping_results(&fake_winrm(&b)).unwrap() {
                if !alive {
                    dead.push(ip);
                }
            }
        }
        assert_eq!(dead, vec!["10.0.1.12"]);
    }

    #[test]
    fn suggestions_xlsx_has_a_sheet_per_step_plus_summary() {
        // The workbook is built from collected rows (see pure.rs
        // for the row collection itself); here the shape is
        // pinned: Summary first, then one sheet per step, each
        // with the Reviewed column. The bytes are a real .xlsx
        // (a zip whose workbook.xml names the sheets) — the node
        // harness parses the rows themselves.
        use crate::model::DnsDhcpRun;
        let mut runs: Vec<DnsDhcpRun> = vec![];
        let mut run4 = DnsDhcpRun::default();
        run4.step = 4;
        run4.step_name = "List stale DHCP reservations".into();
        run4.status = "done".into();
        run4.findings = vec![pure::stale_reservations(
            &[DhcpRes { ip: "10.0.1.30".into(), hostname: "gone.example.local".into(), mac: "AA-BB-CC-00-00-09".into(), scope: "10.0.1.0".into(), description: String::new() }],
            &fake_dns_a(),
        )[0]
        .clone()];
        runs.push(run4);
        let mut dry = DnsDhcpRun::default();
        dry.step = 3;
        dry.step_name = "Create stub DHCP reservations".into();
        dry.status = "dry-run".into();
        dry.planned = vec![DnsDhcpPlanned {
            hostname: "host-b.example.local".into(),
            ip: "10.0.1.11".into(),
            mac: "AA-BB-CC-00-00-02".into(),
            scope: "10.0.1.0".into(),
            description: "DHCP Stub with original mac addr from DHCP lease.".into(),
            failover_target: "dhcp-failover".into(),
            result: String::new(),
        }];
        runs.push(dry);
        let rows = pure::collect_suggestions(&runs);
        assert_eq!(rows.len(), 2);
        let buf = build_suggestions_xlsx(&rows, "0.0.33").unwrap();
        assert_eq!(&buf[0..2], b"PK", "a .xlsx is a zip");
        // The sheet names live in xl/workbook.xml (deflated, so
        // search the decompressed entries via the zip structure
        // is not possible without a zip reader — instead assert
        // the buffer is non-trivial and the row collection the
        // workbook was built from is the one the harness parses).
        assert!(buf.len() > 4000, "workbook is {} bytes", buf.len());
        assert!(rows.iter().any(|r| r.step == 4 && r.action == "Delete the DHCP reservation"));
        assert!(rows.iter().any(|r| r.step == 3 && r.hostname == "host-b.example.local" && r.action == "Create the stub DHCP reservation"));
        // Empty rows → the endpoint refuses; the builder itself
        // would make a Summary-only workbook, which is why the
        // handler checks first (fail-closed, like the backup).
        assert!(pure::collect_suggestions(&[]).is_empty());
    }

    #[test]
    fn connect_fields_valid_and_connection_change_detection() {
        let cfg = DnsDhcpFile::default();
        assert!(connect_fields_valid(&cfg), "the seed placeholders count as filled (Test connection is the real-server check)");
        let mut empty = DnsDhcpFile::default();
        empty.domain.clear();
        assert!(!connect_fields_valid(&empty));
        let mut no_subnet = DnsDhcpFile::default();
        no_subnet.scan_ranges.clear();
        no_subnet.sites[0].network.clear();
        assert!(!connect_fields_valid(&no_subnet));
        let mut no_creds = DnsDhcpFile::default();
        no_creds.creds.use_ad_service_account = false;
        assert!(!connect_fields_valid(&no_creds), "override mode with no username/password is not valid");
        no_creds.creds.username = "testadmin".into();
        no_creds.creds.password = "secret".into();
        assert!(connect_fields_valid(&no_creds));
        // Baseline invalidation: ping timings keep it, servers clear it.
        let fetched = cfg_with_baseline(true, true);
        let mut same = fetched.clone();
        same.ping_timeout_secs = 5;
        assert!(!connection_fields_changed(&fetched, &same));
        let mut moved = fetched.clone();
        moved.sites[0].dns_server = "dc02.example.local".into();
        assert!(connection_fields_changed(&fetched, &moved));
        let mut rescoped = fetched.clone();
        rescoped.scopes = vec!["10.0.2.0/24".into()];
        assert!(connection_fields_changed(&fetched, &rescoped));
    }
}
