// v0.0.61 — items 1, 2 and 4 end to end, in a real Chromium (puppeteer).
//
// Item 1 (REVERT, shell-verified — see CHANGELOG §1): the v0.0.60
//   static-OpenSSL build is gone (scripts/openssl-static-env.sh and
//   scripts/check-binary-libs.sh deleted, no gate call left in dev.sh
//   or either build script). This harness only proves the reverted
//   binary still serves the app; the link itself is checked in the
//   shell (`ldd` shows a dynamic libssl.so.3, `cargo build` prints
//   the REMEMBER reminder, no static-archive warning).
// Item 2 (shell-verified): dev.sh's Playwright check skips cleanly
//   when Playwright + Chromium are already present (they are, in
//   this sandbox) and installs playwright@<pinned-from-package.json>
//   + `playwright install chromium` when they are not.
// Item 4: collapsed left navbar — the rail must show the SAME
//   small icon set at EVERY width. The bug (Lock's photo): at
//   >= 861px the collapsed rail hides .side-bookmarks-list (one
//   icon per tree), but at <= 860px the mobile-rail block never
//   had that rule, so every open tree spilled all of its nodes
//   down the rail as icons. Fix: the <= 860px block hides the
//   lists (and the Button Board toggle) exactly like the desktop
//   collapsed rail; tree access at narrow widths is the rail
//   flyout v0.0.58 built (click/hover the tree icon).
//   Checked at 1440/1100/1000/861/860/700/500/360 on /board in
//   dark theme, logged in as admin: the visible rail-icon SET is
//   identical at every width, no in-flow tree row is visible,
//   click/hover still opens the tree flyout, Esc / click
//   elsewhere closes it, and the EXPANDED navbar is unchanged
//   (in-flow list visible, header click toggles natively).
//
// Run: node frontend/tests/v061-items.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v061-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
function startServer(port, data) {
  return spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: data, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
async function waitForServer(base) {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${base}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error(`server did not come up: ${base}`);
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
let server = startServer(PORT, DATA);
try {
  await waitForServer(BASE);
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch({ headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  page.on("dialog", (d) => void d.accept());
  async function login(p) {
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', "admin");
    await p.type('input[name="password"]', "admin");
    await Promise.all([
      p.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
      p.click('button[type="submit"]').catch(() => p.keyboard.press("Enter")),
    ]);
    for (let i = 0; i < 30; i++) {
      try {
        if (await p.evaluate(() => !!document.querySelector(".who"))) {
        // v0.0.63: Administrative + My Bookmarks start hidden from
        // navbar + buttonboard. This harness predates that and
        // assumes both visible, so tick them back on (both
        // switches) through the real Manage form endpoint.
        await p.evaluate(async () => {
          const body = new URLSearchParams({
            show_navbar_admin_present: "1", show_navbar_admin: "1",
            show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
            "show_navbar_my-bookmarks_present": "1", "show_navbar_my-bookmarks": "1",
            "show_buttonboard_my-bookmarks_present": "1", "show_buttonboard_my-bookmarks": "1",
          });
          await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
        });
          return;
        }
      } catch { /* mid-navigation */ }
      await sleep(250);
    }
  }
  async function clickEl(p, sel) {
    const box = await p.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    if (!box) return false;
    await p.mouse.click(box.x, box.y);
    return true;
  }
  // The visible icon set of the left rail: every visible
  // icon-sized control inside .sidebar, labelled so two widths
  // can be compared as SETS (order may shift; the set must not).
  async function railIcons() {
    return await ev(() => {
      const vis = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
      };
      const label = (el) =>
        (el.getAttribute("aria-label") || el.getAttribute("title") || (el.textContent || "").trim().slice(0, 24) || el.className.split(" ")[0]);
      const sels = [
        ".side-home", ".side-collapse", ".side-toggle", ".side-bb-toggle",
        ".side-expand-all", "summary.side-bookmarks-head", ".side-link",
        ".sidebar .tree-row > a", ".sidebar .tree-row > .menu-btn",
        ".side-user .btn", ".side-user .user-chip",
        ".side-foot button", ".side-foot a",
      ];
      const out = [];
      for (const sel of sels) {
        for (const el of document.querySelectorAll(sel)) {
          if (vis(el)) out.push(`${sel}::${label(el)}`);
        }
      }
      // In-flow tree rows that should never be visible in a rail:
      // any .tree-row inside a .side-bookmarks-list still in the
      // sidebar (the flyout moves its list to document.body, so a
      // visible one here is the bug, not a flyout).
      const inFlow = Array.from(document.querySelectorAll(".sidebar .side-bookmarks-list .tree-row")).filter(vis).length;
      const toggles = Array.from(document.querySelectorAll(".sidebar .tree-toggle")).filter(vis).length;
      return { icons: out.sort(), inFlowRows: inFlow, toggles, navLeft: document.body.classList.contains("nav-left"), collapsed: document.body.classList.contains("sidebar-collapsed") };
    });
  }

  await login(page);
  check("item1: reverted binary serves the app (login works)", (await ev(() => !!document.querySelector(".who"))) === true);
  // Lock's photo: Message Board page, left navbar, COLLAPSED, dark theme.
  await ev(() => { document.cookie = "eu_theme=dark; path=/"; });
  await ev(() => { localStorage.setItem("eu_sidebar_collapsed", "1"); });
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  check("item4: left navbar mode", (await ev(() => document.body.classList.contains("nav-left"))) === true);

  let baseline = null;
  for (const width of [1440, 1100, 1000, 861, 860, 700, 500, 360]) {
    await page.setViewport({ width, height: 1000 });
    await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
    await sleep(700);
    const rail = await railIcons();
    if (baseline === null) {
      baseline = rail.icons;
      check(`item4 w${width}: baseline rail set (${rail.icons.length} icons)`, rail.icons.length > 0 && rail.inFlowRows === 0 && rail.toggles === 0, JSON.stringify(rail.icons));
    } else {
      check(`item4 w${width}: same rail icon set as 1440 (${rail.icons.length} icons)`, JSON.stringify(rail.icons) === JSON.stringify(baseline), `got=${JSON.stringify(rail.icons)} want=${JSON.stringify(baseline)}`);
    }
    check(`item4 w${width}: no in-flow tree row visible in the rail`, rail.inFlowRows === 0, `inFlowRows=${rail.inFlowRows}`);
    check(`item4 w${width}: no tree chevron visible in the rail`, rail.toggles === 0, `toggles=${rail.toggles}`);
  }

  // Narrow-width flyouts still work: click Bookmarks header at 700px.
  await page.setViewport({ width: 700, height: 1000 });
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await clickEl(page, "summary.side-bookmarks-head");
  await sleep(600);
  const opened = await ev(() => {
    const f = document.querySelector(".tree-flyout.open");
    if (!f) return null;
    const r = f.getBoundingClientRect();
    return { left: Math.round(r.left), text: f.textContent || "" };
  });
  check("item4 w700: click opens the tree submenu as a flyout", opened !== null && opened.left >= 70 && /Virtualization|Docs/.test(opened.text), JSON.stringify(opened));
  await page.keyboard.press("Escape");
  await sleep(500);
  check("item4 w700: Esc closes the submenu", (await ev(() => document.querySelectorAll(".tree-flyout.open").length)) === 0);
  // Hover the Administrative header: its flyout opens instead.
  const adminBox = await ev(() => {
    const heads = Array.from(document.querySelectorAll("summary.side-bookmarks-head"));
    const h = heads.find((x) => x.textContent.includes("Administrative"));
    if (!h) return null;
    const r = h.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (adminBox) {
    await page.mouse.move(adminBox.x, adminBox.y, { steps: 5 });
    await sleep(900);
    const hovered = await ev(() => Array.from(document.querySelectorAll(".tree-flyout.open")).map((f) => (f.getAttribute("aria-label") || f.textContent || "").slice(0, 30)));
    check("item4 w700: hover opens the other tree submenu", hovered.some((s) => /Administrative/.test(s)), JSON.stringify(hovered));
    await page.keyboard.press("Escape");
    await sleep(500);
  } else {
    check("item4 w700: Administrative header found for hover", false);
  }
  // Click elsewhere closes any open flyout. /board has no <h1>
  // (v0.0.58 clicked one on /buttonboard), so click the top right
  // corner of <main> — real page chrome, clear of the flyout
  // beside the rail — instead of a selector that matches nothing
  // (clickEl on a missing selector clicks nowhere, and the flyout
  // then stays open for no reason).
  await clickEl(page, "summary.side-bookmarks-head");
  await sleep(500);
  const mainCorner = await ev(() => {
    const m = document.querySelector("main");
    if (!m) return null;
    const r = m.getBoundingClientRect();
    return { x: r.right - 20, y: r.top + 20 };
  });
  if (mainCorner) await page.mouse.click(mainCorner.x, mainCorner.y);
  await sleep(500);
  check("item4 w700: click elsewhere closes the submenu", (await ev(() => document.querySelectorAll(".tree-flyout.open").length)) === 0);

  // ================= Expanded navbar unchanged =================
  await page.setViewport({ width: 1440, height: 1000 });
  await ev(() => { localStorage.setItem("eu_sidebar_collapsed", "0"); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(700);
  const restored = await ev(() => {
    const det = document.querySelector("details.side-bookmarks[data-tree-id='bookmarks']");
    const ul = det?.querySelector(":scope > ul.side-bookmarks-list");
    return {
      ulInDetails: !!ul,
      ulVisible: !!ul && getComputedStyle(ul).display !== "none",
      flyouts: document.querySelectorAll(".tree-flyout.open").length,
    };
  });
  check("item4: un-collapse restores the in-flow list under its header", restored.ulInDetails === true && restored.ulVisible === true && restored.flyouts === 0, JSON.stringify(restored));
  const beforeToggle = await ev(() => document.querySelector("details.side-bookmarks[data-tree-id='bookmarks']").open);
  await clickEl(page, "summary.side-bookmarks-head");
  await sleep(500);
  const afterToggle = await ev(() => ({
    open: document.querySelector("details.side-bookmarks[data-tree-id='bookmarks']").open,
    flyouts: document.querySelectorAll(".tree-flyout.open").length,
  }));
  check("item4: expanded header click toggles the details, opens no flyout", afterToggle.open === !beforeToggle && afterToggle.flyouts === 0, JSON.stringify(afterToggle));
} catch (e) {
  failed++;
  console.log(`FAIL harness error — ${e && e.stack ? e.stack : e}`);
} finally {
  try { if (browser) await browser.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
  try { rmSync(DATA, { recursive: true, force: true }); } catch { /* ignore */ }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
