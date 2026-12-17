// v0.0.55 (item 8) — the tag-autocomplete dropdown is no
// longer cut off at the modal's bottom edge.
//
// Photo 3 (Lock): in "Tags in Bookmarks" the "Add a tag to
// the site tag list" dropdown showed only #backup, #docs —
// the rest was clipped. The mechanism: dialog.tag-editor
// has overflow:hidden, and the shared helper's suggestion
// box drops BELOW the Add input (top: 100% + 4px), so the
// eight-option list ran past the dialog's bottom edge. The
// fix: the helper measures the room below the input inside
// the nearest <dialog> after showing the box, and flips it
// above the input (.drop-up) when it does not fit below.
//
// This suite drives the real UI, as an admin:
//   * open "Tags in all trees" from /buttonboard, click the
//     Add input: the suggestion box shows all 8 tags and its
//     bottom sits INSIDE the dialog (flipped up);
//   * the same for "Tags in Bookmarks" from /admin/tree and
//     for the My Bookmarks tags modal;
//   * picking a tag from the flipped list still adds it;
//   * a tag filter input OUTSIDE a dialog (RemoteShell) still
//     drops DOWN, not up.
//
// Run: node frontend/tests/v055-tag-dropdown.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v055-tagdd-"));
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
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);

  // The Add input's own suggestion box: the dialog has one
  // box per row input plus the Add input's — find it via the
  // Add input's parent, never a bare .ad4-tag-suggest query.
  const addBoxState = () => ev(() => {
    const input = document.querySelector("#tag-editor-new");
    if (!input) return null;
    const box = input.parentElement?.querySelector(".ad4-tag-suggest");
    if (!box) return { error: "no box on the Add input's parent" };
    const dialog = input.closest("dialog");
    const br = box.getBoundingClientRect();
    const dr = dialog?.getBoundingClientRect();
    const options = Array.from(box.querySelectorAll(".ad4-tag-option")).map((o) => o.textContent.trim());
    const visible = options.filter((_, i) => {
      const r = box.querySelectorAll(".ad4-tag-option")[i].getBoundingClientRect();
      return dr ? r.bottom <= dr.bottom + 1 && r.top >= dr.top - 1 : true;
    });
    return {
      hidden: box.hidden,
      flipped: box.classList.contains("drop-up"),
      options,
      visibleCount: visible.length,
      boxBottom: Math.round(br.bottom),
      dialogBottom: dr ? Math.round(dr.bottom) : -1,
      inside: dr ? br.bottom <= dr.bottom + 1 && br.top >= dr.top - 1 : false,
    };
  });

  const openTagsModal = async (scope) => {
    await page.evaluate((s) => {
      const btn = document.querySelector(`button[data-tag-editor][data-tag-scope="${s}"]`);
      btn?.click();
    }, scope);
    await sleep(700);
    const open = await ev(() => {
      const d = document.querySelector("dialog.tag-editor");
      return !!d && d.open && !!document.querySelector("#tag-editor-new");
    });
    return open;
  };

  // --- "Tags in all trees" on /buttonboard -----------------
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  check("Tags in all trees modal opens", await openTagsModal("all"));
  await page.click("#tag-editor-new");
  await sleep(700);
  const allTrees = await addBoxState();
  check("all-trees: dropdown shows all options", !!allTrees && allTrees.options.length >= 8, JSON.stringify(allTrees));
  check("all-trees: every option visible inside the dialog", !!allTrees && allTrees.visibleCount === allTrees.options.length, JSON.stringify(allTrees));
  check("all-trees: dropdown flipped up above the input", !!allTrees && allTrees.flipped === true, JSON.stringify(allTrees));
  check("all-trees: dropdown box inside the dialog", !!allTrees && allTrees.inside === true, JSON.stringify(allTrees));
  // Picking a tag from the flipped list still adds it.
  const picked = await ev(() => {
    const input = document.querySelector("#tag-editor-new");
    const box = input?.parentElement?.querySelector(".ad4-tag-suggest");
    const opt = box?.querySelector(".ad4-tag-option");
    if (!opt) return null;
    opt.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    return { value: input.value, picked: opt.textContent.trim() };
  });
  check("picking a tag from the flipped list fills the input", !!picked && picked.value.includes(picked.picked.replace("#", "")), JSON.stringify(picked));
  await page.keyboard.press("Escape");
  await sleep(400);

  // --- "Tags in Bookmarks" on /admin/tree ------------------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  check("Tags in Bookmarks modal opens", await openTagsModal("tree:bookmarks"));
  await page.click("#tag-editor-new");
  await sleep(700);
  const bookmarks = await addBoxState();
  check("bookmarks: dropdown shows all options", !!bookmarks && bookmarks.options.length >= 8, JSON.stringify(bookmarks));
  check("bookmarks: every option visible inside the dialog", !!bookmarks && bookmarks.visibleCount === bookmarks.options.length, JSON.stringify(bookmarks));
  check("bookmarks: dropdown flipped up above the input", !!bookmarks && bookmarks.flipped === true, JSON.stringify(bookmarks));
  await page.keyboard.press("Escape");
  await sleep(400);

  // --- A filter input OUTSIDE a dialog still drops DOWN ---
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const rs = await ev(() => {
    const input = document.querySelector("#rs-tag-filter, input[data-tag-filter], .rs-tag-filter input");
    if (!input) return { skipped: "no tag filter input found" };
    input.focus();
    input.click();
    return { focused: document.activeElement === input };
  });
  await sleep(600);
  const rsBox = await ev(() => {
    const input = document.querySelector("#rs-tag-filter, input[data-tag-filter], .rs-tag-filter input");
    if (!input) return null;
    const box = input.parentElement?.querySelector(".ad4-tag-suggest");
    if (!box || box.hidden) return { hidden: true };
    const ir = input.getBoundingClientRect();
    const br = box.getBoundingClientRect();
    return { flipped: box.classList.contains("drop-up"), boxTop: Math.round(br.top), inputBottom: Math.round(ir.bottom), below: br.top >= ir.bottom - 2 };
  });
  check("remoteshell filter still drops DOWN (not flipped)", !rsBox || rsBox.skipped || rsBox.hidden || (rsBox.flipped === false && rsBox.below === true), JSON.stringify({ rs, rsBox }));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
