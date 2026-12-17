

//! DNS/DHCP Cleaner — PURE comparison logic (v0.0.28).
//!
//! Everything in this file is deterministic and WinRM-free, so it
//! is unit-tested here without a Windows box. The handlers in
//! `mod.rs` only fetch data (PowerShell → JSON) and call these
//! functions; a bug in the comparison can never write anything —
//! only step 3 writes, and only from a reviewed dry-run list.
//!
//! PS1 BUGS FIXED HERE (do not reintroduce them):
//! * Step 5 listed EVERY active lease and never checked for a
//!   reservation — `leases_without_reservation` actually checks.
//! * Step 9 only reported when the PTR count was > 1 — a single
//!   wrong PTR was invisible. `cross_check_a_ptr` reports a single
//!   mismatched PTR too.
//! * The `fa` branch of step 9 tested a stale `$ptr_ip` from the
//!   previous iteration — every finding here is computed from the
//!   current record only.
//! * Stub-MAC uniqueness was checked against leases in ONE scope
//!   only — `missing_reservations` checks reservations AND leases
//!   across ALL scopes.
//! * Scope was derived by assuming /24 from the IP (`-replace
//!   "\.[0-9]+$",".0"`) — `scope_for_ip` matches the configured
//!   scopes by longest prefix, and a missing scope is an explicit
//!   empty string the dry-run shows, never a guessed /24.
//! * Step 3's only guard was "exit if either list is empty", which
//!   is exactly what a failed fetch looks like — the handlers
//!   distinguish "fetched, genuinely empty" from "fetch failed"
//!   and abort on failure (see mod.rs `fetch_dns_dhcp`).
//!
//! SOUJI BUGS DROPPED (not copied): `reservations_have_options_set`
//! keys its option map wrong; `OLD_DOMAIN_ENTRIES` binds never
//! happen; `fetch_dns_ping_failures` returns duplicates;
//! `leases_with_no_reservations` skips NULL hostnames — here a
//! lease with an empty hostname is still reported (the detail says
//! so), because an unnamed lease is a finding, not a non-event.

use std::collections::{HashMap, HashSet};

use crate::model::{DnsDhcpFinding, DnsDhcpPlanned};

/// The record structs live in `crate::model` (v0.0.32 — the
/// baseline STORES them, and `model` is the library crate, so they
/// cannot live in this server-only module). The null tolerance
/// (`null_to_empty` in model.rs) travels with them: a JSON `null`
/// in any String field reads as `""` (v0.0.31 item 4a — a present
/// `null` is not a missing field, and `#[serde(default)]` alone
/// does not tolerate it). Re-exported here so every existing
/// `pure::{DnsA, PtrRec, DhcpRes, DhcpLease}` use keeps working.
pub use crate::model::{DhcpLease, DhcpRes, DnsA, PtrRec};

/// Lowercase, strip a trailing dot — the normalisation every
/// hostname comparison in this file goes through, so
/// `HOST.example.local.` and `host.example.local` are the same name.
pub fn normalize_host(s: &str) -> String {
    s.trim().trim_end_matches('.').to_lowercase()
}

/// A bare label (`host-a`) in a zone becomes its FQDN; an already
/// qualified name is just normalised.
pub fn fqdn(host: &str, zone: &str) -> String {
    let h = normalize_host(host);
    if h.contains('.') || zone.trim().is_empty() {
        h
    } else {
        format!("{}.{}", h, normalize_host(zone))
    }
}

/// The hostname a finding / detail line shows for an A record.
/// An empty hostname must never render as the bare zone
/// (fqdn("", "example.local") is ".example.local") — it renders
/// as "(no hostname)", the same wording step 5 already used for
/// a nameless lease.
pub fn display_fqdn(host: &str, zone: &str) -> String {
    let f = fqdn(host, zone);
    if f.is_empty() || f.starts_with('.') {
        "(no hostname)".to_string()
    } else {
        f
    }
}

/// "AA-BB-CC-DD-EE-FF" / "aa:bb:..." -> "AABBCCDDEEFF" (the
/// canonical form MAC comparisons use).
pub fn normalize_mac(s: &str) -> String {
    s.chars().filter(|c| c.is_ascii_alphanumeric()).collect::<String>().to_uppercase()
}

fn parse_ipv4(s: &str) -> Option<u32> {
    let parts: Vec<&str> = s.trim().split('.').collect();
    if parts.len() != 4 {
        return None;
    }
    let mut out: u32 = 0;
    for p in parts {
        let n: u32 = p.parse().ok()?;
        if n > 255 {
            return None;
        }
        out = (out << 8) | n;
    }
    Some(out)
}

fn parse_cidr(s: &str) -> Option<(u32, u8)> {
    let (addr, prefix) = s.trim().split_once('/')?;
    let prefix: u8 = prefix.parse().ok()?;
    if prefix > 32 {
        return None;
    }
    let ip = parse_ipv4(addr)?;
    let mask: u32 = if prefix == 0 { 0 } else { u32::MAX << (32 - prefix) };
    Some((ip & mask, prefix))
}

fn ipv4_string(n: u32) -> String {
    format!("{}.{}.{}.{}", (n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255)
}

/// The scope for an IP: the configured scope with the LONGEST
/// matching prefix. Never a guessed /24 — an IP outside every
/// configured scope returns None, and the caller shows that
/// instead of inventing a scope. Returns the scope's network
/// address (e.g. "10.0.1.0" for 10.0.1.0/24).
pub fn scope_for_ip(ip: &str, scopes: &[String]) -> Option<String> {
    let addr = parse_ipv4(ip)?;
    let mut best: Option<(u8, u32)> = None;
    for s in scopes {
        let Some((net, prefix)) = parse_cidr(s) else { continue };
        let mask: u32 = if prefix == 0 { 0 } else { u32::MAX << (32 - prefix) };
        if addr & mask == net && best.map(|(p, _)| prefix > p).unwrap_or(true) {
            best = Some((prefix, net));
        }
    }
    best.map(|(_, net)| ipv4_string(net))
}

/// Reverse-lookup zone + last octet for an IP, e.g. 10.0.1.10 ->
/// ("1.0.10.in-addr.arpa", "10") — the PS1's step-9 derivation,
/// as a pure function (the `fa`-branch stale-variable bug cannot
/// happen here: both values come from this one call).
pub fn derive_reverse_ip(ip: &str) -> Option<(String, String)> {
    let parts: Vec<&str> = ip.trim().split('.').collect();
    if parts.len() != 4 || parts.iter().any(|p| p.parse::<u32>().is_err()) {
        return None;
    }
    Some((
        format!("{}.{}.{}.in-addr.arpa", parts[2], parts[1], parts[0]),
        parts[3].to_string(),
    ))
}

/// v0.0.32 — dedup EXACT-duplicate A records (same hostname + IP
/// + zone, after trimming). The old export queried zone1 AND
/// zone2, and the seed ships zone1 == zone2 == "example.local",
/// so the same zone was queried twice and every A record counted
/// twice in the worst reading of the data; the new export
/// enumerates each zone once, and this is the belt-and-braces
/// second line: a record that still arrives twice (a zone listed
/// twice by the server, a hand-merged export) is stored once.
/// Order is first-seen order. PTR / reservation / lease rows are
/// NOT deduped here — two PTRs for one IP are a real finding
/// (step 8), and two reservations for one IP are data, not a
/// duplicate export.
pub fn dedup_a(records: &[DnsA]) -> Vec<DnsA> {
    let mut seen: HashSet<(String, String, String)> = HashSet::new();
    let mut out: Vec<DnsA> = vec![];
    for r in records {
        let key = (r.hostname.trim().to_string(), r.ip.trim().to_string(), r.zone.trim().to_string());
        if seen.insert(key) {
            out.push(r.clone());
        }
    }
    out
}

/// Per-zone / per-scope counts in first-seen order (the same
/// order the fetch returned them in — the display order, not
/// alphabetical). These are what the fetch response, the status
/// line and the Excel Summary sheet all show, so a zone with 0
/// records is visible as a MISSING zone (it never appears here)
/// instead of being averaged away into one global number.
pub fn count_a_by_zone(records: &[DnsA]) -> Vec<(String, usize)> {
    count_by_key(records.iter().map(|r| r.zone.clone()))
}

pub fn count_ptr_by_zone(records: &[PtrRec]) -> Vec<(String, usize)> {
    count_by_key(records.iter().map(|r| r.zone.clone()))
}

pub fn count_res_by_scope(records: &[DhcpRes]) -> Vec<(String, usize)> {
    count_by_key(records.iter().map(|r| r.scope.clone()))
}

pub fn count_leases_by_scope(records: &[DhcpLease]) -> Vec<(String, usize)> {
    count_by_key(records.iter().map(|r| r.scope.clone()))
}

fn count_by_key(keys: impl Iterator<Item = String>) -> Vec<(String, usize)> {
    let mut order: Vec<String> = vec![];
    let mut counts: Vec<usize> = vec![];
    for k in keys {
        match order.iter().position(|x| *x == k) {
            Some(i) => counts[i] += 1,
            None => {
                order.push(k);
                counts.push(1);
            }
        }
    }
    order.into_iter().zip(counts).collect()
}

fn finding(hostname: &str, ip: &str, mac: &str, zone: &str, scope: &str, detail: &str) -> DnsDhcpFinding {
    DnsDhcpFinding {
        hostname: hostname.to_string(),
        ip: ip.to_string(),
        mac: mac.to_string(),
        zone: zone.to_string(),
        scope: scope.to_string(),
        detail: detail.to_string(),
        reviewed: false,
        run_id: String::new(),
        run_index: 0,
    }
}

/// Step 7 — duplicate forward A records: two or more hostnames
/// sharing one IP. One finding per duplicated IP (the PS1 grouped
/// the same way, per zone).
pub fn duplicate_a(records: &[DnsA]) -> Vec<DnsDhcpFinding> {
    let mut by_ip: HashMap<String, Vec<&DnsA>> = HashMap::new();
    for r in records {
        // An IP-less record has nothing to group by: two of them
        // would otherwise "duplicate" each other on the empty
        // string, a finding about nothing (v0.0.31 item 4a).
        if r.ip.trim().is_empty() {
            continue;
        }
        by_ip.entry(r.ip.trim().to_string()).or_default().push(r);
    }
    let mut out: Vec<DnsDhcpFinding> = vec![];
    for (ip, group) in by_ip {
        if group.len() > 1 {
            let names: Vec<String> = group.iter().map(|r| display_fqdn(&r.hostname, &r.zone)).collect();
            out.push(finding(
                &names.join(", "),
                &ip,
                "",
                &group[0].zone,
                "",
                &format!("{} A records share {}: {}", group.len(), ip, names.join(", ")),
            ));
        }
    }
    out.sort_by(|a, b| a.ip.cmp(&b.ip));
    out
}

/// Step 8 — duplicate PTR records: two or more PTR targets for one
/// IP. One finding per duplicated IP.
pub fn duplicate_ptr(records: &[PtrRec]) -> Vec<DnsDhcpFinding> {
    let mut by_ip: HashMap<String, Vec<&PtrRec>> = HashMap::new();
    for r in records {
        if r.ip.trim().is_empty() {
            continue; // IP-less: nothing to group by (see duplicate_a).
        }
        by_ip.entry(r.ip.trim().to_string()).or_default().push(r);
    }
    let mut out: Vec<DnsDhcpFinding> = vec![];
    for (ip, group) in by_ip {
        if group.len() > 1 {
            let names: Vec<String> = group
                .iter()
                .map(|r| {
                    let n = normalize_host(&r.ptr_hostname);
                    if n.is_empty() { "(no target)".to_string() } else { n }
                })
                .collect();
            out.push(finding(
                &names.join(", "),
                &ip,
                "",
                &group[0].zone,
                "",
                &format!("{} PTR records for {}: {}", group.len(), ip, names.join(", ")),
            ));
        }
    }
    out.sort_by(|a, b| a.ip.cmp(&b.ip));
    out
}

fn ip_excluded(ip: &str, excluded: &[String]) -> bool {
    excluded.iter().any(|p| !p.is_empty() && ip.starts_with(p.as_str()))
}

/// Step 9 — for every A record, check its PTR(s). Reports:
/// * no PTR at all,
/// * exactly ONE PTR whose hostname mismatches the A hostname
///   (the PS1 only reported when the count was > 1, so a single
///   wrong PTR was invisible — this is the fix),
/// * more than one PTR (with the mismatches listed).
/// Hostnames compare normalised (lowercase, trailing dot stripped,
/// FQDN compare). Excluded prefixes (per-site config) are skipped.
pub fn cross_check_a_ptr(a: &[DnsA], ptrs: &[PtrRec], excluded: &[String]) -> Vec<DnsDhcpFinding> {
    let mut by_ip: HashMap<String, Vec<&PtrRec>> = HashMap::new();
    for p in ptrs {
        if p.ip.trim().is_empty() {
            continue; // IP-less PTR: nothing to match an A record against.
        }
        by_ip.entry(p.ip.trim().to_string()).or_default().push(p);
    }
    let mut out: Vec<DnsDhcpFinding> = vec![];
    for rec in a {
        let ip = rec.ip.trim();
        if ip.is_empty() {
            continue; // IP-less A record: no PTR can ever match it.
        }
        if ip_excluded(ip, excluded) {
            continue;
        }
        let want = display_fqdn(&rec.hostname, &rec.zone);
        match by_ip.get(ip) {
            None => out.push(finding(
                &want,
                ip,
                "",
                &rec.zone,
                "",
                &format!("A record {want} ({ip}) has no PTR record"),
            )),
            Some(group) => {
                let names: Vec<String> = group
                    .iter()
                    .map(|p| {
                        let n = normalize_host(&p.ptr_hostname);
                        if n.is_empty() { "(no target)".to_string() } else { n }
                    })
                    .collect();
                if group.len() == 1 && names[0] != want {
                    out.push(finding(
                        &want,
                        ip,
                        "",
                        &rec.zone,
                        "",
                        &format!(
                            "A record {want} ({ip}) has a single PTR pointing at {} — wrong host",
                            names[0]
                        ),
                    ));
                } else if group.len() > 1 {
                    let bad: Vec<&String> = names.iter().filter(|n| **n != want).collect();
                    out.push(finding(
                        &want,
                        ip,
                        "",
                        &rec.zone,
                        "",
                        &format!(
                            "{} PTR records for {want} ({ip}): {} — mismatched: {}",
                            group.len(),
                            names.join(", "),
                            if bad.is_empty() { "none".to_string() } else { bad.iter().map(|b| b.as_str()).collect::<Vec<_>>().join(", ") }
                        ),
                    ));
                }
            }
        }
    }
    out.sort_by(|a, b| a.ip.cmp(&b.ip));
    out
}

/// Step 10 — PTR records with no associated A record. A PTR whose
/// IP has no A record at all is a finding (the PS1 also required
/// the PTR hostname to end in the site zone and skipped CNAMEs;
/// this version reports every orphan PTR and lets the admin judge —
/// the zone is in the row).
pub fn ptr_without_a(a: &[DnsA], ptrs: &[PtrRec]) -> Vec<DnsDhcpFinding> {
    let a_ips: HashSet<String> = a.iter().map(|r| r.ip.trim().to_string()).collect();
    let mut out: Vec<DnsDhcpFinding> = vec![];
    for p in ptrs {
        if p.ip.trim().is_empty() {
            continue; // IP-less PTR: no A record could ever match it.
        }
        if !a_ips.contains(p.ip.trim()) {
            let name = normalize_host(&p.ptr_hostname);
            let name = if name.is_empty() { "(no target)".to_string() } else { name };
            out.push(finding(
                &name,
                p.ip.trim(),
                "",
                &p.zone,
                "",
                &format!("PTR {} ({}) has no A record", name, p.ip.trim()),
            ));
        }
    }
    out.sort_by(|a, b| a.ip.cmp(&b.ip));
    out
}

/// Generate a stub MAC `99-99-99-XX-XX-XX` that is unique against
/// every MAC already in use (reservations AND leases, ALL scopes).
/// `next_byte` supplies the random bytes — the production caller
/// passes a time-seeded source, tests pass a fixed sequence.
pub fn generate_stub_mac<F: FnMut() -> u8>(used: &HashSet<String>, mut next_byte: F) -> String {
    loop {
        let b = [next_byte(), next_byte(), next_byte()];
        let mac = format!("99-99-99-{:02X}-{:02X}-{:02X}", b[0], b[1], b[2]);
        if !used.contains(&normalize_mac(&mac)) {
            return mac;
        }
    }
}

/// Step 3 (dry-run computation) — DNS entries missing a DHCP
/// reservation. For each missing IP, in order:
/// 1. an existing reservation for that IP (cannot happen here —
///    the caller filtered those out — but a lease is checked next),
/// 2. an existing LEASE for that IP: reuse its MAC + hostname
///    ("DHCP Stub with original mac addr from DHCP lease."),
/// 3. otherwise generate a 99-99-99 stub MAC, unique against
///    reservations AND leases across all scopes
///    ("DHCP Stub with random mac addr for a static dns entry.").
/// Scope comes from `scope_for_ip` (longest-prefix match); an IP
/// outside every configured scope gets an empty scope and the
/// dry-run shows it as "no scope configured" — execute refuses
/// those rows rather than guessing a /24.
pub fn missing_reservations(
    a: &[DnsA],
    reservations: &[DhcpRes],
    leases: &[DhcpLease],
    scopes: &[String],
    mut next_byte: impl FnMut() -> u8,
) -> Vec<DnsDhcpPlanned> {
    let res_ips: HashSet<String> = reservations.iter().map(|r| r.ip.trim().to_string()).collect();
    let lease_by_ip: HashMap<String, &DhcpLease> =
        leases.iter().map(|l| (l.ip.trim().to_string(), l)).collect();
    let mut used_macs: HashSet<String> = reservations
        .iter()
        .map(|r| normalize_mac(&r.mac))
        .chain(leases.iter().map(|l| normalize_mac(&l.mac)))
        .filter(|m| !m.is_empty())
        .collect();
    let mut out: Vec<DnsDhcpPlanned> = vec![];
    let mut seen: HashSet<String> = HashSet::new();
    for rec in a {
        let ip = rec.ip.trim().to_string();
        if ip.is_empty() {
            continue; // IP-less A record: no reservation can be created for it.
        }
        if res_ips.contains(&ip) || !seen.insert(ip.clone()) {
            continue;
        }
        // A nameless A record (its hostname came back null from
        // Windows) still gets a planned reservation — the dry-run
        // is the admin's chance to judge it — but never under the
        // broken name fqdn("") would produce (".example.local"):
        // the placeholder says plainly what it is. A lease for
        // the same IP with a real hostname overrides it below.
        let hostname = if rec.hostname.trim().is_empty() {
            format!("unnamed-{ip}")
        } else {
            fqdn(&rec.hostname, &rec.zone)
        };
        let scope = scope_for_ip(&ip, scopes).unwrap_or_default();
        let (mac, mac_hostname, description) = match lease_by_ip.get(&ip) {
            Some(lease) if !normalize_mac(&lease.mac).is_empty() => (
                lease.mac.clone(),
                if lease.hostname.trim().is_empty() {
                    hostname.clone()
                } else {
                    fqdn(&lease.hostname, &rec.zone)
                },
                "DHCP Stub with original mac addr from DHCP lease.".to_string(),
            ),
            _ => {
                let mac = generate_stub_mac(&used_macs, &mut next_byte);
                (mac, hostname.clone(), "DHCP Stub with random mac addr for a static dns entry.".to_string())
            }
        };
        used_macs.insert(normalize_mac(&mac));
        out.push(DnsDhcpPlanned {
            hostname: mac_hostname,
            ip,
            mac,
            scope,
            description,
            failover_target: String::new(),
            result: String::new(),
        });
    }
    out
}

/// Step 4 — stale DHCP reservations: in DHCP, not in DNS. One
/// finding per stale reservation (the PS1 asked for a scope on the
/// command line; here every scope is checked at once).
pub fn stale_reservations(reservations: &[DhcpRes], a: &[DnsA]) -> Vec<DnsDhcpFinding> {
    let a_ips: HashSet<String> = a.iter().map(|r| r.ip.trim().to_string()).collect();
    let mut out: Vec<DnsDhcpFinding> = vec![];
    for r in reservations {
        if !a_ips.contains(r.ip.trim()) {
            out.push(finding(
                &r.hostname,
                r.ip.trim(),
                &r.mac,
                "",
                &r.scope,
                &format!("DHCP reservation {} ({}) has no DNS A record", r.hostname, r.ip.trim()),
            ));
        }
    }
    out.sort_by(|a, b| a.ip.cmp(&b.ip));
    out
}

/// Step 5 — active DHCP leases with NO reservation. THE PS1 BUG:
/// the original listed every active lease without checking at
/// all. This version actually checks: only leases whose IP has no
/// reservation are reported. A lease with an empty hostname is
/// still reported (souji skipped NULL hostnames — dropping them
/// hid unnamed leases); the detail says the hostname is blank.
pub fn leases_without_reservation(leases: &[DhcpLease], reservations: &[DhcpRes]) -> Vec<DnsDhcpFinding> {
    let res_ips: HashSet<String> = reservations.iter().map(|r| r.ip.trim().to_string()).collect();
    let mut out: Vec<DnsDhcpFinding> = vec![];
    for l in leases {
        if l.state != "Active" {
            continue;
        }
        if res_ips.contains(l.ip.trim()) {
            continue;
        }
        let name = if l.hostname.trim().is_empty() {
            "(no hostname)".to_string()
        } else {
            l.hostname.clone()
        };
        out.push(finding(
            &name,
            l.ip.trim(),
            &l.mac,
            "",
            "",
            &format!("Active DHCP lease {} ({}) has no reservation", name, l.ip.trim()),
        ));
    }
    out.sort_by(|a, b| a.ip.cmp(&b.ip));
    out
}

/// Step 6 — inactive DHCP reservations (lease state
/// "InactiveReservation"). Reported as-is; the PS1's own note
/// applies: ignore if the machine has a static IP.
pub fn inactive_reservations(leases: &[DhcpLease]) -> Vec<DnsDhcpFinding> {
    let mut out: Vec<DnsDhcpFinding> = vec![];
    for l in leases {
        if l.state == "InactiveReservation" {
            out.push(finding(
                &l.hostname,
                l.ip.trim(),
                &l.mac,
                "",
                "",
                &format!("Inactive DHCP reservation {} ({})", l.hostname, l.ip.trim()),
            ));
        }
    }
    out.sort_by(|a, b| a.ip.cmp(&b.ip));
    out
}

// ---------------------------------------------------------------------------
// Suggestions (v0.0.33) — the admin's working list, as a spreadsheet.
//
// The PS1 has no single "END SUMMARY" table: what it prints is one
// table per step (Format-Table after each step's search) plus the
// four-rule summary comment at the bottom of the script ("MAIN ()"
// — dns-without-reservation → stub; dhcp-without-dns → ping it,
// delete the reservation if dead, ask a human if alive). The
// suggestions workbook mirrors exactly that shape: one sheet per
// step that produced findings (the per-step table) + a Summary
// sheet aggregating every recommendation (the end table the PS1
// never printed in one place). Every row carries the record, the
// reason (the finding's detail), the suggested action, and the
// per-finding review flag — so the spreadsheet IS the working
// list, not a dead end: tick Reviewed as you work through it.
// The rows are derived at request time from the stored run
// records (the latest finished run per step) — no schema change,
// no new stored data.
// ---------------------------------------------------------------------------

/// One row of the suggestions workbook: a finding (or a planned
/// step-3 stub) plus the action the admin should take on it.
///
/// v0.0.34 — the row now carries the FULL record context, so a
/// row is findable by Ctrl-F on hostname, IP or MAC in Excel AND
/// in the Windows DNS/DHCP GUI, and actionable top-to-bottom
/// without going back to the web page:
///   * `record_type` — which GUI to open (DNS A record, DHCP
///     reservation, …);
///   * `current_value` — what the record says RIGHT NOW (the
///     value to look for in the GUI);
///   * `fix_value` — the exact value to type when creating /
///     fixing, or the exact record to delete (for a step-3 stub
///     this is the stub MAC the dry-run generated; for a step-9
///     missing PTR it is the hostname the PTR must point at).
/// All three are derived from the finding's own fields at
/// collection time — no new stored data, no schema change.
#[derive(Clone, Debug, PartialEq)]
pub struct SuggestionRow {
    pub step: u8,
    pub step_name: String,
    pub hostname: String,
    pub ip: String,
    pub mac: String,
    pub zone: String,
    pub scope: String,
    /// Why this record needs attention (the finding's detail).
    pub reason: String,
    /// What to do about it (delete / fix / create stub / review).
    pub action: String,
    /// Which kind of record this is (DNS A, DHCP reservation, …).
    pub record_type: String,
    /// What the record says right now (the value to find in the GUI).
    pub current_value: String,
    /// The exact value to create / fix, or the record to delete.
    pub fix_value: String,
    /// Already worked through (the finding's persisted review flag).
    pub reviewed: bool,
}

/// Which GUI the row belongs in, by step. Steps 5/6 carry no
/// scope on the finding itself (the pure step functions do not
/// know the scope — see `leases_without_reservation`), so the
/// Scope column is empty there and the row is found by IP/MAC
/// instead; that is honest, not a guess.
pub fn suggestion_record_type(step: u8) -> String {
    match step {
        1 => crate::i18n::t("dnsdhcp.rect_1"),
        2 => crate::i18n::t("dnsdhcp.rect_2"),
        3 => crate::i18n::t("dnsdhcp.rect_3"),
        4 => crate::i18n::t("dnsdhcp.rect_4"),
        5 => crate::i18n::t("dnsdhcp.rect_5"),
        6 => crate::i18n::t("dnsdhcp.rect_4"),
        7 => crate::i18n::t("dnsdhcp.rect_1"),
        8 => crate::i18n::t("dnsdhcp.rect_8"),
        9 => crate::i18n::t("dnsdhcp.rect_9"),
        10 => crate::i18n::t("dnsdhcp.rect_8"),
        _ => crate::i18n::t("dnsdhcp.rect_default"),
    }
}

/// The action kind, for the workbook's coloured action cell:
/// "delete" (red), "create" (green), "fix" (blue), "review"
/// (amber). Step 9 splits on the reason exactly like
/// `suggested_action` does, so the colour and the words agree.
pub fn suggestion_action_kind(step: u8, detail: &str) -> &'static str {
    match step {
        4 | 7 | 8 | 10 => "delete",
        2 | 3 | 5 => "create",
        9 => {
            if detail.contains("no PTR") {
                "create"
            } else {
                "fix"
            }
        }
        _ => "review",
    }
}

fn display_name(hostname: &str) -> String {
    if hostname.trim().is_empty() {
        crate::i18n::t("dnsdhcp.no_hostname")
    } else {
        hostname.to_string()
    }
}

/// What the record says right now — built only from the finding's
/// own fields (hostname / IP / MAC / zone / scope / detail), so
/// it can never disagree with the row. For step 9 the PTR
/// target(s) live only in the detail text, so the detail is
/// parsed for them ("pointing at X — wrong host" / "N PTR
/// records for X: a, b — mismatched: c"); anything unparseable
/// falls back to the A record itself rather than guessing.
pub fn suggestion_current_value(step: u8, hostname: &str, ip: &str, mac: &str, zone: &str, scope: &str, detail: &str) -> String {
    let hn = display_name(hostname);
    let zone_d = if zone.is_empty() { crate::i18n::t("dnsdhcp.unknown_zone") } else { zone.to_string() };
    let scope_d = if scope.is_empty() { crate::i18n::t("dnsdhcp.unknown_scope") } else { scope.to_string() };
    let mac_d = if mac.is_empty() { crate::i18n::t("dnsdhcp.no_mac") } else { mac.to_string() };
    match step {
        1 => crate::i18n::tf("dnsdhcp.sugg_cur_1", &[("hostname", &hn), ("ip", ip), ("zone", &zone_d)]),
        2 => crate::i18n::tf("dnsdhcp.sugg_cur_2", &[("ip", ip)]),
        3 => crate::i18n::tf("dnsdhcp.sugg_cur_3", &[("ip", ip)]),
        4 => crate::i18n::tf("dnsdhcp.sugg_cur_4", &[("hostname", &hn), ("ip", ip), ("mac", mac), ("scope", &scope_d)]),
        5 => crate::i18n::tf("dnsdhcp.sugg_cur_5", &[("hostname", &hn), ("ip", ip), ("mac", &mac_d)]),
        6 => crate::i18n::tf("dnsdhcp.sugg_cur_6", &[("hostname", &hn), ("ip", ip), ("mac", &mac_d)]),
        7 => crate::i18n::tf("dnsdhcp.sugg_cur_7", &[("ip", ip), ("hostname", hostname)]),
        8 => crate::i18n::tf("dnsdhcp.sugg_cur_8", &[("ip", ip), ("hostname", hostname)]),
        9 => {
            if detail.contains("no PTR") {
                crate::i18n::tf("dnsdhcp.sugg_cur_9_none", &[("hostname", &hn), ("ip", ip)])
            } else if let Some(rest) = detail.split("pointing at ").nth(1) {
                let target = rest.split(" —").next().unwrap_or(rest).trim();
                crate::i18n::tf("dnsdhcp.sugg_cur_9_wrong", &[("ip", ip), ("target", target), ("hostname", &hn)])
            } else if let Some(rest) = detail.split(": ").nth(1) {
                let targets = rest.split(" — mismatched").next().unwrap_or(rest).trim();
                crate::i18n::tf("dnsdhcp.sugg_cur_9_multi", &[("ip", ip), ("targets", targets)])
            } else {
                crate::i18n::tf("dnsdhcp.sugg_cur_9_fallback", &[("hostname", &hn), ("ip", ip)])
            }
        }
        10 => crate::i18n::tf("dnsdhcp.sugg_cur_10", &[("hostname", &hn), ("ip", ip)]),
        _ => crate::i18n::tf("dnsdhcp.sugg_cur_default", &[("hostname", &hn), ("ip", ip)]),
    }
}

/// The exact value to create / fix, or the exact record to
/// delete — the one cell the admin copies into the Windows GUI.
/// Delete rows name the record to delete; create rows name the
/// value to type (the step-3 stub MAC, the step-2 IP, the step-9
/// PTR target); review rows say what to decide, with the record
/// identity attached so the row is still findable.
pub fn suggestion_fix_value(step: u8, hostname: &str, ip: &str, mac: &str, zone: &str, scope: &str, detail: &str) -> String {
    let hn = display_name(hostname);
    let zone_d = if zone.is_empty() { crate::i18n::t("dnsdhcp.unknown_zone") } else { zone.to_string() };
    let scope3_d = if scope.is_empty() { crate::i18n::t("dnsdhcp.no_scope_configured") } else { scope.to_string() };
    let mac5_d = if mac.is_empty() { crate::i18n::t("dnsdhcp.no_mac_name_first") } else { mac.to_string() };
    let scope5_d = if scope.is_empty() { crate::i18n::t("dnsdhcp.scope_from_lease") } else { scope.to_string() };
    match step {
        1 => crate::i18n::tf("dnsdhcp.sugg_fix_1", &[("hostname", &hn), ("ip", ip), ("zone", &zone_d)]),
        2 => crate::i18n::tf("dnsdhcp.sugg_fix_2", &[("ip", ip)]),
        3 => crate::i18n::tf("dnsdhcp.sugg_fix_3", &[("hostname", &hn), ("ip", ip), ("mac", mac), ("scope", &scope3_d)]),
        4 => crate::i18n::tf("dnsdhcp.sugg_fix_4", &[("ip", ip), ("hostname", &hn), ("mac", mac)]),
        5 => crate::i18n::tf("dnsdhcp.sugg_fix_5", &[("hostname", &hn), ("ip", ip), ("mac", &mac5_d), ("scope", &scope5_d)]),
        6 => crate::i18n::tf("dnsdhcp.sugg_fix_6", &[("hostname", &hn), ("ip", ip)]),
        7 => crate::i18n::tf("dnsdhcp.sugg_fix_7", &[("ip", ip), ("hostname", hostname)]),
        8 => crate::i18n::tf("dnsdhcp.sugg_fix_8", &[("ip", ip), ("hostname", hostname)]),
        9 => {
            if detail.contains("no PTR") {
                crate::i18n::tf("dnsdhcp.sugg_fix_9_create", &[("ip", ip), ("hostname", &hn)])
            } else if detail.contains("single PTR") {
                crate::i18n::tf("dnsdhcp.sugg_fix_9_fix", &[("ip", ip), ("hostname", &hn)])
            } else {
                crate::i18n::tf("dnsdhcp.sugg_fix_9_keep", &[("ip", ip), ("hostname", &hn)])
            }
        }
        10 => crate::i18n::tf("dnsdhcp.sugg_fix_10", &[("hostname", &hn), ("ip", ip)]),
        _ => crate::i18n::tf("dnsdhcp.sugg_fix_default", &[("hostname", &hn), ("ip", ip)]),
    }
}

/// The suggested action for a finding of a step. Step 9 splits on
/// the reason: a missing PTR is created, a wrong PTR is fixed.
/// Step 1 and step 6 stay "review manually" on purpose — a dead
/// host may be a switched-off machine (not a stale record) and an
/// inactive reservation may be a static-IP machine, so neither is
/// ever a blind "delete".
pub fn suggested_action(step: u8, detail: &str) -> String {
    match step {
        1 => crate::i18n::t("dnsdhcp.action_1"),
        2 => crate::i18n::t("dnsdhcp.action_2"),
        3 => crate::i18n::t("dnsdhcp.action_3"),
        4 => crate::i18n::t("dnsdhcp.action_4"),
        5 => crate::i18n::t("dnsdhcp.action_5"),
        6 => crate::i18n::t("dnsdhcp.action_6"),
        7 => crate::i18n::t("dnsdhcp.action_7"),
        8 => crate::i18n::t("dnsdhcp.action_8"),
        9 => {
            if detail.contains("no PTR") {
                crate::i18n::t("dnsdhcp.action_9_create")
            } else if detail.contains("single PTR") {
                crate::i18n::t("dnsdhcp.action_9_fix")
            } else {
                crate::i18n::t("dnsdhcp.action_9_multi")
            }
        }
        10 => crate::i18n::t("dnsdhcp.action_10"),
        _ => crate::i18n::t("dnsdhcp.action_default"),
    }
}

/// The step names the suggestions sheets use (short forms — the
/// sheet names must stay under Excel's 31-character limit).
pub fn suggestion_sheet_name(step: u8) -> String {
    match step {
        1 => crate::i18n::t("dnsdhcp.sheet_step_1"),
        2 => crate::i18n::t("dnsdhcp.sheet_step_2"),
        3 => crate::i18n::t("dnsdhcp.sheet_step_3"),
        4 => crate::i18n::t("dnsdhcp.sheet_step_4"),
        5 => crate::i18n::t("dnsdhcp.sheet_step_5"),
        6 => crate::i18n::t("dnsdhcp.sheet_step_6"),
        7 => crate::i18n::t("dnsdhcp.sheet_step_7"),
        8 => crate::i18n::t("dnsdhcp.sheet_step_8"),
        9 => crate::i18n::t("dnsdhcp.sheet_step_9"),
        10 => crate::i18n::t("dnsdhcp.sheet_step_10"),
        _ => crate::i18n::t("dnsdhcp.sheet_step_default"),
    }
}

/// Collect the suggestions from the stored run history: the latest
/// finished run per step (runs arrive newest-first, so the first
/// run per step with findings wins — a later single-step run
/// supersedes an older run-all's rows for that step). Steps 1, 2
/// and 4–10 contribute their findings (status "done" only — a
/// failed or cancelled run has no findings worth acting on);
/// step 3 contributes the latest dry-run's PLANNED reservations
/// (status "dry-run" — an executed run's reservations already
/// exist, so they are not suggestions any more). Rows come out
/// ordered by step, then IP. Empty when no run has produced
/// anything yet — the caller refuses with "run the steps first"
/// instead of exporting an empty workbook.
pub fn collect_suggestions(runs: &[crate::model::DnsDhcpRun]) -> Vec<SuggestionRow> {
    let mut out: Vec<SuggestionRow> = vec![];
    let mut seen_steps: std::collections::HashSet<u8> = std::collections::HashSet::new();
    for run in runs {
        if seen_steps.contains(&run.step) {
            continue;
        }
        if run.step == 3 {
            if run.status == "dry-run" && !run.planned.is_empty() {
                seen_steps.insert(3);
                for p in &run.planned {
                    out.push(SuggestionRow {
                        step: 3,
                        step_name: run.step_name.clone(),
                        hostname: p.hostname.clone(),
                        ip: p.ip.clone(),
                        mac: p.mac.clone(),
                        zone: String::new(),
                        scope: p.scope.clone(),
                        reason: format!("{} — {}", p.description, if p.scope.is_empty() { crate::i18n::t("dnsdhcp.sugg_no_scope") } else { crate::i18n::tf("dnsdhcp.sugg_scope", &[("scope", &p.scope)]) }),
                        action: suggested_action(3, "").to_string(),
                        record_type: suggestion_record_type(3).to_string(),
                        current_value: suggestion_current_value(3, &p.hostname, &p.ip, &p.mac, "", &p.scope, ""),
                        fix_value: suggestion_fix_value(3, &p.hostname, &p.ip, &p.mac, "", &p.scope, ""),
                        reviewed: false,
                    });
                }
            }
            continue;
        }
        if (run.step == 1 || run.step == 2 || (4..=10).contains(&run.step))
            && run.status == "done"
            && !run.findings.is_empty()
        {
            seen_steps.insert(run.step);
            for f in &run.findings {
                out.push(SuggestionRow {
                    step: run.step,
                    step_name: run.step_name.clone(),
                    hostname: f.hostname.clone(),
                    ip: f.ip.clone(),
                    mac: f.mac.clone(),
                    zone: f.zone.clone(),
                    scope: f.scope.clone(),
                    reason: f.detail.clone(),
                    action: suggested_action(run.step, &f.detail).to_string(),
                    record_type: suggestion_record_type(run.step).to_string(),
                    current_value: suggestion_current_value(run.step, &f.hostname, &f.ip, &f.mac, &f.zone, &f.scope, &f.detail),
                    fix_value: suggestion_fix_value(run.step, &f.hostname, &f.ip, &f.mac, &f.zone, &f.scope, &f.detail),
                    reviewed: f.reviewed,
                });
            }
        }
    }
    out.sort_by(|a, b| (a.step, a.ip.clone()).cmp(&(b.step, b.ip.clone())));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(host: &str, ip: &str, zone: &str) -> DnsA {
        DnsA { hostname: host.into(), ip: ip.into(), zone: zone.into() }
    }

    fn ptr(ip: &str, name: &str, zone: &str) -> PtrRec {
        PtrRec { ip: ip.into(), ptr_hostname: name.into(), zone: zone.into() }
    }

    fn res(ip: &str, host: &str, mac: &str, scope: &str) -> DhcpRes {
        DhcpRes { ip: ip.into(), hostname: host.into(), mac: mac.into(), scope: scope.into(), description: String::new() }
    }

    fn lease(ip: &str, host: &str, mac: &str, state: &str) -> DhcpLease {
        // Scope "" here on purpose: the null-vs-empty test below
        // compares a lease parsed from JSON (no scope key) with
        // one built by hand, and they must be identical.
        DhcpLease { ip: ip.into(), hostname: host.into(), mac: mac.into(), state: state.into(), scope: String::new() }
    }

    #[test]
    fn normalize_and_fqdn() {
        assert_eq!(normalize_host("Host-A.EXAMPLE.local."), "host-a.example.local");
        assert_eq!(fqdn("host-a", "example.local"), "host-a.example.local");
        assert_eq!(fqdn("host-a.example.local.", "example.local"), "host-a.example.local");
        assert_eq!(normalize_mac("99-99-99-ab-cd-ef"), "999999ABCDEF");
    }

    #[test]
    fn scope_longest_prefix_wins_and_no_guess() {
        let scopes = vec!["10.0.0.0/16".to_string(), "10.0.1.0/24".to_string()];
        assert_eq!(scope_for_ip("10.0.1.10", &scopes).as_deref(), Some("10.0.1.0"));
        assert_eq!(scope_for_ip("10.0.2.10", &scopes).as_deref(), Some("10.0.0.0"));
        assert_eq!(scope_for_ip("192.168.1.5", &scopes), None, "outside every scope: no invented /24");
        assert_eq!(scope_for_ip("not-an-ip", &scopes), None);
        assert_eq!(scope_for_ip("10.0.1.10", &[]), None);
    }

    #[test]
    fn reverse_ip_derivation() {
        assert_eq!(
            derive_reverse_ip("10.0.1.10").unwrap(),
            ("1.0.10.in-addr.arpa".to_string(), "10".to_string())
        );
        assert_eq!(derive_reverse_ip("bad"), None);
    }

    #[test]
    fn duplicate_a_and_ptr() {
        let recs = vec![
            a("host-a", "10.0.1.10", "example.local"),
            a("host-b", "10.0.1.10", "example.local"),
            a("host-c", "10.0.1.11", "example.local"),
        ];
        let dups = duplicate_a(&recs);
        assert_eq!(dups.len(), 1);
        assert_eq!(dups[0].ip, "10.0.1.10");
        assert!(dups[0].detail.contains("host-a.example.local"));
        assert!(duplicate_a(&recs[2..]).is_empty());

        let ptrs = vec![
            ptr("10.0.1.10", "host-a.example.local", "1.0.10.in-addr.arpa"),
            ptr("10.0.1.10", "host-b.example.local", "1.0.10.in-addr.arpa"),
            ptr("10.0.1.11", "host-c.example.local", "1.0.10.in-addr.arpa"),
        ];
        let pdups = duplicate_ptr(&ptrs);
        assert_eq!(pdups.len(), 1);
        assert_eq!(pdups[0].ip, "10.0.1.10");
    }

    #[test]
    fn cross_check_reports_single_wrong_ptr_missing_and_multiple() {
        let recs = vec![
            a("good", "10.0.1.10", "example.local"),
            a("wrong", "10.0.1.11", "example.local"),
            a("noptr", "10.0.1.12", "example.local"),
            a("multi", "10.0.1.13", "example.local"),
            a("excluded", "192.168.1.5", "example.local"),
        ];
        let ptrs = vec![
            ptr("10.0.1.10", "good.example.local.", "1.0.10.in-addr.arpa"),
            // Single PTR, wrong host — the PS1 never reported this.
            ptr("10.0.1.11", "someone-else.example.local", "1.0.10.in-addr.arpa"),
            ptr("10.0.1.13", "multi.example.local", "1.0.10.in-addr.arpa"),
            ptr("10.0.1.13", "other.example.local", "1.0.10.in-addr.arpa"),
        ];
        let out = cross_check_a_ptr(&recs, &ptrs, &["192.168.".to_string()]);
        // good: clean. wrong: single wrong PTR. noptr: no PTR.
        // multi: multiple PTRs. excluded: skipped by prefix.
        assert_eq!(out.len(), 3, "got: {:?}", out.iter().map(|f| &f.detail).collect::<Vec<_>>());
        assert!(out.iter().any(|f| f.ip == "10.0.1.11" && f.detail.contains("single PTR")));
        assert!(out.iter().any(|f| f.ip == "10.0.1.12" && f.detail.contains("no PTR")));
        assert!(out.iter().any(|f| f.ip == "10.0.1.13" && f.detail.contains("2 PTR")));
        // Case + trailing-dot normalisation: "GOOD.EXAMPLE.LOCAL." matches.
        let recs2 = vec![a("GOOD", "10.0.1.10", "EXAMPLE.LOCAL")];
        let ptrs2 = vec![ptr("10.0.1.10", "good.example.local.", "1.0.10.in-addr.arpa")];
        assert!(cross_check_a_ptr(&recs2, &ptrs2, &[]).is_empty());
    }

    #[test]
    fn ptr_without_a_reports_orphans() {
        let recs = vec![a("host-a", "10.0.1.10", "example.local")];
        let ptrs = vec![
            ptr("10.0.1.10", "host-a.example.local", "1.0.10.in-addr.arpa"),
            ptr("10.0.1.99", "ghost.example.local", "1.0.10.in-addr.arpa"),
        ];
        let out = ptr_without_a(&recs, &ptrs);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].ip, "10.0.1.99");
    }

    #[test]
    fn missing_reservations_reuse_lease_mac_then_generate_stub() {
        let recs = vec![
            a("has-res", "10.0.1.10", "example.local"),
            a("has-lease", "10.0.1.11", "example.local"),
            a("stub", "10.0.1.12", "example.local"),
            a("stub2", "10.0.1.13", "example.local"),
        ];
        let reservations = vec![res("10.0.1.10", "has-res.example.local", "AA-BB-CC-00-00-01", "10.0.1.0")];
        let leases = vec![
            lease("10.0.1.11", "has-lease.example.local", "AA-BB-CC-00-00-02", "Active"),
            // A lease MAC that a generated stub must NOT collide with,
            // even though it lives in a different scope.
            lease("10.0.9.9", "other.example.local", "99-99-99-01-02-03", "Active"),
        ];
        let scopes = vec!["10.0.1.0/24".to_string()];
        // Fixed byte source: first stub would be 99-99-99-01-02-03
        // (already used by the other-scope lease) so it must skip to
        // the next triple, 04-05-06; the second stub takes 07-08-09.
        let bytes: Vec<u8> = vec![0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09];
        let mut it = bytes.into_iter().cycle();
        let out = missing_reservations(&recs, &reservations, &leases, &scopes, move || it.next().unwrap());
        assert_eq!(out.len(), 3, "has-res already has one");
        assert_eq!(out[0].ip, "10.0.1.11");
        assert_eq!(out[0].mac, "AA-BB-CC-00-00-02", "lease MAC reused");
        assert!(out[0].description.contains("original mac addr from DHCP lease"));
        assert_eq!(out[0].scope, "10.0.1.0");
        assert_eq!(out[1].mac, "99-99-99-04-05-06", "colliding stub skipped, next triple used");
        assert!(out[1].description.contains("random mac addr"));
        assert_eq!(out[2].mac, "99-99-99-07-08-09");
        assert!(out.iter().all(|p| p.scope == "10.0.1.0"));
    }

    #[test]
    fn missing_reservations_no_scope_is_empty_not_guessed() {
        let recs = vec![a("far", "172.16.5.5", "example.local")];
        let mut it = [0x11u8, 0x22, 0x33].iter().copied().cycle();
        let out = missing_reservations(&recs, &[], &[], &["10.0.0.0/16".to_string()], move || it.next().unwrap());
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].scope, "", "no scope: empty, never a guessed /24");
        assert_eq!(out[0].mac, "99-99-99-11-22-33");
    }

    #[test]
    fn stale_and_inactive_and_leases_without_reservation() {
        let recs = vec![a("host-a", "10.0.1.10", "example.local")];
        let reservations = vec![
            res("10.0.1.10", "host-a.example.local", "AA-00-00-00-00-01", "10.0.1.0"),
            res("10.0.1.20", "gone.example.local", "AA-00-00-00-00-02", "10.0.1.0"),
        ];
        let stale = stale_reservations(&reservations, &recs);
        assert_eq!(stale.len(), 1);
        assert_eq!(stale[0].ip, "10.0.1.20");

        // Step 5 — THE PS1 BUG: the original listed every active
        // lease. Only the lease with no reservation is reported,
        // and a lease with a blank hostname is reported too.
        let leases = vec![
            lease("10.0.1.10", "host-a.example.local", "AA-00-00-00-00-01", "Active"),
            lease("10.0.1.30", "roaming.example.local", "AA-00-00-00-00-03", "Active"),
            lease("10.0.1.31", "", "AA-00-00-00-00-04", "Active"),
            lease("10.0.1.32", "idle.example.local", "AA-00-00-00-00-05", "InactiveReservation"),
        ];
        let missing = leases_without_reservation(&leases, &reservations);
        assert_eq!(missing.len(), 2, "only the two unreserved active leases");
        assert!(missing.iter().any(|f| f.ip == "10.0.1.30"));
        assert!(missing.iter().any(|f| f.ip == "10.0.1.31" && f.hostname == "(no hostname)"));
        let inactive = inactive_reservations(&leases);
        assert_eq!(inactive.len(), 1);
        assert_eq!(inactive[0].ip, "10.0.1.32");
    }

    // -- v0.0.31 item 4(a): REPRODUCTION (fails before the fix) ----
    // Real Windows exports carry JSON nulls: Get-DhcpServerv4Lease
    // returns $null HostName for a lease with no registered
    // hostname, and ConvertTo-Json turns that into `"hostname":
    // null` — which `#[serde(default)]` does NOT tolerate (it
    // only fills in a MISSING field; a present null still fails
    // with "invalid type: null, expected a string"). These tests
    // parse the exact synthetic payloads Lock's DHCP fetch hit.

    #[test]
    fn null_json_fields_parse_as_empty_strings() {
        // The exact row that broke Lock's Fetch DHCP: a lease
        // with no registered hostname.
        let lease: DhcpLease = serde_json::from_value(serde_json::json!({
            "ip": "10.0.1.41", "hostname": null, "mac": "AA-BB-CC-00-00-0B", "state": "Active"
        }))
        .unwrap();
        assert_eq!(lease.hostname, "");
        assert_eq!(lease.ip, "10.0.1.41");
        // Every other nullable field, every record kind.
        let lease2: DhcpLease = serde_json::from_value(serde_json::json!({
            "ip": "10.0.1.42", "hostname": "host-nomac.example.local", "mac": null, "state": null
        }))
        .unwrap();
        assert_eq!(lease2.mac, "");
        assert_eq!(lease2.state, "");
        let res: DhcpRes = serde_json::from_value(serde_json::json!({
            "ip": "10.0.1.61", "hostname": null, "mac": "AA-BB-CC-00-00-09", "scope": "10.0.1.0", "description": null
        }))
        .unwrap();
        assert_eq!(res.hostname, "");
        assert_eq!(res.description, "");
        let a: DnsA = serde_json::from_value(serde_json::json!({
            "hostname": null, "ip": "10.0.1.60", "zone": "example.local"
        }))
        .unwrap();
        assert_eq!(a.hostname, "");
        let p: PtrRec = serde_json::from_value(serde_json::json!({
            "ip": "10.0.1.60", "ptr_hostname": null, "zone": "1.0.10.in-addr.arpa"
        }))
        .unwrap();
        assert_eq!(p.ptr_hostname, "");
        // Missing fields still default, as before.
        let bare: DhcpLease =
            serde_json::from_value(serde_json::json!({"ip": "10.0.1.43"})).unwrap();
        assert_eq!(bare.hostname, "");
        assert_eq!(bare.state, "");
        // A present non-string is still a hard error, not silent
        // data: a number where a name belongs is malformed, and
        // the fetch must say so (see mod.rs diagnose_records).
        let bad: Result<DhcpLease, _> = serde_json::from_value(serde_json::json!({
            "ip": "10.0.1.41", "hostname": 42, "mac": "AA-00-00-00-00-01", "state": "Active"
        }));
        assert!(bad.is_err(), "a numeric hostname must still fail to parse");
    }

    #[test]
    fn null_and_empty_are_the_same_in_comparisons() {
        // A lease parsed from `"hostname": null` and one built
        // with `""` must behave identically in every step.
        let from_null: DhcpLease = serde_json::from_value(serde_json::json!({
            "ip": "10.0.1.41", "hostname": null, "mac": "AA-BB-CC-00-00-0B", "state": "Active"
        }))
        .unwrap();
        let from_empty = lease("10.0.1.41", "", "AA-BB-CC-00-00-0B", "Active");
        assert_eq!(from_null, from_empty);
        let out_null = leases_without_reservation(&[from_null], &[]);
        let out_empty = leases_without_reservation(&[from_empty], &[]);
        assert_eq!(out_null.len(), out_empty.len());
        assert_eq!(out_null[0].hostname, out_empty[0].hostname);
        assert_eq!(out_null[0].ip, out_empty[0].ip);
        assert_eq!(out_null[0].detail, out_empty[0].detail);
        assert_eq!(out_null[0].hostname, "(no hostname)");
        // Same for a null-hostname A record vs an empty one in
        // the step-3 plan (the planned name is the visible
        // `unnamed-<ip>` placeholder either way).
        let a_null: DnsA = serde_json::from_value(serde_json::json!({
            "hostname": null, "ip": "10.0.1.60", "zone": "example.local"
        }))
        .unwrap();
        let a_empty = a("", "10.0.1.60", "example.local");
        let scopes = vec!["10.0.1.0/24".to_string()];
        let mut b1 = [0x01u8, 0x02, 0x03].iter().copied().cycle();
        let mut b2 = [0x01u8, 0x02, 0x03].iter().copied().cycle();
        let p_null = missing_reservations(&[a_null], &[], &[], &scopes, move || b1.next().unwrap());
        let p_empty = missing_reservations(&[a_empty], &[], &[], &scopes, move || b2.next().unwrap());
        assert_eq!(p_null.len(), p_empty.len());
        assert_eq!(p_null[0].hostname, p_empty[0].hostname);
        assert_eq!(p_null[0].hostname, "unnamed-10.0.1.60");
        assert_eq!(p_null[0].ip, p_empty[0].ip);
        assert_eq!(p_null[0].mac, p_empty[0].mac);
    }

    #[test]
    fn empty_ip_records_create_no_phantom_findings() {
        // Two records with no IP at all must not group together
        // into a fake "duplicate" finding for the empty string.
        let recs = vec![a("host-a", "", "example.local"), a("host-b", "", "example.local")];
        assert!(duplicate_a(&recs).is_empty(), "empty IPs must not duplicate each other");
        let ptrs = vec![ptr("", "host-a.example.local", "1.0.10.in-addr.arpa"), ptr("", "host-b.example.local", "1.0.10.in-addr.arpa")];
        assert!(duplicate_ptr(&ptrs).is_empty());
        assert!(cross_check_a_ptr(&recs, &ptrs, &[]).is_empty(), "an IP-less A record has nothing to cross-check");
        assert!(ptr_without_a(&recs, &ptrs).is_empty());
        let mut it = [0x11u8, 0x22, 0x33].iter().copied().cycle();
        assert!(missing_reservations(&recs, &[], &[], &["10.0.1.0/24".to_string()], move || it.next().unwrap()).is_empty(), "an IP-less A record plans no reservation");
    }

    #[test]
    fn dedup_a_drops_exact_duplicates_only() {
        // The seed ships zone1 == zone2, so the old export queried
        // one zone twice: the same (hostname, ip, zone) triple
        // arriving twice must be stored once.
        let recs = vec![
            a("host-a", "10.0.1.10", "example.local"),
            a("host-a", "10.0.1.10", "example.local"),
            a("host-a", "10.0.1.10", "other.local"),
            a("host-b", "10.0.1.10", "example.local"),
        ];
        let out = dedup_a(&recs);
        assert_eq!(out.len(), 3, "only the exact triple is dropped");
        assert_eq!(out[0], recs[0]);
        assert_eq!(out[1], recs[2], "same host+ip in another zone is a different record");
        assert_eq!(out[2], recs[3], "same ip, another host is a different record");
        assert!(dedup_a(&[]).is_empty());
    }

    #[test]
    fn per_zone_and_per_scope_counts_keep_first_seen_order() {
        let recs = vec![
            a("h1", "10.0.1.10", "example.local"),
            a("h2", "10.0.2.10", "other.local"),
            a("h3", "10.0.1.11", "example.local"),
            a("h4", "10.0.3.10", "branch.local"),
        ];
        assert_eq!(
            count_a_by_zone(&recs),
            vec![
                ("example.local".to_string(), 2),
                ("other.local".to_string(), 1),
                ("branch.local".to_string(), 1)
            ],
            "a zone with 0 records never appears — it is a missing zone, not a 0 in a total"
        );
        let leases = vec![
            lease("10.0.1.10", "h1", "AA-00-00-00-00-01", "Active"),
            lease("10.0.2.10", "h2", "AA-00-00-00-00-02", "Active"),
        ];
        // The test helper leaves scope "" — set both scopes by
        // hand to check scope grouping itself.
        let mut leases = leases;
        leases[0].scope = "10.0.1.0".to_string();
        leases[1].scope = "10.0.2.0".to_string();
        assert_eq!(
            count_leases_by_scope(&leases),
            vec![("10.0.1.0".to_string(), 1), ("10.0.2.0".to_string(), 1)]
        );
    }

    #[test]
    fn suggested_action_per_step_matches_the_ps1_rules() {
        // The PS1's end-of-script rules (MAIN comment block):
        // dns-without-reservation → stub; dhcp-without-dns → ping
        // it, delete the reservation if dead, ask a human if alive.
        // Steps 1 and 6 stay "review manually" — a dead host may
        // just be switched off, an inactive reservation may be a
        // static-IP machine, so neither is ever a blind delete.
        assert_eq!(suggested_action(4, "x"), "Delete the DHCP reservation");
        assert_eq!(suggested_action(10, "x"), "Delete the orphan PTR record");
        assert_eq!(suggested_action(7, "x"), "Delete the duplicate A record");
        assert_eq!(suggested_action(8, "x"), "Delete the duplicate PTR record");
        assert_eq!(suggested_action(5, "x"), "Create a DHCP reservation (or review manually)");
        assert_eq!(suggested_action(3, ""), "Create the stub DHCP reservation");
        assert_eq!(suggested_action(2, "x"), "Create a DNS A record for this live device (or review manually)");
        assert!(suggested_action(1, "x").starts_with("Review manually"));
        assert!(suggested_action(6, "x").starts_with("Review manually"));
        // Step 9 splits on the reason: missing → create, single
        // wrong → fix, several → fix + delete the rest.
        assert_eq!(
            suggested_action(9, "A record host-noptr.example.local (10.0.1.22) has no PTR record"),
            "Create the missing PTR record"
        );
        assert_eq!(
            suggested_action(9, "A record host-wrong.example.local (10.0.1.21) has a single PTR pointing at someone-else.example.local — wrong host"),
            "Fix the PTR record so it points at this host"
        );
        assert!(suggested_action(9, "2 PTR records for host-multi.example.local (10.0.1.23): host-multi.example.local, other.example.local — mismatched: other.example.local")
            .starts_with("Fix the PTR records"));
        // Every step has a sheet name, and every sheet name fits
        // Excel's 31-character limit.
        for step in 1..=10u8 {
            let name = suggestion_sheet_name(step);
            assert!(!name.is_empty() && name.len() <= 31, "step {step} sheet name {name:?} too long");
        }
    }

    #[test]
    fn suggestion_rows_carry_full_record_context_and_fix_value() {
        // v0.0.34 — every row must be findable by Ctrl-F on
        // hostname / IP / MAC in Excel and in the Windows GUI,
        // and must name the exact value to create/fix. Spot
        // checks use the fake fixture's known records.
        // Step 3 stub: the fix value IS the stub MAC (here the
        // lease MAC the dry-run reuses for host-b).
        let stub = suggestion_fix_value(3, "host-b.example.local", "10.0.1.11", "AA-BB-CC-00-00-02", "", "10.0.1.0", "");
        assert!(stub.contains("AA-BB-CC-00-00-02"), "step-3 fix value carries the stub MAC: {stub}");
        assert!(stub.contains("10.0.1.11") && stub.contains("10.0.1.0"), "step-3 fix value carries IP + scope: {stub}");
        assert_eq!(suggestion_action_kind(3, ""), "create");
        // Step 4 stale reservation: delete, with the MAC in the
        // current value so the GUI row is findable.
        let cur4 = suggestion_current_value(4, "gone.example.local", "10.0.1.30", "AA-BB-CC-00-00-09", "", "10.0.1.0", "");
        assert!(cur4.contains("AA-BB-CC-00-00-09") && cur4.contains("10.0.1.30"), "step-4 current value: {cur4}");
        assert!(suggestion_fix_value(4, "gone.example.local", "10.0.1.30", "AA-BB-CC-00-00-09", "", "10.0.1.0", "").starts_with("Delete the DHCP reservation"));
        assert_eq!(suggestion_action_kind(4, "x"), "delete");
        // Step 5 blank-hostname lease: the row still names the
        // IP + MAC (the hostname is "(no hostname)").
        let cur5 = suggestion_current_value(5, "(no hostname)", "10.0.1.41", "AA-BB-CC-00-00-0B", "", "", "");
        assert!(cur5.contains("10.0.1.41") && cur5.contains("AA-BB-CC-00-00-0B"), "step-5 current value: {cur5}");
        assert_eq!(suggestion_record_type(5), "DHCP lease");
        // Step 9 splits like the action does: missing PTR →
        // create (green), wrong PTR → fix (blue), and the
        // current value names the wrong target.
        let no_ptr = "A record host-noptr.example.local (10.0.1.22) has no PTR record";
        assert_eq!(suggestion_action_kind(9, no_ptr), "create");
        assert_eq!(suggestion_fix_value(9, "host-noptr.example.local", "10.0.1.22", "", "example.local", "", no_ptr), "Create PTR record: 10.0.1.22 → host-noptr.example.local");
        let wrong = "A record host-wrong.example.local (10.0.1.21) has a single PTR pointing at someone-else.example.local — wrong host";
        assert_eq!(suggestion_action_kind(9, wrong), "fix");
        assert!(suggestion_current_value(9, "host-wrong.example.local", "10.0.1.21", "", "example.local", "", wrong).contains("someone-else.example.local"), "step-9 current value names the wrong PTR target");
        assert!(suggestion_fix_value(9, "host-wrong.example.local", "10.0.1.21", "", "example.local", "", wrong).contains("host-wrong.example.local"));
        // Steps 1 and 6 stay "review" (amber) — never a blind delete.
        assert_eq!(suggestion_action_kind(1, "x"), "review");
        assert_eq!(suggestion_action_kind(6, "x"), "review");
        // Every step has a record type (the GUI to open).
        for step in 1..=10u8 {
            assert!(!suggestion_record_type(step).is_empty(), "step {step} has no record type");
        }
    }

    #[test]
    fn collect_suggestions_latest_run_per_step_and_dry_run_plan() {
        use crate::model::DnsDhcpRun;
        // A run-all's per-step runs (newest first) plus an older
        // step-4 run that must lose to the newer one, a failed
        // step-7 run that must be skipped, and a step-3 dry-run.
        let mk_run = |step: u8, status: &str, findings: Vec<DnsDhcpFinding>| DnsDhcpRun {
            id: format!("run-{step}-{status}"),
            step,
            step_name: format!("step {step}"),
            site: "site-a".into(),
            started_at: "2026-11-30T00:00:00Z".into(),
            finished_at: String::new(),
            status: status.into(),
            counts: serde_json::json!({}),
            error: String::new(),
            findings,
            finding_total: 0,
            planned: vec![],
            stopped_at: None,
            snapshot: None,
        };
        let stale_new = finding("gone.example.local", "10.0.1.30", "", "", "10.0.1.0", "DHCP reservation gone.example.local (10.0.1.30) has no DNS A record");
        let stale_old = finding("older.example.local", "10.0.1.31", "", "", "10.0.1.0", "DHCP reservation older.example.local (10.0.1.31) has no DNS A record");
        let mut runs = vec![
            mk_run(4, "done", vec![stale_new]),
            mk_run(7, "failed", vec![finding("dup", "10.0.1.20", "", "", "", "2 A records share 10.0.1.20")]),
            mk_run(4, "done", vec![stale_old]),
        ];
        // Step 3 dry-run (planned stubs, not findings).
        let mut dry = mk_run(3, "dry-run", vec![]);
        dry.planned = vec![crate::model::DnsDhcpPlanned {
            hostname: "host-b.example.local".into(),
            ip: "10.0.1.11".into(),
            mac: "AA-BB-CC-00-00-02".into(),
            scope: "10.0.1.0".into(),
            description: "DHCP Stub with original mac addr from DHCP lease.".into(),
            failover_target: "dhcp-failover".into(),
            result: String::new(),
        }];
        runs.push(dry);
        let rows = collect_suggestions(&runs);
        // The newer step-4 run wins; the older one is superseded.
        // The failed step-7 run contributes nothing. The dry-run
        // contributes its planned stub.
        assert_eq!(rows.len(), 2, "got {:?}", rows);
        assert_eq!(rows[0].step, 3);
        assert_eq!(rows[0].hostname, "host-b.example.local");
        assert_eq!(rows[0].action, "Create the stub DHCP reservation");
        assert!(!rows[0].reviewed, "a planned stub has no review flag yet");
        assert_eq!(rows[1].step, 4);
        assert_eq!(rows[1].ip, "10.0.1.30");
        assert_eq!(rows[1].action, "Delete the DHCP reservation");
        assert_eq!(rows[1].reason, "DHCP reservation gone.example.local (10.0.1.30) has no DNS A record");
        // Nothing to suggest yet → empty (the endpoint 400s).
        assert!(collect_suggestions(&[]).is_empty());
        assert!(collect_suggestions(&[mk_run(4, "done", vec![])]).is_empty(), "a run with no findings suggests nothing");
    }

    #[test]
    fn ipv6_trailing_dot_and_unknown_state_flow_without_error() {
        // The audit fixtures (v0.0.31 §4b): an IPv6-ish address,
        // a hostname with a trailing dot, and an AddressState the
        // code has never seen. All three parse; none crashes a
        // step; the unknown state is simply neither Active nor
        // InactiveReservation.
        let a6: DnsA = serde_json::from_value(serde_json::json!({
            "hostname": "host-v6", "ip": "fe80::1", "zone": "example.local"
        }))
        .unwrap();
        assert_eq!(scope_for_ip(&a6.ip, &["10.0.1.0/24".to_string()]), None, "no IPv4 scope is invented for an IPv6 address");
        let mut it = [0x11u8, 0x22, 0x33].iter().copied().cycle();
        let planned = missing_reservations(&[a6], &[], &[], &["10.0.1.0/24".to_string()], move || it.next().unwrap());
        assert_eq!(planned.len(), 1);
        assert_eq!(planned[0].scope, "", "outside every scope: empty, never guessed");
        // Trailing dot: "host-dot." matches its PTR exactly.
        let dot = a("host-dot.", "10.0.1.61", "example.local");
        let ptrs = vec![ptr("10.0.1.61", "host-dot.example.local.", "1.0.10.in-addr.arpa")];
        assert!(cross_check_a_ptr(&[dot], &ptrs, &[]).is_empty());
        // Unknown AddressState: parses, counts in the fetch, and
        // appears in neither the active-lease step nor the
        // inactive-reservation step.
        let weird: DhcpLease = serde_json::from_value(serde_json::json!({
            "ip": "10.0.1.44", "hostname": "host-weird.example.local", "mac": "AA-BB-CC-00-00-0D", "state": "Expired"
        }))
        .unwrap();
        assert_eq!(weird.state, "Expired");
        assert!(leases_without_reservation(&[weird.clone()], &[]).is_empty());
        assert!(inactive_reservations(&[weird]).is_empty());
    }
}




