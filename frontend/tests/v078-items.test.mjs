// v0.0.78 items harness — (1) autosort drag toast (navbar,
// ButtonBoard tile + folder modal, EN/JA, plain click and
// anonymous/power do not toast, autosort-off does not
// toast); (2) load-notes paste blocks at the BOTTOM of the
// txt + toolchain line names the actual tar; (3)
// AD4_MAIN_HOST wears the navbar site title (brand, page
// title, footer) while Manage/dataset keep the synced
// values, invalid env changes nothing; (4) Manage heading
// "Description" + version-history sentences stripped from
// user text; (5) docker-upgrade-inplace.sh logs to
// ./logs/upgradeslogs/YYYYMMDD-HHMM-upgraderesults.log with
// exit codes preserved (stubbed docker); (6) non-standard
// URL click toast (navbar, ButtonBoard tile, folder modal,
// search; copyable, comments shown, normal/short-hostname
// URLs unaffected, classifier table).
// Real Chromium + real servers throughout.
// Run: node tests/v078-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import {
  mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync,
  mkdirSync, readdirSync, chmodSync,
} from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}
const seed = () => JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
const dataJson = (dir) => JSON.parse(readFileSync(join(dir, "admindash4.json"), "utf8"));

// ---------- static: version, i18n, load notes, gitignore ----------
check("VERSION is 0.0.78", readFileSync(join(ROOT, "VERSION"), "utf8").trim() === "0.0.78");
check("changelog v0.0.78 under notes/changelogs",
  existsSync(join(ROOT, "notes/changelogs/CHANGELOG-v0.0.78.md")));
check("dataset schema stays v38",
  readFileSync(join(ROOT, "backend/src/schema.rs"), "utf8").includes("ad4_v37_to_v38]"));
check(".gitignore covers /logs/",
  readFileSync(join(ROOT, ".gitignore"), "utf8").split("\n").includes("/logs/"));
check(".dockerignore covers logs/",
  readFileSync(join(ROOT, ".dockerignore"), "utf8").split("\n").includes("logs/"));
{
  // Planted upgrade log must not ship in the source tarball:
  // run the generator's own tar exclude shape over a fake tree.
  const gen = readFileSync(join(ROOT, "Dockerfile_BuildContainer_from_cwd.sh"), "utf8");
  const excludes = [...gen.matchAll(/--exclude="([^"]+)"/g)].map((m) => m[1]);
  check("source tar excludes ./logs", excludes.includes("./logs"), excludes.join(","));
  const fake = mkdtempSync(join(tmpdir(), "ad4-v078-tar-"));
  mkdirSync(join(fake, "logs", "upgradeslogs"), { recursive: true });
  writeFileSync(join(fake, "logs", "upgradeslogs", "20261217-1200-upgraderesults.log"),
    "compose diff with per-deployment edits\n");
  writeFileSync(join(fake, "VERSION"), "0.0.78\n");
  const archive = join(tmpdir(), `ad4-v078-tar-out-${process.pid}.tar.gz`);
  execFileSync("tar", ["czf", archive,
    ...excludes.map((e) => `--exclude=${e}`), "-C", fake, "."]);
  const listing = execFileSync("tar", ["tzf", archive], { encoding: "utf8" });
  check("planted upgrade log absent from source archive",
    !listing.includes("upgraderesults") && listing.includes("VERSION"), listing);
}
{
  const cat = JSON.parse(readFileSync(join(ROOT, "i18n/catalog.json"), "utf8"));
  check("catalog keys did not drop (>= 2799 + 5 new)", Object.keys(cat).length >= 2804,
    String(Object.keys(cat).length));
  check("Manage heading key is Description / 説明",
    cat["admin.dsb_heading"]?.en === "Description" && cat["admin.dsb_heading"]?.ja === "説明",
    JSON.stringify(cat["admin.dsb_heading"]));
  const versionRef = /v\d+\.\d|§/;
  const offenders = Object.entries(cat)
    .filter(([, v]) => versionRef.test(v.en || "") || versionRef.test(v.ja || ""))
    .map(([k]) => k);
  check("no version-history references left in user text (EN+JA)", offenders.length === 0,
    offenders.join(","));
  for (const k of ["ui.autosort_drag_toast", "ui.nonstandard_url_clicked",
                   "ui.nonstandard_url_hint", "ui.nonstandard_url_copy"]) {
    check(`i18n ${k} bilingual`, !!cat[k]?.en && !!cat[k]?.ja, JSON.stringify(cat[k]));
  }
  check("AD4_MAIN_HOST Manage note mentions navbar title",
    (cat["admin.main_host_env_override"]?.en || "").includes("navbar shows it as the site title"));
}
{
  // Load-notes generator: extract its echo block and RUN it
  // with a toolchain tar from an older run.
  const gen = readFileSync(join(ROOT, "Dockerfile_BuildContainer_from_cwd.sh"), "utf8");
  const start = gen.indexOf('    echo "admindash4 $version');
  const end = gen.indexOf('  } >"/tmp/admindash4_loadnotes_');
  check("load-notes generator block found", start >= 0 && end > start);
  const block = gen.slice(start, end);
  const out = execFileSync("bash", ["-c",
    `version=0.0.78-abc1234\ntoolchain_file=admindash4_rustnpmenviron_0.0.78-2760f3b.tar\n{\n${block}\n}`],
    { encoding: "utf8" });
  const lines = out.split("\n");
  const idx = (s) => lines.findIndex((l) => l.trim() === s);
  const i1 = idx("# 1. Load it"), i2 = idx("# 2. Start it"),
        i3 = idx("# 3. Optionally install compile environment");
  const iNotes = idx("Notes:"), iData = lines.findIndex((l) => l.startsWith("DATA —"));
  check("load notes: paste blocks at the BOTTOM (Notes/DATA above #1)",
    iNotes >= 0 && iData > iNotes && i1 > iData && i2 > i1 && i3 > i2,
    JSON.stringify({ iNotes, iData, i1, i2, i3 }));
  const tail = lines.slice(i3 + 3).filter((l) => l.trim() !== "");
  check("load notes: nothing after the paste blocks but blank lines", tail.length === 0,
    tail.join(" | "));
  check("load notes: toolchain line names the ACTUAL tar (older hash)",
    lines[i3 + 1].includes("tar xf ./admindash4_rustnpmenviron_0.0.78-2760f3b.tar -C ~"),
    lines[i3 + 1]);
  check("load notes: file list names the actual toolchain tar too",
    out.includes("admindash4_rustnpmenviron_0.0.78-2760f3b.tar     (optional"));
  check("load notes: image/source lines use this build's version",
    lines[i1 + 2].includes("admindash4_dockerimage_0.0.78-abc1234.tar.bz2") &&
    lines[i1 + 6].includes("admindash4_sourcecode_0.0.78-abc1234.tar.gz"),
    lines.slice(i1, i1 + 8).join(" | "));
  check("load notes: generator resolves toolchain from /tmp actual file",
    gen.includes("ls -t /tmp/admindash4_rustnpmenviron_*.tar"));
  check("load notes: no $HOME in paste block",
    !out.slice(out.indexOf("# 1. Load it")).includes("$HOME"));
}

// ---------- upgrade script logging (stubbed docker) ----------
function stubDocker(logLines, failUp = false) {
  const dir = mkdtempSync(join(tmpdir(), "ad4-v078-stub-"));
  const calls = join(dir, "calls.log");
  writeFileSync(join(dir, "docker"), `#!/bin/bash
echo "docker $*" >> ${JSON.stringify(calls)}
if [ "$1 $2" = "compose logs" ]; then printf '%s\\n' ${logLines.map((l) => JSON.stringify(l)).join(" ")}; fi
if [ "$1 $2" = "compose ps" ]; then echo "admindash4 Up"; fi
${failUp ? 'if [ "$1 $2" = "compose up" ]; then echo "compose up exploded" >&2; exit 3; fi' : ""}
exit 0
`);
  chmodSync(join(dir, "docker"), 0o755);
  return { dir, calls: () => (existsSync(calls) ? readFileSync(calls, "utf8") : "") };
}
function fakeInstall() {
  const base = mkdtempSync(join(tmpdir(), "ad4-v078-opt-"));
  const app = join(base, "admindash4");
  mkdirSync(join(app, "data"), { recursive: true });
  writeFileSync(join(app, "docker-compose.yml"), "services: {}\n");
  writeFileSync(join(app, "data", "admindash4.json"), "{}\n");
  copyFileSync(join(ROOT, "docker-upgrade-inplace.sh"), join(app, "docker-upgrade-inplace.sh"));
  return { base, app };
}
const logFiles = (app) => {
  const d = join(app, "logs", "upgradeslogs");
  return existsSync(d) ? readdirSync(d).filter((n) => /^\d{8}-\d{4}-upgraderesults\.log$/.test(n)) : [];
};
{
  const { base, app } = fakeInstall();
  const stub = stubDocker(["INFO [boot] admindash4 0.0.78", "INFO [boot] listening"]);
  const r = spawnSync("bash", [join(app, "docker-upgrade-inplace.sh")], {
    encoding: "utf8", env: { ...process.env, PATH: `${stub.dir}:${process.env.PATH}` },
  });
  const logs = logFiles(app);
  const logText = logs.length === 1 ? readFileSync(join(app, "logs", "upgradeslogs", logs[0]), "utf8") : "";
  check("upgrade log: exit 0 on success", r.status === 0, `status=${r.status} ${r.stderr}`);
  check("upgrade log: ./logs/upgradeslogs/YYYYMMDD-HHMM-upgraderesults.log created",
    logs.length === 1, logs.join(","));
  check("upgrade log: file holds the run (reminder, clean, rollback, log path)",
    logText.includes("ALL sync servers") && logText.includes("Startup logs look clean") &&
    logText.includes("roll back") && logText.includes("Upgrade log written to"),
    logText.slice(0, 300));
  check("upgrade log: terminal output unchanged (reminder + rollback)",
    r.stdout.includes("ALL sync servers") && r.stdout.includes("roll back"));
  check("upgrade log: backup still made, compose down/up still run",
    readdirSync(base).some((n) => /^admindash4\.bak\.\d{8}-\d{4}$/.test(n)) &&
    stub.calls().includes("compose down") && stub.calls().includes("compose up -d"));
}
{
  const { app } = fakeInstall();
  const stub = stubDocker([], true);
  const r = spawnSync("bash", [join(app, "docker-upgrade-inplace.sh")], {
    encoding: "utf8", env: { ...process.env, PATH: `${stub.dir}:${process.env.PATH}` },
  });
  const logs = logFiles(app);
  const logText = logs.length ? readFileSync(join(app, "logs", "upgradeslogs", logs[0]), "utf8") : "";
  check("upgrade log: failing compose up exits non-zero (its code, 3)", r.status === 3,
    `status=${r.status}`);
  check("upgrade log: failure output is in the log file",
    logText.includes("compose up exploded"), logText.slice(-300));
}
{
  const { app } = fakeInstall();
  const stub = stubDocker(["WARN [boot] something", "ERROR refusing to load data"]);
  const r = spawnSync("bash", [join(app, "docker-upgrade-inplace.sh")], {
    encoding: "utf8", env: { ...process.env, PATH: `${stub.dir}:${process.env.PATH}` },
  });
  check("upgrade log: startup-log WARNING still exits 0 (behaviour preserved)",
    r.status === 0 && r.stdout.includes("WARNING: the startup logs contain"),
    `status=${r.status}`);
}

// ---------- servers + browser ----------
const servers = [];
function startServer(port, dataDir, extraEnv = {}) {
  const proc = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, STATIC_DIR: "../frontend/dist", DEV: "1", ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.log = "";
  proc.stdout.on("data", (d) => { proc.log += d; });
  proc.stderr.on("data", (d) => { proc.log += d; });
  servers.push(proc);
  return proc;
}
async function waitHealth(port) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/healthz`); if (r.ok) return true; } catch {}
    await sleep(200);
  }
  return false;
}
const stop = async (proc) => { try { proc.kill("SIGTERM"); } catch {} await sleep(400); };

const PORT = 20100 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v078-"));
{
  const d = seed();
  const node = (id, title, url, comments, newWindow, children = []) => ({
    id, title, url, comments, new_window: newWindow, in_navbar: true, in_cards: true,
    keywords: [], tags: [], children,
  });
  d.tree.nodes.push(
    node("zzmalsp01", "ZZMalformedSpace", "htp://exa mple.invalid/path", "note for malformed space", true),
    node("zzmalsc01", "ZZMalformedScheme", "htps://example.invalid/", "", false),
    node("zznorm001", "ZZNormalHttps", "https://example.com/", "normal note", true),
    node("zzshort01", "ZZShortHost", "cp/", "", true),
    node("zzbare001", "ZZBareHost", "ubuntu.com", "", true),
    node("zzfold001", "ZZFolder", null, "", false, [
      node("zzchild01", "ZZFolderChild", "example.com:abc/x", "folder child note", true),
    ]),
  );
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d, null, 2));
}
const mainProc = startServer(PORT, DATA);

let browser;
try {
  check("server starts", await waitHealth(PORT));
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, protocolTimeout: 120000, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, protocolTimeout: 120000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  async function newPage(lang) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1440, height: 1000 });
    if (lang) await page.setExtraHTTPHeaders({ "Accept-Language": lang });
    page.on("dialog", (d) => void d.accept());
    return { ctx, page };
  }
  const login = (page, u = "admin", p = "admin") => page.evaluate(async (u, p) => {
    await fetch("/logout", { method: "POST" }).catch(() => {});
    const r = await fetch("/login", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username: u, password: p }),
    });
    return r.status;
  }, u, p);
  const toastTexts = (page) => page.evaluate(() =>
    [...document.querySelectorAll("#toasts .toast")].map((el) => el.textContent || ""));
  async function dragAttempt(page, selector) {
    const box = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 };
    }, selector);
    if (!box) return false;
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.mouse.move(box.x + 45, box.y + 18, { steps: 8 });
    await sleep(250);
    await page.mouse.up();
    await sleep(250);
    return true;
  }

  // ---- 1+6 classifier table (JS twin) ----
  {
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    const cases = await page.evaluate(() => {
      const f = window.Ad4IsNonStandardUrl;
      const std = ["https://example.com/x", "http://cp/", "cp/", "wiki", "ubuntu.com",
        "host:8080/path", "//cdn.example.com/a.js", "/buttonboard", "mailto:a@example.com",
        "ssh://host", "https://[::1]:8080/"];
      const bad = ["htp://example.com", "http:example.com", "http://", "my server notes",
        "example.com:abc/x", "someone@example.com", "javascript:alert(1)", "C:\\Users\\x"];
      return {
        std: std.map((u) => [u, f(u)]), bad: bad.map((u) => [u, f(u)]),
      };
    });
    check("classifier: standard URLs not flagged",
      cases.std.every(([, v]) => v === false), JSON.stringify(cases.std));
    check("classifier: malformed URLs flagged",
      cases.bad.every(([, v]) => v === true), JSON.stringify(cases.bad));
    await ctx.close();
  }

  // ---- 1: autosort drag toast, navbar (admin, EN) ----
  {
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    const stamped = await page.evaluate(() =>
      document.querySelector('.side-nav li.tree-node[data-node-title="ZZNormalHttps"]')?.dataset.autosort);
    check("autosort: navbar row stamped data-autosort=1", stamped === "1", String(stamped));
    // plain click on a folder row: no toast
    await page.evaluate(() => {
      document.querySelector('.side-nav li.tree-node[data-node-title="Virtualization"] .menu-btn')?.click();
    });
    await sleep(500);
    check("autosort: plain click does not toast",
      !(await toastTexts(page)).some((t) => t.includes("autosort")),
      (await toastTexts(page)).join(" | "));
    const ok = await dragAttempt(page,
      '.side-nav li.tree-node[data-node-title="ZZNormalHttps"] a');
    const texts = await toastTexts(page);
    check("autosort: navbar drag attempt toasts why + edit pencil",
      ok && texts.some((t) => t.includes("Can't drag") && t.includes("autosort mode") &&
        t.includes("edit pencil")),
      texts.join(" | "));
    await ctx.close();
  }
  // anonymous + power: no toast (could not drag anyway)
  for (const [label, u, p] of [["anonymous", null, null], ["power (sas)", "sas", "operator"]]) {
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    if (u) await login(page, u, p);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    await dragAttempt(page, '.side-nav li.tree-node[data-node-title="ZZNormalHttps"] a');
    check(`autosort: ${label} drag attempt does not toast`,
      !(await toastTexts(page)).some((t) => t.includes("autosort")),
      (await toastTexts(page)).join(" | "));
    await ctx.close();
  }
  // JA toast
  {
    const { ctx, page } = await newPage("ja-JP");
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    await dragAttempt(page, '.side-nav li.tree-node[data-node-title="ZZNormalHttps"] a');
    check("autosort: JA drag attempt toasts in Japanese",
      (await toastTexts(page)).some((t) => t.includes("自動ソート")),
      (await toastTexts(page)).join(" | "));
    await ctx.close();
  }
  // ButtonBoard tile + folder modal row
  {
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
    const tileStamp = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll("[data-bb-tile]")];
      const t = tiles.find((el) => el.textContent.includes("ZZNormalHttps"));
      return t?.dataset.autosort;
    });
    check("autosort: ButtonBoard tile stamped, no grip",
      tileStamp === "1", String(tileStamp));
    await page.evaluate(() => {
      const tiles = [...document.querySelectorAll("[data-bb-tile]")];
      tiles.find((el) => el.textContent.includes("ZZNormalHttps"))
        ?.setAttribute("data-v078-target", "1");
    });
    await dragAttempt(page, '[data-v078-target="1"] a.bb-btn');
    check("autosort: ButtonBoard tile drag attempt toasts",
      (await toastTexts(page)).some((t) => t.includes("autosort mode")),
      (await toastTexts(page)).join(" | "));
    await page.reload({ waitUntil: "networkidle0" });
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll("[data-bb-open]")];
      btns.find((el) => el.textContent.includes("ZZFolder"))?.click();
    });
    await sleep(600);
    const rowStamp = await page.evaluate(() =>
      document.querySelector(".bb-modal-row")?.dataset.autosort);
    check("autosort: folder modal row stamped", rowStamp === "1", String(rowStamp));
    await dragAttempt(page, ".bb-modal-row a");
    check("autosort: folder modal row drag attempt toasts",
      (await toastTexts(page)).some((t) => t.includes("autosort mode")),
      (await toastTexts(page)).join(" | "));
    await ctx.close();
  }

  // ---- 6: non-standard URL click toast ----
  {
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    // navbar, new-window malformed (space in URL)
    await page.evaluate(() => {
      document.querySelector('.side-nav li.tree-node[data-node-title="ZZMalformedSpace"] a')?.click();
    });
    await sleep(600);
    let toast = await page.evaluate(() => {
      const el = document.querySelector(".toast.nonstandard");
      return el ? {
        text: el.textContent || "",
        url: el.querySelector(".nonstandard-url")?.textContent || "",
        userSelect: getComputedStyle(el.querySelector(".nonstandard-url")).userSelect,
        copy: !!el.querySelector(".nonstandard-copy"),
      } : null;
    });
    check("nonstandard: navbar click toasts URL + comments, copyable",
      !!toast && toast.url === "htp://exa mple.invalid/path" &&
      toast.text.includes("Non-standard URL clicked") &&
      toast.text.includes("note for malformed space") && toast.copy &&
      (toast.userSelect === "all" || toast.userSelect === "text"),
      JSON.stringify(toast));
    // toast persists past the plain toast lifetime, dismiss works
    await sleep(3000);
    check("nonstandard: toast does not auto-expire",
      await page.evaluate(() => !!document.querySelector(".toast.nonstandard")));
    await page.evaluate(() => document.querySelector(".nonstandard-dismiss")?.click());
    await sleep(200);
    check("nonstandard: dismiss × closes it",
      await page.evaluate(() => !document.querySelector(".toast.nonstandard")));
    // normal + short-hostname + bare host: no toast
    for (const title of ["ZZNormalHttps", "ZZShortHost", "ZZBareHost"]) {
      await page.evaluate((t) => {
        document.querySelector(`.side-nav li.tree-node[data-node-title="${t}"] a`)?.click();
      }, title);
      await sleep(500);
      check(`nonstandard: ${title} click does not toast`,
        await page.evaluate(() => !document.querySelector(".toast.nonstandard")));
    }
    // search result click (close the external tabs the
    // normal-URL clicks opened; they hang on no-internet)
    for (const pg of await ctx.pages()) if (pg !== page) await pg.close().catch(() => {});
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#q", { visible: true, timeout: 15000 });
    await page.evaluate(() => document.querySelector("#q")?.focus());
    await page.keyboard.type("ZZMalformedSpace");
    await sleep(800);
    await page.evaluate(() => {
      const res = [...document.querySelectorAll("#results a.res")];
      res.find((el) => el.textContent.includes("ZZMalformedSpace"))?.click();
    });
    await sleep(600);
    toast = await page.evaluate(() => {
      const el = document.querySelector(".toast.nonstandard");
      return el ? { url: el.querySelector(".nonstandard-url")?.textContent || "",
                    text: el.textContent || "" } : null;
    });
    check("nonstandard: search result click toasts URL + comments",
      !!toast && toast.url === "htp://exa mple.invalid/path" &&
      toast.text.includes("note for malformed space"),
      JSON.stringify(toast));
    await ctx.close();
  }
  {
    // ButtonBoard tile, same-tab malformed: attempt opens in
    // a new tab, this page + toast stay.
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
    // record the open attempt: an unknown scheme may not
    // actually create a tab (browser decides), so assert
    // window.open was called with the raw URL
    await page.evaluate(() => {
      window.__openCalls = [];
      const orig = window.open.bind(window);
      window.open = (...a) => { window.__openCalls.push(a); return orig(...a); };
    });
    const tileBox = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll("[data-bb-tile] a.bb-btn")];
      const el = tiles.find((e) => e.textContent.includes("ZZMalformedScheme"));
      el?.scrollIntoView({ block: "center" });
      const r = el?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    });
    await page.mouse.click(tileBox.x, tileBox.y);
    await sleep(800);
    const toast = await page.evaluate(() => {
      const el = document.querySelector(".toast.nonstandard");
      return el ? { url: el.querySelector(".nonstandard-url")?.textContent || "",
                    text: el.textContent || "" } : null;
    });
    check("nonstandard: ButtonBoard same-tab click toasts, page stays",
      !!toast && toast.url === "htps://example.invalid/" &&
      page.url().includes("/buttonboard"),
      JSON.stringify(toast) + " " + page.url());
    const openCalls = await page.evaluate(() => window.__openCalls);
    check("nonstandard: same-tab attempt calls window.open(raw, _blank)",
      openCalls.length === 1 && openCalls[0][0] === "htps://example.invalid/" &&
      openCalls[0][1] === "_blank",
      JSON.stringify(openCalls));
    // folder modal child
    await page.evaluate(() => {
      document.querySelector(".nonstandard-dismiss")?.click();
      const btns = [...document.querySelectorAll("[data-bb-open]")];
      btns.find((el) => el.textContent.includes("ZZFolder"))?.click();
    });
    await sleep(600);
    await page.evaluate(() => document.querySelector(".bb-modal-row a")?.click());
    await sleep(600);
    const toast2 = await page.evaluate(() => {
      const el = document.querySelector(".toast.nonstandard");
      return el ? { url: el.querySelector(".nonstandard-url")?.textContent || "",
                    text: el.textContent || "" } : null;
    });
    check("nonstandard: folder modal click toasts URL + comments",
      !!toast2 && toast2.url === "example.com:abc/x" &&
      toast2.text.includes("folder child note"),
      JSON.stringify(toast2));
    await ctx.close();
  }

  // ---- 4: Manage heading + stripped sentences ----
  {
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
    const manage = await page.evaluate(() => ({
      heading: document.querySelector(".default-site-board-section h2")?.textContent?.trim(),
      text: document.querySelector("main")?.innerText || "",
    }));
    check("manage: top section heading is Description",
      manage.heading === "Description", String(manage.heading));
    check("manage: no Default site board heading / v3.5 sentence",
      !manage.text.includes("Default site board") && !manage.text.includes("v3.5") &&
      manage.text.includes("pencils are always visible"),
      manage.text.slice(0, 200));
    await page.goto(`${BASE}/admin/history`, { waitUntil: "networkidle0" });
    const hist = await page.evaluate(() => document.querySelector("main")?.innerText || "");
    check("history: no v3.2 / v0.0.42 sentences",
      !hist.includes("v3.2") && !hist.includes("v0.0.42"), hist.slice(0, 200));
    await ctx.close();
  }

  // ---- 3: AD4_MAIN_HOST wears the navbar title ----
  {
    const PM = PORT + 400;
    const DM = mkdtempSync(join(tmpdir(), "ad4-v078-mainhost-"));
    const d = seed();
    d.site.site_title = "synced-title";
    d.site.canonical_host = "synced-host";
    writeFileSync(join(DM, "admindash4.json"), JSON.stringify(d, null, 2));
    const proc = startServer(PM, DM, { AD4_MAIN_HOST: "dash-main" });
    check("main-host copy starts", await waitHealth(PM));
    check("boot log names navbar title effect",
      proc.log.includes("navbar title shows it"), proc.log.slice(0, 400));
    const { ctx, page } = await newPage("en-US");
    await page.goto(`http://127.0.0.1:${PM}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`http://127.0.0.1:${PM}/`, { waitUntil: "networkidle0" });
    const home = await page.evaluate(() => ({
      brand: document.querySelector("a.brand.side-home .side-label")?.textContent?.trim(),
      docTitle: document.title,
      footer: document.querySelector("footer.site-footer")?.textContent || "",
      sideFoot: document.querySelector(".side-foot")?.textContent || "",
    }));
    check("main-host: navbar brand shows env value as site title",
      home.brand === "dash-main", JSON.stringify(home));
    check("main-host: page <title> + footers show env value",
      home.docTitle.includes("dash-main") && home.footer.includes("dash-main") &&
      home.sideFoot.includes("dash-main"), JSON.stringify(home));
    await page.goto(`http://127.0.0.1:${PM}/admin/tree`, { waitUntil: "networkidle0" });
    const manage = await page.evaluate(() => ({
      heading: document.querySelector("main h1")?.textContent || "",
      titleInput: document.querySelector('input[name="site_title"]')?.value,
      hostInput: document.querySelector('input[name="canonical_host"]')?.value,
      envText: document.querySelector("[data-main-host-env]")?.textContent || "",
      brand: document.querySelector("a.brand.side-home .side-label")?.textContent?.trim(),
    }));
    check("main-host: Manage keeps synced title/host values, brand shows env",
      manage.titleInput === "synced-title" && manage.hostInput === "synced-host" &&
      manage.heading.includes("synced-title") && manage.brand === "dash-main" &&
      manage.envText.includes("navbar shows it as the site title"),
      JSON.stringify(manage));
    const ds = dataJson(DM);
    check("main-host: dataset site_title/canonical_host unchanged",
      ds.site.site_title === "synced-title" && ds.site.canonical_host === "synced-host",
      JSON.stringify({ t: ds.site.site_title, h: ds.site.canonical_host }));
    await ctx.close();
    await stop(proc);
    // unset: synced title everywhere
    const proc2 = startServer(PM, DM, {});
    check("main-host unset copy starts", await waitHealth(PM));
    const html = await (await fetch(`http://127.0.0.1:${PM}/`)).text();
    check("main-host unset: navbar title is the synced site title",
      html.includes("synced-title") && !html.includes("dash-main"));
    await stop(proc2);
    // invalid env: no title change
    const proc3 = startServer(PM, DM, { AD4_MAIN_HOST: "bad host/path" });
    check("main-host invalid copy starts", await waitHealth(PM));
    const html3 = await (await fetch(`http://127.0.0.1:${PM}/`)).text();
    check("main-host invalid: title unchanged (synced value)",
      html3.includes("synced-title") && !html3.includes("bad host/path"));
    await stop(proc3);
  }

  // ---- 1: autosort off -> no stamp, no toast ----
  {
    const PO = PORT + 500;
    const DO = mkdtempSync(join(tmpdir(), "ad4-v078-autosortoff-"));
    const d = seed();
    // schema 38 so the v32->v33 migration (which forces
    // autosort masters ON once) does not undo the off state
    d.schema_version = 38;
    d.site.autosort = false;
    d.site.autosort_navbar = false;
    writeFileSync(join(DO, "admindash4.json"), JSON.stringify(d, null, 2));
    const proc = startServer(PO, DO);
    check("autosort-off copy starts", await waitHealth(PO));
    const { ctx, page } = await newPage("en-US");
    await page.goto(`http://127.0.0.1:${PO}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`http://127.0.0.1:${PO}/`, { waitUntil: "networkidle0" });
    const stamped = await page.evaluate(() =>
      document.querySelectorAll('.side-nav li.tree-node[data-autosort="1"]').length);
    check("autosort off: no navbar rows stamped", stamped === 0, String(stamped));
    await ctx.close();
    await stop(proc);
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const p of servers) { try { p.kill("SIGTERM"); } catch {} }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
