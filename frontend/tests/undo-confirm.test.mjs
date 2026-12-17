
// admindash4 v0.0.37 — the undo toast's confirm step.
// v0.0.38 — the confirm is no longer optional: EVERY undo asks
// first (Figa's site-wide audit). Source + behaviour checks
// (the modal itself is EUConfirm, covered by the undo-sweep
// and browser suites):
//   1. app.ts: PendingUndo carries verb/confirm fields; the Undo
//      click ALWAYS asks EUConfirm first (defaultUndoConfirm
//      fills per-verb wording when the caller supplied none),
//      and cancelling leaves the toast in place.
//   2. undoOptsForAction maps "add" -> the + ADD confirm wording,
//      "drag" -> the DRAG confirm wording and "clone" -> the
//      clone wording; deletes (no action header) fall back to
//      the "Deleted" verb's restore wording.
//   3. The built bundle contains the confirm wording, and the
//      kanban bundle still routes deletes through Ad4Undo
//      (site-wide undo keeps working).
//   4. Server behaviour (real server): a plain DELETE still
//      answers a bare undo token with NO x-ad4-undo-action
//      header (the frontend then applies the delete wording),
//      while a node CREATE answers x-ad4-undo-action: add.
//
// Run: node frontend/tests/undo-confirm.test.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
}
const appTs = readFileSync(join(ROOT, "frontend/src/app.ts"), "utf-8");
const appJs = readFileSync(join(ROOT, "frontend/dist/app.js"), "utf-8");
const kanbanJs = readFileSync(join(ROOT, "frontend/dist/kanban.js"), "utf-8");

check("PendingUndo carries confirm fields", /interface PendingUndo \{[^}]*confirmMessage\?: string/.test(appTs));
// v0.0.44: the wording lives in i18n/catalog.json now (en values are
// the pinned text); app.ts references the keys.
const catalog = JSON.parse(readFileSync(join(ROOT, "i18n/catalog.json"), "utf-8"));
check("undoOptsForAction: add wording", catalog["ui.undo_add_msg"].en.includes("Are you sure you want to undo the + ADD operation?") && appTs.includes('t("ui.undo_add_msg"'));
check("undoOptsForAction: drag wording", catalog["ui.undo_drag_msg"].en.includes("Are you sure you want to undo the DRAG operation?") && appTs.includes('t("ui.undo_drag_msg"'));
check("defaultUndoConfirm exists (per-verb fallback wording)", appTs.includes("function defaultUndoConfirm(verb: string, label: string)"));
check("defaultUndoConfirm: delete wording restores", catalog["ui.undo_delete_msg"].en.includes("Are you sure you want to undo this delete? This will restore"));
check("undo click asks EUConfirm before fetching /api/undo", /const ask = window.EUConfirm;[\s\S]{0,700}\/api\/undo/.test(appTs));
check("undoOptsForAction: clone wording", catalog["ui.undo_clone_msg"].en.includes("Are you sure you want to undo this clone?") && appTs.includes('t("ui.undo_clone_msg"'));
check("built bundle carries the + ADD confirm", appJs.includes("undo the + ADD operation"));
check("built bundle carries the DRAG confirm", appJs.includes("undo the DRAG operation"));
check("kanban bundle still uses Ad4Undo.fromResponse", kanbanJs.includes("fromResponse"));

// --- live server: delete = instant (no action header) ---------
const DATA = mkdtempSync(join(tmpdir(), "ad4-undoconfirm-"));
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
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + "/")).ok) break; } catch {} await sleep(200); }
  const lr = await fetch(BASE + "/login", { method: "POST", body: new URLSearchParams({ username: "admin", password: "admin", next: "/" }), redirect: "manual" });
  const cookie = (lr.headers.get("set-cookie") ?? "").split(";")[0];
  // Create a node (action=add), then delete it (no action).
  let r = await fetch(BASE + "/admin/nodes", {
    method: "POST",
    headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ kind: "link", title: "UNDO-CONFIRM-NODE", url: "https://uc.example" }),
  });
  const newId = r.headers.get("x-eu-node-id");
  check("create: action header is add", r.headers.get("x-ad4-undo-action") === "add");
  check("create: node id header present", !!newId);
  r = await fetch(BASE + `/admin/nodes/${newId}/delete`, { method: "POST", headers: { cookie } });
  check("delete: undo token present", !!r.headers.get("x-ad4-undo-token"));
  check("delete: NO action header (frontend applies the delete-verb confirm)", r.headers.get("x-ad4-undo-action") === null);
} finally {
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "undo-confirm: all passed" : `undo-confirm: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


