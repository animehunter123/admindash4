// v0.0.57 — items 1–5 end to end.
// Item 1: clone-name duplication check — tree clone modal (navbar
// and Manage), and the same hole audited in every other clone /
// rename path that lets the user type a name (node clone modal,
// Kanban column create/rename, user clone, board-post clone
// auto-naming, widget clone auto-naming).
// Item 2: the Trees row is GONE from the Message Board page (it
// was added there by mistake in v0.0.56); the controls stay in
// Manage only.
// Item 3: Manage > Trees > tree-switch is ONE button group —
// + New Tree / Rename tree / Clone tree / Delete tree (clones
// only) — same location and styling, no inline forms, no flyout.
// Item 4: the duplicate message is exactly ONE element, appears
// on a duplicate, and disappears the moment the name is unique
// (widget form, board composer, node clone, Kanban columns,
// RemoteShell label, tree clone/rename modals).
// Item 5: the Theme dropdown asks "are you sure" first and only
// applies through the floating Save bar; the audit also covers
// the shortcut Delete (now asks first) and the history wording
// for a theme change and a rename.
//
// Run: node frontend/tests/v057-items.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v057-"));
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
  // The RemoteShell draft guard (v0.0.56 item 4) puts up a real
  // browser beforeunload prompt when leaving that page with an
  // unsaved draft — without a handler, page.goto hangs on it for
  // the full 30 s navigation timeout (reproduced twice). Accept
  // browser prompts: EUConfirm is a custom <dialog>, not a JS
  // dialog, so this only ever answers beforeunload / alert prompts.
  page.on("dialog", (d) => void d.accept());

  // Snapshot of the duplicate-message state around one input:
  // whether the field is flagged, and how many duplicate-message
  // elements are VISIBLE in its scope (dialog > form > document).
  async function snapshot(sel) {
    return await ev((sel) => {
      const inp = document.querySelector(sel);
      if (!inp) return null;
      const scope = inp.closest("dialog") ?? inp.closest("form") ?? document;
      const vis = (el) => el && el.offsetParent !== null;
      const dupErrs = Array.from(scope.querySelectorAll("p.error.dup-error")).filter(vis).map((e) => e.textContent.trim());
      const formErrs = Array.from(scope.querySelectorAll("p.error[data-form-error]")).filter(vis).map((e) => e.textContent.trim());
      return { fieldError: inp.classList.contains("field-error"), visibleDupErrors: dupErrs.length, visibleFormErrors: formErrs.length, dupErrs, formErrors: formErrs };
    }, sel);
  }
  // The item-4 cycle: duplicate -> unique -> duplicate again.
  // a = after the duplicate, b = after the unique name,
  // c = after the duplicate again.
  async function dupCycle(sel, dup, unique) {
    await ev((sel) => { const i = document.querySelector(sel); i.focus(); i.select(); }, sel);
    await page.type(sel, dup, { delay: 5 });
    await sleep(350);
    const a = await snapshot(sel);
    await ev((sel) => { const i = document.querySelector(sel); i.focus(); i.select(); }, sel);
    await page.type(sel, unique, { delay: 5 });
    await sleep(350);
    const b = await snapshot(sel);
    await ev((sel) => { const i = document.querySelector(sel); i.focus(); i.select(); }, sel);
    await page.type(sel, dup, { delay: 5 });
    await sleep(350);
    const c = await snapshot(sel);
    return { a, b, c };
  }
  async function barVisible() {
    return await ev(() => {
      const b = document.querySelector("#manage-floating-bar");
      return !!b && !b.hidden;
    });
  }

  // ================= Item 2: no Trees row on the board (or home) =================
  for (const path of ["/board", "/"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await sleep(700);
    const row = await ev(() => ({
      row: !!document.querySelector(".board-trees"),
      newTreeBtn: Array.from(document.querySelectorAll("button")).some((b) => b.textContent.includes("New Tree")),
      topLevelBtn: Array.from(document.querySelectorAll("button")).some((b) => b.textContent.includes("Top Level")),
    }));
    check(`item2: ${path} has no Trees row and no +New Tree / +New Top Level buttons`, row.row === false && row.newTreeBtn === false && row.topLevelBtn === false, JSON.stringify(row));
  }

  // ================= Item 1: tree clone modal =================
  // First create "Bookmarks2" (clone Bookmarks from the navbar),
  // so the duplicate below is real — this is Lock's repro.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    [...document.querySelectorAll("button.nav-clone.tree-name-clone")].find((b) => b.getAttribute("aria-label") === "Clone the Bookmarks tree")?.click();
  });
  await sleep(1000);
  const cloneSuggest = await ev(() => {
    const inp = document.querySelector("#modal-body input[name='name']");
    return { open: !!document.querySelector("#modal")?.open, value: inp?.value ?? null, hasDupAttr: inp?.hasAttribute("data-dup-titles") ?? null };
  });
  check("item1: navbar Clone opens the clone modal (suggests Bookmarks2)", cloneSuggest.open === true && cloneSuggest.value === "Bookmarks2" && cloneSuggest.hasDupAttr === true, JSON.stringify(cloneSuggest));
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(1200);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  check("item1: cloning Bookmarks with the suggested name creates Bookmarks2", await ev(() => Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => a.textContent.trim()).some((t) => t.includes("Bookmarks2"))) === true);
  // Now clone the ORIGINAL Bookmarks again and type the duplicate.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    [...document.querySelectorAll("button.nav-clone.tree-name-clone")].find((b) => b.getAttribute("aria-label") === "Clone the Bookmarks tree")?.click();
  });
  await sleep(1000);
  const cycT = await dupCycle("#modal-body input[name='name']", "Bookmarks2", "V57 Unique Tree");
  check("item1+4: tree clone duplicate goes red with exactly one message", cycT.a.fieldError === true && cycT.a.visibleDupErrors === 1, JSON.stringify(cycT.a));
  check("item1+4: tree clone message clears the moment the name is unique", cycT.b.fieldError === false && cycT.b.visibleDupErrors === 0, JSON.stringify(cycT.b));
  check("item1+4: tree clone duplicate again shows exactly one message", cycT.c.visibleDupErrors === 1, JSON.stringify(cycT.c));
  // Submit while duplicate: blocked, modal stays open.
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(900);
  const blocked = await ev(() => ({ modalOpen: !!document.querySelector("#modal")?.open && !!document.querySelector("#modal-body form") }));
  check("item1: submitting a duplicate clone name is blocked", blocked.modalOpen === true, JSON.stringify(blocked));
  // Server backstop: POST the duplicate straight at the endpoint
  // (case variant, to prove the trim + case-insensitive rule).
  // The handler answers 303 (the v0.0.44 white-page guard: a
  // duplicate redirects back with ?error=, never a bare body).
  // fetch with redirect:"manual" reports an opaque 0, so follow
  // the redirect and check the landing URL carries ?error=.
  const backstop = await ev(async () => {
    const form = document.querySelector("#modal-body form");
    const url = form?.getAttribute("hx-post") || form?.getAttribute("action") || "";
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ name: "BOOKMARKS2" }) });
    return { url, status: r.status, redirected: r.redirected, finalUrl: r.url };
  });
  check("item1: server refuses the duplicate clone POST (303 to ?error=)", backstop.status === 200 && backstop.redirected === true && backstop.finalUrl.includes("error="), JSON.stringify(backstop));
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const bm2Count = await ev(() => Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => a.textContent.trim()).filter((t) => t.includes("Bookmarks2")).length);
  check("item1: still exactly one Bookmarks2 after the blocked submit + backstop", bm2Count === 1, `count=${bm2Count}`);

  // ================= Item 1: tree rename modal =================
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    [...document.querySelectorAll("button.nav-edit.tree-name-edit")].find((b) => b.getAttribute("aria-label") === "Rename the Bookmarks tree")?.click();
  });
  await sleep(1000);
  const renameModal = await ev(() => {
    const inp = document.querySelector("#modal-body input[name='name']");
    return { open: !!document.querySelector("#modal")?.open, value: inp?.value ?? null, hasDupAttr: inp?.hasAttribute("data-dup-titles") ?? null };
  });
  check("item1: navbar Rename opens the rename modal with the live dup list", renameModal.open === true && renameModal.value === "Bookmarks" && renameModal.hasDupAttr === true, JSON.stringify(renameModal));
  const cycR = await dupCycle("#modal-body input[name='name']", "Administrative", "Bookmarks");
  check("item1+4: tree rename duplicate goes red with exactly one message", cycR.a.fieldError === true && cycR.a.visibleDupErrors === 1, JSON.stringify(cycR.a));
  check("item1+4: tree rename message clears on a unique name (self excluded)", cycR.b.fieldError === false && cycR.b.visibleDupErrors === 0, JSON.stringify(cycR.b));
  check("item1+4: tree rename duplicate again shows exactly one message", cycR.c.visibleDupErrors === 1, JSON.stringify(cycR.c));

  // ================= Item 3: one button group in Manage > Trees =================
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const group = await ev(() => {
    const btns = [...document.querySelectorAll(".tree-admin button")].map((b) => {
      const r = b.getBoundingClientRect();
      return { label: b.textContent.trim(), top: r.top, height: r.height };
    });
    return {
      labels: btns.map((b) => b.label),
      sameRow: btns.length > 1 && Math.max(...btns.map((b) => b.top)) - Math.min(...btns.map((b) => b.top)) <= 2,
      sameHeight: btns.length > 1 && Math.max(...btns.map((b) => b.height)) - Math.min(...btns.map((b) => b.height)) <= 2,
      inlineForms: document.querySelectorAll(".tree-admin form").length,
      flyout: !!document.querySelector(".tree-delete-flyout, .tree-delete-menu"),
    };
  });
  check("item3: Rename / Clone sit with + New Tree in one button group (same row, same height)", group.labels.join("|") === "+ New Tree|Rename tree|Clone tree|Import tree zip" && group.sameRow === true && group.sameHeight === true, JSON.stringify(group));
  check("item3: no inline rename/clone forms and no delete flyout any more", group.inlineForms === 0 && group.flyout === false, JSON.stringify(group));
  // Rename via the button: Bookmarks -> V57 Renamed.
  await ev(() => { [...document.querySelectorAll(".tree-admin button")].find((b) => b.textContent.includes("Rename tree"))?.click(); });
  await sleep(1000);
  await ev(() => { const i = document.querySelector("#modal-body input[name='name']"); i.focus(); i.select(); });
  await page.type("#modal-body input[name='name']", "V57 Renamed", { delay: 5 });
  await sleep(300);
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(1200);
  const renamed = await ev(() => ({ tabs: Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => a.textContent.trim()), toast: document.querySelector("#toasts")?.innerText || "" }));
  check("item3: Rename button renames the tree (tab + toast, no floating bar)", renamed.tabs.some((t) => t.includes("V57 Renamed")) && /renamed/i.test(renamed.toast) && (await barVisible()) === false, JSON.stringify(renamed));
  // Clone via the button: V57 Renamed -> V57 Renamed2.
  await ev(() => { [...document.querySelectorAll(".tree-admin button")].find((b) => b.textContent.includes("Clone tree"))?.click(); });
  await sleep(1000);
  const clone2 = await ev(() => {
    const inp = document.querySelector("#modal-body input[name='name']");
    return { open: !!document.querySelector("#modal")?.open, value: inp?.value ?? null };
  });
  check("item3: Clone button opens the clone modal (suggests V57 Renamed2)", clone2.open === true && clone2.value === "V57 Renamed2", JSON.stringify(clone2));
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(1200);
  check("item3: Clone button creates the clone", await ev(() => Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => a.textContent.trim()).some((t) => t.includes("V57 Renamed2"))) === true);
  // Delete via the button: select the clone tab, Delete asks first.
  await ev(() => { [...document.querySelectorAll(".tree-switch-tab")].find((a) => a.textContent.includes("V57 Renamed2"))?.click(); });
  await sleep(1200);
  const delBtn = await ev(() => {
    const b = document.querySelector(".tree-admin button[hx-post$='/delete']");
    return { present: !!b, label: b?.textContent.trim() || null };
  });
  check("item3: Delete button appears on the clone tree", delBtn.present === true && delBtn.label === "Delete tree", JSON.stringify(delBtn));
  await ev(() => { document.querySelector(".tree-admin button[hx-post$='/delete']")?.click(); });
  await sleep(900);
  const delAsk = await ev(() => ({ open: document.querySelector("#confirm-modal")?.open || false, title: document.querySelector("#confirm-title")?.textContent || null }));
  check("item3: Delete asks 'are you sure' first", delAsk.open === true && /delete tree/i.test(delAsk.title || ""), JSON.stringify(delAsk));
  await ev(() => { document.querySelector("#confirm-ok")?.click(); });
  await sleep(1500);
  const delGone = await ev(() => ({ toast: document.querySelector("#toasts")?.innerText || "", tabs: Array.from(document.querySelectorAll(".tree-switch-tab")).map((a) => a.textContent.trim()) }));
  check("item3: Delete confirm removes the tree + Undo toast", delGone.tabs.some((t) => t.includes("V57 Renamed2")) === false && /undo/i.test(delGone.toast), JSON.stringify(delGone));
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  check("item3: no Delete button on a built-in tree", await ev(() => !document.querySelector(".tree-admin button[hx-post$='/delete']")) === true);

  // ================= Item 1: node clone modal =================
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    const btn = document.querySelector("#manage-tree-list [hx-get*='/nodes/'][hx-get$='/clone'], #manage-tree-list [hx-get*='/clone?'], #tree [hx-get*='/clone']");
    btn?.click();
  });
  await sleep(900);
  const nodeClone = await ev(() => {
    const inp = document.querySelector("#modal-body input[name='title']");
    return { open: !!document.querySelector("#modal")?.open, hasDupAttr: inp?.hasAttribute("data-dup-titles") ?? null, dupTitles: inp?.getAttribute("data-dup-titles") ?? null };
  });
  check("item1: node clone modal carries the live dup list", nodeClone.open === true && nodeClone.hasDupAttr === true, JSON.stringify(nodeClone));
  if (nodeClone.dupTitles) {
    const sib0 = JSON.parse(nodeClone.dupTitles)[0];
    const cycN = await dupCycle("#modal-body input[name='title']", sib0.toLowerCase(), "V57 Node Clone Unique");
    check("item1+4: node clone duplicate red + one message, clears on unique", cycN.a.fieldError === true && cycN.b.fieldError === false && cycN.b.visibleDupErrors === 0, JSON.stringify({ a: cycN.a, b: cycN.b }));
  } else {
    check("item1+4: node clone duplicate red + one message, clears on unique", false, "no dup list on the node clone modal");
  }
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);

  // ================= Item 1: kanban columns =================
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const colDup = await ev(() => {
    const inp = document.querySelector("form[data-kanban-add-column] input[name='title']");
    return { hasDupAttr: inp?.hasAttribute("data-dup-titles") ?? null };
  });
  check("item1: new-column form carries the live dup list", colDup.hasDupAttr === true, JSON.stringify(colDup));
  const cycK = await dupCycle("form[data-kanban-add-column] input[name='title']", "to do", "V57 Column");
  check("item1+4: duplicate column name red + one message, clears on unique", cycK.a.fieldError === true && cycK.b.fieldError === false && (cycK.b.visibleDupErrors === 0 && cycK.b.visibleFormErrors === 0), JSON.stringify({ a: cycK.a, b: cycK.b }));
  // Create "Doing", then rename "To do" to "doing" (duplicate).
  await ev(() => { const i = document.querySelector("form[data-kanban-add-column] input[name='title']"); i.focus(); i.select(); });
  await page.type("form[data-kanban-add-column] input[name='title']", "Doing", { delay: 5 });
  await sleep(300);
  await ev(() => { document.querySelector("form[data-kanban-add-column] button[type='submit']")?.click(); });
  await sleep(1200);
  check("item1: unique column saves", await ev(() => document.body.innerText.includes("Doing")) === true);
  await ev(() => {
    const col = Array.from(document.querySelectorAll(".kanban-column")).find((c) => c.textContent.includes("To do"));
    col?.querySelector("[data-kanban-edit-column], .kanban-column-edit, button[title*='dit column' i]")?.click();
  });
  await sleep(900);
  const colRename = await ev(() => {
    const inp = document.querySelector("#modal-body input[name='title'], #modal input[name='title']");
    return { open: !!document.querySelector("#modal")?.open, hasDupAttr: inp?.hasAttribute("data-dup-titles") ?? null };
  });
  check("item1: column rename form carries the live dup list", colRename.open === true && colRename.hasDupAttr === true, JSON.stringify(colRename));
  const cycKR = await dupCycle("#modal input[name='title']", "doing", "V57 Renamed Column");
  check("item1+4: column rename duplicate red + one message, clears on unique", cycKR.a.fieldError === true && cycKR.b.fieldError === false, JSON.stringify({ a: cycKR.a, b: cycKR.b }));
  // Server backstop for columns.
  const colBack = await ev(async () => {
    const boardId = document.querySelector("form[data-kanban-add-column] input[name='board_id']")?.value ?? "";
    const r = await fetch("/kanban/columns", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ board_id: boardId, title: "DOING" }) });
    return { status: r.status };
  });
  check("item1: server refuses duplicate column POST (400)", colBack.status === 400, JSON.stringify(colBack));
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(900);

  // ================= Item 1: user clone =================
  await page.goto(`${BASE}/admin/tree#manage-users`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    const row = Array.from(document.querySelectorAll("#users tr, #manage-users tr")).find((r) => r.textContent.includes("admin"));
    row?.querySelector("button, a")?.click();
  });
  await sleep(900);
  await ev(() => {
    const b = Array.from(document.querySelectorAll("#modal-body button")).find((x) => x.textContent.includes("Clone"));
    b?.click();
  });
  await sleep(900);
  const userClone = await ev(() => {
    const inp = document.querySelector("#modal-body input[name='username']");
    return { open: !!document.querySelector("#modal")?.open, value: inp?.value ?? null, hasDupAttr: inp?.hasAttribute("data-dup-titles") ?? null };
  });
  check("item1: user clone modal carries the live dup list", userClone.open === true && userClone.hasDupAttr === true, JSON.stringify(userClone));
  if (userClone.open) {
    const cycU = await dupCycle("#modal-body input[name='username']", "ADMIN", "v57-clone-user");
    check("item1+4: duplicate username red + one message, clears on unique", cycU.a.fieldError === true && cycU.b.fieldError === false && cycU.b.visibleDupErrors === 0, JSON.stringify({ a: cycU.a, b: cycU.b }));
  }
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);

  // ================= Item 1: board post clone names stay unique =================
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const postClone = await ev(() => {
    const btn = document.querySelector("[data-board-action='clone']");
    const card = btn?.closest("details.post");
    const title = card?.querySelector("strong.post-title")?.textContent?.trim() || null;
    return { hasCloneBtn: !!btn, id: btn?.getAttribute("data-board-id") ?? null, title };
  });
  if (postClone.hasCloneBtn && postClone.title && postClone.id) {
    // Count actual post-title elements (not innerText matches: a
    // title can legitimately appear twice in the page text, e.g.
    // in a toast or a hidden view — count the posts themselves).
    const countTitle = (t) => ev((t) => Array.from(document.querySelectorAll("details.post strong.post-title")).filter((el) => el.textContent.trim() === t).length, t);
    // Clone asks the confirm modal first (v3.10 §3) — confirm it,
    // then wait for the board to reload with the copy.
    const clickCloneOf = async (id) => {
      await ev((id) => { document.querySelector(`[data-board-action='clone'][data-board-id='${id}']`)?.click(); }, id);
      await sleep(700);
      await ev(() => { document.querySelector("#confirm-ok")?.click(); });
      await sleep(1200);
    };
    const before1 = await countTitle(`${postClone.title} (copy)`);
    await clickCloneOf(postClone.id);
    await sleep(1200);
    const after1 = await countTitle(`${postClone.title} (copy)`);
    await clickCloneOf(postClone.id);
    await sleep(1200);
    const after2 = await countTitle(`${postClone.title} (copy 2)`);
    check("item1: cloning a post twice names the copies (copy) then (copy 2)", after1 === before1 + 1 && after2 >= 1, JSON.stringify({ before1, after1, after2 }));
  } else {
    check("item1: cloning a post twice names the copies (copy) then (copy 2)", false, "no cloneable seed post on /board");
  }

  // ================= Item 4: widget + board composer message cycles =================
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await ev(() => { Array.from(document.querySelectorAll("button")).find((x) => x.textContent.trim().startsWith("＋ New"))?.click(); });
  await sleep(900);
  const cycW = await dupCycle('#widget-form input[name="title"]', "Server time (calls /api/widget/time)", "V57 Unique Widget");
  check("item4: widget duplicate shows exactly one message", cycW.a.fieldError === true && cycW.a.visibleDupErrors === 1, JSON.stringify(cycW.a));
  check("item4: widget message clears the moment the name is unique", cycW.b.fieldError === false && cycW.b.visibleDupErrors === 0, JSON.stringify(cycW.b));
  check("item4: widget duplicate again shows exactly one message (never two)", cycW.c.visibleDupErrors === 1, JSON.stringify(cycW.c));
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const seedPostTitle = await ev(() => document.querySelector("details.post strong.post-title")?.textContent?.trim() || null);
  if (seedPostTitle) {
    // The composer is empty until "+ New post" loads it (htmx).
    await ev(() => { Array.from(document.querySelectorAll("button")).find((x) => x.textContent.includes("New post"))?.click(); });
    await sleep(1200);
    const cycB = await dupCycle("form.composer input[name='title']", seedPostTitle.toLowerCase(), "V57 Unique Post");
    check("item4: board composer duplicate shows exactly one message, clears on unique", cycB.a.visibleDupErrors === 1 && cycB.b.visibleDupErrors === 0 && cycB.c.visibleDupErrors === 1, JSON.stringify({ a: cycB.a, b: cycB.b, c: cycB.c }));
  } else {
    check("item4: board composer duplicate shows exactly one message, clears on unique", false, "no seed post title found");
  }

  // RemoteShell label (the shared p.error[data-form-error] path):
  // exactly one message while duplicate, gone when unique.
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => { const sw = document.querySelector("#rs-is-script"); if (sw && sw.checked) sw.click(); });
  await sleep(300);
  await page.type("#rs-command", "echo v57-rsdup");
  await sleep(200);
  await page.click("#rs-save-output");
  await sleep(900);
  const cycRS = await dupCycle("#rs-cmd-label", "hostname", "V57 Unique Label");
  check("item4: remoteshell duplicate shows exactly one message, clears on unique",
    cycRS.a.formErrors.length === 1 && cycRS.b.visibleFormErrors === 0 && cycRS.c.visibleFormErrors === 1,
    JSON.stringify({ a: cycRS.a, b: cycRS.b, c: cycRS.c }));

  // ================= Item 5: theme confirm + save + history =================
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const theme0 = await ev(() => ({ theme: document.documentElement.dataset.theme, picker: document.querySelector("#theme-picker")?.value, barHidden: document.querySelector("#manage-floating-bar")?.hidden }));
  const forest = theme0.picker === "forest" ? "ocean" : "forest";
  check("item5: theme picker starts on the applied theme", theme0.theme === theme0.picker, JSON.stringify(theme0));
  await ev((forest) => {
    const sel = document.querySelector("#theme-picker");
    sel.value = forest;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }, forest);
  await sleep(900);
  const themeAsk = await ev(() => ({
    confirmOpen: document.querySelector("#confirm-modal")?.open || false,
    title: document.querySelector("#confirm-title")?.textContent || null,
    msg: document.querySelector("#confirm-message")?.textContent || null,
    theme: document.documentElement.dataset.theme,
    picker: document.querySelector("#theme-picker")?.value,
    barHidden: document.querySelector("#manage-floating-bar")?.hidden,
  }));
  check("item5: changing the theme asks 'are you sure' first (nothing applied, no bar)", themeAsk.confirmOpen === true && /change theme/i.test(themeAsk.title || "") && themeAsk.theme === theme0.theme && themeAsk.barHidden === true, JSON.stringify(themeAsk));
  await ev(() => { document.querySelector("#confirm-cancel")?.click(); });
  await sleep(600);
  const themeCancel = await ev(() => ({ theme: document.documentElement.dataset.theme, picker: document.querySelector("#theme-picker")?.value, barHidden: document.querySelector("#manage-floating-bar")?.hidden }));
  check("item5: cancel leaves the old theme and the old picker value", themeCancel.theme === theme0.theme && themeCancel.picker === theme0.picker && themeCancel.barHidden === true, JSON.stringify(themeCancel));
  await ev((forest) => {
    const sel = document.querySelector("#theme-picker");
    sel.value = forest;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }, forest);
  await sleep(900);
  await ev(() => { document.querySelector("#confirm-ok")?.click(); });
  await sleep(600);
  const themePending = await ev(() => ({ theme: document.documentElement.dataset.theme, picker: document.querySelector("#theme-picker")?.value, barHidden: document.querySelector("#manage-floating-bar")?.hidden }));
  check("item5: confirm shows the floating bar but still does not apply the theme", themePending.barHidden === false && themePending.theme === theme0.theme && themePending.picker === forest, JSON.stringify(themePending));
  // Reload before saving: the theme must NOT have changed.
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(900);
  const themeUnsaved = await ev(() => ({ theme: document.documentElement.dataset.theme, picker: document.querySelector("#theme-picker")?.value, barHidden: document.querySelector("#manage-floating-bar")?.hidden }));
  check("item5: reload before Save keeps the old theme (nothing applied early)", themeUnsaved.theme === theme0.theme && themeUnsaved.barHidden === true, JSON.stringify(themeUnsaved));
  // Confirm again, then Save through the floating bar.
  await ev((forest) => {
    const sel = document.querySelector("#theme-picker");
    sel.value = forest;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }, forest);
  await sleep(900);
  await ev(() => { document.querySelector("#confirm-ok")?.click(); });
  await sleep(600);
  check("item5: bar up after second confirm", (await barVisible()) === true);
  await ev(() => { document.querySelector("#manage-floating-save")?.click(); });
  await sleep(2500);
  const themeSaved = await ev(() => ({ theme: document.documentElement.dataset.theme, picker: document.querySelector("#theme-picker")?.value, barHidden: document.querySelector("#manage-floating-bar")?.hidden }));
  check("item5: floating Save applies the theme and clears the bar", themeSaved.theme === forest && themeSaved.picker === forest && themeSaved.barHidden === true, JSON.stringify(themeSaved));
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(900);
  check("item5: reload keeps the saved theme", await ev(() => document.documentElement.dataset.theme) === forest);
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const histTheme = await ev(() => document.body.innerText);
  check("item5: history names the theme change", new RegExp(`Changed the default theme to .${forest}. in the site settings`).test(histTheme), histTheme.slice(0, 400));
  check("item5: history still names the tree rename", /Renamed tree .Bookmarks. to .V57 Renamed./.test(histTheme), histTheme.slice(0, 400));

  // ================= Item 5 audit: shortcut delete asks first =================
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const scBefore = await ev(() => Array.from(document.querySelectorAll("form[action*='/shortcuts/'][action$='/delete']")).length);
  await ev(() => { document.querySelector("form[action*='/shortcuts/'][action$='/delete'] button[type='submit']")?.click(); });
  await sleep(900);
  const scAsk = await ev(() => ({ open: document.querySelector("#confirm-modal")?.open || false, title: document.querySelector("#confirm-title")?.textContent || null }));
  check("item5 audit: shortcut Delete asks first", scAsk.open === true && /delete shortcut/i.test(scAsk.title || ""), JSON.stringify(scAsk));
  await ev(() => { document.querySelector("#confirm-cancel")?.click(); });
  await sleep(600);
  const scAfter = await ev(() => Array.from(document.querySelectorAll("form[action*='/shortcuts/'][action$='/delete']")).length);
  check("item5 audit: shortcut Delete cancel keeps the shortcut", scAfter === scBefore, `before=${scBefore} after=${scAfter}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
