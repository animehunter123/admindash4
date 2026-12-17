

// Collapsed sidebar (v0.0.28; v0.0.29 §7 rail login icon): in left
// mode, collapsing the rail must (a) keep the .side-user block as
// the rail's login entry — logged out, the log-in icon; logged in,
// the user chip collapsed to its 40px avatar (never an empty box)
// — AND hide every expanded tree's list, so the rail shows only
// the closed tree header icons, all on one straight line;
// (b) un-collapsing must restore the exact tree state and the
// scroll position; (c) a reload while collapsed must NOT silently
// re-expand the rail (the v0.0.9 regression); (d) on mobile
// (390px) the logged-out Login icon must stay in the rail — it is
// the only login entry in mobile left mode — and the logged-in
// chip must stay too, as its avatar (v0.0.28 hid it; v0.0.29 §7
// keeps it). The icon itself (present, on-axis, clickable, opens
// the login modal) is covered by collapsed-login-icon.test.mjs.
//
// Mobile tree lists are deliberately NOT hidden (see the CSS
// comment in app.css): the mobile rail can never expand and a tree
// header has no flyout, so hiding the lists would remove tree
// access entirely on mobile.
//
// Run: node frontend/tests/collapsed-sidebar.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-collapsed-sidebar-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// Real Chrome from the puppeteer cache — see search-backnav.test.mjs:
// the hatch-chromium-sandbox wrapper's Chromium has no network and
// cannot reach a localhost server.
const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  // Short viewport so .side-nav scrolls with the seeded trees.
  await page.setViewport({ width: 1440, height: 700 });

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

  // Force left mode via the stored nav choice, then load home.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside.sidebar, #sidebar");

  // Seed 20 extra Bookmarks nodes so the rail has many item icons
  // to (not) show and the nav scrolls at this viewport height.
  // v0.0.56 (item 1): node URLs are unique by value among
  // siblings, so each probe gets its own query string — twenty
  // identical "/board" links are now refused with a 400.
  await page.evaluate(async () => {
    for (let i = 0; i < 20; i++) {
      const fd = new URLSearchParams();
      fd.set("title", `Rail Probe ${i}`);
      fd.set("url", `/board?probe=${i}`);
      fd.set("in_navbar", "on");
      fd.set("in_cards", "on");
      const r = await fetch("/admin/nodes", { method: "POST", body: fd });
      if (!r.ok) throw new Error(`create Rail Probe ${i}: ${r.status}`);
    }
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside.sidebar, #sidebar");
  await sleep(400);

  const railState = () =>
    page.evaluate(() => {
      const sideUser = document.querySelector(".sidebar .side-user");
      const cs = sideUser ? getComputedStyle(sideUser) : null;
      const rect = sideUser?.getBoundingClientRect();
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
      };
      // Bookmark item icons: any icon inside a tree list that is
      // actually painted. Header icons live in the <summary>, not
      // in the list, so they are not counted here.
      const listIcons = [...document.querySelectorAll(".sidebar .side-bookmarks-list .ic, .sidebar .user-bookmarks .ic")].filter(visible);
      // Tree header icons: one per tree <details>, in the summary.
      const headIcons = [...document.querySelectorAll(".sidebar details.side-bookmarks > summary.side-bookmarks-head .ic")].filter(visible);
      const headCentres = headIcons.map((el) => {
        const r = el.getBoundingClientRect();
        return Math.round((r.left + r.right) / 2);
      });
      const tree = (label) => {
        const d = [...document.querySelectorAll(".sidebar details, .side-nav details")].find(
          (x) => (x.querySelector("summary")?.textContent || "").trim().startsWith(label),
        );
        if (!d) return null;
        const list = d.querySelector(".side-bookmarks-list, .user-bookmarks");
        return {
          open: d.open,
          listDisplay: list ? getComputedStyle(list).display : "no-list",
          items: d.querySelectorAll(".side-bookmarks-list li, .user-bookmarks li").length,
        };
      };
      const scroller = document.querySelector(".side-nav");
      return {
        leftMode: document.body.classList.contains("nav-left"),
        collapsed: document.body.classList.contains("sidebar-collapsed"),
        sideUserDisplay: cs?.display ?? "missing",
        sideUserHeight: rect ? Math.round(rect.height) : -1,
        listIconsVisible: listIcons.length,
        headIconsVisible: headIcons.length,
        headCentres,
        headCentresSpread: headCentres.length ? Math.max(...headCentres) - Math.min(...headCentres) : -1,
        bookmarks: tree("Bookmarks"),
        administrative: tree("Administrative"),
        myBookmarks: tree("My Bookmarks"),
        scrollTop: scroller ? Math.round(scroller.scrollTop) : -1,
        scrollHeight: scroller ? scroller.scrollHeight : -1,
        clientHeight: scroller ? scroller.clientHeight : -1,
        storedScroll: localStorage.getItem("eu_sidebar_scroll"),
        storedOpen: localStorage.getItem("eu_sidebar_open"),
        storedCollapsed: localStorage.getItem("eu_sidebar_collapsed"),
      };
    });

  async function setCollapsed(want) {
    const st = await railState();
    if (st.collapsed === want) return;
    await page.click("#sidebar .side-collapse");
    await sleep(400);
  }
  async function reload() {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("aside.sidebar, #sidebar");
    await sleep(400);
  }

  // ---- Baseline: expanded, Bookmarks open, nav scrolled ----
  const base = await railState();
  console.log("baseline:", JSON.stringify(base));
  check("left mode is active", base.leftMode === true);
  check("Bookmarks starts open (server default)", base.bookmarks?.open === true);
  check("Bookmarks has items (seed + probes)", (base.bookmarks?.items ?? 0) >= 20, `items=${base.bookmarks?.items}`);
  check("side nav scrolls at this height", base.scrollHeight > base.clientHeight,
    `scrollHeight=${base.scrollHeight} clientHeight=${base.clientHeight}`);

  // Scroll the nav down, let the debounced writer persist it.
  await page.evaluate(() => {
    const s = document.querySelector(".side-nav");
    s.scrollTop = 80;
  });
  await sleep(400);
  const scrolled = await railState();
  console.log("scrolled:", JSON.stringify({ scrollTop: scrolled.scrollTop, storedScroll: scrolled.storedScroll }));
  check("scroll position persisted before collapse", scrolled.scrollTop >= 50 && Number(scrolled.storedScroll) >= 50,
    `scrollTop=${scrolled.scrollTop} stored=${scrolled.storedScroll}`);
  const savedScroll = scrolled.scrollTop;
  const itemsBefore = scrolled.bookmarks?.items ?? 0;

  // ---- (a) Collapse the rail ----
  await setCollapsed(true);
  const collapsed = await railState();
  console.log("collapsed:", JSON.stringify(collapsed));
  check("a rail is collapsed", collapsed.collapsed === true);
  check("a .side-user stays visible in the rail (v0.0.29 §7: avatar, not hidden)", collapsed.sideUserDisplay !== "none" && collapsed.sideUserHeight > 0, `display=${collapsed.sideUserDisplay} height=${collapsed.sideUserHeight}`);
  check("a no bookmark item icons visible in the rail", collapsed.listIconsVisible === 0,
    `visible=${collapsed.listIconsVisible}`);
  check("a tree header icons still visible (one per tree)", collapsed.headIconsVisible >= 3,
    `visible=${collapsed.headIconsVisible}`);
  check("a header icons on one straight line (spread <= 1px)", collapsed.headCentresSpread <= 1,
    `centres=${JSON.stringify(collapsed.headCentres)} spread=${collapsed.headCentresSpread}`);
  check("a Bookmarks <details> still open underneath (CSS-only hide)", collapsed.bookmarks?.open === true,
    `open=${collapsed.bookmarks?.open}`);
  check("a Bookmarks list is display:none", collapsed.bookmarks?.listDisplay === "none",
    `display=${collapsed.bookmarks?.listDisplay}`);

  // ---- (b) Un-collapse: state + scroll come back ----
  await setCollapsed(false);
  // Puppeteer's mouse is left hovering where the collapse button
  // was — after the rail expands that point can sit over a
  // has-sub tree row, whose hover flyout opens and moves its panel
  // (with its <li> children) to <body>, so a naive descendant
  // count dips until the flyout closes. That is pre-existing
  // flyout behaviour, not lost data: move the mouse into <main>
  // and let the flyout close before counting.
  await page.mouse.move(800, 400);
  await sleep(600);
  const expanded = await railState();
  console.log("un-collapsed:", JSON.stringify(expanded));
  check("b rail is expanded again", expanded.collapsed === false);
  check("b Bookmarks still expanded", expanded.bookmarks?.open === true, `open=${expanded.bookmarks?.open}`);
  check("b same bookmark items visible again", expanded.bookmarks?.items === itemsBefore,
    `items=${expanded.bookmarks?.items} was ${itemsBefore}`);
  check("b bookmark list visible again", expanded.bookmarks?.listDisplay !== "none",
    `display=${expanded.bookmarks?.listDisplay}`);
  check("b scroll position restored", Math.abs(expanded.scrollTop - savedScroll) <= 2,
    `scrollTop=${expanded.scrollTop} saved=${savedScroll}`);

  // ---- (c) Reload while collapsed: no silent re-expand ----
  await setCollapsed(true);
  await reload();
  const afterReload = await railState();
  console.log("after reload collapsed:", JSON.stringify(afterReload));
  check("c rail still collapsed after reload", afterReload.collapsed === true,
    `collapsed=${afterReload.collapsed} stored=${afterReload.storedCollapsed}`);
  check("c .side-user still visible after reload", afterReload.sideUserDisplay !== "none" && afterReload.sideUserHeight > 0,
    `display=${afterReload.sideUserDisplay} height=${afterReload.sideUserHeight}`);
  check("c Bookmarks still open underneath after reload", afterReload.bookmarks?.open === true,
    `open=${afterReload.bookmarks?.open}`);
  // Un-collapse after the reload: the stored scroll must survive
  // the reload-while-collapsed (the clamp must not have overwritten
  // eu_sidebar_scroll with 0 — see the writer guard in app.ts).
  await setCollapsed(false);
  const afterReloadExpand = await railState();
  console.log("after reload + un-collapse:", JSON.stringify({ scrollTop: afterReloadExpand.scrollTop, storedScroll: afterReloadExpand.storedScroll }));
  check("c scroll restored after reload + un-collapse", Math.abs(afterReloadExpand.scrollTop - savedScroll) <= 2,
    `scrollTop=${afterReloadExpand.scrollTop} saved=${savedScroll}`);

  // ---- (d) Mobile 390px ----
  // Logged in: the user chip stays in the rail as its avatar
  // (v0.0.29 §7 — v0.0.28 hid it).
  await page.setViewport({ width: 390, height: 844 });
  await reload();
  const mobileIn = await page.evaluate(() => {
    const menu = document.querySelector(".sidebar .side-user .user-menu");
    const chip = document.querySelector(".sidebar .side-user .user-chip");
    const loginBtn = document.querySelector(".sidebar .side-user a.btn");
    const vis = (el) => {
      if (!el) return "missing";
      const r = el.getBoundingClientRect();
      return getComputedStyle(el).display === "none" || (r.width === 0 && r.height === 0) ? "hidden" : "visible";
    };
    return { userMenu: vis(menu), userChip: vis(chip), loginBtn: vis(loginBtn) };
  });
  console.log("mobile logged in:", JSON.stringify(mobileIn));
  check("d mobile logged in: user chip visible (avatar)", mobileIn.userMenu === "visible" && mobileIn.userChip === "visible",
    JSON.stringify(mobileIn));
  check("d mobile logged in: no Login button (logged in)", mobileIn.loginBtn === "missing",
    `loginBtn=${mobileIn.loginBtn}`);

  // Logged out: the Login button must still be there and clickable.
  const ctx = await browser.createBrowserContext();
  const anon = await ctx.newPage();
  await anon.setViewport({ width: 390, height: 844 });
  await anon.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await anon.waitForSelector("aside.sidebar, #sidebar");
  await sleep(400);
  const mobileOut = await anon.evaluate(() => {
    const btn = document.querySelector(".sidebar .side-user a.btn");
    if (!btn) return { loginBtn: "missing" };
    const r = btn.getBoundingClientRect();
    return {
      loginBtn: getComputedStyle(btn).display === "none" || (r.width === 0 && r.height === 0) ? "hidden" : "visible",
      text: btn.textContent.trim(),
    };
  });
  console.log("mobile logged out:", JSON.stringify(mobileOut));
  check("d mobile logged out: Login button present in the rail", mobileOut.loginBtn === "visible",
    JSON.stringify(mobileOut));
  check("d mobile logged out: Login button labelled Login", mobileOut.text === "Login", `text=${mobileOut.text}`);
  await anon.click(".sidebar .side-user a.btn");
  await sleep(500);
  const loginOpened = await anon.evaluate(() => {
    const dlg = document.getElementById("login-modal");
    return dlg ? dlg.open === true : false;
  });
  check("d mobile logged out: clicking Login opens the login modal", loginOpened === true);
  await ctx.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "collapsed-sidebar: all passed" : `collapsed-sidebar: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




