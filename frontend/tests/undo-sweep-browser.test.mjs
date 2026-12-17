
// v0.0.40 — undo sweep, REAL UI edition. The HTTP matrix
// (undo-matrix.test.mjs) proves every endpoint stashes + reverts
// + records history; this suite proves the four app UIs whose
// v0.0.39/40 gaps were all in the LAST MILE (the response's undo
// headers never reaching a toast) actually surface the toast
// when driven like a user: Message Board, Widgets, CopyPasta,
// RemoteShell. Kanban has its own suite
// (kanban-undo-browser.test.mjs).

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BINARY = path.join(ROOT, "backend/target/debug/admindash4");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on("error", reject);
  });
}
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-sweep-"));
const server = spawn(BINARY, [], {
  cwd: path.join(ROOT, "backend"),
  env: { ...process.env, DATA_DIR: dataDir, STATIC_DIR: path.join(ROOT, "frontend/dist"), PORT: String(port), DEV: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : ` — ${extra}`}`); if (!cond) failures++; };
const readData = () => JSON.parse(fs.readFileSync(path.join(dataDir, "admindash4.json"), "utf8"));

let browser;
try {
  for (let i = 0; i < 50; i++) { try { const r = await fetch(`${base}/login`); if (r.ok) break; } catch {} await sleep(200); }
  // v0.0.54: the sandbox Chromium rejects
  // --remote-debugging-port, so launch with pipe:true and the
  // real Chrome binary (the v0.0.53 harness pattern).
  const REAL_CHROME = path.join(os.homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = fs.existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);

  // Token-tracked toast waits (toasts stack for 20s — see the
  // kanban suite for why "last toast" matching races).
  let lastUndoToken = null;
  const toastTokens = () => page.evaluate(() =>
    [...document.querySelectorAll(".toast[data-undo-token]")].map((t) => t.dataset.undoToken));
  const waitNewUndoToast = async (before) => {
    await page.waitForFunction((prev) =>
      [...document.querySelectorAll(".toast[data-undo-token]")]
        .some((t) => !prev.includes(t.dataset.undoToken) && t.querySelector(".undo-btn")),
      { timeout: 10000 }, before);
    lastUndoToken = await page.evaluate((prev) => {
      const t = [...document.querySelectorAll(".toast[data-undo-token]")]
        .filter((x) => !prev.includes(x.dataset.undoToken)).pop();
      return t?.dataset.undoToken ?? null;
    }, before);
    return lastUndoToken;
  };
  const undoViaUi = async () => {
    const btn = await page.$(`.toast[data-undo-token="${lastUndoToken}"] .undo-btn`);
    await btn.click();
    await page.waitForSelector("#confirm-modal[open]", { timeout: 6000 });
    await page.click("#confirm-ok");
    await sleep(1000);
  };

  // ---- Message Board: create + edit, undo both ------------------
  await page.goto(`${base}/board`, { waitUntil: "networkidle0" });
  let before = await toastTokens();
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("New post"))?.click());
  await page.waitForSelector('#composer form.composer input[name="title"]', { visible: true });
  await page.type('#composer form.composer input[name="title"]', "Zqx Sweep Post");
  // The composer refuses an empty body — type into the rich
  // editor (a contenteditable island synced to the hidden field).
  await page.waitForSelector('#composer [data-editor] [contenteditable="true"]', { visible: true, timeout: 10000 });
  await page.click('#composer [data-editor] [contenteditable="true"]');
  await page.keyboard.type("Zqx sweep post body");
  await page.click('#composer form.composer button[type="submit"]');
  check("board create: undo toast shown", !!(await waitNewUndoToast(before)));
  check("board create: persisted", readData().posts.posts.some((p) => p.title === "Zqx Sweep Post"));
  await undoViaUi();
  check("board create: undo via UI reverted", !readData().posts.posts.some((p) => p.title === "Zqx Sweep Post"));

  // ---- Widgets: create via the real form -------------------------
  // (The app page is /widgets; /panels/widgets is the home panel
  // fragment.)
  await page.goto(`${base}/widgets`, { waitUntil: "networkidle0" });
  before = await toastTokens();
  // v0.0.54 (item 1): the button is "+ New" now.
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "＋ New")?.click());
  await page.waitForSelector('#widget-form form input[name="title"]', { visible: true });
  await page.type('#widget-form form input[name="title"]', "Zqx Sweep Widget");
  await page.type('#widget-form form textarea[name="html"]', "<p>zqx</p>");
  await page.click('#widget-form form button[type="submit"]');
  check("widget create: undo toast shown", !!(await waitNewUndoToast(before)));
  check("widget create: persisted", readData().widgets.widgets.some((w) => w.title === "Zqx Sweep Widget"));
  await undoViaUi();
  check("widget create: undo via UI reverted", !readData().widgets.widgets.some((w) => w.title === "Zqx Sweep Widget"));

  // ---- CopyPasta: create a note (lands on the undo URL) ----------
  // NB: the CopyPasta page keeps a connection busy, so
  // networkidle0 never settles — navigate on load + settle.
  await page.goto(`${base}/copypasta`, { waitUntil: "load" });
  await sleep(1200);
  before = await toastTokens();
  await page.click("#cp-new-btn");
  await page.waitForSelector("#cp-new-title", { visible: true });
  // The modal's deferred initial-focus lands on the content
  // field ~a frame after opening; typing into the title before
  // it fires loses the rest of the keystrokes to that focus
  // jump. Let it land first.
  await sleep(700);
  await page.click("#cp-new-title");
  await page.type("#cp-new-title", "Zqx Sweep Note");
  await page.click("#cp-new-content");
  await page.type("#cp-new-content", "zqx sweep body");
  await page.click("#cp-new-save");
  // saveNew navigates to the landed undo URL; the toast is
  // re-shown by initPendingUndos on the new page.
  await sleep(1800);
  check("copypasta create: undo toast shown after landing", !!(await waitNewUndoToast(before).catch(() => null)));
  check("copypasta create: persisted", readData().copypasta.items.some((i) => i.title === "Zqx Sweep Note"));

  // ---- RemoteShell: create a host (toast survives the reload) ----
  await page.goto(`${base}/remoteshell`, { waitUntil: "load" });
  await sleep(1000);
  before = await toastTokens();
  // The Add-host button lives inside the closed "Saved hosts"
  // <details> — open it first.
  await page.click("#rs-details-hosts summary");
  await sleep(400);
  await page.click("#rs-add-host-btn");
  // The host form lives in a <dialog> (its fields report no
  // offsetParent even when open) — wait on the dialog itself.
  await page.waitForSelector("#rs-host-dialog[open]", { timeout: 8000 });
  await page.click("#rs-host-name");
  await page.keyboard.type("Zqx Sweep Host");
  await page.click("#rs-host-hostname");
  await page.keyboard.type("zqx-sweep.invalid");
  // The form's default method (ssh-password) requires a username.
  await page.click("#rs-host-username");
  await page.keyboard.type("zqx");
  await page.click('#rs-host-form button[type="submit"]');
  await sleep(2000); // saveAndReload reloads the page; toast re-shows
  check("remoteshell host create: undo toast shown", !!(await waitNewUndoToast(before).catch(() => null)));
  check("remoteshell host create: persisted", (readData().remoteshell.hosts ?? []).some((h) => h.name === "Zqx Sweep Host"));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures ? `undo-sweep-browser: ${failures} FAILURE(S)` : "undo-sweep-browser: all passed");
process.exit(failures ? 1 : 0);


