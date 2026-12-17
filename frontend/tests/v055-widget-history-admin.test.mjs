// v0.0.55 (item 7) — "Recent widget activity (last 100
// events)" is admin-only.
//
// The server gate (render_history_panel in widgets/mod.rs)
// already returned empty markup unless Viewer::is_admin().
// This suite is the REGRESSION harness proving it in a real
// browser, three ways:
//   * anonymous on /widgets: no details.widget-history, and
//     the page text contains no rendered "Recent widget
//     activity" heading (the string still appears inside the
//     inlined i18n catalog <script> — that is data, not a
//     rendered section, so the check is on the element);
//   * logged in as editor: still nothing;
//   * logged in as admin: the section IS there.
// The home page is checked the same way (the panel is
// rendered there too, via pages.rs).
//
// Run: node frontend/tests/v055-widget-history-admin.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v055-whist-"));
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
    try { const r = await fetch(`${BASE}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  const historyOn = (page) => page.evaluate(() => {
    const el = document.querySelector("details.widget-history");
    // A rendered section has a visible summary heading; the
    // i18n catalog <script> also contains the string, so
    // textContent alone would false-positive.
    return {
      present: !!el,
      heading: el ? (el.querySelector("summary")?.textContent.trim() ?? "") : "",
    };
  });

  // --- Anonymous -------------------------------------------
  // Each role gets its OWN browser context: the session
  // cookie is shared across pages in one context, and a
  // login click while another session is active can hit the
  // wrong submit button (the shell's logout) instead of the
  // login form's.
  const anonCtx = await browser.createBrowserContext();
  const anon = await anonCtx.newPage();
  await anon.setViewport({ width: 1440, height: 1000 });
  await anon.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const anonWidgets = await historyOn(anon);
  check("anon /widgets: no Recent widget activity section", anonWidgets.present === false, JSON.stringify(anonWidgets));
  await anon.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const anonHome = await historyOn(anon);
  check("anon home: no Recent widget activity section", anonHome.present === false, JSON.stringify(anonHome));
  await anonCtx.close();

  // --- Editor ----------------------------------------------
  const editorCtx = await browser.createBrowserContext();
  const editor = await editorCtx.newPage();
  await editor.setViewport({ width: 1440, height: 1000 });
  await editor.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await editor.type('input[name="username"]', "editor");
  await editor.type('input[name="password"]', "editor");
  await Promise.all([
    editor.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    editor.click('button[type="submit"], input[type="submit"]').catch(() => editor.keyboard.press("Enter")),
  ]);
  await editor.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const editorWidgets = await historyOn(editor);
  check("editor /widgets: no Recent widget activity section", editorWidgets.present === false, JSON.stringify(editorWidgets));
  await editorCtx.close();

  // --- Admin (positive case) -------------------------------
  const adminCtx = await browser.createBrowserContext();
  const admin = await adminCtx.newPage();
  await admin.setViewport({ width: 1440, height: 1000 });
  await admin.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await admin.type('input[name="username"]', "admin");
  await admin.type('input[name="password"]', "admin");
  await Promise.all([
    admin.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    admin.click('button[type="submit"], input[type="submit"]').catch(() => admin.keyboard.press("Enter")),
  ]);
  await admin.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const adminWidgets = await historyOn(admin);
  check("admin /widgets: section IS there", adminWidgets.present === true && adminWidgets.heading.includes("Recent widget activity"), JSON.stringify(adminWidgets));
  await admin.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const adminHome = await historyOn(admin);
  check("admin home: section IS there", adminHome.present === true, JSON.stringify(adminHome));
  await adminCtx.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
