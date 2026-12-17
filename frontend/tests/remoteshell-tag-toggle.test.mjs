

// Real-browser test for the RemoteShell #tag filter toggle +
// Enter-to-first-result (v0.0.35).
//
// THE ASK: the subnavbar #rs-tag-filter is a TOGGLE filter, not
// an add-only one — click a suggestion once and its #tag is
// added (results filtered); click the same suggestion again and
// the token is REMOVED (results update); toggling the last tag
// off clears the filter and shows the full list. Already-on
// tags read as active (class + aria-pressed) in the list.
// Enter with the dropdown open and NO option highlighted closes
// the dropdown and scrolls to the first matching result; Enter
// with a highlighted option still picks it first.
// The three tag-ENTRY fields (#rs-host-tags, #rs-host-group-tags,
// #rs-cmd-tags) keep the plain add behaviour — picking the same
// tag twice there must never remove it.
//
// Seed tags (migration of the two example groups): every saved
// command is tagged Example + Linux (6) or Example + Windows
// (2); the five example hosts carry no tags.
//
// Run: node frontend/tests/remoteshell-tag-toggle.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-rs-tag-toggle-"));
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
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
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
  await page.setViewport({ width: 1440, height: 900 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  // Suggestion state for the dropdown attached to the input with
  // this id (the box lives in the input's parent), with the
  // toggle marking (class active + aria-pressed) per option.
  const suggestState = (inputId) => ev((id) => {
    const input = document.getElementById(id);
    if (!input) return { found: false, visible: false, options: [] };
    const box = input.parentElement?.querySelector(".ad4-tag-suggest");
    if (!box) return { found: true, visible: false, options: [] };
    return {
      found: true,
      visible: !box.hidden,
      options: Array.from(box.querySelectorAll(".ad4-tag-option")).map((b) => ({
        text: b.textContent || "",
        active: b.classList.contains("active"),
        pressed: b.getAttribute("aria-pressed"),
        selected: b.getAttribute("aria-selected"),
      })),
    };
  }, inputId);
  // Click an option by (case-insensitive) text, via mousedown —
  // the helper picks on mousedown, like a real mouse click.
  const clickOption = async (inputId, text) => {
    await ev((id, t) => {
      const input = document.getElementById(id);
      const box = input?.parentElement?.querySelector(".ad4-tag-suggest");
      const opt = Array.from(box?.querySelectorAll(".ad4-tag-option") || [])
        .find((b) => (b.textContent || "").toLowerCase() === t.toLowerCase());
      opt?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    }, inputId, text);
    await sleep(400);
  };
  const filterValue = () => ev(() => document.getElementById("rs-tag-filter")?.value || "");
  const clearFilter = async () => {
    await ev(() => {
      const i = document.getElementById("rs-tag-filter");
      i.value = "";
      i.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await sleep(300);
  };
  // Visible vs total .rs-item rows (hosts + groups + commands).
  const itemCounts = () => ev(() => {
    const all = Array.from(document.querySelectorAll(".rs-item"));
    const visible = all.filter((el) => !el.hidden);
    return {
      total: all.length,
      visible: visible.length,
      allVisibleWindows: visible.length > 0
        && visible.every((el) => (el.dataset.rsTags || "").toLowerCase().includes("windows")),
    };
  });

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#rs-tag-filter", { timeout: 10000 });
  await sleep(800);
  const setup = await itemCounts();
  check("setup: seed .rs-item rows exist", setup.total > 0, JSON.stringify(setup));

  // ============ (1) pick adds the token + filters ============
  await page.click("#rs-tag-filter");
  await page.type("#rs-tag-filter", "win");
  await sleep(400);
  let st = await suggestState("rs-tag-filter");
  check("(1a) typing 'win' suggests #Windows", st.visible && st.options.some((o) => o.text.toLowerCase() === "#windows"), JSON.stringify(st));
  await clickOption("rs-tag-filter", "#Windows");
  const valAfterPick = await filterValue();
  check("(1b) clicking #Windows adds the token to the filter", valAfterPick.toLowerCase().includes("#windows"), valAfterPick);
  const afterPick = await itemCounts();
  check("(1c) results filtered to windows-tagged items only", afterPick.visible > 0 && afterPick.visible < afterPick.total && afterPick.allVisibleWindows, JSON.stringify(afterPick));

  // ============ (2) already-on tag reads active, click again removes it ============
  await page.click("#rs-tag-filter");
  await sleep(500);
  st = await suggestState("rs-tag-filter");
  const winOpt = st.options.find((o) => o.text.toLowerCase() === "#windows");
  check("(2a) the #Windows option now shows active + aria-pressed=true", st.visible && !!winOpt && winOpt.active && winOpt.pressed === "true", JSON.stringify(st));
  await page.type("#rs-tag-filter", "win");
  await sleep(400);
  st = await suggestState("rs-tag-filter");
  const winOptNarrow = st.options.find((o) => o.text.toLowerCase() === "#windows");
  check("(2b) still active while narrowing on 'win'", st.visible && !!winOptNarrow && winOptNarrow.active && winOptNarrow.pressed === "true", JSON.stringify(st));
  await clickOption("rs-tag-filter", "#Windows");
  const valAfterToggleOff = await filterValue();
  check("(2c) clicking #Windows again removes the token", !valAfterToggleOff.toLowerCase().includes("windows"), JSON.stringify(valAfterToggleOff));

  // ============ (4) toggling the last tag off restores the full list ============
  const afterToggleOff = await itemCounts();
  check("(4) toggling the last tag off shows the full list", afterToggleOff.visible === afterToggleOff.total, JSON.stringify(afterToggleOff));

  // ============ (3) Enter closes the dropdown + scrolls to the first match ============
  // First: Enter WITH a highlighted option still picks it.
  await clearFilter();
  await ev(() => window.scrollTo(0, 0));
  await page.click("#rs-tag-filter");
  await page.type("#rs-tag-filter", "win");
  await sleep(400);
  await page.keyboard.press("ArrowDown");
  await sleep(300);
  st = await suggestState("rs-tag-filter");
  check("(3a) ArrowDown highlights #Windows", st.visible && st.options.some((o) => o.text.toLowerCase() === "#windows" && o.selected === "true"), JSON.stringify(st));
  const scrollBeforePick = await ev(() => window.scrollY);
  await page.keyboard.press("Enter");
  await sleep(400);
  const valAfterEnterPick = await filterValue();
  const scrollAfterPick = await ev(() => window.scrollY);
  // The pick re-opens the list (the dispatched `input` event
  // re-renders it — pre-existing v0.0.34 behaviour at every
  // site), so visibility is not asserted here; the point is the
  // tag was picked and the page did NOT scroll to a result.
  check("(3b) Enter with a highlighted option picks it (no scroll-to-first)", valAfterEnterPick.toLowerCase().includes("#windows") && scrollAfterPick === scrollBeforePick, `${valAfterEnterPick} / scroll ${scrollBeforePick} -> ${scrollAfterPick}`);

  // Then: Enter with NO highlighted option closes + scrolls.
  await clearFilter();
  await ev(() => window.scrollTo(0, 0));
  await sleep(300);
  await page.click("#rs-tag-filter");
  await page.type("#rs-tag-filter", "win");
  await sleep(400);
  st = await suggestState("rs-tag-filter");
  check("(3c) dropdown open before Enter, nothing highlighted", st.visible && st.options.every((o) => o.selected !== "true"), JSON.stringify(st));
  const scrollBefore = await ev(() => window.scrollY);
  await page.keyboard.press("Enter");
  await sleep(1200); // smooth scrollIntoView takes a moment
  st = await suggestState("rs-tag-filter");
  const scrolled = await ev(() => {
    const first = Array.from(document.querySelectorAll(".rs-item")).find((el) => !el.hidden);
    if (!first) return { found: false };
    const r = first.getBoundingClientRect();
    return { found: true, top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight, scrollY: Math.round(window.scrollY) };
  });
  check("(3d) Enter closes the dropdown", !st.visible, JSON.stringify(st));
  check("(3e) Enter scrolls the first matching result into view", scrolled.found && scrolled.top >= 0 && scrolled.bottom <= scrolled.vh && scrolled.scrollY > scrollBefore, JSON.stringify(scrolled));
  const focusAfterEnter = await ev(() => document.activeElement?.id || "");
  check("(3f) focus stays in the filter input after Enter", focusAfterEnter === "rs-tag-filter", focusAfterEnter);
  await clearFilter();

  // Enter with a free-text token and NO matches still fires
  // onEnter — but with nothing visible it must do nothing
  // (per the handler's own rule), not crash or scroll.
  await ev(() => window.scrollTo(0, 0));
  await sleep(300);
  await page.click("#rs-tag-filter");
  await page.type("#rs-tag-filter", "zzz-no-such-tag");
  await sleep(400);
  st = await suggestState("rs-tag-filter");
  check("(3g) no match hides the dropdown, free text stays", !st.visible && (await filterValue()) === "zzz-no-such-tag", JSON.stringify(st));
  const scrollBeforeFree = await ev(() => window.scrollY);
  await page.keyboard.press("Enter");
  await sleep(1200);
  const freeState = await ev(() => ({
    visibleItems: Array.from(document.querySelectorAll(".rs-item")).filter((el) => !el.hidden).length,
    scrollY: Math.round(window.scrollY),
  }));
  check("(3h) Enter with no matches does nothing (no visible item, no scroll)", freeState.visibleItems === 0 && freeState.scrollY === scrollBeforeFree, JSON.stringify(freeState));
  await clearFilter();

  // ============ (5) REGRESSION: entry fields still add, never toggle ============
  await ev(() => { document.getElementById("rs-details-commands").open = true; });
  await page.click("#rs-add-cmd-btn");
  await sleep(600);
  await page.click("#rs-cmd-tags");
  await sleep(500);
  st = await suggestState("rs-cmd-tags");
  check("(5a) entry field: suggestions appear on focus", st.visible && st.options.length > 0, JSON.stringify(st));
  await page.type("#rs-cmd-tags", "win");
  await sleep(400);
  await clickOption("rs-cmd-tags", "#Windows");
  let cmdVal = await ev(() => document.getElementById("rs-cmd-tags")?.value || "");
  check("(5b) entry field: picking writes #Windows", cmdVal.toLowerCase().includes("#windows"), cmdVal);
  // Pick the SAME tag a second time: an entry field must add,
  // never remove — the tag is still there afterwards.
  await page.click("#rs-cmd-tags");
  await page.type("#rs-cmd-tags", "win");
  await sleep(400);
  await clickOption("rs-cmd-tags", "#Windows");
  cmdVal = await ev(() => document.getElementById("rs-cmd-tags")?.value || "");
  check("(5c) entry field: picking the same tag again does NOT remove it", cmdVal.toLowerCase().includes("windows"), cmdVal);
  await page.evaluate(() => document.querySelector("dialog[open] [data-rs-close-dialog]")?.click());
  await sleep(400);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




