// Single-JSON merge (v0.0.28): widget history lives in
// data/admindash4.json now — no separate data/widget-history.json,
// no backup folder per console line, and the backup manifest
// lists only admindash4.json.
//
// Real headless Chromium (same launch pattern as
// search-backnav.test.mjs: `pipe: true` + the real Chrome from
// the puppeteer cache — NOT plain puppeteer.launch, which fails
// in this VM with the hatch-chromium-sandbox "no network" error).
// The harness owns its server (temp DATA_DIR) and reads the
// server's data dir directly from disk — no mocks.
//
// Flow:
//   1. Pre-seed a legacy data/widget-history.json (2 entries,
//      newest first) and let the server boot from the v11 seed.
//      Open-time import must move them into admindash4.json
//      (schema v21) and leave the old file byte-identical.
//   2. As admin, /widgets shows the imported entries in the
//      history panel.
//   3. Write a widget event via the API (console) and via the
//      launch fragment — both must land in admindash4.json, the
//      old file must stay untouched, and NO new data/backups/
//      folder may appear (the cheap append path).
//   4. Trigger "Backup now": the manifest lists only
//      admindash4.json, and admindash4.json's backup_meta
//      carries the new stamp.
//   5. Mutate, restore that backup, and check the live file is
//      byte-identical (sha256) to the backup's copy, the history
//      is preserved, and the panel still shows it.
//
// Run: node frontend/tests/single-json.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import {
  mkdtempSync, rmSync, existsSync, copyFileSync,
  readFileSync, writeFileSync, readdirSync,
} from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-single-json-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Pre-seed the LEGACY file (v0.0.27 shape: a bare JSON array,
// newest first). The server boots from the v11 seed file, so
// admindash4.json does not exist yet — open must migrate it to
// v21 AND import this file, leaving it untouched.
const LEGACY = [
  { timestamp: "2026-11-28T10:00:02Z", widget_id: "alert001", widget_title: "Plain JavaScript button", username: "admin", event: "console", command: "", level: "log", message: "legacy newest line" },
  { timestamp: "2026-11-28T10:00:01Z", widget_id: "alert001", widget_title: "Plain JavaScript button", username: "admin", event: "console", command: "", level: "log", message: "legacy older line" },
];
writeFileSync(join(DATA, "widget-history.json"), JSON.stringify(LEGACY, null, 2));
const LEGACY_BYTES = readFileSync(join(DATA, "widget-history.json"));

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the copy lives under ~/.cache (big overlay
// disk), not /tmp (512M tmpfs).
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

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

const readJson = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
const sha256 = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const backupFolders = () => {
  const dir = join(DATA, "backups");
  return existsSync(dir) ? readdirSync(dir).filter((n) => !n.endsWith(".zip")).sort() : [];
};
const legacyUntouched = () =>
  existsSync(join(DATA, "widget-history.json")) &&
  readFileSync(join(DATA, "widget-history.json")).equals(LEGACY_BYTES);

let browser;
try {
  await waitForServer();

  // 1. Open-time import + schema.
  const data = readJson();
  check("schema is v21 after boot", data.schema_version === 21, `got ${data.schema_version}`);
  check("legacy history imported (2 entries)", Array.isArray(data.widget_history) && data.widget_history.length === 2, `got ${data.widget_history?.length}`);
  check("imported order is newest-first", data.widget_history[0]?.message === "legacy newest line" && data.widget_history[1]?.message === "legacy older line");
  check("old widget-history.json left in place, byte-identical", legacyUntouched());
  check("backup_meta section exists (v15->v16)", data.backup_meta !== undefined && typeof data.backup_meta.last_snapshot_stamp === "string");

  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // Log in as admin (seed admin/admin).
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // 2. History panel on /widgets shows the imported entries.
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  const panelText = await page.evaluate(() => document.querySelector("details.widget-history")?.textContent ?? "");
  check("history panel renders on /widgets", panelText.includes("Recent widget activity"));
  check("history panel shows imported legacy entries", panelText.includes("legacy newest line") && panelText.includes("legacy older line"));

  // 3. Write widget events: one console line via the API the
  // frontend uses, one launch via the workbench fragment.
  const backupsBefore = backupFolders();
  const apiRes = await page.evaluate(async () => {
    const r = await fetch("/api/widgets/alert001/history", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "console", level: "log", message: "single-json probe line", command: "" }),
    });
    return r.status;
  });
  check("POST /api/widgets/alert001/history answers 204", apiRes === 204, `got ${apiRes}`);
  const launchRes = await page.evaluate(async () => {
    const r = await fetch("/panels/widgets/alert001/launch", { credentials: "same-origin" });
    return r.status;
  });
  check("GET /panels/widgets/alert001/launch answers 200", launchRes === 200, `got ${launchRes}`);

  const afterWrites = readJson();
  check("both new events landed in admindash4.json", afterWrites.widget_history.length === 4, `got ${afterWrites.widget_history.length}`);
  check("newest event is the launch", afterWrites.widget_history[0]?.event === "launch");
  check("second newest is the console probe", afterWrites.widget_history[1]?.message === "single-json probe line");
  check("legacy entries still newest-first after appends", afterWrites.widget_history[2]?.message === "legacy newest line" && afterWrites.widget_history[3]?.message === "legacy older line");
  check("old widget-history.json still untouched after writes", legacyUntouched());
  check("cheap appends created NO new backup folder", JSON.stringify(backupFolders()) === JSON.stringify(backupsBefore), `before=${backupsBefore.length} after=${backupFolders().length}`);

  // 4. Backup now: manifest lists only admindash4.json, and
  // backup_meta in the single file carries the new stamp.
  const backupRes = await page.evaluate(async () => {
    const r = await fetch("/admin/backups/now", { method: "POST", credentials: "same-origin" });
    return r.status;
  });
  check("POST /admin/backups/now succeeds", backupRes === 200, `got ${backupRes}`);
  const folders = backupFolders();
  check("a backup folder exists", folders.length > 0);
  const newest = folders[folders.length - 1];
  const manifest = JSON.parse(readFileSync(join(DATA, "backups", newest, "manifest.json"), "utf8"));
  const names = manifest.files.map((f) => f.name).sort();
  check("backup manifest lists only admindash4.json", JSON.stringify(names) === JSON.stringify(["admindash4.json"]), `got ${JSON.stringify(names)}`);
  const meta = readJson().backup_meta;
  check("backup_meta carries the new stamp", meta.last_snapshot_stamp === newest, `got ${meta.last_snapshot_stamp} vs ${newest}`);
  check("backup_meta file count is 1", meta.last_snapshot_file_count === 1, `got ${meta.last_snapshot_file_count}`);
  const backupSha = sha256(join(DATA, "backups", newest, "admindash4.json"));

  // 5. Mutate (cheap append — not in the backup), restore the
  // backup, and check the round-trip is byte-identical.
  await page.evaluate(async () => {
    await fetch("/api/widgets/alert001/history", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "console", level: "log", message: "post-backup mutation", command: "" }),
    });
  });
  check("mutation landed before restore", readJson().widget_history[0]?.message === "post-backup mutation");
  const restoreRes = await page.evaluate(async (name) => {
    const r = await fetch(`/admin/backups/${encodeURIComponent(name)}/restore`, { method: "POST", credentials: "same-origin" });
    return r.status;
  }, newest);
  check("POST restore succeeds", restoreRes === 200, `got ${restoreRes}`);
  check("restore round-trip is byte-identical (sha256)", sha256(join(DATA, "admindash4.json")) === backupSha);
  const restored = readJson();
  check("history preserved through restore (4 entries)", restored.widget_history.length === 4, `got ${restored.widget_history.length}`);
  check("restore removed the post-backup mutation", !restored.widget_history.some((e) => e.message === "post-backup mutation"));
  check("old widget-history.json still untouched after restore", legacyUntouched());
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  const panelAfter = await page.evaluate(() => document.querySelector("details.widget-history")?.textContent ?? "");
  check("history panel still shows entries after restore", panelAfter.includes("single-json probe line") && panelAfter.includes("legacy newest line"));
  const homeRes = await fetch(`${BASE}/`);
  check("home still 200 after restore", homeRes.status === 200, `got ${homeRes.status}`);
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(500);
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "single-json: all passed" : `single-json: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
