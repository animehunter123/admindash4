

// Real-browser test for the Widgets `n` shortcut (v0.0.34 §2).
//
// THE ASK: pressing `n` on the Widgets page opens the New Widget
// form and focuses its Title, ready to type — the Kanban `n`
// pattern (kanban-n-shortcut.test.mjs), page-local to /widgets.
// Guards: never while typing in a field, never with a modal open,
// never with a modifier; must not clash with the board's `n`
// (new post, app.ts) or Kanban's `n` (page-local, must not leak).
// When the form is ALREADY open, `n` just focuses its Title
// instead of re-clicking (re-clicking would reload the form and
// throw away half-typed code).
//
// Run: node frontend/tests/widgets-n-shortcut.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-widgets-n-"));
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
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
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
  await page.setViewport({ width: 1440, height: 900 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const activeDesc = () => ev(() => {
    const a = document.activeElement;
    return a ? `${a.tagName}#${a.id || ""}[name=${a.getAttribute("name") || ""}]` : "none";
  });
  const blur = () => ev(() => document.activeElement?.blur());

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // ---- `n` on /widgets opens the New Widget form, Title focused ----
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#widget-list .widget-row", { timeout: 10000 });
  await sleep(800);
  await blur();
  await page.keyboard.press("n");
  await page.waitForSelector("#widget-form form", { timeout: 10000 });
  await sleep(600);
  check("widgets `n`: the New Widget form opens", await ev(() => !!document.querySelector("#widget-form form")));
  check("widgets `n`: Title is focused", (await activeDesc()).includes("name=title"), await activeDesc());

  // ---- `n` again with the form open does NOT reset it ----
  // (Blur first: with the caret IN the Title field, `n` must
  // just type the letter — the guard — so the second `n` is
  // pressed from outside any field.)
  await page.type("#widget-form input[name='title']", "MyWidgetDraft");
  await blur();
  await page.keyboard.press("n");
  await sleep(400);
  check("widgets `n`: second `n` keeps the typed Title (no reload)", await ev(() => document.querySelector("#widget-form input[name='title']")?.value === "MyWidgetDraft"));
  check("widgets `n`: second `n` focuses Title", (await activeDesc()).includes("name=title"), await activeDesc());
  await page.evaluate(() => document.querySelector('[data-action="close-widget-form"]')?.click());
  await sleep(400);

  // ---- typing `n` in a field does not trigger ----
  await page.click("#ad4-widget-search");
  await page.type("#ad4-widget-search", "n");
  await sleep(400);
  check("widgets `n`: typing `n` in the search box opens nothing", await ev(() => !document.querySelector("#widget-form form")));
  await page.evaluate(() => { const i = document.getElementById("ad4-widget-search"); if (i) i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); });

  // ---- board `n` still opens a new post ----
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await blur();
  await page.keyboard.press("n");
  await page.waitForSelector("#composer form", { timeout: 10000 });
  await sleep(600);
  check("board `n`: still opens the new-post composer", await ev(() => !!document.querySelector("#composer form")));
  check("board `n`: composer Title focused (Author prefilled)", (await activeDesc()).includes("name=title"), await activeDesc());
  await page.evaluate(() => document.querySelector('#composer [data-action="close-composer"]')?.click());
  await sleep(400);

  // ---- kanban `n` still opens a new card (and does not leak) ----
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".kanban-column", { timeout: 10000 });
  await sleep(800);
  await blur();
  await page.keyboard.press("n");
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 10000 });
  await sleep(600);
  check("kanban `n`: still opens the new-card modal", await ev(() => !!document.querySelector("#modal-body form[data-kanban-modal-form]")));
  check("kanban `n`: Title focused", (await activeDesc()).includes("name=title"), await activeDesc());
  await page.keyboard.press("Escape");
  await sleep(400);

  // ---- `n` on /widgets with a modal open does nothing ----
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#widget-list .widget-row", { timeout: 10000 });
  await sleep(800);
  await page.evaluate(() => document.querySelector("[data-widget-launch]")?.click());
  await page.waitForSelector("#widget-modal[open]", { timeout: 10000 });
  await sleep(500);
  await blur();
  await page.keyboard.press("n");
  await sleep(400);
  check("widgets `n`: with the workbench open, no New Widget form", await ev(() => !document.querySelector("#widget-form form")));
  await page.keyboard.press("Escape");
  await sleep(400);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




