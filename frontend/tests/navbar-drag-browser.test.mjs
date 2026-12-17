
// admindash4 v0.0.38 — navbar tree drag-and-drop, REAL mouse
// drags in a real Chromium (the v0.0.37 jsdom/source suites
// passed while the feature was dead in a real browser: the
// mousedown arming excluded <a>/<button>, which is a nav row's
// entire surface, so dragstart never fired for a human).
//
// What this proves, in LEFT nav mode:
//   1. A root FOLDER drags below its neighbour: blue insertion
//      line during the drag, EUConfirm "move X to after Y in
//      this position?" on drop, and the DATA FILE order changes
//      after confirming.
//   2. A root LINK drags the same way (links were the deadest
//      case — the old arming refused them outright).
//   3. A NESTED url inside a folder flyout drags onto a sibling.
//   4. A Bookmarks row drags INTO the Administrative tree
//      (cross-tree), landing in admin_tree in the data file.
//
// Run: node frontend/tests/navbar-drag-browser.test.mjs
// (needs: cargo build --bins, npm run build)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-navdrag-"));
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
      // v0.0.67: autosort defaults ON and pauses nav dragging
      // for autosorted trees; this harness tests dragging, so
      // turn each tree's autosort off (present, unticked).
      "autosort_bookmarks_present": "1",
      "autosort_admin_present": "1",
      "autosort_my-bookmarks_present": "1",
    });
    await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("left nav mode", await page.evaluate(() => document.body.classList.contains("nav-left")));

  const rowBox = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.querySelector(".tree-row").getBoundingClientRect();
    return { x: r.left + 26, top: r.top, height: r.height, midY: r.top + r.height / 2, botY: r.bottom - 2, topY: r.top + 8 };
  }, sel);

  async function realDrag(srcSel, dstSel, dstEdge /* "bot"|"top" */, expectText) {
    // NO scrollIntoView here: scrolling the sidebar container
    // between measuring and dragging shifts every row under
    // the pointer (and the drag auto-scrolls it back), which
    // made cross-section drops land on the wrong list. The
    // viewports in this suite are tall enough that every row
    // used is already on screen; measure raw rects and drag.
    const d = await rowBox(dstSel);
    const s = await rowBox(srcSel);
    if (!s || !d) { check(`drag ${expectText}: rows found`, false, `src=${!!s} dst=${!!d}`); return false; }
    const targetY = dstEdge === "bot" ? d.botY : dstEdge === "sliver" ? d.top + 2 : d.topY;
    await page.mouse.move(s.x, s.midY);
    await page.mouse.down();
    await sleep(120);
    for (let i = 1; i <= 20; i++) {
      await page.mouse.move(s.x, s.midY + (targetY - s.midY) * (i / 20));
      await sleep(35);
    }
    await sleep(450);
    // The line must be on the TARGET row, not merely exist
    // somewhere: the v0.0.49 dead-sliver probe found the
    // previous section's line still painted while the pointer
    // was over the next section's first row (marks>0 passed).
    const marks = await page.evaluate((dst) => {
      const dstTitle = document.querySelector(dst)?.dataset?.nodeTitle ?? null;
      const found = [...document.querySelectorAll(".nav-drop-before,.nav-drop-after,.nav-drop-into")].map((el) => el.dataset?.nodeTitle ?? el.tagName);
      return { dstTitle, found };
    }, dstSel);
    check(`drag ${expectText}: blue line on the target row`, marks.found.includes(marks.dstTitle), `marks=${JSON.stringify(marks.found)} dst=${marks.dstTitle}`);
    await page.mouse.up();
    await sleep(500);
    const modal = await page.evaluate(() => {
      const dlg = document.getElementById("confirm-modal");
      return dlg?.open ? (document.getElementById("confirm-message")?.textContent ?? dlg.textContent ?? "") : null;
    });
    check(`drag ${expectText}: EUConfirm asks first`, modal !== null && modal.includes(expectText), (modal ?? "(no modal)").slice(0, 110));
    if (modal === null) return false;
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {}),
      page.evaluate(() => document.getElementById("confirm-ok").click()),
    ]);
    await sleep(900);
    return true;
  }

  const sec = (tree) => `details.side-bookmarks[data-tree-id="${tree}"] > ul.side-bookmarks-list`;
  const titles = (nodes) => nodes.map((n) => n.title);

  // --- 1. root folder drag (Bookmarks #1 below #2) -----------
  let d = readData();
  const bmTitles0 = titles(d.tree.nodes.filter((n) => n.in_navbar !== false));
  const [first, second] = [d.tree.nodes[0], d.tree.nodes[1]];
  if (await realDrag(`${sec("bookmarks")} > li.tree-node:nth-child(1)`, `${sec("bookmarks")} > li.tree-node:nth-child(2)`, "bot", `move “${first.title}” to after “${second.title}”`)) {
    d = readData();
    check("folder drag: data order swapped", d.tree.nodes[0].id === second.id && d.tree.nodes[1].id === first.id,
      titles(d.tree.nodes).slice(0, 3).join(" | "));
  }

  // --- 2. root LINK drag --------------------------------------
  // Find a root link row (an <a> in the row) and drag it above
  // the row that follows it.
  const linkInfo = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('details.side-bookmarks[data-tree-id="bookmarks"] > ul.side-bookmarks-list > li.tree-node')];
    // A real LINK row: no children (no .has-sub / toggle) and
    // its row is a plain anchor with an href (folder rows carry
    // anchors too in some states, so the has-sub exclusion is
    // what makes this a link).
    const idx = rows.findIndex((li) => !li.classList.contains("has-sub") && li.querySelector(".tree-row > a[href]"));
    return idx >= 0 ? { idx, title: rows[idx].dataset.nodeTitle } : null;
  });
  check("a root link row exists to drag", !!linkInfo, JSON.stringify(linkInfo));
  if (linkInfo && linkInfo.idx >= 0) {
    const rowsSel = `${sec("bookmarks")} > li.tree-node`;
    const before = readData().tree.nodes.map((n) => n.id);
    const srcId = await page.evaluate((i) =>
      document.querySelectorAll('details.side-bookmarks[data-tree-id="bookmarks"] > ul.side-bookmarks-list > li.tree-node')[i].dataset.id, linkInfo.idx);
    // Drag the link UP above its previous sibling (bottom-edge
    // drops onto folders were covered by test 1; use the top
    // edge of the previous row = "before it").
    if (linkInfo.idx > 0) {
      if (await realDrag(`${rowsSel}:nth-child(${linkInfo.idx + 1})`, `${rowsSel}:nth-child(${linkInfo.idx})`, "top", `move “${linkInfo.title}”`)) {
        const after = readData().tree.nodes.map((n) => n.id);
        check("link drag: data order changed", JSON.stringify(after) !== JSON.stringify(before));
        check("link drag: link moved up one slot", after.indexOf(srcId) === before.indexOf(srcId) - 1,
          `was ${before.indexOf(srcId)}, now ${after.indexOf(srcId)}`);
      }
    }
  }

  // --- 3. nested url inside a flyout --------------------------
  // Open the first folder's flyout (click its toggle), then drag
  // its first child onto its second child.
  const fly = await page.evaluate(() => {
    const li = document.querySelector('details.side-bookmarks[data-tree-id="bookmarks"] > ul.side-bookmarks-list > li.tree-node.has-sub');
    li?.querySelector(".tree-toggle")?.click();
    return !!li;
  });
  await sleep(700);
  const flyRows = await page.evaluate(() =>
    [...document.querySelectorAll(".tree-flyout li.tree-node")].filter((li) => li.offsetParent !== null).length);
  check("flyout opened with child rows", fly && flyRows >= 2, `rows=${flyRows}`);
  if (flyRows >= 2) {
    const childSel = () => page.evaluate(() => {
      const vis = [...document.querySelectorAll(".tree-flyout li.tree-node")].filter((li) => li.offsetParent !== null);
      return vis.map((li) => li.dataset.nodeTitle);
    });
    const kidsBefore = await childSel();
    const sBox = await page.evaluate(() => {
      const vis = [...document.querySelectorAll(".tree-flyout li.tree-node")].filter((li) => li.offsetParent !== null);
      const r = vis[0].querySelector(".tree-row").getBoundingClientRect();
      return { x: r.left + 26, y: r.top + r.height / 2 };
    });
    const dBox = await page.evaluate(() => {
      const vis = [...document.querySelectorAll(".tree-flyout li.tree-node")].filter((li) => li.offsetParent !== null);
      const r = vis[1].querySelector(".tree-row").getBoundingClientRect();
      return { x: r.left + 26, y: r.bottom - 2 };
    });
    await page.mouse.move(sBox.x, sBox.y);
    await page.mouse.down();
    await sleep(120);
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(sBox.x, sBox.y + (dBox.y - sBox.y) * (i / 12));
      await sleep(35);
    }
    await sleep(250);
    await page.mouse.up();
    await sleep(500);
    const modal = await page.evaluate(() => document.getElementById("confirm-modal")?.open === true);
    check("nested drag: EUConfirm asks first", modal);
    if (modal) {
      await Promise.all([
        page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {}),
        page.evaluate(() => document.getElementById("confirm-ok").click()),
      ]);
      await sleep(900);
      const dd = readData();
      const parent = dd.tree.nodes.find((n) => (n.children ?? []).some((c) => kidsBefore.includes(c.title)));
      check("nested drag: child order changed in data",
        !!parent && parent.children[0].title === kidsBefore[1] && parent.children[1].title === kidsBefore[0],
        parent ? parent.children.map((c) => c.title).join(" | ") : "(parent not found)");
    }
  }

  // --- 4. cross-tree: Bookmarks -> Administrative -------------
  // Fresh page + tall viewport + sidebar scrolled to the top,
  // so BOTH sections are fully on screen and no scrollIntoView
  // (in realDrag) has to move anything mid-measurement — the
  // earlier version of this test measured across a scroll and
  // the drop landed on a Bookmarks row instead.
  await page.setViewport({ width: 1440, height: 1600 });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const det = document.querySelector('details.side-bookmarks[data-tree-id="admin"]');
    if (det && !det.open) det.querySelector("summary").click();
    const nav = document.querySelector(".side-nav");
    if (nav) nav.scrollTop = 0;
    window.scrollTo(0, 0);
  });
  await sleep(500);
  const srcNode = readData().tree.nodes[0];
  const adminFirst = readData().admin_tree.nodes[0];
  const okCross = await realDrag(
    `${sec("bookmarks")} > li.tree-node:nth-child(1)`,
    `${sec("admin")} > li.tree-node:nth-child(1)`,
    "top",
    `move “${srcNode.title}” to before “${adminFirst.title}”`,
  );
  if (okCross) {
    const dd = readData();
    check("cross-tree: node landed in admin_tree", dd.admin_tree.nodes.some((n) => n.id === srcNode.id));
    check("cross-tree: node left Bookmarks", !dd.tree.nodes.some((n) => n.id === srcNode.id));
  }

  // --- 5. dead sliver: drop at the very top edge of the
  // Administrative list (row top + 2px, inside the zone where
  // Chrome delivers no dragover under the <details> summary).
  // The blue line must be on the Administrative first row —
  // before the fix it stayed on the last Bookmarks row while
  // the drop committed to Administrative.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const det = document.querySelector('details.side-bookmarks[data-tree-id="admin"]');
    if (det && !det.open) det.querySelector("summary").click();
    const nav = document.querySelector(".side-nav");
    if (nav) nav.scrollTop = 0;
    window.scrollTo(0, 0);
  });
  await sleep(500);
  const src2 = readData().tree.nodes[0];
  const adminFirst2 = readData().admin_tree.nodes[0];
  const okSliver = await realDrag(
    `${sec("bookmarks")} > li.tree-node:nth-child(1)`,
    `${sec("admin")} > li.tree-node:nth-child(1)`,
    "sliver",
    `move “${src2.title}” to before “${adminFirst2.title}”`,
  );
  if (okSliver) {
    const dd = readData();
    check("sliver: node landed in admin_tree", dd.admin_tree.nodes.some((n) => n.id === src2.id));
    check("sliver: node is now first in admin_tree", dd.admin_tree.nodes[0]?.id === src2.id);
  }
} finally {
  await browser?.close();
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "navbar-drag-browser: all passed" : `navbar-drag-browser: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


