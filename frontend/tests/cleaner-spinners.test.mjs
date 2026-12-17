

// DNS/DHCP Cleaner — step spinners (v0.0.32). End-to-end in real
// headless Chromium against the TEST-ONLY fake WinRM executor
// (AD4_CLEANER_FAKE_WINRM=1):
//
//   * single-step run → only THAT step's row spins while the run
//     is in flight, then the spinner clears and the result state
//     (✓/✗ + counts) shows;
//   * "Run all" → EVERY runnable step spins while the batch is
//     in flight, then all spinners clear;
//   * a failing step (the "bad-type" fixture: a lease whose
//     hostname is the number 42, so the live re-fetch fails) →
//     the spinner clears and the error shows, never a stuck
//     spinner.
//
// The runs are fast against the fake executor, so each case
// samples the spinner state in a tight loop (every 25 ms) from
// the moment the button is clicked — asserting "was visible at
// least once while running" AND "hidden when finished", not just
// the final state.
//
// Run: node frontend/tests/cleaner-spinners.test.mjs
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
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-spin-"));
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

// Sample the hidden state of a set of spinners every 25 ms until
// `until` returns true. Returns, per step, whether the spinner
// was EVER visible during the sampling window.
async function sampleSpinners(page, steps, until) {
  const seen = new Set();
  const stop = { done: false };
  const sampler = (async () => {
    while (!stop.done) {
      const visible = await page.evaluate((ss) =>
        ss.filter((n) => {
          const el = document.querySelector(`#ddc-spinner-${n}`);
          return el && !el.hidden;
        }), steps).catch(() => []);
      for (const n of visible) seen.add(n);
      await sleep(25);
    }
  })();
  try {
    await until();
  } finally {
    stop.done = true;
    await sampler;
  }
  return steps.map((n) => seen.has(n));
}

async function spinnerHidden(page, step) {
  return page.evaluate((n) => {
    const el = document.querySelector(`#ddc-spinner-${n}`);
    return !el || el.hidden;
  }, step);
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // --- phase 1: default fixture — single step + run-all -----------
  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("spinners: fetch DNS 200 first (step prereq)", dns.ok && dns.body.dns_a === 8, JSON.stringify(dns.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("spinners: fetch DHCP 200 first (run-all prereq)", dhcp.ok && dhcp.body.reservations === 6, JSON.stringify(dhcp.body));
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-run-1", { timeout: 15000 });
    check("spinners: every step spinner starts hidden", await page.evaluate(() =>
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every((n) => document.querySelector(`#ddc-spinner-${n}`)?.hidden)));

    // Single step (step 1 is a job: it polls, so the spinner is
    // visible for seconds, not milliseconds).
    const seen1 = await sampleSpinners(page, [1, 4, 7], async () => {
      await page.click("#ddc-run-1");
      await page.waitForFunction(
        () => document.querySelector("#ddc-status-1")?.textContent.includes("done"),
        { timeout: 90000 },
      );
    });
    check("single-step: step 1's spinner was visible while running", seen1[0], `seen=${JSON.stringify(seen1)}`);
    check("single-step: other steps never spun", !seen1[1] && !seen1[2], `seen=${JSON.stringify(seen1)}`);
    check("single-step: step 1 spinner hidden after finish", await spinnerHidden(page, 1));
    check("single-step: step 1 status shows the result", await page.evaluate(() =>
      document.querySelector("#ddc-status-1").textContent.includes("done — 1 finding")));

    // Dry-run (step 3): same rule, on its own row. The dry-run
    // is fast against the fake executor (tens of ms), so polling
    // would race it — a MutationObserver records the transition
    // instead, deterministically.
    await page.evaluate(() => {
      window.__spinSeen3 = false;
      const el = document.querySelector("#ddc-spinner-3");
      new MutationObserver(() => { if (el && !el.hidden) window.__spinSeen3 = true; })
        .observe(el, { attributes: true, attributeFilter: ["hidden"] });
    });
    await page.click("#ddc-dryrun-3");
    await page.waitForFunction(
      () => document.querySelector("#ddc-status-3")?.textContent.includes("dry-run —"),
      { timeout: 30000 },
    );
    check("dry-run: step 3's spinner was visible while running", await page.evaluate(() => window.__spinSeen3 === true));
    check("dry-run: step 3 spinner hidden after finish", await spinnerHidden(page, 3));

    // Run-all: every runnable step spins while the batch runs.
    const batch = [1, 2, 4, 5, 6, 7, 8, 9, 10];
    const seenAll = await sampleSpinners(page, batch, async () => {
      await page.click("#ddc-run-all");
      await page.waitForFunction(
        () => [...document.querySelectorAll("[id^='ddc-status-']")].filter((el) => el.textContent.includes("done (run-all)")).length >= 9,
        { timeout: 120000 },
      );
    });
    check("run-all: every runnable step spun while the batch ran", seenAll.every(Boolean), `seen=${JSON.stringify(seenAll)}`);
    check("run-all: all spinners hidden after finish", await page.evaluate(() =>
      [1, 2, 4, 5, 6, 7, 8, 9, 10].every((n) => document.querySelector(`#ddc-spinner-${n}`)?.hidden)));
    check("run-all: step 3 never spun (it never runs in a batch)", await spinnerHidden(page, 3));
    await page.close();
  }
  await stopServer();

  // --- phase 2: "bad-type" fixture — a failing step ---------------
  await startServer("bad-type");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("failing: fetch DNS 200 first (step 7 needs only DNS)", dns.ok && dns.body.dns_a === 8, JSON.stringify(dns.body));
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-run-7", { timeout: 15000 });
    // Step 7 re-fetches live: the DHCP half fails (a lease whose
    // hostname is the number 42), so the step fails — the
    // spinner must clear and the error must show.
    const seen7 = await sampleSpinners(page, [7, 8], async () => {
      await page.click("#ddc-run-7");
      await page.waitForFunction(
        () => document.querySelector("#ddc-status-7")?.textContent.includes("failed:"),
        { timeout: 30000 },
      );
    });
    check("failing: step 7's spinner was visible while running", seen7[0], `seen=${JSON.stringify(seen7)}`);
    check("failing: other steps never spun", !seen7[1], `seen=${JSON.stringify(seen7)}`);
    check("failing: step 7 spinner hidden after the failure (no stuck spinner)", await spinnerHidden(page, 7));
    check("failing: step 7 status shows the failure", await page.evaluate(() =>
      document.querySelector("#ddc-status-7").textContent.includes("failed:")));
    check("failing: the error names the bad DHCP lease field", await page.evaluate(() =>
      document.querySelector("#ddc-results-7")?.textContent.includes("hostname") ?? false));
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




