

// Real-browser test for the Kanban `n` shortcut (v0.0.33 §9).
//
// THE ASK: pressing `n` on the Kanban page creates a new card in
// the FIRST column; with no columns at all it creates the first
// column and then opens the card flow.
//
// DESIGN DECISION (documented in kanban.ts openNewCardViaN): with
// zero columns, `n` creates a first column titled "To do" (the
// seed's first column name), toasts that it did ("Created your
// first column “To do” — now add your first card."), and opens the
// new-card modal for it. The alternative — create the column and
// tell the user to press `n` again — wastes a keypress and leaves
// the user wondering why nothing opened. `n` means "new card", so
// the user gets a card modal.
//
// PRECEDENCE (v0.0.8): the shortcut is page-local to /kanban —
// kanban.ts listens in the capture phase and stops the event, so
// the board page's bare-`n` handler (new post, app.ts) never sees
// it here; on the board page `n` still opens a new post.
// GUARDS (same as the other shortcuts): never while typing in an
// input / textarea / select / editor (the Tiptap Contents editor
// is [contenteditable]), never while a modal is open, never with
// a modifier key, only the bare lowercase `n`.
//
// Run: node frontend/tests/kanban-n-shortcut.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-kanban-n-"));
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
  const REAL_CHROME = join(
    homedir(),
    ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
  );
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const activeName = () => page.evaluate(() => document.activeElement?.getAttribute("name") || document.activeElement?.tagName);
  const modalOpen = () => page.evaluate(() => {
    const d = document.getElementById("modal");
    return !!d?.open;
  });
  const modalHeading = () => page.evaluate(() => document.querySelector("#modal-body h2")?.textContent);
  const columnCount = () => page.evaluate(() => document.querySelectorAll(".kanban-column").length);
  const firstColumnId = () => page.evaluate(() => document.querySelector(".kanban-column")?.dataset.columnId);
  const modalColumnId = () => page.evaluate(() => document.querySelector('#modal-body input[name="column_id"]')?.value);
  const blur = () => page.evaluate(() => document.activeElement?.blur());

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // ---- With columns: `n` opens the new-card modal for the FIRST column ----
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".kanban-column", { timeout: 10000 });
  await sleep(800);
  const firstId = await firstColumnId();
  const firstTitle = await page.evaluate(() => document.querySelector(".kanban-column h2")?.textContent);
  check("setup: seed columns render, first is 'To do'", (await columnCount()) === 3 && firstTitle?.includes("To do"), `cols=${await columnCount()} first=${firstTitle}`);
  await blur();
  await page.keyboard.press("n");
  await page.waitForSelector('#modal-body form[data-kanban-modal-form]', { timeout: 10000 });
  await sleep(600);
  check("kanban `n`: the new-card modal opens", await modalOpen());
  check("kanban `n`: the modal is 'New card'", (await modalHeading()) === "New card", await modalHeading());
  check("kanban `n`: the card goes in the FIRST column", (await modalColumnId()) === firstId, `modal col=${await modalColumnId()} first=${firstId}`);
  check("kanban `n`: Title is focused in the modal (item 8)", (await activeName()) === "title", await activeName());
  await page.keyboard.press("Escape");
  await sleep(500);
  check("kanban `n`: Esc closes the modal again", (await modalOpen()) === false);

  // ---- Guard: typing `n` in the card editor does NOT trigger it ----
  await blur();
  await page.keyboard.press("n");
  await page.waitForSelector('#modal-body form[data-kanban-modal-form]', { timeout: 10000 });
  await sleep(1000); // let the Tiptap editor mount
  const editorReady = await page.evaluate(() => {
    const ed = document.querySelector("#modal-body .ProseMirror[contenteditable]");
    if (ed) { ed.focus(); return true; }
    return false;
  });
  check("setup: the card editor mounted and took focus", editorReady);
  const colsBefore = await columnCount();
  await page.keyboard.press("n");
  await sleep(600);
  check("guard: typing `n` in the editor types the letter, no second modal / column",
    (await modalOpen()) === true && (await columnCount()) === colsBefore,
    `modalOpen=${await modalOpen()} cols=${await columnCount()} (was ${colsBefore})`);
  const editorHasN = await page.evaluate(() => document.querySelector("#modal-body .ProseMirror")?.textContent?.includes("n"));
  check("guard: the `n` landed in the editor text", editorHasN === true);
  await page.keyboard.press("Escape");
  await sleep(500);

  // ---- Guard: `n` while a modal is open does nothing ----
  await blur();
  await page.keyboard.press("n");
  await page.waitForSelector('#modal-body form[data-kanban-modal-form]', { timeout: 10000 });
  await sleep(500);
  const colsBefore2 = await columnCount();
  await page.keyboard.press("n"); // focus is in the modal's Title input — typing guard
  await sleep(500);
  check("guard: `n` with the modal open adds no column", (await columnCount()) === colsBefore2);
  check("guard: `n` with the modal open keeps the modal open", await modalOpen());
  await page.keyboard.press("Escape");
  await sleep(500);

  // ---- Zero columns: `n` creates the first column, then the card modal ----
  const colIds = await page.evaluate(() => Array.from(document.querySelectorAll(".kanban-column")).map((c) => c.dataset.columnId));
  await page.evaluate(async (ids) => {
    for (const id of ids) await fetch(`/kanban/columns/${id}`, { method: "DELETE" });
  }, colIds);
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  check("setup: all columns deleted", (await columnCount()) === 0, `cols=${await columnCount()}`);
  await blur();
  await page.keyboard.press("n");
  await page.waitForSelector('#modal-body form[data-kanban-modal-form]', { timeout: 10000 });
  await sleep(600);
  check("zero columns: `n` creates exactly one column", (await columnCount()) === 1, `cols=${await columnCount()}`);
  const newColTitle = await page.evaluate(() => document.querySelector(".kanban-column h2")?.textContent);
  check("zero columns: the created column is titled 'To do'", newColTitle?.includes("To do") === true, newColTitle);
  check("zero columns: the new-card modal opens for it", await modalOpen() && (await modalHeading()) === "New card");
  check("zero columns: the card goes in the created column",
    (await modalColumnId()) === (await firstColumnId()), `modal col=${await modalColumnId()} first=${await firstColumnId()}`);
  const toastNamesColumn = await page.evaluate(() => document.body.innerText.includes("Created your first column"));
  check("zero columns: a toast names the column that was created", toastNamesColumn);
  await page.keyboard.press("Escape");
  await sleep(500);

  // ---- Board `n` is unaffected: on home, `n` still opens a new post ----
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await blur(); // home search autofocuses on load — blur it, or `n` types into search
  await page.keyboard.press("n");
  await page.waitForSelector("#composer form", { timeout: 10000 });
  await sleep(600);
  check("board `n`: still opens the new-post composer",
    (await page.evaluate(() => !!document.querySelector("#composer form"))) === true);
  check("board `n`: composer focuses Title (Author prefilled, item 7)", (await activeName()) === "title", await activeName());

  // ---- Anonymous on kanban: `n` opens nothing, creates nothing ----
  await page.evaluate(async () => { await fetch("/logout", { method: "POST" }); });
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  const anonCols = await columnCount();
  await blur();
  await page.keyboard.press("n");
  await sleep(800);
  check("anon: `n` on kanban opens no modal", (await modalOpen()) === false);
  check("anon: `n` on kanban creates no column", (await columnCount()) === anonCols, `cols=${await columnCount()} (was ${anonCols})`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




