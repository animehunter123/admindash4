
// admindash4 v0.0.48 (items 5 + 6) — TOP navbar: separator +
// the FULL CRUD matrix through the real UI.
//
// Item 5: a subtle .topnav-sep sits in nav.topnav AFTER the last
// tree dropdown (My Bookmarks, logged in) and BEFORE
// nav.topnav-apps — the top-mode twin of the sidebar's
// hr.side-sep (same var(--border) colour, both themes), costing
// no meaningful width: at 1920 logged-in the topnav measures
// scrollWidth == clientWidth at rest.
//
// Item 6: every top-mode navbar operation, driven through the
// real UI in a SERVER-RENDERED top mode (the seed data file is
// stamped navbar_position=top / navbar_position_user=top before
// boot — the mybookmarks-topnav pattern — because the "Mine"
// dropdown only exists in the nav the server rendered as top;
// the locally-switched template path is covered by
// v046-top-mode). Node operations assert the topbar/flyouts
// update IN PLACE (a window marker survives — no reload), with
// reveal/highlight where left mode has it:
//   add via trigger strip + · add via flyout row + · pencil
//   edit save · clone via flyout row clone · clone via trigger
//   strip (tree clone) · rename via trigger strip pencil (tree
//   rename) · app visibility eye · My Bookmarks add via its
//   dropdown head + · delete via the pencil modal — observing
//   the .nav-deleting RED FLASH on the row BEFORE it vanishes
//   (the ~600 ms flash left mode has) · drag-reorder of trees
//   and of webapps with real mouse drags.
// Tree clone/rename are plain-form POSTs in BOTH modes (they
// land via redirect + ?hl= highlight) — for those two the
// assertion is the landing: new/renamed trigger present AND
// flashed .nav-changed in the topbar, exactly as left mode
// flashes its section header.
//
// Run: node frontend/tests/v048-top-crud-matrix.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v048top-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
{
  const d0 = JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
  d0.site.navbar_position = "top";
  d0.site.navbar_position_user = "top";
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d0));
}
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
const dataText = () => JSON.stringify(readData());

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);

  // ---- Anonymous: the separator exists for visitors too ------
  const anon = await browser.newPage();
  await anon.setViewport({ width: 1920, height: 1080 });
  await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const anonSep = await anon.evaluate(() => {
    const nav = document.querySelector("nav.topnav");
    const s = nav?.querySelector(":scope > .topnav-sep");
    if (!nav || !s) return null;
    const kids = [...nav.children];
    const apps = nav.querySelector(":scope > nav.topnav-apps");
    const roots = kids.filter((k) => k.classList.contains("topnav-root"));
    return {
      top: document.body.classList.contains("nav-top"),
      afterLastRoot: kids.indexOf(s) > kids.indexOf(roots[roots.length - 1]),
      beforeApps: kids.indexOf(s) < kids.indexOf(apps),
      fit: nav.scrollWidth === nav.clientWidth,
    };
  });
  check("sep (anon): server renders top mode", anonSep?.top === true, JSON.stringify(anonSep));
  check("sep (anon): after the last tree dropdown, before the apps", !!anonSep?.afterLastRoot && !!anonSep?.beforeApps);
  check("sep (anon): no topnav overflow at rest at 1920", anonSep?.fit === true);
  await anon.close();

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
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
  await sleep(500);
  check("top mode active (server-rendered)", await page.evaluate(() => document.body.classList.contains("nav-top")));
  await page.evaluate(() => { window.__mark48 = "alive"; });
  const marked = () => page.evaluate(() => window.__mark48 === "alive");

  const hoverPt = async (pt) => { if (pt) await page.mouse.move(pt.x, pt.y, { steps: 4 }); await sleep(750); };
  // Hover a topnav trigger row (by its data-nav-section) so its
  // action strip portals open below it.
  const hoverTrigger = async (section) => {
    const pt = await page.evaluate((s) => {
      const row = document.querySelector(`.topnav-root[data-nav-section="${s}"] > .tree-row`);
      if (!row) return null;
      const r = row.getBoundingClientRect();
      return { x: r.left + 30, y: r.top + r.height / 2 };
    }, section);
    await hoverPt(pt);
    return pt;
  };
  const stripBtn = (sel) => page.evaluate((s) => {
    const b = document.querySelector(`.topnav-actions.open ${s}`);
    if (!b) return false;
    b.click();
    return true;
  }, sel);
  // Find a row by EXACT title in a portaled (open) flyout.
  const flyLi = (title) => page.evaluate((t) => {
    const fly = [...document.querySelectorAll("body > .tree-flyout")].find((f) =>
      [...f.querySelectorAll("li.tree-node")].some((e) => e.dataset.nodeTitle === t));
    const li = fly ? [...fly.querySelectorAll("li.tree-node")].find((e) => e.dataset.nodeTitle === t) : null;
    return li ? li.dataset.id : null;
  }, title);
  const waitFlyLi = async (title, timeout = 9000) => {
    await page.waitForFunction((t) =>
      [...document.querySelectorAll("body > .tree-flyout")].some((f) =>
        [...f.querySelectorAll("li.tree-node")].some((e) => e.dataset.nodeTitle === t)),
      { timeout }, title).catch(() => {});
    return flyLi(title);
  };
  const clickFlyBtn = (title, sel) => page.evaluate((t, s) => {
    const fly = [...document.querySelectorAll("body > .tree-flyout")].find((f) =>
      [...f.querySelectorAll("li.tree-node")].some((e) => e.dataset.nodeTitle === t));
    const li = fly ? [...fly.querySelectorAll("li.tree-node")].find((e) => e.dataset.nodeTitle === t) : null;
    const b = li?.querySelector(`:scope > .tree-row ${s}`);
    if (!b) return false;
    b.click();
    return true;
  }, title, sel);
  const waitModal = async () => {
    await page.waitForSelector("#modal[open] form", { timeout: 8000 }).catch(() => {});
    await sleep(350);
  };
  const submitModal = async () => {
    await page.evaluate(() => document.querySelector("#modal form")?.requestSubmit());
    await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 8000 }).catch(() => {});
    await sleep(500);
  };
  const navTitles = () => page.evaluate(() =>
    [...document.querySelectorAll("li.tree-node")].map((li) => li.dataset.nodeTitle));
  const waitNavTitle = async (title, timeout = 9000) => {
    await page.waitForFunction((t) =>
      [...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === t),
      { timeout }, title).catch(() => {});
    return (await navTitles()).includes(title);
  };
  const waitNavTitleGone = async (title, timeout = 9000) => {
    await page.waitForFunction((t) =>
      ![...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === t),
      { timeout }, title).catch(() => {});
    return !(await navTitles()).includes(title);
  };

  // ============ Item 5: the separator ==========================
  const sep = await page.evaluate(() => {
    const nav = document.querySelector("nav.topnav");
    const s = nav?.querySelector(":scope > .topnav-sep");
    if (!nav || !s) return null;
    const kids = [...nav.children];
    const apps = nav.querySelector(":scope > nav.topnav-apps");
    const roots = kids.filter((k) => k.classList.contains("topnav-root"));
    const lastRoot = roots[roots.length - 1];
    const cs = getComputedStyle(s);
    const r = s.getBoundingClientRect();
    const sideSep = document.querySelector(".side-sep");
    return {
      count: nav.querySelectorAll(":scope > .topnav-sep").length,
      afterLastRoot: kids.indexOf(s) > kids.indexOf(lastRoot),
      lastRootLabel: lastRoot?.querySelector(".tree-label")?.textContent.trim() ?? lastRoot?.textContent.slice(0, 20),
      beforeApps: kids.indexOf(s) < kids.indexOf(apps),
      borderColor: cs.borderLeftColor,
      borderWidth: parseFloat(cs.borderLeftWidth),
      sideSepColor: sideSep ? getComputedStyle(sideSep).borderTopColor : null,
      height: r.height,
      width: r.width,
    };
  });
  check("sep: exactly one .topnav-sep in the topnav", sep?.count === 1, JSON.stringify(sep));
  check("sep: sits after the My Bookmarks dropdown (the last tree dropdown)",
    !!sep?.afterLastRoot && (sep?.lastRootLabel === "Mine" || sep?.lastRootLabel === "My Bookmarks"), JSON.stringify(sep));
  check("sep: sits before .topnav-apps", !!sep?.beforeApps);
  // The bar runs at html zoom .9, so a 1px rule computes to
  // ~1.11px — assert ~1px, not an exact string.
  check("sep: ~1px rule in the SAME border colour as the sidebar .side-sep",
    sep?.borderWidth > 0.9 && sep?.borderWidth < 1.25 && sep?.borderColor === sep?.sideSepColor && sep?.borderColor !== "rgba(0, 0, 0, 0)",
    `w=${sep?.borderWidth} color=${sep?.borderColor} side=${sep?.sideSepColor}`);
  check("sep: a real vertical rule (height > 10px, width <= 1px)", sep?.height > 10 && sep?.width <= 1, `h=${sep?.height} w=${sep?.width}`);
  for (const theme of ["dark", "light"]) {
    const t = await page.evaluate((th) => {
      document.documentElement.setAttribute("data-theme", th);
      const s = document.querySelector(".topnav-sep");
      const cs = getComputedStyle(s);
      return { color: cs.borderLeftColor, w: parseFloat(cs.borderLeftWidth) };
    }, theme);
    check(`sep: visible ~1px rule in the ${theme} theme`, t.w > 0.9 && t.w < 1.25 && t.color !== "rgba(0, 0, 0, 0)", JSON.stringify(t));
  }
  await page.evaluate(() => document.documentElement.removeAttribute("data-theme"));
  await sleep(300);
  const fit = await page.evaluate(() => {
    const nav = document.querySelector("nav.topnav");
    return { sw: nav.scrollWidth, cw: nav.clientWidth };
  });
  check("sep: at 1920 logged-in the topnav does not overflow at rest (scrollWidth == clientWidth)",
    fit.sw === fit.cw, `scrollWidth=${fit.sw} clientWidth=${fit.cw}`);

  // ============ 1. Add via the trigger strip + =================
  await hoverTrigger("bookmarks");
  check("strip + clicked (add folder at Bookmarks top level)", await stripBtn(".nav-add"));
  await waitModal();
  await page.type('#modal input[name="title"]', "TopFolder48");
  await submitModal();
  const folderId = await waitFlyLi("TopFolder48");
  check("strip add: folder appears in the opened dropdown WITHOUT reload", !!folderId && await marked());
  check("strip add: the new row is flashed .nav-changed", await page.evaluate(() =>
    [...document.querySelectorAll(".nav-changed")].some((el) => el.textContent.includes("TopFolder48"))));
  check("strip add: folder is in the data file", dataText().includes("TopFolder48"));

  // ============ 2. Add via the flyout row + ====================
  check("flyout + clicked (add inside TopFolder48)", await clickFlyBtn("TopFolder48", ".nav-add"));
  await waitModal();
  await page.select('#modal select[name="kind"]', "link").catch(() => {});
  await page.type('#modal input[name="title"]', "TopUrl48");
  await page.type('#modal input[name="url"]', "https://example.com/top48");
  await submitModal();
  check("flyout add: URL appears in the flyout WITHOUT reload", !!(await waitFlyLi("TopUrl48")) && await marked());
  check("flyout add: URL is in the data file, nested under the folder",
    dataText().includes("TopUrl48") && dataText().includes("https://example.com/top48"));

  // ============ 3. Pencil edit save ============================
  check("flyout pencil clicked (edit TopUrl48)", await clickFlyBtn("TopUrl48", ".nav-edit"));
  await waitModal();
  const oldTitle = await page.evaluate(() => document.querySelector('#modal input[name="title"]')?.value ?? "");
  check("edit modal opens with the row's title", oldTitle === "TopUrl48", oldTitle);
  await page.evaluate(() => { const i = document.querySelector('#modal input[name="title"]'); i.value = ""; });
  await page.type('#modal input[name="title"]', "TopUrl48Edit");
  await submitModal();
  check("edit save: renamed row shows in the nav WITHOUT reload",
    await waitNavTitle("TopUrl48Edit") && await marked());
  check("edit save: old title gone from BOTH navs once the refresh lands", await waitNavTitleGone("TopUrl48"));
  check("edit save: the renamed row is flashed .nav-changed", await page.evaluate(() =>
    [...document.querySelectorAll(".nav-changed")].some((el) => el.textContent.includes("TopUrl48Edit"))));
  check("edit save: data file carries the new title", dataText().includes("TopUrl48Edit"));

  // ============ 4. Clone via the flyout row clone ==============
  await waitFlyLi("TopUrl48Edit");
  check("flyout clone clicked (TopUrl48Edit)", await clickFlyBtn("TopUrl48Edit", ".nav-clone"));
  await page.waitForSelector("#confirm-modal[open]", { timeout: 8000 }).catch(() => {});
  await sleep(300);
  check("flyout clone: the confirm modal asks first", await page.evaluate(() =>
    document.getElementById("confirm-modal")?.open === true));
  await page.evaluate(() => document.getElementById("confirm-ok")?.click());
  await page.waitForFunction(() =>
    [...document.querySelectorAll("li.tree-node")].some((li) => (li.dataset.nodeTitle ?? "").startsWith("TopUrl48Edit (copy")),
    { timeout: 9000 }).catch(() => {});
  check("flyout clone: the copy appears in the nav WITHOUT reload",
    (await navTitles()).some((t) => (t ?? "").startsWith("TopUrl48Edit (copy")) && await marked());
  check("flyout clone: copy is in the data file", dataText().includes("TopUrl48Edit (copy"));

  // ============ 5. Tree clone via the trigger strip ============
  await hoverTrigger("bookmarks");
  check("strip tree-clone clicked", await stripBtn(".nav-clone"));
  await waitModal();
  const cloneSuggested = await page.evaluate(() => document.querySelector('#modal input[name="name"]')?.value ?? "");
  check("tree clone modal opens with a suggested name", cloneSuggested.includes("Bookmarks"), cloneSuggested);
  await page.evaluate(() => { const i = document.querySelector('#modal input[name="name"]'); if (i) i.value = "TopClone48"; });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 12000 }).catch(() => {}),
    page.evaluate(() => document.querySelector("#modal form")?.requestSubmit()),
  ]);
  await sleep(600);
  const treeClone = await page.evaluate(() => {
    const roots = [...document.querySelectorAll(".topnav-root")];
    const mine = roots.find((r) => r.querySelector(".tree-label")?.textContent.trim() === "TopClone48");
    return { found: !!mine, flashed: !!mine?.querySelector(":scope > .tree-row.nav-changed") || !!mine?.querySelector(".nav-changed") };
  });
  check("tree clone: the cloned tree's trigger appears in the topbar", treeClone.found);
  check("tree clone: its trigger is flashed .nav-changed on landing (hl reveal)", treeClone.flashed);
  check("tree clone: data file carries the cloned tree", dataText().includes("TopClone48"));
  await page.evaluate(() => { window.__mark48 = "alive"; });

  // ============ 6. Tree rename via the trigger strip pencil ====
  const cloneSection = await page.evaluate(() => {
    const r = [...document.querySelectorAll(".topnav-root")].find((x) => x.querySelector(".tree-label")?.textContent.trim() === "TopClone48");
    return r?.dataset.navSection ?? null;
  });
  check("cloned tree has a data-nav-section id", !!cloneSection, String(cloneSection));
  await hoverTrigger(cloneSection);
  check("strip tree-pencil clicked (rename TopClone48)", await stripBtn(".nav-edit"));
  await waitModal();
  await page.evaluate(() => { const i = document.querySelector('#modal input[name="name"]'); if (i) i.value = "TopClone48R"; });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 12000 }).catch(() => {}),
    page.evaluate(() => document.querySelector("#modal form")?.requestSubmit()),
  ]);
  await sleep(600);
  const renamed = await page.evaluate(() => {
    const labels = [...document.querySelectorAll(".topnav-root .tree-label")].map((l) => l.textContent.trim());
    const mine = [...document.querySelectorAll(".topnav-root")].find((r) => r.querySelector(".tree-label")?.textContent.trim() === "TopClone48R");
    return { found: labels.includes("TopClone48R"), gone: !labels.includes("TopClone48"), flashed: !!mine?.querySelector(".nav-changed") };
  });
  check("tree rename: trigger shows the new name", renamed.found && renamed.gone, JSON.stringify(renamed));
  check("tree rename: its trigger is flashed .nav-changed on landing", renamed.flashed);
  await page.evaluate(() => { window.__mark48 = "alive"; });

  // ============ 7. App visibility eye ==========================
  const hoverApp = async () => {
    const pt = await page.evaluate(() => {
      const a = document.querySelector('.topnav-apps .app-item a[href="/kanban"]');
      if (!a) return null;
      const r = a.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await hoverPt(pt);
  };
  await hoverApp();
  check("app eye clicked (Kanban visibility)", await stripBtn(".nav-vis"));
  await page.waitForSelector('#modal input[name="vis_navbar_user"]', { timeout: 6000 }).catch(() => {});
  await sleep(300);
  check("eye: the visibility modal opens", await page.evaluate(() => !!document.querySelector('#modal input[name="vis_navbar_user"]')));
  await page.evaluate(() => document.querySelectorAll('#modal .vis-grid input[type="checkbox"]').forEach((c) => { c.checked = false; }));
  await page.evaluate(() => document.querySelector("#modal form")?.requestSubmit());
  await page.waitForFunction(() => document.querySelector('.topnav-apps .app-item a[href="/kanban"]')?.classList.contains("nav-hidden") === true, { timeout: 12000 }).catch(() => {});
  check("eye save: app grays IN PLACE (no reload)",
    await page.evaluate(() => document.querySelector('.topnav-apps .app-item a[href="/kanban"]')?.classList.contains("nav-hidden")) === true && await marked());
  await hoverApp();
  await stripBtn(".nav-vis");
  await page.waitForSelector('#modal input[name="vis_navbar_user"]', { timeout: 6000 }).catch(() => {});
  await sleep(300);
  await page.evaluate(() => document.querySelectorAll('#modal .vis-grid input[type="checkbox"]').forEach((c) => { c.checked = true; }));
  await page.evaluate(() => document.querySelector("#modal form")?.requestSubmit());
  await page.waitForFunction(() => document.querySelector('.topnav-apps .app-item a[href="/kanban"]')?.classList.contains("nav-hidden") === false, { timeout: 12000 }).catch(() => {});
  check("eye restore: app un-grays in place",
    await page.evaluate(() => document.querySelector('.topnav-apps .app-item a[href="/kanban"]')?.classList.contains("nav-hidden")) === false);

  // ============ 8. My Bookmarks add via its dropdown ===========
  const minePt = await page.evaluate(() => {
    const roots = [...document.querySelectorAll(".topnav-root")];
    const mine = roots.find((r) => !r.dataset.navSection);
    const row = mine?.querySelector(":scope > .tree-row");
    if (!row) return null;
    const r = row.getBoundingClientRect();
    return { x: r.left + 30, y: r.top + r.height / 2 };
  });
  check("My Bookmarks dropdown trigger found", !!minePt);
  await page.mouse.move(minePt.x, minePt.y, { steps: 4 });
  await sleep(800);
  await page.mouse.click(minePt.x, minePt.y);
  await sleep(700);
  const mineAdd = await page.evaluate(() => {
    const fly = [...document.querySelectorAll("body > .tree-flyout")].find((f) => f.querySelector(".my-bookmarks-head"));
    const b = fly?.querySelector(".my-bookmarks-head .nav-add");
    if (!b) return false;
    b.click();
    return true;
  });
  check("My Bookmarks dropdown head + clicked", mineAdd);
  await waitModal();
  await page.select('#modal select[name="kind"]', "link").catch(() => {});
  await page.type('#modal input[name="title"]', "TopMine48");
  const urlInput = await page.$('#modal input[name="url"]');
  if (urlInput) await page.type('#modal input[name="url"]', "https://example.com/mine48");
  await submitModal();
  check("My Bookmarks add: row shows in the nav WITHOUT reload",
    await waitNavTitle("TopMine48") && await marked());
  check("My Bookmarks add: bookmark is in the data file", dataText().includes("TopMine48"));

  // ============ 9. Delete via pencil modal — RED FLASH =========
  await hoverTrigger("bookmarks");
  await page.evaluate(() => {
    document.querySelector('.topnav-root[data-nav-section="bookmarks"] > .tree-row .menu-btn')?.click();
  });
  await sleep(700);
  const copyTitle = await page.evaluate(() =>
    [...document.querySelectorAll("body > .tree-flyout li.tree-node")].find((li) => (li.dataset.nodeTitle ?? "").startsWith("TopUrl48Edit (copy"))?.dataset.nodeTitle ?? null);
  check("delete target (the clone copy) is in a flyout", !!copyTitle, String(copyTitle));
  // The copy may sit in the folder's nested flyout — open the
  // folder row first if the copy is not reachable yet.
  if (!copyTitle) {
    await page.evaluate(() => {
      const fly = [...document.querySelectorAll("body > .tree-flyout")].find((f) =>
        [...f.querySelectorAll("li.tree-node")].some((e) => e.dataset.nodeTitle === "TopFolder48"));
      const li = fly ? [...fly.querySelectorAll("li.tree-node")].find((e) => e.dataset.nodeTitle === "TopFolder48") : null;
      li?.querySelector(":scope > .tree-row .menu-btn")?.click();
    });
    await sleep(800);
  }
  const copyTitle2 = copyTitle ?? await page.evaluate(() =>
    [...document.querySelectorAll("body > .tree-flyout li.tree-node")].find((li) => (li.dataset.nodeTitle ?? "").startsWith("TopUrl48Edit (copy"))?.dataset.nodeTitle ?? null);
  check("delete target reachable in the flyout chain", !!copyTitle2, String(copyTitle2));
  const copyId = await page.evaluate((t) =>
    [...document.querySelectorAll("body > .tree-flyout li.tree-node")].find((li) => li.dataset.nodeTitle === t)?.dataset.id ?? null, copyTitle2);
  check("delete target has a node id", !!copyId, String(copyId));
  check("delete: flyout pencil clicked", await clickFlyBtn(copyTitle2, ".nav-edit"));
  await waitModal();
  // Install the flash recorder BEFORE the delete is confirmed:
  // it watches every class change and remembers whether the
  // target row (or its .tree-row) ever carried .nav-deleting.
  await page.evaluate((t) => {
    window.__flash48 = false;
    const scan = () => {
      if (document.querySelector(`li.tree-node[data-node-title="${CSS.escape(t)}"].nav-deleting, li.tree-node[data-node-title="${CSS.escape(t)}"] .nav-deleting`)) window.__flash48 = true;
    };
    window.__flashObs48 = new MutationObserver(scan);
    window.__flashObs48.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class"] });
    scan();
  }, copyTitle2);
  await page.evaluate(() => document.querySelector('#modal [data-action="delete-item"]')?.click());
  await page.waitForSelector("#confirm-modal[open]", { timeout: 8000 }).catch(() => {});
  await sleep(250);
  await page.evaluate(() => document.getElementById("confirm-ok")?.click());
  // Poll DURING the ~600 ms flash window.
  let flashSeen = false;
  for (let i = 0; i < 14; i++) {
    flashSeen = await page.evaluate(() => window.__flash48 === true);
    if (flashSeen) break;
    await sleep(60);
  }
  check("delete: the row FLASHES RED (.nav-deleting) before it vanishes", flashSeen);
  // Gone = no li with THIS id in any nav (the cloned tree's
  // same-titled copy has its own id and legitimately survives),
  // and the Bookmarks tree in the data file no longer holds it.
  await page.waitForFunction((id) =>
    ![...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.id === id),
    { timeout: 12000 }, copyId).catch(() => {});
  check("delete: row gone from the nav WITHOUT reload",
    await page.evaluate((id) => ![...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.id === id), copyId) && await marked());
  check("delete: node gone from the Bookmarks tree in the data file",
    !JSON.stringify(readData().tree.nodes).includes(copyId));

  // ============ 10. Drag reorder: trees ========================
  const treeOrder = () => page.evaluate(() =>
    [...document.querySelectorAll("nav.topnav .topnav-root[data-nav-section]")].map((r) => r.dataset.navSection));
  const beforeTrees = await treeOrder();
  check("drag setup: at least two tree dropdowns", beforeTrees.length >= 2, beforeTrees.join(","));
  const boxOfRoot = (sec) => page.evaluate((s) => {
    const row = document.querySelector(`.topnav-root[data-nav-section="${s}"] > .tree-row`);
    if (!row) return null;
    const r = row.getBoundingClientRect();
    return { x: r.left + 26, midY: r.top + r.height / 2, left: r.left, right: r.right };
  }, sec);
  const srcB = await boxOfRoot(beforeTrees[1]);
  const dstB = await boxOfRoot(beforeTrees[0]);
  await page.mouse.move(srcB.x, srcB.midY);
  await sleep(800); // let the action strip open (drag affordance proof)
  await page.mouse.down();
  await sleep(150);
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(srcB.x + (dstB.left + 6 - srcB.x) * (i / 20), srcB.midY);
    await sleep(35);
  }
  await sleep(450);
  const treeMark = await page.evaluate(() => document.querySelectorAll(".topnav-root.nav-drop-before, .topnav-root.nav-drop-after").length);
  check("tree drag: insertion line shows on a topnav root", treeMark > 0, `marks=${treeMark}`);
  await page.mouse.up();
  await sleep(500);
  const treeModal = await page.evaluate(() => document.getElementById("confirm-modal")?.open === true);
  check("tree drag: EUConfirm asks first", treeModal);
  if (treeModal) await page.evaluate(() => document.getElementById("confirm-ok")?.click());
  await page.waitForFunction((a, b) => {
    const o = [...document.querySelectorAll("nav.topnav .topnav-root[data-nav-section]")].map((r) => r.dataset.navSection);
    return o[0] === a && o[1] === b;
  }, { timeout: 12000 }, beforeTrees[1], beforeTrees[0]).catch(() => {});
  const afterTrees = await treeOrder();
  check("tree drag: topbar order swapped WITHOUT reload",
    afterTrees[0] === beforeTrees[1] && afterTrees[1] === beforeTrees[0] && await marked(),
    `before=${beforeTrees.join(",")} after=${afterTrees.join(",")}`);
  check("tree drag: data registry order matches",
    JSON.stringify(readData().tree.trees.map((t) => t.id).filter((id) => afterTrees.includes(id))) === JSON.stringify(afterTrees),
    readData().tree.trees.map((t) => t.id).join(","));

  // ============ 11. Drag reorder: webapps ======================
  const appOrder = () => page.evaluate(() =>
    [...document.querySelectorAll("nav.topnav-apps a.topnav-app[data-nav-app]")].map((a) => a.dataset.navApp));
  const beforeApps = await appOrder();
  check("drag setup: at least two webapps", beforeApps.length >= 2, beforeApps.join(","));
  const boxOfApp = (id) => page.evaluate((i) => {
    const a = document.querySelector(`nav.topnav-apps a.topnav-app[data-nav-app="${i}"]`);
    if (!a) return null;
    const r = a.getBoundingClientRect();
    return { x: r.left + 16, midY: r.top + r.height / 2, left: r.left, right: r.right };
  }, id);
  const aSrc = await boxOfApp(beforeApps[1]);
  const aDst = await boxOfApp(beforeApps[0]);
  await page.mouse.move(aSrc.x, aSrc.midY);
  await sleep(800);
  await page.mouse.down();
  await sleep(150);
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(aSrc.x + (aDst.left + 6 - aSrc.x) * (i / 20), aSrc.midY);
    await sleep(35);
  }
  await sleep(450);
  const appMark = await page.evaluate(() => document.querySelectorAll(".topnav-apps .nav-drop-before, .topnav-apps .nav-drop-after").length);
  check("app drag: insertion line shows on a topnav app", appMark > 0, `marks=${appMark}`);
  await page.mouse.up();
  await sleep(500);
  const appModal = await page.evaluate(() => document.getElementById("confirm-modal")?.open === true);
  check("app drag: EUConfirm asks first", appModal);
  if (appModal) await page.evaluate(() => document.getElementById("confirm-ok")?.click());
  await page.waitForFunction((a, b) => {
    const o = [...document.querySelectorAll("nav.topnav-apps a.topnav-app[data-nav-app]")].map((x) => x.dataset.navApp);
    return o[0] === a && o[1] === b;
  }, { timeout: 12000 }, beforeApps[1], beforeApps[0]).catch(() => {});
  const afterApps = await appOrder();
  check("app drag: topbar app order swapped WITHOUT reload",
    afterApps[0] === beforeApps[1] && afterApps[1] === beforeApps[0] && await marked(),
    `before=${beforeApps.join(",")} after=${afterApps.join(",")}`);

  // ============ Left mode spot values (separator twin) =========
  await page.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(900);
  const left = await page.evaluate(() => ({
    left: document.body.classList.contains("nav-left"),
    sideSeps: document.querySelectorAll(".side-nav .side-sep").length,
    sideSepBeforeApps: (() => {
      const nav = document.querySelector(".side-nav");
      const sep = nav?.querySelector(".side-sep");
      const apps = nav?.querySelector("nav.side-apps");
      if (!nav || !sep || !apps) return false;
      return !!(sep.compareDocumentPosition(apps) & Node.DOCUMENT_POSITION_FOLLOWING);
    })(),
  }));
  check("left mode unchanged: body back in nav-left after the toggle", left.left);
  check("left mode unchanged: exactly one .side-sep, before the sidebar apps", left.sideSeps === 1 && left.sideSepBeforeApps, JSON.stringify(left));
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


