

// Real-browser test for the empty My Bookmarks seed (v0.0.34 §6).
//
// THE ASK: the seeded My Bookmarks contained "Admindash3" and
// "cp/" — remove both, leave My Bookmarks empty by default. The
// seed has no top-level `my_bookmarks` key: the data lives in
// `admin_bookmarks.bookmarks` in backend/seed/admindash4.json
// (ids ad3-001 / ad3-002), which is what was emptied. Existing
// installs keep their own bookmarks — the seed only applies on
// first boot, so this harness boots FRESH from the seed and
// checks the sidebar's My Bookmarks section (and the Manage
// reset counts) show nothing.
//
// NOTE: three backend seed-count assertions still expect the old
// two entries (backend/src/model.rs:3843, store.rs:1039,
// admin.rs:5073) — they are NOT this worker's files and are
// reported for the coordinator to update (2 -> 0, plus dropping
// the Admindash3/cp/ presence assertions in store.rs).
//
// Run: node frontend/tests/my-bookmarks-empty-seed.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-bm-empty-"));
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

  // The seed file itself carries no defaults any more.
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  check("seed: admin_bookmarks.bookmarks is an empty list", Array.isArray(seed.admin_bookmarks.bookmarks) && seed.admin_bookmarks.bookmarks.length === 0, JSON.stringify(seed.admin_bookmarks));
  check("seed: no Admindash3 / cp/ bookmark anywhere in the seed", !JSON.stringify(seed).includes("ad3-001") && !JSON.stringify(seed).includes("ad3-002"), "");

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

  // Fresh boot: the sidebar My Bookmarks section lists nothing.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const bm = await ev(() => {
    const section = document.getElementById("user-bookmarks");
    if (!section) return { present: false, items: [] };
    const items = Array.from(section.querySelectorAll("a, .tree-row")).map((el) => (el.textContent || "").trim()).filter(Boolean);
    return { present: true, items };
  });
  check("fresh boot: My Bookmarks section exists", bm.present);
  check("fresh boot: My Bookmarks lists no entries", bm.items.length === 0, JSON.stringify(bm.items));

  // Adding one still works — the emptiness is a seed default,
  // not a broken feature.
  await page.evaluate(() => {
    const b = document.querySelector('button[hx-get^="/bookmarks/new"]');
    if (b) b.click();
  });
  await page.waitForSelector("#modal-body form", { timeout: 10000 });
  await sleep(500);
  await page.type('#modal-body input[name="title"]', "Harness bookmark");
  await page.type('#modal-body input[name="url"]', "https://example.com");
  await page.evaluate(() => document.querySelector('#modal-body button[type="submit"]')?.click());
  await sleep(1200);
  const after = await ev(() => {
    const section = document.getElementById("user-bookmarks");
    return section ? (section.textContent || "").includes("Harness bookmark") : false;
  });
  check("adding a bookmark after the empty seed still works", after);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




