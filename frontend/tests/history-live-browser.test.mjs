
// v0.0.40 — /admin/history live refresh (request 5). While the
// user sits on the History page, a CRUD from the navbar must
// refresh the history tables IN PLACE (event-driven via the
// shared `ad4:changed` event — no reload, no polling), and the
// fresh top entry's Restore button must work immediately.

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
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-histlive-"));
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
  browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);

  await page.goto(`${base}/admin/history`, { waitUntil: "networkidle0" });
  await page.waitForSelector("#history-tables table.history");
  // A marker that only survives if the page is NOT reloaded.
  await page.evaluate(() => { window.__noReload = "alive"; });
  const rowsBefore = await page.evaluate(() =>
    document.querySelectorAll("#history-tables table.history tr").length);

  // Add a bookmark from the navbar (the Bookmarks header +),
  // without leaving the History page.
  await page.evaluate(() => {
    document.querySelector('details[data-tree-id="bookmarks"] summary .nav-add')?.click();
  });
  await page.waitForSelector('#modal form input[name="title"]', { visible: true });
  await page.type('#modal form input[name="title"]', "Zqx History Probe");
  await page.type('#modal form input[name="url"]', "https://example.com/zqx-history");
  await page.click('#modal form button[type="submit"]');

  // The new entry must appear in place…
  await page.waitForFunction(() =>
    document.querySelector("#history-tables")?.textContent.includes("Zqx History Probe"), { timeout: 10000 });
  check("history table refreshed in place with the new description",
    await page.evaluate(() => document.querySelector("#history-tables").textContent.includes("Zqx History Probe")));
  check("page was NOT reloaded", await page.evaluate(() => window.__noReload === "alive"));
  const rowsAfter = await page.evaluate(() =>
    document.querySelectorAll("#history-tables table.history tr").length);
  check("history gained rows", rowsAfter > rowsBefore, `before=${rowsBefore} after=${rowsAfter}`);
  check("node persisted", JSON.stringify(readData().tree).includes("Zqx History Probe"));

  // …and the fresh top entry's Restore must work immediately.
  // Target the newest FILE-HISTORY snapshot's restore form
  // (data-ask-restore): its snapshot was taken before the add,
  // so restoring reverts it. (The system-backup table's top
  // entry was taken after the write — restoring that one would
  // keep the node, by design.)
  await page.evaluate(() => {
    const form = document.querySelector("#history-tables form[data-ask-restore]");
    form?.querySelector('button[type="submit"], input[type="submit"]')?.click();
  });
  await page.waitForSelector("#confirm-modal[open]", { timeout: 6000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 15000 }).catch(() => {}),
    page.click("#confirm-ok"),
  ]);
  await sleep(1000);
  check("restore of the fresh entry reverted the add",
    !JSON.stringify(readData().tree).includes("Zqx History Probe"));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures ? `history-live-browser: ${failures} FAILURE(S)` : "history-live-browser: all passed");
process.exit(failures ? 1 : 0);


