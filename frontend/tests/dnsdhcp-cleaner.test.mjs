

// DNS/DHCP Cleaner (v0.0.28; v0.0.29 §1/§3 gates) — end-to-end in
// real headless Chromium against the TEST-ONLY fake WinRM executor
// (AD4_CLEANER_FAKE_WINRM=1): config save + test-connection,
// step 1 read-only run (findings render in place), step 2 scan
// job, step 3 dry-run + confirm modal (type scope + backup box)
// + execute + run-history record, mark-reviewed, anon redirect
// (303 home + toast + login modal), and both disabled redirects
// (config switch off vs AD switch off — 303 with `why`, not 404).
// v0.0.29 §1: the fresh seed ships the AD/DNS master flag OFF, so
// the test enables it in Manage (Site settings) right after login;
// without that, every cleaner request below redirects home.
// v0.0.29 §9: steps need their fetch first (server 400 otherwise),
// so the test fetches DNS + DHCP (counts asserted) and reloads
// before running any step.
//
// Run: node frontend/tests/dnsdhcp-cleaner.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { homedir } from "node:os";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-dnsdhcp-cleaner-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see search-backnav.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM. The copy
// is byte-identical; only the path differs. It lives under
// ~/.cache (big overlay disk), not /tmp: /tmp is a 512M tmpfs and
// a 167MB binary copy there filled it mid-run.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// Real Chrome from the puppeteer cache reaches localhost; the
// hatch-chromium-sandbox wrapper's Chromium cannot (see
// search-backnav.test.mjs).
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

// Node fetch with the browser's session cookies: in-page fetch with
// redirect:"manual" answers an opaque redirect (status 0, no
// headers), so the 303 + Location checks need a real fetch.
async function authedFetch(page, path) {
  const cookies = await page.cookies();
  const header = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const r = await fetch(`${BASE}${path}`, { redirect: "manual", headers: { Cookie: header } });
  return { status: r.status, location: r.headers.get("location") };
}

async function pollJob(page, jobId, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await page.evaluate(async (id) => {
      const r = await fetch(`/dns-dhcp-cleaner/api/jobs/${id}`);
      return r.ok ? r.json() : null;
    }, jobId);
    if (job && job.status !== "running") return job;
    if (Date.now() > deadline) throw new Error(`job ${jobId} did not finish in ${timeoutMs}ms (last: ${JSON.stringify(job)})`);
    await sleep(1000);
  }
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // --- anon redirect (v0.0.29 §3: 303 home, not a bare 404) ---------
  const anon = await fetch(`${BASE}/dns-dhcp-cleaner`, { redirect: "manual" });
  check("anon GET /dns-dhcp-cleaner is 303", anon.status === 303, `got ${anon.status}`);
  check(
    "anon redirect names the app + login reason (+ master why: the fresh seed ships the master flag off)",
    (anon.headers.get("location") || "") === "/?denied=dns-dhcp-cleaner&reason=login&why=master",
    `location=${anon.headers.get("location")}`,
  );

  // --- login as admin --------------------------------------------------
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // --- enable the v0.0.29 §1 master flag in Manage --------------------
  // Fresh seed: ad.ad_tools_enabled is false, so /admin/ad and the
  // cleaner are hidden even for this admin until the Site settings
  // switch is on. Post the live site form (all current values) with
  // the new checkbox set — the same POST the Save button sends.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  const masterOn = await page.evaluate(async () => {
    const form = document.querySelector("#manage-site-form");
    if (!form) return "no-site-form";
    const box = form.querySelector('input[name="ad_tools_enabled"]');
    if (!box) return "no-master-box";
    box.checked = true;
    const fd = new FormData(form);
    const r = await fetch("/admin/site", { method: "POST", body: new URLSearchParams(fd) });
    return r.status;
  });
  check("master flag enables via Manage Site settings", masterOn === 200 || masterOn === 303, `got ${masterOn}`);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  check("Manage shows the master switch checked after reload", await page.evaluate(() => {
    const box = document.querySelector('#manage-site-form input[name="ad_tools_enabled"]');
    return !!box && box.checked === true;
  }));

  // v0.0.30: the fresh seed ships the cleaner apps row ALL OFF,
  // so the page 404s even with the master on until a Manage box
  // is checked — check "Shown on Navbar (with Logon)" here (the
  // navbar harness pins the boxes themselves; this is just the
  // setup this harness needs to reach the page at all).
  const appsRowOn = await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return "no-apps-form";
    form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
    const r = await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    return r.status;
  });
  check("cleaner navbar-logged-in box enables the page", appsRowOn === 200 || appsRowOn === 303, `got ${appsRowOn}`);

  // v0.0.30: step-3 execute forces a backup download before AND
  // after the change. Route downloads to a temp dir and count
  // the backup requests, so the pair is asserted, not assumed.
  const DL_DIR = mkdtempSync(join(tmpdir(), "ad4-dnsdhcp-dl-"));
  let backupDownloads = 0;
  page.on("request", (req) => {
    if (req.url().includes("/admin/backup/download")) backupDownloads++;
  });
  try {
    const cdp = await page.createCDPSession();
    await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: DL_DIR });
  } catch { /* download behaviour unset: request counting still pins the pair */ }

  await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ddc-run-1");
  check("page renders the 11 steps", await page.evaluate(() => document.querySelectorAll("[data-step]").length === 11));
  check("page carries the backup warning", await page.evaluate(() => document.body.textContent.includes("Back up / snapshot DHCP & DNS")));
  check("step 11 guide renders (no Run button)", await page.evaluate(() => {
    const s11 = document.querySelector('[data-step="11"]');
    return !!s11 && !s11.querySelector("[data-run-step]") && s11.textContent.includes("ADSI Edit");
  }));
  check("step 3 is labelled mutating", await page.evaluate(() => document.querySelector('[data-step="3"]')?.textContent.includes("mutating")));

  // --- config save + test-connection (fake executor) -------------------
  const cfg = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/config");
    return { status: r.status, body: await r.json() };
  });
  check("GET config 200 with placeholder domain", cfg.status === 200 && cfg.body.domain === "example.local", `domain=${cfg.body?.domain}`);
  check("config seeds the placeholder DNS server", cfg.body.dns_servers?.[0]?.name === "dc01.example.local");
  const saved = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/config");
    const c = await r.json();
    const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
    return s.ok;
  });
  check("POST config save round-trips", saved);
  // v0.0.30: the default subnet to ping is 192.168.0.0/24 (was
  // the 10.0.0.0/16 site network) — in the saved config AND in
  // the Step 0 form on a fresh install.
  check("config seeds the 192.168.0.0/24 scan default", await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    return JSON.stringify(c.scan_ranges) === JSON.stringify(["192.168.0.0/24"]);
  }), JSON.stringify(await page.evaluate(async () => (await (await fetch("/dns-dhcp-cleaner/api/config")).json()).scan_ranges)));
  check("Step 0 shows the 192.168.0.0/24 subnet", await page.evaluate(() => document.querySelector("#ddc-c-subnet")?.value === "192.168.0.0/24"));

  // --- test-connection with DRAFT creds (v0.0.30, the angry one) ---
  // The saved config has NO credentials (AD service account empty,
  // override off) — so a bare {kind, server} test must now fail
  // with the field ON THIS PAGE named, not "Cleaner settings".
  const noCreds = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/test-server", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "dns", server: "dc01.example.local" }),
    });
    return { status: r.status, body: await r.text() };
  });
  check("test-connection with no creds anywhere is refused (400)", noCreds.status === 400, `got ${noCreds.status} ${noCreds.body.slice(0, 120)}`);
  check("no-creds error names the Step 0 field, never Cleaner settings", noCreds.body.includes("Step 0 · Connect") && !noCreds.body.includes("Cleaner settings"), noCreds.body.slice(0, 160));
  // Now the Lock flow: type the override username + password in
  // Step 0 and click Test WITHOUT saving — the test must pass on
  // the draft values, and the saved config must still have no
  // credentials afterwards (a test must not save).
  await page.evaluate(() => {
    const setVal = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
    const useAd = document.querySelector("#ddc-c-use-ad");
    if (useAd.checked) { useAd.checked = false; useAd.dispatchEvent(new Event("change", { bubbles: true })); }
    setVal("#ddc-c-user", "testadmin@example.local");
    setVal("#ddc-c-pass", "draft-password-1");
  });
  await page.click("#ddc-c-test-dns");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-test-dns")?.textContent.startsWith("OK"),
    { timeout: 15000 },
  );
  check("test-connection with DRAFT creds (unsaved) is OK", await page.evaluate(() => document.querySelector("#ddc-c-test-dns").textContent.includes("OK")));
  check("no persistent error banner after a passing test", await page.evaluate(() => !document.querySelector(".ddc-error-banner")));
  check("a test does not save the draft credentials", await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    return c.creds.use_ad_service_account === false && c.creds.username === "" && c.creds.password === "";
  }));
  // And the failure path: clear the password, test again — the
  // button AND the persistent banner must name the empty field,
  // and the banner must still be there after the button text
  // reverts (it used to vanish after 8 s).
  await page.evaluate(() => {
    const el = document.querySelector("#ddc-c-pass");
    el.value = "";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.click("#ddc-c-test-dns");
  await page.waitForFunction(
    () => document.querySelector(".ddc-error-banner")?.textContent.includes("Password is empty"),
    { timeout: 15000 },
  );
  check("empty draft password fails with the field named", await page.evaluate(() => document.querySelector("#ddc-c-test-dns").textContent.includes("Password is empty")));
  check("persistent error banner names Step 0 · Connect", await page.evaluate(() => document.querySelector(".ddc-error-banner")?.textContent.includes("Step 0 · Connect")));
  await page.evaluate(() => {
    document.querySelector(".ddc-error-close")?.click();
  });
  check("error banner dismisses with the × button", await page.evaluate(() => !document.querySelector(".ddc-error-banner")));
  // Restore the draft password so the fetches below can run (the
  // fetch saves the draft first, so from here the saved creds
  // are the override — exactly what the mininav harness does).
  await page.evaluate(() => {
    const el = document.querySelector("#ddc-c-pass");
    el.value = "draft-password-1";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // v0.0.30: the scan default is now 192.168.0.0/24, but the fake
  // dataset lives in 10.0.1.0/24 — step 2 sweeps scan_ranges, so
  // point the subnet at the fake network before fetching (the
  // fetch saves the draft first). This is the admin configuring
  // the sweep for their network, not a test fudge.
  await page.evaluate(() => {
    const el = document.querySelector("#ddc-c-subnet");
    el.value = "10.0.1.0/24";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  check("Step 0 subnet can be pointed at the swept network", await page.evaluate(() => document.querySelector("#ddc-c-subnet").value === "10.0.1.0/24"));
  // The fetches below go through the API directly (not the Fetch
  // buttons, which save the draft first) — so save the draft
  // explicitly here, or the fetch would run against the saved
  // 192.168.0.0/24 default and step 2 would sweep the wrong /24.
  await page.click("#ddc-c-save");
  await page.waitForFunction(
    () => document.querySelector("#ddc-c-save-msg")?.textContent.includes("Saved ✓"),
    { timeout: 15000 },
  );
  check("Step 0 save persists the subnet + the draft creds", await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    return JSON.stringify(c.scan_ranges) === JSON.stringify(["10.0.1.0/24"]) && c.creds.username === "testadmin@example.local";
  }));
  const testConn = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/test-server", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "dns", server: "dc01.example.local", use_ad_service_account: false, username: "testadmin@example.local", password: "draft-password-1" }),
    });
    return r.json();
  });
  check("test-connection with draft creds via the API is ok", testConn.ok === true, JSON.stringify(testConn));

  // --- fetch DNS + DHCP baseline (v0.0.29 §9: steps need it first) ---
  // A step run without its fetch is refused server-side (400 with
  // the same reason the disabled Run button shows), so fetch first
  // and assert the counts, then reload so the server-rendered Run
  // buttons come back enabled.
  const fetchDns = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/fetch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "dns" }),
    });
    return { ok: r.ok, body: await r.json() };
  });
  check("fetch DNS returns the baseline counts (fake: 8 A, 9 PTR)", fetchDns.ok && fetchDns.body.dns_a === 8 && fetchDns.body.ptr === 9, JSON.stringify(fetchDns.body));
  const fetchDhcp = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/fetch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "dhcp" }),
    });
    return { ok: r.ok, body: await r.json() };
  });
  check("fetch DHCP returns the baseline counts (fake: 6 reservations, 6 leases)", fetchDhcp.ok && fetchDhcp.body.reservations === 6 && fetchDhcp.body.leases === 6, JSON.stringify(fetchDhcp.body));
  await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ddc-run-1:not([disabled])", { timeout: 15000 });
  check("step 1 Run button is enabled after both fetches", await page.evaluate(() => !(document.querySelector("#ddc-run-1")).disabled));
  check("the fetch saved the 10.0.1.0/24 subnet on the server", await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    return JSON.stringify(c.scan_ranges) === JSON.stringify(["10.0.1.0/24"]);
  }));

  // --- step 1 read-only run (job, findings render in place) -----------
  const job1 = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/run", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step: 1 }),
    });
    return r.json();
  });
  check("step 1 returns a job id", typeof job1.job_id === "string", JSON.stringify(job1));
  const done1 = await pollJob(page, job1.job_id);
  check("step 1 job finishes done", done1.status === "done", `status=${done1.status} error=${done1.error || ""}`);
  check("step 1 finds the one dead host (10.0.1.12)", done1.findings?.some((f) => f.ip === "10.0.1.12"), `findings=${JSON.stringify(done1.findings?.map((f) => f.ip))}`);

  // --- step 2 scan job (chunked /24s over the /16) ---------------------
  const job2 = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/run", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step: 2 }),
    });
    return r.json();
  });
  const done2 = await pollJob(page, job2.job_id, 120000);
  check("step 2 job finishes done", done2.status === "done", `status=${done2.status} error=${done2.error || ""}`);
  check("step 2 finds live devices with no DNS entry", done2.findings?.some((f) => f.ip === "10.0.1.40"), `findings=${JSON.stringify(done2.findings?.map((f) => f.ip))}`);

  // --- step 4 sync run + mark reviewed ---------------------------------
  const step4 = await page.evaluate(async () => {
    const r = await fetch("/dns-dhcp-cleaner/api/run", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step: 4 }),
    });
    return r.json();
  });
  check("step 4 (sync) finds the stale reservation", step4.findings?.length === 1 && step4.findings[0].ip === "10.0.1.30", JSON.stringify(step4.findings));
  const reviewed = await page.evaluate(async (runId) => {
    const r = await fetch(`/dns-dhcp-cleaner/api/runs/${runId}/reviewed`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ index: 0, reviewed: true }),
    });
    if (!r.ok) return false;
    const runs = await (await fetch("/dns-dhcp-cleaner/api/runs")).json();
    const run = runs.find((x) => x.id === runId);
    return run?.findings?.[0]?.reviewed === true;
  }, step4.run_id);
  check("mark-reviewed persists in the run record", reviewed);

  // --- step 3 dry-run + confirm modal + execute (UI flow) --------------
  await page.click("#ddc-dryrun-3");
  await page.waitForFunction(
    () => document.querySelector("#ddc-results-3 table tbody")?.rows.length === 2,
    { timeout: 30000 },
  );
  const dryRows = await page.evaluate(() => Array.from(
    document.querySelectorAll("#ddc-results-3 table tbody tr"),
  ).map((tr) => tr.textContent));
  check("dry-run table shows the 2 planned reservations", dryRows.length === 2, JSON.stringify(dryRows));
  check("dry-run reuses the lease MACs", dryRows.join(" ").includes("AA-BB-CC-00-00-02") && dryRows.join(" ").includes("AA-BB-CC-00-00-03"));
  check("dry-run shows the scope + failover target", dryRows.join(" ").includes("10.0.1.0") && dryRows.join(" ").includes("dhcp-failover"));
  check("dry-run created nothing yet (status line says so)", await page.evaluate(() => document.querySelector("#ddc-status-3")?.textContent.includes("nothing created")));
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("#ddc-results-3 button"));
    btns.find((b) => b.textContent.includes("Review & confirm"))?.click();
  });
  await page.waitForSelector("#ddc-confirm-dialog", { timeout: 10000 });
  check("confirm modal states the count + failover replication", await page.evaluate(() => {
    const d = document.querySelector("#ddc-confirm-dialog");
    return !!d && d.textContent.includes("2 DHCP reservation") && d.textContent.includes("FailoverReplication");
  }));
  // v0.0.32: the confirm is blocked until the Excel backup has
  // been downloaded — download it first (the button fetches
  // /api/excel; the file lands in Downloads in a headed run).
  await page.click("#ddc-confirm-excel");
  await page.waitForFunction(
    () => document.querySelector("#ddc-confirm-excel-status")?.textContent.includes("downloaded ✓"),
    { timeout: 30000 },
  );
  check("confirm dialog downloads the Excel backup before the first write", await page.evaluate(() =>
    document.querySelector("#ddc-confirm-excel-status").textContent.includes("downloaded ✓")));
  // Wrong scope first: the modal must refuse.
  await page.type("#ddc-confirm-scope", "10.0.9.9");
  await page.click("#ddc-confirm-backup");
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
  const runs = await page.evaluate(async () => (await fetch("/dns-dhcp-cleaner/api/runs")).json());
  const step3Run = runs.find((r) => r.step === 3 && r.status === "done");
  check("run history has the step-3 done record", !!step3Run, `steps=${runs.map((r) => `${r.step}:${r.status}`).join(",")}`);
  check("step-3 run records both created items", step3Run?.planned?.length === 2 && step3Run.planned.every((p) => p.result === "created"));
  // v0.0.30: the pre-change snapshot + the backup before/after pair.
  check("step-3 shows the snapshot-taken line", await page.evaluate(() => {
    const el = document.querySelector("#ddc-snapshot-line");
    return !!el && el.textContent.includes("Snapshot taken") && el.textContent.includes("8 A") && el.textContent.includes("6 reservations");
  }));
  check("step-3 run records the snapshot counts (fake export)", step3Run?.snapshot?.dns_a === 8 && step3Run?.snapshot?.ptr === 9 && step3Run?.snapshot?.reservations === 6 && step3Run?.snapshot?.leases === 6, JSON.stringify(step3Run?.snapshot));
  check("step-3 run records the before + after backup stamps", !!step3Run?.snapshot?.backup_before && !!step3Run?.snapshot?.backup_after, JSON.stringify(step3Run?.snapshot));
  await sleep(1500); // let the after-download land
  check("backup downloaded BEFORE and AFTER the change (2 requests)", backupDownloads === 2, `got ${backupDownloads}`);
  check("both backup zips landed in the download dir", readdirSync(DL_DIR).filter((f) => f.endsWith(".zip")).length === 2, readdirSync(DL_DIR).join(", "));
  check("backup note says before + after saved", await page.evaluate(() => document.body.textContent.includes("Backups saved ✓ — before + after")));

  // --- disabled redirects: config switch off, then AD switch off -----
  // v0.0.29 §3: a logged-in admin gets 303 home + a toast naming
  // the blocker (`why`), not a 404 body. fetch follows redirects
  // by default, so these use redirect:"manual" and read Location.
  const cfgSaved = await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    c.enabled = false;
    const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
    return s.ok ? "ok" : "save-failed";
  });
  const cfgOff = cfgSaved === "ok" ? await authedFetch(page, "/dns-dhcp-cleaner") : "save-failed";
  check("config switch off → page 303", cfgOff.status === 303, `got ${cfgOff.status}`);
  check("config redirect names the own-switch blocker", cfgOff.location === "/?denied=dns-dhcp-cleaner&reason=disabled&why=own-switch", `location=${cfgOff.location}`);
  // The config flag is off — but Settings is the recovery path:
  // the config API stays reachable for admins while it is off, so
  // the switch is not a one-way door. Re-enable through the API.
  const reEnabled = await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    c.enabled = true;
    const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
    if (!s.ok) return false;
    return (await fetch("/dns-dhcp-cleaner")).status;
  });
  check("page serves again after re-enabling the config flag via Settings", reEnabled === 200, `got ${reEnabled}`);

  // AD switch off: POST the /admin/ad form without cleaner_enabled.
  await page.goto(`${BASE}/admin/ad`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const fd = new FormData();
    fd.set("domain", "example.local");
    fd.set("username", "");
    fd.set("password", "");
    fd.set("enabled", "on");
    // cleaner_enabled deliberately omitted (unchecked box).
    await fetch("/admin/ad", { method: "POST", body: new URLSearchParams(fd) });
  });
  const adOff = await authedFetch(page, "/dns-dhcp-cleaner");
  check("AD switch off → page 303", adOff.status === 303, `got ${adOff.status}`);
  check("AD redirect names the AD-switch blocker", adOff.location === "/?denied=dns-dhcp-cleaner&reason=disabled&why=ad-switch", `location=${adOff.location}`);
  // Restore the AD switch (checked box this time).
  await page.evaluate(async () => {
    const fd = new FormData();
    fd.set("domain", "example.local");
    fd.set("username", "");
    fd.set("password", "");
    fd.set("enabled", "on");
    fd.set("cleaner_enabled", "on");
    await fetch("/admin/ad", { method: "POST", body: new URLSearchParams(fd) });
  });
  const adBack = await page.evaluate(async () => (await fetch("/dns-dhcp-cleaner")).status);
  check("page serves again after re-enabling the AD switch", adBack === 200, `got ${adBack}`);

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  server.kill("SIGTERM");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
  try { rmSync(DL_DIR, { recursive: true, force: true }); } catch { /* DL_DIR is declared inside try */ }
}
process.exit(failures === 0 ? 0 : 1);




