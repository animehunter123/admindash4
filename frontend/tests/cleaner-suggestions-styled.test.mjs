

// DNS/DHCP Cleaner — suggestions workbook styling (v0.0.34, item 2).
// End-to-end in real headless Chromium against the TEST-ONLY fake
// WinRM executor (AD4_CLEANER_FAKE_WINRM=1):
//
//   * the downloaded workbook has the full-context columns on
//     every sheet (Summary: Step, Step name, Hostname, IP
//     address, MAC address, Record type, Zone (DNS), Scope
//     (DHCP), Current value, What is wrong, Suggested action,
//     Value to create / fix, Reviewed; per-step sheets the same
//     minus Step + Step name);
//   * every sheet has a frozen header row + an autofilter;
//   * the header row carries the dark-blue fill, data rows
//     alternate (light-grey banding), and the Suggested-action
//     cell is coloured by kind — red = delete, green = create,
//     blue = fix, amber = review manually (checked on the
//     fixture's known rows: step 4 stale reservation red, step 3
//     stub green, step 1 dead host amber);
//   * spot-check rows carry the exact fixture values (hostname +
//     IP + MAC + zone/scope) that appear in the fixture, in the
//     Current-value and Value-to-create/fix cells as well as
//     their own columns — so a row is findable by Ctrl-F on any
//     of them in Excel and in the Windows DNS/DHCP GUI.
//
// Run: node frontend/tests/cleaner-suggestions-styled.test.mjs
//   (starts its own server on a random port and kills it)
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
  DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-styled-"));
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

// Parse a downloaded .xlsx with python3's zipfile + xml: sheet
// names, rows (header first, column-aware via the cell `r`
// attribute), AND the styling — per-cell fill colour (resolved
// through styles.xml cellXfs → fills), frozen-header panes,
// autofilters and column widths. A fill of None means "no fill
// set" (the default); rgb values are ARGB (e.g. FFFFC7CE).
function parseXlsx(path) {
  const code = `
import sys, zipfile, re, json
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
# styles: fills (fgColor of each fill) + cellXfs (fillId per style index)
fills = []
xfs = []
try:
    sroot = ET.fromstring(z.read("xl/styles.xml"))
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    for fill in sroot.findall("m:fills/m:fill", ns):
        fg = fill.find("m:patternFill/m:fgColor", ns)
        fills.append(fg.get("rgb") if fg is not None else None)
    for xf in sroot.findall("m:cellXfs/m:xf", ns):
        xfs.append(int(xf.get("fillId") or 0))
except KeyError:
    pass
def fill_of(s):
    if s is None or int(s) >= len(xfs):
        return None
    fid = xfs[int(s)]
    if fid < 2 or fid >= len(fills):
        return None  # 0/1 are the built-in none/gray125 fills
    return fills[fid]
def colidx(ref):
    n = 0
    for ch in ref:
        if ch.isalpha():
            n = n * 26 + (ord(ch.upper()) - 64)
        else:
            break
    return n - 1
def sheetdata(sheetfile):
    root = ET.fromstring(z.read(sheetfile))
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    rows = []
    rowfills = []
    for row in root.findall(".//m:row", ns):
        vals = []
        fls = []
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
                fls.append(None)
            vals[i] = val
            fls[i] = fill_of(c.get("s"))
        rows.append(vals)
        rowfills.append(fls)
    freeze = root.find(".//m:pane", ns) is not None
    autofilter = root.find(".//m:autoFilter", ns) is not None
    widths = []
    for col in root.findall(".//m:cols/m:col", ns):
        widths.append(float(col.get("width") or 0))
    return {"rows": rows, "fills": rowfills, "freeze": freeze, "autofilter": autofilter, "widths": widths}
sheets = {}
for i, name in enumerate(names, start=1):
    sheets[name] = sheetdata(f"xl/worksheets/sheet{i}.xml")
print(json.dumps({"names": names, "sheets": sheets}))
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
    const rangeSet = await page.evaluate(async () => {
      const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
      c.scan_ranges = ["10.0.1.0/24"];
      const s = await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
      return s.ok;
    });
    check("styled: scan range set to 10.0.1.0/24", rangeSet);
    const dns = await apiFetch(page, "dns");
    check("styled: fetch DNS 200", dns.ok && dns.body.dns_a === 8, JSON.stringify(dns.body));
    const dhcp = await apiFetch(page, "dhcp");
    check("styled: fetch DHCP 200", dhcp.ok && dhcp.body.reservations === 6, JSON.stringify(dhcp.body));

    for (const step of [1, 2]) {
      const r = await apiRunStep(page, step);
      const job = await pollJob(page, r.body.job_id);
      check(`styled: step ${step} job done`, job.status === "done", `status=${job.status}`);
    }
    for (const step of [4, 5, 6, 7, 8, 9, 10]) {
      const r = await apiRunStep(page, step);
      check(`styled: step ${step} runs`, r.ok, JSON.stringify(r.body).slice(0, 120));
    }
    const dry = await page.evaluate(async () => {
      const r = await fetch("/dns-dhcp-cleaner/api/step3/dry-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      return { ok: r.ok, body: r.ok ? await r.json() : await r.text() };
    });
    check("styled: step-3 dry-run plans 2 stubs", dry.ok && dry.body.planned?.length === 2, JSON.stringify(dry.body.planned?.map((p) => p.ip)));

    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-suggestions-download", { timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector("#ddc-suggestions-download").disabled, { timeout: 30000 });

    const dlDir = mkdtempSync(join(tmpdir(), "ad4-styled-dl-"));
    const cdp = await page.createCDPSession();
    await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dlDir });
    await page.click("#ddc-suggestions-download");
    const xlsxPath = await waitForDownload(dlDir);
    const parsed = parseXlsx(xlsxPath);

    const STEP_HEADERS = ["Hostname", "IP address", "MAC address", "Record type", "Zone (DNS)", "Scope (DHCP)", "Current value", "What is wrong", "Suggested action", "Value to create / fix", "Reviewed"];
    const SUMMARY_HEADERS = ["Step", "Step name", ...STEP_HEADERS];
    const expectedSheets = ["Summary", "Step 1 dead hosts", "Step 2 live no DNS", "Step 3 stub reservations", "Step 4 stale reservations", "Step 5 leases no reservation", "Step 6 inactive reservations", "Step 7 duplicate A records", "Step 8 duplicate PTR records", "Step 9 A-PTR mismatches", "Step 10 orphan PTR records"];
    check("styled: Summary first + one sheet per step", JSON.stringify(parsed.names) === JSON.stringify(expectedSheets), JSON.stringify(parsed.names));
    check("styled: Summary header is the 13 full-context columns", JSON.stringify(parsed.sheets["Summary"].rows[0]) === JSON.stringify(SUMMARY_HEADERS), JSON.stringify(parsed.sheets["Summary"].rows[0]));
    check("styled: every per-step sheet header is the 11 full-context columns", expectedSheets.slice(1).every((n) => JSON.stringify(parsed.sheets[n].rows[0]) === JSON.stringify(STEP_HEADERS)), "mismatch on some sheet");
    check("styled: every sheet has a frozen header row", expectedSheets.every((n) => parsed.sheets[n].freeze === true), JSON.stringify(expectedSheets.map((n) => [n, parsed.sheets[n].freeze])));
    check("styled: every sheet has an autofilter", expectedSheets.every((n) => parsed.sheets[n].autofilter === true), JSON.stringify(expectedSheets.map((n) => [n, parsed.sheets[n].autofilter])));
    // rust_xlsxwriter stores width + 0.7109375 (the default cell
    // padding), so assert the requested widths plus that offset.
    const widthOk = (w, want) => Math.abs(w - want - 0.7109375) < 0.01;
    check("styled: Summary column widths are set (13 columns, IP col 18, Value col 72)", parsed.sheets["Summary"].widths.length === 13 && widthOk(parsed.sheets["Summary"].widths[3], 18) && widthOk(parsed.sheets["Summary"].widths[11], 72), JSON.stringify(parsed.sheets["Summary"].widths));
    // Header fill: dark blue 2F5496 on the first header cell of every sheet.
    check("styled: header row is dark blue on every sheet", expectedSheets.every((n) => parsed.sheets[n].fills[0][0] === "FF2F5496"), JSON.stringify(expectedSheets.map((n) => parsed.sheets[n].fills[0][0])));

    const summary = parsed.sheets["Summary"];
    const rowFor = (step, ip) => summary.rows.find((r) => r[0] === String(step) && r[3] === ip);
    const fillFor = (step, ip) => {
      const i = summary.rows.findIndex((r) => r[0] === String(step) && r[3] === ip);
      return i < 0 ? null : summary.fills[i][10]; // Suggested action is col K (index 10) on Summary
    };
    // Action-cell colours by kind (ARGB fills).
    check("styled: step-4 delete action cell is red (FFC7CE)", fillFor(4, "10.0.1.30") === "FFFFC7CE", fillFor(4, "10.0.1.30"));
    check("styled: step-10 delete action cell is red (FFC7CE)", fillFor(10, "10.0.1.99") === "FFFFC7CE", fillFor(10, "10.0.1.99"));
    check("styled: step-3 create action cell is green (C6EFCE)", fillFor(3, "10.0.1.11") === "FFC6EFCE", fillFor(3, "10.0.1.11"));
    check("styled: step-5 create action cell is green (C6EFCE)", fillFor(5, "10.0.1.41") === "FFC6EFCE", fillFor(5, "10.0.1.41"));
    check("styled: step-1 review action cell is amber (FFEB9C)", fillFor(1, "10.0.1.12") === "FFFFEB9C", fillFor(1, "10.0.1.12"));
    check("styled: every action cell has one of the four kind colours", summary.rows.slice(1).every((r, i) => ["FFFFC7CE", "FFC6EFCE", "FFBDD7EE", "FFFFEB9C"].includes(summary.fills[i + 1][10])), "some action cell uncoloured");
    // Alternating row shading: the 2nd data row's Hostname cell is banded grey, the 1st is not.
    check("styled: alternating row shading (row 3 banded F2F2F2, row 2 plain)", summary.fills[1][2] === null && summary.fills[2][2] === "FFF2F2F2", `row2=${summary.fills[1][2]} row3=${summary.fills[2][2]}`);

    // Spot-check rows carry the exact fixture values.
    const stub = rowFor(3, "10.0.1.11");
    check("styled: step-3 stub row hostname + MAC + scope", stub?.[2] === "host-b.example.local" && stub?.[4] === "AA-BB-CC-00-00-02" && stub?.[7] === "10.0.1.0", JSON.stringify(stub));
    check("styled: step-3 stub row record type is the DHCP reservation to create", stub?.[5] === "DHCP reservation (to create)", JSON.stringify(stub?.[5]));
    check("styled: step-3 fix value IS the stub MAC", (stub?.[11] ?? "").includes("AA-BB-CC-00-00-02"), JSON.stringify(stub?.[11]));
    check("styled: step-3 current value says no reservation exists", (stub?.[8] ?? "").includes("No DHCP reservation exists for 10.0.1.11"), JSON.stringify(stub?.[8]));
    const stale = rowFor(4, "10.0.1.30");
    check("styled: step-4 stale row hostname + MAC + scope", stale?.[2] === "gone.example.local" && stale?.[4] === "AA-BB-CC-00-00-09" && stale?.[7] === "10.0.1.0", JSON.stringify(stale));
    check("styled: step-4 current value carries the MAC", (stale?.[8] ?? "").includes("AA-BB-CC-00-00-09"), JSON.stringify(stale?.[8]));
    check("styled: step-4 fix value names the reservation to delete", (stale?.[11] ?? "").startsWith("Delete the DHCP reservation for 10.0.1.30"), JSON.stringify(stale?.[11]));
    const blank = rowFor(5, "10.0.1.41");
    check("styled: step-5 blank-hostname lease row is findable by IP + MAC", blank?.[2] === "(no hostname)" && blank?.[4] === "AA-BB-CC-00-00-0B", JSON.stringify(blank));
    check("styled: step-5 fix value carries the lease MAC", (blank?.[11] ?? "").includes("AA-BB-CC-00-00-0B"), JSON.stringify(blank?.[11]));
    const dead = rowFor(1, "10.0.1.12");
    check("styled: step-1 dead host row hostname + zone", dead?.[2] === "host-c.example.local" && dead?.[6] === "example.local", JSON.stringify(dead));
    check("styled: step-1 action is review-manually, never a blind delete", (dead?.[10] ?? "").startsWith("Review manually"), JSON.stringify(dead?.[10]));
    const orphan = rowFor(10, "10.0.1.99");
    check("styled: step-10 orphan PTR row hostname + zone", orphan?.[2] === "ghost.example.local" && orphan?.[6] === "1.0.10.in-addr.arpa", JSON.stringify(orphan));
    check("styled: step-10 fix value names the PTR to delete", (orphan?.[11] ?? "").includes("ghost.example.local") && (orphan?.[11] ?? "").includes("10.0.1.99"), JSON.stringify(orphan?.[11]));
    const live = rowFor(2, "10.0.1.40");
    check("styled: step-2 live device row carries the IP to create the A record for", live?.[3] === "10.0.1.40" && (live?.[11] ?? "").includes("10.0.1.40"), JSON.stringify(live));
    check("styled: every Summary row starts unreviewed", summary.rows.slice(1).every((r) => r[12] === "no"));

    rmSync(dlDir, { recursive: true, force: true });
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




