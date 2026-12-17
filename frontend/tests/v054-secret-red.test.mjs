// v0.0.54 (item 3) — the URL editor's Secret input types in red.
//
// The site node editor's "Secret (only visible to editors)"
// input used to render typed text in the plain theme colour,
// so a password looked like any other field. The input now
// carries .secret-input and colours its text var(--bad):
// rgb(255, 107, 107) dark, rgb(214, 59, 59) light. The My
// Bookmarks editor has NO secret field (unchanged —
// spot-checked here: its form has no .secret-input).
//
// This suite drives the real UI:
//   * open a bookmark row's editor, type a secret, measure
//     the input's computed colour in the dark theme
//     (default) and in the light theme (data-theme=light);
//   * the typed value is really there (the colour is on
//     the typed text, not an empty field);
//   * no other editor input turns red (the title input
//     keeps the plain text colour).
//
// Run: node frontend/tests/v054-secret-red.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v054-secret-"));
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
// Red, readable on the surface in both themes: a high red
// channel clearly above green and blue (dark --bad #ff6b6b
// is 255,107,107; light --bad #d63b3b is 214,59,59; plain
// text would be ~232 grey dark / ~27 near-black light,
// i.e. r≈g≈b). Same helper as buttonboard-secret-red.
function isRed(rgb) {
  const m = String(rgb || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return false;
  const [r, g, b] = m.slice(1).map(Number);
  return r >= 180 && r - g >= 80 && r - b >= 80;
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
  const setTheme = (theme) => ev((t) => document.documentElement.setAttribute("data-theme", t), theme);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);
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
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".side-bookmarks-list .tree-row", { timeout: 8000 });
  await sleep(500);

  // Open the editor for a top-level LEAF row (its cluster
  // carries the pencil): hover, wait for the cluster, click
  // the pencil with the real mouse.
  const row = await ev(() => {
    const r = document.querySelector(".side-bookmarks-list > li.tree-node:not(.has-sub) > .tree-row");
    const b = r.getBoundingClientRect();
    return { x: b.x + 40, y: b.y + b.height / 2 };
  });
  await page.mouse.move(row.x, row.y);
  await page.waitForSelector(".sidenav-actions.open .nav-edit", { timeout: 5000 });
  const pencil = await ev(() => {
    const r = document.querySelector(".sidenav-actions.open .nav-edit").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(pencil.x, pencil.y, { steps: 6 });
  await page.mouse.click(pencil.x, pencil.y);
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 });
  await sleep(400);

  const secretSel = '#modal[open] form[data-node-form] input.secret-input';
  const hasSecret = await ev((s) => !!document.querySelector(s), secretSel);
  check("site node editor has the .secret-input", hasSecret);
  await page.click(secretSel);
  await page.type(secretSel, "s3cr3t-value");
  await sleep(200);
  const measure = () => ev(() => {
    const s = document.querySelector('#modal[open] form[data-node-form] input.secret-input');
    const t = document.querySelector('#modal[open] form[data-node-form] input[name="title"]');
    return {
      secretValue: s?.value ?? "",
      secretColor: s ? getComputedStyle(s).color : "",
      titleColor: t ? getComputedStyle(t).color : "",
    };
  });

  // Dark theme (default).
  const dark = await measure();
  check("dark: typed secret is present", dark.secretValue === "s3cr3t-value", JSON.stringify(dark));
  check("dark: secret text is red (var(--bad))", isRed(dark.secretColor), JSON.stringify(dark));
  check("dark: title input is NOT red (scoped to .secret-input)", !isRed(dark.titleColor), JSON.stringify(dark));

  // Light theme.
  await setTheme("light");
  await sleep(300);
  const light = await measure();
  check("light: typed secret is still there", light.secretValue === "s3cr3t-value", JSON.stringify(light));
  check("light: secret text is red (var(--bad))", isRed(light.secretColor), JSON.stringify(light));
  check("light: title input is NOT red", !isRed(light.titleColor), JSON.stringify(light));
  await setTheme("dark");

  await page.keyboard.press("Escape");
  await sleep(400);

  // My Bookmarks editor: no secret field at all.
  await page.evaluate(() => {
    const s = document.querySelector('details[data-tree-id="my-bookmarks"] summary .nav-edit');
    s?.click();
  });
  await page.waitForSelector("#modal[open] form", { timeout: 5000 }).catch(() => {});
  await sleep(400);
  const myHasSecret = await ev(() => !!document.querySelector("#modal[open] form input.secret-input"));
  check("My Bookmarks editor has NO secret field (untouched)", !myHasSecret);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed ? `v054-secret-red: ${failed} FAILURE(S) (${passed} passed)` : `v054-secret-red: all passed (${passed} passed)`);
process.exit(failed ? 1 : 0);
