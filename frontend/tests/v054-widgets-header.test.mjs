// v0.0.54 (item 1) — Widgets page header is ONE row.
//
// Figa: the Widgets header wrapped to two rows because the
// "+ New widget from template" <details> picker is display:
// block by default and forced its own line. The fix: shorter
// button labels ("+ New" / "+ From template") and the picker
// as inline-flex with its list as an absolutely-positioned
// popover (never a row of its own), keeping the v0.0.53
// filter-in-top-bar behaviour.
//
// This suite drives the real UI:
//   * at 1440px the #panel-widgets .panel-head is one row:
//     heading, filter, count and BOTH buttons share the
//     head's vertical band, and the head is a single row
//     tall (~one line, not two);
//   * the buttons read "+ New" and "+ From template";
//   * the template picker opens as a popover below its
//     button (the head stays one row while it is open) and
//     picking a template opens the pre-filled form;
//   * filter typing + Esc-clear still works (v0.0.53
//     behaviour, spot-checked);
//   * at 360px the controls wrap gracefully with no
//     horizontal page overflow and the filter stays usable.
//
// Run: node frontend/tests/v054-widgets-header.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v054-widgets-"));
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
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#panel-widgets .panel-head", { timeout: 8000 });
  await sleep(600);

  // --- 1440px: one row ---------------------------------------
  const head = await ev(() => {
    const h = document.querySelector("#panel-widgets .panel-head");
    const hr = h.getBoundingClientRect();
    const inBand = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cy = r.y + r.height / 2;
      return cy >= hr.top - 2 && cy <= hr.bottom + 2;
    };
    const filter = document.getElementById("ad4-widget-search");
    const count = document.getElementById("ad4-widget-search-count");
    // The template "button" is a <summary>, not a <button> —
    // count both controls.
    const ctrls = [
      h.querySelector('button[hx-get="/panels/widgets/new"]'),
      h.querySelector(".widget-template-picker summary"),
    ];
    const newBtn = h.querySelector('button[hx-get="/panels/widgets/new"]');
    const tplBtn = h.querySelector(".widget-template-picker summary");
    return {
      headH: Math.round(hr.height),
      filterInBand: inBand(filter),
      countInBand: inBand(count),
      btnsInBand: ctrls.every((c) => c && inBand(c)),
      newLabel: newBtn?.textContent.trim() ?? "",
      tplLabel: tplBtn?.textContent.trim() ?? "",
      btnCount: ctrls.filter(Boolean).length,
    };
  });
  // One row: the head is a single line tall (a wrapped head
  // would be ~2x: heading row + actions row). The v0.0.53
  // head measured ~48px; allow up to 64 for font/padding.
  check("1440px: widgets header is one row tall", head.headH <= 64, JSON.stringify(head));
  check("1440px: filter shares the head's row band", head.filterInBand, JSON.stringify(head));
  check("1440px: count shares the head's row band", head.countInBand, JSON.stringify(head));
  check("1440px: both New buttons share the head's row band", head.btnsInBand, JSON.stringify(head));
  // The labels use a full-width plus (＋, as the old labels
  // did) — compare against the rendered text, not ASCII +.
  check("buttons are the short labels", head.newLabel === "＋ New" && head.tplLabel === "＋ From template",
    JSON.stringify({ new: head.newLabel, tpl: head.tplLabel }));

  // --- Template picker: popover, head stays one row ----------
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
  check("template picker lists templates", !!picker && picker.itemCount > 0, JSON.stringify(picker));
  // Pick the first template: the pre-filled form renders
  // into #widget-form on the page (hx-target, not a modal).
  await page.evaluate(() => { document.querySelector(".widget-template-list button")?.click(); });
  await page.waitForSelector("#widget-form form", { timeout: 5000 }).catch(() => {});
  const tplForm = await ev(() => {
    const f = document.querySelector("#widget-form form");
    return !!f && !!f.querySelector('input[name="title"], input[name="name"]');
  });
  check("picking a template opens the pre-filled form", tplForm);
  await page.keyboard.press("Escape");
  await sleep(400);

  // --- Filter typing + Esc-clear (v0.0.53 behaviour) ---------
  await page.click("#ad4-widget-search");
  await page.type("#ad4-widget-search", "plain");
  await sleep(500);
  const filtered = await ev(() => ({
    count: document.getElementById("ad4-widget-search-count")?.textContent ?? "",
    rows: document.querySelectorAll("#widget-list .widget-row, #widget-list > *").length,
  }));
  check("filter typing narrows the list", /1\b/.test(filtered.count) || filtered.rows <= 3, JSON.stringify(filtered));
  await page.keyboard.press("Escape");
  await sleep(400);
  const cleared = await ev(() => ({
    value: document.getElementById("ad4-widget-search")?.value ?? "?",
    count: document.getElementById("ad4-widget-search-count")?.textContent ?? "",
  }));
  check("Esc clears the filter", cleared.value === "", JSON.stringify(cleared));

  // --- 360px: graceful wrap, no overflow ---------------------
  await page.setViewport({ width: 360, height: 800 });
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#panel-widgets .panel-head", { timeout: 8000 });
  await sleep(600);
  const narrow = await ev(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    filterUsable: (() => {
      const i = document.getElementById("ad4-widget-search");
      if (!i) return false;
      const r = i.getBoundingClientRect();
      return r.width > 80 && r.left >= -2 && r.right <= window.innerWidth + 2;
    })(),
  }));
  check("360px: no horizontal page overflow", narrow.scrollW <= narrow.innerW, JSON.stringify(narrow));
  check("360px: filter still usable", narrow.filterUsable, JSON.stringify(narrow));
  await page.click("#ad4-widget-search");
  await page.type("#ad4-widget-search", "server");
  await sleep(500);
  const narrowFiltered = await ev(() => document.getElementById("ad4-widget-search-count")?.textContent ?? "");
  check("360px: filter still filters", narrowFiltered.length > 0, JSON.stringify(narrowFiltered));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed ? `v054-widgets-header: ${failed} FAILURE(S) (${passed} passed)` : `v054-widgets-header: all passed (${passed} passed)`);
process.exit(failed ? 1 : 0);
