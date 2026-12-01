// Left-navbar top-level pencil alignment (v0.0.36 §5). End to end
// in real headless Chromium against a fresh seed, logged in as
// admin:
//
//   The bug: hovering the top-level "Bookmarks" header in the left
//   sidebar showed its rename pencil in the MIDDLE of the row,
//   while "Administrative" (and every child row) showed theirs at
//   the right. Mechanism (app.css): a flex row shares its free
//   space EQUALLY between every `margin-left: auto` in it — the
//   pencil had one and the chevron had one, so the free space
//   split in half and the pencil sat mid-row. The rule meant to
//   zero the chevron's margin lost on specificity (0,3,0) to the
//   chevron's `margin-left: auto` rule (0,3,1). At the default
//   220px sidebar the free space was only ~5px, so both headers
//   LOOKED right — the split only showed once the sidebar was
//   dragged wider (v0.0.17), so this harness widens it to 320px
//   via --sidebar-width, the same variable the drag writes.
//
//   * left mode, 320px sidebar: the Bookmarks pencil's right edge
//     is within 2px of the Administrative pencil's right edge,
//     each pencil sits one flex gap (8px) left of its chevron, and
//     the chevron's computed margin-left is 0 (the pencil takes
//     ALL the free space now).
//   * left mode, default 220px sidebar: the two header pencils
//     still match (no regression at the width where the bug hid).
//   * a child row's pencil is right-aligned in its own row too
//     (one gap left of its row toggle).
//   * top-navbar mode is unchanged: each dropdown trigger's pencil
//     still sits one row-gap left of its toggle with the toggle
//     flush at the trigger row's right edge (the two triggers
//     size to their own labels, so their pencils sit at different
//     x — that is pre-existing top-mode geometry, not something
//     the sidebar-header fix touches: the fix is scoped to
//     `summary.side-bookmarks-head`).
//
// Run: node frontend/tests/navbar-pencil-align.test.mjs
//   (starts its own server on a random port and kills it)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-navbar-pencil-align-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let server;
async function startServer() {
  server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
async function stopServer() {
  if (server) {
    const s = server;
    server = null;
    s.kill("SIGTERM");
    await Promise.race([new Promise((r) => s.once("exit", r)), sleep(3000)]);
  }
}

async function setNavbarPosition(page, value) {
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async (v) => {
    const form = document.querySelector("#manage-site-form");
    form.querySelector(`input[name="navbar_position"][value="${v}"]`).checked = true;
    await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  }, value);
}

// Hover one sidebar header and measure its pencil + chevron.
async function measureHeader(page, label) {
  const handle = await page.evaluateHandle((lbl) => [...document.querySelectorAll("summary.side-bookmarks-head")].find(
    (s) => s.querySelector(".side-label")?.textContent?.trim() === lbl,
  ), label);
  const el = handle.asElement();
  if (!el) return null;
  await el.hover();
  await sleep(250);
  const m = await page.evaluate((lbl) => {
    const s = [...document.querySelectorAll("summary.side-bookmarks-head")].find(
      (x) => x.querySelector(".side-label")?.textContent?.trim() === lbl,
    );
    const r = (e) => {
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: Math.round(b.x), right: Math.round(b.right), display: getComputedStyle(e).display, ml: getComputedStyle(e).marginLeft };
    };
    return { pencil: r(s.querySelector(".nav-edit")), chevron: r(s.querySelector(".tree-toggle")) };
  }, label);
  await page.mouse.move(700, 500);
  await sleep(150);
  return m;
}

let browser;
try {
  await startServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.keyboard.press("Enter")]);

  // ---- left mode ---------------------------------------------------
  await setNavbarPosition(page, "left");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);

  for (const width of [320, 220]) {
    await page.evaluate((w) => document.body.style.setProperty("--sidebar-width", `${w}px`), width);
    await sleep(300);
    const bm = await measureHeader(page, "Bookmarks");
    const ad = await measureHeader(page, "Administrative");
    check(`pencil-align: left ${width}px — Bookmarks pencil visible on hover`,
      !!bm && bm.pencil.display !== "none", JSON.stringify(bm?.pencil));
    check(`pencil-align: left ${width}px — Administrative pencil visible on hover`,
      !!ad && ad.pencil.display !== "none", JSON.stringify(ad?.pencil));
    if (bm && ad) {
      check(`pencil-align: left ${width}px — Bookmarks pencil right edge matches Administrative (<=2px)`,
        Math.abs(bm.pencil.right - ad.pencil.right) <= 2,
        `bookmarks right=${bm.pencil.right} admin right=${ad.pencil.right}`);
      check(`pencil-align: left ${width}px — Bookmarks pencil sits one gap left of its chevron`,
        Math.abs((bm.chevron.x - bm.pencil.right) - 8) <= 2,
        `gap=${bm.chevron.x - bm.pencil.right}`);
      check(`pencil-align: left ${width}px — Administrative pencil sits one gap left of its chevron`,
        Math.abs((ad.chevron.x - ad.pencil.right) - 8) <= 2,
        `gap=${ad.chevron.x - ad.pencil.right}`);
      check(`pencil-align: left ${width}px — chevron margin-left is 0 (pencil takes all free space)`,
        bm.chevron.ml === "0px" && ad.chevron.ml === "0px",
        `bookmarks chevron ml=${bm.chevron.ml} admin chevron ml=${ad.chevron.ml}`);
    }
  }

  // Child row: hover the first Bookmarks child row with the real
  // mouse and check its pencil sits one gap left of its toggle.
  await page.evaluate((w) => document.body.style.setProperty("--sidebar-width", `${w}px`), 320);
  await sleep(300);
  const childBox = await page.evaluate(() => {
    const row = document.querySelector(".side-bookmarks-list .tree-row");
    if (!row) return null;
    const b = row.getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });
  if (childBox) {
    await page.mouse.move(childBox.x + childBox.w / 2, childBox.y + childBox.h / 2);
    await sleep(300);
    const child = await page.evaluate(() => {
      const row = document.querySelector(".side-bookmarks-list .tree-row");
      const p = row?.querySelector(".nav-edit");
      const t = row?.querySelector(".tree-toggle");
      if (!p || !t) return null;
      return {
        pencilRight: Math.round(p.getBoundingClientRect().right),
        toggleX: Math.round(t.getBoundingClientRect().x),
        toggleRight: Math.round(t.getBoundingClientRect().right),
        rowRight: Math.round(row.getBoundingClientRect().right),
        display: getComputedStyle(p).display,
      };
    });
    check("pencil-align: child row pencil visible on hover",
      !!child && child.display !== "none", JSON.stringify(child));
    if (child) {
      // .tree-row's own gap is .15rem (~2-3px), not the header's
      // .5rem — the pencil sits that one small gap left of the
      // toggle, and the toggle sits flush at the row's right edge.
      check("pencil-align: child row pencil sits one row-gap left of its toggle",
        child.toggleX - child.pencilRight >= 1 && child.toggleX - child.pencilRight <= 4,
        `gap=${child.toggleX - child.pencilRight}`);
      check("pencil-align: child row toggle sits flush at the row's right edge",
        Math.abs(child.toggleRight - child.rowRight) <= 2,
        `toggle right=${child.toggleRight} row right=${child.rowRight}`);
    }
  } else {
    check("pencil-align: child row exists to hover", false);
  }

  // ---- top mode: unchanged -----------------------------------------
  await setNavbarPosition(page, "top");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  // Top mode: unchanged. Move the REAL mouse over each dropdown
  // trigger (a synthetic mouseover would not set :hover, so the
  // pencil would stay display:none and prove nothing).
  // Each topnav dropdown sizes to its own label, so the two
  // triggers sit at different x — what "unchanged" means here is
  // per-trigger: the pencil sits one row-gap left of its toggle
  // and the toggle sits flush at the trigger row's right edge,
  // exactly as before the sidebar-header fix (which is scoped to
  // `summary.side-bookmarks-head` and cannot touch these rows).
  const top = {};
  for (const label of ["Bookmarks", "Administrative"]) {
    const box = await page.evaluate((lbl) => {
      const trigger = [...document.querySelectorAll(".topnav-root > .tree-row")].find(
        (r) => r.querySelector(".tree-label")?.textContent?.trim() === lbl,
      );
      if (!trigger) return null;
      const b = trigger.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    }, label);
    if (!box) { top[label] = null; continue; }
    await page.mouse.move(box.x + box.w / 2, box.y + box.h / 2);
    await sleep(300);
    top[label] = await page.evaluate((lbl) => {
      const trigger = [...document.querySelectorAll(".topnav-root > .tree-row")].find(
        (r) => r.querySelector(".tree-label")?.textContent?.trim() === lbl,
      );
      const p = trigger?.querySelector(".nav-edit");
      const t = trigger?.querySelector(".tree-toggle");
      if (!p || !t) return null;
      return {
        pencilRight: Math.round(p.getBoundingClientRect().right),
        toggleX: Math.round(t.getBoundingClientRect().x),
        toggleRight: Math.round(t.getBoundingClientRect().right),
        rowRight: Math.round(trigger.getBoundingClientRect().right),
        display: getComputedStyle(p).display,
      };
    }, label);
    await page.mouse.move(700, 500);
    await sleep(150);
  }
  check("pencil-align: top mode — Bookmarks trigger pencil visible on hover",
    !!top.Bookmarks && top.Bookmarks.display !== "none", JSON.stringify(top.Bookmarks));
  check("pencil-align: top mode — Administrative trigger pencil visible on hover",
    !!top.Administrative && top.Administrative.display !== "none", JSON.stringify(top.Administrative));
  for (const label of ["Bookmarks", "Administrative"]) {
    const t = top[label];
    if (!t) continue;
    check(`pencil-align: top mode — ${label} pencil sits one row-gap left of its toggle (unchanged)`,
      t.toggleX - t.pencilRight >= 1 && t.toggleX - t.pencilRight <= 4,
      `gap=${t.toggleX - t.pencilRight}`);
    check(`pencil-align: top mode — ${label} toggle sits flush at the trigger row's right edge (unchanged)`,
      Math.abs(t.toggleRight - t.rowRight) <= 2,
      `toggle right=${t.toggleRight} row right=${t.rowRight}`);
  }

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  await stopServer();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);
