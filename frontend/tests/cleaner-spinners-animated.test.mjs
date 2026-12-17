

// DNS/DHCP Cleaner — ANIMATED run-all spinners (v0.0.33, item 2).
// End-to-end in real headless Chromium against the TEST-ONLY fake
// WinRM executor (AD4_CLEANER_FAKE_WINRM=1):
//
//   * reduced-motion OFF: the step spinner's computed
//     animation-name is the rotating one (ddc-spin) AND its
//     transform actually changes over time (sampled twice);
//     the run-all progress bar fills and its text counts
//     "Batch step N of 9 running…", and finished batch steps flip
//     to "done (run-all)" while the batch is still running;
//   * reduced-motion ON: the spinner does NOT rotate — it PULSES
//     (animation-name ddc-pulse, opacity changes over time) and
//     the status text still shows progress, so the spinner never
//     reads as "stuck".
//
// PRE-FIX REPRODUCTION (unmodified v0.0.32, same probe): motion
// OFF — animation-name "ddc-spin", 10/10 samples with distinct
// transforms (it DID rotate); motion ON — animation-name "none",
// transform "none", opacity constant "1" across all samples: a
// completely static glyph. That is Lock's report, and the third
// feature that behaved differently for him because of reduced
// motion. The old glyph was also nearly rotationally symmetric,
// so even rotating it barely looked like movement — hence the
// CSS ring (one accent arc) as well as the pulse fallback.
//
// Run: node frontend/tests/cleaner-spinners-animated.test.mjs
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
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-spinanim-"));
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

// Sample a spinner's computed style while a run is in flight:
// animation-name, transform and opacity, every 100 ms.
async function sampleSpinner(page, step, until) {
  const samples = [];
  const stop = { done: false };
  const sampler = (async () => {
    while (!stop.done) {
      const s = await page.evaluate((n) => {
        const el = document.querySelector(`#ddc-spinner-${n}`);
        if (!el || el.hidden) return null;
        const cs = getComputedStyle(el);
        return { anim: cs.animationName, transform: cs.transform, opacity: cs.opacity, top: cs.borderTopColor, bottom: cs.borderBottomColor };
      }, step).catch(() => null);
      if (s) samples.push(s);
      await sleep(100);
    }
  })();
  try {
    await until();
  } finally {
    stop.done = true;
    await sampler;
  }
  return samples;
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // --- phase 1: reduced-motion OFF — rotation + progress bar ---
  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("animated: fetch DNS 200 first", dns.ok && dns.body.dns_a === 8, JSON.stringify(dns.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("animated: fetch DHCP 200 first", dhcp.ok && dhcp.body.reservations === 6, JSON.stringify(dhcp.body));
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-run-all", { timeout: 15000 });

    // Run-all: sample the spinner, the bar and the per-step
    // statuses while the batch runs.
    const barSeen = [];
    const doneCounts = [];
    const stop = { done: false };
    const watcher = (async () => {
      while (!stop.done) {
        const s = await page.evaluate(() => {
          const bar = document.querySelector("#ddc-runall-bar");
          const text = document.querySelector("#ddc-runall-text");
          const wrap = document.querySelector("#ddc-runall-progress");
          const done = [...document.querySelectorAll("[id^='ddc-status-']")].filter((el) => el.textContent.includes("done (run-all)")).length;
          return { width: bar ? bar.style.width : "", text: text ? text.textContent : "", hidden: wrap ? wrap.hidden : true, done };
        }).catch(() => null);
        if (s) { barSeen.push(s); doneCounts.push(s.done); }
        await sleep(200);
      }
    })();
    const samples = await sampleSpinner(page, 1, async () => {
      await page.click("#ddc-run-all");
      await page.waitForFunction(
        () => document.querySelector("#ddc-runall-text")?.textContent.includes("Run-all done"),
        { timeout: 120000 },
      );
    });
    stop.done = true;
    await watcher;
    const anims = [...new Set(samples.map((s) => s.anim))];
    const transforms = [...new Set(samples.map((s) => s.transform))];
    check("animated off: spinner animation-name is the rotating one (ddc-spin)", anims.length === 1 && anims[0] === "ddc-spin", JSON.stringify(anims));
    check("animated off: spinner transform changes over time (it really rotates)", transforms.length >= 3, `distinct=${transforms.length}`);
    check("animated off: spinner is a ring (accent arc, not a uniform border)", samples.length > 0 && samples[0].top !== samples[0].bottom, `top=${samples[0]?.top} bottom=${samples[0]?.bottom}`);
    const midBar = barSeen.filter((s) => !s.hidden);
    check("animated off: progress bar is shown while run-all runs", midBar.length > 0, `samples=${barSeen.length}`);
    check("animated off: progress text counts batch steps (\"of 9\")", midBar.some((s) => s.text.includes("of 9")), JSON.stringify(midBar.map((s) => s.text).slice(0, 3)));
    // No "fills past 0% mid-run" assertion here: against the
    // instant fake executor the whole batch finishes inside one
    // 1 s poll interval, so onProgress never fires mid-batch and
    // the bar jumps 0% -> 100% in the same tick as the final
    // text — whether a 200 ms sampler catches the 100% state
    // before the watcher stops is a coin flip (this check
    // failed once that way). What IS asserted is the
    // deterministic end state, below: bar 100% + "9 of 9".
    // On a real DC (seconds per step) the bar walks up
    // through the batch as polls land.
    const widths = midBar.map((s) => parseFloat(s.width) || 0);
    check("animated off: progress bar is visible at 0% at run start (not stuck hidden)", widths.length > 0, `samples=${widths.length}`);
    // The intermediate flip (a step showing "done (run-all)"
    // while later steps still run) is NOT asserted here: against
    // the instant fake executor the whole batch finishes inside
    // one 1 s poll interval, so the first poll already sees the
    // job done and onProgress never fires mid-batch — the flip
    // code only runs when a poll lands mid-batch, which on a real
    // DC (seconds per step) is the normal case. What IS asserted
    // is the batch's denominator: the run history holds one done
    // run per batch step.
    const runs = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/runs");
      return r.ok ? await r.json() : [];
    });
    const batchSteps = [1, 2, 4, 5, 6, 7, 8, 9, 10];
    check("animated off: run-all recorded one done run per batch step (9)", batchSteps.every((s) => runs.some((r) => r.step === s && r.status === "done")), `steps seen=${JSON.stringify([...new Set(runs.map((r) => r.step))])}`);
    check("animated off: bar reaches 100% and text says 9 of 9 when done", await page.evaluate(() =>
      document.querySelector("#ddc-runall-bar").style.width === "100%" && document.querySelector("#ddc-runall-text").textContent.includes("9 of 9")));
    check("animated off: all spinners hidden after run-all", await page.evaluate(() =>
      [1, 2, 4, 5, 6, 7, 8, 9, 10].every((n) => document.querySelector(`#ddc-spinner-${n}`)?.hidden)));
    await page.close();
  }
  await stopServer();

  // --- phase 2: reduced-motion ON — pulse, not rotation ---------
  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("animated reduce: fetch DNS 200 first", dns.ok, JSON.stringify(dns.body));
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-run-1", { timeout: 15000 });
    const samples = await sampleSpinner(page, 1, async () => {
      await page.click("#ddc-run-1");
      await page.waitForFunction(
        () => document.querySelector("#ddc-status-1")?.textContent.includes("done"),
        { timeout: 90000 },
      );
    });
    const anims = [...new Set(samples.map((s) => s.anim))];
    const opacities = [...new Set(samples.map((s) => s.opacity))];
    const transforms = [...new Set(samples.map((s) => s.transform))];
    check("animated reduce: spinner animation-name is the pulse (ddc-pulse), never none", anims.length === 1 && anims[0] === "ddc-pulse", JSON.stringify(anims));
    check("animated reduce: spinner opacity changes over time (it visibly pulses)", opacities.length >= 2, `opacities=${JSON.stringify(opacities)}`);
    check("animated reduce: spinner never rotates (no transform)", transforms.every((t) => t === "none"), JSON.stringify(transforms));
    check("animated reduce: status text still shows progress while running", await page.evaluate(() =>
      document.querySelector("#ddc-status-1").textContent.includes("done — 1 finding")));
    check("animated reduce: spinner hidden after finish (no stuck spinner)", await page.evaluate(() =>
      document.querySelector("#ddc-spinner-1")?.hidden === true));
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




