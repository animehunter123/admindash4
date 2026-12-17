
// admindash4 v0.0.51 (item 1) — kanban board selection must
// never desync: the rendered board, the highlighted tab and
// the URL's ?board= always agree after every card operation.
//
// Figa's repro: create board02, click it, add card01, open
// card01, click Clone — the page refreshed showing MAIN
// BOARD's kanban while board02 stayed highlighted. Root
// cause: the generic shell clone/delete handler refreshed
// the board with a bare GET /kanban/board (no ?board=), so
// the server rendered the first board into #kanban-board
// while the subnav outside it kept board02 active. The same
// audit found the card modal's Delete button missing its
// ?board= entirely (400 "Card not found" on any non-first
// board). Also covered: the board-actions toolbar box now
// stretches to fill its row (flex: 1 1 auto) instead of
// shrink-wrapping its buttons.
//
// Run: node frontend/tests/v051-kanban-clone-board.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v051kb-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));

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
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/kanban`, { waitUntil: "networkidle0" });

  // The invariant, read in one evaluate: highlighted tab id,
  // rendered board id, URL board id.
  const ids = () => page.evaluate(() => ({
    active: document.querySelector("[data-kanban-board-tab].active")?.getAttribute("data-kanban-board-tab") ?? null,
    rendered: document.querySelector("#kanban-board .kanban-board")?.getAttribute("data-board-id") ?? null,
    url: new URLSearchParams(location.search).get("board"),
    titles: [...document.querySelectorAll("#kanban-board .kanban-card-title")].map((e) => e.textContent.trim()),
  }));
  const agree = async (label) => {
    const s = await ids();
    check(`${label}: tab == rendered == url`, s.active !== null && s.active === s.rendered && s.rendered === s.url,
      `active=${s.active} rendered=${s.rendered} url=${s.url}`);
    return s;
  };
  const modalOpen = () => page.evaluate(() => document.getElementById("modal")?.open === true);
  const waitModal = async (open) => {
    await page.waitForFunction((want) => (document.getElementById("modal")?.open === true) === want, { timeout: 8000 }, open).catch(() => {});
    await sleep(300);
  };

  const mainTitles = readData().kanban.boards[0].columns.flatMap((c) => c.cards.map((x) => x.title));
  check("seed: Main Board has cards to tell apart", mainTitles.length > 0, mainTitles.join(","));

  // --- Toolbar width (item 1 styling) --------------------------
  const widths = await page.evaluate(() => {
    const bar = document.querySelector(".kanban-board-toolbar")?.getBoundingClientRect();
    const act = document.querySelector(".kanban-board-actions")?.getBoundingClientRect();
    return bar && act ? { bar: Math.round(bar.width), act: Math.round(act.width), actRight: Math.round(act.right), barRight: Math.round(bar.right) } : null;
  });
  check("toolbar: actions box fills the toolbar row", !!widths && Math.abs(widths.act - widths.bar) <= 2 && Math.abs(widths.actRight - widths.barRight) <= 2,
    JSON.stringify(widths));

  // --- Figa's repro ---------------------------------------------
  await page.type("[data-kanban-new-board] input[name='title']", "board02");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 10000 }).catch(() => {}),
    page.click("[data-kanban-new-board] button[type='submit']"),
  ]);
  await sleep(400);
  const s0 = await agree("after creating board02");
  check("board02 selected and empty of Main cards", !s0.titles.some((t) => mainTitles.includes(t)), s0.titles.join(","));

  // Add card01 through the real modal.
  await page.click(".kanban-column .kanban-add");
  await waitModal(true);
  await page.type('#modal input[name="title"]', "card01");
  await page.click('#modal button[type="submit"]');
  await waitModal(false);
  const s1 = await agree("after adding card01");
  check("card01 visible on board02", s1.titles.includes("card01"), s1.titles.join(","));

  // Open card01 and Clone it (the generic shell handler path).
  await page.evaluate(() => {
    const card = [...document.querySelectorAll(".kanban-card")].find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === "card01");
    card?.querySelector(".kanban-card-body")?.click();
  });
  await waitModal(true);
  check("card01 edit modal opened", await modalOpen());
  await page.click('#modal [data-action="clone-item"]');
  await waitModal(false);
  await sleep(500);
  const s2 = await agree("after cloning card01 (Figa's repro)");
  check("clone visible on board02", s2.titles.includes("card01 (copy)"), s2.titles.join(","));
  check("Main Board content did NOT leak in", !s2.titles.some((t) => mainTitles.includes(t)), s2.titles.join(","));

  // --- Modal Delete on board02 (the missing ?board= sibling) ---
  await page.evaluate(() => {
    const card = [...document.querySelectorAll(".kanban-card")].find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === "card01 (copy)");
    card?.querySelector(".kanban-card-body")?.click();
  });
  await waitModal(true);
  await page.click('#modal [data-action="delete-item"]');
  await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 }).catch(() => {});
  await page.click("#confirm-ok");
  await waitModal(false);
  await sleep(500);
  const s3 = await agree("after modal-deleting the clone");
  check("clone deleted from board02", !s3.titles.includes("card01 (copy)") && s3.titles.includes("card01"), s3.titles.join(","));
  const toast = await page.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent ?? "").join(" | "));
  check("no 400/Card-not-found toast", !/400|not found/i.test(toast), toast);

  // --- Edit-save keeps the board --------------------------------
  await page.evaluate(() => {
    const card = [...document.querySelectorAll(".kanban-card")].find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === "card01");
    card?.querySelector(".kanban-card-body")?.click();
  });
  await waitModal(true);
  await page.evaluate(() => { document.querySelector('#modal input[name="title"]').value = "card01 edited"; });
  await page.click('#modal button[type="submit"]');
  await waitModal(false);
  const s4 = await agree("after edit-saving the card");
  check("edited title visible", s4.titles.includes("card01 edited"), s4.titles.join(","));

  // --- Card drag between columns keeps the board ----------------
  // board02 starts with a single column: add a second through
  // the real add-column form first.
  await page.type("[data-kanban-add-column] input[name='title']", "col2");
  await page.click("[data-kanban-add-column] button[type='submit']");
  await page.waitForFunction(() => document.querySelectorAll(".kanban-column").length >= 2, { timeout: 8000 }).catch(() => {});
  await agree("after adding a column");
  const drag = await page.evaluate(() => {
    const card = [...document.querySelectorAll(".kanban-card")].find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === "card01 edited");
    const cols = [...document.querySelectorAll(".kanban-column")];
    const target = cols[1]?.querySelector(".kanban-cards");
    if (!card || !target) return null;
    const cr = card.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    return { from: { x: cr.left + cr.width / 2, y: cr.top + 10 }, to: { x: tr.left + tr.width / 2, y: tr.top + 30 } };
  });
  check("drag setup: card + second column found", !!drag, JSON.stringify(drag));
  if (drag) {
    await page.mouse.move(drag.from.x, drag.from.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(drag.from.x + ((drag.to.x - drag.from.x) * i) / 10, drag.from.y + ((drag.to.y - drag.from.y) * i) / 10);
      await sleep(40);
    }
    await page.mouse.up();
    await sleep(700);
    const s5 = await agree("after dragging the card to column 2");
    const colOf = await page.evaluate(() => {
      const cols = [...document.querySelectorAll(".kanban-column")];
      const idx = cols.findIndex((c) => [...c.querySelectorAll(".kanban-card-title")].some((t) => t.textContent.trim() === "card01 edited"));
      return idx;
    });
    check("card landed in column 2", colOf === 1, `column index=${colOf} titles=${s5.titles.join(",")}`);
  }

  // --- Narrow width: actions box stays inside the subnav --------
  await page.setViewport({ width: 480, height: 800 });
  await sleep(300);
  const narrow = await page.evaluate(() => {
    const act = document.querySelector(".kanban-board-actions")?.getBoundingClientRect();
    const sub = document.querySelector("[data-kanban-subnav]")?.getBoundingClientRect();
    return act && sub ? { actRight: Math.round(act.right), subRight: Math.round(sub.right), actLeft: Math.round(act.left), subLeft: Math.round(sub.left) } : null;
  });
  check("narrow: actions box does not overflow the subnav", !!narrow && narrow.actRight <= narrow.subRight + 1 && narrow.actLeft >= narrow.subLeft - 1,
    JSON.stringify(narrow));
} finally {
  await browser?.close();
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "v051-kanban-clone-board: all passed" : `v051-kanban-clone-board: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


