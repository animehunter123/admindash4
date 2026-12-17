
// v0.0.53 (item 2) — menu ergonomics: ONE hover unit.
// v0.0.54 (item 2): the unit is TWO pieces for a parent row
// now — row + flyout, the parent's actions riding at the top
// of the flyout itself (no separate action cluster popup) —
// and still three pieces (row + cluster + flyout) for a LEAF
// row, which keeps its cluster. Top mode is unchanged
// (trigger + below-strip + dropdown).
//
// Figa has hand pain (carpal tunnel) from precisely
// threading the mouse to keep submenus and action icons
// open. Row + action cluster/strip + flyout (+ nested
// flyouts) are now a single hover unit: while the pointer
// is anywhere in their union — including the travel gaps
// between them — nothing closes; in left mode a parent
// row's flyout sits directly right of the row (row →
// flyout), a leaf row's flyout right of its cluster
// (row → cluster → flyout). This suite drives SLOW stepped
// real-mouse paths (12+ steps, ~90ms pauses, sampling menu
// state mid-path):
//
//   (a) left: Docs row → flyout action row, slow
//       row→pencil, flyout never closes en route,
//       click opens the editor;
//   (b) diagonal row→flyout crossing the gap → click
//       "htmx docs" works;
//   (c) nested Docs→Guides→"Setup" click, both panels
//       stay open along the path;
//   (d) park on the flyout action row for 2s → flyout
//       still open, and no cluster ever opened for the
//       parent row;
//   (e) top: trigger→dropdown→strip, park 2s → dropdown
//       still open → strip pencil opens the editor;
//   (f) leave the unit → still open at ~200ms, closed by
//       ~1000ms (grace, not instant);
//   (g) keyboard: Tab from a LEAF row into its cluster
//       keeps the flyout open; focus on a parent row's
//       flyout action row holds it with the mouse gone;
//       Esc closes it and returns focus to the row.
//
// Run: node frontend/tests/v053-menu-ergonomics.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v053-ergo-"));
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
  await login("admin", "admin");

  // --- mouse + geometry helpers ---
  let mx = 800, my = 500;
  async function moveTo(x, y) { mx = x; my = y; await page.mouse.move(x, y); }
  // Slow stepped path: `watch` (async → bool) is sampled
  // after every step; returns false if it ever failed.
  async function slowMove(to, { steps = 12, pause = 90, watch = null } = {}) {
    const fx = mx, fy = my;
    let ok = true;
    for (let i = 1; i <= steps; i++) {
      const x = fx + (to.x - fx) * (i / steps);
      const y = fy + (to.y - fy) * (i / steps);
      await moveTo(x, y);
      await sleep(pause);
      if (watch && !(await watch())) ok = false;
    }
    return ok;
  }
  const flyoutCount = () => ev(() => [...document.querySelectorAll(".tree-flyout.open")].filter((f) => {
    const r = f.getBoundingClientRect();
    return r.width > 40 && r.height > 20;
  }).length);
  const flyoutOpen = async () => (await flyoutCount()) >= 1;
  async function rowCenter(scope, title) {
    return ev((sc, t) => {
      const rows = [...document.querySelectorAll(`${sc} .tree-row`)];
      const row = rows.find((r) => r.querySelector(".tree-label")?.textContent?.trim() === t);
      if (!row) return null;
      row.scrollIntoView({ block: "center" });
      const r = row.getBoundingClientRect();
      return { x: r.x + Math.min(60, r.width / 2), y: r.y + r.height / 2, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }, scope, title);
  }
  // Centre of a button in the open flyout's action row
  // (v0.0.54: a parent row's actions live there now).
  async function actionRowBtnCenter(sel) {
    return ev((s) => {
      const b = document.querySelector(`.tree-flyout.open .tree-flyout-actions ${s}`);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
  }
  async function freshHome() {
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await sleep(600);
    await moveTo(800, 500);
  }
  // Click a nav link that may open a new tab; returns the
  // opened URL (new tab or same-tab navigation).
  async function clickNavLink(center) {
    const targets = [];
    const onTarget = (t) => targets.push(t);
    browser.on("targetcreated", onTarget);
    const navP = page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 4000 }).catch(() => null);
    await page.mouse.click(center.x, center.y);
    await sleep(700);
    browser.off("targetcreated", onTarget);
    const nt = targets.find((t) => t.type() === "page");
    if (nt) {
      const url = nt.url();
      const p = await nt.page().catch(() => null);
      if (p) await p.close().catch(() => {});
      return url;
    }
    await navP;
    return page.url();
  }

  // ================= (a) row → flyout action row → pencil =================
  await freshHome();
  const docs = await rowCenter("#sidebar", "Docs");
  check("(a) Docs row found", !!docs);
  await slowMove({ x: docs.x, y: docs.y }, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(400);
  const geom = await ev(() => {
    const row = [...document.querySelectorAll("#sidebar .tree-row")].find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Docs");
    const c = document.querySelector(".sidenav-actions.open");
    const f = document.querySelector(".tree-flyout.open");
    if (!row || !f) return null;
    const rr = row.getBoundingClientRect(), fr = f.getBoundingClientRect();
    const ar = f.querySelector(".tree-flyout-actions");
    const arRect = ar?.getBoundingClientRect();
    const listRect = f.querySelector(".tree-flyout-list")?.getBoundingClientRect();
    return {
      rowRight: rr.right, clusterOpen: !!c, flyoutLeft: fr.left, flyoutGap: fr.left - rr.right,
      actionRow: ar ? {
        buttons: [...ar.querySelectorAll("button")].map((b) => b.className),
        aboveList: !!listRect && arRect.bottom <= listRect.top + 1,
      } : null,
    };
  });
  check("(a) no cluster opens for the parent row (one popup)", geom && geom.clusterOpen === false, JSON.stringify(geom));
  check("(a) flyout sits directly right of the row (gap ~8px, no cluster slot)", geom && geom.flyoutGap >= 4 && geom.flyoutGap <= 16, JSON.stringify(geom));
  check("(a) flyout carries the action row at its top (pencil/add/clone, above the children)", geom && !!geom.actionRow && geom.actionRow.aboveList
    && JSON.stringify(geom.actionRow.buttons) === JSON.stringify(["nav-edit", "nav-add", "nav-clone"]), JSON.stringify(geom));
  const pencil = await ev(() => {
    const b = document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-edit");
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check("(a) action-row pencil found", !!pencil);
  const stayedA = await slowMove(pencil, { steps: 14, pause: 90, watch: flyoutOpen });
  check("(a) flyout never closed on the slow row→pencil path", stayedA === true);
  await page.mouse.click(pencil.x, pencil.y);
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 }).catch(() => {});
  const editorTitle = await ev(() => document.querySelector('#modal input[name="title"]')?.value ?? "");
  check("(a) pencil click opens the Docs editor", editorTitle === "Docs", editorTitle);
  await page.keyboard.press("Escape");
  await sleep(400);
  check("(a) flyout still open after the editor closes (launch pin)", await flyoutOpen());

  // ================= (b) diagonal row → flyout → click =================
  await freshHome();
  const docsB = await rowCenter("#sidebar", "Docs");
  await slowMove({ x: docsB.x, y: docsB.y }, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(400);
  const htmx = await rowCenter(".tree-flyout.open", "htmx docs");
  check("(b) htmx docs row found in the flyout", !!htmx);
  const stayedB = await slowMove({ x: htmx.x, y: htmx.y }, { steps: 16, pause: 90, watch: flyoutOpen });
  check("(b) flyout never closed on the diagonal crossing", stayedB === true);
  const openedB = await clickNavLink({ x: htmx.x, y: htmx.y });
  check("(b) clicking htmx docs opens its URL", /htmx\.org/.test(openedB), openedB);
  await sleep(300);
  check("(b) flyout still open after returning (link-click pin)", await flyoutOpen());

  // ================= (c) nested Docs → Guides → Setup =================
  await freshHome();
  const docsC = await rowCenter("#sidebar", "Docs");
  await slowMove({ x: docsC.x, y: docsC.y }, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(400);
  const guides = await rowCenter(".tree-flyout.open", "Guides");
  check("(c) Guides row found", !!guides);
  const stayedC1 = await slowMove({ x: guides.x, y: guides.y }, { steps: 14, pause: 90, watch: flyoutOpen });
  check("(c) Docs flyout stayed open travelling to Guides", stayedC1 === true);
  await page.waitForFunction(() => document.querySelectorAll(".tree-flyout.open").length >= 2, { timeout: 4000 }).catch(() => {});
  await sleep(500);
  check("(c) nested Guides flyout opened", (await flyoutCount()) >= 2, `count=${await flyoutCount()}`);
  const nestedGeom = await ev(() => {
    const fs = [...document.querySelectorAll(".tree-flyout.open")];
    if (fs.length < 2) return null;
    const rects = fs.map((f) => f.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    return { parentRight: rects[0].right, childLeft: rects[1].left };
  });
  check("(c) nested flyout chains right without overlapping its parent", nestedGeom && nestedGeom.childLeft >= nestedGeom.parentRight - 2, JSON.stringify(nestedGeom));
  const setup = await rowCenter(".tree-flyout.open", "Setup");
  check("(c) Setup row found in the nested flyout", !!setup);
  const twoOpen = async () => (await flyoutCount()) >= 2;
  const stayedC2 = await slowMove({ x: setup.x, y: setup.y }, { steps: 16, pause: 90, watch: twoOpen });
  check("(c) both flyouts stayed open on the nested diagonal", stayedC2 === true);
  const openedC = await clickNavLink({ x: setup.x, y: setup.y });
  check("(c) clicking Setup opens its URL", /wiki\.lab\.local/.test(openedC), openedC);

  // ================= (d) park on the action row 2s =================
  await freshHome();
  const docsD = await rowCenter("#sidebar", "Docs");
  await slowMove({ x: docsD.x, y: docsD.y }, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(400);
  const pencilD = await ev(() => {
    const b = document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-edit");
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check("(d) action-row pencil found", !!pencilD);
  await slowMove(pencilD, { steps: 12, pause: 80 });
  let parkOk = true;
  for (let i = 0; i < 4; i++) {
    await sleep(500);
    if (!(await flyoutOpen())) parkOk = false;
  }
  check("(d) flyout still open after parking on the action row for 2s", parkOk === true);
  const noClusterD = await ev(() => !document.querySelector(".sidenav-actions.open"));
  check("(d) no cluster opened for the parent row during the park", noClusterD === true);

  // ================= (f) leave → grace, not instant =================
  await moveTo(900, 600);
  await sleep(200);
  check("(f) flyout still open ~200ms after leaving the unit", await flyoutOpen());
  await sleep(900);
  check("(f) flyout closed by ~1100ms after leaving", !(await flyoutOpen()));
  const noClusterF = await ev(() => !document.querySelector(".sidenav-actions.open"));
  check("(f) no cluster lingers after the unit closes", noClusterF === true);

  // ================= (g) keyboard =================
  // (g1) A LEAF row's cluster is still the Tab entry to the
  // unit: Tab from the wiki/ link lands on its cluster
  // pencil, focus holds the menus with the mouse gone.
  await freshHome();
  const wikiG = await rowCenter("#sidebar", "wiki/");
  check("(g1) leaf row found", !!wikiG);
  await ev(() => {
    const row = [...document.querySelectorAll("#sidebar .tree-row")].find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "wiki/");
    row?.querySelector("a[href]")?.focus();
  });
  await sleep(200);
  const leafCluster = await ev(() => !!document.querySelector(".sidenav-actions.open"));
  check("(g1) focus on the leaf row opens its cluster immediately", leafCluster === true);
  await page.keyboard.press("Tab");
  await sleep(300);
  const tabState = await ev(() => ({
    inCluster: !!document.activeElement?.closest(".sidenav-actions.open"),
    pencil: document.activeElement?.classList.contains("nav-edit") ?? false,
  }));
  check("(g1) Tab from the leaf row lands in the cluster pencil", tabState.inCluster === true && tabState.pencil === true, JSON.stringify(tabState));
  await moveTo(900, 600);
  await sleep(1000);
  check("(g1) focus in the cluster holds it with the mouse gone", await ev(() => !!document.querySelector(".sidenav-actions.open")));
  await page.evaluate(() => document.activeElement?.blur());
  await sleep(1000);
  check("(g1) cluster closes once focus leaves too", await ev(() => !document.querySelector(".sidenav-actions.open")));
  // (g2) A PARENT row's flyout action row holds the unit by
  // focus the same way: focus the Docs action-row pencil,
  // mouse leaves, the flyout stays; Esc closes it and returns
  // focus to the Docs row.
  await freshHome();
  const docsG = await rowCenter("#sidebar", "Docs");
  await slowMove({ x: docsG.x, y: docsG.y }, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(400);
  await ev(() => {
    document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-edit")?.focus();
  });
  await sleep(200);
  const actionFocus = await ev(() => ({
    inActionRow: !!document.activeElement?.closest(".tree-flyout-actions"),
    flyout: !!document.querySelector(".tree-flyout.open"),
  }));
  check("(g2) action-row pencil takes keyboard focus", actionFocus.inActionRow === true, JSON.stringify(actionFocus));
  await moveTo(900, 600);
  await sleep(1000);
  check("(g2) focus in the action row holds the flyout with the mouse gone", await flyoutOpen());
  await page.keyboard.press("Escape");
  await sleep(300);
  const escState = await ev(() => ({
    flyout: !!document.querySelector(".tree-flyout.open"),
    focusLabel: document.activeElement?.closest(".tree-row")?.querySelector(".tree-label")?.textContent?.trim() ?? "",
    focusIsToggle: document.activeElement?.classList.contains("tree-toggle") ?? false,
  }));
  check("(g2) Esc closes the flyout", escState.flyout === false, JSON.stringify(escState));
  check("(g2) Esc returns focus to the Docs row", escState.focusLabel === "Docs", JSON.stringify(escState));

  // ================= (h) leaf row in another branch =================
  // Hover Docs open, then rest on a leaf row elsewhere in
  // the sidebar: the Docs flyout must close after the
  // grace (the old mouseout scheduled the same close) —
  // the unit anchored at the leaf does not include it.
  await freshHome();
  const docsH = await rowCenter("#sidebar", "Docs");
  await slowMove({ x: docsH.x, y: docsH.y }, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(300);
  check("(h) Docs flyout open before the leaf switch", await flyoutOpen());
  const wiki = await rowCenter("#sidebar", "wiki/");
  check("(h) leaf row found", !!wiki);
  await slowMove({ x: wiki.x, y: wiki.y }, { steps: 12, pause: 70 });
  await sleep(1100);
  check("(h) Docs flyout closed after resting on a leaf row", !(await flyoutOpen()));

  // ================= (i) parent → parent switch =================
  // Docs → Storage: Storage's flyout opens and Docs' closes,
  // and the speculative unit close scheduled during the
  // switch must not then close Storage's fresh flyout.
  await freshHome();
  const docsI = await rowCenter("#sidebar", "Docs");
  await slowMove({ x: docsI.x, y: docsI.y }, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(300);
  const storage = await rowCenter("#sidebar", "Storage");
  check("(i) Storage row found", !!storage);
  await slowMove({ x: storage.x, y: storage.y }, { steps: 12, pause: 70 });
  await sleep(500);
  const switchState = await ev(() => {
    const f = document.querySelector(".tree-flyout.open");
    return { open: !!f, hasCeph: !!f && [...f.querySelectorAll(".tree-label")].some((l) => l.textContent?.trim() === "Ceph Dashboard") };
  });
  check("(i) Storage flyout replaced Docs flyout", switchState.open && switchState.hasCeph, JSON.stringify(switchState));
  await sleep(1000);
  check("(i) Storage flyout still open past the grace (no wrongful close)", await flyoutOpen());

  // ================= (e) top mode =================
  await freshHome();
  await ev(() => document.getElementById("nav-toggle")?.click());
  await sleep(700);
  check("(e) switched to top mode", await ev(() => document.body.classList.contains("nav-top")));
  const trig = await ev(() => {
    const row = [...document.querySelectorAll(".topnav .tree-row")].find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Bookmarks");
    if (!row) return null;
    const r = row.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check("(e) Bookmarks trigger found", !!trig);
  await slowMove(trig, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(500);
  const stripGeom = await ev(() => {
    const s = document.querySelector(".topnav-actions.open");
    const f = document.querySelector(".tree-flyout.open");
    if (!s || !f) return null;
    const sr = s.getBoundingClientRect(), fr = f.getBoundingClientRect();
    return { stripBottom: sr.bottom, flyoutTop: fr.top, stripCenter: { x: sr.x + sr.width / 2, y: sr.y + sr.height / 2 } };
  });
  check("(e) strip and dropdown both open", !!stripGeom, JSON.stringify(stripGeom));
  check("(e) dropdown drops below the strip", stripGeom && stripGeom.flyoutTop >= stripGeom.stripBottom - 2, JSON.stringify(stripGeom));
  const stayedE = await slowMove(stripGeom.stripCenter, { steps: 12, pause: 90, watch: flyoutOpen });
  check("(e) dropdown stayed open travelling to the strip", stayedE === true);
  let parkE = true;
  for (let i = 0; i < 4; i++) {
    await sleep(500);
    if (!(await flyoutOpen())) parkE = false;
  }
  check("(e) dropdown still open after parking on the strip for 2s", parkE === true);
  const stripPencil = await ev(() => {
    const b = document.querySelector(".topnav-actions.open .nav-edit");
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check("(e) strip pencil found", !!stripPencil);
  const stayedE2 = await slowMove(stripPencil, { steps: 8, pause: 80, watch: flyoutOpen });
  check("(e) dropdown stayed open moving to the strip pencil", stayedE2 === true);
  await page.mouse.click(stripPencil.x, stripPencil.y);
  await sleep(600);
  const modalOpen = await ev(() => !!document.querySelector("#modal[open]"));
  check("(e) strip pencil opens its editor", modalOpen === true);
  await page.keyboard.press("Escape");
  await sleep(300);
  check("(e) dropdown still open after the editor closes", await flyoutOpen());
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


