

// Real-browser test for CopyPasta New-note autofocus (v0.0.34 §1).
//
// THE ASK: the "New note" modal must autofocus #cp-new-content so
// the user types the note immediately and Ctrl+Enter saves. This
// DELIBERATELY overrides the v0.0.33 autofocus sweep for this ONE
// modal (which set CopyPasta New Item -> Title, fixing the `??`
// bug in openNew — that bug stays fixed, only the target changed).
// The distinction matters: a new NOTE starts in Contents, a file
// RENAME still starts in Title, a note EDIT still starts in
// Contents.
//
// Run: node frontend/tests/copypasta-new-note-focus.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cp-focus-"));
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
  const activeId = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  const cardTitles = () => page.evaluate(() => Array.from(document.querySelectorAll(".cp-item")).map((c) => c.dataset.cpTitle || ""));

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // ---- New note focuses Contents, typing + Ctrl+Enter saves ----
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-new-btn", { timeout: 10000 });
  await sleep(800);
  await page.click("#cp-new-btn");
  await page.waitForSelector("#cp-new-modal:not([hidden])", { timeout: 5000 });
  await sleep(600);
  check("new note: focus is #cp-new-content (not Title)", (await activeId()) === "cp-new-content", await activeId());
  await page.type("#cp-new-content", "hello focus note");
  await page.keyboard.down("Control");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Control");
  await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
  await sleep(1000);
  check("new note: typing + Ctrl+Enter saved the note", (await cardTitles()).some((t) => t.includes("hello focus note")), JSON.stringify(await cardTitles()));

  // ---- Note EDIT still focuses Contents ----
  await page.evaluate(() => document.querySelector(".cp-item [data-cp-edit]")?.click());
  await page.waitForSelector("#cp-edit-modal:not([hidden])", { timeout: 5000 });
  await sleep(600);
  check("edit note: focus is #cp-edit-content", (await activeId()) === "cp-edit-content", await activeId());
  await page.keyboard.press("Escape");
  await sleep(500);

  // ---- File RENAME still focuses Title ----
  // Upload a small file through the New modal's Upload tab, then
  // open its rename (Edit) modal.
  const tmpFile = join(DATA, "rename-me.txt");
  writeFileSync(tmpFile, "rename target file");
  await page.click("#cp-new-btn");
  await page.waitForSelector("#cp-new-modal:not([hidden])", { timeout: 5000 });
  await sleep(500);
  await page.click("#cp-tab-upload");
  await sleep(400);
  const fileInput = await page.$("#cp-new-file");
  await fileInput.uploadFile(tmpFile);
  await sleep(600);
  // Ctrl+Enter uploads AND closes (queued save on Ready).
  await page.keyboard.down("Control");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Control");
  await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
  await sleep(1000);
  const fileCard = await page.evaluate(() => {
    const c = document.querySelector('.cp-item[data-cp-kind="file"]');
    return c ? c.dataset.cpTitle || "" : null;
  });
  check("setup: uploaded file card exists", !!fileCard, String(fileCard));
  await page.evaluate(() => document.querySelector('.cp-item[data-cp-kind="file"] [data-cp-edit]')?.click());
  await page.waitForSelector("#cp-edit-modal:not([hidden])", { timeout: 5000 });
  await sleep(600);
  check("rename file: focus is #cp-edit-title", (await activeId()) === "cp-edit-title", await activeId());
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




