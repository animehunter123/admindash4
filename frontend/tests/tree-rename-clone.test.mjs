

// admindash4 v0.0.27 §11 tree rename + clone browser checks — real Chromium via Puppeteer.
// 1. Clone Bookmarks (Manage > Trees > Clone tree button -> modal,
//    suggested name) -> "Bookmarks2" appears as a tab in
//    Manage Trees and as a dropdown in the nav.
// 2. Rename Bookmarks -> "Links" via the pencil next to the tree name in
//    the sidebar -> the nav (top + left) shows "Links"; the clone keeps
//    its own name ("Bookmarks2").
// 3. Delete the clone (Manage, Delete tree + confirm modal) -> gone from
//    Manage tabs and from the nav. Built-in trees have no Delete button.
// Usage: node frontend/tests/tree-rename-clone.test.mjs  (from the project root)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT = 9999;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-tree-rename-clone-"));
fs.copyFileSync(path.join(ROOT, "backend/seed/admindash4.json"), path.join(DATA, "admindash4.json"));
{
  const d0 = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
  d0.site.navbar_position = "top";
  fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d0));
}

let failures = [];
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures.push(name);
}

function startServer() {
  const p = spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
    stdio: "ignore",
  });
  currentServer = p;
  return p;
}
// The debug binary is slow to listen on this VM: poll until the
// port answers instead of trusting a fixed sleep.
async function waitForServer() {
  const deadline = Date.now() + 30000;
  for (;;) {
    try {
      const res = await fetch(`${BASE}/`, { redirect: "manual" });
      if (res.status) return;
    } catch {}
    if (Date.now() > deadline) throw new Error("server did not start in 30s");
    await new Promise((r) => setTimeout(r, 300));
  }
}


// v0.0.27 — stale-server guard. A harness killed mid-run (timeout,
// crash, pkill) orphans its server on this fixed port, and the next
// run would silently test THAT server's data — its sessions, its
// clones — instead of its own fresh DATA dir. (browser-v006 was
// bitten exactly this way: a stale server kept the first login's
// session across the "restart", so the second login found Log-out
// buttons instead of a form.) Refuse to start if the port already
// answers: kill the stale server first (ss -ltnp | grep <port>,
// then kill <pid>), then re-run. The process "exit" handler below
// is the other half: a node killed by timeout/pkill never runs its
// finally blocks, so the child is SIGKILLed synchronously on exit.
let currentServer = null;
process.on("exit", () => { try { currentServer?.kill("SIGKILL"); } catch {} });
async function assertPortFree() {
  try {
    const r = await fetch(`${BASE}/healthz`);
    if (r.ok) { console.error(`FAIL  stale server already listening on ${PORT} — kill it first, then re-run`); process.exit(1); }
  } catch { /* free */ }
}
await assertPortFree();
const server = startServer();
await waitForServer();
const browser = await puppeteer.launch({
  headless: true,
  pipe: true, // this sandbox's Chromium wrapper has no network for --remote-debugging-port
  // Default executablePath is the hatch-chromium-sandbox wrapper, whose
  // headless-shell build cannot reach the local server at all
  // (ERR_CONNECTION_REFUSED on 127.0.0.1). The full Chrome build from
  // the puppeteer cache can — resolve it dynamically so a Chrome
  // version bump does not break the harness.
  executablePath: fs.globSync(path.join(os.homedir(), ".cache/puppeteer/chrome/*/chrome-linux64/chrome"))[0],
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // localStorage needs a real origin first (about:blank denies it).
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  // JS click: the real button is occasionally "not clickable" to
  // Puppeteer right after typing — the form submit is not under test.
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.evaluate(() => document.querySelector('button[type="submit"]').click())]);

  async function navTreeNames() {
    return await page.evaluate(() => {
      const top = [...document.querySelectorAll("nav.topnav .topnav-root .tree-label")].map((e) => e.textContent.trim());
      const side = [...document.querySelectorAll("#sidebar .side-bookmarks-head .side-label")].map((e) => e.textContent.trim());
      const tabs = [...document.querySelectorAll(".tree-switch-tab")].map((e) => e.textContent.trim());
      return { top, side, tabs };
    });
  }

  // --- 1. Clone Bookmarks (modal, suggested name "Bookmarks2").
  // v0.0.57 (item 3): the inline clone form is gone — the Clone
  // tree button in the .tree-admin group opens the same modal the
  // navbar header uses, prefilled with the suggested name.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const cloneTabBefore = await page.evaluate(() => [...document.querySelectorAll(".tree-switch-tab")].map((e) => e.textContent.trim()));
  check("manage: starts with Bookmarks + Administrative + My Bookmarks tabs", cloneTabBefore.includes("Bookmarks tree") && cloneTabBefore.includes("Administrative tree") && cloneTabBefore.includes("My Bookmarks tree"), JSON.stringify(cloneTabBefore));
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".tree-admin button")].find((b) => b.textContent.trim() === "Clone tree");
    if (!btn) throw new Error("no Clone tree button in .tree-admin");
    btn.click();
  });
  await page.waitForFunction(() => {
    const dlg = document.querySelector("#modal");
    return dlg?.open && !!document.querySelector('#modal-body input[name="name"]');
  });
  const cloneSuggested = await page.evaluate(() => document.querySelector('#modal-body input[name="name"]').value);
  check("clone modal: opens pre-filled with the suggested name", cloneSuggested === "Bookmarks2", `value=${cloneSuggested}`);
  await Promise.all([
    page.waitForFunction(() => location.search.includes("tree=clone:")),
    page.evaluate(() => { document.querySelector('#modal-body button[type="submit"]').click(); }),
  ]);
  const cloneUrl = await page.evaluate(() => location.href);
  const cloneId = new URL(cloneUrl).searchParams.get("tree").replace("clone:", "");
  check("clone: redirect lands on the new tree's tab", cloneId.length > 0, cloneUrl);
  const afterClone = await navTreeNames();
  check("manage: 'Bookmarks2' tab appears after clone", afterClone.tabs.includes("Bookmarks2 tree"), JSON.stringify(afterClone.tabs));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const afterCloneNav = await navTreeNames();
  check("nav (top): 'Bookmarks2' dropdown appears after clone", afterCloneNav.top.includes("Bookmarks2"), JSON.stringify(afterCloneNav.top));
  // The clone deep-copied the nodes: its dropdown has the same items.
  const cloneItems = await page.evaluate(() => {
    const root = [...document.querySelectorAll("nav.topnav .topnav-root")].find((r) => r.querySelector(".tree-label")?.textContent.trim() === "Bookmarks2");
    return root ? [...root.querySelectorAll(".tree-flyout-list .tree-label")].map((e) => e.textContent.trim()) : [];
  });
  const bookmarksItems = await page.evaluate(() => {
    const root = [...document.querySelectorAll("nav.topnav .topnav-root")].find((r) => r.querySelector(".tree-label")?.textContent.trim() === "Bookmarks");
    return root ? [...root.querySelectorAll(".tree-flyout-list .tree-label")].map((e) => e.textContent.trim()) : [];
  });
  check("clone: dropdown items match the source tree", cloneItems.length > 0 && JSON.stringify(cloneItems) === JSON.stringify(bookmarksItems), `clone=${JSON.stringify(cloneItems)} source=${JSON.stringify(bookmarksItems)}`);

  // --- 2. Rename Bookmarks -> "Links" via the sidebar pencil.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const head = [...document.querySelectorAll("#sidebar .side-bookmarks-head")].find((h) => h.textContent.includes("Bookmarks") && !h.textContent.includes("My Bookmarks"));
    const pencil = head?.querySelector(".tree-name-edit");
    if (!pencil) throw new Error("no tree-rename pencil in the sidebar Bookmarks header");
    pencil.click();
  });
  await page.waitForFunction(() => {
    const dlg = document.querySelector("#modal");
    return dlg?.open && !!document.querySelector('#modal-body input[name="name"]');
  });
  const renameValue = await page.evaluate(() => document.querySelector('#modal-body input[name="name"]').value);
  check("rename modal: opens pre-filled with the current name", renameValue === "Bookmarks", `value=${renameValue}`);
  await page.evaluate(() => {
    const input = document.querySelector('#modal-body input[name="name"]');
    input.value = "Links";
  });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.click('#modal-body button[type="submit"]'),
  ]);
  const afterRenameLeft = await navTreeNames();
  check("nav (left): sidebar header now says 'Links'", afterRenameLeft.side.includes("Links") && !afterRenameLeft.side.includes("Bookmarks"), JSON.stringify(afterRenameLeft.side));
  check("rename: clone keeps its own name ('Bookmarks2')", afterRenameLeft.side.includes("Bookmarks2"), JSON.stringify(afterRenameLeft.side));
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const afterRenameTop = await navTreeNames();
  check("nav (top): trigger now says 'Links'", afterRenameTop.top.includes("Links") && !afterRenameTop.top.includes("Bookmarks"), JSON.stringify(afterRenameTop.top));

  // --- 2b. Built-in trees have no Delete button.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  // (scoped to .tree-admin: the per-ITEM delete buttons in #tree also
  // end in /delete — only a tree-level button counts here.)
  const noDeleteOnBuiltin = await page.evaluate(() => !document.querySelector(".tree-admin button[hx-post$='/delete']"));
  check("manage: no Delete tree button on a built-in tree", noDeleteOnBuiltin);

  // --- 3. Delete the clone (confirm modal -> HX-Redirect).
  await page.goto(`${BASE}/admin/tree?tree=clone:${cloneId}#manage-tree`, { waitUntil: "networkidle0" });
  const deleteBtn = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Delete tree");
    return !!btn;
  });
  check("manage: Delete tree button present on the clone tab", deleteBtn === true);
  // v0.0.57 (item 3): "Delete tree" is a plain button in the
  // .tree-admin group now — the mouseover flyout is gone. The
  // button itself asks the confirm modal.
  await page.evaluate(() => { document.querySelector(".tree-admin button[hx-post$='/delete']")?.click(); });
  await page.waitForFunction(() => document.querySelector("#confirm-modal")?.open);
  const confirmText = await page.evaluate(() => document.querySelector("#confirm-message")?.textContent ?? "");
  // v0.0.38: the old wording claimed "cannot be undone" — false
  // since tree delete stashes an undo snapshot. The confirm now
  // names the tree and says the Undo toast can bring it back;
  // assert THAT (the modal asking first is what matters).
  check("delete: confirm modal asks first (names tree + Undo recovery)", /Delete the .+ tree and all of its items\?/.test(confirmText) && /Undo toast/i.test(confirmText), confirmText);
  await page.click("#confirm-ok");
  await page.waitForFunction(() => !location.search.includes("tree=clone:"));
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const afterDelete = await navTreeNames();
  check("manage: 'Bookmarks2' tab gone after delete", !afterDelete.tabs.includes("Bookmarks2 tree"), JSON.stringify(afterDelete.tabs));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const afterDeleteNav = await navTreeNames();
  check("nav (top): 'Bookmarks2' dropdown gone after delete", !afterDeleteNav.top.includes("Bookmarks2"), JSON.stringify(afterDeleteNav.top));
  check("nav: 'Links' (renamed built-in) survives the clone delete", afterDeleteNav.top.includes("Links"), JSON.stringify(afterDeleteNav.top));
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
}

if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\ntree-rename-clone: all passed");




