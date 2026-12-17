

// Real-browser test for the Widgets search filter (v0.0.34 §3b).
//
// DESIGN (app.ts, /widgets only — the home page renders the same
// panel, and there the box must NOT appear): a filter box on its
// own row under the panel head, so the New-widget buttons never
// move. Typing filters rows in place by title + JS preview +
// owner; non-matching rows hide; the count reads "N of M
// widgets". Enter scrolls to the first match, highlights it, and
// opens its workbench; Esc clears and restores. No `/` shortcut:
// `/` is the global search (#q exists on every page).
//
// Seed widgets: "Server time (calls /api/widget/time)",
// "Plain JavaScript button", "Async button (red while a POST +
// sleep runs)".
//
// Run: node frontend/tests/widgets-search.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-widget-search-"));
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
  const visibleWidgets = () => ev(() => Array.from(document.querySelectorAll("#widget-list .widget-row"))
    .filter((r) => r.style.display !== "none").map((r) => r.querySelector(".widget-name")?.textContent?.trim() || ""));
  const countText = () => ev(() => document.getElementById("ad4-widget-search-count")?.textContent || "");
  const setQuery = async (q) => {
    await page.evaluate((query) => {
      const i = document.getElementById("ad4-widget-search");
      i.value = query;
      i.dispatchEvent(new Event("input", { bubbles: true }));
    }, q);
    await sleep(300);
  };

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#widget-list .widget-row", { timeout: 10000 });
  await sleep(800);
  check("setup: search box exists on /widgets", await ev(() => !!document.getElementById("ad4-widget-search")));
  check("setup: 3 seed widgets, count reads '3 widgets'", (await visibleWidgets()).length === 3 && (await countText()) === "3 widgets", `${JSON.stringify(await visibleWidgets())} / ${await countText()}`);

  await setQuery("server time");
  check("search 'server time': only the clock widget shows", JSON.stringify(await visibleWidgets()) === JSON.stringify(["Server time (calls /api/widget/time)"]), JSON.stringify(await visibleWidgets()));
  check("search 'server time': count reads '1 of 3 widgets'", (await countText()) === "1 of 3 widgets", await countText());

  await setQuery("button");
  check("search 'button': the two button widgets show", (await visibleWidgets()).length === 2, JSON.stringify(await visibleWidgets()));

  await setQuery("zzz-no-such-widget");
  check("search no-match: 0 rows, count names it", (await visibleWidgets()).length === 0 && (await countText()).includes("No widgets match"), await countText());

  await setQuery("");
  check("clear: all 3 widgets back", (await visibleWidgets()).length === 3, JSON.stringify(await visibleWidgets()));

  // Enter navigates to the first match and opens its workbench.
  await page.click("#ad4-widget-search");
  await page.type("#ad4-widget-search", "plain");
  await sleep(300);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#widget-modal[open]", { timeout: 10000 });
  await sleep(600);
  check("Enter: first match is highlighted", await ev(() => !!document.querySelector(".widget-row.ad4-search-hit")));
  check("Enter: the workbench opens for 'Plain JavaScript button'", await ev(() => (document.querySelector("#widget-modal-body h2")?.textContent || "").includes("Plain JavaScript button")), await ev(() => document.querySelector("#widget-modal-body h2")?.textContent || ""));
  await page.keyboard.press("Escape");
  await sleep(500);

  // Layout (v0.0.53, item 1): the box sits INSIDE the panel
  // head's actions span (the Message Board header pattern —
  // it used to be its own row under the head), sharing the
  // heading's row band and never overlapping the New button.
  const layout = await ev(() => {
    const head = document.querySelector("#panel-widgets .panel-head")?.getBoundingClientRect();
    const box = document.getElementById("ad4-widget-search")?.getBoundingClientRect();
    const btn = document.querySelector('#panel-widgets button[hx-get="/panels/widgets/new"]')?.getBoundingClientRect();
    const overlap = box && btn && !(box.right <= btn.left || box.left >= btn.right || box.bottom <= btn.top || box.top >= btn.bottom);
    return { headTop: head?.top ?? -1, headBottom: head?.bottom ?? -1, boxTop: box?.top ?? -1, boxBottom: box?.bottom ?? -1, overlap: !!overlap, btnVisible: !!btn && btn.width > 0 };
  });
  check("layout: search box sits in the panel head, never over the New button", layout.boxTop >= layout.headTop - 2 && layout.boxBottom <= layout.headBottom + 2 && !layout.overlap && layout.btnVisible, JSON.stringify(layout));

  // The box does NOT appear on the home page (same panel, but
  // there `n` is the board's and the search would steal it).
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  check("home: no widgets search box on the home panel", await ev(() => !document.getElementById("ad4-widget-search")));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




