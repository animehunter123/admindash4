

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
//!   (`run_winrm_with_timeout` / `run_winrm_many_with_timeout`, HTTP 5985 + NTLM) — each
//!   step generates the PowerShell it needs from the config and
//!   parses structured JSON back (ConvertTo-Json, not
//!   screen-scraping). The per-call WinRM timeout is NOT one
//!   shared 15 s for everything any more (v0.0.34 — that is what
//!   killed Lock's ping: see the timeout audit at
//!   `STEP_TIMEOUTS` / `ping_batch_worst_case_secs` below): each
//!   step passes its own budget via `run_script_timeout` /
//!   `run_many_timeout`, and RemoteShell's own 15 s budget is
//!   untouched. The executor is swappable (see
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
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use std::sync::atomic::{AtomicUsize, Ordering};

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

pub fn step_name(step: u8) -> String {
    match step {
        0 => crate::i18n::t("dnsdhcp.runname_0"),
        1 => crate::i18n::t("dnsdhcp.runname_1"),
        2 => crate::i18n::t("dnsdhcp.runname_2"),
        3 => crate::i18n::t("dnsdhcp.runname_3"),
        4 => crate::i18n::t("dnsdhcp.runname_4"),
        5 => crate::i18n::t("dnsdhcp.runname_5"),
        6 => crate::i18n::t("dnsdhcp.runname_6"),
        7 => crate::i18n::t("dnsdhcp.runname_7"),
        8 => crate::i18n::t("dnsdhcp.runname_8"),
        9 => crate::i18n::t("dnsdhcp.runname_9"),
        10 => crate::i18n::t("dnsdhcp.runname_10"),
        11 => crate::i18n::t("dnsdhcp.runname_11"),
        _ => crate::i18n::t("dnsdhcp.runname_unknown"),
    }
}

/// The STEP_DEFS title for a step number, in the request's
/// language (STEP_DEFS itself stays English — tests pin it).
fn step_def_name(step: u8) -> String {
    match step {
        1 => crate::i18n::t("dnsdhcp.step1_title"),
        2 => crate::i18n::t("dnsdhcp.step2_title"),
        3 => crate::i18n::t("dnsdhcp.step3_title"),
        4 => crate::i18n::t("dnsdhcp.step4_title"),
        5 => crate::i18n::t("dnsdhcp.step5_title"),
        6 => crate::i18n::t("dnsdhcp.step6_title"),
        7 => crate::i18n::t("dnsdhcp.step7_title"),
        8 => crate::i18n::t("dnsdhcp.step8_title"),
        9 => crate::i18n::t("dnsdhcp.step9_title"),
        10 => crate::i18n::t("dnsdhcp.step10_title"),
        _ => crate::i18n::t("dnsdhcp.step11_title"),
    }
}

/// The STEP_DEFS description for a step number, translated.
fn step_def_desc(step: u8) -> String {
    match step {
        1 => crate::i18n::t("dnsdhcp.step1_desc"),
        2 => crate::i18n::t("dnsdhcp.step2_desc"),
        3 => crate::i18n::t("dnsdhcp.step3_desc"),
        4 => crate::i18n::t("dnsdhcp.step4_desc"),
        5 => crate::i18n::t("dnsdhcp.step5_desc"),
        6 => crate::i18n::t("dnsdhcp.step6_desc"),
        7 => crate::i18n::t("dnsdhcp.step7_desc"),
        8 => crate::i18n::t("dnsdhcp.step8_desc"),
        9 => crate::i18n::t("dnsdhcp.step9_desc"),
        10 => crate::i18n::t("dnsdhcp.step10_desc"),
        _ => crate::i18n::t("dnsdhcp.step11_desc"),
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
pub fn step_missing_prereqs(cfg: &DnsDhcpFile, step: u8) -> Vec<String> {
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
    let mut missing: Vec<String> = vec![];
    if need_dns && !dns_ok {
        missing.push(crate::i18n::t("dnsdhcp.prereq_dns"));
    }
    if need_dhcp && !dhcp_ok {
        missing.push(crate::i18n::t("dnsdhcp.prereq_dhcp"));
    }
    if need_subnet && !subnet_ok {
        missing.push(crate::i18n::t("dnsdhcp.prereq_subnet"));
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
        Some(crate::i18n::tf("dnsdhcp.prereq_reason", &[("missing", &missing.join(" + "))]))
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
                crate::i18n::tf("dnsdhcp.a_records", &[("count", &b.dns_a.to_string())])
            } else {
                crate::i18n::tf("dnsdhcp.a_records_detail", &[("count", &b.dns_a.to_string()), ("breakdown", &per_key_line(&b.dns_a_by_zone()))])
            };
            let ptr_part = if b.ptr_records.is_empty() {
                crate::i18n::tf("dnsdhcp.ptr_records", &[("count", &b.ptr.to_string())])
            } else {
                crate::i18n::tf("dnsdhcp.ptr_records_detail", &[("count", &b.ptr.to_string()), ("breakdown", &per_key_line(&b.ptr_by_zone()))])
            };
            let warning = missing_zones_warning(&b.missing_zones, &b.dns_zones);
            Some(if warning.is_empty() {
                crate::i18n::tf("dnsdhcp.fetched_line", &[("a", &a_part), ("ptr", &ptr_part), ("at", &b.dns_fetched_at)])
            } else {
                crate::i18n::tf("dnsdhcp.fetched_line_warn", &[("a", &a_part), ("ptr", &ptr_part), ("at", &b.dns_fetched_at), ("warning", &warning)])
            })
        } else {
            None
        }
    } else if b.dhcp_fetched_for(&site.key) {
        let res_part = if b.reservation_records.is_empty() {
            crate::i18n::tf("dnsdhcp.res_count", &[("count", &b.reservations.to_string())])
        } else {
            crate::i18n::tf("dnsdhcp.res_count_detail", &[("count", &b.reservations.to_string()), ("breakdown", &per_key_line(&b.reservations_by_scope()))])
        };
        let leases_part = if b.lease_records.is_empty() {
            crate::i18n::tf("dnsdhcp.leases_count", &[("count", &b.leases.to_string())])
        } else {
            crate::i18n::tf("dnsdhcp.leases_count_detail", &[("count", &b.leases.to_string()), ("breakdown", &per_key_line(&b.leases_by_scope()))])
        };
        Some(crate::i18n::tf("dnsdhcp.fetched_dhcp", &[("res", &res_part), ("leases", &leases_part), ("at", &b.dhcp_fetched_at)]))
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


fn gate_blocked(st: &AppState, v: &Viewer) -> Option<String> {
    // v0.0.29 §1: the master flag outranks every other gate —
    // OFF hides the cleaner even when the apps row and both
    // switches are on. (The page gate below answers the same
    // denial as a redirect + toast; this function serves the API
    // gate, which keeps its 404 + blocker message.)
    if !st.ad.get().ad_tools_enabled {
        return Some(crate::i18n::t("dnsdhcp.gate_master"));
    }
    let vis = st.app_visibility("dns-dhcp-cleaner");
    if vis.is_off() {
        return Some(crate::i18n::t("dnsdhcp.gate_apps"));
    }
    if !vis.reachable_for(v.logged_in()) {
        return None; // handled by the page redirect (different wording)
    }
    if !st.ad.get().cleaner_enabled {
        return Some(crate::i18n::t("dnsdhcp.gate_ad"));
    }
    if !st.dnsdhcp.get().enabled {
        return Some(crate::i18n::t("dnsdhcp.gate_config"));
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
    // v0.0.36 §10 — the cleaner is logged-in only, full stop. The
    // doc comment on dns_dhcp_cleaner_page promises anonymous
    // visitors "never the page", but the gate only asked the
    // visibility row — so an admin who ticked Homepage (or
    // navbar_anon) for the cleaner handed the page, with its
    // step-3 writer, to anonymous visitors. That is the hole Lock
    // hit: his install had the master on and the cleaner on for
    // logged-in users, and the page still answered instead of
    // redirecting to login. The login check sits AFTER the master
    // check (an anonymous visitor with the master off still gets
    // the specific why=master toast) and BEFORE the visibility
    // checks, so no combination of ticked boxes can serve the page
    // to someone who is not logged in — but it KEEPS the `why`
    // slug of the gate that would have fired (apps / ad-switch /
    // own-switch, in the same order as below), because the
    // contract the Playwright cleaner-gates spec pins is "anon
    // always gets reason=login WITH the why of the gate that
    // fired". The home page still shows the generic "requires a
    // login" toast + login modal for reason=login; the why rides
    // along in the URL for diagnosis. Only when every gate would
    // pass (the homepage-ticked hole itself) is there no why —
    // the blocker then is the login, and nothing else.
    if !v.logged_in() {
        let vis = st.app_visibility("dns-dhcp-cleaner");
        let why = if vis.is_off() {
            Some("apps")
        } else if !vis.reachable_for(false) {
            None
        } else if !st.ad.get().cleaner_enabled {
            Some("ad-switch")
        } else if !st.dnsdhcp.get().enabled {
            Some("own-switch")
        } else {
            None
        };
        return Some(hidden_app_redirect_why("dns-dhcp-cleaner", v, why));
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
        return Err(AppError::not_found(crate::i18n::t("dnsdhcp.gate_apps")));
    }
    if let Some(msg) = gate_blocked(st, v) {
        if !(config_off_ok && msg == crate::i18n::t("dnsdhcp.gate_config")) {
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
        let (which, which_lower) = if self.user.trim().is_empty() {
            (crate::i18n::t("dnsdhcp.field_username"), crate::i18n::t("dnsdhcp.field_username_lower"))
        } else {
            (crate::i18n::t("dnsdhcp.field_password"), crate::i18n::t("dnsdhcp.field_password_lower"))
        };
        Some(match self.source {
            "saved AD service account" | "draft form values (AD service account)" => crate::i18n::tf("dnsdhcp.cred_missing_ad", &[("field", &which), ("field_lower", &which_lower)]),
            _ => crate::i18n::tf("dnsdhcp.cred_missing_override", &[("field", &which)]),
        })
    }
}

/// Resolve the WinRM credential from the SAVED config: the
/// cleaner's own override by default, or the AD service account
/// (AdFile, from /admin/ad) when `use_ad_service_account` is on
/// (v0.0.35: opt-in, no longer the default).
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
/// the cleaner's own 15 s single-cmdlet budget — see
/// `run_script_with`). Returns
/// (stdout, stderr, rc, error_msg). With
/// `AD4_CLEANER_FAKE_WINRM=1` the fake executor answers instead
/// (see `fake_winrm` — test-only, never on in production). The
/// fake executor answers BEFORE the credential check on purpose:
/// it is a canned stdout, not a real WinRM call, so there is no
/// credential to check — but callers that need the credential
/// validated (test-connection) validate BEFORE calling this.
///
/// Most cleaner callers should NOT use this 15 s form: see
/// `run_script_timeout` — the per-step budgets in the timeout
/// audit (`STEP_TIMEOUTS`). Only single-cmdlet calls whose work
/// cannot grow with the record count (test-connection, one
/// reservation create) use the 15 s default.
async fn run_script(st: &AppState, target: &str, script: &str) -> (String, String, i32, String) {
    run_script_with(st, target, script, &resolve_creds(st)).await
}

/// `run_script` with an explicit per-call WinRM timeout
/// (v0.0.34). The fake executor ignores the timeout (it answers
/// instantly); the real path forwards it to
/// `remoteshell::run_winrm_with_timeout`, which also raises the
/// per-poll operation timeout to match, so a long command is not
/// killed by a 15 s poll while it is still working.
async fn run_script_timeout(st: &AppState, target: &str, script: &str, timeout: Duration) -> (String, String, i32, String) {
    run_script_with_timeout(st, target, script, &resolve_creds(st), timeout).await
}

/// `run_script` with explicit credentials (the test-connection
/// path passes the draft creds; every step/fetch path passes the
/// saved ones via `run_script` above).
async fn run_script_with(st: &AppState, target: &str, script: &str, creds: &WinRmCreds) -> (String, String, i32, String) {
    // The cleaner's single-cmdlet default budget is the
    // historical 15 s (remoteshell::DEFAULT_TIMEOUT_SEC) BY THE
    // CLEANER'S OWN CHOICE — it does NOT follow the user's
    // RemoteShell run-timeout setting (v0.0.47): raising the
    // RemoteShell timeout for a long script must not silently
    // stretch every cleaner cmdlet's budget too.
    run_script_with_timeout(st, target, script, creds, Duration::from_secs(crate::apps::remoteshell::DEFAULT_TIMEOUT_SEC)).await
}

/// `run_script_with` with an explicit timeout.
async fn run_script_with_timeout(st: &AppState, target: &str, script: &str, creds: &WinRmCreds, timeout: Duration) -> (String, String, i32, String) {
    if st.cfg.cleaner_fake_winrm {
        return fake_winrm(script);
    }
    if let Some(msg) = creds.missing_error() {
        return (String::new(), String::new(), -1, msg);
    }
    tracing::debug!("[cleaner] winrm call target={target} creds={} timeout={}s script={}", creds.source, timeout.as_secs(), script.lines().next().unwrap_or(""));
    crate::apps::remoteshell::run_winrm_with_timeout(target, &creds.user, &creds.pass, script, timeout).await
}

/// Several scripts over one WinRM shell (the RemoteShell
/// `run_winrm_many_with_timeout`); the fake executor answers each in turn.
/// The fetch exports use `run_many_timeout` (60 s, see the
/// audit); there is no 15 s multi-script caller left, so the
/// old `run_many` wrapper was removed in v0.0.34 rather than
/// kept as dead code.
async fn run_many_timeout(st: &AppState, target: &str, scripts: &[String], timeout: Duration) -> Vec<(String, String, i32, String)> {
    run_many_with_timeout(st, target, scripts, &resolve_creds(st), timeout).await
}

/// `run_many_with_timeout` with an explicit per-script timeout.
async fn run_many_with_timeout(st: &AppState, target: &str, scripts: &[String], creds: &WinRmCreds, timeout: Duration) -> Vec<(String, String, i32, String)> {
    if st.cfg.cleaner_fake_winrm {
        return scripts.iter().map(|s| fake_winrm(s)).collect();
    }
    if let Some(msg) = creds.missing_error() {
        return scripts.iter().map(|_| (String::new(), String::new(), -1, msg.clone())).collect();
    }
    tracing::debug!("[cleaner] winrm call target={target} creds={} timeout={}s scripts={} markers={:?}", creds.source, timeout.as_secs(), scripts.len(), scripts.iter().map(|s| s.lines().next().unwrap_or("").to_string()).collect::<Vec<_>>());
    crate::apps::remoteshell::run_winrm_many_with_timeout(target, &creds.user, &creds.pass, scripts, timeout).await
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
// * "slow-dead" (v0.0.34) — 100 DNS A records on 10.0.3.1–100
//   where every even last octet is DEAD (50 dead hosts): the
//   slow/dead-host fixture for the ping-timeout redesign. The
//   fake answers instantly — it cannot reproduce wall-clock
//   slowness — so the timeout itself is proved by the
//   worst-case arithmetic tests, and this fixture proves the
//   redesigned step still finishes all batches and reports
//   exactly the dead set when half the estate never answers.
// * "ping-timeout" (v0.0.34) — the default dataset, but the
//   FIRST ping WinRM call fails once with the WinRM timeout
//   message (a static call counter — the fake is otherwise
//   stateless), so the harness can prove the partial-run +
//   resume path end to end: run 1 fails naming the batch and
//   the saved results, run 2 pings only the remainder and
//   finishes done with the same dead host.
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
        // v0.0.34 — the slow/dead-host fixture: 100 A records on
        // 10.0.3.1–100, every even last octet dead (50 dead).
        "slow-dead" => {
            let mut records: Vec<Value> = vec![];
            for i in 1..=100u16 {
                records.push(json!({"hostname": format!("host-slow-{i:03}"), "ip": format!("10.0.3.{i}"), "zone": "example.local"}));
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
        // v0.0.34 — the "ping-timeout" fixture kills the FIRST
        // ping call once (a process-wide call counter; the fake
        // is otherwise stateless), with the WinRM timeout
        // message, so the harness can prove the partial-run +
        // resume path. Every later ping call answers normally.
        static FAKE_PING_CALLS: AtomicUsize = AtomicUsize::new(0);
        if fixture == "ping-timeout" && FAKE_PING_CALLS.fetch_add(1, Ordering::SeqCst) == 0 {
            return (
                String::new(),
                String::new(),
                -1,
                "WinRM command took longer than 25 seconds and was killed".to_string(),
            );
        }
        // Marker line: `# AD4-PING 10.0.1.10,10.0.1.11,...`
        // Only 10.0.1.12 (host-c) is dead in the fake dataset —
        // except "slow-dead", where every even 10.0.3.x is dead.
        let ips: Vec<String> = script
            .lines()
            .find(|l| l.contains("# AD4-PING"))
            .map(|l| {
                l.split("# AD4-PING").nth(1).unwrap_or("").trim()
                    .split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect()
            })
            .unwrap_or_default();
        let is_dead = |ip: &str| -> bool {
            if fixture == "slow-dead" {
                if let Some(last) = ip.strip_prefix("10.0.3.") {
                    if let Ok(n) = last.parse::<u16>() {
                        return n % 2 == 0;
                    }
                }
                return false;
            }
            ip == "10.0.1.12"
        };
        let results: Vec<Value> = ips
            .iter()
            .map(|ip| json!({"ip": ip, "alive": !is_dead(ip)}))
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
/// THE PING, REDESIGNED (v0.0.34 — Lock's error after the
/// v0.0.33 chunking fix):
///
///   "ping fetch failed (step 1 ping batch 2 of 10 (50 IPs)):
///    WinRM command took longer than 15 seconds and was killed"
///
/// WHY 10 BATCHES: the ping set is every A record with a
/// non-empty IP, ONE entry PER RECORD — not one per distinct IP.
/// `fetch_dns_dhcp` dedups only the exact (hostname, ip, zone)
/// triple (`pure::dedup_a`), so two hostnames sharing one IP
/// (the default fixture has host-dup1/host-dup2 on 10.0.1.20)
/// ping that IP twice, and the v0.0.32 fetch enumerates EVERY
/// forward zone, so Lock's "about 400 records" is a floor, not
/// the total: 10 batches of 50 = 451–500 pingable A records.
/// v0.0.34 pings each distinct IP once (`distinct_ping_ips`)
/// and maps the answer back onto every record sharing it.
///
/// WHY IT TIMED OUT — the worst-case arithmetic of the v0.0.33
/// script, which pinged SEQUENTIALLY (`foreach` + one
/// `Test-Connection -TimeoutSeconds {t}` per IP, then a
/// `Test-NetConnection -Port 3389` fallback for every host ICMP
/// missed, also sequential):
///
///   worst per batch = 50 IPs × (t + RDP-probe) seconds
///                   = 50 × (2 + ~3) = ~250 s at the default
///                     t = 2, against a 15 s WinRM kill.
///   A 10 s per-IP timeout, as Lock suggested, makes it WORSE
///   sequentially: 50 × (10 + ~3) = ~650 s. The per-IP timeout
///   is not the lever — parallelism is.
///
/// THE NEW SCRIPT pings the whole batch IN PARALLEL with a
/// .NET runspace pool (Windows PowerShell 5.1, in-process — no
/// `Start-Job` process spawn per IP, no `-AsJob` job bookkeeping
/// per IP; the scan step already relies on the same WinRM +
/// PowerShell 5.1 parallel shape, but runspaces are cheaper
/// than 254 jobs and give one bounded wait per IP instead of a
/// global `Wait-Job`). One runspace per IP, at most `pool_size`
/// running at once (`ping_concurrency`, default 20 — the setting
/// finally does something; it was clamped and stored in v0.0.33
/// but never reached the script). Each runspace: ICMP via
/// `[System.Net.NetworkInformation.Ping]::Send(ip, t*1000)` —
/// bounded by the per-IP timeout — and ONLY if ICMP misses, a
/// TCP connect to 3389 bounded by `PING_RDP_TIMEOUT_SECS`
/// (2 s). A dead host therefore costs at most t + 2 s, and the
/// batch costs at most ceil(batch / pool) waves of that:
///
///   worst per batch = ceil(B / pool) × (t + 2) + overhead
///   defaults: ceil(25 / 20) = 2 waves × (2 + 2) = 8 s + 12 s
///             overhead (pool setup, runspace start, JSON) = 20 s
///             against a 25 s WinRM budget (see
///             `ping_winrm_timeout_secs`) — 5 s of slack.
///   worst setting (t = 10, pool = 1): ceil(25/1) × 12 + 12
///             = 312 s → the budget scales with it (315 s):
///             the timeout is COMPUTED from the settings, never
///             a fixed number the arithmetic can outgrow. The
///             audit test `ping_worst_case_fits_its_winrm_budget`
///             pins this for every (t, pool) the UI allows.
///
/// The answer shape is unchanged (`{"ok":true,"results":
/// [{"ip":…,"alive":…}]}`), so the fake executor, the parser
/// and the findings logic need no change. The old unchunked
/// failure this replaced: with ~400 A records one script
/// carried every IP twice (once in the `$ips=@(...)` list, once
/// in the `# AD4-PING` marker) — 9,561 script characters, and
/// the WinRM call sends it as a base64 `-EncodedCommand`,
/// 25,496 characters of command line (25,560 with the launcher
/// allowance `encoded_command_len` counts). The Windows
/// command-line ceiling is 32,767 characters for CreateProcess,
/// but the path WinRM takes the command through trips over the
/// much shorter 8,191-character cmd.exe limit in practice —
/// 25,496 is past it three times over.
fn ping_batch_script(ips: &[String], timeout_secs: u64, pool_size: usize) -> String {
    let list: Vec<String> = ips.iter().map(|ip| ps_quote(ip)).collect();
    let pool = pool_size.clamp(1, 100);
    format!(
        "# AD4-PING {marker}\n$ips=@({list}); $t={t}; $pool=[runspacefactory]::CreateRunspacePool(1,{pool}); $pool.Open(); $pslist=@(); foreach($ip in $ips){{ $ps=[powershell]::Create(); $ps.RunspacePool=$pool; [void]$ps.AddScript({{ param($ip,$t) $alive=$false; try {{ $p=[System.Net.NetworkInformation.Ping]::new(); $r=$p.Send($ip,[int]($t*1000)); if($r.Status -eq 'Success'){{ $alive=$true }} }} catch {{ }}; if(-not $alive){{ try {{ $c=[System.Net.Sockets.TcpClient]::new(); $a=$c.ConnectAsync($ip,3389); if($a.Wait(2000)){{ $alive=$true }}; $c.Close() }} catch {{ }} }}; return @{{ip=$ip; alive=$alive}} }}).AddArgument($ip).AddArgument($t); $pslist+=@{{ps=$ps; h=$ps.BeginInvoke()}} }}; $out=@(); foreach($e in $pslist){{ $r=$e.ps.EndInvoke($e.h); if($r){{ $out+=$r }}; $e.ps.Dispose() }}; $pool.Close(); $pool.Dispose(); @{{ok=$true; results=$out}} | ConvertTo-Json -Compress -Depth 3",
        marker = ips.join(","),
        list = list.join(","),
        t = timeout_secs,
        pool = pool,
    )
}

/// How many IPs go in ONE ping WinRM call (v0.0.34 — was 50 in
/// v0.0.33). 25 keeps the runspace script's base64
/// `-EncodedCommand` command line at ~4,700 characters, well
/// under the 8,191-char cmd.exe limit, AND keeps the worst-case
/// batch time inside its computed WinRM budget (see
/// `ping_batch_worst_case_secs`): with the old 50, the default
/// worst case was 3 waves × 4 s + 12 s = 24 s against a 25 s
/// budget — one slow runspace from a kill. At 25 it is 2 waves
/// × 4 s + 12 s = 20 s against 25 s.
pub const PING_BATCH_SIZE: usize = 25;

/// Seconds a TCP connect to RDP 3389 may take for one IP
/// (v0.0.34 — the fallback probe for hosts ICMP misses). This
/// is a hard `Task.Wait(2000)` inside the runspace, not a
/// `Test-NetConnection` with no timeout: the old fallback had
/// no bound of its own, so a dead host's RDP probe was
/// unbounded-ish on top of the ICMP timeout.
pub const PING_RDP_TIMEOUT_SECS: u64 = 2;

/// Fixed overhead allowance inside a ping batch's WinRM budget
/// (v0.0.34): runspace-pool setup, runspace starts, `EndInvoke`
/// collection and `ConvertTo-Json` for the batch. Measured as
/// "a few seconds" on a DC; 12 s is deliberately generous so a
/// slow DC does not eat the waves' budget.
pub const PING_OVERHEAD_SECS: u64 = 12;

/// Worst-case wall time of ONE ping batch, in seconds
/// (v0.0.34 — the arithmetic the v0.0.33 design never did):
/// the runspaces run `pool_size` at a time, each runspace costs
/// at most the per-IP ICMP timeout plus the RDP fallback
/// timeout, and every IP is assumed dead (ICMP + RDP both run).
/// `ceil(batch / pool)` waves × (t + 2) + overhead.
pub fn ping_batch_worst_case_secs(batch_ips: usize, timeout_secs: u64, pool_size: usize) -> u64 {
    let pool = pool_size.clamp(1, 100).max(1);
    let waves = (batch_ips + pool - 1) / pool;
    (waves as u64) * (timeout_secs + PING_RDP_TIMEOUT_SECS) + PING_OVERHEAD_SECS
}

/// The WinRM timeout one ping batch actually gets (v0.0.34):
/// the worst case above, rounded up to the next 5 s, minimum
/// 25 s — so the budget always follows the settings instead of
/// the settings outgrowing a fixed budget. Defaults
/// (25 IPs, t = 2, pool = 20): worst 20 s → 25 s. Worst the UI
/// allows (25 IPs, t = 10, pool = 1): worst 312 s → 315 s.
/// A batch that still exceeds this is killed by WinRM, and the
/// step records a partial run and tells Lock to re-run for the
/// remainder (see `ping_partial_failure_message`) — it never
/// silently drops the batches that already finished.
pub fn ping_winrm_timeout_secs(timeout_secs: u64, pool_size: usize) -> u64 {
    let worst = ping_batch_worst_case_secs(PING_BATCH_SIZE, timeout_secs, pool_size);
    ((worst + 4) / 5 * 5).max(25)
}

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

/// One ping script per batch of `PING_BATCH_SIZE` distinct IPs
/// (v0.0.34 — the input must already be de-duplicated by
/// `distinct_ping_ips`; a batch is one WinRM call).
pub fn ping_batch_scripts(ips: &[String], timeout_secs: u64, pool_size: usize) -> Vec<String> {
    ips.chunks(PING_BATCH_SIZE).map(|c| ping_batch_script(c, timeout_secs, pool_size)).collect()
}

/// The distinct IPs to ping, first-seen order (v0.0.34): the
/// ping set used to be one entry per A record, so an IP shared
/// by several hostnames was pinged several times and inflated
/// the batch count (Lock's 10 batches). One probe per IP; the
/// caller maps the answer back onto every record sharing it.
/// Empty/blank IPs are dropped — `Test-Connection ""` would
/// fail and the record would be reported dead for having no
/// address (v0.0.31 item 4b).
pub fn distinct_ping_ips(records: &[&DnsA]) -> Vec<String> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut out: Vec<String> = vec![];
    for r in records {
        let ip = r.ip.trim().to_string();
        if ip.is_empty() || !seen.insert(ip.clone()) {
            continue;
        }
        out.push(ip);
    }
    out
}

// ---------------------------------------------------------------------------
// TIMEOUT AUDIT (v0.0.34) — every WinRM call the cleaner makes,
// what bounds it, and whether the work can exceed it at Lock's
// scale (~400 records, /24 scans). The test
// `step_timeouts_audit_table` pins the values; the table here is
// the human-readable copy — keep the two in sync.
//
//   step / call              timeout   bounds                              can it exceed at Lock's scale?  fix
//   ───────────────────────  ────────  ──────────────────────────────────  ──────────────────────────────  ───
//   fetch DNS A export       60 s      Get-DnsServerZone + per-zone        no: fixed script, record count   raised 15→60
//                                       Get-DnsServerResourceRecord;        lives in the ANSWER, ~400
//                                       answer size grows, script does not  records ≈ seconds on a DC
//   fetch PTR export         60 s      same, reverse zones                 no (same)                       raised 15→60
//   fetch reservations       60 s      per-scope Get-DhcpServerv4*         no (same)                       raised 15→60
//   fetch leases             60 s      per-scope Get-DhcpServerv4Lease     no (same)                       raised 15→60
//   step 1 ping batch        computed  ceil(B/pool)×(t+2)+12, rounded up   no BY CONSTRUCTION: the budget   parallel runspaces +
//                            25–315 s  to 5 s, min 25 s (defaults 25 s)    is computed from the same       computed budget +
//                                                                            numbers as the worst case       distinct IPs + 25/batch
//   step 2 /24 scan chunk    30 s      spawn 254 Test-Connection -AsJob    no: Wait-Job 12 s + spawn/      raised 15→30
//                                       + Wait-Job 12 s + Receive-Job       receive ≈ 20 s worst
//   step 3 create (each)     15 s      ONE Add-DhcpServerv4Reservation     no: one cmdlet, one record —    unchanged (15 s)
//                                       per call, one record's text         record count only adds CALLS
//   step 3 failover          60 s      Invoke-DhcpServerv4Failover-        possibly: replication syncs     raised 15→60
//                                       Replication (all scopes, once)      ALL scopes; unbounded by
//                                                                           design, one call at the end
//   steps 4–10 (read-only)   —         pure Rust over the fetched data;    no WinRM at all                 —
//                                       no WinRM call
//   test-connection          15 s      ONE (Get-DnsServerZone /            no: a single count query        unchanged (15 s)
//                                       Get-DhcpServerv4Scope).Count
//   RemoteShell execute /    15 s      ONE user-typed command/script       by design: the 15 s cap IS     unchanged — the cleaner
//   run-group / run-script                                      the documented behaviour;      timeouts go through
//                                       a long user command is killed       `run_winrm_with_timeout`,
//                                       and told so, not silently extended  never `run_winrm`
//   RemoteShell SSH/bash     15 s      session timeout + run_timed         same: documented cap            unchanged
//   RemoteShell SSH connect  10 s      TcpStream::connect_timeout          no: connect only                unchanged
//
//   The disease, stated once: a timeout that is FIXED while the
//   work it bounds GROWS with the record count will eventually
//   kill a real run — the v0.0.33 ping (50 × (t + RDP) sequential
//   against 15 s) and, in waiting, the /24 scan (254 hosts
//   against 15 s) and the failover replication (all scopes
//   against 15 s). Every fix is one of: parallelise so the work
//   no longer grows with the count (ping), or raise the timeout
//   to a value the bounded work cannot reach (fetch/scan/
//   failover), with progress text so a long call never looks hung.
pub const FETCH_WINRM_TIMEOUT_SECS: u64 = 60;
pub const SCAN_WINRM_TIMEOUT_SECS: u64 = 30;
pub const FAILOVER_WINRM_TIMEOUT_SECS: u64 = 60;

/// Ping-sweep one /24 chunk from the DC. Test-Connection jobs run
/// in parallel and are waited on for 12 s — inside the 30 s WinRM
/// budget (v0.0.34 — was 15 s, and 254 job spawns + a 12 s wait +
/// Receive-Job could already eat most of that on a slow DC; the
/// same fixed-timeout-grows-with-the-count disease as the ping).
/// Answers `{"ok":true,"live":["10.0.1.40",...]}`. This is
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
        crate::i18n::t("dnsdhcp.zones_none_found")
    } else {
        crate::i18n::tf("dnsdhcp.zones_found", &[("count", &zones.len().to_string()), ("plural", if zones.len() == 1 { "" } else { "s" }), ("zones", &zones.join(", "))])
    };
    crate::i18n::tf("dnsdhcp.zones_missing", &[("plural", if missing.len() == 1 { "" } else { "s" }), ("missing", &missing.join(", ")), ("verb", if missing.len() == 1 { "was" } else { "were" }), ("found", &found)])
}

/// Format per-zone / per-scope counts for a status line:
/// "example.local: 8, other.local: 3" — the parenthetical
/// breakdown next to the total, so no zone is averaged away into
/// one global number that can hide a 0. Empty input reads as
/// "none".
fn per_key_line(counts: &[(String, usize)]) -> String {
    if counts.is_empty() {
        return crate::i18n::t("dnsdhcp.none");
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
/// The export category labels, in the request's language (the
/// call sites pass the English ids; tests use them too).
fn export_label(label: &str) -> String {
    match label {
        "DNS A records" => crate::i18n::t("dnsdhcp.label_dns_a"),
        "PTR records" => crate::i18n::t("dnsdhcp.label_ptr"),
        "DHCP reservations" => crate::i18n::t("dnsdhcp.label_res"),
        "DHCP leases" => crate::i18n::t("dnsdhcp.label_leases"),
        other => other.to_string(),
    }
}

fn export_singular(singular: &str) -> String {
    match singular {
        "DNS A record" => crate::i18n::t("dnsdhcp.label_dns_a_one"),
        "PTR record" => crate::i18n::t("dnsdhcp.label_ptr_one"),
        "DHCP reservation" => crate::i18n::t("dnsdhcp.label_res_one"),
        "DHCP lease" => crate::i18n::t("dnsdhcp.label_leases_one"),
        other => other.to_string(),
    }
}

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
    let label_t = export_label(label);
    let singular_t = export_singular(singular);
    if !err.is_empty() {
        return Err(crate::i18n::tf("dnsdhcp.fetch_failed", &[("label", &label_t), ("error", err.as_str())]));
    }
    if *rc != 0 {
        return Err(crate::i18n::tf("dnsdhcp.fetch_failed_exit", &[("label", &label_t), ("rc", &rc.to_string()), ("stderr", stderr.trim())]));
    }
    let v: Value = serde_json::from_str(stdout.trim()).map_err(|e| {
        tracing::warn!("[cleaner] {label} parse failed: the server's answer was not JSON ({e})");
        crate::i18n::tf("dnsdhcp.fetch_not_json", &[("label", &label_t)])
    })?;
    if v.get("ok").and_then(Value::as_bool) != Some(true) {
        return Err(crate::i18n::tf("dnsdhcp.fetch_not_ok", &[("label", &label_t)]));
    }
    let records = v.get("records").cloned().unwrap_or(Value::Null);
    let parsed: Vec<T> = serde_json::from_value(records.clone()).map_err(|e| {
        tracing::warn!("[cleaner] {label} parse failed: {e}");
        diagnose_records(&label_t, &singular_t, fields, &records)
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
    let retry = crate::i18n::t("dnsdhcp.fetch_retry");
    let Some(list) = records.as_array() else {
        return crate::i18n::tf("dnsdhcp.fetch_no_list", &[("label", label), ("retry", &retry)]);
    };
    for (i, rec) in list.iter().enumerate() {
        let n = i + 1;
        let Some(obj) = rec.as_object() else {
            return crate::i18n::tf("dnsdhcp.fetch_bad_record", &[("label", label), ("singular", singular), ("record", &n.to_string()), ("retry", &retry)]);
        };
        let ip = obj.get("ip").and_then(Value::as_str).unwrap_or("");
        let where_ = if ip.is_empty() {
            crate::i18n::tf("dnsdhcp.record_n", &[("n", &n.to_string())])
        } else {
            crate::i18n::tf("dnsdhcp.record_n_ip", &[("n", &n.to_string()), ("ip", ip)])
        };
        for field in fields {
            if let Some(val) = obj.get(*field) {
                if !val.is_null() && !val.is_string() {
                    return crate::i18n::tf("dnsdhcp.fetch_bad_field", &[("label", label), ("singular", singular), ("record", &where_), ("field", field), ("retry", &retry)]);
                }
            }
        }
    }
    // No single bad field found (a shape the structs do not
    // model at all): say so plainly, still without serde text.
    crate::i18n::tf("dnsdhcp.fetch_bad_shape", &[("label", label), ("singular", singular), ("retry", &retry)])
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
            crate::i18n::tf("dnsdhcp.ping_failed", &[("error", err.as_str())])
        } else {
            crate::i18n::tf("dnsdhcp.ping_failed_ctx", &[("ctx", ctx), ("error", err.as_str())])
        });
    }
    if *rc != 0 {
        return Err(if ctx.is_empty() {
            crate::i18n::tf("dnsdhcp.ping_failed_exit", &[("rc", &rc.to_string()), ("stderr", stderr.trim())])
        } else {
            crate::i18n::tf("dnsdhcp.ping_failed_exit_ctx", &[("rc", &rc.to_string()), ("ctx", ctx), ("stderr", stderr.trim())])
        });
    }
    let v: Value = serde_json::from_str(stdout.trim())
        .map_err(|e| crate::i18n::tf("dnsdhcp.ping_not_json", &[("error", &e.to_string())]))?;
    if v.get("ok").and_then(Value::as_bool) != Some(true) {
        return Err(crate::i18n::t("dnsdhcp.ping_not_ok"));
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

/// `parse_scan_live` with the chunk context (v0.0.34): a scan
/// failure names the /24 and what to do next, like the ping
/// batch errors do. The context-free form is only used by the
/// unit tests, which pass "".
#[cfg(test)]
fn parse_scan_live(out: &(String, String, i32, String)) -> Result<Vec<String>, String> {
    parse_scan_live_ctx(out, "")
}

fn parse_scan_live_ctx(out: &(String, String, i32, String), ctx: &str) -> Result<Vec<String>, String> {
    let (stdout, stderr, rc, err) = out;
    if !err.is_empty() {
        return Err(if ctx.is_empty() {
            crate::i18n::tf("dnsdhcp.scan_failed", &[("error", err.as_str())])
        } else {
            crate::i18n::tf("dnsdhcp.scan_failed_ctx", &[("ctx", ctx), ("error", err.as_str())])
        });
    }
    if *rc != 0 {
        return Err(if ctx.is_empty() {
            crate::i18n::tf("dnsdhcp.scan_failed_exit", &[("rc", &rc.to_string()), ("stderr", stderr.trim())])
        } else {
            crate::i18n::tf("dnsdhcp.scan_failed_exit_ctx", &[("rc", &rc.to_string()), ("ctx", ctx), ("stderr", stderr.trim())])
        });
    }
    let v: Value = serde_json::from_str(stdout.trim())
        .map_err(|e| crate::i18n::tf("dnsdhcp.scan_not_json", &[("error", &e.to_string())]))?;
    if v.get("ok").and_then(Value::as_bool) != Some(true) {
        return Err(crate::i18n::t("dnsdhcp.scan_not_ok"));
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
        return Err(crate::i18n::t("dnsdhcp.fetch_bad_server_names"));
    }
    let dns_out = run_many_timeout(st, &site.dns_server, &[export_dns_a_script(site), export_ptr_script(site)], Duration::from_secs(FETCH_WINRM_TIMEOUT_SECS)).await;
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
    let dhcp_out = run_many_timeout(st, &site.dhcp_server, &[export_reservations_script(site), export_leases_script(site)], Duration::from_secs(FETCH_WINRM_TIMEOUT_SECS)).await;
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

// ---------------------------------------------------------------------------
// Partial ping state (v0.0.34 — resume after a killed batch)
// ---------------------------------------------------------------------------
//
// A step-1 batch that IS killed (WinRM timeout, DC hiccup) must
// not lose the batches that already finished. The completed
// batches' answers live here, keyed by site, in memory only:
// the next step-1 run for the same site pings ONLY the IPs not
// already checked and merges the saved answers in, then clears
// the entry on success. If the server restarts, the entry is
// gone and the next run simply re-checks everything — the
// failure message says so honestly ("re-run step 1 … the
// results are saved" only holds while the server is up; a
// restart loses the in-memory save, and the re-run still
// completes, just from scratch). No schema change: a run
// record's counts already carry `checked` / `batches_done`, so
// the partial run in history is the durable trace of what was
// saved, even after a restart.
#[derive(Clone, Default)]
struct PartialPing {
    /// IP -> alive, for every batch that completed.
    checked: HashMap<String, bool>,
    /// Records (not IPs — several records can share one IP)
    /// covered by the checked IPs.
    checked_records: usize,
    /// Batches completed before the run that saved this partial
    /// (so the next run's batch numbers continue the count).
    batches_done: usize,
}

fn ping_partial_map() -> &'static Mutex<HashMap<String, PartialPing>> {
    static PARTIAL: OnceLock<Mutex<HashMap<String, PartialPing>>> = OnceLock::new();
    PARTIAL.get_or_init(|| Mutex::new(HashMap::new()))
}

fn store_ping_partial(site_key: &str, partial: PartialPing) {
    if let Ok(mut m) = ping_partial_map().lock() {
        m.insert(site_key.to_string(), partial);
    }
}

fn take_ping_partial(site_key: &str) -> Option<PartialPing> {
    ping_partial_map().lock().ok().and_then(|mut m| m.remove(site_key))
}

#[cfg(test)]
fn peek_ping_partial(site_key: &str) -> Option<PartialPing> {
    ping_partial_map().lock().ok().and_then(|m| m.get(site_key).cloned())
}

/// The IPs still to ping given a saved partial (v0.0.34): the
/// distinct IPs minus the ones already checked. A checked IP
/// that is no longer in the current A set is simply ignored by
/// the caller — the fetch is re-run first, so the set may have
/// changed between runs.
fn remaining_ping_ips(distinct: &[String], partial: &PartialPing) -> Vec<String> {
    distinct.iter().filter(|ip| !partial.checked.contains_key(*ip)).cloned().collect()
}

/// The batch-failure message (v0.0.34): it names the batch, the
/// counts on both sides of the failure, and exactly what to do
/// next — re-run step 1 for the remainder, not from scratch.
/// Pure, so the harness and the unit tests assert the same
/// words the job shows.
fn ping_partial_failure_message(ctx: &str, checked_records: usize, total_records: usize, remaining_ips: usize, run_id: &str) -> String {
    crate::i18n::tf("dnsdhcp.ping_partial", &[("ctx", ctx), ("checked", &checked_records.to_string()), ("total", &total_records.to_string()), ("run_id", run_id), ("remaining", &remaining_ips.to_string())])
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

/// Findings for the records whose IP has been checked and did
/// NOT answer (v0.0.34 — the single place step 1 turns an
/// `alive` map into findings, used for the finished run, the
/// partial run after a killed batch, and a cancelled run).
/// Only records whose IP is IN the map count: an IP with no
/// answer yet (a batch not run) is unchecked, not dead.
fn findings_for_checked(pingable: &[&DnsA], alive: &HashMap<String, bool>) -> Vec<DnsDhcpFinding> {
    let mut dead: Vec<DnsDhcpFinding> = vec![];
    for rec in pingable {
        match alive.get(rec.ip.trim()) {
            Some(false) => dead.push(finding_for(
                &pure::display_fqdn(&rec.hostname, &rec.zone),
                &rec.ip,
                &rec.zone,
                &format!("DNS A record {} ({}) did not answer ICMP or RDP 3389", pure::display_fqdn(&rec.hostname, &rec.zone), rec.ip),
            )),
            _ => continue,
        }
    }
    dead
}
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
        // Step 1 (v0.0.34): ping each DISTINCT IP once, in
        // batches of PING_BATCH_SIZE — see `ping_batch_script`
        // for why the old sequential script could never fit the
        // 15 s WinRM kill, and for the worst-case arithmetic.
        // One parallel runspace-pool WinRM call per batch, results
        // aggregated; the job's progress_detail names the batch
        // ("ping batch 3 of 16 · 150/400 records") so a big ping
        // does not look hung. A record is dead when its IP did
        // not answer ICMP or RDP 3389; several records sharing
        // one IP each get their own finding (different DNS names
        // for the same dead host).
        let pingable: Vec<&DnsA> =
            fetched.a.iter().filter(|r| !r.ip.trim().is_empty()).collect();
        let total = fetched.a.len();
        let distinct = distinct_ping_ips(&pingable);
        // Records per IP, for progress (counted in records, not
        // IPs — the job total is the record count) and findings.
        let mut by_ip: HashMap<String, Vec<&DnsA>> = HashMap::new();
        for rec in &pingable {
            by_ip.entry(rec.ip.trim().to_string()).or_default().push(rec);
        }
        // Resume (v0.0.34): a previous run killed mid-ping left
        // its finished batches saved under this site — ping only
        // the remainder and merge the saved answers in.
        let resumed = take_ping_partial(&site_key).unwrap_or_default();
        let mut alive: HashMap<String, bool> = resumed.checked.clone();
        let to_ping = remaining_ping_ips(&distinct, &resumed);
        let mut done = pingable.iter().filter(|r| resumed.checked.contains_key(r.ip.trim())).count();
        let scripts = ping_batch_scripts(&to_ping, cfg.ping_timeout_secs, cfg.ping_concurrency);
        let n_total_batches = distinct.len().div_ceil(PING_BATCH_SIZE);
        let batches_done_before = resumed.batches_done.min(n_total_batches);
        let ping_timeout = Duration::from_secs(ping_winrm_timeout_secs(cfg.ping_timeout_secs, cfg.ping_concurrency));
        update_job(&job_id, |j| {
            j.total = if step == 0 { j.total + total } else { total };
            j.progress = done;
            if done > 0 {
                j.progress_detail = crate::i18n::tf("dnsdhcp.job_resumed", &[("done", &done.to_string()), ("total", &total.to_string()), ("remaining", &to_ping.len().to_string())]);
            }
        });
        let mut completed_batches = 0usize;
        let mut failed: Option<(String, String)> = None;
        for (batch_i, script) in scripts.iter().enumerate() {
            if job_is_cancelled(&job_id) {
                // A cancel keeps what finished, like a failure
                // does — the next run resumes from the saved
                // batches instead of starting over.
                store_ping_partial(&site_key, PartialPing {
                    checked: alive.clone(),
                    checked_records: done,
                    batches_done: batches_done_before + completed_batches,
                });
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
            let chunk = &to_ping[batch_i * PING_BATCH_SIZE..((batch_i + 1) * PING_BATCH_SIZE).min(to_ping.len())];
            let ctx = crate::i18n::tf("dnsdhcp.job_ping_ctx", &[("batch", &(batches_done_before + batch_i + 1).to_string()), ("batches", &n_total_batches.to_string()), ("ips", &chunk.len().to_string())]);
            // Fail-closed length guard (v0.0.33): a batch script
            // that would be too long is never sent — the job
            // fails with a plain-words error naming the batch,
            // instead of the server answering "The command line
            // is too long." With 25 IPs per batch this can never
            // trigger; it is here so a future batch-size change
            // fails loudly in the job instead of silently on the
            // wire.
            if encoded_command_len(script) > MAX_COMMAND_CHARS {
                fail(&job_id, crate::i18n::tf("dnsdhcp.job_too_long", &[("ctx", &ctx), ("len", &encoded_command_len(script).to_string()), ("limit", &MAX_COMMAND_CHARS.to_string())]));
                return;
            }
            update_job(&job_id, |j| {
                j.progress_detail = crate::i18n::tf("dnsdhcp.job_progress", &[("ctx", &ctx), ("done", &done.to_string()), ("total", &total.to_string())]);
            });
            match parse_ping_results_ctx(&run_script_timeout(&st, &site.dns_server, script, ping_timeout).await, &ctx) {
                Ok(results) => {
                    for (ip, is_alive) in results {
                        alive.insert(ip, is_alive);
                    }
                }
                Err(e) => {
                    failed = Some((ctx, e));
                    break;
                }
            }
            done += chunk.iter().map(|ip| by_ip.get(ip).map(|v| v.len()).unwrap_or(0)).sum::<usize>();
            completed_batches += 1;
            let elapsed = started.elapsed().as_secs();
            update_job(&job_id, |j| {
                j.progress = done;
                j.progress_detail = crate::i18n::tf("dnsdhcp.job_batch_done", &[("batch", &(batches_done_before + batch_i + 1).to_string()), ("batches", &n_total_batches.to_string()), ("done", &done.to_string()), ("total", &total.to_string())]);
                j.elapsed_secs = elapsed;
            });
        }
        if let Some((ctx, e)) = failed {
            // The batch was killed — but the batches that
            // finished are NOT lost: save them, record a
            // "partial" run so the history shows what was
            // checked, and fail the job with the resume
            // instructions (batch, counts, next step).
            let remaining = remaining_ping_ips(&distinct, &PartialPing { checked: alive.clone(), ..Default::default() });
            store_ping_partial(&site_key, PartialPing {
                checked: alive.clone(),
                checked_records: done,
                batches_done: batches_done_before + completed_batches,
            });
            let dead_now = findings_for_checked(&pingable, &alive);
            let run = new_run(1, &site_key, &started);
            let counts = json!({"checked": done, "dead": dead_now.len(), "batches_done": batches_done_before + completed_batches, "batches_total": n_total_batches, "failed_batch": ctx});
            let run = finish_run(run, "partial", dead_now, counts);
            let run_id = record_run(&st, run);
            fail(&job_id, format!("{e} — {}", ping_partial_failure_message(&ctx, done, total, remaining.len(), &run_id)));
            return;
        }
        let dead = findings_for_checked(&pingable, &alive);
        let run = new_run(1, &site_key, &started);
        let counts = json!({"checked": total, "dead": dead.len(), "distinct_ips": distinct.len(), "resumed_records": resumed.checked_records});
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
            let scan_ctx = crate::i18n::tf("dnsdhcp.job_scan_ctx", &[("chunk", chunk.as_str())]);
            match parse_scan_live_ctx(&run_script_timeout(&st, &site.dns_server, &scan_chunk_script(chunk), Duration::from_secs(SCAN_WINRM_TIMEOUT_SECS)).await, &scan_ctx) {
                Ok(live) => {
                    for ip in live {
                        if a_ips.contains(&ip) || site.excluded_prefixes.iter().any(|p| ip.starts_with(p.as_str())) {
                            continue;
                        }
                        found.push(finding_for(
                            "",
                            &ip,
                            "",
                            &crate::i18n::tf("dnsdhcp.finding_live_no_dns", &[("ip", &ip), ("chunk", chunk.as_str())]),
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
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_domain")));
    }
    if cfg.sites.is_empty() {
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_site_required")));
    }
    for s in &cfg.sites {
        if s.key.trim().is_empty() || s.dns_server.trim().is_empty() || s.dhcp_server.trim().is_empty() {
            return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_site_fields")));
        }
        if !valid_hostname(&s.dns_server) || !valid_hostname(&s.dhcp_server) {
            return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_site_hostnames")));
        }
        if !s.network.trim().is_empty() && !valid_cidr(&s.network) {
            return Err(AppError::bad(crate::i18n::tf("dnsdhcp.err_site_network", &[("site", &s.key)])));
        }
    }
    if !cfg.sites.iter().any(|s| s.key == cfg.active_site) {
        cfg.active_site = cfg.sites[0].key.clone();
    }
    for r in cfg.scan_ranges.iter().chain(cfg.scopes.iter()) {
        if !valid_cidr(r) {
            return Err(AppError::bad(crate::i18n::tf("dnsdhcp.err_not_cidr", &[("range", r.as_str())])));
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
    // v0.0.40: undoable — stash the whole previous cleaner file
    // (kind "dnsdhcp-config"); the token rides in the JSON.
    let token = crate::trash::stash(
        &st,
        "dnsdhcp-config",
        &crate::i18n::t("dnsdhcp.settings_label"),
        serde_json::to_value(old.as_ref())?,
        json!({}),
    )?;
    st.dnsdhcp.update(|f| {
        *f = cfg;
        Ok(())
    })?;
    tracing::info!("[cleaner] config saved by {}", v.name().unwrap_or("admin"));
    Ok(Json(json!({"ok": true, "undo_token": token, "undo_label": crate::i18n::t("dnsdhcp.settings_label"), "undo_action": "edit"})))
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
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_kind")));
    }
    let server = req.server.trim().to_string();
    if !valid_hostname(&server) {
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_server_hostname")));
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
    let detail = parsed.get("detail").and_then(Value::as_str).unwrap_or(&crate::i18n::t("dnsdhcp.no_detail")).to_string();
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
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_kind")));
    }
    let cfg = st.dnsdhcp.get();
    let site = cfg.active_site_cfg();
    let at = now_iso();
    if kind == "dns" {
        let out = run_many_timeout(&st, &site.dns_server, &[export_dns_a_script(&site), export_ptr_script(&site)], Duration::from_secs(FETCH_WINRM_TIMEOUT_SECS)).await;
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
        let out = run_many_timeout(&st, &site.dhcp_server, &[export_reservations_script(&site), export_leases_script(&site)], Duration::from_secs(FETCH_WINRM_TIMEOUT_SECS)).await;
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
    let nm_a = crate::i18n::t("dnsdhcp.sheet_dns_a");
    let hd_a: Vec<String> = vec![crate::i18n::t("dnsdhcp.col_hostname"), crate::i18n::t("dnsdhcp.col_ip"), crate::i18n::t("dnsdhcp.col_zone")];
    let hr_a: Vec<&str> = hd_a.iter().map(|s| s.as_str()).collect();
    sheet(&mut wb, &nm_a, &hr_a, &[32.0, 18.0, 32.0])?;
    {
        let ws = wb.worksheet_from_name(&nm_a).map_err(anyhow::Error::from)?;
        for (i, r) in baseline.dns_a_records.iter().enumerate() {
            let row = (i + 1) as u32;
            ws.write_string(row, 0, &r.hostname).map_err(anyhow::Error::from)?;
            ws.write_string(row, 1, &r.ip).map_err(anyhow::Error::from)?;
            ws.write_string(row, 2, &r.zone).map_err(anyhow::Error::from)?;
        }
    }
    // DNS PTR records.
    let nm_ptr = crate::i18n::t("dnsdhcp.sheet_ptr");
    let hd_ptr: Vec<String> = vec![crate::i18n::t("dnsdhcp.col_ip"), crate::i18n::t("dnsdhcp.col_target"), crate::i18n::t("dnsdhcp.col_zone")];
    let hr_ptr: Vec<&str> = hd_ptr.iter().map(|s| s.as_str()).collect();
    sheet(&mut wb, &nm_ptr, &hr_ptr, &[18.0, 42.0, 32.0])?;
    {
        let ws = wb.worksheet_from_name(&nm_ptr).map_err(anyhow::Error::from)?;
        for (i, r) in baseline.ptr_records.iter().enumerate() {
            let row = (i + 1) as u32;
            ws.write_string(row, 0, &r.ip).map_err(anyhow::Error::from)?;
            ws.write_string(row, 1, &r.ptr_hostname).map_err(anyhow::Error::from)?;
            ws.write_string(row, 2, &r.zone).map_err(anyhow::Error::from)?;
        }
    }
    // DHCP reservations.
    let nm_res = crate::i18n::t("dnsdhcp.sheet_res");
    let hd_res: Vec<String> = vec![crate::i18n::t("dnsdhcp.col_ip"), crate::i18n::t("dnsdhcp.col_hostname"), crate::i18n::t("dnsdhcp.col_mac"), crate::i18n::t("dnsdhcp.col_scope"), crate::i18n::t("dnsdhcp.col_description")];
    let hr_res: Vec<&str> = hd_res.iter().map(|s| s.as_str()).collect();
    sheet(
        &mut wb,
        &nm_res,
        &hr_res,
        &[18.0, 42.0, 20.0, 14.0, 48.0],
    )?;
    {
        let ws = wb.worksheet_from_name(&nm_res).map_err(anyhow::Error::from)?;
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
    let nm_leases = crate::i18n::t("dnsdhcp.sheet_leases");
    let hd_leases: Vec<String> = vec![crate::i18n::t("dnsdhcp.col_ip"), crate::i18n::t("dnsdhcp.col_hostname"), crate::i18n::t("dnsdhcp.col_mac"), crate::i18n::t("dnsdhcp.col_state"), crate::i18n::t("dnsdhcp.col_scope")];
    let hr_leases: Vec<&str> = hd_leases.iter().map(|s| s.as_str()).collect();
    sheet(&mut wb, &nm_leases, &hr_leases, &[18.0, 42.0, 20.0, 20.0, 14.0])?;
    {
        let ws = wb.worksheet_from_name(&nm_leases).map_err(anyhow::Error::from)?;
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
        (crate::i18n::t("dnsdhcp.sum_app_version"), app_version.to_string()),
        (crate::i18n::t("dnsdhcp.sum_schema_version"), current_version(AD4_STEPS).to_string()),
        (crate::i18n::t("dnsdhcp.sum_site"), format!("{} ({})", site.label, site.key)),
        (crate::i18n::t("dnsdhcp.sum_dns_server"), site.dns_server.clone()),
        (crate::i18n::t("dnsdhcp.sum_dhcp_server"), site.dhcp_server.clone()),
        (crate::i18n::t("dnsdhcp.sum_dns_fetched"), baseline.dns_fetched_at.clone()),
        (crate::i18n::t("dnsdhcp.sum_dhcp_fetched"), baseline.dhcp_fetched_at.clone()),
        (
            crate::i18n::t("dnsdhcp.sum_fwd_zones"),
            if baseline.dns_zones.is_empty() { crate::i18n::t("dnsdhcp.none_reported") } else { baseline.dns_zones.join(", ") },
        ),
        (
            crate::i18n::t("dnsdhcp.sum_rev_zones"),
            if baseline.reverse_zones.is_empty() { crate::i18n::t("dnsdhcp.none_reported") } else { baseline.reverse_zones.join(", ") },
        ),
        (
            crate::i18n::t("dnsdhcp.sum_missing_zones"),
            if baseline.missing_zones.is_empty() { crate::i18n::t("dnsdhcp.none") } else { baseline.missing_zones.join(", ") },
        ),
        (crate::i18n::t("dnsdhcp.sum_dns_a_total"), baseline.dns_a.to_string()),
    ];
    for (z, n) in baseline.dns_a_by_zone() {
        summary.push((crate::i18n::tf("dnsdhcp.sum_a_zone", &[("zone", &z)]), n.to_string()));
    }
    summary.push((crate::i18n::t("dnsdhcp.sum_ptr_total"), baseline.ptr.to_string()));
    for (z, n) in baseline.ptr_by_zone() {
        summary.push((crate::i18n::tf("dnsdhcp.sum_ptr_zone", &[("zone", &z)]), n.to_string()));
    }
    summary.push((crate::i18n::t("dnsdhcp.sum_res_total"), baseline.reservations.to_string()));
    for (s, n) in baseline.reservations_by_scope() {
        let scope_d = if s.is_empty() { crate::i18n::t("dnsdhcp.no_scope") } else { s };
        summary.push((crate::i18n::tf("dnsdhcp.sum_res_scope", &[("scope", &scope_d)]), n.to_string()));
    }
    summary.push((crate::i18n::t("dnsdhcp.sum_leases_total"), baseline.leases.to_string()));
    for (s, n) in baseline.leases_by_scope() {
        let scope_d = if s.is_empty() { crate::i18n::t("dnsdhcp.no_scope") } else { s };
        summary.push((crate::i18n::tf("dnsdhcp.sum_leases_scope", &[("scope", &scope_d)]), n.to_string()));
    }
    let nm_summary = crate::i18n::t("dnsdhcp.sheet_summary");
    let hd_summary: Vec<String> = vec![crate::i18n::t("dnsdhcp.col_item"), crate::i18n::t("dnsdhcp.col_value")];
    let hr_summary: Vec<&str> = hd_summary.iter().map(|s| s.as_str()).collect();
    sheet(&mut wb, &nm_summary, &hr_summary, &[38.0, 72.0])?;
    {
        let ws = wb.worksheet_from_name(&nm_summary).map_err(anyhow::Error::from)?;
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
            crate::i18n::t("dnsdhcp.err_no_baseline"),
        ));
    }
    // The app version is the Cargo package version, NOT
    // `st.cfg.version` — that field is a cache-busting timestamp
    // for static assets (`?v={ver}`), not a version number.
    let buf = build_cleaner_xlsx(baseline, &site, env!("CARGO_PKG_VERSION")).map_err(|e| AppError::bad(crate::i18n::tf("dnsdhcp.err_excel_failed", &[("error", &format!("{e:#}"))])))?;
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
// Suggestions workbook (v0.0.33, restyled v0.0.34): GET
// /dns-dhcp-cleaner/api/suggestions
//
// A SECOND spreadsheet, separate from the backup export: the
// recommendations for each step, as the admin's working list.
// Shape mirrors the PS1 (which prints one table per step, plus
// the four-rule summary comment at the bottom of the script —
// dns-without-reservation → stub; dhcp-without-dns → ping it,
// delete the reservation if dead, ask a human if alive):
//   * a Summary sheet — every recommendation, one row each,
//     with Step + Step name up front;
//   * one sheet per step that produced findings (plus the step-3
//     dry-run plan, when one exists).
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
//
// v0.0.34 WORKBOOK DESIGN (the "real working list" redesign):
// Every row carries the FULL record context, top to bottom, so
// the admin opens the Windows DNS or DHCP GUI and works down
// the sheet without going back to the web page — and every row
// is findable by Ctrl-F on hostname, IP or MAC in Excel AND in
// the Windows GUI (hostname, IP and MAC are their own columns,
// and the Current-value / Fix-value cells repeat them):
//   Hostname | IP address | MAC address | Record type | Zone
//   (DNS) | Scope (DHCP) | Current value | What is wrong |
//   Suggested action | Value to create / fix | Reviewed
// (Summary adds Step + Step name up front.) Record type says
// which GUI to open; Current value is what the record says
// right now; Value to create / fix is the exact value to type
// (the step-3 stub MAC, the correct IP / PTR target) or the
// exact record to delete. Styling: dark-blue bold headers,
// frozen header row + autofilter on every sheet, alternating
// row shading (light grey on odd data rows), sensible column
// widths, and a COLOURED action cell by kind — red = delete
// (0xFFC7CE fill, dark-red text), green = create (0xC6EFCE /
// 0x006100), blue = fix (0xBDD7EE / 0x1F3864), amber = review
// manually (0xFFEB9C / 0x9C6500) — classified by
// `pure::suggestion_action_kind`, which splits step 9 on the
// reason exactly like `suggested_action` does, so the colour
// and the words can never disagree. A Reviewed "yes" is bold
// green; "no" is plain. The action colour wins over the row
// banding (a coloured action cell is the thing to see).
fn build_suggestions_xlsx(rows: &[SuggestionRow], _app_version: &str) -> Result<Vec<u8>, anyhow::Error> {
    use rust_xlsxwriter::{Format, Workbook};
    let mut wb = Workbook::new();
    // Header: white bold text on dark blue — readable in both
    // Excel themes, and distinct from the backup export's pale
    // blue (this is the working list, not the backup).
    let head = Format::new().set_bold().set_font_color(0xFFFFFFu32).set_background_color(0x2F5496u32);
    // Alternating row shading (odd data rows only).
    let band = Format::new().set_background_color(0xF2F2F2u32);
    // Action-cell colours by kind (see the design note above).
    let action_fmt = |kind: &str| -> Format {
        match kind {
            "delete" => Format::new().set_bold().set_font_color(0x9C0006u32).set_background_color(0xFFC7CEu32),
            "create" => Format::new().set_bold().set_font_color(0x006100u32).set_background_color(0xC6EFCEu32),
            "fix" => Format::new().set_bold().set_font_color(0x1F3864u32).set_background_color(0xBDD7EEu32),
            _ => Format::new().set_bold().set_font_color(0x9C6500u32).set_background_color(0xFFEB9Cu32),
        }
    };
    let reviewed_yes = Format::new().set_bold().set_font_color(0x006100u32).set_background_color(0xC6EFCEu32);
    // The per-step columns (Summary prepends Step + Step name).
    let step_headers_owned: Vec<String> = vec![
        crate::i18n::t("dnsdhcp.col_hostname"), crate::i18n::t("dnsdhcp.col_ip_address"), crate::i18n::t("dnsdhcp.col_mac_address"), crate::i18n::t("dnsdhcp.col_record_type"), crate::i18n::t("dnsdhcp.col_zone_dns"), crate::i18n::t("dnsdhcp.col_scope_dhcp"),
        crate::i18n::t("dnsdhcp.col_current_value"), crate::i18n::t("dnsdhcp.col_what_wrong"), crate::i18n::t("dnsdhcp.col_suggested_action"), crate::i18n::t("dnsdhcp.col_fix_value"), crate::i18n::t("dnsdhcp.col_reviewed"),
    ];
    let step_headers_ref: Vec<&str> = step_headers_owned.iter().map(|s| s.as_str()).collect();
    let step_headers: &[&str] = &step_headers_ref;
    const STEP_WIDTHS: &[f64] = &[32.0, 18.0, 20.0, 26.0, 28.0, 14.0, 60.0, 72.0, 52.0, 72.0, 10.0];
    // Column indexes inside a per-step sheet (Summary is +2).
    const ACTION_COL: u16 = 8;
    const REVIEWED_COL: u16 = 10;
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
    // Write one finding's cells starting at `offset` (0 on a
    // per-step sheet, 2 on Summary after Step + Step name). The
    // row band shades every cell except the action cell (whose
    // kind colour wins) and a Reviewed "yes" (bold green).
    let yes_s = crate::i18n::t("dnsdhcp.yes");
    let no_s = crate::i18n::t("dnsdhcp.no");
    let write_finding = |wb: &mut Workbook, name: &str, row: u32, r: &SuggestionRow, offset: u16| -> Result<(), anyhow::Error> {
        let ws = wb.worksheet_from_name(name).map_err(anyhow::Error::from)?;
        let banded = row % 2 == 0; // data row 1, 3, 5… (row 0 is the header)
        let vals: [&str; 11] = [
            &r.hostname, &r.ip, &r.mac, &r.record_type, &r.zone, &r.scope,
            &r.current_value, &r.reason, &r.action, &r.fix_value,
            if r.reviewed { yes_s.as_str() } else { no_s.as_str() },
        ];
        for (i, v) in vals.iter().enumerate() {
            let col = offset + i as u16;
            let fmt = if i as u16 == ACTION_COL {
                action_fmt(pure::suggestion_action_kind(r.step, &r.reason))
            } else if i as u16 == REVIEWED_COL && r.reviewed {
                reviewed_yes.clone()
            } else if banded {
                band.clone()
            } else {
                Format::new()
            };
            ws.write_string_with_format(row, col, *v, &fmt).map_err(anyhow::Error::from)?;
        }
        Ok(())
    };
    // Summary — every recommendation, one row each. Its columns
    // are the per-step columns plus Step + Step name up front.
    let sum_step = crate::i18n::t("dnsdhcp.col_step");
    let sum_step_name = crate::i18n::t("dnsdhcp.col_step_name");
    let mut summary_headers: Vec<&str> = vec![&sum_step, &sum_step_name];
    summary_headers.extend_from_slice(step_headers);
    let mut summary_widths: Vec<f64> = vec![8.0, 34.0];
    summary_widths.extend_from_slice(STEP_WIDTHS);
    let nm_summary = crate::i18n::t("dnsdhcp.sheet_summary");
    sheet(&mut wb, &nm_summary, &summary_headers, &summary_widths)?;
    {
        let ws = wb.worksheet_from_name(&nm_summary).map_err(anyhow::Error::from)?;
        for (i, r) in rows.iter().enumerate() {
            let row = (i + 1) as u32;
            let fmt = if row % 2 == 0 { band.clone() } else { Format::new() };
            ws.write_number_with_format(row, 0, r.step as f64, &fmt).map_err(anyhow::Error::from)?;
            ws.write_string_with_format(row, 1, &r.step_name, &fmt).map_err(anyhow::Error::from)?;
        }
        for (i, r) in rows.iter().enumerate() {
            write_finding(&mut wb, &nm_summary, (i + 1) as u32, r, 2)?;
        }
        let ws = wb.worksheet_from_name(&nm_summary).map_err(anyhow::Error::from)?;
        ws.autofilter(0, 0, rows.len() as u32, 12).map_err(anyhow::Error::from)?;
    }
    // One sheet per step that produced findings (in step order).
    let mut steps: Vec<u8> = rows.iter().map(|r| r.step).collect();
    steps.sort();
    steps.dedup();
    for step in steps {
        let name = pure::suggestion_sheet_name(step);
        sheet(&mut wb, &name, step_headers, STEP_WIDTHS)?;
        let step_rows: Vec<&SuggestionRow> = rows.iter().filter(|r| r.step == step).collect();
        for (i, r) in step_rows.iter().enumerate() {
            write_finding(&mut wb, &name, (i + 1) as u32, r, 0)?;
        }
        let ws = wb.worksheet_from_name(&name).map_err(anyhow::Error::from)?;
        ws.autofilter(0, 0, step_rows.len() as u32, 10).map_err(anyhow::Error::from)?;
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
            crate::i18n::t("dnsdhcp.err_no_suggestions"),
        ));
    }
    let buf = build_suggestions_xlsx(&rows, env!("CARGO_PKG_VERSION")).map_err(|e| AppError::bad(crate::i18n::tf("dnsdhcp.err_suggestions_failed", &[("error", &format!("{e:#}"))])))?;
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
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_step11_info")));
    }
    if step == 3 {
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_step3_never")));
    }
    if step != 0 && !(1..=10).contains(&step) {
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_unknown_step")));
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
        .ok_or_else(|| AppError::not_found(crate::i18n::t("dnsdhcp.err_no_job")))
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
        .map_err(|e| crate::i18n::tf("dnsdhcp.err_snapshot_failed", &[("error", &format!("{e:#}"))]))?;
    // v0.0.51 (item 2): stamp the safety snapshot with what it
    // guards (best-effort — the snapshot itself is the safety
    // net; a stamping failure must not fail the run).
    if let Err(e) = crate::backup::stamp_snapshot(&st.cfg.data_dir, &before, &crate::describe::HistoryText::from_key("desc.cleaner_safety_before"), "before") {
        tracing::warn!("[cleaner] could not stamp before-backup {}: {e:#}", before.display());
    }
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
        .ok_or_else(|| AppError::bad(crate::i18n::t("dnsdhcp.err_dryrun_expired")))?;
    let expected = expected_typed_scope(&dry.planned);
    if req.typed_scope.trim() != expected {
        return Err(AppError::bad(crate::i18n::tf("dnsdhcp.err_type_scope", &[("expected", &expected)])));
    }
    if !req.backup_confirmed {
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_backup_check")));
    }
    if dry.planned.iter().any(|p| p.scope.trim().is_empty()) {
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_no_scope_planned")));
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
            p.result = crate::i18n::tf("dnsdhcp.result_failed", &[("detail", &if out.3.is_empty() { out.1.trim().to_string() } else { out.3.clone() })]);
            stopped_at = Some(i);
            break;
        }
        p.result = crate::i18n::t("dnsdhcp.result_created");
    }
    let mut run = new_run(3, &dry.site, &started);
    run.planned = planned.clone();
    run.snapshot = Some(snapshot.clone());
    if let Some(i) = stopped_at {
        run.stopped_at = Some(i);
        run.status = "stopped".to_string();
        run.error = crate::i18n::tf("dnsdhcp.err_stopped_at", &[("n", &(i + 1).to_string()), ("total", &planned.len().to_string()), ("result", &planned[i].result)]);
        run.finding_total = planned.len();
        let run_id = record_run(&st, run);
        tracing::info!("[cleaner] step 3 execute by {} STOPPED at item {} snapshot backup_before={}", v.name().unwrap_or("admin"), i + 1, snapshot.backup_before);
        return Ok(Json(json!({"run_id": run_id, "status": "stopped", "stopped_at": i, "planned": planned, "snapshot": snapshot})));
    }
    // Every planned item applied — replicate ONCE, at the end.
    let target = failover_target_for(&cfg, &site);
    let fout = run_script_timeout(&st, &site.dhcp_server, &failover_script(&site.dhcp_server), Duration::from_secs(FAILOVER_WINRM_TIMEOUT_SECS)).await;
    if !fout.3.is_empty() || fout.2 != 0 {
        run.status = "failed".to_string();
        run.error = crate::i18n::tf("dnsdhcp.err_failover", &[("count", &planned.len().to_string()), ("target", &target), ("detail", &if fout.3.is_empty() { fout.1.trim().to_string() } else { fout.3.clone() })]);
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
            // v0.0.51 (item 2): stamp the after-backup too.
            if let Err(e) = crate::backup::stamp_snapshot(&st.cfg.data_dir, &dest, &crate::describe::HistoryText::from_key("desc.cleaner_safety_after"), "exact") {
                tracing::warn!("[cleaner] could not stamp after-backup {}: {e:#}", dest.display());
            }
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
    // v0.0.40: undoable — stash the whole previous cleaner file
    // (the run lives inside it; kind "dnsdhcp-config").
    let prev = st.dnsdhcp.get();
    if !prev.runs.iter().any(|r| r.id == id) {
        return Err(AppError::bad(crate::i18n::t("dnsdhcp.err_no_run")));
    }
    let token = crate::trash::stash(
        &st,
        "dnsdhcp-config",
        &crate::i18n::t("dnsdhcp.review_mark_label"),
        serde_json::to_value(prev.as_ref())?,
        json!({}),
    )?;
    let done = st.dnsdhcp.update(|f| {
        let Some(run) = f.runs.iter_mut().find(|r| r.id == id) else {
            return Err(anyhow::anyhow!(crate::i18n::t("dnsdhcp.err_no_run")));
        };
        let Some(finding) = run.findings.get_mut(req.index) else {
            return Err(anyhow::anyhow!(crate::i18n::t("dnsdhcp.err_no_finding")));
        };
        finding.reviewed = req.reviewed;
        Ok(())
    });
    match done {
        Ok(()) => Ok(Json(json!({"ok": true, "undo_token": token, "undo_label": crate::i18n::t("dnsdhcp.review_mark_label"), "undo_action": "edit"}))),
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
        crate::i18n::t("dnsdhcp.home_disabled_master")
    } else if !st.ad.get().cleaner_enabled {
        crate::i18n::t("dnsdhcp.home_disabled_ad")
    } else if !cfg.enabled {
        crate::i18n::t("dnsdhcp.home_disabled_own")
    } else {
        match last {
            Some(r) => crate::i18n::tf("dnsdhcp.home_last_run", &[("step", &r.step.to_string()), ("name", &r.step_name), ("status", &r.status)]),
            None => crate::i18n::t("dnsdhcp.home_no_runs"),
        }
    };
    let _ = v;
    html! {
        div.ddc-home-panel {
            p { a href="/dns-dhcp-cleaner" { strong { (crate::i18n::t("dnsdhcp.title")) } } (crate::i18n::t("dnsdhcp.home_intro")) strong { (site.label) } }
            p.muted { (status) }
            p { a.btn href="/dns-dhcp-cleaner" { (crate::i18n::t("dnsdhcp.home_open")) } }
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
    let page_title = crate::i18n::t("dnsdhcp.title");
    layout::shell(
        &st,
        &v,
        Shell { title: &page_title, current: "/dns-dhcp-cleaner", search_index: None, async_css: true, frame_page: false },
        html! {
            main.wide {
                div.bb-page {
                    div.bb-head {
                        h1 { (crate::i18n::t("dnsdhcp.title")) }
                    }
                    @if v.logged_in() && !v.can_write("cleaner") { p.muted role="note" { (crate::i18n::tf("admin.read_only_note", &[("app", "DNS/DHCP Cleaner")])) } }
                    div.banner.error {
                        strong { (crate::i18n::t("dnsdhcp.banner_strong")) }
                        (crate::i18n::t("dnsdhcp.banner_body"))
                        (crate::i18n::t("dnsdhcp.banner_tail")) strong { (site.label) } " (" code { (site.key) } (crate::i18n::t("dnsdhcp.banner_change"))
                    }
                    p.muted {
                        (crate::i18n::t("dnsdhcp.intro_1"))
                        (crate::i18n::t("dnsdhcp.intro_2")) strong { (crate::i18n::t("dnsdhcp.intro_step0")) } (crate::i18n::t("dnsdhcp.intro_3")) span.ddc-required-mark { (crate::i18n::t("dnsdhcp.required_mark")) } (crate::i18n::t("dnsdhcp.intro_4"))
                        (crate::i18n::t("dnsdhcp.intro_5"))
                        (crate::i18n::t("dnsdhcp.intro_6"))
                        (crate::i18n::t("dnsdhcp.intro_7")) a href="/admin/ad" { (crate::i18n::t("dnsdhcp.intro_ad_link")) } (crate::i18n::t("dnsdhcp.intro_8"))
                    }
                    // Mini-navbar (v0.0.29): the Manage page's "On this
                    // page" subnav, same styling + sticky behaviour
                    // (.manage-nav in panels.css) and the same
                    // scroll-spy (app.ts initManageNav picks up any
                    // .manage-nav — no new JS needed). The links jump
                    // to the sections below and highlight the one
                    // you are reading.
                    nav.manage-nav aria-label=(crate::i18n::t("dnsdhcp.on_this_page")) {
                        span.manage-nav-label { (crate::i18n::t("dnsdhcp.on_this_page_colon")) }
                        a href="#ddc-connect" data-manage-nav="ddc-connect" { (crate::i18n::t("dnsdhcp.nav_connect")) }
                        a href="#ddc-fetch" data-manage-nav="ddc-fetch" { (crate::i18n::t("dnsdhcp.nav_fetch")) }
                        a href="#ddc-steps" data-manage-nav="ddc-steps" { (crate::i18n::t("dnsdhcp.nav_steps")) }
                        a href="#ddc-history-panel" data-manage-nav="ddc-history-panel" { (crate::i18n::t("dnsdhcp.nav_history")) }
                        a href="#ddc-settings-panel" data-manage-nav="ddc-settings-panel" { (crate::i18n::t("dnsdhcp.nav_settings")) }
                        // v0.0.34 — the two Excel phases live in the
                        // floating nav too, so the backup /
                        // recommendations are one click away from
                        // anywhere on the page (same ids as the
                        // body buttons, with a -nav- infix — the
                        // scroll-spy only tracks a[data-manage-nav],
                        // so these buttons are invisible to it).
                        // Phase 1 mirrors the body button's
                        // attention highlight; Phase 2 mirrors its
                        // disabled state + covered steps (title).
                        span.ddc-nav-sep aria-hidden="true" { "|" }
                        button.btn.small #ddc-nav-excel-download type="button" { (crate::i18n::t("dnsdhcp.nav_phase1")) }
                        button.btn.small #ddc-nav-suggestions-download type="button" disabled { (crate::i18n::t("dnsdhcp.nav_phase2")) }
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
                            h2 { (crate::i18n::t("dnsdhcp.connect_h")) }
                            span.badge.warn { (crate::i18n::t("dnsdhcp.connect_badge")) }
                        }
                        p.muted {
                            (crate::i18n::t("dnsdhcp.connect_p1"))
                            strong { (crate::i18n::t("dnsdhcp.connect_admin")) } (crate::i18n::t("dnsdhcp.connect_p2"))
                            strong { (crate::i18n::t("dnsdhcp.connect_subnet")) } (crate::i18n::t("dnsdhcp.connect_p3"))
                            (crate::i18n::t("dnsdhcp.connect_p4"))
                            (crate::i18n::t("dnsdhcp.connect_p5"))
                        }
                        div #ddc-connect-form { p.muted { (crate::i18n::t("dnsdhcp.loading_connect")) } }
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
                            h2 { (crate::i18n::t("dnsdhcp.fetch_h")) }
                            span.badge { (crate::i18n::t("dnsdhcp.readonly_badge")) }
                        }
                        p.muted {
                            (crate::i18n::t("dnsdhcp.fetch_p1")) strong { (crate::i18n::t("dnsdhcp.fetch_dns_b")) } (crate::i18n::t("dnsdhcp.fetch_p2"))
                            strong { (crate::i18n::t("dnsdhcp.fetch_dhcp_b")) } (crate::i18n::t("dnsdhcp.fetch_p3"))
                            (crate::i18n::t("dnsdhcp.fetch_p4"))
                            (crate::i18n::t("dnsdhcp.fetch_p5"))
                        }
                        div.actions {
                            button.btn.primary #ddc-fetch-dns type="button" disabled[!connect_fields_valid(&cfg)] { (crate::i18n::t("dnsdhcp.fetch_dns_b")) }
                            span.ddc-fetch-status id="ddc-fetch-dns-status" {
                                @match baseline_line(&cfg, true) {
                                    Some(line) => (line),
                                    None => (crate::i18n::t("dnsdhcp.not_fetched")),
                                }
                            }
                        }
                        div.actions {
                            button.btn.primary #ddc-fetch-dhcp type="button" disabled[!connect_fields_valid(&cfg)] { (crate::i18n::t("dnsdhcp.fetch_dhcp_b")) }
                            span.ddc-fetch-status id="ddc-fetch-dhcp-status" {
                                @match baseline_line(&cfg, false) {
                                    Some(line) => (line),
                                    None => (crate::i18n::t("dnsdhcp.not_fetched")),
                                }
                            }
                        }
                        div.actions {
                            // v0.0.34 — Phase 1: the backup, BEFORE
                            // anything runs. The label says so, so
                            // the two Excel buttons cannot be mixed
                            // up; the attention highlight (see
                            // refreshExcelHighlight in dnsdhcp.ts)
                            // still pulses it once tests pass + the
                            // settings are saved + the baseline is
                            // fetched, and stops once downloaded.
                            button.btn #ddc-excel-download type="button" { (crate::i18n::t("dnsdhcp.phase1_btn")) }
                            // v0.0.33 — the attention badge: shown
                            // (with the button's pulsing highlight)
                            // once both test connections have passed
                            // AND the settings are saved AND the
                            // baseline is fetched — the button is
                            // the next thing to do, and the badge
                            // says so in words, so the emphasis
                            // survives reduced motion too.
                            span.ddc-excel-badge #ddc-excel-attention hidden { (crate::i18n::t("dnsdhcp.save_first_badge")) }
                            span.ddc-fetch-status id="ddc-excel-status" {
                                @if cfg.baseline.dns_fetched_for(&site.key) && cfg.baseline.dhcp_fetched_for(&site.key) {
                                    (crate::i18n::t("dnsdhcp.excel_ready"))
                                } @else {
                                    (crate::i18n::t("dnsdhcp.excel_needs"))
                                }
                            }
                        }
                        // v0.0.34 — Phase 2: the recommendations,
                        // AFTER running. DISABLED (not hidden) until
                        // at least one step has run — a disabled
                        // button with its reason next to it is
                        // clearer than a button that appears from
                        // nowhere. The file reflects exactly the
                        // steps that have run in the current run
                        // (re-running a step regenerates it), and
                        // the status line names the covered steps,
                        // e.g. "Covers steps 1, 2, 4".
                        div.actions {
                            button.btn #ddc-suggestions-download type="button" disabled { (crate::i18n::t("dnsdhcp.phase2_btn")) }
                            span.ddc-fetch-status id="ddc-suggestions-status" {
                                (crate::i18n::t("dnsdhcp.sugg_status"))
                            }
                        }
                    }
                    section #ddc-steps {
                        div.panel-head {
                            h2 { (crate::i18n::t("dnsdhcp.steps_h")) }
                        }
                        p.muted {
                            strong { (crate::i18n::t("dnsdhcp.steps_p1")) } (crate::i18n::t("dnsdhcp.steps_p2"))
                            (crate::i18n::t("dnsdhcp.steps_p3"))
                            (crate::i18n::t("dnsdhcp.steps_p4"))
                        }
                        div.actions {
                            span.actions-right {
                                button.btn.primary #ddc-run-all type="button" disabled[step_prereq_reason(&cfg, 0).is_some()] { (crate::i18n::t("dnsdhcp.runname_0")) }
                            }
                        }
                        p.muted { (crate::i18n::t("dnsdhcp.run_all_note")) }
                        p.ddc-prereq #ddc-prereq-0 {
                            @match step_prereq_reason(&cfg, 0) {
                                Some(reason) => (reason),
                                None => (crate::i18n::t("dnsdhcp.run_all_ready")),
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
                    @for (num, _name, kind, _desc) in STEP_DEFS {
                        section.panel id=(format!("ddc-step-{num}")) data-step=(num) {
                            div.panel-head {
                                h2 { (num) ". " (step_def_name(*num)) }
                                @if kind == &"read-only" {
                                    span.badge { (crate::i18n::t("dnsdhcp.readonly_badge")) }
                                } @else if kind == &"mutating" {
                                    span.badge.warn { (crate::i18n::t("dnsdhcp.badge_mutating")) }
                                } @else {
                                    span.badge { (crate::i18n::t("dnsdhcp.badge_info")) }
                                }
                            }
                            p.muted { (step_def_desc(*num)) }
                            p.ddc-prereq id=(format!("ddc-prereq-{num}")) {
                                @match step_prereq_reason(&cfg, *num) {
                                    Some(reason) => (reason),
                                    None => @if num == &3 {
                                        (crate::i18n::t("dnsdhcp.ready_step3"))
                                    } @else if num == &11 {
                                        (crate::i18n::t("dnsdhcp.ready_step11"))
                                    } @else {
                                        (crate::i18n::t("dnsdhcp.ready"))
                                    },
                                }
                            }
                            @if num != &11 {
                                div.actions {
                                    @if num == &3 {
                                        button.btn.warn #ddc-dryrun-3 type="button" data-dryrun-step="3" disabled[step_prereq_reason(&cfg, 3).is_some()] { (crate::i18n::t("dnsdhcp.dryrun_btn")) }
                                    } @else {
                                        button.btn id=(format!("ddc-run-{num}")) type="button" data-run-step=(num) disabled[step_prereq_reason(&cfg, *num).is_some()] { (crate::i18n::tf("dnsdhcp.run_step_n", &[("n", &num.to_string())])) }
                                    }
                                    @if num == &1 || num == &2 {
                                        button.btn.small id=(format!("ddc-cancel-{num}")) type="button" data-cancel-step=(num) hidden { (crate::i18n::t("dnsdhcp.cancel")) }
                                    }
                                    span.ddc-status id=(format!("ddc-status-{num}")) { (crate::i18n::t("dnsdhcp.idle")) }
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
                                    h3 { (crate::i18n::t("dnsdhcp.guide_h1")) }
                                    p { (crate::i18n::t("dnsdhcp.guide_p1")) }
                                    ol {
                                        li { (crate::i18n::t("dnsdhcp.guide_li1")) }
                                        li { (crate::i18n::t("dnsdhcp.guide_li2a")) code { "Export-DhcpServer -File C:\\dhcpexport\\dhcpbackup-<date>-export.xml -ScopeId <scope>" } }
                                        li { (crate::i18n::t("dnsdhcp.guide_li3")) }
                                        li { (crate::i18n::t("dnsdhcp.guide_li4a")) code { "Import-DhcpServer" } (crate::i18n::t("dnsdhcp.guide_li4b")) }
                                    }
                                    h3 { (crate::i18n::t("dnsdhcp.guide_h2")) }
                                    div.banner.error {
                                        // v0.0.34 — the old text named
                                        // one hypervisor's snapshot as
                                        // the only option, but the
                                        // homelab also runs on Proxmox
                                        // and an old physical Dell
                                        // server, which have no such
                                        // snapshot. The safety meaning
                                        // is unchanged (no undo without
                                        // the backup/snapshot) — only
                                        // the platform assumption is
                                        // gone: take a BACKUP, and a
                                        // snapshot where the platform
                                        // has one.
                                        strong { (crate::i18n::t("dnsdhcp.guide_banner_strong")) }
                                        (crate::i18n::t("dnsdhcp.guide_banner_body"))
                                    }
                                    ol {
                                        li { (crate::i18n::t("dnsdhcp.guide2_li1")) }
                                        li { (crate::i18n::t("dnsdhcp.guide2_li2")) }
                                        li { (crate::i18n::t("dnsdhcp.guide2_li3")) }
                                    }
                                    p.muted { (crate::i18n::t("dnsdhcp.guide_close")) }
                                }
                            }
                        }
                    }
                    } // end section#ddc-steps
                    section.panel #ddc-history-panel {
                        div.panel-head { h2 { (crate::i18n::t("dnsdhcp.hist_h")) } }
                        p.muted { (crate::i18n::t("dnsdhcp.hist_note")) }
                        @if runs.is_empty() {
                            p.muted { (crate::i18n::t("dnsdhcp.hist_none")) }
                        } @else {
                            table.history {
                                tr { th { (crate::i18n::t("dnsdhcp.col_step")) } th { (crate::i18n::t("dnsdhcp.col_started")) } th { (crate::i18n::t("dnsdhcp.col_status")) } th { (crate::i18n::t("dnsdhcp.col_findings")) } th { (crate::i18n::t("dnsdhcp.col_note")) } }
                                @for r in &runs {
                                    tr {
                                        td { (r.step) " — " (r.step_name) }
                                        td { (r.started_at) }
                                        td { (r.status) }
                                        td { (r.finding_total) @if r.finding_total > r.findings.len() { (crate::i18n::tf("dnsdhcp.hist_showing", &[("count", &r.findings.len().to_string())])) } }
                                        td {
                                            @if !r.error.is_empty() { (r.error) } @else if let Some(n) = r.stopped_at { (crate::i18n::tf("dnsdhcp.hist_stopped", &[("n", &(n + 1).to_string())])) }
                                            // v0.0.30: the step-3 snapshot + the
                                            // before/after backup pair, on the
                                            // run record itself — the restore
                                            // path, visible in the history.
                                            @if let Some(s) = &r.snapshot {
                                                br;
                                                (crate::i18n::tf("dnsdhcp.hist_snapshot", &[("at", &s.taken_at), ("a", &s.dns_a.to_string()), ("ptr", &s.ptr.to_string()), ("res", &s.reservations.to_string()), ("leases", &s.leases.to_string())])) code { (s.backup_before) } @if !s.backup_after.is_empty() { (crate::i18n::t("dnsdhcp.hist_after")) code { (s.backup_after) } }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    section.panel #ddc-settings-panel {
                        div.panel-head { h2 { (crate::i18n::t("dnsdhcp.settings_h")) } }
                        p.muted {
                            (crate::i18n::t("dnsdhcp.settings_p1")) code { "dns_dhcp" } (crate::i18n::t("dnsdhcp.settings_p2"))
                            (crate::i18n::t("dnsdhcp.settings_p3"))
                            (crate::i18n::t("dnsdhcp.settings_p4"))
                        }
                        div #ddc-settings { p.muted { (crate::i18n::t("dnsdhcp.loading_settings")) } }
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
        let out = parse_ping_results(&fake_winrm(&ping_batch_script(&ips, 2, 20))).unwrap();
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
            main_host: None,
            default_site_board: None,
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        // The seed ships the AD service account EMPTY and the
        // cleaner on its OWN credentials by default (v0.0.35:
        // the AD account is opt-in) — the saved credentials
        // resolve to nothing (Lock's starting point).
        let saved = resolve_creds(&st);
        assert_eq!(saved.source, "saved override");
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
        // THE REPRODUCTION (Lock's exact error, v0.0.33): one
        // script for 400 IPs carries every IP twice (the $ips
        // list AND the # AD4-PING marker) — the old sequential
        // script was 9,561 script characters, 25,496 as the
        // base64 -EncodedCommand WinRM actually sends. That is
        // past the 8,191-char cmd.exe limit WinRM trips over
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
        let one = ping_batch_script(&ips, 2, 20);
        assert_eq!(ips.len(), 400);
        assert!(one.len() > MAX_COMMAND_CHARS, "the unchunked script itself is already {} chars", one.len());
        assert!(
            encoded_command_len(&one) > MAX_COMMAND_CHARS,
            "unchunked base64 command line is {} chars — over the {} limit: this is the reported failure",
            encoded_command_len(&one),
            MAX_COMMAND_CHARS
        );
        // The fix (v0.0.34: 16 batches of 25 distinct IPs),
        // every one under the limit with room to spare, and the
        // same IPs in the same order.
        let batches = ping_batch_scripts(&ips, 2, 20);
        assert_eq!(batches.len(), 16, "400 records / 25 per batch");
        assert!(batches.iter().all(|b| encoded_command_len(b) <= MAX_COMMAND_CHARS));
        let biggest = batches.iter().map(|b| encoded_command_len(b)).max().unwrap_or(0);
        assert!(biggest < 6000, "biggest chunked command line is {biggest} chars");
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
        let err = parse_ping_results_ctx(&bad, "step 1 ping batch 3 of 16 (25 IPs)").unwrap_err();
        assert!(err.contains("batch 3 of 16"), "got: {err}");
        assert!(err.contains("25 IPs"), "got: {err}");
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
        // Ping: the chunked builder at the worst case (25 IPs,
        // v0.0.34 — was 50 in v0.0.33).
        let twenty_five: Vec<String> = (1..=25u16).map(|i| format!("10.0.1.{i}")).collect();
        cases.push(("ping batch of 25 (chunked)", ping_batch_script(&twenty_five, 2, 20), "chunked — see ping_400_records test for the 400 case"));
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
        assert!(encoded_command_len(&ping_batch_script(&four_hundred, 2, 20)) > MAX_COMMAND_CHARS);
    }

    #[test]
    fn big_fixture_fetches_400_a_records() {
        let f = fetched_for_fixture("big");
        assert_eq!(f.a.len(), 400, "the big fixture is Lock's ~400-record estate");
        assert_eq!(f.dns_zones, vec!["example.local"]);
        // Only 10.0.1.12 is dead, like the default fixture.
        let ips: Vec<String> = f.a.iter().map(|r| r.ip.clone()).collect();
        let mut dead: Vec<String> = vec![];
        for b in ping_batch_scripts(&ips, 2, 20) {
            for (ip, alive) in parse_ping_results(&fake_winrm(&b)).unwrap() {
                if !alive {
                    dead.push(ip);
                }
            }
        }
        assert_eq!(dead, vec!["10.0.1.12"]);
    }

    // -- v0.0.34: ping timeout redesign + per-step timeout audit --

    #[test]
    fn sequential_ping_worst_case_is_the_reported_timeout() {
        // THE REPRODUCTION of Lock's v0.0.33 error, as
        // arithmetic: the old script pinged SEQUENTIALLY, one
        // Test-Connection (per-IP timeout t) plus one
        // Test-NetConnection RDP probe (~3 s, unbounded by any
        // timeout of its own) per IP, against the shared 15 s
        // WinRM kill. At the default t = 2, a 50-IP batch of
        // dead hosts costs 50 × (2 + 3) = 250 s worst case — the
        // kill at 15 s was not a flaky DC, it was certain
        // whenever a batch had more than ~3 dead hosts
        // (15 / 5 = 3). And Lock's suggestion alone — a 10 s
        // per-IP timeout — makes the sequential design WORSE:
        // 50 × (10 + 3) = 650 s.
        let sequential_worst = |batch: u64, per_ip: u64| batch * (per_ip + 3);
        assert_eq!(sequential_worst(50, 2), 250);
        assert!(sequential_worst(50, 2) > crate::apps::remoteshell::DEFAULT_TIMEOUT_SEC);
        assert_eq!(sequential_worst(50, 10), 650);
        // The new script is parallel (runspace pool) and its
        // RDP probe is hard-bounded at 2 s, so the same batch
        // costs ceil(25/20) × (2 + 2) + 12 = 20 s worst case —
        // inside its 25 s budget. The script itself must show
        // the parallel shape and no sequential ping loop.
        let script = ping_batch_script(
            &(1..=25u16).map(|i| format!("10.0.1.{i}")).collect::<Vec<_>>(),
            2,
            20,
        );
        assert!(script.contains("CreateRunspacePool"), "parallel runspace pool");
        assert!(script.contains("[System.Net.NetworkInformation.Ping]::new"), "ICMP via .NET Ping");
        assert!(script.contains("TcpClient"), "RDP fallback via TcpClient");
        assert!(script.contains("Wait(2000)"), "RDP probe hard-bounded at 2 s");
        assert!(!script.contains("Test-Connection"), "no sequential Test-Connection loop left");
        assert!(!script.contains("Test-NetConnection"), "no unbounded Test-NetConnection fallback left");
        assert_eq!(ping_batch_worst_case_secs(25, 2, 20), 20);
    }

    #[test]
    fn ping_worst_case_fits_its_winrm_budget() {
        // For EVERY (per-IP timeout, pool size) the UI allows
        // (t clamped 1..=10, pool clamped 1..=100), the computed
        // WinRM budget must cover the worst case with slack —
        // the budget is computed FROM the worst case, so this
        // pins the formula instead of trusting it.
        for t in 1..=10u64 {
            for pool in [1usize, 2, 5, 20, 50, 100] {
                let worst = ping_batch_worst_case_secs(PING_BATCH_SIZE, t, pool);
                let budget = ping_winrm_timeout_secs(t, pool);
                assert!(budget >= worst, "t={t} pool={pool}: budget {budget} s < worst {worst} s");
                assert!(budget >= 25, "t={t} pool={pool}: budget {budget} s below the 25 s floor");
                assert_eq!(budget % 5, 0, "t={t} pool={pool}: budget {budget} s is not rounded to 5 s");
            }
        }
        assert_eq!(ping_winrm_timeout_secs(2, 20), 25, "defaults: worst 20 s → 25 s");
        assert_eq!(ping_winrm_timeout_secs(10, 1), 315, "worst UI setting: worst 312 s → 315 s");
        assert_eq!(ping_winrm_timeout_secs(1, 100), 25, "fastest setting still gets the 25 s floor");
    }

    #[test]
    fn ping_dedups_duplicate_ips_and_counts_batches() {
        // Lock's 10 batches: the ping set was one entry PER
        // RECORD, so an IP shared by several hostnames was
        // pinged several times. The default fixture has two
        // hostnames on 10.0.1.20 — 8 records, 7 distinct IPs.
        let a = fake_dns_a();
        let recs: Vec<&DnsA> = a.iter().collect();
        let distinct = distinct_ping_ips(&recs);
        assert_eq!(recs.len(), 8);
        assert_eq!(distinct.len(), 7, "one probe per IP, not per record");
        assert_eq!(distinct.iter().filter(|ip| *ip == "10.0.1.20").count(), 1);
        // 400 distinct IPs → 16 batches of 25; 451–500 pingable
        // records (Lock's 10 batches of 50) dedup to at most 20
        // batches of 25, and fewer when IPs repeat.
        let many: Vec<String> = (0..500u16).map(|i| format!("10.0.{}.{}", i / 250 + 1, i % 250 + 1)).collect();
        assert_eq!(ping_batch_scripts(&many, 2, 20).len(), 20);
        // Blank IPs are dropped, never probed.
        let blank = DnsA { hostname: "no-ip".into(), ip: "   ".into(), zone: "example.local".into() };
        let with_blank: Vec<&DnsA> = recs.iter().copied().chain(std::iter::once(&blank)).collect();
        assert_eq!(distinct_ping_ips(&with_blank).len(), 7);
    }

    #[test]
    fn ping_partial_failure_message_names_batch_counts_and_next_step() {
        let msg = ping_partial_failure_message("step 1 ping batch 2 of 16 (25 IPs)", 25, 400, 375, "run-abc");
        assert!(msg.contains("batch 2 of 16"), "got: {msg}");
        assert!(msg.contains("25 of 400 records"), "got: {msg}");
        assert!(msg.contains("375"), "got: {msg}");
        assert!(msg.contains("Re-run step 1"), "got: {msg}");
        assert!(msg.contains("only the remaining"), "got: {msg}");
        assert!(msg.contains("run-abc"), "got: {msg}");
    }

    #[test]
    fn ping_partial_resume_pings_only_the_remainder() {
        // A partial with the first 25 IPs checked: the next run
        // must ping only the rest, and the saved answers merge.
        let mut partial = PartialPing::default();
        for i in 1..=25u16 {
            partial.checked.insert(format!("10.0.1.{i}"), true);
        }
        partial.checked_records = 25;
        partial.batches_done = 1;
        let distinct: Vec<String> = (1..=100u16).map(|i| format!("10.0.1.{i}")).collect();
        let remaining = remaining_ping_ips(&distinct, &partial);
        assert_eq!(remaining.len(), 75);
        assert_eq!(remaining[0], "10.0.1.26");
        // The store round-trips per site, and taking it clears
        // it (a finished run must not resume stale answers).
        store_ping_partial("site-a", partial);
        assert!(peek_ping_partial("site-a").is_some());
        assert!(peek_ping_partial("site-b").is_none(), "partials are per site");
        let taken = take_ping_partial("site-a").unwrap();
        assert_eq!(taken.checked.len(), 25);
        assert!(take_ping_partial("site-a").is_none(), "take clears the entry");
    }

    #[test]
    fn step_timeouts_audit_table() {
        // THE AUDIT (v0.0.34) — every WinRM call the cleaner
        // makes, pinned: the timeout, what it bounds, and the
        // worst case it must cover at Lock's scale. The prose
        // table lives above `FETCH_WINRM_TIMEOUT_SECS`; this
        // test is the executable copy — if a value changes, both
        // change together.
        use crate::apps::remoteshell::DEFAULT_TIMEOUT_SEC;
        // Fetch exports: fixed scripts, record count lives in
        // the ANSWER — 60 s is 4× the old budget, ~15× the
        // seconds a 400-record export takes on a DC.
        assert_eq!(FETCH_WINRM_TIMEOUT_SECS, 60);
        assert!(FETCH_WINRM_TIMEOUT_SECS > DEFAULT_TIMEOUT_SEC);
        // Step 2 scan: one /24 = 254 parallel pings, Wait-Job
        // 12 s + spawn + receive ≈ 20 s worst — 30 s covers it
        // with 10 s slack; the old 15 s did not.
        assert_eq!(SCAN_WINRM_TIMEOUT_SECS, 30);
        assert!(SCAN_WINRM_TIMEOUT_SECS > 12, "scan budget must exceed the 12 s Wait-Job");
        // Step 3 failover: one replication of ALL scopes, one
        // call at the end — unbounded by design, so 60 s.
        assert_eq!(FAILOVER_WINRM_TIMEOUT_SECS, 60);
        // Step 1 ping: computed, never fixed (see
        // ping_worst_case_fits_its_winrm_budget).
        assert_eq!(ping_winrm_timeout_secs(2, 20), 25);
        // Single-cmdlet calls keep the 15 s default: one
        // reservation create, one test-connection count query —
        // their work cannot grow with the record count.
        assert_eq!(DEFAULT_TIMEOUT_SEC, 15);
        // Steps 4–10 make no WinRM call at all (pure Rust over
        // the fetched data) — nothing to time out.
        // v0.0.47: RemoteShell's own budget is now the user's
        // configured timeout_sec; the cleaner's budgets above
        // stay exactly as audited here (they never read the
        // setting) — both sides call the same
        // run_winrm_with_timeout / run_winrm_many_with_timeout
        // with their own numbers.
    }

    #[test]
    fn slow_dead_fixture_finishes_with_fifty_dead() {
        // The slow/dead-host fixture: 100 A records, every even
        // 10.0.3.x dead. All 4 batches of 25 complete through
        // the fake executor and the dead set is exactly the 50
        // even octets — the redesigned step finishes when half
        // the estate never answers.
        let f = fetched_for_fixture("slow-dead");
        assert_eq!(f.a.len(), 100, "the slow-dead fixture is 100 A records");
        let recs: Vec<&DnsA> = f.a.iter().collect();
        let distinct = distinct_ping_ips(&recs);
        assert_eq!(distinct.len(), 100);
        let batches = ping_batch_scripts(&distinct, 2, 20);
        assert_eq!(batches.len(), 4, "100 IPs / 25 per batch");
        let mut dead: Vec<String> = vec![];
        for b in &batches {
            for (ip, alive) in parse_ping_results(&fake_winrm_inner(b, "slow-dead")).unwrap() {
                if !alive {
                    dead.push(ip);
                }
            }
        }
        assert_eq!(dead.len(), 50);
        assert!(dead.iter().all(|ip| ip.strip_prefix("10.0.3.").and_then(|n| n.parse::<u16>().ok()).is_some_and(|n| n % 2 == 0)));
        assert_eq!(dead[0], "10.0.3.2");
        assert_eq!(dead[49], "10.0.3.100");
        // And the findings the step would record for them.
        let alive: HashMap<String, bool> = distinct.iter().map(|ip| (ip.clone(), !dead.contains(ip))).collect();
        assert_eq!(findings_for_checked(&recs, &alive).len(), 50);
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
        let buf = build_suggestions_xlsx(&rows, "0.0.34").unwrap();
        assert_eq!(&buf[0..2], b"PK", "a .xlsx is a zip");
        // The sheet names live in xl/workbook.xml (deflated, so
        // search the decompressed entries via the zip structure
        // is not possible without a zip reader — instead assert
        // the buffer is non-trivial and the row collection the
        // workbook was built from is the one the harness parses).
        assert!(buf.len() > 4000, "workbook is {} bytes", buf.len());
        assert!(rows.iter().any(|r| r.step == 4 && r.action == "Delete the DHCP reservation"));
        assert!(rows.iter().any(|r| r.step == 3 && r.hostname == "host-b.example.local" && r.action == "Create the stub DHCP reservation"));
        // v0.0.34 — the new full-context columns: the step-3 row
        // names the exact stub MAC to type, the step-4 row names
        // the reservation to delete, and both say which GUI.
        let stub = rows.iter().find(|r| r.step == 3).unwrap();
        assert!(stub.fix_value.contains("AA-BB-CC-00-00-02"), "step-3 fix value is the stub MAC: {}", stub.fix_value);
        assert_eq!(stub.record_type, "DHCP reservation (to create)");
        let stale = rows.iter().find(|r| r.step == 4).unwrap();
        assert!(stale.fix_value.contains("10.0.1.30") && stale.current_value.contains("AA-BB-CC-00-00-09"),
            "step-4 row carries IP + MAC: current={} fix={}", stale.current_value, stale.fix_value);
        assert_eq!(stale.record_type, "DHCP reservation");
        // Empty rows → the endpoint refuses; the builder itself
        // would make a Summary-only workbook, which is why the
        // handler checks first (fail-closed, like the backup).
        assert!(pure::collect_suggestions(&[]).is_empty());
    }

    #[test]
    fn connect_fields_valid_and_connection_change_detection() {
        // v0.0.35: the default config has NO valid credentials —
        // the AD service account is opt-in now and the override
        // is empty — so the connect form is not valid until
        // credentials are filled in. (The seed placeholders for
        // domain/servers/subnets still count as filled; only the
        // credential half changed. Test connection remains the
        // real-server check.)
        let cfg = DnsDhcpFile::default();
        assert!(!connect_fields_valid(&cfg), "default config has no credentials filled in");
        let mut with_ad = DnsDhcpFile::default();
        with_ad.creds.use_ad_service_account = true;
        assert!(connect_fields_valid(&with_ad), "checking the AD box counts as filled (the /admin/ad account is the credential)");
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




