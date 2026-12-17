

// DNS/DHCP Cleaner — ping timeout redesign (v0.0.34). End-to-end
// in real headless Chromium against the TEST-ONLY fake WinRM
// executor (AD4_CLEANER_FAKE_WINRM=1):
//
//   * "slow-dead" fixture (100 DNS A records on 10.0.3.1–100,
//     every even last octet dead — 50 dead hosts, the estate
//     where half the hosts never answer): step 1 completes
//     (200, job done) with exactly those 50 findings, all 4
//     batches of 25 ran, progress/total 100/100; step 2 scan
//     completes too.
//   * "ping-timeout" fixture (default dataset, but the FIRST
//     ping WinRM call fails once with the WinRM timeout
//     message): the first step-1 run FAILS, and the job error
//     names the batch, the counts, and the next step
//     ("Re-run step 1 to ping only the remaining 7 IPs"); a
//     "partial" run is recorded with the saved results; the
//     second step-1 run resumes from the saved batches and
//     finishes done with exactly the dead host (10.0.1.12).
//
// The timeout itself cannot be reproduced end to end here: the
// fake executor answers instantly, so no wall-clock timeout can
// occur against it — a pre-fix end-to-end run would have PASSED
// here while failing against a real DC, exactly as the v0.0.33
// chunking harness notes for the command-line limit. The
// reproduction is the Rust test
// `sequential_ping_worst_case_is_the_reported_timeout`
// (backend/src/apps/dnsdhcp/mod.rs): the v0.0.33 sequential
// script costs 50 × (2 + ~3) = ~250 s worst case against the
// 15 s kill, and a 10 s per-IP timeout alone makes it 650 s.
// The worst-case arithmetic of the NEW design (parallel
// runspace pool, ceil(25/20) × (2 + 2) + 12 = 20 s against a
// computed 25 s budget, for every (t, pool) the UI allows) is
// asserted by `ping_worst_case_fits_its_winrm_budget` in the
// same file; what THIS harness proves end to end is the
// behaviour the arithmetic buys: all batches complete on a
// half-dead estate, and a killed batch loses nothing.
//
// Run: node frontend/tests/cleaner-ping-timeout.test.mjs
//   (starts its own servers on random ports and kills them)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;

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
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-ping-timeout-"));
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
  await page.evaluate(async () => {
    const form = document.querySelector("#manage-site-form");
    if (!form) return;
    form.querySelector('input[name="ad_tools_enabled"]').checked = true;
    await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  });
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return;
    form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
    await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  });
  await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    c.creds.use_ad_service_account = false;
    c.creds.username = "testadmin@example.local";
    c.creds.password = "draft-password-1";
    await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
  });
}

async function apiFetch(page, kind) {
  return page.evaluate(async (k) => {
    const r = await fetch("/dns-dhcp-cleaner/api/fetch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: k }),
    });
    return { ok: r.ok, body: r.ok ? await r.json() : await r.text() };
  }, kind);
}

async function apiRunStep(page, step) {
  return page.evaluate(async (s) => {
    const r = await fetch("/dns-dhcp-cleaner/api/run", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step: s }),
    });
    return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : await r.text() };
  }, step);
}

async function pollJob(page, jobId, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await page.evaluate(async (id) => {
      const r = await fetch(`/dns-dhcp-cleaner/api/jobs/${encodeURIComponent(id)}`);
      return r.ok ? r.json() : null;
    }, jobId);
    if (job && job.status !== "running") return job;
    if (Date.now() > deadline) throw new Error(`job ${jobId} did not finish (last: ${JSON.stringify(job)})`);
    await sleep(500);
  }
}

async function apiRuns(page) {
  return page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/runs");
    return r.ok ? r.json() : null;
  });
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // --- slow-dead: half the estate never answers --------------------
  await startServer("slow-dead");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    // The scan default is 192.168.0.0/24 but the fake dataset
    // lives in 10.0.1.0/24 — point scan_ranges at it BEFORE
    // fetching, because saving config can clear the baseline
    // and a step run without its fetch is refused (same as
    // dnsdhcp-cleaner.test.mjs does via the Step 0 subnet).
    await page.evaluate(async () => {
      const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
      c.scan_ranges = ["10.0.1.0/24"];
      await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
    });
    const dns = await apiFetch(page, "dns");
    check("ping-timeout: fetch DNS 200 with 100 A records (slow-dead)", dns.ok && dns.body.dns_a === 100, `dns_a=${dns.body.dns_a}`);
    const dhcp = await apiFetch(page, "dhcp");
    check("ping-timeout: fetch DHCP 200 (default 6/6 halves)", dhcp.ok && dhcp.body.reservations === 6 && dhcp.body.leases === 6, JSON.stringify(dhcp.body));

    const step1 = await apiRunStep(page, 1);
    check("ping-timeout: step 1 returns a job id", typeof step1.body.job_id === "string", JSON.stringify(step1.body));
    const done1 = await pollJob(page, step1.body.job_id);
    check("ping-timeout: step 1 job finishes done (not failed) on a half-dead estate", done1.status === "done", `status=${done1.status} error=${done1.error}`);
    check("ping-timeout: step 1 checked all 100 records (progress/total 100/100)", done1.progress === 100 && done1.total === 100, `progress=${done1.progress} total=${done1.total}`);
    check("ping-timeout: step 1 ran all 4 batches of 25 (batch 4 of 4)", typeof done1.progress_detail === "string" && done1.progress_detail.includes("batch 4 of 4"), done1.progress_detail);
    const deadIps = (done1.findings ?? []).map((f) => f.ip).sort((a, b) => Number(a.split(".")[3]) - Number(b.split(".")[3]));
    const expectedDead = [];
    for (let i = 2; i <= 100; i += 2) expectedDead.push(`10.0.3.${i}`);
    check("ping-timeout: step 1 finds exactly the 50 dead hosts (even 10.0.3.x)", deadIps.length === 50 && deadIps.every((ip, i) => ip === expectedDead[i]), `dead=${deadIps.length} first=${deadIps[0]} last=${deadIps[deadIps.length - 1]}`);
    check("ping-timeout: step 1 job has no error", !done1.error, done1.error);

    // Step 2 on the same fixture: the /24 scan completes (the
    // same fixed-timeout disease, bigger — 254 hosts per chunk).
    const step2 = await apiRunStep(page, 2);
    const done2 = await pollJob(page, step2.body.job_id);
    check("ping-timeout: step 2 scan completes done", done2.status === "done", `status=${done2.status} error=${done2.error}`);
    check("ping-timeout: step 2 finds the live hosts with no DNS entry", done2.findings?.length === 3 && done2.findings?.some((f) => f.ip === "10.0.1.40"), JSON.stringify(done2.findings?.map((f) => f.ip)));
    await page.close();
  }
  await stopServer();

  // --- ping-timeout: first batch killed, resume, finish -----------
  await startServer("ping-timeout");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("ping-timeout: fetch DNS 200 with 8 A records (ping-timeout)", dns.ok && dns.body.dns_a === 8, `dns_a=${dns.body.dns_a}`);
    const dhcp = await apiFetch(page, "dhcp");
    check("ping-timeout: fetch DHCP 200 (default 6/6 halves)", dhcp.ok && dhcp.body.reservations === 6 && dhcp.body.leases === 6, JSON.stringify(dhcp.body));

    const first = await apiRunStep(page, 1);
    const failed1 = await pollJob(page, first.body.job_id);
    check("ping-timeout: first step-1 run fails (batch killed)", failed1.status === "failed", `status=${failed1.status} error=${failed1.error}`);
    check("ping-timeout: failure names the batch and the count", typeof failed1.error === "string" && failed1.error.includes("batch 1 of 1") && failed1.error.includes("7 IPs"), failed1.error);
    check("ping-timeout: failure names what was saved and the next step", typeof failed1.error === "string" && failed1.error.includes("0 of 8 records") && failed1.error.includes("Re-run step 1") && failed1.error.includes("remaining 7 IPs"), failed1.error);
    const runsAfterFail = await apiRuns(page);
    const partial = (runsAfterFail ?? []).find((r) => r.step === 1 && r.status === "partial");
    check("ping-timeout: a partial run is recorded (checked 0, batch 1 failed)", !!partial && partial.counts?.checked === 0 && partial.counts?.batches_done === 0 && partial.counts?.batches_total === 1, JSON.stringify(partial?.counts));

    // Re-run: resumes (nothing was checked, so it pings the 7
    // distinct IPs) and finishes with the same dead host.
    const second = await apiRunStep(page, 1);
    const done2 = await pollJob(page, second.body.job_id);
    check("ping-timeout: re-run finishes done", done2.status === "done", `status=${done2.status} error=${done2.error}`);
    check("ping-timeout: re-run checked all 8 records (progress/total 8/8)", done2.progress === 8 && done2.total === 8, `progress=${done2.progress} total=${done2.total}`);
    check("ping-timeout: re-run finds exactly the dead host (10.0.1.12)", done2.findings?.length === 1 && done2.findings[0].ip === "10.0.1.12", JSON.stringify(done2.findings?.map((f) => f.ip)));
    check("ping-timeout: re-run job has no error", !done2.error, done2.error);
    await page.close();
  }
  await stopServer();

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




