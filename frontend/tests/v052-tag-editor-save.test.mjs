
// admindash4 v0.0.52 (item 2) — the Tag Editor's dead ✕
// and its new Save/Cancel staging model, through the real
// UI (real mouse clicks at real coordinates, real typing).
//
// The v0.0.51 bugs (both reproduced against v0.0.51 code
// before the fix):
//   - the ✕ carried data-action="close-modal", which targets
//     the tree editor #modal: from Manage it did nothing;
//     from a tree pencil it closed the modal BEHIND the tag
//     editor. (#toasts was probed too: 0×0 and
//     pointer-events:none — it never ate the click.)
//   - typing a rename armed "Close without saving?" even
//     though the modal had no Save button (renames applied
//     per-row). Figa expected Save/Cancel at the bottom.
//
// The v0.0.52 model: edits stage (rename field, Delete
// toggle, Add row), Save applies them sequentially, Cancel
// / ✕ / backdrop / Esc ask before discarding a non-empty
// stage and close silently when clean. Proves, from the
// Manage door and the tree-pencil door:
//   1. ✕ closes a clean modal at once (no prompt).
//   2. Staged rename + ✕ → discard prompt → Discard leaves
//      the server untouched.
//   3. Staged rename + Save → renamed on the server, undo
//      toast + confirm restores it.
//   4. Staged delete toggles off/on, Save deletes, undo
//      restores; nothing reaches the server before Save.
//   5. Cancel with no edits closes silently.
//   6. Backdrop + Esc with a staged rename prompt (Keep
//      editing preserves the stage); Esc clean closes.
//   7. Reverting the field un-stages: Save disables, ✕
//      closes without a prompt.
//   8. Staged add + Save lands in the site list; undo
//      removes it.
//   9. Pencil door: ✕ closes ONLY the tag editor — the
//      pencil modal behind stays open (Figa's exact case).
//  10. A failed Save (500 on the rename POST) keeps the
//      modal open with the change still staged; retrying
//      Save applies it.
//  11. An emptied name field blocks Save (aria-invalid +
//      footer note) and still prompts on close.
//
// Run: node frontend/tests/v052-tag-editor-save.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v052tags-"));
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
async function waitForData(pred, timeoutMs = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (pred(dataFile())) return true;
    await sleep(150);
  }
  return pred(dataFile());
}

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

  // ---- helpers (real mouse / real keys throughout) --------
  const dialogOpen = (id) => page.evaluate((i) => !!document.querySelector(`#${i}[open]`), id);
  async function realClick(selector) {
    const box = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    }, selector);
    if (!box || box.w === 0) throw new Error(`realClick: no box for ${selector}`);
    await page.mouse.click(box.x, box.y);
    return box;
  }
  async function clickX() {
    // Assert the ✕ is what a real click at its centre hits
    // (nothing — e.g. #toasts — sits over it), then click.
    const probe = await page.evaluate(() => {
      const x = document.querySelector("#tag-editor .modal-x");
      const r = x.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { hitIsX: hit === x, action: x.dataset.action };
    });
    check("✕ is the hit target at its centre (nothing covers it)", probe.hitIsX, JSON.stringify(probe));
    await realClick("#tag-editor .modal-x");
  }
  const saveEnabled = () => page.evaluate(() => {
    const b = document.querySelector("#tag-editor-save");
    return !!b && !b.disabled;
  });
  async function waitSaveEnabled() {
    await page.waitForFunction(() => {
      const b = document.querySelector("#tag-editor-save");
      return !!b && !b.disabled;
    }, { timeout: 5000 });
  }
  async function clickSave() {
    // Blur first so an open autocomplete dropdown (it closes
    // on blur) can never sit over the Save button.
    await page.evaluate(() => document.activeElement?.blur());
    await sleep(120);
    await realClick("#tag-editor-save");
    // v0.0.53 (item 4): Save now opens the review-confirm
    // modal first; confirming it applies the staged set
    // exactly as the direct Save did (the review's own
    // contract — listing, Cancel, merge callout — is
    // covered by v053-tag-review-confirm).
    await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
    await realClick("#confirm-ok");
  }
  async function typeRename(tag, newName) {
    await realClick(`.tag-editor-row[data-tag="${tag}"] input`);
    await page.keyboard.down("Control");
    await page.keyboard.press("a");
    await page.keyboard.up("Control");
    await page.keyboard.type(newName);
    await sleep(200); // staging sync runs on a 0ms timer after the input events
  }
  async function openManageEditor(scope, rowTag) {
    await page.goto(`${BASE}/admin/tree#manage-tags`, { waitUntil: "networkidle0" });
    await page.waitForSelector(`#manage-tags [data-tag-editor][data-tag-scope="${scope}"]`);
    await page.click(`#manage-tags [data-tag-editor][data-tag-scope="${scope}"]`);
    await page.waitForSelector(`#tag-editor[open] .tag-editor-row[data-tag="${rowTag}"]`);
    await sleep(200);
  }
  async function expectPrompt(context) {
    await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 }).catch(() => {});
    const st = await page.evaluate(() => ({
      open: !!document.querySelector("#confirm-modal[open]"),
      title: document.querySelector("#confirm-title")?.textContent ?? "",
      ok: document.querySelector("#confirm-ok")?.textContent ?? "",
    }));
    check(`${context}: discard prompt appears`, st.open && st.title.includes("Close without saving?"), JSON.stringify(st));
    return st;
  }
  async function clickUndoAndConfirm(context) {
    await page.waitForSelector(".toast.undo .undo-btn", { timeout: 6000 });
    await realClick(".toast.undo .undo-btn");
    await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
    check(`${context}: undo asks its confirm modal`, true);
    await page.click("#confirm-ok");
  }

  // --- 1. ✕ closes a clean modal immediately ---------------
  await openManageEditor("all", "rust");
  check("clean open: Save starts disabled", !(await saveEnabled()));
  await clickX();
  await sleep(400);
  check("✕ closes a clean modal", !(await dialogOpen("tag-editor")));
  check("✕ on clean modal: no discard prompt", !(await dialogOpen("confirm-modal")));

  // --- 2. Staged rename + ✕ → prompt → Discard -------------
  await openManageEditor("all", "rust");
  await typeRename("rust", "example2");
  await waitSaveEnabled();
  check("staged rename: Save enabled", true);
  const stagedUi = await page.evaluate(() => {
    const row = document.querySelector('.tag-editor-row[data-tag="rust"]');
    const badge = row.querySelector(".tag-editor-badge");
    return {
      badgeVisible: !!badge && !badge.hidden && badge.getClientRects().length > 0,
      badgeText: badge?.textContent ?? "",
      summary: document.querySelector("#tag-editor-staged")?.textContent ?? "",
    };
  });
  check("staged rename: badge + footer summary show", stagedUi.badgeVisible && stagedUi.summary.includes("1"), JSON.stringify(stagedUi));
  check("staged rename: server untouched before Save", JSON.stringify(tagsOf(dataFile().tree.nodes, "tn1")).includes('"rust"'));
  await clickX();
  await expectPrompt("staged rename + ✕");
  await page.click("#confirm-ok"); // Discard
  await sleep(400);
  check("Discard closes the modal", !(await dialogOpen("tag-editor")));
  check("Discard leaves the tag unchanged on the server",
    JSON.stringify(tagsOf(dataFile().tree.nodes, "tn1")).includes('"rust"') && !JSON.stringify(dataFile().tree.nodes).includes("example2"));

  // --- 3. Staged rename + Save → applied → undo ------------
  await openManageEditor("all", "rust");
  await typeRename("rust", "rustlang");
  await waitSaveEnabled();
  await clickSave();
  await page.waitForFunction(() => !document.querySelector("#tag-editor[open]"), { timeout: 6000 }).catch(() => {});
  check("Save closes the modal", !(await dialogOpen("tag-editor")));
  check("Save renames on the server (all scope)",
    await waitForData((d) => JSON.stringify(tagsOf(d.tree.nodes, "tn1")).includes("rustlang") && JSON.stringify(tagsOf(d.admin_tree.nodes, "ta1")).includes("rustlang")));
  await clickUndoAndConfirm("rename save");
  check("undo restores the old tag everywhere",
    await waitForData((d) => JSON.stringify(tagsOf(d.tree.nodes, "tn1")).includes('"rust"') && !JSON.stringify(d.tree.nodes).includes("rustlang")));

  // --- 4. Staged delete: toggle, Save, undo ----------------
  await openManageEditor("tree:bookmarks", "docs");
  await realClick('.tag-editor-row[data-tag="docs"] [data-tag-delete]');
  await sleep(200);
  const delUi = await page.evaluate(() => {
    const row = document.querySelector('.tag-editor-row[data-tag="docs"]');
    const name = row.querySelector(".tag-editor-name");
    return {
      staged: row.classList.contains("is-staged-delete"),
      struck: getComputedStyle(name).textDecorationLine.includes("line-through"),
      btn: row.querySelector("[data-tag-delete]")?.textContent ?? "",
      inputDisabled: row.querySelector("input")?.disabled ?? false,
    };
  });
  check("staged delete: row marked + struck, button now Keep, field disabled",
    delUi.staged && delUi.struck && delUi.btn === "Keep" && delUi.inputDisabled, JSON.stringify(delUi));
  check("staged delete: server untouched before Save", (tagsOf(dataFile().tree.nodes, "tn1") ?? []).includes("docs"));
  await realClick('.tag-editor-row[data-tag="docs"] [data-tag-delete]'); // Keep → un-stage
  await sleep(200);
  check("un-staged delete: Save disabled again", !(await saveEnabled()));
  await realClick('.tag-editor-row[data-tag="docs"] [data-tag-delete]'); // stage again
  await waitSaveEnabled();
  await clickSave();
  await page.waitForFunction(() => !document.querySelector("#tag-editor[open]"), { timeout: 6000 }).catch(() => {});
  check("delete Save closes the modal", !(await dialogOpen("tag-editor")));
  check("delete Save removes the tag in scope",
    await waitForData((d) => !(tagsOf(d.tree.nodes, "tn1") ?? []).includes("docs") && (tagsOf(d.tree.nodes, "tn1") ?? []).includes("rust")));
  await clickUndoAndConfirm("delete save");
  check("undo restores the deleted tag", await waitForData((d) => (tagsOf(d.tree.nodes, "tn1") ?? []).includes("docs")));

  // --- 5. Cancel with no edits closes silently -------------
  await openManageEditor("all", "rust");
  await realClick("#tag-editor .tag-editor-footer .btn:not(#tag-editor-save)");
  await sleep(400);
  check("Cancel closes a clean modal", !(await dialogOpen("tag-editor")));
  check("Cancel on clean modal: no prompt", !(await dialogOpen("confirm-modal")));

  // --- 6. Backdrop + Esc prompt when staged; Esc clean -----
  await openManageEditor("all", "rust");
  await typeRename("rust", "example2");
  await waitSaveEnabled();
  await page.mouse.click(30, 30); // backdrop, well outside the dialog box
  await expectPrompt("staged rename + backdrop");
  await page.click("#confirm-cancel"); // Keep editing
  await sleep(300);
  const kept = await page.evaluate(() => ({
    open: !!document.querySelector("#tag-editor[open]"),
    value: document.querySelector('.tag-editor-row[data-tag="rust"] input')?.value ?? "",
  }));
  check("Keep editing: modal stays, staged rename intact", kept.open && kept.value === "example2", JSON.stringify(kept));
  await page.keyboard.press("Escape");
  await expectPrompt("staged rename + Esc");
  await page.click("#confirm-cancel"); // Keep editing
  await sleep(300);
  check("Esc prompt: Keep editing keeps the modal", await dialogOpen("tag-editor"));

  // --- 7. Revert un-stages → ✕ closes without a prompt -----
  await typeRename("rust", "rust");
  await sleep(300);
  check("reverted rename: Save disabled", !(await saveEnabled()));
  await clickX();
  await sleep(400);
  check("reverted rename: ✕ closes", !(await dialogOpen("tag-editor")));
  check("reverted rename: no prompt", !(await dialogOpen("confirm-modal")));
  // Esc on a clean modal closes natively.
  await openManageEditor("all", "rust");
  await page.keyboard.press("Escape");
  await sleep(400);
  check("Esc closes a clean modal", !(await dialogOpen("tag-editor")));
  check("Esc on clean modal: no prompt", !(await dialogOpen("confirm-modal")));

  // --- 8. Staged add + Save → site list; undo removes ------
  await openManageEditor("all", "rust");
  await realClick("#tag-editor-new");
  await page.keyboard.type("zqxnew");
  await sleep(150);
  await realClick("#tag-editor-add-btn");
  await sleep(250);
  const addUi = await page.evaluate(() => {
    const row = document.querySelector('.tag-editor-row[data-staged-add="1"]');
    const badge = row?.querySelector(".tag-editor-badge");
    return {
      row: !!row,
      badgeVisible: !!badge && !badge.hidden && badge.getClientRects().length > 0,
      badgeText: badge?.textContent ?? "",
      name: row?.querySelector(".tag-editor-name")?.textContent ?? "",
    };
  });
  check("staged add: New row appears with visible badge", addUi.row && addUi.badgeVisible && addUi.name === "#zqxnew", JSON.stringify(addUi));
  check("staged add: site list untouched before Save", !dataFile().tags.includes("#zqxnew"));
  await waitSaveEnabled();
  await clickSave();
  await page.waitForFunction(() => !document.querySelector("#tag-editor[open]"), { timeout: 6000 }).catch(() => {});
  check("add Save closes the modal", !(await dialogOpen("tag-editor")));
  check("add Save puts the tag in the site list", await waitForData((d) => d.tags.includes("#zqxnew")));
  await clickUndoAndConfirm("add save");
  check("undo removes the added tag", await waitForData((d) => !d.tags.includes("#zqxnew")));

  // --- 9. Pencil door: ✕ closes ONLY the tag editor --------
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
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(pencilBox.x, pencilBox.y);
  await sleep(200);
  await page.mouse.click(pencilBox.x, pencilBox.y);
  await page.waitForSelector('#modal-body [data-tag-editor][data-tag-scope="tree:bookmarks"]');
  await page.click('#modal-body [data-tag-editor][data-tag-scope="tree:bookmarks"]');
  await page.waitForSelector('#tag-editor[open] .tag-editor-row[data-tag="rust"]');
  await sleep(200);
  check("pencil door: both modals open", (await dialogOpen("tag-editor")) && (await dialogOpen("modal")));
  await typeRename("rust", "example2");
  await waitSaveEnabled();
  await clickX();
  await expectPrompt("pencil door staged rename + ✕");
  await page.click("#confirm-ok"); // Discard
  await sleep(400);
  check("pencil door: Discard closes the tag editor", !(await dialogOpen("tag-editor")));
  check("pencil door: the pencil modal BEHIND stays open", await dialogOpen("modal"));
  check("pencil door: Discard left the server untouched", !JSON.stringify(dataFile().tree.nodes).includes("example2"));
  // Clean ✕ from the same door: only the tag editor closes.
  await page.click('#modal-body [data-tag-editor][data-tag-scope="tree:bookmarks"]');
  await page.waitForSelector('#tag-editor[open] .tag-editor-row[data-tag="rust"]');
  await sleep(200);
  await clickX();
  await sleep(400);
  check("pencil door clean ✕: tag editor closed", !(await dialogOpen("tag-editor")));
  check("pencil door clean ✕: pencil modal still open, no prompt",
    (await dialogOpen("modal")) && !(await dialogOpen("confirm-modal")));

  // --- 10. Failed Save keeps the stage; retry applies ------
  await page.evaluate(() => document.querySelector("#modal")?.close());
  await openManageEditor("all", "rust");
  await typeRename("rust", "rustlang");
  await waitSaveEnabled();
  let failRename = true;
  await page.setRequestInterception(true);
  const interceptor = (req) => {
    if (failRename && req.method() === "POST" && req.url().includes("/tags/rename")) {
      req.respond({ status: 500, contentType: "text/plain", body: "injected failure" }).catch(() => {});
    } else {
      req.continue().catch(() => {});
    }
  };
  page.on("request", interceptor);
  await clickSave();
  await sleep(1200);
  const failUi = await page.evaluate(() => ({
    open: !!document.querySelector("#tag-editor[open]"),
    value: document.querySelector('.tag-editor-row[data-tag="rust"] input')?.value ?? "",
    errorToast: [...document.querySelectorAll(".toast")].some((t) => /could not be saved/i.test(t.textContent ?? "")),
  }));
  check("failed Save: modal stays open", failUi.open, JSON.stringify(failUi));
  check("failed Save: change still staged in its field", failUi.value === "rustlang", JSON.stringify(failUi));
  check("failed Save: error toast shown", failUi.errorToast, JSON.stringify(failUi));
  check("failed Save: Save re-enabled for retry", await saveEnabled());
  check("failed Save: server unchanged", !JSON.stringify(dataFile().tree.nodes).includes("rustlang"));
  failRename = false;
  await clickSave();
  await page.waitForFunction(() => !document.querySelector("#tag-editor[open]"), { timeout: 6000 }).catch(() => {});
  page.off("request", interceptor);
  await page.setRequestInterception(false);
  check("retry Save closes the modal", !(await dialogOpen("tag-editor")));
  check("retry Save applies the rename", await waitForData((d) => JSON.stringify(tagsOf(d.tree.nodes, "tn1")).includes("rustlang")));
  await clickUndoAndConfirm("retry save");
  check("undo after retry restores", await waitForData((d) => JSON.stringify(tagsOf(d.tree.nodes, "tn1")).includes('"rust"') && !JSON.stringify(d.tree.nodes).includes("rustlang")));

  // --- 11. Emptied field blocks Save, still prompts --------
  await openManageEditor("all", "rust");
  await realClick('.tag-editor-row[data-tag="rust"] input');
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  await sleep(300);
  const invUi = await page.evaluate(() => {
    const input = document.querySelector('.tag-editor-row[data-tag="rust"] input');
    return {
      ariaInvalid: input?.getAttribute("aria-invalid") === "true",
      summary: document.querySelector("#tag-editor-staged")?.textContent ?? "",
    };
  });
  check("emptied field: aria-invalid set", invUi.ariaInvalid, JSON.stringify(invUi));
  check("emptied field: footer explains a name is needed", /name is needed/i.test(invUi.summary), JSON.stringify(invUi));
  check("emptied field: Save blocked", !(await saveEnabled()));
  await clickX();
  await expectPrompt("emptied field + ✕");
  await page.click("#confirm-cancel"); // Keep editing
  await sleep(300);
  check("emptied field: Keep editing keeps the modal", await dialogOpen("tag-editor"));
  await typeRename("rust", "rust"); // restore the original name in its own field
  await sleep(300);
  await clickX();
  await sleep(400);
  check("field restored to original: ✕ closes silently",
    !(await dialogOpen("tag-editor")) && !(await dialogOpen("confirm-modal")));

  console.log(failures === 0 ? "\nv052-tag-editor-save: all passed" : `\nv052-tag-editor-save: ${failures} FAILED`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  await sleep(200);
}


