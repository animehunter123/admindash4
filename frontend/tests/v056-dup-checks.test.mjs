// v0.0.56 (item 1) — duplication checks: unique titles, red
// highlight, blocked creation, in every area.
//
// The rule is the same everywhere (model.rs `dup_norm`):
// trim + case-insensitive. Client-side the title input goes
// red (.field-error) with a message as you type, and the
// submit is stopped before htmx ever sees it; server-side
// the same rule is a 400 backstop, so a duplicate can never
// be persisted even via a direct API POST.
//
// Scopes: widget titles global; board post titles global;
// tree names global across the registry; folder names and
// URL names unique among siblings (same parent); URL values
// unique among siblings too (NOT tree-wide — the seed itself
// has http://url01 twice in different folders); RemoteShell
// labels global across saved commands; kanban board names
// global (duplicate CARD names are fine, never blocked).
// CopyPasta: no action — duplicates stay allowed there.
//
// Run: node frontend/tests/v056-dup-checks.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v056-dup-"));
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
  await login(page);

  // ---- Widgets: duplicate title (case-insensitive) red + blocked + 400 backstop ----
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await ev(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    btns.find((x) => x.textContent.trim().startsWith("＋ New"))?.click();
  });
  await sleep(900);
  await page.type('#widget-form input[name="title"]', "server time (calls /api/widget/time)");
  await sleep(300);
  const wDup = await ev(() => {
    const inp = document.querySelector('#widget-form input[name="title"]');
    return { fieldError: inp?.classList.contains("field-error"), err: document.querySelector("#widget-form .dup-error, #widget-form p.error")?.textContent?.trim() || null };
  });
  check("widget: duplicate title (case-insensitive) red + message", wDup.fieldError === true && !!wDup.err, JSON.stringify(wDup));
  const wCountBefore = await ev(() => document.querySelectorAll(".widget-row").length);
  await ev(() => { document.querySelector("#widget-form form button[type='submit']")?.click(); });
  await sleep(1200);
  const wAfter = await ev(() => ({ rows: document.querySelectorAll(".widget-row").length, formStillOpen: !!document.querySelector("#widget-form form") }));
  check("widget: duplicate submit blocked", wAfter.rows === wCountBefore && wAfter.formStillOpen === true, JSON.stringify(wAfter));
  const wBack = await ev(async () => {
    const r = await fetch("/panels/widgets", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ title: "Server time (calls /api/widget/time)", js: "1;" }) });
    return { status: r.status };
  });
  check("widget: server rejects duplicate POST (400)", wBack.status === 400, JSON.stringify(wBack));
  // Unique title saves
  await ev(() => { const i = document.querySelector('#widget-form input[name="title"]'); i.focus(); i.select(); });
  await page.type('#widget-form input[name="title"]', "V56 Unique Widget", { delay: 5 });
  await page.type('#widget-form textarea[name="js"]', "1;");
  await sleep(300);
  check("widget: unique title not red", await ev(() => !document.querySelector('#widget-form input[name="title"]')?.classList.contains("field-error")) === true);
  await ev(() => { document.querySelector("#widget-form form button[type='submit']")?.click(); });
  await sleep(1500);
  check("widget: unique title saves", await ev(() => document.body.innerText.includes("V56 Unique Widget")) === true);

  // ---- Widgets: New from template — prefilled existing name red + select-all ----
  await ev(() => { document.querySelector("details.widget-template-picker summary")?.click(); });
  await sleep(600);
  await ev(() => { document.querySelector(".widget-template-list button")?.click(); });
  await sleep(900);
  const tpl = await ev(() => {
    const f = document.querySelector("#widget-form form");
    if (!f) return { form: false };
    const inp = f.querySelector('input[name="title"]');
    return { form: true, title: inp?.value, fieldError: inp?.classList.contains("field-error") };
  });
  check("widget template: prefilled existing name red immediately", tpl.form === true && tpl.fieldError === true, JSON.stringify(tpl));
  const selAll = await ev(() => {
    const inp = document.querySelector('#widget-form input[name="title"]');
    if (!inp) return null;
    inp.focus();
    return { selStart: inp.selectionStart, selEnd: inp.selectionEnd, len: inp.value.length };
  });
  check("widget: title select-all on focus (prefilled)", selAll !== null && selAll.len > 0 && selAll.selStart === 0 && selAll.selEnd === selAll.len, JSON.stringify(selAll));

  // ---- Board: duplicate post title (case + surrounding space) ----
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await ev(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    btns.find((x) => x.textContent.includes("New post"))?.click();
  });
  await sleep(1200);
  await page.type('form.composer input[name="title"]', "welcome! ");
  await sleep(300);
  check("board: duplicate title (case/space-insensitive) red", await ev(() => document.querySelector('form.composer input[name="title"]')?.classList.contains("field-error")) === true);

  // ---- Kanban: duplicate board name red + 400 backstop ----
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    const f = Array.from(document.querySelectorAll("form")).find((x) => /new board/i.test(x.textContent));
    f?.querySelector("input")?.focus();
  });
  await page.keyboard.type("main board", { delay: 5 });
  await sleep(300);
  const kDup = await ev(() => {
    const f = Array.from(document.querySelectorAll("form")).find((x) => /new board/i.test(x.textContent));
    const inp = f?.querySelector("input");
    return { value: inp?.value, fieldError: inp?.classList.contains("field-error") };
  });
  check("kanban: duplicate board name red + message", kDup.fieldError === true, JSON.stringify(kDup));
  const kBack = await ev(async () => {
    const r = await fetch("/kanban/boards", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ title: "Main Board" }) });
    return { status: r.status };
  });
  check("kanban: server rejects duplicate board POST (400)", kBack.status === 400, JSON.stringify(kBack));

  // ---- Trees: rename to an existing tree name red ----
  // v0.0.57 (item 3): the inline rename form is gone — the Rename
  // tree button in the .tree-admin group opens the rename modal.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => { [...document.querySelectorAll(".tree-admin button")].find((b) => b.textContent.trim() === "Rename tree")?.click(); });
  await sleep(900);
  await ev(() => { const i = document.querySelector("#modal-body input[name='name']"); i.focus(); i.select(); });
  await page.type("#modal-body input[name='name']", "Administrative", { delay: 5 });
  await sleep(300);
  check("trees: rename to existing tree name red", await ev(() => document.querySelector("#modal-body input[name='name']")?.classList.contains("field-error")) === true);
  // (No close: the next goto navigates away; closing a dirty
  // rename modal would ask the discard prompt first.)

  // ---- Trees: duplicate sibling node title red ----
  // v0.0.57 (item 2): the board's Trees row is gone — the node-new
  // modal opens from Manage's "+ New top-level item" button now.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    Array.from(document.querySelectorAll("button")).find((b) => b.textContent.includes("New top-level item"))?.click();
  });
  await sleep(1000);
  const sib = await ev(() => {
    const t = document.querySelector('#modal-body input[name="title"]')?.getAttribute("data-dup-titles");
    return t ? JSON.parse(t) : [];
  });
  if (sib.length > 0) {
    await page.type('#modal-body input[name="title"]', sib[0].toLowerCase(), { delay: 5 });
    await sleep(300);
    check("trees: duplicate sibling title red", await ev(() => document.querySelector('#modal-body input[name="title"]')?.classList.contains("field-error")) === true);
  } else {
    check("trees: duplicate sibling title red", false, "no sibling titles in the modal");
  }

  // ---- RemoteShell: duplicate saved-command label red ----
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => { const sw = document.querySelector("#rs-is-script"); if (sw && sw.checked) sw.click(); });
  await sleep(300);
  await page.type("#rs-command", "echo v56-rsdup");
  await sleep(200);
  await page.click("#rs-save-output");
  await sleep(900);
  await ev(() => { const l = document.querySelector("#rs-cmd-label"); if (l) { l.focus(); l.select(); } });
  await page.type("#rs-cmd-label", "hostname", { delay: 5 });
  await sleep(300);
  const rsDup = await ev(() => ({
    fieldError: document.querySelector("#rs-cmd-label")?.classList.contains("field-error"),
    err: document.querySelector("#rs-cmd-error")?.textContent?.trim() || null,
  }));
  check("remoteshell: duplicate label red + message", rsDup.fieldError === true && !!rsDup.err, JSON.stringify(rsDup));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
