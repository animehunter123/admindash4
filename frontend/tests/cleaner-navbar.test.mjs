

// DNS/DHCP Cleaner navbar visibility (v0.0.30) — end-to-end in
// real headless Chromium against the TEST-ONLY fake WinRM executor
// (AD4_CLEANER_FAKE_WINRM=1).
//
// The v0.0.29 bug Lock reported: he checked "Shown on Navbar (with
// Logon)" for the cleaner in Manage and it never appeared in the
// left navbar nor the top navbar, while unchecking ButtonBoard and
// others hid/unhid them fine. REPRODUCED before the fix (see the
// v0.0.30 patch notes): on a fresh install the apps row shipped
// navbar_logged_in: true while the master flag shipped OFF, so the
// row *claimed* to be on while layout::nav_apps' master-flag
// filter hid the link from BOTH navs — the checkbox looked broken.
// A second dead switch rode along: the cleaner was not in the
// home-panels registry, so its "Shown on Homepage" box changed
// nothing on home either.
//
// The fix, pinned here:
//   * the shipped row is ALL OFF (seed + store default + schema
//     append + default_visibility arm) — hidden until an admin
//     checks a box, exactly like the other apps;
//   * with the master flag on, each of the three boxes does what
//     it says (homepage → home section, navbar anon → anon nav,
//     navbar logged-in → logged-in nav), in BOTH nav modes;
//   * with the master flag off, the cleaner's three boxes render
//     DISABLED with a note pointing at the Site-settings master
//     switch, and saving the table then preserves the stored row
//     (it must not zero it).
//
// Run: node frontend/tests/cleaner-navbar.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { homedir } from "node:os";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-navbar-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see search-backnav.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM. The copy
// is byte-identical; only the path differs. It lives under
// ~/.cache (big overlay disk), not /tmp: /tmp is a 512M tmpfs and
// a 167MB binary copy there filled it mid-run.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// Real Chrome from the puppeteer cache reaches localhost; the
// hatch-chromium-sandbox wrapper's Chromium cannot (see
// search-backnav.test.mjs).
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

// The cleaner nav link is asserted in the page itself, scoped to
// a NAV container — #sidebar (left mode) or nav.topnav (top mode,
// restored from its template by app.ts). Both render from the
// same server list (layout::nav_apps), so the two can never
// disagree — these selectors assert the link is actually in the
// nav either way. (An unscoped a[href] selector would ALSO match
// the home panel's own "Open the cleaner" link — that false
// positive is what the first run of this harness tripped on.)
// The home section is [data-panel='dns-dhcp-cleaner'].

async function setMaster(page, on) {
  return page.evaluate(async (want) => {
    const form = document.querySelector("#manage-site-form");
    if (!form) return "no-site-form";
    form.querySelector('input[name="ad_tools_enabled"]').checked = want;
    const r = await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  }, on);
}

// Set the cleaner's Manage visibility boxes to the given values and
// save the table the way the UI does (fetch POST of the whole
// form, so every other app's row is sent too).
async function setCleanerBoxes(page, { home, anon, loggedIn }) {
  return page.evaluate(async ({ home, anon, loggedIn }) => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return "no-apps-form";
    const box = (name) => form.querySelector(`input[name="${name}"]`);
    // v0.0.45: the boxes are the shared 2x2 grid (vis_<id>_<slot>);
    // the old single "home" flag maps to BOTH homepage audiences.
    if (home !== undefined) {
      box("vis_dns-dhcp-cleaner_homepage_anon").checked = home;
      box("vis_dns-dhcp-cleaner_homepage_user").checked = home;
    }
    if (anon !== undefined) box("vis_dns-dhcp-cleaner_navbar_anon").checked = anon;
    if (loggedIn !== undefined) box("vis_dns-dhcp-cleaner_navbar_user").checked = loggedIn;
    const r = await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  }, { home, anon, loggedIn });
}

function savedRow() {
  const seed = JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
  return seed.apps.find((a) => a.id === "dns-dhcp-cleaner").visibility;
}

// Switch nav mode the way a user does: the #nav-toggle button
// (app.ts applyNavPosition moves the top bar in/out + swaps the
// body class, no reload).
async function setNavMode(page, mode) {
  await page.evaluate((want) => {
    const isTop = document.body.classList.contains("nav-top");
    if ((want === "top") !== isTop) document.querySelector("#nav-toggle")?.click();
  }, mode);
  await sleep(400);
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // --- fresh seed: the row is ALL OFF and the master is OFF ------
  const fresh = JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
  check("fresh seed ships the cleaner row all-off", JSON.stringify(fresh.apps.find((a) => a.id === "dns-dhcp-cleaner").visibility) === JSON.stringify({ homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: false }), JSON.stringify(fresh.apps.find((a) => a.id === "dns-dhcp-cleaner").visibility));
  check("fresh seed ships the master flag off", fresh.ad?.ad_tools_enabled === false);

  // --- login as admin ----------------------------------------------
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // --- master OFF: the boxes are disabled + the row is kept -------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  check("master off: cleaner homepage box is disabled", await page.evaluate(() => document.querySelector('input[name="vis_dns-dhcp-cleaner_homepage_anon"]').disabled));
  check("master off: cleaner navbar-anon box is disabled", await page.evaluate(() => document.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_anon"]').disabled));
  check("master off: cleaner navbar-logged-in box is disabled", await page.evaluate(() => document.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').disabled));
  check("master off: the row says why (master switch note)", await page.evaluate(() => {
    const row = document.querySelector('tr[data-app-row="dns-dhcp-cleaner"]');
    return !!row && row.textContent.includes("Master switch is off") && row.textContent.includes("Active Directory / DNS tools");
  }));
  // Saving the table while the boxes are disabled must NOT zero
  // the stored row (disabled inputs submit nothing — the server
  // preserves the row instead).
  await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  });
  check("master off: saving the table preserves the stored row", JSON.stringify(savedRow()) === JSON.stringify({ homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: false }), JSON.stringify(savedRow()));
  // And the (all-off) cleaner is in neither nav while the master
  // is off — nor on home.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  check("master off + all-off: no cleaner link in the nav", await page.evaluate(() => !document.querySelector("#sidebar a[href='/dns-dhcp-cleaner'], nav.topnav a[href='/dns-dhcp-cleaner']")));
  check("master off + all-off: no cleaner section on home", await page.evaluate(() => !document.querySelector("[data-panel='dns-dhcp-cleaner']")));

  // --- master ON, still all-off: still hidden everywhere ---------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  const masterStatus = await setMaster(page, true);
  check("master enables via Manage Site settings", masterStatus === 200 || masterStatus === 303, `got ${masterStatus}`);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  check("master on: cleaner boxes are enabled again", await page.evaluate(() => !document.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').disabled));
  check("master on: the master-off note is gone", await page.evaluate(() => {
    const row = document.querySelector('tr[data-app-row="dns-dhcp-cleaner"]');
    return !!row && !row.textContent.includes("Master switch is off");
  }));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  // v0.0.45 graying rule: an all-off app's row stays VISIBLE to
  // an admin — grayed (.nav-hidden) — so it can be found and
  // re-enabled; audiences whose navbar slot is off never get
  // the row at all (the anon checks below cover that side).
  check("master on + all-off: cleaner row present for admin, GRAYED (shown nowhere)", await page.evaluate(() => !!document.querySelector("#sidebar a[href='/dns-dhcp-cleaner'].nav-hidden")));
  check("master on + all-off: still no cleaner section on home", await page.evaluate(() => !document.querySelector("[data-panel='dns-dhcp-cleaner']")));

  // --- check navbar-logged-in: left nav AND top nav --------------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  check("checking navbar-logged-in saves", (await setCleanerBoxes(page, { loggedIn: true })) === 200);
  check("saved row has navbar_logged_in on, others off", JSON.stringify(savedRow()) === JSON.stringify({ homepage_anon: false, homepage_user: false, navbar_anon: false, navbar_logged_in: true }), JSON.stringify(savedRow()));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  check("left nav shows the cleaner link (logged in)", await page.evaluate(() => !!document.querySelector("#sidebar a[href='/dns-dhcp-cleaner']")));
  check("home still has no cleaner section (homepage off)", await page.evaluate(() => !document.querySelector("[data-panel='dns-dhcp-cleaner']")));
  await setNavMode(page, "top");
  check("top nav shows the cleaner link (logged in)", await page.evaluate(() => !!document.querySelector("nav.topnav a[href='/dns-dhcp-cleaner']")));
  await setNavMode(page, "left");
  check("back to left nav: cleaner link still there", await page.evaluate(() => !!document.querySelector("#sidebar a[href='/dns-dhcp-cleaner']")));

  // --- uncheck it again: the link goes in both modes --------------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  check("unchecking navbar-logged-in saves", (await setCleanerBoxes(page, { loggedIn: false })) === 200);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  check("left nav: cleaner row GRAYED for admin after uncheck (all four off)", await page.evaluate(() => !!document.querySelector("#sidebar a[href='/dns-dhcp-cleaner'].nav-hidden")));
  await setNavMode(page, "top");
  check("top nav: cleaner row GRAYED for admin after uncheck", await page.evaluate(() => !!document.querySelector("nav.topnav a[href='/dns-dhcp-cleaner'].nav-hidden")));
  await setNavMode(page, "left");

  // --- check homepage: the home section appears --------------------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  check("checking homepage saves", (await setCleanerBoxes(page, { home: true })) === 200);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  check("home shows the cleaner section (homepage on)", await page.evaluate(() => !!document.querySelector("[data-panel='dns-dhcp-cleaner']")));
  check("home section links to the cleaner page", await page.evaluate(() => !!document.querySelector("[data-panel='dns-dhcp-cleaner'] a[href='/dns-dhcp-cleaner']")));
  check("nav still hides it (navbar boxes off)", await page.evaluate(() => !document.querySelector("#sidebar a[href='/dns-dhcp-cleaner'], nav.topnav a[href='/dns-dhcp-cleaner']")));
  await setNavMode(page, "top");
  check("top nav still hides it (navbar boxes off)", await page.evaluate(() => !document.querySelector("#sidebar a[href='/dns-dhcp-cleaner'], nav.topnav a[href='/dns-dhcp-cleaner']")));
  await setNavMode(page, "left");

  // --- check navbar-anon: an anonymous visitor sees it ------------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  check("checking navbar-anon saves", (await setCleanerBoxes(page, { home: false, anon: true })) === 200);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  check("home section is gone again (homepage off)", await page.evaluate(() => !document.querySelector("[data-panel='dns-dhcp-cleaner']")));
  const anonCtx = await browser.createBrowserContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.setViewport({ width: 1440, height: 900 });
  await anonPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  check("anon visitor sees the cleaner link (navbar-anon on)", await anonPage.evaluate(() => !!document.querySelector("#sidebar a[href='/dns-dhcp-cleaner']")));
  await setNavMode(anonPage, "top");
  check("anon visitor sees it in top nav too", await anonPage.evaluate(() => !!document.querySelector("nav.topnav a[href='/dns-dhcp-cleaner']")));
  await anonCtx.close();
  // Uncheck anon again so the logged-in checks below are clean.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await setCleanerBoxes(page, { anon: false, loggedIn: true });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  check("logged-in nav shows it again (navbar-logged-in on)", await page.evaluate(() => !!document.querySelector("#sidebar a[href='/dns-dhcp-cleaner']")));

  // --- other apps are unaffected (the audit) -----------------------
  // ButtonBoard uncheck/re-check still hides/unhides it — the
  // disease was cleaner-only (the master-flag filter is the only
  // extra nav filter in layout::nav_apps).
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    form.querySelector('input[name="vis_buttonboard_navbar_user"]').checked = false;
    await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  // v0.0.45: that was buttonboard's LAST box on (its seed row is
  // homepage off / navbar-anon off), so the admin keeps the row
  // — grayed, per the all-off rule — instead of losing it.
  check("ButtonBoard grays for admin when its last box is unchecked", await page.evaluate(() => !!document.querySelector("#sidebar a[href='/buttonboard'].nav-hidden")));
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    form.querySelector('input[name="vis_buttonboard_navbar_user"]').checked = true;
    // v0.0.49 RULE CHANGE: grayed ⟺ BOTH logged-out boxes off —
    // re-checking the logged-in box ALONE no longer un-grays
    // (the v0.0.45 assertion here expected exactly that). A
    // logged-out box must come back on too; navbar_anon is the
    // one this flow restores alongside it.
    form.querySelector('input[name="vis_buttonboard_navbar_anon"]').checked = true;
    await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  check("ButtonBoard returns (normal color) when a logged-out box is re-checked [v0.0.49 rule]", await page.evaluate(() => { const a = document.querySelector("#sidebar a[href='/buttonboard']"); return !!a && !a.classList.contains("nav-hidden"); }));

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




