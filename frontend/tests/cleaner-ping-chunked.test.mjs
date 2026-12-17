

// DNS/DHCP Cleaner — chunked ping (v0.0.33, item 3; batches of 25 since v0.0.34). End-to-end
// in real headless Chromium against the TEST-ONLY fake WinRM
// executor (AD4_CLEANER_FAKE_WINRM=1) with the "big" fixture
// (400 DNS A records across two /24s — Lock's estate is ~400
// records, and the unchunked ping of them failed with
// "ping fetch failed (exit 1): The command line is too long"):
//
//   * fetch DNS returns 400 A records;
//   * step 1 completes (200, job done) with exactly the dead
//     host (10.0.1.12) — all 16 batches ran, results aggregated;
//   * the job's progress_detail names the last batch
//     ("ping batch 16 of 16 · 400/400 records") and progress/total
//     are 400/400;
//   * run-all on the same fixture also completes, with 9 run_ids.
//
// The failure itself is reproduced at the script level, not
// here: the fake executor never enforced a command-line limit,
// so a pre-fix end-to-end run would have PASSED here while
// failing against a real DC. The Rust test
// `ping_400_records_unchunked_is_too_long_and_chunked_is_not`
// (backend/src/apps/dnsdhcp/mod.rs) is the reproduction: one
// script for 400 IPs is 9,561 characters / 25,496 base64 — past
// the 8,191-char limit — while 16 batches of 25 peak under 6,000.
// The command-length audit for EVERY other builder lives in
// `command_lengths_stay_under_the_limit` in the same file.
//
// Run: node frontend/tests/cleaner-ping-chunked.test.mjs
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
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-ping-"));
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

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  await startServer("big");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("ping-chunked: fetch DNS 200 with 400 A records", dns.ok && dns.body.dns_a === 400, `dns_a=${dns.body.dns_a}`);
    const dhcp = await apiFetch(page, "dhcp");
    check("ping-chunked: fetch DHCP 200 (default 6/6 halves)", dhcp.ok && dhcp.body.reservations === 6 && dhcp.body.leases === 6, JSON.stringify(dhcp.body));

    // Step 1 on 400 records: 16 batches of 25, aggregated.
    const step1 = await apiRunStep(page, 1);
    check("ping-chunked: step 1 returns a job id (no \"command line is too long\")", typeof step1.body.job_id === "string", JSON.stringify(step1.body));
    const done1 = await pollJob(page, step1.body.job_id);
    check("ping-chunked: step 1 job finishes done (not failed)", done1.status === "done", `status=${done1.status} error=${done1.error}`);
    check("ping-chunked: step 1 checked all 400 records (progress/total 400/400)", done1.progress === 400 && done1.total === 400, `progress=${done1.progress} total=${done1.total}`);
    check("ping-chunked: step 1 progress names the last batch (16 of 16, 400/400)", typeof done1.progress_detail === "string" && done1.progress_detail.includes("batch 16 of 16") && done1.progress_detail.includes("400/400"), done1.progress_detail);
    check("ping-chunked: step 1 finds exactly the dead host (10.0.1.12)", done1.findings?.length === 1 && done1.findings[0].ip === "10.0.1.12", JSON.stringify(done1.findings?.map((f) => f.ip)));
    check("ping-chunked: step 1 job has no error", !done1.error, done1.error);

    // The same 400-record ping inside run-all.
    const runAll = await apiRunStep(page, 0);
    check("ping-chunked: run-all returns a job id", typeof runAll.body.job_id === "string", JSON.stringify(runAll.body));
    const doneAll = await pollJob(page, runAll.body.job_id);
    check("ping-chunked: run-all finishes done", doneAll.status === "done", `status=${doneAll.status} error=${doneAll.error}`);
    check("ping-chunked: run-all recorded one run per batch step (9 run_ids)", Array.isArray(doneAll.run_ids) && doneAll.run_ids.length === 9, `run_ids=${doneAll.run_ids?.length}`);
    check("ping-chunked: run-all findings include the dead host", doneAll.findings?.some((f) => f.ip === "10.0.1.12"));

    // The mid-run status text ("running — ping batch N of 8 …")
    // is NOT asserted here: against the instant fake executor
    // the 16-batch job finishes inside one 1 s poll interval, so
    // the page's first poll already sees "done" and the detail
    // never paints — on a real DC (seconds per batch) the polls
    // land mid-batch and the detail shows. What IS asserted is
    // the UI run completing with the same result, and the job
    // record above (progress_detail "ping batch 16 of 16 done ·
    // 400/400 records") proving the text the poller displays.
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-run-1", { timeout: 15000 });
    await page.click("#ddc-run-1");
    await page.waitForFunction(
      () => document.querySelector("#ddc-status-1")?.textContent.includes("done — 1 finding"),
      { timeout: 90000 },
    );
    check("ping-chunked: UI step-1 run completes with the dead host", await page.evaluate(() =>
      document.querySelector("#ddc-status-1").textContent.includes("done — 1 finding")));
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




