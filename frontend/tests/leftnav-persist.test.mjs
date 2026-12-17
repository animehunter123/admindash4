

// Left-nav persistence (§17, v0.0.27): in left-nav mode the
// sidebar's chevron-collapsed state and the Bookmarks /
// Administrative / My Bookmarks trees' open state survive a reload
// (localStorage eu_sidebar_collapsed + eu_sidebar_open).
//
// This also covers the v0.0.9 regression: the collapsed rail used
// to silently re-expand on navigation for left-default installs,
// because the collapse was only restored when a STORED nav choice
// differed from the server default. The harness forces left mode
// via the stored nav choice and then reloads with NO stored-choice
// change — the collapse must still come back.
//
// Run: node frontend/tests/leftnav-persist.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-leftnav-persist-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let browser;
try {
  await waitForServer();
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

  // Force left mode via the stored nav choice, then reload.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside.sidebar, #sidebar");

  const navState = () =>
    page.evaluate(() => {
      const tree = (label) => {
        const d = [...document.querySelectorAll(".sidebar details, .side-nav details")].find(
          (x) => (x.querySelector("summary")?.textContent || "").trim().startsWith(label),
        );
        return d ? d.open : null;
      };
      return {
        leftMode: document.body.classList.contains("nav-left"),
        collapsed: document.body.classList.contains("sidebar-collapsed"),
        bookmarks: tree("Bookmarks"),
        administrative: tree("Administrative"),
        myBookmarks: tree("My Bookmarks"),
        storedCollapsed: localStorage.getItem("eu_sidebar_collapsed"),
        storedOpen: localStorage.getItem("eu_sidebar_open"),
      };
    });
  async function setTree(label, wantOpen) {
    await page.evaluate((l, want) => {
      const d = [...document.querySelectorAll(".sidebar details, .side-nav details")].find(
        (x) => (x.querySelector("summary")?.textContent || "").trim().startsWith(l),
      );
      if (d && d.open !== want) d.querySelector("summary").click();
    }, label, wantOpen);
    await sleep(300);
  }
  async function setCollapsed(want) {
    const st = await navState();
    if (st.collapsed === want) return;
    // The collapse control is the chevron button in the sidebar head
    // (button.side-collapse, data-action=toggle-sidebar-collapse) —
    // NOT #nav-toggle, which switches the nav POSITION (top ↔ left).
    await page.click("#sidebar .side-collapse");
    await sleep(300);
  }
  async function reload() {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("aside.sidebar, #sidebar");
    await sleep(400);
  }

  const initial = await navState();
  console.log("initial:", JSON.stringify(initial));
  check("left mode is active", initial.leftMode === true, `leftMode=${initial.leftMode}`);
  check("Bookmarks starts open (server default)", initial.bookmarks === true, `bookmarks=${initial.bookmarks}`);
  // v0.0.34 §7: the Administrative tree starts CLOSED by default
  // (it used to be open); it opens only when the user clicks it.
  check("Administrative starts closed (v0.0.34 default)", initial.administrative === false, `administrative=${initial.administrative}`);

  // (a) Collapse the sidebar AND collapse Bookmarks, then reload:
  // both must come back.
  await setCollapsed(true);
  await setTree("Bookmarks", false);
  const beforeA = await navState();
  console.log("before reload (a):", JSON.stringify(beforeA));
  check("a sidebar collapsed before reload", beforeA.collapsed === true);
  check("a Bookmarks collapsed before reload", beforeA.bookmarks === false);
  check("a Administrative still closed before reload", beforeA.administrative === false);
  await reload();
  const afterA = await navState();
  console.log("after reload (a):", JSON.stringify(afterA));
  check("a sidebar collapse restored after reload", afterA.collapsed === true,
    `collapsed=${afterA.collapsed} stored=${afterA.storedCollapsed}`);
  check("a Bookmarks stays collapsed after reload", afterA.bookmarks === false,
    `bookmarks=${afterA.bookmarks} storedOpen=${afterA.storedOpen}`);
  check("a Administrative stays closed after reload", afterA.administrative === false,
    `administrative=${afterA.administrative}`);

  // (b) Expand everything, reload: the expanded state comes back too.
  // v0.0.34 §7: opening Administrative by clicking it is a user
  // choice, so it must survive a reload even though it starts closed.
  await setCollapsed(false);
  await setTree("Bookmarks", true);
  await setTree("Administrative", true);
  const beforeB = await navState();
  check("b sidebar expanded before reload", beforeB.collapsed === false);
  check("b Bookmarks open before reload", beforeB.bookmarks === true);
  check("b Administrative open before reload (user opened it)", beforeB.administrative === true);
  await reload();
  const afterB = await navState();
  console.log("after reload (b):", JSON.stringify(afterB));
  check("b sidebar expansion restored after reload", afterB.collapsed === false,
    `collapsed=${afterB.collapsed}`);
  check("b Bookmarks stays open after reload", afterB.bookmarks === true,
    `bookmarks=${afterB.bookmarks}`);
  check("b Administrative stays open after reload (user choice)", afterB.administrative === true,
    `administrative=${afterB.administrative}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "leftnav-persist: all passed" : `leftnav-persist: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




