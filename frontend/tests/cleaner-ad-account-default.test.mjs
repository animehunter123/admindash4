

// DNS/DHCP Cleaner — AD service account default is UNCHECKED
// (v0.0.35). End-to-end in real headless Chromium against the
// TEST-ONLY fake WinRM executor (AD4_CLEANER_FAKE_WINRM=1).
//
// v0.0.35 changes the default of `creds.use_ad_service_account`
// from true to false: a fresh install (and any data file that
// never saved creds) now uses the cleaner's OWN typed
// username/password, and the "Use the AD service account from
// /admin/ad" box starts UNCHECKED in both places it is rendered
// (Step 0 · Connect and Settings — both read the same saved
// setting). Stored values are NEVER silently rewritten, so this
// harness pins all three data cases by booting, stopping the
// server, hand-editing data/admindash4.json, and booting again:
//   (1) fresh boot → unchecked in both places;
//   (2) v0.0.34-style data with NO `creds` key → unchecked after boot;
//   (3) v0.0.34-style data with `creds.use_ad_service_account:
//       true` explicitly saved → STAYS checked;
//   (4) Test with the box unchecked + empty creds → the existing
//       field-specific 400 ("Username is empty — enter it in
//       Step 0 · Connect"), not a crash or a silent fallback to
//       the service account;
//   (5) Test with the box checked (+ a saved AD service account)
//       → the service-account path still works (OK with empty
//       override fields, which proves the AD account was used).
// Also: saving with the box unchecked persists false (the
// browser never sends an unchecked checkbox, but the save posts
// the whole config JSON with the boolean explicit, so false
// must round-trip through /dns-dhcp-cleaner/api/config).
//
// Run: node frontend/tests/cleaner-ad-account-default.test.mjs
//   (starts its own server on a random port and kills it)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-addefault-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_FILE = join(DATA, "admindash4.json");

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

let server = null;
async function startServer() {
  server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1", AD4_CLEANER_FAKE_WINRM: "1" },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
async function stopServer() {
  if (!server) return;
  server.kill("SIGTERM");
  await sleep(800);
  server = null;
}
function editDataFile(mutator) {
  const v = JSON.parse(readFileSync(DATA_FILE, "utf8"));
  mutator(v);
  writeFileSync(DATA_FILE, JSON.stringify(v, null, 2));
}

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const login = async () => {
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await page.type('input[name="username"]', "admin");
    await page.type('input[name="password"]', "admin");
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      page.keyboard.press("Enter"),
    ]);
  };
  // Master flag + apps row (as in cleaner-test-draft.test.mjs).
  // Only needed on the fresh boot — both survive in the data file.
  const enableGates = async () => {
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
  };
  const openCleaner = async () => {
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-c-use-ad", { timeout: 15000 });
    await page.waitForFunction(
      () => document.querySelectorAll("#ddc-settings input[type=checkbox]").length > 0,
      { timeout: 15000 },
    );
  };
  // The checkbox state in BOTH rendered places + the saved API value.
  // The Settings box has no id: it is the checkbox inside the label
  // whose text names the AD service account.
  const checkboxStates = () => page.evaluate(async () => {
    const step0 = document.querySelector("#ddc-c-use-ad")?.checked;
    const settingsBox = Array.from(document.querySelectorAll("#ddc-settings input[type=checkbox]"))
      .find((el) => el.closest("label")?.textContent.includes("Use the AD service account"));
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    return { step0, settings: settingsBox?.checked, api: c.creds.use_ad_service_account };
  });
  const testServer = (body) => page.evaluate(async (b) => {
    const r = await fetch("/dns-dhcp-cleaner/api/test-server", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b),
    });
    return { status: r.status, body: await r.text() };
  }, body);

  // === (1) fresh boot → unchecked in both places ==============
  await startServer();
  await login();
  await enableGates();
  await openCleaner();
  const fresh = await checkboxStates();
  check("fresh boot: Step 0 checkbox UNCHECKED", fresh.step0 === false, JSON.stringify(fresh));
  check("fresh boot: Settings checkbox UNCHECKED", fresh.settings === false, JSON.stringify(fresh));
  check("fresh boot: saved config use_ad_service_account is false", fresh.api === false, JSON.stringify(fresh));

  // --- saving with the box unchecked persists false ------------
  await page.click("#ddc-c-save");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-save-msg")?.textContent.startsWith("Saved"),
    { timeout: 15000 },
  );
  const afterSave = await checkboxStates();
  check("save with box unchecked persists false", afterSave.api === false && afterSave.step0 === false && afterSave.settings === false, JSON.stringify(afterSave));

  // --- (4) Test, box unchecked + empty creds → field 400 -------
  await page.click("#ddc-c-test-dns");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-test-dns")?.textContent.startsWith("Failed"),
    { timeout: 15000 },
  );
  const failedText = await page.evaluate(() => document.querySelector("#ddc-c-test-dns").textContent);
  check("UI Test (unchecked, empty creds) names Username in Step 0 · Connect", failedText.includes("Username is empty") && failedText.includes("Step 0 · Connect"), failedText.slice(0, 160));
  const noCreds = await testServer({ kind: "dns", server: "dc01.example.local" });
  check("API Test (saved config, no creds) → 400", noCreds.status === 400, `got ${noCreds.status} ${noCreds.body.slice(0, 120)}`);
  check("API 400 names Username in Step 0 · Connect, never the service account", noCreds.body.includes("Username is empty") && noCreds.body.includes("Step 0 · Connect") && !noCreds.body.includes("AD service account"), noCreds.body.slice(0, 200));

  // --- (5) Test, box checked → service-account path still works -
  // Save an AD service account first (the /admin/ad form), then
  // check the Step 0 box and test with the override fields empty:
  // OK proves the AD account was used, not the empty override.
  const adSaved = await page.evaluate(async () => {
    const body = new URLSearchParams({
      domain: "example.local", username: "svc@example.local", password: "svc-pass-1",
      enabled: "on", cleaner_enabled: "on",
    });
    const r = await fetch("/admin/ad", { method: "POST", body });
    return r.status;
  });
  check("AD service account saved via /admin/ad", adSaved === 200, `got ${adSaved}`);
  await openCleaner();
  await page.evaluate(() => {
    const useAd = document.querySelector("#ddc-c-use-ad");
    if (!useAd.checked) { useAd.checked = true; useAd.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  await page.click("#ddc-c-test-dns");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-test-dns")?.textContent.startsWith("OK"),
    { timeout: 15000 },
  );
  check("UI Test (box checked, AD account saved) is OK", await page.evaluate(() => document.querySelector("#ddc-c-test-dns").textContent.includes("OK")));
  const adApi = await testServer({ kind: "dhcp", server: "dhcp01.example.local", use_ad_service_account: true });
  check("API Test (box checked, AD account saved) is ok", adApi.status === 200 && JSON.parse(adApi.body).ok === true, adApi.body.slice(0, 160));

  // === (2) v0.0.34-style data, NO creds key → unchecked ========
  // Uncheck + save first so the stored value is false, then strip
  // the whole creds key: a file that never saved creds at all.
  await openCleaner();
  await page.evaluate(() => {
    const useAd = document.querySelector("#ddc-c-use-ad");
    if (useAd.checked) { useAd.checked = false; useAd.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  await page.click("#ddc-c-save");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-save-msg")?.textContent.startsWith("Saved"),
    { timeout: 15000 },
  );
  await stopServer();
  editDataFile((v) => { delete v.dns_dhcp.creds; });
  await startServer();
  await login();
  await openCleaner();
  const noCredsKey = await checkboxStates();
  check("no creds key: Step 0 checkbox UNCHECKED", noCredsKey.step0 === false, JSON.stringify(noCredsKey));
  check("no creds key: Settings checkbox UNCHECKED", noCredsKey.settings === false, JSON.stringify(noCredsKey));
  check("no creds key: saved config reads false (serde default)", noCredsKey.api === false, JSON.stringify(noCredsKey));

  // === (3) v0.0.34-style data, creds true saved → STAYS checked
  await stopServer();
  editDataFile((v) => { v.dns_dhcp.creds = { use_ad_service_account: true, username: "", password: "" }; });
  await startServer();
  await login();
  await openCleaner();
  const savedTrue = await checkboxStates();
  check("explicitly saved true: Step 0 checkbox STAYS CHECKED", savedTrue.step0 === true, JSON.stringify(savedTrue));
  check("explicitly saved true: Settings checkbox STAYS CHECKED", savedTrue.settings === true, JSON.stringify(savedTrue));
  check("explicitly saved true: saved config still true (never rewritten)", savedTrue.api === true, JSON.stringify(savedTrue));

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  await stopServer();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




