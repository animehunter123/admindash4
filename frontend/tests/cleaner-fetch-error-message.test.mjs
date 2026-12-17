

// DNS/DHCP Cleaner — fetch failure messages (v0.0.31 item 4c).
// End-to-end in real headless Chromium against the TEST-ONLY fake
// WinRM executor (AD4_CLEANER_FAKE_WINRM=1) with the "bad-type"
// fixture (AD4_CLEANER_FAKE_FIXTURE=bad-type): one DHCP lease
// whose hostname is the NUMBER 42, not text — unparseable on
// purpose, the way a genuinely malformed export looks.
//
// What it covers:
//   * The API fetch DHCP fails with 400, and the message says
//     WHICH fetch (DHCP leases), WHAT failed (one DHCP lease,
//     record 5, IP 10.0.1.41, its hostname is not text) and what
//     to do (nothing was saved, retry, check the server log) —
//     with NO raw serde text ("invalid type", "expected a
//     string", "serde", line/column numbers) anywhere in it.
//   * The same message reaches the UI: the Fetch DHCP button's
//     status line + the persistent error banner show it, not the
//     old "Fetch DHCP failed: … could not parse the records
//     (invalid type: null, expected a string)".
//   * Fetch DNS still works in the same fixture (the failure is
//     DHCP-only), and nothing was saved: the baseline still has
//     no DHCP fetch, so the DHCP steps stay disabled with their
//     reason.
//
// Run: node frontend/tests/cleaner-fetch-error-message.test.mjs
//   (starts its own server on a random port and kills it)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { homedir } from "node:os";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-errmsg-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see dnsdhcp-cleaner.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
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
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1", AD4_CLEANER_FAKE_WINRM: "1", AD4_CLEANER_FAKE_FIXTURE: "bad-type" },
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

// A fetch-failure message must be plain words: which fetch, what
// failed (record + field), what to do — and no raw serde text.
function assertActionable(name, msg) {
  check(`${name} names the DHCP fetch`, msg.includes("DHCP"), msg.slice(0, 200));
  check(`${name} names the record kind (DHCP lease)`, msg.includes("DHCP lease"), msg.slice(0, 200));
  check(`${name} names the field (hostname)`, msg.includes("hostname"), msg.slice(0, 200));
  check(`${name} identifies the record (IP 10.0.1.41)`, msg.includes("10.0.1.41"), msg.slice(0, 200));
  check(`${name} says nothing was saved`, msg.includes("Nothing was saved"), msg.slice(0, 200));
  check(`${name} says what to do (retry / server log)`, msg.includes("Retry") && msg.includes("server log"), msg.slice(0, 200));
  for (const banned of ["invalid type", "expected a string", "serde", "could not parse the records"]) {
    check(`${name} shows no raw serde text (${banned})`, !msg.includes(banned), msg.slice(0, 200));
  }
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // --- login as admin + master flag + apps row (as in the main harness) ---
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  const masterOn = await page.evaluate(async () => {
    const form = document.querySelector("#manage-site-form");
    if (!form) return "no-site-form";
    form.querySelector('input[name="ad_tools_enabled"]').checked = true;
    const r = await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  });
  check("master flag on via Manage Site settings", masterOn === 200 || masterOn === 303, `got ${masterOn}`);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  const appsRowOn = await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return "no-apps-form";
    form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
    const r = await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  });
  check("cleaner navbar-logged-in box enables the page", appsRowOn === 200 || appsRowOn === 303, `got ${appsRowOn}`);
  const saved = await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    c.creds.use_ad_service_account = false;
    c.creds.username = "testadmin@example.local";
    c.creds.password = "draft-password-1";
    const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
    return s.ok;
  });
  check("override credentials save", saved);

  // --- API: fetch DHCP fails, fetch DNS works ----------------------
  const fetchDhcp = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/fetch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "dhcp" }),
    });
    return { ok: r.ok, status: r.status, body: await r.text() };
  });
  check("API fetch DHCP is a 400 (the malformed lease fails the fetch)", fetchDhcp.status === 400, `got ${fetchDhcp.status} ${fetchDhcp.body.slice(0, 160)}`);
  assertActionable("API fetch DHCP error", fetchDhcp.body);
  const fetchDns = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/fetch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "dns" }),
    });
    return { ok: r.ok, body: await r.json() };
  });
  check("API fetch DNS still works in the same fixture (8 A, 9 PTR)", fetchDns.ok && fetchDns.body.dns_a === 8 && fetchDns.body.ptr === 9, JSON.stringify(fetchDns.body));
  check("nothing was saved: the baseline still has no DHCP fetch", await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    return c.baseline.dhcp_fetched_at === "" && c.baseline.dns_fetched_at !== "";
  }));

  // --- UI: the Fetch DHCP button shows the same plain words -------
  await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ddc-fetch-dhcp", { timeout: 15000 });
  await page.click("#ddc-fetch-dhcp");
  await page.waitForFunction(
    () => document.querySelector(".ddc-error-banner"),
    { timeout: 30000 },
  );
  const bannerText = await page.evaluate(() => document.querySelector(".ddc-error-banner")?.textContent || "");
  assertActionable("UI error banner", bannerText);
  const statusText = await page.evaluate(() => document.querySelector("#ddc-fetch-dhcp-status")?.textContent || "");
  assertActionable("UI fetch status line", statusText);
  check("UI fetch status does not show the old raw-serde form", !statusText.includes("could not parse the records"), statusText.slice(0, 200));
  // The DHCP steps stay disabled: the failed fetch unlocked nothing.
  check("step 5 stays disabled after the failed DHCP fetch", await page.evaluate(() => document.querySelector("#ddc-run-5").disabled));
  check("step 5 reason still names fetched DHCP", await page.evaluate(() => (document.querySelector("#ddc-prereq-5")?.textContent || "").includes("fetched DHCP")));
  check("step 1 is enabled (its DNS fetch worked)", await page.evaluate(() => !document.querySelector("#ddc-run-1").disabled));

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  server.kill("SIGTERM");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




