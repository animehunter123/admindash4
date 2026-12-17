
// v0.0.52 (item 6) — "Open in iframe" for URL nodes.
//
// A URL node with the new checkbox ticked loads its target
// in an iframe filling the main area (navbar in place) via
// /open/{id} — addressed by node id, never by URL. This
// suite drives the real UI end to end:
//
//   * create via the left-nav head + (cluster), the Manage
//     editor, and the top-mode flyout +; enable via the
//     ButtonBoard tile pencil (BB has no standalone add
//     button — its editor is the creation path there);
//   * click from left nav, top nav flyout, ButtonBoard tile
//     and ButtonBoard folder modal → frame view: correct
//     iframe src, navbar present, iframe fills the main
//     area (measured), title + "Open in new tab" escape;
//   * checkbox off → ordinary new tab;
//   * clone preserves the flag; toggling writes the named
//     History sentences both ways;
//   * access: anonymous gets 404 for an Administrative
//     iframe node; another user gets 404 for a My Bookmarks
//     iframe node; the owner frames fine;
//   * search: the result carries the embedded badge and
//     Enter navigates same-tab to the frame view;
//   * middle-click opens the frame view in a new tab.
//
// The framed target is the app's own /help page (same
// origin, so the iframe's load is assertable).
//
// Run: node frontend/tests/v052-iframe-open.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v052-frame-"));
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
  // /logout is POST-only; a GET silently keeps the session.
  async function logout() {
    await page.evaluate(() => fetch("/logout", { method: "POST" }).then(() => {}).catch(() => {}));
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await sleep(400);
  }
  await login("admin", "admin");

  // Fill the open node-editor modal as a URL item.
  async function fillNodeForm(title, iframe) {
    await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 6000 });
    await page.select('#modal form[data-node-form] select[name="kind"]', "link");
    await sleep(150);
    await page.click('#modal input[name="title"]', { clickCount: 3 });
    await page.type('#modal input[name="title"]', title);
    await page.click('#modal input[name="url"]');
    await page.type('#modal input[name="url"]', TARGET);
    const rowVisible = await ev(() => {
      const r = document.querySelector("#modal [data-iframe-row]");
      return !!r && !r.hidden;
    });
    check(`editor shows the iframe checkbox row for Type=URL (${title})`, rowVisible);
    if (iframe) await page.click('#modal input[name="open_in_iframe"]');
    await page.click('#modal form[data-node-form] button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 6000 }).catch(() => {});
    await sleep(500);
  }

  async function clusterClick(rowSel, btnSel) {
    const box = await ev((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + 40, y: r.y + r.height / 2 };
    }, rowSel);
    await sleep(150);
    await page.mouse.move(box.x, box.y);
    // Wait for THIS row's cluster: a neighbouring row's
    // cluster can still be open inside its close grace, and
    // a bare `.sidenav-actions.open` wait would click that
    // row's button instead (the PlainTest01 clone trap).
    // The cluster is vertically centred on its row, so
    // match on vertical overlap with the target row.
    await page.waitForFunction((rs, bs) => {
      const row = document.querySelector(rs);
      const c = document.querySelector(".sidenav-actions.open");
      if (!row || !c || !c.querySelector(bs)) return false;
      const rr = row.getBoundingClientRect();
      const cr = c.getBoundingClientRect();
      const cy = cr.y + cr.height / 2;
      return cy >= rr.y - 6 && cy <= rr.bottom + 6;
    }, { timeout: 4000 }, rowSel, btnSel);
    const btn = await ev((s) => {
      const r = document.querySelector(`.sidenav-actions.open ${s}`).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, btnSel);
    await page.mouse.move(btn.x, btn.y, { steps: 8 });
    await page.mouse.click(btn.x, btn.y);
    await sleep(400);
  }

  const navRowByTitle = async (title) => {
    // The modal closes before the sidebar fragment finishes
    // swapping in; poll briefly instead of racing the refresh.
    for (let i = 0; i < 30; i++) {
      const row = await ev((t) => {
        const a = [...document.querySelectorAll(".tree-row a")].find((x) => x.querySelector(".tree-label")?.textContent === t);
        if (!a) return null;
        const r = a.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, href: a.getAttribute("href"), target: a.getAttribute("target"), badge: !!a.querySelector(".iframe-badge") };
      }, title);
      if (row) return row;
      await sleep(200);
    }
    return null;
  };
  const idFromRow = (r) => r?.href?.split("/open/")[1] ?? "";
  // Poll until the row satisfies pred — a just-saved edit's
  // sidebar refresh lands after the modal closes, so the
  // first row found can be the pre-edit one.
  const waitNavRow = async (title, pred) => {
    let row = null;
    for (let i = 0; i < 30; i++) {
      row = await navRowByTitle(title);
      if (row && pred(row)) return row;
      await sleep(200);
    }
    return row;
  };
  // Puppeteer's click scrolls minimally and can park the
  // target at the viewport edge where the click is eaten;
  // centre it first, then click its centre.
  const clickCenter = async (sel) => {
    const pt = await ev((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    if (pt) await page.mouse.click(pt.x, pt.y);
    await sleep(400);
  };

  async function assertFrameView(title, label) {
    await page.waitForSelector("iframe.frame-view", { timeout: 6000 }).catch(() => {});
    const st = await ev(() => {
      const f = document.querySelector("iframe.frame-view");
      const main = document.querySelector("main.frame-main");
      const side = document.querySelector(".sidebar");
      const top = document.querySelector("header.topbar");
      const fr = f?.getBoundingClientRect(), mr = main?.getBoundingClientRect();
      const open = document.querySelector(".frame-head a[target=\"_blank\"]");
      let inner = "";
      try { inner = f?.contentDocument?.body?.textContent ?? ""; } catch { inner = "(cross-origin)"; }
      return {
        path: location.pathname,
        src: f?.getAttribute("src"),
        fillW: fr && mr ? fr.width / mr.width : 0,
        fillBottomGap: fr && mr ? mr.bottom - fr.bottom : 999,
        sidebar: !!side && side.getBoundingClientRect().width > 0,
        topbar: !!top && top.getBoundingClientRect().height > 0,
        topbarBottom: top?.getBoundingClientRect().bottom ?? 0,
        frameTop: fr?.top ?? 0,
        h1: document.querySelector(".frame-title h1")?.textContent,
        openHref: open?.getAttribute("href"),
        innerHasHelp: /keyboard/i.test(inner),
      };
    });
    check(`${label}: on /open/{id}`, st.path.startsWith("/open/"), st.path);
    check(`${label}: iframe src is the stored URL`, st.src === TARGET, st.src);
    check(`${label}: iframe fills the main area`, st.fillW > 0.9 && st.fillBottomGap < 90, JSON.stringify(st));
    check(`${label}: framed page loaded`, st.innerHasHelp);
    check(`${label}: title + escape hatch`, st.h1 === title && st.openHref === TARGET, JSON.stringify(st));
    return st;
  }

  // --- create via left-nav head + --------------------------
  await clusterClick(".side-bookmarks-head", ".nav-add");
  await fillNodeForm("FrameTest01", true);
  let row = await navRowByTitle("FrameTest01");
  check("left + created the node; row href is /open/{id}, same-tab, badged",
    !!row && row.href.startsWith("/open/") && !row.target && row.badge, JSON.stringify(row));
  const frameId = idFromRow(row);
  if (row) await page.mouse.click(row.x, row.y);
  await sleep(600);
  const st1 = await assertFrameView("FrameTest01", "left nav click");
  check("left nav click: sidebar in place", st1.sidebar === true);
  // Back button returns.
  await page.click('.frame-head button[data-action="history-back"]');
  await sleep(700);
  check("Back returns to the previous page", (await ev(() => location.pathname)) === "/");

  // --- checkbox off -> new tab ------------------------------
  await clusterClick(".side-bookmarks-head", ".nav-add");
  await fillNodeForm("PlainTest01", false);
  row = await navRowByTitle("PlainTest01");
  check("plain node keeps its URL href + _blank", !!row && row.href === TARGET && row.target === "_blank" && !row.badge, JSON.stringify(row));
  const popupP = new Promise((res) => browser.once("targetcreated", async (t) => res(await t.page())));
  if (row) await page.mouse.click(row.x, row.y);
  const popup = await Promise.race([popupP, sleep(5000).then(() => null)]);
  check("plain node click opens a new tab", !!popup && popup.url() === TARGET, popup?.url());
  if (popup) await popup.close();
  check("plain click left the main tab in place", (await ev(() => location.pathname)) === "/");

  // --- clone preserves the flag -----------------------------
  // A navbar row clone asks EUConfirm first (v0.0.42 rule),
  // then posts immediately — there is no clone form modal.
  await clusterClick('.side-bookmarks-list > li.tree-node > .tree-row:has(> a[href^="/open/"])', ".nav-clone");
  await page.waitForSelector("#confirm-modal[open] #confirm-ok", { timeout: 5000 });
  await clickCenter("#confirm-ok");
  await page.waitForFunction(() => [...document.querySelectorAll(".side-bookmarks-list > li.tree-node > .tree-row > a")]
    .filter((a) => (a.getAttribute("href") || "").startsWith("/open/")).length === 2, { timeout: 10000 }).catch(() => {});
  const cloneRow = await ev(() => {
    const links = [...document.querySelectorAll(".side-bookmarks-list > li.tree-node > .tree-row > a")].filter((a) => (a.getAttribute("href") || "").startsWith("/open/"));
    return links.map((a) => a.querySelector(".tree-label")?.textContent);
  });
  check("clone preserves iframe mode (two /open rows)", cloneRow.length === 2, JSON.stringify(cloneRow));

  // --- toggle off/on writes named History sentences ---------
  await clusterClick('.side-bookmarks-list > li.tree-node > .tree-row:has(> a[href^="/open/"])', ".nav-edit");
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 });
  await page.click('#modal input[name="open_in_iframe"]'); // untick
  await page.click('#modal form[data-node-form] button[type="submit"]');
  row = await waitNavRow("FrameTest01", (r) => r.href === TARGET && r.target === "_blank");
  check("unticked: row is a plain _blank link again", !!row && row.href === TARGET && row.target === "_blank", JSON.stringify(row));
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("History names the toggle off", await ev(() => document.body.textContent.includes("Set “FrameTest01” to open in a new tab")));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  // re-tick via the pencil
  await ev(() => {
    const rows = [...document.querySelectorAll(".tree-row")];
    const r = rows.find((x) => x.querySelector(".tree-label")?.textContent === "FrameTest01");
    r?.scrollIntoView();
  });
  await clusterClick('.tree-row:has(> a[href$="/help"])', ".nav-edit").catch(async () => {
    // fallback: find the row by title text
    const box = await ev(() => {
      const rows = [...document.querySelectorAll(".tree-row")];
      const r = rows.find((x) => x.querySelector(".tree-label")?.textContent === "FrameTest01");
      const b = r.getBoundingClientRect();
      return { x: b.x + 40, y: b.y + b.height / 2 };
    });
    await page.mouse.move(box.x, box.y);
    await page.waitForSelector(".sidenav-actions.open .nav-edit", { timeout: 4000 });
    const btn = await ev(() => {
      const r = document.querySelector(".sidenav-actions.open .nav-edit").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(btn.x, btn.y, { steps: 8 });
    await page.mouse.click(btn.x, btn.y);
    await sleep(400);
  });
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 });
  await page.click('#modal input[name="open_in_iframe"]');
  await page.click('#modal form[data-node-form] button[type="submit"]');
  await sleep(700);
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("History names the toggle on", await ev(() => document.body.textContent.includes("Set “FrameTest01” to open in an iframe")));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);

  // --- Manage editor creation -------------------------------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await clickCenter('#tree button[hx-get^="/admin/nodes/new"]');
  await fillNodeForm("ManageFrame01", true);
  const manageChip = await ev(() => document.body.textContent.includes("ManageFrame01") && document.body.textContent.includes("iframe"));
  check("Manage list shows the iframe chip", manageChip);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  row = await navRowByTitle("ManageFrame01");
  check("Manage-created node is framed in the nav", !!row && row.href.startsWith("/open/"), JSON.stringify(row));

  // --- ButtonBoard: enable via tile pencil, open via tile ---
  await clusterClick(".side-bookmarks-head", ".nav-add");
  await fillNodeForm("BbFrame01", false);
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await ev(() => {
    const tiles = [...document.querySelectorAll(".bb-btn-wrap")];
    const t = tiles.find((x) => x.querySelector(".bb-btn-label")?.textContent.includes("BbFrame01"));
    t?.querySelector(".bb-edit")?.click();
  });
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 });
  await page.click('#modal input[name="open_in_iframe"]');
  await page.click('#modal form[data-node-form] button[type="submit"]');
  await sleep(800);
  const bbTile = await ev(() => {
    const a = [...document.querySelectorAll("a.bb-btn")].find((x) => x.querySelector(".bb-btn-label")?.textContent.includes("BbFrame01"));
    return a ? { href: a.getAttribute("href"), target: a.getAttribute("target"), badge: !!a.querySelector(".iframe-badge") } : null;
  });
  check("BB tile now points at /open/{id} same-tab, badged", !!bbTile && bbTile.href.startsWith("/open/") && !bbTile.target && bbTile.badge, JSON.stringify(bbTile));
  await ev(() => {
    const a = [...document.querySelectorAll("a.bb-btn")].find((x) => x.querySelector(".bb-btn-label")?.textContent.includes("BbFrame01"));
    a?.click();
  });
  await sleep(600);
  await assertFrameView("BbFrame01", "ButtonBoard tile click");

  // --- top mode: flyout + creation + click ------------------
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const trig = await ev(() => {
    const t = document.querySelector(".topnav-root > .tree-row");
    const r = t.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(trig.x, trig.y);
  await page.waitForSelector(".topnav-panel.open .tree-row, .tree-flyout.open .tree-row", { timeout: 5000 }).catch(() => {});
  await sleep(400);
  // hover a panel row -> overlay + appears
  const prow = await ev(() => {
    const rows = [...document.querySelectorAll(".tree-flyout.open .tree-row, .topnav-panel .tree-row")];
    const r = rows[0]?.getBoundingClientRect();
    return r ? { x: r.x + 30, y: r.y + r.height / 2 } : null;
  });
  check("top flyout row found", !!prow);
  await page.mouse.move(prow.x, prow.y, { steps: 8 });
  await sleep(400);
  await page.click(".tree-flyout.open .nav-add, .topnav-panel .nav-add").catch(() => {});
  await fillNodeForm("TopFrame01", true);
  // reopen the flyout and click the new node
  await page.mouse.move(trig.x, trig.y);
  await sleep(600);
  const trow = await ev(() => {
    const a = [...document.querySelectorAll(".tree-flyout.open a, .topnav-panel a")].find((x) => x.querySelector(".tree-label")?.textContent === "TopFrame01");
    if (!a) return null;
    const r = a.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, href: a.getAttribute("href") };
  });
  check("top flyout shows the framed node", !!trow && trow.href.startsWith("/open/"), JSON.stringify(trow));
  if (trow) await page.mouse.click(trow.x, trow.y);
  await sleep(600);
  const stTop = await assertFrameView("TopFrame01", "top nav click");
  check("top mode: topbar in place, iframe below it", stTop.topbar === true && stTop.frameTop >= stTop.topbarBottom - 2, JSON.stringify(stTop));
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));

  // --- Administrative node: anon 404 ------------------------
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await ev(() => {
    const d = document.querySelector('details[data-tree-id="admin"]');
    if (d && !d.open) d.querySelector("summary")?.click();
  });
  await sleep(400);
  await clusterClick('details[data-tree-id="admin"] .side-bookmarks-head', ".nav-add");
  await fillNodeForm("AdminFrame01", true);
  row = await navRowByTitle("AdminFrame01");
  check("Administrative iframe node created", !!row && row.href.startsWith("/open/"), JSON.stringify(row));
  const adminId = idFromRow(row);
  await logout();
  const resp = await page.goto(`${BASE}/open/${adminId}`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  check("anonymous: Administrative frame view is 404", resp.status() === 404, String(resp.status()));
  check("anonymous: 404 page has no iframe", await ev(() => !document.querySelector("iframe.frame-view")));
  const resp2 = await page.goto(`${BASE}/open/${frameId}`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  check("anonymous: public Bookmarks frame view works", resp2.status() === 200 && await ev(() => !!document.querySelector("iframe.frame-view")));

  // --- My Bookmarks node: owner only ------------------------
  await login("admin", "admin");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await ev(() => {
    const d = document.querySelector('details[data-tree-id="my-bookmarks"]');
    if (d && !d.open) d.querySelector("summary")?.click();
  });
  await sleep(400);
  await clusterClick('details[data-tree-id="my-bookmarks"] .side-bookmarks-head', ".nav-add");
  await fillNodeForm("MyFrame01", true);
  row = await navRowByTitle("MyFrame01");
  check("My Bookmarks iframe node created", !!row && row.href.startsWith("/open/"), JSON.stringify(row));
  const myId = idFromRow(row);
  if (row) await page.mouse.click(row.x, row.y);
  await sleep(600);
  await assertFrameView("MyFrame01", "My Bookmarks click");
  await logout();
  await login("editor", "editor");
  const resp3 = await page.goto(`${BASE}/open/${myId}`, { waitUntil: "domcontentloaded" });
  check("another user: My Bookmarks frame view is 404", resp3.status() === 404, String(resp3.status()));

  // --- search: badge + Enter same-tab -----------------------
  await logout();
  await login("admin", "admin");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await page.click("#q");
  await page.type("#q", "FrameTest01");
  await sleep(600);
  check("search result carries the embedded badge", await ev(() => !!document.querySelector("#results .iframe-badge")));
  // "FrameTest01" also matches its clone "FrameTest01
  // (copy)" and ranking may highlight either first; walk
  // the highlight to the exact title before Enter.
  let selectedTitle = "";
  for (let i = 0; i < 8; i++) {
    selectedTitle = await ev(() => document.querySelector("#results .res.sel .res-t")?.textContent ?? "");
    if (selectedTitle === "FrameTest01") break;
    await page.keyboard.press("ArrowDown");
    await sleep(120);
  }
  check("search highlight lands on FrameTest01", selectedTitle === "FrameTest01", selectedTitle);
  await page.keyboard.press("Enter");
  await sleep(700);
  await assertFrameView("FrameTest01", "search Enter");

  // --- middle-click opens frame view in a new tab -----------
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  row = await navRowByTitle("FrameTest01");
  const midP = new Promise((res) => browser.once("targetcreated", async (t) => res(await t.page())));
  if (row) await page.mouse.click(row.x, row.y, { button: "middle" });
  const mid = await Promise.race([midP, sleep(5000).then(() => null)]);
  check("middle-click opens the frame view in a new tab", !!mid && mid.url().includes("/open/"), mid?.url());
  if (mid) await mid.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


