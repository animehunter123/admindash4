// Real-browser test for the home ButtonBoard fullscreen default
// (v0.0.36 item 8).
//
// CONTEXT (parent note): the `buttonboard_open_full_default`
// setting already existed (v0.0.27 §7, model.rs `default_true` —
// the seed ships without the field, so it already defaulted ON).
// What was still wrong with ON:
//   * the board was split into a 12/6 main grid plus an OPEN
//     <details> holding the rest, so a 13th Bookmark rendered
//     AFTER the Administrative tiles (and after the clones) — the
//     board's order was not the navbar's order;
//   * the whole Administrative tree was missing: every seed
//     Administrative top-level node is a folder, and the home
//     panel rendered no tile for an admin folder at all.
// AFTER: with the setting ON (the default) the home board IS the
// full board, in place — one grid, every tile, in exactly the
// navbar's order (Bookmarks, then Administrative, then clones,
// each in stored tree order) — no click, no <details>. The
// "Open full board" link stays and navigates to /buttonboard
// (folder drilling + Tag Editor live there), so it is not a dead
// control. With the setting OFF the old collapsed subset view
// (first 12 + 6, rest behind a closed "Show all (N more)")
// still works — that is how the collapsed state stays reachable.
//
// The seed needs a board bigger than the 12/6 cut to tell the
// orders apart (as in buttonboard-modal.test.mjs §7): eight
// extra Bookmarks links, plus one Administrative LEAF inserted
// early (index 1, so the old split put it before the 13th
// Bookmark in the DOM while the navbar puts it after all 15).
//
// Run: node frontend/tests/buttonboard-fullscreen-default.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Seed edits shared by both boots: top nav (deterministic navbar
// DOM), ButtonBoard on the home screen (seed ships homepage off),
// a board bigger than the 12/6 cut, and an early admin leaf.
function makeData(openFull) {
  const DATA = mkdtempSync(join(tmpdir(), "ad4-bb-fullscreen-"));
  const d = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  d.site.navbar_position = "top";
  if (openFull === false) d.site.buttonboard_open_full_default = false;
  const bb = d.apps.find((a) => a.id === "buttonboard");
  if (bb) bb.visibility.homepage = true;
  for (let i = 1; i <= 8; i++) {
    d.tree.nodes.push({
      id: `extra${i}`,
      kind: "link",
      title: `Extra ${"ABCDEFGH"[i - 1]}`,
      url: `https://example.com/extra-${i}`,
      new_window: true,
      in_navbar: true,
      in_cards: true,
      children: [],
    });
  }
  d.admin_tree.nodes.splice(1, 0, {
    id: "zz-ad-leaf",
    kind: "link",
    title: "ZZ Admin Leaf",
    url: "https://example.com/zz-ad-leaf",
    in_navbar: true,
    children: [],
  });
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d));
  return { DATA, d };
}
// The navbar's top-level order, from the seed data itself: stored
// tree order, non-dividers with in_navbar set — the same filter
// layout.rs renders the nav dropdowns with.
function expectedOrder(d) {
  const top = (nodes) => (nodes || [])
    .filter((n) => n.kind !== "divider" && n.in_navbar !== false)
    .map((n) => n.title);
  return [...top(d.tree.nodes), ...top(d.admin_tree.nodes)];
}

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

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

let server = null;
async function startServer(DATA) {
  const PORT = 10000 + Math.floor(Math.random() * 900);
  server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
  const BASE = `http://127.0.0.1:${PORT}`;
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return BASE;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
function stopServer() {
  try { server?.kill(); } catch {}
  server = null;
}

let browser;
try {
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  async function login(BASE) {
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await page.type('input[name="username"]', "admin");
    await page.type('input[name="password"]', "admin");
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      page.keyboard.press("Enter"),
    ]);
  }
  // Top-level navbar order: the Bookmarks + Administrative
  // dropdowns' direct rows, in DOM order (nested flyout rows are
  // inside .tree-flyout[aria-label$=" submenu"], not these).
  const navbarOrder = () => ev(() => Array.from(document.querySelectorAll(
    'nav.topnav div.tree-flyout[aria-label="Bookmarks menu"] > ul.tree-flyout-list > li.tree-node > div.tree-row span.tree-label,'
    + ' nav.topnav div.tree-flyout[aria-label="Administrative menu"] > ul.tree-flyout-list > li.tree-node > div.tree-row span.tree-label',
  )).map((el) => el.textContent.trim()));
  // Visible home-board tiles, in DOM order. The label's first
  // text node is the title (a live "new" badge, if any, is a
  // sibling span, not part of it).
  const homeTiles = () => ev(() => Array.from(document.querySelectorAll("#panel-buttonboard .bb-btn"))
    .filter((el) => el.checkVisibility())
    .map((el) => el.querySelector(".bb-btn-label")?.childNodes[0]?.textContent?.trim() ?? ""));
  // --- Server A: open-full ON (the shipped default) --------------
  const A = makeData(true);
  const expected = expectedOrder(A.d);
  const BASE_A = await startServer(A.DATA);
  try {
    await login(BASE_A);
    await page.goto(`${BASE_A}/`, { waitUntil: "domcontentloaded" });
    await sleep(1000);
    check("ON: ButtonBoard panel is on the home screen", await ev(() => !!document.getElementById("panel-buttonboard")));
    const nav = await navbarOrder();
    const home = await homeTiles();
    check("ON: navbar order matches the stored tree order", JSON.stringify(nav) === JSON.stringify(expected), `nav=${JSON.stringify(nav)} expected=${JSON.stringify(expected)}`);
    check("ON: home tiles match the navbar order exactly (no click)", JSON.stringify(home) === JSON.stringify(nav), `home=${JSON.stringify(home)} nav=${JSON.stringify(nav)}`);
    check("ON: all expected tiles are visible by default", home.length === expected.length, `${home.length} vs ${expected.length}`);
    check("ON: Extra H (15th Bookmark) is visible with no click", home.includes("Extra H"), JSON.stringify(home));
    check("ON: the early admin leaf sits after all 15 Bookmarks", home.indexOf("ZZ Admin Leaf") === 16, `index=${home.indexOf("ZZ Admin Leaf")} home=${JSON.stringify(home)}`);
    check("ON: no 'Show all' details in the full board", await ev(() => !document.querySelector("#panel-buttonboard details.bb-home-more")));
    // The "Open full board" link is a live navigation, not a dead
    // icon: clicking it lands on /buttonboard.
    check("ON: 'Open full board' link points at /buttonboard", await ev(() => document.querySelector("#panel-buttonboard .panel-head a.btn")?.getAttribute("href") === "/buttonboard"));
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      page.click("#panel-buttonboard .panel-head a.btn"),
    ]);
    check("ON: clicking 'Open full board' lands on /buttonboard", page.url().endsWith("/buttonboard") && (await ev(() => document.querySelector("h1")?.textContent === "Button Board")), page.url());
  } finally {
    stopServer();
    rmSync(A.DATA, { recursive: true, force: true });
  }

  // --- Server B: open-full OFF (collapsed state reachable) -------
  const B = makeData(false);
  const BASE_B = await startServer(B.DATA);
  try {
    await login(BASE_B);
    await page.goto(`${BASE_B}/`, { waitUntil: "domcontentloaded" });
    await sleep(1000);
    const homeOff = await homeTiles();
    check("OFF: Extra H (15th Bookmark) is hidden", !homeOff.includes("Extra H"), JSON.stringify(homeOff));
    check("OFF: Extra F and G are hidden too", !homeOff.includes("Extra F") && !homeOff.includes("Extra G"), JSON.stringify(homeOff));
    check("OFF: the first 12 Bookmarks still show", ["Extra A", "Extra B", "Extra C", "Extra D", "Extra E"].every((t) => homeOff.includes(t)), JSON.stringify(homeOff));
    check("OFF: the early admin leaf still shows (first 6 admin)", homeOff.includes("ZZ Admin Leaf"), JSON.stringify(homeOff));
    check("OFF: extras sit in a closed 'Show all' control", await ev(() => {
      const d = document.querySelector("#panel-buttonboard details.bb-home-more");
      return !!d && !d.open && (d.querySelector("summary")?.textContent ?? "").includes("Show all (5 more)");
    }), await ev(() => document.querySelector("#panel-buttonboard details.bb-home-more summary")?.textContent ?? "no details"));
    // The control works: expanding it reveals the hidden tiles.
    // (Expanded DOM order is the legacy split — main grid then
    // details grid — so only the SET is asserted here; exact
    // navbar order is the ON/default view's guarantee above.)
    await page.click("#panel-buttonboard details.bb-home-more summary");
    await sleep(400);
    const homeExpanded = await homeTiles();
    check("OFF: expanding 'Show all' reveals Extra H", homeExpanded.includes("Extra H"), JSON.stringify(homeExpanded));
    check("OFF: expanded board holds the same tile set", JSON.stringify([...homeExpanded].sort()) === JSON.stringify([...expectedOrder(B.d)].sort()), JSON.stringify(homeExpanded));
  } finally {
    stopServer();
    rmSync(B.DATA, { recursive: true, force: true });
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  stopServer();
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
