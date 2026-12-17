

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
//      (schema v24) and leave the old file byte-identical.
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
// v0.0.42 extension — the TRASH merged into admindash4.json too
// (schema v26): legacy data/trashcan.json + data/trash.json are
// imported at open (files renamed *.migrated, never deleted), a
// node delete writes its trash entry into admindash4.json (no
// data/trash.json ever appears), and a backup -> mutate ->
// restore round-trip leaves the trash contents identical.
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

// v0.0.42: pre-seed BOTH legacy trash stores (TrashFile shape:
// { entries: [...] }). trashcan.json is the name Figa saw;
// trash.json is what recent builds wrote. Both must import.
// The real TrashEntry shape (model.rs): token/kind/label/
// payload + created_unix, with context/files defaulted.
const TRASH_ENTRY = (token, label) => ({
  token, kind: "tree-node", label,
  payload: { id: `legacy-${token}`, kind: "link", title: label, url: "https://legacy.example", children: [] },
  context: {},
  created_unix: 1764000000,
  files: [],
});
writeFileSync(join(DATA, "trashcan.json"), JSON.stringify({ entries: [TRASH_ENTRY("legacy-can", "Legacy Can Node")] }, null, 2));
writeFileSync(join(DATA, "trash.json"), JSON.stringify({ entries: [TRASH_ENTRY("legacy-plain", "Legacy Plain Node")] }, null, 2));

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
  // v0.0.42: schema guard bumped 25 -> 26 (the trash-merge step
  // ad4_v25_to_v26); the assertion itself is unchanged in kind.
  check("schema is v38 after boot (v0.0.76 expanded posts; was v37 in v0.0.74)", data.schema_version === 38, `got ${data.schema_version}`);
  check("legacy trash imported from BOTH files (2 entries)", Array.isArray(data.trash) && data.trash.length === 2, `got ${data.trash?.length}`);
  check("imported trash tokens preserved", data.trash?.some((e) => e.token === "legacy-can") && data.trash?.some((e) => e.token === "legacy-plain"));
  check("legacy trash files renamed to .migrated, not deleted", existsSync(join(DATA, "trashcan.json.migrated")) && existsSync(join(DATA, "trash.json.migrated")) && !existsSync(join(DATA, "trashcan.json")) && !existsSync(join(DATA, "trash.json")));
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
  // v0.0.41 adjustment (not a weakening): the raw sha256
  // comparison is replaced by a canonicalised comparison
  // with `backup_meta` removed from both sides. Since
  // v0.0.41 a restore records its own safety snapshot in
  // backup_meta (the store's pointer to the newest backup),
  // so that one bookkeeping section legitimately advances
  // past the restored payload — exactly like a mutation's
  // own backup record does. Every other section must still
  // round-trip byte-identically (same treatment as the
  // store-level cargo test).
  const canonical = (p) => {
    const sortDeep = (v) => Array.isArray(v) ? v.map(sortDeep)
      : (v && typeof v === "object") ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])])) : v;
    const data = JSON.parse(readFileSync(p, "utf8"));
    delete data.backup_meta;
    return JSON.stringify(sortDeep(data));
  };
  check("restore round-trip is byte-identical (canonical, backup_meta aside)", canonical(join(DATA, "admindash4.json")) === canonical(join(DATA, "backups", newest, "admindash4.json")));
  void backupSha;
  const restored = readJson();
  check("history preserved through restore (4 entries)", restored.widget_history.length === 4, `got ${restored.widget_history.length}`);
  check("restore removed the post-backup mutation", !restored.widget_history.some((e) => e.message === "post-backup mutation"));
  check("old widget-history.json still untouched after restore", legacyUntouched());
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  const panelAfter = await page.evaluate(() => document.querySelector("details.widget-history")?.textContent ?? "");
  check("history panel still shows entries after restore", panelAfter.includes("single-json probe line") && panelAfter.includes("legacy newest line"));
  const homeRes = await fetch(`${BASE}/`);
  check("home still 200 after restore", homeRes.status === 200, `got ${homeRes.status}`);

  // 6. v0.0.42 trash round-trip: delete a node (its trash entry
  // must land in admindash4.json — no data/trash.json may ever
  // appear), back up, delete another, restore, and the trash
  // must be exactly what the backup held.
  const form = (fields) => new URLSearchParams(fields);
  const mkNode = async (title) => {
    await page.evaluate(async (t) => {
      await fetch("/admin/nodes?tree=bookmarks", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ kind: "link", title: t, url: "https://zqxtrash.example", in_navbar: "1" }),
      });
    }, title);
    const d = readJson();
    const find = (nodes) => {
      for (const n of nodes ?? []) {
        if (n.title === title) return n.id;
        const hit = find(n.children);
        if (hit) return hit;
      }
      return null;
    };
    return find(d.tree?.nodes);
  };
  const delNode = async (id) => page.evaluate(async (nid) => {
    const r = await fetch(`/admin/nodes/${encodeURIComponent(nid)}/delete`, { method: "POST", credentials: "same-origin" });
    return r.status;
  }, id);
  const id1 = await mkNode("ZqxTrashOne");
  check("probe node created", !!id1);
  check("delete answers 200", (await delNode(id1)) === 200);
  let now = readJson();
  check("delete wrote the trash entry into admindash4.json", now.trash.some((e) => e.kind === "tree-node" && e.label === "ZqxTrashOne"), `trash kinds: ${now.trash.map((e) => e.kind).join(",")}`);
  check("no data/trash.json was created by the delete", !existsSync(join(DATA, "trash.json")));
  const trashBackupRes = await page.evaluate(async () => {
    const r = await fetch("/admin/backups/now", { method: "POST", credentials: "same-origin" });
    return r.status;
  });
  check("trash-round-trip Backup now succeeds", trashBackupRes === 200, `got ${trashBackupRes}`);
  const folders2 = backupFolders();
  const newest2 = folders2[folders2.length - 1];
  const backupTrash = JSON.parse(readFileSync(join(DATA, "backups", newest2, "admindash4.json"), "utf8")).trash;
  check("the backup folder holds no trash.json of its own", !existsSync(join(DATA, "backups", newest2, "trash.json")));
  const id2 = await mkNode("ZqxTrashTwo");
  await delNode(id2);
  check("second delete landed in the live trash", readJson().trash.some((e) => e.label === "ZqxTrashTwo"));
  const restore2 = await page.evaluate(async (name) => {
    const r = await fetch(`/admin/backups/${encodeURIComponent(name)}/restore`, { method: "POST", credentials: "same-origin" });
    return r.status;
  }, newest2);
  check("trash-round-trip restore succeeds", restore2 === 200, `got ${restore2}`);
  check("trash contents identical after backup -> restore", JSON.stringify(readJson().trash) === JSON.stringify(backupTrash));
  void form;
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




