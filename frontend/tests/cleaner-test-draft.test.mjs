

// DNS/DHCP Cleaner — draft-credentials test-connection regression
// (v0.0.31 item 4e: the v0.0.30 test-button fix, regression-proofed).
// End-to-end in real headless Chromium against the TEST-ONLY fake
// WinRM executor (AD4_CLEANER_FAKE_WINRM=1).
//
// The v0.0.30 bug: the Test button read ONLY the saved config, so
// credentials typed on the Step 0 form but never saved were
// invisible to the backend and the test failed. The fix: the Test
// button sends the draft form values, the backend tests WITH
// them, validates them BEFORE the WinRM call, and never persists
// them. This harness pins that end to end through the HTTP
// endpoint, both ways round:
//   * draft creds (typed, unsaved) → test OK (DNS and DHCP);
//   * a test never saves: the saved config still has no
//     credentials afterwards;
//   * missing username → 400 naming the Username field in
//     Step 0 · Connect; missing password → 400 naming Password;
//   * no credentials anywhere → 400 naming the Step 0 field,
//     never "Cleaner settings";
//   * the AD service account path with an empty AD account → 400
//     naming /admin/ad.
//
// The main dnsdhcp-cleaner.test.mjs harness also covers the draft
// path (its "test-connection with DRAFT creds" section); this one
// is the focused regression harness for it, so a future change to
// the test path has one small file to run.
//
// Run: node frontend/tests/cleaner-test-draft.test.mjs
//   (starts its own server on a random port and kills it)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { homedir } from "node:os";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-testdraft-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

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

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1", AD4_CLEANER_FAKE_WINRM: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // --- login as admin + master flag + apps row (as in the main harness) ---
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

  const testServer = (body) => page.evaluate(async (b) => {
    const r = await fetch("/dns-dhcp-cleaner/api/test-server", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b),
    });
    return { status: r.status, body: await r.text() };
  }, body);
  const savedCreds = () => page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    return c.creds;
  });

  // The saved config ships with NO credentials (the cleaner's
  // own username/password empty, AD service account NOT reused
  // by default since v0.0.35) — the starting point of the v0.0.30 bug.
  const sc0 = await savedCreds();
  check("saved config starts with no credentials", sc0.use_ad_service_account === false && sc0.username === "" && sc0.password === "", JSON.stringify(sc0));

  // --- no credentials anywhere → 400 naming the Step 0 field -----
  const noCreds = await testServer({ kind: "dns", server: "dc01.example.local" });
  check("no creds anywhere → 400", noCreds.status === 400, `got ${noCreds.status} ${noCreds.body.slice(0, 120)}`);
  check("no-creds error names Username in Step 0 · Connect", noCreds.body.includes("Username is empty") && noCreds.body.includes("Step 0 · Connect"), noCreds.body.slice(0, 160));
  check("no-creds error never says Cleaner settings", !noCreds.body.includes("Cleaner settings"), noCreds.body.slice(0, 160));

  // --- missing username / missing password, field by field --------
  const noUser = await testServer({ kind: "dns", server: "dc01.example.local", use_ad_service_account: false, username: "", password: "draft-password-1" });
  check("draft with no username → 400 naming Username", noUser.status === 400 && noUser.body.includes("Username is empty") && noUser.body.includes("Step 0 · Connect"), noUser.body.slice(0, 160));
  const noPass = await testServer({ kind: "dns", server: "dc01.example.local", use_ad_service_account: false, username: "testadmin@example.local", password: "" });
  check("draft with no password → 400 naming Password", noPass.status === 400 && noPass.body.includes("Password is empty") && noPass.body.includes("Step 0 · Connect"), noPass.body.slice(0, 160));

  // --- the AD service account path, empty in the seed --------------
  const noAd = await testServer({ kind: "dns", server: "dc01.example.local", use_ad_service_account: true });
  check("draft AD account (empty in the seed) → 400 naming /admin/ad", noAd.status === 400 && noAd.body.includes("/admin/ad") && noAd.body.includes("Step 0 · Connect"), noAd.body.slice(0, 200));

  // --- draft creds, unsaved, through the UI Test button ------------
  await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ddc-c-test-dns", { timeout: 15000 });
  await page.evaluate(() => {
    const setVal = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
    const useAd = document.querySelector("#ddc-c-use-ad");
    if (useAd.checked) { useAd.checked = false; useAd.dispatchEvent(new Event("change", { bubbles: true })); }
    setVal("#ddc-c-user", "testadmin@example.local");
    setVal("#ddc-c-pass", "draft-password-1");
  });
  await page.click("#ddc-c-test-dns");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-test-dns")?.textContent.startsWith("OK"),
    { timeout: 15000 },
  );
  check("UI Test DNS with DRAFT creds (unsaved) is OK", await page.evaluate(() => document.querySelector("#ddc-c-test-dns").textContent.includes("OK")));
  await page.click("#ddc-c-test-dhcp");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-test-dhcp")?.textContent.startsWith("OK"),
    { timeout: 15000 },
  );
  check("UI Test DHCP with DRAFT creds (unsaved) is OK", await page.evaluate(() => document.querySelector("#ddc-c-test-dhcp").textContent.includes("OK")));
  const sc1 = await savedCreds();
  check("a test does not save the draft credentials", sc1.use_ad_service_account === false && sc1.username === "" && sc1.password === "", JSON.stringify(sc1));

  // --- and the same draft creds through the API directly -----------
  const apiOk = await testServer({ kind: "dhcp", server: "dhcp01.example.local", use_ad_service_account: false, username: "testadmin@example.local", password: "draft-password-1" });
  check("API test DHCP with draft creds is ok", apiOk.status === 200 && JSON.parse(apiOk.body).ok === true, apiOk.body.slice(0, 160));

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  server.kill("SIGTERM");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




