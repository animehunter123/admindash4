
// admindash4 v0.0.38 — tree HEADER actions (Request 4), HTTP
// level. Proves:
//   1. The rename form for a BUILT-IN tree has NO delete button;
//      for a CLONED tree the same modal carries Delete (inside
//      the modal — never a trash icon in the navbar).
//   2. Cloning from the navbar (from=nav) redirects back to the
//      Referer page, deep-copies the nodes, and inherits the
//      source's visibility (Administrative clone stays
//      logged-in-only).
//   3. Deleting a cloned tree from the navbar answers an
//      HX-Redirect carrying an undo token; POSTing the undo
//      restores the tree whole. Built-in trees refuse deletion
//      and stay intact (with their nodes).
//   4. Renaming never moves data: node ids/counts are identical
//      before and after a rename.
//   5. My Bookmarks lists: clone the default list, rename the
//      clone, delete it (undoable), and the default list refuses
//      deletion. Renaming the DEFAULT list renames the header.
//
// Run: node frontend/tests/tree-headers.test.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-treehdr-"));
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
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
let cookie = "";
async function login() {
  const r = await fetch(BASE + "/login", { method: "POST", body: new URLSearchParams({ username: "admin", password: "admin", next: "/" }), redirect: "manual" });
  cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}
const H = (extra = {}) => ({ cookie, ...extra });
const post = (url, fields, extra = {}) => fetch(BASE + url, {
  method: "POST", redirect: "manual",
  headers: H({ "Content-Type": "application/x-www-form-urlencoded", ...extra }),
  body: new URLSearchParams(fields),
});
const nodeIds = (nodes) => (nodes ?? []).flatMap((n) => [n.id, ...nodeIds(n.children)]);

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + "/")).ok) break; } catch {} await sleep(200); }
  await login();

  // --- 1. Builtin rename form: no delete -----------------------
  let html = await (await fetch(BASE + "/admin/trees/bookmarks/rename?from=nav", { headers: H() })).text();
  check("builtin rename form: no delete button", !html.includes("/delete") && !html.includes("Delete tree"), "");
  check("builtin rename form: carries from=nav", html.includes('name="from" value="nav"'));
  check("builtin rename form: names the tree", html.includes("Rename the “Bookmarks” tree"));

  // --- 2. Clone Administrative from the navbar ------------------
  const bmBefore = nodeIds(readData().tree.nodes);
  const adminCount = nodeIds(readData().admin_tree.nodes).length;
  let r = await post("/admin/trees/admin/clone", { name: "Ops Clone", from: "nav" }, { Referer: `${BASE}/kanban` });
  check("clone admin (from=nav): 303 back to the Referer page", r.status === 303 && new URL(r.headers.get("location") ?? "", BASE).pathname === "/kanban",
    `${r.status} -> ${r.headers.get("location")}`);
  let d = readData();
  const clone = d.tree.trees.find((e) => e.name === "Ops Clone");
  check("clone registered", !!clone, JSON.stringify(d.tree.trees.map((e) => e.name)));
  check("clone deep-copied the admin nodes", !!clone && nodeIds(clone.nodes).length === adminCount,
    `clone=${clone ? nodeIds(clone.nodes).length : "-"} admin=${adminCount}`);
  check("clone node ids are FRESH (no shared ids)", !!clone && nodeIds(clone.nodes).every((id) => !nodeIds(readData().admin_tree.nodes).includes(id)));
  check("clone of Administrative stays logged-in-only", !!clone && clone.admin_only === true);
  check("clone did not touch Bookmarks", JSON.stringify(nodeIds(readData().tree.nodes)) === JSON.stringify(bmBefore));

  // --- 3. Clone rename form HAS delete; rename is data-safe -----
  html = await (await fetch(BASE + `/admin/trees/${clone.id}/rename?from=nav`, { headers: H() })).text();
  check("clone rename form: Delete button inside the modal", html.includes("Delete tree") && html.includes(`/admin/trees/${clone.id}/delete`), "");
  const cloneIdsBefore = nodeIds(readData().tree.trees.find((e) => e.id === clone.id).nodes);
  r = await post(`/admin/trees/${clone.id}/rename`, { name: "Ops Clone II", from: "nav" }, { Referer: `${BASE}/photos` });
  check("rename clone (from=nav): 303 back to Referer", r.status === 303 && new URL(r.headers.get("location") ?? "", BASE).pathname === "/photos");
  d = readData();
  const renamed = d.tree.trees.find((e) => e.id === clone.id);
  check("rename applied", renamed?.name === "Ops Clone II");
  check("rename moved NO data (same node ids)", JSON.stringify(nodeIds(renamed.nodes)) === JSON.stringify(cloneIdsBefore));

  // --- 4. Delete the clone from the navbar + undo ----------------
  r = await fetch(BASE + `/admin/trees/${clone.id}/delete?from=nav`, {
    method: "POST", headers: H({ Referer: `${BASE}/kanban` }), redirect: "manual",
  });
  const hx = r.headers.get("hx-redirect") ?? "";
  check("delete clone (from=nav): HX-Redirect back with undo token", hx.includes("/kanban") && hx.includes("undo="), hx);
  d = readData();
  check("clone gone after delete", !d.tree.trees.some((e) => e.id === clone.id));
  check("builtins intact after clone delete", d.tree.trees.some((e) => e.id === "bookmarks") && d.tree.trees.some((e) => e.id === "admin")
    && nodeIds(d.tree.nodes).length === bmBefore.length && nodeIds(d.admin_tree.nodes).length === adminCount);
  const token = new URLSearchParams(hx.split("?")[1] ?? "").get("undo");
  r = await fetch(BASE + `/api/undo/${token}`, { method: "POST" });
  check("undo tree delete: 200", r.status === 200, `got ${r.status}`);
  d = readData();
  const restored = d.tree.trees.find((e) => e.id === clone.id);
  check("undo restored the tree whole", !!restored && restored.name === "Ops Clone II" && nodeIds(restored.nodes).length === adminCount);

  // --- 5. Builtin delete refused ---------------------------------
  r = await post("/admin/trees/bookmarks/delete", {});
  const body = await r.text();
  check("builtin delete refused", r.status === 400 && body.includes("cannot be deleted"), `${r.status}`);
  check("builtin tree intact after refusal", nodeIds(readData().tree.nodes).length === bmBefore.length);

  // --- 6. My Bookmarks lists --------------------------------------
  // Seed a bookmark for admin first (via the real endpoint).
  r = await post("/bookmarks", { title: "List Test BM", url: "https://list.example" });
  check("bookmark create: 200", r.status === 200, `got ${r.status}`);
  r = await post("/bookmarks/lists/default/clone", { name: "Travel" }, { Referer: `${BASE}/` });
  check("clone default list: 303 back", r.status === 303, `got ${r.status}`);
  d = readData();
  const travel = (d.admin_bookmarks.lists ?? []).find((l) => l.name === "Travel" && l.username === "admin");
  check("list registered", !!travel, JSON.stringify(d.admin_bookmarks.lists));
  const listNodes = (dd, id) => (dd.admin_bookmarks.lists ?? []).find((l) => l.id === id)?.nodes ?? [];
  check("list clone copied the bookmarks", !!travel && listNodes(d, travel.id).some((n) => n.title === "List Test BM"));
  check("list clone kept the default list's own copy", listNodes(d, "default").some((n) => n.title === "List Test BM"));
  r = await post(`/bookmarks/lists/${travel.id}/rename`, { name: "Travel 2027" });
  check("rename list: 303 back", r.status === 303, `got ${r.status}`);
  check("list renamed", (readData().admin_bookmarks.lists ?? []).some((l) => l.id === travel.id && l.name === "Travel 2027"));
  r = await fetch(BASE + `/bookmarks/lists/${travel.id}/delete`, { method: "POST", headers: H({ Referer: `${BASE}/` }), redirect: "manual" });
  const bhx = r.headers.get("hx-redirect") ?? "";
  check("delete list: HX-Redirect with undo token", bhx.includes("undo="), bhx);
  d = readData();
  check("list + its bookmarks gone", !(d.admin_bookmarks.lists ?? []).some((l) => l.id === travel.id));
  check("default list bookmarks survive the clone's delete", listNodes(d, "default").some((n) => n.title === "List Test BM"));
  const btoken = new URLSearchParams(bhx.split("?")[1] ?? "").get("undo");
  r = await fetch(BASE + `/api/undo/${btoken}`, { method: "POST" });
  check("undo list delete: 200", r.status === 200, `got ${r.status}`);
  d = readData();
  check("undo restored list + bookmarks", (d.admin_bookmarks.lists ?? []).some((l) => l.id === travel.id)
    && listNodes(d, travel.id).some((n) => n.title === "List Test BM"));
  r = await post("/bookmarks/lists/default/delete", {});
  check("default list delete refused", r.status === 400, `got ${r.status}`);
  r = await post("/bookmarks/lists/default/rename", { name: "My Staples" });
  check("rename default list: 303 back", r.status === 303, `got ${r.status}`);
  html = await (await fetch(BASE + "/", { headers: H() })).text();
  check("home nav shows the renamed default list", html.includes("My Staples"));
} finally {
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "tree-headers: all passed" : `tree-headers: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


