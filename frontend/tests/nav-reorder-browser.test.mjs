
// admindash4 v0.0.42 — navbar TREE + WEBAPP drag-to-reorder,
// REAL mouse drags in real Chromium (the verify-through-real-UI
// rule: the row-drag suites exist because jsdom passed a dead
// feature in v0.0.37).
//
// What this proves, in LEFT nav mode as admin:
//   1. The Administrative tree section drags ABOVE Bookmarks by
//      its header: blue insertion line, EUConfirm on drop, then
//      the sidebar order, the DATA FILE registry order and the
//      Manage tree-switcher tab order all agree.
//   2. The reorder's Undo toast (through its confirm modal)
//      restores the previous order everywhere.
//   3. A sidebar WEBAPP link drags above its neighbour: sidebar
//      order, data-file app order and the Manage "Pages &
//      sections" row order all agree; Undo restores.
//   4. ON the Manage page itself, a navbar app drag reorders the
//      Pages & sections table LIVE (ad4:changed -> /admin/nav-order)
//      without a reload and without touching a field the admin
//      had already edited (sentinel value survives).
//
// Run: node frontend/tests/nav-reorder-browser.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-navreorder-"));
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
const registryIds = () => readData().tree.trees.map((t) => t.id);
const appIds = () => [...readData().apps].sort((a, b) => a.order - b.order).map((a) => a.id);

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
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
  check("left nav mode", await page.evaluate(() => document.body.classList.contains("nav-left")));
  check("seed registry order is bookmarks, admin", JSON.stringify(registryIds()) === JSON.stringify(["bookmarks", "admin"]), registryIds().join(","));

  const boxOf = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    // Drag from the LEFT part of the element (the label), never
    // over the right-hand action buttons.
    return { x: r.left + 30, top: r.top, height: r.height, midY: r.top + r.height / 2, topY: r.top + 6, botY: r.bottom - 4 };
  }, sel);

  async function realDrag(srcSel, dstSel, dstEdge, expectText) {
    const s = await boxOf(srcSel);
    const d = await boxOf(dstSel);
    if (!s || !d) { check(`drag ${expectText}: elements found`, false, `src=${!!s} dst=${!!d}`); return false; }
    const targetY = dstEdge === "top" ? d.topY : d.botY;
    await page.mouse.move(s.x, s.midY);
    await page.mouse.down();
    await sleep(120);
    for (let i = 1; i <= 20; i++) {
      await page.mouse.move(s.x, s.midY + (targetY - s.midY) * (i / 20));
      await sleep(35);
    }
    await sleep(450);
    const marks = await page.evaluate(() =>
      [...document.querySelectorAll(".nav-drop-before,.nav-drop-after")].length);
    check(`drag ${expectText}: blue insertion line shows`, marks > 0, `marks=${marks}`);
    await page.mouse.up();
    await sleep(500);
    const modal = await page.evaluate(() => {
      const dlg = document.getElementById("confirm-modal");
      return dlg?.open ? (document.getElementById("confirm-message")?.textContent ?? "") : null;
    });
    check(`drag ${expectText}: EUConfirm asks first`, modal !== null && modal.includes(expectText), (modal ?? "(no modal)").slice(0, 120));
    if (modal === null) return false;
    await page.evaluate(() => document.getElementById("confirm-ok").click());
    await sleep(1000);
    return true;
  }

  const sidebarTreeOrder = () => page.evaluate(() =>
    [...document.querySelectorAll(".side-nav details.side-bookmarks[data-nav-section]")].map((d) => d.dataset.navSection));
  const sidebarAppOrder = () => page.evaluate(() =>
    [...document.querySelectorAll("nav.side-apps a.side-link[data-nav-app]")].map((a) => a.dataset.navApp));

  const undoLast = async (what) => {
    // Click the NEWEST undo toast (the last one carrying a token
    // that was not already on screen): earlier actions' toasts
    // live 20 s and stack, and undoing the WRONG one restores a
    // different change entirely (measured: the topnav step once
    // undid the live-sync app reorder instead of the tree one).
    const sel = await page.evaluate(() => {
      const all = [...document.querySelectorAll(".toast[data-undo-token]")];
      const t = all[all.length - 1];
      return t ? t.dataset.undoToken : null;
    });
    const btn = sel ? await page.$(`.toast[data-undo-token="${sel}"] .undo-btn`) : null;
    check(`${what}: undo toast with Undo button`, !!btn);
    if (!btn) return;
    await btn.click();
    await sleep(400);
    const modal = await page.evaluate(() => document.getElementById("confirm-modal")?.open === true);
    check(`${what}: Undo asks in the confirm modal`, modal);
    if (modal) await page.evaluate(() => document.getElementById("confirm-ok").click());
    await sleep(1000);
  };

  // ---- 1. Tree drag: Administrative above Bookmarks ----
  const okTree = await realDrag(
    '.side-nav details[data-nav-section="admin"] > summary',
    '.side-nav details[data-nav-section="bookmarks"] > summary',
    "top",
    "Administrative",
  );
  check("tree drag confirmed", okTree);
  // v0.0.54: same post-confirm refresh race as the app drag
  // below (the nav re-render lands 1–3 s after the confirm) —
  // wait for the sidebar order instead of reading it at once.
  await page.waitForFunction(() => {
    const o = [...document.querySelectorAll(".side-nav details.side-bookmarks[data-nav-section]")].map((d) => d.dataset.navSection);
    return o[0] === "admin" && o[1] === "bookmarks";
  }, { timeout: 8000 }).catch(() => {});
  check("sidebar tree order is admin, bookmarks", JSON.stringify(await sidebarTreeOrder()) === JSON.stringify(["admin", "bookmarks"]), (await sidebarTreeOrder()).join(","));
  check("data registry order is admin, bookmarks", JSON.stringify(registryIds()) === JSON.stringify(["admin", "bookmarks"]), registryIds().join(","));
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const tabOrder = await page.evaluate(() =>
    [...document.querySelectorAll(".tree-switch a.tree-switch-tab")].map((a) => a.textContent.trim()));
  check("Manage tree tabs follow the registry order", tabOrder[0]?.startsWith("Administrative") && tabOrder[1]?.startsWith("Bookmarks"), tabOrder.join(" | "));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  // ---- 2. Undo restores the tree order ----
  await undoLast("tree reorder");
  check("undo restored data registry order", JSON.stringify(registryIds()) === JSON.stringify(["bookmarks", "admin"]), registryIds().join(","));
  // v0.0.54: the undo's nav re-render races the same way as the
  // drag above — wait for the sidebar order to come back.
  await page.waitForFunction(() => {
    const o = [...document.querySelectorAll(".side-nav details.side-bookmarks[data-nav-section]")].map((d) => d.dataset.navSection);
    return o[0] === "bookmarks" && o[1] === "admin";
  }, { timeout: 8000 }).catch(() => {});
  check("undo restored sidebar tree order", JSON.stringify(await sidebarTreeOrder()) === JSON.stringify(["bookmarks", "admin"]), (await sidebarTreeOrder()).join(","));

  // ---- 3. App drag: second sidebar app above the first ----
  const appsBefore = await sidebarAppOrder();
  check("at least two sidebar apps to drag", appsBefore.length >= 2, appsBefore.join(","));
  const [firstApp, secondApp] = appsBefore;
  const nameOf = (id) => page.evaluate((i) =>
    document.querySelector(`nav.side-apps a.side-link[data-nav-app="${i}"]`)?.textContent?.trim() ?? i, id);
  const secondName = await nameOf(secondApp);
  const okApp = await realDrag(
    `nav.side-apps a.side-link[data-nav-app="${secondApp}"]`,
    `nav.side-apps a.side-link[data-nav-app="${firstApp}"]`,
    "top",
    secondName,
  );
  check("app drag confirmed", okApp);
  // v0.0.54: the post-confirm nav refresh lands 1–3 s after the
  // confirm click (measured: the topnav reorder below shows up
  // between +1 s and +3 s) and realDrag only sleeps 1 s — wait
  // for the sidebar order to actually swap instead of reading
  // it while the old DOM is still on screen.
  await page.waitForFunction((f, s) => {
    const o = [...document.querySelectorAll("nav.side-apps a.side-link[data-nav-app]")].map((a) => a.dataset.navApp);
    return o[0] === s && o[1] === f;
  }, { timeout: 8000 }, firstApp, secondApp).catch(() => {});
  const appsAfter = await sidebarAppOrder();
  check("sidebar app order swapped", appsAfter[0] === secondApp && appsAfter[1] === firstApp, appsAfter.slice(0, 3).join(","));
  const dataApps = appIds();
  const visOrder = dataApps.filter((id) => appsAfter.includes(id));
  check("data app order matches the sidebar", JSON.stringify(visOrder.slice(0, appsAfter.length)) === JSON.stringify(appsAfter), `data=${visOrder.slice(0, 3).join(",")} side=${appsAfter.slice(0, 3).join(",")}`);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const rowOrder = await page.evaluate(() =>
    [...document.querySelectorAll("#manage-apps-form tr[data-app-row]")].map((r) => r.dataset.appRow));
  const rowVis = rowOrder.filter((id) => appsAfter.includes(id));
  check("Manage Pages & sections rows follow the app order", JSON.stringify(rowVis.slice(0, appsAfter.length)) === JSON.stringify(appsAfter), rowVis.slice(0, 3).join(","));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await undoLast("app reorder");
  check("undo restored sidebar app order", JSON.stringify(await sidebarAppOrder()) === JSON.stringify(appsBefore), (await sidebarAppOrder()).slice(0, 3).join(","));

  // ---- 4. Live Manage sync: drag in the Manage page's own navbar ----
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const sentinel = await page.evaluate(() => {
    const input = document.querySelector('#manage-site-form input[name="site_title"], form[data-manage-label="Site settings"] input[type="text"]');
    if (!input) return null;
    input.value = "ZqxSentinelTitle";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  });
  check("sentinel typed into a Manage field", sentinel === true);
  const manageAppsBefore = await page.evaluate(() =>
    [...document.querySelectorAll("#manage-apps-form tr[data-app-row]")].map((r) => r.dataset.appRow));
  const sideAppsOnManage = await sidebarAppOrder();
  const [mFirst, mSecond] = sideAppsOnManage;
  const mSecondName = await nameOf(mSecond);
  const okLive = await realDrag(
    `nav.side-apps a.side-link[data-nav-app="${mSecond}"]`,
    `nav.side-apps a.side-link[data-nav-app="${mFirst}"]`,
    "top",
    mSecondName,
  );
  check("live-sync app drag confirmed", okLive);
  // v0.0.54: the live sync (ad4:changed -> /admin/nav-order)
  // reorders the table asynchronously; the old fixed 600 ms
  // sleep raced it — wait for the expected order instead.
  const expected = manageAppsBefore.filter((id) => id !== mSecond);
  expected.splice(expected.indexOf(mFirst), 0, mSecond);
  await page.waitForFunction((exp) => {
    const o = [...document.querySelectorAll("#manage-apps-form tr[data-app-row]")].map((r) => r.dataset.appRow);
    return JSON.stringify(o) === JSON.stringify(exp);
  }, { timeout: 8000 }, expected).catch(() => {});
  const manageAppsAfter = await page.evaluate(() =>
    [...document.querySelectorAll("#manage-apps-form tr[data-app-row]")].map((r) => r.dataset.appRow));
  check("Manage table reordered LIVE (no reload)", JSON.stringify(manageAppsAfter) === JSON.stringify(expected), `before=${manageAppsBefore.slice(0, 3).join(",")} after=${manageAppsAfter.slice(0, 3).join(",")}`);
  const sentinelAfter = await page.evaluate(() =>
    document.querySelector('#manage-site-form input[name="site_title"], form[data-manage-label="Site settings"] input[type="text"]')?.value ?? null);
  check("the in-progress field edit survived the live sync", sentinelAfter === "ZqxSentinelTitle", String(sentinelAfter));
  // ---- 5. Top mode: the same drags on the topnav roots ----
  // Switch the SITE to top mode for logged-in users (real
  // Manage radio + save), reload, and drag the Administrative
  // dropdown left of Bookmarks by its trigger row.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await page.click('input[name="navbar_position_user"][value="top"]');
  await page.evaluate(() => {
    const radio = document.querySelector('input[name="navbar_position_user"][value="top"]');
    radio?.closest("form")?.querySelector('button[type="submit"]')?.click();
  });
  // v0.0.44 harness repair: the Manage save schedules its own
  // location.reload() 900 ms after the response (pre-existing
  // design). Sleeping exactly 900 ms and then navigating races
  // that reload — under the larger v0.0.44 bundle the reload now
  // wins and aborts this goto (net::ERR_ABORTED). Wait for the
  // app's reload to land first, THEN navigate.
  await page.waitForNavigation({ waitUntil: "networkidle0", timeout: 5000 }).catch(() => {});
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("top nav mode", await page.evaluate(() => document.body.classList.contains("nav-top")));
  const topOrder = () => page.evaluate(() =>
    [...document.querySelectorAll("nav.topnav .topnav-root[data-nav-section]")].map((d) => d.dataset.navSection));
  check("topnav starts bookmarks, admin", JSON.stringify(await topOrder()) === JSON.stringify(["bookmarks", "admin"]), (await topOrder()).join(","));
  const topBox = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    // v0.0.44: the press point is the MENU BUTTON's centre, not a
    // fixed +26px offset — in the fit-icons stage a trigger is
    // only ~55px wide now that the action buttons no longer
    // reserve in-flow space (Fix 1), and +26px lands on the
    // chevron toggle, which never arms a drag. The menu button
    // is the trigger's natural grab surface in every stage.
    const mb = el.querySelector(".menu-btn")?.getBoundingClientRect();
    return {
      x: mb ? mb.left + mb.width / 2 : r.left + 26,
      midX: r.left + r.width / 2,
      leftX: r.left + 6,
      y: mb ? mb.top + mb.height / 2 : r.top + r.height / 2,
    };
  }, sel);
  const tSrc = await topBox('.topnav-root[data-nav-section="admin"] .tree-row');
  const tDst = await topBox('.topnav-root[data-nav-section="bookmarks"] .tree-row');
  check("topnav roots measurable", !!tSrc && !!tDst);
  if (tSrc && tDst) {
    await page.mouse.move(tSrc.x, tSrc.y);
    await page.mouse.down();
    await sleep(120);
    for (let i = 1; i <= 20; i++) {
      await page.mouse.move(tSrc.x + (tDst.leftX - tSrc.x) * (i / 20), tSrc.y);
      await sleep(35);
    }
    await sleep(450);
    const marks = await page.evaluate(() =>
      [...document.querySelectorAll(".topnav-root.nav-drop-before,.topnav-root.nav-drop-after")].length);
    check("topnav drag: blue insertion line shows", marks > 0, `marks=${marks}`);
    await page.mouse.up();
    await sleep(500);
    const modal = await page.evaluate(() => {
      const dlg = document.getElementById("confirm-modal");
      return dlg?.open ? (document.getElementById("confirm-message")?.textContent ?? "") : null;
    });
    check("topnav drag: EUConfirm asks first", modal !== null && modal.includes("Administrative"), (modal ?? "(no modal)").slice(0, 110));
    if (modal !== null) await page.evaluate(() => document.getElementById("confirm-ok").click());
    // v0.0.54: same post-confirm refresh race as the sidebar
    // app drag above (measured: the order lands between +1 s
    // and +3 s) — wait for it instead of a fixed 1 s sleep.
    await page.waitForFunction(() => {
      const o = [...document.querySelectorAll("nav.topnav .topnav-root[data-nav-section]")].map((d) => d.dataset.navSection);
      return o[0] === "admin" && o[1] === "bookmarks";
    }, { timeout: 8000 }).catch(() => {});
    check("topnav order is admin, bookmarks", JSON.stringify(await topOrder()) === JSON.stringify(["admin", "bookmarks"]), (await topOrder()).join(","));
    check("topnav drag wrote the registry order", JSON.stringify(registryIds()) === JSON.stringify(["admin", "bookmarks"]), registryIds().join(","));
    await undoLast("topnav tree reorder");
    check("topnav undo restored the registry order", JSON.stringify(registryIds()) === JSON.stringify(["bookmarks", "admin"]), registryIds().join(","));
  }
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(400);
}
console.log(failures === 0 ? "nav-reorder-browser: all passed" : `nav-reorder-browser: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


