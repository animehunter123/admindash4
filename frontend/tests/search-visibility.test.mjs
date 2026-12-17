
// admindash4 v0.0.39 — SEARCH FOLLOWS THE NAVBAR (Request 4).
//
// The search index must contain exactly what the viewer's
// navbar shows:
//   * logged OUT: the public trees (Bookmarks + public clones)
//     — never Administrative, never admin-only clones, never
//     anyone's My Bookmarks;
//   * logged IN: everything in their own navbar — Bookmarks,
//     Administrative, all clones per visibility, and their OWN
//     My Bookmarks (never another user's).
// The old stored scope settings (search_scope_anon/user) must
// NOT be able to widen this — the suite ends by writing hostile
// values ("both" for visitors) straight into the data file and
// proving the anonymous index still leaks nothing.
//
// Fixtures are created through the real HTTP APIs (node create,
// tree clone, My Bookmarks create) with terms unique to each
// tree, then /api/search-index is read under three identities.
//
// Run: node frontend/tests/search-visibility.test.mjs
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-search-vis-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
// Renamed server copy (the undo-sweep harness found something in
// this VM SIGTERMs processes named "admindash4").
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

// Minimal cookie jar per identity.
function jar() {
  const cookies = new Map();
  return {
    async fetch(path, opts = {}) {
      const headers = { ...(opts.headers || {}) };
      if (cookies.size) headers.cookie = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
      const r = await fetch(`${BASE}${path}`, { redirect: "manual", ...opts, headers });
      for (const sc of r.headers.getSetCookie?.() ?? []) {
        const [pair] = sc.split(";");
        const i = pair.indexOf("=");
        if (i > 0) cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
      }
      return r;
    },
  };
}
const form = (obj) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(obj).toString(),
});
async function login(j, username, password) {
  const r = await j.fetch("/login", form({ username, password }));
  if (r.status !== 303 && r.status !== 302) throw new Error(`login ${username}: HTTP ${r.status}`);
}
async function indexTitles(j) {
  const r = await j.fetch("/api/search-index");
  if (!r.ok) throw new Error(`search-index: HTTP ${r.status}`);
  const idx = await r.json();
  return idx.map((e) => e.t);
}
async function addNode(j, tree, title) {
  const r = await j.fetch(`/admin/nodes?tree=${encodeURIComponent(tree)}`, form({
    kind: "link", title, url: `https://${title.toLowerCase()}.example`,
  }));
  if (!r.ok) throw new Error(`add node ${title} to ${tree}: HTTP ${r.status}`);
}
async function cloneTree(j, id, name) {
  const r = await j.fetch(`/admin/trees/${id}/clone`, form({ name }));
  const loc = r.headers.get("location") ?? "";
  const m = loc.match(/clone:([A-Za-z0-9_-]+)/);
  if (!m) throw new Error(`clone ${id}: no clone id in Location (${loc})`);
  return m[1];
}

try {
  await waitForServer();
  const anon = jar();
  const admin = jar();
  const sas = jar();
  await login(admin, "admin", "admin");
  await login(sas, "sas", "operator");

  // Fixtures — one unique term per tree.
  await addNode(admin, "bookmarks", "ZqxPublicTerm");
  await addNode(admin, "admin", "ZqxAdminTerm");
  const pubClone = await cloneTree(admin, "bookmarks", "ZqxPublicCloneTree");
  await addNode(admin, `clone:${pubClone}`, "ZqxCloneTerm");
  const adminClone = await cloneTree(admin, "admin", "ZqxAdminCloneTree");
  await addNode(admin, `clone:${adminClone}`, "ZqxAdminCloneTerm");
  // My Bookmarks via the unified node create (POST /bookmarks).
  let r = await admin.fetch("/bookmarks", form({ kind: "link", title: "ZqxMineTerm", url: "https://zqxmine.example" }));
  if (!r.ok) throw new Error(`admin my-bookmark create: HTTP ${r.status}`);
  r = await sas.fetch("/bookmarks", form({ kind: "link", title: "ZqxSasTerm", url: "https://zqxsas.example" }));
  if (!r.ok) throw new Error(`sas my-bookmark create: HTTP ${r.status}`);

  // --- Logged OUT -------------------------------------------------
  let titles = await indexTitles(anon);
  check("anon: Bookmarks term indexed", titles.includes("ZqxPublicTerm"));
  check("anon: public clone term indexed", titles.includes("ZqxCloneTerm"));
  check("anon: Administrative term NOT indexed", !titles.includes("ZqxAdminTerm"));
  check("anon: admin-clone term NOT indexed", !titles.includes("ZqxAdminCloneTerm"));
  check("anon: admin's My Bookmarks term NOT indexed", !titles.includes("ZqxMineTerm"));
  check("anon: sas's My Bookmarks term NOT indexed", !titles.includes("ZqxSasTerm"));

  // --- Logged IN (admin) ------------------------------------------
  titles = await indexTitles(admin);
  for (const t of ["ZqxPublicTerm", "ZqxCloneTerm", "ZqxAdminTerm", "ZqxAdminCloneTerm", "ZqxMineTerm"]) {
    check(`admin: ${t} indexed`, titles.includes(t));
  }
  check("admin: sas's My Bookmarks term NOT indexed", !titles.includes("ZqxSasTerm"));

  // --- Logged IN (sas, plain user) ---------------------------------
  titles = await indexTitles(sas);
  check("sas: own My Bookmarks term indexed", titles.includes("ZqxSasTerm"));
  check("sas: Bookmarks term indexed", titles.includes("ZqxPublicTerm"));
  check("sas: Administrative term indexed (visible to any login)", titles.includes("ZqxAdminTerm"));
  check("sas: admin's My Bookmarks term NOT indexed", !titles.includes("ZqxMineTerm"));

  // --- Hostile stored settings cannot widen the index --------------
  // An old data file (or a hand edit) saying visitors search
  // "both" must not leak Administrative into the anon index, and
  // a stored "administrative" user scope must not hide the
  // public trees from a logged-in user.
  const file = join(DATA, "admindash4.json");
  const data = JSON.parse(readFileSync(file, "utf-8"));
  data.site.search_scope_anon = "both";
  data.site.search_scope_user = "administrative";
  writeFileSync(file, JSON.stringify(data));
  await sleep(600); // the store reloads on mtime change
  titles = await indexTitles(anon);
  check("hostile setting: anon STILL cannot see Administrative", !titles.includes("ZqxAdminTerm"));
  check("hostile setting: anon STILL cannot see admin clones", !titles.includes("ZqxAdminCloneTerm"));
  check("hostile setting: anon still sees the public trees", titles.includes("ZqxPublicTerm"));
  titles = await indexTitles(admin);
  check("hostile setting: logged-in still sees the public trees", titles.includes("ZqxPublicTerm"));
  check("hostile setting: logged-in still sees their My Bookmarks", titles.includes("ZqxMineTerm"));

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  server.kill("SIGTERM");
  await sleep(200);
  if (existsSync(SERVER_BIN)) { /* temp dirs are cleaned by the OS */ }
}


