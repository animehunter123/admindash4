
// admindash4 v0.0.38 — navbar "+" add: INSTANT render + row
// alignment (Figa's photo report on v0.0.37: items added via the
// Administrative "+" appeared only after F5 and sat misaligned
// with a "?" icon).
//
// Root causes fixed (see notes/changelogs/CHANGELOG-v0.0.38.md):
//   - isNodeMutationRequest compared paths literally, so the
//     Administrative/clone forms (hx-post="/admin/nodes?tree=…")
//     never triggered the nav refresh — Bookmarks (bare path)
//     worked, the admin tree needed F5.
//   - The refresh swapped in fresh markup with the admin section
//     CLOSED (its render default), so even a refreshed add was
//     hidden until the section was re-opened. Open sections are
//     now snapshotted and restored across the swap.
//
// What this proves in real Chromium, LEFT mode:
//   1. Adding a root link via the Administrative "+" (real UI:
//      hover + -> modal form -> submit) makes the row appear in
//      the sidebar WITHOUT a reload, with the section still open.
//   2. Geometry: in BOTH trees, every root row's label shares
//      the same left edge (within 1px) — folders and links alike,
//      including the just-added link.
//   3. Cloning a tree from its HEADER clone button lands back on
//      the page and the new tree's section is in the sidebar
//      without F5.
//
// Run: node frontend/tests/navbar-refresh-align.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-refresh-"));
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

  // Open the Administrative section, then hover its header and
  // click the header "+" (adds a top-level item).
  await page.evaluate(() => {
    const det = document.querySelector('details.side-bookmarks[data-tree-id="admin"]');
    if (det && !det.open) det.querySelector("summary").click();
  });
  await sleep(400);
  // v0.0.52: header actions live in the hover cluster,
  // portaled outside the summary — hover, wait for the
  // cluster, click the button's centre.
  const headClusterClick = async (treeId, btnSel) => {
    const headSel = `details.side-bookmarks[data-tree-id="${treeId}"] > summary`;
    await page.hover(headSel);
    await page.waitForFunction((hs, bs) => {
      const head = document.querySelector(hs);
      const c = document.querySelector(".sidenav-actions.open");
      if (!head || !c || !c.querySelector(bs)) return false;
      const hr = head.getBoundingClientRect();
      const cr = c.getBoundingClientRect();
      const cy = cr.y + cr.height / 2;
      return cy >= hr.y - 6 && cy <= hr.bottom + 6;
    }, { timeout: 5000 }, headSel, btnSel);
    const pt = await page.evaluate((bs) => {
      const r = document.querySelector(`.sidenav-actions.open ${bs}`).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, btnSel);
    await page.mouse.move(pt.x, pt.y, { steps: 6 });
    await page.mouse.click(pt.x, pt.y);
    await sleep(300);
  };
  await headClusterClick("admin", ".nav-add");
  // The node form arrives in the shared modal (#modal-body).
  await page.waitForFunction(() => {
    const dlg = document.getElementById("modal");
    return dlg?.open && dlg.querySelector('form[hx-post^="/admin/nodes"]');
  }, { timeout: 8000 });
  const formInfo = await page.evaluate(() => {
    const f = document.querySelector('#modal form[hx-post^="/admin/nodes"]');
    return { hxPost: f?.getAttribute("hx-post") ?? "" };
  });
  check("admin + form posts to the admin tree URL", formInfo.hxPost.includes("tree=admin"), formInfo.hxPost);
  await page.evaluate(() => {
    const dlg = document.getElementById("modal");
    const title = dlg.querySelector('input[name="title"]');
    const url = dlg.querySelector('input[name="url"]');
    if (title) title.value = "ZZZ Instant Link";
    if (url) url.value = "https://instant.example";
    dlg.querySelector('button[type="submit"], input[type="submit"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  // NO reload happens (htmx swap + our nav refresh): the marker
  // is that the row appears while a window flag survives.
  await page.evaluate(() => { window.__noReload = true; });
  await page.waitForFunction(() =>
    [...document.querySelectorAll('details.side-bookmarks[data-tree-id="admin"] li.tree-node')]
      .some((li) => li.dataset.nodeTitle === "ZZZ Instant Link"),
    { timeout: 8000 },
  ).catch(() => {});
  const after = await page.evaluate(() => ({
    noReload: window.__noReload === true,
    adminOpen: document.querySelector('details.side-bookmarks[data-tree-id="admin"]')?.open === true,
    present: [...document.querySelectorAll('details.side-bookmarks[data-tree-id="admin"] li.tree-node')]
      .some((li) => li.dataset.nodeTitle === "ZZZ Instant Link"),
  }));
  check("add appears in the Administrative sidebar WITHOUT reload", after.present && after.noReload, JSON.stringify(after));
  check("Administrative section stayed OPEN after the refresh", after.adminOpen);
  check("add landed in admin_tree data", readData().admin_tree.nodes.some((n) => n.title === "ZZZ Instant Link"));

  // --- Geometry: label left edges per tree --------------------
  for (const tree of ["bookmarks", "admin"]) {
    const geo = await page.evaluate((t) => {
      const rows = [...document.querySelectorAll(`details.side-bookmarks[data-tree-id="${t}"] > ul.side-bookmarks-list > li.tree-node`)];
      return rows.map((li) => {
        const label = li.querySelector(".tree-row .nav-label, .tree-row .side-label, .tree-row a, .tree-row .menu-btn");
        const r = label?.getBoundingClientRect();
        return { title: li.dataset.nodeTitle, x: r ? Math.round(r.left * 10) / 10 : null, folder: li.classList.contains("has-sub") };
      });
    }, tree);
    const xs = geo.map((g) => g.x).filter((x) => x !== null);
    const spread = xs.length ? Math.max(...xs) - Math.min(...xs) : 999;
    check(`${tree}: root label left edges aligned (folders + links)`, xs.length >= 3 && spread <= 1,
      `spread=${spread}px rows=${geo.map((g) => `${g.title}:${g.x}`).join(", ").slice(0, 160)}`);
  }

  // --- Header clone: Bookmarks -> new tree in the sidebar -----
  await headClusterClick("bookmarks", ".nav-clone");
  await page.waitForFunction(() => {
    const dlg = document.getElementById("modal");
    return dlg?.open && dlg.querySelector('form[action^="/admin/trees/"][action$="/clone"]');
  }, { timeout: 8000 });
  await page.evaluate(() => {
    const dlg = document.getElementById("modal");
    const name = dlg.querySelector('input[name="name"]');
    if (name) name.value = "ZZZ Cloned Links";
    dlg.querySelector('button[type="submit"], input[type="submit"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await page.waitForFunction(() =>
    [...document.querySelectorAll("details.side-bookmarks")].some((d) => d.textContent?.includes("ZZZ Cloned Links")),
    { timeout: 8000 },
  ).catch(() => {});
  const cloneState = await page.evaluate(() => ({
    inNav: [...document.querySelectorAll("details.side-bookmarks")].some((d) => d.textContent?.includes("ZZZ Cloned Links")),
  }));
  check("header clone: new tree section in the sidebar without F5", cloneState.inNav);
  const dEnd = readData();
  const cloneEntry = dEnd.tree.trees.find((e) => e.name === "ZZZ Cloned Links");
  check("header clone: registry holds the clone with copied nodes",
    !!cloneEntry && (cloneEntry.nodes?.length ?? 0) === dEnd.tree.nodes.length && (cloneEntry.nodes?.length ?? 0) > 0,
    cloneEntry ? `nodes=${cloneEntry.nodes?.length}` : "entry missing");
} finally {
  await browser?.close();
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "navbar-refresh-align: all passed" : `navbar-refresh-align: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


