
// Real-browser test for the home Button Board (v0.0.45 rewrite).
//
// HISTORY: this file tested the `buttonboard_open_full_default`
// setting (v0.0.27 §7, v0.0.36 item 8): ON = one full grid in
// navbar order; OFF = a collapsed 12/6 subset behind a "Show
// all" <details>. v0.0.45 RETIRED the setting and the summary
// view entirely (Figa's ask): the home section rendered the
// FULL boards, GROUPED PER TREE with the tree name as the
// heading, through the same renderer as the /buttonboard
// page. v0.0.70 narrowed the HOME panel to ONE board (the
// DEFAULT_SITE_BOARD tree, or only Bookmarks when unset —
// this harness sets no variable); the /buttonboard page
// still shows every board. What this suite pins now:
//   * Boot A (the stored field absent): the home panel shows
//     ONLY the Bookmarks group, its tiles the tree's full top
//     level in the board's display order (stored order,
//     autosorted when the site setting is on — the seed ships
//     autosort on); the Administrative group, with the early
//     admin leaf inside it, is on the /buttonboard page; there
//     is no "Show all" details and no "Open full board" link.
//   * Boot B (the stored field explicitly FALSE): the board is
//     STILL full and grouped — the retired field is ignored —
//     and Manage's Site settings form no longer offers the
//     checkbox at all.
// The seed edits mirror buttonboard-modal.test.mjs §7: eight
// extra Bookmarks links (a board bigger than the old 12/6 cut)
// plus one Administrative LEAF inserted early (index 1).
//
// Run: node frontend/tests/buttonboard-fullscreen-default.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
// The board's display order for one tree: every non-divider
// top-level node (the page renderer does not filter in_navbar),
// autosorted by title when the site setting is on (the seed
// ships it on) — the same rule prepare_bb applies.
function expectedSection(d, nodes) {
  const items = (nodes || []).filter((n) => n.kind !== "divider");
  if (!d.site.autosort) return items.map((n) => n.title);
  // v0.0.67 autosort: leaf URLs first sorted, then folders
  // sorted (folder = children, or no URL and no widget).
  const isFolder = (n) => (n.children || []).length > 0 || (!n.kind || n.kind === "link") && !n.url && !n.widget_id;
  const byTitle = (a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase());
  return [...items.filter((n) => !isFolder(n)).sort(byTitle),
          ...items.filter(isFolder).sort(byTitle)].map((n) => n.title);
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
  }
  const sectionTiles = (key) => ev((k) => Array.from(document.querySelectorAll(`#panel-buttonboard [data-bb-section="${k}"] .bb-btn`))
    .filter((el) => el.checkVisibility())
    .map((el) => el.querySelector(".bb-btn-label")?.childNodes[0]?.textContent?.trim() ?? ""), key);

  // --- Boot A: stored field absent (the shipped default) --------
  const A = makeData(true);
  const expBm = expectedSection(A.d, A.d.tree.nodes);
  const expAd = expectedSection(A.d, A.d.admin_tree.nodes);
  const BASE_A = await startServer(A.DATA);
  try {
    await login(BASE_A);
    await page.goto(`${BASE_A}/`, { waitUntil: "domcontentloaded" });
    await sleep(1000);
    check("A: ButtonBoard panel is on the home screen", await ev(() => !!document.getElementById("panel-buttonboard")));
    const bm = await sectionTiles("bookmarks");
    const adHome = await sectionTiles("admin");
    check("A: Bookmarks group = the tree's full top level, in board order",
      JSON.stringify(bm) === JSON.stringify(expBm), `got=${JSON.stringify(bm)} want=${JSON.stringify(expBm)}`);
    check("A: home panel shows ONLY Bookmarks (v0.0.70, no env var)",
      adHome.length === 0 && await ev(() =>
        [...document.querySelectorAll("#panel-buttonboard .bb-section")].length === 1),
      JSON.stringify(adHome));
    check("A: Extra H (15th Bookmark) is visible with no click", bm.includes("Extra H"), JSON.stringify(bm));
    check("A: home group heading names the Bookmarks tree", await ev(() =>
      [...document.querySelectorAll("#panel-buttonboard .bb-section h2")].some((h) => h.textContent.includes("Bookmarks"))));
    // The Administrative group lives on the /buttonboard page.
    await page.goto(`${BASE_A}/buttonboard`, { waitUntil: "domcontentloaded" });
    await sleep(800);
    const ad = await ev(() => Array.from(document.querySelectorAll('.bb-page [data-bb-section="admin"] .bb-btn'))
      .filter((el) => el.checkVisibility())
      .map((el) => el.querySelector(".bb-btn-label")?.childNodes[0]?.textContent?.trim() ?? ""));
    check("A: Administrative group = the tree's full top level, in board order (/buttonboard page)",
      JSON.stringify(ad) === JSON.stringify(expAd), `got=${JSON.stringify(ad)} want=${JSON.stringify(expAd)}`);
    check("A: the early admin leaf sits inside the ADMIN group", ad.includes("ZZ Admin Leaf") && !bm.includes("ZZ Admin Leaf"), `ad=${JSON.stringify(ad)}`);
    check("A: /buttonboard group headings name the trees", await ev(() =>
      [...document.querySelectorAll(".bb-page .bb-section h2")].some((h) => h.textContent.includes("Bookmarks"))
      && [...document.querySelectorAll(".bb-page .bb-section h2")].some((h) => h.textContent.includes("Administrative"))));
    await page.goto(`${BASE_A}/`, { waitUntil: "domcontentloaded" });
    await sleep(800);
    check("A: no 'Show all' details and no 'Open full board' link", await ev(() =>
      !document.querySelector("#panel-buttonboard details.bb-home-more")
      && !document.querySelector('#panel-buttonboard a[href="/buttonboard"]')));
  } finally {
    stopServer();
    rmSync(A.DATA, { recursive: true, force: true });
  }

  // --- Boot B: stored field FALSE — retired, must be ignored ----
  const B = makeData(false);
  const BASE_B = await startServer(B.DATA);
  try {
    await login(BASE_B);
    await page.goto(`${BASE_B}/`, { waitUntil: "domcontentloaded" });
    await sleep(1000);
    const bmB = await sectionTiles("bookmarks");
    check("B: field=false changes nothing — Extra H still visible (full Bookmarks board)",
      bmB.includes("Extra H"), JSON.stringify(bmB));
    check("B: still only Bookmarks at home, still no 'Show all' control", await ev(() =>
      !!document.querySelector('#panel-buttonboard [data-bb-section="bookmarks"]')
      && !document.querySelector('#panel-buttonboard [data-bb-section="admin"]')
      && !document.querySelector("#panel-buttonboard details.bb-home-more")));
    await page.goto(`${BASE_B}/admin/tree`, { waitUntil: "domcontentloaded" });
    await sleep(500);
    check("B: Manage Site settings no longer offers the retired checkbox", await ev(() =>
      !document.querySelector('input[name="buttonboard_open_full_default"]')));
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


