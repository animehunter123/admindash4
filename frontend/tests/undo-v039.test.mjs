
// admindash4 v0.0.39 — UNDO PRESENCE for the actions the
// v0.0.38 sweep missed (Request 8a). Figa found tree actions
// that showed a toast with NO Undo button (node clone had no
// stash at all). This suite drives the HTTP APIs directly and
// asserts, for each newly-covered mutation:
//   * the response carries an undo token (X-Ad4-Undo-Token
//     header, or undo= in the redirect Location),
//   * the action kind rides along (clone / edit / rename / add)
//     so the toast gets the right verb + confirm wording,
//   * POST /api/undo/<token> actually reverses the change.
//
// Covered here: tree node clone, tree node edit, tree rename,
// tree clone, My Bookmarks add, kanban card create, kanban
// column create, kanban board rename, widget create, widget
// clone, message-board post create, CopyPasta note create.
// (Deletes/moves/drags were covered by undo-sweep / undo-confirm
// in earlier versions.)
//
// Run: node frontend/tests/undo-v039.test.mjs
import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-undo39-"));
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
async function undo(token) {
  const r = await api(`/api/undo/${token}`, { method: "POST" });
  return r.ok;
}
function tokenFromHeaders(r) {
  return r.headers.get("x-ad4-undo-token");
}
function tokenFromLocation(r) {
  const loc = r.headers.get("location") ?? "";
  const m = loc.match(/[?&]undo=([A-Za-z0-9_-]+)/);
  return { token: m?.[1] ?? null, loc };
}

try {
  await waitForServer();
  let r = await api("/login", form({ username: "admin", password: "admin" }));
  if (r.status !== 303 && r.status !== 302) throw new Error(`login: HTTP ${r.status}`);
  await sleep(300); // let the seed migration settle
  const seed = readData();
  const nodeId = seed.tree.nodes[0].id;
  const nodeTitle = seed.tree.nodes[0].title;

  // --- Tree node CLONE -------------------------------------------
  r = await api(`/admin/nodes/${nodeId}/clone?tree=bookmarks`, form({}));
  let token = tokenFromHeaders(r);
  check("node clone: undo token in headers", !!token, `HTTP ${r.status}`);
  check("node clone: action=clone", r.headers.get("x-ad4-undo-action") === "clone");
  let titles = readData().tree.nodes.map((n) => n.title);
  check("node clone: the copy exists", titles.filter((t) => t.includes(nodeTitle)).length >= 2, titles.join(","));
  if (token) check("node clone: undo removes the copy", (await undo(token)) && readData().tree.nodes.filter((n) => n.title.includes(nodeTitle)).length === 1);

  // --- Tree node EDIT ---------------------------------------------
  r = await api(`/admin/nodes/${nodeId}?tree=bookmarks`, form({ kind: "folder", title: "ZqxEditedTitle", in_navbar: "1" }));
  token = tokenFromHeaders(r);
  check("node edit: undo token in headers", !!token, `HTTP ${r.status}`);
  check("node edit: action=edit", r.headers.get("x-ad4-undo-action") === "edit");
  check("node edit: new title stored", readData().tree.nodes[0].title === "ZqxEditedTitle");
  if (token) check("node edit: undo restores the old title", (await undo(token)) && readData().tree.nodes[0].title === nodeTitle);

  // --- Tree RENAME --------------------------------------------------
  r = await api("/admin/trees/bookmarks/rename", form({ name: "ZqxRenamedTree" }));
  let loc = tokenFromLocation(r);
  check("tree rename: undo token in redirect", !!loc.token, loc.loc);
  check("tree rename: undo_action=rename in redirect", /undo_action=rename/.test(loc.loc), loc.loc);
  check("tree rename: registry renamed", readData().tree.trees.find((t) => t.id === "bookmarks")?.name === "ZqxRenamedTree");
  if (loc.token) check("tree rename: undo restores the name", (await undo(loc.token)) && readData().tree.trees.find((t) => t.id === "bookmarks")?.name === "Bookmarks");

  // --- Tree CLONE ---------------------------------------------------
  r = await api("/admin/trees/bookmarks/clone", form({ name: "ZqxClonedTree" }));
  loc = tokenFromLocation(r);
  check("tree clone: undo token in redirect", !!loc.token, loc.loc);
  check("tree clone: undo_action=clone in redirect", /undo_action=clone/.test(loc.loc), loc.loc);
  check("tree clone: registry has the clone", readData().tree.trees.some((t) => t.name === "ZqxClonedTree"));
  if (loc.token) check("tree clone: undo removes the clone", (await undo(loc.token)) && !readData().tree.trees.some((t) => t.name === "ZqxClonedTree"));

  // --- My Bookmarks ADD ----------------------------------------------
  r = await api("/bookmarks", form({ kind: "link", title: "ZqxUndoMine", url: "https://zqxundomine.example" }));
  token = tokenFromHeaders(r);
  check("my bookmarks add: undo token in headers", !!token, `HTTP ${r.status}`);
  const myNodes = () => readData().admin_bookmarks.lists.flatMap((l) => l.nodes);
  check("my bookmarks add: node exists", myNodes().some((n) => n.title === "ZqxUndoMine"));
  if (token) check("my bookmarks add: undo removes it", (await undo(token)) && !myNodes().some((n) => n.title === "ZqxUndoMine"));

  // --- Kanban CARD + COLUMN create, BOARD rename ----------------------
  const kb = readData().kanban;
  const board = kb.boards[0];
  const col = board.columns[0];
  r = await api("/kanban/cards", form({ board_id: board.id, column_id: col.id, title: "ZqxUndoCard" }));
  token = tokenFromHeaders(r);
  check("kanban card create: undo token", !!token, `HTTP ${r.status}`);
  check("kanban card create: action=add", r.headers.get("x-ad4-undo-action") === "add");
  const cardThere = () => readData().kanban.boards[0].columns[0].cards.some((c) => c.title === "ZqxUndoCard");
  check("kanban card create: card exists", cardThere());
  if (token) check("kanban card create: undo removes it", (await undo(token)) && !cardThere());

  r = await api("/kanban/columns", form({ board_id: board.id, title: "ZqxUndoColumn" }));
  token = tokenFromHeaders(r);
  check("kanban column create: undo token", !!token, `HTTP ${r.status}`);
  const colThere = () => readData().kanban.boards[0].columns.some((c) => c.title === "ZqxUndoColumn");
  check("kanban column create: column exists", colThere());
  if (token) check("kanban column create: undo removes it", (await undo(token)) && !colThere());

  r = await api(`/kanban/boards/${board.id}`, form({ title: "ZqxRenamedBoard" }));
  token = tokenFromHeaders(r);
  check("kanban board rename: undo token", !!token, `HTTP ${r.status}`);
  check("kanban board rename: action=rename", r.headers.get("x-ad4-undo-action") === "rename");
  check("kanban board rename: stored", readData().kanban.boards[0].title === "ZqxRenamedBoard");
  if (token) check("kanban board rename: undo restores", (await undo(token)) && readData().kanban.boards[0].title === board.title);

  // --- Widget CREATE + CLONE ------------------------------------------
  r = await api("/panels/widgets", form({ title: "ZqxUndoWidget", html: "<p>x</p>", height: "120" }));
  token = tokenFromHeaders(r);
  check("widget create: undo token", !!token, `HTTP ${r.status}`);
  const widget = () => readData().widgets.widgets.find((w) => w.title.startsWith("ZqxUndoWidget"));
  check("widget create: widget exists", !!widget());
  if (token) check("widget create: undo removes it", (await undo(token)) && !widget());
  // Recreate, then clone it.
  r = await api("/panels/widgets", form({ title: "ZqxUndoWidget", html: "<p>x</p>", height: "120" }));
  const wid = widget()?.id;
  r = await api(`/panels/widgets/${wid}/clone`, { method: "POST" });
  token = tokenFromHeaders(r);
  check("widget clone: undo token", !!token, `HTTP ${r.status}`);
  check("widget clone: action=clone", r.headers.get("x-ad4-undo-action") === "clone");
  const copies = () => readData().widgets.widgets.filter((w) => w.title.includes("(copy)")).length;
  check("widget clone: copy exists", copies() === 1);
  if (token) check("widget clone: undo removes the copy", (await undo(token)) && copies() === 0);

  // --- Message-board post CREATE ---------------------------------------
  r = await api("/panels/board/posts", form({ author: "admin", title: "ZqxUndoPost", html: "<p>hello</p>" }));
  token = tokenFromHeaders(r);
  check("board post create: undo token", !!token, `HTTP ${r.status}`);
  const postThere = () => readData().posts.posts.some((p) => p.title === "ZqxUndoPost");
  check("board post create: post exists", postThere());
  if (token) check("board post create: undo removes it", (await undo(token)) && !postThere());

  // --- CopyPasta note CREATE --------------------------------------------
  r = await api("/copypasta/notes", form({ title: "ZqxUndoNote", content: "some text", language: "", expires_hours: "0" }));
  loc = tokenFromLocation(r);
  check("copypasta create: undo token in redirect", !!loc.token, loc.loc);
  check("copypasta create: undo_action=add in redirect", /undo_action=add/.test(loc.loc), loc.loc);
  const noteThere = () => readData().copypasta.items.some((i) => i.title === "ZqxUndoNote");
  check("copypasta create: note exists", noteThere());
  if (loc.token) check("copypasta create: undo removes it", (await undo(loc.token)) && !noteThere());

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  server.kill("SIGTERM");
  await sleep(200);
}


