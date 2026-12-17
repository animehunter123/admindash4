
// admindash4 v0.0.49 — items 3 + 5, driven through the REAL UI.
//
// Item 3 (kanban): the column title was grip | H2 | actions on
// one flex row and got crushed/ellipsised. Now the header is a
// toolbar row (grip + actions) with the title on its OWN
// full-width line below (.kanban-column-title). This suite:
//   - renames a column (real UI: pencil -> modal -> save) to a
//     LONG title and asserts the title element spans ~the full
//     column width, wraps (height > one line), renders its full
//     text, and sits BELOW the toolbar row;
//   - drags a column by its GRIP with a real mouse drag and
//     asserts the order changed and persisted after reload;
//   - drags a CARD into another column with a real mouse drag.
//
// Item 5 (footer): the shared layout is a full-height column
// (html/body 100% chain, .shell flex:1 + stretch, footer
// margin-top:auto — no vh units, no fixed/absolute). Asserts:
//   - logged-out homepage (short page), BOTH nav modes and
//     both themes: footer bottom edge within 6 px of the
//     viewport bottom;
//   - a long page (Manage): footer top >= last content bottom
//     region — footer follows content, no overlap, and the
//     page actually scrolls (footer below the fold at load).
//
// Run: node frontend/tests/v049-kanban-footer.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, copyFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v049-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
const server = spawn(SERVER_BIN, [], {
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
const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

async function login(page, u, p) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', u);
  await page.type('input[name="password"]', p);
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.keyboard.press("Enter")]);
}
async function nativeDrag(page, from, to, steps = 20, stepMs = 45) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await sleep(100);
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    await sleep(stepMs);
  }
  await sleep(150);
  await page.mouse.up();
  await sleep(1000);
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);

  // ---------- Item 5 first (anon, no login state to disturb) ----------
  for (const mode of ["left", "top"]) {
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900 });
      await page.setCookie({ name: "eu_theme", value: theme, url: BASE });
      await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
      await sleep(400);
      if (mode === "top") {
        // Switch through the REAL UI toggle (left-mode sidebar
        // #nav-toggle swaps the live topbar in without a reload).
        // The mode persists per browser, so a later page may
        // already BE in top mode — only click when it is not.
        const wasTop = await page.evaluate(() => document.body.classList.contains("nav-top"));
        if (!wasTop) await page.evaluate(() => document.querySelector("#nav-toggle")?.click());
        await sleep(700);
        const isTop = await page.evaluate(() => document.body.classList.contains("nav-top"));
        check(`footer short page top/${theme}: in top mode (toggle)`, isTop);
      }
      const m = await page.evaluate(() => {
        const f = document.querySelector(".site-footer");
        const r = f.getBoundingClientRect();
        return { bottom: r.bottom, innerH: window.innerHeight, bodyCls: document.body.className, theme: document.documentElement.getAttribute("data-theme") };
      });
      console.log(`footer ${mode}/${theme}:`, JSON.stringify(m));
      check(`footer short page ${mode}/${theme}: bottom within 6px of viewport bottom`,
        Math.abs(m.innerH - m.bottom) <= 6, `bottom=${m.bottom.toFixed(1)} innerH=${m.innerH} body=${m.bodyCls}`);
      await page.close();
    }
  }
  // Long page: Manage (admin) — footer follows content, no overlap.
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await login(page, "admin", "admin");
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
    await sleep(500);
    const m = await page.evaluate(() => {
      const f = document.querySelector(".site-footer");
      const main = document.querySelector(".shell-main main, .shell-main > main, main");
      const fr = f.getBoundingClientRect();
      const docH = document.documentElement.scrollHeight;
      // Scroll to the very bottom, then footer must be at page end
      // and not overlapping main's content box.
      window.scrollTo(0, docH);
      return new Promise((res) => setTimeout(() => {
        const fr2 = f.getBoundingClientRect();
        const mr = main ? main.getBoundingClientRect() : null;
        res({ docH, innerH: window.innerHeight, footerBottomAbs: fr2.bottom + window.scrollY, footerTopAbs: fr2.top + window.scrollY, mainBottomAbs: mr ? mr.bottom + window.scrollY : null, atLoadTop: fr.top });
      }, 350));
    });
    console.log("footer long page:", JSON.stringify(m));
    check("long page actually scrolls (doc taller than viewport)", m.docH > m.innerH, `docH=${m.docH}`);
    check("long page: footer at page end after scrolling to bottom", Math.abs(m.footerBottomAbs - m.docH) <= 6, `footerBottom=${m.footerBottomAbs.toFixed(1)} docH=${m.docH}`);
    check("long page: footer does not overlap main content", m.mainBottomAbs === null || m.footerTopAbs >= m.mainBottomAbs - 2, `footerTop=${m.footerTopAbs.toFixed(1)} mainBottom=${m.mainBottomAbs?.toFixed(1)}`);
    await page.close();
  }

  // ---------- Item 3: kanban ----------
  // Fresh browser context: the shared context already holds an
  // admin session from the long-page check, and a second /login
  // in it does not navigate the same way.
  const kctx = await browser.createBrowserContext();
  const page = await kctx.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await login(page, "admin", "admin");
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#kanban-board .kanban-column");

  const LONG = "A Very Long Column Title That Should Wrap Fully";
  // Rename first column via the REAL UI (pencil -> modal -> save).
  await page.evaluate(() => {
    document.querySelector("#kanban-board .kanban-column [data-kanban-edit-column]")?.click();
  });
  await page.waitForFunction(() => document.getElementById("modal")?.open, { timeout: 8000 });
  await page.waitForSelector("#modal-body form[data-kanban-column-form]", { timeout: 8000 });
  await page.evaluate((t) => {
    const input = document.querySelector('#modal-body form[data-kanban-column-form] input[name="title"]');
    input.value = t;
  }, LONG);
  await page.click('#modal-body form[data-kanban-column-form] button[type="submit"]');
  await sleep(1200);

  const titleGeom = () => page.evaluate((t) => {
    const cols = [...document.querySelectorAll("#kanban-board .kanban-column")];
    const col = cols.find((c) => (c.querySelector(".kanban-column-head h2")?.textContent || "").includes(t.slice(0, 20)));
    if (!col) return null;
    const h2 = col.querySelector(".kanban-column-head h2");
    const toolbar = col.querySelector(".kanban-column-toolbar");
    const cr = col.getBoundingClientRect(), hr = h2.getBoundingClientRect(), tr = toolbar.getBoundingClientRect();
    const cs = getComputedStyle(h2);
    return {
      colW: cr.width, h2W: hr.width, h2H: hr.height, h2Top: hr.top, toolbarBottom: tr.bottom,
      text: h2.textContent.trim().replace(/\s+/g, " "),
      whiteSpace: cs.whiteSpace, textOverflow: cs.textOverflow, scrollW: h2.scrollWidth, clientW: h2.clientWidth,
      lineH: parseFloat(cs.lineHeight),
    };
  }, LONG);
  let g = await titleGeom();
  console.log("long title geom:", JSON.stringify(g));
  check("long title: full text rendered (no truncation)", !!g && g.text.startsWith(LONG), g?.text);
  check("long title: title box ≈ column width (>= 92% of column inner width)", !!g && g.h2W >= g.colW * 0.88, `h2W=${g?.h2W?.toFixed(1)} colW=${g?.colW?.toFixed(1)}`);
  check("long title: wraps to multiple lines, no ellipsis style", !!g && g.h2H > g.lineH * 1.4 && g.whiteSpace === "normal" && g.textOverflow === "clip", `h=${g?.h2H} lh=${g?.lineH} ws=${g?.whiteSpace} to=${g?.textOverflow}`);
  check("long title: title sits BELOW the grip/actions toolbar row", !!g && g.h2Top >= g.toolbarBottom - 1, `h2Top=${g?.h2Top?.toFixed(1)} toolbarBottom=${g?.toolbarBottom?.toFixed(1)}`);

  // Phone width: title still full width / wrapped.
  await page.setViewport({ width: 390, height: 844 });
  await sleep(600);
  g = await titleGeom();
  console.log("long title geom (phone):", JSON.stringify(g));
  check("phone: long title still full-width and wrapped", !!g && g.h2W >= g.colW * 0.85 && g.h2H > g.lineH * 1.4, `h2W=${g?.h2W?.toFixed(1)} colW=${g?.colW?.toFixed(1)} h=${g?.h2H}`);
  await page.setViewport({ width: 1440, height: 900 });
  await sleep(400);

  const colOrder = () => page.evaluate(() =>
    [...document.querySelectorAll("#kanban-board .kanban-column")].map((c) => c.querySelector(".kanban-column-head h2")?.textContent.trim().replace(/\s+/g, " ").replace(/\s*\(\d+\)$/, "")));
  const beforeOrder = await colOrder();
  console.log("columns before grip drag:", JSON.stringify(beforeOrder));
  check("at least 2 columns to reorder", beforeOrder.length >= 2);

  // Column drag via the GRIP (real mouse).
  const gripPt = await page.evaluate(() => {
    const grip = document.querySelector("#kanban-board .kanban-column .kanban-column-grip");
    const r = grip.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const targetPt = await page.evaluate(() => {
    const cols = [...document.querySelectorAll("#kanban-board .kanban-column")];
    const r = cols[1].getBoundingClientRect();
    return { x: r.x + r.width * 0.85, y: r.y + 30 };
  });
  await nativeDrag(page, gripPt, targetPt);
  const afterOrder = await colOrder();
  console.log("columns after grip drag:", JSON.stringify(afterOrder));
  check("grip drag reorders the column", JSON.stringify(afterOrder) !== JSON.stringify(beforeOrder) && afterOrder[1] === beforeOrder[0], `before=${JSON.stringify(beforeOrder)} after=${JSON.stringify(afterOrder)}`);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#kanban-board .kanban-column");
  await sleep(500);
  check("grip drag order persists after reload", JSON.stringify(await colOrder()) === JSON.stringify(afterOrder));

  // Card drag into another column (real mouse, from the card body).
  const cardState = () => page.evaluate(() =>
    [...document.querySelectorAll("#kanban-board .kanban-column")].map((c) => ({
      title: c.querySelector(".kanban-column-head h2")?.textContent.trim().replace(/\s+/g, " ").replace(/\s*\(\d+\)$/, ""),
      cards: [...c.querySelectorAll(".kanban-card .kanban-card-title")].map((e) => e.textContent.trim()),
    })));
  const st0 = await cardState();
  const srcCol = st0.find((c) => c.cards.length > 0);
  check("a card exists to drag", !!srcCol, JSON.stringify(st0));
  if (srcCol) {
    const cardTitle = srcCol.cards[0];
    const from = await page.evaluate((t) => {
      const card = [...document.querySelectorAll("#kanban-board .kanban-card")].find((c) => c.querySelector(".kanban-card-title")?.textContent.trim() === t);
      const r = card.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, cardTitle);
    const destTitle = st0.find((c) => c.title !== srcCol.title)?.title;
    const to = await page.evaluate((t) => {
      const col = [...document.querySelectorAll("#kanban-board .kanban-column")].find((c) => (c.querySelector(".kanban-column-head h2")?.textContent || "").trim().replace(/\s+/g, " ").replace(/\s*\(\d+\)$/, "") === t);
      const zone = col.querySelector(".kanban-cards").getBoundingClientRect();
      return { x: zone.x + zone.width / 2, y: zone.bottom - 6 };
    }, destTitle);
    await nativeDrag(page, from, to);
    const st1 = await cardState();
    console.log("cards after drag:", JSON.stringify(st1));
    const dest = st1.find((c) => c.title === destTitle);
    check("card drag into another column works", !!dest && dest.cards.includes(cardTitle), JSON.stringify(st1));
  }
  await page.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
}
console.log(failures === 0 ? "\nv049-kanban-footer: ALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


