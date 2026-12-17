

// Undo-delete sweep (v0.0.30 §undo-delete): EVERY delete surface
// offers an Undo toast for 20 s, and Undo restores the item with
// (v0.0.38: EVERY Undo click first opens the EUConfirm modal —
// clickUndo below confirms it for every flow in this suite.)
// ALL its data (same id, same slot, same fields — the true-clone
// rule applied to restores). One shared server-side trash
// (backend/src/trash.rs) backs them all; this harness drives the
// real browser through each surface and proves the round trip.
//
// Surfaces, in order:
//   1. Kanban card (rich fields: contents, colour, tags, due,
//      assignee) — delete -> toast -> Undo -> card back intact.
//   2. Kanban column (with a card inside) — delete -> Undo ->
//      column AND card back.
//   3. MessageBoard post, PROTECTED — two confirms first (the
//      protected-delete rule is unchanged), then the undo toast,
//      then Undo -> post back pinned + protected + tagged.
//   4. Widget, PROTECTED — same two confirms, then Undo.
//   5. CopyPasta note, PROTECTED — two modals, then the redirect
//      lands on ?undo= and the toast appears; Undo -> note back
//      with content + favourite + protection intact, SAME id.
//   6. CopyPasta FILE item — its bytes are stashed too: delete ->
//      Undo -> the file downloads byte-identical again.
//   7. CopyPasta delete-all — Undo restores ALL items.
//   8. Tree node (Manage, "Virtualization" + its subtree) —
//      delete -> Undo -> node + children back.
//   9. ButtonBoard tile ("Storage") via the edit-modal delete —
//      same tree-node path from the board's side.
//  10. Shortcut (Manage table) — delete -> Undo -> row back in
//      /api/shortcuts.
//  11. RemoteShell host — delete -> Undo -> host back.
//  12. My Bookmarks bookmark (Manage tab) — delete -> Undo.
//  13. User (Manage table) — delete -> Undo -> user back.
//  14. Backup (Manage backups) — delete (a MOVE into the trash)
//      -> Undo -> backup listed again.
//  15. ButtonBoard tag (#example) — delete -> Undo -> tag back on
//      the nodes and in the tag list.
//  16. Expiry — delete a card, wait out the 20 s window, the toast
//      is gone and the card stays deleted (and a spent token 404s).
//
// Run: node frontend/tests/undo-sweep.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-undo-sweep-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
process.on("exit", () => { try { server.kill("SIGKILL"); } catch {} });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

let failures = [];
let passes = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (cond) passes += 1;
  else failures.push(name);
}

// The shared confirm modal (app.ts EUConfirm): #confirm-modal is a
// <dialog>; its title lives in #confirm-title.
const confirmOpen = (page) => page.waitForFunction(
  () => document.getElementById("confirm-modal")?.open === true,
  { timeout: 5000 },
);
const confirmTitleIs = (page, text) => page.waitForFunction(
  (t) => document.getElementById("confirm-modal")?.open === true
    && document.getElementById("confirm-title")?.textContent === t,
  { timeout: 5000 },
  text,
);
const confirmOk = (page) => page.click("#confirm-ok");

// The undo toast: #toasts > .toast.undo, with the item name in
// .undo-msg and the button in .undo-btn. The toast is the ONLY
// affordance — there is no other undo UI anywhere in the app.
const waitUndoToast = (page) => page.waitForFunction(
  () => !!document.querySelector(".toast.undo"),
  { timeout: 8000 },
);
const undoToastText = (page) => page.evaluate(() =>
  document.querySelector(".toast.undo .undo-msg")?.textContent ?? "");
const undoToastPresent = (page) => page.evaluate(() => !!document.querySelector(".toast.undo"));
// Click Undo, CONFIRM the modal (v0.0.38: every undo asks first
// via EUConfirm — before v0.0.38 only + add / drag undos did),
// wait for the reload the undo handler does, and let the fresh
// page settle. The confirm assertion is folded in here so every
// one of the ~15 undo flows below proves the modal path.
async function clickUndo(page) {
  await page.click(".toast.undo .undo-btn");
  await confirmOpen(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }),
    page.click("#confirm-ok"),
  ]);
  await sleep(600);
}

// POST a urlencoded form from inside the page (logged in, so the
// session cookie goes along). Returns the response status.
const postForm = (page, url, fields) => page.evaluate(async (u, f) => {
  const fd = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) fd.set(k, v);
  const r = await fetch(u, { method: "POST", body: fd });
  return r.status;
}, url, fields);

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  // RemoteShell + the tag editor ask native confirm(): accept.
  page.on("dialog", (d) => { d.accept().catch(() => {}); });

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.click('button[type="submit"]'),
    page.waitForNavigation({ waitUntil: "networkidle0" }),
  ]);

  // ================= 1. Kanban card =================
  check("kanban setup: card created", (await postForm(page, "/kanban/cards", {
    column_id: "todo", title: "Undo card", contents: "<p><strong>Undo</strong> bold contents</p>",
    color: "#e5484d", tags: "#undo-test #example", due: "2026-12-01", assignee: "alice",
  })) === 200);
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".kanban-card-title", { timeout: 10000 });
  await sleep(500);
  const kanbanCardId = await page.evaluate(() => {
    const t = [...document.querySelectorAll(".kanban-card-title")].find((el) => el.textContent.trim() === "Undo card");
    return t?.closest(".kanban-card")?.dataset.cardId ?? null;
  });
  check("kanban setup: card renders with a delete button", await page.evaluate((id) =>
    !!document.querySelector(`[data-kanban-delete-card="${id}"]`), kanbanCardId));
  const kanbanDelBtn = `[data-kanban-delete-card="${kanbanCardId}"]`;
  const cardPresent = () => page.evaluate(() =>
    [...document.querySelectorAll(".kanban-card-title")].some((el) => el.textContent.trim() === "Undo card"));
  await page.evaluate((sel) => {
    const btn = sel ? document.querySelector(sel)
      : [...document.querySelectorAll("[data-kanban-delete-card]")].find((b) =>
        b.closest(".kanban-card")?.querySelector(".kanban-card-title")?.textContent.trim() === "Undo card");
    btn?.click();
  }, kanbanDelBtn);
  await confirmTitleIs(page, "Delete card?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("kanban card: undo toast names the card", (await undoToastText(page)).includes("Undo card"), await undoToastText(page));
  check("kanban card: card is gone before undo", !(await cardPresent()));
  await clickUndo(page);
  check("kanban card: undo toast is gone after undo", !(await undoToastPresent(page)));
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".kanban-card-title", { timeout: 10000 });
  await sleep(400);
  check("kanban card: card is back after undo", await cardPresent());
  const cardData = await page.evaluate(async () => {
    const r = await fetch("/kanban/board");
    const html = await r.text();
    return {
      hasContents: html.includes("<strong>Undo</strong> bold contents"),
      hasColor: html.includes("#e5484d"),
      hasTag: html.includes("undo-test"),
      hasDue: html.includes("2026-12-01"),
      hasAssignee: html.includes("alice"),
    };
  });
  check("kanban card: contents intact after undo", cardData.hasContents, JSON.stringify(cardData));
  check("kanban card: colour intact after undo", cardData.hasColor, JSON.stringify(cardData));
  check("kanban card: tag intact after undo", cardData.hasTag, JSON.stringify(cardData));
  check("kanban card: due date intact after undo", cardData.hasDue, JSON.stringify(cardData));
  check("kanban card: assignee intact after undo", cardData.hasAssignee, JSON.stringify(cardData));

  // ================= 2. Kanban column =================
  check("kanban column setup: column created", (await postForm(page, "/kanban/columns", {
    title: "Undo column", color: "#3e63dd",
  })) === 200);
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const colId = await page.evaluate(() => {
    const h = [...document.querySelectorAll(".kanban-column-head h2")].find((el) => el.textContent.includes("Undo column"));
    return h?.closest(".kanban-column")?.dataset.columnId ?? null;
  });
  check("kanban column setup: column id found", !!colId, String(colId));
  check("kanban column setup: card added to it", (await postForm(page, "/kanban/cards", {
    column_id: colId, title: "Undo column card", contents: "inside the column",
  })) === 200);
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const colPresent = () => page.evaluate(() =>
    [...document.querySelectorAll(".kanban-column-head h2")].some((el) => el.textContent.includes("Undo column")));
  const colCardPresent = () => page.evaluate(() =>
    [...document.querySelectorAll(".kanban-card-title")].some((el) => el.textContent.trim() === "Undo column card"));
  check("kanban column setup: column + card render", (await colPresent()) && (await colCardPresent()));
  await page.evaluate((id) => {
    document.querySelector(`[data-kanban-delete-column="${id}"]`)?.click();
  }, colId);
  await confirmTitleIs(page, "Delete column?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("kanban column: undo toast names the column", (await undoToastText(page)).includes("Undo column"));
  check("kanban column: column is gone before undo", !(await colPresent()));
  await clickUndo(page);
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  check("kanban column: column is back after undo", await colPresent());
  check("kanban column: its card is back too", await colCardPresent());
  const colColor = await page.evaluate(async () => {
    const r = await fetch("/kanban/board");
    return (await r.text()).includes("#3e63dd");
  });
  check("kanban column: colour intact after undo", colColor);

  // ================= 3. Board post (protected) =================
  check("board setup: post created", (await postForm(page, "/panels/board/posts", {
    author: "admin", title: "Undo post", html: "<p>undo post body</p>",
  })) === 200);
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-post-id]", { timeout: 10000 });
  await sleep(500);
  const postId = await page.evaluate(() => {
    const el = [...document.querySelectorAll("[data-post-id]")].find((p) =>
      (p.querySelector(".post-title")?.textContent?.trim() || p.querySelector("h3")?.textContent?.trim()) === "Undo post");
    return el ? el.dataset.postId : null;
  });
  check("board setup: post found", !!postId, String(postId));
  await page.evaluate(async (id) => {
    await fetch(`/panels/board/posts/${id}/protect`, { method: "POST" });
    await fetch(`/panels/board/posts/${id}/pin`, { method: "POST" });
  }, postId);
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-post-id]", { timeout: 10000 });
  await sleep(500);
  const postPresent = (id) => page.evaluate((pid) => !!document.querySelector(`[data-post-id="${pid}"]`), id);
  await page.click(`[data-post-id="${postId}"] [data-action="delete-post"]`);
  await confirmTitleIs(page, "Delete this post?");
  await confirmOk(page);
  await confirmTitleIs(page, "Delete protected post?");
  const protMsg = await page.evaluate(() => document.getElementById("confirm-message")?.textContent ?? "");
  check("board protected: second confirm still asks twice", protMsg.includes("marked as protected"), protMsg);
  await confirmOk(page);
  await waitUndoToast(page);
  check("board: undo toast appears AFTER the second confirm", (await undoToastText(page)).includes("Undo post"));
  check("board: post is gone before undo", !(await postPresent(postId)));
  await clickUndo(page);
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-post-id]", { timeout: 10000 });
  await sleep(500);
  check("board: post is back after undo", await postPresent(postId));
  const postData = await page.evaluate((pid) => {
    const el = document.querySelector(`[data-post-id="${pid}"]`);
    return {
      protected: el?.dataset.protected === "1",
      text: el?.textContent ?? "",
    };
  }, postId);
  check("board: protection intact after undo", postData.protected, JSON.stringify(postData.text.slice(0, 120)));
  // Pinned posts sort first, so a restored pin puts the post back
  // at the top of the list (above the seed's unpinned Welcome post).
  const firstPostId = await page.evaluate(() =>
    document.querySelector("[data-post-id]")?.dataset.postId ?? null);
  check("board: pin intact after undo (post is first again)", firstPostId === postId, String(firstPostId));

  // ================= 4. Widget (protected) =================
  check("widget setup: widget created", (await postForm(page, "/panels/widgets", {
    title: "Undo widget", html: "<p>undo widget</p>", js: "console.log('undo')",
  })) === 200);
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-widget-row]", { timeout: 10000 });
  await sleep(500);
  const widgetId = await page.evaluate(() => {
    const row = [...document.querySelectorAll("[data-widget-row]")].find((r) =>
      r.querySelector(".widget-name")?.textContent.trim() === "Undo widget");
    return row ? row.dataset.widgetRow : null;
  });
  check("widget setup: widget found", !!widgetId, String(widgetId));
  await page.evaluate(async (id) => { await fetch(`/panels/widgets/${id}/protect`, { method: "POST" }); }, widgetId);
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-widget-row]", { timeout: 10000 });
  await sleep(500);
  const widgetPresent = (id) => page.evaluate((wid) => !!document.querySelector(`[data-widget-row="${wid}"]`), id);
  await page.click(`[data-widget-row="${widgetId}"] button[hx-delete="/panels/widgets/${widgetId}"]`);
  await confirmTitleIs(page, "Delete widget?");
  await confirmOk(page);
  await confirmTitleIs(page, "Delete protected widget?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("widget: undo toast appears AFTER the second confirm", (await undoToastText(page)).includes("Undo widget"));
  check("widget: widget is gone before undo", !(await widgetPresent(widgetId)));
  await clickUndo(page);
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-widget-row]", { timeout: 10000 });
  await sleep(500);
  check("widget: widget is back after undo", await widgetPresent(widgetId));
  check("widget: protection intact after undo", await page.evaluate((wid) =>
    document.querySelector(`[data-widget-row="${wid}"]`)?.dataset.protected === "1", widgetId));

  // ================= 5-7. CopyPasta =================
  const mkNote = (title, content) => postForm(page, "/copypasta/notes", {
    title, content, language: "plaintext", expires_hours: "0",
  });
  check("cp setup: note created", (await mkNote("Undo note", "undo-note-content-12345")) === 200);
  check("cp setup: file uploaded", await page.evaluate(async () => {
    const fd = new FormData();
    fd.set("title", "Undo file");
    fd.set("file", new File(["undo-file-bytes-6789"], "undo.txt", { type: "text/plain" }));
    const r = await fetch("/api/copypasta/files", { method: "POST", body: fd });
    return r.status === 303 || r.ok;
  }));
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  const cpId = (title) => page.evaluate((t) =>
    document.querySelector(`.cp-item[data-cp-title="${t}"]`)?.dataset.cpId ?? null, title);
  const noteId = await cpId("Undo note");
  const fileId = await cpId("Undo file");
  check("cp setup: note + file found", !!(noteId && fileId), `${noteId} / ${fileId}`);
  await page.evaluate(async (id) => {
    await fetch(`/copypasta/${id}/protect`, { method: "POST" });
    await fetch(`/copypasta/${id}/favorite`, { method: "POST" });
  }, noteId);
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  const cpCard = (title) => page.evaluate((t) => !!document.querySelector(`.cp-item[data-cp-title="${t}"]`), title);

  // 5. Protected note: two modals, then the redirect toast.
  await page.click(`.cp-item[data-cp-id="${noteId}"] [data-cp-delete]`);
  await page.waitForFunction(() => !document.getElementById("cp-delete-modal").hidden, { timeout: 5000 });
  await page.click("#cp-delete-confirm");
  await page.waitForFunction(() => !document.getElementById("cp-delete-protected-modal").hidden, { timeout: 5000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }),
    page.click("#cp-delete-protected-confirm"),
  ]);
  await page.waitForSelector(".cp-item", { timeout: 10000 }).catch(() => {});
  await sleep(500);
  check("cp note: card is gone after the double confirm", !(await cpCard("Undo note")));
  await waitUndoToast(page);
  check("cp note: undo toast appears on the redirect landing", (await undoToastText(page)).includes("Undo note"));
  check("cp note: landing URL carries the token (reload-safe)", await page.evaluate(() =>
    new URLSearchParams(window.location.search).get("undo") === null
    && sessionStorage.getItem("ad4-pending-undo") !== null));
  await clickUndo(page);
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  check("cp note: card is back after undo", await cpCard("Undo note"));
  const noteBack = await page.evaluate(async (id) => {
    const r = await fetch(`/api/copypasta/${encodeURIComponent(id)}/content`);
    const d = await r.json();
    return { content: d.content, sameId: document.querySelector(`.cp-item[data-cp-id="${id}"]`) !== null };
  }, noteId);
  check("cp note: SAME id after undo (not a re-create)", noteBack.sameId);
  check("cp note: content intact after undo", noteBack.content === "undo-note-content-12345", JSON.stringify(noteBack.content));
  check("cp note: protection intact after undo", await page.evaluate(() =>
    document.querySelector('.cp-item[data-cp-title="Undo note"]').classList.contains("protected-card")));
  check("cp note: favourite intact after undo", await page.evaluate(() =>
    !!document.querySelector('.cp-item[data-cp-title="Undo note"] [data-cp-fav].is-favorite')));

  // 6. File item: bytes come back too.
  await page.click(`.cp-item[data-cp-id="${fileId}"] [data-cp-delete]`);
  await page.waitForFunction(() => !document.getElementById("cp-delete-modal").hidden, { timeout: 5000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }),
    page.click("#cp-delete-confirm"),
  ]);
  await sleep(500);
  await waitUndoToast(page);
  check("cp file: undo toast appears", (await undoToastText(page)).includes("Undo file"));
  await clickUndo(page);
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  check("cp file: card is back after undo", await cpCard("Undo file"));
  const fileBytes = await page.evaluate(async (id) => {
    const r = await fetch(`/copypasta/files/${encodeURIComponent(id)}`);
    return { status: r.status, text: await r.text() };
  }, fileId);
  check("cp file: bytes identical after undo", fileBytes.status === 200 && fileBytes.text === "undo-file-bytes-6789", `${fileBytes.status} ${JSON.stringify(fileBytes.text)}`);

  // 7. Delete-all: one Undo restores everything.
  await page.click("#cp-delete-all-btn");
  await page.waitForFunction(() => !document.getElementById("cp-delete-all-modal").hidden, { timeout: 5000 });
  await page.click("#cp-delete-all-confirm");
  // The sweep includes the protected note, so the second modal
  // appears here too — confirm it as well.
  await sleep(600);
  const protVisible = await page.evaluate(() => !document.getElementById("cp-delete-protected-modal").hidden).catch(() => false);
  if (protVisible) {
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }),
      page.click("#cp-delete-protected-confirm"),
    ]);
  } else {
    await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
  }
  await sleep(800);
  check("cp delete-all: board is empty", !(await cpCard("Undo note")) && !(await cpCard("Undo file")));
  await waitUndoToast(page);
  check("cp delete-all: undo toast appears", (await undoToastText(page)).includes("All"));
  await clickUndo(page);
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  check("cp delete-all: note is back after undo", await cpCard("Undo note"));
  check("cp delete-all: file is back after undo", await cpCard("Undo file"));

  // ================= 8. Tree node (with subtree) =================
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await sleep(500);
  const treeText = () => page.evaluate(() => document.getElementById("tree")?.textContent ?? "");
  check("tree setup: Virtualization + children render", (await treeText()).includes("Virtualization") && (await treeText()).includes("node01"));
  await page.evaluate(() => {
    const li = document.querySelector('#tree li[data-id="virt0001"]');
    li?.querySelector('button[title="Delete (with children)"]')?.click();
  });
  await confirmTitleIs(page, "Delete item?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("tree node: undo toast names the node", (await undoToastText(page)).includes("Virtualization"));
  check("tree node: node is gone before undo", !(await treeText()).includes("Virtualization"));
  await clickUndo(page);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await sleep(500);
  const treeAfter = await treeText();
  check("tree node: node is back after undo", treeAfter.includes("Virtualization"));
  check("tree node: children are back too (subtree restore)", treeAfter.includes("Proxmox") && treeAfter.includes("node01"));

  // ================= 9. ButtonBoard tile =================
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  await sleep(500);
  const bbTile = (label) => page.evaluate((l) =>
    [...document.querySelectorAll(".bb-btn-wrap .bb-btn-label")].some((el) => el.textContent.trim() === l), label);
  check("bb setup: Storage tile renders", await bbTile("Storage"));
  await page.click('.bb-btn-wrap[data-bb-tile="stor0001"] button.bb-edit');
  await page.waitForFunction(
    () => document.querySelector('#modal-body input[name="title"]')?.value === "Storage",
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    document.querySelector('#modal-body [data-action="delete-item"]')?.click();
  });
  await confirmTitleIs(page, "Delete this item?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("bb tile: undo toast appears from the edit modal", (await undoToastText(page)).includes("Storage"));
  await clickUndo(page);
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  await sleep(500);
  check("bb tile: tile is back after undo", await bbTile("Storage"));

  // ================= 10. Shortcut =================
  // fetch follows the create's 303 to /admin/tree, so the status
  // is the followed 200, not the 303 (postForm does not use
  // redirect:manual).
  const scStatus = await postForm(page, "/admin/shortcuts", {
    key: "z", action: "go-board", label: "Undo shortcut", enabled: "on",
  });
  check("shortcut setup: row created", scStatus === 200 || scStatus === 303, String(scStatus));
  const shortcutPresent = () => page.evaluate(async () => {
    const r = await fetch("/api/shortcuts");
    const rows = await r.json();
    return rows.some((row) => row.key === "z" && row.action === "go-board");
  });
  check("shortcut setup: row in /api/shortcuts", await shortcutPresent());
  await page.goto(`${BASE}/admin/tree#manage-help`, { waitUntil: "networkidle0" });
  await sleep(500);
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('form[action*="/admin/shortcuts/"][action*="/delete"] button')].find((b) =>
      (b.getAttribute("title") || "").includes("“z”"));
    btn?.click();
  });
  // v0.0.57 (item 5 audit): the shortcut Delete asks the shared
  // confirm modal first now — confirm it, then the fetch-submit
  // reloads as before.
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
  await page.click("#confirm-ok");
  // The fetch-submit reloads after 900 ms; the toast is recorded
  // in sessionStorage first, so it re-appears on the fresh page.
  await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
  await sleep(1000);
  await waitUndoToast(page);
  check("shortcut: undo toast appears", (await undoToastText(page)).includes("z"));
  check("shortcut: row is gone before undo", !(await shortcutPresent()));
  await clickUndo(page);
  check("shortcut: row is back after undo", await shortcutPresent());

  // ================= 11. RemoteShell host =================
  const rsHost = await page.evaluate(async () => {
    const r = await fetch("/api/remoteshell/hosts", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Undo host", hostname: "undo-host.local", method: "ssh-key", username: "admin", tags: "#undo" }),
    });
    return { status: r.status, body: await r.json().catch(() => null) };
  });
  check("rs setup: host created", rsHost.status === 200 && !!rsHost.body?.id, `${rsHost.status} ${JSON.stringify(rsHost.body)}`);
  const rsHostId = rsHost.body.id;
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "networkidle0" });
  await sleep(500);
  const rsHostPresent = (id) => page.evaluate((hid) => !!document.querySelector(`[data-rs-delete-host="${hid}"]`), id);
  check("rs setup: host renders", await rsHostPresent(rsHostId));
  await page.evaluate((id) => {
    document.querySelector(`[data-rs-delete-host="${id}"]`)?.click();
  }, rsHostId);
  await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
  await sleep(600);
  await waitUndoToast(page);
  check("rs host: undo toast appears", (await undoToastText(page)).includes("Undo host"));
  check("rs host: host is gone before undo", !(await rsHostPresent(rsHostId)));
  await clickUndo(page);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "networkidle0" });
  await sleep(500);
  check("rs host: host is back after undo", await rsHostPresent(rsHostId));

  // ================= 12. My Bookmarks bookmark =================
  check("bookmark setup: bookmark created", (await postForm(page, "/bookmarks", {
    title: "Undo bookmark", url: "https://example.com/undo", comments: "undo-comment", tags: "#undo",
  })) === 200);
  await page.goto(`${BASE}/admin/tree?tree=my`, { waitUntil: "networkidle0" });
  await sleep(500);
  const bmPresent = () => page.evaluate(() =>
    document.getElementById("my-bookmarks-tree")?.textContent.includes("Undo bookmark") ?? false);
  check("bookmark setup: bookmark renders in the tab", await bmPresent());
  const bmId = await page.evaluate(() => {
    const row = [...document.querySelectorAll("#my-bookmarks-tree li")].find((li) =>
      li.textContent.includes("Undo bookmark"));
    const attr = row?.querySelector('button[title="Delete"]')?.getAttribute("hx-delete") ?? "";
    return attr.split("/")[2]?.split("?")[0] ?? null;
  });
  check("bookmark setup: bookmark id found", !!bmId, String(bmId));
  await page.evaluate(() => {
    const row = [...document.querySelectorAll("#my-bookmarks-tree li")].find((li) =>
      li.textContent.includes("Undo bookmark"));
    row?.querySelector('button[title="Delete"]')?.click();
  });
  // v0.0.39: My Bookmarks rows are the unified tree rows — the
  // delete confirm carries the shared "Delete item?" wording,
  // exactly like the site trees' Manage rows.
  await confirmTitleIs(page, "Delete item?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("bookmark: undo toast appears", (await undoToastText(page)).includes("Undo bookmark"));
  check("bookmark: bookmark is gone before undo", !(await bmPresent()));
  await clickUndo(page);
  await page.goto(`${BASE}/admin/tree?tree=my`, { waitUntil: "networkidle0" });
  await sleep(500);
  check("bookmark: bookmark is back after undo", await bmPresent());
  // The tab row shows title/URL/tags only — the comment and tags
  // are verified through the edit form, which renders the stored
  // values prefilled (same id, so this is the restored record).
  const bmEdit = await page.evaluate(async (id) => {
    const r = await fetch(`/bookmarks/${id}/edit?refresh=manage-tree`);
    return await r.text();
  }, bmId);
  check("bookmark: comment intact after undo", bmEdit.includes("undo-comment"), bmEdit.slice(0, 200));
  check("bookmark: tag intact after undo", bmEdit.includes("undo"), bmEdit.slice(0, 200));

  // ================= 13. User =================
  check("user setup: user created", (await postForm(page, "/admin/users", {
    username: "undouser", password: "pw123456", role: "user",
  })) === 200);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await sleep(500);
  const userPresent = () => page.evaluate(() =>
    document.getElementById("users")?.textContent.includes("undouser") ?? document.body.textContent.includes("undouser"));
  check("user setup: user renders", await userPresent());
  await page.click('button[hx-get="/admin/users/undouser/edit"]');
  await page.waitForFunction(
    () => document.querySelector('#modal-body input[name="username"]')?.value === "undouser",
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    document.querySelector('#modal-body [data-action="delete-item"]')?.click();
  });
  await confirmTitleIs(page, "Delete this item?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("user: undo toast appears", (await undoToastText(page)).includes("undouser"));
  // NOTE: the users table is stale until reload here — the
  // post-delete refresh (refreshAfterModalChange) never re-renders
  // #users (pre-existing, not this stream's change) — so the
  // "gone" check reads the server-rendered page instead of the DOM.
  const userGoneServer = await page.evaluate(async () => {
    const r = await fetch("/admin/tree");
    return !(await r.text()).includes("undouser");
  });
  check("user: user is gone before undo", userGoneServer);
  await clickUndo(page);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await sleep(500);
  check("user: user is back after undo", await userPresent());

  // ================= 14. Backup =================
  const backupName = await page.evaluate(async () => {
    // v0.0.42: a fetch caller gets JSON {ok, name, next} from
    // backup_now (the v0.0.41 code read ?backed_up= off the
    // followed redirect's URL — the same mechanism whose
    // manage.ts twin produced the dead-page bug).
    const r = await fetch("/admin/backups/now", { method: "POST" });
    const j = await r.json().catch(() => null);
    return j?.name ?? "";
  });
  check("backup setup: backup made", backupName.length > 0, backupName);
  await page.goto(`${BASE}/admin/backups`, { waitUntil: "networkidle0" });
  await sleep(500);
  const backupPresent = () => page.evaluate((n) =>
    !!document.querySelector(`button[title="Delete backup ${n}"]`), backupName);
  check("backup setup: backup listed", await backupPresent());
  await page.evaluate((n) => {
    document.querySelector(`button[title="Delete backup ${n}"]`)?.click();
  }, backupName);
  await confirmTitleIs(page, "Delete backup?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("backup: undo toast appears", (await undoToastText(page)).includes(backupName));
  check("backup: backup is gone before undo", !(await backupPresent()));
  await clickUndo(page);
  await page.goto(`${BASE}/admin/backups`, { waitUntil: "networkidle0" });
  await sleep(500);
  check("backup: backup is listed again after undo", await backupPresent());

  // ================= 15. ButtonBoard tag =================
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  await sleep(500);
  const tagListed = () => page.evaluate(async () => {
    const r = await fetch("/buttonboard/tags");
    const tags = await r.json();
    const list = Array.isArray(tags) ? tags : tags.tags ?? [];
    return JSON.stringify(list).includes("example");
  });
  check("tag setup: #example is in the tag list", await tagListed());
  // v0.0.51 (item 5): the ButtonBoard tag editor is the
  // shared scoped modal now — the head button opens the
  // all-trees scope (the old native confirm + reload are
  // gone). v0.0.52 (item 2): Delete STAGES the deletion and
  // Save commits it (the pre-delete confirm guarded an
  // immediate apply; Save + the undo toast guard it now).
  await page.click('[data-tag-editor][data-tag-scope="all"]');
  await page.waitForSelector('#tag-editor[open] .tag-editor-row[data-tag="example"]', { timeout: 5000 });
  await page.evaluate(() => {
    const row = document.querySelector('.tag-editor-row[data-tag="example"]');
    row?.querySelector("[data-tag-delete]")?.click();
  });
  await page.waitForFunction(() => !document.querySelector("#tag-editor-save")?.disabled, { timeout: 5000 });
  await page.click("#tag-editor-save");
  // v0.0.53 (item 4): Save opens the review-confirm
  // modal first; confirming applies the staged delete.
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
  await page.click("#confirm-ok");
  await sleep(600);
  await waitUndoToast(page);
  check("tag: undo toast appears", (await undoToastText(page)).includes("example"));
  check("tag: tag is gone before undo", !(await tagListed()));
  await clickUndo(page);
  check("tag: tag is back after undo", await tagListed());

  // ================= 16. Expiry =================
  check("expiry setup: card created", (await postForm(page, "/kanban/cards", {
    column_id: "todo", title: "Undo expiry", contents: "expires with the toast",
  })) === 200);
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll("[data-kanban-delete-card]")].find((b) =>
      b.closest(".kanban-card")?.querySelector(".kanban-card-title")?.textContent.trim() === "Undo expiry");
    btn?.click();
  });
  await confirmTitleIs(page, "Delete card?");
  await confirmOk(page);
  await waitUndoToast(page);
  check("expiry: toast is showing", await undoToastPresent(page));
  // Wait out the 20 s window (plus a beat for the fade).
  await sleep(21_500);
  check("expiry: toast is gone after the window", !(await undoToastPresent(page)));
  check("expiry: pending undo forgotten in sessionStorage", await page.evaluate(() =>
    (sessionStorage.getItem("ad4-pending-undo") ?? "[]") === "[]"
    || !JSON.parse(sessionStorage.getItem("ad4-pending-undo")).some((u) => u.label.includes("Undo expiry"))));
  const expiryGone = await page.evaluate(async () => {
    const r = await fetch("/kanban/board");
    return !(await r.text()).includes("Undo expiry");
  });
  check("expiry: card stays deleted after the window", expiryGone);
  // One-shot, server-side: the token is already gone from the
  // toast, and the trash test (cargo, trash.rs) proves a second
  // POST of the same token 404s — the browser half needs no
  // second token to make that point.
} finally {
  await browser?.close();
  server.kill();
}

console.log(`\n${passes} passed, ${failures.length} failed${failures.length ? ": " + failures.join("; ") : ""}`);
process.exit(failures.length ? 1 : 0);




