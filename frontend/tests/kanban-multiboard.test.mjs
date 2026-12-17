
// admindash4 v0.0.37 — Kanban: multiple boards.
// Real server on a throwaway DATA_DIR, plain HTTP (no browser):
// the board CRUD, clone independence, subnav rendering, card
// isolation per board, delete + Undo, and the legacy
// single-board migration are all server behaviour.
//
// Run: node frontend/tests/kanban-multiboard.test.mjs
// (needs: cargo build --bins in backend/, npm run build in frontend/)
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-kb-multi-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Start from a LEGACY single-board data file (schema v22 shape:
// kanban.columns, no boards) — boot must migrate it to boards.
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf-8"));
  const cols = seed.kanban.boards[0].columns;
  seed.kanban = { columns: cols };
  seed.schema_version = 22;
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed));
}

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
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
}
async function waitUp() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + "/kanban"); if (r.ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
let cookie = "";
async function login() {
  const body = new URLSearchParams({ username: "admin", password: "admin", next: "/" });
  const r = await fetch(BASE + "/login", { method: "POST", body, redirect: "manual" });
  cookie = (r.headers.get("set-cookie") ?? "").split(";")[0];
  if (!cookie) throw new Error("no session cookie");
}
const H = () => ({ cookie });
const form = (obj) => new URLSearchParams(obj);
async function postForm(url, obj) {
  return fetch(BASE + url, { method: "POST", headers: { ...H(), "Content-Type": "application/x-www-form-urlencoded" }, body: form(obj), redirect: "manual" });
}
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));

try {
  await waitUp();
  // Migration: legacy columns wrapped as boards[0] "Main Board".
  let d = readData();
  // v0.0.42: schema is 26 now (v25->v26 trash merge runs last;
  // was 25 in v0.0.39-41 via the My Bookmarks node-tree step).
  check("migration: schema is 38 (v0.0.76 expanded posts; was 37 in v0.0.74)", d.schema_version === 38, `got ${d.schema_version}`);
  check("migration: kanban.boards exists with Main Board", Array.isArray(d.kanban.boards) && d.kanban.boards[0]?.title === "Main Board");
  check("migration: legacy columns key gone", !("columns" in d.kanban) || d.kanban.columns.length === 0);
  check("migration: seed cards survived", d.kanban.boards[0].columns.reduce((n, c) => n + c.cards.length, 0) === 4);

  await login();
  // Page carries the subnav with the Main Board tab.
  let page = await (await fetch(BASE + "/kanban", { headers: H() })).text();
  check("page: subnav present", page.includes("kanban-subnav") && page.includes('data-kanban-board-tab="main"'));
  check("page: new-board form present for logged-in", page.includes("data-kanban-new-board"));

  // Create a second board.
  let r = await postForm("/kanban/boards", { title: "Second Board" });
  check("create board: 200", r.status === 200, `got ${r.status}`);
  const undoCreate = r.headers.get("x-ad4-undo-token");
  check("create board: undo token issued", !!undoCreate);
  d = readData();
  check("create board: two boards stored", d.kanban.boards.length === 2);
  const second = d.kanban.boards.find((b) => b.title === "Second Board");
  check("create board: starter column exists", second && second.columns.length === 1);

  // Add a card to the second board only.
  const colId = second.columns[0].id;
  r = await postForm("/kanban/cards", { board_id: second.id, column_id: colId, title: "Only on second" });
  check("add card to board 2: 200", r.status === 200);
  d = readData();
  const main = d.kanban.boards.find((b) => b.id === "main");
  check("isolation: card is on board 2", d.kanban.boards.find((b) => b.id === second.id).columns[0].cards.some((c) => c.title === "Only on second"));
  check("isolation: card is NOT on Main Board", !main.columns.some((c) => c.cards.some((k) => k.title === "Only on second")));

  // Rename board 2 through the REAL urlencoded path the browser
  // sends (v0.0.38 regression: kanban.ts sent FormData/multipart
  // and this POST died 415 — the suite now posts exactly what
  // the fixed frontend posts and asserts the rename landed).
  r = await postForm(`/kanban/boards/${second.id}`, { title: "Second Board Renamed" });
  check("rename board: 200 (not 415)", r.status === 200, `got ${r.status}`);
  d = readData();
  check("rename board: new title stored", d.kanban.boards.some((b) => b.id === second.id && b.title === "Second Board Renamed"));
  // ...and a multipart POST is still refused (the server side of
  // the 415 — Axum Form is urlencoded-only by design).
  {
    const fd = new FormData();
    fd.set("title", "Multipart Board");
    const mr = await fetch(BASE + "/kanban/boards", { method: "POST", headers: H(), body: fd });
    check("create board via multipart: refused 415 (documents the old bug)", mr.status === 415, `got ${mr.status}`);
  }

  // Clone board 2: independence (fresh ids, same titles).
  r = await fetch(BASE + `/kanban/boards/${second.id}/clone`, { method: "POST", headers: H() });
  check("clone board: 200 + undo token", r.status === 200 && !!r.headers.get("x-ad4-undo-token"));
  d = readData();
  const clone = d.kanban.boards.find((b) => b.title === "Second Board Renamed (copy)");
  check("clone: exists with copy title", !!clone);
  check("clone: fresh board/column/card ids", clone && clone.id !== second.id && clone.columns[0].id !== colId && clone.columns[0].cards[0].id !== second.columns[0].cards[0]?.id);
  check("clone: card titles copied", clone && clone.columns[0].cards.some((c) => c.title === "Only on second"));

  // Undo the board CREATE (removes Second Board's sibling? no —
  // the create token was for "Second Board"; undoing removes it,
  // but it has since gained a card and a clone: removal is by id).
  r = await fetch(BASE + `/api/undo/${undoCreate}`, { method: "POST" });
  check("undo board create: 200", r.status === 200, `got ${r.status}`);
  d = readData();
  check("undo board create: board removed, clone kept", !d.kanban.boards.some((b) => b.id === second.id) && d.kanban.boards.some((b) => b.id === clone.id));

  // Delete the clone (stash) and undo it back.
  r = await fetch(BASE + `/kanban/boards/${clone.id}`, { method: "DELETE", headers: H() });
  const undoDelete = r.headers.get("x-ad4-undo-token");
  check("delete board: 200 + undo token", r.status === 200 && !!undoDelete);
  d = readData();
  check("delete board: gone", !d.kanban.boards.some((b) => b.id === clone.id));
  r = await fetch(BASE + `/api/undo/${undoDelete}`, { method: "POST" });
  d = readData();
  check("undo board delete: board back with its cards", d.kanban.boards.some((b) => b.id === clone.id && b.columns[0].cards.length === 1));

  // v0.0.41: deleting the LAST board is ALLOWED now (Figa's
  // ask) — the kanban shows its empty state afterwards. The
  // pre-v0.0.41 checks here asserted the old refusal
  // ("delete last board: refused", HTTP 400); they are
  // replaced by the new behaviour, same strictness.
  const ids = d.kanban.boards.map((b) => b.id);
  for (const id of ids.slice(0, ids.length - 1)) {
    await fetch(BASE + `/kanban/boards/${id}`, { method: "DELETE", headers: H() });
  }
  d = readData();
  const lastId = d.kanban.boards[0].id;
  r = await fetch(BASE + `/kanban/boards/${lastId}`, { method: "DELETE", headers: H() });
  check("delete last board: allowed (v0.0.41)", r.status === 200, `got ${r.status}`);
  check("delete last board: zero boards remain", readData().kanban.boards.length === 0);

  // Anonymous: no create.
  r = await fetch(BASE + "/kanban/boards", { method: "POST", body: form({ title: "Nope" }), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  check("anon create board: refused", r.status === 403 || r.status === 401, `got ${r.status}`);
} finally {
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "kanban-multiboard: all passed" : `kanban-multiboard: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


