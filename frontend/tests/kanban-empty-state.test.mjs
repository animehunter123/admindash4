
// admindash4 v0.0.42 — Figa's exact kanban repro, driven through
// the real UI: delete ALL boards, then create a board from the
// "No boards yet" empty state. On v0.0.41 the browser navigated
// to /kanban/boards and showed an unstyled white page (giant raw
// SVG icons) because page() rendered the empty state WITHOUT
// the #kanban-board wrapper, so kanban.ts's initKanban early-
// returned and never bound the New-board submit handler — the
// form did a plain POST navigation onto the fragment response.
//
// Asserts after the fix:
//   * the empty state renders INSIDE #kanban-board,
//   * creating "test01" from it lands on the STYLED /kanban page
//     (kanban CSS actually applied, board tab present) with NO
//     manual reload and the URL is /kanban…, never /kanban/boards,
//   * the board is in the data file.
//
// Run: node frontend/tests/kanban-empty-state.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-kanban-empty-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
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
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/kanban`, { waitUntil: "networkidle0" });

  // Delete every board through the real subnav Delete button +
  // its EUConfirm, exactly like a user would.
  for (let i = 0; i < 12; i++) {
    const btn = await page.$("button[data-kanban-delete-board]");
    if (!btn) break;
    await btn.click();
    await page.waitForFunction(
      () => document.getElementById("confirm-modal")?.open === true,
      { timeout: 5000 },
    ).catch(() => {});
    const open = await page.evaluate(() => document.getElementById("confirm-modal")?.open === true);
    check(`delete board #${i + 1}: confirm modal asked`, open);
    if (!open) break;
    await page.evaluate(() => document.getElementById("confirm-ok").click());
    await sleep(900);
  }
  const emptyText = await page.evaluate(() => document.querySelector("main")?.textContent ?? "");
  check("empty state reached (No boards yet)", emptyText.includes("No boards yet"));
  // The form itself lives in the subnav toolbar; what the fix
  // guarantees is that #kanban-board EXISTS on the empty page —
  // initKanban() early-returns without it, and every board
  // handler (including the New-board submit) binds inside it.
  const wrapped = await page.evaluate(() => ({
    wrapper: !!document.getElementById("kanban-board"),
    form: !!document.querySelector("form[data-kanban-new-board]"),
  }));
  check("#kanban-board wrapper exists on the empty page (initKanban can bind)", wrapped.wrapper);
  check("the New board form is present", wrapped.form);
  check("data file has zero boards", (readData().kanban?.boards ?? []).length === 0,
    `boards=${readData().kanban?.boards?.length}`);

  // Create "test01" from the empty-state form, real typing + click.
  await page.type("form[data-kanban-new-board] input[name='title']", "test01");
  await page.click("form[data-kanban-new-board] button[type='submit']");
  // kanban.ts's flow ends in a client navigation to /kanban?board=…
  await page.waitForFunction(
    () => window.location.pathname === "/kanban" && document.body.textContent.includes("test01"),
    { timeout: 10000 },
  ).catch(() => {});
  await sleep(600);
  const url = page.url();
  check("URL is /kanban (not /kanban/boards)", new URL(url).pathname === "/kanban", url);
  const styled = await page.evaluate(() => {
    const sub = document.querySelector(".kanban-subnav");
    const tab = [...document.querySelectorAll("a, button")].find((a) => a.textContent.trim() === "test01");
    return {
      tab: !!tab,
      // kanban.css makes the subnav a flex floater; unstyled it
      // would be a plain block — the white-page symptom.
      subnavDisplay: sub ? getComputedStyle(sub).display : null,
      bodyFont: getComputedStyle(document.body).fontFamily.length > 0,
    };
  });
  check("the test01 board tab is shown", styled.tab);
  check("the page is styled (kanban subnav is flex, not raw block)", styled.subnavDisplay === "flex", `display=${styled.subnavDisplay}`);
  const boards = readData().kanban?.boards ?? [];
  check("test01 is in the data file", boards.length === 1 && boards[0].title === "test01",
    boards.map((b) => b.title).join(","));
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(400);
}
console.log(failures === 0 ? "kanban-empty-state: all passed" : `kanban-empty-state: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


