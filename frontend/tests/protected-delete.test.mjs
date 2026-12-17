

// Real-browser test for the protected-delete second confirm (v0.0.30).
//
// Puppeteer + headless Chromium against the real server on a temp data
// dir (same pattern as board-drag-browser.test.mjs): log in as admin,
// create a protected item in each of CopyPasta, MessageBoard and
// Widgets, delete it, and count the confirm modals.
//
// THE RULE: deleting an item marked protected (key-lock) needs TWO
// confirms in sequence — the normal delete confirm first, then a
// protection-specific one that names the item and says it was
// protected ("Are you really sure you want to delete "X"? It was
// marked as protected."). Cancelling at the second modal saves the
// item; confirming both deletes it. An unprotected item still needs
// only the one confirm.
//
// What it proves, per area (CopyPasta card / board post / widget):
//   1. delete protected -> modal 1, confirm -> modal 2 (names the item,
//      says "protected"), cancel at modal 2 -> item survives.
//   2. delete protected -> confirm modal 1 -> confirm modal 2 -> item gone.
//   3. delete unprotected -> one confirm only -> item gone.
// Plus the board's edit-modal delete path (data-action="delete-item"
// in app.ts) gets the same second confirm for a protected post.
//
// Run: node frontend/tests/protected-delete.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-protected-delete-"));
const PORT = 9999;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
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

// The shared confirm modal (app.ts EUConfirm): #confirm-modal is a
// <dialog>; its title/message live in #confirm-title / #confirm-message.
const confirmOpen = (page) => page.waitForFunction(
  () => document.getElementById("confirm-modal")?.open === true,
  { timeout: 5000 },
);
const confirmClosed = (page) => page.waitForFunction(
  () => document.getElementById("confirm-modal")?.open !== true,
  { timeout: 5000 },
);
const confirmTitleIs = (page, text) => page.waitForFunction(
  (t) => document.getElementById("confirm-modal")?.open === true
    && document.getElementById("confirm-title")?.textContent === t,
  { timeout: 5000 },
  text,
);
const confirmText = (page) => page.evaluate(() => ({
  title: document.getElementById("confirm-title")?.textContent ?? "",
  message: document.getElementById("confirm-message")?.textContent ?? "",
}));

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

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.keyboard.press("Enter"),
  ]);

  // ================= CopyPasta =================
  await page.evaluate(async () => {
    const mk = async (title, content) => {
      const fd = new URLSearchParams();
      fd.set("title", title); fd.set("content", content);
      fd.set("language", "plaintext"); fd.set("expires_hours", "0");
      await fetch("/copypasta/notes", { method: "POST", body: fd });
    };
    await mk("Prot card", "protected card content");
    await mk("Plain card", "plain card content");
  });
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  const cpIds = await page.evaluate(() => {
    const m = {};
    document.querySelectorAll(".cp-item").forEach((c) => { m[c.dataset.cpTitle] = c.dataset.cpId; });
    return m;
  });
  await page.evaluate(async (id) => { await fetch(`/copypasta/${id}/protect`, { method: "POST" }); }, cpIds["Prot card"]);
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  const cpCard = (title) => page.evaluate((t) => !!document.querySelector(`.cp-item[data-cp-title="${t}"]`), title);
  check("cp setup: protected card renders protected", await page.evaluate(() =>
    document.querySelector('.cp-item[data-cp-title="Prot card"]').classList.contains("protected-card")));

  // 1. Protected card: modal 1 -> confirm -> modal 2 names it, cancel -> survives.
  await page.click(`.cp-item[data-cp-id="${cpIds["Prot card"]}"] [data-cp-delete]`);
  await page.waitForFunction(() => !document.getElementById("cp-delete-modal").hidden, { timeout: 5000 });
  check("cp protected: first delete modal opens", true);
  check("cp protected: second (protected) modal is NOT open yet", await page.evaluate(() =>
    document.getElementById("cp-delete-protected-modal")?.hidden !== false));
  await page.click("#cp-delete-confirm");
  await page.waitForFunction(() => !document.getElementById("cp-delete-protected-modal").hidden, { timeout: 5000 });
  const cpProtText = await page.evaluate(() => document.getElementById("cp-delete-protected-text").textContent);
  check("cp protected: second modal names the item", cpProtText.includes("Prot card"), cpProtText);
  check("cp protected: second modal says it was protected", cpProtText.includes("marked as protected"), cpProtText);
  await page.click('#cp-delete-protected-modal .cp-modal-foot [data-cp-close="delete-protected"]');
  await sleep(800);
  check("cp protected: cancel at the second modal leaves the card alive", await cpCard("Prot card"));
  check("cp protected: no reload happened after the cancel", await page.evaluate(() =>
    !!document.querySelector('.cp-item[data-cp-title="Prot card"]')));

  // 2. Protected card: confirm both -> deleted.
  await page.click(`.cp-item[data-cp-id="${cpIds["Prot card"]}"] [data-cp-delete]`);
  await page.waitForFunction(() => !document.getElementById("cp-delete-modal").hidden, { timeout: 5000 });
  await page.click("#cp-delete-confirm");
  await page.waitForFunction(() => !document.getElementById("cp-delete-protected-modal").hidden, { timeout: 5000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }),
    page.click("#cp-delete-protected-confirm"),
  ]);
  await page.waitForSelector(".cp-item", { timeout: 10000 }).catch(() => {});
  await sleep(500);
  check("cp protected: confirming both modals deletes the card", !(await cpCard("Prot card")));

  // 3. Unprotected card: one confirm only -> deleted.
  const plainId = await page.evaluate(() => {
    const el = document.querySelector('.cp-item[data-cp-title="Plain card"]');
    return el ? el.dataset.cpId : null;
  });
  check("cp setup: plain card still present", plainId !== null);
  await page.click(`.cp-item[data-cp-id="${plainId}"] [data-cp-delete]`);
  await page.waitForFunction(() => !document.getElementById("cp-delete-modal").hidden, { timeout: 5000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }),
    page.evaluate(() => document.getElementById("cp-delete-confirm").click()),
  ]);
  await sleep(500);
  check("cp unprotected: one confirm deletes the card (no second modal blocked it)", !(await cpCard("Plain card")));

  // 4. Delete-all sweeping up a protected card gets the second modal too.
  await page.evaluate(async () => {
    const mk = async (title, content) => {
      const fd = new URLSearchParams();
      fd.set("title", title); fd.set("content", content);
      fd.set("language", "plaintext"); fd.set("expires_hours", "0");
      await fetch("/copypasta/notes", { method: "POST", body: fd });
    };
    await mk("DA prot", "delete-all protected");
    await mk("DA plain", "delete-all plain");
  });
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  const daProtId = await page.evaluate(() => document.querySelector('.cp-item[data-cp-title="DA prot"]')?.dataset.cpId);
  await page.evaluate(async (id) => { await fetch(`/copypasta/${id}/protect`, { method: "POST" }); }, daProtId);
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  await page.click("#cp-delete-all-btn");
  await page.waitForFunction(() => !document.getElementById("cp-delete-all-modal").hidden, { timeout: 5000 });
  await page.click("#cp-delete-all-confirm");
  await page.waitForFunction(() => !document.getElementById("cp-delete-protected-modal").hidden, { timeout: 5000 });
  const daText = await page.evaluate(() => document.getElementById("cp-delete-protected-text").textContent);
  check("cp delete-all: second modal says protected items are in the sweep", daText.includes("marked as protected") && daText.includes("1 of them is"), daText);
  await page.click('#cp-delete-protected-modal .cp-modal-foot [data-cp-close="delete-protected"]');
  await sleep(800);
  check("cp delete-all: cancel at the second modal leaves both cards alive", (await cpCard("DA prot")) && (await cpCard("DA plain")));
  await page.click("#cp-delete-all-btn");
  await page.waitForFunction(() => !document.getElementById("cp-delete-all-modal").hidden, { timeout: 5000 });
  await page.click("#cp-delete-all-confirm");
  await page.waitForFunction(() => !document.getElementById("cp-delete-protected-modal").hidden, { timeout: 5000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }),
    page.click("#cp-delete-protected-confirm"),
  ]);
  await sleep(500);
  check("cp delete-all: confirming both modals deletes everything", !(await cpCard("DA prot")) && !(await cpCard("DA plain")));

  // ================= MessageBoard =================
  const mkPost = (title) => page.evaluate(async (t) => {
    const fd = new URLSearchParams();
    fd.set("author", "admin"); fd.set("title", t); fd.set("html", `<p>${t} body</p>`);
    const r = await fetch("/panels/board/posts", { method: "POST", body: fd });
    return r.status;
  }, title);
  check("board setup: protected post created", (await mkPost("Prot post")) === 200);
  check("board setup: plain post created", (await mkPost("Plain post")) === 200);
  check("board setup: edit-modal post created", (await mkPost("Prot post edit")) === 200);
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-post-id]", { timeout: 10000 });
  await sleep(500);
  const postId = (title) => page.evaluate((t) => {
    // Exact title match on the title element — NOT innerText
    // substring: "Prot post" is a prefix of "Prot post edit", and
    // a substring find would return the wrong post (and the
    // protect loop would then toggle the same post twice, leaving
    // it unprotected).
    const el = [...document.querySelectorAll("[data-post-id]")].find((p) => {
      const name = p.querySelector(".post-title")?.textContent?.trim()
        || p.querySelector("h3")?.textContent?.trim();
      return name === t;
    });
    return el ? el.dataset.postId : null;
  }, title);
  const protPostId = await postId("Prot post");
  const plainPostId = await postId("Plain post");
  const editPostId = await postId("Prot post edit");
  check("board setup: all three posts found", Boolean(protPostId && plainPostId && editPostId), `${protPostId} / ${plainPostId} / ${editPostId}`);
  for (const id of [protPostId, editPostId]) {
    await page.evaluate(async (pid) => { await fetch(`/panels/board/posts/${pid}/protect`, { method: "POST" }); }, id);
  }
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-post-id]", { timeout: 10000 });
  await sleep(500);
  const postPresent = (id) => page.evaluate((pid) => !!document.querySelector(`[data-post-id="${pid}"]`), id);

  // 1. Protected post (row button): modal 1 -> confirm -> modal 2, cancel -> survives.
  await page.click(`[data-post-id="${protPostId}"] [data-action="delete-post"]`);
  await confirmTitleIs(page, "Delete this post?");
  const b1 = await confirmText(page);
  check("board protected: first confirm asks to delete the post", b1.message.includes("cannot be undone"), b1.message);
  await page.click("#confirm-ok");
  await confirmTitleIs(page, "Delete protected post?");
  const b2 = await confirmText(page);
  check("board protected: second confirm names the post", b2.message.includes("Prot post"), b2.message);
  check("board protected: second confirm says it was protected", b2.message.includes("marked as protected"), b2.message);
  await page.click("#confirm-cancel");
  await confirmClosed(page);
  await sleep(500);
  check("board protected: cancel at the second modal leaves the post alive", await postPresent(protPostId));

  // 2. Protected post: confirm both -> deleted.
  await page.click(`[data-post-id="${protPostId}"] [data-action="delete-post"]`);
  await confirmTitleIs(page, "Delete this post?");
  await page.click("#confirm-ok");
  await confirmTitleIs(page, "Delete protected post?");
  await page.click("#confirm-ok");
  await page.waitForFunction((pid) => !document.querySelector(`[data-post-id="${pid}"]`), { timeout: 10000 }, protPostId);
  check("board protected: confirming both modals deletes the post", !(await postPresent(protPostId)));

  // 3. Unprotected post: one confirm only -> deleted.
  await page.click(`[data-post-id="${plainPostId}"] [data-action="delete-post"]`);
  await confirmTitleIs(page, "Delete this post?");
  await page.click("#confirm-ok");
  await page.waitForFunction((pid) => !document.querySelector(`[data-post-id="${pid}"]`), { timeout: 10000 }, plainPostId);
  check("board unprotected: one confirm deletes the post", !(await postPresent(plainPostId)));
  await sleep(300);
  check("board unprotected: no second confirm appeared (dialog stayed closed)", await page.evaluate(() =>
    document.getElementById("confirm-modal").open !== true));

  // 4. Protected post via the EDIT-modal delete button (same second confirm).
  await page.click(`[data-post-id="${editPostId}"] [hx-get$="/edit"]`);
  await page.waitForSelector('#composer [data-action="delete-item"]', { timeout: 10000 });
  await page.click('#composer [data-action="delete-item"]');
  await confirmTitleIs(page, "Delete this item?");
  await page.click("#confirm-ok");
  await confirmTitleIs(page, "Delete protected post?");
  const b4 = await confirmText(page);
  check("board edit-modal: second confirm names the protected post", b4.message.includes("Prot post edit"), b4.message);
  await page.click("#confirm-ok");
  await page.waitForFunction((pid) => !document.querySelector(`[data-post-id="${pid}"]`), { timeout: 10000 }, editPostId);
  check("board edit-modal: confirming both deletes the protected post", !(await postPresent(editPostId)));

  // ================= Widgets =================
  const mkWidget = (title) => page.evaluate(async (t) => {
    const fd = new URLSearchParams();
    fd.set("title", t); fd.set("html", "<p>hi</p>"); fd.set("js", "console.log('hi')");
    const r = await fetch("/panels/widgets", { method: "POST", body: fd });
    return r.status;
  }, title);
  check("widget setup: protected widget created", (await mkWidget("Prot widget")) === 200);
  check("widget setup: plain widget created", (await mkWidget("Plain widget")) === 200);
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-widget-row]", { timeout: 10000 });
  await sleep(500);
  const widgetId = (title) => page.evaluate((t) => {
    const row = [...document.querySelectorAll("[data-widget-row]")].find((r) => r.querySelector(".widget-name")?.textContent.trim() === t);
    return row ? row.dataset.widgetRow : null;
  }, title);
  const protWidgetId = await widgetId("Prot widget");
  const plainWidgetId = await widgetId("Plain widget");
  check("widget setup: both widgets found", Boolean(protWidgetId && plainWidgetId), `${protWidgetId} / ${plainWidgetId}`);
  await page.evaluate(async (id) => { await fetch(`/panels/widgets/${id}/protect`, { method: "POST" }); }, protWidgetId);
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-widget-row]", { timeout: 10000 });
  await sleep(500);
  const widgetPresent = (id) => page.evaluate((wid) => !!document.querySelector(`[data-widget-row="${wid}"]`), id);
  check("widget setup: protected widget row carries data-protected", await page.evaluate((wid) =>
    document.querySelector(`[data-widget-row="${wid}"]`)?.dataset.protected === "1", protWidgetId));

  // 1. Protected widget: modal 1 -> confirm -> modal 2, cancel -> survives.
  await page.click(`[data-widget-row="${protWidgetId}"] button[hx-delete="/panels/widgets/${protWidgetId}"]`);
  await confirmTitleIs(page, "Delete widget?");
  await page.click("#confirm-ok");
  await confirmTitleIs(page, "Delete protected widget?");
  const w2 = await confirmText(page);
  check("widget protected: second confirm names the widget", w2.message.includes("Prot widget"), w2.message);
  check("widget protected: second confirm says it was protected", w2.message.includes("marked as protected"), w2.message);
  await page.click("#confirm-cancel");
  await confirmClosed(page);
  await sleep(500);
  check("widget protected: cancel at the second modal leaves the widget alive", await widgetPresent(protWidgetId));

  // 2. Protected widget: confirm both -> deleted.
  await page.click(`[data-widget-row="${protWidgetId}"] button[hx-delete="/panels/widgets/${protWidgetId}"]`);
  await confirmTitleIs(page, "Delete widget?");
  await page.click("#confirm-ok");
  await confirmTitleIs(page, "Delete protected widget?");
  await page.click("#confirm-ok");
  await page.waitForFunction((wid) => !document.querySelector(`[data-widget-row="${wid}"]`), { timeout: 10000 }, protWidgetId);
  check("widget protected: confirming both modals deletes the widget", !(await widgetPresent(protWidgetId)));

  // 3. Unprotected widget: one confirm only -> deleted.
  // v0.0.53 (item 1): the widgets header slimmed down (filter
  // in the head row), which shifted this swap's timing — the
  // row-gone wait above resolves mid-swap, and clicking the
  // just-swapped-in button before htmx finishes processing it
  // is a no-op (probed: htmx:confirm never fires). Wait for
  // the swap's own completion signal — the undo toast — then
  // click. Same assertions; only the synchronization is real.
  await page.waitForSelector(".toast.undo.show", { timeout: 5000 }).catch(() => {});
  await sleep(200);
  await page.click(`[data-widget-row="${plainWidgetId}"] button[hx-delete="/panels/widgets/${plainWidgetId}"]`);
  await confirmTitleIs(page, "Delete widget?");
  await page.click("#confirm-ok");
  await page.waitForFunction((wid) => !document.querySelector(`[data-widget-row="${wid}"]`), { timeout: 10000 }, plainWidgetId);
  check("widget unprotected: one confirm deletes the widget", !(await widgetPresent(plainWidgetId)));
  await sleep(300);
  check("widget unprotected: no second confirm appeared (dialog stayed closed)", await page.evaluate(() =>
    document.getElementById("confirm-modal").open !== true));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




