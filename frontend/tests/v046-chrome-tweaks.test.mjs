
// admindash4 v0.0.46 (items 1 + 10) — the Button Board
// quick-toggle's icon and topbar placement.
//
// Item 1: the toggle reused the mode switch's near-twin glyph
// (layout-grid vs layout-dashboard). Both placements (topbar +
// sidebar head row) now use "layout-template" — a panel-of-blocks
// glyph that reads as a board and cannot be confused with the
// mode switch. The Button Board NAV ENTRY keeps layout-grid.
//
// Item 10: in the topbar the toggle moved from the right-hand
// cluster (beside the search box, where Figa found it annoying)
// to immediately BEFORE the #nav-toggle mode switch. Behaviour
// (localStorage-only flip, aria-pressed) is unchanged.
//
// Run: node frontend/tests/v046-chrome-tweaks.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v046chrome-"));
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
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  const useOf = (el) => el?.querySelector("use")?.getAttribute("href") ?? "";

  // --- Item 1: icons ----------------------------------------------
  const icons = await page.evaluate(() => {
    const use = (el) => el?.querySelector("use")?.getAttribute("href") ?? "";
    return {
      sidebarToggle: use(document.querySelector(".side-bb-toggle")),
      sideAppEntry: use(document.querySelector('.side-apps .app-item a[href="/buttonboard"]')),
    };
  });
  check("sidebar BB toggle uses layout-template", icons.sidebarToggle.endsWith("#layout-template"), icons.sidebarToggle);
  check("Button Board sidebar ENTRY still uses layout-grid", icons.sideAppEntry.endsWith("#layout-grid"), icons.sideAppEntry);

  // Switch to top mode for the live topbar checks.
  await page.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(800);
  const top = await page.evaluate(() => {
    const use = (el) => el?.querySelector("use")?.getAttribute("href") ?? "";
    const toggle = document.querySelector("header.topbar .bb-local-toggle");
    return {
      toggleIcon: use(toggle),
      appEntry: use(document.querySelector('.topnav-apps .app-item a[href="/buttonboard"]')),
      // Item 10: the toggle's next ELEMENT sibling is the mode switch.
      nextIsModeSwitch: toggle?.nextElementSibling?.id === "nav-toggle",
      pressed: toggle?.getAttribute("aria-pressed"),
    };
  });
  check("topbar BB toggle uses layout-template", top.toggleIcon.endsWith("#layout-template"), top.toggleIcon);
  check("Button Board topnav ENTRY still uses layout-grid", top.appEntry.endsWith("#layout-grid"), top.appEntry);
  check("item 10: BB toggle immediately precedes the mode switch", top.nextIsModeSwitch === true);

  // --- The toggle still works from its new home --------------------
  const beforeState = await page.evaluate(() => ({
    pressed: document.querySelector("header.topbar .bb-local-toggle")?.getAttribute("aria-pressed"),
    stored: localStorage.getItem("ad4_bb_local"),
    panelVisible: !!document.querySelector("[data-bb-panel]") && !document.querySelector("[data-bb-panel]")?.hidden,
  }));
  await page.click("header.topbar .bb-local-toggle");
  await sleep(500);
  const afterState = await page.evaluate(() => ({
    pressed: document.querySelector("header.topbar .bb-local-toggle")?.getAttribute("aria-pressed"),
    stored: localStorage.getItem("ad4_bb_local"),
  }));
  check("toggle flips aria-pressed from its new home", beforeState.pressed !== afterState.pressed,
    `${beforeState.pressed} -> ${afterState.pressed}`);
  check("toggle writes the per-browser localStorage key", afterState.stored === "0" || afterState.stored === "1",
    `ad4_bb_local=${afterState.stored}`);
  // And back (leave the browser as found).
  await page.click("header.topbar .bb-local-toggle");
  await sleep(400);
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


