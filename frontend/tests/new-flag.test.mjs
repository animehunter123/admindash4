

// admindash4 v0.0.27 §10 "New!" flag browser checks — real Chromium via Puppeteer.
// 1. Tick "Mark as new!" (72h) in the Edit Item UI -> the tiny "new"
//    badge shows on the item in the topnav (Bookmarks dropdown) and in
//    the Manage tree list, and the Edit UI shows "New until <date>".
// 2. Editing/saving the SAME item again WITHOUT ticking the box does not
//    re-flag it (the flag is manual-only, never a side effect of saving).
// 3. Simulate expiry: restart the server with new_set_at 4 days in the
//    past (72h duration) -> the badge is gone from the nav, the Edit UI
//    checkbox comes back unticked, and the stored flag is cleared on load.
// NOTE (pages.rs follow-up, not this harness's failure): the ButtonBoard
// "new" indicator needs backend/src/pages.rs changes (node_btn + the
// folder-modal rows) that are outside the trees worker's files, so the
// board check below is a soft PENDING log, not a failing assertion.
// Usage: node frontend/tests/new-flag.test.mjs  (from the project root)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT = 9998;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-new-flag-"));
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
function pending(name, extra = "") {
  console.log(`PENDING  ${name}${extra ? " — " + extra : ""}`);
}

function startServer() {
  return spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
    stdio: "ignore",
  });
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


function findFirstUrlNode(nodes) {
  for (const n of nodes) {
    if (n.url) return n;
    const child = findFirstUrlNode(n.children ?? []);
    if (child) return child;
  }
  return null;
}
function findNodeById(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    const child = findNodeById(n.children ?? [], id);
    if (child) return child;
  }
  return null;
}

const seed = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
const target = findFirstUrlNode(seed.tree.nodes);
if (!target) throw new Error("seed has no URL node to flag");

let server = startServer();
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

  async function login() {
    // localStorage needs a real origin first (about:blank denies it).
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
    // A server restart does not always drop the session (the cookie
    // can still be valid) — /login then redirects home and there is
    // no login form to fill.
    const hasForm = await page.evaluate(() => !!document.querySelector('input[name="username"]'));
    if (!hasForm) return;
    await page.type('input[name="username"]', "admin");
    await page.type('input[name="password"]', "admin");
    // JS click: the real button is occasionally "not clickable" to
    // Puppeteer right after typing (focus/animation) — the form
    // submit itself is not under test here.
    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle0" }),
      page.evaluate(() => document.querySelector('button[type="submit"]').click()),
    ]);
  }
  // Open the Edit Item modal for the target node (the pencil is
  // display:none until row hover, so click it from the page — the
  // htmx request it fires is the same one a real hover+click fires).
  async function openEditModal() {
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
    await page.evaluate((id) => {
      const btn = document.querySelector(`button[hx-get^="/admin/nodes/${id}/edit"]`);
      if (!btn) throw new Error(`no edit pencil for node ${id}`);
      btn.click();
    }, target.id);
    await page.waitForFunction(() => {
      const dlg = document.querySelector("#modal");
      return dlg?.open && !!document.querySelector('#modal-body input[name="is_new"]');
    });
  }
  async function navBadge() {
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    await new Promise((r) => setTimeout(r, 400));
    return await page.evaluate((title) => {
      const badges = [...document.querySelectorAll("nav.topnav .new-badge")];
      const mine = badges.filter((b) => b.closest(".tree-row")?.textContent?.includes(title));
      return { count: badges.length, mine: mine.length, text: mine[0]?.textContent ?? null, titleAttr: mine[0]?.getAttribute("title") ?? null };
    }, target.title);
  }

  await login();

  // --- 1. Flag it for 72h via the Edit Item UI.
  await openEditModal();
  const initiallyChecked = await page.evaluate(() => document.querySelector('#modal-body input[name="is_new"]').checked);
  check("edit UI: 'Mark as new!' starts unticked", initiallyChecked === false, `checked=${initiallyChecked}`);
  await page.evaluate(() => {
    document.querySelector('#modal-body input[name="is_new"]').click();
  });
  await page.select('#modal-body select[name="new_duration_hours"]', "72");
  await page.click('#modal-body button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector("#modal")?.open);
  await new Promise((r) => setTimeout(r, 600)); // refreshTopNav lands
  const afterFlag = await navBadge();
  check("nav: 'new' badge on the flagged item after save", afterFlag.mine === 1, JSON.stringify(afterFlag));
  check("nav: badge title shows the expiry", (afterFlag.titleAttr ?? "").startsWith("New until "), `title=${afterFlag.titleAttr}`);
  const manageBadge = await page.evaluate((title) => {
    // Manage rows are plain <li> (no .tree-node class — that is the
    // nav's row), so match the badge via its enclosing <li>.
    return [...document.querySelectorAll("#tree .new-badge")].some((b) => b.closest("li")?.textContent?.includes(title));
  }, target.title);
  // (still on /admin/tree from the modal save? reload to be sure)
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const manageBadge2 = await page.evaluate((title) => {
    return [...document.querySelectorAll("#tree .new-badge")].some((b) => b.closest("li")?.textContent?.includes(title));
  }, target.title);
  check("manage: 'new' badge on the flagged item in the tree list", manageBadge || manageBadge2, `before-reload=${manageBadge} after=${manageBadge2}`);
  await openEditModal();
  const untilText = await page.evaluate(() => document.querySelector("#modal-body .new-flag")?.textContent ?? "");
  check("edit UI: shows 'New until <date>' while live", untilText.includes("New until "), untilText.trim());
  const checkedLive = await page.evaluate(() => document.querySelector('#modal-body input[name="is_new"]').checked);
  check("edit UI: checkbox ticked while flag is live", checkedLive === true);
  // Close the modal without saving (Cancel) — the flag must survive.
  await page.evaluate(() => document.querySelector("#modal").close());

  // --- 2. Save the same item WITHOUT ticking the box: the flag must
  // NOT be re-set as a side effect — it stays live (untouched), and
  // un-ticking it explicitly clears it.
  await openEditModal();
  await page.evaluate(() => {
    const cb = document.querySelector('#modal-body input[name="is_new"]');
    if (cb.checked) cb.click(); // untick: explicit clear
  });
  await page.click('#modal-body button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector("#modal")?.open);
  await new Promise((r) => setTimeout(r, 600));
  const afterClear = await navBadge();
  check("nav: badge gone after explicitly unticking + saving", afterClear.mine === 0, JSON.stringify(afterClear));

  // Re-flag, then save again WITHOUT touching the box: the live flag
  // must survive the save (the handler keeps new_set_at when live).
  await openEditModal();
  await page.evaluate(() => document.querySelector('#modal-body input[name="is_new"]').click());
  await page.click('#modal-body button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector("#modal")?.open);
  await new Promise((r) => setTimeout(r, 600));
  await openEditModal();
  await page.evaluate(() => {
    // Change only the title: a plain edit must not touch the flag.
    const t = document.querySelector('#modal-body input[name="title"]');
    t.value = t.value + " ";
  });
  await page.click('#modal-body button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector("#modal")?.open);
  await new Promise((r) => setTimeout(r, 600));
  const afterPlainSave = await navBadge();
  check("nav: badge survives a plain edit+save (no side-effect set/clear)", afterPlainSave.mine === 1, JSON.stringify(afterPlainSave));

  // --- Board (soft check — needs the pages.rs follow-up).
  const boardBadge = await page.evaluate(() => !!document.querySelector("main .new-badge"));
  if (boardBadge) {
    check("board: 'new' badge on the flagged item (ButtonBoard)", true);
  } else {
    pending("board: 'new' badge on the flagged item (ButtonBoard)", "needs the pages.rs follow-up (node_btn + folder-modal rows) — not asserted here");
  }

  // --- 3. Simulate expiry: stop the server, backdate new_set_at 4
  // days (past the 72h duration), restart on the same DATA dir.
  server.kill();
  await new Promise((r) => setTimeout(r, 800));
  {
    const d = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
    const node = findNodeById(d.tree.nodes, target.id);
    node.is_new = true;
    node.new_duration_hours = 72;
    node.new_set_at = new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString();
    fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d));
  }
  server = startServer();
  await waitForServer();
  await login();
  const afterExpiry = await navBadge();
  check("nav: badge gone after expiry (backdated 4d, 72h flag)", afterExpiry.mine === 0, JSON.stringify(afterExpiry));
  await openEditModal();
  const checkedExpired = await page.evaluate(() => document.querySelector('#modal-body input[name="is_new"]').checked);
  check("edit UI: checkbox unticked after expiry", checkedExpired === false, `checked=${checkedExpired}`);
  const expiredText = await page.evaluate(() => document.querySelector("#modal-body .new-flag")?.textContent ?? "");
  check("edit UI: expired flag explains itself ('has expired')", expiredText.includes("has expired"), expiredText.trim());
  await page.evaluate(() => document.querySelector("#modal").close());
  // The edit-form load clears the stored flag (read-time tidy-up):
  // the file on disk must no longer carry a live flag for the node.
  {
    const d = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
    const node = findNodeById(d.tree.nodes, target.id);
    check("store: expired flag cleared from the file after edit-UI load", node.is_new !== true, `is_new=${node.is_new} (absent = skipped when false)`);
  }
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
}

if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nnew-flag: all passed");




