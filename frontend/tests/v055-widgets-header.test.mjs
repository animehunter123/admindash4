// v0.0.55 (item 1) — Widgets page header is ONE row, both
// buttons the SAME style.
//
// Photo 1 (Lock): "+ From template" sat on its own line below
// "+ New", in a different (outline) style. The v0.0.54 fix
// made the picker inline-flex but left the button and the
// picker as two separate flex children of the wrapping
// .actions span — when the filter + count + both buttons ran
// out of room, the picker wrapped to its own line. The
// v0.0.55 fix: both buttons ride in ONE nowrap group
// (.widget-new-group, flex:none) so they can never split,
// the template summary is .primary like "+ New", and the
// filter shrinks first (smaller flex-basis, min-width: 0).
//
// This suite drives the real UI:
//   * at 1440px and 983px the #panel-widgets .panel-head is
//     one row tall and both buttons share the head's band;
//   * the two buttons have the SAME background (both
//     .primary) and the SAME top (they never split);
//   * at 800px / 700px the group still holds together;
//   * at 360px the group wraps as ONE unit under the filter
//     (both buttons still share a top) with no horizontal
//     page overflow and the filter still usable;
//   * the template picker still opens as a popover and
//     picking a template still opens the pre-filled form.
//
// Run: node frontend/tests/v055-widgets-header.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v055-whead-"));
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
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);

  const measureHead = () => ev(() => {
    const h = document.querySelector("#panel-widgets .panel-head");
    const hr = h.getBoundingClientRect();
    const newBtn = h.querySelector('button[hx-get="/panels/widgets/new"]');
    const tplBtn = h.querySelector(".widget-template-picker summary");
    const group = h.querySelector(".widget-new-group");
    const cs = (el) => el ? getComputedStyle(el) : null;
    const nb = newBtn?.getBoundingClientRect();
    const tb = tplBtn?.getBoundingClientRect();
    return {
      headH: Math.round(hr.height),
      hasGroup: !!group,
      groupWrap: group ? getComputedStyle(group).flexWrap : "?",
      sameTop: nb && tb ? Math.abs(nb.top - tb.top) <= 1 : false,
      newTop: nb ? Math.round(nb.top) : -1,
      tplTop: tb ? Math.round(tb.top) : -1,
      newBg: cs(newBtn)?.backgroundColor ?? "",
      tplBg: cs(tplBtn)?.backgroundColor ?? "",
      newLabel: newBtn?.textContent.trim() ?? "",
      tplLabel: tplBtn?.textContent.trim() ?? "",
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });

  for (const width of [1440, 983, 800, 700]) {
    await page.setViewport({ width, height: 1000 });
    await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#panel-widgets .panel-head", { timeout: 8000 });
    await sleep(600);
    const m = await measureHead();
    check(`${width}px: buttons live in one nowrap group`, m.hasGroup && m.groupWrap === "nowrap", JSON.stringify(m));
    check(`${width}px: both buttons share one top (never split)`, m.sameTop, JSON.stringify(m));
    check(`${width}px: both buttons share one style (same background)`, m.newBg !== "" && m.newBg === m.tplBg, JSON.stringify(m));
    if (width >= 983) {
      check(`${width}px: header is one row tall`, m.headH <= 64, JSON.stringify(m));
    }
    check(`${width}px: no horizontal page overflow`, m.scrollW <= m.innerW, JSON.stringify(m));
  }

  // --- 360px: the group wraps as ONE unit --------------------
  await page.setViewport({ width: 360, height: 800 });
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#panel-widgets .panel-head", { timeout: 8000 });
  await sleep(600);
  const narrow = await measureHead();
  check("360px: both buttons still share one top (group wraps as one unit)", narrow.sameTop, JSON.stringify(narrow));
  check("360px: both buttons still share one style", narrow.newBg !== "" && narrow.newBg === narrow.tplBg, JSON.stringify(narrow));
  check("360px: no horizontal page overflow", narrow.scrollW <= narrow.innerW, JSON.stringify(narrow));
  const filterUsable = await ev(() => {
    const i = document.getElementById("ad4-widget-search");
    if (!i) return false;
    const r = i.getBoundingClientRect();
    return r.width > 80 && r.left >= -2 && r.right <= window.innerWidth + 2;
  });
  check("360px: filter still usable", filterUsable);

  // --- Template picker still a popover -----------------------
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#panel-widgets .panel-head", { timeout: 8000 });
  await sleep(600);
  await page.click(".widget-template-picker summary");
  await sleep(400);
  const picker = await ev(() => {
    const h = document.querySelector("#panel-widgets .panel-head");
    const hr = h.getBoundingClientRect();
    const list = document.querySelector(".widget-template-list");
    if (!list) return null;
    const lr = list.getBoundingClientRect();
    const cs = getComputedStyle(list);
    return {
      headH: Math.round(hr.height),
      listVisible: cs.display !== "none" && lr.width > 0,
      listBelowButton: lr.top >= hr.bottom - 4,
      listAbsolute: cs.position === "absolute",
      itemCount: list.querySelectorAll("button").length,
    };
  });
  check("template picker opens as a popover below the head", !!picker && picker.listVisible && picker.listBelowButton && picker.listAbsolute, JSON.stringify(picker));
  check("head stays one row while the picker is open", !!picker && picker.headH <= 64, JSON.stringify(picker));
  await page.evaluate(() => { document.querySelector(".widget-template-list button")?.click(); });
  await page.waitForSelector("#widget-form form", { timeout: 5000 }).catch(() => {});
  const tplForm = await ev(() => {
    const f = document.querySelector("#widget-form form");
    return !!f && !!f.querySelector('input[name="title"], input[name="name"]');
  });
  check("picking a template opens the pre-filled form", tplForm);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
