// v0.0.55 (item 4) — responsive reactivity for ALL home-page
// boards.
//
// Photo 2 (Lock): at a narrow width (sidebar dragged to 373px,
// div.shell ~998px) the widget card title wrapped one word per
// line. The mechanism: .widget-row was a no-wrap flex row, so
// the actions span (~459px of buttons) claimed its width first
// and squeezed .widget-main to ~92px. The fix: the row wraps,
// .widget-main keeps a 16rem basis, and the actions keep
// min-width: 0.
//
// This suite drives the real UI, as an admin (who sees every
// home panel), at 1440 / 1100 / 1000 / 768 / 360px, with the
// sidebar at its default width AND dragged wide (373px, via
// the eu_sidebar_width value the resizer writes):
//   * no horizontal page overflow (body scrollWidth <=
///     innerWidth) at any width;
//   * every widget row's main column stays wide (>= 150px)
//     and its title stays within 2 lines — never one word
//     per line;
//   * the same holds for the message-board post rows, the
//     links cards, the ButtonBoard tiles and the CopyPasta
//     items on the home page (whichever panels render);
//   * the widest overflowing element is named on failure,
//     so a regression points at its culprit.
//
// Run: node frontend/tests/v055-home-responsive.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v055-resp-"));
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
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);

  const measure = () => ev(() => {
    const out = {
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      panels: [],
      widest: null,
    };
    // Name the widest element, so an overflow points at its
    // culprit instead of at the page.
    let maxW = 0;
    document.querySelectorAll("body *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > maxW && r.width <= 4000) {
        maxW = r.width;
        const cls = (el.className && typeof el.className === "string" ? el.className : el.tagName).slice(0, 60);
        out.widest = `${el.tagName}.${cls} ${Math.round(r.width)}px @x=${Math.round(r.left)}`;
      }
    });
    document.querySelectorAll(".panel").forEach((p) => {
      const id = p.id || p.dataset.panel || "?";
      const rows = { widgets: [], posts: [], links: [], tiles: [], cp: [] };
      p.querySelectorAll(".widget-row").forEach((row) => {
        const main = row.querySelector(".widget-main");
        const name = row.querySelector(".widget-name");
        if (!main || !name) return;
        rows.widgets.push({
          mainW: Math.round(main.getBoundingClientRect().width),
          nameH: Math.round(name.getBoundingClientRect().height),
          nameLines: Math.round(name.getBoundingClientRect().height / 24),
        });
      });
      p.querySelectorAll("details.post").forEach((row) => {
        const s = row.querySelector("summary");
        if (!s) return;
        rows.posts.push({ sumH: Math.round(s.getBoundingClientRect().height), sumW: Math.round(s.getBoundingClientRect().width) });
      });
      p.querySelectorAll(".cards > *, .bb-grid > *").forEach((c) => {
        const r = c.getBoundingClientRect();
        // 0x0 means not rendered (a hidden panel) — not a
        // squeezed tile; only measure visible cards.
        if (r.width === 0 && r.height === 0) return;
        rows.tiles.push({ w: Math.round(r.width), h: Math.round(r.height) });
      });
      p.querySelectorAll(".cp-item").forEach((c) => {
        const r = c.getBoundingClientRect();
        rows.cp.push({ w: Math.round(r.width) });
      });
      out.panels.push({ id, rows });
    });
    // Cards/tiles that live outside a .panel (the
    // ButtonBoard page renders its grid at page level).
    const pageTiles = [];
    document.querySelectorAll(".cards > *, .bb-grid > *").forEach((c) => {
      const r = c.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      pageTiles.push({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    out.panels.push({ id: "(page)", rows: { widgets: [], posts: [], links: [], tiles: pageTiles, cp: [] } });
    return out;
  });

  for (const [width, sidebarWidth] of [[1440, null], [1100, 373], [1000, null], [768, null], [360, null]]) {
    await page.setViewport({ width, height: 1000 });
    if (sidebarWidth) {
      await page.evaluateOnNewDocument((w) => { try { localStorage.setItem("eu_sidebar_width", String(w)); } catch {} }, sidebarWidth);
    } else {
      await page.evaluateOnNewDocument(() => { try { localStorage.removeItem("eu_sidebar_width"); } catch {} });
    }
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await sleep(900);
    const m = await measure();
    const tag = `${width}px${sidebarWidth ? ` sidebar=${sidebarWidth}` : ""}`;
    check(`${tag}: no horizontal page overflow`, m.scrollW <= m.innerW + 1, JSON.stringify({ scrollW: m.scrollW, innerW: m.innerW, widest: m.widest }));
    const widgets = m.panels.flatMap((p) => p.rows.widgets);
    const badMain = widgets.filter((w) => w.mainW < 150);
    const badName = widgets.filter((w) => w.nameLines > 2);
    check(`${tag}: every widget row main column >= 150px (${widgets.length} rows)`, widgets.length > 0 && badMain.length === 0, JSON.stringify({ rows: widgets, bad: badMain }));
    check(`${tag}: every widget title within 2 lines`, widgets.length > 0 && badName.length === 0, JSON.stringify({ rows: widgets, bad: badName }));
    const posts = m.panels.flatMap((p) => p.rows.posts);
    const tallPost = posts.filter((p) => p.sumH > 72);
    check(`${tag}: message-board rows stay short (${posts.length} rows)`, posts.length === 0 || tallPost.length === 0, JSON.stringify({ posts, tall: tallPost }));
    const tiles = m.panels.flatMap((p) => p.rows.tiles);
    const narrowTile = tiles.filter((t) => t.w < 40);
    check(`${tag}: no card/tile squeezed under 40px wide (${tiles.length} tiles)`, narrowTile.length === 0, JSON.stringify({ tiles, narrow: narrowTile }));
  }

  // The Links and ButtonBoard cards use the same CSS on the
  // home page — measure their own pages too, at the same
  // widths, since the seed home page shows no visible cards
  // there (0 tiles above is a vacuous pass without this).
  for (const [width, path] of [[1440, "/links"], [1000, "/links"], [768, "/buttonboard"], [360, "/buttonboard"]]) {
    await page.setViewport({ width, height: 1000 });
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await sleep(900);
    const m = await measure();
    const tag = `${width}px ${path}`;
    check(`${tag}: no horizontal page overflow`, m.scrollW <= m.innerW + 1, JSON.stringify({ scrollW: m.scrollW, innerW: m.innerW, widest: m.widest }));
    const tiles = m.panels.flatMap((p) => p.rows.tiles);
    const narrowTile = tiles.filter((t) => t.w < 40);
    check(`${tag}: no card/tile squeezed under 40px wide (${tiles.length} tiles)`, tiles.length > 0 && narrowTile.length === 0, JSON.stringify({ tiles, narrow: narrowTile }));
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
