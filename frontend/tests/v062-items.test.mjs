// v0.0.62 (item 5) — REPRO for the collapsed-rail flyout bugs, run BEFORE the fix.
//   (a) hover the Bookmarks icon in the COLLAPSED rail: the flyout rows render
//       centred instead of left-aligned like the expanded-mode flyout.
//   (b) CLICKING Bookmarks in the collapsed rail does not pin the flyout open.
// Geometry is measured, not eyeballed: for every flyout row we record the
// row/link/icon/label left edges + computed justify-content, in expanded
// mode (control) and collapsed mode, and compare row-for-row.
// Run: node ~/workspace/work/v062-rail-repro.mjs [BIN]
//   BIN defaults to backend/target/debug/admindash4 (v0.0.63:
//   was the release build, the only harness defaulting there).
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v062-rail-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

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

// Geometry of every row in the currently open flyout.
const measureFlyout = () => {
  const fly = document.querySelector(".tree-flyout.open");
  if (!fly) return { open: false };
  // Rows of THIS panel only (a nested open submenu is a separate panel),
  // and only visible ones (a closed folder's in-flow children are hidden).
  // v0.0.71: divider rows (.sep-row) are .tree-row too now,
  // but they carry no icon/label column — the alignment
  // claim is about link/folder rows, so they are excluded.
  const list = [...fly.querySelectorAll(".tree-row:not(.sep-row)")]
    .filter((row) => row.closest(".tree-flyout") === fly && row.getBoundingClientRect().width > 0);
  return {
    open: true,
    panelLeft: fly.getBoundingClientRect().left,
    panelWidth: fly.getBoundingClientRect().width,
    rows: list.map((row) => {
      const r = row.getBoundingClientRect();
      const a = row.querySelector(":scope > a, :scope > .menu-btn");
      const ar = a?.getBoundingClientRect();
      const ic = row.querySelector(".ic, .nav-icon-img, .nav-icon-spacer");
      const ir = ic?.getBoundingClientRect();
      const label = row.querySelector(".tree-label, .side-label");
      const lr = label?.getBoundingClientRect();
      const cs = getComputedStyle(row);
      const acs = a ? getComputedStyle(a) : null;
      return {
        label: label?.textContent?.trim().slice(0, 30) ?? "?",
        rowLeft: +r.left.toFixed(1), rowW: +r.width.toFixed(1),
        linkLeft: ar ? +ar.left.toFixed(1) : null, linkW: ar ? +ar.width.toFixed(1) : null,
        iconLeft: ir ? +ir.left.toFixed(1) : null,
        labelLeft: lr ? +lr.left.toFixed(1) : null,
        rowJustify: cs.justifyContent, linkJustify: acs?.justifyContent ?? null,
      };
    }),
  };
};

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
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(1000);
  const navMode = await ev(() => document.body.className);
  console.log("body class:", navMode);
  check("left navbar mode", navMode.includes("nav-left"));

  const headerCenter = async () => ev(() => {
    const s = document.querySelector('details[data-tree-id="bookmarks"] > summary.side-bookmarks-head');
    if (!s) return null;
    const r = s.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
  });

  // --- CONTROL: expanded sidebar, hover a PARENT row (Virtualization) -------
  // In the expanded sidebar the Bookmarks header opens nothing on hover —
  // the tree is already open in-flow. The expanded-mode flyout is the
  // SUBMENU of a parent row (left photo: hovering Virtualization shows
  // Proxmox / Proxmox Backup Server). That is the geometry to match.
  const parentRowCenter = await ev(() => {
    const row = document.querySelector('details[data-tree-id="bookmarks"] .tree-node.has-sub > .tree-row');
    if (!row) return null;
    const r = row.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  console.log("expanded parent-row center:", JSON.stringify(parentRowCenter));
  await page.mouse.move(parentRowCenter.x, parentRowCenter.y, { steps: 5 });
  await sleep(700);
  const expanded = await ev(measureFlyout);
  console.log("EXPANDED flyout:", JSON.stringify(expanded, null, 1));
  check("expanded: parent-row flyout opens on hover", expanded.open === true);
  // Move away; it should close (hover path works at all).
  await page.mouse.move(700, 800, { steps: 5 });
  await sleep(1200);
  const expandedClosed = await ev(() => !document.querySelector(".tree-flyout.open"));
  check("expanded: flyout closes after mouse leaves (hover path sane)", expandedClosed);

  // --- COLLAPSE the rail ---------------------------------------------------
  await ev(() => document.querySelector(".side-collapse")?.click());
  await sleep(600);
  const collapsedClass = await ev(() => document.body.classList.contains("sidebar-collapsed"));
  check("rail collapses (sidebar-collapsed on body)", collapsedClass);
  const hc2 = await headerCenter();
  console.log("collapsed header center:", JSON.stringify(hc2));
  await page.mouse.move(hc2.x, hc2.y, { steps: 5 });
  await sleep(700);
  const collapsed = await ev(measureFlyout);
  console.log("COLLAPSED flyout:", JSON.stringify(collapsed, null, 1));
  check("collapsed: flyout opens on hover", collapsed.open === true);
  if (expanded.open && collapsed.open) {
    // A correct flyout: every row's icon starts at the SAME x offset
    // from the panel edge, and every label starts at the SAME x offset
    // (one left-aligned column). A centred flyout shows a different
    // offset per row (short labels sit further right). Compare both
    // within each flyout and collapsed-vs-expanded.
    const rel = (g) => ({
      icons: g.rows.map((r) => +(r.iconLeft - g.panelLeft).toFixed(1)),
      labels: g.rows.map((r) => +(r.labelLeft - g.panelLeft).toFixed(1)),
    });
    const eRel = rel(expanded), cRel = rel(collapsed);
    console.log("expanded rel icon offsets:", JSON.stringify(eRel.icons), "rel label offsets:", JSON.stringify(eRel.labels));
    console.log("collapsed rel icon offsets:", JSON.stringify(cRel.icons), "rel label offsets:", JSON.stringify(cRel.labels));
    const uniform = (xs) => xs.length > 0 && xs.every((v) => Math.abs(v - xs[0]) < 2);
    check("expanded flyout: all rows share one icon offset + one label offset", uniform(eRel.icons) && uniform(eRel.labels));
    check("collapsed flyout: all rows share one icon offset + one label offset", uniform(cRel.icons) && uniform(cRel.labels));
    const crossMatch = Math.abs(cRel.icons[0] - eRel.icons[0]) < 2 && Math.abs(cRel.labels[0] - eRel.labels[0]) < 2;
    check("collapsed flyout offsets match expanded (within 2px)", crossMatch);
    console.log("collapsed row justify-content values:", JSON.stringify(collapsed.rows.map((r) => r.rowJustify)));
    check("collapsed rows are NOT justify-content:center (the reported bug)", collapsed.rows.every((r) => r.rowJustify !== "center"));
  }

  // --- PIN: collapsed rail, click the Bookmarks header ---------------------
  // Flyout is currently hover-open. Click the header icon (real mouse).
  const hc3 = await headerCenter();
  await page.mouse.click(hc3.x, hc3.y);
  await sleep(400);
  const afterClick = await ev(() => ({ open: !!document.querySelector(".tree-flyout.open") }));
  console.log("after click on collapsed header:", JSON.stringify(afterClick));
  // Move the mouse far away and wait past the 600ms hover-close delay.
  await page.mouse.move(1300, 800, { steps: 5 });
  await sleep(1500);
  const pinned = await ev(() => ({ open: !!document.querySelector(".tree-flyout.open") }));
  console.log("1.5s after mouse-away:", JSON.stringify(pinned));
  check("collapsed: click pins the flyout open (still open after mouse leaves + delay)", pinned.open === true);
  if (pinned.open) {
    // Esc unpins/closes.
    await page.keyboard.press("Escape");
    await sleep(400);
    const escClosed = await ev(() => !document.querySelector(".tree-flyout.open"));
    check("collapsed: Esc closes the pinned flyout", escClosed);
  } else {
    console.log("SKIP Esc check — nothing was pinned to close");
  }

  // --- 360px width sanity: collapsed rail flyout still opens ----------------
  await page.setViewport({ width: 360, height: 800 });
  await sleep(600);
  const hc4 = await headerCenter();
  if (hc4) {
    await page.mouse.move(hc4.x, hc4.y, { steps: 5 });
    await sleep(700);
    const narrow = await ev(measureFlyout);
    check("360px: rail flyout opens on hover", narrow.open === true);
    if (narrow.open) console.log("360px flyout rows:", JSON.stringify(narrow.rows.map((r) => ({ label: r.label, rowJustify: r.rowJustify, labelLeft: r.labelLeft }))));
  } else {
    check("360px: bookmarks header present", false, "no header found");
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
