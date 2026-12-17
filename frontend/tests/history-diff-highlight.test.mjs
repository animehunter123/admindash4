
// admindash4 v0.0.41 — HISTORY: minidiff highlight, unified
// tables markup, and backup-semantics copy (Request 5), over HTTP.
//
//   * (a) A known change's minidiff line renders the changed part
//     inside <span class="diff-hl">…</span> (the `file.json: + `
//     prefix stays plain; a line without that prefix is
//     highlighted whole).
//   * (b) /admin/history and /admin/history/fragment render
//     IDENTICAL #history-tables markup for the same data — the
//     v0.0.41 unification of the formerly duplicated tables.
//   * (c) The "taken after that change" note appears under the
//     description of an exact/legacy row (manifest semantics
//     "exact", or no semantics field at all — a ≤v0.0.40 backup)
//     and NOT under a "before" row. The two fabricated rows below
//     are hand-written backup folders in the test's DATA_DIR
//     (manifest format per backend/src/backup.rs), so the test
//     controls the semantics directly.
//
// Run: node frontend/tests/history-diff-highlight.test.mjs
// (needs a debug build: cargo build in backend/ first)
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-history41-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));

// --- Fabricated backup folders -------------------------------------
// One "before" row (a mutation backup under the v0.0.41 contract:
// description names the change, payload is the pre-change state)
// and one legacy row (NO semantics field in the manifest — exactly
// what a ≤v0.0.40 backup looks like on disk).
function fabricateBackup(name, timestamp, manifestExtra) {
  const dir = join(DATA, "backups", name);
  mkdirSync(dir, { recursive: true });
  const manifest = {
    app_version: "0.0.41",
    timestamp,
    files: [{ name: "admindash4.json", size: 123, mtime_secs: 1, mtime_nanos: 0 }],
    ...manifestExtra,
  };
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  writeFileSync(join(dir, "admindash4.json"), "{}\n");
}
fabricateBackup("20261204-010101-001", "2026-12-04T01:01:01Z", {
  description: "Added “ZqxBeforeNode” to “Bookmarks”",
  semantics: "before",
  minidiff: [
    'admindash4.json: +   "title": "ZqxDiffTitle",',
    "other.json: removed",
  ],
});
fabricateBackup("20261204-020202-002", "2026-12-04T02:02:02Z", {
  description: "Added “ZqxLegacyNode” to “Bookmarks”",
  // no `semantics` key at all — the legacy/exact case
  minidiff: ['admindash4.json: +   "title": "ZqxLegacyTitle",'],
});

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
// The <tr>…</tr> chunk of the system-backups table that contains
// `marker` (rows are flat — no nested tables — so a lazy match to
// the first closing </tr> is the row).
function rowContaining(html, marker) {
  for (const m of html.matchAll(/<tr>[\s\S]*?<\/tr>/g)) {
    if (m[0].includes(marker)) return m[0];
  }
  return "";
}
const NOTE = "This backup was taken after that change";

try {
  await waitForServer();
  let r = await api("/login", form({ username: "admin", password: "admin" }));
  if (r.status !== 303 && r.status !== 302) throw new Error(`login: HTTP ${r.status}`);
  await sleep(300);

  r = await api("/admin/history");
  const page = await r.text();
  check("history page loads", r.ok, `HTTP ${r.status}`);
  check("fabricated 'before' row is listed", page.includes("ZqxBeforeNode"));
  check("fabricated legacy row is listed", page.includes("ZqxLegacyNode"));

  // --- (a) minidiff highlight --------------------------------------
  const beforeRow = rowContaining(page, "ZqxBeforeNode");
  check("(a) changed value wrapped in .diff-hl",
    beforeRow.includes('class="diff-hl"') && beforeRow.includes("ZqxDiffTitle"),
    beforeRow.slice(0, 300));
  check("(a) the 'file.json: + ' prefix stays OUTSIDE the highlight",
    /admindash4\.json: \+ <span class="diff-hl">/.test(beforeRow),
    beforeRow.slice(0, 300));
  check("(a) a line with no '+ ' prefix is highlighted whole",
    beforeRow.includes('<span class="diff-hl">other.json: removed</span>'));

  // --- (c) semantics note ------------------------------------------
  check("(c) note appears under the legacy (no-semantics) row's description",
    rowContaining(page, "ZqxLegacyNode").includes(NOTE));
  check("(c) note does NOT appear under the 'before' row's description",
    !beforeRow.includes(NOTE));
  check("(c) intro explains Restore undoes the described change",
    page.includes("holds the state from BEFORE that change"));

  // --- (b) page vs fragment: identical tables markup ----------------
  r = await api("/admin/history/fragment");
  const fragment = (await r.text()).trim();
  check("fragment loads", r.ok, `HTTP ${r.status}`);
  check("fragment is exactly the #history-tables block",
    fragment.startsWith('<div id="history-tables">'));
  check("(b) page contains the fragment's markup verbatim (no drift)",
    page.includes(fragment));
  check("(b) fragment carries the same highlight + note",
    fragment.includes('class="diff-hl"') && fragment.includes(NOTE));

  // --- a REAL change end-to-end -------------------------------------
  // A genuine mutation's backup (semantics "before" under the
  // v0.0.41 contract) shows the new node's line highlighted and
  // carries no "taken after" note.
  r = await api("/admin/nodes?tree=bookmarks", form({ kind: "link", title: "ZqxRealChange", url: "https://zqxreal.example", in_navbar: "1" }));
  if (!r.ok) throw new Error(`add node: HTTP ${r.status}`);
  r = await api("/admin/history");
  const page2 = await r.text();
  const realRow = rowContaining(page2, "ZqxRealChange");
  check("real change: its row is on the page", realRow.length > 0);
  check("real change: minidiff line highlighted",
    realRow.includes('class="diff-hl"') && realRow.includes("ZqxRealChange"));
  check("real change: 'before' row has no 'taken after' note", !realRow.includes(NOTE));

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  server.kill("SIGTERM");
  await sleep(200);
}


