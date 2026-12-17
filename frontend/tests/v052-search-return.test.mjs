
// admindash4 v0.0.52 (item 5) — after opening a search result in
// a new tab, coming back to the admindash4 tab leaves the
// searchbox FOCUSED with the query fully SELECTED, on every
// activation path: Enter, mouse click, and middle-click.
//
// The v0.0.29 §2 backstop only re-SELECTED when the input already
// had focus. A mouse click on a result moves focus to the result
// anchor, so on return nothing ever focused the box again — the
// user came back to a dead keyboard. v0.0.52 arms a one-shot
// refocus on activation: on return (rAF tick / window focus /
// visibilitychange), if focus is free (body, the clicked anchor,
// or the box itself), no dialog is open, and the user has not
// taken over, the box is focused and its text selected.
//
// Control cases pinned here: an ordinary tab cycle with NO prior
// activation must not steal focus from another field, and a box
// the user closed with Escape stays closed and unfocused.
//
// Run: node frontend/tests/v052-search-return.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v052ret-"));
const PORT = 16000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Pre-seed two "Proxmox" results pointing at same-origin pages.
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  seed.tree.nodes = [
    { id: "px1", kind: "link", title: "Proxmox URL01", url: "/kanban", tags: [], children: [] },
    { id: "px2", kind: "link", title: "Proxmox URL02", url: "/board", tags: [], children: [] },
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

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  const searchState = () => page.evaluate(() => {
    const input = document.getElementById("q");
    const box = document.getElementById("results");
    const a = document.activeElement;
    const row = box?.querySelector(".res");
    const rr = row?.getBoundingClientRect();
    return {
      value: input.value,
      boxHidden: box.hidden,
      rowVisible: !!rr && rr.height > 0 && rr.width > 0,
      activeIsInput: a === input,
      activeDesc: a ? (a.id ? `#${a.id}` : `${a.tagName}.${a.className || ""}`) : "none",
      selStart: input.selectionStart,
      selEnd: input.selectionEnd,
      selText: box?.querySelector(".sel")?.textContent?.trim() ?? null,
      rowCount: box?.querySelectorAll(".res").length ?? 0,
    };
  });

  async function freshQuery() {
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
    await page.waitForFunction(
      () => !document.getElementById("results").hidden && document.querySelectorAll("#results .res").length >= 2,
      { timeout: 8000 },
    );
  }

  // Open a result in a new tab, close it, come back to this tab.
  async function openAndReturn(activate) {
    const targetPromise = new Promise((resolve) => browser.once("targetcreated", resolve));
    await activate();
    const target = await targetPromise;
    const popup = await target.page();
    await sleep(600);
    const url = popup?.url() ?? "";
    await popup?.close().catch(() => {});
    await page.bringToFront();
    await sleep(700);
    return url;
  }

  function checkReturned(label, s, wantSelText) {
    check(`${label}: results visible again on return`, !s.boxHidden && s.rowVisible, JSON.stringify(s));
    check(`${label}: searchbox focused on return`, s.activeIsInput, `active=${s.activeDesc}`);
    check(
      `${label}: query fully selected on return`,
      s.selStart === 0 && s.selEnd === s.value.length && s.value === "prox",
      `sel ${s.selStart}..${s.selEnd} value=${JSON.stringify(s.value)}`,
    );
    if (wantSelText) {
      check(`${label}: same row highlighted on return`, s.selText === wantSelText, `sel=${s.selText} was ${wantSelText}`);
    }
  }

  // ---------- keyboard path: ArrowDown + Enter ----------
  await freshQuery();
  await page.keyboard.press("ArrowDown");
  await sleep(150);
  const beforeKb = await searchState();
  check("keyboard: two results listed", beforeKb.rowCount >= 2, JSON.stringify(beforeKb));
  const kbUrl = await openAndReturn(() => page.keyboard.press("Enter"));
  check("keyboard: Enter opened the result in a new tab", kbUrl.endsWith("/board") || kbUrl.endsWith("/kanban"), kbUrl);
  // Row identity is NOT asserted here: opening URL02 bumps its
  // frequency, so the focus re-run re-ranks it first and the
  // restored row INDEX (the v0.0.27 convention) lands on the
  // other row. Item 5's hard requirements are focus + selection;
  // the dropdown must be open with a highlighted row.
  const afterKb = await searchState();
  checkReturned("keyboard", afterKb, null);
  check("keyboard: a result row is highlighted on return", !!afterKb.selText && afterKb.selText.includes("Proxmox"), `sel=${afterKb.selText} was ${beforeKb.selText}`);

  // ---------- mouse path: real click on the result row ----------
  await freshQuery();
  const beforeMouse = await searchState();
  const mouseUrl = await openAndReturn(() => page.click("#results .res"));
  check("mouse: click opened the result in a new tab", mouseUrl.endsWith("/kanban") || mouseUrl.endsWith("/board"), mouseUrl);
  const afterMouse = await searchState();
  checkReturned("mouse", afterMouse, beforeMouse.selText);
  // The selection must be real: typing now replaces the query.
  await page.keyboard.type("z");
  await sleep(200);
  const typed = await searchState();
  check("mouse: typing after return replaces the selected query", typed.value === "z", `value=${JSON.stringify(typed.value)}`);

  // ---------- middle-click path ----------
  await freshQuery();
  const midUrl = await openAndReturn(() => page.click("#results .res", { button: "middle" }));
  check("middle-click: opened the result in a new tab", midUrl.endsWith("/kanban") || midUrl.endsWith("/board"), midUrl);
  checkReturned("middle-click", await searchState(), null);

  // ---------- control: Escape-closed box stays closed ----------
  await freshQuery();
  await page.keyboard.press("Escape");
  await sleep(150);
  let s = await searchState();
  check("control setup: Escape closed the box", s.boxHidden, JSON.stringify(s));
  // Click away (blur to body), cycle tabs, come back.
  await page.mouse.click(700, 500);
  await sleep(200);
  const blank1 = await browser.newPage();
  await blank1.goto("about:blank");
  await page.bringToFront();
  await sleep(500);
  s = await searchState();
  check("control: Escape-closed box is not refocused after a tab cycle", !s.activeIsInput, `active=${s.activeDesc}`);
  check("control: Escape-closed box stays closed after a tab cycle", s.boxHidden, JSON.stringify(s));
  await blank1.close().catch(() => {});

  // ---------- control: no activation, focus in another field ----------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[name="site_title"]');
  await page.click('input[name="site_title"]');
  await page.keyboard.type("X", { delay: 10 });
  const blank2 = await browser.newPage();
  await blank2.goto("about:blank");
  await page.bringToFront();
  await sleep(500);
  const ctrl = await page.evaluate(() => ({
    activeIsTitle: document.activeElement === document.querySelector('input[name="site_title"]'),
    activeIsQ: document.activeElement === document.getElementById("q"),
  }));
  check("control: tab cycle without activation keeps focus in the Manage field", ctrl.activeIsTitle && !ctrl.activeIsQ, JSON.stringify(ctrl));
  await blank2.close().catch(() => {});
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "v052-search-return: all passed" : `v052-search-return: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


