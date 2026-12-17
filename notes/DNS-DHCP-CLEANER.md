
# DNS/DHCP Cleaner — how the cleaner app works (v0.0.38)

The DNS/DHCP Cleaner (`/dns-dhcp-cleaner`) is the web version of a
PowerShell cleanup script with 11 menu steps. It inspects a Windows
site's DNS and DHCP for drift — dead records, missing reservations,
duplicate or mismatched PTRs — and, in exactly one carefully gated
step, creates stub DHCP reservations.

**Read the safety model first. It is the point of the app.**

Code: `backend/src/apps/dnsdhcp/mod.rs` (page, API, PowerShell
generation, run history) and `backend/src/apps/dnsdhcp/pure.rs`
(all comparison logic). Frontend: `frontend/src/apps/dnsdhcp.ts`.
Data shapes: the `DnsDhcp*` types in `backend/src/model.rs`,
stored in the `dns_dhcp` section of `data/admindash4.json`.

## 1. The safety model

- **Steps 1, 2 and 4–10 are read-only.** The PowerShell they run
  only queries (`Get-DnsServerResourceRecord`,
  `Get-DhcpServerv4Reservation/Lease`, `Test-Connection`).
- **Step 3 is the only mutating step, and it never runs as part of
  a batch.** Its flow is fixed:
  1. **Dry-run** (`POST /dns-dhcp-cleaner/api/step3/dry-run`) shows
     exactly what would be created: IP, hostname, MAC, scope,
     description, failover target.
  2. A **confirmation modal** states the count and the failover
     replication it will trigger, and requires the admin to **type
     the scope(s)** and tick *"I have a backup/snapshot of DHCP &
     DNS"*.
  3. **Execute** (`…/api/step3/execute`) creates items **one by
     one**; a failure stops the batch ("stopped at item N").
     `Invoke-DhcpServerv4FailoverReplication` runs **once, at the
     end, only if every planned item applied**.
  4. Before the first create, a pre-change snapshot is recorded on
     the run (`DnsDhcpSnapshot`: export counts plus the
     before/after system-backup stamps — the restore path).
- **Step 11 is information only** — the DHCP re-import and ADSI-Edit
  repair notes render as a guide. There is no button.
- **Fetch fails closed.** Every run first fetches DNS A + PTR
  records and DHCP reservations/leases and parses them into Rust
  structs. A failed fetch aborts the step; it never proceeds on
  partial data. "Fetched, genuinely empty" (`{"ok":true,
  "records":[]}`) is a different outcome from "fetch failed"
  (unparseable answer).
- **Passwords are never logged and never appear in a run record.**

## 2. The gates — all must allow

`cleaner_gate` / `page_gate` in `mod.rs`. In precedence order:

0. **Master flag** — `ad.ad_tools_enabled` (Manage → Site settings,
   "Active Directory / DNS tools", **default OFF**). Off hides the
   cleaner (and `/admin/ad`) entirely, even for admins.
1. **The apps row** — Manage → Page & sections. `AppEntry` has an
   explicit `dns-dhcp-cleaner` arm in its default visibility, so
   deleting the row can never make the cleaner public.
2. **The AD page's switch** — `ad.cleaner_enabled` (`/admin/ad`).
3. **The cleaner's own switch** — `dns_dhcp.enabled` (its Settings
   section).

The page denial names which gate blocked (the redirect carries a
`why`); the API's 404 names it in the body. The cleaner is also
login-gated: an anonymous visitor is redirected into the login flow
even if the homepage visibility box is ticked.

## 3. Page order: required fields first

Step 0 **Connect** (the required fields: domain, site, servers,
credentials, scopes) → **Fetch DNS / Fetch DHCP** (the *baseline*) →
the 11 steps.

- A step's Run button is disabled **with its reason** until its
  prerequisites are met (`step_missing_prereqs` in Rust,
  `STEP_PREREQS` in `dnsdhcp.ts` — the two tables must agree), and
  **the server refuses the run too**. The disabled state is the
  enforcement, not a hint.
- The baseline (`DnsDhcpBaseline`) records, per site: when DNS/DHCP
  were fetched, the counts, and — since schema v20 — **the fetched
  records themselves**, so per-zone / per-scope counts survive a
  reload and the Excel export can read them. A fetch for site A
  does not unlock steps for site B.
- Saving connection settings that change servers / sites / scopes
  **clears the baseline** — you must fetch again.

## 4. The 11 steps (`STEP_DEFS` in `mod.rs`)

| # | Step | Kind |
|---|---|---|
| 1 | Ping every DNS A record (ICMP, RDP-3389 fallback) — lists the dead | read-only |
| 2 | Scan the site network for live devices with no DNS entry | read-only, background job |
| 3 | Create stub DHCP reservations for DNS entries that have none | **mutating — see §1** |
| 4 | List stale DHCP reservations (in DHCP, no longer in DNS) | read-only |
| 5 | List active DHCP leases with no reservation | read-only |
| 6 | List inactive DHCP reservations | read-only |
| 7 | List duplicate forward A records | read-only |
| 8 | List duplicate PTR records | read-only |
| 9 | Check every A record's PTR record(s) | read-only |
| 10 | List PTR records with no associated A record | read-only |
| 11 | Repair information (DHCP re-import / DNS ADSI-Edit) | info only |

"Run all" (`READ_ONLY_BATCH`) runs steps 1, 2, 4–10 — **never 3**.

Long steps run as **jobs**: `POST …/api/run` starts one,
`GET …/api/jobs/{id}` polls it, `POST …/api/jobs/{id}/cancel`
cancels. Step 2 is chunked one WinRM call per /24 with progress.

## 5. How a run actually executes

1. The handler builds PowerShell from the config and runs it on the
   DNS/DHCP server **through RemoteShell's WinRM path**
   (`run_winrm` / `run_winrm_many` in `apps/remoteshell/mod.rs`:
   HTTP 5985 + NTLM, via the `winrm-rs` crate).
2. The scripts answer **structured JSON** (`ConvertTo-Json`) — never
   screen-scraping — which Rust parses into `DnsA`, `PtrRec`,
   `DhcpRes`, `DhcpLease` (in `model.rs`; JSON `null` in a string
   field reads as `""`).
3. `pure.rs` compares. It is deterministic and WinRM-free, so it is
   unit-tested without a Windows box; a bug there can never write
   anything, because only step 3 writes, and only from a reviewed
   dry-run list.
4. The run is recorded in `dns_dhcp.runs` (newest first, cap 50;
   findings cap 1,000 per run with the true total kept) **and** as a
   server log line (`[cleaner] …`).

### Fetch details worth knowing

- The A-record export enumerates **every forward zone** on the
  server (`Get-DnsServerZone`), not just the two configured zones.
  Configured zones that do not exist are reported in
  `missing_zones` instead of silently returning 0.
- **Scope is never guessed.** `pure::scope_for_ip` matches the
  configured scopes by longest prefix; an unmatched IP shows
  "no scope configured" in the dry-run. (The PowerShell derived a
  /24 from the IP — that bug is not coming back.)
- **Per-step timeouts.** Each step passes its own WinRM budget
  (`STEP_TIMEOUTS` audit in `mod.rs`); RemoteShell's own 15 s
  budget is untouched. Step 1 chunks records into batches per call
  because one giant call hit "the command line is too long".

### Bugs from the PowerShell that `pure.rs` fixes (do not reintroduce)

- Step 5 listed *every* active lease without checking for a
  reservation — `leases_without_reservation` actually checks.
- Step 9 only reported when the PTR count was > 1 — a single wrong
  PTR was invisible; `cross_check_a_ptr` reports it.
- Stub-MAC uniqueness was checked in one scope only —
  `missing_reservations` checks reservations **and** leases across
  all scopes.
- Step 3's only guard was "exit if either list is empty" — which is
  exactly what a failed fetch looks like (see fail-closed fetch).

## 6. Configuration (`DnsDhcpFile` in `model.rs`)

- `sites` — each `DnsDhcpSite { key, label, dns_server, dhcp_server,
  zone1, zone2, network, excluded_prefixes }`. Exclusions are
  config-driven per site (the script hardcoded them per step).
  `active_site` picks the current one.
- `dns_servers` / `dhcp_servers` — WinRM targets; a DHCP server
  also names its `failover_group` for step 3's replication.
- `scopes` (CIDR list for scope lookup) and `scan_ranges` (step 2;
  default `192.168.0.0/24` — deliberately not the whole site /16).
- `creds` — the cleaner's own WinRM username/password, **or**
  `use_ad_service_account: true` to reuse the `/admin/ad` service
  account. Stored plain text in the JSON file (homelab rule);
  never logged, never in a run record.
- `ping_concurrency` (default 20), `ping_timeout_secs` (default 2).
- The seed ships **placeholders only** (`example.local`,
  `dc01.example.local`, `10.0.0.0/16`) — replace them in Settings
  before a real run.

API surface (all under `/dns-dhcp-cleaner/api/`): `config`
(GET/POST), `test-server`, `fetch`, `run`, `jobs/{id}`,
`jobs/{id}/cancel`, `step3/dry-run`, `step3/execute`, `runs`,
`runs/{id}/reviewed`, `excel`, `suggestions`.

## 7. Outputs

- **Findings** render on the page with a per-row *reviewed*
  checkbox, persisted against the run (`runs/{id}/reviewed`).
- **Excel export** (`GET …/api/excel`, `rust_xlsxwriter`): a backup
  workbook built from the stored baseline records + run history;
  `GET …/api/suggestions` downloads the suggestions workbook.
- **Run history** on the page and in `dns_dhcp.runs`.

## 8. Testing without a Windows box

`AD4_CLEANER_FAKE_WINRM=1` (read once at startup in `config.rs`)
wires a **fake WinRM executor** with canned PowerShell output, so
the whole page flow — config save, test connection, fetches, step
runs, step-3 dry-run/confirm/execute, run history — runs end to end
in headless Chromium:

```bash
node frontend/tests/dnsdhcp-cleaner.test.mjs
node frontend/tests/dnsdhcp-cleaner-mininav.test.mjs
```

**Never set that variable in production:** with it on, every step
"succeeds" against invented data and step 3 "creates" nothing real.
Against a real site, snapshot the domain controllers (and export
DHCP) before ever confirming step 3 — the eye-check list in
`TODO.md` is the operator checklist.

## Where to look in the code

| Topic | File |
|---|---|
| Safety model, gates, steps, timeouts | `backend/src/apps/dnsdhcp/mod.rs` (module header, `STEP_DEFS`, `cleaner_gate`, `STEP_TIMEOUTS`) |
| All comparisons | `backend/src/apps/dnsdhcp/pure.rs` |
| Config / baseline / run shapes | `backend/src/model.rs` (`DnsDhcpFile` and friends) |
| WinRM transport | `backend/src/apps/remoteshell/mod.rs` (`run_winrm*`) |
| Frontend steps + prereq table | `frontend/src/apps/dnsdhcp.ts` (`STEP_PREREQS`) |
| Fake executor flag | `backend/src/config.rs` (`cleaner_fake_winrm`) |
| End-to-end harness | `frontend/tests/dnsdhcp-cleaner.test.mjs` |


