

// Kanban Contents + colour + history (v0.0.30): the card
// "Description" is now "Contents" — rich text in the shared
// Tiptap editor (bold, text colour, lists, links, images), the
// formatted content renders on the card (sanitised server-side),
// every card has a colour (palette + native picker, shown as
// the card accent in both themes), Ctrl+Enter saves + closes,
// and every kanban change is in the app history: a deleted card
// restores from Manage history (system backup) with its
// contents + colour + column.
//
// Run: node frontend/tests/kanban-contents.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-kanban-contents-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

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

const TITLE = "Contents Probe Card";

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

  const cardEl = (title) =>
    page.evaluate((t) => {
      const card = [...document.querySelectorAll("#kanban-board .kanban-card")]
        .find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t);
      if (!card) return null;
      const cs = getComputedStyle(card);
      return {
        html: card.querySelector(".kanban-card-contents")?.innerHTML ?? null,
        borderLeft: cs.borderLeftColor,
        hasContents: !!card.querySelector(".kanban-card-contents"),
      };
    }, title);
  const cardColumn = (title) =>
    page.evaluate((t) => {
      const card = [...document.querySelectorAll("#kanban-board .kanban-card")]
        .find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t);
      return card?.closest(".kanban-column")?.querySelector(".kanban-column-head h2")?.textContent.trim().replace(/\s+/g, " ") ?? null;
    }, title);

  // New card, through the UI: "Add card" on To do.
  await page.evaluate(() => {
    const col = [...document.querySelectorAll("#kanban-board .kanban-column")]
      .find((c) => (c.querySelector(".kanban-column-head h2")?.textContent || "").includes("To do"));
    col.querySelector(".kanban-add").click();
  });
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 8000 });
  const formShape = await page.evaluate(() => {
    const f = document.querySelector("#modal-body form[data-kanban-modal-form]");
    return {
      labels: [...f.querySelectorAll("label")].map((l) => l.childNodes[0]?.textContent?.trim()).filter(Boolean),
      hasContentsLabel: [...f.querySelectorAll("label")].some((l) => l.textContent.includes("Contents")),
      hasDescription: [...f.querySelectorAll("label")].some((l) => l.textContent.includes("Description")),
      hasEditor: !!f.querySelector(".editor[data-editor]"),
      hasHiddenContents: !!f.querySelector('input[name="contents"]'),
      hasPalette: f.querySelectorAll("input[data-color-swatch]").length,
      hasPicker: !!f.querySelector("input[data-color-picker]"),
    };
  });
  console.log("new-card form:", JSON.stringify(formShape));
  check("form says Contents, not Description", formShape.hasContentsLabel && !formShape.hasDescription, JSON.stringify(formShape.labels));
  check("form has the Tiptap Contents editor", formShape.hasEditor && formShape.hasHiddenContents);
  check("form has the colour palette + picker", formShape.hasPalette === 8 && formShape.hasPicker,
    `swatches=${formShape.hasPalette}`);
  // The editor mounts (editor.js loads on demand).
  await page.waitForSelector("#modal-body .tt-content", { timeout: 10000 });
  check("Tiptap editor mounts in the card form", true);

  // Type, bold it, colour the text red — then Ctrl+Enter saves.
  await page.type('#modal-body form[data-kanban-modal-form] input[name="title"]', TITLE);
  await page.click("#modal-body .tt-content");
  await page.type("#modal-body .tt-content", "Bold red text");
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Control");
  await page.evaluate(() => {
    [...document.querySelectorAll("#modal-body .tt-bar button")]
      .find((b) => b.textContent.trim() === "B")?.click();
  });
  await page.evaluate(() => {
    const input = document.querySelector("#modal-body input[data-kanban-text-color]");
    input.value = "#e5484d";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await sleep(400);
  await page.keyboard.down("Control");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Control");
  await page.waitForFunction(
    (t) => [...document.querySelectorAll("#kanban-board .kanban-card-title")].some((e) => e.textContent.trim() === t),
    { timeout: 8000 }, TITLE,
  );
  check("Ctrl+Enter saves + closes (card appears)", true);
  const modalClosed = await page.evaluate(() => {
    const dlg = document.getElementById("modal");
    return !dlg || !dlg.open;
  });
  check("Ctrl+Enter closes the modal", modalClosed);
  const toast = await page.evaluate(() => document.getElementById("toasts")?.textContent || "");
  // v0.0.40: the save toast is the shared UNDO toast now
  // ("Added "…"") — kanban.ts used to show its own "Card saved"
  // and discard the undo headers (Figa's missing-Undo bug). The
  // guard now asserts the new contract, including the button.
  check("save toasts the undo toast (was: Card saved)", toast.includes("Added"), toast);
  check("save toast carries an Undo button", await page.evaluate(() => !!document.querySelector("#toasts .toast .undo-btn")));

  // Rich text renders on the card: bold + coloured span.
  let card = await cardEl(TITLE);
  console.log("card contents HTML:", JSON.stringify(card?.html));
  check("card renders bold Contents", (card?.html || "").includes("<strong>Bold red text</strong>"), card?.html);
  check("card renders coloured text", (card?.html || "").includes("color: rgb(229, 72, 77)"), card?.html);

  // History: creating the card snapshotted it (per-file history).
  const historyDir = join(DATA, "history", "admindash4");
  const snaps = existsSync(historyDir) ? readdirSync(historyDir) : [];
  console.log("history snapshots after create:", snaps.length);
  check("kanban create is in the app history (snapshot written)", snaps.length > 0, `snaps=${snaps.length}`);

  // Palette colour: reopen, pick Blue, save with the Save button.
  await page.evaluate((t) => {
    [...document.querySelectorAll("#kanban-board .kanban-card")]
      .find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t)
      .querySelector(".kanban-card-body").click();
  }, TITLE);
  // Wait for the modal to OPEN, not just for a form to exist:
  // the closed modal still holds the previous (stale) form until
  // the fresh swap lands and app.ts opens the dialog — touching
  // the form before that edits the stale one.
  await page.waitForFunction(() => document.getElementById("modal")?.open, { timeout: 8000 });
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 8000 });
  await page.waitForSelector("#modal-body .tt-content", { timeout: 10000 });
  await page.evaluate(() => {
    document.querySelector('#modal-body input[data-color-swatch][value="#3e63dd"]').click();
  });
  await page.click('#modal-body form[data-kanban-modal-form] button[type="submit"]');
  await sleep(1000);
  card = await cardEl(TITLE);
  console.log("card after palette Blue:", JSON.stringify(card));
  check("palette colour shows as the card accent", card?.borderLeft === "rgb(62, 99, 221)", `borderLeft=${card?.borderLeft}`);

  // Custom picker colour: reopen, set #123456, save.
  await page.evaluate((t) => {
    [...document.querySelectorAll("#kanban-board .kanban-card")]
      .find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t)
      .querySelector(".kanban-card-body").click();
  }, TITLE);
  await page.waitForFunction(() => document.getElementById("modal")?.open, { timeout: 8000 });
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 8000 });
  await page.evaluate(() => {
    const input = document.querySelector('#modal-body input[data-color-picker]');
    input.value = "#123456";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.click('#modal-body form[data-kanban-modal-form] button[type="submit"]');
  await sleep(1000);
  card = await cardEl(TITLE);
  console.log("card after picker #123456:", JSON.stringify(card));
  check("picker colour shows as the card accent", card?.borderLeft === "rgb(18, 52, 86)", `borderLeft=${card?.borderLeft}`);
  check("Contents survive the colour edits", (card?.html || "").includes("<strong>Bold red text</strong>"));

  // History restore: delete the card, then restore the
  // DELETE's own system backup — it holds the state from
  // BEFORE the delete, i.e. the card whole (contents +
  // colour) — and the card must come back whole.
  // v0.0.41 semantics change: the backup used to be captured
  // BEFORE the delete, when the newest backup was the
  // post-colour-edit snapshot holding the card. Backups are
  // PRE-change since v0.0.41 (that is the restore fix), so
  // the pre-delete capture now holds the state before the
  // colour edit (the card in palette Blue) — the backup that
  // undoes the DELETE is the delete's own, captured after
  // the delete below. Same assertion strength: the restored
  // card must be whole, with the picker colour.
  await page.evaluate((t) => {
    [...document.querySelectorAll("#kanban-board .kanban-card")]
      .find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t)
      .querySelector("[data-kanban-delete-card]").click();
  }, TITLE);
  await page.waitForSelector("#confirm-ok", { timeout: 8000 });
  await page.click("#confirm-ok");
  await sleep(1000);
  const gone = await cardEl(TITLE);
  check("card is deleted", gone === null);
  // The delete's own backup (newest on the History page)
  // holds the card whole — capture it now (see the v0.0.41
  // note above).
  const backupName = await page.evaluate(async () => {
    const r = await fetch("/admin/history");
    const doc = new DOMParser().parseFromString(await r.text(), "text/html");
    const forms = [...doc.querySelectorAll('form[action="/admin/history/restore-backup"]')];
    return forms[0]?.querySelector('input[name="name"]')?.value ?? null;
  });
  console.log("newest system backup (the delete's):", backupName);
  check("a system backup exists holding the card", !!backupName);
  const restored = await page.evaluate(async (name) => {
    const fd = new URLSearchParams();
    fd.set("name", name);
    const r = await fetch("/admin/history/restore-backup", { method: "POST", body: fd });
    return r.ok;
  }, backupName);
  check("system backup restore POST succeeds", restored);
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#kanban-board .kanban-card");
  await sleep(500);
  card = await cardEl(TITLE);
  console.log("card after restore:", JSON.stringify(card));
  const col = await cardColumn(TITLE);
  check("deleted card restores from Manage history", card !== null, JSON.stringify(card));
  check("restored card keeps its Contents", (card?.html || "").includes("<strong>Bold red text</strong>"), card?.html);
  check("restored card keeps its coloured text", (card?.html || "").includes("color: rgb(229, 72, 77)"), card?.html);
  check("restored card keeps its colour", card?.borderLeft === "rgb(18, 52, 86)", `borderLeft=${card?.borderLeft}`);
  check("restored card is back in its column (To do)", (col || "").startsWith("To do"), `column=${col}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "kanban-contents: all passed" : `kanban-contents: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




