// v0.0.55 (items 2–3) — "Mark as new!" for Message Board posts
// and widgets.
//
// The model mirrors the navbar Node flag (v0.0.27 §10): a
// per-item checkbox + a duration (72h / 1 week / 2 weeks), a
// "new" badge on the card while the stored timestamp +
// duration have not run out, and expiry computed from the
// STORED timestamp — never from the restore time, so a flag
// restored two weeks later stays dead.
//
// This suite drives the real UI + server:
//   * create a post marked new (72h) and a widget marked new
//     (1 week) through the real form POSTs, as an admin —
//     both badges render on /board and /widgets;
//   * backdate the post's timestamp 10 days (edit the data
//     file, restart the server): the post badge is gone, the
//     widget badge is still live;
//   * backup the data, restore the zip into a FRESH data dir
//     on a second server: the expired badge stays gone and
//     the live one stays live;
//   * the composer / widget form shows the checkbox + the
//     three duration choices, and an unticked edit clears the
//     flag (the badge disappears).
//
// Run: node frontend/tests/v055-new-flag.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v055-flag-"));
const DATA2 = mkdtempSync(join(tmpdir(), "ad4-v055-flag2-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const PORT2 = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const BASE2 = `http://127.0.0.1:${PORT2}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
function startServer(port, data) {
  const s = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: data, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
  return s;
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
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);

  // --- The forms show the checkbox + durations -----------
  const composer = await ev(async () => {
    const html = await (await fetch("/panels/board/compose")).text();
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const f = tmp.querySelector("form.composer");
    if (!f) return null;
    const box = f.querySelector('input[name="is_new"]');
    const sel = f.querySelector('select[name="new_duration_hours"]');
    return {
      hasBox: !!box,
      durations: sel ? Array.from(sel.options).map((o) => o.value) : [],
      label: f.textContent.includes("Mark as new!"),
    };
  });
  check("board composer has the Mark as new! checkbox", !!composer?.hasBox, JSON.stringify(composer));
  check("board composer offers 72h / 1 week / 2 weeks", JSON.stringify(composer?.durations) === JSON.stringify(["72", "168", "336"]), JSON.stringify(composer));
  check("board composer labels it Mark as new!", !!composer?.label);

  // --- Create a post marked new (72h) via the real POST --
  const createdPost = await ev(async () => {
    const body = new URLSearchParams({ title: "New-flag post", html: "<p>hello new</p>", author: "admin", is_new: "on", new_duration_hours: "72" });
    const r = await fetch("/panels/board/posts", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    const html = await r.text();
    return { status: r.status, hasBadge: html.includes("new-badge") };
  });
  check("creating a marked-new post returns 200", createdPost.status === 200, JSON.stringify(createdPost));
  check("the created post's list markup carries the new badge", createdPost.hasBadge);

  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const boardBadge = await ev(() => {
    const articles = Array.from(document.querySelectorAll("#board-list details.post, #board-list article, #board-list .post"));
    const post = articles.find((a) => a.textContent.includes("New-flag post"));
    return post ? !!post.querySelector(".new-badge") : null;
  });
  check("the marked-new post shows its badge on /board", boardBadge === true, `badge=${boardBadge}`);

  // --- Create a widget marked new (1 week) via the real POST
  const createdWidget = await ev(async () => {
    const body = new URLSearchParams({ title: "New-flag widget", html: "<p>w</p>", login_only_present: "1", is_new: "1", is_new_present: "1", new_duration_hours: "168" });
    const r = await fetch("/panels/widgets", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    const html = await r.text();
    return { status: r.status, hasBadge: html.includes("new-badge") };
  });
  check("creating a marked-new widget returns 200", createdWidget.status === 200, JSON.stringify(createdWidget));
  check("the created widget's list markup carries the new badge", createdWidget.hasBadge);

  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const widgetBadge = await ev(() => {
    const rows = Array.from(document.querySelectorAll(".widget-row"));
    const row = rows.find((r) => r.textContent.includes("New-flag widget"));
    return row ? !!row.querySelector(".new-badge") : null;
  });
  check("the marked-new widget shows its badge on /widgets", widgetBadge === true, `badge=${widgetBadge}`);

  // --- Backdate the post 10 days, restart: badge gone,
  //     widget badge (1 week, set 1 day ago) still live ----
  server.kill();
  await sleep(500);
  const dataFile = join(DATA, "admindash4.json");
  const data = JSON.parse(readFileSync(dataFile, "utf8"));
  const post = data.posts.posts.find((p) => p.title === "New-flag post");
  const widget = data.widgets.widgets.find((w) => w.title === "New-flag widget");
  check("the post stored its flag + timestamp", !!post?.is_new && !!post?.new_set_at && post?.new_duration_hours === 72, JSON.stringify(post));
  check("the widget stored its flag + timestamp", !!widget?.is_new && !!widget?.new_set_at && widget?.new_duration_hours === 168, JSON.stringify(widget));
  const tenDaysAgo = new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString();
  const oneDayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  post.new_set_at = tenDaysAgo;
  widget.new_set_at = oneDayAgo;
  writeFileSync(dataFile, JSON.stringify(data));
  server = startServer(PORT, DATA);
  await waitForServer(BASE);
  // A restart drops the login session (server-memory
  // sessions), so log in again before the checks below.
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const boardBadgeAfter = await ev(() => {
    const articles = Array.from(document.querySelectorAll("#board-list details.post, #board-list article, #board-list .post"));
    const p = articles.find((a) => a.textContent.includes("New-flag post"));
    return p ? !!p.querySelector(".new-badge") : null;
  });
  check("a 72h flag backdated 10 days shows NO badge", boardBadgeAfter === false, `badge=${boardBadgeAfter}`);
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const widgetBadgeAfter = await ev(() => {
    const rows = Array.from(document.querySelectorAll(".widget-row"));
    const row = rows.find((r) => r.textContent.includes("New-flag widget"));
    return row ? !!row.querySelector(".new-badge") : null;
  });
  check("a 1-week flag set 1 day ago still shows its badge", widgetBadgeAfter === true, `badge=${widgetBadgeAfter}`);

  // --- Backup -> restore into a FRESH data dir ----------
  // Make a backup (the admin endpoint), then read the zip
  // the server wrote under DATA/backups/.
  const backupName = await ev(async () => {
    const r = await fetch("/admin/backups/now", { method: "POST", headers: { "x-requested-with": "fetch" } });
    const j = await r.json();
    return j.name || "";
  });
  check("backup created", !!backupName, backupName);
  // Backups are FOLDERS on disk (data/backups/<name>/); the
  // zip is built on download — so fetch the zip as the admin
  // would, and carry it (base64) to the second server.
  const zipB64 = await ev(async (name) => {
    const r = await fetch(`/admin/backups/${encodeURIComponent(name)}/download`);
    if (!r.ok) return "";
    const buf = await r.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }, backupName);
  check("the backup zip downloads", zipB64.length > 100, `b64 len=${zipB64.length}`);

  const server2 = startServer(PORT2, DATA2);
  try {
    await waitForServer(BASE2);
    // A separate browser CONTEXT: both servers live on
    // 127.0.0.1 (different ports), and cookies ignore the
    // port — a login on server2 would otherwise overwrite
    // this page's server1 session cookie and log it out.
    const ctx2 = await browser.createBrowserContext();
    const page2 = await ctx2.newPage();
    await page2.setViewport({ width: 1440, height: 1000 });
    await page2.goto(`${BASE2}/login`, { waitUntil: "domcontentloaded" });
    await page2.type('input[name="username"]', "admin");
    await page2.type('input[name="password"]', "admin");
    await Promise.all([
      page2.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
      page2.click('button[type="submit"], input[type="submit"]').catch(() => page2.keyboard.press("Enter")),
    ]);
    const restored = await page2.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const fd = new FormData();
      fd.append("backup", new File([bytes], "backup.zip", { type: "application/zip" }));
      // Follow the redirect (the handler 303s to
      // /admin/tree?restored=1): with redirect:"manual" the
      // browser returns an opaqueredirect with status 0 and
      // no readable Location, so follow instead and read the
      // final URL.
      const r = await fetch("/admin/backup/restore", { method: "POST", body: fd });
      return { status: r.status, url: r.url };
    }, zipB64);
    check("restore into the fresh dir lands on restored=1", restored.status === 200 && restored.url.includes("restored=1"), JSON.stringify(restored));
    await page2.goto(`${BASE2}/board`, { waitUntil: "domcontentloaded" });
    await sleep(400);
    const restoredPostBadge = await page2.evaluate(() => {
      const articles = Array.from(document.querySelectorAll("#board-list details.post, #board-list article, #board-list .post"));
      const p = articles.find((a) => a.textContent.includes("New-flag post"));
      return p ? !!p.querySelector(".new-badge") : null;
    });
    check("restored expired badge stays gone", restoredPostBadge === false, `badge=${restoredPostBadge}`);
    await page2.goto(`${BASE2}/widgets`, { waitUntil: "domcontentloaded" });
    await sleep(400);
    const restoredWidgetBadge = await page2.evaluate(() => {
      const rows = Array.from(document.querySelectorAll(".widget-row"));
      const row = rows.find((r) => r.textContent.includes("New-flag widget"));
      return row ? !!row.querySelector(".new-badge") : null;
    });
    check("restored live badge stays live", restoredWidgetBadge === true, `badge=${restoredWidgetBadge}`);
    await ctx2.close();
  } finally {
    server2.kill();
  }

  // --- Unticking the flag in the edit form clears it -----
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => Array.from(document.querySelectorAll(".widget-row")).some((r) => r.textContent.includes("New-flag widget")),
    { timeout: 8000 },
  ).catch(() => {});
  await sleep(400);
  const cleared = await ev(async () => {
    // Open the widget's edit form (hx-get), then submit it
    // WITHOUT is_new — the present-marker says the form HAD
    // the checkbox, so an unticked box clears the flag.
    const row = Array.from(document.querySelectorAll(".widget-row")).find((r) => r.textContent.includes("New-flag widget"));
    if (!row) return { error: "row not found" };
    const editBtn = row.querySelector('[hx-get*="/edit"]');
    if (!editBtn) return { error: "no edit button" };
    const id = editBtn.getAttribute("hx-get").match(/widgets\/([^/]+)\/edit/)?.[1];
    if (!id) return { error: "no id" };
    const formHtml = await (await fetch(`/panels/widgets/${id}/edit`)).text();
    const hasBox = formHtml.includes('name="is_new"');
    const hasMarker = formHtml.includes('name="is_new_present"');
    const body = new URLSearchParams({ title: "New-flag widget", html: "<p>w</p>", login_only_present: "1", is_new_present: "1", new_duration_hours: "168" });
    const r = await fetch(`/panels/widgets/${id}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    const html = await r.text();
    return { status: r.status, hasBox, hasMarker, hasBadge: html.includes("new-badge") };
  });
  check("the widget edit form shows the flag checkbox + marker", cleared.hasBox === true && cleared.hasMarker === true, JSON.stringify(cleared));
  check("unticking the flag in the edit form clears the badge", cleared.status === 200 && cleared.hasBadge === false, JSON.stringify(cleared));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(DATA2, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
