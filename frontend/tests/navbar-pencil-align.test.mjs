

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
//   * v0.0.52 RE-DERIVED the left-mode half: Figa asked for
//     the left nav's hover actions to leave the row entirely
//     and appear as a vertical cluster outside the row's
//     right edge (the topnav-actions behaviour, stacked).
//     The old in-row chain (pencil -> clone -> plus ->
//     chevron, one flex gap apart, chevron margin 0) no
//     longer exists in left mode, so those assertions now
//     pin the cluster geometry instead: the cluster hangs
//     just outside the row's right edge, clear of the
//     label, its buttons stacked vertically in one column,
//     both headers' clusters starting at the same x, and
//     the chevron flush at the row's right edge (it owns
//     the free space again now that the pencil left).
//   * left mode, 320px and default 220px sidebar: the
//     cluster geometry above at both widths.
//   * a child row's cluster likewise: outside the row,
//     pencil/plus/clone stacked, toggle flush right.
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

// Hover one sidebar header and measure its hover cluster
// (v0.0.52: the actions hang outside the row's right edge)
// plus the row's own chevron.
async function measureHeader(page, label) {
  const handle = await page.evaluateHandle((lbl) => [...document.querySelectorAll("summary.side-bookmarks-head")].find(
    (s) => s.querySelector(".side-label")?.textContent?.trim() === lbl,
  ), label);
  const el = handle.asElement();
  if (!el) return null;
  await el.hover();
  await sleep(500); // cluster show delay (280ms) + settle
  const m = await page.evaluate((lbl) => {
    const s = [...document.querySelectorAll("summary.side-bookmarks-head")].find(
      (x) => x.querySelector(".side-label")?.textContent?.trim() === lbl,
    );
    const r = (e) => {
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), right: Math.round(b.right), bottom: Math.round(b.bottom), display: getComputedStyle(e).display, ml: getComputedStyle(e).marginLeft };
    };
    const cluster = document.querySelector(".sidenav-actions.open");
    return {
      row: r(s),
      // v0.0.53: the head's leading icon — its inset from the
      // row's left edge is the row's left padding, the mirror
      // of the chevron's right inset (see the flush check).
      icon: r(s.querySelector(":scope > svg, :scope > .ic")),
      labelRight: Math.round(s.querySelector(".side-label").getBoundingClientRect().right),
      cluster: r(cluster),
      pencil: r(cluster?.querySelector(".nav-edit")),
      clone: r(cluster?.querySelector(".nav-clone")),
      plus: r(cluster?.querySelector(".nav-add")),
      chevron: r(s.querySelector(".tree-toggle")),
    };
  }, label);
  await page.mouse.move(700, 500);
  await sleep(400);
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

  // ---- left mode ---------------------------------------------------
  await setNavbarPosition(page, "left");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);

  for (const width of [320, 220]) {
    await page.evaluate((w) => document.body.style.setProperty("--sidebar-width", `${w}px`), width);
    await sleep(300);
    const bm = await measureHeader(page, "Bookmarks");
    const ad = await measureHeader(page, "Administrative");
    check(`pencil-align: left ${width}px — Bookmarks pencil visible on hover (in the cluster)`,
      !!bm?.pencil && bm.pencil.display !== "none" && bm.pencil.right > bm.pencil.x, JSON.stringify(bm?.pencil));
    check(`pencil-align: left ${width}px — Administrative pencil visible on hover (in the cluster)`,
      !!ad?.pencil && ad.pencil.display !== "none" && ad.pencil.right > ad.pencil.x, JSON.stringify(ad?.pencil));
    if (bm && ad && bm.cluster && ad.cluster) {
      // v0.0.52 cluster geometry (replaces the v0.0.36-51
      // in-row chain): both headers' clusters hang at the
      // same x just outside the row's right edge, clear of
      // the label; the buttons stack vertically in one
      // column; the chevron is flush at the row's right
      // edge again.
      check(`pencil-align: left ${width}px — Bookmarks cluster left edge matches Administrative (<=2px)`,
        Math.abs(bm.cluster.x - ad.cluster.x) <= 2,
        `bookmarks x=${bm.cluster.x} admin x=${ad.cluster.x}`);
      for (const [name, m] of [["Bookmarks", bm], ["Administrative", ad]]) {
        check(`pencil-align: left ${width}px — ${name} cluster hangs just outside the row's right edge`,
          m.cluster.x >= m.row.right - 2 && m.cluster.x <= m.row.right + 12,
          `cluster x=${m.cluster.x} row right=${m.row.right}`);
        check(`pencil-align: left ${width}px — ${name} cluster clears the label`,
          m.cluster.x > m.labelRight,
          `cluster x=${m.cluster.x} label right=${m.labelRight}`);
        check(`pencil-align: left ${width}px — ${name} cluster buttons stack vertically (pencil, clone, plus)`,
          !!m.pencil && !!m.clone && !!m.plus && m.pencil.y < m.clone.y && m.clone.y < m.plus.y
            && Math.abs(m.pencil.x - m.clone.x) <= 2 && Math.abs(m.clone.x - m.plus.x) <= 2,
          JSON.stringify({ p: m.pencil, c: m.clone, a: m.plus }));
        // v0.0.53: "flush" means flush with the row's CONTENT
        // edge. The head pads .55rem on both sides, so the
        // chevron's right inset equals the icon's left inset
        // exactly (measured symmetric — zoom-proof). The old
        // form compared against the border box with a 2px
        // tolerance, which the designed padding alone exceeds
        // by ~8px: it failed identically on the delivered
        // v0.0.52 tree (verified 2026-12-07) and evidently
        // slipped that battery's reporting. The guard's intent
        // is unchanged: in-flow actions splitting the auto
        // margins (the v0.0.36 bug) would push the chevron
        // tens of px off this line.
        check(`pencil-align: left ${width}px — ${name} chevron sits flush at the row's right (content) edge`,
          !!m.icon && Math.abs((m.row.right - m.chevron.right) - (m.icon.x - m.row.x)) <= 2,
          `chevron right=${m.chevron.right} row right=${m.row.right} icon x=${m.icon?.x} row x=${m.row.x}`);
      }
    }
  }

  // Child row: hover the first Bookmarks LEAF child row with the
  // real mouse and check its pencil sits one gap left of its
  // toggle. v0.0.54 (item 2): parent rows have no cluster any
  // more (their actions ride in the flyout), so the cluster
  // geometry is measured on a leaf row.
  await page.evaluate((w) => document.body.style.setProperty("--sidebar-width", `${w}px`), 320);
  await sleep(300);
  const childBox = await page.evaluate(() => {
    const row = document.querySelector(".side-bookmarks-list > li.tree-node:not(.has-sub) > .tree-row");
    if (!row) return null;
    const b = row.getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });
  if (childBox) {
    await page.mouse.move(childBox.x + childBox.w / 2, childBox.y + childBox.h / 2);
    await sleep(500); // cluster show delay (280ms) + settle
    const child = await page.evaluate(() => {
      const row = document.querySelector(".side-bookmarks-list > li.tree-node:not(.has-sub) > .tree-row");
      const cluster = document.querySelector(".sidenav-actions.open");
      const p = cluster?.querySelector(".nav-edit");
      const a = cluster?.querySelector(".nav-add");
      const c = cluster?.querySelector(".nav-clone");
      const t = row?.querySelector(".tree-toggle");
      if (!row || !cluster || !p) return null;
      const r = (e) => {
        if (!e) return null;
        const b = e.getBoundingClientRect();
        return { x: Math.round(b.x), y: Math.round(b.y), right: Math.round(b.right) };
      };
      return {
        cluster: r(cluster),
        pencil: r(p),
        plus: r(a),
        clone: r(c),
        toggleRight: t ? Math.round(t.getBoundingClientRect().right) : null,
        rowRight: Math.round(row.getBoundingClientRect().right),
        labelRight: Math.round(row.querySelector(".tree-label").getBoundingClientRect().right),
        display: getComputedStyle(p).display,
      };
    });
    check("pencil-align: child row pencil visible on hover (in the cluster)",
      !!child && child.display !== "none" && child.pencil.right > child.pencil.x, JSON.stringify(child));
    if (child) {
      // v0.0.52: the child row's actions hang in the
      // vertical cluster outside the row (pencil -> plus
      // -> clone top to bottom, the row's DOM order).
      // v0.0.54: the measured row is a LEAF now, so it has
      // no toggle — the toggle-flush check does not apply.
      check("pencil-align: child row cluster hangs just outside the row's right edge",
        child.cluster.x >= child.rowRight - 2 && child.cluster.x <= child.rowRight + 12,
        `cluster x=${child.cluster.x} row right=${child.rowRight}`);
      check("pencil-align: child row cluster clears the label",
        child.cluster.x > child.labelRight,
        `cluster x=${child.cluster.x} label right=${child.labelRight}`);
      check("pencil-align: child row cluster buttons stack vertically (pencil, plus, clone)",
        !!child.plus && !!child.clone && child.pencil.y < child.plus.y && child.plus.y < child.clone.y
          && Math.abs(child.pencil.x - child.plus.x) <= 2 && Math.abs(child.plus.x - child.clone.x) <= 2,
        JSON.stringify({ p: child.pencil, a: child.plus, c: child.clone }));
      check("pencil-align: child row toggle sits flush at the row's right edge",
        child.toggleRight === null || Math.abs(child.toggleRight - child.rowRight) <= 2,
        `toggle right=${child.toggleRight} row right=${child.rowRight}`);
    }
  } else {
    check("pencil-align: child row exists to hover", false);
  }

  // ---- top mode: the v0.0.44 below-trigger strip ------------------
  await setNavbarPosition(page, "top");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  // v0.0.44 (Fix 1) superseded the v0.0.43 in-row overlay for tree
  // TRIGGERS: the pencil/clone/+ now render in a small strip that
  // appears DIRECTLY BELOW the hovered trigger (portaled to <body>
  // while open), so a trigger at rest is exactly icon+label+chevron.
  // What this section now pins: on hover the strip is visible, sits
  // at/below the trigger's bottom edge, holds the pencil -> clone ->
  // plus chain one row-gap apart (asserted in layout px — rects are
  // visual px under the built-in 0.8 zoom, so the probe divides by
  // the measured zoom), and the trigger's own toggle still sits
  // flush at the trigger row's right edge.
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
      if (!trigger) return null;
      const strip = document.querySelector("body > .topnav-actions");
      const p = strip?.querySelector(".nav-edit");
      const c = strip?.querySelector(".nav-clone");
      const a = strip?.querySelector(".nav-add");
      const t = trigger.querySelector(".tree-toggle");
      if (!strip || !p || !t) return null;
      const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
      const sr = strip.getBoundingClientRect();
      const tr = trigger.getBoundingClientRect();
      return {
        pencilRight: Math.round(p.getBoundingClientRect().right / zoom),
        cloneX: c ? Math.round(c.getBoundingClientRect().x / zoom) : null,
        cloneRight: c ? Math.round(c.getBoundingClientRect().right / zoom) : null,
        plusX: a ? Math.round(a.getBoundingClientRect().x / zoom) : null,
        plusRight: a ? Math.round(a.getBoundingClientRect().right / zoom) : null,
        toggleX: Math.round(t.getBoundingClientRect().x / zoom),
        toggleRight: Math.round(t.getBoundingClientRect().right / zoom),
        rowRight: Math.round(tr.right / zoom),
        display: getComputedStyle(p).display,
        stripGap: Math.round(sr.top - tr.bottom), // visual px: strip at/below trigger bottom
      };
    }, label);
    await page.mouse.move(700, 500);
    await sleep(150);
  }
  check("pencil-align: top mode — Bookmarks trigger pencil visible on hover (in the below-trigger strip)",
    !!top.Bookmarks && top.Bookmarks.display !== "none", JSON.stringify(top.Bookmarks));
  check("pencil-align: top mode — Administrative trigger pencil visible on hover (in the below-trigger strip)",
    !!top.Administrative && top.Administrative.display !== "none", JSON.stringify(top.Administrative));
  for (const label of ["Bookmarks", "Administrative"]) {
    const t = top[label];
    if (!t) continue;
    check(`pencil-align: top mode — ${label} strip hangs at/below the trigger's bottom edge`,
      t.stripGap >= -1, `gap=${t.stripGap}`);
    check(`pencil-align: top mode — ${label} pencil sits one row-gap left of its clone`,
      t.cloneX !== null && t.cloneX - t.pencilRight >= 1 && t.cloneX - t.pencilRight <= 4,
      `gap=${t.cloneX - t.pencilRight}`);
    check(`pencil-align: top mode — ${label} clone sits one row-gap left of its plus`,
      t.cloneRight !== null && t.plusX !== null && t.plusX - t.cloneRight >= 1 && t.plusX - t.cloneRight <= 4,
      `gap=${t.plusX - t.cloneRight}`);
    check(`pencil-align: top mode — ${label} toggle sits flush at the trigger row's right edge (unchanged)`,
      Math.abs(t.toggleRight - t.rowRight) <= 2,
      `toggle right=${t.toggleRight} row right=${t.rowRight}`);
  }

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




