

// DNS/DHCP Cleaner — Excel Phase 1 / Phase 2 buttons (v0.0.34,
// item 1). End-to-end in real headless Chromium against the
// TEST-ONLY fake WinRM executor (AD4_CLEANER_FAKE_WINRM=1):
//
//   * two clearly labelled phase buttons in the page body AND in
//     the floating "On this page:" navbar, with the same
//     enabled/disabled state in both places;
//   * Phase 2 is DISABLED before any step has run (body + nav),
//     with the reason in the status line;
//   * Phase 1 pulses on a fresh page once tests pass + the
//     settings are saved + the baseline is fetched (body + nav),
//     and stops pulsing after the download (via the nav button);
//   * run only steps 1, 2, 4 → Phase 2 enables, its status line
//     says "Covers steps 1, 2, 4", and the downloaded file
//     contains ONLY those steps' sheets; run-all + the step-3
//     dry-run → the file contains all steps' sheets;
//   * re-running a step makes Phase 2 pulse again and the
//     re-downloaded file reflects the new run;
//   * under reduced motion the Phase 1 / Phase 2 highlights are
//     STATIC glows (no animation) with the same badges/labels.
//
// Run: node frontend/tests/cleaner-excel-phases.test.mjs
//   (starts its own servers on random ports and kills them)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let server = null;
let BASE = "";
let DATA = "";

async function startServer(fixture) {
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-phases-"));
  const PORT = 10000 + Math.floor(Math.random() * 900);
  BASE = `http://127.0.0.1:${PORT}`;
  server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1", AD4_CLEANER_FAKE_WINRM: "1", AD4_CLEANER_FAKE_FIXTURE: fixture },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error(`server (fixture ${fixture}) did not come up`);
}

async function stopServer() {
  if (server) {
    const s = server;
    server = null;
    s.kill("SIGTERM");
    await Promise.race([
      new Promise((r) => s.once("exit", r)),
      sleep(3000),
    ]);
  }
  if (DATA) rmSync(DATA, { recursive: true, force: true });
  DATA = "";
}

async function loginAndEnable(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const form = document.querySelector("#manage-site-form");
    if (!form) return;
    form.querySelector('input[name="ad_tools_enabled"]').checked = true;
    await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  });
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const form = document.querySelector("#manage-apps-form");
    if (!form) return;
    form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
    await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  });
  await page.evaluate(async () => {
    const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
    c.creds.use_ad_service_account = false;
    c.creds.username = "testadmin@example.local";
    c.creds.password = "draft-password-1";
    await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
  });
}

async function apiFetch(page, kind) {
  return page.evaluate(async (k) => {
    const r = await fetch("/dns-dhcp-cleaner/api/fetch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: k }),
    });
    return { ok: r.ok, body: r.ok ? await r.json() : await r.text() };
  }, kind);
}

async function apiRunStep(page, step) {
  return page.evaluate(async (s) => {
    const r = await fetch("/dns-dhcp-cleaner/api/run", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step: s }),
    });
    return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : await r.text() };
  }, step);
}

async function pollJob(page, jobId, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await page.evaluate(async (id) => {
      const r = await fetch(`/dns-dhcp-cleaner/api/jobs/${encodeURIComponent(id)}`);
      return r.ok ? r.json() : null;
    }, jobId);
    if (job && job.status !== "running") return job;
    if (Date.now() > deadline) throw new Error(`job ${jobId} did not finish (last: ${JSON.stringify(job)})`);
    await sleep(500);
  }
}

// Sheet names only (values are parsed by the styled harness).
function sheetNames(path) {
  const code = `
import sys, zipfile, re, json
z = zipfile.ZipFile(sys.argv[1])
wb = z.read("xl/workbook.xml").decode()
names = re.findall(r'<sheet [^>]*name="([^"]+)"', wb)
root = __import__("xml.etree.ElementTree", fromlist=["ElementTree"]).fromstring(z.read("xl/worksheets/sheet1.xml"))
ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
shared = []
try:
    sroot = __import__("xml.etree.ElementTree", fromlist=["ElementTree"]).fromstring(z.read("xl/sharedStrings.xml"))
    for si in sroot.findall("m:si", ns):
        shared.append("".join(t.text or "" for t in si.findall(".//m:t", ns)))
except KeyError:
    pass
def colidx(ref):
    n = 0
    for ch in ref:
        if ch.isalpha():
            n = n * 26 + (ord(ch.upper()) - 64)
        else:
            break
    return n - 1
rows = []
for row in root.findall(".//m:row", ns):
    vals = []
    for c in row.findall("m:c", ns):
        t = c.get("t")
        v = c.find("m:v", ns)
        val = shared[int(v.text)] if t == "s" and v is not None else (v.text if v is not None else "")
        i = colidx(c.get("r") or "A1")
        while len(vals) <= i:
            vals.append("")
        vals[i] = val
    rows.append(vals)
print(json.dumps({"names": names, "summary": rows}))
`;
  return JSON.parse(execFileSync("python3", ["-c", code, path], { encoding: "utf8" }));
}

async function waitForDownload(dlDir, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const files = readdirSync(dlDir).filter((f) => f.endsWith(".xlsx"));
    if (files.length > 0) return join(dlDir, files[0]);
    if (Date.now() > deadline) throw new Error(`no .xlsx download landed in ${dlDir} (saw: ${JSON.stringify(readdirSync(dlDir))})`);
    await sleep(200);
  }
}

async function phaseState(page) {
  return page.evaluate(() => {
    const grab = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return {
        exists: true, disabled: el.disabled, highlighted: el.classList.contains("ddc-excel-attention"),
        label: el.textContent, anim: cs.animationName, shadow: cs.boxShadow, title: el.title || "",
        covers: el.dataset.covers || "",
      };
    };
    const badge = document.querySelector("#ddc-excel-attention");
    return {
      p1: grab("#ddc-excel-download"),
      p1nav: grab("#ddc-nav-excel-download"),
      p2: grab("#ddc-suggestions-download"),
      p2nav: grab("#ddc-nav-suggestions-download"),
      p1BadgeHidden: badge ? badge.hidden : null,
      p1BadgeText: badge ? badge.textContent : null,
      p2Status: document.querySelector("#ddc-suggestions-status")?.textContent || "",
      navHasBoth: !!document.querySelector(".manage-nav #ddc-nav-excel-download") && !!document.querySelector(".manage-nav #ddc-nav-suggestions-download"),
    };
  });
}

async function testSaveFetch(page) {
  await page.waitForSelector("#ddc-c-test-dns", { timeout: 15000 });
  await page.click("#ddc-c-test-dns");
  await page.waitForFunction(() => document.querySelector("#ddc-c-test-dns")?.textContent.includes("OK —"), { timeout: 30000 });
  await page.click("#ddc-c-test-dhcp");
  await page.waitForFunction(() => document.querySelector("#ddc-c-test-dhcp")?.textContent.includes("OK —"), { timeout: 30000 });
  await page.click("#ddc-c-save");
  await page.waitForFunction(() => document.querySelector("#ddc-c-save-msg")?.textContent.includes("Saved ✓"), { timeout: 30000 });
  await page.click("#ddc-fetch-dns");
  await page.waitForFunction(() => document.querySelector("#ddc-fetch-dns-status")?.textContent.includes("Fetched ✓"), { timeout: 30000 });
  await page.click("#ddc-fetch-dhcp");
  await page.waitForFunction(() => document.querySelector("#ddc-fetch-dhcp-status")?.textContent.includes("Fetched ✓"), { timeout: 30000 });
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // --- phase 1: reduced-motion OFF ----------------------------------
  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const rangeSet = await page.evaluate(async () => {
      const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
      c.scan_ranges = ["10.0.1.0/24"];
      const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
      return s.ok;
    });
    check("phases: scan range set to 10.0.1.0/24", rangeSet);
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-suggestions-download", { timeout: 15000 });

    // Both phase buttons exist in the body AND in the floating nav.
    const before = await phaseState(page);
    check("phases: Phase 1 button labelled as the before-starting backup", before.p1?.label.includes("Phase 1: Before starting"), JSON.stringify(before.p1?.label));
    check("phases: Phase 2 button labelled as the after-running recommendations", before.p2?.label.includes("Phase 2: After running"), JSON.stringify(before.p2?.label));
    check("phases: both phase buttons are in the floating navbar", before.navHasBoth);
    check("phases: Phase 2 disabled in the body before any run", before.p2?.disabled === true);
    check("phases: Phase 2 disabled in the navbar before any run", before.p2nav?.disabled === true);
    check("phases: Phase 2 status states the rule", before.p2Status.includes("Disabled until at least one step has run"), before.p2Status);
    check("phases: Phase 1 not highlighted before tests/save/fetch", before.p1?.highlighted === false && before.p1BadgeHidden === true);

    // The full UI path: tests pass + save + fetch → Phase 1 pulses.
    await testSaveFetch(page);
    const ready = await phaseState(page);
    check("phases: Phase 1 pulses on the fresh page (body)", ready.p1?.highlighted && ready.p1?.anim === "ddc-excel-pulse", JSON.stringify({ highlighted: ready.p1?.highlighted, anim: ready.p1?.anim }));
    check("phases: Phase 1 pulses in the navbar too", ready.p1nav?.highlighted && ready.p1nav?.anim === "ddc-excel-pulse", JSON.stringify({ highlighted: ready.p1nav?.highlighted, anim: ready.p1nav?.anim }));
    check("phases: Phase 1 badge visible", ready.p1BadgeHidden === false && (ready.p1BadgeText || "").includes("Save this first"));
    check("phases: Phase 1 glow box-shadow is non-none", ready.p1?.shadow !== "none", JSON.stringify(ready.p1?.shadow));

    // Download Phase 1 via the NAV button — the highlight must
    // stop in both places, and the file must land.
    const dlDir1 = mkdtempSync(join(tmpdir(), "ad4-ph1-dl-"));
    const cdp = await page.createCDPSession();
    await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir1 });
    await page.click("#ddc-nav-excel-download");
    await page.waitForFunction(() => document.querySelector("#ddc-excel-status")?.textContent.includes("downloaded ✓"), { timeout: 30000 });
    for (let i = 0; i < 50 && readdirSync(dlDir1).length === 0; i++) await sleep(200);
    check("phases: Phase 1 .xlsx downloaded via the navbar button", readdirSync(dlDir1).some((f) => f.endsWith(".xlsx")), JSON.stringify(readdirSync(dlDir1)));
    const afterDl1 = await phaseState(page);
    check("phases: Phase 1 highlight stops after the download (body)", afterDl1.p1?.highlighted === false);
    check("phases: Phase 1 highlight stops after the download (navbar)", afterDl1.p1nav?.highlighted === false);
    check("phases: Phase 1 label restored after the download", afterDl1.p1?.label === "Phase 1: Before starting — Download Excel backup (.xlsx)", JSON.stringify(afterDl1.p1?.label));
    rmSync(dlDir1, { recursive: true, force: true });

    // Run ONLY steps 1, 2, 4 (API) → reload → Phase 2 enables.
    for (const step of [1, 2]) {
      const r = await apiRunStep(page, step);
      const job = await pollJob(page, r.body.job_id);
      check(`phases: step ${step} job done`, job.status === "done", `status=${job.status}`);
    }
    const r4 = await apiRunStep(page, 4);
    check("phases: step 4 finds 1 stale reservation", r4.ok && r4.body.findings?.length === 1, JSON.stringify(r4.body.findings?.map((f) => f.ip)));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-suggestions-download", { timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector("#ddc-suggestions-download").disabled, { timeout: 30000 });
    const after124 = await phaseState(page);
    check("phases: Phase 2 enabled in the body after steps 1, 2, 4", after124.p2?.disabled === false);
    check("phases: Phase 2 enabled in the navbar after steps 1, 2, 4", after124.p2nav?.disabled === false);
    check("phases: Phase 2 status says it covers steps 1, 2, 4", after124.p2Status.includes("Covers steps 1, 2, 4"), after124.p2Status);
    check("phases: Phase 2 covers data is 1,2,4", after124.p2?.covers === "1,2,4", JSON.stringify(after124.p2?.covers));
    check("phases: navbar Phase 2 title names the covered steps", after124.p2nav?.title.includes("Covers steps 1, 2, 4"), JSON.stringify(after124.p2nav?.title));
    check("phases: Phase 2 pulses once steps have run (body)", after124.p2?.highlighted && after124.p2?.anim === "ddc-excel-pulse", JSON.stringify({ highlighted: after124.p2?.highlighted, anim: after124.p2?.anim }));
    check("phases: Phase 2 pulses once steps have run (navbar)", after124.p2nav?.highlighted === true, JSON.stringify(after124.p2nav?.highlighted));

    // The downloaded Phase 2 file contains ONLY those steps.
    const dlDir2 = mkdtempSync(join(tmpdir(), "ad4-ph2-dl-"));
    await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir2 });
    await page.click("#ddc-suggestions-download");
    const xlsx124 = await waitForDownload(dlDir2);
    const parsed124 = sheetNames(xlsx124);
    check("phases: steps 1, 2, 4 file has ONLY those steps' sheets", JSON.stringify(parsed124.names) === JSON.stringify(["Summary", "Step 1 dead hosts", "Step 2 live no DNS", "Step 4 stale reservations"]), JSON.stringify(parsed124.names));
    check("phases: steps 1, 2, 4 Summary rows are only steps 1, 2, 4", parsed124.summary.slice(1).every((r) => ["1", "2", "4"].includes(r[0])) && parsed124.summary.length === 1 + 1 + 3 + 1, `rows=${parsed124.summary.length}`);
    const afterDl2 = await phaseState(page);
    check("phases: Phase 2 highlight stops after its download", afterDl2.p2?.highlighted === false && afterDl2.p2nav?.highlighted === false);
    rmSync(dlDir2, { recursive: true, force: true });

    // Re-run step 1 from the UI → Phase 2 pulses again (the file
    // changed even though the covered steps are the same). The
    // highlight is set by refreshSuggestionsButton(), which the
    // finished run triggers fire-and-forget — so wait for the
    // highlight itself, not just the run's "done" line.
    await page.click("#ddc-run-1");
    await page.waitForFunction(() => document.querySelector("#ddc-status-1")?.textContent.startsWith("done"), { timeout: 60000 });
    await page.waitForFunction(() => document.querySelector("#ddc-suggestions-download")?.classList.contains("ddc-excel-attention"), { timeout: 30000 });
    const afterRerun = await phaseState(page);
    check("phases: Phase 2 pulses again after re-running step 1", afterRerun.p2?.highlighted === true && afterRerun.p2nav?.highlighted === true, JSON.stringify({ body: afterRerun.p2?.highlighted, nav: afterRerun.p2nav?.highlighted }));
    check("phases: Phase 2 still covers steps 1, 2, 4 after the re-run", afterRerun.p2Status.includes("Covers steps 1, 2, 4"), afterRerun.p2Status);
    const dlDir3 = mkdtempSync(join(tmpdir(), "ad4-ph2b-dl-"));
    await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir3 });
    await page.click("#ddc-suggestions-download");
    const xlsxRe = await waitForDownload(dlDir3);
    const parsedRe = sheetNames(xlsxRe);
    check("phases: re-downloaded file still has only steps 1, 2, 4", JSON.stringify(parsedRe.names) === JSON.stringify(["Summary", "Step 1 dead hosts", "Step 2 live no DNS", "Step 4 stale reservations"]), JSON.stringify(parsedRe.names));
    check("phases: re-downloaded file still has the step-1 dead host", parsedRe.summary.some((r) => r[0] === "1" && r[3] === "10.0.1.12"), JSON.stringify(parsedRe.summary.map((r) => [r[0], r[3]])));
    rmSync(dlDir3, { recursive: true, force: true });

    // Run-all + the step-3 dry-run → the file has ALL steps.
    const rall = await apiRunStep(page, 0);
    const jobAll = await pollJob(page, rall.body.job_id);
    check("phases: run-all job done", jobAll.status === "done", `status=${jobAll.status}`);
    const dry = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/step3/dry-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      return { ok: r.ok, body: r.ok ? await r.json() : await r.text() };
    });
    check("phases: step-3 dry-run plans 2 stubs", dry.ok && dry.body.planned?.length === 2, JSON.stringify(dry.body.planned?.map((p) => p.ip)));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-suggestions-download", { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector("#ddc-suggestions-status")?.textContent.includes("Covers steps 1, 2, 3, 4, 5, 6, 7, 8, 9, 10"), { timeout: 30000 });
    const afterAll = await phaseState(page);
    check("phases: run-all status covers all 10 steps", afterAll.p2Status.includes("Covers steps 1, 2, 3, 4, 5, 6, 7, 8, 9, 10"), afterAll.p2Status);
    const dlDir4 = mkdtempSync(join(tmpdir(), "ad4-ph2c-dl-"));
    await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir4 });
    await page.click("#ddc-suggestions-download");
    const xlsxAll = await waitForDownload(dlDir4);
    const parsedAll = sheetNames(xlsxAll);
    check("phases: run-all file has all steps' sheets", JSON.stringify(parsedAll.names) === JSON.stringify(["Summary", "Step 1 dead hosts", "Step 2 live no DNS", "Step 3 stub reservations", "Step 4 stale reservations", "Step 5 leases no reservation", "Step 6 inactive reservations", "Step 7 duplicate A records", "Step 8 duplicate PTR records", "Step 9 A-PTR mismatches", "Step 10 orphan PTR records"]), JSON.stringify(parsedAll.names));
    rmSync(dlDir4, { recursive: true, force: true });
    await page.close();
  }
  await stopServer();

  // --- phase 2: reduced-motion ON — static glows -------------------
  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await loginAndEnable(page);
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-excel-download", { timeout: 15000 });
    await testSaveFetch(page);
    const ready = await phaseState(page);
    check("phases reduce: Phase 1 highlighted with NO animation (static glow)", ready.p1?.highlighted && ready.p1?.anim === "none", JSON.stringify({ highlighted: ready.p1?.highlighted, anim: ready.p1?.anim }));
    check("phases reduce: Phase 1 static glow box-shadow still non-none", ready.p1?.shadow !== "none", JSON.stringify(ready.p1?.shadow));
    check("phases reduce: Phase 1 badge visible", ready.p1BadgeHidden === false);
    // A UI step run → Phase 2 highlights, also without animation.
    await page.click("#ddc-run-4");
    await page.waitForFunction(() => document.querySelector("#ddc-status-4")?.textContent.includes("done — 1 finding"), { timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector("#ddc-suggestions-download").disabled, { timeout: 30000 });
    const afterRun = await phaseState(page);
    check("phases reduce: Phase 2 highlighted with NO animation after a run", afterRun.p2?.highlighted && afterRun.p2?.anim === "none", JSON.stringify({ highlighted: afterRun.p2?.highlighted, anim: afterRun.p2?.anim }));
    check("phases reduce: Phase 2 static glow box-shadow still non-none", afterRun.p2?.shadow !== "none", JSON.stringify(afterRun.p2?.shadow));
    check("phases reduce: Phase 2 status covers step 4", afterRun.p2Status.includes("Covers steps 4"), afterRun.p2Status);
    await page.close();
  }
  await stopServer();

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  await stopServer();
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




