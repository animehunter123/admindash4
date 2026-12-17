

// Real-browser test for the CopyPasta one-row subnav (v0.0.35).
//
// BUG (v0.0.34): #cp-subnav was TWO rows from first paint at
// 1440px (82.3px tall) and three rows at 360px with search open.
// ROOT CAUSE: app.css gave #cp-search-wrap `display: flex`, and
// author display beats the UA `[hidden] { display: none }`, so
// the wrap was ALWAYS a visible full-width second row
// (`flex: 1 1 100%`) even when "closed".
//
// FIX (v0.0.35): the search is a popover, not a subnav row. The
// magnifier sits right after the trash icon; #cp-search-wrap
// lives inside the button's .cp-nav-group (position: relative)
// as an absolutely-positioned panel (top calc(100% + 6px),
// right: 0, width min(420px, calc(100vw - 16px))), so it
// overlays the content below and never pushes or wraps the
// subnav — plus a `#cp-search-wrap[hidden] { display: none; }`
// reinforcement so hidden actually hides. All v0.0.34 search
// behaviour is kept: typing filters in place, Enter jumps to
// the first match, Esc clears + closes + refocuses the icon,
// clicking outside closes the panel, no `/` shortcut.
//
// LIMIT (pre-existing, not this fix): at ~360px the two
// .cp-nav-group blocks themselves wrap — the page is nav-left
// with a 64px rail, so the content column is only ~215px wide
// while the groups need ~957px (the page already scrolls
// horizontally there in v0.0.34). So at 360px this harness
// asserts the search adds NO row — same row count and height
// closed vs open — rather than a literal one row, which the
// groups alone cannot meet. At 1440px the subnav is exactly
// one row, closed and open.
//
// The seed ships no CopyPasta items, so the harness creates two
// notes through the UI first (as copypasta-search.test.mjs does).
//
// Run: node frontend/tests/copypasta-subnav-one-row.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cp-subnav-"));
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
  const visibleTitles = () => ev(() => Array.from(document.querySelectorAll(".cp-item"))
    .filter((c) => c.style.display !== "none").map((c) => c.dataset.cpTitle || ""));
  const countText = () => ev(() => document.getElementById("cp-search-count")?.textContent || "");
  // Subnav geometry: distinct tops of its direct children + height.
  // The search wrap is NOT a subnav child any more (it lives in
  // the button group), so it cannot add a row by construction.
  const subnavGeom = () => ev(() => {
    const s = document.getElementById("cp-subnav");
    const r = s.getBoundingClientRect();
    const tops = Array.from(s.children).map((c) => Math.round(c.getBoundingClientRect().top));
    return { height: Math.round(r.height * 10) / 10, rows: new Set(tops).size, tops };
  });
  // The content below the subnav must not move when the panel
  // opens — a popover overlays, a row would push it down.
  const contentTop = () => ev(() => Math.round(document.querySelector("#cp-list")?.getBoundingClientRect().top || 0));

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-new-btn", { timeout: 10000 });
  await sleep(800);

  // Create two notes through the UI.
  for (const text of ["alpha zebra note", "beta mango note"]) {
    await page.click("#cp-new-btn");
    await page.waitForSelector("#cp-new-modal:not([hidden])", { timeout: 5000 });
    await sleep(500);
    await page.type("#cp-new-content", text);
    await page.keyboard.down("Control");
    await page.keyboard.press("Enter");
    await page.keyboard.up("Control");
    await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
    await sleep(900);
  }
  check("setup: two notes created", (await visibleTitles()).length === 2, JSON.stringify(await visibleTitles()));

  // (1) Exactly one row at 1440px with search closed: both
  // .cp-nav-groups share one top, height is a single row (~43px,
  // was 82.3px), and the wrap is really hidden (display: none).
  const closed1440 = await subnavGeom();
  check("1440 closed: subnav is exactly one row", closed1440.rows === 1 && closed1440.height <= 50, JSON.stringify(closed1440));
  check("1440 closed: hidden wrap takes no space", await ev(() => {
    const w = document.getElementById("cp-search-wrap");
    return w.hidden && getComputedStyle(w).display === "none" && w.getBoundingClientRect().height === 0;
  }));

  // (2) At 360px the search adds NO row: same row count and
  // height closed vs open (see the LIMIT note above — the two
  // groups themselves wrap at this width, pre-existing).
  await page.setViewport({ width: 360, height: 800 });
  await sleep(500);
  const closed360 = await subnavGeom();
  await page.click("#cp-search-btn");
  await sleep(400);
  const open360 = await subnavGeom();
  check("360: opening search adds no row (same rows + height)", open360.rows === closed360.rows && open360.height === closed360.height, `closed ${JSON.stringify(closed360)} open ${JSON.stringify(open360)}`);
  check("360: open panel is absolutely positioned (out of flow)", await ev(() => getComputedStyle(document.getElementById("cp-search-wrap")).position === "absolute"));
  await page.keyboard.press("Escape");
  await sleep(400);
  await page.setViewport({ width: 1440, height: 900 });
  await sleep(500);

  // (3) The magnifier sits immediately after the trash icon in
  // DOM order: help, delete-all, search, view, Copy Recent, New Item.
  check("magnifier is immediately after the trash button", await ev(() => {
    const group = document.getElementById("cp-delete-all-btn")?.parentElement;
    // Buttons only: the search popover div is appended to the
    // same group (it is absolutely positioned, out of flow).
    const ids = Array.from(group?.querySelectorAll(":scope > button") || []).map((c) => c.id);
    return JSON.stringify(ids) === JSON.stringify(["cp-help-btn", "cp-delete-all-btn", "cp-search-btn", "cp-view-btn", "cp-copy-recent-btn", "cp-new-btn"]);
  }), await ev(() => JSON.stringify(Array.from(document.getElementById("cp-delete-all-btn")?.parentElement?.querySelectorAll(":scope > button") || []).map((c) => c.id))));

  // (4) Click the icon: the panel appears, is focused, the subnav
  // STILL one row at 1440px, and the content below does not move.
  const listTopBefore = await contentTop();
  await page.click("#cp-search-btn");
  await sleep(400);
  check("icon click: panel opens and its input is focused", await ev(() => !document.getElementById("cp-search-wrap")?.hidden && document.activeElement?.id === "cp-search-input"));
  const open1440 = await subnavGeom();
  check("1440 open: subnav still exactly one row", open1440.rows === 1 && open1440.height === closed1440.height, JSON.stringify(open1440));
  check("1440 open: content below does not move (overlay, not a row)", (await contentTop()) === listTopBefore, `${listTopBefore} -> ${await contentTop()}`);
  await page.setViewport({ width: 360, height: 800 });
  await sleep(500);
  const open360b = await subnavGeom();
  check("360 open: still no extra row vs closed", open360b.rows === closed360.rows && open360b.height === closed360.height, JSON.stringify(open360b));
  await page.setViewport({ width: 1440, height: 900 });
  await sleep(500);

  // (5) Typing filters as before (count text + visible cards).
  await page.type("#cp-search-input", "mango");
  await sleep(400);
  check("search 'mango': only 'beta mango note' shows", JSON.stringify(await visibleTitles()) === JSON.stringify(["beta mango note"]), JSON.stringify(await visibleTitles()));
  check("search 'mango': count reads '1 of 2 items'", (await countText()) === "1 of 2 items", await countText());

  // (6) Esc: panel closes, query cleared, list restored, focus
  // back on the icon button, subnav back to one row.
  await page.keyboard.press("Escape");
  await sleep(400);
  check("Esc: panel closes, query cleared, both notes back", await ev(() => document.getElementById("cp-search-wrap")?.hidden === true && document.getElementById("cp-search-input")?.value === "") && (await visibleTitles()).length === 2, JSON.stringify(await visibleTitles()));
  check("Esc: focus returns to the icon button", await ev(() => document.activeElement?.id === "cp-search-btn"));
  const afterEsc = await subnavGeom();
  check("Esc: subnav back to one row", afterEsc.rows === 1 && afterEsc.height === closed1440.height, JSON.stringify(afterEsc));

  // (7) Enter with a match jumps to the first match.
  await page.click("#cp-search-btn");
  await sleep(400);
  await page.type("#cp-search-input", "mango");
  await sleep(400);
  await page.keyboard.press("Enter");
  await sleep(400);
  check("Enter: the match is selected and highlighted", await ev(() => { const c = document.querySelector(".cp-item.cp-selected"); return !!c && c.classList.contains("ad4-search-hit") && (c.dataset.cpTitle || "").includes("mango"); }));

  // (8) Clicking outside the panel closes it and clears the query.
  // Click the intro paragraph's left edge — well outside the
  // right-anchored popover — not a card (clicking a card opens
  // it) and not the title (clicking it refreshes the page).
  const outside = await ev(() => {
    const p = document.querySelector("main p.muted");
    const r = p.getBoundingClientRect();
    return { x: r.left + 10, y: r.top + r.height / 2 };
  });
  await page.mouse.click(outside.x, outside.y);
  await sleep(400);
  check("outside click: panel closes and both notes are back", await ev(() => document.getElementById("cp-search-wrap")?.hidden === true && document.getElementById("cp-search-input")?.value === "") && (await visibleTitles()).length === 2, JSON.stringify(await visibleTitles()));

  // (9) The other subnavs did not regress: board, widgets and
  // kanban toolbars (.panel-head) still render one row at 1440px.
  // (The change is #cp-* scoped, so this is a smoke check.)
  await page.setViewport({ width: 1440, height: 900 });
  for (const [path, label] of [["/", "board"], ["/widgets", "widgets"], ["/kanban", "kanban"]]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await sleep(800);
    const head = await ev(() => {
      const h = document.querySelector(".panel-head");
      if (!h) return null;
      // Single-row height (~40px), not exact child tops: the
      // heading and the actions span sit ~6px apart on one flex
      // line (baseline alignment), which is not a wrap — a real
      // wrap would make the toolbar ~70px tall.
      return { height: Math.round(h.getBoundingClientRect().height) };
    });
    check(`${label}: toolbar still one row`, !!head && head.height <= 50, JSON.stringify(head));
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




