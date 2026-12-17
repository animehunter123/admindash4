

// Manage > Pages & sections order — ButtonBoard first by default,
// saved order kept (v0.0.36 §6). End to end in real headless
// Chromium against a fresh seed:
//
//   The order is STORED, not derived: each row carries
//   `apps[].order` in data/admindash4.json, Manage renders the
//   table sorted by it, dragging a row + Save rewrites it, and
//   the homepage / navbar follow it. So "ButtonBoard first" is a
//   change to the DEFAULT order only — the seed file and
//   store.rs `default_apps()` (the fallback for a file with no
//   apps at all) — never a re-sort of a live file, and the two
//   migration steps that re-add a missing buttonboard row give
//   it order 0 (no saved order to keep, sorts strictly first).
//
//   * fresh boot: the Manage table reads buttonboard, copypasta,
//     remoteshell, board, widgets, kanban, links,
//     dns-dhcp-cleaner — ButtonBoard first.
//   * save a different order (kanban first, buttonboard last)
//     through the real Manage form: after reload the table shows
//     exactly the saved order, and the stored file agrees —
//     nothing silently re-sorts it back to ButtonBoard-first.
//   * the saved order is a real order, not a one-off: saving
//     again with ButtonBoard first restores the default shape.
//
// Run: node frontend/tests/pages-sections-order.test.mjs
//   (starts its own server on a random port and kills it)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-pages-sections-order-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

// v0.0.68 default: Button Board, CopyPasta, Message Board,
// Widgets, Kanban, RemoteShell, Links, Cleaner, Sync.
const DEFAULT_ORDER = ["buttonboard", "copypasta", "board", "widgets", "kanban", "remoteshell", "links", "dns-dhcp-cleaner", "sync"];

let server;
async function startServer() {
  server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
async function stopServer() {
  if (server) {
    const s = server;
    server = null;
    s.kill("SIGTERM");
    await Promise.race([new Promise((r) => s.once("exit", r)), sleep(3000)]);
  }
}

let browser;
try {
  await startServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.keyboard.press("Enter")]);

  const tableOrder = () => page.evaluate(() =>
    [...document.querySelectorAll("#manage-apps-form tr[data-app-row]")].map((r) => r.dataset.appRow));
  const storedOrder = () => {
    const data = JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
    return [...data.apps].sort((a, b) => a.order - b.order).map((a) => a.id);
  };
  // Save an order through the real Manage form: the hidden
  // app_order field is what a drag writes — set it directly and
  // POST the form's own FormData, exactly as manage.ts does.
  const saveOrder = (order) => page.evaluate(async (o) => {
    const form = document.querySelector("#manage-apps-form");
    document.getElementById("manage-apps-order").value = o.join(",");
    const r = await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  }, order);

  // ---- fresh boot: ButtonBoard first -------------------------------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const fresh = await tableOrder();
  check("pages-sections-order: fresh boot puts ButtonBoard first in Manage",
    fresh[0] === "buttonboard", JSON.stringify(fresh));
  check("pages-sections-order: fresh boot order is the shipped default",
    JSON.stringify(fresh) === JSON.stringify(DEFAULT_ORDER), JSON.stringify(fresh));
  check("pages-sections-order: stored file agrees with the fresh-boot table",
    JSON.stringify(storedOrder()) === JSON.stringify(DEFAULT_ORDER), JSON.stringify(storedOrder()));

  // ---- save a different order: it sticks ---------------------------
  const shuffled = ["kanban", "links", "board", "widgets", "copypasta", "remoteshell", "dns-dhcp-cleaner", "buttonboard", "sync"];
  const status = await saveOrder(shuffled);
  check("pages-sections-order: saving the shuffled order answers ok", status === 200 || status === 303, `got ${status}`);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const kept = await tableOrder();
  check("pages-sections-order: saved order is kept after reload (not re-sorted)",
    JSON.stringify(kept) === JSON.stringify(shuffled), JSON.stringify(kept));
  check("pages-sections-order: stored file keeps the saved order",
    JSON.stringify(storedOrder()) === JSON.stringify(shuffled), JSON.stringify(storedOrder()));

  // ---- saving ButtonBoard-first again restores the default shape ---
  const status2 = await saveOrder(DEFAULT_ORDER);
  check("pages-sections-order: saving the default order answers ok", status2 === 200 || status2 === 303, `got ${status2}`);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  check("pages-sections-order: ButtonBoard-first saves back cleanly",
    JSON.stringify(await tableOrder()) === JSON.stringify(DEFAULT_ORDER), JSON.stringify(await tableOrder()));

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  await stopServer();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




