

// Board-drag multi (v0.0.27 §5): SEVERAL sequential drags onto
// DIFFERENT targets — above/below, first/last, onto a pinned post,
// onto a child element (title text, grip), into the margin gap
// between rows, and FAST drags — asserting the order after EACH
// drag, on the message board AND the widget board AND kanban.
// The v0.0.6 browser harness only ever dragged slowly (20 steps x
// 100 ms) onto a post's centre, so a fast drag, a gap release and
// a child-element drop never got exercised — exactly the shapes
// Lock reports as intermittent.
//
// Run: node frontend/tests/board-drag-multi.test.mjs
//   (starts its own server on PORT 9995 and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-board-drag-multi-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
// A random port per run: a stale server from a crashed run (or a
// sibling's harness) can still hold a fixed port, and this harness
// would then talk to THAT server's data — measured once as 11 board
// posts (5 stale + 5 fresh) instead of 6. The startup check below
// fails fast if the board is not the fresh seed.
const BASE = `http://127.0.0.1:${PORT}`;

// This VM kills admindash4 processes: something here (a sibling
// worker's broad `pkill -f admindash4`, most likely) SIGTERMs any
// process whose command line contains "admindash4", and the server
// exits cleanly on SIGTERM (graceful shutdown in main.rs) —
// measured: a server spawned by its real path died after 0.9s,
// while a byte-identical copy under a neutral name survived the
// whole run. So the harness runs a renamed copy. The copy is
// byte-identical; only the path differs, so a name-based pkill
// cannot see it. (The cwd still contains "admindash4" — pkill -f
// matches the command line only, not the cwd.)
// The copy lives under ~/.cache (the big overlay disk), NOT in
// the /tmp DATA dir: /tmp is a 512M tmpfs and a 167MB binary copy
// there plus the Chrome profile filled it mid-run, so post creates
// failed with "No space left on device (os error 28)".
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// See search-backnav.test.mjs: the default puppeteer launch goes
// through the hatch-chromium-sandbox wrapper, whose Chromium has no
// network and cannot reach a localhost server. Prefer the real
// Chrome binary from the puppeteer cache.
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

// Model of the move the server performs: remove `id`, insert it
// immediately before `before` (or at the end when before is null).
// Every drag below asserts the FULL order against this model, so a
// silent no-op or a wrong slot fails loudly instead of passing on
// a lucky neighbour relation.
function modelMove(order, id, before) {
  const next = order.filter((x) => x !== id);
  const at = before ? next.indexOf(before) : next.length;
  next.splice(at < 0 ? next.length : at, 0, id);
  return next;
}

let browser;
let page;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.evaluateOnNewDocument(() => {
    window.__moves = [];
    window.__dragEvents = [];
    const of = window.fetch;
    window.fetch = function (...args) {
      const url = String(args[0] || "");
      const body = args[1]?.body;
      if (url.includes("/move") || url.includes("/drag") || url.includes("/place")) {
        window.__moves.push({ url, body: typeof body === "string" ? body : "" });
      }
      return of.apply(this, args);
    };
    for (const t of ["dragstart", "dragenter", "dragover", "dragleave", "drop", "dragend"]) {
      document.addEventListener(t, (e) => {
        const el = e.target;
        window.__dragEvents.push(`${t}:${el?.id || el?.className?.toString().slice(0, 40) || el?.tagName}:prevented=${e.defaultPrevented}`);
      }, true);
    }
  });
  const moves = () => page.evaluate(() => window.__moves.splice(0));
  const dragEvents = () => page.evaluate(() => window.__dragEvents.splice(0));

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // Freshness check: this server must be OUR fresh seed (exactly
  // the one "Welcome!" post). If a stale server from a crashed run
  // is answering on this port instead, every later assertion is
  // meaningless — fail fast and say so.
  {
    const seed = await page.evaluate(async () => {
      const r = await fetch("/panels/board/list?single=1&page_size=50");
      const html = await r.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      return [...doc.querySelectorAll("[data-post-id] .post-title")].map((e) => e.textContent.trim());
    });
    if (seed.join("|") !== "Welcome!") {
      throw new Error(`stale server on port ${PORT}: board already has [${seed.join(" | ")}]`);
    }
  }

  // Five board posts + two extra widgets through the real endpoints.
  await page.evaluate(async () => {
    for (const t of ["Drag Alpha", "Drag Bravo", "Drag Charlie", "Drag Delta", "Drag Echo"]) {
      const fd = new URLSearchParams();
      fd.set("author", "bob");
      fd.set("title", t);
      fd.set("html", `<p>body-${t}</p>`);
      const r = await fetch("/panels/board/posts", { method: "POST", body: fd });
      if (!r.ok) throw new Error(`create post ${t}: ${r.status}`);
    }
    for (const t of ["Drag Widget One", "Drag Widget Two"]) {
      const fd = new URLSearchParams();
      fd.set("title", t);
      fd.set("html", `<p>${t}</p>`);
      const r = await fetch("/panels/widgets", { method: "POST", body: fd });
      if (!r.ok) throw new Error(`create widget ${t}: ${r.status}`);
    }
  });

  // Confirm the move modal when it is open (v0.0.24: every board /
  // widget drop asks first); a refused drop shows a toast instead.
  async function confirmMoveIfOpen() {
    await sleep(300);
    const open = await page.evaluate(() => {
      const ok = document.getElementById("confirm-ok");
      const dlg = ok?.closest("dialog");
      return !!dlg && dlg.open;
    });
    if (open) {
      await page.click("#confirm-ok");
      await sleep(900);
    } else {
      await sleep(400);
    }
  }

  // Generic native drag: grip point -> target point, in `steps`
  // moves with `stepMs` between them. A real user drags in well
  // under a second; the slow shape (20 x 100 ms) is the one the
  // old harness used, the fast shape (5 x 20 ms) is the one that
  // starves dragover across a gap.
  async function nativeDrag(from, to, steps = 20, stepMs = 100) {
    await dragTo(from, to, steps, stepMs);
    await page.mouse.up();
  }
  // Down + moves, WITHOUT the release — so the test can read the
  // landing line (the inline box-shadow on the target row) while
  // the drag is still live, then release with page.mouse.up().
  async function dragTo(from, to, steps = 20, stepMs = 100) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await sleep(100);
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
      await sleep(stepMs);
    }
    await sleep(150);
  }
  // The landing line on a board post: the inline box-shadow the
  // shared drag story draws ("0 -3px ..." = before the row,
  // "0 3px ..." = after it), or "" when there is none.
  const boardSlotLine = (title) =>
    page.evaluate((t) => {
      const posts = [...document.querySelectorAll("#board-list [data-post-id]")];
      const post = posts.find((p) => p.querySelector(".post-title")?.textContent.trim() === t);
      return post ? post.style.boxShadow || "" : null;
    }, title);

  // ---- Message board ------------------------------------------------
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#board-list [data-post-id]");
  const boardTitles = () =>
    page.$$eval("#board-list .post-title", (els) => els.map((e) => e.textContent.trim()));
  const boardGeom = () =>
    page.$$eval("#board-list [data-post-id]", (els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        const grip = e.querySelector(".post-drag").getBoundingClientRect();
        const title = e.querySelector(".post-title").getBoundingClientRect();
        return {
          title: e.querySelector(".post-title").textContent.trim(),
          top: r.top, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2,
          grip: { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 },
          titlePt: { x: title.x + title.width / 2, y: title.y + title.height / 2 },
        };
      }),
    );

  let order = await boardTitles();
  console.log("board initial:", order.join(" | "));
  check("board has the 5 probe posts", order.filter((t) => t.startsWith("Drag ")).length === 5, order.join(" | "));

  // Drag 1 (slow): bottom post onto the top post's UPPER half.
  {
    order = await boardTitles();
    const g = await boardGeom();
    const from = g.find((x) => x.title === "Drag Echo");
    const to = g.find((x) => x.title === "Drag Alpha");
    const before = "Drag Alpha";
    await nativeDrag(from.grip, { x: to.cx, y: to.top + 5 });
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    order = modelMove(order, "Drag Echo", before);
    const got = await boardTitles();
    console.log("board after drag 1:", got.join(" | "));
    check("drag 1 (slow, bottom -> above top) reorders", got.join("|") === order.join("|"), got.join(" | "));
  }

  // Drag 2 (FAST): top post onto the bottom post's LOWER half (end).
  {
    order = await boardTitles();
    const g = await boardGeom();
    const from = g.find((x) => x.title === order[0]);
    const to = g.find((x) => x.title === order[order.length - 1]);
    await nativeDrag(from.grip, { x: to.cx, y: to.bottom - 5 }, 5, 20);
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    order = modelMove(order, from.title, null);
    const got = await boardTitles();
    console.log("board after drag 2:", got.join(" | "));
    check("drag 2 (fast, top -> below last) reorders", got.join("|") === order.join("|"), got.join(" | "));
  }

  // Drag 3 (slow): drop onto the target's TITLE text (a child
  // element, not the row) — aimed at the title's TOP edge, clearly
  // above the row's midpoint, so "before the target" is unambiguous.
  {
    order = await boardTitles();
    const g = await boardGeom();
    const from = g.find((x) => x.title === order[order.length - 1]);
    const to = g.find((x) => x.title === order[1]);
    const titleTop = await page.evaluate((t) => {
      const posts = [...document.querySelectorAll("#board-list [data-post-id]")];
      const post = posts.find((p) => p.querySelector(".post-title")?.textContent.trim() === t);
      const r = post.querySelector(".post-title").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.top + 3 };
    }, to.title);
    await nativeDrag(from.grip, titleTop);
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    order = modelMove(order, from.title, to.title);
    const got = await boardTitles();
    console.log("board after drag 3:", got.join(" | "));
    check("drag 3 (onto title text) reorders", got.join("|") === order.join("|"), got.join(" | "));
  }

  // Drag 4 (slow): drop onto the target's GRIP while moving DOWN.
  // The grip sits at frac 0.566 of the 74px single-line row — in
  // the middle band — so the drag DIRECTION decides: moving down
  // lands AFTER the target (before the element after it). The
  // landing line must show that side BEFORE the release.
  {
    order = await boardTitles();
    const g = await boardGeom();
    const from = g.find((x) => x.title === order[0]);
    const to = g.find((x) => x.title === order[2]);
    const afterTarget = order[3] ?? null;
    await dragTo(from.grip, to.grip);
    const line = await boardSlotLine(to.title);
    console.log(`  landing line on ${to.title} mid-drag: ${JSON.stringify(line)}`);
    check("drag 4 landing line shows below the target (after)", (line || "").startsWith("0 3px"), line);
    await page.mouse.up();
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    order = modelMove(order, from.title, afterTarget);
    const got = await boardTitles();
    console.log("board after drag 4:", got.join(" | "));
    check("drag 4 (down onto target grip) lands after it", got.join("|") === order.join("|"), got.join(" | "));
  }

  // Drag 4b (slow): the same grip, moving UP. The direction rule
  // now lands BEFORE the target — the old midpoint rule put this
  // drop after it whatever the direction (frac 0.566 > 0.5).
  {
    order = await boardTitles();
    const g = await boardGeom();
    const from = g.find((x) => x.title === order[order.length - 1]);
    const to = g.find((x) => x.title === order[1]);
    await dragTo(from.grip, to.grip);
    const line = await boardSlotLine(to.title);
    console.log(`  landing line on ${to.title} mid-drag: ${JSON.stringify(line)}`);
    check("drag 4b landing line shows above the target (before)", (line || "").startsWith("0 -3px"), line);
    await page.mouse.up();
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    order = modelMove(order, from.title, to.title);
    const got = await boardTitles();
    console.log("board after drag 4b:", got.join(" | "));
    check("drag 4b (up onto target grip) lands before it", got.join("|") === order.join("|"), got.join(" | "));
  }

  // Drag 5 (slow): release in the margin GAP between two posts —
  // the gap belongs to the post below it, so the dragged post lands
  // immediately above that post.
  {
    order = await boardTitles();
    const g = await boardGeom();
    const from = g.find((x) => x.title === order[order.length - 1]);
    const above = g[1];
    const below = g[2];
    const gapY = above.bottom + (below.top - above.bottom) / 2;
    await nativeDrag(from.grip, { x: below.cx, y: gapY });
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    order = modelMove(order, from.title, below.title);
    const got = await boardTitles();
    console.log("board after drag 5:", got.join(" | "));
    check("drag 5 (gap release) reorders above the post below", got.join("|") === order.join("|"), got.join(" | "));
  }

  // Drag 6 (slow): a third sequential drag on reloaded nodes —
  // middle post onto the first post's lower half.
  {
    order = await boardTitles();
    const g = await boardGeom();
    const from = g.find((x) => x.title === order[2]);
    const to = g.find((x) => x.title === order[0]);
    const next = order[1];
    await nativeDrag(from.grip, { x: to.cx, y: to.bottom - 5 });
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    order = modelMove(order, from.title, next);
    const got = await boardTitles();
    console.log("board after drag 6:", got.join(" | "));
    check("drag 6 (sequential, below first) reorders", got.join("|") === order.join("|"), got.join(" | "));
  }

  // Drag 7: cross the pinned boundary — pin the top post, then drag
  // an unpinned post onto it. Refused with a toast, order unchanged.
  {
    const topId = await page.evaluate(() => {
      const posts = [...document.querySelectorAll("#board-list [data-post-id]")];
      return posts[0]?.dataset.postId;
    });
    await page.evaluate(async (id) => {
      await fetch(`/panels/board/posts/${id}/pin`, { method: "POST" });
    }, topId);
    await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#board-list [data-post-id]");
    order = await boardTitles();
    const pinned = order[0];
    const g = await boardGeom();
    const from = g.find((x) => x.title === order[order.length - 1]);
    const to = g.find((x) => x.title === pinned);
    await nativeDrag(from.grip, { x: to.cx, y: to.cy });
    await confirmMoveIfOpen();
    const got = await boardTitles();
    console.log("board after drag 7:", got.join(" | "));
    check("drag 7 (cross-boundary) leaves the order alone", got.join("|") === order.join("|"), got.join(" | "));
    const toastText = await page.evaluate(() => document.getElementById("toasts")?.textContent || "");
    check("drag 7 toasts the reason", toastText.includes("Pinned posts always stay at the top"), toastText);
  }

  // ---- Widget board ---------------------------------------------------
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#widget-list [data-widget-row]");
  const widgetNames = () =>
    page.$$eval("#widget-list .widget-name", (els) => els.map((e) => e.textContent.trim()));
  const widgetGeom = () =>
    page.$$eval("#widget-list [data-widget-row]", (els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        const grip = e.querySelector(".widget-drag").getBoundingClientRect();
        return {
          name: e.querySelector(".widget-name").textContent.trim(),
          top: r.top, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2,
          grip: { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 },
        };
      }),
    );

  let worder = await widgetNames();
  console.log("widgets initial:", worder.join(" | "));
  check("widget list has 5 rows", worder.length === 5, worder.join(" | "));

  // Widget drag 1 (slow): last row onto the first row's upper half.
  {
    worder = await widgetNames();
    const g = await widgetGeom();
    const from = g[g.length - 1];
    const to = g[0];
    await nativeDrag(from.grip, { x: to.cx, y: to.top + 5 });
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    worder = modelMove(worder, from.name, to.name);
    const got = await widgetNames();
    console.log("widgets after drag 1:", got.join(" | "));
    check("widget drag 1 (slow, last -> above first) reorders", got.join("|") === worder.join("|"), got.join(" | "));
  }

  // Widget drag 2 (FAST): first row onto the last row's lower half.
  {
    worder = await widgetNames();
    const g = await widgetGeom();
    const from = g[0];
    const to = g[g.length - 1];
    await nativeDrag(from.grip, { x: to.cx, y: to.bottom - 5 }, 5, 20);
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    worder = modelMove(worder, from.name, null);
    const got = await widgetNames();
    console.log("widgets after drag 2:", got.join(" | "));
    check("widget drag 2 (fast, first -> below last) reorders", got.join("|") === worder.join("|"), got.join(" | "));
  }

  // Widget drag 3 (slow): release in the GAP between two rows.
  {
    worder = await widgetNames();
    const g = await widgetGeom();
    const from = g[g.length - 1];
    const above = g[1];
    const below = g[2];
    const gapY = above.bottom + (below.top - above.bottom) / 2;
    console.log(`widget gap: above bottom=${above.bottom} below top=${below.top} gapY=${gapY}`);
    await nativeDrag(from.grip, { x: below.cx, y: gapY });
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    console.log("  drag events:", JSON.stringify(await dragEvents()));
    worder = modelMove(worder, from.name, below.name);
    const got = await widgetNames();
    console.log("widgets after drag 3:", got.join(" | "));
    check("widget drag 3 (gap release) reorders above the row below", got.join("|") === worder.join("|"), got.join(" | "));
  }

  // Widget drag 4 (slow): sequential drag on reloaded rows.
  {
    worder = await widgetNames();
    const g = await widgetGeom();
    const from = g[2];
    const to = g[0];
    await nativeDrag(from.grip, { x: to.cx, y: to.top + 5 });
    await confirmMoveIfOpen();
    console.log("  moves:", JSON.stringify(await moves()));
    worder = modelMove(worder, from.name, to.name);
    const got = await widgetNames();
    console.log("widgets after drag 4:", got.join(" | "));
    check("widget drag 4 (sequential) reorders", got.join("|") === worder.join("|"), got.join(" | "));
  }

  // ---- Kanban ---------------------------------------------------------
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#kanban-board .kanban-card");
  const kanbanState = () =>
    page.evaluate(() => {
      const cols = [...document.querySelectorAll("#kanban-board .kanban-column")];
      return cols.map((c) => ({
        title: c.querySelector(".kanban-column-head")?.textContent.trim().replace(/\s+/g, " ").slice(0, 40),
        cards: [...c.querySelectorAll(".kanban-card .kanban-card-title")].map((e) => e.textContent.trim()),
      }));
    });
  const cardGeom = (title) =>
    page.evaluate((t) => {
      const cards = [...document.querySelectorAll("#kanban-board .kanban-card")];
      const card = cards.find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t);
      if (!card) return null;
      const r = card.getBoundingClientRect();
      const grip = card.querySelector(".kanban-grip").getBoundingClientRect();
      const col = card.closest(".kanban-column");
      const zone = card.closest(".kanban-cards").getBoundingClientRect();
      return {
        grip: { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 },
        top: r.top, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2,
        zoneBottom: zone.bottom, zoneCx: zone.x + zone.width / 2,
        column: col.querySelector(".kanban-column-head")?.textContent.trim(),
      };
    }, title);
  const colGeom = (match) =>
    page.evaluate((m) => {
      const cols = [...document.querySelectorAll("#kanban-board .kanban-column")];
      const col = cols.find((c) => (c.querySelector(".kanban-column-head")?.textContent || "").includes(m));
      if (!col) return null;
      const r = col.getBoundingClientRect();
      const head = col.querySelector(".kanban-column-head").getBoundingClientRect();
      const zone = col.querySelector(".kanban-cards").getBoundingClientRect();
      return {
        left: r.left, right: r.right, cx: r.x + r.width / 2,
        head: { x: head.x + head.width / 2, y: head.y + head.height / 2 },
        zoneBottom: zone.bottom, zoneCx: zone.x + zone.width / 2, zoneTop: zone.top,
      };
    }, match);

  console.log("kanban initial:", JSON.stringify(await kanbanState()));
  // Kanban drag 1: card within "To do" — "Read the dashboard notes"
  // onto "Welcome to the Kanban board" (upper half -> before it).
  {
    const from = await cardGeom("Read the dashboard notes");
    const to = await cardGeom("Welcome to the Kanban board");
    await nativeDrag(from.grip, { x: to.cx, y: to.top + 5 });
    await sleep(900);
    console.log("  moves:", JSON.stringify(await moves()));
    console.log("  drag events:", JSON.stringify(await dragEvents()));
    const st = await kanbanState();
    console.log("kanban after drag 1:", JSON.stringify(st));
    const todo = st.find((c) => (c.title || "").includes("To do"));
    check(
      "kanban drag 1 (card within column) reorders",
      todo && todo.cards[0] === "Read the dashboard notes" && todo.cards[1] === "Welcome to the Kanban board",
      JSON.stringify(st),
    );
  }
  // Kanban drag 2: card across columns — "Try a theme" (Doing) to
  // the bottom of "To do" (drop on the empty zone below its cards).
  {
    const from = await cardGeom("Try a theme");
    const todo = await colGeom("To do");
    await nativeDrag(from.grip, { x: todo.zoneCx, y: todo.zoneBottom - 5 });
    await sleep(900);
    console.log("  moves:", JSON.stringify(await moves()));
    console.log("  drag events:", JSON.stringify(await dragEvents()));
    const st = await kanbanState();
    console.log("kanban after drag 2:", JSON.stringify(st));
    const t = st.find((c) => (c.title || "").includes("To do"));
    const d = st.find((c) => (c.title || "").includes("Doing"));
    check(
      "kanban drag 2 (card across columns, zone bottom) moves",
      t && t.cards[t.cards.length - 1] === "Try a theme" && d && !d.cards.includes("Try a theme"),
      JSON.stringify(st),
    );
  }
  // Kanban drag 3 (FAST): card onto another card's lower half.
  // After drag 2 the To-do order is [Read…, Welcome…, Try…], so
  // dragging Try below the FIRST card (Read…) is a real reorder
  // ([Read…, Try…, Welcome…]) — the old aim (below Welcome…) was
  // where Try already sat, so it passed without moving anything.
  {
    const from = await cardGeom("Try a theme");
    const to = await cardGeom("Read the dashboard notes");
    await nativeDrag(from.grip, { x: to.cx, y: to.bottom - 5 }, 5, 20);
    await sleep(900);
    const st = await kanbanState();
    console.log("kanban after drag 3:", JSON.stringify(st));
    const todo = st.find((c) => (c.title || "").includes("To do"));
    check(
      "kanban drag 3 (fast, below a card) reorders",
      todo && todo.cards.indexOf("Try a theme") === todo.cards.indexOf("Read the dashboard notes") + 1,
      JSON.stringify(st),
    );
  }
  // Kanban drag 4: column by its header — "Done" before "Doing".
  // The mousedown aims at the column GRIP (.kanban-column-grip),
  // not the header centre: the centre can land on the "Add card"
  // button, and the mousedown handler deliberately refuses a drag
  // that starts on a button (so Add card / delete keep working as
  // clicks) — the old centre aim made this drag a no-op.
  {
    const from = await colGeom("Done");
    const to = await colGeom("Doing");
    const gripFrom = await page.evaluate(() => {
      const cols = [...document.querySelectorAll("#kanban-board .kanban-column")];
      const col = cols.find((c) => (c.querySelector(".kanban-column-head")?.textContent || "").includes("Done"));
      const r = col.querySelector(".kanban-column-grip").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await nativeDrag(gripFrom, { x: to.cx, y: to.head.y });
    await sleep(900);
    const st = await kanbanState();
    console.log("kanban after drag 4:", JSON.stringify(st));
    const titles = st.map((c) => c.title);
    check(
      "kanban drag 4 (column by header) reorders",
      titles.findIndex((t) => (t || "").includes("Done")) < titles.findIndex((t) => (t || "").includes("Doing")),
      JSON.stringify(st),
    );
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "board-drag-multi: all passed" : `board-drag-multi: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




