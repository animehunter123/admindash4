

// localStorage persistence for every webapp-page toggle (v0.0.36
// §9) — in real headless Chromium against a fresh seed:
//   Board (anonymous): single-line OFF + per-page 50 + sort
//     oldest, reload → all three still applied (the v0.0.36 fix:
//     eu_board_* was written on change but never read back).
//   Board (logged in as admin): single-line OFF + per-page 10,
//     reload → still applied via the SERVER prefs (the localStorage
//     restore must not fight the server value — it skips logged-in
//     users entirely).
//   Widgets search: type a query, reload → the query is still in
//     the box and the list is still filtered.
//   Kanban search: same, on /kanban.
//   RemoteShell #tag filter (logged in): type a tag, reload → the
//     filter text is still there and the list is still filtered.
//   CopyPasta All/Files/Notes filter: set Files, reload → the
//     filter button still reads Files and only files show.
//   (Already-persisting controls are regression-checked by their
//   own harnesses: CopyPasta view cp_view + preview cp_preview,
//   RemoteShell mode MODE_KEY, nav position / sidebar / theme.)
//
// Run: node frontend/tests/localstorage-toggles.test.mjs
//   (starts its own server on a random port and kills it after)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-ls-toggles-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// The seed ships zero CopyPasta items, so the Files-filter check
// would be vacuous — pre-seed one file + one note before boot
// (the server migrates this file on boot like any data file).
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  seed.copypasta.items = [
    { id: "ls-file-1", kind: "file", title: "Seed file", content: "", language: "", favorite: false, protected: false, created_at: "2026-12-01T00:00:00Z", filename: "seed.txt", size: 5 },
    { id: "ls-note-1", kind: "note", title: "Seed note", content: "hello", language: "", favorite: false, protected: false, created_at: "2026-12-01T00:00:00Z" },
  ];
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed, null, 2));
}

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// Real Chrome from the puppeteer cache — see search-backnav.test.mjs.
const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

async function loginAs(page, username, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', username);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
}

// The board view as the page shows it right now.
async function boardView(page) {
  return page.evaluate(() => {
    const btn = document.querySelector("[data-board-single]");
    const size = document.querySelector("[data-board-size]");
    const sort = document.querySelector("[data-board-sort]");
    return {
      single: btn ? btn.getAttribute("aria-pressed") === "true" : null,
      size: size ? size.value : null,
      sort: sort ? sort.value : null,
    };
  });
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // ---- Board, anonymous: set, reload, still applied --------------
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-board-single]");
  const before = await boardView(page);
  check("anon board starts single-line on, 20 per page, newest",
    before.single === true && before.size === "20" && before.sort === "newest", JSON.stringify(before));
  await page.click("[data-board-single]");
  await sleep(600);
  await page.select("[data-board-size]", "50");
  await sleep(600);
  await page.select("[data-board-sort]", "oldest");
  await sleep(600);
  const set = await boardView(page);
  check("anon board set to single off, 50 per page, oldest",
    set.single === false && set.size === "50" && set.sort === "oldest", JSON.stringify(set));
  check("anon board view saved to localStorage",
    await page.evaluate(() => localStorage.getItem("eu_board_single") === "0"
      && localStorage.getItem("eu_board_size") === "50"
      && localStorage.getItem("eu_board_sort") === "oldest"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-board-single]");
  await sleep(800); // the restore re-fetches the list
  const after = await boardView(page);
  check("anon board single-line still OFF after reload", after.single === false, JSON.stringify(after));
  check("anon board per-page still 50 after reload", after.size === "50", JSON.stringify(after));
  check("anon board sort still oldest after reload", after.sort === "oldest", JSON.stringify(after));

  // ---- Board, logged in: server prefs, restore must not fight ----
  await loginAs(page, "admin", "admin");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-board-single]");
  await page.click("[data-board-single]");
  await sleep(600);
  await page.select("[data-board-size]", "10");
  await sleep(600);
  const adminSet = await boardView(page);
  check("admin board set to single off, 10 per page",
    adminSet.single === false && adminSet.size === "10", JSON.stringify(adminSet));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-board-single]");
  await sleep(500);
  const adminAfter = await boardView(page);
  check("admin board single-line still OFF after reload (server prefs)", adminAfter.single === false, JSON.stringify(adminAfter));
  check("admin board per-page still 10 after reload (server prefs)", adminAfter.size === "10", JSON.stringify(adminAfter));

  // ---- Widgets search --------------------------------------------
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ad4-widget-search");
  await page.type("#ad4-widget-search", "zzz-nomatch");
  await sleep(300);
  const wCount = await page.evaluate(() => document.getElementById("ad4-widget-search-count")?.textContent || "");
  check("widgets search filters to no match", wCount.includes("No widgets match"), wCount);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ad4-widget-search");
  await sleep(300);
  check("widgets search text still there after reload",
    await page.evaluate(() => (document.getElementById("ad4-widget-search")).value === "zzz-nomatch"));
  check("widgets list still filtered after reload",
    (await page.evaluate(() => document.getElementById("ad4-widget-search-count")?.textContent || "")).includes("No widgets match"));

  // ---- Kanban search ----------------------------------------------
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#kb-search");
  await page.type("#kb-search", "zzz-nomatch");
  await sleep(300);
  const kCount = await page.evaluate(() => document.getElementById("kb-search-count")?.textContent || "");
  check("kanban search filters to no match", kCount.includes("No cards match"), kCount);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#kb-search");
  await sleep(300);
  check("kanban search text still there after reload",
    await page.evaluate(() => (document.getElementById("kb-search")).value === "zzz-nomatch"));
  check("kanban list still filtered after reload",
    (await page.evaluate(() => document.getElementById("kb-search-count")?.textContent || "")).includes("No cards match"));

  // ---- RemoteShell #tag filter -------------------------------------
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#rs-tag-filter");
  await page.type("#rs-tag-filter", "#zzz-nomatch");
  await sleep(300);
  const rsHidden = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".rs-item")).filter((el) => !(el).hidden).length);
  check("remoteshell tag filter hides every item for a nomatch tag", rsHidden === 0, `visible=${rsHidden}`);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#rs-tag-filter");
  await sleep(300);
  check("remoteshell tag filter text still there after reload",
    await page.evaluate(() => (document.getElementById("rs-tag-filter")).value === "#zzz-nomatch"));
  check("remoteshell list still filtered after reload",
    (await page.evaluate(() =>
      Array.from(document.querySelectorAll(".rs-item")).filter((el) => !(el).hidden).length)) === 0,
    "some items visible again");

  // ---- CopyPasta All/Files/Notes filter ----------------------------
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-filter-btn");
  await page.click("#cp-filter-btn");
  await sleep(300);
  await page.evaluate(() => {
    document.querySelector('[data-cp-filter="files"]')?.click();
  });
  await sleep(400);
  const cpLabel = await page.evaluate(() => document.getElementById("cp-filter-label")?.textContent || "");
  check("copypasta filter set to Files", cpLabel === "Files", cpLabel);
  check("copypasta filter saved to localStorage",
    await page.evaluate(() => localStorage.getItem("cp_filter") === "files"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-filter-btn");
  await sleep(400);
  check("copypasta filter still Files after reload",
    (await page.evaluate(() => document.getElementById("cp-filter-label")?.textContent || "")) === "Files");
  const cpVisible = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll(".cp-item")).filter((el) => (el).style.display !== "none");
    return { total: items.length, files: items.filter((el) => (el).dataset.cpKind === "file").length };
  });
  check("copypasta list still filtered to files after reload (1 file, 0 notes visible)",
    cpVisible.total === 1 && cpVisible.files === 1, JSON.stringify(cpVisible));

  console.log(failures === 0 ? "localstorage-toggles: all passed" : `localstorage-toggles: ${failures} FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




