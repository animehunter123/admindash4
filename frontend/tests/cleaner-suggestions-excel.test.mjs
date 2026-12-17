

// DNS/DHCP Cleaner — suggestions Excel (v0.0.33, item 4b).
// End-to-end in real headless Chromium against the TEST-ONLY fake
// WinRM executor (AD4_CLEANER_FAKE_WINRM=1):
//
//   * before any run the "Download Suggestions (.xlsx)" button is
//     DISABLED (v0.0.34 — visible with its reason, not hidden)
//     and GET /api/suggestions is a 400 ("run the steps
//     first"), never an empty workbook;
//   * after steps 1, 2, 4–10 + the step-3 dry-run, the button
//     appears (and survives a reload — it re-checks the run
//     history at boot);
//   * the downloaded .xlsx parses (python3 zipfile) with a
//     Summary sheet + one sheet per step with findings, a
//     Reviewed column on every sheet, and recommendations that
//     match the fixture's known findings (stale reservation
//     10.0.1.30 → delete it; the step-3 plan's host-b stub →
//     create the stub reservation; the blank-hostname lease
//     10.0.1.41 → create a reservation);
//   * marking a finding Reviewed on the page shows up as "yes"
//     in a re-downloaded file — the Reviewed column is live;
//   * regression: the v0.0.32 backup Excel still downloads 200
//     with its 5 sheets.
//
// Run: node frontend/tests/cleaner-suggestions-excel.test.mjs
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
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-sugg-"));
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

// Parse a downloaded .xlsx with python3's zipfile + xml (same
// helper as cleaner-recursive-fetch.test.mjs): sheet names,
// rows (header first), shared strings. COLUMN-AWARE: a cell's
// `r` attribute (e.g. "C5") places its value at the right index
// and empty cells read as "" — rust_xlsxwriter omits empty-string
// cells entirely, so a naive positional parse would shift every
// later column left on rows with an empty Zone/Scope.
function parseXlsx(path) {
  const code = `
import sys, zipfile, re
from xml.etree import ElementTree as ET
path = sys.argv[1]
z = zipfile.ZipFile(path)
wb = z.read("xl/workbook.xml").decode()
names = re.findall(r'<sheet [^>]*name="([^"]+)"', wb)
shared = []
try:
    root = ET.fromstring(z.read("xl/sharedStrings.xml"))
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    for si in root.findall("m:si", ns):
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
def rows(sheetfile):
    root = ET.fromstring(z.read(sheetfile))
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    out = []
    for row in root.findall(".//m:row", ns):
        vals = []
        for c in row.findall("m:c", ns):
            t = c.get("t")
            v = c.find("m:v", ns)
            is_el = c.find("m:is", ns)
            if t == "s" and v is not None:
                val = shared[int(v.text)]
            elif v is not None:
                val = v.text
            elif is_el is not None:
                val = "".join(x.text or "" for x in is_el.findall(".//m:t", ns))
            else:
                val = ""
            i = colidx(c.get("r") or "A1")
            while len(vals) <= i:
                vals.append("")
            vals[i] = val
        out.append(vals)
    return out
import json
sheets = {}
for i, name in enumerate(names, start=1):
    sheets[name] = rows(f"xl/worksheets/sheet{i}.xml")
print(json.dumps({"names": names, "sheets": sheets, "shared": shared}))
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

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    // Step 2 sweeps the configured scan range: point it at the
    // fake dataset's /24 FIRST (a save that changes the scan
    // ranges clears the baseline, so this must precede the
    // fetches). The seed default 192.168.0.0/24 has no live hosts
    // in the fake; 10.0.1.0/24 has 3.
    const rangeSet = await page.evaluate(async () => {
      const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
      c.scan_ranges = ["10.0.1.0/24"];
      const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
      return s.ok;
    });
    check("suggestions: scan range set to 10.0.1.0/24 (step 2's range)", rangeSet);
    const dns = await apiFetch(page, "dns");
    check("suggestions: fetch DNS 200 first", dns.ok && dns.body.dns_a === 8, JSON.stringify(dns.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("suggestions: fetch DHCP 200 first", dhcp.ok && dhcp.body.reservations === 6, JSON.stringify(dhcp.body));
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-suggestions-download", { timeout: 15000 });

    // Before any run: button DISABLED (v0.0.34 — visible with its
    // reason, not hidden), endpoint 400s.
    const beforeDisabled = await page.evaluate(() => document.querySelector("#ddc-suggestions-download").disabled);
    check("suggestions: button disabled before any run", beforeDisabled === true);
    const beforeStatus = await page.evaluate(() => document.querySelector("#ddc-suggestions-status").textContent);
    check("suggestions: status line states the rule (disabled until a run)", beforeStatus.includes("Disabled until at least one step has run"), beforeStatus);
    const empty = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/suggestions");
      return { ok: r.ok, status: r.status, text: await r.text() };
    });
    check("suggestions: GET /api/suggestions is 400 with no runs (never an empty workbook)", !empty.ok && empty.status === 400 && empty.text.includes("run the steps first"), `status=${empty.status} ${empty.text.slice(0, 120)}`);

    // Run every read-only step + the step-3 dry-run.
    for (const step of [1, 2]) {
      const r = await apiRunStep(page, step);
      const job = await pollJob(page, r.body.job_id);
      check(`suggestions: step ${step} job done`, job.status === "done", `status=${job.status}`);
    }
    const job2 = await page.evaluate(async () => {
      const runs = await (await fetch("/dns-dhcp-cleaner/api/runs")).json();
      return runs.find((r) => r.step === 2);
    });
    check("suggestions: step 2 finds 3 live hosts with no DNS entry", job2?.finding_total === 3, JSON.stringify(job2?.findings?.map((f) => f.ip)));
    const syncExpect = [[4, 1], [5, 4], [6, 1], [7, 1], [8, 2], [9, 5], [10, 1]];
    for (const [step, n] of syncExpect) {
      const r = await apiRunStep(page, step);
      check(`suggestions: step ${step} finds ${n}`, r.ok && r.body.findings?.length === n, `got ${JSON.stringify(r.body.findings?.map((f) => f.ip))}`);
    }
    const dry = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/step3/dry-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      return { ok: r.ok, body: r.ok ? await r.json() : await r.text() };
    });
    check("suggestions: step-3 dry-run plans 2 stubs", dry.ok && dry.body.planned?.length === 2, JSON.stringify(dry.body.planned?.map((p) => p.ip)));

    // The button appears — via the boot re-check after a reload
    // (the runs above went through the API directly, so nothing
    // on the page re-checked until boot; the live path — a UI run
    // flipping it on — is phase 2 below).
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-suggestions-download", { timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector("#ddc-suggestions-download").disabled, { timeout: 30000 });
    check("suggestions: button appears after runs with findings (boot re-check)", true);
    const readyStatus = await page.evaluate(() => document.querySelector("#ddc-suggestions-status").textContent);
    check("suggestions: status line says ready after runs", readyStatus.includes("Ready"), readyStatus);

    // Download via the UI button (real browser download).
    const dlDir = mkdtempSync(join(tmpdir(), "ad4-sugg-dl-"));
    const cdp = await page.createCDPSession();
    await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir });
    await page.click("#ddc-suggestions-download");
    const xlsxPath = await waitForDownload(dlDir);
    const parsed = parseXlsx(xlsxPath);
    const expectedSheets = ["Summary", "Step 1 dead hosts", "Step 2 live no DNS", "Step 3 stub reservations", "Step 4 stale reservations", "Step 5 leases no reservation", "Step 6 inactive reservations", "Step 7 duplicate A records", "Step 8 duplicate PTR records", "Step 9 A-PTR mismatches", "Step 10 orphan PTR records"];
    check("suggestions: one sheet per step with findings + Summary first", JSON.stringify(parsed.names) === JSON.stringify(expectedSheets), JSON.stringify(parsed.names));
    // Summary: 21 recommendations (1+3+2+1+4+1+1+2+5+1).
    check("suggestions: Summary has 21 recommendation rows + header", parsed.sheets["Summary"].length === 22, `rows=${parsed.sheets["Summary"].length}`);
    // v0.0.34 columns: Step, Step name, Hostname, IP, MAC, Zone,
    // Scope, Reason, Suggested action, Value to create / fix, Reviewed.
    check("suggestions: Summary header ends with Reviewed", JSON.stringify(parsed.sheets["Summary"][0].slice(-2)) === JSON.stringify(["Value to create / fix", "Reviewed"]), JSON.stringify(parsed.sheets["Summary"][0]));
    check("suggestions: Summary header has the full-context columns", JSON.stringify(parsed.sheets["Summary"][0]) === JSON.stringify(["Step", "Step name", "Hostname", "IP address", "MAC address", "Record type", "Zone (DNS)", "Scope (DHCP)", "Current value", "What is wrong", "Suggested action", "Value to create / fix", "Reviewed"]), JSON.stringify(parsed.sheets["Summary"][0]));
    const summary = parsed.sheets["Summary"];
    const rowFor = (step, ip) => summary.find((r) => r[0] === String(step) && r[3] === ip);
    check("suggestions: stale reservation 10.0.1.30 → Delete the DHCP reservation", rowFor(4, "10.0.1.30")?.[10] === "Delete the DHCP reservation", JSON.stringify(rowFor(4, "10.0.1.30")));
    check("suggestions: step-3 stub host-b (10.0.1.11) → Create the stub DHCP reservation", rowFor(3, "10.0.1.11")?.[10] === "Create the stub DHCP reservation", JSON.stringify(rowFor(3, "10.0.1.11")));
    check("suggestions: blank-hostname lease 10.0.1.41 → Create a DHCP reservation", rowFor(5, "10.0.1.41")?.[10] === "Create a DHCP reservation (or review manually)", JSON.stringify(rowFor(5, "10.0.1.41")));
    check("suggestions: orphan PTR 10.0.1.99 → Delete the orphan PTR record", rowFor(10, "10.0.1.99")?.[10] === "Delete the orphan PTR record", JSON.stringify(rowFor(10, "10.0.1.99")));
    check("suggestions: dead host 10.0.1.12 → Review manually (never a blind delete)", (rowFor(1, "10.0.1.12")?.[10] ?? "").startsWith("Review manually"), JSON.stringify(rowFor(1, "10.0.1.12")));
    check("suggestions: every Summary row starts unreviewed (\"no\")", summary.slice(1).every((r) => r[12] === "no"), `reviewed values=${JSON.stringify([...new Set(summary.slice(1).map((r) => r[12]))])}`);
    check("suggestions: Step 5 sheet has the (no hostname) lease row", parsed.sheets["Step 5 leases no reservation"].some((r) => r[1] === "10.0.1.41" && r[0] === "(no hostname)"));
    check("suggestions: every per-step sheet header ends with Reviewed", expectedSheets.slice(1).every((name) => parsed.sheets[name][0].slice(-1)[0] === "Reviewed"));

    // Mark the step-4 finding Reviewed on the page's run record,
    // then re-download: the Reviewed column must say "yes".
    const runs = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/runs");
      return r.ok ? await r.json() : [];
    });
    const run4 = runs.find((r) => r.step === 4 && r.status === "done");
    check("suggestions: a step-4 run record exists to mark reviewed", !!run4);
    if (run4) {
      const marked = await page.evaluate(async (id) => {
        const r = await fetch(`/dns-dhcp-cleaner/api/runs/${encodeURIComponent(id)}/reviewed`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ index: 0, reviewed: true }),
        });
        return r.ok;
      }, run4.id);
      check("suggestions: marking the step-4 finding reviewed succeeds", marked);
      const dlDir2 = mkdtempSync(join(tmpdir(), "ad4-sugg-dl2-"));
      await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir2 });
      await page.click("#ddc-suggestions-download");
      const xlsxPath2 = await waitForDownload(dlDir2);
      const parsed2 = parseXlsx(xlsxPath2);
      const row4 = parsed2.sheets["Summary"].find((r) => r[3] === "10.0.1.30");
      check("suggestions: re-downloaded file shows the step-4 row Reviewed = yes", row4?.[12] === "yes", JSON.stringify(row4));
      rmSync(dlDir2, { recursive: true, force: true });
    }
    rmSync(dlDir, { recursive: true, force: true });

    // Regression: the v0.0.32 backup Excel still works (5 sheets).
    const backup = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/excel");
      if (!r.ok) return { ok: false, status: r.status };
      const buf = await r.arrayBuffer();
      return { ok: true, status: r.status, b64: btoa(String.fromCharCode(...new Uint8Array(buf))) };
    });
    check("suggestions: backup Excel still downloads 200 (regression)", backup.ok, `status=${backup.status}`);
    if (backup.ok) {
      const { writeFileSync } = await import("node:fs");
      const bakPath = join(DATA, "backup.xlsx");
      writeFileSync(bakPath, Buffer.from(backup.b64, "base64"));
      const bakParsed = parseXlsx(bakPath);
      check("suggestions: backup Excel still has its 5 sheets", JSON.stringify(bakParsed.names) === JSON.stringify(["DNS A records", "DNS PTR records", "DHCP reservations", "DHCP leases", "Summary"]), JSON.stringify(bakParsed.names));
    }
    await page.close();
  }
  await stopServer();

  // --- phase 2: the LIVE path — a UI run flips the button on ---
  // (phase 1's runs went through the API, so the page only
  // learned about them at boot; here a click on a step's Run
  // button must make the suggestions button appear with no
  // reload at all.)
  await startServer("");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const dns = await apiFetch(page, "dns");
    check("suggestions live: fetch DNS 200 first", dns.ok && dns.body.dns_a === 8, JSON.stringify(dns.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("suggestions live: fetch DHCP 200 first", dhcp.ok && dhcp.body.reservations === 6, JSON.stringify(dhcp.body));
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-run-4", { timeout: 15000 });
    check("suggestions live: button disabled before the UI run", await page.evaluate(() => document.querySelector("#ddc-suggestions-download").disabled === true));
    await page.click("#ddc-run-4");
    await page.waitForFunction(
      () => document.querySelector("#ddc-status-4")?.textContent.includes("done — 1 finding"),
      { timeout: 30000 },
    );
    await page.waitForFunction(() => !document.querySelector("#ddc-suggestions-download").disabled, { timeout: 30000 });
    check("suggestions live: button appears after a UI step run, no reload", true);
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




