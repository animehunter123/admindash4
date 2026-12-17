
// admindash4 v0.0.42 — Manage > "Backup now" must not strand the
// user on a dead page. On v0.0.41 the button's fetch ran with
// redirect:"manual", the opaque redirect's URL was unreadable,
// and manage.ts navigated to the form's own POST URL
// (/admin/backups/now — a POST-only route), which the browser
// showed as an invalid page (Figa's report).
//
// Driven through the REAL buttons:
//   1. Manage page ⧉ Backup now -> success toast, then the
//      browser lands on the unified History & backups page
//      (/admin/history?backed_up=<name>#backups, v0.0.50 item
//      4) with the "Backup written ✓" banner, the new folder
//      on disk AND as the highlighted History row.
//   2. The unified page's OWN ⧉ Backup now button (a plain
//      form POST -> 303) does the same, one folder newer.
//
// Run: node frontend/tests/backup-now.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-backup-now-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
const backupFolders = () => {
  const dir = join(DATA, "backups");
  return existsSync(dir) ? readdirSync(dir).filter((n) => !n.endsWith(".zip")).sort() : [];
};

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);

  // 1. The Manage page's Backup now button (the fetch form).
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const before = backupFolders();
  const btn = await page.$('form[action="/admin/backups/now"] button[type="submit"]');
  check("Manage renders the Backup now button", !!btn);
  await btn.click();
  await page.waitForFunction(
    () => window.location.pathname === "/admin/history",
    { timeout: 10000 },
  ).catch(() => {});
  await sleep(500);
  const url1 = new URL(page.url());
  check("landed on the unified History & backups page (not the POST URL)", url1.pathname === "/admin/history" && url1.hash === "#backups", page.url());
  const name1 = url1.searchParams.get("backed_up");
  check("the landing names the new backup (?backed_up=)", !!name1, page.url());
  const after1 = backupFolders();
  check("a new backup folder exists on disk", after1.length === before.length + 1 && after1.includes(name1),
    `before=${before.length} after=${after1.length} name=${name1}`);
  const landed = await page.evaluate(() => ({
    banner: document.querySelector(".banner")?.textContent ?? "",
    // v0.0.50: the highlighted row is the snapshot's History
    // row; its name cell (first td's muted span) names it.
    firstRow: document.querySelector("#history-tables tr.backup-fresh td span.muted")?.textContent?.trim() ?? "",
    fresh: !!document.querySelector("tr.backup-fresh"),
  }));
  check("the banner confirms the backup", landed.banner.includes("Backup written"), landed.banner.slice(0, 80));
  check("the new backup's row is highlighted", landed.fresh);
  check("the highlighted row is the new backup", landed.firstRow === name1, `row=${landed.firstRow} name=${name1}`);

  // 2. The unified page's own Backup now button (plain form).
  const btn2 = await page.$('section#backups form[action="/admin/backups/now"] button[type="submit"]');
  check("the unified page's Backups section has its own Backup now button", !!btn2);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {}),
    btn2.click(),
  ]);
  await sleep(500);
  const url2 = new URL(page.url());
  const name2 = url2.searchParams.get("backed_up");
  check("second backup also lands on the unified page", url2.pathname === "/admin/history" && url2.hash === "#backups" && !!name2 && name2 !== name1, page.url());
  const after2 = backupFolders();
  check("second folder exists on disk", after2.length === after1.length + 1 && after2.includes(name2),
    `after=${after2.length} name=${name2}`);
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(400);
}
console.log(failures === 0 ? "backup-now: all passed" : `backup-now: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


