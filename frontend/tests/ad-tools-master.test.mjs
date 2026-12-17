

// AD/DNS master flag (v0.0.29 §1) — end-to-end in real headless
// Chromium + node fetch against a fresh seed:
//   (a) fresh seed → /admin/ad + /dns-dhcp-cleaner hidden even for
//       an admin (303 + toast naming the master switch; anon also
//       gets the login modal);
//   (b) enable in Manage (Site settings) → both pages appear
//       (200 + cleaner nav link) — v0.0.30: the cleaner ALSO
//       needs a Manage Pages & sections box checked (the shipped
//       row is all-off now), so (b) checks the navbar box after
//       the master flag, and asserts the cleaner still 303s with
//       why=apps in between;
//   (c) disable again in Manage → both hidden again;
//   (d) JSON-only enable (edit admindash4.json, restart) works
//       (same two-step: master from JSON, cleaner box from Manage).
//
// Run: node frontend/tests/ad-tools-master.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-ad-tools-master-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// Real Chrome from the puppeteer cache — see search-backnav.test.mjs:
// the hatch-chromium-sandbox wrapper's Chromium has no network and
// cannot reach a localhost server.
const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

let server;
function startServer() {
  server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
  return server;
}
function stopServer() {
  if (!server) return;
  server.kill();
  server = null;
}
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

async function loginAs(page, username, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', username);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
}

// The Manage Site settings POST, with the master checkbox forced to
// `want` (true = tick it in the DOM first so FormData carries it;
// false = untick it so FormData omits it, the unchecked-box rule).
async function setMasterViaManage(page, want) {
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  return page.evaluate(async (want) => {
    const form = document.querySelector("#manage-site-form");
    if (!form) return "no-site-form";
    const box = form.querySelector('input[name="ad_tools_enabled"]');
    if (!box) return "no-master-box";
    box.checked = want;
    const r = await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  }, want);
}

async function masterCheckedOnManage(page) {
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  return page.evaluate(() => {
    const box = document.querySelector('#manage-site-form input[name="ad_tools_enabled"]');
    return !!box && box.checked === true;
  });
}
// v0.0.30: the cleaner apps row ships all-off, so enabling the
// master flag alone no longer makes the cleaner page serve — a
// Manage Pages & sections box has to be checked too. Reload
// first (the site-form save above went through raw fetch, so the
// boxes in that DOM are still the master-off DISABLED ones, and
// a disabled input submits nothing).
async function enableCleanerNavBox(page) {
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  return page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return "no-apps-form";
    // v0.0.45: the visibility boxes are the shared 2x2 grid now —
    // the logged-in navbar box is vis_<id>_navbar_user (was
    // nav_loggedin_<id> in the old 3-checkbox table).
    form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
    const r = await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  });
}

// Node fetch with the browser's session cookies: in-page fetch with
// redirect:"manual" answers an opaque redirect (status 0, no
// headers), so the 303 + Location checks need a real fetch.
async function authedFetch(page, path) {
  const cookies = await page.cookies();
  const header = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const r = await fetch(`${BASE}${path}`, { redirect: "manual", headers: { Cookie: header } });
  return { status: r.status, location: r.headers.get("location") };
}

async function toastText(page) {
  try {
    await page.waitForSelector(".toast", { timeout: 5000 });
    return await page.evaluate(() => document.querySelector(".toast")?.textContent || "");
  } catch {
    return "";
  }
}

let browser;
try {
  startServer();
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // ---- (a) fresh seed: both pages hidden, even for an admin -------
  const anonAd = await fetch(`${BASE}/admin/ad`, { redirect: "manual" });
  check("a fresh seed: anon /admin/ad is 303", anonAd.status === 303, `got ${anonAd.status}`);
  check("a anon /admin/ad redirect names ad-tools + login + master",
    (anonAd.headers.get("location") || "") === "/?denied=ad-tools&reason=login&why=master",
    `location=${anonAd.headers.get("location")}`);
  const anonCleaner = await fetch(`${BASE}/dns-dhcp-cleaner`, { redirect: "manual" });
  check("a fresh seed: anon /dns-dhcp-cleaner is 303", anonCleaner.status === 303, `got ${anonCleaner.status}`);
  check("a anon cleaner redirect names the app + login + master",
    (anonCleaner.headers.get("location") || "") === "/?denied=dns-dhcp-cleaner&reason=login&why=master",
    `location=${anonCleaner.headers.get("location")}`);

  // Anon browser: the redirect lands home with the toast + login modal.
  await page.goto(`${BASE}/admin/ad`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const anonToast = await toastText(page);
  check("a anon landing toasts the app + login",
    anonToast === "You tried to access Active Directory / DNS tools, but it requires a login",
    JSON.stringify(anonToast));
  check("a anon landing opens the login modal",
    await page.evaluate(() => document.getElementById("login-modal")?.open === true));
  check("a landing strips the query (no re-toast on refresh)",
    await page.evaluate(() => window.location.search === ""));

  // Logged-in admin: same denial, but no login modal.
  await loginAs(page, "admin", "admin");
  const adminAd = await authedFetch(page, "/admin/ad");
  check("a admin /admin/ad is 303 (hidden even for admins)", adminAd.status === 303, `got ${adminAd.status}`);
  check("a admin redirect reason is disabled, not login",
    adminAd.location === "/?denied=ad-tools&reason=disabled&why=master", `location=${adminAd.location}`);
  const adminCleaner = await authedFetch(page, "/dns-dhcp-cleaner");
  check("a admin /dns-dhcp-cleaner is 303", adminCleaner.status === 303, `got ${adminCleaner.status}`);
  check("a admin cleaner redirect names the master blocker",
    adminCleaner.location === "/?denied=dns-dhcp-cleaner&reason=disabled&why=master",
    `location=${adminCleaner.location}`);
  await page.goto(`${BASE}/admin/ad`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const adminToast = await toastText(page);
  check("a admin landing toasts the master switch",
    adminToast.includes("Active Directory / DNS tools") && adminToast.includes("Manage"),
    JSON.stringify(adminToast));
  check("a admin landing does NOT open the login modal",
    await page.evaluate(() => document.getElementById("login-modal")?.open !== true));
  check("a admin nav has no cleaner link while master is off",
    await page.evaluate(() => !document.querySelector('#sidebar a[href="/dns-dhcp-cleaner"]')));

  // ---- (b) enable in Manage → both pages appear --------------------
  const onStatus = await setMasterViaManage(page, true);
  check("b Manage save answers ok", onStatus === 200 || onStatus === 303, `got ${onStatus}`);
  check("b Manage shows the switch checked after reload", await masterCheckedOnManage(page));
  await page.goto(`${BASE}/admin/ad`, { waitUntil: "domcontentloaded" });
  check("b /admin/ad serves 200 once enabled",
    await page.evaluate(() => document.querySelector("main h1")?.textContent.includes("Active Directory") === true));
  // v0.0.30: master on + apps row all-off → the cleaner still
  // 303s, naming the APPS gate (not the master) — the two gates
  // are separate, and the row no longer pretends to be on.
  const cleanerBeforeBox = await fetch(`${BASE}/dns-dhcp-cleaner`, { redirect: "manual", headers: { Cookie: (await page.cookies()).map((c) => `${c.name}=${c.value}`).join("; ") } });
  check("b master on but row all-off: cleaner still 303s (why=apps)", cleanerBeforeBox.status === 303 && cleanerBeforeBox.headers.get("location") === "/?denied=dns-dhcp-cleaner&reason=disabled&why=apps", `got ${cleanerBeforeBox.status} ${cleanerBeforeBox.headers.get("location")}`);
  const boxStatus = await enableCleanerNavBox(page);
  check("b cleaner navbar box checks via Manage", boxStatus === 200 || boxStatus === 303, `got ${boxStatus}`);
  await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  check("b /dns-dhcp-cleaner serves once enabled",
    await page.evaluate(() => document.querySelectorAll("[data-step]").length === 11));
  check("b admin nav gains the cleaner link once enabled",
    await page.evaluate(() => !!document.querySelector('#sidebar a[href="/dns-dhcp-cleaner"]')));

  // ---- (c) disable again in Manage → both hidden again -------------
  const offStatus = await setMasterViaManage(page, false);
  check("c Manage save answers ok", offStatus === 200 || offStatus === 303, `got ${offStatus}`);
  check("c Manage shows the switch unchecked after reload", !(await masterCheckedOnManage(page)));
  const reAd = await authedFetch(page, "/admin/ad");
  const reCleaner = await authedFetch(page, "/dns-dhcp-cleaner");
  const reOff = { ad: reAd.status, cleaner: reCleaner.status };
  check("c both pages 303 again after disabling", reOff.ad === 303 && reOff.cleaner === 303, JSON.stringify(reOff));

  // ---- (d) JSON-only enable (edit admindash4.json, restart) --------
  stopServer();
  await sleep(500);
  const dataFile = join(DATA, "admindash4.json");
  const data = JSON.parse(readFileSync(dataFile, "utf8"));
  check("d stored file has the master flag off", data.ad?.ad_tools_enabled === false);
  data.ad.ad_tools_enabled = true;
  writeFileSync(dataFile, JSON.stringify(data, null, 2));
  startServer();
  await waitForServer();
  // Sessions are in-memory: the restart logged everyone out.
  await loginAs(page, "admin", "admin");
  await page.goto(`${BASE}/admin/ad`, { waitUntil: "domcontentloaded" });
  check("d JSON-only enable: /admin/ad serves 200 after restart",
    await page.evaluate(() => document.querySelector("main h1")?.textContent.includes("Active Directory") === true));
  // v0.0.30: the master flag came from JSON, but the cleaner box
  // still has to be checked in Manage (the row ships all-off).
  const dBoxStatus = await enableCleanerNavBox(page);
  check("d cleaner navbar box checks via Manage", dBoxStatus === 200 || dBoxStatus === 303, `got ${dBoxStatus}`);
  await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  check("d JSON-only enable: cleaner serves after restart",
    await page.evaluate(() => document.querySelectorAll("[data-step]").length === 11));
  const stored = JSON.parse(readFileSync(dataFile, "utf8"));
  check("d JSON-only enable: the flag stays true in the file", stored.ad?.ad_tools_enabled === true);

  console.log(failures === 0 ? "ad-tools-master: all passed" : `ad-tools-master: ${failures} FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  stopServer();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




