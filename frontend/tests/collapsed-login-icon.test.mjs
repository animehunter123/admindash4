

// Collapsed-rail login icon (v0.0.29 §7) — in real headless
// Chromium against a fresh seed, left-nav mode:
//   logged out, desktop collapsed rail: the log-in icon is present
//     in .side-user, on the same vertical centre line as the other
//     rail icons (spread ≤ 2px), clickable, and opens the login
//     modal; exactly one login affordance in the sidebar;
//   logged in, desktop collapsed rail: NO second login icon — the
//     user chip collapsed to its 40px avatar, on-axis, and clicking
//     it opens the account menu;
//   mobile rail (390px): the same, logged out and logged in;
//   expanded rail sanity: the Login button shows its "Login" label
//     again, the chip shows the name.
// The rail's tree behaviour (lists hidden, state + scroll restored)
// stays covered by collapsed-sidebar.test.mjs.
//
// Run: node frontend/tests/collapsed-login-icon.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-collapsed-login-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// Real Chrome from the puppeteer cache — see search-backnav.test.mjs:
// the hatch-chromium-sandbox wrapper's Chromium has no network and
// cannot reach a localhost server.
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

async function loginAs(page, username, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', username);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
}

// Left mode + collapsed rail, then home. The stored keys are what
// app.ts reads on load (see initSidebarMemory / applyNavPosition).
async function loadCollapsedRail(page) {
  // localStorage needs a real document first (about:blank denies it).
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    localStorage.setItem("ad4_nav_position", "left");
    localStorage.setItem("eu_sidebar_collapsed", "1");
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside.sidebar, #sidebar");
  await sleep(400);
}

// X-centres of the rail's icons: Home, collapse chevron, tree
// headers, and the .side-user entry (login icon, or avatar when
// logged in). All must sit on one straight vertical line.
async function railCentres(page) {
  return page.evaluate(() => {
    const centre = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      return Math.round((r.left + r.right) / 2);
    };
    const visible = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
    };
    // The clickable boxes (40px each), not the glyphs inside them:
    // the brand link is an <img>, not an .ic, so its box is the
    // measurable thing. Same for the collapse button + login link.
    const loginIcon = document.querySelector(".sidebar .side-user a[data-action='open-login']");
    const avatar = document.querySelector(".sidebar .side-user .user-chip .avatar");
    const headIcons = [...document.querySelectorAll(".sidebar details.side-bookmarks > summary.side-bookmarks-head .ic")]
      .filter(visible).map(centre);
    return {
      collapsed: document.body.classList.contains("sidebar-collapsed"),
      leftMode: document.body.classList.contains("nav-left"),
      home: centre(document.querySelector(".sidebar .side-head .side-home")),
      collapse: centre(document.querySelector(".sidebar .side-head .side-collapse")),
      treeHeads: headIcons,
      loginIcon: centre(loginIcon),
      loginVisible: visible(document.querySelector(".sidebar .side-user a[data-action='open-login']")),
      avatar: centre(avatar),
      avatarVisible: visible(document.querySelector(".sidebar .side-user .user-chip")),
      loginLinks: document.querySelectorAll(".sidebar .side-user a[href='/login']").length,
      openLoginControls: document.querySelectorAll("#sidebar [data-action='open-login']").length,
      userMenus: document.querySelectorAll(".sidebar .side-user .user-menu").length,
      listsHidden: [...document.querySelectorAll(".sidebar .side-bookmarks-list")]
        .every((el) => getComputedStyle(el).display === "none"),
    };
  });
}

function spread(values) {
  const xs = values.filter((v) => typeof v === "number");
  return xs.length ? Math.max(...xs) - Math.min(...xs) : -1;
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // ---- logged out, desktop collapsed rail ---------------------------
  await loadCollapsedRail(page);
  const out = await railCentres(page);
  console.log("logged-out rail:", JSON.stringify(out));
  check("logged out: left mode + collapsed rail", out.leftMode && out.collapsed);
  check("logged out: login icon present + visible in .side-user",
    out.loginVisible === true && typeof out.loginIcon === "number");
  check("logged out: exactly one login affordance in the sidebar",
    out.loginLinks === 1 && out.openLoginControls === 1, `links=${out.loginLinks} controls=${out.openLoginControls}`);
  check("logged out: login icon on-axis with the rail (spread ≤ 2px)",
    spread([out.home, out.collapse, ...out.treeHeads, out.loginIcon]) <= 2,
    `home=${out.home} collapse=${out.collapse} heads=${JSON.stringify(out.treeHeads)} login=${out.loginIcon}`);
  check("logged out: trees still show closed in the rail", out.listsHidden === true);
  await page.click(".sidebar .side-user a[data-action='open-login']");
  await sleep(500);
  check("logged out: clicking the rail login icon opens the login modal",
    await page.evaluate(() => document.getElementById("login-modal")?.open === true));
  // Close it again (Esc) so the next checks start clean.
  await page.keyboard.press("Escape");
  await sleep(300);

  // ---- logged in, desktop collapsed rail ----------------------------
  await loginAs(page, "admin", "admin");
  await loadCollapsedRail(page);
  const inState = await railCentres(page);
  console.log("logged-in rail:", JSON.stringify(inState));
  check("logged in: left mode + collapsed rail", inState.leftMode && inState.collapsed);
  check("logged in: NO login link in the rail (no second login icon)", inState.loginLinks === 0);
  check("logged in: one account affordance (the user chip)", inState.userMenus === 1);
  check("logged in: avatar present + visible in .side-user",
    inState.avatarVisible === true && typeof inState.avatar === "number");
  check("logged in: avatar on-axis with the rail (spread ≤ 2px)",
    spread([inState.home, inState.collapse, ...inState.treeHeads, inState.avatar]) <= 2,
    `home=${inState.home} collapse=${inState.collapse} heads=${JSON.stringify(inState.treeHeads)} avatar=${inState.avatar}`);
  await page.click(".sidebar .side-user .user-chip");
  await sleep(400);
  check("logged in: clicking the rail avatar opens the account menu",
    await page.evaluate(() => {
      const menu = document.querySelector(".sidebar .side-user .user-menu");
      const body = document.querySelector(".sidebar .side-user .user-menu-body");
      if (!menu || !body) return false;
      const r = body.getBoundingClientRect();
      return menu.open === true && r.width > 0 && r.height > 0;
    }));

  // ---- expanded rail sanity (logged in) ------------------------------
  await page.click("#sidebar .side-collapse");
  await sleep(400);
  const expanded = await page.evaluate(() => {
    const chip = document.querySelector(".sidebar .side-user .user-chip");
    const who = chip?.querySelector(".who");
    const r = who?.getBoundingClientRect();
    return {
      collapsed: document.body.classList.contains("sidebar-collapsed"),
      whoVisible: !!who && !!r && r.width > 0 && getComputedStyle(who).display !== "none",
      whoText: who?.textContent.trim(),
    };
  });
  check("expanded: rail expands again", expanded.collapsed === false);
  check("expanded: chip shows the username again", expanded.whoVisible && expanded.whoText === "admin",
    JSON.stringify(expanded));

  // ---- mobile rail (390px) -------------------------------------------
  const ctx = await browser.createBrowserContext();
  const mob = await ctx.newPage();
  await mob.setViewport({ width: 390, height: 844 });
  // Logged out on mobile: the rail is permanent (no collapse class).
  await mob.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await mob.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await mob.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await mob.waitForSelector("aside.sidebar, #sidebar");
  await sleep(400);
  const mobOut = await railCentres(mob);
  console.log("mobile logged-out rail:", JSON.stringify(mobOut));
  check("mobile logged out: login icon present + visible",
    mobOut.loginVisible === true && typeof mobOut.loginIcon === "number");
  // Mobile tree headers show their icon + chevron as a pair (the
  // chevron is the open/closed state — pre-existing, not this
  // item's rail), so the axis check here is the login box against
  // the collapse chevron, the rail's centre marker.
  check("mobile logged out: login icon on-axis (≤ 2px from the collapse chevron)",
    Math.abs((mobOut.loginIcon ?? -99) - (mobOut.collapse ?? -99)) <= 2,
    `collapse=${mobOut.collapse} login=${mobOut.loginIcon}`);
  await mob.click(".sidebar .side-user a[data-action='open-login']");
  await sleep(500);
  check("mobile logged out: clicking the login icon opens the login modal",
    await mob.evaluate(() => document.getElementById("login-modal")?.open === true));
  await mob.keyboard.press("Escape");
  await sleep(300);

  await loginAs(mob, "admin", "admin");
  await mob.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await mob.waitForSelector("aside.sidebar, #sidebar");
  await sleep(400);
  const mobIn = await railCentres(mob);
  console.log("mobile logged-in rail:", JSON.stringify(mobIn));
  check("mobile logged in: NO login link in the rail", mobIn.loginLinks === 0);
  check("mobile logged in: avatar present + visible",
    mobIn.avatarVisible === true && typeof mobIn.avatar === "number");
  check("mobile logged in: avatar on-axis (≤ 2px from the collapse chevron)",
    Math.abs((mobIn.avatar ?? -99) - (mobIn.collapse ?? -99)) <= 2,
    `collapse=${mobIn.collapse} avatar=${mobIn.avatar}`);
  await mob.click(".sidebar .side-user .user-chip");
  await sleep(400);
  check("mobile logged in: clicking the avatar opens the account menu",
    await mob.evaluate(() => {
      const menu = document.querySelector(".sidebar .side-user .user-menu");
      return !!menu && menu.open === true;
    }));
  await ctx.close();

  console.log(failures === 0 ? "collapsed-login-icon: all passed" : `collapsed-login-icon: ${failures} FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




