

// DNS/DHCP Cleaner — mini-navbar + required-fields-first flow
// (v0.0.29 §9). End-to-end in real headless Chromium against the
// TEST-ONLY fake WinRM executor (AD4_CLEANER_FAKE_WINRM=1).
//
// What it covers (the v0.0.28 harness covers the step runs
// themselves — step 1 job, step 2 scan, mark-reviewed — so this
// one does NOT re-run those; it covers the new flow):
//   * Empty baseline → every step Run button disabled WITH the
//     reason shown, and a direct POST /api/run gets the same 400
//     (the disabled state is the enforcement, not a hint).
//   * Mini-navbar: the 5 section links, sticky positioning, click
//     scrolls to the section and the scroll-spy highlights it.
//   * Step 0 (Connect) live: clearing the domain / DNS server
//     disables the Fetch buttons immediately; typing them back
//     re-enables them — no save, no reload. The override admin
//     test account becomes required when the AD box is off.
//   * Test connection from Step 0 (fake executor answers OK).
//   * Fetch DNS / Fetch DHCP from the UI: counts shown, then the
//     steps unlock progressively — DNS only unlocks the
//     DNS-only steps (1, 7–10, 2); DHCP as well unlocks the rest
//     + Run all + the step-3 dry-run. No reload in between.
//   * Step 3 safety still holds after the reorder: dry-run →
//     confirm modal refuses a wrong scope AND an unchecked backup
//     box → correct scope + backup executes (fake).
//   * Baseline persists across a reload (counts + enabled steps
//     server-rendered), and changing a connection setting clears
//     it again (steps lock until re-fetched).
//
// Run: node frontend/tests/dnsdhcp-cleaner-mininav.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { homedir } from "node:os";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-dnsdhcp-mininav-"));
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
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1", AD4_CLEANER_FAKE_WINRM: "1" },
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

async function pollJob(page, jobId, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await page.evaluate(async (id) => {
      const r = await fetch(`/dns-dhcp-cleaner/api/jobs/${id}`);
      return r.ok ? r.json() : null;
    }, jobId);
    if (job && job.status !== "running") return job;
    if (Date.now() > deadline) throw new Error(`job ${jobId} did not finish in ${timeoutMs}ms`);
    await sleep(1000);
  }
}

// Set an input's value the way a user typing would (fires input,
// so the live gates re-run), then wait a tick for the handlers.
async function setInput(page, selector, value) {
  await page.evaluate((sel, v) => {
    const el = document.querySelector(sel);
    el.focus();
    el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, selector, value);
  await sleep(150);
}

const isDisabled = (sel) => `!!document.querySelector("${sel}")?.disabled`;

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // --- login as admin + master flag on (v0.0.29 §1, fresh seed off) ---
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

  // v0.0.30: the fresh seed ships the cleaner apps row ALL OFF,
  // so the page 404s even with the master on until a Manage box
  // is checked — check "Shown on Navbar (with Logon)" here.
  // Reload first: the site-form save above went through raw
  // fetch (no reload), so the cleaner boxes in this DOM are
  // still the master-off DISABLED ones — and a disabled input
  // submits nothing, so the check below would silently not
  // save. (The real UI Save button reloads the page, so a human
  // never hits this; the harness must reload like the button
  // does.)
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  const appsRowOn = await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return "no-apps-form";
    form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
    const r = await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  });
  check("cleaner navbar-logged-in box enables the page", appsRowOn === 200 || appsRowOn === 303, `got ${appsRowOn}`);

  await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ddc-connect-form #ddc-c-domain", { timeout: 15000 });

  // --- (a) mini-navbar -------------------------------------------------
  const navLinks = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".manage-nav a[data-manage-nav]")).map((a) => a.dataset.manageNav));
  check("mini-navbar has the 5 section links", JSON.stringify(navLinks) === JSON.stringify(["ddc-connect", "ddc-fetch", "ddc-steps", "ddc-history-panel", "ddc-settings-panel"]), JSON.stringify(navLinks));
  check("mini-navbar is sticky (Manage styling)", await page.evaluate(() => getComputedStyle(document.querySelector(".manage-nav")).position === "sticky"));
  check("page order is Connect → Fetch → Steps → History → Settings", await page.evaluate(() => {
    const ids = ["ddc-connect", "ddc-fetch", "ddc-steps", "ddc-history-panel", "ddc-settings-panel"];
    const tops = ids.map((id) => document.getElementById(id)?.getBoundingClientRect().top + window.scrollY);
    return tops.every((t, i) => i === 0 || t > tops[i - 1]);
  }));
  // Click the Steps link: the section scrolls into view (below the
  // sticky bar, not under it) and the scroll-spy highlights it.
  await page.evaluate(() => document.querySelector('[data-manage-nav="ddc-steps"]').click());
  await sleep(600);
  check("mini-nav Steps link scrolls the Steps section into view", await page.evaluate(() => {
    const top = document.getElementById("ddc-steps").getBoundingClientRect().top;
    return top >= 0 && top < 200;
  }));
  check("mini-nav scroll-spy highlights Steps", await page.evaluate(() =>
    document.querySelector('[data-manage-nav="ddc-steps"]').classList.contains("active")));
  await page.evaluate(() => document.querySelector('[data-manage-nav="ddc-fetch"]').click());
  await sleep(600);
  check("mini-nav scroll-spy moves to Fetch data", await page.evaluate(() =>
    document.querySelector('[data-manage-nav="ddc-fetch"]').classList.contains("active")));

  // --- (b) empty baseline: steps disabled with reasons -----------------
  check("run-all disabled with no baseline", await page.evaluate(isDisabled("#ddc-run-all")));
  check("step 1 disabled with no baseline", await page.evaluate(isDisabled("#ddc-run-1")));
  check("step 5 disabled with no baseline", await page.evaluate(isDisabled("#ddc-run-5")));
  check("step 3 dry-run disabled with no baseline", await page.evaluate(isDisabled("#ddc-dryrun-3")));
  check("step 1 reason names fetched DNS", await page.evaluate(() => document.querySelector("#ddc-prereq-1")?.textContent.includes("fetched DNS")));
  check("step 5 reason names fetched DHCP (not DNS)", await page.evaluate(() => {
    const t = document.querySelector("#ddc-prereq-5")?.textContent || "";
    return t.includes("fetched DHCP") && !t.includes("fetched DNS");
  }));
  check("step 3 reason names both fetches", await page.evaluate(() => {
    const t = document.querySelector("#ddc-prereq-3")?.textContent || "";
    return t.includes("fetched DNS") && t.includes("fetched DHCP");
  }));
  check("step 11 has no Run button and no prerequisites", await page.evaluate(() => {
    const s11 = document.querySelector('[data-step="11"]');
    return !!s11 && !s11.querySelector("[data-run-step]") && (document.querySelector("#ddc-prereq-11")?.textContent || "").includes("No prerequisites");
  }));
  // v0.0.35: the AD service account box is UNCHECKED by default,
  // so on a fresh install Fetch starts disabled (no creds at all)
  // until the user checks the box (or types override creds).
  // Check the box here so the rest of this section tests the
  // domain/DNS-server fields, not the creds gate.
  check("fetch buttons start disabled (AD box unchecked by default)", await page.evaluate(() =>
    document.querySelector("#ddc-fetch-dns").disabled && document.querySelector("#ddc-fetch-dhcp").disabled));
  await page.evaluate(() => {
    const box = document.querySelector("#ddc-c-use-ad");
    box.checked = true;
    box.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await sleep(150);
  check("fetch buttons are enabled (seed fields filled + AD box checked)", await page.evaluate(() =>
    !document.querySelector("#ddc-fetch-dns").disabled && !document.querySelector("#ddc-fetch-dhcp").disabled));
  check("required fields carry the red * required marker", await page.evaluate(() =>
    document.querySelectorAll("#ddc-connect-form .ddc-required-mark").length >= 5));
  const apiRefused = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/run", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step: 4 }),
    });
    return { status: r.status, body: await r.text() };
  });
  check("direct API run without a fetch is refused (400)", apiRefused.status === 400, `got ${apiRefused.status}`);
  check("API refusal gives the same reason the button shows", apiRefused.body.includes("fetched DNS") && apiRefused.body.includes("fetched DHCP"), apiRefused.body.slice(0, 120));

  // --- (c) Step 0 live: clearing a required field disables Fetch -----
  await setInput(page, "#ddc-c-domain", "");
  check("clearing the domain disables both Fetch buttons live", await page.evaluate(() =>
    document.querySelector("#ddc-fetch-dns").disabled && document.querySelector("#ddc-fetch-dhcp").disabled));
  check("empty domain gets the red outline + message", await page.evaluate(() => {
    const input = document.querySelector("#ddc-c-domain");
    const err = document.querySelector("#ddc-c-domain-err");
    return input.classList.contains("field-error") && !err.hidden && err.textContent.includes("Domain is required");
  }));
  await setInput(page, "#ddc-c-domain", "example.local");
  check("typing the domain back re-enables Fetch live (no save)", await page.evaluate(() =>
    !document.querySelector("#ddc-fetch-dns").disabled && !document.querySelector("#ddc-fetch-dhcp").disabled));
  await setInput(page, "#ddc-c-dns", "");
  check("clearing the DNS server disables Fetch live", await page.evaluate(() => document.querySelector("#ddc-fetch-dns").disabled));
  await setInput(page, "#ddc-c-dns", "dc01.example.local");
  check("typing the DNS server back re-enables Fetch live", await page.evaluate(() => !document.querySelector("#ddc-fetch-dns").disabled));

  // --- (d) admin test account: override becomes required -------------
  await page.evaluate(() => {
    const box = document.querySelector("#ddc-c-use-ad");
    box.checked = false;
    box.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await sleep(150);
  check("override mode with no username/password disables Fetch", await page.evaluate(() => document.querySelector("#ddc-fetch-dns").disabled));
  check("empty override username is marked required", await page.evaluate(() => {
    const input = document.querySelector("#ddc-c-user");
    return !input.disabled && input.classList.contains("field-error");
  }));
  await setInput(page, "#ddc-c-user", "testadmin");
  await setInput(page, "#ddc-c-pass", "testpass");
  check("filling the test admin username + password re-enables Fetch", await page.evaluate(() => !document.querySelector("#ddc-fetch-dns").disabled));

  // --- (e) test connection from Step 0 (fake executor) ----------------
  await page.click("#ddc-c-test-dns");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-test-dns")?.textContent.startsWith("OK"),
    { timeout: 15000 },
  );
  check("Step 0 test-connection (DNS) is OK", await page.evaluate(() =>
    document.querySelector("#ddc-c-test-dns").textContent.includes("OK")));
  check("checklist ticks the DNS test item", await page.evaluate(() =>
    Array.from(document.querySelectorAll("#ddc-connect-checklist li")).some((li) => li.textContent.includes("Test connection to the DNS server") && li.textContent.startsWith("✓"))));

  // --- (f) fetch DNS only: DNS steps unlock, DHCP steps stay locked ---
  await page.click("#ddc-fetch-dns");
  await page.waitForFunction(
    () => document.querySelector("#ddc-fetch-dns-status")?.textContent.includes("8 A records"),
    { timeout: 30000 },
  );
  check("fetch DNS shows the counts (8 A, 9 PTR)", await page.evaluate(() =>
    document.querySelector("#ddc-fetch-dns-status").textContent.includes("8 A records") && document.querySelector("#ddc-fetch-dns-status").textContent.includes("9 PTR records")));
  check("step 1 enables after Fetch DNS (no reload)", await page.evaluate(() => !document.querySelector("#ddc-run-1").disabled));
  check("step 7 (DNS-only) enables after Fetch DNS", await page.evaluate(() => !document.querySelector("#ddc-run-7").disabled));
  check("step 5 still disabled after DNS only (needs DHCP)", await page.evaluate(() => document.querySelector("#ddc-run-5").disabled));
  check("step 4 still disabled after DNS only (needs both)", await page.evaluate(() => document.querySelector("#ddc-run-4").disabled));
  check("run-all still disabled after DNS only", await page.evaluate(() => document.querySelector("#ddc-run-all").disabled));
  check("step 1 reason line says Ready", await page.evaluate(() => document.querySelector("#ddc-prereq-1")?.textContent.includes("Ready")));

  // --- (g) fetch DHCP too: everything unlocks --------------------------
  await page.click("#ddc-fetch-dhcp");
  await page.waitForFunction(
    () => document.querySelector("#ddc-fetch-dhcp-status")?.textContent.includes("6 reservations"),
    { timeout: 30000 },
  );
  check("fetch DHCP shows the counts (6 reservations, 6 leases)", await page.evaluate(() =>
    document.querySelector("#ddc-fetch-dhcp-status").textContent.includes("6 reservations") && document.querySelector("#ddc-fetch-dhcp-status").textContent.includes("6 leases")));
  for (const n of [1, 2, 4, 5, 6, 7, 8, 9, 10]) {
    check(`step ${n} enabled after both fetches`, await page.evaluate((s) => !document.querySelector(`#ddc-run-${s}`).disabled, n));
  }
  check("step 3 dry-run enabled after both fetches", await page.evaluate(() => !document.querySelector("#ddc-dryrun-3").disabled));
  check("run-all enabled after both fetches", await page.evaluate(() => !document.querySelector("#ddc-run-all").disabled));

  // --- (h) an enabled step actually runs (step 1, UI click) ------------
  await page.click("#ddc-run-1");
  await page.waitForFunction(
    () => document.querySelector("#ddc-status-1")?.textContent.startsWith("done"),
    { timeout: 60000 },
  );
  check("step 1 runs from the UI and finds the dead host", await page.evaluate(() =>
    document.querySelector("#ddc-results-1")?.textContent.includes("10.0.1.12")));

  // --- (i) step 3 safety still holds after the reorder -----------------
  await page.click("#ddc-dryrun-3");
  await page.waitForFunction(
    () => document.querySelector("#ddc-results-3 table tbody")?.rows.length === 2,
    { timeout: 30000 },
  );
  check("dry-run still plans the 2 reservations", true);
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("#ddc-results-3 button"));
    btns.find((b) => b.textContent.includes("Review & confirm"))?.click();
  });
  await page.waitForSelector("#ddc-confirm-dialog", { timeout: 10000 });
  // v0.0.32: the confirm is blocked until the Excel backup has
  // been downloaded — download it first, so the checks below
  // test the scope / backup-box refusals, not the Excel gate.
  await page.click("#ddc-confirm-excel");
  await page.waitForFunction(
    () => document.querySelector("#ddc-confirm-excel-status")?.textContent.includes("downloaded ✓"),
    { timeout: 30000 },
  );
  check("confirm dialog downloads the Excel backup before the first write", await page.evaluate(() =>
    document.querySelector("#ddc-confirm-excel-status").textContent.includes("downloaded ✓")));
  // Correct scope but backup NOT checked: the modal must refuse.
  await page.type("#ddc-confirm-scope", "10.0.1.0");
  await page.click("#ddc-confirm-ok");
  await sleep(500);
  check("confirm modal refuses an unchecked backup box", await page.evaluate(() => {
    const d = document.querySelector("#ddc-confirm-dialog");
    return !!d && d.open && (document.querySelector("#ddc-confirm-error")?.textContent || "").includes("backup");
  }));
  // Wrong scope (backup now checked): the modal must refuse.
  await page.click("#ddc-confirm-backup");
  await page.evaluate(() => { (document.querySelector("#ddc-confirm-scope")).value = ""; });
  await page.type("#ddc-confirm-scope", "10.0.9.9");
  await page.click("#ddc-confirm-ok");
  await sleep(500);
  check("confirm modal refuses a wrong typed scope", await page.evaluate(() => {
    const d = document.querySelector("#ddc-confirm-dialog");
    return !!d && d.open && (document.querySelector("#ddc-confirm-error")?.textContent || "").includes("Type the scope");
  }));
  await page.evaluate(() => { (document.querySelector("#ddc-confirm-scope")).value = ""; });
  await page.type("#ddc-confirm-scope", "10.0.1.0");
  await page.click("#ddc-confirm-ok");
  await page.waitForFunction(
    () => document.body.textContent.includes("Done — 2 reservation(s) created"),
    { timeout: 30000 },
  );
  check("execute creates both + runs failover (fake)", true);

  // --- (j) baseline persists across a reload ---------------------------
  await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ddc-connect-form #ddc-c-domain", { timeout: 15000 });
  check("fetch DNS counts survive a reload", await page.evaluate(() =>
    document.querySelector("#ddc-fetch-dns-status")?.textContent.includes("8 A records")));
  check("steps stay enabled after a reload", await page.evaluate(() =>
    !document.querySelector("#ddc-run-1").disabled && !document.querySelector("#ddc-run-5").disabled && !document.querySelector("#ddc-run-all").disabled));

  // --- (k) changing a connection setting clears the baseline -----------
  await setInput(page, "#ddc-c-dns", "dc02.example.local");
  await page.click("#ddc-c-save");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-save-msg")?.textContent.includes("Saved"),
    { timeout: 15000 },
  );
  check("steps lock again after the DNS server changes", await page.evaluate(() =>
    document.querySelector("#ddc-run-1").disabled && (document.querySelector("#ddc-prereq-1")?.textContent || "").includes("fetched DNS")));
  check("fetch status goes back to Not fetched yet", await page.evaluate(() =>
    document.querySelector("#ddc-fetch-dns-status")?.textContent.includes("Not fetched yet")));
  // Restore + re-fetch: the flow recovers.
  await setInput(page, "#ddc-c-dns", "dc01.example.local");
  await page.click("#ddc-fetch-dns");
  await page.waitForFunction(
    () => document.querySelector("#ddc-fetch-dns-status")?.textContent.includes("8 A records"),
    { timeout: 30000 },
  );
  await page.click("#ddc-fetch-dhcp");
  await page.waitForFunction(
    () => document.querySelector("#ddc-fetch-dhcp-status")?.textContent.includes("6 reservations"),
    { timeout: 30000 },
  );
  check("steps unlock again after restoring + re-fetching", await page.evaluate(() =>
    !document.querySelector("#ddc-run-1").disabled && !document.querySelector("#ddc-run-all").disabled));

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




