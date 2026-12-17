

// Real-browser test for the Kanban search filter (v0.0.34 §3a).
//
// DESIGN (kanban.ts): a filter box above the board (a sibling of
// #kanban-board, so board swaps never wipe it). Typing filters
// cards in place by title + contents + tags — every word must
// match, substring, case-insensitive; a column with no visible
// card hides too, and the count reads "N of M cards". Enter
// scrolls to the first match, highlights it, and opens its edit
// modal (the card equivalent of clicking it); Esc clears and
// restores. No `/` shortcut: `/` is the global search (#q exists
// on every page) — the box is click- / Tab-reachable instead.
// The filter survives board swaps (applyBoardHtml re-applies it).
//
// Seed cards used: "Welcome to the Kanban board" [kanban,
// example], "Read the dashboard notes" [docs, example],
// "Try a theme" [themes, example], "Message board redesign"
// [board, example] — 4 cards in 3 columns.
//
// Run: node frontend/tests/kanban-search.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-kb-search-"));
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
  const visibleCards = () => ev(() => Array.from(document.querySelectorAll(".kanban-card"))
    .filter((c) => c.style.display !== "none").map((c) => c.querySelector(".kanban-card-title")?.textContent?.trim() || ""));
  const visibleColumns = () => ev(() => Array.from(document.querySelectorAll(".kanban-column"))
    .filter((c) => c.style.display !== "none").length);
  const countText = () => ev(() => document.getElementById("kb-search-count")?.textContent || "");
  const setQuery = async (q) => {
    await page.evaluate((query) => {
      const i = document.getElementById("kb-search");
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

  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".kanban-card", { timeout: 10000 });
  await sleep(800);
  check("setup: search box exists above the board", await ev(() => !!document.getElementById("kb-search")));
  check("setup: 4 seed cards, count reads '4 cards'", (await visibleCards()).length === 4 && (await countText()) === "4 cards", `${JSON.stringify(await visibleCards())} / ${await countText()}`);

  // Title match. ("theme" alone also matches "Read the dashboard
  // notes" — its contents say "themes" — so the discriminating
  // query is the full phrase.)
  await setQuery("try a theme");
  check("search 'try a theme': only 'Try a theme' shows", JSON.stringify(await visibleCards()) === JSON.stringify(["Try a theme"]), JSON.stringify(await visibleCards()));
  check("search 'try a theme': count reads '1 of 4 cards'", (await countText()) === "1 of 4 cards", await countText());
  check("search 'try a theme': columns without a match hide", (await visibleColumns()) === 1, String(await visibleColumns()));

  // Tag match (every card carries the `example` tag).
  await setQuery("example");
  check("search 'example' (tag): all 4 cards show", (await visibleCards()).length === 4, JSON.stringify(await visibleCards()));

  // Contents match: "REHAUL-NOTES" is in the second card's body.
  await setQuery("rehAul-notes");
  check("search contents 'rehAul-notes': only 'Read the dashboard notes' shows", JSON.stringify(await visibleCards()) === JSON.stringify(["Read the dashboard notes"]), JSON.stringify(await visibleCards()));

  // No match.
  await setQuery("zzz-no-such-card");
  check("search no-match: 0 cards, count names it", (await visibleCards()).length === 0 && (await countText()).includes("No cards match"), await countText());

  // Clearing restores the full board.
  await setQuery("");
  check("clear: all 4 cards and all 3 columns back", (await visibleCards()).length === 4 && (await visibleColumns()) === 3, `${JSON.stringify(await visibleCards())} cols=${await visibleColumns()}`);

  // Enter navigates to the first match and opens it.
  await page.click("#kb-search");
  await page.type("#kb-search", "board redesign");
  await sleep(300);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 10000 });
  await sleep(500);
  check("Enter: first match is highlighted", await ev(() => !!document.querySelector(".kanban-card.ad4-search-hit")));
  check("Enter: the edit modal opens for 'Message board redesign'", await ev(() => document.querySelector('#modal-body input[name="title"]')?.value === "Message board redesign"), await ev(() => document.querySelector('#modal-body input[name="title"]')?.value || ""));
  await page.keyboard.press("Escape");
  await sleep(500);

  // Layout: the box sits below the h1 and above the board, and
  // does not cover the board's first column. (Clear the query
  // first — with "board redesign" still typed, the first column
  // in the DOM is display:none and measures at top 0.)
  await setQuery("");
  const layout = await ev(() => {
    const h1 = document.querySelector(".panel-head h1")?.getBoundingClientRect();
    const box = document.getElementById("kb-search")?.getBoundingClientRect();
    const col = document.querySelector(".kanban-column")?.getBoundingClientRect();
    return { h1Bottom: h1?.bottom ?? -1, boxTop: box?.top ?? -1, boxBottom: box?.bottom ?? -1, colTop: col?.top ?? -1, boxVisible: !!box && box.width > 100 };
  });
  check("layout: search box below the h1 and above the board", layout.boxTop >= layout.h1Bottom && layout.colTop >= layout.boxBottom && layout.boxVisible, JSON.stringify(layout));

  // The filter does not disturb `n`: with a query active, `n`
  // still opens a new card (the search input is a field, so the
  // shortcut is guarded while typing in it — blur first).
  await page.evaluate(() => document.getElementById("kb-search")?.blur());
  await page.keyboard.press("n");
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 10000 });
  await sleep(400);
  check("`n` still opens a new card with a search box on the page", await ev(() => !!document.querySelector("#modal-body form[data-kanban-modal-form]")));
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




