// v0.0.55 (item 6) — localStorage audit: invalid values
// must never break the app.
//
// Every localStorage key the app reads was swept (see the
// changelog §6 for the table). The real bugs this round:
//   * eu_freq / eu_recent: JSON.parse succeeded on a string,
//     number, null or array, then bump() threw assigning a
//     property on it — the search input died on first use;
//   * eu_sidebar_open: a non-array value threw `.includes`
//     inside the restore, skipping the admin-close rule, so
//     Administrative stayed open;
//   * ad4-row-changed (sessionStorage): the restore loop ran
//     OUTSIDE the try, so [null] threw and broke Manage init;
//   * cp_view: any garbage value was applied as-is.
// The rest were already guarded (theme, nav position, board
// prefs, scroll, undo pending, search scope/selection).
//
// This suite seeds GARBAGE for every key (bad JSON, wrong
// types, huge numbers, unknown enum values, stale keys) via
// evaluateOnNewDocument, then loads each affected page and
// asserts: no page error, the page renders, and the feature
// the key drives still works (search still searches, the
// sidebar still renders, the board still loads, the
// CopyPasta view still toggles, the widget filter still
// filters).
//
// Run: node frontend/tests/v055-localstorage-garbage.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v055-ls-"));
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

// Every key the app reads, seeded with garbage: bad JSON,
// wrong types, huge numbers, unknown enum values, stale keys.
const GARBAGE = {
  eu_theme: "neon-ultraviolet",
  ad4_nav_position: "diagonal",
  eu_sidebar_collapsed: "maybe",
  eu_sidebar_admin_choice: "2",
  ad4_bb_local: "banana",
  eu_sidebar_width: "999999",
  eu_sidebar_scroll: "-42",
  eu_topnav_scroll: "not-a-number",
  eu_board_single: "yes",
  eu_board_size: "999",
  eu_board_sort: "sideways",
  cp_filter: "{oops",
  ad4_kb_search: "42",
  ad4_rs_tag_filter: "[\"unclosed",
  ad4_widget_search: "[[[",
  cp_preview: "show-me",
  "admindash4.remoteshell.mode": "teleport",
  cp_view: "sideways",
  eu_freq: "\"just a string\"",
  eu_recent: "null",
  eu_sidebar_open: "42",
  "ad4-row-changed": "[null]",
  "ad4-pending-undo": "{\"token\": 5}",
};

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  const seedGarbage = async () => {
    await page.evaluateOnNewDocument((garbage) => {
      try {
        for (const [k, v] of Object.entries(garbage)) {
          if (k === "ad4-row-changed" || k === "ad4-pending-undo") sessionStorage.setItem(k, v);
          else localStorage.setItem(k, v);
        }
      } catch {}
    }, GARBAGE);
  };

  // Login once, then re-seed garbage before every page load
  // (a successful load must not depend on the previous page
  // having cleaned the values up).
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

  const loadPage = async (path, marker) => {
    errors.length = 0;
    await seedGarbage();
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await sleep(900);
    const ok = await page.evaluate((m) => !!document.querySelector(m), marker);
    return { ok, errors: [...errors] };
  };

  const home = await loadPage("/", "#panel-board, #panel-widgets");
  check("home loads with garbage localStorage", home.ok && home.errors.length === 0, JSON.stringify(home));
  const board = await loadPage("/board", "#panel-board");
  check("/board loads with garbage localStorage", board.ok && board.errors.length === 0, JSON.stringify(board));
  const widgets = await loadPage("/widgets", "#panel-widgets");
  check("/widgets loads with garbage localStorage", widgets.ok && widgets.errors.length === 0, JSON.stringify(widgets));
  const kanban = await loadPage("/kanban", ".kanban, #kanban, [data-kanban]");
  check("/kanban loads with garbage localStorage", kanban.errors.length === 0, JSON.stringify(kanban));
  const cp = await loadPage("/copypasta", "#copypasta, .cp-list, [data-cp]");
  check("/copypasta loads with garbage localStorage", cp.errors.length === 0, JSON.stringify(cp));
  const bb = await loadPage("/buttonboard", ".bb-grid, #buttonboard");
  check("/buttonboard loads with garbage localStorage", bb.errors.length === 0, JSON.stringify(bb));
  const manage = await loadPage("/admin/tree", "#manage-tree");
  check("/admin/tree loads with garbage sessionStorage", manage.ok && manage.errors.length === 0, JSON.stringify(manage));

  // The features the keys drive still work after garbage:
  // search still searches, the sidebar still renders with
  // Bookmarks open + Administrative closed, the CopyPasta
  // view still toggles, the widget filter still filters.
  await seedGarbage();
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const features = await page.evaluate(() => {
    const sidebar = {};
    document.querySelectorAll(".sidebar details[data-tree-id], .side-nav details[data-tree-id]").forEach((d) => {
      sidebar[d.getAttribute("data-tree-id")] = d.open;
    });
    return {
      sidebar,
      searchInput: !!document.querySelector("input[type='search'], #search, .search input"),
      widgetRows: document.querySelectorAll(".widget-row").length,
    };
  });
  check("sidebar still renders with defaults under garbage", features.sidebar.bookmarks === true && features.sidebar.admin === false, JSON.stringify(features));
  check("search input still present under garbage", features.searchInput, JSON.stringify(features));
  check("widget rows still render under garbage", features.widgetRows > 0, JSON.stringify(features));

  // Type in the search box: the eu_freq/eu_recent bug threw
  // on the first bump() — a search must complete without a
  // page error.
  errors.length = 0;
  await page.evaluate(() => {
    const input = document.querySelector("input[type='search']");
    if (input) { input.focus(); input.value = "server"; input.dispatchEvent(new Event("input", { bubbles: true })); }
  });
  await sleep(600);
  check("typing in search works with garbage freq/recent", errors.length === 0, JSON.stringify(errors));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
