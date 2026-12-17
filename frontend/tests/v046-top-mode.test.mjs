
// admindash4 v0.0.46 (items 8 + 9) — top mode parity.
//
// Item 8: a webapp item's visibility eye used to OVERLAY the app
// link's right edge in top mode, swallowing its clicks. The eye
// now rides in a `.topnav-actions` strip inside the app item —
// the same below-the-item strip the tree triggers use — so the
// item stays fully clickable and the eye hangs below it.
//
// Item 9: top-mode navbar CRUD never refreshed until F5 when the
// browser had switched modes locally: refreshTopNav fetches the
// current page, but the SERVER renders its own default mode —
// with a left-mode server the fetched top bar rides inside
// <template id="topbar-template">, invisible to querySelector,
// so the refresh silently no-opped (and revealNavNode's flyout
// walk missed the topbar's <div> roots). Both are fixed; this
// suite runs the whole flow in a locally-switched top mode:
//
//   1. Hover an app item → the eye appears in a strip BELOW it;
//      clicking the app label navigates; the eye opens the
//      visibility modal.
//   2. Add a node via a trigger's strip + → it appears (in the
//      opened dropdown flyout) WITHOUT reload, flashed with
//      .nav-changed.
//   3. Visibility toggle via the eye modal → the app grays in
//      place, no reload; toggling back restores it.
//   4. Delete the added node via its flyout pencil → gone
//      without reload.
//
// Run: node frontend/tests/v046-top-mode.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v046top-"));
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
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));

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
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  // Switch to top mode LOCALLY (the server default stays left —
  // the exact configuration item 9 was broken in).
  await page.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(800);
  check("top mode active (locally switched)", await page.evaluate(() => document.body.classList.contains("nav-top")));

  const hoverEl = async (selector) => {
    const pt = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, selector);
    if (pt) await page.mouse.move(pt.x, pt.y);
    await sleep(750);
    return pt;
  };

  // --- Item 8: the eye lives in a strip BELOW the app item -------
  await hoverEl('.topnav-apps .app-item a[href="/kanban"]');
  const stripInfo = await page.evaluate(() => {
    const strip = document.querySelector(".topnav-actions.open");
    const item = document.querySelector('.topnav-apps .app-item a[href="/kanban"]')?.closest(".app-item");
    if (!strip || !item) return null;
    const sr = strip.getBoundingClientRect();
    const ir = item.getBoundingClientRect();
    return {
      hasEye: !!strip.querySelector(".nav-vis"),
      stripTop: sr.top, itemBottom: ir.bottom,
      eyeVisible: !!strip.querySelector(".nav-vis") && sr.height > 0,
    };
  });
  check("hover app item: strip opens with the eye in it", !!stripInfo?.hasEye, JSON.stringify(stripInfo));
  check("the strip hangs BELOW the app item (never covers it)",
    !!stripInfo && stripInfo.stripTop >= stripInfo.itemBottom - 2,
    `stripTop=${stripInfo?.stripTop} itemBottom=${stripInfo?.itemBottom}`);

  // Clicking the app label navigates (the eye no longer blocks it).
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 8000 }),
    page.click('.topnav-apps .app-item a[href="/kanban"]'),
  ]);
  check("clicking the app item navigates to the app", page.url().includes("/kanban"), page.url());
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await sleep(400);
  check("still in top mode after navigation", await page.evaluate(() => document.body.classList.contains("nav-top")));

  // The eye (in the strip) opens the visibility modal.
  await hoverEl('.topnav-apps .app-item a[href="/kanban"]');
  await page.evaluate(() => document.querySelector(".topnav-actions.open .nav-vis")?.click());
  await page.waitForSelector('#modal input[name="vis_navbar_user"]', { timeout: 5000 }).catch(() => {});
  await sleep(400);
  check("clicking the strip eye opens the visibility modal",
    await page.evaluate(() => !!document.querySelector('#modal input[name="vis_navbar_user"]')));

  // --- Item 9c: visibility toggle grays in place ------------------
  await page.evaluate(() => {
    document.querySelectorAll('#modal .vis-grid input[type="checkbox"]').forEach((c) => { c.checked = false; });
  });
  await page.evaluate(() => document.querySelector("#modal form")?.requestSubmit());
  await sleep(1600);
  const grayed = await page.evaluate(() =>
    document.querySelector('.topnav-apps .app-item a[href="/kanban"]')?.classList.contains("nav-hidden"));
  check("visibility save: app grays IN PLACE (no reload)", grayed === true);
  // Restore: reopen the eye modal and re-check everything.
  await hoverEl('.topnav-apps .app-item a[href="/kanban"]');
  await page.evaluate(() => document.querySelector(".topnav-actions.open .nav-vis")?.click());
  await page.waitForSelector('#modal input[name="vis_navbar_user"]', { timeout: 5000 }).catch(() => {});
  await sleep(400);
  await page.evaluate(() => {
    document.querySelectorAll('#modal .vis-grid input[type="checkbox"]').forEach((c) => { c.checked = true; });
  });
  await page.evaluate(() => document.querySelector("#modal form")?.requestSubmit());
  await sleep(1600);
  const ungrayed = await page.evaluate(() =>
    document.querySelector('.topnav-apps .app-item a[href="/kanban"]')?.classList.contains("nav-hidden"));
  check("visibility restore: app un-grays in place", ungrayed === false);

  // --- Item 9a: add via the strip + appears + highlight -----------
  await hoverEl(".topnav .topnav-root > .tree-row");
  const addClicked = await page.evaluate(() => {
    const add = document.querySelector(".topnav-actions.open .nav-add");
    if (!add) return false;
    add.click();
    return true;
  });
  check("strip + clicked", addClicked);
  await page.waitForSelector("#modal form", { timeout: 5000 });
  await sleep(400);
  await page.type('#modal input[name="title"]', "TopAdd46");
  await page.evaluate(() => document.querySelector("#modal form")?.requestSubmit());
  // v0.0.53: wait for the reveal itself instead of a fixed
  // 1800ms — under full-battery load the two sequential nav
  // refreshes (sidebar, then topnav) can outlast the sleep,
  // and the .nav-changed flash (3.4s) must be read while it
  // is still up. Same assertions below.
  await page.waitForFunction(
    () => [...document.querySelectorAll("body > .tree-flyout")].some((f) => f.textContent.includes("TopAdd46")),
    { timeout: 10000 },
  ).catch(() => {});
  const added = await page.evaluate(() => {
    const fly = [...document.querySelectorAll("body > .tree-flyout")].find((f) => f.textContent.includes("TopAdd46"));
    const changed = [...document.querySelectorAll(".nav-changed")].some((el) => el.textContent.includes("TopAdd46"));
    return { inFlyout: !!fly, changed };
  });
  check("top-mode add: node appears WITHOUT reload (in the opened dropdown)", added.inFlyout);
  check("top-mode add: the changed row carries the .nav-changed highlight", added.changed);
  check("top-mode add: node is in the data file",
    JSON.stringify(readData().tree.nodes).includes("TopAdd46"));

  // --- Item 9b: delete via the flyout pencil, gone w/o reload -----
  const pencilClicked = await page.evaluate(() => {
    const fly = [...document.querySelectorAll("body > .tree-flyout")].find((f) => f.textContent.includes("TopAdd46"));
    const row = fly ? [...fly.querySelectorAll("li.tree-node > .tree-row")].find((r) => r.textContent.includes("TopAdd46")) : null;
    const pencil = row?.querySelector(".nav-edit");
    if (!pencil) return false;
    pencil.click();
    return true;
  });
  check("flyout pencil clicked for the new node", pencilClicked);
  await page.waitForSelector('#modal [data-action="delete-item"]', { timeout: 5000 }).catch(() => {});
  await sleep(400);
  await page.evaluate(() => document.querySelector('#modal [data-action="delete-item"]')?.click());
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 }).catch(() => {});
  await sleep(300);
  await page.click("#confirm-ok");
  await sleep(1800);
  // Gone from every NAV structure (the undo toast legitimately
  // still NAMES the item — it offers to undo the delete — so a
  // whole-body text scan would false-positive on it).
  const gone = await page.evaluate(() =>
    ![...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === "TopAdd46"));
  check("top-mode delete: node gone from the navs WITHOUT reload", gone);
  check("top-mode delete: node gone from the data file",
    !JSON.stringify(readData().tree.nodes).includes("TopAdd46"));
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


