
// admindash4 v0.0.52 (item 4) — `\` / ¥ toggles the login modal
// ANY time while typing in the SEARCHBOX, not just as the first
// character.
//
// Figa's rule: in the searchbox, pressing `\` or ¥ toggles the
// login/logout modal at any point (mid-query included) and the
// character never enters the query — the query text and the
// caret/selection are unchanged by the press. Every OTHER field
// keeps the v0.0.15 caret-0 rule (a `\` inside text like C:\temp
// still types), because app.ts's global handler is untouched and
// search.ts consumes the event before it can reach it.
//
// Guards pinned here: Ctrl+\ does NOT toggle (it is a shortcut,
// not the toggle), Shift+\ still types "|" (a legitimate search
// character), and an IME-composing press does not toggle.
//
// Real UI throughout: real mouse clicks, real key presses
// (puppeteer press for `\`, CDP Input.dispatchKeyEvent for ¥ —
// puppeteer's type("¥") would insertText past the keydown handler
// and prove nothing).
//
// Run: node frontend/tests/v052-search-backslash.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v052bs-"));
const PORT = 15000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Pre-seed one searchable node so "prox" has a result.
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  seed.tree.nodes = [
    { id: "px1", kind: "link", title: "Proxmox URL01", url: "/kanban", tags: [], children: [] },
  ];
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed));
  writeFileSync(join(DATA, "usage-video.mp4"), "");
}
// Renamed server copy (see search-backnav.test.mjs): a parallel
// run's `pkill -x admindash4` must not kill this suite's server.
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
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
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
  const cdp = await page.createCDPSession();

  // ¥ as a real key event (JIS ¥ key: key "¥", code IntlYen).
  // `text` makes Chromium run the default insertion when the
  // keydown is NOT preventDefaulted — exactly what a real ¥ press
  // does, so "the character never enters the query" is really
  // being tested.
  const pressYen = async () => {
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "¥", code: "IntlYen", text: "¥", unmodifiedText: "¥", windowsVirtualKeyCode: 0 });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "¥", code: "IntlYen", windowsVirtualKeyCode: 0 });
  };
  const qState = () => page.evaluate(() => {
    const q = document.getElementById("q");
    return {
      value: q.value,
      selStart: q.selectionStart,
      selEnd: q.selectionEnd,
      modalOpen: document.getElementById("login-modal")?.open === true,
      activeIsQ: document.activeElement === q,
      menuOpen: [...document.querySelectorAll(".user-menu")].some((m) => m.open),
    };
  });
  const waitModal = async (open) => {
    try {
      await page.waitForFunction(
        (want) => (document.getElementById("login-modal")?.open === true) === want,
        { timeout: 3000 }, open,
      );
      return true;
    } catch { return false; }
  };
  const closeModal = async () => {
    await page.keyboard.press("Escape");
    await waitModal(false);
    await sleep(150);
  };
  const focusQ = async (caret = null) => {
    await page.click("#q");
    if (caret !== null) {
      await page.evaluate((c) => {
        const q = document.getElementById("q");
        q.focus();
        q.setSelectionRange(c, c);
      }, caret);
    }
  };

  // ---------- logged out: mid-query \ toggles, query untouched ----------
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#q");
  await page.evaluate(() => {
    localStorage.removeItem("eu_last_query");
    const q = document.getElementById("q");
    q.value = "";
    q.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.click("#q");
  await page.type("#q", "prox", { delay: 15 });
  let s = await qState();
  check("setup: query is prox, modal closed", s.value === "prox" && !s.modalOpen, JSON.stringify(s));

  await page.keyboard.press("\\");
  check("mid-query \\ opens the login modal", await waitModal(true));
  s = await qState();
  check("mid-query \\ does not enter the query", s.value === "prox", `value=${JSON.stringify(s.value)}`);
  await closeModal();

  // ---------- mid-query ¥ with the caret inside the text ----------
  await focusQ(2);
  s = await qState();
  check("setup: caret at 2 in prox", s.selStart === 2 && s.selEnd === 2 && s.activeIsQ, JSON.stringify(s));
  await pressYen();
  check("mid-query ¥ opens the login modal", await waitModal(true));
  s = await qState();
  check("mid-query ¥ does not enter the query", s.value === "prox", `value=${JSON.stringify(s.value)}`);
  check("mid-query ¥ leaves the caret where it was", s.selStart === 2 && s.selEnd === 2, `sel ${s.selStart}..${s.selEnd}`);
  await closeModal();

  // ---------- \ over a full selection ----------
  await focusQ();
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  s = await qState();
  check("setup: query fully selected", s.selStart === 0 && s.selEnd === 4, JSON.stringify(s));
  await page.keyboard.press("\\");
  check("\\ over a full selection opens the login modal", await waitModal(true));
  s = await qState();
  check("\\ over a selection does not replace the query", s.value === "prox", `value=${JSON.stringify(s.value)}`);
  await closeModal();

  // ---------- first character (empty box) still toggles ----------
  await focusQ();
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  s = await qState();
  check("setup: box cleared", s.value === "", JSON.stringify(s));
  await page.keyboard.press("\\");
  check("first-character \\ opens the login modal", await waitModal(true));
  s = await qState();
  check("first-character \\ leaves the box empty", s.value === "", `value=${JSON.stringify(s.value)}`);
  await closeModal();

  // ---------- guards: Ctrl+\ and Shift+\ must not toggle ----------
  await focusQ();
  await page.type("#q", "prox", { delay: 15 });
  await page.keyboard.down("Control");
  await page.keyboard.press("\\");
  await page.keyboard.up("Control");
  await sleep(300);
  s = await qState();
  check("Ctrl+\\ does not toggle the login modal", !s.modalOpen, JSON.stringify(s));
  check("Ctrl+\\ does not enter the query", s.value === "prox", `value=${JSON.stringify(s.value)}`);

  await page.keyboard.down("Shift");
  await page.keyboard.press("Backslash");
  await page.keyboard.up("Shift");
  await sleep(200);
  s = await qState();
  check("Shift+\\ types | instead of toggling", s.value === "prox|" && !s.modalOpen, JSON.stringify(s));
  await page.keyboard.press("Backspace");

  // IME guard (synthetic supplement: headless Chromium has no real
  // IME to compose with; the keydown is dispatched with
  // isComposing / keyCode 229 exactly as an IME press arrives).
  await page.evaluate(() => {
    const q = document.getElementById("q");
    q.focus();
    q.dispatchEvent(new KeyboardEvent("keydown", { key: "\\", code: "Backslash", isComposing: true, bubbles: true, cancelable: true }));
    q.dispatchEvent(new KeyboardEvent("keydown", { key: "\\", code: "Backslash", keyCode: 229, bubbles: true, cancelable: true }));
  });
  await sleep(300);
  s = await qState();
  check("IME-composing \\ does not toggle", !s.modalOpen, JSON.stringify(s));
  check("IME-composing \\ does not enter the query", s.value === "prox", `value=${JSON.stringify(s.value)}`);

  // ---------- other fields keep the caret-0 rule ----------
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[name="site_title"]');
  await page.click('input[name="site_title"]');
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.type("C:", { delay: 15 });
  await page.keyboard.press("\\");
  await sleep(300);
  let f = await page.evaluate(() => ({
    value: document.querySelector('input[name="site_title"]').value,
    menuOpen: [...document.querySelectorAll(".user-menu")].some((m) => m.open),
    modalOpen: document.getElementById("login-modal")?.open === true,
  }));
  check("mid-text \\ in a Manage field does not toggle", !f.menuOpen && !f.modalOpen, JSON.stringify(f));
  await page.keyboard.type("temp", { delay: 15 });
  f = await page.evaluate(() => ({
    value: document.querySelector('input[name="site_title"]').value,
    menuOpen: [...document.querySelectorAll(".user-menu")].some((m) => m.open),
  }));
  check("C:\\temp types normally in a Manage field", f.value === "C:\\temp", `value=${JSON.stringify(f.value)}`);
  // …but at caret 0 the same field still toggles (v0.0.15 rule intact).
  await page.keyboard.press("Home");
  await page.keyboard.press("\\");
  await sleep(300);
  f = await page.evaluate(() => ({
    value: document.querySelector('input[name="site_title"]').value,
    menuOpen: [...document.querySelectorAll(".user-menu")].some((m) => m.open),
  }));
  check("caret-0 \\ in a Manage field still toggles the account menu", f.menuOpen === true, JSON.stringify(f));
  check("caret-0 \\ toggle leaves the field text untouched", f.value === "C:\\temp", `value=${JSON.stringify(f.value)}`);
  await page.keyboard.press("Escape");
  await sleep(200);

  // ---------- logged in: searchbox mid-query \ toggles the menu ----------
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#q");
  await page.evaluate(() => {
    const q = document.getElementById("q");
    q.value = "";
    q.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.click("#q");
  await page.type("#q", "prox", { delay: 15 });
  await page.keyboard.press("\\");
  await sleep(300);
  s = await qState();
  check("logged-in mid-query \\ opens the account menu", s.menuOpen === true, JSON.stringify(s));
  check("logged-in mid-query \\ does not enter the query", s.value === "prox", `value=${JSON.stringify(s.value)}`);
  await page.keyboard.press("Escape");
  await sleep(200);
  s = await qState();
  check("Escape closes the account menu again", s.menuOpen === false, JSON.stringify(s));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "v052-search-backslash: all passed" : `v052-search-backslash: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


