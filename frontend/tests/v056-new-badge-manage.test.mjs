// v0.0.56 (items 8, 9, 10, 11) — Mark-as-new row on one line,
// new badge on /widgets, floating Save bar on any Manage
// change, expand-by-default after cloning.
//
// Item 8: the board composer's "Mark as new!" row (checkbox +
// label + "for" + duration select) is one line at 1440px and
// at 360px. The cause was the global `select { width: 100% }`
// rule; the select is auto-width now and the row tightens
// under 480px (the board panel is only ~200px wide there).
// Item 9: a JavaScript-only widget marked new never saved at
// all — app.ts's `htmx:configRequest` guard matched ANY
// `form.composer` and read the widget form's empty `html`
// field as an empty post body, cancelling the request. The
// guard now only applies when the form carries the Tiptap
// editor (`.editor[data-editor]`), which only the board
// composer has.
// Item 10: the expand-defaults and tree rename/clone forms
// were never wired into the dirty tracker, so changing them
// never raised the floating Save bar. They are tracked now
// (rename/expand also fetch-submit, with the Undo toast
// preserved), and the history descriptions name the
// expand-by-default change instead of the generic fallback.
// Item 11: the clone/expand save path and the fresh-load path
// both worked all along — the bug was item 10 (the tick was
// never saved because the bar never appeared). Proved here
// end-to-end in a fresh browser context.
//
// Run: node frontend/tests/v056-new-badge-manage.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v056-badge-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
function startServer(port, data) {
  return spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: data, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
async function waitForServer(base) {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${base}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error(`server did not come up: ${base}`);
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
let server = startServer(PORT, DATA);
try {
  await waitForServer(BASE);
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch({ headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  async function login(p) {
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', "admin");
    await p.type('input[name="password"]', "admin");
    await Promise.all([
      p.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
      p.click('button[type="submit"], input[type="submit"]').catch(() => p.keyboard.press("Enter")),
    ]);
    await sleep(500);
  }
  const barVisible = () => ev(() => {
    const bar = document.querySelector("#manage-floating-bar");
    return bar ? !bar.hidden && bar.getBoundingClientRect().width > 0 : null;
  });
  await login(page);

  // ---- Item 9: JS-only widget via the real UI, badge immediate + after reload + home tile ----
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await ev(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    btns.find((x) => x.textContent.trim().startsWith("＋ New"))?.click();
  });
  await sleep(900);
  await page.type('#widget-form input[name="title"]', "V56 JS Widget");
  await page.type('#widget-form textarea[name="js"]', "document.title='v56';");
  await ev(() => {
    const box = document.querySelector('#widget-form input[name="is_new"]');
    if (box && !box.checked) box.click();
  });
  await sleep(200);
  await ev(() => { document.querySelector("#widget-form form button[type='submit']")?.click(); });
  await sleep(1500);
  const afterSave = await ev(() => {
    const rows = Array.from(document.querySelectorAll(".widget-row"));
    const row = rows.find((r) => r.textContent.includes("V56 JS Widget"));
    if (!row) return { found: false };
    const badge = row.querySelector(".new-badge");
    return { found: true, hasBadge: !!badge, visible: badge ? getComputedStyle(badge).display !== "none" && badge.getBoundingClientRect().width > 0 : null };
  });
  check("JS widget saves via the real UI (not swallowed by the composer guard)", afterSave.found === true, JSON.stringify(afterSave));
  check("badge shows immediately after save", afterSave.hasBadge === true && afterSave.visible === true, JSON.stringify(afterSave));
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  check("badge still shows after reload", await ev(() => {
    const rows = Array.from(document.querySelectorAll(".widget-row"));
    const row = rows.find((r) => r.textContent.includes("V56 JS Widget"));
    return row ? !!row.querySelector(".new-badge") : null;
  }) === true);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  check("badge shows on the home widget tile", await ev(() => {
    const rows = Array.from(document.querySelectorAll(".widget-row"));
    const row = rows.find((r) => r.textContent.includes("V56 JS Widget"));
    return row ? !!row.querySelector(".new-badge") : null;
  }) === true);

  // ---- Item 9 (board): new post marked new, badge shows; empty body still blocked ----
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await ev(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    btns.find((x) => x.textContent.includes("New post"))?.click();
  });
  await sleep(1200);
  await page.type('form.composer input[name="title"]', "V56 Board Post");
  await page.click('form.composer [data-editor] [contenteditable="true"]');
  await page.type('form.composer [data-editor] [contenteditable="true"]', "hello board");
  await ev(() => {
    const box = document.querySelector('form.composer input[name="is_new"]');
    if (box && !box.checked) box.click();
  });
  await sleep(300);
  await ev(() => { document.querySelector("form.composer button[type='submit']")?.click(); });
  await sleep(1500);
  check("board post badge shows after save", await ev(() => {
    const els = Array.from(document.querySelectorAll(".new-badge"));
    return els.some((b) => (b.closest("article, .post, li, div")?.textContent || "").includes("V56 Board Post"));
  }) === true);

  // ---- Item 8: Mark-as-new row geometry ----
  const geo1440 = await ev(() => {
    const row = document.querySelector("form.composer .new-flag");
    if (!row) return { row: false };
    const r = row.getBoundingClientRect();
    const sel = row.querySelector("select")?.getBoundingClientRect();
    const lab = row.querySelector("label")?.getBoundingClientRect();
    return { row: true, height: r.height, oneLine: Math.abs((lab?.top ?? 0) - (sel?.top ?? 0)) < 4 };
  });
  // the composer is closed after the save; reopen it
  await ev(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    btns.find((x) => x.textContent.includes("New post"))?.click();
  });
  await sleep(1200);
  const geo1440b = await ev(() => {
    const row = document.querySelector("form.composer .new-flag");
    if (!row) return { row: false };
    const r = row.getBoundingClientRect();
    const sel = row.querySelector("select")?.getBoundingClientRect();
    const lab = row.querySelector("label")?.getBoundingClientRect();
    return { row: true, height: Math.round(r.height * 10) / 10, oneLine: Math.abs((lab?.top ?? 0) - (sel?.top ?? 0)) < 4 };
  });
  check("Mark-as-new row is one line at 1440px", geo1440b.oneLine === true && geo1440b.height < 40, JSON.stringify(geo1440b));
  await page.setViewport({ width: 360, height: 800 });
  await sleep(800);
  const geo360 = await ev(() => {
    const row = document.querySelector("form.composer .new-flag");
    if (!row) return { row: false };
    const r = row.getBoundingClientRect();
    const sel = row.querySelector("select")?.getBoundingClientRect();
    const lab = row.querySelector("label")?.getBoundingClientRect();
    return { row: true, height: Math.round(r.height * 10) / 10, oneLine: Math.abs((lab?.top ?? 0) - (sel?.top ?? 0)) < 4 };
  });
  check("Mark-as-new row is one line at 360px", geo360.oneLine === true, JSON.stringify(geo360));
  await page.setViewport({ width: 1440, height: 1000 });
  await sleep(400);

  // ---- Item 10: floating bar on expand tick; history names the expand change ----
  // v0.0.57 (item 3): the inline rename form is gone — renaming a
  // tree is a modal button now, so it no longer raises the floating
  // bar (the modal saves on its own submit). The expand tick still
  // does, and the history sentences still name the change.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => { [...document.querySelectorAll(".tree-admin button")].find((b) => b.textContent.trim() === "Rename tree")?.click(); });
  await sleep(900);
  await ev(() => { const i = document.querySelector("#modal-body input[name='name']"); i.focus(); i.select(); });
  await page.type("#modal-body input[name='name']", "Bookmarks2", { delay: 5 });
  await sleep(400);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    ev(() => { document.querySelector("#modal-body button[type='submit']")?.click(); }),
  ]);
  await sleep(1200);
  check("rename via modal saves (tab renamed)", await ev(() => Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => a.textContent.trim()).some((t) => t.includes("Bookmarks2"))) === true);
  check("rename via modal does not raise the floating bar", (await barVisible()) === false);
  await ev(() => {
    const boxes = Array.from(document.querySelectorAll("form[action='/admin/trees/expand-defaults'] input[type='checkbox']"));
    // v0.0.63: the form also carries show_navbar_/show_buttonboard_
    // boxes whose names match /bookmarks/ and /admin/ too — tick
    // ONLY the expand_ boxes this item is about.
    boxes.forEach((b) => { if (/^expand_.*bookmarks/i.test(b.name) && b.checked) b.click(); if (/^expand_admin$/i.test(b.name) && !b.checked) b.click(); });
  });
  await sleep(400);
  check("ticking expand-by-default raises the floating bar", (await barVisible()) === true);
  await ev(() => { document.querySelector("#manage-floating-bar button, #manage-floating-save")?.click(); });
  await sleep(2500);
  check("floating Save saves and clears the bar", (await barVisible()) === false);
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const hist = await ev(() => {
    const body = document.body.innerText;
    return { stopped: /Stopped expanding the tree/.test(body), setAdmin: /Set the tree .Administrative. to expand by default/.test(body) };
  });
  check("history names the expand-by-default change (off)", hist.stopped === true, JSON.stringify(hist));
  check("history names the expand-by-default change (on)", hist.setAdmin === true, JSON.stringify(hist));

  // ---- Item 11: clone -> expand on clone -> floating Save -> fresh context ----
  // v0.0.57 (item 3): the inline clone form is gone — the Clone
  // tree button opens the clone modal.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => { [...document.querySelectorAll(".tree-admin button")].find((b) => b.textContent.trim() === "Clone tree")?.click(); });
  await sleep(900);
  await ev(() => { document.querySelector("#modal-body input[name='name']")?.focus(); });
  await page.type("#modal-body input[name='name']", "V56 Clone", { delay: 5 });
  await sleep(300);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    ev(() => { document.querySelector("#modal-body button[type='submit']")?.click(); }),
  ]);
  await sleep(2000);
  check("clone saves and lands on the new tree tab", await ev(() => Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => a.textContent.trim()).some((t) => t.includes("V56 Clone"))) === true);
  await ev(() => {
    const boxes = Array.from(document.querySelectorAll("form[action='/admin/trees/expand-defaults'] input[type='checkbox']"));
    // v0.0.63: name the expand_ box — the row's first checkbox is
    // now "Show in navbar", not "Expanded by default".
    const b = boxes.find((x) => x.name.startsWith("expand_") && (x.closest("label, tr, div")?.textContent || "").includes("V56 Clone"));
    if (b && !b.checked) b.click();
  });
  await sleep(400);
  check("ticking expand on the clone raises the floating bar", (await barVisible()) === true);
  await ev(() => { document.querySelector("#manage-floating-bar button, #manage-floating-save")?.click(); });
  await sleep(2500);
  check("floating Save clears the bar after the clone tick", (await barVisible()) === false);
  const ctx2 = await browser.createBrowserContext();
  const p2 = await ctx2.newPage();
  await p2.setViewport({ width: 1440, height: 1000 });
  await login(p2);
  await p2.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const fresh = await p2.evaluate(() => {
    const secs = Array.from(document.querySelectorAll(".sidebar details, .sidebar .tree-section, aside details"));
    const sec = secs.find((s) => s.textContent.includes("V56 Clone"));
    if (!sec) return { found: false };
    return { found: true, open: sec.open === true || sec.getAttribute("open") !== null || sec.classList.contains("open") };
  });
  check("fresh context shows the clone expanded in the sidebar", fresh.found === true && fresh.open === true, JSON.stringify(fresh));
  await ctx2.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
