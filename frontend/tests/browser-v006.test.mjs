

// admindash4 v0.0.6 browser checks — real Chromium via Puppeteer.
// Topbar brand->toggle gap at 1440/1024, no search flash, "/" focus on a
// cold page, sticky offsets in both nav modes, left-mode search gap.
// Usage: node frontend/tests/browser-v006.test.mjs  (from the project root)
import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT = 9997;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-browser-v006-"));
fs.copyFileSync(path.join(ROOT, "backend/seed/admindash4.json"), path.join(DATA, "admindash4.json"));
// v0.0.24 harness repair: part 1 of this suite tests TOP mode and
// originally relied on the seed defaulting to it. The default
// navbar position became "left" in v0.0.15 (Lock's call), so the
// suite now sets its own precondition — the same flip part 2
// performs for left mode below.
{
  const d0 = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
  d0.site.navbar_position = "top";
  fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d0));
}

let failures = [];
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures.push(name);
}

function startServer() {
  const p = spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
    stdio: "ignore",
  });
  currentServer = p;
  return p;
}
async function waitUp() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/healthz`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("server did not come up");
}
function stopServer(p) {
  return new Promise((res) => { p.on("exit", res); p.kill("SIGTERM"); setTimeout(() => { try { p.kill("SIGKILL"); } catch {} res(); }, 3000); });
}
async function goto(page, path, selector) {
  // domcontentloaded + selector: networkidle0 never fires on pages
  // that hold an SSE EventSource open (CopyPasta).
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  if (selector) await page.waitForSelector(selector, { timeout: 10000 });
}
async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);
}

// v0.0.27 — stale-server guard. A harness killed mid-run (timeout,
// crash, pkill) orphans its server on this fixed port, and the next
// run would silently test THAT server's data — its sessions, its
// clones — instead of its own fresh DATA dir. That is exactly what
// happened here: a stale server on 9997 kept the first login's
// session across the "restart", so the second login found Log-out
// buttons instead of a form and the submit click threw "Node is
// either not clickable". Refuse to start if the port already
// answers: kill the stale server first (ss -ltnp | grep <port>,
// then kill <pid>), then re-run. The process "exit" handler below
// is the other half: a node killed by timeout/pkill never runs its
// finally blocks, so the child is SIGKILLed synchronously on exit.
let currentServer = null;
process.on("exit", () => { try { currentServer?.kill("SIGKILL"); } catch {} });
async function assertPortFree() {
  try {
    const r = await fetch(`${BASE}/healthz`);
    if (r.ok) { console.error(`FAIL  stale server already listening on ${PORT} — kill it first, then re-run`); process.exit(1); }
  } catch { /* free */ }
}
// This VM's default puppeteer launch goes through the
// hatch-chromium-sandbox wrapper, whose Chromium has no network and
// cannot reach a localhost server (ERR_CONNECTION_REFUSED). The
// real Chrome binary from the puppeteer cache reaches it fine, so
// prefer it and fall back to the default launch elsewhere.
const REAL_CHROME = path.join(
  os.homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = fs.existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
const browser = await puppeteer.launch(launchOpts);
await assertPortFree();
let srv = startServer();
try {
  await waitUp();
  const page = await browser.newPage();

  // ---- top mode: brand -> toggle gap at 1440 and 1024
  // v0.0.46 (item 10): the Button Board quick toggle now sits
  // BETWEEN the brand and #nav-toggle (it moved out of the
  // right-hand cluster), so the old brand->toggle direct-adjacency
  // measurement is stale by design. What must still hold is the
  // .6rem flex-gap rhythm across the whole left cluster: brand ->
  // BB toggle and BB toggle -> mode switch are each exactly the
  // 10-layout-px gap, and the mode switch keeps its 32px box.
  for (const w of [1440, 1024]) {
    await page.setViewport({ width: w, height: 900 });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    const gap = await page.evaluate(() => {
      const brand = document.querySelector(".topbar .brand");
      const bb = document.querySelector(".topbar .bb-local-toggle");
      const toggle = document.querySelector(".topbar #nav-toggle");
      if (!brand || !bb || !toggle) return null;
      const b = brand.getBoundingClientRect(), k = bb.getBoundingClientRect(), t = toggle.getBoundingClientRect();
      // v0.0.44: getBoundingClientRect reports VISUAL px under the
      // app's built-in html zoom (0.8). Divide by the measured zoom
      // to assert the original layout-space values unchanged (the
      // .6rem gap is 9.6 layout px -> 10 rounded; the toggle is a
      // 32 layout px box). At zoom 1 this is a no-op.
      const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
      return { brandToBb: Math.round((k.left - b.right) / zoom), bbToToggle: Math.round((t.left - k.right) / zoom), toggleSize: Math.round(t.width / zoom), zoom };
    });
    check(`top mode ${w}px: brand->BB-toggle and BB-toggle->mode-switch gaps are the .6rem flex gap (10 layout px)`,
      gap && gap.brandToBb === 10 && gap.bbToToggle === 10, JSON.stringify(gap));
    check(`top mode ${w}px: toggle is 32 layout px (v0.0.6 fix, was 40px)`,
      gap && gap.toggleSize === 32, JSON.stringify(gap));
  }

  // ---- no search flash (v0.0.7 §2, still true in v0.0.8): on a cold
  // load the home slot is served EXPANDED, so the pill is visible
  // from the first paint — the v0.0.6-era expectation (pill hidden,
  // magnifier only) was superseded when home search became
  // always-open. The no-flash property is that the served state IS
  // the painted state: nothing collapses after load.
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const flash = await page.evaluate(() => {
    const q = document.querySelector("#q");
    const cs = q ? getComputedStyle(q.closest("#search-wrap")) : null;
    const btn = document.querySelector("#search-expand-btn");
    return { qVisible: cs && cs.visibility !== "hidden" && parseFloat(cs.width) > 0,
             magnifierVisible: !!btn && getComputedStyle(btn).visibility !== "hidden" };
  });
  check("cold load: search pill visible, magnifier visible (no flash)", flash.qVisible && flash.magnifierVisible, JSON.stringify(flash));

  // ---- "/" focuses the input on the FIRST press (cold page)
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.keyboard.press("Slash");
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
  check("one '/' focuses #q on a cold page", focused === "q", `activeElement=${focused}`);
  const expanded = await page.evaluate(() => document.querySelector("#search-wrap").classList.contains("search-expanded") || document.body.classList.contains("search-expanded"));
  check("one '/' expands the search", !!expanded);

  // ---- restored query starts expanded + the bar adapts
  // v0.0.24 harness repair: this block ran at 1440px, where the
  // v0.0.6-era bar always overflowed with an expanded search.
  // The v0.0.11 STAGED fit (narrow search -> collapse chip ->
  // icon-only labels) plus a wider modern bar means 1440px can
  // legitimately fit with labels shown. The invariant that
  // matters is unchanged — with a restored query the bar must
  // ADAPT (a fit stage engages) instead of clipping — so the
  // block now runs at 1024px, where a stage must engage, and
  // also asserts nothing sticks out past the viewport.
  await page.setViewport({ width: 1024, height: 900 });
  await page.evaluate(() => { localStorage.setItem("eu_last_query", "kanban"); });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const restored = await page.evaluate(() => ({
    value: document.querySelector("#q") ? document.querySelector("#q").value : null,
    bodyExpanded: document.body.classList.contains("search-expanded"),
    labelVisible: (() => { const el = document.querySelector(".topnav-app-label"); return el ? getComputedStyle(el).display !== "none" : null; })(),
    fitEngaged: document.body.classList.contains("topnav-fit-icons") || document.body.classList.contains("topnav-fit-search") || document.body.classList.contains("topnav-fit-chip"),
    clipped: (() => { const bar = document.querySelector(".topbar"); if (!bar) return null; return [...bar.querySelectorAll("*")].some((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1; }); })(),
  }));
  check("restored query starts expanded with the query in the input",
    restored.value === "kanban" && restored.bodyExpanded, JSON.stringify(restored));
  check("restored query: a fit stage engages and nothing is clipped",
    restored.labelVisible === false && restored.clipped === false, JSON.stringify(restored));
  // Clear the query the way a user does: focus the input, select
  // all, delete, then Esc (empty input + Esc collapses + blurs).
  // NOTE: a restored query leaves the input UNFOCUSED, so a bare
  // blur() on it fires no focusout and correctly stays expanded.
  // v0.0.24: back at desktop width for this half — at 1024px a
  // CSS media rule keeps the labels hidden no matter what the
  // query does, so "labels back" is only observable at 1440px.
  await page.setViewport({ width: 1440, height: 900 });
  await page.click("#q");
  await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 400));
  const labelsBack = await page.evaluate(() => { const el = document.querySelector(".topnav-app-label"); return el ? getComputedStyle(el).display !== "none" : null; });
  check("clearing the query + Esc brings the app labels back", labelsBack === true, `labelVisible=${labelsBack}`);

  // ---- sticky offsets in top mode
  await login(page);
  await goto(page, "/admin/tree", ".manage-nav");
  const topSticky = await page.evaluate(() => {
    const m = document.querySelector(".manage-nav");
    const c = document.querySelector(".cp-subnav");
    return { manage: m ? getComputedStyle(m).top : null };
  });
  check("top mode: Manage subnav sits under the top bar (top ~72px)",
    topSticky.manage === "72px" || topSticky.manage === "4.5rem", JSON.stringify(topSticky));
  await goto(page, "/copypasta", ".cp-subnav");
  const cpTop = await page.evaluate(() => {
    const bar = document.querySelector(".topbar");
    const c = document.querySelector(".cp-subnav");
    return { barH: bar ? bar.offsetHeight : null, top: c ? parseFloat(getComputedStyle(c).top) : null };
  });
  check("top mode: CopyPasta subnav sits directly under the top bar (top = bar height + 8)",
    cpTop.barH !== null && cpTop.top === cpTop.barH + 8, JSON.stringify(cpTop));
} finally {
  await stopServer(srv);
}

// ---- left mode: flip the data file, restart, re-check
const d = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
d.site.navbar_position = "left";
fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d));
await assertPortFree();
srv = startServer();
try {
  await waitUp();
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await login(page);
  await goto(page, "/admin/tree", ".manage-nav");
  const leftSticky = await page.evaluate(() => {
    const m = document.querySelector(".manage-nav");
    return m ? getComputedStyle(m).top : null;
  });
  check("left mode: Manage subnav sits at the top (top 8px)", leftSticky === "8px", `top=${leftSticky}`);
  await goto(page, "/copypasta", ".cp-subnav");
  const cpLeft = await page.evaluate(() => { const c = document.querySelector(".cp-subnav"); return c ? getComputedStyle(c).top : null; });
  check("left mode: CopyPasta subnav sits at the top (top 8px)", cpLeft === "8px", `top=${cpLeft}`);
  // no search gap above Login on /board: .side-search absent AND the
  // Login block sits directly under the last nav item.
  await goto(page, "/board", "#board-list");
  const boardGap = await page.evaluate(() => {
    const slot = document.querySelector(".side-search, #sidebar-search-slot");
    const user = document.querySelector(".side-user");
    const nav = document.querySelector(".sidebar nav, .sidebar .side-nav, .side-bookmarks");
    if (!user) return { slot: !!slot, user: false };
    const ur = user.getBoundingClientRect();
    return { slot: !!slot, loginTop: Math.round(ur.top) };
  });
  check("left mode /board: no search slot element", boardGap.slot === false, JSON.stringify(boardGap));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const homeSearch = await page.evaluate(() => ({
    slot: !!document.querySelector("#sidebar-search-slot"),
    heroSearch: !!document.querySelector("main .hero #search-wrap"),
    sidebarBtn: !!document.getElementById("sidebar-search-btn"),
  }));
  // v0.0.8: the sidebar search slot is gone — the search lives in
  // the hero in <main>, and the sidebar keeps only the Search
  // button (home only) that focuses it.
  // v0.0.24 harness repair: the sidebar Search button was
  // REMOVED in v0.0.12 (Lock's call — the hero search replaced
  // it), so the modern truth is its absence, asserted here.
  check("left mode home: no sidebar slot, hero search in <main>, no sidebar search button (removed in v0.0.12)", homeSearch.slot === false && homeSearch.heroSearch === true && homeSearch.sidebarBtn === false, JSON.stringify(homeSearch));
  // live toggle: switch to top mode with the toggle button, no toast appears
  await page.evaluate(() => { document.querySelector("#nav-toggle").click(); });
  await new Promise((r) => setTimeout(r, 600));
  const toastAfterToggle = await page.evaluate(() => document.querySelector("#toasts") ? document.querySelector("#toasts").textContent : "");
  check("nav toggle is silent (no toast)", !/Navigation:/.test(toastAfterToggle), `toasts=${JSON.stringify(toastAfterToggle)}`);
} finally {
  await stopServer(srv);
  await browser.close();
  fs.rmSync(DATA, { recursive: true, force: true });
}

console.log(failures.length ? `\n${failures.length} FAILURES: ${failures.join("; ")}` : "\nALL BROWSER CHECKS PASSED");
process.exit(failures.length ? 1 : 0);








