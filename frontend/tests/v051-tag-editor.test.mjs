
// admindash4 v0.0.51 (item 5) — the shared, scoped Tag
// Editor, through the real UI.
//
// One editor, four doors: the tree pencil modals (scoped to
// that tree), the My Bookmarks list pencil, Manage > Tags
// (per-tree + all-trees), and the Button Board page
// (all-trees head button + per-section editors). Proves:
//   1. Tree-pencil rename touches ONLY that tree (the same
//      tag in Administrative is untouched), shows an Undo
//      toast whose confirm modal undoes it, and History
//      describes it ("Renamed the tag #rust to #rustlang in
//      “Bookmarks” (N item(s))").
//   2. Manage all-trees rename reaches every tree incl. a
//      clone (the v0.0.23 editor never saw clones).
//   3. Button Board per-section rename is scoped to that
//      section's tree.
//   4. Merge: renaming onto an existing tag leaves it once
//      per item.
//   5. The modal list scrolls inside its bounded area with
//      100+ tags at a small viewport height (scrollTop
//      moves, last tag reachable) — the old editor scrolled
//      the whole dialog.
//
// v0.0.52 (item 2): the commit model changed from per-row
// Rename buttons to Save/Cancel staging (see
// v052-tag-editor-save.test.mjs for the model itself). The
// mechanics below now type + Save; every assertion's intent
// (scoping, merge, undo, History, scrolling) is unchanged.
//
// Run: node frontend/tests/v051-tag-editor.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v051tags-"));
const PORT = 12000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Pre-seed: tagged nodes in both built-in trees.
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  seed.tree.nodes = [
    { id: "tn1", kind: "link", title: "Rust Book", url: "https://doc.rust-lang.org/book/", tags: ["rust", "docs"], children: [] },
    { id: "tn2", kind: "link", title: "Rustlings", url: "https://github.com/rust-lang/rustlings", tags: ["rust"], children: [] },
  ];
  seed.admin_tree.nodes = [
    { id: "ta1", kind: "link", title: "Admin Rust", url: "https://example.com/admin-rust", tags: ["rust"], children: [] },
  ];
  seed.tags = ["#rust", "#docs"];
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed));
  writeFileSync(join(DATA, "usage-video.mp4"), "");
}
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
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
const dataFile = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
const tagsOf = (nodes, id) => {
  let found = null;
  const walk = (ns) => { for (const n of ns ?? []) { if (n.id === id) found = n.tags ?? []; walk(n.children); } };
  walk(nodes);
  return found;
};

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  // v0.0.63: Administrative + My Bookmarks start hidden from
  // navbar + buttonboard. This harness predates that and
  // assumes both visible, so tick them back on (both
  // switches) through the real Manage form endpoint.
  await page.evaluate(async () => {
    const body = new URLSearchParams({
      show_navbar_admin_present: "1", show_navbar_admin: "1",
      show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
      "show_navbar_my-bookmarks_present": "1", "show_navbar_my-bookmarks": "1",
      "show_buttonboard_my-bookmarks_present": "1", "show_buttonboard_my-bookmarks": "1",
    });
    await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  });

  // Clone Bookmarks so the all-trees scope has a clone to reach.
  await page.evaluate(async () => {
    await fetch("/admin/trees/bookmarks/clone", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ name: "Zqx Clone" }).toString(),
    });
  });
  await sleep(400);

  // --- 1. Tree pencil modal: scoped rename + undo + History --
  // The pencil is a hover icon (zero-size until its tree
  // head is hovered): hover the head with the real mouse,
  // then click the revealed pencil for real.
  async function openBookmarksTagEditor() {
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    await page.waitForSelector('button.tree-name-edit[hx-get="/admin/trees/bookmarks/rename?from=nav"]');
    const headBox = await page.evaluate(() => {
      const el = document.querySelector('button.tree-name-edit[hx-get="/admin/trees/bookmarks/rename?from=nav"]');
      const head = el.closest(".side-bookmarks-head") ?? el.parentElement;
      head.scrollIntoView({ block: "center" });
      const r = head.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.move(headBox.x, headBox.y);
    await sleep(400);
    const pencilBox = await page.evaluate(() => {
      const el = document.querySelector('button.tree-name-edit[hx-get="/admin/trees/bookmarks/rename?from=nav"]');
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
    });
    check("tree pencil reveals on head hover", pencilBox.w > 0, JSON.stringify(pencilBox));
    await page.mouse.move(pencilBox.x, pencilBox.y);
    await sleep(200);
    await page.mouse.click(pencilBox.x, pencilBox.y);
    await page.waitForSelector('#modal-body [data-tag-editor][data-tag-scope="tree:bookmarks"]');
    await page.click('#modal-body [data-tag-editor][data-tag-scope="tree:bookmarks"]');
    await page.waitForSelector('#tag-editor[open] .tag-editor-row[data-tag="rust"]');
  }
  // v0.0.52: stage a rename in the field, then Save (the
  // per-row Rename button is gone; Save closes the modal).
  async function stageRenameAndSave(tag, to) {
    await page.evaluate(([t, v]) => {
      const row = document.querySelector(`.tag-editor-row[data-tag="${t}"]`);
      const input = row.querySelector("input");
      input.value = v;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, [tag, to]);
    await page.waitForFunction(() => !document.querySelector("#tag-editor-save")?.disabled, { timeout: 5000 });
    await page.click("#tag-editor-save");
    // v0.0.53 (item 4): Save opens the review-confirm
    // modal first; confirming applies (the review's own
    // contract is covered by v053-tag-review-confirm).
    await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
    await page.click("#confirm-ok");
    await page.waitForFunction(() => !document.querySelector("#tag-editor[open]"), { timeout: 6000 }).catch(() => {});
    await sleep(400);
  }
  await openBookmarksTagEditor();
  const scopedTitle = await page.$eval("#tag-editor-title", (el) => el.textContent);
  check("tree pencil editor is scoped + labelled", scopedTitle.includes("Bookmarks"), scopedTitle);
  await stageRenameAndSave("rust", "rustlang");
  await sleep(500);
  let d = dataFile();
  check("scoped rename: Bookmarks nodes renamed", JSON.stringify(tagsOf(d.tree.nodes, "tn1")).includes("rustlang") && JSON.stringify(tagsOf(d.tree.nodes, "tn2")).includes("rustlang"), JSON.stringify(tagsOf(d.tree.nodes, "tn1")));
  check("scoped rename: Administrative untouched", JSON.stringify(tagsOf(d.admin_tree.nodes, "ta1")) === '["rust"]', JSON.stringify(tagsOf(d.admin_tree.nodes, "ta1")));
  check("scoped rename: site list gained #rustlang, kept #rust (still in use)", d.tags.includes("#rustlang") && d.tags.includes("#rust"), d.tags.join(","));

  // Undo via the toast's confirm modal. (v0.0.52: Save
  // closed the modal; the toast lives in <body> now.)
  await page.waitForSelector(".toast.undo .undo-btn", { timeout: 6000 }).catch(() => {});
  const undoClicked = await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".toast button, .toast [data-undo]")].find((b) => /undo/i.test(b.textContent ?? ""));
    if (btn) { btn.click(); return true; }
    return false;
  });
  check("rename shows an Undo toast", undoClicked);
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 }).catch(() => {});
  await page.click("#confirm-ok");
  await sleep(900);
  d = dataFile();
  check("undo restores the old tag in scope", JSON.stringify(tagsOf(d.tree.nodes, "tn1")).includes('"rust"') && !JSON.stringify(tagsOf(d.tree.nodes, "tn1")).includes("rustlang"), JSON.stringify(tagsOf(d.tree.nodes, "tn1")));
  check("undo leaves Administrative alone", JSON.stringify(tagsOf(d.admin_tree.nodes, "ta1")) === '["rust"]');

  // Rename again (for the History description), then read
  // History. The undo reloads the page, so reopen the editor
  // the same way a user would.
  await openBookmarksTagEditor();
  await stageRenameAndSave("rust", "rustlang");
  await sleep(500);
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  const hist = await page.evaluate(() => document.body.textContent ?? "");
  check("history describes the scoped rename", hist.includes("Renamed the tag #rust to #rustlang in “Bookmarks” (2 item(s))"));

  // --- 2. Manage all-trees rename reaches the clone ----------
  await page.goto(`${BASE}/admin/tree#manage-tags`, { waitUntil: "networkidle0" });
  await page.waitForSelector('#manage-tags [data-tag-editor][data-tag-scope="all"]');
  await page.click('#manage-tags [data-tag-editor][data-tag-scope="all"]');
  await page.waitForSelector('#tag-editor[open] .tag-editor-row[data-tag="rust"]');
  await stageRenameAndSave("rust", "rustacean");
  await sleep(500);
  d = dataFile();
  const clone = d.tree.trees.find((t) => t.name === "Zqx Clone");
  check("all-trees rename: Administrative renamed", JSON.stringify(tagsOf(d.admin_tree.nodes, "ta1")).includes("rustacean"), JSON.stringify(tagsOf(d.admin_tree.nodes, "ta1")));
  check("all-trees rename: clone renamed too", !!clone && JSON.stringify(clone.nodes).includes("rustacean"));
  check("all-trees rename: Bookmarks rustlang untouched", JSON.stringify(tagsOf(d.tree.nodes, "tn1")).includes("rustlang"));

  // --- 3. Button Board per-section rename is scoped ----------
  await page.evaluate(() => document.querySelector("#tag-editor")?.close());
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-bb-section="admin"] [data-tag-editor][data-tag-scope="tree:admin"]');
  await page.click('[data-bb-section="admin"] [data-tag-editor][data-tag-scope="tree:admin"]');
  await page.waitForSelector('#tag-editor[open] .tag-editor-row[data-tag="rustacean"]');
  await stageRenameAndSave("rustacean", "adminrust");
  await sleep(500);
  d = dataFile();
  check("BB per-section rename: Administrative renamed", JSON.stringify(tagsOf(d.admin_tree.nodes, "ta1")).includes("adminrust"));
  const clone2 = d.tree.trees.find((t) => t.name === "Zqx Clone");
  check("BB per-section rename: clone untouched", !!clone2 && JSON.stringify(clone2.nodes).includes("rustacean") && !JSON.stringify(clone2.nodes).includes("adminrust"));

  // --- 4. Merge onto an existing tag -------------------------
  await page.evaluate(() => document.querySelector("#tag-editor")?.close());
  await page.goto(`${BASE}/admin/tree#manage-tags`, { waitUntil: "networkidle0" });
  await page.click('#manage-tags [data-tag-editor][data-tag-scope="tree:bookmarks"]');
  await page.waitForSelector('#tag-editor[open] .tag-editor-row[data-tag="rustlang"]');
  await stageRenameAndSave("rustlang", "docs");
  await sleep(500);
  d = dataFile();
  const tn1Tags = tagsOf(d.tree.nodes, "tn1") ?? [];
  check("merge: node carries the target tag once", tn1Tags.filter((t) => t === "docs").length === 1 && !tn1Tags.includes("rustlang"), JSON.stringify(tn1Tags));

  // --- 5. 100+ tags: the list scrolls inside the modal -------
  await page.evaluate(async () => {
    for (let i = 0; i < 120; i++) {
      await fetch("/tags/add", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tag: `bulk${String(i).padStart(3, "0")}` }),
      });
    }
  });
  await page.setViewport({ width: 1200, height: 520 });
  await page.evaluate(() => document.querySelector("#tag-editor")?.close());
  await page.click('#manage-tags [data-tag-editor][data-tag-scope="all"]');
  await page.waitForSelector('#tag-editor[open] .tag-editor-row[data-tag="bulk119"]');
  const scroll = await page.evaluate(() => {
    const list = document.querySelector(".tag-editor-list");
    const dlg = document.querySelector("#tag-editor");
    const before = list.scrollTop;
    list.scrollTop = list.scrollHeight;
    const last = document.querySelector('.tag-editor-row[data-tag="bulk119"]');
    const lr = last.getBoundingClientRect();
    const dr = dlg.getBoundingClientRect();
    return {
      scrollable: list.scrollHeight > list.clientHeight,
      moved: list.scrollTop > before,
      lastVisible: lr.top >= dr.top && lr.bottom <= dr.bottom + 2,
      dialogFits: dr.bottom <= window.innerHeight + 2,
    };
  });
  check("100+ tags: list is scrollable", scroll.scrollable, JSON.stringify(scroll));
  check("100+ tags: scrollTop moves", scroll.moved, JSON.stringify(scroll));
  check("100+ tags: last tag reachable inside the dialog", scroll.lastVisible && scroll.dialogFits, JSON.stringify(scroll));

  console.log(failures === 0 ? "\nv051-tag-editor: all passed" : `\nv051-tag-editor: ${failures} FAILED`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  await sleep(200);
}


