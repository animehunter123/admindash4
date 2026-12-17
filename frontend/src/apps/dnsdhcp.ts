

import { t } from "../i18n";
// DNS/DHCP Cleaner page script (v0.0.29) — loaded only on
// /dns-dhcp-cleaner (see backend/src/apps/dnsdhcp/mod.rs, which
// includes dnsdhcp.js). Self-contained: no imports, no exports.
//
// Behaviour (v0.0.29 — required fields first):
//   * Step 0 · Connect — the required fields (domain, DNS/DHCP
//     servers, subnet to ping, admin test account), marked
//     "* required" in red with per-field validation. Every
//     keystroke re-runs `refreshGates`: the checklist, the Fetch
//     buttons and every step button update LIVE, no F5.
//   * Fetch data — "Fetch DNS" / "Fetch DHCP" save the draft
//     first, then POST /api/fetch {kind}; the counts + timestamp
//     are shown and the baseline is server-recorded, which is
//     what unlocks the steps (same table as the server's
//     `step_missing_prereqs` — see STEP_PREREQS below).
//   * Steps — each Run button POSTs /api/run {step} ... (rest
//     unchanged)
//     editable form (sites, DNS/DHCP server lists with add/remove,
//     scan ranges, scopes, WinRM credentials, ping settings) with
//     a per-server "Test connection" button. Save POSTs the whole
//     config as JSON; the server keeps the run history server-side
//     (a client-sent `runs` can never wipe it).
//   * Steps — each Run button POSTs /api/run {step}. Steps 1, 2 and
//     Run-all (step 0) return a job id: the script polls
//     /api/jobs/{id} every second, shows progress + elapsed time,
//     and offers Cancel (POST /api/jobs/{id}/cancel). Steps 4–10
//     answer synchronously with their findings. Results render in
//     place under the step, as a filterable table (hostname / IP /
//     MAC / zone / scope — the Manage cleanup filter pattern).
//   * Step 3 — Dry-run first (POST /api/step3/dry-run) renders the
//     planned reservations table; Execute opens a <dialog> that
//     states the count + the failover replication it will trigger
//     and requires the admin to TYPE the scope(s) and check "I
//     have a backup/snapshot of DHCP & DNS" before POSTing
//     /api/step3/execute. Per-item results render in place; a
//     failure stops the batch ("stopped at item N").
//   * Reviewed — every finding row has a Reviewed checkbox that
//     POSTs /api/runs/{run_id}/reviewed {index, reviewed}, so the
//     admin can work through a list one at a time. The run id +
//     index travel on the finding (the server stamps them in
//     `finish_run`), so job-aggregated findings still persist
//     against the right run record.
(function () {
  type Finding = {
    hostname: string; ip: string; mac: string; zone: string; scope: string;
    detail: string; reviewed: boolean; run_id: string; run_index: number;
  };
  type Planned = {
    hostname: string; ip: string; mac: string; scope: string;
    description: string; failover_target: string; result: string;
  };
  type Site = {
    key: string; label: string; dns_server: string; dhcp_server: string;
    zone1: string; zone2: string; network: string; excluded_prefixes: string[];
  };
  type Server = { name: string; failover_group: string };
  type DnsARec = { hostname: string; ip: string; zone: string };
  type PtrRec = { ip: string; ptr_hostname: string; zone: string };
  type DhcpResRec = { ip: string; hostname: string; mac: string; scope: string; description: string };
  type DhcpLeaseRec = { ip: string; hostname: string; mac: string; state: string; scope: string };
  type Baseline = {
    site: string; dns_fetched_at: string; dns_a: number; ptr: number;
    dhcp_fetched_at: string; reservations: number; leases: number;
    // v0.0.32: the fetched RECORDS + the zone lists, stored in
    // the baseline (schema v20) — the per-zone counts are derived
    // from these at display time, and the Excel backup reads them.
    // Older files read with these missing; the counts above are
    // the fallback until the next fetch stores the records.
    dns_a_records?: DnsARec[]; ptr_records?: PtrRec[];
    reservation_records?: DhcpResRec[]; lease_records?: DhcpLeaseRec[];
    dns_zones?: string[]; reverse_zones?: string[]; missing_zones?: string[];
  };
  type Config = {
    enabled: boolean; domain: string; sites: Site[]; active_site: string;
    dns_servers: Server[]; dhcp_servers: Server[];
    scan_ranges: string[]; scopes: string[];
    creds: { use_ad_service_account: boolean; username: string; password: string };
    ping_concurrency: number; ping_timeout_secs: number; runs: unknown[];
    baseline: Baseline;
  };

  // -- Required-fields-first prerequisites (v0.0.29) ------------------
  // Mirrors `step_missing_prereqs` in backend/src/apps/dnsdhcp/
  // mod.rs — the two tables MUST agree (the Rust unit tests pin
  // the server side, the mininav harness pins this side). Each
  // entry lists what the step needs: "dns" = a Fetch DNS for the
  // active site, "dhcp" = a Fetch DHCP, "subnet" = a subnet to
  // ping configured. Step 3 additionally needs a dry-run, which
  // is tracked separately (`dryRunDone` — no dry-run, no confirm
  // button exists). Step 11 is info-only and has no button.
  const STEP_PREREQS: Record<number, ("dns" | "dhcp" | "subnet")[]> = {
    0: ["dns", "dhcp", "subnet"],
    1: ["dns"],
    2: ["dns", "subnet"],
    3: ["dns", "dhcp"],
    4: ["dns", "dhcp"],
    5: ["dhcp"],
    6: ["dhcp"],
    7: ["dns"],
    8: ["dns"],
    9: ["dns"],
    10: ["dns"],
  };
  const PREREQ_LABEL: Record<string, string> = {
    dns: t("cleaner.prereq_dns"),
    dhcp: t("cleaner.prereq_dhcp"),
    subnet: t("cleaner.prereq_subnet"),
  };

  // Shared draft config: Step 0 (Connect) and Settings edit the
  // SAME object, so typing in one place is visible in the other
  // and a save from either place saves the whole draft. `boot`
  // loads it once; the two renderers rebuild from it.
  let cfg: Config | null = null;
  // Step 3 dry-run state for this page load (the dry-run id lives
  // on the server; this flag only drives the step-3 reason line).
  let dryRunDone = false;
  // Test-connection results for this page load, keyed by server
  // name — recommended, not a hard gate (the fetch itself is the
  // real connectivity proof and fails closed).
  const testOk = new Set<string>();

  const $ = (sel: string, root: ParentNode = document): HTMLElement | null =>
    root.querySelector(sel) as HTMLElement | null;
  const esc = (s: string): string =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  async function api(path: string, body?: unknown): Promise<unknown> {
    let r: Response;
    try {
      r = await fetch(path, {
        method: body === undefined ? "GET" : "POST",
        headers: body === undefined ? {} : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(120000),
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "TimeoutError") {
        throw new Error(t("cleaner.timeout"));
      }
      throw e;
    }
    const text = await r.text();
    let data: unknown = null;
    try { data = JSON.parse(text); } catch { /* plain-text error body */ }
    if (!r.ok) {
      const msg = (data as { error?: string } | null)?.error ?? (typeof data === "string" ? data : text) ?? `HTTP ${r.status}`;
      throw new Error(typeof msg === "string" ? msg : `HTTP ${r.status}`);
    }
    return data;
  }

  /** v0.0.40: surface the Undo toast for a JSON answer carrying
   *  an undo_token (config save, review marks). */
  function showUndoIfAny(data: unknown, fallbackLabel: string): void {
    const d = data as { undo_token?: string; undo_label?: string } | null;
    if (!d?.undo_token) return;
    const undo = (window as unknown as {
      Ad4Undo?: { show(token: string, label: string, e?: number, o?: { verb?: string }): void };
    }).Ad4Undo;
    undo?.show(d.undo_token, d.undo_label || fallbackLabel, undefined, { verb: "Edited" });
  }

  function setStatus(step: number, text: string): void {
    const el = $(`#ddc-status-${step}`);
    if (el) el.textContent = text;
  }

  // -- Step spinners (v0.0.32, ring + progress v0.0.33) ---------
  // A running step shows a spinner ON THE STEP ROW ITSELF (the
  // .ddc-spinner span next to its status line), not only in a
  // status line: the admin can see at a glance which steps are
  // still running. The spinner is replaced by the result state
  // (✓/✗ + counts) when the step completes, and every exit path
  // — success, failure, cancel, timeout — clears it in a
  // `finally`, so a spinner can never stick. "Run all" spins
  // EVERY step it is about to run; a single-step run spins only
  // that step.
  // v0.0.33 — WHY THE SPINNER CHANGED: Lock saw "a spinner icon
  // thingy but its not animating". Reproduced in headless
  // Chromium: with reduced motion OFF the old "⟳" DID rotate
  // (animation-name ddc-spin, transform changing every sample),
  // but with reduced motion ON the CSS said `animation: none` and
  // the glyph sat completely static (transform none, opacity
  // constant) — the third feature that behaved differently for
  // him because of that setting. Two fixes, not one: (1) the
  // spinner is a CSS RING now (panels.css .ddc-spinner — a
  // bordered circle with one accent arc), because the "⟳" glyph
  // is nearly rotationally symmetric and barely looks like it
  // moves even when it rotates; (2) under reduced motion the ring
  // PULSES (opacity, nothing rotates — the copy-glow lesson) and
  // the status text + the run-all progress bar carry the progress
  // in words and in fill, so progress is unmistakable in both
  // modes. The bar lives in #ddc-runall-progress (see the run-all
  // handler below).
  function setSpinner(step: number, on: boolean): void {
    const el = $(`#ddc-spinner-${step}`);
    if (el) el.hidden = !on;
  }

  function countBy(items: { zone?: string; scope?: string }[], key: "zone" | "scope"): [string, number][] {
    const order: string[] = [];
    const counts = new Map<string, number>();
    for (const it of items) {
      const k = (key === "zone" ? it.zone : it.scope) ?? "";
      if (!counts.has(k)) order.push(k);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return order.map((k) => [k, counts.get(k) ?? 0]);
  }

  function missingZonesWarning(b: Baseline): string {
    const missing = b.missing_zones ?? [];
    if (missing.length === 0) return "";
    const zones = b.dns_zones ?? [];
    const found = zones.length === 0
      ? t("cleaner.no_zones_found")
      : t(zones.length === 1 ? "cleaner.zones_found_one" : "cleaner.zones_found_many", { count: String(zones.length), zones: zones.join(", ") });
    return t(missing.length === 1 ? "cleaner.zones_missing_one" : "cleaner.zones_missing_many", { zones: missing.join(", "), found });
  }

  // Totals AND the per-zone breakdown — the same format as
  // the server-rendered line (mod.rs `baseline_line`), so a
  // reload shows the same text the fetch just showed: "13 A
  // records (example.local: 8, other.local: 3, branch.local: 2)".
  // The total alone hid Lock's 0-A fetch; the breakdown alone
  // would drop the "8 A records" text the page always showed.
  function baselineDnsLine(b: Baseline): string {
    const aPart = (b.dns_a_records?.length ?? 0) > 0
      ? t("cleaner.a_records_detail", { count: String(b.dns_a), breakdown: countBy(b.dns_a_records!, "zone").map(([z, n]) => `${z}: ${n}`).join(", ") })
      : t("cleaner.a_records", { count: String(b.dns_a) });
    const ptrPart = (b.ptr_records?.length ?? 0) > 0
      ? t("cleaner.ptr_records_detail", { count: String(b.ptr), breakdown: countBy(b.ptr_records!, "zone").map(([z, n]) => `${z}: ${n}`).join(", ") })
      : t("cleaner.ptr_records", { count: String(b.ptr) });
    return t("cleaner.fetched_line", { a: aPart, ptr: ptrPart, at: b.dns_fetched_at }) + missingZonesWarning(b);
  }

  function baselineDhcpLine(b: Baseline): string {
    const resPart = (b.reservation_records?.length ?? 0) > 0
      ? t("cleaner.reservations_detail", { count: String(b.reservations), breakdown: countBy(b.reservation_records!, "scope").map(([s, n]) => `${s || t("cleaner.no_scope")}: ${n}`).join(", ") })
      : t("cleaner.reservations", { count: String(b.reservations) });
    const leasesPart = (b.lease_records?.length ?? 0) > 0
      ? t("cleaner.leases_detail", { count: String(b.leases), breakdown: countBy(b.lease_records!, "scope").map(([s, n]) => `${s || t("cleaner.no_scope")}: ${n}`).join(", ") })
      : t("cleaner.leases", { count: String(b.leases) });
    return t("cleaner.fetched_line", { a: resPart, ptr: leasesPart, at: b.dhcp_fetched_at });
  }

  // -- Persistent error banner (v0.0.30) --------------------------
  // Error feedback for dangerous actions must NOT auto-dismiss:
  // the Test button used to revert its text after 8 s and the
  // global toast vanishes after 2.6 s, so Lock's "Failed — …"
  // was gone before he could read it twice or copy it into a
  // report. This page-local banner stays until dismissed (×) or
  // replaced by the next error. It is page-local on purpose —
  // the global toast in app.ts is owned by another workstream
  // this round, so no app.ts toast API was added or changed
  // here; callers use showCleanerError/clearCleanerError below.
  // No new toast API exists: the banner IS the API for this page.
  let errorBanner: HTMLElement | null = null;
  let errorBannerKind = "";
  function showCleanerError(message: string, kind = ""): void {
    clearCleanerError();
    const banner = document.createElement("div");
    banner.className = "banner error ddc-error-banner";
    banner.setAttribute("role", "alert");
    banner.dataset.kind = kind;
    const text = document.createElement("span");
    text.textContent = message;
    const close = document.createElement("button");
    close.type = "button";
    close.className = "btn small ddc-error-close";
    close.textContent = t("cleaner.dismiss");
    close.setAttribute("aria-label", t("cleaner.dismiss_error"));
    close.addEventListener("click", () => clearCleanerError());
    banner.appendChild(text);
    banner.appendChild(close);
    const anchor = $("#ddc-connect") ?? document.querySelector(".bb-page");
    if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(banner, anchor);
    else document.body.prepend(banner);
    errorBanner = banner;
    errorBannerKind = kind;
  }
  function clearCleanerError(kind = ""): void {
    if (errorBanner && (kind === "" || errorBannerKind === kind)) {
      errorBanner.remove();
      errorBanner = null;
      errorBannerKind = "";
    }
  }

  // The pre-change snapshot the server takes before step 3
  // creates anything (v0.0.30) — counts + the before/after
  // system-backup stamps, returned by /api/step3/execute.
  type Snapshot = {
    taken_at: string; dns_a: number; ptr: number; reservations: number; leases: number;
    dhcp_export: string; dns_export: string; backup_before: string; backup_after: string;
  };
  function snapshotLine(s: Snapshot): string {
    return t("cleaner.snapshot_line", { at: s.taken_at, a: String(s.dns_a), ptr: String(s.ptr), res: String(s.reservations), leases: String(s.leases), before: s.backup_before || t("cleaner.none"), after: s.backup_after ? t("cleaner.after_backup", { stamp: s.backup_after }) : t("cleaner.after_pending") });
  }

  // -- Backup before/after every cleaner change (v0.0.30) ---------
  // Step 3 is the only writer, so its execute forces a backup
  // download BEFORE the change runs and ANOTHER one AFTER it
  // completes (the before/after pair). GET /admin/backup/download
  // returns the whole dataset as a zip (the v0.0.6 byte-identical
  // format — unchanged); the fetch proves the backup built, and
  // the blob-URL anchor click is what lands the file in the
  // admin's Downloads. A failed BEFORE download refuses the
  // execute (fail closed — no backup, no change); a failed AFTER
  // download only warns (the change already happened — the admin
  // can download it from Manage → Backup instead). The server
  // ALSO records the same pair on the run record
  // (snapshot.backup_before / backup_after — system-backup stamps
  // in data/backups/), so the History section shows the change
  // with its backups even if the browser download was blocked.
  // Config saves do NOT force a download: a save is not a
  // destructive AD change, and the store already takes a system
  // backup on every mutation (backup.rs §10) — the download
  // would fire on every settings tweak.
  async function downloadBackup(label: "before" | "after"): Promise<boolean> {
    try {
      const r = await fetch("/admin/backup/download");
      if (!r.ok) return false;
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
      a.download = `admindash4-backup-${label}-${stamp}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return true;
    } catch {
      return false;
    }
  }

  // -- Required-fields-first gates (v0.0.29) ------------------------
  // Live enabling: every keystroke in Step 0 (Connect) re-runs
  // `refreshGates`, so a step unlocks the moment its last
  // prerequisite is met — no F5, no save-then-reload. The fetch
  // buttons save the draft first, so a fetch always runs against
  // what is on screen. The server enforces the same table (a
  // direct API call gets the same 400 the button's reason line
  // shows), so the disabled state is the enforcement, not a hint.

  function validHostname(s: string): boolean {
    const t = s.trim();
    return t.length > 0 && t.length <= 253 && /^[A-Za-z0-9._-]+$/.test(t);
  }

  function validCidr(s: string): boolean {
    const parts = s.trim().split("/");
    if (parts.length !== 2) return false;
    const prefix = Number(parts[1]);
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
    const octets = parts[0].split(".");
    return octets.length === 4 && octets.every((o) => /^\d+$/.test(o) && Number(o) <= 255);
  }

  function activeSite(c: Config): Site {
    return c.sites.find((s) => s.key === c.active_site)
      ?? c.sites[0]
      ?? { key: "", label: "", dns_server: "", dhcp_server: "", zone1: "", zone2: "", network: "", excluded_prefixes: [] };
  }

  function dnsFetched(c: Config): boolean {
    return !!c.baseline && c.baseline.dns_fetched_at !== "" && c.baseline.site === c.active_site;
  }

  function dhcpFetched(c: Config): boolean {
    return !!c.baseline && c.baseline.dhcp_fetched_at !== "" && c.baseline.site === c.active_site;
  }

  function subnetConfigured(c: Config): boolean {
    return c.scan_ranges.some((r) => validCidr(r)) || validCidr(activeSite(c).network);
  }

  function credsValid(c: Config): boolean {
    return c.creds.use_ad_service_account
      || (c.creds.username.trim() !== "" && c.creds.password !== "");
  }

  function connectFieldsValid(c: Config): boolean {
    const site = activeSite(c);
    return c.domain.trim() !== ""
      && validHostname(site.dns_server)
      && validHostname(site.dhcp_server)
      && subnetConfigured(c)
      && credsValid(c);
  }

  function missingPrereqs(c: Config, step: number): ("dns" | "dhcp" | "subnet")[] {
    const needs = STEP_PREREQS[step] ?? [];
    return needs.filter((k) => (k === "dns" ? !dnsFetched(c) : k === "dhcp" ? !dhcpFetched(c) : !subnetConfigured(c)));
  }

  // Steps with a run in flight stay disabled while they run —
  // `refreshGates` must not re-enable a button mid-run just
  // because the user typed in Step 0 meanwhile.
  const runningSteps = new Set<number>();

  function updateFetchStatus(): void {
    const c = cfg;
    if (!c) return;
    const dnsEl = $("#ddc-fetch-dns-status");
    if (dnsEl) {
      dnsEl.textContent = fetchErrors.dns
        ?? (dnsFetched(c) ? baselineDnsLine(c.baseline) : t("cleaner.not_fetched"));
    }
    const dhcpEl = $("#ddc-fetch-dhcp-status");
    if (dhcpEl) {
      dhcpEl.textContent = fetchErrors.dhcp
        ?? (dhcpFetched(c) ? baselineDhcpLine(c.baseline) : t("cleaner.not_fetched"));
    }
    // The Excel button's status line: ready only when BOTH halves
    // of the baseline exist — the export is fail-closed.
    const xlEl = $("#ddc-excel-status");
    if (xlEl) {
      xlEl.textContent = dnsFetched(c) && dhcpFetched(c)
        ? t("cleaner.excel_ready")
        : t("cleaner.excel_needs_fetch");
    }
  }

  function updateChecklist(): void {
    const c = cfg;
    const list = $("#ddc-connect-checklist");
    if (!c || !list) return;
    const site = activeSite(c);
    const items: [boolean, string, boolean?][] = [
      [c.domain.trim() !== "", t("cleaner.check_domain")],
      [validHostname(site.dns_server), t("cleaner.check_dns")],
      [validHostname(site.dhcp_server), t("cleaner.check_dhcp")],
      [subnetConfigured(c), t("cleaner.check_subnet")],
      [credsValid(c), t("cleaner.check_account")],
      [testOk.has(`dns:${site.dns_server}`), t("cleaner.check_test_dns"), true],
      [testOk.has(`dhcp:${site.dhcp_server}`), t("cleaner.check_test_dhcp"), true],
    ];
    list.innerHTML = items.map(([ok, text, optional]) =>
      `<li class="${ok ? "ddc-check-ok" : optional ? "ddc-check-optional" : "ddc-check-missing"}">${ok ? "✓" : "○"} ${esc(text)}</li>`).join("");
    const requiredDone = items.slice(0, 5).filter(([ok]) => ok).length;
    const summary = $("#ddc-connect-summary");
    if (summary) {
      summary.textContent = connectFieldsValid(c)
        ? t("cleaner.required_done")
        : t("cleaner.required_progress", { done: String(requiredDone) });
    }
  }

  function refreshGates(): void {
    const c = cfg;
    if (!c) return;
    updateFetchStatus();
    updateChecklist();
    // Fetch buttons need the required fields filled in.
    const fieldsOk = connectFieldsValid(c);
    for (const id of ["#ddc-fetch-dns", "#ddc-fetch-dhcp"]) {
      const btn = $(id) as HTMLButtonElement | null;
      if (btn) btn.disabled = !fieldsOk;
    }
    // Step buttons + their reason lines.
    for (const step of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const missing = missingPrereqs(c, step);
      const reasonEl = $(`#ddc-prereq-${step}`);
      if (reasonEl) {
        reasonEl.classList.toggle("ddc-prereq-blocked", missing.length > 0);
        if (missing.length > 0) {
          reasonEl.textContent = t("cleaner.step_needs", { needs: missing.map((k) => PREREQ_LABEL[k]).join(" + ") });
        } else if (step === 3) {
          reasonEl.textContent = dryRunDone
            ? t("cleaner.step3_dryrun_done")
            : t("cleaner.step3_ready");
        } else if (step === 0) {
          reasonEl.textContent = t("cleaner.step0_ready");
        } else {
          reasonEl.textContent = t("cleaner.ready");
        }
      }
      const btn = (step === 0 ? $("#ddc-run-all") : step === 3 ? $("#ddc-dryrun-3") : $(`#ddc-run-${step}`)) as HTMLButtonElement | null;
      if (btn && !runningSteps.has(step)) btn.disabled = missing.length > 0;
    }
    // The Connect form's own field errors (red outline + message)
    // are updated by the form's input handlers; this only refreshes
    // the gates. The save button stays enabled — saving is always
    // allowed (a save with bad values fails with a clear error).
    // v0.0.33 — the Excel attention highlight lives here too, so
    // it appears the moment its last condition is met (a fetch
    // completing is the usual one) and disappears after the
    // download, with no separate refresh to forget.
    refreshExcelHighlight();
  }

  // Sync the server-owned parts of a re-read config WITHOUT
  // replacing nested objects. The draft's sites / servers / creds
  // objects are captured by the Step 0 + Settings form closures —
  // a wholesale Object.assign(cfg, fresh) would swap them for
  // fresh objects and the forms would silently keep editing the
  // orphans (a typed value would never reach the server). Only
  // the baseline, the run history and the server-clamped scalars
  // ever change under the draft, so only those are copied. If the
  // server had to fall back the active site (it was invalid), the
  // forms show the wrong site's servers and must rebuild.
  function syncServerOwned(fresh: Config): void {
    if (!cfg) return;
    cfg.baseline = fresh.baseline;
    cfg.runs = fresh.runs;
    cfg.ping_concurrency = fresh.ping_concurrency;
    cfg.ping_timeout_secs = fresh.ping_timeout_secs;
    if (fresh.active_site !== cfg.active_site) {
      cfg.active_site = fresh.active_site;
      renderConnect();
      void renderSettings();
    }
  }

  async function saveConfig(): Promise<void> {
    if (!cfg) throw new Error(t("cleaner.settings_not_loaded"));
    const saved = (await api("/dns-dhcp-cleaner/api/config", cfg)) as { undo_token?: string; undo_label?: string };
    // v0.0.40: config saves are undoable — show the Undo toast.
    showUndoIfAny(saved, t("cleaner.settings_label"));
    // v0.0.33 — a save happened: the Excel attention highlight
    // may now show (it also needs both tests passed + a baseline).
    settingsSaved = true;
    // Re-read: the server owns the run history and the baseline —
    // a save that changes connection settings clears the baseline,
    // which must show up in the gates immediately. Sync only the
    // server-owned fields (see syncServerOwned) so the forms keep
    // editing the same draft objects.
    const fresh = await api("/dns-dhcp-cleaner/api/config") as Config;
    syncServerOwned(fresh);
    refreshGates();
  }

  // -- Fetch errors, in plain words (v0.0.31 item 4c) -----------
  // A fetch failure must say WHICH fetch, WHAT failed (which
  // record/field) and what to do — never raw serde text. The
  // server already writes it that way (mod.rs `diagnose_records`:
  // "DHCP leases fetch failed: one DHCP lease could not be read
  // — record 3 (IP 10.0.1.41) has a hostname that is not text.
  // Nothing was saved — … Retry the fetch; …"), so a message
  // that already names the fetch is shown as-is. Only two cases
  // need work here: a message that does NOT name the fetch gets
  // the kind + the what-to-do line, and any raw serde/JSON
  // fragment that ever leaks through (from an older server, or a
  // path the diagnosis does not cover) is replaced wholesale
  // with the same plain-words text — a partial scrub would risk
  // mangling a good message.
  function friendlyFetchError(kind: "dns" | "dhcp", raw: string): string {
    const label = kind === "dns" ? "DNS" : "DHCP";
    if (/invalid type|expected a string|expected an? [a-z ]+ at line|serde/i.test(raw)) {
      return t("cleaner.fetch_failed_unreadable", { label });
    }
    if (/fetch failed/i.test(raw)) return raw;
    return t("cleaner.fetch_failed_detail", { label, raw });
  }

  // The last fetch error per kind (v0.0.31 item 4c): the status
  // line next to the button must KEEP the error. Before this, the
  // `finally { refreshGates(); }` in doFetch re-rendered the
  // status line from the baseline right after the catch had set
  // it — so a failed fetch ended up showing "Not fetched yet"
  // and the actionable message only survived in the banner.
  const fetchErrors: { dns?: string; dhcp?: string } = {};

  // -- Excel backup download (v0.0.32) --------------------------
  // GET /dns-dhcp-cleaner/api/excel, saved as a real .xlsx. The
  // button stays enabled with no baseline, but the click refuses
  // with the reason instead of exporting an empty workbook (the
  // server 400s too — the refusal is enforced on both sides).
  // Returns false when the download did not happen (no baseline,
  // or the fetch failed / was blocked): callers that need the
  // file in hand (step 3) treat false as "not downloaded".
  // v0.0.33 — a successful download also clears the attention
  // highlight (refreshExcelHighlight): the file is in hand, so
  // the button stops shouting.
  async function downloadExcel(): Promise<boolean> {
    const statusEl = $("#ddc-excel-status");
    if (!cfg || !dnsFetched(cfg) || !dhcpFetched(cfg)) {
      const msg = t("cleaner.no_baseline");
      if (statusEl) statusEl.textContent = msg;
      showCleanerError(msg, "excel");
      return false;
    }
    try {
      const r = await fetch("/dns-dhcp-cleaner/api/excel", { signal: AbortSignal.timeout(120000) });
      if (!r.ok) {
        const msg = t("cleaner.excel_failed_status", { status: String(r.status), detail: await r.text() });
        if (statusEl) statusEl.textContent = msg;
        showCleanerError(msg, "excel");
        return false;
      }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
      a.download = `admindash4-dns-dhcp-cleaner-${stamp}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (statusEl) statusEl.textContent = t("cleaner.excel_downloaded");
      clearCleanerError("excel");
      // v0.0.33 — the file is in hand: stop highlighting the
      // button (it was the next thing to do; now it is done).
      excelDownloaded = true;
      refreshExcelHighlight();
      return true;
    } catch (e) {
      const msg = t("cleaner.excel_failed", { detail: e instanceof Error ? e.message : String(e) });
      if (statusEl) statusEl.textContent = msg;
      showCleanerError(msg, "excel");
      return false;
    }
  }

  // -- Excel attention highlight (v0.0.33, item 4a) -------------
  // DECISION: the "Download Excel backup (.xlsx)" button gets a
  // pulsing amber glow + a "★ Save this first" badge (panels.css
  // .ddc-excel-attention) once it is the next thing to do — BOTH
  // test connections have passed AND the settings have been saved
  // AND the baseline is fetched — and the highlight stops the
  // moment the file has been downloaded. The badge carries the
  // message in WORDS, so under prefers-reduced-motion (where the
  // pulse is a static glow instead) the emphasis is identical.
  // "Settings saved" is a real flag, not a guess: saveConfig()
  // sets it (a fetch saves first, so a fetched baseline implies
  // a save — but a test-only page load with no save yet does not
  // highlight, which is exactly the rule Lock asked for).
  let settingsSaved = false;
  let excelDownloaded = false;
  const EXCEL_BTN_LABEL = t("cleaner.excel_btn_label");
  function refreshExcelHighlight(): void {
    const btn = $("#ddc-excel-download") as HTMLButtonElement | null;
    const badge = $("#ddc-excel-attention");
    if (!btn || !badge || !cfg) return;
    const site = activeSite(cfg);
    const testsOk = testOk.has(`dns:${site.dns_server}`) && testOk.has(`dhcp:${site.dhcp_server}`);
    const show = testsOk && settingsSaved && dnsFetched(cfg) && dhcpFetched(cfg) && !excelDownloaded;
    btn.classList.toggle("ddc-excel-attention", show);
    badge.hidden = !show;
    btn.textContent = show ? t("cleaner.save_this_first", { label: EXCEL_BTN_LABEL }) : EXCEL_BTN_LABEL;
    // v0.0.34 — the floating nav's Phase 1 button mirrors the
    // body button's highlight (same class, same amber pulse /
    // static glow under reduced motion), so the "do this first"
    // cue is visible from anywhere on the page.
    const navBtn = $("#ddc-nav-excel-download") as HTMLButtonElement | null;
    if (navBtn) navBtn.classList.toggle("ddc-excel-attention", show);
  }

  // -- Phase 2 state (v0.0.34) -------------------------------------
  // The Phase 2 button's file reflects exactly the steps that
  // have run in the CURRENT run (the latest run per step with
  // findings, or the latest step-3 dry-run plan — the same rule
  // as `pure::collect_suggestions`). `phase2Key` is the covered
  // steps + the run id behind each one, so a RE-RUN of a step
  // changes the key even when the covered step list is the same
  // (the file's contents changed, so the button pulses again).
  // `phase2DownloadedKey` is the key the downloaded file was
  // built from (null = not downloaded this page load). The
  // button pulses while there is something new to download.
  let phase2Key = "";
  let phase2DownloadedKey: string | null = null;
  const SUGGESTIONS_BTN_LABEL = t("cleaner.suggestions_btn_label");
  function refreshPhase2Highlight(coveredSteps: number[]): void {
    const btn = $("#ddc-suggestions-download") as HTMLButtonElement | null;
    const navBtn = $("#ddc-nav-suggestions-download") as HTMLButtonElement | null;
    if (!btn) return;
    const show = coveredSteps.length > 0 && phase2Key !== phase2DownloadedKey;
    btn.classList.toggle("ddc-excel-attention", show);
    btn.textContent = show ? t("cleaner.new_results", { label: SUGGESTIONS_BTN_LABEL }) : SUGGESTIONS_BTN_LABEL;
    if (navBtn) navBtn.classList.toggle("ddc-excel-attention", show);
  }

  // -- Suggestions workbook download (v0.0.33, item 4b; phases
  // v0.0.34) ------------------------------------------------------
  // GET /dns-dhcp-cleaner/api/suggestions, saved as a real .xlsx:
  // a Summary sheet (every recommendation) + one sheet per step
  // with findings. The button is DISABLED until a run has
  // finished with findings (v0.0.33 hid it; v0.0.34 shows it
  // disabled with the reason next to it, so its absence is never
  // a mystery) — the availability rule is the status line next
  // to it, and refreshSuggestionsButton() re-checks the run
  // history after every run and at boot, so a reload shows the
  // button exactly when a run has already produced findings.
  // A successful download records the run key the file was built
  // from, so the highlight stops until a step is re-run.
  async function downloadSuggestions(): Promise<boolean> {
    const statusEl = $("#ddc-suggestions-status");
    try {
      const r = await fetch("/dns-dhcp-cleaner/api/suggestions", { signal: AbortSignal.timeout(120000) });
      if (!r.ok) {
        const msg = t("cleaner.suggestions_failed_status", { status: String(r.status), detail: await r.text() });
        if (statusEl) statusEl.textContent = msg;
        showCleanerError(msg, "suggestions");
        return false;
      }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
      a.download = `admindash4-cleaner-suggestions-${stamp}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (statusEl) statusEl.textContent = t("cleaner.suggestions_downloaded");
      clearCleanerError("suggestions");
      // The file in hand matches the runs that produced it: stop
      // highlighting until a step is re-run (which changes the key).
      phase2DownloadedKey = phase2Key;
      refreshPhase2Highlight(coveredStepsFromKey(phase2Key));
      return true;
    } catch (e) {
      const msg = t("cleaner.suggestions_failed", { detail: e instanceof Error ? e.message : String(e) });
      if (statusEl) statusEl.textContent = msg;
      showCleanerError(msg, "suggestions");
      return false;
    }
  }

  // The covered steps encoded in a phase-2 key ("1,2,4|run…"),
  // for the post-download highlight refresh (the key is the
  // source of truth; this just reads the step list back out).
  function coveredStepsFromKey(key: string): number[] {
    const head = key.split("|")[0];
    return head ? head.split(",").map((s) => Number(s)).filter((n) => Number.isInteger(n) && n > 0) : [];
  }

  async function refreshSuggestionsButton(): Promise<void> {
    const btn = $("#ddc-suggestions-download") as HTMLButtonElement | null;
    const navBtn = $("#ddc-nav-suggestions-download") as HTMLButtonElement | null;
    const statusEl = $("#ddc-suggestions-status");
    if (!btn) return;
    try {
      const runs = await api("/dns-dhcp-cleaner/api/runs") as { id: string; step: number; status: string; finding_total: number; planned: unknown[] }[];
      // Latest run per step with findings (runs arrive
      // newest-first) — the same rule as
      // `pure::collect_suggestions`, so the covered-steps label
      // and the downloaded file can never disagree.
      const latest = new Map<number, { id: string }>();
      for (const r of runs) {
        if (latest.has(r.step)) continue;
        const ready = (r.status === "done" && (r.finding_total ?? 0) > 0)
          || (r.status === "dry-run" && (r.planned?.length ?? 0) > 0);
        if (ready) latest.set(r.step, { id: r.id });
      }
      const covered = [...latest.keys()].sort((a, b) => a - b);
      phase2Key = covered.length === 0 ? "" : `${covered.join(",")}|${covered.map((s) => latest.get(s)!.id).join(",")}`;
      const coversText = covered.length === 0 ? "" : t("cleaner.covers_steps", { steps: covered.join(", ") });
      const ready = covered.length > 0;
      btn.disabled = !ready;
      if (navBtn) {
        navBtn.disabled = !ready;
        navBtn.title = ready ? t("cleaner.nav_suggestions_title", { covers: coversText }) : t("cleaner.disabled_until_run");
      }
      btn.dataset.covers = covered.join(",");
      if (statusEl) {
        statusEl.textContent = ready
          ? t("cleaner.suggestions_ready", { covers: coversText })
          : t("cleaner.disabled_until_run_long");
      }
      refreshPhase2Highlight(covered);
    } catch {
      // The runs endpoint failing must not break the page — the
      // button stays disabled and the next run re-checks.
    }
  }

  function wireFetchButtons(): void {
    const doFetch = async (kind: "dns" | "dhcp", btn: HTMLButtonElement): Promise<void> => {
      const statusEl = kind === "dns" ? $("#ddc-fetch-dns-status") : $("#ddc-fetch-dhcp-status");
      btn.disabled = true;
      // A new attempt clears the previous error for this kind
      // (it is re-set in the catch if this attempt fails too).
      delete fetchErrors[kind];
      try {
        // Save the draft first, so the fetch runs against what is
        // on screen (the required fields the user just typed).
        await saveConfig();
        if (statusEl) statusEl.textContent = kind === "dns" ? t("cleaner.fetching_dns") : t("cleaner.fetching_dhcp");
        await api("/dns-dhcp-cleaner/api/fetch", { kind });
        // The baseline is server-recorded; re-read so the counts +
        // timestamps survive a reload and the steps unlock. Sync
        // only the server-owned fields (see syncServerOwned), then
        // re-run the gates — the fetch status line is rendered by
        // refreshGates (updateFetchStatus) from the baseline, so
        // the counts on screen and the enabled steps can never
        // disagree: a waiter that sees "Fetched ✓ — N records"
        // has also seen the steps unlock.
        const fresh = await api("/dns-dhcp-cleaner/api/config") as Config;
        if (cfg) syncServerOwned(fresh);
        refreshGates();
        clearCleanerError("fetch");
      } catch (e) {
        const msg = friendlyFetchError(kind, e instanceof Error ? e.message : String(e));
        fetchErrors[kind] = msg;
        if (statusEl) statusEl.textContent = msg;
        showCleanerError(msg, "fetch");
      } finally {
        refreshGates();
      }
    };
    const dnsBtn = $("#ddc-fetch-dns") as HTMLButtonElement | null;
    if (dnsBtn) dnsBtn.addEventListener("click", () => void doFetch("dns", dnsBtn));
    const dhcpBtn = $("#ddc-fetch-dhcp") as HTMLButtonElement | null;
    if (dhcpBtn) dhcpBtn.addEventListener("click", () => void doFetch("dhcp", dhcpBtn));
    const xlBtn = $("#ddc-excel-download") as HTMLButtonElement | null;
    if (xlBtn) xlBtn.addEventListener("click", () => void downloadExcel());
    const sugBtn = $("#ddc-suggestions-download") as HTMLButtonElement | null;
    if (sugBtn) sugBtn.addEventListener("click", () => void downloadSuggestions());
    // v0.0.34 — the floating nav's Phase 1 / Phase 2 buttons
    // download the same files as the body buttons (same
    // functions, so the step-3 Excel gate and the Phase 2
    // downloaded-key see a nav download exactly like a body one).
    const navXlBtn = $("#ddc-nav-excel-download") as HTMLButtonElement | null;
    if (navXlBtn) navXlBtn.addEventListener("click", () => void downloadExcel());
    const navSugBtn = $("#ddc-nav-suggestions-download") as HTMLButtonElement | null;
    if (navSugBtn) navSugBtn.addEventListener("click", () => void downloadSuggestions());
  }

  function filterInput(placeholder: string): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "search";
    input.placeholder = placeholder;
    input.className = "ddc-filter";
    input.setAttribute("aria-label", placeholder);
    return input;
  }

  function renderFindings(container: HTMLElement, findings: Finding[], total: number): void {
    container.innerHTML = "";
    const head = document.createElement("p");
    head.className = "muted";
    head.textContent = total === 0
      ? t("cleaner.no_findings")
      : t(total === 1 ? "cleaner.findings_one" : "cleaner.findings_many", { total: String(total), showing: findings.length < total ? t("cleaner.showing_count", { count: String(findings.length) }) : "" });
    container.appendChild(head);
    if (findings.length === 0) return;
    const filter = filterInput(t("cleaner.filter_findings"));
    container.appendChild(filter);
    const table = document.createElement("table");
    table.className = "history";
    table.innerHTML = `<thead><tr><th>${t("cleaner.th_hostname")}</th><th>${t("cleaner.th_ip")}</th><th>${t("cleaner.th_mac")}</th><th>${t("cleaner.th_zone")}</th><th>${t("cleaner.th_scope")}</th><th>${t("cleaner.th_detail")}</th><th>${t("cleaner.th_reviewed")}</th></tr></thead>`;
    const tbody = document.createElement("tbody");
    table.appendChild(tbody);
    for (const f of findings) {
      const tr = document.createElement("tr");
      tr.dataset.search = [f.hostname, f.ip, f.mac, f.zone, f.scope, f.detail].join(" ").toLowerCase();
      const reviewedCell = document.createElement("td");
      if (f.run_id) {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = !!f.reviewed;
        cb.setAttribute("aria-label", t("cleaner.mark_reviewed", { name: f.hostname || f.ip }));
        cb.addEventListener("change", () => {
          void api(`/dns-dhcp-cleaner/api/runs/${encodeURIComponent(f.run_id)}/reviewed`, {
            index: f.run_index, reviewed: cb.checked,
          }).then((d) => showUndoIfAny(d, t("cleaner.review_mark"))).catch(() => { cb.checked = !cb.checked; });
        });
        reviewedCell.appendChild(cb);
      }
      tr.innerHTML = `<td>${esc(f.hostname)}</td><td><code>${esc(f.ip)}</code></td><td><code>${esc(f.mac)}</code></td><td>${esc(f.zone)}</td><td><code>${esc(f.scope)}</code></td><td>${esc(f.detail)}</td>`;
      tr.appendChild(reviewedCell);
      tbody.appendChild(tr);
    }
    container.appendChild(table);
    filter.addEventListener("input", () => {
      const q = filter.value.trim().toLowerCase();
      for (const tr of Array.from(tbody.querySelectorAll("tr"))) {
        (tr as HTMLElement).style.display = !q || (tr as HTMLElement).dataset.search?.includes(q) ? "" : "none";
      }
    });
  }

  function renderPlanned(container: HTMLElement, planned: Planned[], dryRunId: string): void {
    container.innerHTML = "";
    const head = document.createElement("p");
    head.innerHTML = planned.length === 0
      ? t("cleaner.dryrun_none")
      : t(planned.length === 1 ? "cleaner.dryrun_some_one" : "cleaner.dryrun_some_many", { count: String(planned.length) });
    container.appendChild(head);
    if (planned.length === 0) return;
    const table = document.createElement("table");
    table.className = "history";
    table.innerHTML = `<thead><tr><th>${t("cleaner.th_hostname")}</th><th>${t("cleaner.th_ip")}</th><th>${t("cleaner.th_mac")}</th><th>${t("cleaner.th_scope")}</th><th>${t("cleaner.th_description")}</th><th>${t("cleaner.th_failover")}</th><th>${t("cleaner.th_result")}</th></tr></thead>`;
    const tbody = document.createElement("tbody");
    for (const p of planned) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${esc(p.hostname)}</td><td><code>${esc(p.ip)}</code></td><td><code>${esc(p.mac)}</code></td><td><code>${esc(p.scope)}</code></td><td>${esc(p.description)}</td><td>${esc(p.failover_target)}</td><td class="ddc-result">${esc(p.result || "—")}</td>`;
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);
    const scopes = [...new Set(planned.map((p) => p.scope))].sort().join(", ");
    const targets = [...new Set(planned.map((p) => p.failover_target))].sort().join(", ");
    const note = document.createElement("p");
    note.className = "muted";
    note.textContent = t("cleaner.confirm_note", { count: String(planned.length), targets: targets || "—", scopes: scopes || t("cleaner.no_scopes") });
    container.appendChild(note);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn warn";
    btn.textContent = t("cleaner.review_confirm");
    btn.addEventListener("click", () => void confirmExecute(container, planned, dryRunId, scopes));
    const wrap = document.createElement("div");
    wrap.className = "actions";
    wrap.appendChild(btn);
    container.appendChild(wrap);
  }

  function confirmExecute(container: HTMLElement, planned: Planned[], dryRunId: string, scopes: string): Promise<void> {
    return new Promise((resolve) => {
      const dlg = document.createElement("dialog");
      dlg.className = "modal";
      dlg.id = "ddc-confirm-dialog";
      dlg.innerHTML = `
        <div class="modal-head"><h3>${t("cleaner.confirm_title", { count: String(planned.length) })}</h3></div>
        <div class="stack">
          <p>${t("cleaner.confirm_body1", { count: String(planned.length), cmd: "<code>Invoke-DhcpServerv4FailoverReplication</code>" })}</p>
          <p>${t("cleaner.confirm_body2")}</p>
          <p>${t("cleaner.confirm_body3")}</p>
          <div class="actions"><button type="button" class="btn" id="ddc-confirm-excel">${t("cleaner.download_excel_btn")}</button></div>
          <p class="muted" id="ddc-confirm-excel-status" role="status"></p>
          <label>${t("cleaner.type_scopes")} <code>${esc(scopes || t("cleaner.none"))}</code>
            <input id="ddc-confirm-scope" type="text" autocomplete="off" placeholder="${esc(scopes)}" />
          </label>
          <label><input id="ddc-confirm-backup" type="checkbox" /> ${t("cleaner.backup_checkbox")}</label>
          <p class="muted" id="ddc-confirm-backup-status" role="status"></p>
          <p class="muted" id="ddc-confirm-error" role="alert"></p>
          <div class="actions"><span class="actions-right">
            <button type="button" class="btn" id="ddc-confirm-cancel">${t("ui.cancel")}</button>
            <button type="button" class="btn warn" id="ddc-confirm-ok">${t("cleaner.create_reservations", { count: String(planned.length) })}</button>
          </span></div>
        </div>`;
      document.body.appendChild(dlg);
      // The Excel gate for this dialog: false until the download
      // has actually happened (a blocked download leaves it
      // false, and the confirm below refuses with the reason).
      let excelDownloaded = false;
      ($("#ddc-confirm-excel", dlg) as HTMLButtonElement).addEventListener("click", async () => {
        const xlEl = $("#ddc-confirm-excel-status", dlg) as HTMLElement;
        xlEl.textContent = t("cleaner.downloading_excel");
        excelDownloaded = await downloadExcel();
        xlEl.textContent = excelDownloaded
          ? t("cleaner.excel_downloaded_confirm")
          : t("cleaner.excel_not_downloaded");
      });
      const close = () => { dlg.close(); dlg.remove(); resolve(); };
      ($("#ddc-confirm-cancel", dlg) as HTMLButtonElement).addEventListener("click", close);
      dlg.addEventListener("close", () => { dlg.remove(); resolve(); });
      ($("#ddc-confirm-ok", dlg) as HTMLButtonElement).addEventListener("click", async () => {
        const typed = (($("#ddc-confirm-scope", dlg) as HTMLInputElement).value || "").trim();
        const backup = ($("#ddc-confirm-backup", dlg) as HTMLInputElement).checked;
        const errEl = $("#ddc-confirm-error", dlg) as HTMLElement;
        const backupEl = $("#ddc-confirm-backup-status", dlg) as HTMLElement;
        if (!excelDownloaded) { errEl.textContent = t("cleaner.err_excel_first"); return; }
        if (typed !== scopes) { errEl.textContent = t("cleaner.err_type_scopes", { scopes }); return; }
        if (!backup) { errEl.textContent = t("cleaner.err_backup_check"); return; }
        errEl.textContent = "";
        try {
          // v0.0.30 — backup BEFORE the change runs (forced
          // download). A failed download refuses the execute:
          // no backup, no change. The server ALSO snapshots
          // (fresh export + system backup) inside the execute
          // itself, so there are two independent before-records.
          backupEl.textContent = t("cleaner.downloading_before");
          const beforeOk = await downloadBackup("before");
          if (!beforeOk) {
            const msg = t("cleaner.before_backup_failed");
            errEl.textContent = msg;
            showCleanerError(t("cleaner.step3_refused", { msg }), "backup");
            backupEl.textContent = "";
            return;
          }
          backupEl.textContent = t("cleaner.backup_saved_before");
          const data = await api("/dns-dhcp-cleaner/api/step3/execute", {
            dry_run_id: dryRunId, typed_scope: typed, backup_confirmed: backup,
          }) as { status: string; planned: Planned[]; stopped_at?: number; snapshot?: Snapshot };
          // v0.0.30 — backup AFTER the change completes (forced
          // download, even on a stopped/failed run — some
          // reservations may already exist). A failed after-
          // download only warns: the change already happened.
          backupEl.textContent = t("cleaner.downloading_after");
          const afterOk = await downloadBackup("after");
          // Re-render the planned table with per-item results.
          renderPlanned(container, data.planned, dryRunId);
          const note = document.createElement("p");
          note.className = data.status === "done" ? "banner" : "banner error";
          note.textContent = data.status === "done"
            ? t("cleaner.execute_done", { count: String(data.planned.length) })
            : data.status === "stopped"
              ? t("cleaner.execute_stopped", { at: String((data.stopped_at ?? 0) + 1), total: String(data.planned.length) })
              : t("cleaner.execute_failed");
          container.appendChild(note);
          const backupNote = document.createElement("p");
          backupNote.className = afterOk ? "banner" : "banner error";
          backupNote.textContent = afterOk
            ? t("cleaner.backups_saved")
            : t("cleaner.after_backup_failed_note");
          container.appendChild(backupNote);
          if (data.snapshot) {
            const snap = document.createElement("p");
            snap.className = "muted";
            snap.id = "ddc-snapshot-line";
            snap.textContent = snapshotLine(data.snapshot);
            container.appendChild(snap);
          }
          if (!afterOk) showCleanerError(t("cleaner.after_backup_failed_error"), "backup");
          else clearCleanerError("backup");
          setStatus(3, data.status === "done" ? t("cleaner.done_created", { count: String(data.planned.length) }) : data.status);
          close();
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          errEl.textContent = msg;
          showCleanerError(t("cleaner.step3_execute_failed", { msg }), "run");
        }
      });
      dlg.showModal();
      ($("#ddc-confirm-scope", dlg) as HTMLInputElement).focus();
    });
  }

  // v0.0.33 — `onProgress` is called on every poll while the job
  // runs (the run-all handler uses it for the progress bar +
  // "Batch step N of 9" line). The status line shows the job's
  // progress_detail when it has one ("ping batch 3 of 8 ·
  // 150/400 records") instead of the bare progress/total, so a
  // 400-record ping says which batch it is on.
  async function pollJob(jobId: string, step: number, container: HTMLElement, cancelBtn: HTMLElement | null, timeoutMs = 600000, onProgress?: (job: { status: string; progress: number; total: number; elapsed_secs: number; findings: Finding[]; error: string; step: number; progress_detail: string; run_ids: string[] }) => void): Promise<void> {
    const started = Date.now();
    for (;;) {
      await new Promise((r) => setTimeout(r, 1000));
      if (Date.now() - started > timeoutMs) {
        setStatus(step, t("cleaner.poll_timeout_status"));
        throw new Error(t("cleaner.poll_timeout"));
      }
      let job: {
        status: string; progress: number; total: number; elapsed_secs: number;
        findings: Finding[]; error: string; step: number; progress_detail: string; run_ids: string[];
      };
      try {
        job = await api(`/dns-dhcp-cleaner/api/jobs/${encodeURIComponent(jobId)}`) as typeof job;
      } catch (e) {
        setStatus(step, t("cleaner.polling_failed", { msg: e instanceof Error ? e.message : String(e) }));
        return;
      }
      const elapsed = job.elapsed_secs || Math.floor((Date.now() - started) / 1000);
      if (job.status === "running") {
        setStatus(step, job.progress_detail
          ? t("cleaner.running_detail", { detail: job.progress_detail, elapsed: String(elapsed) })
          : t("cleaner.running_progress", { progress: String(job.progress), total: String(job.total || "?"), elapsed: String(elapsed) }));
        if (onProgress) onProgress(job);
        continue;
      }
      if (cancelBtn) cancelBtn.hidden = true;
      if (job.status === "done") {
        setStatus(step, t("cleaner.done_findings", { count: String(job.findings.length), elapsed: String(elapsed) }));
        renderFindings(container, job.findings, job.findings.length);
        // v0.0.33 — a finished run may have produced findings:
        // the suggestions button appears now, if it was hidden.
        void refreshSuggestionsButton();
      } else if (job.status === "cancelled") {
        setStatus(step, t("cleaner.cancelled_after", { elapsed: String(elapsed) }));
      } else {
        setStatus(step, t("cleaner.failed_prefix", { error: job.error || t("cleaner.unknown_error") }));
        container.innerHTML = `<p class="banner error">${esc(job.error || t("cleaner.step_failed_default"))}</p>`;
      }
      return;
    }
  }

  function wireRunButtons(): void {
    for (const btn of Array.from(document.querySelectorAll("[data-run-step]")) as HTMLButtonElement[]) {
      btn.addEventListener("click", async () => {
        const step = Number(btn.dataset.runStep);
        const container = $(`#ddc-results-${step}`);
        const cancelBtn = $(`#ddc-cancel-${step}`);
        if (!container) return;
        btn.disabled = true;
        runningSteps.add(step);
        setSpinner(step, true);
        if (cancelBtn) {
          cancelBtn.hidden = false;
          cancelBtn.onclick = async () => {
            const jobId = (btn.dataset.jobId || "");
            if (jobId) await api(`/dns-dhcp-cleaner/api/jobs/${encodeURIComponent(jobId)}/cancel`, {}).catch(() => undefined);
          };
        }
        setStatus(step, t("cleaner.starting"));
        container.innerHTML = `<p class="muted">${t("cleaner.running_step", { step: String(step) })}</p>`;
        try {
          const data = await api("/dns-dhcp-cleaner/api/run", { step }) as
            | { job_id: string }
            | { run_id: string; findings: Finding[]; finding_total: number };
          if ("job_id" in data) {
            btn.dataset.jobId = data.job_id;
            setStatus(step, t("cleaner.running_zero"));
            await pollJob(data.job_id, step, container, cancelBtn);
          } else {
            setStatus(step, t("cleaner.done_finding_total", { count: String(data.finding_total) }));
            renderFindings(container, data.findings, data.finding_total);
            // v0.0.33 — a finished run may have produced findings:
            // the suggestions button appears now, if it was hidden.
            void refreshSuggestionsButton();
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          setStatus(step, t("cleaner.failed_msg", { msg }));
          container.innerHTML = `<p class="banner error">${esc(msg)}</p>`;
          showCleanerError(t("cleaner.step_failed", { step: String(step), msg }), "run");
        } finally {
          setSpinner(step, false);
          runningSteps.delete(step);
          if (cancelBtn) cancelBtn.hidden = true;
          // Re-evaluate the gates instead of blindly re-enabling:
          // the button stays disabled if its prerequisites went
          // away (e.g. the connection settings changed mid-run).
          refreshGates();
        }
      });
    }
    const runAll = $("#ddc-run-all") as HTMLButtonElement | null;
    if (runAll) {
      runAll.addEventListener("click", async () => {
        const statusBox = $("#ddc-job-status") as HTMLElement | null;
        const progressWrap = $("#ddc-runall-progress");
        const progressBar = $("#ddc-runall-bar") as HTMLElement | null;
        const progressText = $("#ddc-runall-text");
        const batch = [1, 2, 4, 5, 6, 7, 8, 9, 10];
        runAll.disabled = true;
        runningSteps.add(0);
        // Every step the batch is about to run spins from the
        // start, so the admin sees the whole batch in flight —
        // not just the one step the job happens to be on.
        for (const s of batch) {
          runningSteps.add(s);
          setSpinner(s, true);
          setStatus(s, t("cleaner.running_runall"));
        }
        // v0.0.33 — the progress bar + "Batch step N of 9" line:
        // the spinner alone was the whole progress signal, and
        // Lock could not tell it was moving. The bar is driven by
        // the job poll (run_ids = finished batch steps, so the
        // steps that are DONE flip to "done (run-all)" as the
        // batch goes, instead of all at the end) and the text
        // carries the ping batch detail while steps 1–2 run.
        if (progressWrap) progressWrap.hidden = false;
        if (progressBar) progressBar.style.width = "0%";
        if (progressText) progressText.textContent = t("cleaner.batch_first");
        if (statusBox) statusBox.innerHTML = `<p class="muted">${t("cleaner.runall_intro")}</p>`;
        try {
          const data = await api("/dns-dhcp-cleaner/api/run", { step: 0 }) as { job_id: string };
          const container = document.createElement("div");
          if (statusBox) { statusBox.innerHTML = ""; statusBox.appendChild(container); }
          // Poll with a synthetic step number for the status line.
          await pollJob(data.job_id, 0, container, null, 600000, (job) => {
            const doneSteps = (job.run_ids?.length ?? 0);
            for (let i = 0; i < doneSteps && i < batch.length; i++) {
              setStatus(batch[i], t("cleaner.done_runall"));
              setSpinner(batch[i], false);
            }
            // Bar: each batch step is 1/9; inside a step the
            // job's progress/total is the fraction (steps 1–2
            // report it, steps 4–10 finish inside one poll).
            const within = job.total > 0 ? Math.min(1, job.progress / job.total) : 0;
            const pct = Math.min(100, Math.round(((doneSteps + within) / batch.length) * 100));
            if (progressBar) progressBar.style.width = `${pct}%`;
            if (progressText) {
              const current = Math.min(doneSteps + 1, batch.length);
              progressText.textContent = job.progress_detail
                ? t("cleaner.batch_step_detail", { current: String(current), detail: job.progress_detail, pct: String(pct) })
                : t("cleaner.batch_step_progress", { current: String(current), progress: String(job.progress), total: String(job.total || "?"), pct: String(pct) });
            }
          });
          for (const s of batch) setStatus(s, t("cleaner.done_runall"));
          if (progressBar) progressBar.style.width = "100%";
          if (progressText) progressText.textContent = t("cleaner.runall_done");
          clearCleanerError("run");
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (statusBox) statusBox.innerHTML = `<p class="banner error">${esc(msg)}</p>`;
          for (const s of batch) setStatus(s, t("cleaner.failed_runall"));
          if (progressText) progressText.textContent = t("cleaner.runall_failed_text", { msg });
          showCleanerError(t("cleaner.runall_failed", { msg }), "run");
        } finally {
          for (const s of batch) {
            setSpinner(s, false);
            runningSteps.delete(s);
          }
          runningSteps.delete(0);
          // The bar stays visible with its final text (done /
          // failed) until the next run-all — hiding it here would
          // erase the result; the next click re-shows it at 0%.
          refreshGates();
        }
      });
    }
    const dryBtn = $("#ddc-dryrun-3") as HTMLButtonElement | null;
    if (dryBtn) {
      dryBtn.addEventListener("click", async () => {
        const container = $("#ddc-results-3");
        if (!container) return;
        dryBtn.disabled = true;
        runningSteps.add(3);
        setSpinner(3, true);
        setStatus(3, t("cleaner.dryrun_running"));
        container.innerHTML = `<p class="muted">${t("cleaner.dryrun_intro")}</p>`;
        try {
          const data = await api("/dns-dhcp-cleaner/api/step3/dry-run", {}) as
            { dry_run_id: string; planned: Planned[] };
          setStatus(3, t("cleaner.dryrun_done_status", { count: String(data.planned.length) }));
          dryRunDone = true;
          renderPlanned(container, data.planned, data.dry_run_id);
          // v0.0.33 — a dry-run plans stubs: the suggestions
          // button appears now (its step-3 sheet is the plan).
          void refreshSuggestionsButton();
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          setStatus(3, t("cleaner.dryrun_failed", { msg }));
          container.innerHTML = `<p class="banner error">${esc(msg)}</p>`;
          showCleanerError(t("cleaner.step3_dryrun_failed", { msg }), "run");
        } finally {
          setSpinner(3, false);
          runningSteps.delete(3);
          refreshGates();
        }
      });
    }
  }

  // -- Step 0 · Connect (v0.0.29) -------------------------------------
  //
  // The required fields, first on the page. Every input updates
  // the shared draft (`cfg`) on each keystroke and re-runs
  // `refreshGates`, so the checklist, the Fetch buttons and the
  // step buttons all update LIVE — no save, no reload. A field
  // that is empty or malformed gets the Manage red outline
  // (.field-error) + a message underneath, and the label carries
  // a red "* required". Saving happens from the button here, or
  // automatically when a Fetch button is clicked (the fetch saves
  // the draft first, so it runs against what is on screen).

  function requiredLabel(text: string): HTMLLabelElement {
    const lab = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = text + " ";
    lab.appendChild(span);
    const req = document.createElement("span");
    req.className = "ddc-required-mark";
    req.textContent = t("cleaner.required_mark");
    lab.appendChild(req);
    return lab;
  }

  function renderConnect(): void {
    const host = $("#ddc-connect-form");
    const c = cfg;
    if (!host || !c) return;
    const site = activeSite(c);
    host.innerHTML = "";
    const form = document.createElement("div");
    form.className = "stack";

    const fieldErr = (id: string): HTMLElement => {
      const p = document.createElement("p");
      p.className = "manage-form-error";
      p.id = id;
      p.hidden = true;
      return p;
    };
    const mark = (input: HTMLInputElement, errEl: HTMLElement, ok: boolean, msg: string): void => {
      input.classList.toggle("field-error", !ok);
      errEl.hidden = ok;
      errEl.textContent = ok ? "" : msg;
    };

    const domain = textInput(c.domain, "example.local");
    domain.id = "ddc-c-domain";
    const domainErr = fieldErr("ddc-c-domain-err");
    const domainLab = requiredLabel(t("cleaner.domain"));
    domainLab.appendChild(domain);
    form.appendChild(domainLab);
    form.appendChild(domainErr);

    const dns = textInput(site.dns_server, "dc01.example.local");
    dns.id = "ddc-c-dns";
    const dnsErr = fieldErr("ddc-c-dns-err");
    const dnsLab = requiredLabel(t("cleaner.dns_server_dc"));
    dnsLab.appendChild(dns);
    form.appendChild(dnsLab);
    form.appendChild(dnsErr);

    const dhcp = textInput(site.dhcp_server, "dhcp01.example.local");
    dhcp.id = "ddc-c-dhcp";
    const dhcpErr = fieldErr("ddc-c-dhcp-err");
    const dhcpLab = requiredLabel(t("cleaner.dhcp_server"));
    dhcpLab.appendChild(dhcp);
    form.appendChild(dhcpLab);
    form.appendChild(dhcpErr);

    const subnet = textInput(c.scan_ranges[0] ?? "", site.network || "10.0.1.0/24");
    subnet.id = "ddc-c-subnet";
    const subnetErr = fieldErr("ddc-c-subnet-err");
    const subnetLab = requiredLabel(t("cleaner.subnet_label"));
    subnetLab.appendChild(subnet);
    form.appendChild(subnetLab);
    form.appendChild(subnetErr);
    const subnetHint = document.createElement("p");
    subnetHint.className = "muted";
    subnetHint.textContent = t("cleaner.subnet_hint");
    form.appendChild(subnetHint);

    // Admin test account: the AD service account, or a typed
    // override. The override username + password are required
    // when the AD box is off — that is the "add a domain admin
    // (test credentials)" step of the flow.
    const credHead = document.createElement("h3");
    credHead.textContent = t("cleaner.admin_account");
    form.appendChild(credHead);
    const credHint = document.createElement("p");
    credHint.className = "muted";
    credHint.textContent = t("cleaner.cred_hint");
    form.appendChild(credHint);
    const useAd = document.createElement("input");
    useAd.type = "checkbox";
    useAd.id = "ddc-c-use-ad";
    useAd.checked = !!c.creds.use_ad_service_account;
    form.appendChild(labeled(t("cleaner.use_ad_account"), useAd));
    const user = textInput(c.creds.username, "testadmin@example.local");
    user.id = "ddc-c-user";
    const userErr = fieldErr("ddc-c-user-err");
    const userLab = requiredLabel(t("cleaner.override_username_label"));
    userLab.appendChild(user);
    form.appendChild(userLab);
    form.appendChild(userErr);
    const pass = document.createElement("input");
    pass.type = "password";
    pass.id = "ddc-c-pass";
    pass.value = c.creds.password;
    pass.autocomplete = "new-password";
    pass.placeholder = t("cleaner.override_password_ph");
    const passErr = fieldErr("ddc-c-pass-err");
    const passLab = requiredLabel(t("cleaner.override_password_label"));
    passLab.appendChild(pass);
    form.appendChild(passLab);
    form.appendChild(passErr);

    const validateConnect = (): void => {
      const s = activeSite(c);
      mark(domain, domainErr, c.domain.trim() !== "", t("cleaner.err_domain"));
      mark(dns, dnsErr, validHostname(s.dns_server), t("cleaner.err_dns_host"));
      mark(dhcp, dhcpErr, validHostname(s.dhcp_server), t("cleaner.err_dhcp_host"));
      mark(subnet, subnetErr, subnetConfigured(c), t("cleaner.err_subnet"));
      const override = !c.creds.use_ad_service_account;
      user.disabled = !override;
      pass.disabled = !override;
      mark(user, userErr, !override || c.creds.username.trim() !== "", t("cleaner.err_username"));
      mark(pass, passErr, !override || c.creds.password !== "", t("cleaner.err_password"));
    };

    const onInput = (): void => { validateConnect(); refreshGates(); };
    domain.addEventListener("input", () => { c.domain = domain.value; onInput(); });
    dns.addEventListener("input", () => { site.dns_server = dns.value; onInput(); });
    dhcp.addEventListener("input", () => { site.dhcp_server = dhcp.value; onInput(); });
    subnet.addEventListener("input", () => {
      const v = subnet.value.trim();
      c.scan_ranges = v ? [v, ...c.scan_ranges.slice(1)] : c.scan_ranges.slice(1);
      onInput();
    });
    useAd.addEventListener("change", () => { c.creds.use_ad_service_account = useAd.checked; onInput(); });
    user.addEventListener("input", () => { c.creds.username = user.value; onInput(); });
    pass.addEventListener("input", () => { c.creds.password = pass.value; onInput(); });

    // Test connection (recommended, not a hard gate).
    const testRow = document.createElement("div");
    testRow.className = "actions";
    const onTest = async (kind: "dns" | "dhcp", server: string, btn: HTMLButtonElement): Promise<void> => {
      btn.disabled = true;
      btn.textContent = t("cleaner.testing");
      try {
        // v0.0.30 — the test-connection fix: the Test button sends
        // the credentials CURRENTLY ON THE PAGE (the draft form
        // values), so a test works without a prior save. The
        // backend tests WITH them and never persists them (a test
        // must not save). Without this the backend only saw the
        // SAVED config, and a typed-but-unsaved username +
        // password failed with "not configured".
        const r = await api("/dns-dhcp-cleaner/api/test-server", {
          kind, server,
          use_ad_service_account: c.creds.use_ad_service_account,
          username: c.creds.username, password: c.creds.password,
        }) as { ok: boolean; detail: string };
        btn.textContent = r.ok ? t("cleaner.test_ok", { detail: r.detail }) : t("cleaner.test_failed", { detail: r.detail });
        if (r.ok) {
          testOk.add(`${kind}:${server}`);
          clearCleanerError("test");
          // v0.0.33 — a passed test is one of the Excel
          // highlight's conditions; re-check it now.
          refreshExcelHighlight();
        } else {
          // Persistent, not just the button text (which reverts
          // after 8 s): the failure stays up top until dismissed.
          showCleanerError(t("cleaner.test_conn_failed", { kind: kind.toUpperCase(), server, detail: r.detail }), "test");
        }
        updateChecklist();
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        btn.textContent = t("cleaner.test_failed", { detail: msg });
        showCleanerError(t("cleaner.test_conn_failed", { kind: kind.toUpperCase(), server, detail: msg }), "test");
      } finally {
        btn.disabled = false;
        setTimeout(() => { btn.textContent = t("cleaner.test_connection"); }, 8000);
      }
    };
    const testDnsBtn = document.createElement("button");
    testDnsBtn.type = "button";
    testDnsBtn.id = "ddc-c-test-dns";
    testDnsBtn.className = "btn small";
    testDnsBtn.textContent = t("cleaner.test_connection_dns");
    testDnsBtn.addEventListener("click", () => void onTest("dns", site.dns_server, testDnsBtn));
    const testDhcpBtn = document.createElement("button");
    testDhcpBtn.type = "button";
    testDhcpBtn.id = "ddc-c-test-dhcp";
    testDhcpBtn.className = "btn small";
    testDhcpBtn.textContent = t("cleaner.test_connection_dhcp");
    testDhcpBtn.addEventListener("click", () => void onTest("dhcp", site.dhcp_server, testDhcpBtn));
    testRow.appendChild(testDnsBtn);
    testRow.appendChild(testDhcpBtn);
    form.appendChild(testRow);

    // Live checklist + summary (rebuilt by refreshGates).
    const checklist = document.createElement("ul");
    checklist.id = "ddc-connect-checklist";
    checklist.className = "ddc-checklist";
    form.appendChild(checklist);
    const summary = document.createElement("p");
    summary.id = "ddc-connect-summary";
    summary.className = "muted";
    form.appendChild(summary);

    const saveMsg = document.createElement("p");
    saveMsg.id = "ddc-c-save-msg";
    saveMsg.className = "muted";
    const save = document.createElement("button");
    save.type = "button";
    save.id = "ddc-c-save";
    save.className = "btn primary";
    save.textContent = t("cleaner.save_connection");
    save.addEventListener("click", async () => {
      save.disabled = true;
      saveMsg.textContent = t("cleaner.saving");
      try {
        await saveConfig();
        saveMsg.textContent = t("cleaner.saved_connect");
        // Settings edits the same draft object, but its form was
        // rendered from the old values — rebuild it so the two
        // forms never disagree.
        void renderSettings();
      } catch (e) {
        saveMsg.textContent = t("cleaner.save_failed", { detail: e instanceof Error ? e.message : String(e) });
      } finally {
        save.disabled = false;
      }
    });
    const actions = document.createElement("div");
    actions.className = "actions";
    const right = document.createElement("span");
    right.className = "actions-right";
    right.appendChild(save);
    actions.appendChild(right);
    form.appendChild(actions);
    form.appendChild(saveMsg);

    host.appendChild(form);
    validateConnect();
  }

  // -- Settings ---------------------------------------------------------

  function textInput(value: string, placeholder = ""): HTMLInputElement {
    const el = document.createElement("input");
    el.type = "text";
    el.value = value;
    el.placeholder = placeholder;
    return el;
  }

  function labeled(label: string, control: HTMLElement): HTMLElement {
    const lab = document.createElement("label");
    lab.textContent = label + " ";
    lab.appendChild(control);
    // v0.0.34 — a checkbox + its text must sit on ONE line. The
    // Manage form CSS makes `.stack label` a COLUMN flexbox, so a
    // plain labeled checkbox lands on the line below its text
    // (both AD-service-account rows did this). The `check` class
    // is the existing row pattern for exactly this (panels.css
    // `.stack label.check`, already used by the Widgets
    // login-only checkbox): row direction, one aligned baseline,
    // the box keeps its natural size. Text/textarea/number rows
    // keep the stacked column layout — they are meant to stack.
    if (control instanceof HTMLInputElement && control.type === "checkbox") {
      lab.classList.add("check");
    }
    return lab;
  }

  function serverRows(list: Server[], withFailover: boolean, onTest: (name: string, btn: HTMLButtonElement) => void): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "stack";
    const render = () => {
      wrap.innerHTML = "";
      for (const s of list) {
        const row = document.createElement("div");
        row.className = "actions";
        const name = textInput(s.name, withFailover ? "dhcp01.example.local" : "dc01.example.local");
        name.addEventListener("input", () => { s.name = name.value; });
        row.appendChild(name);
        if (withFailover) {
          const fg = textInput(s.failover_group, t("cleaner.failover_group_ph"));
          fg.addEventListener("input", () => { s.failover_group = fg.value; });
          row.appendChild(fg);
        }
        const testBtn = document.createElement("button");
        testBtn.type = "button";
        testBtn.className = "btn small";
        testBtn.textContent = t("cleaner.test_connection");
        testBtn.addEventListener("click", () => onTest(s.name, testBtn));
        row.appendChild(testBtn);
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "btn small";
        rm.textContent = t("cleaner.remove");
        rm.addEventListener("click", () => {
          const i = list.indexOf(s);
          if (i >= 0) list.splice(i, 1);
          render();
        });
        row.appendChild(rm);
        wrap.appendChild(row);
      }
      const add = document.createElement("button");
      add.type = "button";
      add.className = "btn small";
      add.textContent = t("cleaner.add_server");
      add.addEventListener("click", () => {
        list.push({ name: "", failover_group: "" });
        render();
      });
      wrap.appendChild(add);
    };
    render();
    return wrap;
  }

  async function renderSettings(): Promise<void> {
    const host = $("#ddc-settings");
    if (!host) return;
    // Shared draft: Step 0 (Connect) and Settings edit the same
    // object. Load it once (boot does this first); a re-render
    // never re-fetches, so unsaved typing in either form is kept.
    if (!cfg) {
      try {
        cfg = await api("/dns-dhcp-cleaner/api/config") as Config;
      } catch (e) {host.innerHTML = `<p class="banner error">${esc(t("cleaner.load_settings_failed", { detail: e instanceof Error ? e.message : String(e) }))}</p>`;
        return;
      }
    }
    const sc: Config = cfg!;
    host.innerHTML = "";
    const form = document.createElement("div");
    form.className = "stack";
    const onTest = async (name: string, btn: HTMLButtonElement, kind: string) => {
      btn.disabled = true;
      btn.textContent = t("cleaner.testing");
      try {
        // v0.0.30: same draft-credentials rule as Step 0 — the
        // Settings form edits the same shared draft, so its Test
        // buttons send what is on the page too.
        const r = await api("/dns-dhcp-cleaner/api/test-server", {
          kind, server: name,
          use_ad_service_account: sc.creds.use_ad_service_account,
          username: sc.creds.username, password: sc.creds.password,
        }) as { ok: boolean; detail: string };
        btn.textContent = r.ok ? t("cleaner.test_ok", { detail: r.detail }) : t("cleaner.test_failed", { detail: r.detail });
        if (r.ok) clearCleanerError("test");
        else showCleanerError(t("cleaner.test_conn_failed", { kind: kind.toUpperCase(), server: name, detail: r.detail }), "test");
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        btn.textContent = t("cleaner.test_failed", { detail: msg });
        showCleanerError(t("cleaner.test_conn_failed", { kind: kind.toUpperCase(), server: name, detail: msg }), "test");
      } finally {
        btn.disabled = false;
        setTimeout(() => { btn.textContent = t("cleaner.test_connection"); }, 8000);
      }
    };
    const enabled = document.createElement("input");
    enabled.type = "checkbox";
    enabled.checked = !!sc.enabled;
    enabled.addEventListener("change", () => { sc.enabled = enabled.checked; });
    form.appendChild(labeled(t("cleaner.enable_cleaner"), enabled));
    const domain = textInput(sc.domain, "example.local");
    domain.addEventListener("input", () => { sc.domain = domain.value; });
    form.appendChild(labeled(t("cleaner.domain"), domain));
    // Sites.
    const sitesHead = document.createElement("h3");
    sitesHead.textContent = t("cleaner.sites");
    form.appendChild(sitesHead);
    for (const s of sc.sites) {
      const fs = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = s.key || t("cleaner.new_site");
      fs.appendChild(legend);
      const key = textInput(s.key, "site-a");
      key.addEventListener("input", () => { s.key = key.value; });
      const label = textInput(s.label, "Site A");
      label.addEventListener("input", () => { s.label = label.value; });
      const dns = textInput(s.dns_server, "dc01.example.local");
      dns.addEventListener("input", () => { s.dns_server = dns.value; });
      const dhcp = textInput(s.dhcp_server, "dhcp01.example.local");
      dhcp.addEventListener("input", () => { s.dhcp_server = dhcp.value; });
      const z1 = textInput(s.zone1, "example.local");
      z1.addEventListener("input", () => { s.zone1 = z1.value; });
      const z2 = textInput(s.zone2, "example.local");
      z2.addEventListener("input", () => { s.zone2 = z2.value; });
      const net = textInput(s.network, "10.0.0.0/16");
      net.addEventListener("input", () => { s.network = net.value; });
      const excl = textInput(s.excluded_prefixes.join(", "), "192.168., 172.24.");
      excl.addEventListener("input", () => {
        s.excluded_prefixes = excl.value.split(",").map((x) => x.trim()).filter(Boolean);
      });
      for (const [lab, c] of [[t("cleaner.key"), key], [t("cleaner.label"), label], [t("cleaner.dns_server"), dns], [t("cleaner.dhcp_server"), dhcp], [t("cleaner.zone1"), z1], [t("cleaner.zone2"), z2], [t("cleaner.network_cidr"), net], [t("cleaner.excluded_prefixes"), excl]] as [string, HTMLElement][]) {
        fs.appendChild(labeled(lab, c));
      }
      const activeBtn = document.createElement("button");
      activeBtn.type = "button";
      activeBtn.className = "btn small";
      activeBtn.textContent = sc.active_site === s.key ? t("cleaner.active_site") : t("cleaner.make_active");
      activeBtn.addEventListener("click", () => {
        sc.active_site = s.key;
        void renderSettings();
        // Step 0 shows the active site's servers — rebuild it too.
        renderConnect();
        refreshGates();
      });
      fs.appendChild(activeBtn);
      form.appendChild(fs);
    }
    const addSite = document.createElement("button");
    addSite.type = "button";
    addSite.className = "btn small";
    addSite.textContent = t("cleaner.add_site");
    addSite.addEventListener("click", () => {
      sc.sites.push({ key: "", label: "", dns_server: "", dhcp_server: "", zone1: sc.domain, zone2: sc.domain, network: "", excluded_prefixes: [] });
      void renderSettings();
    });
    form.appendChild(addSite);
    // Server lists.
    const dnsHead = document.createElement("h3");
    dnsHead.textContent = t("cleaner.dns_servers");
    form.appendChild(dnsHead);
    form.appendChild(serverRows(sc.dns_servers, false, (n, b) => void onTest(n, b, "dns")));
    const dhcpHead = document.createElement("h3");
    dhcpHead.textContent = t("cleaner.dhcp_servers");
    form.appendChild(dhcpHead);
    form.appendChild(serverRows(sc.dhcp_servers, true, (n, b) => void onTest(n, b, "dhcp")));
    // Ranges / scopes.
    const ranges = document.createElement("textarea");
    ranges.rows = 2;
    ranges.value = sc.scan_ranges.join("\n");
    ranges.addEventListener("input", () => {
      sc.scan_ranges = ranges.value.split("\n").map((x) => x.trim()).filter(Boolean);
    });
    form.appendChild(labeled(t("cleaner.scan_ranges"), ranges));
    const scopes = document.createElement("textarea");
    scopes.rows = 2;
    scopes.value = sc.scopes.join("\n");
    scopes.addEventListener("input", () => {
      sc.scopes = scopes.value.split("\n").map((x) => x.trim()).filter(Boolean);
    });
    form.appendChild(labeled(t("cleaner.dhcp_scopes"), scopes));
    // Credentials.
    const credHead = document.createElement("h3");
    credHead.textContent = t("cleaner.winrm_creds");
    form.appendChild(credHead);
    const useAd = document.createElement("input");
    useAd.type = "checkbox";
    useAd.checked = !!sc.creds.use_ad_service_account;
    useAd.addEventListener("change", () => { sc.creds.use_ad_service_account = useAd.checked; });
    form.appendChild(labeled(t("cleaner.use_ad_account"), useAd));
    const user = textInput(sc.creds.username, t("cleaner.override_username_ph"));
    user.addEventListener("input", () => { sc.creds.username = user.value; });
    form.appendChild(labeled(t("cleaner.override_username"), user));
    const pass = document.createElement("input");
    pass.type = "password";
    pass.value = sc.creds.password;
    pass.autocomplete = "new-password";
    pass.addEventListener("input", () => { sc.creds.password = pass.value; });
    form.appendChild(labeled(t("cleaner.override_password_plain"), pass));
    const conc = document.createElement("input");
    conc.type = "number";
    conc.min = "1";
    conc.max = "100";
    conc.value = String(sc.ping_concurrency);
    conc.addEventListener("input", () => { sc.ping_concurrency = Number(conc.value) || 20; });
    form.appendChild(labeled(t("cleaner.ping_concurrency"), conc));
    const timeout = document.createElement("input");
    timeout.type = "number";
    timeout.min = "1";
    timeout.max = "10";
    timeout.value = String(sc.ping_timeout_secs);
    timeout.addEventListener("input", () => { sc.ping_timeout_secs = Number(timeout.value) || 2; });
    form.appendChild(labeled(t("cleaner.ping_timeout"), timeout));
    const saveMsg = document.createElement("p");
    saveMsg.className = "muted";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "btn primary";
    save.textContent = t("cleaner.save_settings");
    save.addEventListener("click", async () => {
      save.disabled = true;
      saveMsg.textContent = t("cleaner.saving");
      try {
        // saveConfig POSTs the shared draft, re-reads (the server
        // owns the baseline — a connection change clears it), and
        // re-runs the gates.
        await saveConfig();
        saveMsg.textContent = t("cleaner.saved_settings");
        renderConnect();
      } catch (e) {
        saveMsg.textContent = t("cleaner.save_failed", { detail: e instanceof Error ? e.message : String(e) });
      } finally {
        save.disabled = false;
      }
    });
    const actions = document.createElement("div");
    actions.className = "actions";
    const right = document.createElement("span");
    right.className = "actions-right";
    right.appendChild(save);
    actions.appendChild(right);
    form.appendChild(actions);
    form.appendChild(saveMsg);
    host.appendChild(form);
  }

  let booted = false;
  async function boot(): Promise<void> {
    if (booted) return;
    booted = true;
    wireRunButtons();
    wireFetchButtons();
    // Load the shared draft once; Step 0 and Settings both render
    // from it, and the gates evaluate from it.
    try {
      cfg = await api("/dns-dhcp-cleaner/api/config") as Config;
    } catch (e) {
      const host = $("#ddc-connect-form");
      if (host) host.innerHTML = `<p class="banner error">${esc(t("cleaner.load_settings_failed", { detail: e instanceof Error ? e.message : String(e) }))}</p>`;
      const settings = $("#ddc-settings");
      if (settings) settings.innerHTML = `<p class="banner error">${esc(t("cleaner.load_settings_failed", { detail: e instanceof Error ? e.message : String(e) }))}</p>`;
      return;
    }
    renderConnect();
    await renderSettings();
    refreshGates();
    // v0.0.33 — a reload shows the suggestions button exactly
    // when an earlier run already produced findings.
    void refreshSuggestionsButton();
  }
  document.addEventListener("DOMContentLoaded", () => void boot());
  // The script is loaded with `defer`, so DOMContentLoaded may
  // already have fired in some harnesses — run immediately too
  // when the document is already ready. `booted` guards the
  // double-run (two listeners would double every API call).
  if (document.readyState !== "loading") boot();
})();




