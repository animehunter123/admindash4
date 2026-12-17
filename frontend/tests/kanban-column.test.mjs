

// Kanban column edit / clone / colour (v0.0.30): every column
// has an edit pencil (rename + colour: palette + picker, shown
// as the column header accent in both themes) and a Clone
// button. DECISION: cloning a column clones the column
// definition ONLY (name + colour, TRUE-CLONE RULE: fresh id +
// timestamp, " (copy)" on a colliding name) — its cards are NOT
// cloned, so cloning never duplicates every card.
//
// Run: node frontend/tests/kanban-column.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-kanban-column-"));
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

  const columns = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("#kanban-board .kanban-column")].map((c) => {
        const cs = getComputedStyle(c);
        return {
          title: c.querySelector(".kanban-column-head h2")?.textContent.trim().replace(/\s+/g, " "),
          cards: [...c.querySelectorAll(".kanban-card .kanban-card-title")].map((e) => e.textContent.trim()),
          borderTop: cs.borderTopColor,
          hasEdit: !!c.querySelector("[data-kanban-edit-column]"),
        };
      }),
    );
  const openColumnEdit = async (match) => {
    await page.evaluate((m) => {
      const col = [...document.querySelectorAll("#kanban-board .kanban-column")]
        .find((c) => (c.querySelector(".kanban-column-head h2")?.textContent || "").includes(m));
      col.querySelector("[data-kanban-edit-column]").click();
    }, match);
    // Wait for the modal to OPEN (post-swap): the closed modal
    // still holds the previous form until the fresh one lands.
    await page.waitForFunction(() => document.getElementById("modal")?.open, { timeout: 8000 });
    await page.waitForSelector("#modal-body form[data-kanban-column-form]", { timeout: 8000 });
  };

  const before = await columns();
  console.log("columns initial:", JSON.stringify(before));
  check("every column has an edit pencil", before.every((c) => c.hasEdit), JSON.stringify(before.map((c) => c.hasEdit)));
  const todoBefore = before.find((c) => (c.title || "").startsWith("To do"));
  const todoCardCount = todoBefore.cards.length;

  // Edit "To do": rename + Green palette colour, save.
  await openColumnEdit("To do");
  const editForm = await page.evaluate(() => {
    const f = document.querySelector("#modal-body form[data-kanban-column-form]");
    return {
      heading: f.querySelector(".modal-title")?.textContent?.trim(),
      title: f.querySelector('input[name="title"]')?.value,
      hasPalette: f.querySelectorAll("input[data-color-swatch]").length,
      hasPicker: !!f.querySelector("input[data-color-picker]"),
      hasClone: !!f.querySelector("[data-kanban-clone-column]"),
    };
  });
  console.log("column edit form:", JSON.stringify(editForm));
  check("column edit form opens (rename + colour + clone)", editForm.heading === "Edit column" && editForm.title === "To do" && editForm.hasClone,
    JSON.stringify(editForm));
  check("column edit form has palette + picker", editForm.hasPalette === 8 && editForm.hasPicker);
  await page.evaluate(() => {
    const f = document.querySelector("#modal-body form[data-kanban-column-form]");
    const title = f.querySelector('input[name="title"]');
    title.value = "Probe Column";
    f.querySelector('input[data-color-swatch][value="#46a758"]').click();
  });
  await page.click('#modal-body form[data-kanban-column-form] button[type="submit"]');
  await sleep(1000);
  let after = await columns();
  console.log("columns after rename+colour:", JSON.stringify(after));
  const probe = after.find((c) => (c.title || "").startsWith("Probe Column"));
  check("column renames", !!probe && probe.title.startsWith("Probe Column ("),
    JSON.stringify(after.map((c) => c.title)));
  check("column colour shows as the header accent", probe?.borderTop === "rgb(70, 167, 88)", `borderTop=${probe?.borderTop}`);
  check("rename keeps the column's cards", probe && probe.cards.length === todoCardCount,
    `cards=${probe?.cards.length} expected=${todoCardCount}`);

  // Clone it: name + colour copy, NO cards.
  await openColumnEdit("Probe Column");
  await page.evaluate(() => {
    document.querySelector("#modal-body [data-kanban-clone-column]").click();
  });
  await sleep(1000);
  after = await columns();
  console.log("columns after clone:", JSON.stringify(after));
  const copy = after.find((c) => (c.title || "").startsWith("Probe Column (copy)"));
  const probeIdx = after.findIndex((c) => (c.title || "").startsWith("Probe Column (") && !(c.title || "").includes("(copy)"));
  check("clone appears right after the original with (copy)",
    !!copy && after.indexOf(copy) === probeIdx + 1, JSON.stringify(after.map((c) => c.title)));
  check("clone copies the colour", copy?.borderTop === "rgb(70, 167, 88)", `borderTop=${copy?.borderTop}`);
  check("clone is column-only: no cards cloned", copy?.cards.length === 0, `cards=${JSON.stringify(copy?.cards)}`);
  const orig = after.find((c) => (c.title || "").startsWith("Probe Column (") && !(c.title || "").includes("(copy)"));
  check("original keeps its cards after the clone", orig?.cards.length === todoCardCount,
    `cards=${orig?.cards.length}`);

  // Custom picker colour on the clone, via the column form.
  await openColumnEdit("Probe Column (copy)");
  await page.evaluate(() => {
    const input = document.querySelector('#modal-body input[data-color-picker]');
    input.value = "#8e4ec6";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.click('#modal-body form[data-kanban-column-form] button[type="submit"]');
  await sleep(1000);
  after = await columns();
  const copyAfter = after.find((c) => (c.title || "").startsWith("Probe Column (copy)"));
  check("column picker colour applies", copyAfter?.borderTop === "rgb(142, 78, 198)", `borderTop=${copyAfter?.borderTop}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "kanban-column: all passed" : `kanban-column: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




