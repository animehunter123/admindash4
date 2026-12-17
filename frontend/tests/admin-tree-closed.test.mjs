

// Real-browser test for the Administrative tree closed by
// default (v0.0.34 §7).
//
// THE BUG: logged in as admin, the Administrative bookmarks tree
// in the navbar opened/expanded by default. Root cause: the
// server renders it `<details open>` (backend/src/layout.rs,
// the admin-tree section — NOT this worker's file), and the
// sidebar memory in app.ts (initSidebarMemory) let the server
// default stand on a first visit. The fix is in app.ts: the
// Administrative tree is forced closed on load UNLESS the user
// has explicitly opened it themselves since (a click on its
// summary records `eu_sidebar_admin_choice` in localStorage).
// The Bookmarks tree is untouched — it stays open by default
// (v0.0.6 §10).
//
// Harness: fresh profile, log in as admin, load home ->
// Administrative collapsed (aria-expanded=false on its toggle,
// children not visible), Bookmarks still open; clicking the
// Administrative header expands it normally, and it STAYS open
// on the next load (the explicit choice is remembered).
//
// Run: node frontend/tests/admin-tree-closed.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-admin-tree-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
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

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const treeState = (id) => ev((treeId) => {
    const d = document.querySelector(`details[data-tree-id="${treeId}"]`);
    if (!d) return { present: false };
    const toggle = d.querySelector(":scope > .tree-row > .tree-toggle, summary .tree-toggle");
    const list = d.querySelector(".side-bookmarks-list");
    return {
      present: true,
      open: d.open,
      aria: toggle?.getAttribute("aria-expanded") ?? null,
      listVisible: !!list && list.offsetParent !== null && d.open,
      rows: d.querySelectorAll(".side-bookmarks-list .tree-row").length,
    };
  }, id);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  // v0.0.63: Administrative + My Bookmarks start hidden from
  // navbar + buttonboard. This harness predates that and
  // assumes both visible, so tick them back on (both
  // switches) through the real Manage form endpoint.
  await page.evaluate(async () => {
    const body = new URLSearchParams({
      show_navbar_admin_present: "1", show_navbar_admin: "1",
      show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
      "show_navbar_my-bookmarks_present": "1", "show_navbar_my-bookmarks": "1",
      "show_buttonboard_my-bookmarks_present": "1", "show_buttonboard_my-bookmarks": "1",
    });
    await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  });

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(1000);
  const admin = await treeState("admin");
  check("admin tree: present in the sidebar", admin.present);
  check("admin tree: closed by default (details not open)", admin.open === false, JSON.stringify(admin));
  check("admin tree: children not visible", admin.listVisible === false, JSON.stringify(admin));
  const bookmarks = await treeState("bookmarks");
  check("bookmarks tree: still open by default (unchanged)", bookmarks.open === true, JSON.stringify(bookmarks));

  // Clicking the Administrative header still expands it normally.
  await page.evaluate(() => document.querySelector('details[data-tree-id="admin"] summary')?.click());
  await sleep(500);
  const adminOpen = await treeState("admin");
  check("admin tree: clicking the header expands it", adminOpen.open === true && adminOpen.listVisible === true, JSON.stringify(adminOpen));

  // And the explicit choice is remembered on the next load.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(1000);
  const adminAgain = await treeState("admin");
  check("admin tree: stays open on reload after the user opened it", adminAgain.open === true, JSON.stringify(adminAgain));

  // Collapsing it again sticks too.
  await page.evaluate(() => document.querySelector('details[data-tree-id="admin"] summary')?.click());
  await sleep(500);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(1000);
  const adminClosed = await treeState("admin");
  check("admin tree: stays closed on reload after the user closed it", adminClosed.open === false, JSON.stringify(adminClosed));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




