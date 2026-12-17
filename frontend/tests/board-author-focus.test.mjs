

// Real-browser test for the Message Board composer autofocus
// (v0.0.33 §7).
//
// THE BUG: opening the new-post composer as a logged-in user
// (Author prefilled with the viewer's name, e.g. "admin") put
// focus on the Author field — the name was already typed, so the
// user had to Tab (or click) past it to reach Title on every post.
//
// THE FIX (app.ts focusComposer): focus goes to Title when Author
// is already populated; it stays on Author only when Author is
// blank. Editing a post locks Author (readonly), so focus goes to
// Title there too — same branch, same reason.
//
// Three branches, all through the real UI except the blank-Author
// one: anonymous visitors get no "+ New post" button at all (the
// button only renders logged in, and the compose endpoint needs a
// login), so a blank Author cannot be reached by clicking — the
// harness reaches it by clearing the field and re-firing the real
// htmx:afterSwap the composer open fires, which runs the same
// focusComposer code. The edit branch clicks the seeded Welcome
// post's pencil.
//
// Run: node frontend/tests/board-author-focus.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-board-focus-"));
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
  const REAL_CHROME = join(
    homedir(),
    ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
  );
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const activeName = () => page.evaluate(() => document.activeElement?.getAttribute("name") || document.activeElement?.tagName);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // ---- Logged in, Author prefilled ("admin") -> Title ----
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await page.click('button[hx-get="/panels/board/compose"]');
  await page.waitForSelector("#composer form", { timeout: 10000 });
  await sleep(800);
  const authorVal = await page.evaluate(() => document.querySelector('#composer input[name="author"]')?.value);
  check("setup: Author is prefilled with the logged-in name", authorVal === "admin", `author=${authorVal}`);
  check("logged in: new-post composer focuses Title, not the prefilled Author",
    (await activeName()) === "title", `active=${await activeName()}`);

  // ---- Same composer, Author blanked -> Author ----
  // Anonymous cannot open the composer at all (no button, login
  // required), so the blank branch is reached by clearing the
  // field and re-firing the exact htmx:afterSwap the open fires —
  // the same focusComposer code, the same event, a blank Author.
  await page.evaluate(() => {
    const composer = document.querySelector("#composer");
    const author = composer.querySelector('input[name="author"]');
    author.value = "";
    document.dispatchEvent(new CustomEvent("htmx:afterSwap", { detail: { target: composer } }));
  });
  await sleep(300);
  check("blank Author: composer focuses Author so the name gets typed first",
    (await activeName()) === "author", `active=${await activeName()}`);

  // ---- Editing a post: Author readonly -> Title ----
  await page.evaluate(() => {
    document.querySelector('#composer [data-action="close-composer"]')?.click();
  });
  await sleep(500);
  await page.evaluate(() => {
    const btn = document.querySelector('#board-list [hx-get*="/panels/board/posts/"][hx-target="#composer"]')
      || document.querySelector('button[title="Edit this post"]');
    btn?.click();
  });
  await page.waitForSelector("#composer form", { timeout: 10000 });
  await sleep(800);
  const editAuthor = await page.evaluate(() => {
    const a = document.querySelector('#composer input[name="author"]');
    return { value: a?.value, readonly: a?.readOnly };
  });
  check("setup: editing locks Author (readonly)", editAuthor.readonly === true, JSON.stringify(editAuthor));
  check("editing: composer focuses Title (Author is locked)",
    (await activeName()) === "title", `active=${await activeName()}`);

  // ---- Logged out: no composer to open at all ----
  await page.evaluate(async () => { await fetch("/logout", { method: "POST" }); });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  const composeBtnAnon = await page.$('button[hx-get="/panels/board/compose"]');
  check("logged out: there is no '+ New post' button (nothing to mis-focus)",
    composeBtnAnon === null);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




