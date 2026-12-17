

// admindash4 v0.0.27 §12 My Bookmarks as a real tree — browser checks, real Chromium via Puppeteer.
// 1. Top-nav mode, logged in: the "Mine" dropdown is present, lists the
//    viewer's own bookmarks as the SAME .tree-row rows as Bookmarks /
//    Administrative (same classes, same row height), with a header row
//    (label + Add button).
// 2. Left-nav mode: My Bookmarks rows are the same height as the
//    Bookmarks / Administrative rows (no unusual gaps as items are added;
//    the +Add button is its own row and never disturbs alignment).
// 3. Per-user: an anonymous visitor sees no "Mine" dropdown and no trace
//    of the admin's bookmarks.
// NOTE — two server renders: which nav carries My Bookmarks is decided
// server-side from the site's navbar_position (layout.rs: the section
// exists in exactly one nav per render). The harness therefore starts
// with navbar_position=left for the sidebar checks, then restarts the
// server on the same DATA dir with navbar_position=top for the "Mine"
// dropdown checks; the bookmarks added in part 1 persist in the file.
// Usage: node frontend/tests/mybookmarks-topnav.test.mjs  (from the project root)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT = 10000;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-mybookmarks-topnav-"));
fs.copyFileSync(path.join(ROOT, "backend/seed/admindash4.json"), path.join(DATA, "admindash4.json"));
{
  const d0 = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
  // Left first: the server must RENDER left mode for the sidebar's
  // My Bookmarks section to exist at all (see the restart note at
  // the top-nav section below).
  d0.site.navbar_position = "left";
  fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d0));
}

let failures = [];
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures.push(name);
}

function startServer() {
  return spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
    stdio: "ignore",
  });
}
// The debug binary is slow to listen on this VM: poll until the
// port answers instead of trusting a fixed sleep.
async function waitForServer() {
  const deadline = Date.now() + 30000;
  for (;;) {
    try {
      const res = await fetch(`${BASE}/`, { redirect: "manual" });
      if (res.status) return;
    } catch {}
    if (Date.now() > deadline) throw new Error("server did not start in 30s");
    await new Promise((r) => setTimeout(r, 300));
  }
}


let server = startServer();
await waitForServer();
const browser = await puppeteer.launch({
  headless: true,
  pipe: true, // this sandbox's Chromium wrapper has no network for --remote-debugging-port
  // Default executablePath is the hatch-chromium-sandbox wrapper, whose
  // headless-shell build cannot reach the local server at all
  // (ERR_CONNECTION_REFUSED on 127.0.0.1). The full Chrome build from
  // the puppeteer cache can — resolve it dynamically so a Chrome
  // version bump does not break the harness.
  executablePath: fs.globSync(path.join(os.homedir(), ".cache/puppeteer/chrome/*/chrome-linux64/chrome"))[0],
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  async function login() {
    // localStorage needs a real origin first (about:blank denies it).
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
    // A server restart does not always drop the session (the cookie
    // can still be valid) — /login then redirects home and there is
    // no login form to fill.
    const hasForm = await page.evaluate(() => !!document.querySelector('input[name="username"]'));
    if (!hasForm) return;
    await page.type('input[name="username"]', "admin");
    await page.type('input[name="password"]', "admin");
    // JS click: the real button is occasionally "not clickable" to
    // Puppeteer right after typing — the form submit is not under test.
    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle0" }),
      page.evaluate(() => document.querySelector('button[type="submit"]').click()),
    ]);
  }

  await login();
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

  // --- Add two bookmarks via the sidebar (left mode) so there is
  // something to measure in both navs.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  for (const [title, url] of [["Harness One", "https://example.com/harness-one"], ["Harness Two", "https://example.com/harness-two"]]) {
    await page.evaluate(() => {
      // :last-of-type is a trap here (the user-menu <details> comes
      // later in the sidebar) — find the section by its summary text.
      const details = [...document.querySelectorAll("#sidebar details.side-bookmarks")].find((d) => d.querySelector("summary")?.textContent.includes("My Bookmarks"));
      if (!details) throw new Error("no My Bookmarks section in the sidebar");
      // Open the My Bookmarks <details> (it starts collapsed) and
      // click its + button. v0.0.39: the standalone "+ Add" row is
      // gone — the + now lives in the list HEADER (button.nav-add),
      // exactly like the site trees' headers.
      details.open = true;
      const add = details.querySelector("button.nav-add");
      if (!add) throw new Error("no My Bookmarks + button in the sidebar header");
      add.click();
    });
    await page.waitForFunction(() => {
      const dlg = document.querySelector("#modal");
      return dlg?.open && !!document.querySelector('#modal-body input[name="title"]');
    });
    await page.type('#modal-body input[name="title"]', title);
    // v0.0.50 (item 2): a top-level add defaults Type=Folder and
    // the URL field is hidden+disabled for folders — adding a
    // URL bookmark means choosing Type=URL first, exactly like
    // a user (typing into the hidden field would land in the
    // title).
    await page.select('#modal-body select[name="kind"]', "link");
    await page.type('#modal-body input[name="url"]', url);
    await page.click('#modal-body button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector("#modal")?.open);
    await page.waitForFunction((t) => document.querySelector("#user-bookmarks")?.textContent?.includes(t), {}, title);
  }

  // --- Left-nav row heights: My Bookmarks vs Bookmarks vs Administrative.
  const leftHeights = await page.evaluate(() => {
    // Visible rows only: rows inside collapsed <details class="subtree">
    // measure 0 and would poison every min/spread.
    const rows = (sel) => [...document.querySelectorAll(sel)].map((el) => el.getBoundingClientRect().height).filter((h) => h > 0);
    // Find sections by summary text (not :first-of-type — other
    // <details> elements share the sidebar).
    const sectionRows = (label) => {
      const details = [...document.querySelectorAll("#sidebar details.side-bookmarks")].find((d) => d.querySelector("summary .side-label")?.textContent.trim() === label);
      return details ? [...details.querySelectorAll(".side-bookmarks-list .tree-row")].map((el) => el.getBoundingClientRect().height).filter((h) => h > 0) : [];
    };
    const myRows = rows("#user-bookmarks .tree-row");
    const bmRows = sectionRows("Bookmarks");
    const adminRows = sectionRows("Administrative");
    const myTitles = [...document.querySelectorAll("#user-bookmarks .tree-label")].map((el) => el.textContent.trim());
    const stats = (hs) => hs.length ? { n: hs.length, min: Math.min(...hs), max: Math.max(...hs) } : { n: 0, min: 0, max: 0 };
    // Horizontal alignment: every My Bookmarks row's label must start
    // at the same x as the Bookmarks rows' labels (skip hidden rows at x=0).
    const labelX = (sel) => [...document.querySelectorAll(sel)].map((el) => el.getBoundingClientRect().left).filter((x) => x > 0);
    const bmDetails = [...document.querySelectorAll("#sidebar details.side-bookmarks")].find((d) => d.querySelector("summary .side-label")?.textContent.trim() === "Bookmarks");
    const bmLabelX = bmDetails ? [...bmDetails.querySelectorAll(".side-bookmarks-list .tree-label")].map((el) => el.getBoundingClientRect().left).filter((x) => x > 0) : [];
    return {
      my: stats(myRows), bm: stats(bmRows), admin: stats(adminRows),
      myTitles,
      myLabelX: labelX("#user-bookmarks .tree-label"),
      bmLabelX,
    };
  });
  // v0.0.34 §6: the seed ships My Bookmarks EMPTY (the old
  // Admindash3/cp/ defaults were removed), so 2 added makes 2 rows
  // — the check is that BOTH added titles are there, not the raw count.
  check("left: My Bookmarks rows include the 2 added", leftHeights.myTitles.includes("Harness One") && leftHeights.myTitles.includes("Harness Two") && leftHeights.my.n === 2, JSON.stringify({ n: leftHeights.my.n, titles: leftHeights.myTitles }));
  check("left: My Bookmarks rows same height as Bookmarks rows (<= 1px)", Math.abs(leftHeights.my.min - leftHeights.bm.min) <= 1 && Math.abs(leftHeights.my.max - leftHeights.bm.max) <= 1, JSON.stringify({ my: leftHeights.my, bm: leftHeights.bm }));
  check("left: My Bookmarks rows same height as Administrative rows (<= 1px)", Math.abs(leftHeights.my.min - leftHeights.admin.min) <= 1 && Math.abs(leftHeights.my.max - leftHeights.admin.max) <= 1, JSON.stringify({ my: leftHeights.my, admin: leftHeights.admin }));
  check("left: no row is taller than the others (no gap blow-out)", leftHeights.my.max - leftHeights.my.min <= 1, JSON.stringify(leftHeights.my));
  const labelXSpread = Math.max(...leftHeights.myLabelX, ...leftHeights.bmLabelX) - Math.min(...leftHeights.myLabelX, ...leftHeights.bmLabelX);
  check("left: My Bookmarks labels align with Bookmarks labels (same x)", labelXSpread <= 1, `spread=${labelXSpread.toFixed(1)} my=${JSON.stringify(leftHeights.myLabelX)} bm=${JSON.stringify(leftHeights.bmLabelX)}`);

  // --- Top-nav mode: the "Mine" dropdown. This needs a SECOND
  // server render: which nav carries the My Bookmarks section is
  // decided SERVER-side from the site's navbar_position
  // (layout.rs: the section exists in exactly one nav per render —
  // sidebar when the site renders left, "Mine" dropdown when it
  // renders top; a live localStorage flip shows the other nav only
  // after a full reload). So restart the server on the same DATA
  // dir with navbar_position=top; the bookmarks added above persist
  // in the data file.
  server.kill();
  await new Promise((r) => setTimeout(r, 800));
  {
    const d = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
    d.site.navbar_position = "top";
    fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d));
  }
  server = startServer();
  await waitForServer();
  await login();
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const mine = await page.evaluate(() => {
    const root = [...document.querySelectorAll("nav.topnav .topnav-root")].find((r) => r.querySelector(".tree-label")?.textContent.trim() === "Mine");
    if (!root) return null;
    // Open the flyout the way a user does (hover the trigger): the
    // flyout is display:none until open, and rows inside a hidden
    // panel measure 0 — so open it first, then measure.
    root.querySelector(".topnav-trigger")?.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    root.querySelector(".topnav-trigger")?.click();
    return { present: true };
  });
  check("top: 'Mine' dropdown present", mine?.present === true);
  await new Promise((r) => setTimeout(r, 600));
  // Measure each flyout WHILE IT IS OPEN, one at a time: app.ts
  // MOVES an opened flyout to <body>, which lifts the fit-icons
  // `.topnav-root .tree-label { display: none }` rule — an opened
  // flyout shows its labels (rows ~34px), a closed one stays
  // icon-only (28px), and opening one closes the other. Measuring
  // both after opening only one would compare 34px against 28px
  // and blame the rows for a difference the open state causes.
  async function openFlyoutRows(label) {
    await page.evaluate((l) => {
      const root = [...document.querySelectorAll("nav.topnav .topnav-root")].find((r) => r.querySelector(".tree-label")?.textContent.trim() === l);
      root?.querySelector(".topnav-trigger")?.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
      root?.querySelector(".topnav-trigger")?.click();
    }, label);
    await new Promise((r) => setTimeout(r, 600));
    return await page.evaluate((l) => {
      const fly = document.querySelector(`.tree-flyout[aria-label="${l} menu"]`);
      if (fly) { fly.classList.add("open"); fly.removeAttribute("hidden"); }
      const rows = fly ? [...fly.querySelectorAll(".tree-row")].map((el) => ({ h: el.getBoundingClientRect().height, label: el.querySelector(".tree-label")?.textContent.trim() ?? "" })).filter((r) => r.h > 0) : [];
      return {
        rows,
        head: fly?.querySelector(".my-bookmarks-head")?.textContent.trim() ?? null,
        // v0.0.39: the + is the shared header button (button.nav-add,
        // hx-get /bookmarks/new?list=…) — the standalone add row is gone.
        hasAdd: !!fly?.querySelector('.my-bookmarks-head button.nav-add'),
      };
    }, label);
  }
  const mineTop = await openFlyoutRows("My Bookmarks");
  const bmTop = await openFlyoutRows("Bookmarks");
  const topRows = {
    mineRows: mineTop.rows, bmRows: bmTop.rows,
    mineHead: mineTop.head, mineHasAdd: mineTop.hasAdd,
  };
  check("top: Mine dropdown lists the added bookmarks", topRows.mineRows.some((r) => r.label === "Harness One") && topRows.mineRows.some((r) => r.label === "Harness Two"), JSON.stringify(topRows.mineRows));
  check("top: Mine dropdown has a header row with + Add", topRows.mineHead?.includes("My Bookmarks") && topRows.mineHasAdd, JSON.stringify({ head: topRows.mineHead, add: topRows.mineHasAdd }));
  const mineH = topRows.mineRows.map((r) => r.h);
  const bmH = topRows.bmRows.map((r) => r.h);
  const maxDiff = mineH.length && bmH.length ? Math.max(...mineH.map((h) => Math.min(...bmH.map((b) => Math.abs(h - b))))) : 99;
  check("top: Mine rows same height as Bookmarks dropdown rows (<= 1px)", maxDiff <= 1, `mine=${JSON.stringify(mineH)} bm=${JSON.stringify(bmH)}`);

  // --- Per-user: anonymous sees no Mine dropdown, no bookmark titles.
  const anonCtx = await browser.createBrowserContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.setViewport({ width: 1440, height: 900 });
  await anonPage.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const anon = await anonPage.evaluate(() => ({
    mineDropdown: !!([...document.querySelectorAll("nav.topnav .topnav-root")].find((r) => r.querySelector(".tree-label")?.textContent.trim() === "Mine")),
    leaksTitle: document.body.textContent.includes("Harness One") || document.body.textContent.includes("Harness Two"),
  }));
  check("anon: no 'Mine' dropdown, no bookmark titles leak", !anon.mineDropdown && !anon.leaksTitle, JSON.stringify(anon));
  await anonCtx.close();
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
}

if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nmybookmarks-topnav: all passed");




