

// Real-browser test for the CopyPasta search (v0.0.34 §3c).
//
// DESIGN (copypasta.ts, Lock's suggestion): a magnifying-glass
// icon button in the subnav toggles a search row (its own
// full-width row, so no button moves). Typing filters cards in
// place by title + visible preview + filename, composed with the
// All/Files/Notes kind filter. Enter jumps to the first match —
// scrolls to it, selects it, highlights it. Esc clears, restores
// the list and closes the row. No `/` shortcut: `/` is the
// global search. LIMIT (documented in the code): the full note
// body is NOT in the DOM — only a preview is — so a word past
// the preview's cut cannot match.
//
// The seed ships no CopyPasta items, so the harness creates two
// notes through the UI first (which also exercises §1: typing in
// the content field + Ctrl+Enter saves).
//
// Run: node frontend/tests/copypasta-search.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cp-search-"));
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
  const visibleTitles = () => ev(() => Array.from(document.querySelectorAll(".cp-item"))
    .filter((c) => c.style.display !== "none").map((c) => c.dataset.cpTitle || ""));
  const countText = () => ev(() => document.getElementById("cp-search-count")?.textContent || "");

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-new-btn", { timeout: 10000 });
  await sleep(800);

  // Create two notes through the UI.
  for (const text of ["alpha zebra note", "beta mango note"]) {
    await page.click("#cp-new-btn");
    await page.waitForSelector("#cp-new-modal:not([hidden])", { timeout: 5000 });
    await sleep(500);
    await page.type("#cp-new-content", text);
    await page.keyboard.down("Control");
    await page.keyboard.press("Enter");
    await page.keyboard.up("Control");
    await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
    await sleep(900);
  }
  check("setup: two notes created", (await visibleTitles()).length === 2, JSON.stringify(await visibleTitles()));

  // The magnifier button exists and the New Item button's place
  // does not move when the row opens.
  const newBtnBefore = await ev(() => { const r = document.getElementById("cp-new-btn")?.getBoundingClientRect(); return r ? { x: r.x, y: r.y } : null; });
  check("setup: magnifier search button exists in the subnav", await ev(() => !!document.getElementById("cp-search-btn")));
  await page.click("#cp-search-btn");
  await sleep(400);
  check("search row opens and its input is focused", await ev(() => !document.getElementById("cp-search-wrap")?.hidden && document.activeElement?.id === "cp-search-input"));
  const newBtnAfter = await ev(() => { const r = document.getElementById("cp-new-btn")?.getBoundingClientRect(); return r ? { x: r.x, y: r.y } : null; });
  check("layout: opening the row does not move the New Item button", JSON.stringify(newBtnBefore) === JSON.stringify(newBtnAfter), `${JSON.stringify(newBtnBefore)} -> ${JSON.stringify(newBtnAfter)}`);

  // Filter by a word in the second note.
  await page.type("#cp-search-input", "mango");
  await sleep(400);
  check("search 'mango': only 'beta mango note' shows", JSON.stringify(await visibleTitles()) === JSON.stringify(["beta mango note"]), JSON.stringify(await visibleTitles()));
  check("search 'mango': count reads '1 of 2 items'", (await countText()) === "1 of 2 items", await countText());

  // Enter jumps to (selects + highlights) the first match.
  await page.keyboard.press("Enter");
  await sleep(400);
  check("Enter: the match is selected and highlighted", await ev(() => { const c = document.querySelector(".cp-item.cp-selected"); return !!c && c.classList.contains("ad4-search-hit") && (c.dataset.cpTitle || "").includes("mango"); }));

  // No match, then Esc restores everything and closes the row.
  await page.evaluate(() => {
    const i = document.getElementById("cp-search-input");
    i.value = "zzz-no-such-note";
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await sleep(400);
  check("search no-match: 0 items, count names it", (await visibleTitles()).length === 0 && (await countText()).includes("No items match"), await countText());
  // Focus is on the selected card after Enter — click back into
  // the search input first, so Esc lands in its handler.
  await page.click("#cp-search-input");
  await page.keyboard.press("Escape");
  await sleep(400);
  check("Esc: row closes and both notes are back", await ev(() => document.getElementById("cp-search-wrap")?.hidden === true) && (await visibleTitles()).length === 2, JSON.stringify(await visibleTitles()));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




