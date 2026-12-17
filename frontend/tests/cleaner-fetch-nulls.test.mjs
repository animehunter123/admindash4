

// DNS/DHCP Cleaner — fetch with nasty real-world rows (v0.0.31
// item 4b). End-to-end in real headless Chromium against the
// TEST-ONLY fake WinRM executor (AD4_CLEANER_FAKE_WINRM=1) with a
// fixture selected per boot via AD4_CLEANER_FAKE_FIXTURE:
//
//   * "nulls" — a lease with a null hostname (no name registered),
//     a lease with a null MAC, a lease with a null AddressState, a
//     lease with an unknown AddressState ("Expired"), a reservation
//     with a null name + null description, a reservation with a
//     null MAC, a DNS A record with a null hostname, a PTR with a
//     null target, an IPv6-ish A record, a hostname with a
//     trailing dot. Every one of those must parse, display and
//     flow through the steps without a 400/500 — this is the exact
//     failure Lock hit (Fetch DHCP 400 "invalid type: null,
//     expected a string" on a lease with no registered hostname).
//   * "empty" — every export answers ok:true with zero records.
//   * "empty-res" — zero reservations, leases as normal.
//   * "empty-leases" — zero leases, reservations as normal.
//
// Each phase boots its own server (fresh DATA dir) with its
// fixture, logs in, enables the master flag + the cleaner apps
// row, saves override credentials, then fetches + runs the steps
// through the HTTP API (and, for the nulls + empty phases, the
// Fetch DHCP button in the UI too, so the frontend display is
// covered). Counts are the contract with the Rust unit tests in
// backend/src/apps/dnsdhcp/mod.rs (fetched_for_fixture).
//
// Run: node frontend/tests/cleaner-fetch-nulls.test.mjs
//   (starts its own servers on random ports and kills them)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { homedir } from "node:os";

const ROOT = new URL("../..", import.meta.url).pathname;

// Renamed server copy — see dnsdhcp-cleaner.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let server = null;
let BASE = "";
let DATA = "";

async function startServer(fixture) {
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-nulls-"));
  const PORT = 10000 + Math.floor(Math.random() * 900);
  BASE = `http://127.0.0.1:${PORT}`;
  server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1", AD4_CLEANER_FAKE_WINRM: "1", AD4_CLEANER_FAKE_FIXTURE: fixture },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error(`server (fixture ${fixture}) did not come up`);
}

async function stopServer() {
  if (server) {
    // Wait for the exit first: rmSync on a data dir the server is
    // still writing to (run history, backups) throws ENOTEMPTY.
    const s = server;
    server = null;
    s.kill("SIGTERM");
    await Promise.race([
      new Promise((r) => s.once("exit", r)),
      sleep(3000),
    ]);
  }
  if (DATA) rmSync(DATA, { recursive: true, force: true });
  DATA = "";
}

async function loginAndEnable(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  const masterOn = await page.evaluate(async () => {
    const form = document.querySelector("#manage-site-form");
    if (!form) return "no-site-form";
    form.querySelector('input[name="ad_tools_enabled"]').checked = true;
    const r = await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  });
  check("master flag on via Manage Site settings", masterOn === 200 || masterOn === 303, `got ${masterOn}`);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  const appsRowOn = await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return "no-apps-form";
    form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
    const r = await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  });
  check("cleaner navbar-logged-in box enables the page", appsRowOn === 200 || appsRowOn === 303, `got ${appsRowOn}`);
  // Override credentials, saved — the fetch runs against these.
  const saved = await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    c.creds.use_ad_service_account = false;
    c.creds.username = "testadmin@example.local";
    c.creds.password = "draft-password-1";
    const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
    return s.ok;
  });
  check("override credentials save", saved);
}

async function apiFetch(page, kind) {
  return page.evaluate(async (k) => {
    const r = await fetch("/dns-dhcp-cleaner/api/fetch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: k }),
    });
    return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : await r.text() };
  }, kind);
}

async function apiRunStep(page, step) {
  return page.evaluate(async (s) => {
    const r = await fetch("/dns-dhcp-cleaner/api/run", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step: s }),
    });
    return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : await r.text() };
  }, step);
}

async function pollJob(page, jobId, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await page.evaluate(async (id) => {
      const r = await fetch(`/dns-dhcp-cleaner/api/jobs/${id}`);
      return r.ok ? r.json() : null;
    }, jobId);
    if (job && job.status !== "running") return job;
    if (Date.now() > deadline) throw new Error(`job ${jobId} did not finish (last: ${JSON.stringify(job)})`);
    await sleep(1000);
  }
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // --- phase 1: "nulls" — the nasty real-world rows -----------------
  await startServer("nulls");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("nulls: fetch DNS 200 (11 A, 10 PTR)", dns.ok && dns.body.dns_a === 11 && dns.body.ptr === 10, JSON.stringify(dns.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("nulls: fetch DHCP 200 (8 reservations, 9 leases) — the fetch Lock's failed", dhcp.ok && dhcp.body.reservations === 8 && dhcp.body.leases === 9, JSON.stringify(dhcp.body));
    // The null-hostname lease is IN the baseline, not dropped.
    const step5 = await apiRunStep(page, 5);
    check("nulls: step 5 runs (200, no 400/500)", step5.ok, `got ${step5.status} ${JSON.stringify(step5.body).slice(0, 200)}`);
    check("nulls: step 5 finds 5 unreserved active leases", step5.body.findings?.length === 5, JSON.stringify(step5.body.findings?.map((f) => f.ip)));
    check("nulls: step 5 reports the null-hostname lease as (no hostname)", step5.body.findings?.some((f) => f.ip === "10.0.1.41" && f.hostname === "(no hostname)"));
    check("nulls: step 5 reports the null-MAC lease (blank MAC, not dropped)", step5.body.findings?.some((f) => f.ip === "10.0.1.42" && f.mac === ""));
    const step4 = await apiRunStep(page, 4);
    check("nulls: step 4 finds 2 stale reservations", step4.body.findings?.length === 2, JSON.stringify(step4.body.findings?.map((f) => f.ip)));
    check("nulls: step 4 includes the null-MAC reservation (10.0.1.62)", step4.body.findings?.some((f) => f.ip === "10.0.1.62"));
    const step6 = await apiRunStep(page, 6);
    check("nulls: step 6 finds only the inactive reservation (null/unknown states are neither)", step6.body.findings?.length === 1 && step6.body.findings[0].ip === "10.0.1.50", JSON.stringify(step6.body.findings));
    const step7 = await apiRunStep(page, 7);
    check("nulls: step 7 still finds the one duplicated IP", step7.body.findings?.length === 1 && step7.body.findings[0].ip === "10.0.1.20");
    const step8 = await apiRunStep(page, 8);
    check("nulls: step 8 finds the 2 duplicated PTR IPs", step8.body.findings?.length === 2, JSON.stringify(step8.body.findings?.map((f) => f.ip)));
    const step9 = await apiRunStep(page, 9);
    check("nulls: step 9 runs and finds 8 (default 5 + null-hostname + IPv6 + trailing-dot)", step9.body.findings?.length === 8, JSON.stringify(step9.body.findings?.map((f) => f.ip)));
    check("nulls: step 9 covers the null-hostname A (10.0.1.60)", step9.body.findings?.some((f) => f.ip === "10.0.1.60"));
    check("nulls: step 9 covers the IPv6-ish A (fe80::1)", step9.body.findings?.some((f) => f.ip === "fe80::1"));
    check("nulls: step 9 covers the trailing-dot A (10.0.1.61)", step9.body.findings?.some((f) => f.ip === "10.0.1.61"));
    const step10 = await apiRunStep(page, 10);
    check("nulls: step 10 still finds only the orphan PTR", step10.body.findings?.length === 1 && step10.body.findings[0].ip === "10.0.1.99");
    const dry = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/step3/dry-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : await r.text() };
    });
    check("nulls: step-3 dry-run runs (200)", dry.ok, `got ${dry.status}`);
    check("nulls: dry-run plans 4 (host-b, host-c, unnamed, IPv6)", dry.body.planned?.length === 4, JSON.stringify(dry.body.planned?.map((p) => [p.ip, p.hostname])));
    check("nulls: dry-run names the nameless A visibly (unnamed-10.0.1.60, never .example.local)", dry.body.planned?.some((p) => p.ip === "10.0.1.60" && p.hostname === "unnamed-10.0.1.60"));
    check("nulls: dry-run shows the IPv6 row with an empty scope (never a guessed /24)", dry.body.planned?.some((p) => p.ip === "fe80::1" && p.scope === ""));
    // Step 1 job with the IPv6 row in the ping batch: only the
    // known-dead host is dead; the IPv6 address answers in the
    // fake (only 10.0.1.12 is dead there).
    const job1 = await apiRunStep(page, 1);
    check("nulls: step 1 returns a job id", typeof job1.body.job_id === "string", JSON.stringify(job1.body));
    const done1 = await pollJob(page, job1.body.job_id);
    check("nulls: step 1 job finishes done", done1.status === "done", `status=${done1.status} error=${done1.error || ""}`);
    check("nulls: step 1 finds only the dead host (10.0.1.12)", done1.findings?.length === 1 && done1.findings[0].ip === "10.0.1.12", JSON.stringify(done1.findings?.map((f) => f.ip)));
    // And through the UI: the Fetch DHCP button shows the counts
    // and no error banner appears for the nasty rows.
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-fetch-dhcp", { timeout: 15000 });
    // v0.0.33 — the old wait resolved instantly on the STALE text:
    // the API fetches above already put "8 reservations" in the
    // status line at page load, so waitForFunction returned before
    // doFetch ran and the check sometimes read "Fetching DHCP…"
    // mid-flight. Wait for the line to CHANGE to a fresh "Fetched"
    // line (new timestamp) with the counts instead.
    const beforeDhcpStatus = await page.evaluate(() => document.querySelector("#ddc-fetch-dhcp-status")?.textContent ?? "");
    await page.click("#ddc-fetch-dhcp");
    await page.waitForFunction(
      (b) => {
        const t = document.querySelector("#ddc-fetch-dhcp-status")?.textContent ?? "";
        return t !== b && t.includes("Fetched") && t.includes("8 reservations") && t.includes("9 leases");
      },
      beforeDhcpStatus,
      { timeout: 30000 },
    );
    check("nulls: UI Fetch DHCP shows the counts (8 reservations, 9 leases)", await page.evaluate(() =>
      document.querySelector("#ddc-fetch-dhcp-status").textContent.includes("8 reservations") && document.querySelector("#ddc-fetch-dhcp-status").textContent.includes("9 leases")));
    check("nulls: no error banner after fetching the nasty rows", await page.evaluate(() => !document.querySelector(".ddc-error-banner")));
    await page.close();
  }
  await stopServer();

  // --- phase 2: "empty" — zero records everywhere --------------------
  await startServer("empty");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("empty: fetch DNS 200 with 0 records (genuinely empty, not a failure)", dns.ok && dns.body.dns_a === 0 && dns.body.ptr === 0, JSON.stringify(dns.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("empty: fetch DHCP 200 with 0 records", dhcp.ok && dhcp.body.reservations === 0 && dhcp.body.leases === 0, JSON.stringify(dhcp.body));
    for (const s of [4, 5, 7, 9]) {
      const r = await apiRunStep(page, s);
      check(`empty: step ${s} runs with 0 findings`, r.ok && r.body.findings?.length === 0, `got ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
    }
    const dry = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/step3/dry-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      return { ok: r.ok, body: r.ok ? await r.json() : await r.text() };
    });
    check("empty: step-3 dry-run plans nothing", dry.ok && dry.body.planned?.length === 0, JSON.stringify(dry.body));
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-fetch-dhcp", { timeout: 15000 });
    await page.click("#ddc-fetch-dhcp");
    await page.waitForFunction(
      () => document.querySelector("#ddc-fetch-dhcp-status")?.textContent.includes("0 reservations"),
      { timeout: 30000 },
    );
    check("empty: UI Fetch DHCP shows 0 reservations, 0 leases (no error)", await page.evaluate(() =>
      document.querySelector("#ddc-fetch-dhcp-status").textContent.includes("0 reservations") && !document.querySelector(".ddc-error-banner")));
    await page.close();
  }
  await stopServer();

  // --- phase 3: "empty-res" — zero reservations, leases normal -------
  await startServer("empty-res");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns3 = await apiFetch(page, "dns");
    check("empty-res: fetch DNS 200 first (step 4 needs both fetches)", dns3.ok && dns3.body.dns_a === 8, JSON.stringify(dns3.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("empty-res: fetch DHCP 200 (0 reservations, 6 leases)", dhcp.ok && dhcp.body.reservations === 0 && dhcp.body.leases === 6, JSON.stringify(dhcp.body));
    const step5 = await apiRunStep(page, 5);
    check("empty-res: step 5 sees every active lease as unreserved (4)", step5.body.findings?.length === 4, JSON.stringify(step5.body.findings?.map((f) => f.ip)));
    const step4 = await apiRunStep(page, 4);
    check("empty-res: step 4 finds nothing stale", step4.body.findings?.length === 0);
    await page.close();
  }
  await stopServer();

  // --- phase 4: "empty-leases" — zero leases, reservations normal ----
  await startServer("empty-leases");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns4 = await apiFetch(page, "dns");
    check("empty-leases: fetch DNS 200 first (dry-run needs both fetches)", dns4.ok && dns4.body.dns_a === 8, JSON.stringify(dns4.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("empty-leases: fetch DHCP 200 (6 reservations, 0 leases)", dhcp.ok && dhcp.body.reservations === 6 && dhcp.body.leases === 0, JSON.stringify(dhcp.body));
    const step5 = await apiRunStep(page, 5);
    check("empty-leases: step 5 finds nothing (no leases at all)", step5.body.findings?.length === 0);
    const dry = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/step3/dry-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      return { ok: r.ok, body: r.ok ? await r.json() : await r.text() };
    });
    check("empty-leases: dry-run still plans host-b + host-c (stub MACs, no lease MACs to reuse)", dry.body.planned?.length === 2 && dry.body.planned.every((p) => p.mac.startsWith("99-99-99-")), JSON.stringify(dry.body.planned));
    await page.close();
  }
  stopServer();

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  await stopServer();
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




