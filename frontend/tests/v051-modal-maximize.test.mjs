
// admindash4 v0.0.51 (item 4) — double-click title maximize
// must truly maximize: the modal fills the viewport minus
// the standard margin (2vw sides, 4vh top/bottom) on ALL
// FOUR sides, at the app's 90% zoom; a second double-click
// restores the exact prior geometry.
//
// Figa's report: the ButtonBoard folder modal (#bb-modal)
// expanded toward the top-left but not to the bottom-right.
// Root causes, both in the shared machinery: (1) the
// ID-scoped cap `#bb-modal { max-width: min(56rem, 94vw) }`
// beat `dialog.maximized`'s 96vw width on specificity, so
// the dialog stopped at 56rem; (2) after any manual resize,
// the inline width/height left behind beat the class too.
// The fix writes inline max-width/max-height on maximise
// (inline beats ID rules) and saves/restores the full prior
// inline geometry. The BB modal body also fills the
// maximised dialog now (it was capped at 24rem).
//
// Run: node frontend/tests/v051-modal-maximize.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v051max-"));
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

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);

  const rectOf = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      left: r.left, top: r.top, width: r.width, height: r.height,
      right: r.right, bottom: r.bottom,
      iw: window.innerWidth, ih: window.innerHeight,
      maximized: el.classList.contains("maximized"),
    };
  }, sel);
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const assertMaximized = async (sel, label) => {
    const r = await rectOf(sel);
    check(`${label}: maximized class set`, !!r && r.maximized, JSON.stringify(r));
    if (!r) return;
    check(`${label}: left edge at 2vw`, near(r.left / r.iw, 0.02, 0.01), `left=${Math.round(r.left)} iw=${r.iw}`);
    check(`${label}: width 96vw (not capped at 56rem)`, near(r.width / r.iw, 0.96, 0.01), `width=${Math.round(r.width)} iw=${r.iw}`);
    check(`${label}: right edge at 98vw`, near(r.right / r.iw, 0.98, 0.01), `right=${Math.round(r.right)}`);
    check(`${label}: top edge at 4vh`, near(r.top / r.ih, 0.04, 0.015), `top=${Math.round(r.top)} ih=${r.ih}`);
    check(`${label}: height 92vh`, near(r.height / r.ih, 0.92, 0.015), `height=${Math.round(r.height)} ih=${r.ih}`);
    check(`${label}: bottom edge at 96vh`, near(r.bottom / r.ih, 0.96, 0.015), `bottom=${Math.round(r.bottom)}`);
  };
  const dblTitle = async (sel) => {
    const box = await page.evaluate((s) => {
      const t = document.querySelector(s);
      const r = t.getBoundingClientRect();
      return { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 };
    }, sel);
    await page.mouse.click(box.x, box.y, { count: 2 });
    await sleep(350);
  };

  // --- ButtonBoard folder modal --------------------------------
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  const folderTile = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll("[data-bb-tile]")];
    const folder = tiles.find((t) => t.querySelector(".bb-btn-count, .bb-folder") || /items/.test(t.textContent ?? ""));
    const t = folder ?? tiles[0];
    const r = t.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(folderTile.x, folderTile.y);
  await page.waitForFunction(() => document.getElementById("bb-modal")?.open === true, { timeout: 5000 }).catch(() => {});
  check("BB folder modal opened", await page.evaluate(() => document.getElementById("bb-modal")?.open === true));
  const before = await rectOf("#bb-modal");
  check("BB modal starts at its normal size", !!before && before.width < before.iw * 0.6, JSON.stringify(before));

  await dblTitle("#bb-modal-title");
  await assertMaximized("#bb-modal", "BB modal maximized");
  const bodyFill = await page.evaluate(() => {
    const dlg = document.getElementById("bb-modal").getBoundingClientRect();
    const head = document.querySelector(".bb-modal-head").getBoundingClientRect();
    const body = document.querySelector(".bb-modal-body").getBoundingClientRect();
    return { dlgH: Math.round(dlg.height), headH: Math.round(head.height), bodyH: Math.round(body.height), bodyBottomGap: Math.round(dlg.bottom - body.bottom) };
  });
  check("BB modal body fills the maximised dialog", bodyFill.bodyBottomGap <= 2 && bodyFill.bodyH > bodyFill.dlgH - bodyFill.headH - 4, JSON.stringify(bodyFill));

  await dblTitle("#bb-modal-title");
  const restored = await rectOf("#bb-modal");
  check("BB modal restored to prior geometry",
    !!restored && !restored.maximized && near(restored.width, before.width, 2) && near(restored.height, before.height, 2) && near(restored.left, before.left, 2) && near(restored.top, before.top, 2),
    `before=${JSON.stringify(before)} after=${JSON.stringify(restored)}`);

  // --- Maximize AFTER a manual resize (the inline-size clamp) --
  const grip = await page.evaluate(() => {
    const g = document.querySelector("#bb-modal .ad4-resize-handle");
    if (!g) return null;
    const r = g.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  check("BB modal resize grip present", !!grip);
  if (grip) {
    await page.mouse.move(grip.x, grip.y);
    await page.mouse.down();
    await page.mouse.move(grip.x + 160, grip.y + 90, { steps: 8 });
    await page.mouse.up();
    await sleep(300);
    const resized = await rectOf("#bb-modal");
    check("manual resize grew the modal", !!resized && resized.width > before.width + 50, JSON.stringify(resized));
    await dblTitle("#bb-modal-title");
    await assertMaximized("#bb-modal", "BB modal maximized after resize");
    await dblTitle("#bb-modal-title");
    const back = await rectOf("#bb-modal");
    check("restore returns the RESIZED geometry", !!back && near(back.width, resized.width, 3) && near(back.height, resized.height, 3),
      `resized=${JSON.stringify(resized)} back=${JSON.stringify(back)}`);
  }
  await page.keyboard.press("Escape");
  await sleep(200);

  // --- A generic dialog (kanban card modal) ---------------------
  await page.goto(`${BASE}/kanban`, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.querySelector(".kanban-card .kanban-card-body")?.click());
  await page.waitForFunction(() => document.getElementById("modal")?.open === true, { timeout: 5000 }).catch(() => {});
  check("kanban card modal opened", await page.evaluate(() => document.getElementById("modal")?.open === true));
  const kBefore = await rectOf("#modal");
  await dblTitle("#modal .modal-title");
  await assertMaximized("#modal", "kanban modal maximized");
  await dblTitle("#modal .modal-title");
  const kBack = await rectOf("#modal");
  check("kanban modal restored", !!kBack && !kBack.maximized && near(kBack.width, kBefore.width, 2) && near(kBack.height, kBefore.height, 2),
    `before=${JSON.stringify(kBefore)} after=${JSON.stringify(kBack)}`);
} finally {
  await browser?.close();
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "v051-modal-maximize: all passed" : `v051-modal-maximize: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


