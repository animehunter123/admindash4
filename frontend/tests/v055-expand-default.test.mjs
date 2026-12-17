// v0.0.55 (item 5) — "Expanded by default (left navbar)".
//
// Each tree/section has a setting (schema v31) that drives
// its initial collapsed/expanded state in LEFT-navbar mode.
// Defaults: Bookmarks open, Administrative closed, My
// Bookmarks closed — the previous behaviour, now a setting
// instead of a hardcoded special case (layout.rs renders
// `open` from `expand_by_default`). Top-nav mode never
// renders these details, so the setting cannot affect it.
//
// This suite drives the real UI:
//   * a fresh browser (no stored sidebar state) loads / as
//     admin: Bookmarks open, Administrative closed, My
//     Bookmarks closed;
//   * in Manage > Trees, the "Expanded by default" table
//     lists all three with those exact defaults;
//   * ticking Administrative + My Bookmarks and saving
//     makes both open on the next load (Bookmarks stays
//     open), and unticking Administrative again closes it;
//   * the change is stored (a fresh browser still sees it).
//
// Run: node frontend/tests/v055-expand-default.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v055-expand-"));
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
    try { const r = await fetch(`${BASE}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  const sidebarState = () => ev(() => {
    const state = {};
    document.querySelectorAll(".sidebar details[data-tree-id], .side-nav details[data-tree-id]").forEach((d) => {
      state[d.getAttribute("data-tree-id")] = d.open;
    });
    return state;
  });

  // Fresh browser, no stored sidebar state: the defaults.
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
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
  await sleep(700);
  const fresh = await sidebarState();
  check("fresh load: Bookmarks open", fresh.bookmarks === true, JSON.stringify(fresh));
  check("fresh load: Administrative closed", fresh.admin === false, JSON.stringify(fresh));
  check("fresh load: My Bookmarks closed", fresh["my-bookmarks"] === false, JSON.stringify(fresh));

  // The Manage table shows the same defaults.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const table = await ev(() => {
    const form = document.querySelector('form[action="/admin/trees/expand-defaults"]');
    if (!form) return null;
    const boxes = {};
    form.querySelectorAll('input[type="checkbox"][name^="expand_"]').forEach((b) => { boxes[b.name] = b.checked; });
    return { heading: form.textContent.includes("Expanded by default"), boxes };
  });
  check("Manage > Trees has the Expanded by default table", !!table?.heading, JSON.stringify(table));
  check("table defaults: Bookmarks ticked, others unticked",
    table?.boxes.expand_bookmarks === true && table?.boxes.expand_admin === false && table?.boxes["expand_my-bookmarks"] === false,
    JSON.stringify(table));

  // Tick Administrative + My Bookmarks, save (plain POST,
  // full reload back to #manage-tree).
  await page.evaluate(() => {
    const form = document.querySelector('form[action="/admin/trees/expand-defaults"]');
    form.querySelector('input[name="expand_admin"]').checked = true;
    form.querySelector('input[name="expand_my-bookmarks"]').checked = true;
  });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('form[action="/admin/trees/expand-defaults"] button[type="submit"]'),
  ]);
  await sleep(700);
  const afterSave = await sidebarState();
  // The save redirects to /admin/tree — the sidebar on that
  // page is the same left navbar, so read it there.
  check("after save: Administrative open", afterSave.admin === true, JSON.stringify(afterSave));
  check("after save: My Bookmarks open", afterSave["my-bookmarks"] === true, JSON.stringify(afterSave));
  check("after save: Bookmarks still open", afterSave.bookmarks === true, JSON.stringify(afterSave));

  // A fresh browser (no localStorage) still sees the stored
  // setting — it is server state, not browser state.
  // v0.0.64: a fresh CONTEXT (no cookies/localStorage) — a
  // second page in the same context is already logged in, so
  // /login redirects home and there is no username field (the
  // login form is no longer rendered into every page).
  const ctx2 = await browser.createBrowserContext();
  const page2 = await ctx2.newPage();
  await page2.setViewport({ width: 1440, height: 1000 });
  await page2.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page2.type('input[name="username"]', "admin");
  await page2.type('input[name="password"]', "admin");
  await Promise.all([
    page2.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page2.click('button[type="submit"], input[type="submit"]').catch(() => page2.keyboard.press("Enter")),
  ]);
  await page2.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const fresh2 = await page2.evaluate(() => {
    const state = {};
    document.querySelectorAll(".sidebar details[data-tree-id], .side-nav details[data-tree-id]").forEach((d) => {
      state[d.getAttribute("data-tree-id")] = d.open;
    });
    return state;
  });
  check("fresh browser: Administrative still open (server-stored)", fresh2.admin === true, JSON.stringify(fresh2));
  check("fresh browser: My Bookmarks still open (server-stored)", fresh2["my-bookmarks"] === true, JSON.stringify(fresh2));

  // Untick Administrative again: it closes on the next load.
  await page2.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await page2.evaluate(() => {
    const form = document.querySelector('form[action="/admin/trees/expand-defaults"]');
    form.querySelector('input[name="expand_admin"]').checked = false;
  });
  await Promise.all([
    page2.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page2.click('form[action="/admin/trees/expand-defaults"] button[type="submit"]'),
  ]);
  await sleep(700);
  const afterUntick = await page2.evaluate(() => {
    const state = {};
    document.querySelectorAll(".sidebar details[data-tree-id], .side-nav details[data-tree-id]").forEach((d) => {
      state[d.getAttribute("data-tree-id")] = d.open;
    });
    return state;
  });
  check("after untick: Administrative closed again", afterUntick.admin === false, JSON.stringify(afterUntick));
  check("after untick: My Bookmarks still open", afterUntick["my-bookmarks"] === true, JSON.stringify(afterUntick));
  await page2.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
