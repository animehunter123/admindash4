
// admindash4 v0.0.47 (item 2) — Figa's navbar repro, encoded:
// hover Bookmarks → + → add folder01 → hover folder01 → its +
// → add url01 (google.com) under it → CLICK url01 (opens a new
// tab) → back on the admindash4 tab, folder01 was CLOSED and
// its toggle was dead until F5.
//
// Root cause (found by driving the real UI in headed Chromium
// with an event log): the folder was open as an UNPINNED
// hover flyout; switching to the new tab fires window blur +
// a mouseout with relatedTarget === null, which the hover
// machinery read as "the pointer left the menus" and started
// the hover-close countdown — the folder closed while Figa
// was reading the new tab, and any later close (e.g. the
// sidebar scroll listener) dropped the pin the same way,
// after which a click on the hover-opened folder only PINNED
// it (no visible change) — the "dead toggle" feel. The fix:
// a nav-link click pins its flyout chain before the browser
// follows it (exactly like the reveal path does), and the
// hover-close machinery stands down while the window is
// unfocused. No schema change was needed (state bug, not data).
//
// What this proves with REAL mouse clicks:
//   1. Figa's exact steps: after clicking url01 and the new
//      tab taking focus, folder01 is STILL OPEN with url01
//      visible on the app tab.
//   2. folder01's toggle still works afterwards: click closes,
//      click reopens, click closes — no reload anywhere.
//   3. The nested case: folder02 inside folder01 with url02
//      inside it — clicking url02 keeps BOTH folders open and
//      folder02's toggle works after.
//   4. Top mode: the same click in a topbar flyout leaves the
//      flyout open and the trigger working.
//
// Run: node frontend/tests/v047-nav-folder-link-click.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v047nav-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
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
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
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
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await sleep(700);

  // --- helpers -------------------------------------------------
  // A node title can exist twice in the DOM (the sidebar's own
  // list copy + the flyout's) — always work with a VISIBLE one.
  // Centre of the row label for a tree node with this title.
  const labelPt = (title) => page.evaluate((t) => {
    const lis = [...document.querySelectorAll("li.tree-node")].filter((e) => e.dataset.nodeTitle === t);
    const li = lis.find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) ?? lis[0];
    const el = li?.querySelector(".tree-label");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, title);
  // Is a node row actually on screen (its flyout chain open)?
  const rowVisible = (title) => page.evaluate((t) => {
    const lis = [...document.querySelectorAll("li.tree-node")].filter((e) => e.dataset.nodeTitle === t);
    return lis.some((li) => {
      const r = li.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(li).visibility !== "hidden";
    });
  }, title);
  const hoverRow = async (title) => {
    const pt = await labelPt(title);
    if (!pt) throw new Error(`row not found: ${title}`);
    await page.mouse.move(pt.x, pt.y, { steps: 4 });
    await sleep(500); // hover-open delay is 150 ms
  };
  const clickRow = async (title) => {
    // Hover first and let the hover unit settle, THEN measure
    // the label: the reveal is display-based in the sidebar,
    // so the label box shifts when the buttons appear — a
    // point measured before the hover can land on the pencil
    // by click time. A human does the same: move onto the
    // row, then click what they see. (v0.0.54: parent rows
    // show no cluster now, but the flyout still appears, so
    // the re-measure stays.)
    await hoverRow(title);
    const pt = await labelPt(title);
    if (!pt) throw new Error(`row not found: ${title}`);
    await page.mouse.click(pt.x, pt.y);
    await sleep(450);
  };
  // Click the + on a tree section header (by data-tree-id) or on
  // a folder row (by title), with the real mouse.
  const clickAdd = async (scope) => {
    // v0.0.52: the + lives in the hover cluster, portaled
    // outside the row/head once it opens — hover the
    // target, wait for ITS cluster (vertical overlap),
    // then click the + at its centre.
    // v0.0.54 (item 2): a FOLDER row has no cluster any more
    // — its + lives in its flyout's action row. Headers and
    // leaf rows keep the cluster path.
    const targetPt = await page.evaluate((s) => {
      const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const el = s.tree
        ? document.querySelector(`details[data-tree-id="${s.tree}"] summary`)
        : [...document.querySelectorAll("li.tree-node")].filter((e) => e.dataset.nodeTitle === s.title).find(visible)?.querySelector(":scope > .tree-row");
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      const isFolder = !s.tree && !!el.closest("li.tree-node")?.classList.contains("has-sub");
      return { x: r.left + 40, y: r.top + r.height / 2, isFolder };
    }, scope);
    if (!targetPt) throw new Error(`no + target for ${JSON.stringify(scope)}`);
    // The scrollIntoView above can close an already-open
    // cluster (scroll closes it) while the mouse sits at
    // the same point — park the mouse away and come back
    // so a fresh mouseover re-arms the cluster's delay
    // (a within-row nudge fires no mouseover).
    await page.mouse.move(700, 450);
    await sleep(120);
    await page.mouse.move(targetPt.x, targetPt.y, { steps: 8 });
    const addSel = targetPt.isFolder
      ? ".tree-flyout.open .tree-flyout-actions .nav-add"
      : ".sidenav-actions.open .nav-add";
    await page.waitForFunction((s, sel) => {
      const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const el = s.tree
        ? document.querySelector(`details[data-tree-id="${s.tree}"] summary`)
        : [...document.querySelectorAll("li.tree-node")].filter((e) => e.dataset.nodeTitle === s.title).find(visible)?.querySelector(":scope > .tree-row");
      const btn = document.querySelector(sel);
      if (!el || !btn) return false;
      // The flyout's action row sits at the flyout's TOP, not
      // in the row's own band, so no vertical-overlap check
      // for folders — the selector already scopes it to the
      // OPEN flyout's action row.
      if (s.isFolder) return true;
      // Cluster path: the CLUSTER's own centre must overlap
      // the row/head band (the + button itself is one of
      // three stacked buttons and sits off-centre — the
      // cluster is centred on the row, the button is not).
      const cr = btn.closest(".sidenav-actions.open").getBoundingClientRect();
      const er = el.getBoundingClientRect();
      const cy = cr.y + cr.height / 2;
      return cy >= er.y - 6 && cy <= er.bottom + 6;
    }, { timeout: 5000 }, { ...scope, isFolder: targetPt.isFolder }, addSel);
    const pt = await page.evaluate((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, addSel);
    await page.mouse.move(pt.x, pt.y, { steps: 6 });
    await page.mouse.click(pt.x, pt.y);
    await page.waitForSelector("#modal[open] form", { timeout: 6000 });
    await sleep(400);
  };
  // Fill + submit the node modal.
  const submitNode = async ({ kind, title, url }) => {
    await page.evaluate(({ kind, title, url }) => {
      const form = document.querySelector("#modal form");
      const k = form.querySelector('select[name="kind"]');
      if (kind) { k.value = kind; k.dispatchEvent(new Event("change", { bubbles: true })); }
      const t = form.querySelector('input[name="title"]');
      t.value = title;
      t.dispatchEvent(new Event("input", { bubbles: true }));
      if (url !== undefined) {
        const u = form.querySelector('input[name="url"]');
        u.value = url;
        u.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }, { kind, title, url });
    const btn = await page.evaluate(() => {
      const b = document.querySelector('#modal form button[type="submit"]');
      const r = b.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(btn.x, btn.y);
    await sleep(1200); // htmx save + nav refresh + reveal
  };
  // Click a URL row; return the popup page it opened.
  const clickUrl = async (title) => {
    const pagesBefore = await browser.pages();
    await clickRow(title);
    await sleep(1200);
    const pagesAfter = await browser.pages();
    return pagesAfter.find((p) => !pagesBefore.includes(p)) ?? null;
  };

  // --- 1. Figa's exact steps ----------------------------------
  // Hover Bookmarks, click its +, add folder01.
  const bmPt = await page.evaluate(() => {
    const s = document.querySelector('details[data-tree-id="bookmarks"] summary');
    const r = s.getBoundingClientRect();
    return { x: r.left + 60, y: r.top + r.height / 2 };
  });
  await page.mouse.move(bmPt.x, bmPt.y, { steps: 4 });
  await sleep(500);
  await clickAdd({ tree: "bookmarks" });
  await submitNode({ kind: "folder", title: "folder01" });
  check("folder01 created and visible", await rowVisible("folder01"));

  // Hover folder01, click its +, add url01 under it.
  await hoverRow("folder01");
  await clickAdd({ title: "folder01" });
  await submitNode({ kind: "link", title: "url01", url: "https://google.com" });
  check("url01 created under folder01 and visible", await rowVisible("url01"));

  // Click url01 — a new tab opens and takes focus.
  const popup = await clickUrl("url01");
  check("clicking url01 opened a new tab", !!popup);
  const appFocused = await page.evaluate(() => document.hasFocus());
  check("the app tab lost focus to the new tab (the trigger condition)", appFocused === false);
  await sleep(1600); // longer than the 600 ms hover-close grace
  check("folder01 is STILL OPEN after the tab switch (url01 visible)", await rowVisible("url01"));

  // Back to the app tab.
  if (popup) await popup.close();
  await page.bringToFront();
  await sleep(400);
  check("url01 still visible back on the app tab", await rowVisible("url01"));

  // --- 2. The toggle still works -------------------------------
  await clickRow("folder01");
  check("toggle: click folder01 closes it (url01 hidden)", !(await rowVisible("url01")));
  await clickRow("folder01");
  check("toggle: click folder01 reopens it (url01 visible)", await rowVisible("url01"));
  // The reopening click PINNED it (a click is a toggle, not a
  // hover): moving the mouse away must not close it.
  await page.mouse.move(700, 450);
  await sleep(1000);
  check("toggle: the reopened folder STAYS open with the mouse away (pinned)", await rowVisible("url01"));
  await clickRow("folder01");
  check("toggle: click folder01 closes it again", !(await rowVisible("url01")));
  await clickRow("folder01");
  check("toggle: and opens once more — no F5 needed", await rowVisible("url01"));

  // --- 3. Nested folders ---------------------------------------
  await hoverRow("folder01");
  await clickAdd({ title: "folder01" });
  await submitNode({ kind: "folder", title: "folder02" });
  check("folder02 created inside folder01", await rowVisible("folder02"));
  await hoverRow("folder02");
  await clickAdd({ title: "folder02" });
  await submitNode({ kind: "link", title: "url02", url: "https://google.com" });
  check("url02 created inside folder02 and visible", await rowVisible("url02"));
  const popup2 = await clickUrl("url02");
  check("clicking url02 opened a new tab", !!popup2);
  await sleep(1600);
  check("BOTH folders stay open after clicking the nested url02", await rowVisible("url02"));
  if (popup2) await popup2.close();
  await page.bringToFront();
  await sleep(400);
  await clickRow("folder02");
  check("nested toggle: click folder02 closes it (url02 hidden)", !(await rowVisible("url02")));
  await hoverRow("folder02");
  await clickRow("folder02");
  check("nested toggle: click folder02 reopens it", await rowVisible("url02"));

  // --- 4. Top mode ----------------------------------------------
  await page.evaluate(() => document.getElementById("nav-toggle")?.click());
  await sleep(900);
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(700);
  const trig = await page.evaluate(() => {
    const b = [...document.querySelectorAll(".topnav-root .topnav-trigger")]
      .find((e) => e.textContent.trim().startsWith("Bookmarks"));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  check("top mode: Bookmarks trigger present", !!trig);
  await page.mouse.move(trig.x, trig.y, { steps: 4 });
  await sleep(600);
  await hoverRow("folder01");
  check("top mode: folder01 reachable in the flyout", await rowVisible("url01"));
  const popup3 = await clickUrl("url01");
  check("top mode: clicking url01 opened a new tab", !!popup3);
  await sleep(1600);
  check("top mode: the flyout is STILL OPEN after the click (url01 visible)", await rowVisible("url01"));
  if (popup3) await popup3.close();
  await page.bringToFront();
  await sleep(400);
  // The trigger still opens/closes its flyout afterwards.
  await page.mouse.move(6, 400);
  await sleep(900);
  await page.mouse.move(trig.x, trig.y, { steps: 4 });
  await sleep(600);
  check("top mode: trigger flyout still opens after the click flow", await rowVisible("folder01"));
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


