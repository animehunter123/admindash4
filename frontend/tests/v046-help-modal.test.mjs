
// admindash4 v0.0.46 (items 5 + 6) — the visitor help button and
// the "Welcome to admindash4" modal.
//
// Item 5 (as of v0.0.49, item 4): hover is SIMPLIFIED — no
// conic ring, no halo, no spin at all. The v0.0.46 @property
// ring, v0.0.47 ::before disc and v0.0.48 .help-fab-halo all
// painted the face unevenly in Figa's real browser, so the
// assertions below now check the opposite truth: no halo
// element exists and the hover fill is a plain solid accent.
// (Pixel uniformity proof is the v048 suite's job; the 3 s
// tooltip timing has its own v047 suite.)
//
// Item 6: the help modal joins the shared modal machinery —
// (a) DRAGGABLE by its header (its h1 now carries .modal-title,
//     the delegated drag handle every other modal uses) and
//     RESIZABLE via the shared .ad4-resize-handle grip;
// (b) clicks INSIDE the box never close it — paragraph, video,
//     and the dialog's own padding (whose click target IS the
//     dialog element, the exact leak) — while a true backdrop
//     click and Escape still close it. The padding-click case is
//     also asserted on a normal #modal form dialog, since the
//     fix lives in the shared backdrop handler.
//
// Run: node frontend/tests/v046-help-modal.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v046help-"));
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
  await page.setViewport({ width: 1440, height: 900 });
  // Anonymous on the homepage: the only place the fab renders.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  // --- Item 5: the ring rotates on hover -------------------------
  const fab = await page.evaluate(() => {
    const el = document.querySelector(".help-fab");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  check("help fab renders for anon on home", !!fab);
  await page.mouse.move(fab.x, fab.y);
  await sleep(250);
  // v0.0.49: no halo, no animation; hover background is solid.
  const ring1 = await page.evaluate(() => {
    const el = document.querySelector(".help-fab");
    const cs = getComputedStyle(el);
    return { halo: !!document.querySelector(".help-fab-halo"), anim: cs.animationName, bg: cs.backgroundColor, transform: cs.transform };
  });
  check("v0.0.49: no halo element, no spin/glow animation on hover", ring1.halo === false && ring1.anim === "none", JSON.stringify(ring1));
  check("v0.0.49: hover fill is a solid (non-transparent) colour", ring1.bg !== "rgba(0, 0, 0, 0)" && ring1.bg !== "transparent", JSON.stringify(ring1));

  // --- Item 6: open the modal ------------------------------------
  await page.click(".help-fab");
  await sleep(600);
  const open1 = await page.evaluate(() => document.querySelector("#help-modal")?.open === true);
  check("help modal opens", open1);
  const box = () => page.evaluate(() => {
    const d = document.querySelector("#help-modal");
    const r = d.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });
  const before = await box();

  // Drag by the h1 header.
  const titlePt = await page.evaluate(() => {
    const h = document.querySelector("#help-modal h1");
    const r = h.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, hasClass: h.classList.contains("modal-title") };
  });
  check("help h1 carries .modal-title (shared drag handle)", titlePt.hasClass);
  await page.mouse.move(titlePt.x, titlePt.y);
  await page.mouse.down();
  await page.mouse.move(titlePt.x + 120, titlePt.y + 60, { steps: 12 });
  await page.mouse.up();
  await sleep(300);
  const afterDrag = await box();
  check("dragging the header MOVES the modal",
    Math.abs(afterDrag.left - before.left) > 60 && Math.abs(afterDrag.top - before.top) > 25,
    `(${before.left},${before.top}) -> (${afterDrag.left},${afterDrag.top})`);

  // Resize via the shared grip.
  const gripPt = await page.evaluate(() => {
    const g = document.querySelector("#help-modal .ad4-resize-handle");
    if (!g) return null;
    const r = g.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  check("shared resize grip present in help modal", !!gripPt);
  if (gripPt) {
    await page.mouse.move(gripPt.x, gripPt.y);
    await page.mouse.down();
    await page.mouse.move(gripPt.x + 130, gripPt.y + 70, { steps: 12 });
    await page.mouse.up();
    await sleep(300);
    const afterResize = await box();
    // The width grows until the modal's max-width (620 layout px
    // = 558 visual px at the 0.9 UI zoom) clamps it — growth in
    // both dimensions is the assertion, not the raw delta.
    check("dragging the grip RESIZES the modal",
      afterResize.width > afterDrag.width + 30 && afterResize.height > afterDrag.height + 30,
      `${Math.round(afterDrag.width)}x${Math.round(afterDrag.height)} -> ${Math.round(afterResize.width)}x${Math.round(afterResize.height)}`);
  }

  // Inside clicks must not close: paragraph, video, dialog padding.
  const paraPt = await page.evaluate(() => {
    const p = document.querySelector("#help-modal p");
    const r = p.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(paraPt.x, paraPt.y);
  await sleep(300);
  check("click on the paragraph keeps the modal open",
    await page.evaluate(() => document.querySelector("#help-modal")?.open === true));
  const videoPt = await page.evaluate(() => {
    const vEl = document.querySelector("#help-modal video");
    const r = vEl.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(videoPt.x, videoPt.y);
  await sleep(300);
  check("click on the video keeps the modal open",
    await page.evaluate(() => document.querySelector("#help-modal")?.open === true));
  // A point inside the box whose hit target IS the dialog itself
  // (padding / uncovered area) — the exact pre-fix leak.
  const padPt = await page.evaluate(() => {
    const d = document.querySelector("#help-modal");
    const r = d.getBoundingClientRect();
    for (let y = r.top + 4; y < r.bottom - 4; y += 6) {
      for (let x = r.left + 4; x < r.right - 4; x += 6) {
        if (document.elementFromPoint(x, y) === d) return { x, y };
      }
    }
    return null;
  });
  check("found an inside point that targets the dialog itself", !!padPt, JSON.stringify(padPt));
  if (padPt) {
    await page.mouse.click(padPt.x, padPt.y);
    await sleep(300);
    check("click on dialog padding (target = dialog) keeps the modal open",
      await page.evaluate(() => document.querySelector("#help-modal")?.open === true));
  }

  // Backdrop click closes.
  await page.mouse.click(12, 12);
  await sleep(300);
  check("backdrop click closes the modal",
    await page.evaluate(() => document.querySelector("#help-modal")?.open === false));

  // Reopen, Escape closes.
  await page.click(".help-fab");
  await sleep(500);
  check("modal reopens", await page.evaluate(() => document.querySelector("#help-modal")?.open === true));
  await page.keyboard.press("Escape");
  await sleep(300);
  check("Escape closes the modal",
    await page.evaluate(() => document.querySelector("#help-modal")?.open === false));

  // --- Shared fix on a normal modal (admin #modal form) ----------
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    document.querySelector('details[data-tree-id="bookmarks"]').querySelector(".nav-add")?.click();
  });
  await page.waitForSelector("#modal form", { timeout: 5000 });
  await sleep(500);
  const pad2 = await page.evaluate(() => {
    const d = document.querySelector("#modal");
    const r = d.getBoundingClientRect();
    for (let y = r.top + 4; y < r.bottom - 4; y += 6) {
      for (let x = r.left + 4; x < r.right - 4; x += 6) {
        if (document.elementFromPoint(x, y) === d) return { x, y };
      }
    }
    return null;
  });
  check("normal modal: found a dialog-target inside point", !!pad2, JSON.stringify(pad2));
  if (pad2) {
    await page.mouse.click(pad2.x, pad2.y);
    await sleep(300);
    check("normal modal: dialog-padding click keeps it open",
      await page.evaluate(() => document.querySelector("#modal")?.open === true));
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


