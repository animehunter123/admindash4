

// Real-browser test for the autofocus sweep (v0.0.33 §8): EVERY
// "New …" modal must open with focus on its first sensible field.
//
// THE BUG: the Widgets "New widget" form opened with focus nowhere
// (BODY), and the Kanban new-card modal opened focused on a BUTTON.
// The shared #modal is shown by the htmx:afterSwap handler
// (showModal directly, never through app.ts openDialog), so its
// forms never got openDialog's first-field focus rule — Chrome
// happened to honour the `autofocus` attribute on insertion for
// some of them (node Title, user Username) and not for others,
// which is exactly the inconsistency this sweep removes.
//
// THE FIX (app.ts): one shared focusDialogFirstField() — the
// [autofocus] field wins, else the first visible input / textarea /
// select — called from the #modal-body afterSwap branch and from
// editNodeFromSearch, plus a #widget-form branch for the inline
// widget form. Kanban card/column Title inputs and the widget Title
// input gained the `autofocus` attribute to name the target.
//
// What this harness opens, in turn (logged in as admin), and the
// expected document.activeElement each time — plus the two
// DELIBERATE no-focus cases, asserted as such:
//   widget new / from template -> Title (inline #widget-form)
//   kanban new card -> Title (#modal)
//   kanban column edit -> Title (#modal)
//   board new post -> Title (Author prefilled; see also
//     board-author-focus.test.mjs for the blank-Author branch)
//   copypasta new note -> Contents (#cp-new-content) — v0.0.34
//     §1 DELIBERATELY overrides the v0.0.33 sweep here: a new
//     NOTE starts in the content field (Title defaults to the
//     first line). A file RENAME still focuses its Title, and a
//     note EDIT still focuses its Contents — see
//     copypasta-new-note-focus.test.mjs for the full table.
//   remoteshell new command / host / group -> Label / Name / Name
//   node "Add item" -> Title; user "Add user" -> Username
//   bookmark "Add bookmark" -> Title
//   tree rename modal (nav pencil) -> Name; tree clone modal -> Name
//   (no UI button opens the clone modal — pre-existing — so the
//   harness opens it through a temporary hx-get button, the real
//   htmx path, and the fragment records that)
//   DELIBERATE: the kanban add-column input, the shortcut "Key"
//   input and the Manage tree rename/clone inputs are INLINE forms
//   with no "open" event — focusing one on page load would swallow
//   the `n` shortcut (kanban) / keyboard shortcuts (Manage), so
//   they are asserted NOT focused on load.
//
// Run: node frontend/tests/autofocus-sweep.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-focus-sweep-"));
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
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(
    homedir(),
    ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
  );
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const activeDesc = () => page.evaluate(() => {
    const a = document.activeElement;
    return a ? `${a.tagName}[name=${a.getAttribute("name") || ""}][id=${a.id || ""}]` : "null";
  });
  const clickButtonWithText = (text, exclude = "") => page.evaluate((t, ex) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) =>
      x.textContent.includes(t) && (!ex || !x.textContent.includes(ex)));
    if (b) { b.click(); return true; }
    return false;
  }, text, exclude);
  const closeModal = async () => {
    await page.keyboard.press("Escape");
    await sleep(500);
  };

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  // v0.0.63: Administrative + My Bookmarks start hidden from
  // navbar + buttonboard. This harness predates that and
  // assumes both visible, so tick them back on (both
  // switches) through the real Manage form endpoint.
  await page.evaluate(async () => {
    const body = new URLSearchParams({
      show_navbar_admin_present: "1", show_navbar_admin: "1",
      show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
      "show_navbar_my-bookmarks_present": "1", "show_navbar_my-bookmarks": "1",
      "show_buttonboard_my-bookmarks_present": "1", "show_buttonboard_my-bookmarks": "1",
    });
    await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  });

  // ---- Widgets: "+ New" (inline form) -> Title ----
  // v0.0.54 (item 1): the button is "+ New" now (was
  // "+ New widget") — same inline form, same autofocus.
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  check("widgets: '+ New' button found", await clickButtonWithText("＋ New", "template"));
  await page.waitForSelector("#widget-form form", { timeout: 10000 });
  await sleep(600);
  check("widgets: New widget focuses Title", (await activeDesc()).includes("name=title"), await activeDesc());

  // ---- Widgets: "from template" -> Title (prefilled) ----
  await page.evaluate(() => {
    const s = Array.from(document.querySelectorAll("summary")).find((x) => x.textContent.includes("from template"));
    s?.click();
  });
  await sleep(400);
  const templateClicked = await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll("#widget-form ~ *, button")).find((x) =>
      x.getAttribute("hx-get")?.includes("/panels/widgets/new?template="));
    if (b) { b.click(); return b.textContent.trim(); }
    return null;
  });
  check("widgets: a template button was clicked", !!templateClicked, String(templateClicked));
  await page.waitForSelector("#widget-form form", { timeout: 10000 });
  await sleep(600);
  check("widgets: New widget from template focuses Title", (await activeDesc()).includes("name=title"), await activeDesc());
  await page.evaluate(() => document.querySelector('[data-action="close-widget-form"]')?.click());
  await sleep(400);

  // ---- Kanban: new card -> Title; column edit -> Title ----
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  // DELIBERATE no-focus: the add-column form is inline and always
  // visible — focusing it on load would swallow the `n` shortcut.
  const colInputFocused = await page.evaluate(() => {
    const i = document.querySelector('form[data-kanban-add-column] input[name="title"]');
    return { exists: !!i, focused: document.activeElement === i };
  });
  check("kanban: add-column input exists and is deliberately NOT focused on load",
    colInputFocused.exists && colInputFocused.focused === false, JSON.stringify(colInputFocused));
  await page.evaluate(() => document.querySelector(".kanban-add")?.click());
  await page.waitForSelector('#modal-body form[data-kanban-modal-form]', { timeout: 10000 });
  await sleep(600);
  check("kanban: New card focuses Title", (await activeDesc()).includes("name=title"), await activeDesc());
  await closeModal();
  await page.evaluate(() => document.querySelector("[data-kanban-edit-column]")?.click());
  await page.waitForSelector('#modal-body form[data-kanban-column-form]', { timeout: 10000 });
  await sleep(600);
  check("kanban: Edit column focuses Title", (await activeDesc()).includes("name=title"), await activeDesc());
  await closeModal();

  // ---- Board: new post (Author prefilled) -> Title ----
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await page.click('button[hx-get="/panels/board/compose"]');
  await page.waitForSelector("#composer form", { timeout: 10000 });
  await sleep(600);
  check("board: New post focuses Title (Author prefilled)", (await activeDesc()).includes("name=title"), await activeDesc());
  await page.evaluate(() => document.querySelector('#composer [data-action="close-composer"]')?.click());
  await sleep(400);

  // ---- CopyPasta: New Item -> Contents (v0.0.34 §1 override) ----
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-new-btn", { timeout: 10000 });
  await sleep(500);
  await page.click("#cp-new-btn");
  await page.waitForSelector("#cp-new-modal:not([hidden])", { timeout: 5000 });
  await sleep(600);
  check("copypasta: New Item focuses Contents (v0.0.34 §1)", (await activeDesc()).includes("id=cp-new-content"), await activeDesc());
  await closeModal();

  // ---- RemoteShell: new command / host / group -> Label / Name / Name ----
  // The add buttons live inside collapsed <details> sections, so
  // open the section first — a click on a button inside a closed
  // <details> never reaches it.
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#rs-add-cmd-btn", { timeout: 10000 });
  await sleep(500);
  await page.evaluate(() => { document.getElementById("rs-details-commands").open = true; });
  await page.click("#rs-add-cmd-btn");
  await sleep(600);
  check("remoteshell: Save command focuses Label", (await activeDesc()).includes("id=rs-cmd-label"), await activeDesc());
  await page.evaluate(() => document.querySelector('[data-rs-close-dialog="rs-cmd-dialog"]')?.click());
  await sleep(400);
  await page.evaluate(() => { document.getElementById("rs-details-hosts").open = true; });
  await page.click("#rs-add-host-btn");
  await sleep(600);
  check("remoteshell: Add host focuses Name", (await activeDesc()).includes("id=rs-host-name"), await activeDesc());
  await page.evaluate(() => document.querySelector('[data-rs-close-dialog="rs-host-dialog"]')?.click());
  await sleep(400);
  await page.click("#rs-add-group-btn");
  await sleep(600);
  check("remoteshell: Add group focuses Name", (await activeDesc()).includes("id=rs-host-group-name"), await activeDesc());
  await page.evaluate(() => document.querySelector('[data-rs-close-dialog="rs-host-group-dialog"]')?.click());
  await sleep(400);

  // ---- Manage: node "Add item" -> Title; "Add user" -> Username ----
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  check("manage: 'New top-level item' button found", await clickButtonWithText("New top-level item"));
  await page.waitForSelector("#modal-body form", { timeout: 10000 });
  await sleep(600);
  check("manage: Add item focuses Title", (await activeDesc()).includes("name=title"), await activeDesc());
  await closeModal();
  check("manage: 'Add user' button found", await clickButtonWithText("Add user"));
  await page.waitForSelector("#modal-body form", { timeout: 10000 });
  await sleep(600);
  check("manage: Add user focuses Username", (await activeDesc()).includes("name=username"), await activeDesc());
  await closeModal();

  // ---- Manage: "Add bookmark" (My Bookmarks) -> Title ----
  const bmClicked = await page.evaluate(() => {
    const b = document.querySelector('button[hx-get^="/bookmarks/new"]');
    if (b) { b.click(); return true; }
    return false;
  });
  check("manage: 'Add bookmark' button found", bmClicked);
  await page.waitForSelector("#modal-body form", { timeout: 10000 });
  await sleep(600);
  check("manage: Add bookmark focuses Title", (await activeDesc()).includes("name=title"), await activeDesc());
  await closeModal();

  // ---- Manage: tree rename modal (nav pencil) -> Name ----
  const renameClicked = await page.evaluate(() => {
    const b = document.querySelector('button[hx-get*="/admin/trees/"][hx-get*="/rename"]');
    if (b) { b.click(); return b.getAttribute("hx-get"); }
    return null;
  });
  check("manage: tree rename pencil found", !!renameClicked, String(renameClicked));
  await page.waitForSelector("#modal-body form", { timeout: 10000 });
  await sleep(600);
  check("manage: Rename tree focuses Name", (await activeDesc()).includes("name=name"), await activeDesc());
  await closeModal();

  // ---- Manage: tree clone modal -> Name ----
  // No UI button opens the GET clone form (Manage has inline POST
  // clone forms instead — pre-existing), so open it through a
  // temporary hx-get button: the real htmx path, so the real
  // afterSwap focus runs.
  await page.evaluate(() => {
    const b = document.createElement("button");
    b.setAttribute("hx-get", "/admin/trees/bookmarks/clone");
    b.setAttribute("hx-target", "#modal-body");
    b.id = "sweep-clone-opener";
    document.body.append(b);
    window.htmx.process(b);
    b.click();
  });
  await page.waitForSelector("#modal-body form", { timeout: 10000 });
  await sleep(600);
  check("manage: Clone tree focuses Name", (await activeDesc()).includes("name=name"), await activeDesc());
  await closeModal();
  await page.evaluate(() => document.getElementById("sweep-clone-opener")?.remove());

  // ---- DELIBERATE no-focus: inline forms on Manage ----
  // The shortcut "Key" input is an always-visible form, not a
  // modal — focusing it on page load would swallow keyboard
  // shortcuts, so it stays unfocused until clicked. (v0.0.57
  // item 3 removed the inline tree rename/clone forms — Rename
  // and Clone are modal buttons now, and their inputs focus when
  // the modal opens, covered above.)
  const inlineState = await page.evaluate(() => ({
    shortcutKey: !!document.querySelector("#shortcut-add-form input[name='key']"),
    shortcutFocused: document.activeElement === document.querySelector("#shortcut-add-form input[name='key']"),
    treeRenameInline: !!document.querySelector("form.tree-rename input[name='name']"),
  }));
  check("manage: shortcut Key input exists, first field, deliberately NOT focused on load",
    inlineState.shortcutKey && inlineState.shortcutFocused === false, JSON.stringify(inlineState));
  check("manage: no inline tree-rename form any more (rename is a modal button)",
    inlineState.treeRenameInline === false, JSON.stringify(inlineState));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




