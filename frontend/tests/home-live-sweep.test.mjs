

// Home-page live sweep (v0.0.30 §3): every action available on
// the home page must show its result WITHOUT an F5, logged in AND
// logged out. One harness, real Chromium, no reload between an
// action and its assertion (a single reload at the end is the
// control for the theme only — it proves the change persisted).
//
// Logged in (admin), DATA has Links + ButtonBoard homepage panels
// turned on (the seed ships them off):
//   board post / pin / clone / edit / delete — the composer swaps
//     #board-list via htmx and the action buttons reloadBoard();
//   widget launch — the §2 fix (activity list, no reload);
//   link edit — a Links-panel pencil rename must reach the Links
//     panel, the home ButtonBoard tile AND search at once;
//   link add-by-clone — the edit modal's Clone button (the only
//     add path reachable from home itself; /admin/tree holds the
//     "New top-level item" form, and arriving home from there is a
//     fresh load, so nothing can go stale on that path);
//   theme toggle — applyTheme is immediate by design;
//   search — typing filters instantly, and a renamed entry is
//     searchable under its new name at once (EURefreshSearchIndex).
// Logged out:
//   board posting is NOT available (v0.0.16: login required — the
//     New-post button does not render, so there is nothing stale
//     to test; the board is read-only);
//   theme + search are live; the widget activity panel is
//     admin-only, so its absence is the check.
//
// Run: node frontend/tests/home-live-sweep.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-home-sweep-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
{
  const d0 = JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
  for (const id of ["links", "buttonboard"]) {
    const a = d0.apps.find((x) => x.id === id);
    if (a) a.visibility.homepage = true;
  }
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d0));
}
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4". The copy is byte-identical; only the path differs.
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

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
process.on("exit", () => { try { server.kill("SIGKILL"); } catch {} });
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

let failures = [];
let passes = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (cond) passes += 1;
  else failures.push(name);
}

const POST_TITLE = "SWEEP-Post 1234";
const POST_TITLE_EDITED = "SWEEP-Post-Edited 4321";
const LINK_NEW = "Docs-Sweep 4321";

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.click('button[type="submit"]'),
    page.waitForNavigation({ waitUntil: "networkidle0" }),
  ]);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  const boardText = () => page.evaluate(() => document.getElementById("board-list")?.textContent ?? "");
  const postIdFor = (title) =>
    page.evaluate((t) => {
      const el = [...document.querySelectorAll("[data-post-id]")].find((e) => e.textContent.includes(t));
      return el?.dataset.postId ?? null;
    }, title);
  const countIn = (sel, needle) =>
    page.evaluate((s, n) => {
      const el = document.querySelector(s);
      if (!el) return -1;
      return el.textContent.split(n).length - 1;
    }, sel, needle);
  const confirmOk = async () => {
    await page.waitForFunction(() => document.getElementById("confirm-modal")?.open, { timeout: 5000 });
    await page.click("#confirm-ok");
    await sleep(1500);
  };
  const searchFor = async (q) => {
    await page.evaluate(() => {
      const input = document.getElementById("q");
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.type("#q", q);
    await sleep(800);
    return page.evaluate(() => document.getElementById("results")?.textContent ?? "");
  };

  check("setup: board panel present", await page.evaluate(() => !!document.getElementById("panel-board")));
  check("setup: widgets panel present", await page.evaluate(() => !!document.getElementById("panel-widgets")));
  check("setup: links panel present", await page.evaluate(() => !!document.getElementById("panel-links")));
  check("setup: buttonboard panel present", await page.evaluate(() => !!document.getElementById("panel-buttonboard")));
  check("setup: seed post Welcome! is on the board", (await boardText()).includes("Welcome!"));

  // --- Search (basic, logged in) ---------------------------------
  const searchBasic = await searchFor("proxmox");
  check("search logged in: typing finds Proxmox with no reload", searchBasic.toLowerCase().includes("proxmox"), JSON.stringify(searchBasic.slice(0, 200)));

  // --- Board: new post -------------------------------------------
  await page.click('button[hx-get="/panels/board/compose"]');
  await page.waitForFunction(() => !!document.querySelector("#composer form.composer"), { timeout: 5000 });
  await page.waitForFunction(() => !!document.querySelector("#composer .tt-content"), { timeout: 8000 });
  await page.type('#composer input[name="title"]', POST_TITLE);
  await page.click("#composer .tt-content");
  await page.type("#composer .tt-content", "SWEEP body 1234");
  await page.click('#composer button[type="submit"]');
  await page.waitForFunction(
    (t) => document.getElementById("board-list")?.textContent.includes(t),
    { timeout: 8000 }, POST_TITLE,
  );
  check("board post: new post appears with no reload", (await boardText()).includes(POST_TITLE));
  const postId = await postIdFor(POST_TITLE);
  check("board post: new post has an id", !!postId, String(postId));

  // --- Board: pin -------------------------------------------------
  const pinBefore = await page.evaluate((id) => document.querySelector(`button[data-board-action="pin"][data-board-id="${id}"]`)?.getAttribute("aria-pressed"), postId);
  await page.click(`button[data-board-action="pin"][data-board-id="${postId}"]`);
  await sleep(1500);
  const pinAfter = await page.evaluate((id) => document.querySelector(`button[data-board-action="pin"][data-board-id="${id}"]`)?.getAttribute("aria-pressed"), postId);
  check("board pin: pin state flips with no reload", pinBefore !== pinAfter && pinAfter !== null, `before=${pinBefore} after=${pinAfter}`);

  // --- Board: clone -----------------------------------------------
  const cloneCountBefore = await countIn("#board-list", POST_TITLE);
  await page.click(`button[data-board-action="clone"][data-board-id="${postId}"]`);
  await confirmOk();
  const cloneCountAfter = await countIn("#board-list", POST_TITLE);
  check("board clone: a second copy appears with no reload", cloneCountAfter === cloneCountBefore + 1, `before=${cloneCountBefore} after=${cloneCountAfter}`);

  // --- Board: edit -------------------------------------------------
  await page.click(`[data-post-id="${postId}"] button[title="Edit this post"]`);
  await page.waitForFunction(
    (t) => document.querySelector('#composer input[name="title"]')?.value === t,
    { timeout: 5000 }, POST_TITLE,
  );
  await page.evaluate((t) => {
    const el = document.querySelector('#composer input[name="title"]');
    el.value = t;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, POST_TITLE_EDITED);
  await page.click('#composer button[type="submit"]');
  await page.waitForFunction(
    (t) => document.getElementById("board-list")?.textContent.includes(t),
    { timeout: 8000 }, POST_TITLE_EDITED,
  );
  check("board edit: edited title appears with no reload", (await boardText()).includes(POST_TITLE_EDITED));

  // --- Board: delete ----------------------------------------------
  await page.click(`[data-post-id="${postId}"] button[data-action="delete-post"]`);
  await confirmOk();
  await sleep(500);
  check("board delete: deleted post is gone with no reload", !(await boardText()).includes(POST_TITLE_EDITED));
  check("board delete: the clone survives (only one copy deleted)", (await countIn("#board-list", POST_TITLE)) === 1);

  // --- Widget launch → activity (§2) -------------------------------
  await page.click('#panel-widgets button[data-widget-launch="clock001"]');
  await page.waitForFunction(
    () => document.getElementById("widget-modal")?.open
      && !!document.querySelector("#widget-modal-body .widget-workbench"),
    { timeout: 8000 },
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.getElementById("widget-modal")?.open, { timeout: 5000 });
  await sleep(1200);
  const histAfterLaunch = await page.evaluate(() => document.querySelector("details.widget-history")?.textContent ?? "");
  check("widget launch: activity shows the launch with no reload", histAfterLaunch.includes("clock001") && /LAUNCH/i.test(histAfterLaunch), JSON.stringify(histAfterLaunch.slice(0, 300)));

  // --- Link edit (tree change → home) ------------------------------
  // Rename "Docs" from its Links-panel pencil. The sidebar has a
  // pencil with the same label, so scope to #panel-links — and the
  // pencil is hover-revealed (.card h3:hover .nav-edit), so hover
  // the card heading first, like the stale harness does for the
  // sidebar pencil.
  const hoverLinksPencil = async (label) => {
    const pt = await page.evaluate((l) => {
      const btn = document.querySelector(`#panel-links button.nav-edit[aria-label="${l}"]`);
      const h = btn?.closest("h3") ?? btn?.closest("li") ?? btn?.closest("article");
      // The card may sit below the fold (Docs is the third card) —
      // a hover point outside the viewport never fires :hover, so
      // scroll it into the middle of the viewport first.
      h?.scrollIntoView({ block: "center" });
      const r = h?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    }, label);
    await sleep(300);
    if (pt) await page.mouse.move(pt.x, pt.y);
    await page.waitForFunction(
      (l) => getComputedStyle(document.querySelector(`#panel-links button.nav-edit[aria-label="${l}"]`)).display !== "none",
      { timeout: 5000 }, label,
    );
  };
  // Click the pencil with a single in-page el.click() on a freshly
  // re-queried element: page.click() resolves the handle first and
  // then scrolls/clicks, and this panel's own refresh (a rename
  // swaps #panel-links innerHTML) can replace the node in between
  // — "Node is detached from document". The hover above is what
  // proves the pencil is revealable; the click itself is the same
  // event htmx listens for.
  const clickLinksPencil = async (label) => {
    await hoverLinksPencil(label);
    // Clear the previous edit form first: a closed modal keeps its
    // last form in #modal-body, and the wait below (title ===
    // LINK_NEW) would pass instantly on the STALE rename form —
    // then the fresh htmx swap detaches the button mid-click
    // ("Node is detached from document"). With the body cleared,
    // the wait can only pass on the fresh form.
    await page.evaluate(() => { const b = document.getElementById("modal-body"); if (b) b.innerHTML = ""; });
    await page.evaluate((l) => {
      document.querySelector(`#panel-links button.nav-edit[aria-label="${l}"]`)?.click();
    }, label);
  };
  await clickLinksPencil("Edit Docs");
  await page.waitForFunction(
    () => document.querySelector('#modal-body input[name="title"]')?.value === "Docs",
    { timeout: 5000 },
  );
  await page.evaluate((t) => {
    const el = document.querySelector('#modal-body input[name="title"]');
    el.value = t;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, LINK_NEW);
  await page.click('#modal-body button[type="submit"]');
  await page.waitForFunction(() => !document.getElementById("modal")?.open, { timeout: 5000 });
  // v0.0.54: the post-save home refresh fetches the fragments
  // in turn and the Links panel can land 2–4 s after the modal
  // closes (measured: the clone below shows up between +2 s
  // and +4 s) — a fixed 2 s sleep raced it. Wait for the
  // panel to actually show the new name instead.
  await page.waitForFunction((t) => (document.getElementById("panel-links")?.textContent ?? "").includes(t), { timeout: 8000 }, LINK_NEW).catch(() => {});
  check("link edit: Links panel shows the new name with no reload", (await page.evaluate(() => document.getElementById("panel-links")?.textContent ?? "")).includes(LINK_NEW));
  check("link edit: home ButtonBoard tile shows the new name with no reload", (await page.evaluate(() => document.getElementById("panel-buttonboard")?.textContent ?? "")).includes(LINK_NEW));
  const searchRenamed = await searchFor("Docs-Sweep");
  check("link edit: search finds the new name with no reload", searchRenamed.includes(LINK_NEW), JSON.stringify(searchRenamed.slice(0, 200)));

  // --- Link add-by-clone (edit modal Clone) ------------------------
  const linkCountBefore = await countIn("#panel-links", LINK_NEW);
  await clickLinksPencil(`Edit ${LINK_NEW}`);
  await page.waitForFunction(
    (t) => document.querySelector('#modal-body input[name="title"]')?.value === t,
    { timeout: 5000 }, LINK_NEW,
  );
  await page.click('#modal-body [data-action="clone-item"]');
  await page.waitForFunction(() => !document.getElementById("modal")?.open, { timeout: 5000 });
  // v0.0.54: same post-save refresh race as the edit above
  // (the second copy lands 2–4 s after the modal closes) —
  // wait for the count instead of sleeping a fixed 2 s.
  await page.waitForFunction((t, before) =>
    (document.getElementById("panel-links")?.textContent.split(t).length - 1) === before + 1,
    { timeout: 8000 }, LINK_NEW, linkCountBefore).catch(() => {});
  const linkCountAfter = await countIn("#panel-links", LINK_NEW);
  check("link clone: a second copy appears in the Links panel with no reload", linkCountAfter === linkCountBefore + 1, `before=${linkCountBefore} after=${linkCountAfter}`);

  // --- Theme toggle -------------------------------------------------
  // Home has no #theme-picker (that select lives on Manage) — the
  // home control is the v0.0.20 compact details.nav-theme dropdown
  // in the navbar: open it, click the "light" option, and setTheme
  // applies at once (applyTheme + POST /prefs/theme).
  const pickTheme = async (pg, id) => {
    await pg.evaluate(() => { document.querySelector("details.nav-theme")?.setAttribute("open", ""); });
    await pg.click(`button.nav-theme-option[data-theme-id="${id}"]`);
    await sleep(500);
  };
  // "ocean", not "light": headless Chrome's OS theme resolves to
  // light by default, so picking light would pass even if the
  // toggle did nothing — ocean proves the change happened.
  const themeBefore = await page.evaluate(() => document.documentElement.dataset.theme);
  await pickTheme(page, "ocean");
  const themeAfter = await page.evaluate(() => document.documentElement.dataset.theme);
  check("theme toggle: theme applies immediately with no reload", themeAfter === "ocean", `before=${themeBefore} after=${themeAfter}`);
  await page.reload({ waitUntil: "networkidle0" });
  check("theme toggle control: ocean persists after reload", await page.evaluate(() => document.documentElement.dataset.theme === "ocean"));
  await pickTheme(page, "dark");
  await sleep(300);

  // --- Logged out ---------------------------------------------------
  const anonCtx = await browser.createBrowserContext();
  const anon = await anonCtx.newPage();
  await anon.setViewport({ width: 1440, height: 900 });
  try {
    await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    check("anon: no New-post button (posting needs login, v0.0.16)", await anon.evaluate(() => !document.querySelector('button[hx-get="/panels/board/compose"]')));
    check("anon: no widget activity panel (admin-only)", await anon.evaluate(() => !document.querySelector("details.widget-history")));
    check("anon: board is still readable", await anon.evaluate(() => (document.getElementById("board-list")?.textContent ?? "").includes("Welcome!")));
    await pickTheme(anon, "ocean");
    check("anon theme: theme applies immediately with no reload", await anon.evaluate(() => document.documentElement.dataset.theme === "ocean"));
    await anon.type("#q", "proxmox");
    await sleep(800);
    const anonSearch = await anon.evaluate(() => document.getElementById("results")?.textContent ?? "");
    check("anon search: typing finds Proxmox with no reload", anonSearch.toLowerCase().includes("proxmox"), JSON.stringify(anonSearch.slice(0, 200)));
  } finally {
    await anonCtx.close();
  }
} finally {
  await browser?.close();
  server.kill();
}

console.log(`\n${passes} passed, ${failures.length} failed${failures.length ? ": " + failures.join("; ") : ""}`);
process.exit(failures.length ? 1 : 0);




