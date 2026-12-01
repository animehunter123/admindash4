# DNS/DHCP Cleaner — admindash4 v0.0.36

The full web version of the PowerShell cleanup script (11 menu
steps), at `/dns-dhcp-cleaner` — logged-in only. It fetches DNS A
+ PTR records and DHCP reservations + leases live from the DC /
DHCP server over WinRM (PowerShell → JSON), compares them in
Rust, and renders the findings in place. Steps 1, 2 and 4–10 only
read. **Step 3 is the only step that writes anything**, and it
only writes after a dry-run you review, a typed-scope
confirmation, and a backup checkbox.

> **Back up / snapshot DHCP & DNS before proceeding.** The page
> header says so, the step-3 modal says so, and step 11 says so
> again. There is no undo for a created reservation other than
> deleting it by hand, and no undo at all for an ADSI-Edit delete.

## Where the code lives

| Piece | File |
| --- | --- |
| Page + API routes + gates + WinRM scripts + jobs | `backend/src/apps/dnsdhcp/mod.rs` (`router()`, `dns_dhcp_cleaner_page`) |
| Pure comparison logic (unit-tested, no WinRM) | `backend/src/apps/dnsdhcp/pure.rs` |
| Config + run-record types | `backend/src/model.rs` (`DnsDhcpFile`, `DnsDhcpSite`, `DnsDhcpServer`, `DnsDhcpRun`, `DnsDhcpFinding`, `DnsDhcpPlanned`) |
| Store section | `backend/src/store.rs` (`AdmindashData::dns_dhcp`) + `main.rs` (`AppState::dnsdhcp`) |
| Schema steps | `backend/src/schema.rs` (`ad4_v16_to_v17`, …, `ad4_v19_to_v20` — v0.0.32: baseline stores the fetched records) |
| AD-side enable switch | `backend/src/ad.rs` (`AdFile::cleaner_enabled`) |
| Frontend | `frontend/src/apps/dnsdhcp.ts` (bundled as `dist/dnsdhcp.js` via `frontend/build.mjs`) |
| Browser harness | `frontend/tests/dnsdhcp-cleaner.test.mjs` (57 checks, fake WinRM) + `frontend/tests/dnsdhcp-cleaner-mininav.test.mjs` (59 checks, fake WinRM — the v0.0.29 mini-navbar + required-fields-first flow) + `frontend/tests/cleaner-navbar.test.mjs` (34 checks — the v0.0.30 navbar visibility fix) + `frontend/tests/cleaner-fetch-nulls.test.mjs` (53 checks — the v0.0.31 null/empty fixtures) + `frontend/tests/cleaner-fetch-error-message.test.mjs` (40 checks — the v0.0.31 plain-words fetch errors) + `frontend/tests/cleaner-log-noise.test.mjs` (9 checks — the v0.0.31 log filter) + `frontend/tests/cleaner-test-draft.test.mjs` (13 checks — the v0.0.31 draft-credentials regression harness) + `frontend/tests/cleaner-recursive-fetch.test.mjs` (54 checks, v0.0.32 — the multi-zone fixture, per-zone counts, Excel backup, step-3 Excel gate) + `frontend/tests/cleaner-spinners.test.mjs` (18 checks, v0.0.32 — step spinners: single step, run-all, failing step) + `frontend/tests/cleaner-spinners-animated.test.mjs` (18 checks, v0.0.33 — the spinner actually rotates, reduced-motion pulse, run-all progress bar) + `frontend/tests/cleaner-ping-chunked.test.mjs` (12 checks, v0.0.33 — the 400-IP fixture, chunked ping) + `frontend/tests/cleaner-excel-highlight.test.mjs` (13 checks, v0.0.33 — the pulsing Excel attention) + `frontend/tests/cleaner-suggestions-excel.test.mjs` (39 checks, v0.0.33 — the suggestions workbook, parsed cell by cell) |

## Gates — all four must allow

The page 303-redirects home with a toast naming the blocker
unless **all** of these allow (v0.0.29 §3: denials are redirects,
not bare 404s; the API keeps 404s that name the blocker):

0. **Master flag** (`ad.ad_tools_enabled`, Manage → Site
   settings, **off by default even for admins**): off → the
   page and `/admin/ad` are hidden entirely, for everyone.
1. **Apps row** (Manage → Pages & sections, or the `apps` row in
   `admindash4.json`): at least one visibility box on. Since
   v0.0.30 the row ships **all off** — hidden until an admin
   checks at least one box — and while the master flag is off
   the row's three checkboxes render **disabled with a note**
   pointing at the master switch (saving the table never zeroes
   the stored row). All-off →
   `DNS/DHCP Cleaner is off — turn on at least one visibility box
   on Manage (/admin/tree)…`. Not reachable for this viewer
   (anonymous) → the redirect home. The default is an
   **explicit arm** in `AppEntry::default_visibility`
   (`model.rs`): homepage false, navbar anon false, navbar
   logged-in false — deleting the row can never silently make
   the cleaner public (without the arm the `_` fallback is
   all-true). (Before v0.0.30 the arm said navbar logged-in
   true while the master flag shipped off — the row *claimed*
   "on" while the nav hid the link, which is why checking the
   box looked broken. See [CHANGELOG.md](CHANGELOG.md) §2.)
2. **AD switch** (`/admin/ad`, `AdFile::cleaner_enabled`): off →
   `DNS/DHCP Cleaner is disabled in Active Directory settings
   (/admin/ad) — turn on “Enable DNS/DHCP Cleaner” there.`
3. **Cleaner's own switch** (its Settings section,
   `dns_dhcp.enabled`): off → `DNS/DHCP Cleaner is disabled in
   its own settings — turn on “Enable cleaner” in the Settings
   section of the cleaner page.`

Every API handler checks the same gates (`api_gate` in
`dnsdhcp/mod.rs`; `app_reachable` + the two switches). One
exception, deliberate: the **Settings endpoints**
(`GET`/`POST /dns-dhcp-cleaner/api/config`) stay reachable for
admins while the cleaner's own switch is off — otherwise the off
switch would be a one-way door that only a hand-edit of
`admindash4.json` could undo. The apps row and the AD switch
still block Settings (those are recovered from Manage /
`/admin/ad`). Config save and step-3 execute require **admin**;
step runs require a login.

**v0.0.36 — the page is logged-in only, no matter what Manage
says.** Before v0.0.36 the page gate only asked the visibility
row, so an admin who ticked Homepage (or navbar_anon) for the
cleaner handed the page — with its step-3 writer — to anonymous
visitors. Now `page_gate` checks login right after the master
flag and before the visibility checks: an anonymous visitor
always gets the 303 to the login flow
(`/?denied=dns-dhcp-cleaner&reason=login`, toast + login modal),
and the redirect keeps the `why` of the gate that would have
fired (apps / ad-switch / own-switch), so the Playwright
cleaner-gates contract — "anon always gets reason=login WITH
the why of the gate that fired" — still holds. Only when every
gate would pass is there no `why`: the blocker then is the login
itself. See [CHANGELOG.md](CHANGELOG.md) §10 for the full
reproduction and the Axum `fallback` note (unknown URLs 303
home; `/api/*` keeps real 404s).

## Config — all from the frontend, all in `admindash4.json`

The `dns_dhcp` top-level section (schema v20 since v0.0.32 — was v17). The Settings
section on the page edits it; saves go through the normal store
+ history/backup path, and the run history is server-owned (a
client-sent `runs` can never wipe it). Credentials are stored in
**plain text** (homelab rule, same as the AD service account) —
the page says so next to the fields. Do not expose the data
directory.

| Field | What it is | Seed (placeholder) |
| --- | --- | --- |
| `enabled` | The cleaner's own switch (gate 3) | `true` |
| `domain` | The AD domain | `example.local` |
| `sites[]` | One per site: `key`, `label`, `dns_server`, `dhcp_server`, `zone1`, `zone2`, `network` (CIDR), `excluded_prefixes` (per-site, config-driven — the PS1 hardcoded a different list per site inside steps 9/10) | One site `site-a`: `dc01.example.local` / `dhcp01.example.local`, zones `example.local`, network `10.0.0.0/16`, excluded `192.168.`, `172.24.` |
| `baseline` | The last Fetch DNS / Fetch DHCP for the active site (server-recorded, never accepted from the client). Since v0.0.32 it stores the fetched **records** themselves (`dns_a_records`, `ptr_records`, `reservation_records`, `lease_records`) plus the zones found (`dns_zones`, `reverse_zones`) and any configured zone that does not exist (`missing_zones`) — the counts alone could not carry the per-zone breakdown or the Excel export. The count fields (`dns_a`, `ptr`, `reservations`, `leases`) are still written for backward compat. | empty (never fetched) |
| `active_site` | Which site the steps run against | `site-a` |
| `dns_servers[]` | DNS servers (name) | `dc01.example.local` |
| `dhcp_servers[]` | DHCP servers (name + `failover_group`) | `dhcp01.example.local`, group `dhcp-failover` |
| `scan_ranges[]` | Step-2 scan ranges (CIDR) | `192.168.0.0/24` (v0.0.30 — was `10.0.0.0/16`; the site network below stays `10.0.0.0/16`) |
| `scopes[]` | DHCP scopes (CIDR) for longest-prefix lookup | `10.0.1.0/24` (the scope inside the /16 site network — a /16 is a network, not a DHCP scope) |
| `creds.use_ad_service_account` | Reuse the AdFile username/password from `/admin/ad` (opt-in since v0.0.35 — the default is the cleaner's own typed username/password below) | `false` |
| `creds.username` / `creds.password` | Override, only when the box above is off (plain text) | empty |
| `ping_concurrency` / `ping_timeout_secs` | Step-1 ping settings | `20` / `2` |

**Every seed value is a placeholder** (`example.local`,
`dc01.example.local`, `dhcp01.example.local`, `10.0.0.0/16`) —
replace them with your real servers before running a step
against real AD. The real hostnames/domains from the original
PowerShell script are never in the seed, the docs, or the tests.
Each server row has a **Test connection** button (`POST
/dns-dhcp-cleaner/api/test-server`): DNS runs
`Get-DnsServerZone` on that server, DHCP runs
`Get-DhcpServerv4Scope`, both over WinRM. **Since v0.0.30 the
test sends the credentials currently on the page** — the draft
form values (Step 0 or Settings), validated before the WinRM
call — so a test works without saving first, and a test never
saves (the saved config is untouched afterwards). A missing
credential is named on the page ("Username is empty — enter it
in Step 0 · Connect (Admin test account).") — never "Cleaner
settings". A test failure shows in a **persistent error banner**
(red, with a × Dismiss button, stays until dismissed) as well
as on the button — errors for dangerous actions never
auto-dismiss quickly.

## The 11 steps

| # | Step | Writes? | How it runs |
| --- | --- | --- | --- |
| 1 | Ping every DNS A record (ICMP, RDP 3389 fallback) — list the dead ones | No | Background job, **batches of 50 records per WinRM call** (v0.0.33 — was ~100; see "Ping batching" below), progress + elapsed + cancel |
| 2 | Scan the site network for live devices with no DNS entry | No | Background job, one WinRM call per /24 chunk, progress + elapsed + cancel. **Native ping sweep from the DC** (`Test-Connection` jobs, 12 s wait) — NOT AngryIP + choco install (the PS1's approach) |
| 3 | Create stub DHCP reservations for DNS entries that have none | **Yes — only this one** | Dry-run → confirm modal (type scope + backup checkbox) → one-by-one creation → one failover replication at the end. Never in a batch |
| 4 | Stale DHCP reservations (in DHCP, not in DNS) | No | Sync, one fetch |
| 5 | Active DHCP leases with no reservation | No | Sync — actually checks (the PS1 listed every active lease without checking) |
| 6 | Inactive DHCP reservations | No | Sync |
| 7 | Duplicate forward A records per zone | No | Sync |
| 8 | Duplicate PTR records per reverse zone | No | Sync |
| 9 | For every A record: no PTR / multiple PTRs / PTR hostname mismatches | No | Sync — reports a **single wrong PTR** too (the PS1 only reported when the count was > 1) |
| 10 | PTR records with no associated A record | No | Sync |
| 11 | Repair information (DHCP re-import / DNS ADSI-Edit) | No — info only | Rendered as a guide on the page, never a button |

**Run all (read-only steps)** runs 1, 2, 4–10 in order as one
background job. Step 3 never runs as part of a batch.

### Step 3 in detail (the safety flow)

1. **Dry-run** (`POST /dns-dhcp-cleaner/api/step3/dry-run`,
   admin only): fetches DNS + DHCP data and computes exactly
   what would be created — IP, hostname, MAC, scope,
   description, failover target — and shows it as a table.
   Nothing has been created. The dry-run is also recorded as a
   run with status `dry-run`.
   - MAC: reuse the MAC/hostname from an existing **lease** for
     that IP if one exists, else generate a `99-99-99-xx-xx-xx`
     stub MAC, unique against reservations **and** leases across
     **all** scopes (the PS1 checked leases in one scope only).
   - Scope: longest-prefix match against the configured scopes
     (`pure::scope_for_ip`) — never derived as /24 from the IP
     (the PS1 bug). An IP outside every scope shows an empty
     scope and execute refuses those rows.
2. **Confirm modal**: states the count + the failover
   replication it will trigger, and requires the admin to
   **type the scope(s)** (the distinct scopes of the planned
   reservations, comma-separated, in order) **and** check **"I
   have a backup/snapshot of DHCP & DNS"**. A wrong scope or an
   unchecked box refuses in the modal. Since v0.0.32 the modal
   also has a **"Download Excel backup (.xlsx)"** button, and
   the confirm stays **blocked until that download has
   happened** — the admin must have the current DNS/DHCP
   records in hand before the first reservation is created. If
   the browser blocks the download, the button is still there
   to retry, and the blocking message names the download.
   (The Excel file itself comes from the stored baseline — see
   "Excel backup" below.)
3. **Execute** (`POST /dns-dhcp-cleaner/api/step3/execute`,
   admin only): first takes a **snapshot** — a fresh DNS + DHCP
   export over WinRM (the same export scripts the dry-run
   compares, fail-closed parse) plus a system backup of the
   whole dataset — and the browser downloads a backup **before**
   the change runs and **again after** it completes (a failed
   before-download refuses the execute; a failed after-download
   only warns, since the change already happened). The run
   record keeps the snapshot (counts + timestamp + the
   before/after backup stamps) and the page shows a "Snapshot
   taken …" line; the History table shows the same stamps. Then
   it creates the reservations **one by one**
   (`Remove-` then `Add-DhcpServerv4Reservation` per item). A
   failure **stops the batch** — the run records `stopped at
   item N` and the failover replication does **not** run.
   `Invoke-DhcpServerv4FailoverReplication` runs **once at the
   end, only if every planned item applied**. Config saves take
   no forced download (a save is not a destructive AD change,
   and the store already takes a system backup on every
   mutation).

### How a step runs (execution engine)

Each step generates the PowerShell it needs from the config and
runs it on the configured DC/DHCP server through the **existing
RemoteShell WinRM path** (`run_winrm` / `run_winrm_many` in
`apps/remoteshell/mod.rs` — HTTP 5985 + NTLM, 15 s per call) and
parses structured JSON back (`ConvertTo-Json`, not
screen-scraping). Export scripts:

- DNS A: **every forward zone on the server**
  (`Get-DnsServerZone | Where { -not $_.IsReverseLookupZone }`,
  then `Get-DnsServerResourceRecord -RRType A` per zone,
  skipping `@`, `ForestDnsZones`, `DomainDnsZones`) — since
  v0.0.32. Before that it queried ONLY zone1 + zone2, and the
  seed ships zone1 == zone2, so it queried one zone twice and
  any other forward zone was invisible — Lock's "0 A records,
  171 PTR" is exactly that shape (the PTR export already
  enumerated all reverse zones). The answer carries the zones
  found (`zones`) and any configured zone1/zone2 name that does
  not exist (`missing_zones`, deduped). zone1/zone2 stay the
  **primary** zones for steps that need a zone to WRITE to —
  the fetch just no longer pretends they are the only zones
  that exist. Exact-duplicate A records (same hostname + IP +
  zone) are deduped in Rust after the parse, so a zone listed
  twice can never double-count.
- PTR: every reverse zone on the server
  (`Get-DnsServerZone | Where IsReverseLookupZone`), IP rebuilt
  from the reverse zone name + host octet. Since v0.0.32 the
  answer also carries the reverse zones found (`zones`).
- Reservations: `Get-DhcpServerv4Scope` → `Get-
  DhcpServerv4Reservation` per scope.
- Leases: `Get-DhcpServerv4Lease -AllLeases` per scope. Since
  v0.0.32 each lease carries its `scope`, so the per-scope
  lease counts and the Excel sheet can show leases per scope
  (before that a lease had no scope at all).

**Per-zone counts, everywhere.** The fetch response carries
`dns_a_by_zone` / `ptr_by_zone` / `reservations_by_scope` /
`leases_by_scope` plus `dns_zones` / `reverse_zones` /
`missing_zones` and a plain-words `warning` when a configured
zone does not exist ("configured zone ghost.local was not
found on the server — fetched the 3 zones that do exist:
example.local, other.local, branch.local"). The status line
next to each Fetch button shows the same breakdown — totals
AND per-zone counts ("13 A records (example.local: 8,
other.local: 3, branch.local: 2)") — server-rendered from
the stored baseline on first load, live-updated by the page
after a fetch, so a reload shows the same text. A zone that
fetched 0 is visible as absent (plus the warning), never
averaged away into one global number.

**Step spinners.** A running step shows a spinning ring on the
step row itself (next to its status line), not only in a
status line: "Run all" spins every step it is about to run;
a single-step run spins only that step; the step-3 dry-run
spins step 3. Since v0.0.33 the spinner is a **CSS ring**
(`.ddc-spinner` in `panels.css`: a 1 rem circle with a
coloured top arc, `ddc-spin` 0.9 s linear infinite) — the old
⟳ glyph was nearly rotationally symmetric, so even rotating
it barely looked like movement, and under
`prefers-reduced-motion` the old CSS said `animation: none`,
so the spinner went completely static (that was Lock's
report: "a spinner icon thingy but its not animating"). Under
reduced motion the ring now **pulses** instead
(`ddc-pulse`: opacity 1 → 0.25 → 1, 1.2 s, nothing rotates)
and the status text + progress bar carry the progress in
words. Run-all also has a **determinate progress bar + text**
under the Run all button ("Batch step N of 9 running —
<ping batch 3 of 8 · 150/400 records> · 42%", "Run-all done
— 9 of 9 batch steps finished"): the bar is finished batch
steps / 9 plus the in-step job fraction, and each finished
batch step flips to `done (run-all)` and hides its spinner
as the batch goes. The spinner is replaced by the result
state (✓/✗ + counts) when the step completes, and every exit
path — success, failure, cancel, poll timeout (10 min),
request timeout (120 s) — clears it in a `finally`, so a
spinner can never stick. The CSS keeps the `[hidden]` rule
specific enough to beat the display rule (a class-only
`#spin{display:inline-block}` once overrode `hidden` and the
spinner never hid).

**Ping batching (v0.0.33) + the command-length audit.**
Lock's DNS has ~400 records and step 1 failed with
`ping fetch failed (exit 1): The command line is too long.`
Root cause, measured: `ping_batch_script` built ONE script
carrying ALL IPs twice (once in `$ips=@(...)`, once in the
`# AD4-PING` marker) — for 400 IPs that is 9,561 chars of
script, and the base64 `-EncodedCommand` WinRM actually sends
is 25,496 chars. The Windows CreateProcess ceiling is
32,767, but the WinRM path trips over the much shorter
8,191-char cmd.exe limit in practice — 25,496 is past it
three times over. The fix: step 1 now chunks the IPs into
**batches of 50** (`PING_BATCH_SIZE`, one WinRM call per
batch, results aggregated; a 50-IP script is 1,475 chars,
3,936 base64 — under the limit with room to spare), and the
job's `progress_detail` names the batch as it goes ("ping
batch 3 of 8 · 150/400 records") so a 400-record ping does
not look hung. A batch script over the limit is never sent —
the job fails in plain words naming the batch instead. A
failed batch's error names the batch and the count ("step 1
ping batch 3 of 8 (50 IPs) failed: …"), never just "exit 1".
Every other command the cleaner builds was audited the same
way (measured as the base64 `-EncodedCommand` length against
8,191 — see the v0.0.33 changelog fragment for the full
table): the fetch exports, the scan, test-connection and
failover replication are all fixed-size scripts (the record
count lives in the ANSWER, never in the command), step 3
creates one reservation per call by design, and only the
ping grew with the record count. Fixture: `big` — 400 DNS A
records across two /24s, only 10.0.1.12 dead.

### Excel backup

`GET /dns-dhcp-cleaner/api/excel` (any logged-in user who may
fetch) downloads the **current stored baseline** as a real
`.xlsx` (rust_xlsxwriter 0.79 — the same crate + pattern as
the board's `GET /panels/board/export.xlsx`): five sheets —
**DNS A records** (Hostname, IP, Zone), **DNS PTR records**
(IP, Target, Zone), **DHCP reservations** (IP, Hostname, MAC,
Scope, Description), **DHCP leases** (IP, Hostname, MAC,
State, Scope), and a **Summary** (fetch timestamps, counts
per zone/scope, server names, app version, schema version,
missing zones). The rows are the stored baseline records
verbatim, in fetch order. **Fail-closed: no baseline for the
active site (either half unfetched) is a 400** ("No baseline
yet — Fetch DNS and Fetch DHCP first…"), never an empty
workbook — an empty export would look like "the site has no
DNS". The page has a **"Download Excel backup (.xlsx)"**
button next to the Fetch buttons (it refuses with the reason
when there is no baseline), and the step-3 confirm modal
requires the download before the first write (see step 3
above).

**Excel attention highlight (v0.0.33).** Once both test
connections have passed, the settings are saved, and a
baseline exists for both halves, the "Download Excel backup
(.xlsx)" button **pulses amber** (`.ddc-excel-attention`:
box-shadow 2 px/6 px ↔ 4 px/18 px amber, 1.6 s) and gains a
**"★ Save this first"** badge + label, because that download
is the next thing to do — it is the only copy of the current
DNS/DHCP records outside the DC, and step 3's gate wants it
in hand before the first write. Amber, not the accent blue,
so it reads as "do this first" in both themes. The highlight
stops once the file has been downloaded (label restored).
Under reduced motion it is a **static amber glow** (3 px
amber outline, no animation) + the same badge/label — the
emphasis is in the words, not the movement. "Settings saved"
is a real flag: a fetch saves first, so a fetched baseline
implies a save, but a page load where only the tests passed
does not highlight.

**Suggestions Excel (v0.0.33).** A SECOND spreadsheet,
separate from the backup export: `GET
/dns-dhcp-cleaner/api/suggestions` downloads the admin's
working list — **one sheet per step that produced
findings + a Summary sheet first**. It mirrors the shape of
Lock's PS1 end summary (one table per step, then the
four-rule summary at the bottom): each per-step sheet lists
that step's findings (Hostname, IP, MAC, Zone, Scope,
Reason, Suggested action, Reviewed) and the Summary lists
every recommendation with its record, the reason, and the
suggested action. The suggested actions follow the PS1's
rules: step 1 dead host and step 6 inactive reservation
stay **"Review manually"** on purpose (a dead host may just
be switched off; an inactive reservation may be a static-IP
machine — never a blind delete); step 4 stale reservation →
delete the reservation; step 5 lease with no reservation →
create a reservation; step 3 dry-run's PLANNED stubs →
create the stub reservation; steps 7/8 duplicate A/PTR →
delete the duplicate; step 9 → create the missing PTR, or
fix the PTR so it points at this host; step 10 orphan PTR →
delete it. **Reviewed** is a real column (`yes`/`no`, from
the finding's persisted review flag — mark a finding
reviewed on the page and the next download says `yes`), so
the spreadsheet IS the working list, not a dead end. The
workbook is derived at request time from the stored run
records (latest finished run per step; step 3 contributes
its latest dry-run's planned rows — an executed run's
reservations already exist, so they are not suggestions).
No schema change. **Fail-closed: no runs with
findings/planned is a 400** ("No suggestions yet — run the
steps first…"), never an empty workbook. The page has a
**"Download Suggestions (.xlsx)"** button in the Fetch
section that appears once any run has finished with
findings (checked at boot and after every UI run, including
a single step — a full run-all is not required), with a
status line stating the rule. The backup Excel above is
unchanged.

**Fail-closed fetch:** every export answers
`{"ok":true,"records":[...]}`. An unparseable answer, a
non-zero exit code, or any WinRM error is a **fetch failure**
and the step aborts — it never proceeds on partial data. An
empty `records` array with `ok:true` is the only way to get an
empty list (which is exactly what a failed fetch looks like in
the PS1 — its only guard was "exit if either list is empty").
Since v0.0.31 a JSON `null` in any record field is **not** a
parse failure: the structs read it as `""` (Windows returns
`$null` hostnames for leases with no registered name — that
null used to fail the whole DHCP fetch with `invalid type:
null, expected a string`), and the export scripts emit `""`
instead of `$null` too. A field that holds a value of the wrong
kind entirely (e.g. a number where a name belongs) still fails
the fetch — but the message names the fetch, the record and the
field in plain words (see "Fetch errors" below), never raw serde
text. The pure comparison lives in `pure.rs` (duplicate detection,
A↔PTR cross-check with normalisation — lowercase, trailing dot
stripped, FQDN compare — missing-reservation computation,
stale/inactive/active-lease checks).

### Logging + run history

Every step run (who, when, step, parameters, result counts,
failures) is written to the run history in `admindash4.json`
(`dns_dhcp.runs`, cap 50, newest first; findings capped at
1000 per run, the total always shown) **and** to a server log
line (`[cleaner] step …` — since v0.0.30 the backend logs
everything at DEBUG when `RUST_LOG=debug`, which is the
default in `dev.sh` and `docker-compose.yml`: every step
start/finish + counts, every WinRM call with its credential
source — "draft form values", "saved AD service account",
"saved override", or "none" — and never the password; see
[RUNBOOK.md](RUNBOOK.md) "Logging"). A step-3 run record also
carries its snapshot (`dns_a`, `ptr`, `reservations`, `leases`,
`backup_before`, `backup_after`), so Manage → History shows
the AD/DNS/DHCP change with its before/after backup
references. Findings tables support
search/filter (hostname / IP / MAC / zone / scope), and a
finding can be marked **reviewed** (persisted on its run
record, via `POST /dns-dhcp-cleaner/api/runs/{id}/reviewed`) so
the admin can work through a list one at a time.

## Testing

- `cargo test` in `backend/` — pure-logic tests in `pure.rs`
  (duplicates, A/PTR cross-check incl. single wrong PTR,
  missing-reservation computation incl. MAC generation +
  uniqueness, scope derivation, step-5 reservation check) +
  fake-executor tests in `mod.rs` (every export parses through
  the fail-closed path and exercises every finding kind) +
  schema v16→v17 tests (fresh + upgrade + v11 seed through all
  steps).
- `frontend/tests/dnsdhcp-cleaner.test.mjs` — real headless
  Chromium against the **test-only fake WinRM executor**
  (`AD4_CLEANER_FAKE_WINRM=1`, read at startup, documented as
  test-only, never on in production): config save +
  test-connection, fetch DNS/DHCP baseline (v0.0.29 — steps
  refuse to run before it), step-1 read-only run, step-2 scan
  job, step-3 dry-run + confirm modal + execute, mark-reviewed,
  anon redirect, both disabled redirects. The fake dataset is
  placeholders only (`example.local` / `10.0.1.x`).
- `frontend/tests/dnsdhcp-cleaner-mininav.test.mjs` — the
  v0.0.29 flow only: mini-navbar + required-fields-first (see
  the §9 section above). The fake dataset is placeholders
  only.
- `frontend/tests/cleaner-recursive-fetch.test.mjs` (v0.0.32)
  — the `multi-zone` fixture: three forward zones, two
  reverse zones, a configured zone that does not exist
  (zone2 = `ghost.local`), the null-hostname lease carried
  over. Asserts the per-zone counts in the API response and
  the status line (and across a reload), steps 1 and 4–10 +
  the step-3 dry-run off the full set, the `.xlsx` parsed
  with python3 zipfile (sheets, headers, row counts, summary
  counts), the step-3 dialog's Excel gate (blocked until the
  download lands), and the no-baseline refusal (400, and the
  button says so).
- `frontend/tests/cleaner-spinners.test.mjs` (v0.0.32) —
  single-step run (only that step spins), run-all (every
  runnable step spins), dry-run, and a failing step
  (`bad-type` fixture: the live re-fetch fails, so the
  spinner must clear and the error must show). Spinner state
  is sampled every 25 ms from the click, so "was visible
  while running" is asserted, not just the final state.
- `frontend/tests/cleaner-spinners-animated.test.mjs`
  (v0.0.33, 18 checks) — the run-all spinner's computed
  `animation-name` is the rotating one with reduced motion
  off (10/10 samples distinct transforms) and the pulsing
  one with reduced motion on (opacity changes, transform
  always `none`), the run-all progress bar fills and ends at
  "9 of 9", and all spinners hide at the end.
- `frontend/tests/cleaner-ping-chunked.test.mjs` (v0.0.33,
  12 checks) — the `big` fixture (400 A records): fetch DNS
  400, step 1 completes with `progress_detail` "ping batch 8
  of 8 done · 400/400 records", findings exactly
  `[10.0.1.12]`, run-all done with 9 run ids. The pre-fix
  failure is reproduced at script level in Rust (the fake
  executor never enforced a command-line limit, so a pre-fix
  end-to-end run would have passed while failing against a
  real DC — the Rust test pins the disease instead).
- `frontend/tests/cleaner-excel-highlight.test.mjs`
  (v0.0.33, 13 checks) — no highlight before tests/save/
  fetch; highlighted + badge + label + pulse after Test DNS
  + Test DHCP + Save + Fetch DNS + Fetch DHCP; a real browser
  download lands the `.xlsx` and the highlight stops; under
  reduced motion the highlight is static (animation `none`,
  3 px amber outline).
- `frontend/tests/cleaner-suggestions-excel.test.mjs`
  (v0.0.33, 39 checks) — full fixture run (steps 1, 2, 4–10
  + step-3 dry-run) → the suggestions `.xlsx` parsed with
  python3 zipfile: 11 sheets (Summary + one per step), 21
  recommendation rows, the Reviewed column present, the
  recommendations match the fixture's known findings, a
  marked-reviewed finding re-downloads as `yes`, the button
  appears at boot after API runs and live after a UI step
  run, and the backup Excel still has its 5 sheets.

## v0.0.30 — navbar, test button, snapshot + backups (§2, §3, §5, §6, §15, §16)

- **Navbar (the reported bug).** Two defects, both reproduced
  in headless Chromium before the fix: (A) the shipped apps row
  said `navbar_logged_in: true` while the master flag shipped
  off, and `nav_apps()` filters the cleaner out whenever the
  master is off — the row *claimed* "on" while the link was
  hidden from both navs, so checking the box looked broken
  (the stored row itself always persisted correctly); (B) the
  cleaner was never in the panels registry, so its "Shown on
  Homepage" box flipped a flag no panel read. Fix: the row
  ships **all off** in all four places that can create it
  (default arm, seed, `default_apps()`, v13→v14 step); the
  cleaner is a real home panel; while the master is off its
  Manage checkboxes render disabled with a note pointing at
  the master switch, and saving the table preserves the stored
  row. Harness `cleaner-navbar.test.mjs` (34 checks).
- **Test button (the angry one).** The test read ONLY the saved
  config — Lock typed credentials on the page but never saved
  them, so the backend saw none. Now the test sends the draft
  values, validates them before the WinRM call, never persists
  them, and a missing field is named on the page. Errors stay
  in a dismissable banner. See §"Test connection" above.
- **Snapshot + backup before/after.** See step 3 above.
- **Subnet default** is `192.168.0.0/24` (was `10.0.0.0/16`).
- **Logging.** See "Logging + run history" above.

## v0.0.31 — Fetch DHCP fails on a null hostname, the audit, plain-words errors, quiet logs (item 4)

Lock's Fetch DHCP failed with `could not parse the records
(invalid type: null, expected a string)` while the WinRM calls
themselves succeeded. Root cause: one DHCP lease whose
`HostName` came back `$null` from Windows (no name
registered), and `#[serde(default)]` only fills in a *missing*
field — a present JSON `null` still fails the parse. The fix
is both ends: the Rust record structs read a JSON `null` as
`""` (`model.rs` `null_to_empty` since v0.0.32 — it lived in
`pure.rs` before the record structs moved to `model`, on every
String field of `DnsA` / `PtrRec` / `DhcpRes` / `DhcpLease` —
null and `""` are the same value downstream), and the export PowerShell
emits `""` instead of `$null` (`mod.rs` `ps_str` /
`ps_tostring`). A nameless lease is real data: it stays in the
baseline and step 5 reports it as `(no hostname)`; a nameless
A record gets a step-3 dry-run row named `unnamed-<ip>` (never
the broken `.example.local` that `fqdn("")` would produce);
IP-less records plan no reservation and are never pinged.

**The audit.** The fake WinRM executor takes a fixture from
`AD4_CLEANER_FAKE_FIXTURE` (`""` = the default dataset):
`nulls` (null-hostname lease, null-MAC lease, null-state lease,
unknown-state lease, null-name/description reservation,
null-MAC reservation, null-hostname A record, null-target PTR,
IPv6-ish A record, trailing-dot hostname), `empty` (zero
records everywhere), `empty-res` (zero reservations),
`empty-leases` (zero leases), `bad-type` (one lease hostname
is the number 42, on purpose). Every fixture replays through
the fail-closed parse + every step in Rust unit tests and
through the HTTP fetch endpoint in
`frontend/tests/cleaner-fetch-nulls.test.mjs` (53 checks). A
field holding a value of the wrong kind still fails the
fetch — the fetch stays fail-closed (no partial save; a step
never runs on a half-baseline).

**Fetch errors.** A failed fetch now says which fetch, which
record (with its IP) and which field, in plain words, and what
to do — e.g. `DHCP leases fetch failed: one DHCP lease could
not be read — record 5 (IP 10.0.1.41) has a hostname that is
not text. Nothing was saved — the steps still use the previous
baseline. Retry the fetch; if it keeps failing, check the
server log.` The raw serde error goes to the server log at
WARN only. The frontend (`dnsdhcp.ts` `friendlyFetchError`)
shows the server's message as-is, and a per-kind `fetchErrors`
map keeps the error on the status line next to the button —
before this, `refreshGates()` in the `finally` overwrote it
with "Not fetched yet". Harness:
`frontend/tests/cleaner-fetch-error-message.test.mjs` (40
checks, API + UI).

**Log noise.** A plain `RUST_LOG=debug` now means "admindash4
at debug, noisy third-party crates at WARN" (`main.rs`
`build_log_filter`): `winrm_rs` (its DEBUG lines — every SOAP
request, every connection-pool event, full base64 commands —
used to drown the `[cleaner]` lines), `reqwest`, `hyper`,
`hyper_util`, `html5ever`. The escape hatch is
`RUST_LOG=admindash4=debug,winrm_rs=debug`. Harness:
`frontend/tests/cleaner-log-noise.test.mjs` (9 checks — a
default boot logs the `[cleaner]` / `[http]` lines with zero
winrm-rs/reqwest/hyper/html5ever lines; the hatch boot still
logs them). The filter behaviour itself is unit-tested in
`main.rs` against the real subscriber. Honest limit: the fake
executor never calls winrm-rs, so the SOAP-line count on a
real DC is still Lock's to confirm.

**Draft-credentials regression.** The v0.0.30 test-button fix
is now pinned by its own focused harness,
`frontend/tests/cleaner-test-draft.test.mjs` (13 checks):
draft creds → OK, a test never saves, missing username /
password → the field named in Step 0 · Connect.

Full patch notes, design decisions and how-to-test: see
[CHANGELOG-v0.0.31-fragment-cleaner.md](CHANGELOG-v0.0.31-fragment-cleaner.md).

## v0.0.34 — parallel ping + computed timeouts, Phase 1/Phase 2 Excel, styled suggestions workbook

- **Ping (step 1) is parallel now.** v0.0.33 chunked it 50 at
  a time but still pinged sequentially inside the batch, so a
  batch with dead hosts hit the 15 s WinRM kill
  (50 × (2 + ~3) ≈ 250 s worst case). v0.0.34 runs a
  PowerShell 5.1 runspace pool (one runspace per IP, at most
  `ping_concurrency`, default 20), one probe per distinct IP,
  batches of 25, and a WinRM budget **computed** from the
  settings: worst case `ceil(B/pool) × (t + 2) + 12` seconds,
  25 s at the defaults, 315 s at the UI's worst (t=10,
  pool=1). If a batch is ever killed, finished batches are
  saved (`PartialPing`, in-memory) and the next run pings
  only the remainder.
- **Timeout audit (every step).** Fetch DNS/DHCP 60 s (was
  15); step 1 ping computed 25–315 s; step 2 /24 scan 30 s
  (was 15 — the old value did not cover 254 × `Test-Connection
  -AsJob` + `Wait-Job 12 s`); step 3 creates 15 s unchanged
  (one cmdlet per call); failover replication 60 s (was 15);
  steps 4–10 no WinRM; test-connection 15 s. RemoteShell's
  own 15 s cap is untouched — cleaner calls go through
  `run_winrm_with_timeout` / `run_winrm_many_with_timeout`.
  See CHANGELOG v0.0.34 §2 for the full table.
- **Two Excel buttons.** Phase 1 ("Before starting —
  Download Excel backup (.xlsx)") and Phase 2 ("After running
  — Download DNS/DHCP Recommendations (.xlsx)") live in the
  page body AND in the floating "On this page:" navbar, wired
  to the same downloads. Phase 2 is disabled until ≥1 step
  has run and its status line names the covered steps
  ("Covers steps 1, 2, 4"); the file is built at request time
  from the latest run per step, so it reflects exactly the
  steps that ran. Phase 1 pulses first; once a step has run
  the highlight moves to Phase 2; re-running a step re-arms
  the Phase 2 pulse. Reduced motion: static glow + badge.
  The step-3 Excel gate still works through the Phase 1
  download.
- **Suggestions workbook (Phase 2) is a working list.**
  Summary (13 columns) first, then one sheet per step with
  findings (11 columns): Step, Step name, Hostname, IP
  address, MAC address, Record type, Zone (DNS), Scope
  (DHCP), Current value, What is wrong, Suggested action,
  Value to create / fix, Reviewed. Every row carries the
  full record context so it is Ctrl-F-findable on
  hostname/IP/MAC in Excel and in the Windows DNS/DHCP GUI.
  Colours: dark-blue bold headers, banded rows, frozen
  header + autofilter, action cells red = delete, green =
  create, blue = fix, amber = review manually. Steps 5/6
  rows honestly carry no scope (the step functions don't
  know it) — find those by IP/MAC.
- **Backup wording.** The step-3 banner now says "TAKE A
  BACKUP OF ALL DOMAIN CONTROLLERS FIRST — a snapshot where
  your platform has one (a VMware snapshot, a Proxmox
  snapshot, or a full backup on a physical server)." No
  other hypervisor-specific assumption remains in the
  cleaner code.

## v0.0.33 — animated run-all spinners, chunked ping, Excel highlight, suggestions Excel

Four items, each reproduced first (see
`notes/CHANGELOG-v0.0.33-fragment-cleaner.md` for the full
evidence, the per-step command-length audit table, and how
to test each one):

- **Spinners that actually animate (Lock: "a spinner icon
  thingy but its not animating").** Two causes, both
  measured in real headless Chromium against unmodified
  v0.0.32 code: with reduced motion OFF the ⟳ glyph DID
  rotate (10/10 samples distinct transforms) — but the glyph
  is nearly rotationally symmetric, so rotation barely
  reads; with reduced motion ON the old CSS said `animation:
  none`, so the spinner was completely static (opacity
  constant 1, transform `none`) — the third feature that
  behaved differently for Lock because of reduced motion.
  The spinner is now a CSS ring (coloured top arc, visibly
  rotating) that **pulses** under reduced motion, and
  run-all has a determinate progress bar + text ("Batch step
  N of 9 running — … · 42%"). Harness:
  `cleaner-spinners-animated.test.mjs` (18 checks).
- **Ping "command line is too long" (Lock's ~400 DNS
  records).** `ping_batch_script` built ONE script carrying
  all IPs twice: 9,561 chars of script, 25,496 chars of
  base64 `-EncodedCommand` — past the 8,191-char limit the
  WinRM path trips over in practice. Step 1 now chunks into
  batches of 50 (one WinRM call each, results aggregated;
  400 records = 8 batches), with the batch named in the job
  progress ("ping batch 3 of 8 · 150/400 records") and in any
  batch error. Every other cleaner command was audited
  against the same limit — only the ping grew with the
  record count. New fixture `big` (400 A records).
  Harness: `cleaner-ping-chunked.test.mjs` (12 checks);
  Rust tests pin the lengths.
- **Excel backup highlight.** Once both tests pass, the
  settings are saved, and a baseline exists, the "Download
  Excel backup (.xlsx)" button pulses amber with a "★ Save
  this first" badge + label, and stops once the file is
  downloaded. Under reduced motion it is a static amber glow
  + the same badge/label. Harness:
  `cleaner-excel-highlight.test.mjs` (13 checks).
- **Suggestions Excel.** A second workbook from the actual
  run results: `GET /dns-dhcp-cleaner/api/suggestions`,
  Summary first + one sheet per step with findings, each
  recommendation with record + reason + suggested action
  (mirroring the PS1's end-summary shape; steps 1 and 6 stay
  "review manually" on purpose) and a real Reviewed
  yes/no column. The "Download Suggestions (.xlsx)" button
  appears after any run finishes with findings — a single
  step is enough. No schema change; no runs with findings
  is a 400, never an empty workbook. Harness:
  `cleaner-suggestions-excel.test.mjs` (39 checks).

## v0.0.32 — recursive fetch, per-zone counts, spinners, Excel backup

Lock's fetch result was "Fetched ✓ — 0 A records, 171 PTR
records" and "Fetched ✓ — 114 reservations, 152 leases", and
he asked whether the fetch is supposed to recursively fetch
everything in DNS, just like the PowerShell script.

**Root cause (verified, not assumed).** The A export queried
ONLY the site's two configured zones
(`$zones=@({zone1},{zone2})`), while the PTR export already
enumerated ALL reverse zones via `Get-DnsServerZone`. The seed
ships zone1 == zone2 == `example.local`, so the A export
queried one zone twice and any other forward zone on the
server was invisible — a forward zone whose name does not
match zone1/zone2 exactly returned nothing at all, while PTR
found every reverse zone. That asymmetry IS the 0-A shape.
(The PS1's own `get_dns` also used only Zone1+Zone2 — but its
duplicate-search steps, `search_dns_fwd_duplicates` and
`search_dns_ptr_duplicates`, enumerated ALL forward / reverse
zones, which is the behaviour Lock was asking for.)

**The fix.**

- The A export now enumerates **every forward zone**
  (`Get-DnsServerZone | Where { -not $_.IsReverseLookupZone
  }`), like the PS1's `search_dns_fwd_duplicates`, and
  answers the zones it found plus any configured zone1/zone2
  name that does not exist. PTR keeps enumerating all reverse
  zones and now also says which ones. Exact-duplicate A
  records are deduped in Rust (`pure::dedup_a`), so the
  seed's zone1==zone2 can never double-count.
- Per-zone counts everywhere (API response, status line,
  Excel Summary): totals AND the breakdown, so a zone with 0
  is visible as absent. A configured zone that does not exist
  is warned about in plain words in all three places
  ("configured zone X was not found on the server — fetched
  the N zones that do exist"), never silently 0.
- The baseline now **stores the fetched records** (schema
  v19→v20: `dns_a_records` / `ptr_records` /
  `reservation_records` / `lease_records` + `dns_zones` /
  `reverse_zones` / `missing_zones` in `dns_dhcp.baseline`;
  counts are still written for backward compat, and a v19
  file reads with empty vecs). The record structs moved from
  `pure.rs` to `model.rs` (the baseline lives there, and the
  library crate only exposes `model` + `schema`) — the
  null-tolerance (`null_to_empty`) moved with them, and the
  v0.0.31 null behaviour is unchanged. Leases gained a
  `scope` field (the export emits it) for per-scope counts and
  the Excel sheet. The migration writes the empty keys in
  explicitly and never rewrites the counts; the migrator
  picks it up with no code change (it reuses `AD4_STEPS`),
  and backup→restore stays byte-identical at v20.
- **Step audit:** steps 1 and 4–10 and the step-3 dry-run all
  read `fetch_dns_dhcp`, so widening the export scripts
  widened all of them at once — no step had its own zone
  filter left to widen. The multi-zone fixture proves it
  (step 9 finds the PTR-less A records in the new zones, the
  dry-run plans them). Configured zone1/zone2 stay the
  "primary" zones for steps that need a zone to WRITE to.
- **Spinners** on the step rows + **Excel backup** — see
  "Step spinners" and "Excel backup" above.
- **Fixture:** `multi-zone` (three forward zones under
  different domain names, two reverse zones, a null-hostname
  lease carried over from the nulls fixture; the missing
  configured zone is set by the harness via the config save:
  zone2 = `ghost.local`). Harness:
  `frontend/tests/cleaner-recursive-fetch.test.mjs` (54
  checks: fetch + steps + Excel parsed with python3 zipfile +
  step-3 gate + no-baseline refusal) and
  `frontend/tests/cleaner-spinners.test.mjs` (18 checks:
  single step, run-all, failing step — sampled every 25 ms,
  so "was visible while running" is asserted, not just the
  final state; the dry-run uses a MutationObserver because
  the dry-run is tens of ms and polling would race it). The v0.0.29 `dnsdhcp-cleaner.test.mjs` step-3 flow
  was updated for the Excel gate (it downloads the backup in
  the dialog before confirming); the older fetch-status
  assertions ("8 A records", "6 reservations") still pass —
  the line now shows the total AND the breakdown.

## v0.0.29 — required fields first + mini-navbar (§9)

The page is reorganised for a sysadmin beginner, top to bottom.
Nothing about the safety rules changed — step 3 still needs its
dry-run + typed scope + backup checkbox, step 11 is still
information only, and the gates still apply (plus the v0.0.29 §1
master flag and the §3 redirect home + toast, which W1 owns).

**New page order** (one screen of scrolling per section):

1. **Step 0 · Connect** (`#ddc-connect`) — the required fields,
   FIRST. Domain, DNS server, DHCP server, subnet to ping, admin
   test account. Each label carries a red `* required`; an empty
   or malformed field gets a red outline + a message underneath.
   A live checklist ticks each item off as you type, and the
   Fetch buttons unlock the moment the required fields are valid
   — no save, no reload.
2. **Fetch data** (`#ddc-fetch`) — `Fetch DNS` (A + PTR records)
   and `Fetch DHCP` (reservations + leases) as explicit buttons.
   Each shows its counts + timestamp once fetched
   ("Fetched ✓ — 8 A records, 9 PTR records"). A fetch saves
   the draft first, so it runs against what is on screen.
3. **Steps** (`#ddc-steps`) — the 11 steps, each with a plain-
   language intro, a **read-only** / **mutating** /
   **information only** badge, and a reason line under it. A
   step's Run button is DISABLED with the reason until its
   prerequisites are met (see the table below) — and the server
   refuses the run too (400 with the same reason), so the
   disabled state is the enforcement, not just a hint. The
   Run-all button needs everything.
4. **Run history** (`#ddc-history-panel`), then **Settings**
   (`#ddc-settings-panel`, the full form as before — it edits
   the same draft object as Step 0, so the two never disagree).

**Mini-navbar:** the Manage page's "On this page" subnav, same
styling + sticky behaviour (`.manage-nav` in `panels.css`) and
the same scroll-spy (`app.ts` `initManageNav` picks up any
`.manage-nav` — no new JS). Links: Step 0 · Connect / Fetch
data / Steps / Run history / Settings.

**Required fields** (Step 0; a non-empty placeholder counts as
filled — "is there a value to fetch with", not "is it your real
server"; Test connection is the check for that):

| Field | Rule |
| --- | --- |
| Domain | non-empty |
| DNS server (active site) | plain hostname |
| DHCP server (active site) | plain hostname |
| Subnet to ping | a CIDR range in the scan ranges, else the site network (step 2 sweeps this range, one WinRM call per /24) |
| Admin test account | AD service account from `/admin/ad`, OR a typed override username + password (both required when the AD box is off) |

Test connection (DNS / DHCP buttons in Step 0) is recommended,
not a hard gate — the fetch itself is the real connectivity
proof and fails closed.

**Prerequisite rule per step** (same table in Rust
`step_missing_prereqs` and in `dnsdhcp.ts` `STEP_PREREQS`):

| Step | Needs first |
| --- | --- |
| 0 Run all | fetched DNS + fetched DHCP + a subnet to ping |
| 1 Ping every DNS A record | fetched DNS |
| 2 Scan the site network | fetched DNS + a subnet to ping |
| 3 Create stub reservations | fetched DNS + fetched DHCP, then a dry-run (no dry-run → no confirm button exists) |
| 4 Stale reservations | fetched DNS + fetched DHCP |
| 5 Active leases, no reservation | fetched DHCP |
| 6 Inactive reservations | fetched DHCP |
| 7 Duplicate A / 8 Duplicate PTR / 9 A↔PTR check / 10 Orphan PTR | fetched DNS |
| 11 Repair information | nothing (info only, no button) |

**The baseline** (`dns_dhcp.baseline` in `admindash4.json`):
`POST /dns-dhcp-cleaner/api/fetch {kind: "dns"|"dhcp"}` runs
one half of the export live (fail-closed, like every step
fetch) and records `{site, dns_fetched_at, dns_a, ptr}` /
`{site, dhcp_fetched_at, reservations, leases}`. A fetch for
another site does not unlock this site's steps. Saving
connection settings that change the domain, sites/servers,
scan ranges, scopes or credentials clears the baseline (the
steps lock again until re-fetched); a save that only touches
ping timings or the enable switch keeps it. **No schema step:**
the field is optional with serde defaults, so a v17/v18 file
without it reads as "never fetched" (unit-tested).

**Live enabling** (`dnsdhcp.ts` `refreshGates`, on every
`input` event in Step 0 and after every save/fetch/run):
required-field validity is evaluated from the shared draft,
fetch/step buttons toggle, and each step's reason line is
rewritten. Buttons mid-run stay disabled (`runningSteps`)
until the run finishes, then the gates re-evaluate instead of
blindly re-enabling. One real bug found while building this:
the re-read after a save used to `Object.assign` the whole
fresh config over the draft, which swapped the nested site
objects the form closures had captured — a typed server name
then silently never reached the server. The fix
(`syncServerOwned`) copies only the server-owned fields
(baseline, runs, clamped ping values, active site) and never
replaces a nested object.

**Testing:** `frontend/tests/dnsdhcp-cleaner-mininav.test.mjs`
(59 checks in v0.0.30, fake WinRM) — empty baseline → disabled
with reasons + API 400, mini-nav links/sticky/scroll-spy,
live enable/disable while typing, override test account,
test-connection, DNS-only unlocks DNS steps, both fetches
unlock everything, step 1 runs from the UI, step 3 dry-run +
confirm still refuses an unchecked backup box and a wrong
scope, baseline survives a reload, changing the DNS server
locks the steps until re-fetched. The v0.0.28 harness
(`dnsdhcp-cleaner.test.mjs`, 57 checks in v0.0.30) gained a fetch-first
preamble (fetch DNS + DHCP, counts asserted, reload) and
still passes. `cargo test`: 143 in the main binary (was 127
in v0.0.28; +7 new prerequisite/baseline tests here, the rest
are other workers'), 0 failed, 0 warnings.

## How to test it against real AD (Lock's steps)

> **Backup first.** Take a backup of every domain controller
> — a snapshot where your platform has one (a VMware snapshot,
> a Proxmox snapshot, or a full backup on a physical server) —
> (and a DHCP export) before running anything that writes —
> that means before step 3, and before step 11's re-import.
> Steps 1, 2 and 4–10 only read, so they are safe to run any
> time.

1. Fill in Settings (domain, sites, servers, scopes, scan
   ranges) with your real values. Type the cleaner's own
   username/password (the default since v0.0.35), or check
   `use_ad_service_account` so the cleaner reuses the AD service
   account from `/admin/ad`.
2. Click **Test connection** on each DNS and DHCP server — each
   must answer OK before you run a step. Since v0.0.30 the test
   uses the credentials currently on the page (no save needed);
   if a field is empty the error names it, and the error stays
   in a red banner until you dismiss it. Watch the backend log
   for `[cleaner] test-connection … creds=…` — it says which
   credential source was used (draft form values / saved AD
   service account / saved override).
3. Run **step 1** (read-only): the dead list should match what
   you expect; check a known-dead host appears and a known-live
   host does not.
4. Run **steps 4–10** (read-only) and eyeball the findings
   against the DNS/DHCP consoles.
5. Run a **step-3 dry-run** and check every planned row (IP,
   hostname, MAC, scope, failover target) before you even think
   about confirming. Confirm only with a snapshot in place.
6. Check the **run history** (page + server log) after each run.
7. Report back: which step, what you expected, what you got,
   and the run-history entry.

## PS1 bugs fixed (do not reintroduce)

- Step 5 listed **every** active lease and never checked for a
  reservation — now actually checked.
- Step 9 only reported when the PTR count was > 1 — a single
  wrong PTR was invisible; now reported.
- The `fa` branch of step 9 tested a stale `$ptr_ip` from the
  previous iteration — every finding is now computed from the
  current record only.
- Stub-MAC uniqueness was checked against leases in **one**
  scope only — now reservations + leases across all scopes.
- Scope was derived by assuming /24 from the IP — now longest
  prefix against the configured scopes; unmatched = empty, never
  guessed.
- Step 3's only guard was "exit if either list is empty", which
  is exactly what a failed fetch looks like — fetches are now
  fail-closed (see above).
- The script's own TODO ("need to add logging") — the web
  version logs everything (run history + server log lines).

Souji bugs **not** copied: `reservations_have_options_set`
keys its option map wrong; `OLD_DOMAIN_ENTRIES` binds never
happen; `fetch_dns_ping_failures` returns duplicates;
`leases_with_no_reservations` skips NULL hostnames (here a
blank-hostname lease is still reported). Reused from souji
(sound): the Step enum + dispatch shape,
`derive_reverse_ip` / `fwd_has_rev_record`, duplicate
detection, the spawn-and-poll job pattern, ping concurrency via
batches, and the export-script contents / CSV shapes.
