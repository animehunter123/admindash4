

// Kanban New-card modal: exactly ONE visible file affordance (v0.0.31 §3).
//
// The bug: the New-card modal showed TWO stacked "Choose File /
// No file chosen" rows above the Tiptap toolbar. The modal markup
// has exactly ONE file input of its own (the "Attachments" field,
// kanban/mod.rs) — the other two were the shared editor's hidden
// Img / Attach pickers (editor.ts creates both with `hidden =
// true`), rendered visible because kanban.css `.kanban-form label
// input { display: block; ... }` matched them through the Contents
// label and beat the UA stylesheet's `[hidden] { display: none }`.
// The fix narrows that rule to direct children and adds a
// `.tt-bar input[hidden]` reinforcement in panels.css (see the
// changelog fragment notes/CHANGELOG-v0.0.31-fragment-kanban-modal.md).
//
// This harness asserts, in real headless Chromium:
//   1. New-card modal: 3 file inputs total (2 editor pickers +
//      1 Attachments), exactly 1 VISIBLE — the Attachments one;
//      both pickers keep `hidden`, compute to `display: none`,
//      and have a 0x0 box; the editor mounts once.
//   2. Field order: Title, Contents/editor, Colour, Custom, Tags,
//      Due date (in that DOM order).
//   3. The Img button still opens its picker (the affordance
//      still works — it is hidden, not removed).
//   4. Edit-card modal: the same duplication check.
//   5. Board composer (home "New post"): the same disease never
//      lived there (its editor is not inside a kanban label), but
//      the reinforcement must hold there too — 2 pickers, both
//      invisible, 0 visible file inputs.
//
// Run: node frontend/tests/kanban-new-card-modal.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../..", import.meta.url).pathname;
const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const DATA = mkdtempSync(join(tmpdir(), "ad4-kanban-newcard-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const SCREENSHOT = join(TEST_DIR, "kanban-new-card-modal.png");

// Renamed server copy — see board-drag-multi.test.mjs.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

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

const TITLE = "New-Card Modal Probe";

/** File-input census inside `root` (a modal form or the composer):
 *  total count, which ones are visible, and per-input evidence. */
async function fileInputCensus(page, rootSelector) {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    const inputs = [...root.querySelectorAll("input[type=file]")];
    const bar = root.querySelector(".tt-bar");
    return {
      total: inputs.length,
      visible: inputs.filter((el) => {
        const r = el.getBoundingClientRect();
        return getComputedStyle(el).display !== "none" && r.width > 0 && r.height > 0;
      }).map((el) => el.getAttribute("name") || "(editor picker)"),
      pickers: [...(bar?.querySelectorAll("input[type=file]") || [])].map((el) => ({
        hiddenAttr: el.hasAttribute("hidden"),
        display: getComputedStyle(el).display,
        box: (() => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; })(),
      })),
      toolbarBars: root.querySelectorAll(".tt-bar").length,
      colorInputWidth: (() => {
        const c = bar?.querySelector('input[type="color"]');
        return c ? Math.round(c.getBoundingClientRect().width) : null;
      })(),
    };
  }, rootSelector);
}

function checkCensus(census, label, expectVisible) {
  check(`${label}: exactly 3 file inputs (2 editor pickers + 1 Attachments)`, census.total === 3, `total=${census.total}`);
  check(`${label}: exactly 1 visible file input — the Attachments one`, JSON.stringify(census.visible) === JSON.stringify(expectVisible), `visible=${JSON.stringify(census.visible)}`);
  check(`${label}: both editor pickers keep hidden + display:none + 0x0 box`,
    census.pickers.length === 2 &&
    census.pickers.every((p) => p.hiddenAttr && p.display === "none" && p.box === "0x0"),
    JSON.stringify(census.pickers));
  check(`${label}: editor mounts once (one toolbar)`, census.toolbarBars === 1, `bars=${census.toolbarBars}`);
  check(`${label}: text-colour swatch is swatch-sized, not full-width`,
    census.colorInputWidth !== null && census.colorInputWidth < 60, `width=${census.colorInputWidth}px`);
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#kanban-board .kanban-card");

  // -- 1. New-card modal -------------------------------------------
  await page.evaluate(() => {
    const col = [...document.querySelectorAll("#kanban-board .kanban-column")]
      .find((c) => (c.querySelector(".kanban-column-head h2")?.textContent || "").includes("To do"));
    col.querySelector(".kanban-add").click();
  });
  await page.waitForFunction(() => document.getElementById("modal")?.open, { timeout: 8000 });
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 8000 });
  await page.waitForSelector("#modal-body .tt-content", { timeout: 10000 });
  await sleep(500);

  const newCensus = await fileInputCensus(page, "#modal-body form[data-kanban-modal-form]");
  console.log("new-card modal census:", JSON.stringify(newCensus));
  checkCensus(newCensus, "new-card modal", ["files"]);

  // Field order: Title, Contents/editor, Colour, Custom, Tags, Due date.
  const order = await page.evaluate(() => {
    const f = document.querySelector("#modal-body form[data-kanban-modal-form]");
    const nodes = [
      ["Title", f.querySelector('input[name="title"]')],
      ["Contents", f.querySelector(".editor[data-editor]")],
      ["Colour", f.querySelector("[data-color-field]")],
      ["Custom", f.querySelector("input[data-color-picker]")],
      ["Tags", f.querySelector('input[name="tags"]')],
      ["Due date", f.querySelector('input[name="due"]')],
    ];
    const all = [...f.querySelectorAll("*")];
    const pos = (el) => all.indexOf(el);
    return { names: nodes.map(([n]) => n), positions: nodes.map(([, el]) => pos(el)), inOrder: nodes.every(([, el], i, arr) => i === 0 || pos(el) > pos(arr[i - 1][1])) };
  });
  console.log("new-card field order:", JSON.stringify(order));
  check("new-card field order is Title, Contents, Colour, Custom, Tags, Due date",
    order.inOrder && order.positions.every((p) => p >= 0), JSON.stringify(order.names));

  // The Img button still opens its (hidden) picker — the affordance
  // still works, it is hidden, not removed. Puppeteer observes the
  // native file chooser the click opens, then cancels it.
  let chooserSeen = "none";
  try {
    const chooserPromise = page.waitForFileChooser({ timeout: 5000 });
    await page.evaluate(() => {
      [...document.querySelectorAll("#modal-body .tt-bar button")]
        .find((b) => b.textContent.trim() === "Img")?.click();
    });
    const chooser = await chooserPromise;
    chooserSeen = "file-chooser-opened";
    await chooser.cancel();
  } catch {
    chooserSeen = "no-chooser";
  }
  console.log("Img button click:", chooserSeen);
  check("Img toolbar button still opens its hidden picker", chooserSeen === "file-chooser-opened", chooserSeen);

  await page.screenshot({ path: SCREENSHOT });
  console.log("modal screenshot:", SCREENSHOT);

  // Save the card (via the UI path) so the edit modal has a card.
  await page.type('#modal-body form[data-kanban-modal-form] input[name="title"]', TITLE);
  await page.click("#modal-body .tt-content");
  await page.type("#modal-body .tt-content", "Probe body");
  await page.keyboard.down("Control");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Control");
  await page.waitForFunction(
    (t) => [...document.querySelectorAll("#kanban-board .kanban-card-title")].some((e) => e.textContent.trim() === t),
    { timeout: 8000 }, TITLE,
  );
  check("probe card saves (Ctrl+Enter)", true);

  // -- 2. Edit-card modal: same duplication check ------------------
  await page.evaluate((t) => {
    [...document.querySelectorAll("#kanban-board .kanban-card")]
      .find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t)
      .querySelector(".kanban-card-body").click();
  }, TITLE);
  await page.waitForFunction(() => document.getElementById("modal")?.open, { timeout: 8000 });
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 8000 });
  await page.waitForSelector("#modal-body .tt-content", { timeout: 10000 });
  await sleep(500);
  const editCensus = await fileInputCensus(page, "#modal-body form[data-kanban-modal-form]");
  console.log("edit-card modal census:", JSON.stringify(editCensus));
  checkCensus(editCensus, "edit-card modal", ["files"]);
  await page.keyboard.press("Escape");
  await sleep(400);

  // -- 3. Board composer: same disease? ----------------------------
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await page.evaluate(() => {
    document.querySelector('button[hx-get="/panels/board/compose"]')?.click();
  });
  await page.waitForSelector("#composer .tt-content", { timeout: 10000 });
  await sleep(500);
  const composer = await page.evaluate(() => {
    const root = document.querySelector("#composer");
    const bar = root.querySelector(".tt-bar");
    const inputs = [...root.querySelectorAll("input[type=file]")];
    return {
      total: inputs.length,
      visible: inputs.filter((el) => {
        const r = el.getBoundingClientRect();
        return getComputedStyle(el).display !== "none" && r.width > 0 && r.height > 0;
      }).length,
      pickers: [...(bar?.querySelectorAll("input[type=file]") || [])].map((el) => ({
        hiddenAttr: el.hasAttribute("hidden"),
        display: getComputedStyle(el).display,
        box: (() => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; })(),
      })),
      toolbarBars: root.querySelectorAll(".tt-bar").length,
    };
  });
  console.log("board composer census:", JSON.stringify(composer));
  check("board composer: 2 file inputs (the editor pickers only)", composer.total === 2, `total=${composer.total}`);
  check("board composer: 0 visible file inputs", composer.visible === 0, `visible=${composer.visible}`);
  check("board composer: both pickers hidden + display:none + 0x0 box",
    composer.pickers.length === 2 &&
    composer.pickers.every((p) => p.hiddenAttr && p.display === "none" && p.box === "0x0"),
    JSON.stringify(composer.pickers));
  check("board composer: editor mounts once", composer.toolbarBars === 1, `bars=${composer.toolbarBars}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "kanban-new-card-modal: all passed" : `kanban-new-card-modal: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




