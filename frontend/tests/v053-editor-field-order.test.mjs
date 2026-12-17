
// v0.0.53 (item 3) — node editor: Hashtags above Icon.
//
// Figa: "in the url edit modal, can you move the entire
// section of Hashtags to be above the Icon (optional)
// section? Its good to see hash tags early on." The site
// node editor (admin.rs) had Hashtags far below the icon
// picker; the My Bookmarks editor already had it above.
// This suite opens the editor from two entry points (the
// left-nav pencil cluster and the Manage tree editor),
// asserts the hashtags input precedes the icon picker in
// DOM order AND visually (its box sits above the picker's),
// and that both fields still save (a tag typed in the
// moved field + an icon pick round-trip through Save).
//
// Run: node frontend/tests/v053-editor-field-order.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v053-order-"));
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

  // Hover a row, wait for ITS cluster, click the button.
  async function clusterClick(rowSel, btnSel) {
    const box = await ev((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + 40, y: r.y + r.height / 2 };
    }, rowSel);
    await sleep(150);
    await page.mouse.move(box.x, box.y);
    await page.waitForFunction((rs, bs) => {
      const row = document.querySelector(rs);
      const c = document.querySelector(".sidenav-actions.open");
      if (!row || !c || !c.querySelector(bs)) return false;
      const rr = row.getBoundingClientRect();
      const cr = c.getBoundingClientRect();
      const cy = cr.y + cr.height / 2;
      return cy >= rr.y - 6 && cy <= rr.bottom + 6;
    }, { timeout: 4000 }, rowSel, btnSel);
    const btn = await ev((s) => {
      const r = document.querySelector(`.sidenav-actions.open ${s}`).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, btnSel);
    await page.mouse.move(btn.x, btn.y, { steps: 8 });
    await page.mouse.click(btn.x, btn.y);
    await sleep(400);
  }

  // The order assertion, shared by both entry points:
  // hashtags input before the icon picker in DOM order,
  // and its box physically above the picker's box.
  async function assertOrder(where) {
    await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 6000 });
    await sleep(200);
    const m = await ev(() => {
      const form = document.querySelector("#modal form[data-node-form]");
      const tags = form.querySelector('input[name="tags"]');
      const picker = form.querySelector(".icon-picker, .icon-picker-grid, [data-icon-picker], input[name='icon']");
      const pickerRoot = picker?.closest("fieldset, div, label") ?? picker;
      if (!tags || !pickerRoot) return null;
      const tr = tags.getBoundingClientRect();
      const pr = pickerRoot.getBoundingClientRect();
      return {
        domBefore: !!(tags.compareDocumentPosition(pickerRoot) & Node.DOCUMENT_POSITION_FOLLOWING),
        above: tr.bottom <= pr.top + 2,
        tagsTop: Math.round(tr.top), pickerTop: Math.round(pr.top),
      };
    });
    check(`${where}: hashtags input precedes the icon picker in DOM order`, m?.domBefore === true, JSON.stringify(m));
    check(`${where}: hashtags box sits above the icon picker`, m?.above === true, JSON.stringify(m));
  }

  // --- entry point 1: left-nav pencil on a seeded URL row ---
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  // Open the Docs folder's flyout by hovering, then pencil a child.
  const docsBox = await ev(() => {
    const a = [...document.querySelectorAll(".tree-row")].find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Docs");
    if (!a) return null;
    const r = a.getBoundingClientRect();
    return { x: r.x + 40, y: r.y + r.height / 2 };
  });
  check("Docs row found in the sidebar", !!docsBox);
  await page.mouse.move(docsBox.x, docsBox.y);
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(300);
  await clusterClick('.tree-flyout.open .tree-row:has(> a[href*="rust-lang"])', ".nav-edit");
  await assertOrder("nav pencil editor");

  // Both fields still save from the moved layout: add a tag
  // and pick an icon, save, reopen, verify both stuck.
  await page.click('#modal input[name="tags"]', { clickCount: 3 });
  await page.type('#modal input[name="tags"]', "#ordertest");
  const picked = await ev(() => {
    const btn = document.querySelector("#modal .icon-picker-item[data-icon='star'], #modal .icon-picker-item:not(.icon-picker-none)");
    if (!btn) return false;
    btn.scrollIntoView({ block: "center" });
    btn.click();
    return true;
  });
  check("an icon can be picked in the editor", picked === true);
  await sleep(200);
  await page.click('#modal form[data-node-form] button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 6000 }).catch(() => {});
  await sleep(600);
  // Reopen the same item and read the fields back.
  const docsBox2 = await ev(() => {
    const a = [...document.querySelectorAll(".tree-row")].find((r) => r.querySelector(".tree-label")?.textContent?.trim() === "Docs");
    if (!a) return null;
    const r = a.getBoundingClientRect();
    return { x: r.x + 40, y: r.y + r.height / 2 };
  });
  await page.mouse.move(docsBox2.x, docsBox2.y);
  await page.waitForSelector(".tree-flyout.open", { timeout: 4000 }).catch(() => {});
  await sleep(300);
  await clusterClick('.tree-flyout.open .tree-row:has(> a[href*="rust-lang"])', ".nav-edit");
  await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 6000 });
  const back = await ev(() => {
    const form = document.querySelector("#modal form[data-node-form]");
    const tags = form.querySelector('input[name="tags"]')?.value ?? "";
    const sel = form.querySelector(".icon-picker-item.selected, .icon-picker-item[aria-checked='true'], .icon-picker-item.active");
    return { tags, iconSel: sel?.dataset.icon ?? sel?.getAttribute("data-icon") ?? "" };
  });
  check("saved tag round-trips through the moved field", /ordertest/.test(back.tags), JSON.stringify(back));
  check("picked icon round-trips", back.iconSel !== "" && back.iconSel !== "folder", JSON.stringify(back));
  await page.keyboard.press("Escape");
  await sleep(300);

  // --- entry point 2: Manage tree editor ---
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  async function clickCenter(sel) {
    const box = await ev((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    if (!box) return false;
    await page.mouse.move(box.x, box.y, { steps: 5 });
    await page.mouse.click(box.x, box.y);
    await sleep(500);
    return true;
  }
  const manageOpened = await clickCenter('#tree button[hx-get^="/admin/nodes/new"]');
  check("Manage tree add button found", manageOpened === true);
  await assertOrder("Manage editor");
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


