
// v0.0.53 (item 1) — Widgets page header, MessageBoard style.
//
// Figa: "move the Filter Widgets into the navbar top of the
// Widgets page. Look at the Messageboard page, see how it is
// concise and buttons at top, description/text after."
// The filter box used to be a JS-inserted row BELOW the
// panel head; it is now server-rendered inside the head's
// actions span (the board's header pattern), with the
// description (visibility banner) after the head.
//
// This suite drives the real UI:
//   * the filter input lives inside #panel-widgets
//     .panel-head (in its actions span), on the same row
//     band as the heading at desktop width, and before
//     #widget-list in DOM order;
//   * typing filters the rows and updates the count;
//     Esc clears and restores;
//   * the New-widget buttons share the head and still open
//     the form;
//   * the home page panel has NO filter box (page-only);
//   * 360px: controls wrap, no horizontal page overflow,
//     filter still usable.
//
// Run: node frontend/tests/v053-widgets-header.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v053-widgets-"));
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
  await page.setViewport({ width: 1920, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  async function login(user, pass) {
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
      const form = await page.waitForSelector('input[name="username"]', { timeout: 8000 }).catch(() => null);
      if (!form) continue;
      await page.type('input[name="username"]', user);
      await page.type('input[name="password"]', pass);
      await Promise.all([
        page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
        page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
      ]);
      await sleep(500);
      const who = await page.evaluate(() => document.querySelector(".side-user .who, .user-menu .who")?.textContent?.trim() ?? "");
      if (who === user) return;
    }
    throw new Error(`login failed for ${user}`);
  }
  await login("admin", "admin");

  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(600);

  // --- the filter lives in the top control bar ---
  const placement = await ev(() => {
    const input = document.getElementById("ad4-widget-search");
    const head = document.querySelector("#panel-widgets .panel-head");
    const list = document.getElementById("widget-list");
    if (!input || !head || !list) return null;
    const ir = input.getBoundingClientRect();
    const hr = head.getBoundingClientRect();
    const lr = list.getBoundingClientRect();
    return {
      inHead: head.contains(input),
      inActions: !!input.closest("#panel-widgets .panel-head .actions"),
      sameBand: ir.top >= hr.top - 2 && ir.bottom <= hr.bottom + 2,
      aboveList: ir.bottom <= lr.top + 2,
      beforeListDom: !!(input.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING),
      hasCount: !!document.getElementById("ad4-widget-search-count"),
      oldRowGone: !document.querySelector("#panel-widgets .ad4-page-search"),
    };
  });
  check("filter input is inside the panel head", placement?.inHead === true, JSON.stringify(placement));
  check("filter input sits in the head's actions span (board pattern)", placement?.inActions === true);
  check("filter is on the heading's row band at 1920", placement?.sameBand === true, JSON.stringify(placement));
  check("filter renders above the widget list", placement?.aboveList === true && placement?.beforeListDom === true);
  check("count element rides with the filter", placement?.hasCount === true);
  check("the old below-head filter row is gone", placement?.oldRowGone === true);

  // --- filtering still works ---
  const rowsBefore = await ev(() => [...document.querySelectorAll("#widget-list .widget-row")].filter((r) => r.style.display !== "none").length);
  check("seed widgets listed", rowsBefore >= 3, `rows=${rowsBefore}`);
  await page.click("#ad4-widget-search");
  await page.type("#ad4-widget-search", "plain");
  await sleep(300);
  const filtered = await ev(() => {
    const rows = [...document.querySelectorAll("#widget-list .widget-row")];
    const visible = rows.filter((r) => r.style.display !== "none");
    return {
      visible: visible.length,
      names: visible.map((r) => r.querySelector(".widget-name")?.textContent?.trim() ?? ""),
      count: document.getElementById("ad4-widget-search-count")?.textContent ?? "",
    };
  });
  check("typing filters to the matching widget", filtered.visible === 1 && /plain/i.test(filtered.names[0] ?? ""), JSON.stringify(filtered));
  check("count updates with the filter", filtered.count.length > 0, filtered.count);
  await page.keyboard.press("Escape");
  await sleep(300);
  const restored = await ev(() => [...document.querySelectorAll("#widget-list .widget-row")].filter((r) => r.style.display !== "none").length);
  check("Esc clears the filter and restores all rows", restored === rowsBefore, `${restored} vs ${rowsBefore}`);

  // --- the head's buttons still work ---
  await page.click('#panel-widgets .panel-head button[hx-get="/panels/widgets/new"]');
  await sleep(600);
  const formOpen = await ev(() => !!document.querySelector("#widget-form form"));
  check("New widget button in the head opens the form", formOpen === true);
  await ev(() => { const f = document.getElementById("widget-form"); if (f) f.innerHTML = ""; });

  // --- home panel stays filter-free ---
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const homeHas = await ev(() => !!document.getElementById("ad4-widget-search"));
  check("home page panel has no filter box", homeHas === false);

  // --- narrow width: wraps, no page overflow, still usable ---
  await page.setViewport({ width: 360, height: 800 });
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const narrow = await ev(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    inputVisible: (() => { const i = document.getElementById("ad4-widget-search"); if (!i) return false; const r = i.getBoundingClientRect(); return r.width > 80 && r.left >= -2 && r.right <= window.innerWidth + 2; })(),
  }));
  check("360px: no horizontal page overflow", narrow.overflow <= 2, `overflow=${narrow.overflow}`);
  check("360px: filter input visible and on-screen", narrow.inputVisible === true, JSON.stringify(narrow));
  await page.click("#ad4-widget-search");
  await page.type("#ad4-widget-search", "server");
  await sleep(300);
  const narrowFiltered = await ev(() => [...document.querySelectorAll("#widget-list .widget-row")].filter((r) => r.style.display !== "none").length);
  check("360px: filter still filters", narrowFiltered >= 1 && narrowFiltered < rowsBefore, `visible=${narrowFiltered}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


