
// v0.0.53 (item 5) — iframe view maximised.
//
// Figa loves the iframe feature; now the /open/{id} view
// gets a subnav bar on top (Back // title + URL // Open in
// new tab, refusal note as the subnav's second line) and
// the iframe fills ALL remaining main-area space — full
// width, full height to the viewport bottom. The page
// itself never scrolls (the framed site scrolls inside the
// iframe) and the site footer is omitted in this focused
// view. Measured in Chromium, in BOTH nav modes:
//   * iframe bottom within a few px of the viewport bottom;
//   * iframe width == main area width;
//   * subnav above the iframe with all three elements;
//   * refusal note present and visible;
//   * no page scrollbar (a scroll attempt goes nowhere);
//   * no footer element; navbar still present;
//   * Back returns to the page we came from.
//
// Run: node frontend/tests/v053-frame-fullheight.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v053-frame-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const TARGET = `${BASE}/help`;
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
  await page.setViewport({ width: 1600, height: 1000 });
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
  async function clickCenter(sel) {
    const box = await ev((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    if (!box) return false;
    await page.mouse.move(box.x, box.y, { steps: 5 });
    await page.mouse.click(box.x, box.y);
    await sleep(500);
    return true;
  }
  await login("admin", "admin");

  // Create an iframe-mode node via the Manage editor.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await clickCenter('#tree button[hx-get^="/admin/nodes/new"]');
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 6000 });
  await page.select('#modal form[data-node-form] select[name="kind"]', "link");
  await sleep(150);
  await page.click('#modal input[name="title"]', { clickCount: 3 });
  await page.type('#modal input[name="title"]', "FullFrame01");
  await page.click('#modal input[name="url"]');
  await page.type('#modal input[name="url"]', TARGET);
  await page.click('#modal input[name="open_in_iframe"]');
  await page.click('#modal form[data-node-form] button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 6000 }).catch(() => {});
  await sleep(600);

  // Open it from the sidebar (left mode), from the home page
  // so Back has somewhere real to return to.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const opened = await clickCenter('.tree-row a[href^="/open/"]');
  check("iframe node row found in the sidebar", opened === true);
  await page.waitForFunction(() => location.pathname.startsWith("/open/"), { timeout: 6000 }).catch(() => {});
  await sleep(800);

  async function assertFrameGeometry(mode) {
    const m = await ev(() => {
      const f = document.querySelector("iframe.frame-view");
      const main = document.querySelector("main.frame-main");
      const head = document.querySelector(".frame-head");
      if (!f || !main || !head) return null;
      const fr = f.getBoundingClientRect();
      const mr = main.getBoundingClientRect();
      const hr = head.getBoundingClientRect();
      const note = document.querySelector(".frame-head .frame-note");
      const nr = note?.getBoundingClientRect();
      window.scrollTo(0, 600);
      return {
        src: f.getAttribute("src"),
        iframeBottom: fr.bottom, viewportH: window.innerHeight,
        iframeW: fr.width, mainW: mr.width, iframeLeft: fr.left, mainLeft: mr.left,
        headAbove: hr.bottom <= fr.top + 1,
        headHasBack: !!head.querySelector('[data-action="history-back"]'),
        headTitle: head.querySelector("h1")?.textContent?.trim() ?? "",
        headUrl: head.querySelector(".frame-url")?.textContent?.trim() ?? "",
        openTab: (() => { const a = head.querySelector('a[target="_blank"]'); return a ? { href: a.getAttribute("href"), rel: a.getAttribute("rel") } : null; })(),
        noteVisible: !!nr && nr.height > 4 && nr.width > 40,
        noteText: note?.textContent?.trim() ?? "",
        footerPresent: !!document.querySelector("footer.site-footer"),
        bodyFramePage: document.body.classList.contains("frame-page"),
        scrollYAfter: window.scrollY,
        sidebarVisible: (() => { const s = document.getElementById("sidebar"); if (!s) return false; const r = s.getBoundingClientRect(); return r.width > 40 && getComputedStyle(s).display !== "none"; })(),
        topbarVisible: (() => { const t = document.querySelector("header.topbar"); if (!t) return false; const r = t.getBoundingClientRect(); return r.height > 10 && getComputedStyle(t).display !== "none"; })(),
      };
    });
    check(`${mode}: frame view rendered`, !!m, JSON.stringify(m));
    if (!m) return;
    check(`${mode}: iframe src is the stored URL`, m.src === TARGET, m.src);
    check(`${mode}: iframe bottom reaches the viewport bottom`, Math.abs(m.iframeBottom - m.viewportH) <= 4, `bottom=${m.iframeBottom} vh=${m.viewportH}`);
    check(`${mode}: iframe spans the full main width`, Math.abs(m.iframeW - m.mainW) <= 2 && Math.abs(m.iframeLeft - m.mainLeft) <= 2, `iframe=${m.iframeW}@${m.iframeLeft} main=${m.mainW}@${m.mainLeft}`);
    check(`${mode}: subnav sits above the iframe`, m.headAbove === true);
    check(`${mode}: subnav carries Back, title, URL, Open in new tab`, m.headHasBack && m.headTitle === "FullFrame01" && m.headUrl === TARGET && m.openTab?.href === TARGET, JSON.stringify(m));
    check(`${mode}: refusal note visible inside the subnav`, m.noteVisible === true && m.noteText.length > 10, m.noteText);
    check(`${mode}: footer omitted in the frame view`, m.footerPresent === false && m.bodyFramePage === true);
    check(`${mode}: page does not scroll`, m.scrollYAfter === 0, `scrollY=${m.scrollYAfter}`);
    if (mode === "left") check("left: sidebar navbar still present", m.sidebarVisible === true);
    else check("top: topbar navbar still present", m.topbarVisible === true);
  }

  await assertFrameGeometry("left");

  // Back returns to the home page we came from.
  await clickCenter('.frame-head [data-action="history-back"]');
  await page.waitForFunction(() => location.pathname === "/", { timeout: 6000 }).catch(() => {});
  await sleep(500);
  check("Back returns to the home page", await ev(() => location.pathname === "/"));

  // Switch to top mode and re-open the frame view.
  await clickCenter("#nav-toggle");
  await sleep(700);
  check("nav switched to top mode", await ev(() => document.body.classList.contains("nav-top")));
  // In top mode the node is inside the Bookmarks dropdown:
  // hover the trigger, then click the row.
  const trig = await ev(() => {
    const el = [...document.querySelectorAll(".topnav .tree-row")].find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Bookmarks");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check("Bookmarks trigger found in the topbar", !!trig);
  await page.mouse.move(trig.x, trig.y);
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(400);
  const openedTop = await clickCenter('.tree-flyout.open a[href^="/open/"]');
  check("iframe node row found in the top dropdown", openedTop === true);
  await page.waitForFunction(() => location.pathname.startsWith("/open/"), { timeout: 6000 }).catch(() => {});
  await sleep(800);
  await assertFrameGeometry("top");

  // Narrow viewport: subnav stays usable, iframe still full.
  await page.setViewport({ width: 390, height: 800 });
  await sleep(500);
  const narrow = await ev(() => {
    const f = document.querySelector("iframe.frame-view");
    const fr = f.getBoundingClientRect();
    const back = document.querySelector('.frame-head [data-action="history-back"]')?.getBoundingClientRect();
    const open = document.querySelector('.frame-head a[target="_blank"]')?.getBoundingClientRect();
    return {
      bottomGap: Math.abs(fr.bottom - window.innerHeight),
      backOn: !!back && back.left >= -2 && back.right <= window.innerWidth + 2,
      openOn: !!open && open.left >= -2 && open.right <= window.innerWidth + 2,
    };
  });
  check("390px: iframe still reaches the viewport bottom", narrow.bottomGap <= 4, JSON.stringify(narrow));
  check("390px: subnav buttons stay on-screen", narrow.backOn && narrow.openOn, JSON.stringify(narrow));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


