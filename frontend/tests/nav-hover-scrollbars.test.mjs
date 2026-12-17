
// admindash4 — navbar HOVER must never sprout a scrollbar or shift
// the bar (Figa's v0.0.41 photo, TOP mode: hovering the pencil on a
// tree dropdown made the topbar grow a weird extra horizontal
// scrollbar and the layout shifted).
//
// Root cause this suite guards: the topnav tree-dropdown trigger
// rows carry THREE hover-revealed buttons (.nav-edit tree pencil,
// .nav-clone tree clone, .nav-add plus — layout.rs topnav_dropdown)
// that were `display: none` until hover, so hovering a trigger row
// grew it by ~84px (measured 55px -> 139px). `.topnav` is a flex
// row with `overflow-x: auto` (its computed overflow-y is auto
// too), and app.ts checkTopNavFit trims the bar to JUST fit
// WITHOUT those buttons — so at any width where the bar is near
// saturation, the +84px pushes .topnav's scrollWidth past its
// clientWidth and a real (classic-scrollbar) Chrome paints a
// horizontal scrollbar inside the topbar, growing/shifting it.
//
// v0.0.42 revealed the buttons via `visibility` (box kept) —
// that stopped the hover growth but made every TOP-mode trigger
// permanently reserve the ~84px, so the logged-in topbar was
// bloated and still scrolled AT REST. v0.0.43 made the TOP-mode
// buttons a right-edge overlay, with a fit-icons exception that
// fell back to the in-flow reveal — and Figa's v0.0.44 photo
// showed the fallback's BLANK reserved slots still pushing the
// bar into a scrollbar. v0.0.44 (Fix 1): the trigger buttons
// live in a `.topnav-actions` strip inside the trigger row,
// display:none at rest in EVERY fit stage (a trigger is exactly
// icon + label + chevron); on hover/focus app.ts portals the
// strip to <body> and hangs it directly BELOW the trigger.
// Flyout ROWS keep the v0.0.43 right-edge overlay. LEFT mode
// keeps the v0.0.42 visibility reveal (Figa: perfect, do not
// touch). This suite's TOP contract, at 1920 and 1366, logged
// in with the full app set:
//   * the topnav has NO horizontal overflow AT REST
//     (scrollWidth <= clientWidth with the mouse parked),
//   * each trigger's resting width is its menu button + chevron
//     only, and its action strip is display:none,
//   * hovering a trigger shows the strip BELOW it (strip top
//     >= trigger bottom − 1px) and changes no scrollWidth, no
//     clientHeight/bar height, and moves NO neighbouring
//     trigger or app link by even a pixel.
// The LEFT section below is the v0.0.42 contract, unchanged.
//
// Headless Chrome uses overlay scrollbars, which consume no layout
// space, so this suite asserts the platform-independent signals:
//   * document scrollWidth never changes and never exceeds
//     clientWidth (no document-level horizontal overflow),
//   * the scroller's (.topnav / .side-nav / .tree-flyout)
//     scrollWidth does not CHANGE on hover and does not exceed
//     its clientWidth after hover if it did not before,
//   * the scroller's clientHeight and the bar's offsetHeight do
//     not change (a classic horizontal scrollbar appearing would
//     shrink clientHeight / grow the bar).
// On failure the suite names the descendant element whose rect
// overflows the scroller, so the culprit is identifiable.
//
// Run: node frontend/tests/nav-hover-scrollbars.test.mjs
// (needs: cargo build --bins, node build.mjs)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-navhover-"));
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
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}

// One measurement snapshot, taken in-page. `scrollerSel` is the
// nav scroll container under test (.topnav / .side-nav), `barSel`
// the outer bar whose height must not shift.
async function measure(page, scrollerSel, barSel) {
  return page.evaluate((scrollerSel, barSel) => {
    const de = document.documentElement;
    const sc = document.querySelector(scrollerSel);
    const bar = document.querySelector(barSel);
    const fly = document.querySelector(".tree-flyout.open");
    return {
      docSW: de.scrollWidth, docCW: de.clientWidth,
      scSW: sc ? sc.scrollWidth : null, scCW: sc ? sc.clientWidth : null,
      scCH: sc ? sc.clientHeight : null, scOH: sc ? sc.offsetHeight : null,
      barH: bar ? bar.offsetHeight : null,
      fly: fly ? { sw: fly.scrollWidth, cw: fly.clientWidth, ch: fly.clientHeight, w: fly.offsetWidth } : null,
    };
  }, scrollerSel, barSel);
}

// When a check fails, name the elements inside the scroller whose
// rect sticks out of the scroller's rect (the overflow culprit).
async function overflowCulprits(page, scrollerSel) {
  return page.evaluate((scrollerSel) => {
    const sc = document.querySelector(scrollerSel);
    if (!sc) return "(scroller missing)";
    const sr = sc.getBoundingClientRect();
    const out = [];
    sc.querySelectorAll("*").forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.right > sr.right + 0.5 || r.left < sr.left - 0.5) {
        out.push(`<${el.tagName.toLowerCase()} class="${el.className.baseVal ?? el.className}"> "${(el.textContent ?? "").trim().slice(0, 24)}" rect ${Math.round(r.left)}..${Math.round(r.right)} vs scroller ${Math.round(sr.left)}..${Math.round(sr.right)}`);
      }
    });
    return out.slice(0, 4).join("; ") || "(no visible descendant overflows; the scroller's own scrollWidth grew)";
  }, scrollerSel);
}

function assertStable(label, before, after, page, scrollerSel) {
  const problems = [];
  if (after.docSW !== before.docSW) problems.push(`document scrollWidth ${before.docSW} -> ${after.docSW}`);
  if (after.docSW > after.docCW) problems.push(`document overflows horizontally (${after.docSW} > ${after.docCW})`);
  if (after.scSW !== before.scSW) problems.push(`scroller scrollWidth ${before.scSW} -> ${after.scSW}`);
  if (before.scSW <= before.scCW && after.scSW > after.scCW) problems.push(`scroller gained horizontal overflow (${after.scSW} > ${after.scCW})`);
  if (after.scCH !== before.scCH) problems.push(`scroller clientHeight ${before.scCH} -> ${after.scCH} (a horizontal scrollbar appeared/vanished)`);
  if (after.barH !== before.barH) problems.push(`bar height ${before.barH} -> ${after.barH}`);
  if (before.fly && after.fly) {
    if (after.fly.sw !== before.fly.sw || after.fly.cw !== before.fly.cw || after.fly.w !== before.fly.w)
      problems.push(`flyout geometry changed sw ${before.fly.sw}->${after.fly.sw} cw ${before.fly.cw}->${after.fly.cw} w ${before.fly.w}->${after.fly.w}`);
    if (after.fly.sw > after.fly.cw) problems.push(`flyout has horizontal overflow (${after.fly.sw} > ${after.fly.cw})`);
  }
  return problems;
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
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

  // Park the mouse somewhere neutral (page content, no nav) and
  // let any hover flyout close before a baseline is taken.
  async function parkMouse() {
    await page.mouse.move(720, 600);
    await sleep(750);
  }
  async function hoverAndCheck(label, point, scrollerSel, barSel) {
    await parkMouse();
    const before = await measure(page, scrollerSel, barSel);
    await page.mouse.move(point.x, point.y);
    await sleep(550); // hover-reveal + 150ms flyout hover-intent both fire
    const after = await measure(page, scrollerSel, barSel);
    const problems = assertStable(label, before, after);
    let extra = problems.join("; ");
    if (problems.length) extra += ` || culprits: ${await overflowCulprits(page, scrollerSel)}`;
    check(label, problems.length === 0, extra);
    return after;
  }
  const rectOf = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + Math.min(24, r.width / 2), y: r.top + r.height / 2 };
  }, sel);

  // ================= TOP MODE =================
  // v0.0.43: 1920 and 1366 are Figa's widths, logged in (this
  // suite logs in as admin) with the full seed app set — the
  // exact fixture from his photo. The v0.0.42 run at 1024/1440
  // measured a bar whose triggers reserved the hover buttons'
  // ~84px; the stricter rest-state contract below is the point
  // of the release, so it runs at the widths he actually uses.
  for (const W of [1920, 1366]) {
    await page.setViewport({ width: W, height: 1000 });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    await page.evaluate(() => { if (document.body.classList.contains("nav-left")) document.querySelector(".topbar #nav-toggle, #nav-toggle")?.click(); });
    await sleep(700);
    check(`TOP ${W}: in top mode`, await page.evaluate(() => document.body.classList.contains("nav-top")));
    const SC = ".topnav", BAR = ".topbar";

    // Baseline sanity: the document itself never overflows.
    await parkMouse();
    const base = await measure(page, SC, BAR);
    check(`TOP ${W}: baseline document has no horizontal overflow`, base.docSW <= base.docCW, `docSW=${base.docSW} docCW=${base.docCW}`);
    // v0.0.43 STRICTER: no horizontal overflow in the topnav AT
    // REST either. (v0.0.42 accepted a rest-state internal
    // scroll below ~1200px as the price of the visibility fix;
    // the overlay buttons removed that price — with the full
    // logged-in app set the staged fit now trims the bar to a
    // true fit at these widths, so rest overflow is a failure
    // again, not a trade-off.)
    check(`TOP ${W}: topnav has no horizontal overflow at rest`, base.scSW <= base.scCW, `scSW=${base.scSW} scCW=${base.scCW}`);
    // v0.0.44 (Fix 1): in EVERY fit stage a trigger's resting
    // width is its menu button + chevron and nothing else — the
    // action buttons ride in a `.topnav-actions` strip that is
    // display:none at rest (zero layout space, no blank slots).
    const zeroLayout = await page.evaluate(() => ({
      iconsStage: document.body.classList.contains("topnav-fit-icons"),
      rows: [...document.querySelectorAll(".topnav-root > .tree-row")].map((r) => {
        const mb = r.querySelector(".menu-btn");
        const tg = r.querySelector(".tree-toggle");
        const strip = r.querySelector(".topnav-actions");
        return {
          text: r.textContent.trim().slice(0, 18),
          rowW: r.getBoundingClientRect().width,
          parts: (mb ? mb.getBoundingClientRect().width : 0) + (tg ? tg.getBoundingClientRect().width : 0),
          stripDisplay: strip ? getComputedStyle(strip).display : "(no strip)",
        };
      }),
    }));
    for (const z of zeroLayout.rows) {
      check(`TOP ${W}: trigger "${z.text}" rests at label+chevron width only (action strip hidden)`,
        z.stripDisplay === "none" && z.rowW - z.parts <= 10,
        `rowW=${Math.round(z.rowW)} parts=${Math.round(z.parts)} strip=${z.stripDisplay} iconsStage=${zeroLayout.iconsStage}`);
    }
    // Neighbour boxes at rest, for the no-shift hover checks.
    const neighbourBoxes = () => page.evaluate(() => {
      const els = [...document.querySelectorAll(".topnav-root > .tree-row, .topnav-apps .topnav-app")];
      return els.map((el) => { const b = el.getBoundingClientRect(); return `${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.width)}`; }).join("|");
    });

    // 1. Hover each topbar tree dropdown trigger (Bookmarks,
    //    Administrative, Mine, clones) — reveals pencil/+ /clone.
    const roots = await page.evaluate(() =>
      [...document.querySelectorAll(".topnav-root > .tree-row")].map((r, i) => {
        const b = r.getBoundingClientRect();
        return { i, x: b.left + 16, y: b.top + b.height / 2, text: r.textContent.trim().slice(0, 24) };
      }));
    check(`TOP ${W}: tree dropdown triggers exist`, roots.length >= 2, `n=${roots.length}`);
    for (const r of roots) {
      await hoverAndCheck(`TOP ${W}: hover tree trigger "${r.text}" sprouts no scrollbar / shift`, r, SC, BAR);
      // v0.0.43: and no NEIGHBOUR moves — the overlay must not
      // shove the next trigger or the apps strip by a pixel.
      await parkMouse();
      const boxesBefore = await neighbourBoxes();
      await page.mouse.move(r.x, r.y);
      await sleep(550);
      const boxesAfter = await neighbourBoxes();
      check(`TOP ${W}: hover tree trigger "${r.text}" shifts no neighbour`, boxesBefore === boxesAfter,
        boxesBefore === boxesAfter ? "" : `before=${boxesBefore} after=${boxesAfter}`);
      // v0.0.44 (Fix 1): the action strip appears BELOW the
      // hovered trigger (portaled to <body>, position:fixed) —
      // its top is at or below the trigger's bottom edge (−1px
      // tolerance), it is visible, and it carries the buttons.
      const stripInfo = await page.evaluate((idx) => {
        const row = document.querySelectorAll(".topnav-root > .tree-row")[idx];
        const strip = document.querySelector("body > .topnav-actions.open");
        if (!row || !strip) return { found: false };
        const rb = row.getBoundingClientRect();
        const sb = strip.getBoundingClientRect();
        return {
          found: true,
          top: sb.top,
          rowBottom: rb.bottom,
          visible: sb.width > 0 && sb.height > 0 && getComputedStyle(strip).display !== "none",
          buttons: strip.querySelectorAll(".nav-edit, .nav-clone, .nav-add").length,
        };
      }, r.i);
      check(`TOP ${W}: hover tree trigger "${r.text}" shows the action strip below it`,
        stripInfo.found && stripInfo.visible && stripInfo.top >= stripInfo.rowBottom - 1 && stripInfo.buttons >= 2,
        JSON.stringify(stripInfo));
      await parkMouse();
    }

    // 2. Pin the first tree flyout open, hover its rows one at a
    //    time (pencil, +, clone reveal per row; nested folders
    //    open their own sub-flyout).
    await parkMouse();
    await page.evaluate(() => document.querySelector(".topnav-root > .tree-row > .tree-toggle")?.click());
    await sleep(600);
    check(`TOP ${W}: tree flyout opens`, await page.evaluate(() => !!document.querySelector(".tree-flyout.open")));
    // v0.0.43: inside a TOP-mode flyout the row buttons are the
    // same zero-layout overlay (in LEFT mode they keep the
    // v0.0.42 visibility box — the LEFT section below guards
    // that behaviour, this one guards the split).
    const flyOverlay = await page.evaluate(() => {
      // v0.0.52: row actions sit inside span.sidenav-actions
      // (display:contents in top mode), so the pencil is a
      // grandchild of the row now, not a direct child.
      const ed = document.querySelector(".tree-flyout.open .tree-row > .sidenav-actions > .nav-edit");
      return ed ? getComputedStyle(ed).position : "(no pencil in flyout)";
    });
    check(`TOP ${W}: flyout row buttons are overlay (zero layout space)`, flyOverlay === "absolute", `position=${flyOverlay}`);
    const flyRows = await page.evaluate(() =>
      [...document.querySelectorAll(".tree-flyout.open > ul > li.tree-node > .tree-row")].slice(0, 5).map((r, i) => {
        const b = r.getBoundingClientRect();
        return { i, x: b.left + 30, y: b.top + b.height / 2, text: r.textContent.trim().slice(0, 24) };
      }));
    check(`TOP ${W}: flyout has rows to hover`, flyRows.length >= 2, `n=${flyRows.length}`);
    for (const fr of flyRows) {
      // Baseline here is the flyout-open state (mouse parked on
      // page content would close an unpinned flyout, but this one
      // is click-pinned, so parking is safe).
      const before = await measure(page, SC, BAR);
      await page.mouse.move(fr.x, fr.y);
      await sleep(550);
      const after = await measure(page, SC, BAR);
      const problems = assertStable("flyout row", before, after);
      let extra = problems.join("; ");
      if (problems.length) extra += ` || culprits: ${await overflowCulprits(page, ".tree-flyout.open")}`;
      check(`TOP ${W}: hover flyout row "${fr.text}" sprouts no scrollbar / shift`, problems.length === 0, extra);
      await page.mouse.move(fr.x, fr.y); // stay; next row measured fresh
    }
    await page.evaluate(() => document.querySelector(".topnav-root > .tree-row > .tree-toggle")?.click());
    await sleep(400);

    // 3. Theme menu: hover trigger, then open the menu.
    const themePt = await rectOf(".topbar .nav-theme > summary");
    if (themePt) {
      await hoverAndCheck(`TOP ${W}: hover theme trigger sprouts no scrollbar / shift`, themePt, SC, BAR);
      await parkMouse();
      const b2 = await measure(page, SC, BAR);
      await page.evaluate(() => document.querySelector(".topbar .nav-theme > summary")?.click());
      await sleep(400);
      const a2 = await measure(page, SC, BAR);
      const probs = assertStable("theme menu", b2, a2);
      check(`TOP ${W}: open theme menu sprouts no scrollbar / shift`, probs.length === 0, probs.join("; "));
      await page.evaluate(() => document.querySelector(".topbar .nav-theme > summary")?.click());
      await sleep(300);
    } else check(`TOP ${W}: theme trigger present`, false);

    // 4. Search scope menu, if the toggle is rendered in the bar.
    const scopePt = await rectOf(".topbar .search-scope-toggle > summary");
    if (scopePt) {
      await hoverAndCheck(`TOP ${W}: hover search scope trigger sprouts no scrollbar / shift`, scopePt, SC, BAR);
      await parkMouse();
      const b3 = await measure(page, SC, BAR);
      await page.evaluate(() => document.querySelector(".topbar .search-scope-toggle > summary")?.click());
      await sleep(400);
      const a3 = await measure(page, SC, BAR);
      const probs = assertStable("scope menu", b3, a3);
      check(`TOP ${W}: open search scope menu sprouts no scrollbar / shift`, probs.length === 0, probs.join("; "));
      await page.evaluate(() => document.querySelector(".topbar .search-scope-toggle > summary")?.click());
      await sleep(300);
    } else {
      console.log(`SKIP  TOP ${W}: no search scope toggle in the topbar`);
    }

    // 5. User chip: hover, then open its menu.
    const chipPt = await rectOf(".topbar .user-chip");
    if (chipPt) {
      await hoverAndCheck(`TOP ${W}: hover user chip sprouts no scrollbar / shift`, chipPt, SC, BAR);
      await parkMouse();
      const b4 = await measure(page, SC, BAR);
      await page.evaluate(() => document.querySelector(".topbar .user-chip")?.click());
      await sleep(400);
      const a4 = await measure(page, SC, BAR);
      const probs = assertStable("user menu", b4, a4);
      check(`TOP ${W}: open user chip menu sprouts no scrollbar / shift`, probs.length === 0, probs.join("; "));
      await page.evaluate(() => document.querySelector(".topbar .user-chip")?.click());
      await sleep(300);
    } else check(`TOP ${W}: user chip present`, false);
  }

  // ================= LEFT MODE =================
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => { if (document.body.classList.contains("nav-top")) document.querySelector("#nav-toggle")?.click(); });
  await sleep(700);
  check("LEFT: in left mode", await page.evaluate(() => document.body.classList.contains("nav-left")));
  {
    const SC = ".side-nav", BAR = ".sidebar";
    await page.evaluate(() => {
      document.querySelectorAll("details.side-bookmarks").forEach((d) => { d.open = true; });
      const nav = document.querySelector(".side-nav"); if (nav) nav.scrollTop = 0;
    });
    await sleep(400);
    await parkMouse();
    const base = await measure(page, SC, BAR);
    check("LEFT: baseline document has no horizontal overflow", base.docSW <= base.docCW, `docSW=${base.docSW} docCW=${base.docCW}`);
    check("LEFT: baseline sidebar scroller has no horizontal overflow", base.scSW <= base.scCW, `sw=${base.scSW} cw=${base.scCW}`);

    // Hover tree rows (pencil/+ /clone reveal) in both trees.
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll("#sidebar details.side-bookmarks .side-bookmarks-list > li.tree-node > .tree-row")]
        .filter((r) => r.getBoundingClientRect().height > 0).slice(0, 6)
        .map((r, i) => { const b = r.getBoundingClientRect(); return { i, x: b.left + 30, y: b.top + b.height / 2, text: r.textContent.trim().slice(0, 24) }; }));
    check("LEFT: sidebar tree rows exist", rows.length >= 2, `n=${rows.length}`);
    for (const r of rows) {
      await hoverAndCheck(`LEFT: hover sidebar row "${r.text}" sprouts no scrollbar / shift`, r, SC, BAR);
    }

    // Hover the section headers (tree pencil/clone/+ reveal on
    // the summary row).
    const heads = await page.evaluate(() =>
      [...document.querySelectorAll("#sidebar details.side-bookmarks > summary.side-bookmarks-head")]
        .map((r, i) => { const b = r.getBoundingClientRect(); return { i, x: b.left + 30, y: b.top + b.height / 2, text: r.textContent.trim().slice(0, 24) }; }));
    for (const h of heads) {
      await hoverAndCheck(`LEFT: hover section header "${h.text}" sprouts no scrollbar / shift`, h, SC, BAR);
    }

    // Open a folder flyout from the expanded sidebar (click a
    // has-sub row's toggle), hover its rows, re-measure.
    await parkMouse();
    const opened = await page.evaluate(() => {
      const li = document.querySelector("#sidebar details.side-bookmarks .side-bookmarks-list > li.tree-node.has-sub");
      if (!li) return false;
      li.querySelector(":scope > .tree-row > .tree-toggle")?.click();
      return true;
    });
    await sleep(600);
    const flyOpen = await page.evaluate(() => !!document.querySelector(".tree-flyout.open"));
    check("LEFT: folder flyout opens from expanded sidebar", opened && flyOpen);
    if (flyOpen) {
      const frows = await page.evaluate(() =>
        [...document.querySelectorAll(".tree-flyout.open .tree-row")].slice(0, 4)
          .map((r, i) => { const b = r.getBoundingClientRect(); return { i, x: b.left + 30, y: b.top + b.height / 2, text: r.textContent.trim().slice(0, 24) }; }));
      for (const fr of frows) {
        const before = await measure(page, SC, BAR);
        await page.mouse.move(fr.x, fr.y);
        await sleep(550);
        const after = await measure(page, SC, BAR);
        const problems = assertStable("sidebar flyout row", before, after);
        let extra = problems.join("; ");
        if (problems.length) extra += ` || culprits: ${await overflowCulprits(page, ".tree-flyout.open")}`;
        check(`LEFT: hover flyout row "${fr.text}" sprouts no scrollbar / shift`, problems.length === 0, extra);
      }
      await page.evaluate(() => document.body.click());
      await sleep(400);
    }

    // Collapsed rail: collapse via the sidebar's collapse button,
    // hover what remains (tree headers — v0.0.28 hides the tree
    // lists in the rail, so rows/flyouts may not exist there),
    // and assert the same invariants.
    await page.evaluate(() => document.querySelector(".side-collapse")?.click());
    await sleep(600);
    const collapsed = await page.evaluate(() => document.body.classList.contains("sidebar-collapsed"));
    check("LEFT: sidebar collapses to the rail", collapsed);
    if (collapsed) {
      const railHeads = await page.evaluate(() =>
        [...document.querySelectorAll("#sidebar details.side-bookmarks > summary.side-bookmarks-head")]
          .map((r, i) => { const b = r.getBoundingClientRect(); return { i, x: b.left + b.width / 2, y: b.top + b.height / 2, text: r.textContent.trim().slice(0, 24) }; }));
      for (const h of railHeads) {
        await hoverAndCheck(`LEFT rail: hover tree header "${h.text}" sprouts no scrollbar / shift`, h, SC, BAR);
      }
      const railLinks = await page.evaluate(() =>
        [...document.querySelectorAll("#sidebar .side-apps .side-link")].slice(0, 3)
          .map((r, i) => { const b = r.getBoundingClientRect(); return { i, x: b.left + b.width / 2, y: b.top + b.height / 2, text: r.textContent.trim().slice(0, 24) }; }));
      for (const l of railLinks) {
        await hoverAndCheck(`LEFT rail: hover app link "${l.text}" sprouts no scrollbar / shift`, l, SC, BAR);
      }
      await page.evaluate(() => document.querySelector(".side-collapse")?.click());
      await sleep(500);
    }
  }
} finally {
  await browser?.close();
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "nav-hover-scrollbars: all passed" : `nav-hover-scrollbars: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


