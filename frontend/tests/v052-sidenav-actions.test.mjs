
// v0.0.52 (item 3) — LEFT NAV hover actions: the vertical
// right-side cluster.
//
// v0.0.54 (item 2): the cluster now belongs to LEAF rows (and
// tree heads) only — a PARENT row's actions ride at the top
// of its flyout instead (one popup, not two), and the webapp
// visibility eye is back in its row (no cluster for app
// rows). The leaf-row cluster itself is unchanged: on row
// hover the action icons appear in a cluster at the row's
// RIGHT side, stacked VERTICALLY, clear of the label, after
// a short show delay, with a hide grace so the mouse can
// travel row → icons without losing them. The cluster is
// portaled to <body> (zero layout space: no row growth, no
// scrollbar) and mirrors the topnav strip's machinery.
// This suite drives the real mouse:
//
//   * hover a LEAF tree row → nothing instantly, cluster
//     after the delay, right-aligned + vertically stacked
//     (measured geometry, label not covered);
//   * mouse travels row → pencil with real steps → cluster
//     stays open → click opens the editor modal;
//   * a webapp row's visibility eye is IN the row now:
//     hover reveals it inside its .app-item, clear of the
//     scrollbar, and it opens the visibility modal;
//   * a tree HEAD cluster (+ opens the add modal);
//   * a flyout LEAF child row's cluster (hover folder →
//     flyout → hover child → cluster → pencil opens the
//     editor), and a flyout PARENT child row's action row;
//   * a fast sweep across rows leaves no stale cluster;
//   * keyboard: Tab into a LEAF row opens the cluster,
//     Tab reaches the pencil;
//   * drag still arms from the row body and completes
//     (drop confirm appears) with the cluster machinery
//     live;
//   * narrow sidebar: the cluster still fits on screen.
//
// Run: node frontend/tests/v052-sidenav-actions.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v052-nav-"));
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
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await sleep(600);

  const clusterOpen = () => page.evaluate(() => !!document.querySelector(".sidenav-actions.open"));
  // Close #modal deterministically: click its ✕; if the
  // dirty guard raises the discard confirm, confirm the
  // discard. Then wait until no dialog is open.
  async function closeModal() {
    await page.click("#modal[open] .modal-x").catch(() => {});
    await sleep(300);
    const confirmOpen = await page.evaluate(() => !!document.querySelector("#confirm-modal[open]"));
    if (confirmOpen) await page.click("#confirm-ok").catch(() => {});
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 5000 }).catch(() => {});
    await sleep(300);
  }
  const rowBox = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  }, sel);

  // --- 1. delay + geometry on a LEAF Bookmarks tree row ----
  // v0.0.54 (item 2): parent rows have no cluster any more
  // (their actions ride in the flyout), so the cluster
  // geometry is measured on a top-level leaf row — the first
  // li.tree-node without .has-sub (the long-title link).
  const rowSel = '.side-bookmarks-list > li.tree-node:not(.has-sub) > .tree-row';
  const row = await rowBox(rowSel);
  check("a Bookmarks leaf row exists", !!row);
  await page.mouse.move(row.x + 40, row.cy);
  await sleep(120);
  check("cluster NOT open immediately (show delay)", !(await clusterOpen()));
  await page.waitForSelector(".sidenav-actions.open", { timeout: 3000 }).catch(() => {});
  check("cluster opens after the delay", await clusterOpen());
  const geo = await page.evaluate(() => {
    const c = document.querySelector(".sidenav-actions.open");
    const row = document.querySelector(".side-bookmarks-list > li.tree-node:not(.has-sub) > .tree-row");
    const label = row.querySelector(".tree-label");
    const cr = c.getBoundingClientRect(), rr = row.getBoundingClientRect(), lr = label.getBoundingClientRect();
    const btns = [...c.querySelectorAll("button")].map((b) => {
      const r = b.getBoundingClientRect();
      return { cls: b.className, x: r.x, y: r.y, w: r.width, h: r.height, cy: r.y + r.height / 2 };
    });
    return { cluster: { left: cr.left, right: cr.right, top: cr.top, bottom: cr.bottom, w: cr.width, h: cr.height },
             row: { left: rr.left, right: rr.right, top: rr.top, bottom: rr.bottom },
             labelRight: lr.right, btns,
             rowH: rr.height };
  });
  check("cluster hangs just outside the row's right edge", geo.cluster.left >= geo.row.right - 1 && geo.cluster.left <= geo.row.right + 12, JSON.stringify(geo.cluster) + " rowRight=" + geo.row.right);
  check("cluster clears the label (left edge past label end)", geo.cluster.left >= geo.labelRight - 2, `clusterLeft=${geo.cluster.left} labelRight=${geo.labelRight}`);
  check("cluster has pencil/+ /clone", geo.btns.length === 3, JSON.stringify(geo.btns.map((b) => b.cls)));
  const ys = geo.btns.map((b) => b.cy);
  check("icons are stacked vertically (distinct y, ascending)", ys[0] < ys[1] && ys[1] < ys[2], JSON.stringify(ys));
  const xs = geo.btns.map((b) => b.x);
  check("icons share one column (same x)", Math.max(...xs) - Math.min(...xs) <= 2, JSON.stringify(xs));
  check("cluster vertically centred on the row", Math.abs((geo.cluster.top + geo.cluster.bottom) / 2 - (geo.row.top + geo.row.bottom) / 2) <= 6,
    `clusterMid=${(geo.cluster.top + geo.cluster.bottom) / 2} rowMid=${(geo.row.top + geo.row.bottom) / 2}`);
  check("row did not grow on hover (zero layout space)", Math.abs(geo.rowH - row.height) <= 1, `before=${row.height} after=${geo.rowH}`);

  // --- 2. traverse row -> pencil, click opens the editor --
  const pencil = await rowBox(".sidenav-actions.open .nav-edit");
  await page.mouse.move(pencil.cx, pencil.cy, { steps: 12 });
  await sleep(150);
  check("cluster stays open during the traverse", await clusterOpen());
  await page.mouse.click(pencil.cx, pencil.cy);
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 }).catch(() => {});
  check("pencil click opens the node editor", await page.evaluate(() => !!document.querySelector("#modal[open] form[data-node-form]")));
  await closeModal();
  await page.mouse.move(900, 500);
  // v0.0.53 (item 2): closing the editor returns keyboard
  // focus to the pencil, and focus inside the hover unit
  // holds it open — the cluster stays up (showing the
  // focused pencil) even with the mouse gone. Once focus
  // leaves too, the unit closes after its generous grace
  // (max(500ms, the flyout-close setting) = 600ms), not
  // the old 250ms cluster-only grace.
  await sleep(950);
  check("cluster held open by the restored pencil focus", await clusterOpen());
  await page.evaluate(() => document.activeElement?.blur());
  await sleep(950);
  check("cluster closed after focus leaves too", !(await clusterOpen()));

  // --- 3. webapp eye IN the row ----------------------------
  // v0.0.54 (item 2): the eye is back inside its .app-item
  // (no cluster for app rows) — hover the row and the eye
  // reveals in place, clear of the sidebar scrollbar, and
  // clicking it opens the visibility modal.
  const app = await rowBox('.side-apps .app-item');
  await page.mouse.move(app.x + 40, app.cy);
  await sleep(400);
  const eyeState = await page.evaluate(() => {
    const item = document.querySelector(".side-apps .app-item");
    const eye = item?.querySelector(":scope > .nav-vis");
    if (!item || !eye) return null;
    const nav = document.querySelector(".side-nav");
    const er = eye.getBoundingClientRect();
    const cs = getComputedStyle(eye);
    return {
      inRow: true,
      visible: cs.visibility === "visible",
      clearOfGutter: !!nav && er.right <= nav.getBoundingClientRect().left + nav.clientWidth,
      noCluster: !document.querySelector(".sidenav-actions.open"),
    };
  });
  check("webapp row eye is a direct child of its .app-item", eyeState?.inRow === true, JSON.stringify(eyeState));
  check("webapp row eye reveals on hover, clear of the scrollbar gutter, no cluster", eyeState?.visible === true && eyeState?.clearOfGutter === true && eyeState?.noCluster === true, JSON.stringify(eyeState));
  const eye = await rowBox(".side-apps .app-item > .nav-vis");
  await page.mouse.move(eye.cx, eye.cy, { steps: 8 });
  await page.mouse.click(eye.cx, eye.cy);
  await page.waitForSelector("#modal[open]", { timeout: 5000 }).catch(() => {});
  const visOpen = await page.evaluate(() => {
    const m = document.querySelector("#modal[open]");
    return !!m && /visib|Visibility/i.test(m.textContent || "");
  });
  check("eye click opens the visibility modal", visOpen);
  await closeModal();

  // --- 4. tree head cluster: + opens the add modal ---------
  const head = await rowBox(".side-bookmarks-head");
  await page.mouse.move(head.x + 40, head.cy);
  await page.waitForSelector(".sidenav-actions.open .nav-add", { timeout: 3000 }).catch(() => {});
  check("tree head cluster opens", await clusterOpen());
  const plus = await rowBox(".sidenav-actions.open .nav-add");
  await page.mouse.move(plus.cx, plus.cy, { steps: 8 });
  await page.mouse.click(plus.cx, plus.cy);
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 }).catch(() => {});
  check("head + opens the add-item modal", await page.evaluate(() => !!document.querySelector("#modal[open] form[data-node-form]")));
  await closeModal();
  await page.mouse.move(900, 500);
  await sleep(500);

  // --- 5. flyout row cluster (leaf child) + parent action row
  // Hover a folder row (has a chevron) until its flyout opens,
  // then hover a flyout LEAF child row.
  // Precondition: no cluster held open by the §4 modal close's
  // restored focus (a focus-held cluster correctly stays open
  // while the mouse is elsewhere — blur first, then hover).
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(900, 500);
  await page.waitForFunction(() => !document.querySelector(".sidenav-actions.open"), { timeout: 3000 }).catch(() => {});
  const folderSel = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".side-bookmarks-list .tree-row")];
    // v0.0.67 autosort: folders sort after URLs, so the
    // first folder is no longer Virtualization — name it.
    const f = rows.find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Virtualization");
    return f ? f.querySelector(".tree-label")?.textContent : null;
  });
  check("a folder row exists for the flyout case", !!folderSel, String(folderSel));
  const fbox = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".side-bookmarks-list .tree-row")];
    const f = rows.find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Virtualization");
    const r = f.getBoundingClientRect();
    return { x: r.x, cy: r.y + r.height / 2 };
  });
  await page.mouse.move(fbox.x + 40, fbox.cy);
  await page.waitForSelector(".tree-flyout.open .tree-row", { timeout: 5000 }).catch(() => {});
  check("flyout opens on folder hover", await page.evaluate(() => !!document.querySelector(".tree-flyout.open")));
  // v0.0.54 (item 2): the flyout's PARENT child (Proxmox) has
  // no cluster — its actions ride in its own nested flyout's
  // action row. Hover it and check the nested action row.
  const prox = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".tree-flyout.open .tree-row")];
    const f = rows.find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Proxmox");
    if (!f) return null;
    const r = f.getBoundingClientRect();
    return { x: r.x + 40, cy: r.y + r.height / 2 };
  });
  check("flyout parent child (Proxmox) found", !!prox);
  await page.mouse.move(prox.x, prox.cy, { steps: 10 });
  await page.waitForFunction(() => document.querySelectorAll(".tree-flyout.open").length >= 2, { timeout: 4000 }).catch(() => {});
  const nestedAction = await page.evaluate(() => {
    const fs = [...document.querySelectorAll(".tree-flyout.open")];
    const nested = fs[fs.length - 1];
    const ar = nested?.querySelector(".tree-flyout-actions");
    return ar ? [...ar.querySelectorAll("button")].map((b) => b.className) : null;
  });
  check("nested flyout carries the parent's action row (pencil/add/clone)", JSON.stringify(nestedAction) === JSON.stringify(["nav-edit", "nav-add", "nav-clone"]), JSON.stringify(nestedAction));
  check("no cluster opens for the flyout parent child", !(await clusterOpen()));
  // Back to the first flyout: its LEAF child (Proxmox Backup
  // Server) keeps the cluster.
  await page.mouse.move(900, 500);
  await sleep(900);
  await page.mouse.move(fbox.x + 40, fbox.cy);
  await page.waitForSelector(".tree-flyout.open .tree-row", { timeout: 5000 }).catch(() => {});
  const child = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".tree-flyout.open .tree-row")];
    const f = rows.find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Proxmox Backup Server");
    if (!f) return null;
    const r = f.getBoundingClientRect();
    return { x: r.x + 40, cy: r.y + r.height / 2, width: r.width };
  });
  check("flyout leaf child (Proxmox Backup Server) found", !!child);
  await page.mouse.move(child.x, child.cy, { steps: 10 });
  // Wait until the open cluster belongs to the flyout child
  // row (its left edge sits at the child's right edge).
  await page.waitForFunction((cx) => {
    const c = document.querySelector(".sidenav-actions.open");
    return !!c && c.getBoundingClientRect().left > cx;
  }, { timeout: 4000 }, child.x + child.width - 5).catch(() => {});
  check("flyout row cluster opens", await clusterOpen());
  const fgeo = await page.evaluate(() => {
    const c = document.querySelector(".sidenav-actions.open");
    const fly = document.querySelector(".tree-flyout.open");
    const cr = c.getBoundingClientRect(), fr = fly.getBoundingClientRect();
    return { cRight: cr.right, fRight: fr.right, cTop: cr.top, cBottom: cr.bottom, fTop: fr.top, fBottom: fr.bottom };
  });
  check("flyout cluster hangs outside the flyout's right edge", fgeo.cRight > fgeo.fRight && fgeo.cRight - fgeo.fRight <= 60, JSON.stringify(fgeo));
  const fpencil = await rowBox(".sidenav-actions.open .nav-edit");
  await page.mouse.move(fpencil.cx, fpencil.cy, { steps: 8 });
  await page.mouse.click(fpencil.cx, fpencil.cy);
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 }).catch(() => {});
  check("flyout pencil opens the editor", await page.evaluate(() => !!document.querySelector("#modal[open] form[data-node-form]")));
  await closeModal();
  await page.mouse.move(900, 500);
  await sleep(600);

  // --- 6. fast sweep leaves no stale cluster ---------------
  // Precondition: no cluster held open by restored modal
  // focus (a focus-held cluster correctly stays open while
  // the mouse is elsewhere — blur first, then sweep).
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(900, 500);
  await page.waitForFunction(() => !document.querySelector(".sidenav-actions.open"), { timeout: 3000 }).catch(() => {});
  const rows = await page.evaluate(() => [...document.querySelectorAll(".side-bookmarks-list > li.tree-node > .tree-row")].slice(0, 5).map((r) => {
    const b = r.getBoundingClientRect();
    return { x: b.x + 40, cy: b.y + b.height / 2 };
  }));
  // Sweep down and back up with no dwell: the whole pass
  // takes far less than the 280ms show delay, so no
  // cluster may appear at any sample point.
  let flashed = false;
  const sweepStart = Date.now();
  for (const r of [...rows, ...rows.slice().reverse()]) {
    await page.mouse.move(r.x, r.cy, { steps: 2 });
    if (await clusterOpen()) flashed = true;
  }
  const sweepMs = Date.now() - sweepStart;
  check(`fast sweep (${sweepMs}ms): no cluster flashed open`, !flashed);
  await page.mouse.move(900, 500);
  await sleep(600);
  check("after sweep + leave: still no cluster", !(await clusterOpen()));

  // --- 7. keyboard: Tab into a LEAF row opens the cluster ---
  // Real Tab navigation from the page top until a LEAF
  // tree-row link/button holds keyboard focus (:focus-visible).
  // v0.0.54 (item 2): parent rows have no cluster, so the
  // Tab target must be a leaf (no .tree-toggle).
  await page.mouse.click(900, 500);
  let kbFocused = false;
  for (let i = 0; i < 60 && !kbFocused; i++) {
    await page.keyboard.press("Tab");
    await sleep(40);
    kbFocused = await page.evaluate(() => {
      const a = document.activeElement;
      const row = a?.closest?.(".side-bookmarks-list .tree-row");
      return !!row && !row.querySelector(":scope > .tree-toggle") && a.matches(":focus-visible");
    });
  }
  check("Tab navigation reaches a leaf tree row", kbFocused);
  await sleep(200);
  check("focusin opens the cluster immediately", await clusterOpen());
  // Tab walks anchor -> chevron -> cluster buttons.
  let tabbed = false;
  for (let i = 0; i < 4 && !tabbed; i++) {
    await page.keyboard.press("Tab");
    await sleep(150);
    tabbed = await page.evaluate(() => document.activeElement?.classList.contains("nav-edit"));
  }
  check("Tab reaches the cluster pencil", tabbed === true, await page.evaluate(() => document.activeElement?.className ?? "none"));
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(900, 500);
  await sleep(500);

  // --- 8. drag still arms + completes ----------------------
  // v0.0.67: autosort defaults ON and pauses nav dragging
  // for autosorted trees; turn Bookmarks autosort off first.
  await page.evaluate(async () => {
    await fetch("/admin/trees/bookmarks/rename", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ name: "Bookmarks", autosort_present: "1" }),
    });
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  // v0.0.54 (item 2): drag from a LEAF row (a parent row has
  // no cluster to close on mousedown — the arming check
  // below would pass vacuously there).
  const dragFrom = await rowBox(".side-bookmarks-list > li.tree-node:not(.has-sub) > .tree-row");
  const dragTo = await page.evaluate(() => {
    // Visible TOP-LEVEL rows only (flyout rows are hidden
    // descendants with zero rects).
    const rows = [...document.querySelectorAll(".side-bookmarks-list > li.tree-node > .tree-row")];
    const r = rows[Math.min(2, rows.length - 1)].getBoundingClientRect();
    return { x: r.x + 60, y: r.bottom - 2 };
  });
  await page.mouse.move(dragFrom.x + 40, dragFrom.cy);
  await sleep(400); // cluster opens first
  await page.mouse.down();
  await page.mouse.move(dragFrom.x + 40, dragFrom.cy + 8, { steps: 4 });
  await sleep(150);
  check("mousedown on row body closes the cluster (drag arming)", !(await clusterOpen()));
  await page.mouse.move(dragTo.x, dragTo.y, { steps: 14 });
  await sleep(200);
  const dragging = await page.evaluate(() => !!document.querySelector(".nav-dragging, .tree-node.nav-drop-before, .tree-node.nav-drop-after, .tree-node.nav-drop-into"));
  check("drag arms and shows a drop indicator", dragging);
  await page.mouse.up();
  await sleep(600);
  const confirm = await page.evaluate(() => !!document.querySelector("dialog[open]"));
  check("drop opens the move confirm modal", confirm);
  if (confirm) { await page.keyboard.press("Escape"); await sleep(400); }

  // --- 9. narrow sidebar: cluster fits ---------------------
  await page.evaluate(() => localStorage.setItem("eu_sidebar_width", "150"));
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(500);
  const nrow = await rowBox(".side-bookmarks-list > li.tree-node:not(.has-sub) > .tree-row");
  await page.mouse.move(nrow.x + 20, nrow.cy);
  await page.waitForSelector(".sidenav-actions.open", { timeout: 3000 }).catch(() => {});
  const ngeo = await page.evaluate(() => {
    const c = document.querySelector(".sidenav-actions.open");
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, iw: window.innerWidth, ih: window.innerHeight };
  });
  check("narrow sidebar: cluster opens and fits the viewport",
    !!ngeo && ngeo.left >= 0 && ngeo.right <= ngeo.iw && ngeo.top >= 0 && ngeo.bottom <= ngeo.ih, JSON.stringify(ngeo));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


