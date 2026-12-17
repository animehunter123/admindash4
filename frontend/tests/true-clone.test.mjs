

// admindash4 v0.0.30 TRUE-CLONE browser checks — real Chromium via Puppeteer.
// 1. MessageBoard: clone a PINNED + PROTECTED post through the UI
//    (clone button + confirm modal) -> the copy keeps both flags:
//    its row carries data-pinned="1" and its protect button reads
//    aria-pressed="true", and it sorts before the original (pinned,
//    newest first). Before the fix the clone handler reset both
//    flags, so the copy lost its pin and its lock.
// 2. CopyPasta: duplicate a PROTECTED + FAVOURITE note through the
//    UI (duplicate button) -> the copy keeps both flags: its
//    protect + favourite buttons read aria-pressed="true".
// 3. Both clones are also checked in the on-disk JSON (the single
//    admindash4.json): flags, tags/content, fresh id + timestamp.
// The seed is patched before the server starts, so the flagged
// items exist without driving the composers.
// Usage: node frontend/tests/true-clone.test.mjs  (from the project root)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
// Port 18101, not the usual 9999: sibling v0.0.30 workstreams run
// their harnesses on 9999, and the stale-server guard below would
// refuse to start if one of them was listening.
const PORT = 18101;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-true-clone-"));
const DATA_FILE = path.join(DATA, "admindash4.json");
fs.copyFileSync(path.join(ROOT, "backend/seed/admindash4.json"), DATA_FILE);
{
  const d0 = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  d0.posts.posts.push({
    id: "pin1",
    author: "admin",
    title: "Pinned Secret",
    html: "<p>body</p>",
    created: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    pinned: true,
    protected: true,
    tags: ["example"],
  });
  d0.copypasta.items.push({
    id: "cp1",
    kind: "note",
    title: "Secret Note",
    content: "hunter2",
    language: "text",
    favorite: true,
    protected: true,
    created_at: "2026-11-01T00:00:00Z",
  });
  fs.writeFileSync(DATA_FILE, JSON.stringify(d0));
}

let failures = [];
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures.push(name);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let currentServer = null;
process.on("exit", () => { try { currentServer?.kill("SIGKILL"); } catch {} });
async function assertPortFree() {
  try {
    const r = await fetch(`${BASE}/healthz`);
    if (r.ok) { console.error(`FAIL  stale server already listening on ${PORT} — kill it first, then re-run`); process.exit(1); }
  } catch { /* free */ }
}
await assertPortFree();
const server = spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: path.join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
  stdio: "ignore",
});
currentServer = server;
async function waitForServer() {
  const deadline = Date.now() + 30000;
  for (;;) {
    try {
      const res = await fetch(`${BASE}/`, { redirect: "manual" });
      if (res.status) return;
    } catch {}
    if (Date.now() > deadline) throw new Error("server did not start in 30s");
    await sleep(300);
  }
}
await waitForServer();

// This VM's default puppeteer launch goes through the
// hatch-chromium-sandbox wrapper, whose Chromium has no network and
// cannot reach a localhost server (ERR_CONNECTION_REFUSED). The
// real Chrome binary from the puppeteer cache reaches it fine, so
// prefer it and fall back to the default launch elsewhere.
const { existsSync } = fs;
const { homedir } = os;
const REAL_CHROME = path.join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

let browser;
try {
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // Log in as admin.
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.keyboard.press("Enter"),
  ]);

  // --- 1. Board: clone the pinned + protected post via the UI. ---
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  await page.waitForSelector("#board-list [data-post-id]");

  const boardRows = () =>
    page.$$eval("#board-list [data-post-id]", (els) =>
      els.map((e) => ({
        title: e.querySelector(".post-title")?.textContent.trim(),
        pinned: e.dataset.pinned === "1",
        protectPressed:
          e.querySelector('[data-board-action="protect"]')?.getAttribute("aria-pressed") === "true",
      })),
    );

  let rows = await boardRows();
  const orig = rows.find((r) => r.title === "Pinned Secret");
  check("seed post renders pinned + protected", !!orig && orig.pinned && orig.protectPressed, JSON.stringify(orig));

  // Clone it the way a user does: clone button, then the confirm modal.
  const handle = await page.evaluateHandle(() => {
    const posts = [...document.querySelectorAll("#board-list [data-post-id]")];
    const post = posts.find((p) => p.querySelector(".post-title")?.textContent.trim() === "Pinned Secret");
    return post?.querySelector('[data-board-action="clone"]');
  });
  const cloneBtn = handle.asElement();
  if (!cloneBtn) throw new Error("no clone button for Pinned Secret");
  await cloneBtn.click();
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
  await page.click("#confirm-ok");
  await sleep(1200); // clone POST + list reload + re-bind

  rows = await boardRows();
  console.log("board rows:", rows.map((r) => `${r.title}${r.pinned ? " [pinned]" : ""}${r.protectPressed ? " [protected]" : ""}`).join(" | "));
  const copy = rows.find((r) => r.title === "Pinned Secret (copy)");
  check("board clone appears", !!copy);
  check("board clone stays pinned", !!copy && copy.pinned);
  check("board clone stays protected", !!copy && copy.protectPressed);
  check(
    "board clone sorts before the original (pinned, newest first)",
    rows.findIndex((r) => r.title === "Pinned Secret (copy)") < rows.findIndex((r) => r.title === "Pinned Secret"),
  );

  // --- 2. CopyPasta: duplicate the protected + favourite note via the UI. ---
  // NOTE: domcontentloaded, NOT networkidle0 — the page holds an
  // open SSE EventSource (/api/copypasta/events) forever, so the
  // network is never idle and networkidle0 times out.
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-cp-id]");

  const cpCards = () =>
    page.$$eval("[data-cp-id]", (els) =>
      els.map((e) => ({
        title: e.dataset.cpTitle,
        protectPressed:
          e.querySelector("[data-cp-protect]")?.getAttribute("aria-pressed") === "true",
        favPressed:
          e.querySelector("[data-cp-fav]")?.getAttribute("aria-pressed") === "true",
      })),
    );

  let cards = await cpCards();
  const origCp = cards.find((c) => c.title === "Secret Note");
  check("seed note renders protected + favourite", !!origCp && origCp.protectPressed && origCp.favPressed, JSON.stringify(origCp));

  const dupHandle = await page.evaluateHandle(() => {
    const els = [...document.querySelectorAll("[data-cp-id]")];
    const card = els.find((c) => c.dataset.cpTitle === "Secret Note");
    return card?.querySelector("[data-cp-duplicate]");
  });
  const dupBtn = dupHandle.asElement();
  if (!dupBtn) throw new Error("no duplicate button for Secret Note");
  // Duplicate reloads the page on success (SSE again: domcontentloaded).
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    dupBtn.click(),
  ]);
  await page.waitForSelector("[data-cp-id]");
  cards = await cpCards();
  console.log("copypasta cards:", cards.map((c) => `${c.title}${c.favPressed ? " [fav]" : ""}${c.protectPressed ? " [protected]" : ""}`).join(" | "));
  const cpCopy = cards.find((c) => c.title === "Secret Note (copy)");
  check("copypasta duplicate appears", !!cpCopy);
  check("copypasta duplicate stays protected", !!cpCopy && cpCopy.protectPressed);
  check("copypasta duplicate stays favourite", !!cpCopy && cpCopy.favPressed);

  // --- 3. On-disk: the stored clones kept every flag. ---
  const d = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  const storedPost = d.posts.posts.find((p) => p.title === "Pinned Secret (copy)");
  check("stored board clone is pinned", !!storedPost && storedPost.pinned === true);
  check("stored board clone is protected", !!storedPost && storedPost.protected === true);
  check("stored board clone keeps its tags", !!storedPost && JSON.stringify(storedPost.tags) === JSON.stringify(["example"]));
  check("stored board clone has a fresh id", !!storedPost && storedPost.id !== "pin1");
  check("stored board clone has a fresh created stamp", !!storedPost && storedPost.created !== "2026-11-01T00:00:00Z");
  const storedCp = d.copypasta.items.find((i) => i.title === "Secret Note (copy)");
  check("stored copypasta duplicate is protected", !!storedCp && storedCp.protected === true);
  check("stored copypasta duplicate is favourite", !!storedCp && storedCp.favorite === true);
  check("stored copypasta duplicate keeps its content", !!storedCp && storedCp.content === "hunter2");
  check("stored copypasta duplicate keeps kind + language", !!storedCp && storedCp.kind === "note" && storedCp.language === "text");
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
}

console.log(failures.length === 0 ? "true-clone: all passed" : `true-clone: ${failures.length} FAILED (${failures.join(", ")})`);
process.exit(failures.length === 0 ? 0 : 1);




