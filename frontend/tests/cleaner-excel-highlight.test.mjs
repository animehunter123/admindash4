

// DNS/DHCP Cleaner — Excel backup highlight (v0.0.33, item 4a).
// End-to-end in real headless Chromium against the TEST-ONLY fake
// WinRM executor (AD4_CLEANER_FAKE_WINRM=1):
//
//   * before any test/save/fetch the "Download Excel backup
//     (.xlsx)" button has no attention highlight and no badge;
//   * after Test DNS + Test DHCP pass AND the settings are saved
//     AND the baseline is fetched, the button pulses (computed
//     animation-name ddc-excel-pulse, non-none box-shadow) and
//     the "★ Save this first" badge shows;
//   * after the file is downloaded the highlight stops (class
//     gone, badge hidden, label restored);
//   * under reduced motion the highlight is a STATIC glow
//     (animation-name none) with the same badge — the emphasis
//     does not depend on motion.
//
// Run: node frontend/tests/cleaner-excel-highlight.test.mjs
//   (starts its own servers on random ports and kills them)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readdirSync } from "node:fs";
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
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-xlhl-"));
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

async function highlightState(page) {
  return page.evaluate(() => {
    const btn = document.querySelector("#ddc-excel-download");
    const badge = document.querySelector("#ddc-excel-attention");
    if (!btn || !badge) return null;
    const cs = getComputedStyle(btn);
    return {
      highlighted: btn.classList.contains("ddc-excel-attention"),
      badgeHidden: badge.hidden,
      badgeText: badge.textContent,
      label: btn.textContent,
      anim: cs.animationName,
      shadow: cs.boxShadow,
      border: cs.borderTopColor,
    };
  });
}

// Test DNS + Test DHCP via the Step 0 buttons, save, then fetch
// DNS + DHCP via the Fetch buttons — the full UI path Lock takes.
async function testSaveFetch(page) {
  await page.waitForSelector("#ddc-c-test-dns", { timeout: 15000 });
  await page.click("#ddc-c-test-dns");
  await page.waitForFunction(() => document.querySelector("#ddc-c-test-dns")?.textContent.includes("OK —"), { timeout: 30000 });
  await page.click("#ddc-c-test-dhcp");
  await page.waitForFunction(() => document.querySelector("#ddc-c-test-dhcp")?.textContent.includes("OK —"), { timeout: 30000 });
  await page.click("#ddc-c-save");
  await page.waitForFunction(() => document.querySelector("#ddc-c-save-msg")?.textContent.includes("Saved ✓"), { timeout: 30000 });
  await page.click("#ddc-fetch-dns");
  await page.waitForFunction(() => document.querySelector("#ddc-fetch-dns-status")?.textContent.includes("Fetched ✓"), { timeout: 30000 });
  await page.click("#ddc-fetch-dhcp");
  await page.waitForFunction(() => document.querySelector("#ddc-fetch-dhcp-status")?.textContent.includes("Fetched ✓"), { timeout: 30000 });
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // --- phase 1: reduced-motion OFF — pulse, then stops ----------
  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-excel-download", { timeout: 15000 });

    const before = await highlightState(page);
    check("excel-highlight: no highlight before tests/save/fetch", before && !before.highlighted && before.badgeHidden, JSON.stringify(before));

    await testSaveFetch(page);
    const after = await highlightState(page);
    check("excel-highlight: button highlighted after tests pass + save + fetch", after && after.highlighted, JSON.stringify(after));
    check("excel-highlight: badge visible with \"★ Save this first\"", after && !after.badgeHidden && after.badgeText.includes("Save this first"), JSON.stringify(after));
    check("excel-highlight: button label carries the message", after && after.label.includes("Save this first"), JSON.stringify(after));
    check("excel-highlight: pulsing animation (ddc-excel-pulse)", after && after.anim === "ddc-excel-pulse", JSON.stringify(after));
    check("excel-highlight: glow box-shadow is non-none", after && after.shadow !== "none", JSON.stringify(after));

    // Download it (real browser download into a temp dir) — the
    // highlight must stop once the file is in hand.
    const dlDir = mkdtempSync(join(tmpdir(), "ad4-xlhl-dl-"));
    const cdp = await page.createCDPSession();
    await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir });
    await page.click("#ddc-excel-download");
    await page.waitForFunction(() => document.querySelector("#ddc-excel-status")?.textContent.includes("downloaded ✓"), { timeout: 30000 });
    for (let i = 0; i < 50 && readdirSync(dlDir).length === 0; i++) await sleep(200);
    check("excel-highlight: the .xlsx actually downloaded", readdirSync(dlDir).some((f) => f.endsWith(".xlsx")), JSON.stringify(readdirSync(dlDir)));
    const done = await highlightState(page);
    check("excel-highlight: highlight stops after the download", done && !done.highlighted && done.badgeHidden, JSON.stringify(done));
    // v0.0.34 — the button is the Phase 1 button now; the label
    // restores to the Phase 1 label (not the bare v0.0.33 text).
    check("excel-highlight: button label restored after the download", done && done.label === "Phase 1: Before starting — Download Excel backup (.xlsx)", JSON.stringify(done));
    rmSync(dlDir, { recursive: true, force: true });
    await page.close();
  }
  await stopServer();

  // --- phase 2: reduced-motion ON — static glow + same badge ----
  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await loginAndEnable(page);
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-excel-download", { timeout: 15000 });
    await testSaveFetch(page);
    const after = await highlightState(page);
    check("excel-highlight reduce: button highlighted after tests pass + save + fetch", after && after.highlighted, JSON.stringify(after));
    check("excel-highlight reduce: badge visible with \"★ Save this first\"", after && !after.badgeHidden && after.badgeText.includes("Save this first"), JSON.stringify(after));
    check("excel-highlight reduce: NO animation (static highlight)", after && after.anim === "none", JSON.stringify(after));
    check("excel-highlight reduce: static glow box-shadow still non-none", after && after.shadow !== "none", JSON.stringify(after));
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




