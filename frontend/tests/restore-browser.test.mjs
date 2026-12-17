
// admindash4 v0.0.41 — RESTORE through the REAL UI (Request 1)
// + kanban last-board delete / rename select-all / subnav
// floater (Request 2).
//
// Part 1 is FIGA'S EXACT v0.0.40 REPRO, driven like a user:
// rename the kanban board in the rename modal → Manage >
// History → click the rename row's "Restore folder" →
// confirm → the board name must be back, on the page AND in
// the data file; the newest History entry must describe the
// RESTORE; restoring THAT entry must re-apply the rename
// (a restore is itself undoable).
//
// Part 2 (fresh server): the kanban subnav shows Delete
// board even for a single board; deleting the LAST board
// lands on the friendly empty state; a new board can be
// created from there; the rename modal focuses the name
// field with the text selected (typing replaces); the
// subnav is a sticky floater like CopyPasta's.
//
// Run: node frontend/tests/restore-browser.test.mjs
import { spawn } from "node:child_process";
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
let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : ` — ${extra}`}`); if (!cond) failures++; };

async function startServer() {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-restore-browser-"));
  const server = spawn(BINARY, [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, DATA_DIR: dataDir, STATIC_DIR: path.join(ROOT, "frontend/dist"), PORT: String(port), DEV: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 50; i++) { try { const r = await fetch(`${base}/login`); if (r.ok) break; } catch {} await sleep(200); }
  return { server, base, dataDir };
}
async function login(page, base) {
  await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);
}
const readData = (dataDir) => JSON.parse(fs.readFileSync(path.join(dataDir, "admindash4.json"), "utf8"));

let browser;
try {
  browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox"] });

  // ================= Part 1: Figa's repro =================
  {
    const { server, base, dataDir } = await startServer();
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1400, height: 900 });
      await login(page, base);

      // Rename the board through the real rename modal.
      await page.goto(`${base}/kanban`, { waitUntil: "networkidle0" });
      await page.waitForSelector("[data-kanban-subnav]");
      await page.evaluate(() => {
        [...document.querySelectorAll("[data-kanban-subnav] button")].find((b) => b.textContent.includes("Rename"))?.click();
      });
      await page.waitForSelector('#modal form[data-kanban-board-form] input[name="title"]', { visible: true });
      await page.evaluate(() => {
        const input = document.querySelector('#modal form[data-kanban-board-form] input[name="title"]');
        input.focus();
        input.select();
      });
      await page.type('#modal form[data-kanban-board-form] input[name="title"]', "main stuff duties01");
      await Promise.all([
        page.waitForNavigation({ waitUntil: "networkidle0" }).catch(() => {}),
        page.click('#modal form[data-kanban-board-form] button[type="submit"]'),
      ]);
      await page.waitForFunction(() => document.body.textContent.includes("main stuff duties01"), { timeout: 10000 });
      check("repro setup: board renamed via the UI", readData(dataDir).kanban.boards.some((b) => b.title === "main stuff duties01"));

      // History: click Restore folder on the RENAME row.
      await page.goto(`${base}/admin/history`, { waitUntil: "networkidle0" });
      await page.waitForSelector("#history-tables table.history");
      const clicked = await page.evaluate(() => {
        const rows = [...document.querySelectorAll("#history-tables table.history tbody tr")];
        const row = rows.find((r) => r.textContent.includes("main stuff duties01"));
        // data-ask-system-restore lives on the FORM; its
        // submit button is the "Restore folder" control.
        const btn = row?.querySelector("form[data-ask-system-restore] button[type='submit']");
        if (!btn) return false;
        btn.click();
        return true;
      });
      check("history: the rename row has a Restore folder button", clicked);
      await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 });
      await page.click("#confirm-ok");
      await page.waitForFunction(() => document.body.textContent.includes("Restored the state saved in"), { timeout: 10000 }).catch(() => {});
      await sleep(500);

      // The board name is back — in the file and on /kanban.
      check("restore: data file has the original board name", readData(dataDir).kanban.boards.some((b) => b.title === "Main Board") && !readData(dataDir).kanban.boards.some((b) => b.title === "main stuff duties01"));
      await page.goto(`${base}/kanban`, { waitUntil: "networkidle0" });
      // NB: assert on the board TABS, not the whole body — the
      // rename's Undo toast (kept in sessionStorage across the
      // navigation) legitimately still mentions the old name.
      check("restore: /kanban shows Main Board again", await page.evaluate(() => {
        const tabs = [...document.querySelectorAll("[data-kanban-board-tab]")].map((t) => t.textContent.trim());
        return tabs.includes("Main Board") && !tabs.some((t) => t.includes("main stuff duties01"));
      }));

      // The newest History entry describes the RESTORE, and
      // restoring it re-applies the rename.
      await page.goto(`${base}/admin/history`, { waitUntil: "networkidle0" });
      await page.waitForSelector("#history-tables table.history");
      const firstDesc = await page.evaluate(() => document.querySelector("#history-tables table.history tbody tr .history-desc")?.textContent ?? "");
      check("history: newest entry describes the restore itself", firstDesc.startsWith("Restored the state saved in"), firstDesc.slice(0, 90));
      const clicked2 = await page.evaluate(() => {
        // The first DATA row of the system-backups table (the
        // header row sits in tbody too and has no form).
        const form = document.querySelector("#history-tables table.history form[data-ask-system-restore]");
        const btn = form?.querySelector("button[type='submit']");
        if (!btn) return false;
        btn.click();
        return true;
      });
      check("history: the restore entry has its own Restore folder button", clicked2);
      await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 });
      await page.click("#confirm-ok");
      await sleep(700);
      check("restore-of-restore: the rename is re-applied", readData(dataDir).kanban.boards.some((b) => b.title === "main stuff duties01"));
      await page.close();
    } finally {
      server.kill();
    }
  }

  // ================= Part 2: kanban boards =================
  {
    const { server, base, dataDir } = await startServer();
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1400, height: 900 });
      await login(page, base);
      await page.goto(`${base}/kanban`, { waitUntil: "networkidle0" });
      await page.waitForSelector("[data-kanban-subnav]");

      // Floater: the subnav is sticky, like CopyPasta's.
      const floater = await page.evaluate(() => {
        const el = document.querySelector(".kanban-subnav");
        const cs = getComputedStyle(el);
        return { position: cs.position, top: cs.top, shadow: cs.boxShadow, radius: cs.borderRadius };
      });
      check("floater: subnav is sticky", floater.position === "sticky", JSON.stringify(floater));
      check("floater: subnav has the floater shadow", floater.shadow !== "none" && floater.shadow !== "", floater.shadow);
      check("floater: subnav has rounded corners", floater.radius !== "0px", floater.radius);

      // Rename modal: autofocus + select-all (typing replaces).
      await page.evaluate(() => {
        [...document.querySelectorAll("[data-kanban-subnav] button")].find((b) => b.textContent.includes("Rename"))?.click();
      });
      await page.waitForSelector('#modal form[data-kanban-board-form] input[name="title"]', { visible: true });
      await sleep(400);
      const sel = await page.evaluate(() => {
        const input = document.querySelector('#modal form[data-kanban-board-form] input[name="title"]');
        return { focused: document.activeElement === input, start: input.selectionStart, end: input.selectionEnd, len: input.value.length, value: input.value };
      });
      check("rename modal: name field is focused", sel.focused, JSON.stringify(sel));
      check("rename modal: current name is fully selected", sel.start === 0 && sel.end === sel.len && sel.len > 0, JSON.stringify(sel));
      await page.keyboard.type("X");
      const afterType = await page.evaluate(() => document.querySelector('#modal form[data-kanban-board-form] input[name="title"]').value);
      check("rename modal: typing replaces the selected name", afterType === "X", afterType);
      await page.keyboard.press("Escape");
      await sleep(300);

      // Delete board exists for a SINGLE board, and deleting
      // the last board lands on the empty state.
      const hasDelete = await page.evaluate(() =>
        [...document.querySelectorAll("[data-kanban-subnav] button")].some((b) => b.dataset.kanbanDeleteBoard !== undefined));
      check("subnav: Delete board button present with one board", hasDelete);
      await page.evaluate(() => document.querySelector("[data-kanban-delete-board]")?.click());
      await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 });
      await page.click("#confirm-ok");
      await page.waitForFunction(() => document.body.textContent.includes("No boards yet"), { timeout: 10000 });
      check("delete last board: empty state shown", true);
      check("delete last board: data file has zero boards", readData(dataDir).kanban.boards.length === 0);
      check("delete last board: New board form still offered", await page.evaluate(() => !!document.querySelector("form[data-kanban-new-board] input[name='title']")));

      // Create a board from the empty state.
      await page.type("form[data-kanban-new-board] input[name='title']", "Fresh Start Board");
      await Promise.all([
        page.waitForNavigation({ waitUntil: "networkidle0" }).catch(() => {}),
        page.click("form[data-kanban-new-board] button[type='submit']"),
      ]);
      await page.waitForFunction(() => document.body.textContent.includes("Fresh Start Board"), { timeout: 10000 });
      check("empty state: new board created from scratch", readData(dataDir).kanban.boards.some((b) => b.title === "Fresh Start Board"));
      check("empty state: new board has its starter column", readData(dataDir).kanban.boards.find((b) => b.title === "Fresh Start Board")?.columns.length >= 1);
      await page.close();
    } finally {
      server.kill();
    }
  }

  console.log(failures === 0 ? "\nALL RESTORE-BROWSER CHECKS PASSED" : `\n${failures} FAILURE(S)`);
} finally {
  if (browser) await browser.close();
}
process.exit(failures === 0 ? 0 : 1);


