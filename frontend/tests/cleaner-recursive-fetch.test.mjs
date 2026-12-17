

// DNS/DHCP Cleaner — recursive fetch + per-zone counts + Excel
// backup (v0.0.32). End-to-end in real headless Chromium against
// the TEST-ONLY fake WinRM executor (AD4_CLEANER_FAKE_WINRM=1)
// with the "multi-zone" fixture: three forward zones under
// different domain names (example.local, other.local,
// branch.local), two reverse zones, one configured zone name
// that does not exist on the server (set by the harness via the
// config save: zone2 = ghost.local), plus the null-hostname lease
// carried over from the v0.0.31 nulls fixture.
//
// What it proves, against the v0.0.31 bug (Lock's "Fetched ✓ —
// 0 A records, 171 PTR records"):
//   * the A export enumerates ALL forward zones (the old one
//     queried only zone1+zone2 — one zone twice, in the seed),
//     with per-zone counts in the API response AND the page's
//     status line, persisted across a reload;
//   * a configured zone that does not exist is warned about in
//     plain words, never silently 0;
//   * steps 1 and 4–10 + the step-3 dry-run work off the FULL
//     fetched set (counts are the contract with the Rust unit
//     tests in backend/src/apps/dnsdhcp/mod.rs);
//   * GET /dns-dhcp-cleaner/api/excel returns a real .xlsx whose
//     sheets + row counts + summary match the baseline (parsed
//     with python3 zipfile — not just HTTP 200), and refuses
//     with no baseline instead of exporting an empty workbook;
//   * the step-3 confirm dialog offers the Excel download and
//     blocks the confirm until it has happened.
//
// Run: node frontend/tests/cleaner-recursive-fetch.test.mjs
//   (starts its own servers on random ports and kills them)
import puppeteer from "puppeteer";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;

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
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-recursive-"));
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
}

async function apiFetch(page, kind) {
  return page.evaluate(async (k) => {
    const r = await fetch("/dns-dhcp-cleaner/api/fetch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: k }),
    });
    return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : await r.text() };
  }, kind);
}

async function apiRunStep(page, step) {
  return page.evaluate(async (s) => {
    const r = await fetch("/dns-dhcp-cleaner/api/run", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step: s }),
    });
    return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : await r.text() };
  }, step);
}

async function pollJob(page, jobId, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await page.evaluate(async (id) => {
      const r = await fetch(`/dns-dhcp-cleaner/api/jobs/${id}`);
      return r.ok ? r.json() : null;
    }, jobId);
    if (job && job.status !== "running") return job;
    if (Date.now() > deadline) throw new Error(`job ${jobId} did not finish (last: ${JSON.stringify(job)})`);
    await sleep(1000);
  }
}

// Parse a downloaded .xlsx with python3's zipfile + xml: sheet
// names, headers (first row), data-row counts, and whether the
// shared strings contain a needle. Returns the parsed structure.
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
                vals.append(shared[int(v.text)])
            elif v is not None:
                vals.append(v.text)
            elif is_el is not None:
                vals.append("".join(x.text or "" for x in is_el.findall(".//m:t", ns)))
            else:
                vals.append("")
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

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // --- phase 1: "multi-zone" — recursive fetch + per-zone counts --
  await startServer("multi-zone");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    // One configured zone name that does not exist on the server:
    // zone2 = ghost.local (zone1 stays example.local, which does
    // exist). The fetch must warn about it, not silently fetch 0.
    const zoneSet = await page.evaluate(async () => {
      const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
      c.sites[0].zone2 = "ghost.local";
      const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
      return s.ok;
    });
    check("multi-zone: zone2 set to a name that does not exist (ghost.local)", zoneSet);
    const dns = await apiFetch(page, "dns");
    check("multi-zone: fetch DNS 200 (13 A, 11 PTR)", dns.ok && dns.body.dns_a === 13 && dns.body.ptr === 11, JSON.stringify(dns.body));
    const byZone = Object.fromEntries((dns.body.dns_a_by_zone ?? []).map((e) => [e.zone, e.count]));
    check("multi-zone: per-zone A counts (example.local 8, other.local 3, branch.local 2)", byZone["example.local"] === 8 && byZone["other.local"] === 3 && byZone["branch.local"] === 2, JSON.stringify(dns.body.dns_a_by_zone));
    const ptrByZone = Object.fromEntries((dns.body.ptr_by_zone ?? []).map((e) => [e.zone, e.count]));
    check("multi-zone: per-zone PTR counts (9 + 2)", ptrByZone["1.0.10.in-addr.arpa"] === 9 && ptrByZone["2.0.10.in-addr.arpa"] === 2, JSON.stringify(dns.body.ptr_by_zone));
    check("multi-zone: zones found lists all three forward zones", JSON.stringify(dns.body.dns_zones) === JSON.stringify(["example.local", "other.local", "branch.local"]), JSON.stringify(dns.body.dns_zones));
    check("multi-zone: missing zone reported (ghost.local)", JSON.stringify(dns.body.missing_zones) === JSON.stringify(["ghost.local"]), JSON.stringify(dns.body.missing_zones));
    check("multi-zone: warning names the missing zone in plain words", typeof dns.body.warning === "string" && dns.body.warning.includes("ghost.local was not found on the server") && dns.body.warning.includes("fetched the 3 zones that do exist"), dns.body.warning);
    const dhcp = await apiFetch(page, "dhcp");
    check("multi-zone: fetch DHCP 200 (7 reservations, 7 leases)", dhcp.ok && dhcp.body.reservations === 7 && dhcp.body.leases === 7, JSON.stringify(dhcp.body));
    const resByScope = Object.fromEntries((dhcp.body.reservations_by_scope ?? []).map((e) => [e.scope, e.count]));
    const leaseByScope = Object.fromEntries((dhcp.body.leases_by_scope ?? []).map((e) => [e.scope, e.count]));
    check("multi-zone: per-scope counts (6+1 reservations, 6+1 leases)", resByScope["10.0.1.0"] === 6 && resByScope["10.0.2.0"] === 1 && leaseByScope["10.0.1.0"] === 6 && leaseByScope["10.0.2.0"] === 1, JSON.stringify({ resByScope, leaseByScope }));

    // The page's status lines show the same per-zone breakdown,
    // and they survive a reload (the baseline stores the records).
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-fetch-dns-status", { timeout: 15000 });
    const dnsLine = await page.evaluate(() => document.querySelector("#ddc-fetch-dns-status").textContent);
    check("multi-zone: UI Fetch DNS line shows per-zone A counts", dnsLine.includes("13 A records (example.local: 8, other.local: 3, branch.local: 2)"), dnsLine);
    check("multi-zone: UI Fetch DNS line shows per-zone PTR counts", dnsLine.includes("11 PTR records (1.0.10.in-addr.arpa: 9, 2.0.10.in-addr.arpa: 2)"), dnsLine);
    check("multi-zone: UI Fetch DNS line warns about ghost.local (no silent 0)", dnsLine.includes("ghost.local was not found on the server"), dnsLine);
    const dhcpLine = await page.evaluate(() => document.querySelector("#ddc-fetch-dhcp-status").textContent);
    check("multi-zone: UI Fetch DHCP line shows per-scope counts", dhcpLine.includes("7 reservations (10.0.1.0: 6, 10.0.2.0: 1)") && dhcpLine.includes("7 leases (10.0.1.0: 6, 10.0.2.0: 1)"), dhcpLine);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-fetch-dns-status", { timeout: 15000 });
    const dnsLine2 = await page.evaluate(() => document.querySelector("#ddc-fetch-dns-status").textContent);
    check("multi-zone: per-zone counts survive a reload", dnsLine2.includes("13 A records (example.local: 8, other.local: 3, branch.local: 2)") && dnsLine2.includes("ghost.local was not found"), dnsLine2);

    // Steps 1 and 4–10 + step-3 dry-run off the FULL fetched set.
    const step1 = await apiRunStep(page, 1);
    check("multi-zone: step 1 returns a job id", typeof step1.body.job_id === "string", JSON.stringify(step1.body));
    const done1 = await pollJob(page, step1.body.job_id);
    check("multi-zone: step 1 finds only the dead host (10.0.1.12)", done1.status === "done" && done1.findings?.length === 1 && done1.findings[0].ip === "10.0.1.12", JSON.stringify(done1.findings?.map((f) => f.ip)));
    const expectations = [[4, 1], [5, 5], [6, 1], [7, 1], [8, 2], [9, 8], [10, 1]];
    for (const [step, n] of expectations) {
      const r = await apiRunStep(page, step);
      check(`multi-zone: step ${step} finds ${n}`, r.ok && r.body.findings?.length === n, `got ${JSON.stringify(r.body.findings?.map((f) => f.ip))}`);
    }
    const step9 = await apiRunStep(page, 9);
    check("multi-zone: step 9 covers the PTR-less A in other.local (10.0.2.12)", step9.body.findings?.some((f) => f.ip === "10.0.2.12"));
    check("multi-zone: step 9 covers the PTR-less A in branch.local (10.0.3.10)", step9.body.findings?.some((f) => f.ip === "10.0.3.10"));
    const step5 = await apiRunStep(page, 5);
    check("multi-zone: step 5 reports the null-hostname lease as (no hostname)", step5.body.findings?.some((f) => f.ip === "10.0.1.41" && f.hostname === "(no hostname)"));
    const dry = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/step3/dry-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : await r.text() };
    });
    check("multi-zone: step-3 dry-run plans 6 (host-b, host-c, host-y, host-z, host-m, host-n)", dry.ok && dry.body.planned?.length === 6, JSON.stringify(dry.body.planned?.map((p) => p.ip)));
    check("multi-zone: dry-run reuses host-y's lease MAC", dry.body.planned?.some((p) => p.ip === "10.0.2.11" && p.mac === "AA-BB-CC-00-00-0B"));

    // Excel: download via the API, parse the .xlsx, check sheets.
    const xlsxPath = join(DATA, "cleaner.xlsx");
    const xlsxOk = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/excel");
      if (!r.ok) return { ok: false, status: r.status, text: await r.text() };
      const buf = await r.arrayBuffer();
      return { ok: true, status: r.status, b64: btoa(String.fromCharCode(...new Uint8Array(buf))) };
    });
    check("multi-zone: Excel download 200", xlsxOk.ok, `got ${xlsxOk.status} ${xlsxOk.text ?? ""}`);
    if (xlsxOk.ok) {
      writeFileSync(xlsxPath, Buffer.from(xlsxOk.b64, "base64"));
      const parsed = parseXlsx(xlsxPath);
      check("excel: five sheets present", JSON.stringify(parsed.names) === JSON.stringify(["DNS A records", "DNS PTR records", "DHCP reservations", "DHCP leases", "Summary"]), JSON.stringify(parsed.names));
      check("excel: A sheet header + 13 rows", JSON.stringify(parsed.sheets["DNS A records"][0]) === JSON.stringify(["Hostname", "IP", "Zone"]) && parsed.sheets["DNS A records"].length === 14, `rows=${parsed.sheets["DNS A records"].length}`);
      check("excel: PTR sheet header + 11 rows", JSON.stringify(parsed.sheets["DNS PTR records"][0]) === JSON.stringify(["IP", "Target", "Zone"]) && parsed.sheets["DNS PTR records"].length === 12, `rows=${parsed.sheets["DNS PTR records"].length}`);
      check("excel: reservations sheet header + 7 rows", JSON.stringify(parsed.sheets["DHCP reservations"][0]) === JSON.stringify(["IP", "Hostname", "MAC", "Scope", "Description"]) && parsed.sheets["DHCP reservations"].length === 8, `rows=${parsed.sheets["DHCP reservations"].length}`);
      check("excel: leases sheet header + 7 rows", JSON.stringify(parsed.sheets["DHCP leases"][0]) === JSON.stringify(["IP", "Hostname", "MAC", "State", "Scope"]) && parsed.sheets["DHCP leases"].length === 8, `rows=${parsed.sheets["DHCP leases"].length}`);
      check("excel: A sheet has host-x in other.local", parsed.sheets["DNS A records"].some((r) => r[0] === "host-x" && r[1] === "10.0.2.10" && r[2] === "other.local"));
      check("excel: leases sheet has the scope column filled", parsed.sheets["DHCP leases"].some((r) => r[0] === "10.0.2.11" && r[4] === "10.0.2.0"));
      const summary = parsed.sheets["Summary"];
      const summaryMap = Object.fromEntries(summary.slice(1).map((r) => [r[0], r[1]]));
      check("excel: summary has app + schema version /* release + schema pins move with the version (0.0.67 / schema v34) */", summaryMap["App version"] === "0.0.67" && summaryMap["Schema version"] === "34", JSON.stringify(summaryMap));
      check("excel: summary per-zone A counts match", summaryMap["A records — example.local"] === "8" && summaryMap["A records — other.local"] === "3" && summaryMap["A records — branch.local"] === "2", JSON.stringify(summaryMap));
      check("excel: summary per-scope counts match", summaryMap["Reservations — scope 10.0.2.0"] === "1" && summaryMap["Leases — scope 10.0.2.0"] === "1", JSON.stringify(summaryMap));
      check("excel: summary names the missing zone", summaryMap["Configured zones not found"] === "ghost.local", JSON.stringify(summaryMap["Configured zones not found"]));
    }

    // Step-3 flow: the confirm dialog offers the Excel download
    // and BLOCKS the confirm until it has happened.
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-dryrun-3", { timeout: 15000 });
    await page.click("#ddc-dryrun-3");
    await page.waitForSelector("#ddc-results-3 table", { timeout: 30000 });
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll("#ddc-results-3 button")];
      btns.find((b) => b.textContent.includes("Review & confirm"))?.click();
    });
    await page.waitForSelector("#ddc-confirm-dialog", { timeout: 15000 });
    check("step-3: confirm dialog offers the Excel backup button", await page.evaluate(() => !!document.querySelector("#ddc-confirm-excel")));
    // Allow the browser download to land in a temp dir.
    const dlDir = mkdtempSync(join(tmpdir(), "ad4-cleaner-dl-"));
    const cdp = await page.createCDPSession();
    await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir });
    await page.evaluate(() => {
      document.querySelector("#ddc-confirm-scope").value = "10.0.0.0, 10.0.1.0";
      document.querySelector("#ddc-confirm-backup").checked = true;
    });
    await page.click("#ddc-confirm-ok");
    await sleep(500);
    const blockedMsg = await page.evaluate(() => document.querySelector("#ddc-confirm-error")?.textContent ?? "");
    check("step-3: confirm is blocked until the Excel backup is downloaded", blockedMsg.includes("Download the Excel backup (.xlsx) above first"), blockedMsg);
    check("step-3: dialog is still open after the blocked confirm", await page.evaluate(() => !!document.querySelector("#ddc-confirm-dialog")));
    await page.click("#ddc-confirm-excel");
    await page.waitForFunction(
      () => document.querySelector("#ddc-confirm-excel-status")?.textContent.includes("downloaded ✓"),
      { timeout: 30000 },
    );
    check("step-3: dialog Excel button downloads the backup", await page.evaluate(() => document.querySelector("#ddc-confirm-excel-status").textContent.includes("downloaded ✓")));
    let landed = [];
    for (let i = 0; i < 30 && landed.length === 0; i++) {
      landed = readdirSync(dlDir).filter((f) => f.endsWith(".xlsx"));
      if (landed.length === 0) await sleep(500);
    }
    check("step-3: the .xlsx landed in Downloads", landed.length === 1, landed.join(","));
    if (landed.length === 1) {
      const parsed = parseXlsx(join(dlDir, landed[0]));
      check("step-3: the downloaded .xlsx parses with 5 sheets", parsed.names.length === 5, JSON.stringify(parsed.names));
    }
    rmSync(dlDir, { recursive: true, force: true });
    await page.evaluate(() => document.querySelector("#ddc-confirm-cancel")?.click());
    await page.close();
  }
  await stopServer();

  // --- phase 2: no baseline — the Excel button refuses -----------
  await startServer("multi-zone");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await loginAndEnable(page);
    const noBase = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/excel");
      return { ok: r.ok, status: r.status, text: await r.text() };
    });
    check("no-baseline: GET /api/excel is 400, not an empty workbook", !noBase.ok && noBase.status === 400 && noBase.text.includes("No baseline yet"), `got ${noBase.status} ${noBase.text.slice(0, 120)}`);
    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-excel-download", { timeout: 15000 });
    await page.click("#ddc-excel-download");
    await sleep(500);
    const xlStatus = await page.evaluate(() => document.querySelector("#ddc-excel-status").textContent);
    check("no-baseline: the button says so and does nothing", xlStatus.includes("No baseline yet"), xlStatus);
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




