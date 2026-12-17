

// Real-browser test for tag autocomplete EVERYWHERE (v0.0.34 §4).
//
// THE ASK: RemoteShell's "filter by tags" autocompletes on click
// and as you type — and the SAME shared helper
// (window.Ad4TagAutocomplete, app.ts) covers every other tag
// site, instead of a hand-rolled copy per page:
//   RemoteShell #rs-tag-filter (filter) + #rs-host-tags,
//   #rs-host-group-tags, #rs-cmd-tags (entry)
//   Kanban card form input[name="tags"] (bare, comma-separated)
//   Manage node form input[name="tags"] (#-tags, space-separated)
//   My Bookmarks form input[name="tags"] (bare, comma-separated)
//   ButtonBoard Tag Editor #bb-tag-new + rename inputs (one tag)
// NOT sites (verified, no tag field exists): Widgets (tags are
// hardcoded vec![]), CopyPasta (no tags on items), the board
// composer (no tags field), Links (display-only chips), and the
// DNS/DHCP cleaner (no tag references at all — reported, not
// touched: frontend/src/apps/dnsdhcp.ts is another worker's).
//
// Per site the harness asserts: the suggestion list appears on
// focus/click, narrows as you type, and picking one applies it
// (filter re-runs / field holds the tag). Free text still works:
// a nonsense token shows no suggestions and stays typed.
//
// Run: node frontend/tests/tag-autocomplete.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-tag-ac-"));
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
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  // Suggestions for the dropdown attached to the input with this
  // id (the box lives in the input's parent).
  const suggestState = (inputId) => ev((id) => {
    const input = document.getElementById(id);
    if (!input) return { found: false, visible: false, options: [] };
    const box = input.parentElement?.querySelector(".ad4-tag-suggest");
    if (!box) return { found: true, visible: false, options: [] };
    return {
      found: true,
      visible: !box.hidden,
      options: Array.from(box.querySelectorAll(".ad4-tag-option")).map((b) => b.textContent || ""),
    };
  }, inputId);
  const suggestStateIn = (selector) => ev((sel) => {
    const input = document.querySelector(sel);
    if (!input) return { found: false, visible: false, options: [] };
    const box = input.parentElement?.querySelector(".ad4-tag-suggest");
    if (!box) return { found: true, visible: false, options: [] };
    return {
      found: true,
      visible: !box.hidden,
      options: Array.from(box.querySelectorAll(".ad4-tag-option")).map((b) => b.textContent || ""),
    };
  }, selector);
  const clickFirstOption = async (inputId) => {
    await ev((id) => {
      const input = document.getElementById(id);
      input?.parentElement?.querySelector(".ad4-tag-option")?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    }, inputId);
    await sleep(300);
  };
  const clickFirstOptionIn = async (selector) => {
    await ev((sel) => {
      const input = document.querySelector(sel);
      input?.parentElement?.querySelector(".ad4-tag-option")?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    }, selector);
    await sleep(300);
  };
  const closeModal = () => ev(() => {
    const dlg = document.getElementById("modal");
    if (dlg?.open) dlg.close();
  });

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

  // ================= RemoteShell =================
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#rs-tag-filter", { timeout: 10000 });
  await sleep(800);
  const rsTags = await ev(() => Array.from(document.querySelectorAll("[data-rs-chip-tag]"))
    .map((el) => el.dataset.rsChipTag || "").filter(Boolean));
  check("rs setup: seed tags exist as chips", rsTags.length > 0, JSON.stringify(rsTags));
  const rsTag = rsTags[0];
  const rsPrefix = rsTag.slice(0, 2);

  // (a) #rs-tag-filter: appears on click, narrows, pick applies.
  await page.click("#rs-tag-filter");
  await sleep(500);
  let st = await suggestState("rs-tag-filter");
  check("rs filter: suggestions appear on click", st.visible && st.options.length > 0, JSON.stringify(st));
  await page.type("#rs-tag-filter", rsPrefix);
  await sleep(400);
  st = await suggestState("rs-tag-filter");
  check("rs filter: typing narrows to matching tags", st.visible && st.options.length >= 1 && st.options.every((o) => o.toLowerCase().includes(rsPrefix.toLowerCase())), JSON.stringify(st));
  await clickFirstOption("rs-tag-filter");
  const filterVal = await ev(() => document.getElementById("rs-tag-filter")?.value || "");
  check("rs filter: picking one fills the filter with #tag", filterVal.includes(`#${rsTag}`) || filterVal.includes(rsTag), filterVal);
  await page.evaluate(() => { const i = document.getElementById("rs-tag-filter"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await sleep(300);

  // (b) free text: no match hides the list, text stays.
  await page.click("#rs-tag-filter");
  await page.type("#rs-tag-filter", "zzz-no-such-tag");
  await sleep(400);
  st = await suggestState("rs-tag-filter");
  check("rs filter: no match hides suggestions, free text stays", !st.visible && (await ev(() => document.getElementById("rs-tag-filter")?.value)) === "zzz-no-such-tag", JSON.stringify(st));
  await page.evaluate(() => { const i = document.getElementById("rs-tag-filter"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.keyboard.press("Escape");
  await sleep(300);

  // (c) Host / group / command entry fields.
  for (const [detailsId, btnId, inputId] of [
    ["rs-details-hosts", "rs-add-host-btn", "rs-host-tags"],
    ["rs-details-hosts", "rs-add-group-btn", "rs-host-group-tags"],
    ["rs-details-commands", "rs-add-cmd-btn", "rs-cmd-tags"],
  ]) {
    await page.evaluate((d) => { document.getElementById(d).open = true; }, detailsId);
    await page.click(`#${btnId}`);
    await sleep(600);
    await page.click(`#${inputId}`);
    await sleep(500);
    st = await suggestState(inputId);
    check(`rs ${inputId}: suggestions appear on focus`, st.visible && st.options.length > 0, JSON.stringify(st));
    await page.type(`#${inputId}`, rsPrefix);
    await sleep(400);
    st = await suggestState(inputId);
    check(`rs ${inputId}: typing narrows`, st.visible && st.options.length >= 1 && st.options.every((o) => o.toLowerCase().includes(rsPrefix.toLowerCase())), JSON.stringify(st));
    await clickFirstOption(inputId);
    const val = await ev((id) => document.getElementById(id)?.value || "", inputId);
    check(`rs ${inputId}: picking one writes #tag`, val.includes("#"), val);
    await page.evaluate(() => document.querySelector("dialog[open] [data-rs-close-dialog]")?.click());
    await sleep(400);
    // v0.0.56 (item 1): closing a dirty RemoteShell dialog now
    // asks the standard discard question instead of dropping
    // the text silently — answer Discard so the next row's
    // buttons are clickable again.
    await page.evaluate(() => {
      if (document.querySelector("#confirm-modal")?.open) document.querySelector("#confirm-ok")?.click();
    });
    await sleep(400);
  }

  // ================= Kanban =================
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".kanban-card", { timeout: 10000 });
  await sleep(800);
  await page.evaluate(() => document.querySelector(".kanban-card-body.editable")?.click());
  await page.waitForSelector("#modal-body form[data-kanban-modal-form]", { timeout: 10000 });
  await sleep(600);
  // The seeded card's Tags field already reads "kanban, example"
  // — typing straight into it would append to "example", so
  // clear it first (the autocomplete is about the token under
  // the caret, and an empty field is the clean case).
  await page.evaluate(() => {
    const i = document.querySelector('#modal-body input[name="tags"]');
    i.value = "";
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.click('#modal-body input[name="tags"]');
  await sleep(500);
  st = await suggestStateIn('#modal-body input[name="tags"]');
  check("kanban tags: suggestions appear on focus (board tags)", st.visible && st.options.length > 0, JSON.stringify(st));
  await page.type('#modal-body input[name="tags"]', "do");
  await sleep(400);
  st = await suggestStateIn('#modal-body input[name="tags"]');
  check("kanban tags: typing 'do' narrows to #docs", st.visible && st.options.includes("#docs"), JSON.stringify(st));
  await clickFirstOptionIn('#modal-body input[name="tags"]');
  const kbVal = await ev(() => document.querySelector('#modal-body input[name="tags"]')?.value || "");
  check("kanban tags: picking writes the bare tag, comma-separated", kbVal.includes("docs") && !kbVal.includes("#docs"), kbVal);
  await page.keyboard.press("Escape");
  await sleep(500);

  // ================= Manage node + My Bookmarks =================
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  const clickButtonWithText = async (text) => ev((t) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").trim().includes(t));
    if (b) { b.click(); return true; }
    return false;
  }, text);
  check("manage setup: 'New top-level item' found", await clickButtonWithText("New top-level item"));
  await page.waitForSelector("#modal-body form", { timeout: 10000 });
  await sleep(600);
  await page.click('#modal-body input[name="tags"]');
  await sleep(500);
  st = await suggestStateIn('#modal-body input[name="tags"]');
  check("node tags: suggestions appear on focus", st.visible && st.options.length > 0, JSON.stringify(st));
  await page.type('#modal-body input[name="tags"]', "do");
  await sleep(400);
  st = await suggestStateIn('#modal-body input[name="tags"]');
  check("node tags: typing 'do' narrows to #docs", st.visible && st.options.includes("#docs"), JSON.stringify(st));
  await clickFirstOptionIn('#modal-body input[name="tags"]');
  const nodeVal = await ev(() => document.querySelector('#modal-body input[name="tags"]')?.value || "");
  check("node tags: picking writes #docs", nodeVal.includes("#docs"), nodeVal);
  await closeModal();
  await sleep(400);

  const bmClicked = await ev(() => {
    const b = document.querySelector('button[hx-get^="/bookmarks/new"]');
    if (b) { b.click(); return true; }
    return false;
  });
  check("manage setup: 'Add bookmark' found", bmClicked);
  await page.waitForSelector("#modal-body form", { timeout: 10000 });
  await sleep(600);
  await page.click('#modal-body input[name="tags"]');
  await sleep(500);
  st = await suggestStateIn('#modal-body input[name="tags"]');
  check("bookmark tags: suggestions appear on focus", st.visible && st.options.length > 0, JSON.stringify(st));
  await page.type('#modal-body input[name="tags"]', "ru");
  await sleep(400);
  st = await suggestStateIn('#modal-body input[name="tags"]');
  check("bookmark tags: typing 'ru' narrows to #rust", st.visible && st.options.some((o) => o.includes("rust")), JSON.stringify(st));
  await clickFirstOptionIn('#modal-body input[name="tags"]');
  const bmVal = await ev(() => document.querySelector('#modal-body input[name="tags"]')?.value || "");
  check("bookmark tags: picking writes the tag (comma list)", bmVal.includes("rust"), bmVal);
  await closeModal();
  await sleep(400);

  // ================= Shared Tag Editor (v0.0.51) =================
  // The ButtonBoard editor became the shared scoped modal;
  // its Add input is #tag-editor-new now (same one-tag-bare
  // autocomplete behaviour).
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-tag-editor][data-tag-scope="all"]', { timeout: 10000 });
  await sleep(800);
  await page.click('[data-tag-editor][data-tag-scope="all"]');
  await page.waitForSelector("#tag-editor[open] #tag-editor-new", { timeout: 10000 });
  await sleep(500);
  await page.click("#tag-editor-new");
  await sleep(500);
  st = await suggestState("tag-editor-new");
  check("bb tag-new: suggestions appear on focus", st.visible && st.options.length > 0, JSON.stringify(st));
  await page.type("#tag-editor-new", "do");
  await sleep(400);
  st = await suggestState("tag-editor-new");
  check("bb tag-new: typing 'do' narrows to #docs", st.visible && st.options.includes("#docs"), JSON.stringify(st));
  await clickFirstOption("tag-editor-new");
  const bbVal = await ev(() => document.getElementById("tag-editor-new")?.value || "");
  check("bb tag-new: picking writes one bare tag", bbVal === "docs", bbVal);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




