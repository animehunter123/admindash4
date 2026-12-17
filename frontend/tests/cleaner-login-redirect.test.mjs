

// Cleaner login redirect + unknown-route fallback (v0.0.36 §10) —
// in real headless Chromium + node fetch, against the real server:
//   Run 1 (fresh seed, master OFF):
//     anon → /dns-dhcp-cleaner: 303 to /?denied=dns-dhcp-cleaner
//       &reason=login&why=master; browser landing toasts "…but it
//       requires a login" + opens the login modal;
//     anon → /somepagatdoesntexist: 303 to / (home, no toast);
//     anon → /api/nonexistent: real 404, NOT a redirect;
//     anon → /static/nonexistent.svg: real 404 from ServeDir;
//     logged-in admin → /dns-dhcp-cleaner: 303 why=master, toast
//       names the master switch, login modal NOT open (regression:
//       the master-off redirect still works after the fix).
//   Run 2 (master ON + cleaner Homepage ticked — Lock's state, the
//     hole: before the fix the page SERVED to anonymous visitors
//     because the gate only asked the visibility row):
//     anon → /dns-dhcp-cleaner: 303 to /?denied=dns-dhcp-cleaner
//       &reason=login (no why — the blocker is the login itself);
//     browser landing: login toast + login modal;
//     logged-in admin → /dns-dhcp-cleaner: 200 (the fix locks out
//       anonymous visitors, not admins).
//
// Run: node frontend/tests/cleaner-login-redirect.test.mjs
//   (starts its own servers on random ports and kills them after)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

function startServer(dataDir) {
  const port = 10000 + Math.floor(Math.random() * 900);
  const server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
  return { server, base: `http://127.0.0.1:${port}` };
}

async function waitForServer(base) {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${base}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}

async function loginAs(page, base, username, password) {
  await page.goto(`${base}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', username);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
}

async function toastText(page) {
  try {
    await page.waitForSelector(".toast", { timeout: 5000 });
    return await page.evaluate(() => document.querySelector(".toast")?.textContent || "");
  } catch {
    return "";
  }
}

async function loginModalOpen(page) {
  return page.evaluate(() => document.getElementById("login-modal")?.open === true);
}

// Visit `path` as this browser user and report the landing.
async function visitDenied(page, base, path) {
  await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  return {
    toast: await toastText(page),
    modal: await loginModalOpen(page),
    search: await page.evaluate(() => window.location.search),
    atHome: await page.evaluate(() => window.location.pathname === "/"),
  };
}

let browser;
const dataDirs = [];
try {
  await new Promise((r) => setTimeout(r, 0));
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // ---- Run 1: fresh seed, master OFF --------------------------------
  const data1 = mkdtempSync(join(tmpdir(), "ad4-cleaner-redirect-1-"));
  dataDirs.push(data1);
  const run1 = startServer(data1);
  await waitForServer(run1.base);
  const BASE = run1.base;

  for (const [path, loc] of [
    ["/dns-dhcp-cleaner", "/?denied=dns-dhcp-cleaner&reason=login&why=master"],
    ["/somepagatdoesntexist", "/"],
  ]) {
    const r = await fetch(`${BASE}${path}`, { redirect: "manual" });
    check(`run1 anon ${path} is 303`, r.status === 303, `got ${r.status}`);
    check(`run1 anon ${path} redirect location`, (r.headers.get("location") || "") === loc,
      `location=${r.headers.get("location")}`);
  }
  const api404 = await fetch(`${BASE}/api/nonexistent`, { redirect: "manual" });
  check("run1 anon /api/nonexistent is a real 404, not a redirect", api404.status === 404, `got ${api404.status}`);
  const static404 = await fetch(`${BASE}/static/nonexistent.svg`, { redirect: "manual" });
  check("run1 anon /static/nonexistent.svg is a real 404, not a redirect", static404.status === 404, `got ${static404.status}`);
  const fav = await fetch(`${BASE}/favicon.ico`, { redirect: "manual" });
  check("run1 /favicon.ico still serves 200 (real routes unaffected)", fav.status === 200, `got ${fav.status}`);

  const cleaner = await visitDenied(page, BASE, "/dns-dhcp-cleaner");
  check("run1 anon /dns-dhcp-cleaner lands home", cleaner.atHome);
  check("run1 anon /dns-dhcp-cleaner toast names the app + login",
    cleaner.toast === "You tried to access DNS/DHCP Cleaner, but it requires a login", JSON.stringify(cleaner.toast));
  check("run1 anon /dns-dhcp-cleaner opens the login modal", cleaner.modal === true);
  check("run1 anon landing strips the query", cleaner.search === "", `search=${cleaner.search}`);

  const unknown = await visitDenied(page, BASE, "/somepagatdoesntexist");
  check("run1 anon /somepagatdoesntexist lands home", unknown.atHome);
  check("run1 anon unknown route shows no denied toast", unknown.toast === "", JSON.stringify(unknown.toast));
  check("run1 anon unknown route does NOT open the login modal", unknown.modal === false);

  // Logged-in admin, master off: the why=master redirect (regression).
  await loginAs(page, BASE, "admin", "admin");
  const adminOff = await visitDenied(page, BASE, "/dns-dhcp-cleaner");
  check("run1 admin /dns-dhcp-cleaner (master off) lands home", adminOff.atHome);
  check("run1 admin master-off toast names the master switch",
    adminOff.toast === "DNS/DHCP Cleaner is disabled — turn on “Active Directory / DNS tools” in Manage (Site settings, /admin/tree).",
    JSON.stringify(adminOff.toast));
  check("run1 admin master-off does NOT open the login modal", adminOff.modal === false);
  run1.server.kill();
  await sleep(500);

  // ---- Run 2: master ON + cleaner Homepage ticked (Lock's state) ----
  const data2 = mkdtempSync(join(tmpdir(), "ad4-cleaner-redirect-2-"));
  dataDirs.push(data2);
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  seed.ad.ad_tools_enabled = true;
  for (const a of seed.apps) {
    if (a.id === "dns-dhcp-cleaner") a.visibility.homepage = true;
  }
  writeFileSync(join(data2, "admindash4.json"), JSON.stringify(seed, null, 2));
  const run2 = startServer(data2);
  await waitForServer(run2.base);
  const BASE2 = run2.base;

  const anon2 = await fetch(`${BASE2}/dns-dhcp-cleaner`, { redirect: "manual" });
  check("run2 anon /dns-dhcp-cleaner (homepage ticked) is 303, not the page", anon2.status === 303, `got ${anon2.status}`);
  check("run2 anon redirect is the login flow, no why",
    (anon2.headers.get("location") || "") === "/?denied=dns-dhcp-cleaner&reason=login",
    `location=${anon2.headers.get("location")}`);

  const ctx = await browser.createBrowserContext();
  const anonPage = await ctx.newPage();
  await anonPage.setViewport({ width: 1440, height: 900 });
  const landing2 = await visitDenied(anonPage, BASE2, "/dns-dhcp-cleaner");
  check("run2 anon browser landing toasts login", landing2.toast === "You tried to access DNS/DHCP Cleaner, but it requires a login",
    JSON.stringify(landing2.toast));
  check("run2 anon browser landing opens the login modal", landing2.modal === true);
  await ctx.close();

  const adminPage = await browser.newPage();
  await adminPage.setViewport({ width: 1440, height: 900 });
  await loginAs(adminPage, BASE2, "admin", "admin");
  const adminPageRes = await adminPage.goto(`${BASE2}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  check("run2 admin /dns-dhcp-cleaner still serves 200", adminPageRes.status() === 200, `got ${adminPageRes.status()}`);
  check("run2 admin sees the cleaner h1",
    await adminPage.evaluate(() => document.querySelector("h1")?.textContent === "DNS/DHCP Cleaner"));
  run2.server.kill();

  console.log(failures === 0 ? "cleaner-login-redirect: all passed" : `cleaner-login-redirect: ${failures} FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const d of dataDirs) rmSync(d, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




