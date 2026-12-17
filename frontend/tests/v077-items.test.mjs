// v0.0.77 items harness — (1) changelogs under
// notes/changelogs/, top level clean; (2) docker-restart /
// docker-stop / docker-upgrade-inplace scripts (stubbed
// docker: backup copy, refuse existing .bak, sync reminder,
// log grep clean vs WARN, rollback text); (3) history
// descriptions render ONLY the browser language (old
// bilingual sync entries split, new entries stored {en,ja},
// sync conflict resolve, undo toast verb); (4) load-notes
// generator shape (blank line, # 1 Load it / # 2 Start it
// with the or... upgrade line / # 3 compile environment,
// blank line); (5) AD4_MAIN_HOST superficial override
// (Manage shows it read-only, dataset/synced value
// unchanged, brand link uses it on a short hostname);
// (6) nav-expand-all first click closes all.
// Real Chromium + real servers throughout.
// Run: node tests/v077-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn, execFileSync } from "node:child_process";
import {
  mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync,
  mkdirSync, readdirSync, statSync, chmodSync,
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

// ---------- 1+2+4 static: layout, scripts, load notes ----------
check("VERSION is 0.0.77 or later (v0.0.78: load-notes order changed)",
  /^0\.0\.(7[7-9]|[89]\d)$/.test(readFileSync(join(ROOT, "VERSION"), "utf8").trim()));
check("no CHANGELOG*.md at top level",
  readdirSync(ROOT).filter((n) => /^CHANGELOG.*\.md$/.test(n)).length === 0);
const changelogs = readdirSync(join(ROOT, "notes/changelogs")).filter((n) => /^CHANGELOG-v.*\.md$/.test(n));
check("changelogs all under notes/changelogs (incl. v0.0.77)",
  changelogs.length >= 41 && changelogs.includes("CHANGELOG-v0.0.77.md") && changelogs.includes("CHANGELOG-v0.0.37.md"),
  changelogs.join(","));
for (const s of ["docker-restart-containers.sh", "docker-stop-containers.sh", "docker-upgrade-inplace.sh"]) {
  const p = join(ROOT, s);
  check(`${s} exists + executable`, existsSync(p) && (statSync(p).mode & 0o111) !== 0);
  execFileSync("bash", ["-n", p]);
}
check("old restart-docker-containers.sh is gone", !existsSync(join(ROOT, "restart-docker-containers.sh")));
const compose = readFileSync(join(ROOT, "docker-compose.yml"), "utf8");
check("compose explains AD4_MAIN_HOST superficial/not synced",
  compose.includes("SUPERFICIAL") && compose.includes("never syncs") && compose.includes("docker compose up -d app"));

// Load-notes generator: extract its echo block and RUN it.
{
  const gen = readFileSync(join(ROOT, "Dockerfile_BuildContainer_from_cwd.sh"), "utf8");
  const start = gen.indexOf('    echo "admindash4 $version');
  const end = gen.indexOf('  } >"/tmp/admindash4_loadnotes_');
  check("load-notes generator block found", start >= 0 && end > start);
  const block = gen.slice(start, end);
  const out = execFileSync("bash", ["-c", `version=0.0.77-abc1234\n{\n${block}\n}`], { encoding: "utf8" });
  const lines = out.split("\n");
  const i1 = lines.findIndex((l) => l.trim() === "# 1. Load it");
  const i2 = lines.findIndex((l) => l.trim() === "# 2. Start it");
  const i3 = lines.findIndex((l) => l.trim() === "# 3. Optionally install compile environment");
  check("load notes: blank line before # 1. Load it", i1 > 0 && lines[i1 - 1] === "", JSON.stringify(lines.slice(i1 - 2, i1 + 2)));
  check("load notes: sections in order 1/2/3", i1 >= 0 && i2 > i1 && i3 > i2);
  check("load notes: step 1 backs up BEFORE load/tar (prev tag + cp + marker)",
    lines[i1 + 1].includes("docker image tag admindash4:latest admindash4:prev-$TS") &&
    lines[i1 + 1].includes("cp -rpv /opt/admindash4 /opt/admindash4.bak.$TS") &&
    lines[i1 + 1].includes(".ad4-upgrade-backup"),
    lines[i1 + 1]);
  check("load notes: step 1 lines",
    lines[i1 + 2].includes("bzcat admindash4_dockerimage_0.0.77-abc1234.tar.bz2 | docker load") &&
    lines[i1 + 3].includes("docker image tag admindash4:latest admindash4:0.0.77-abc1234") &&
    lines[i1 + 4].includes("bzcat admindash4_dockerimage_nginx_alpine_0.0.77-abc1234.tar.bz2 | docker load") &&
    lines[i1 + 5].includes("docker image tag nginx:alpine nginx:latest") &&
    lines[i1 + 6].includes("mkdir -p /opt/admindash4 && tar xzf admindash4_sourcecode_0.0.77-abc1234.tar.gz -C /opt/admindash4"),
    lines.slice(i1, i1 + 8).join(" | "));
  check("load notes: step 2 up -d or... upgrade script",
    lines[i2 + 1].includes("cd /opt/admindash4 && docker compose up -d") &&
    lines[i2 + 2].trim() === "or..." &&
    lines[i2 + 3].includes("cd /opt/admindash4 && ./docker-upgrade-inplace.sh"),
    lines.slice(i2, i2 + 5).join(" | "));
  check("load notes: step 3 toolchain + blank line at end of block",
    lines[i3 + 1].includes("tar xf ./admindash4_rustnpmenviron_0.0.77-abc1234.tar -C ~") &&
    lines[i3 + 2].includes(". ~/.local/admindash4-toolchain/env.sh") &&
    lines[i3 + 3] === "",
    lines.slice(i3, i3 + 5).join(" | "));
  check("load notes: no $HOME in paste block", !out.slice(out.indexOf("# 1. Load it")).includes("$HOME"));
  check("load notes: paste blocks at the bottom (v0.0.78)",
    out.indexOf("Notes:") < out.indexOf("# 1. Load it"));
}

// ---------- 2 stubbed docker: upgrade / stop / restart ----------
function stubDocker(logLines) {
  const dir = mkdtempSync(join(tmpdir(), "ad4-v077-stub-"));
  const calls = join(dir, "calls.log");
  writeFileSync(join(dir, "docker"), `#!/bin/bash
echo "docker $*" >> ${JSON.stringify(calls)}
if [ "$1 $2" = "compose logs" ]; then printf '%s\\n' ${logLines.map((l) => JSON.stringify(l)).join(" ")}; fi
if [ "$1 $2" = "compose ps" ]; then echo "admindash4 Up"; fi
exit 0
`);
  chmodSync(join(dir, "docker"), 0o755);
  return { dir, calls: () => (existsSync(calls) ? readFileSync(calls, "utf8") : "") };
}
function fakeInstall() {
  const base = mkdtempSync(join(tmpdir(), "ad4-v077-opt-"));
  const app = join(base, "admindash4");
  mkdirSync(join(app, "data"), { recursive: true });
  writeFileSync(join(app, "docker-compose.yml"), "services: {}\n");
  writeFileSync(join(app, "data", "admindash4.json"), "{}\n");
  copyFileSync(join(ROOT, "docker-upgrade-inplace.sh"), join(app, "docker-upgrade-inplace.sh"));
  return { base, app };
}
{
  const { base, app } = fakeInstall();
  const stub = stubDocker(["INFO [boot] admindash4 0.0.77", "INFO [boot] listening"]);
  const out = execFileSync("bash", [join(app, "docker-upgrade-inplace.sh")], {
    encoding: "utf8", env: { ...process.env, PATH: `${stub.dir}:${process.env.PATH}` },
  });
  const baks = readdirSync(base).filter((n) => /^admindash4\.bak\.\d{8}-\d{4}$/.test(n));
  check("upgrade: timestamped .bak copy made with data inside",
    baks.length === 1 && existsSync(join(base, baks[0], "data", "admindash4.json")) &&
    existsSync(join(base, baks[0], "docker-compose.yml")), baks.join(","));
  check("upgrade: sync-simultaneously reminder echoed", out.includes("ALL sync servers") && out.includes("SIMULTANEOUSLY"));
  check("upgrade: compose down then up -d, logs checked",
    stub.calls().includes("compose down") && stub.calls().includes("compose up -d") && stub.calls().includes("compose logs"));
  check("upgrade: clean logs said clean + rollback printed",
    out.includes("Startup logs look clean") && out.includes("roll back") && out.includes(baks[0]));
  check("upgrade standalone: prev image tagged + rollback retag line",
    /image tag admindash4:latest admindash4:prev-\d{8}-\d{4}/.test(stub.calls()) &&
    /docker image tag admindash4:prev-\d{8}-\d{4} admindash4:latest/.test(out), stub.calls());
  check("upgrade standalone: compose matches backup, no diff warning",
    out.includes("docker-compose.yml matches the backup"));
  // existing .bak at the script's timestamp: refuses.
  // (Pre-create this minute's and next minute's names so the
  // test cannot flake across a minute boundary.)
  const fmt = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  for (const off of [0, 60000]) mkdirSync(join(base, `admindash4.bak.${fmt(new Date(Date.now() + off))}`), { recursive: true });
  let refused = "";
  try {
    execFileSync("bash", [join(app, "docker-upgrade-inplace.sh")], {
      encoding: "utf8", env: { ...process.env, PATH: `${stub.dir}:${process.env.PATH}` },
    });
  } catch (e) { refused = String(e.stdout || "") + String(e.stderr || ""); }
  check("upgrade: existing .bak refused, nothing merged/deleted",
    refused.includes("already exists"), refused.slice(0, 200));
}
{
  const { app } = fakeInstall();
  const stub = stubDocker(["WARN [boot] DEFAULT_SITE_BOARD names no existing tree", "ERROR refusing to load data"]);
  const out = execFileSync("bash", [join(app, "docker-upgrade-inplace.sh")], {
    encoding: "utf8", env: { ...process.env, PATH: `${stub.dir}:${process.env.PATH}` },
  });
  check("upgrade: WARN/ERROR logs shouted with the lines named",
    out.includes("WARNING: the startup logs contain") && out.includes("refusing to load data") &&
    out.includes("Make sure you are cool with the above BEFORE going on"));
}
{
  // load-notes step 1 already made the pre-overwrite backup
  // (marker present, live compose overwritten by the tar):
  // the script reuses it, diffs compose, warns, retags prev.
  const { base, app } = fakeInstall();
  const bak = join(base, "admindash4.bak.20261217-0900");
  mkdirSync(join(bak, "data"), { recursive: true });
  writeFileSync(join(bak, "docker-compose.yml"), "services:\n  app:\n    environment:\n      AD4_MAIN_HOST: dash-main\n");
  writeFileSync(join(bak, "data", "admindash4.json"), "{}\n");
  writeFileSync(join(app, ".ad4-upgrade-backup"), `${bak}\nadmindash4:prev-20261217-0900\n`);
  const stub = stubDocker(["INFO [boot] admindash4 0.0.77"]);
  const out = execFileSync("bash", [join(app, "docker-upgrade-inplace.sh")], {
    encoding: "utf8", env: { ...process.env, PATH: `${stub.dir}:${process.env.PATH}` },
  });
  check("upgrade reuse: pre-overwrite backup reused, no second .bak",
    out.includes("reusing the pre-overwrite backup") &&
    readdirSync(base).filter((n) => n.includes(".bak.")).length === 1, out.slice(0, 400));
  check("upgrade reuse: compose diff warning names overwritten edits",
    out.includes("docker-compose.yml DIFFERS") && out.includes("AD4_MAIN_HOST"), out.slice(0, 600));
  check("upgrade reuse: rollback retags prev image, marker consumed",
    out.includes("docker image tag admindash4:prev-20261217-0900 admindash4:latest") &&
    !existsSync(join(app, ".ad4-upgrade-backup")));
}
{
  const { app } = fakeInstall();
  const stub = stubDocker([]);
  const env = { ...process.env, PATH: `${stub.dir}:${process.env.PATH}` };
  copyFileSync(join(ROOT, "docker-stop-containers.sh"), join(app, "docker-stop-containers.sh"));
  copyFileSync(join(ROOT, "docker-restart-containers.sh"), join(app, "docker-restart-containers.sh"));
  const stopOut = execFileSync("bash", [join(app, "docker-stop-containers.sh")], { encoding: "utf8", env });
  check("stop: compose down + rm -f both containers, data untouched note",
    stub.calls().includes("compose down") && stub.calls().includes("rm -f admindash4") &&
    stub.calls().includes("rm -f admindash4-nginx") && stopOut.includes("./data untouched"), stub.calls());
  const before = stub.calls().length;
  execFileSync("bash", [join(app, "docker-restart-containers.sh")], { encoding: "utf8", env });
  const restartCalls = stub.calls().slice(before);
  check("restart: down then up -d then ps",
    restartCalls.indexOf("compose down") >= 0 &&
    restartCalls.indexOf("compose up -d") > restartCalls.indexOf("compose down") &&
    restartCalls.includes("compose ps"), restartCalls);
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

const PORT = 19900 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v077-"));
const OLD_BILINGUAL =
  'Sync: received by sync — version abc123 from "copyB" (2026-12-17T00:00:00Z), content def456. ' +
  "This backup holds the state from BEFORE the sync — restoring it undoes the sync. / " +
  "同期: received by sync — 「copyB」からのバージョン abc123（2026-12-17T00:00:00Z）、内容 def456。" +
  "このバックアップは同期前の状態です。復元すると同期を取り消せます。";
{
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed(), null, 2));
  // an old (pre-v0.0.77) bilingual history entry, both stores
  const hist = join(DATA, "history", "admindash4");
  mkdirSync(hist, { recursive: true });
  writeFileSync(join(hist, "20261201-000000.json"), JSON.stringify(seed(), null, 2));
  writeFileSync(join(hist, "descriptions.json"), JSON.stringify({ "20261201-000000.json": OLD_BILINGUAL }, null, 2));
  const bak = join(DATA, "backups", "20261201-000000-000");
  mkdirSync(bak, { recursive: true });
  writeFileSync(join(bak, "admindash4.json"), JSON.stringify(seed(), null, 2));
  writeFileSync(join(bak, "manifest.json"), JSON.stringify({
    app_version: "0.0.76", timestamp: "2026-12-01T00:00:00Z", files: [],
    minidiff: [], description: OLD_BILINGUAL, semantics: "before",
  }, null, 2));
}
const mainProc = startServer(PORT, DATA);

let browser;
try {
  check("server starts", await waitHealth(PORT));
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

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

  // ---- 6: expand-all first click closes (fresh load)
  {
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    const state = () => page.evaluate(() => ({
      label: document.querySelector("#nav-expand-all .side-label")?.textContent?.trim(),
      states: [...document.querySelectorAll(".side-nav details.side-bookmarks")].map((d) => d.open),
    }));
    let st = await state();
    check("expand-all fresh load: something open, label Close all",
      st.states.some(Boolean) && st.label === "Close all", JSON.stringify(st));
    await page.click("#nav-expand-all"); await sleep(300);
    st = await state();
    check("expand-all FIRST click closes all (label Open all)",
      st.states.every((s) => !s) && st.label === "Open all", JSON.stringify(st));
    await page.click("#nav-expand-all"); await sleep(300);
    st = await state();
    check("expand-all second click opens all",
      st.states.every(Boolean) && st.label === "Close all", JSON.stringify(st));
    await ctx.close();
  }

  // ---- 3: history language, old bilingual + new mutation + undo toast
  for (const [lang, want, unwanted] of [
    ["en-US", "Sync: received by sync", "同期"],
    ["ja-JP", "同期: 同期で受信しました", "Sync: received"],
  ]) {
    const { ctx, page } = await newPage(lang);
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`${BASE}/admin/history`, { waitUntil: "networkidle0" });
    const text = await page.evaluate(() => document.querySelector("#history-tables")?.innerText || "");
    check(`history (${lang}): old sync entry shows ONLY browser language`,
      text.includes(want) && !text.includes(unwanted), text.slice(0, 300));
    // undo toast verb
    const toastText = await page.evaluate(async () => {
      window.Ad4Undo?.show("v077-fake-token", "V077 item");
      await new Promise((r) => setTimeout(r, 300));
      return document.querySelector(".toast.undo .undo-msg")?.textContent || "";
    });
    check(`undo toast (${lang}): verb localized`,
      lang.startsWith("ja") ? toastText.includes("「V077 item」を削除しました") : toastText.includes("Deleted “V077 item”"),
      toastText);
    await ctx.close();
  }
  {
    // new mutation described in both languages on disk,
    // rendered per browser
    const { ctx, page } = await newPage("en-US");
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.evaluate(async () => {
      await fetch("/panels/board/posts", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ author: "admin", title: "V077 history post", html: "<p>x</p>" }),
      });
    });
    await sleep(400);
    const descs = JSON.parse(readFileSync(join(DATA, "history", "admindash4", "descriptions.json"), "utf8"));
    const newest = Object.values(descs).find((d) => typeof d === "object" && d.en?.includes("V077 history post"));
    check("new history entry stored as {en,ja}",
      !!newest && typeof newest.ja === "string" && newest.ja.includes("V077 history post") && newest.ja !== newest.en,
      JSON.stringify(newest));
    await page.setExtraHTTPHeaders({ "Accept-Language": "ja-JP" });
    await page.goto(`${BASE}/admin/history`, { waitUntil: "networkidle0" });
    const text = await page.evaluate(() => document.querySelector("#history-tables")?.innerText || "");
    check("history (ja): new entry in Japanese, no English sentence",
      !!newest && text.includes(newest.ja) && !text.includes(newest.en), text.slice(0, 300));
    await ctx.close();
  }

  // ---- 5: AD4_MAIN_HOST superficial override
  {
    const PM = PORT + 400;
    const DM = mkdtempSync(join(tmpdir(), "ad4-v077-mainhost-"));
    const d = seed();
    d.site.canonical_host = "synced-host";
    writeFileSync(join(DM, "admindash4.json"), JSON.stringify(d, null, 2));
    const proc = startServer(PM, DM, { AD4_MAIN_HOST: "dash-main" });
    check("main-host copy starts", await waitHealth(PM));
    check("boot log names AD4_MAIN_HOST override", proc.log.includes("AD4_MAIN_HOST"), proc.log.slice(0, 400));
    const { ctx, page } = await newPage("en-US");
    await page.goto(`http://127.0.0.1:${PM}/login`, { waitUntil: "domcontentloaded" });
    await login(page);
    await page.goto(`http://127.0.0.1:${PM}/admin/tree`, { waitUntil: "networkidle0" });
    const manage = await page.evaluate(() => ({
      envNote: document.querySelector("[data-main-host-env]")?.getAttribute("data-main-host-env"),
      envText: document.querySelector("[data-main-host-env]")?.textContent || "",
      input: document.querySelector('input[name="canonical_host"]')?.value,
    }));
    check("Manage shows AD4_MAIN_HOST read-only, input still synced value",
      manage.envNote === "dash-main" && manage.input === "synced-host" &&
      manage.envText.includes("not synced"), JSON.stringify(manage));
    check("dataset canonical_host unchanged by env",
      dataJson(DM).site.canonical_host === "synced-host", dataJson(DM).site.canonical_host);
    // brand link on a short hostname uses the env value
    const html = await (await fetch(`http://127.0.0.1:${PM}/`, {
      headers: { "x-admindash4-short-host": "cp" },
    })).text();
    check("brand/home link uses AD4_MAIN_HOST on short hostname",
      html.includes('href="http://dash-main/"'), html.slice(0, 200));
    const htmlMain = await (await fetch(`http://127.0.0.1:${PM}/`)).text();
    check("brand/home link is / on the main hostname", htmlMain.includes('href="/"'));
    await ctx.close();
    await stop(proc);
  }

  // ---- 3 sync: conflict resolve -> history single-language
  {
    const PA = PORT + 500, PB = PORT + 501;
    const DA = mkdtempSync(join(tmpdir(), "ad4-v077-syncA-"));
    const DB = mkdtempSync(join(tmpdir(), "ad4-v077-syncB-"));
    const mkSync = (dir, name, peerPort) => {
      writeFileSync(join(dir, "admindash4.json"), JSON.stringify(seed(), null, 2));
      mkdirSync(join(dir, "sync"), { recursive: true });
      writeFileSync(join(dir, "sync", "config.json"), JSON.stringify({
        enabled: true, node_id: name + "0000000000000000000000000000",
        node_name: name, token: "v077-harness-token",
        peers: [{ name: "peer", url: `http://127.0.0.1:${peerPort}` }],
        poll_secs: 2, reload_secs: 30,
      }, null, 2));
    };
    mkSync(DA, "copyA", PB); mkSync(DB, "copyB", PA);
    let procA = startServer(PA, DA);
    let procB = startServer(PB, DB);
    check("sync copies start", (await waitHealth(PA)) && (await waitHealth(PB)));
    const { ctx, page } = await newPage("en-US");
    const loginAt = async (base) => {
      await page.goto(`${base}/login`, { waitUntil: "domcontentloaded" });
      await login(page);
    };
    const syncNow = () => page.evaluate(async () => {
      await fetch("/admin/sync/now", { method: "POST" }).catch(() => {});
    });
    const editPost = async (base, title) => {
      await loginAt(base);
      await page.evaluate(async (title) => {
        await fetch("/panels/board/posts", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ author: "admin", title, html: "<p>side</p>" }),
        });
      }, title);
    };
    await loginAt(`http://127.0.0.1:${PA}`);
    for (let i = 0; i < 20; i++) { await syncNow(); await sleep(600); }
    await stop(procB);
    await editPost(`http://127.0.0.1:${PA}`, "V077 conflict side A");
    await stop(procA);
    procB = startServer(PB, DB); await waitHealth(PB);
    await editPost(`http://127.0.0.1:${PB}`, "V077 conflict side B");
    procA = startServer(PA, DA); await waitHealth(PA);
    await loginAt(`http://127.0.0.1:${PA}`);
    let conflict = false;
    for (let i = 0; i < 30 && !conflict; i++) {
      await syncNow(); await sleep(700);
      await page.goto(`http://127.0.0.1:${PA}/sync`, { waitUntil: "domcontentloaded" });
      conflict = await page.evaluate(() => document.querySelectorAll("form[data-sync-resolve]").length >= 2);
    }
    check("sync conflict reached (resolve forms shown)", conflict);
    // keep the OTHER copy's version so this copy applies it
    // and writes a sync history entry
    const clicked = await page.evaluate(() => {
      const forms = [...document.querySelectorAll("form[data-sync-resolve]")];
      const target = forms.find((f) => (f.closest(".sync-candidate")?.textContent || "").includes("copyB")) || forms[forms.length - 1];
      target.querySelector("button[type=submit]")?.click();
      return forms.length;
    });
    await sleep(600);
    // resolve asks EUConfirm first (sync.ts confirmSubmit)
    await page.waitForSelector("#confirm-modal[open] #confirm-ok", { timeout: 10000 });
    await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
    await sleep(2000);
    check("conflict resolved via Sync page", clicked >= 2);
    await page.goto(`http://127.0.0.1:${PA}/admin/history`, { waitUntil: "domcontentloaded" }); await sleep(600);
    let text = await page.evaluate(() => document.querySelector("#history-tables")?.innerText || "");
    check("history (en) after resolve: sync entry English only",
      /Sync: (conflict resolved|received by sync)/.test(text) && !text.includes("同期:"), text.slice(0, 400));
    await page.setExtraHTTPHeaders({ "Accept-Language": "ja-JP" });
    await page.goto(`http://127.0.0.1:${PA}/admin/history`, { waitUntil: "domcontentloaded" }); await sleep(600);
    text = await page.evaluate(() => document.querySelector("#history-tables")?.innerText || "");
    check("history (ja) after resolve: sync entry Japanese only",
      text.includes("同期:") && !/Sync: (conflict resolved|received by sync)/.test(text), text.slice(0, 400));
    await stop(procA); await stop(procB);
    await ctx.close();
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const p of servers) { try { p.kill("SIGTERM"); } catch {} }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
