// v0.0.54 — item 2 reproduction / verification record.
// Asserts the FIXED state; run BEFORE the fix it FAILS (that
// failure IS the reproduction), run AFTER it it passes.
//
// (a) ONE POPUP: hovering a parent row (Docs) opens ONLY the
//     .tree-flyout — no portaled .sidenav-actions cluster for
//     the parent row — and the flyout carries a grouped action
//     row at its TOP (Edit / Add inside / Clone), then the
//     child rows. The flyout sits right of the row with no
//     cluster slot in between. Clicking the action row's
//     pencil opens the Docs editor.
// (b) EYE BACK IN-ROW: hovering a webapp row (Button Board)
//     shows the visibility eye directly inside its .app-item
//     (no .sidenav-actions wrapper, no portaled cluster), its
//     right edge clear of the sidebar scrollbar gutter, and
//     scrolling the sidebar moves the eye WITH its row.
// (b3) the in-row eye never covers the label text (the label
//     text range ends left of the eye's left edge, checked
//     with the real mouse on Button Board and synthetically
//     on the first five app rows).
//
// Run: node frontend/tests/v054-repro.test.mjs
// Evidence (measurements + screenshots): ~/workspace/ad4-054-parent/verify-054/
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const OUT = join(homedir(), "workspace/ad4-054-parent/verify-054");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v054-repro-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${BASE}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}
const evidence = {};

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  async function login(user, pass) {
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
      const form = await page.waitForSelector('input[name="username"]', { timeout: 8000 }).catch(() => null);
      if (!form) continue;
      await page.type('input[name="username"]', user);
      await page.type('input[name="password"]', pass);
      await Promise.all([
        page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
        page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
      ]);
      await sleep(500);
      const who = await page.evaluate(() => document.querySelector(".side-user .who, .user-menu .who")?.textContent?.trim() ?? "");
      if (who === user) return;
    }
    throw new Error(`login failed for ${user}`);
  }
  await login("admin", "admin");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("left nav mode", await ev(() => document.body.classList.contains("nav-left")));

  let mx = 800, my = 500;
  async function moveTo(x, y) { mx = x; my = y; await page.mouse.move(x, y); }
  async function slowMove(to, { steps = 12, pause = 90 } = {}) {
    const fx = mx, fy = my;
    for (let i = 1; i <= steps; i++) {
      await moveTo(fx + (to.x - fx) * (i / steps), fy + (to.y - fy) * (i / steps));
      await sleep(pause);
    }
  }
  async function rowCenter(scope, title) {
    return ev((sc, t) => {
      const rows = [...document.querySelectorAll(`${sc} .tree-row, ${sc} .app-item`)];
      const row = rows.find((r) => r.querySelector(".tree-label, .side-label")?.textContent?.trim() === t);
      if (!row) return null;
      row.scrollIntoView({ block: "center" });
      const r = row.getBoundingClientRect();
      return { x: r.x + Math.min(60, r.width / 2), y: r.y + r.height / 2, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }, scope, title);
  }

  // ================= (a) one popup on a parent row =================
  const docs = await rowCenter("#sidebar", "Docs");
  check("(a) Docs row found", !!docs);
  await slowMove({ x: docs.x, y: docs.y }, { steps: 10, pause: 60 });
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(600);
  const onePopup = await ev(() => {
    const row = [...document.querySelectorAll("#sidebar .tree-row")].find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Docs");
    const c = document.querySelector(".sidenav-actions.open");
    const f = document.querySelector(".tree-flyout.open");
    if (!row || !f) return null;
    const rr = row.getBoundingClientRect(), fr = f.getBoundingClientRect();
    const ar = f.querySelector(".tree-flyout-actions");
    const arRect = ar?.getBoundingClientRect();
    const listRect = f.querySelector(".tree-flyout-list")?.getBoundingClientRect();
    return {
      rowRight: rr.right,
      clusterOpen: !!c,
      flyoutLeft: fr.left,
      flyoutGap: fr.left - rr.right,
      actionRow: ar ? {
        top: arRect.top, bottom: arRect.bottom,
        buttons: [...ar.querySelectorAll("button")].map((b) => b.className),
        aboveList: !!listRect && arRect.bottom <= listRect.top + 1,
      } : null,
    };
  });
  evidence.onePopup = onePopup;
  console.log("  (a) geometry:", JSON.stringify(onePopup));
  check("(a) no portaled cluster for the parent row", !!onePopup && onePopup.clusterOpen === false, JSON.stringify(onePopup));
  check("(a) flyout sits right of the row with no cluster slot", !!onePopup && onePopup.flyoutGap >= 4 && onePopup.flyoutGap <= 16, JSON.stringify(onePopup));
  check("(a) flyout carries an action row at its top (pencil/add/clone, above the child list)", !!onePopup && !!onePopup.actionRow && onePopup.actionRow.aboveList
    && JSON.stringify(onePopup.actionRow.buttons) === JSON.stringify(["nav-edit", "nav-add", "nav-clone"]), JSON.stringify(onePopup));
  await page.screenshot({ path: join(OUT, "after-a-one-popup.png") });

  // Click the action row's pencil: the Docs editor must open.
  const pencil = await ev(() => {
    const b = document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-edit");
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check("(a) action-row pencil found", !!pencil);
  if (pencil) {
    await slowMove(pencil, { steps: 14, pause: 90 });
    await page.mouse.click(pencil.x, pencil.y);
    await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 5000 }).catch(() => {});
    const editorTitle = await ev(() => document.querySelector('#modal input[name="title"]')?.value ?? "");
    check("(a) action-row pencil opens the Docs editor", editorTitle === "Docs", editorTitle);
    await page.keyboard.press("Escape");
    await sleep(400);
    check("(a) flyout still open after the editor closes (launch pin)", await ev(() => !!document.querySelector(".tree-flyout.open")));
  }

  // ================= (b) eye back in-row =================
  await moveTo(800, 500);
  await sleep(1200);
  const bb = await rowCenter("#sidebar", "Button Board");
  check("(b) Button Board app row found", !!bb);
  await slowMove({ x: bb.x, y: bb.y }, { steps: 10, pause: 60 });
  await sleep(500);
  const eyeGeom = await ev(() => {
    const nav = document.querySelector(".side-nav");
    const item = [...document.querySelectorAll(".side-apps .app-item")].find((r) => r.querySelector(".side-label")?.textContent?.trim() === "Button Board");
    const eye = item?.querySelector(":scope > .nav-vis");
    const c = document.querySelector(".sidenav-actions.open");
    if (!nav || !item || !eye) return null;
    const nr = nav.getBoundingClientRect();
    const er = eye.getBoundingClientRect();
    const ir = item.getBoundingClientRect();
    const scrollbarWidth = nav.offsetWidth - nav.clientWidth;
    const gutterLeft = nr.left + nav.clientWidth;
    const cs = getComputedStyle(eye);
    return {
      eyeInAppItem: true,
      eyeVisible: cs.visibility === "visible",
      eyeRight: er.right, gutterLeft,
      eyeClearOfGutter: er.right <= gutterLeft,
      eyeInsideRow: er.left >= ir.left && er.right <= ir.right,
      clusterOpen: !!c,
      scrollbarWidth,
    };
  });
  evidence.eyeGeom = eyeGeom;
  console.log("  (b) geometry:", JSON.stringify(eyeGeom));
  check("(b) eye is a direct child of its .app-item (no cluster wrapper)", !!eyeGeom && eyeGeom.eyeInAppItem === true, JSON.stringify(eyeGeom));
  check("(b) no portaled cluster while hovering the webapp row", !!eyeGeom && eyeGeom.clusterOpen === false, JSON.stringify(eyeGeom));
  check("(b) eye is revealed on row hover", !!eyeGeom && eyeGeom.eyeVisible === true, JSON.stringify(eyeGeom));
  check("(b) eye's right edge sits left of the scrollbar gutter", !!eyeGeom && eyeGeom.eyeClearOfGutter === true, JSON.stringify(eyeGeom));
  check("(b) eye stays inside its row", !!eyeGeom && eyeGeom.eyeInsideRow === true, JSON.stringify(eyeGeom));
  await page.screenshot({ path: join(OUT, "after-b-eye-in-row.png") });

  // (b2) the in-row eye scrolls WITH its row: shrink the viewport
  // so the sidebar actually overflows (at 1000px tall the whole
  // nav fits and there is nothing to scroll), re-hover the row,
  // then scroll the nav and compare the eye's travel to the row's.
  await page.setViewport({ width: 1600, height: 500 });
  await sleep(500);
  const bb2 = await rowCenter("#sidebar", "Button Board");
  check("(b2) Button Board row found at short height", !!bb2);
  if (bb2) {
    await slowMove({ x: bb2.x, y: bb2.y }, { steps: 10, pause: 60 });
    await sleep(500);
  }
  const scrollProof = await ev(async () => {
    const nav = document.querySelector(".side-nav");
    const item = [...document.querySelectorAll(".side-apps .app-item")].find((r) => r.querySelector(".side-label")?.textContent?.trim() === "Button Board");
    const eye = item?.querySelector(":scope > .nav-vis");
    if (!nav || !item || !eye) return null;
    const rowBefore = item.getBoundingClientRect().top;
    const eyeBefore = eye.getBoundingClientRect().top;
    const scrollable = nav.scrollHeight - nav.clientHeight;
    nav.scrollTop += 120;
    await new Promise((r) => setTimeout(r, 300));
    const rowAfter = item.getBoundingClientRect().top;
    const eyeAfter = eye.getBoundingClientRect().top;
    return {
      scrollable,
      rowMoved: rowBefore - rowAfter, eyeMoved: eyeBefore - eyeAfter,
      eyeTracksRow: Math.abs((rowBefore - rowAfter) - (eyeBefore - eyeAfter)) < 2,
    };
  });
  evidence.scrollProof = scrollProof;
  console.log("  (b2) scroll:", JSON.stringify(scrollProof));
  check("(b2) sidebar overflows at short height", !!scrollProof && scrollProof.scrollable > 120, JSON.stringify(scrollProof));
  check("(b2) eye moves with its row when the sidebar scrolls", !!scrollProof && scrollProof.eyeTracksRow === true && scrollProof.rowMoved > 50, JSON.stringify(scrollProof));
  await page.screenshot({ path: join(OUT, "after-b2-scrolled.png") });

  // (b3) the in-row eye never covers label text: hover each
  // of the first app rows in turn with the REAL mouse and
  // compare the eye's rect with the label TEXT's range rect
  // (not the row box — the text is what the eye must not
  // cover). The eye sits at the row's right edge; the label
  // is ellipsised before it. The text lives inside
  // .side-label, so the range is taken from that span's
  // text node.
  await page.setViewport({ width: 1600, height: 1000 });
  await sleep(500);
  const eyeLabel = [];
  const appLabels = await ev(() =>
    [...document.querySelectorAll(".side-apps .app-item")].slice(0, 5)
      .map((i) => i.querySelector(".side-label")?.textContent?.trim() ?? "?"));
  for (const label of appLabels) {
    const pt = await rowCenter("#sidebar", label);
    if (!pt) { eyeLabel.push({ label, ok: false, why: "row not found" }); continue; }
    await slowMove({ x: pt.x, y: pt.y }, { steps: 8, pause: 60 });
    await sleep(400);
    const m = await ev((lab) => {
      const item = [...document.querySelectorAll(".side-apps .app-item")].find((r) => r.querySelector(".side-label")?.textContent?.trim() === lab);
      const eye = item?.querySelector(":scope > .nav-vis");
      const span = item?.querySelector(".side-label");
      const textNode = span ? [...span.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()) : null;
      if (!item || !eye || !textNode) return null;
      const range = document.createRange();
      range.selectNodeContents(textNode);
      const tr = range.getBoundingClientRect();
      const er = eye.getBoundingClientRect();
      return { textRight: Math.round(tr.right), eyeLeft: Math.round(er.left),
        eyeVisible: getComputedStyle(eye).visibility === "visible",
        ok: getComputedStyle(eye).visibility === "visible" && er.left >= tr.right - 1 };
    }, label);
    eyeLabel.push({ label, ...(m ?? { ok: false, why: "measure null" }) });
  }
  evidence.eyeLabel = eyeLabel;
  console.log("  (b3) eye-vs-label:", JSON.stringify(eyeLabel));
  check("(b3) eye never covers label text on app rows", eyeLabel.length > 0 && eyeLabel.every((x) => x.ok === true), JSON.stringify(eyeLabel));
} catch (err) {
  console.error("ERROR", err);
  failed++;
} finally {
  writeFileSync(join(OUT, "v054-repro-result.json"), JSON.stringify(evidence, null, 2));
  if (browser) await browser.close().catch(() => {});
  server.kill();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
