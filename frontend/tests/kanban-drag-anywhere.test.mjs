

// Kanban drag-anywhere (v0.0.30): mousing over ANY part of a
// card shows it is draggable (grab cursor + a subtle lift) and
// allows dragging up/down within its column and between columns
// — the drag used to work only from the ⠿ grip. Interactive
// controls inside a card (delete button, links) still work as
// clicks, a plain click still opens the edit form, and the grip
// stays as the visual affordance.
//
// Run: node frontend/tests/kanban-drag-anywhere.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-kanban-drag-"));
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

  // Three probe cards in "To do" through the real endpoint.
  const colId = await page.evaluate(async () => {
    const r = await fetch("/kanban/board");
    const doc = new DOMParser().parseFromString(await r.text(), "text/html");
    return doc.querySelector('.kanban-column .kanban-cards')?.dataset.columnId;
  });
  for (const t of ["Drag Any A", "Drag Any B", "Drag Any C"]) {
    const ok = await page.evaluate(async (title, col) => {
      const fd = new URLSearchParams();
      fd.set("column_id", col);
      fd.set("title", title);
      fd.set("contents", `<p>body of ${title}</p>`);
      const r = await fetch("/kanban/cards", { method: "POST", body: fd });
      return r.ok;
    }, t, colId);
    if (!ok) throw new Error(`create card ${t} failed`);
  }

  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#kanban-board .kanban-card");

  const kanbanState = () =>
    page.evaluate(() => {
      const cols = [...document.querySelectorAll("#kanban-board .kanban-column")];
      return cols.map((c) => ({
        title: c.querySelector(".kanban-column-head h2")?.textContent.trim().replace(/\s+/g, " "),
        cards: [...c.querySelectorAll(".kanban-card .kanban-card-title")].map((e) => e.textContent.trim()),
      }));
    });
  const cardGeom = (title) =>
    page.evaluate((t) => {
      const cards = [...document.querySelectorAll("#kanban-board .kanban-card")];
      const card = cards.find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t);
      if (!card) return null;
      const r = card.getBoundingClientRect();
      const body = card.querySelector(".kanban-card-body").getBoundingClientRect();
      const titleEl = card.querySelector(".kanban-card-title").getBoundingClientRect();
      return {
        bodyPt: { x: body.x + body.width / 2, y: body.y + body.height / 2 },
        titlePt: { x: titleEl.x + titleEl.width / 2, y: titleEl.y + titleEl.height / 2 },
        top: r.top, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2,
        hasGrip: !!card.querySelector(".kanban-grip"),
      };
    }, title);
  const colGeom = (match) =>
    page.evaluate((m) => {
      const cols = [...document.querySelectorAll("#kanban-board .kanban-column")];
      const col = cols.find((c) => (c.querySelector(".kanban-column-head h2")?.textContent || "").includes(m));
      if (!col) return null;
      const zone = col.querySelector(".kanban-cards").getBoundingClientRect();
      return { zoneBottom: zone.bottom, zoneCx: zone.x + zone.width / 2 };
    }, match);

  async function nativeDrag(from, to, steps = 20, stepMs = 50) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await sleep(100);
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
      await sleep(stepMs);
    }
    await sleep(150);
    await page.mouse.up();
    await sleep(900);
  }

  console.log("kanban initial:", JSON.stringify(await kanbanState()));

  // The affordances: grab cursor + lift on hover over the BODY
  // (not the grip), and the grip is still there.
  {
    const g = await cardGeom("Drag Any A");
    check("grip stays as the visual affordance", g.hasGrip);
    await page.mouse.move(g.bodyPt.x, g.bodyPt.y);
    await sleep(300);
    const hover = await page.evaluate(() => {
      const card = [...document.querySelectorAll("#kanban-board .kanban-card")]
        .find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === "Drag Any A");
      const cs = getComputedStyle(card);
      return { cursor: cs.cursor, transform: cs.transform };
    });
    console.log("hover over body:", JSON.stringify(hover));
    check("hovering the card body shows a grab cursor", hover.cursor === "grab", `cursor=${hover.cursor}`);
    check("hovering the card body lifts it", hover.transform !== "none", `transform=${hover.transform}`);
  }

  // Drag 1: from the BODY (not the grip) within the column —
  // "Drag Any C" above "Drag Any A".
  {
    const from = await cardGeom("Drag Any C");
    const to = await cardGeom("Drag Any A");
    await nativeDrag(from.bodyPt, { x: to.cx, y: to.top + 5 });
    const st = await kanbanState();
    console.log("after body drag within column:", JSON.stringify(st));
    const todo = st.find((c) => (c.title || "").startsWith("To do"));
    check("body drag within a column reorders",
      todo && todo.cards.indexOf("Drag Any C") === todo.cards.indexOf("Drag Any A") - 1,
      JSON.stringify(st));
  }

  // Drag 2: from the BODY across columns — "Drag Any B" to the
  // bottom of "Doing".
  {
    const from = await cardGeom("Drag Any B");
    const doing = await colGeom("Doing");
    await nativeDrag(from.bodyPt, { x: doing.zoneCx, y: doing.zoneBottom - 5 });
    const st = await kanbanState();
    console.log("after body drag across columns:", JSON.stringify(st));
    const todo = st.find((c) => (c.title || "").startsWith("To do"));
    const doingCol = st.find((c) => (c.title || "").startsWith("Doing"));
    check("body drag across columns moves the card",
      todo && !todo.cards.includes("Drag Any B")
        && doingCol && doingCol.cards[doingCol.cards.length - 1] === "Drag Any B",
      JSON.stringify(st));
  }

  // Drag 3: from the TITLE text (a child element, not the grip)
  // — "Drag Any A" below "Drag Any C" in To do.
  {
    const from = await cardGeom("Drag Any A");
    const to = await cardGeom("Drag Any C");
    await nativeDrag(from.titlePt, { x: to.cx, y: to.bottom - 5 });
    const st = await kanbanState();
    console.log("after title drag:", JSON.stringify(st));
    const todo = st.find((c) => (c.title || "").startsWith("To do"));
    check("title-text drag reorders",
      todo && todo.cards.indexOf("Drag Any A") === todo.cards.indexOf("Drag Any C") + 1,
      JSON.stringify(st));
  }

  // A plain click (no drag) still opens the edit form.
  {
    const g = await cardGeom("Drag Any C");
    await page.mouse.click(g.bodyPt.x, g.bodyPt.y);
    await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 8000 });
    const heading = await page.evaluate(() => ({
      title: document.querySelector("#modal-body form[data-kanban-modal-form] input[name='title']")?.value,
      heading: document.querySelector("#modal-body .modal-title")?.textContent?.trim(),
    }));
    check("plain click on the card body still opens the edit form",
      heading.heading === "Edit card" && heading.title === "Drag Any C", JSON.stringify(heading));
    await page.keyboard.press("Escape");
    await sleep(400);
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "kanban-drag-anywhere: all passed" : `kanban-drag-anywhere: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




