
// admindash4 v0.0.39 — HISTORY DESCRIPTIONS (Request 8b) +
// RESET WORDING (Request 9), over HTTP.
//
//   * Every mutation records a plain-language description;
//     Manage > History shows it in the system-backups table
//     AND in the per-file snapshot table's "What changed"
//     column — a beginner sysadmin never has to read the
//     minidiff to know what happened.
//   * The reset section's first button says "Reset to
//     defaults…"; reset-to-seed restores the tree names
//     "Bookmarks"/"Administrative" and drops clones;
//     reset-to-empty-trees empties the built-ins, keeps them,
//     and restores their names.
//
// Run: node frontend/tests/history-descriptions.test.mjs
import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-history39-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
const server = spawn(SERVER_BIN, [], {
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
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
const cookies = new Map();
async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (cookies.size) headers.cookie = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  const r = await fetch(`${BASE}${path}`, { redirect: "manual", ...opts, headers });
  for (const sc of r.headers.getSetCookie?.() ?? []) {
    const [pair] = sc.split(";");
    const i = pair.indexOf("=");
    if (i > 0) cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
  return r;
}
const form = (obj) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(obj).toString(),
});
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));

try {
  await waitForServer();
  let r = await api("/login", form({ username: "admin", password: "admin" }));
  if (r.status !== 303 && r.status !== 302) throw new Error(`login: HTTP ${r.status}`);
  await sleep(300);

  // Three representative changes across three apps.
  r = await api("/admin/trees/bookmarks/rename", form({ name: "ZqxRenamedLinks" }));
  if (r.status !== 303 && r.status !== 302) throw new Error(`rename: HTTP ${r.status}`);
  r = await api("/admin/nodes?tree=bookmarks", form({ kind: "link", title: "ZqxHistoryNode", url: "https://zqxhistory.example", in_navbar: "1" }));
  if (!r.ok) throw new Error(`add node: HTTP ${r.status}`);
  r = await api("/kanban/boards", form({ title: "ZqxHistoryBoard" }));
  if (!r.ok) throw new Error(`kanban board: HTTP ${r.status}`);

  // --- The History page shows the descriptions -------------------
  r = await api("/admin/history");
  const page = await r.text();
  check("history page loads", r.ok, `HTTP ${r.status}`);
  check("description: tree rename in plain words", page.includes("Renamed tree “Bookmarks” to “ZqxRenamedLinks”"));
  check("description: node add in plain words", page.includes("Added “ZqxHistoryNode” to “ZqxRenamedLinks”"));
  check("description: kanban board create in plain words", page.includes("Created the kanban board “ZqxHistoryBoard”"));
  check("per-file table has a What-changed column", page.includes("What changed"));
  check("descriptions render as .history-desc", page.includes("history-desc"));

  // --- Resets ------------------------------------------------------
  r = await api("/admin/tree");
  const manage = await r.text();
  check("reset button 1 says exactly 'Reset to defaults…'", manage.includes("Reset to defaults…"));
  check("reset button 3 says 'Reset to empty trees…'", manage.includes("Reset to empty trees…"));
  check("reset help names the defaults", manage.includes("“Reset to defaults” puts the shipped seed data back"));

  // Rename + clone first, so the seed reset has something to undo.
  r = await api("/admin/trees/bookmarks/clone", form({ name: "ZqxResetClone" }));
  if (r.status !== 303 && r.status !== 302) throw new Error(`clone: HTTP ${r.status}`);
  r = await api("/admin/reset/seed", form({}));
  check("reset-to-seed redirects", r.status === 303 || r.status === 302, `HTTP ${r.status}`);
  let data = readData();
  const names = data.tree.trees.map((t) => t.name);
  check("reset-to-seed: names are Bookmarks/Administrative again", names.includes("Bookmarks") && names.includes("Administrative"), names.join(","));
  check("reset-to-seed: clones dropped", !names.includes("ZqxResetClone") && !names.includes("ZqxRenamedLinks"), names.join(","));
  check("reset-to-seed: fixture node gone", !JSON.stringify(data.tree.nodes).includes("ZqxHistoryNode"));

  // Rename again, then empty-trees: names restored, trees kept + empty.
  r = await api("/admin/trees/bookmarks/rename", form({ name: "ZqxAgainRenamed" }));
  r = await api("/admin/reset/empty-trees", form({}));
  check("reset-to-empty redirects", r.status === 303 || r.status === 302, `HTTP ${r.status}`);
  data = readData();
  const b = data.tree.trees.find((t) => t.id === "bookmarks");
  const a = data.tree.trees.find((t) => t.id === "admin");
  check("empty-trees: Bookmarks kept + renamed back", !!b && b.name === "Bookmarks", JSON.stringify(b?.name));
  check("empty-trees: Administrative kept + renamed back", !!a && a.name === "Administrative", JSON.stringify(a?.name));
  // (A seed-built registry entry may omit its `nodes` key
  // entirely — absent means empty, exactly as the app reads it.)
  check("empty-trees: Bookmarks emptied", (b?.nodes ?? []).length === 0 && data.tree.nodes.length === 0);
  check("empty-trees: Administrative emptied", (a?.nodes ?? []).length === 0 && data.admin_tree.nodes.length === 0);

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  server.kill("SIGTERM");
  await sleep(200);
}


