
// v0.0.53 (item 4) — Tag Editor Save opens a review first.
//
// Figa: after staging changes, Save must NOT apply
// immediately — it opens an "Are you sure you want to
// save?" modal listing exactly what will change (a tag
// change rewrites many records in admindash4.json), so he
// can review before committing. This suite stages a
// rename + a delete + an add on tags it creates itself
// (known counts), then walks the whole contract:
//   * Save → review modal names the scope and lists all
//     three changes with correct item counts;
//   * while the review is open, the server data is
//     untouched;
//   * Cancel → back in the editor, staging fully intact,
//     server still untouched;
//   * Save → Confirm → all three applied; each change's
//     Undo toast works (the rename is undone here, through
//     its are-you-sure modal);
//   * History carries the plain-language sentences;
//   * a rename onto an existing tag is called out as a
//     merge in the review;
//   * with nothing staged, Save stays disabled (no review).
//
// Run: node frontend/tests/v053-tag-review-confirm.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v053-tags-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${BASE}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  async function login(user, pass) {
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
      const form = await page.waitForSelector('input[name="username"]', { timeout: 8000 }).catch(() => null);
      if (!form) continue;
      await page.type('input[name="username"]', user);
      await page.type('input[name="password"]', pass);
      await Promise.all([
        page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
        page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
      ]);
      await sleep(500);
      const who = await page.evaluate(() => document.querySelector(".side-user .who, .user-menu .who")?.textContent?.trim() ?? "");
      if (who === user) return;
    }
    throw new Error(`login failed for ${user}`);
  }
  async function clickCenter(sel) {
    const box = await ev((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    if (!box) return false;
    await page.mouse.move(box.x, box.y, { steps: 5 });
    await page.mouse.click(box.x, box.y);
    await sleep(500);
    return true;
  }
  const tagList = () => ev(async () => {
    const r = await fetch("/tags?scope=tree%3Abookmarks");
    const j = await r.json();
    return Object.fromEntries((j.tags ?? []).map((t) => [t.tag, t.count]));
  });
  await login("admin", "admin");

  // --- seed three tagged nodes with known counts ---
  async function createNode(title, tags) {
    await clickCenter('#tree button[hx-get^="/admin/nodes/new"]');
    await page.waitForSelector("#modal[open] form[data-node-form]", { timeout: 6000 });
    await page.select('#modal form[data-node-form] select[name="kind"]', "link");
    await sleep(150);
    await page.click('#modal input[name="title"]', { clickCount: 3 });
    await page.type('#modal input[name="title"]', title);
    await page.click('#modal input[name="url"]');
    await page.type('#modal input[name="url"]', `${BASE}/help`);
    await page.click('#modal input[name="tags"]');
    await page.type('#modal input[name="tags"]', tags);
    await page.click('#modal form[data-node-form] button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 6000 }).catch(() => {});
    await sleep(500);
  }
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await createNode("RevA", "#reviewalpha");
  await createNode("RevB", "#reviewalpha #reviewbeta");
  await createNode("RevC", "#reviewbeta");
  const seeded = await tagList();
  check("seeded tag counts are known", seeded.reviewalpha === 2 && seeded.reviewbeta === 2, JSON.stringify(seeded));

  // --- open the Tag Editor for the Bookmarks tree ---
  await clickCenter('[data-tag-editor][data-tag-scope="tree:bookmarks"]');
  await page.waitForSelector("#tag-editor[open] .tag-editor-row[data-tag='reviewalpha']", { timeout: 6000 });
  await sleep(300);

  // Stage: rename reviewalpha -> reviewgamma, delete
  // reviewbeta, add reviewdelta.
  await ev(() => {
    const input = document.querySelector(".tag-editor-row[data-tag='reviewalpha'] input");
    input.focus();
    input.select();
  });
  await page.keyboard.type("reviewgamma");
  await sleep(200);
  await clickCenter(".tag-editor-row[data-tag='reviewbeta'] [data-tag-delete]");
  await page.click("#tag-editor-new");
  await page.type("#tag-editor-new", "reviewdelta");
  await clickCenter("#tag-editor-add-btn");
  await sleep(300);
  const staged = await ev(() => ({
    saveEnabled: !document.getElementById("tag-editor-save").disabled,
    summary: document.getElementById("tag-editor-staged")?.textContent ?? "",
  }));
  check("three changes staged, Save enabled", staged.saveEnabled && /3/.test(staged.summary), JSON.stringify(staged));

  // --- Save opens the review, applies nothing yet ---
  await clickCenter("#tag-editor-save");
  await page.waitForSelector("#confirm-modal[open]", { timeout: 4000 });
  await sleep(300);
  const review = await ev(() => ({
    title: document.getElementById("confirm-title")?.textContent ?? "",
    msg: document.getElementById("confirm-message")?.textContent ?? "",
    okLabel: document.getElementById("confirm-ok")?.textContent ?? "",
    editorStillOpen: !!document.querySelector("#tag-editor[open]"),
  }));
  check("review modal opens with the save question", review.title === "Save tag changes?", review.title);
  check("review names the scope", review.msg.includes("These changes will be applied in “Bookmarks”:"), review.msg);
  check("review lists the rename with its count", review.msg.includes("#reviewalpha → #reviewgamma (2 item(s))"), review.msg);
  check("review lists the delete with its count", review.msg.includes("Delete #reviewbeta (2 item(s))"), review.msg);
  check("review lists the add", review.msg.includes("Add #reviewdelta"), review.msg);
  check("review confirm button says Save", review.okLabel === "Save", review.okLabel);
  check("editor stays open behind the review", review.editorStillOpen === true);
  const during = await tagList();
  check("nothing applied while the review is open", during.reviewalpha === 2 && during.reviewbeta === 2 && !("reviewgamma" in during), JSON.stringify(during));

  // --- Cancel: staging intact, still nothing applied ---
  await clickCenter("#confirm-cancel");
  await page.waitForFunction(() => !document.querySelector("#confirm-modal[open]"), { timeout: 4000 }).catch(() => {});
  await sleep(300);
  const afterCancel = await ev(() => ({
    editorOpen: !!document.querySelector("#tag-editor[open]"),
    renameVal: document.querySelector(".tag-editor-row[data-tag='reviewalpha'] input")?.value ?? "",
    deleteStaged: document.querySelector(".tag-editor-row[data-tag='reviewbeta']")?.classList.contains("is-staged-delete") ?? false,
    addStaged: !!document.querySelector(".tag-editor-row.is-staged-add"),
    saveEnabled: !document.getElementById("tag-editor-save").disabled,
  }));
  check("Cancel returns to the editor", afterCancel.editorOpen === true);
  check("staging intact after Cancel", afterCancel.renameVal === "reviewgamma" && afterCancel.deleteStaged && afterCancel.addStaged && afterCancel.saveEnabled, JSON.stringify(afterCancel));
  const afterCancelTags = await tagList();
  check("Cancel applied nothing", afterCancelTags.reviewalpha === 2 && afterCancelTags.reviewbeta === 2, JSON.stringify(afterCancelTags));

  // --- Save again, Confirm: everything applies ---
  await clickCenter("#tag-editor-save");
  await page.waitForSelector("#confirm-modal[open]", { timeout: 4000 });
  await sleep(200);
  await clickCenter("#confirm-ok");
  await page.waitForFunction(() => !document.querySelector("#tag-editor[open]"), { timeout: 8000 }).catch(() => {});
  await sleep(800);
  const applied = await tagList();
  check("rename applied with its count", applied.reviewgamma === 2 && !("reviewalpha" in applied), JSON.stringify(applied));
  check("delete applied", !("reviewbeta" in applied), JSON.stringify(applied));
  // An add lands on the SITE tag list; a tree scope lists
  // only tags present in that tree, so the new tag shows
  // in the all-trees scope (count 0), not the tree scope.
  const siteList = await ev(async () => {
    const r = await fetch("/tags?scope=all");
    const j = await r.json();
    return Object.fromEntries((j.tags ?? []).map((t) => [t.tag, t.count]));
  });
  check("add applied to the site list", siteList.reviewdelta === 0, JSON.stringify(siteList));

  // --- the rename's Undo toast still works end to end ---
  const undoClicked = await ev(() => {
    const toast = [...document.querySelectorAll(".toast")].find((t) => t.textContent.includes("renamed to #reviewgamma"));
    const btn = toast?.querySelector("button");
    if (!btn) return false;
    btn.click();
    return true;
  });
  check("rename Undo toast present and clickable", undoClicked === true);
  await page.waitForSelector("#confirm-modal[open]", { timeout: 4000 }).catch(() => {});
  await sleep(200);
  await clickCenter("#confirm-ok");
  await sleep(800);
  const undone = await tagList();
  check("undoing the rename brings #reviewalpha back", undone.reviewalpha === 2 && !("reviewgamma" in undone), JSON.stringify(undone));

  // --- History carries the sentences ---
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const hist = await ev(() => document.body.textContent);
  check("History names the rename", hist.includes("Renamed the tag #reviewalpha to #reviewgamma"), "");
  check("History names the delete", /#reviewbeta/.test(hist) && /[Dd]eleted the tag #reviewbeta|Removed the tag #reviewbeta/.test(hist), "");

  // --- merge callout + empty-stage Save ---
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await createNode("RevD", "#reviewepsilon");
  await clickCenter('[data-tag-editor][data-tag-scope="tree:bookmarks"]');
  await page.waitForSelector("#tag-editor[open] .tag-editor-row[data-tag='reviewalpha']", { timeout: 6000 });
  await sleep(300);
  const emptySave = await ev(() => document.getElementById("tag-editor-save").disabled);
  check("Save disabled with nothing staged", emptySave === true);
  await ev(() => {
    const input = document.querySelector(".tag-editor-row[data-tag='reviewalpha'] input");
    input.focus();
    input.select();
  });
  await page.keyboard.type("reviewepsilon");
  await sleep(200);
  await clickCenter("#tag-editor-save");
  await page.waitForSelector("#confirm-modal[open]", { timeout: 4000 });
  await sleep(200);
  const mergeMsg = await ev(() => document.getElementById("confirm-message")?.textContent ?? "");
  check("rename onto an existing tag is called out as a merge", mergeMsg.includes("#reviewalpha → #reviewepsilon (2 item(s)) — merges into the existing #reviewepsilon"), mergeMsg);
  await clickCenter("#confirm-cancel");
  await sleep(300);
  const mergeCancelled = await tagList();
  check("merge Cancel applied nothing", mergeCancelled.reviewalpha === 2 && mergeCancelled.reviewepsilon === 1, JSON.stringify(mergeCancelled));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


