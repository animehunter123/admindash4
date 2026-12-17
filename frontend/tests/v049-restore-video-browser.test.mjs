
// admindash4 v0.0.49 (item 8) — History restore must not trip
// over usage-video.mp4, driven through the REAL UI in headless
// Chromium:
//
//   1. An OLD backup folder that contains usage-video.mp4 (and
//      whose manifest lists it, as pre-v0.0.49 backups did)
//      restores successfully through Manage > History >
//      "Restore folder" + the confirm modal — the live bug was
//      "Restore failed: backup folder contains a file that is
//      not allowed: usage-video.mp4 — nothing was changed."
//   2. A backup folder with a genuinely disallowed file still
//      fails with the protective error, and changes nothing.
//   3. A freshly created backup ("Backup now") does NOT
//      contain the video, even though the video sits in the
//      data dir.
//
// Run: node frontend/tests/v049-restore-video-browser.test.mjs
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
let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : ` — ${extra}`}`); if (!cond) failures++; };
const readData = (dataDir) => JSON.parse(fs.readFileSync(path.join(dataDir, "admindash4.json"), "utf8"));

let browser;
try {
  browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox"] });
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-v049restore-"));
  // The data dir carries the help video, exactly like production.
  fs.writeFileSync(path.join(dataDir, "usage-video.mp4"), "fake video bytes");
  const server = spawn(BINARY, [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, DATA_DIR: dataDir, STATIC_DIR: path.join(ROOT, "frontend/dist"), PORT: String(port), DEV: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 50; i++) { try { const r = await fetch(`${base}/login`); if (r.ok) break; } catch {} await sleep(200); }
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
    await page.type('input[name="username"]', "admin");
    await page.type('input[name="password"]', "admin");
    await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);

    // ---- 3 (setup first): a fresh "Backup now" has no video --
    await page.goto(`${base}/admin/backups`, { waitUntil: "networkidle0" });
    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle0", timeout: 10000 }).catch(() => {}),
      page.evaluate(() => document.querySelector('form[action="/admin/backups/now"] button[type="submit"], form[action="/admin/backups/now"] button')?.click()),
    ]);
    await sleep(700);
    const backupDirs = fs.readdirSync(path.join(dataDir, "backups")).filter((n) => !n.endsWith(".zip"));
    check("backup-now: a backup folder was created", backupDirs.length >= 1, backupDirs.join(","));
    const fresh = backupDirs.map((n) => path.join(dataDir, "backups", n)).sort().pop();
    check("backup-now: the fresh backup does NOT contain usage-video.mp4",
      !!fresh && !fs.existsSync(path.join(fresh, "usage-video.mp4")));
    check("backup-now: the fresh backup DOES contain admindash4.json",
      !!fresh && fs.existsSync(path.join(fresh, "admindash4.json")));

    // ---- 1: an old backup folder WITH the video restores -----
    // Build it by hand in the backups dir: payload = the current
    // data file with a marker board title; manifest lists BOTH
    // files, as a pre-v0.0.49 backup (which swept the video in)
    // did.
    const current = readData(dataDir);
    const payloadObj = JSON.parse(JSON.stringify(current));
    payloadObj.kanban.boards[0].title = "V49 Restored Board";
    const payload = JSON.stringify(payloadObj);
    const oldName = "20260103-000000-000";
    const oldDir = path.join(dataDir, "backups", oldName);
    fs.mkdirSync(oldDir, { recursive: true });
    fs.writeFileSync(path.join(oldDir, "admindash4.json"), payload);
    fs.writeFileSync(path.join(oldDir, "usage-video.mp4"), "fake video bytes");
    const manifest = {
      app_version: "0.0.48", timestamp: "2026-01-03T00:00:00Z",
      files: [
        { name: "admindash4.json", size: Buffer.byteLength(payload), mtime_secs: 0, mtime_nanos: 0 },
        { name: "usage-video.mp4", size: 16, mtime_secs: 0, mtime_nanos: 0 },
      ],
      minidiff: [],
    };
    fs.writeFileSync(path.join(oldDir, "manifest.json"), JSON.stringify(manifest));

    await page.goto(`${base}/admin/history`, { waitUntil: "networkidle0" });
    await page.waitForSelector("#history-tables table.history");
    const clicked = await page.evaluate((name) => {
      // The History restore form carries the backup name in a
      // hidden input (action is the shared /admin/history/restore-backup).
      const forms = [...document.querySelectorAll("#history-tables form[data-ask-system-restore]")];
      const form = forms.find((f) => f.querySelector('input[name="name"]')?.value === name);
      const btn = form?.querySelector("button[type='submit']");
      if (!btn) return false;
      btn.click();
      return true;
    }, oldName);
    check("history: the old (video-carrying) backup has a Restore folder button", clicked);
    await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 }).catch(() => {});
    await page.click("#confirm-ok");
    await sleep(1000);
    check("restore: the video-carrying backup restored (board title is back)",
      readData(dataDir).kanban.boards.some((b) => b.title === "V49 Restored Board"),
      JSON.stringify(readData(dataDir).kanban.boards.map((b) => b.title)));
    check("restore: no 'not allowed' error surfaced", await page.evaluate(() => !document.body.textContent.includes("is not allowed")));
    check("restore: the live usage-video.mp4 is untouched",
      fs.readFileSync(path.join(dataDir, "usage-video.mp4"), "utf8") === "fake video bytes");

    // ---- 2: a genuinely disallowed file still fails ----------
    const badName = "20260104-000000-000";
    const badDir = path.join(dataDir, "backups", badName);
    fs.mkdirSync(badDir, { recursive: true });
    const badPayload = JSON.stringify({ ...current, kanban: { ...current.kanban, boards: [{ ...current.kanban.boards[0], title: "V49 Should Not Land", columns: current.kanban.boards[0].columns }] } });
    fs.writeFileSync(path.join(badDir, "admindash4.json"), badPayload);
    fs.writeFileSync(path.join(badDir, "evil.txt"), "x");
    fs.writeFileSync(path.join(badDir, "manifest.json"), JSON.stringify({
      app_version: "0.0.48", timestamp: "2026-01-04T00:00:00Z",
      files: [{ name: "admindash4.json", size: Buffer.byteLength(badPayload), mtime_secs: 0, mtime_nanos: 0 }],
      minidiff: [],
    }));
    const beforeBad = fs.readFileSync(path.join(dataDir, "admindash4.json"), "utf8");
    // Drive it through the same History UI; the restore must be
    // refused (the page reports the failure) and the data file
    // must be byte-identical afterwards.
    await page.goto(`${base}/admin/history`, { waitUntil: "networkidle0" });
    await page.waitForSelector("#history-tables table.history");
    const clickedBad = await page.evaluate((name) => {
      const forms = [...document.querySelectorAll("#history-tables form[data-ask-system-restore]")];
      const form = forms.find((f) => f.querySelector('input[name="name"]')?.value === name);
      const btn = form?.querySelector("button[type='submit']");
      if (!btn) return false;
      btn.click();
      return true;
    }, badName);
    check("history: the disallowed-file backup has a Restore folder button", clickedBad);
    await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 }).catch(() => {});
    await page.click("#confirm-ok");
    await sleep(1000);
    check("restore refused: data file unchanged after the disallowed backup",
      fs.readFileSync(path.join(dataDir, "admindash4.json"), "utf8") === beforeBad);
    check("restore refused: the bad board title never landed",
      !readData(dataDir).kanban.boards.some((b) => b.title === "V49 Should Not Land"));
    await page.close();
  } finally {
    server.kill();
  }
  console.log(failures === 0 ? "\nALL V049 RESTORE-VIDEO CHECKS PASSED" : `\n${failures} FAILURE(S)`);
} finally {
  if (browser) await browser.close();
}
process.exit(failures === 0 ? 0 : 1);


