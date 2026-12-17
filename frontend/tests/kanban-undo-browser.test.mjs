
// v0.0.40 — kanban undo, driven through the REAL UI.
//
// Figa's v0.0.39 repro: create board test01, add a card (saved),
// add ANOTHER card — only a plain "saved" toast, no Undo. Root
// cause found by the v0.0.40 repro suite: the backend sent the
// undo headers since v0.0.39, but kanban.ts's own fetch handlers
// never surfaced them (they showed their own toast and discarded
// the response headers). This suite is the permanent guard: it
// drives the actual kanban UI (real button clicks, real form
// submits, a real mouse drag) and asserts for each mutation:
//   (a) a toast WITH an Undo button appears,
//   (b) clicking Undo opens the confirm modal and confirming
//       actually reverts the change (DOM + admindash4.json),
//   (c) the change was persisted to admindash4.json.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BINARY = path.join(ROOT, "backend/target/debug/admindash4");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on("error", reject);
  });
}

execFileSync("bash", ["-c", 'export PATH="$HOME/.cargo/bin:$PATH"; cargo build --manifest-path backend/Cargo.toml'], { cwd: ROOT, stdio: "inherit" });
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-kbundo-"));
const server = spawn(BINARY, [], {
  cwd: path.join(ROOT, "backend"),
  env: { ...process.env, DATA_DIR: dataDir, STATIC_DIR: path.join(ROOT, "frontend/dist"), PORT: String(port), DEV: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));

const readData = () => JSON.parse(fs.readFileSync(path.join(dataDir, "admindash4.json"), "utf8"));
const boardOf = () => readData().kanban.boards.find((b) => b.title === "test01");
let failures = 0;
const check = (name, cond) => { console.log(`${cond ? "ok  " : "FAIL"} ${name}`); if (!cond) failures++; };

let browser;
try {
  for (let i = 0; i < 50; i++) { try { const r = await fetch(`${base}/login`); if (r.ok) break; } catch {} await sleep(200); }
  browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);

  // -- create the board through the real UI -------------------------
  await page.goto(`${base}/kanban`, { waitUntil: "networkidle0" });
  // The v0.0.39 toolbar's New-board control is an INLINE form.
  await page.type('[data-kanban-new-board] input[name="title"]', "test01");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.click('[data-kanban-new-board] button[type="submit"]'),
  ]);
  check("board test01 created via UI + persisted", !!boardOf());
  // A fresh board starts with ONE column; add the second through
  // the real inline form (also exercises the add-column toast).
  await page.type('[data-kanban-add-column] input[name="title"]', "Zqx Doing");
  await page.click('[data-kanban-add-column] button[type="submit"]');
  await page.waitForFunction(() => document.body.textContent.includes("Zqx Doing"), { timeout: 8000 });
  const board = boardOf();
  const colIds = board.columns.map((c) => c.id);
  check("second column added via UI + persisted", colIds.length === 2 && board.columns[1].title === "Zqx Doing");

  // Toasts live 20s, so several undo toasts stack up — matching
  // "the last toast" races (an earlier step's toast can satisfy
  // the wait before this step's save even returns). Track the
  // undo TOKENS instead: snapshot before the action, then wait
  // for a toast carrying a NEW token.
  let lastUndoToken = null;
  const toastTokens = () => page.evaluate(() =>
    [...document.querySelectorAll(".toast[data-undo-token]")].map((t) => t.dataset.undoToken));
  const waitToastUndo = async (before) => {
    await page.waitForFunction((prev) => {
      return [...document.querySelectorAll(".toast[data-undo-token]")]
        .some((t) => !prev.includes(t.dataset.undoToken) && t.querySelector(".undo-btn"));
    }, { timeout: 10000 }, before);
    return page.evaluate((prev) => {
      const t = [...document.querySelectorAll(".toast[data-undo-token]")]
        .filter((x) => !prev.includes(x.dataset.undoToken)).pop();
      return t ? { text: t.textContent.trim(), hasUndo: !!t.querySelector(".undo-btn"), token: t.dataset.undoToken } : null;
    }, before).then((t) => { lastUndoToken = t?.token ?? null; return t; });
  };
  // Click Undo in the toast waitToastUndo just found, confirm in
  // the modal, wait for the revert to land.
  const undoViaUi = async () => {
    const btn = await page.$(`.toast[data-undo-token="${lastUndoToken}"] .undo-btn`);
    await btn.click();
    // EUConfirm is the shared <dialog id="confirm-modal">.
    await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
    await page.click("#confirm-ok");
    await sleep(900);
  };

  const addCardViaUi = async (title) => {
    const before = await toastTokens();
    await page.click(".kanban-column .kanban-add");
    await page.waitForSelector('[data-kanban-modal-form] input[name="title"]', { visible: true });
    await page.type('[data-kanban-modal-form] input[name="title"]', title);
    await page.click('[data-kanban-modal-form] button[type="submit"]');
    await page.waitForFunction((t) => document.body.textContent.includes(t), { timeout: 8000 }, title);
    return waitToastUndo(before);
  };

  // -- Figa's repro: card #1 AND card #2 both get Undo --------------
  const t1 = await addCardViaUi("Zqx card one");
  check("card #1: toast HAS Undo", t1?.hasUndo === true);
  const t2 = await addCardViaUi("Zqx card two");
  check("card #2: toast HAS Undo (the v0.0.39 repro)", t2?.hasUndo === true);
  check("both cards persisted", boardOf().columns.flatMap((c) => c.cards).filter((c) => c.title.startsWith("Zqx card")).length === 2);

  // Undo card #2 through the toast + confirm modal.
  await undoViaUi();
  check("card #2 undo via UI reverted it (data)", !JSON.stringify(boardOf()).includes("Zqx card two"));
  check("card #1 still there", JSON.stringify(boardOf()).includes("Zqx card one"));

  // -- card edit via the real modal form ----------------------------
  const beforeEdit = await toastTokens();
  const cardElId = await page.evaluate(() => {
    const el = [...document.querySelectorAll(".kanban-card")].find((c) => c.textContent.includes("Zqx card one"));
    return el?.id;
  });
  await page.click(`#${cardElId}`);
  await page.waitForSelector('[data-kanban-modal-form] input[name="title"]', { visible: true });
  await page.evaluate(() => { document.querySelector('[data-kanban-modal-form] input[name="title"]').value = ""; });
  await page.type('[data-kanban-modal-form] input[name="title"]', "Zqx card one EDITED");
  await page.click('[data-kanban-modal-form] button[type="submit"]');
  const te = await waitToastUndo(beforeEdit);
  check("card edit: toast HAS Undo", te?.hasUndo === true);
  check("card edit persisted", JSON.stringify(boardOf()).includes("Zqx card one EDITED"));
  await undoViaUi();
  check("card edit undo reverted (data)", !JSON.stringify(boardOf()).includes("EDITED") && JSON.stringify(boardOf()).includes("Zqx card one"));

  // -- column colour edit via the real modal form -------------------
  const colId = colIds[0];
  const beforeCol = await toastTokens();
  await page.click(`[data-kanban-edit-column="${colId}"]`);
  await page.waitForSelector("[data-kanban-column-form]", { visible: true });
  // Real click on a colour swatch label (index 0 is "none";
  // index 2 is a real colour). A synthetic label.click() does
  // not reliably fire the radio's change event.
  const swatchLabels = await page.$$('[data-kanban-column-form] .kanban-swatch');
  await swatchLabels[2].click();
  const pickedColor = await page.evaluate(() =>
    document.querySelector('[data-kanban-column-form] input[type="hidden"][name="color"]')?.value);
  check("swatch click set the colour field", !!pickedColor);
  await page.click('[data-kanban-column-form] button[type="submit"]');
  const tc = await waitToastUndo(beforeCol);
  check("column colour edit: toast HAS Undo", tc?.hasUndo === true);
  const colNow = () => boardOf().columns.find((c) => c.id === colId);
  check("column colour persisted", colNow().color === pickedColor);
  const setColor = colNow().color;
  await undoViaUi();
  check("column colour undo reverted (data)", colNow().color !== setColor);

  // -- card move by a real mouse drag into the next column ----------
  const beforeMove = await toastTokens();
  const cardBox = await page.evaluate(() => {
    const el = [...document.querySelectorAll(".kanban-card")].find((c) => c.textContent.includes("Zqx card one"));
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + 10 };
  });
  const targetBox = await page.evaluate((id) => {
    const el = document.querySelector(`.kanban-cards[data-column-id="${id}"]`);
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + 40 };
  }, colIds[1]);
  await page.mouse.move(cardBox.x, cardBox.y);
  await page.mouse.down();
  await page.mouse.move(cardBox.x + 5, cardBox.y + 5, { steps: 3 });
  await page.mouse.move(targetBox.x, targetBox.y, { steps: 12 });
  await sleep(250);
  await page.mouse.up();
  const tm = await waitToastUndo(beforeMove);
  check("card drag-move: toast HAS Undo", tm?.hasUndo === true);
  check("card move persisted (now in column 2)",
    boardOf().columns.find((c) => c.id === colIds[1]).cards.some((c) => c.title === "Zqx card one"));
  await undoViaUi();
  check("card move undo reverted (back in column 1)",
    boardOf().columns.find((c) => c.id === colIds[0]).cards.some((c) => c.title === "Zqx card one"));

  // -- history shows the descriptions --------------------------------
  await page.goto(`${base}/admin/history`, { waitUntil: "networkidle0" });
  const histText = await page.evaluate(() => document.body.textContent);
  check("history mentions the kanban changes", /card/i.test(histText) && histText.includes("Zqx card one"));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures ? `kanban-undo-browser: ${failures} FAILURE(S)` : "kanban-undo-browser: all passed");
process.exit(failures ? 1 : 0);


