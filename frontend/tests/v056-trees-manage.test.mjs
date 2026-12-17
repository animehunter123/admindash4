// v0.0.56 (items 2, 5, 6, 7) — Message Board Trees row, Manage
// tree-switch +New Tree / delete flyout, as-you-type filter,
// Backup section moved + renamed.
// v0.0.57: item 2's board row is REMOVED (it was added to the
// Message Board page by mistake) — the modal checks open from
// Manage now; item 5's flyout is replaced by the one .tree-admin
// button group (+ New Tree / Rename tree / Clone tree / Delete
// tree), and the delete button asks the confirm modal directly.
//
// Item 2: the board panel has NO Trees row any more. +New Tree
// (from Manage > Trees) creates a top-level tree and REQUIRES an
// icon — the modal will not save without one. Both new modals warn
// on outside-click with unsaved input, via the app's standard
// discard guard.
// Item 5: the same +New Tree button in Manage > Trees >
// tree-switch, in one button group with Rename tree, Clone tree
// and Delete tree — the delete button asks "Delete tree?" in the
// standard confirm modal; the delete is undoable (Undo toast).
// Item 6: Filter items filters as you type (250 ms debounce,
// the board-search pattern), Enter still does a full GET.
// Item 7: the Backup section sits directly above Reset and
// is called "History & Backups"; the anchor still lands.
//
// Run: node frontend/tests/v056-trees-manage.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v056-trees-"));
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

  // ---- Item 2: board Trees row REMOVED (v0.0.57) + new-tree modal from Manage ----
  // v0.0.57 (item 2): the Trees row was added to the Message Board
  // page by mistake — /board shows no Trees row and no +New Tree /
  // +New Top Level buttons any more. The same controls live in
  // Manage > Trees, so the modal checks below open them from there.
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const noTreesRow = await ev(() => ({
    row: !!document.querySelector(".board-trees"),
    newTreeBtn: Array.from(document.querySelectorAll("button")).some((b) => b.textContent.includes("New Tree")),
    topLevelBtn: Array.from(document.querySelectorAll("button")).some((b) => b.textContent.includes("Top Level")),
  }));
  check("board page has no Trees row and no +New Tree / +New Top Level buttons", noTreesRow.row === false && noTreesRow.newTreeBtn === false && noTreesRow.topLevelBtn === false, JSON.stringify(noTreesRow));
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    [...document.querySelectorAll(".tree-admin button")].find((b) => b.textContent.includes("New Tree"))?.click();
  });
  await sleep(1000);
  const modal = await ev(() => {
    const m = document.querySelector("#modal-body");
    const f = m?.querySelector("form");
    return { form: !!f, hasName: !!f?.querySelector('input[name="name"]'), hasIconPicker: !!f?.querySelector("#icon-grid, input[name='icon']") };
  });
  check("+New Tree opens a modal with name + icon picker", modal.form === true && modal.hasName === true && modal.hasIconPicker === true, JSON.stringify(modal));
  await page.type('#modal-body input[name="name"]', "V56 Harness Tree");
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(900);
  const noIcon = await ev(() => ({
    modalStillOpen: !!document.querySelector("#modal-body form"),
    err: document.querySelector("#modal-body p.error")?.textContent?.trim() || null,
  }));
  check("tree without an icon is blocked", noIcon.modalStillOpen === true && /icon/i.test(noIcon.err || ""), JSON.stringify(noIcon));
  await ev(() => {
    const grid = document.querySelector("#modal-body #icon-grid");
    const real = Array.from(grid?.querySelectorAll("button") || []).find((b) => (b.getAttribute("data-icon") || "") !== "" && !/none/i.test(b.getAttribute("data-icon") || "x"));
    real?.click();
  });
  await sleep(300);
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(1500);
  check("tree with an icon saves", await ev(() => document.body.innerText.includes("V56 Harness Tree")) === true);

  // ---- Item 2: top-level button + discard guard (from Manage now) ----
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    Array.from(document.querySelectorAll("button")).find((b) => b.textContent.includes("New top-level item"))?.click();
  });
  await sleep(1000);
  const topModal = await ev(() => {
    const m = document.querySelector("#modal-body");
    return { modal: !!m?.querySelector("form"), bodyText: m?.textContent.slice(0, 160) || "" };
  });
  check("+ New top-level item opens the right modal", topModal.modal === true && /top level of the .Bookmarks. tree/.test(topModal.bodyText), JSON.stringify(topModal));
  // Fresh modal, no typing: outside-click closes silently
  await ev(() => { document.querySelector("#modal")?.click(); });
  await sleep(600);
  const silent = await ev(() => ({ mainOpen: document.querySelector("#modal")?.open || false, confirmOpen: document.querySelector("#confirm-modal")?.open || false }));
  check("outside-click with no unsaved text closes silently", silent.mainOpen === false && silent.confirmOpen === false, JSON.stringify(silent));
  // Type, outside-click: discard prompt; Keep editing keeps text; Discard closes
  await ev(() => {
    Array.from(document.querySelectorAll("button")).find((b) => b.textContent.includes("New top-level item"))?.click();
  });
  await sleep(1000);
  await page.type('#modal-body input[name="title"]', "V56 Admin Top");
  await sleep(200);
  await ev(() => { document.querySelector("#modal")?.click(); });
  await sleep(600);
  const discard = await ev(() => ({
    open: document.querySelector("#confirm-modal")?.open || false,
    title: document.querySelector("#confirm-title")?.textContent || null,
    okLabel: document.querySelector("#confirm-ok")?.textContent || null,
    cancelLabel: document.querySelector("#confirm-cancel")?.textContent || null,
  }));
  check("outside-click with unsaved text prompts discard", discard.open === true && discard.title === "Close without saving?" && discard.okLabel === "Discard" && discard.cancelLabel === "Keep editing", JSON.stringify(discard));
  await ev(() => { document.querySelector("#confirm-cancel")?.click(); });
  await sleep(500);
  check("Keep editing keeps the modal + typed text", await ev(() => document.querySelector("#modal")?.open === true && document.querySelector('#modal-body input[name="title"]')?.value === "V56 Admin Top") === true);
  await ev(() => { document.querySelector("#modal")?.click(); });
  await sleep(600);
  await ev(() => { document.querySelector("#confirm-ok")?.click(); });
  await sleep(600);
  check("Discard closes the modal", await ev(() => document.querySelector("#modal")?.open === false) === true);

  // ---- Item 5: Manage tree-switch button group + delete (v0.0.57) ----
  // v0.0.57 (item 3): the Delete hover flyout is gone — Rename,
  // Clone and Delete are plain buttons in the .tree-admin group,
  // same styling as + New Tree. The delete button itself asks the
  // shared confirm modal first, with the Undo toast after.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const tabs = await ev(() => Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => ({ text: a.textContent.trim(), href: a.getAttribute("href") })));
  const v56tab = tabs.find((t) => t.text.includes("V56 Harness Tree"));
  await page.goto(`${BASE}${v56tab.href.split("#")[0]}`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const admin = await ev(() => {
    const d = document.querySelector("div.tree-admin");
    const labels = Array.from(d?.querySelectorAll("button") || []).map((b) => b.textContent.trim());
    return { hasFlyout: !!d?.querySelector(".tree-delete-flyout"), labels };
  });
  check("Manage tree-switch has one button group (+New Tree, Rename, Clone, Delete), no flyout",
    admin.hasFlyout === false && admin.labels.includes("+ New Tree") && admin.labels.includes("Rename tree") && admin.labels.includes("Clone tree") && admin.labels.includes("Delete tree"),
    JSON.stringify(admin));
  await ev(() => { document.querySelector(".tree-admin button[hx-post$='/delete']")?.click(); });
  await sleep(900);
  const confirm = await ev(() => ({
    open: document.querySelector("#confirm-modal")?.open || false,
    title: document.querySelector("#confirm-title")?.textContent || null,
  }));
  check("delete opens an are-you-sure modal", confirm.open === true && /delete/i.test(confirm.title || ""), JSON.stringify(confirm));
  await ev(() => { document.querySelector("#confirm-cancel")?.click(); });
  await sleep(600);
  check("cancel keeps the tree", await ev(() => document.body.innerText.includes("V56 Harness Tree")) === true);
  await ev(() => { document.querySelector(".tree-admin button[hx-post$='/delete']")?.click(); });
  await sleep(900);
  await ev(() => { document.querySelector("#confirm-ok")?.click(); });
  await sleep(1500);
  const gone = await ev(() => ({
    toast: document.querySelector("#toasts")?.innerText || "",
    tabs: Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => a.textContent.trim()),
  }));
  check("confirm deletes the tree (tab gone after the save)", gone.tabs.some((t) => t.includes("V56 Harness Tree")) === false, JSON.stringify(gone));
  check("delete offers an Undo toast", /undo/i.test(gone.toast || ""), JSON.stringify(gone));

  // ---- Item 6: filter as you type ----
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await page.type("input[name='cq']", "Virtualization");
  await sleep(800);
  const filtered = await ev(() => {
    const list = document.querySelector("#manage-tree-list");
    return { rows: list?.querySelectorAll("li, [data-node], .tree-row").length ?? 0, hasVirt: (list?.innerText || "").includes("Virtualization") };
  });
  check("typing filters the list without Enter", filtered.hasVirt === true && filtered.rows < 23, JSON.stringify(filtered));
  await ev(() => {
    const f = document.querySelector("input[name='cq']");
    if (f) { f.value = ""; f.dispatchEvent(new Event("input", { bubbles: true })); }
  });
  await sleep(800);
  const cleared = await ev(() => document.querySelector("#manage-tree-list")?.querySelectorAll("li, [data-node], .tree-row").length ?? 0);
  check("clearing restores the full list", cleared >= 20, `rows=${cleared}`);

  // ---- Item 7: Backup section moved + renamed ----
  const backup = await ev(() => {
    const secs = Array.from(document.querySelectorAll("section.manage-section, section[id^='manage-']"));
    const order = secs.map((s) => s.id);
    const b = document.querySelector("#manage-backup");
    return { order, heading: b?.querySelector("h1,h2,h3")?.textContent?.trim() || null, navLinks: Array.from(document.querySelectorAll("a[href='#manage-backup']")).map((a) => a.textContent.trim()) };
  });
  const bi = backup.order.indexOf("manage-backup");
  const ri = backup.order.indexOf("manage-reset");
  check("Backup section sits directly above Reset", bi >= 0 && ri === bi + 1, JSON.stringify(backup.order));
  check("Backup section is titled History & Backups", backup.heading === "History & Backups", backup.heading);
  check("nav anchor to the moved section exists", backup.navLinks.length > 0 && backup.navLinks.some((t) => /History/.test(t)), JSON.stringify(backup.navLinks));
  await ev(() => { document.querySelector("a[href='#manage-backup']")?.click(); });
  await sleep(500);
  check("anchor link lands on the section", await ev(() => location.hash) === "#manage-backup");
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
