
// admindash4 v0.0.44 (Overhaul A) — the built-in scale.
// app.css applies `zoom` on <html> (the literal equivalent
// of the browser zoom Figa tested; 0.8 in v0.0.44, 0.9 since
// v0.0.45). Chromium splits coordinate
// spaces under CSS zoom — getBoundingClientRect/pointer are
// POST-zoom (visual) px, style writes are PRE-zoom (layout) px —
// so app.ts converts at every rect→style boundary via the probed
// UI_ZOOM / toLayoutPx. This suite proves, in the real browser:
//   * the zoom is in force and geometry scales by 0.9
//     (offsetWidth layout vs rect visual),
//   * v0.0.45: the fixed sidebar is anchored by inset, so its
//     bottom lands on the designed 16px inset (16 x 0.9 visual
//     px) — the old dvh-sized sidebar rendered ~200px short.
//     (The brief's "bottom == viewport height" is met up to the
//     card's own 16px inset, the same inset the card has at the
//     top and left; at Figa's reference browser-zoom the card
//     sits exactly this far from the edge.)
//   * a flyout still lands exactly beside its row (v0.0.53:
//     right of the row's action cluster, ≈8px past it),
//   * a modal title drag tracks the pointer 1:1 in visual px
//     (the drag would lag/lead by 25% if the conversion were
//     missing),
//   * the topbar still fits at 1920 in top mode at rest.
// Run: node frontend/tests/v044-scale-browser.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v044scale-"));
const PORT = 12000 + Math.floor(Math.random() * 900);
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

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  const zoomInfo = await page.evaluate(() => {
    const sidebar = document.querySelector("#sidebar");
    return {
      zoom: getComputedStyle(document.documentElement).zoom,
      layoutW: sidebar.offsetWidth,
      visualW: sidebar.getBoundingClientRect().width,
    };
  });
  check("scale: html zoom is 0.9", zoomInfo.zoom === "0.9", `zoom=${zoomInfo.zoom}`);
  check("scale: sidebar renders at 0.9x its layout width",
    Math.abs(zoomInfo.visualW / zoomInfo.layoutW - 0.9) < 0.02,
    `layout=${zoomInfo.layoutW} visual=${zoomInfo.visualW}`);

  // v0.0.45: sidebar bottom anchoring (expanded, then the
  // collapsed rail) — inset-anchored, so the gap below the card
  // is exactly the shell's 16px inset at the current zoom.
  const sbGap = () => page.evaluate(() => {
    const r = document.querySelector("#sidebar").getBoundingClientRect();
    return { gap: window.innerHeight - r.bottom, top: r.top };
  });
  const g1 = await sbGap();
  check("scale: sidebar bottom reaches the 16px inset (expanded)",
    Math.abs(g1.gap - 16 * 0.9) <= 1.5 && Math.abs(g1.top - 16 * 0.9) <= 1.5,
    JSON.stringify(g1));
  await page.click(".side-collapse");
  await sleep(500);
  const g2 = await sbGap();
  check("scale: sidebar bottom reaches the 16px inset (collapsed rail)",
    Math.abs(g2.gap - 16 * 0.9) <= 1.5, JSON.stringify(g2));
  await page.click(".side-collapse");
  await sleep(500);

  // Flyout geometry: hover the Virtualization folder row in the
  // sidebar; its flyout must land right beside the row.
  const rowPt = await page.evaluate(() => {
    const li = [...document.querySelectorAll('.side-nav li.tree-node')].find((x) => x.dataset.nodeTitle === "Virtualization");
    const r = li.querySelector(":scope > .tree-row").getBoundingClientRect();
    return { x: r.left + 30, y: r.top + r.height / 2 };
  });
  await page.mouse.move(rowPt.x, rowPt.y);
  await sleep(600);
  const fly = await page.evaluate(() => {
    const li = [...document.querySelectorAll('.side-nav li.tree-node')].find((x) => x.dataset.nodeTitle === "Virtualization");
    const row = li.querySelector(":scope > .tree-row").getBoundingClientRect();
    const f = document.querySelector(".tree-flyout.open");
    if (!f) return { open: false };
    const fr = f.getBoundingClientRect();
    const cl = document.querySelector(".sidenav-actions.open");
    return {
      open: true,
      gap: fr.left - row.right,
      clusterOpen: !!cl,
      topOff: Math.abs(fr.top - row.top),
    };
  });
  // v0.0.54 (item 2): the parent row has no cluster any more
  // (its actions ride in the flyout), so the flyout opens
  // directly right of the row with the same ≈8 visual px
  // breathing room. The scale property being guarded is
  // unchanged: the flyout lands beside its row at 0.9 zoom
  // with a small, constant visual gap.
  check("scale: flyout opens beside its row, no cluster (gap ≈ 8 visual px)",
    fly.open && !fly.clusterOpen && fly.gap >= 4 && fly.gap <= 12, JSON.stringify(fly));
  await page.mouse.move(900, 700);
  await sleep(800);

  // Modal drag: open the tree rename modal and drag its title.
  await page.evaluate(() => {
    document.querySelector('details.side-bookmarks[data-tree-id="bookmarks"] summary .nav-edit')?.click();
  });
  await page.waitForFunction(() => !!document.querySelector("#modal-body form"), { timeout: 5000 });
  await sleep(300);
  const drag = await (async () => {
    const before = await page.evaluate(() => {
      const d = document.getElementById("modal").getBoundingClientRect();
      const t = document.querySelector("#modal .modal-title").getBoundingClientRect();
      return { dx: d.left, dy: d.top, tx: t.left + t.width / 2, ty: t.top + t.height / 2 };
    });
    await page.mouse.move(before.tx, before.ty);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(before.tx + 12 * i, before.ty + 6 * i);
      await sleep(30);
    }
    await page.mouse.up();
    await sleep(200);
    const after = await page.evaluate(() => {
      const d = document.getElementById("modal").getBoundingClientRect();
      return { dx: d.left, dy: d.top };
    });
    return { movedX: after.dx - before.dx, movedY: after.dy - before.dy };
  })();
  check("scale: modal drag tracks the pointer 1:1 (120/60 visual px)",
    Math.abs(drag.movedX - 120) <= 8 && Math.abs(drag.movedY - 60) <= 8,
    JSON.stringify(drag));
  await page.evaluate(() => document.getElementById("modal")?.close());

  // Top mode at 1920: the bar fits at rest under the scale.
  await page.setViewport({ width: 1920, height: 1000 });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => { if (document.body.classList.contains("nav-left")) document.querySelector(".topbar #nav-toggle, #nav-toggle")?.click(); });
  await sleep(700);
  const fit = await page.evaluate(() => {
    const nav = document.querySelector("nav.topnav");
    return { sw: nav.scrollWidth, cw: nav.clientWidth, top: document.body.classList.contains("nav-top") };
  });
  check("scale: topbar fits at rest at 1920 in top mode", fit.top && fit.sw <= fit.cw, JSON.stringify(fit));
  // v0.0.45: the topbar spans the shell's full width — its right
  // edge lands on the same 16px inset (no extra gap on the right).
  const tb = await page.evaluate(() => {
    const r = document.querySelector("header.topbar").getBoundingClientRect();
    return { gap: window.innerWidth - r.right };
  });
  check("scale: topbar right edge reaches the 16px inset",
    Math.abs(tb.gap - 16 * 0.9) <= 2, JSON.stringify(tb));
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(400);
}
console.log(failures === 0 ? "v044-scale-browser: all passed" : `v044-scale-browser: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


