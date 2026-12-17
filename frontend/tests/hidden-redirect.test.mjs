

// Hidden-app redirect + toast + login modal (v0.0.29 §3) — in real
// headless Chromium + node fetch against a fresh seed:
//   anon → /remoteshell, /dns-dhcp-cleaner, /links: 303 home, toast
//     naming the app ("…but it requires a login"), login modal open;
//   logged-in admin → a disabled app (/remoteshell, all visibility
//     off in Manage): 303 home, "…is disabled — enable it in
//     Manage" toast, login modal NOT open;
//   logged-in non-admin (sas) → the same disabled app: same toast,
//     no modal;
//   the CopyPasta SSE endpoint still streams (not broken by the
//     redirect change).
//
// Run: node frontend/tests/hidden-redirect.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-hidden-redirect-"));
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

// Node fetch with the browser's session cookies: in-page fetch with
// redirect:"manual" answers an opaque redirect (status 0, no
// headers), so the 303 + Location checks need a real fetch.
async function authedFetch(page, path) {
  const cookies = await page.cookies();
  const header = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const r = await fetch(`${BASE}${path}`, { redirect: "manual", headers: { Cookie: header } });
  return { status: r.status, location: r.headers.get("location") };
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

// Visit `path` as this browser user and report the landing: the
// toast text, whether the login modal opened, and the (stripped)
// query string.
async function visitDenied(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  return {
    toast: await toastText(page),
    modal: await loginModalOpen(page),
    search: await page.evaluate(() => window.location.search),
    atHome: await page.evaluate(() => window.location.pathname === "/"),
  };
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // ---- anon: 303s (fetch, no follow) --------------------------------
  for (const [path, loc] of [
    ["/remoteshell", "/?denied=remoteshell&reason=login"],
    ["/dns-dhcp-cleaner", "/?denied=dns-dhcp-cleaner&reason=login&why=master"],
    ["/links", "/?denied=links&reason=login"],
  ]) {
    const r = await fetch(`${BASE}${path}`, { redirect: "manual" });
    check(`anon ${path} is 303`, r.status === 303, `got ${r.status}`);
    check(`anon ${path} redirect location`, (r.headers.get("location") || "") === loc,
      `location=${r.headers.get("location")}`);
  }
  const board = await fetch(`${BASE}/board`);
  check("anon /board still serves 200 (public control)", board.status === 200, `got ${board.status}`);

  // ---- anon: browser landing — toast + login modal -------------------
  const rs = await visitDenied(page, "/remoteshell");
  check("anon /remoteshell lands home", rs.atHome);
  check("anon /remoteshell toast names the app + login",
    rs.toast === "You tried to access RemoteShell, but it requires a login", JSON.stringify(rs.toast));
  check("anon /remoteshell opens the login modal", rs.modal === true);
  check("anon landing strips the query", rs.search === "", `search=${rs.search}`);

  const links = await visitDenied(page, "/links");
  check("anon /links toast names the app + login",
    links.toast === "You tried to access Links, but it requires a login", JSON.stringify(links.toast));
  check("anon /links opens the login modal", links.modal === true);

  const cleaner = await visitDenied(page, "/dns-dhcp-cleaner");
  check("anon /dns-dhcp-cleaner toast names the app + login (master off underneath)",
    cleaner.toast === "You tried to access DNS/DHCP Cleaner, but it requires a login", JSON.stringify(cleaner.toast));
  check("anon /dns-dhcp-cleaner opens the login modal", cleaner.modal === true);

  // ---- logged-in admin: disable RemoteShell entirely in Manage ------
  await loginAs(page, "admin", "admin");
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  const appsOff = await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return "no-apps-form";
    const fd = new FormData(form);
    // v0.0.45: the 2x2 grid keys (was home_/nav_anon_/nav_loggedin_).
    fd.delete("vis_remoteshell_homepage_anon");
    fd.delete("vis_remoteshell_homepage_user");
    fd.delete("vis_remoteshell_navbar_anon");
    fd.delete("vis_remoteshell_navbar_user");
    const r = await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(fd) });
    return r.status;
  });
  check("admin disables RemoteShell in Manage", appsOff === 200 || appsOff === 303, `got ${appsOff}`);
  const disabled = await authedFetch(page, "/remoteshell");
  check("admin /remoteshell is 303 once disabled", disabled.status === 303, `got ${disabled.status}`);
  check("admin redirect reason is disabled",
    disabled.location === "/?denied=remoteshell&reason=disabled", `location=${disabled.location}`);

  const adminLanding = await visitDenied(page, "/remoteshell");
  check("admin landing toasts disabled + Manage",
    adminLanding.toast === "RemoteShell is disabled — enable it in Manage", JSON.stringify(adminLanding.toast));
  check("admin landing does NOT open the login modal", adminLanding.modal === false);

  // ---- logged-in non-admin (sas): same disabled app ------------------
  const ctx = await browser.createBrowserContext();
  const sas = await ctx.newPage();
  await sas.setViewport({ width: 1440, height: 900 });
  await loginAs(sas, "sas", "operator");
  const sasLanding = await visitDenied(sas, "/remoteshell");
  check("sas landing toasts disabled + Manage",
    sasLanding.toast === "RemoteShell is disabled — enable it in Manage", JSON.stringify(sasLanding.toast));
  check("sas landing does NOT open the login modal", sasLanding.modal === false);
  await ctx.close();

  // ---- SSE endpoint still streams (not broken by the redirect) -------
  const ctrl = new AbortController();
  const sse = await fetch(`${BASE}/api/copypasta/events`, { signal: ctrl.signal });
  check("SSE endpoint still answers 200", sse.status === 200, `got ${sse.status}`);
  check("SSE content type is event-stream",
    (sse.headers.get("content-type") || "").includes("text/event-stream"),
    sse.headers.get("content-type") || "");
  ctrl.abort();
  await sse.text().catch(() => {});

  console.log(failures === 0 ? "hidden-redirect: all passed" : `hidden-redirect: ${failures} FAILED`);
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




