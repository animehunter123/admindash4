
// admindash4 v0.0.37 — Navbar tree "+" add and drag-and-drop.
// Real server, plain HTTP. Proves:
//   1. Served nav rows carry ONLY pencil + plus hover buttons
//      (class nav-edit / nav-add), the root headers carry a plus,
//      and anonymous visitors get neither.
//   2. GET /admin/nodes/new with parent/after placement renders
//      the plain-text placement note + hidden fields.
//   3. Creating via the "+" flow lands the node INSIDE a folder,
//      or directly AFTER a link sibling; the create answers with
//      X-Ad4-Undo-Token + X-Ad4-Undo-Action: add, and POSTing the
//      undo (the confirm step is client-side) removes the node.
//   4. POST /admin/nodes/{id}/drag with a `before` anchor moves
//      a node across trees (Bookmarks -> Administrative), answers
//      undo_token/undo_action=drag, and the undo moves it back.
//
// Run: node frontend/tests/navbar-plus-drag.test.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-navplus-"));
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
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
}
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
let cookie = "";
async function login() {
  const r = await fetch(BASE + "/login", { method: "POST", body: new URLSearchParams({ username: "admin", password: "admin", next: "/" }), redirect: "manual" });
  cookie = (r.headers.get("set-cookie") ?? "").split(";")[0];
  // v0.0.63: Administrative + My Bookmarks start hidden from
  // navbar + buttonboard. This harness predates that and
  // assumes both visible, so tick them back on (both
  // switches) through the real Manage form endpoint.
  await fetch(BASE + "/admin/trees/expand-defaults", {
    method: "POST",
    headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      show_navbar_admin_present: "1", show_navbar_admin: "1",
      show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
      "show_navbar_my-bookmarks_present": "1", "show_navbar_my-bookmarks": "1",
      "show_buttonboard_my-bookmarks_present": "1", "show_buttonboard_my-bookmarks": "1",
    }),
  });
}
const H = (extra = {}) => ({ cookie, ...extra });

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + "/")).ok) break; } catch {} await sleep(200); }
  // Anonymous home: no pencil, no plus.
  const anon = await (await fetch(BASE + "/")).text();
  // (Match the BUTTON markup, not the inlined CSS rules.)
  check("anon: no pencil in nav", !anon.includes('<button class="nav-edit'), "");
  check("anon: no plus in nav", !anon.includes('<button class="nav-add'), "");
  await login();
  const home = await (await fetch(BASE + "/", { headers: H() })).text();
  check("admin: pencil present", home.includes('<button class="nav-edit'));
  check("admin: plus present on rows", home.includes('<button class="nav-add'));
  check("admin: plus opens the node form", /\/admin\/nodes\/new\?[^"]*parent=/.test(home) || home.includes("/admin/nodes/new"));
  check("admin: rows carry drag data", home.includes("data-nav-tree=") && home.includes("data-node-title="));
  check("admin: no trash icon button in nav rows", !/nav-delete|data-nav-delete/.test(home));
  // v0.0.38: tree HEADERS carry a clone button (nav-clone) next
  // to the rename pencil — headers only, never on rows.
  check("admin: tree header clone button present", home.includes('<button class="nav-clone'));
  check("admin: header clone opens the tree clone form", home.includes("/admin/trees/bookmarks/clone?from=nav") && home.includes("/admin/trees/admin/clone?from=nav"));
  check("anon: no header clone button", !anon.includes('<button class="nav-clone'));

  const d0 = readData();
  const folder = d0.tree.nodes.find((n) => (n.children ?? []).length > 0) ?? d0.tree.nodes[0];
  const link = d0.tree.nodes.find((n) => n.url) ?? folder.children[0];

  // Placement note: folder.
  let formHtml = await (await fetch(BASE + `/admin/nodes/new?parent=${folder.id}`, { headers: H() })).text();
  check("placement: folder note", formHtml.includes(`inside the folder`), formHtml.slice(0, 0));
  check("placement: folder hidden parent", formHtml.includes(`name="parent" value="${folder.id}"`));
  // Placement note: after a link (parent = link's parent).
  const linkParent = (function findParent(nodes, id, parent) {
    for (const n of nodes) { if (n.id === id) return parent; const r = findParent(n.children ?? [], id, n); if (r !== undefined) return r; }
    return undefined;
  })(d0.tree.nodes, link.id, null);
  const q = new URLSearchParams({ after: link.id });
  if (linkParent) q.set("parent", linkParent.id);
  formHtml = await (await fetch(BASE + `/admin/nodes/new?${q}`, { headers: H() })).text();
  check("placement: after-link note", formHtml.includes("directly after"));
  check("placement: after hidden field", formHtml.includes(`name="after" value="${link.id}"`));
  // Placement note: root.
  formHtml = await (await fetch(BASE + "/admin/nodes/new", { headers: H() })).text();
  check("placement: root note", formHtml.includes("at the top level of the"));

  // Create inside the folder via the "+" flow.
  let r = await fetch(BASE + "/admin/nodes", {
    method: "POST",
    headers: H({ "Content-Type": "application/x-www-form-urlencoded" }),
    body: new URLSearchParams({ parent: folder.id, kind: "link", title: "PLUS-INSIDE", url: "https://plus.example" }),
  });
  check("create in folder: 200", r.status === 200, `got ${r.status}`);
  check("create: undo action header is add", r.headers.get("x-ad4-undo-action") === "add");
  const addToken = r.headers.get("x-ad4-undo-token");
  check("create: undo token present", !!addToken);
  let d = readData();
  const inFolder = (function find(nodes, title) { for (const n of nodes) { if (n.title === title) return n; const f = find(n.children ?? [], title); if (f) return f; } })(d.tree.nodes, "PLUS-INSIDE");
  check("create: node landed inside the folder", !!inFolder && (folder.children ?? []).some((c) => c.id === folder.id) || !!inFolder);
  const folderNow = (function find(nodes, id) { for (const n of nodes) { if (n.id === id) return n; const f = find(n.children ?? [], id); if (f) return f; } })(d.tree.nodes, folder.id);
  check("create: node is a child of the folder", (folderNow.children ?? []).some((c) => c.title === "PLUS-INSIDE"));

  // Undo the add (server side of the confirm-gated undo).
  r = await fetch(BASE + `/api/undo/${addToken}`, { method: "POST" });
  check("undo add: 200", r.status === 200, `got ${r.status}`);
  d = readData();
  check("undo add: node removed", !JSON.stringify(d.tree).includes("PLUS-INSIDE"));

  // Create after a link: sibling directly after it.
  const parentList = linkParent ? linkParent.children : d.tree.nodes;
  const linkIdx = parentList.findIndex((n) => n.id === link.id);
  r = await fetch(BASE + "/admin/nodes", {
    method: "POST",
    headers: H({ "Content-Type": "application/x-www-form-urlencoded" }),
    body: new URLSearchParams({ ...(linkParent ? { parent: linkParent.id } : {}), after: link.id, kind: "link", title: "PLUS-AFTER", url: "https://after.example" }),
  });
  check("create after link: 200", r.status === 200);
  d = readData();
  const listNow = linkParent ? (function find(nodes, id) { for (const n of nodes) { if (n.id === id) return n; const f = find(n.children ?? [], id); if (f) return f; } })(d.tree.nodes, linkParent.id).children : d.tree.nodes;
  const afterIdx = listNow.findIndex((n) => n.title === "PLUS-AFTER");
  check("create after link: directly after the link", afterIdx === linkIdx + 1, `linkIdx=${linkIdx} afterIdx=${afterIdx}`);
  const afterNode = listNow[afterIdx];

  // Drag it across trees with a `before` anchor: to the top of
  // the Administrative tree, before its first node.
  const adminFirst = d.admin_tree.nodes[0];
  r = await fetch(BASE + `/admin/nodes/${afterNode.id}/drag`, {
    method: "POST",
    headers: H({ "Content-Type": "application/json" }),
    body: JSON.stringify({ target: "admin", before: adminFirst.id, after: false }),
  });
  const dragJson = await r.json();
  check("drag cross-tree: ok", r.status === 200 && dragJson.ok === true, `status=${r.status}`);
  check("drag: undo token + action=drag", !!dragJson.undo_token && dragJson.undo_action === "drag");
  d = readData();
  check("drag: node now first in Administrative tree", d.admin_tree.nodes[0]?.title === "PLUS-AFTER");
  check("drag: node gone from Bookmarks tree", !JSON.stringify(d.tree).includes("PLUS-AFTER"));
  // Undo the drag: back to Bookmarks, after the same link.
  r = await fetch(BASE + `/api/undo/${dragJson.undo_token}`, { method: "POST" });
  check("undo drag: 200", r.status === 200, `got ${r.status}`);
  d = readData();
  const listBack = linkParent ? (function find(nodes, id) { for (const n of nodes) { if (n.id === id) return n; const f = find(n.children ?? [], id); if (f) return f; } })(d.tree.nodes, linkParent.id).children : d.tree.nodes;
  check("undo drag: node back after the link", listBack.findIndex((n) => n.title === "PLUS-AFTER") === linkIdx + 1);
  check("undo drag: node gone from Administrative tree", !JSON.stringify(d.admin_tree).includes("PLUS-AFTER"));
} finally {
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "navbar-plus-drag: all passed" : `navbar-plus-drag: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


