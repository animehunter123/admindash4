

// Real-browser test for CopyPasta "open note content in a new tab" (v0.0.30).
//
// Puppeteer + headless Chromium against the real server on a temp data
// dir (same pattern as board-drag-browser.test.mjs): log in as admin,
// create notes through the real endpoint, then click the open-in-new
// button with a REAL mouse click (page.click — a trusted gesture, so
// window.open is allowed) and check where the new tab lands.
//
// THE BUG (pre-fix): the button is a plain link to
// /api/copypasta/{id}/content, so the new tab shows raw JSON
// ({"id":…,"content":"google.com"}). THE FIX: copypasta.ts intercepts
// the click, resolves the note's CONTENT to a URL, and opens THAT.
//
// What it proves:
//   1. note "google.com"            -> new tab URL is https://google.com/
//   2. note "hello world"           -> toast "not a URL", NO new tab
//   3. note "https://example.com/some/path?x=1" -> new tab opens that URL
//   4. multi-line note              -> toast "not a URL", NO new tab
//   5. the data-cp-link button (a URL *inside* the content) is untouched
//
// Run: node frontend/tests/copypasta-open-tab.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cp-open-tab-"));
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

  // Create the notes through the real endpoint (same-origin fetch).
  await page.evaluate(async () => {
    const mk = async (title, content) => {
      const fd = new URLSearchParams();
      fd.set("title", title);
      fd.set("content", content);
      fd.set("language", "plaintext");
      fd.set("expires_hours", "0");
      await fetch("/copypasta/notes", { method: "POST", body: fd });
    };
    await mk("Google note", "google.com");
    await mk("Hello note", "hello world");
    await mk("Full URL note", "https://example.com/some/path?x=1");
    await mk("Multi-line note", "line one\nline two");
  });

  // /copypasta holds an SSE stream open, so networkidle0 never fires.
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  const cardIds = await page.evaluate(() => {
    const m = {};
    document.querySelectorAll(".cp-item").forEach((c) => { m[c.dataset.cpTitle] = c.dataset.cpId; });
    return m;
  });
  check("setup: all four notes render as cards", ["Google note", "Hello note", "Full URL note", "Multi-line note"].every((t) => cardIds[t]), JSON.stringify(cardIds));
  const targetCount = () => browser.targets().filter((t) => t.type() === "page").length;
  // waitForTarget throws on timeout — return null instead, so a
  // missing tab is a FAIL line, not a crash (the pre-fix bug).
  const waitTarget = async (pred, ms = 10000) => {
    try {
      return await browser.waitForTarget(pred, { timeout: ms });
    } catch {
      return null;
    }
  };

  // 1. "google.com" -> the new tab goes to https://google.com/
  // (The VM has no outside network, so the tab itself fails to load —
  // the URL is what we assert, not a successful load.)
  const before1 = targetCount();
  const gtPromise = waitTarget((t) => t.url() === "https://google.com/");
  await page.click(`.cp-item[data-cp-id="${cardIds["Google note"]}"] a[data-cp-open]`);
  const gt = await gtPromise;
  check("open-tab: 'google.com' note opens a new tab at https://google.com/", gt !== null && gt.url() === "https://google.com/", `url=${gt?.url() ?? "(no such tab)"}`);
  check("open-tab: exactly one new tab opened for the google.com note", targetCount() === before1 + 1, `${targetCount()} vs ${before1}`);
  if (gt) await gt.page().then((p) => p?.close().catch(() => {}));
  // A new tab leaves this page backgrounded, and a backgrounded
  // page's renderer stops producing frames — the next page.click
  // (scrollIntoView) then hangs on Runtime.callFunctionOn. Bring
  // the page forward before every further click.
  await page.bringToFront();

  // 2. "hello world" -> toast, NO new tab.
  const before2 = targetCount();
  await page.click(`.cp-item[data-cp-id="${cardIds["Hello note"]}"] a[data-cp-open]`);
  await sleep(1500);
  check("open-tab: 'hello world' note opens no new tab", targetCount() === before2, `${targetCount()} vs ${before2}`);
  const toast2 = await page.evaluate(() => document.body.innerText.includes("not a URL"));
  const toast2Text = await page.evaluate(() => document.body.innerText.slice(0, 300));
  check("open-tab: 'hello world' note toasts that its content is not a URL", toast2, toast2Text);
  await page.bringToFront();

  // 3. A full https:// URL opens as-is.
  const ftPromise = waitTarget((t) => t.url() === "https://example.com/some/path?x=1");
  await page.click(`.cp-item[data-cp-id="${cardIds["Full URL note"]}"] a[data-cp-open]`);
  const ft = await ftPromise;
  check("open-tab: full https:// URL note opens that exact URL", ft !== null && ft.url() === "https://example.com/some/path?x=1", `url=${ft?.url() ?? "(no such tab)"}`);
  if (ft) await ft.page().then((p) => p?.close().catch(() => {}));
  await page.bringToFront();

  // 4. Multi-line text -> toast, NO new tab.
  const before4 = targetCount();
  await page.click(`.cp-item[data-cp-id="${cardIds["Multi-line note"]}"] a[data-cp-open]`);
  await sleep(1500);
  check("open-tab: multi-line note opens no new tab", targetCount() === before4, `${targetCount()} vs ${before4}`);
  const toast4 = await page.evaluate(() => document.body.innerText.includes("not a URL"));
  check("open-tab: multi-line note toasts that its content is not a URL", toast4);

  // 5. The data-cp-link button (a URL *inside* the content) is untouched:
  // the full-URL note still carries it, pointing at the URL in its content.
  const linkHref = await page.evaluate((id) => {
    const a = document.querySelector(`.cp-item[data-cp-id="${id}"] a[data-cp-link]`);
    return a ? a.getAttribute("href") : null;
  }, cardIds["Full URL note"]);
  check("open-tab: data-cp-link button kept as-is (href is the URL inside the content)", linkHref === "https://example.com/some/path?x=1", `href=${linkHref}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




