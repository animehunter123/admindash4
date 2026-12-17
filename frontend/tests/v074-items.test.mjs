// v0.0.74 items harness — (1) power = Message Board + Kanban
// only, sas is power, none/none read-only everywhere, custom
// matrix preserved on upgrade; (2) schema upgrade safety:
// old datasets (v33/v35/v36 shapes) boot + migrate with the
// pre-upgrade bytes kept in history, garbage/newer schema
// versions refuse to boot with the file untouched;
// (3) sync conflict minidiff + export zip, Lock's
// container01/02 scenario with two real server processes;
// (4) left-navbar tree spacing pitches like the webapp rows.
// Real Chromium + real servers throughout.
// Run: node tests/v074-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync, readdirSync, mkdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";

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
const APPS = ["navbar","buttonboard","board","widgets","links","kanban","copypasta","remoteshell","cleaner","sync","manage"];
const v36Matrix = () => ({
  power: Object.fromEntries(APPS.map((a) => [a, !["sync","manage"].includes(a)])),
  none: Object.fromEntries(APPS.map((a) => [a, ["board","kanban","copypasta","remoteshell"].includes(a)])),
});

function startServer(port, dataDir) {
  const proc = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.log = "";
  proc.stdout.on("data", (d) => { proc.log += d; });
  proc.stderr.on("data", (d) => { proc.log += d; });
  return proc;
}
async function waitUp(port, proc, tries = 60) {
  for (let i = 0; i < tries; i++) {
    if (proc.exitCode !== null) return false;
    try { const r = await fetch(`http://127.0.0.1:${port}/healthz`); if (r.ok) return true; } catch {}
    await sleep(200);
  }
  return false;
}
async function stopServer(proc) {
  if (proc.exitCode === null) {
    proc.kill("SIGTERM");
    for (let i = 0; i < 25 && proc.exitCode === null; i++) await sleep(200);
    if (proc.exitCode === null) proc.kill("SIGKILL");
  }
  await sleep(300);
}
const dataJson = (dir) => JSON.parse(readFileSync(join(dir, "admindash4.json"), "utf8"));

let browser;
const procs = [];
try {
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on("dialog", (d) => void d.accept());

  const login = async (base, username, password) => {
    await page.goto(`${base}/login`, { waitUntil: "domcontentloaded" });
    return page.evaluate(async (u, p) => {
      await fetch("/logout", { method: "POST" }).catch(() => {});
      const r = await fetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ username: u, password: p }),
      });
      const who = await (await fetch("/auth/whoami")).json();
      return { status: r.status, who };
    }, username, password);
  };
  const post = (path, body, json = false) => page.evaluate(async (path, body, json) => {
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": json ? "application/json" : "application/x-www-form-urlencoded" },
      body: json ? JSON.stringify(body) : new URLSearchParams(body),
      redirect: "follow",
    });
    return { status: r.status, text: (await r.text()).slice(0, 200) };
  }, path, body, json);

  // ================= 1+4: v36 untouched matrix -> new defaults, roles, spacing
  const P1 = 19100 + Math.floor(Math.random() * 400);
  const B1 = `http://127.0.0.1:${P1}`;
  const D1 = mkdtempSync(join(tmpdir(), "ad4-v074-a-"));
  {
    const d = seed();
    d.schema_version = 36;
    d.access = v36Matrix(); // untouched v0.0.73 defaults
    d.users = { users: [
      { username: "admin", password: "admin", role: "admin", group: "admin" },
      { username: "editor", password: "editor", role: "editor", group: "power" },
      { username: "sas", password: "operator", role: "user", group: "none" },
    ]};
    // Three collapsed trees for the spacing measurement.
    const tree = (id, name, extra = {}) => ({
      id, name, builtin: false, nodes_key: "", nodes: [
        { id: `${id}-l1`, kind: "link", title: `${name} Link`, url: "https://example.invalid/", children: [], in_navbar: true, in_cards: true },
      ],
      icon: "bookmark", expand_by_default: false, show_in_navbar: true,
      show_in_buttonboard: true, autosort: true, admin_only: false, ...extra,
    });
    d.tree.trees = [
      tree("bookmarks", "Bookmarks", { builtin: true, nodes_key: "tree" }),
      tree("bookmarks2", "Bookmarks2"),
      tree("bookmarks3", "Bookmarks3"),
      tree("admin", "Administrative", { builtin: true, nodes_key: "admin_tree", show_in_navbar: false, admin_only: true }),
    ];
    writeFileSync(join(D1, "admindash4.json"), JSON.stringify(d, null, 2));
  }
  const proc1 = startServer(P1, D1); procs.push(proc1);
  check("v36 dataset boots", await waitUp(P1, proc1), proc1.log.slice(-400));
  await sleep(400);
  let d = dataJson(D1);
  check("migrated to schema 38", d.schema_version === 38, String(d.schema_version));
  const users = Object.fromEntries(d.users.users.map((u) => [u.username, u]));
  check("sas promoted to power, password kept", users.sas?.group === "power" && users.sas?.password === "operator");
  check("none/none added in none group", users.none?.group === "none" && users.none?.password === "none");
  check("editor stays power", users.editor?.group === "power");
  check("untouched matrix -> power board+kanban only",
    APPS.every((a) => d.access.power[a] === ["board","kanban"].includes(a)),
    JSON.stringify(d.access.power));
  check("untouched matrix -> none read-only everywhere",
    APPS.every((a) => d.access.none[a] === false), JSON.stringify(d.access.none));
  const hist = existsSync(join(D1, "history/admindash4"))
    ? readdirSync(join(D1, "history/admindash4")).filter((f) => f.endsWith(".json")) : [];
  check("pre-upgrade snapshot kept in history", hist.length >= 1, hist.join(","));
  if (hist.length) {
    const snap = JSON.parse(readFileSync(join(D1, "history/admindash4", hist.sort().at(-1)), "utf8"));
    check("history snapshot is the v36 original", snap.schema_version === 36, String(snap.schema_version));
  }

  // sas (power): no pencils, board+kanban write, navbar/widgets refused
  let r = await login(B1, "sas", "operator");
  check("sas logs in as power", r.who.group === "power", JSON.stringify(r.who));
  await page.goto(`${B1}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const sasHome = await page.evaluate(() => ({
    pencils: document.querySelectorAll('button[hx-get*="/admin/nodes/"][hx-get*="/edit"], a[href*="/admin/nodes/"]').length,
  }));
  check("sas sees no navbar edit pencils", sasHome.pencils === 0, JSON.stringify(sasHome));
  r = await post("/admin/nodes/bookmarks-l1/drag", { clone: true }, true);
  check("sas navbar POST refused 403", r.status === 403, `${r.status}`);
  r = await post("/panels/widgets", { title: "sas widget", kind: "html", html: "<p>x</p>" });
  check("sas widgets POST refused 403", r.status === 403, `${r.status} ${r.text}`);
  r = await post("/panels/board/posts", { title: "sas v074 post", html: "<p>hi</p>", author: "sas" });
  check("sas can write Message Board", [200, 303].includes(r.status), `${r.status}`);
  const boardId = dataJson(D1).kanban.boards[0].id;
  const colId = dataJson(D1).kanban.boards[0].columns[0].id;
  r = await post("/kanban/cards", { board_id: boardId, column_id: colId, title: "sas v074 card" });
  check("sas can write Kanban", [200, 303].includes(r.status), `${r.status} ${r.text}`);
  check("sas kanban card landed",
    JSON.stringify(dataJson(D1).kanban).includes("sas v074 card"));

  // none/none: read-only everywhere
  r = await login(B1, "none", "none");
  check("none logs in as none group", r.who.group === "none", JSON.stringify(r.who));
  await page.goto(`${B1}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const noneHome = await page.evaluate(() => ({
    pencils: document.querySelectorAll('button[hx-get*="/admin/nodes/"][hx-get*="/edit"]').length,
  }));
  check("none sees no navbar pencils", noneHome.pencils === 0);
  r = await post("/panels/board/posts", { title: "none post", html: "<p>x</p>", author: "none" });
  check("none board POST refused 403", r.status === 403, `${r.status}`);
  r = await post("/kanban/cards", { board_id: boardId, column_id: colId, title: "none card" });
  check("none kanban POST refused 403", r.status === 403, `${r.status}`);

  // admin unchanged
  r = await login(B1, "admin", "admin");
  check("admin logs in as admin", r.who.group === "admin");
  await page.goto(`${B1}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const adminHome = await page.evaluate(() => ({
    pencils: document.querySelectorAll('button[hx-get*="/admin/nodes/"][hx-get*="/edit"], .side-bookmarks-head .nav-edit, .tree-row .nav-edit').length,
  }));
  check("admin still sees edit pencils", adminHome.pencils > 0, JSON.stringify(adminHome));

  // ---- spacing: tree head pitch == webapp row pitch (both themes)
  for (const theme of ["dark", "light"]) {
    await page.evaluate((t) => {
      document.documentElement.dataset.theme = t;
      localStorage.setItem("theme", t);
    }, theme);
    await page.goto(`${B1}/`, { waitUntil: "domcontentloaded" });
    await sleep(600);
    const m = await page.evaluate(() => {
      const tops = (sel) => [...document.querySelectorAll(sel)]
        .map((el) => el.getBoundingClientRect())
        .filter((b) => b.height > 0)
        .map((b) => ({ top: b.top, height: b.height }));
      const heads = tops(".sidebar details.side-bookmarks > summary.side-bookmarks-head");
      const apps = tops(".sidebar .side-apps .side-link");
      const pitch = (rows) => rows.length > 1
        ? rows.slice(1).map((row, i) => row.top - rows[i].top) : [];
      return { heads, apps, headPitch: pitch(heads), appPitch: pitch(apps) };
    });
    check(`spacing ${theme}: 3 tree heads + webapp rows measured`,
      m.heads.length >= 3 && m.apps.length >= 3, JSON.stringify(m));
    const hp = m.headPitch[0], ap = m.appPitch[0];
    check(`spacing ${theme}: tree pitch (${hp?.toFixed(1)}) == webapp pitch (${ap?.toFixed(1)})`,
      hp !== undefined && ap !== undefined && Math.abs(hp - ap) <= 1,
      JSON.stringify(m));
    check(`spacing ${theme}: head height == webapp row height`,
      Math.abs(m.heads[0].height - m.apps[0].height) <= 1,
      `${m.heads[0].height} vs ${m.apps[0].height}`);
  }
  // Expanded children pitch.
  await page.evaluate(() => {
    const det = document.querySelector('.sidebar details.side-bookmarks[data-tree-id="bookmarks2"]');
    if (det) det.open = true;
  });
  await sleep(300);
  const childM = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(
      '.sidebar details.side-bookmarks[data-tree-id="bookmarks2"] .side-bookmarks-list > li')]
      .map((el) => el.getBoundingClientRect()).filter((b) => b.height > 0);
    const head = document.querySelector(
      '.sidebar details.side-bookmarks[data-tree-id="bookmarks2"] > summary')
      .getBoundingClientRect();
    return { rows: rows.map((b) => ({ top: b.top, height: b.height })), headTop: head.top, headH: head.height };
  });
  check("expanded tree child row present", childM.rows.length >= 1, JSON.stringify(childM));
  await stopServer(proc1);

  // ================= customised matrix preserved
  const P2 = P1 + 1, B2 = `http://127.0.0.1:${P2}`;
  const D2 = mkdtempSync(join(tmpdir(), "ad4-v074-b-"));
  {
    const d = seed();
    d.schema_version = 36;
    d.access = v36Matrix();
    d.access.power.widgets = false;   // customised power column
    d.access.power.navbar = true;
    d.access.none.navbar = true;      // customised none column
    d.users = { users: [
      { username: "admin", password: "admin", role: "admin", group: "admin" },
      { username: "sas", password: "operator", role: "user", group: "none" },
    ]};
    writeFileSync(join(D2, "admindash4.json"), JSON.stringify(d, null, 2));
  }
  const proc2 = startServer(P2, D2); procs.push(proc2);
  check("custom-matrix v36 boots", await waitUp(P2, proc2));
  await sleep(400);
  d = dataJson(D2);
  check("customised power column kept (navbar RW, widgets RO)",
    d.access.power.navbar === true && d.access.power.widgets === false,
    JSON.stringify(d.access.power));
  check("customised none column kept (navbar RW)",
    d.access.none.navbar === true && d.access.none.board === true,
    JSON.stringify(d.access.none));
  check("sas still promoted beside custom matrix",
    d.users.users.find((u) => u.username === "sas")?.group === "power");
  await stopServer(proc2);

  // ================= schema boots: old versions + garbage refusal
  for (const ver of [33, 35]) {
    const dir = mkdtempSync(join(tmpdir(), `ad4-v074-v${ver}-`));
    const d = seed();
    d.schema_version = ver;
    delete d.access;
    d.users = { users: [
      { username: "admin", password: "admin", role: "admin" },
      { username: "sas", password: "operator", role: "user" },
    ]};
    d.future_unknown_section = { kept: [1, 2, 3] };
    writeFileSync(join(dir, "admindash4.json"), JSON.stringify(d, null, 2));
    const port = P1 + 10 + ver;
    const proc = startServer(port, dir); procs.push(proc);
    const up = await waitUp(port, proc);
    check(`v${ver} dataset boots + migrates`, up, proc.log.slice(-300));
    if (up) {
      await sleep(300);
      const after = dataJson(dir);
      check(`v${ver} -> 38, unknown field kept, sas power, none added`,
        after.schema_version === 38 &&
        JSON.stringify(after.future_unknown_section?.kept) === "[1,2,3]" &&
        after.users.users.find((u) => u.username === "sas")?.group === "power" &&
        after.users.users.some((u) => u.username === "none"),
        JSON.stringify(after.users.users));
    }
    await stopServer(proc);
  }
  for (const [label, mutate] of [
    ["schema 0", (d) => { d.schema_version = 0; }],
    ["schema string", (d) => { d.schema_version = "36"; }],
    ["schema newer", (d) => { d.schema_version = 99; }],
  ]) {
    const dir = mkdtempSync(join(tmpdir(), "ad4-v074-bad-"));
    const d = seed(); mutate(d);
    const text = JSON.stringify(d, null, 2);
    writeFileSync(join(dir, "admindash4.json"), text);
    const before = createHash("sha256").update(text).digest("hex");
    const port = P1 + 60 + Math.floor(Math.random() * 30);
    const proc = startServer(port, dir); procs.push(proc);
    const up = await waitUp(port, proc, 25);
    check(`${label}: server refuses to boot`, !up && proc.exitCode !== null,
      `up=${up} exit=${proc.exitCode}`);
    const after = createHash("sha256")
      .update(readFileSync(join(dir, "admindash4.json"))).digest("hex");
    check(`${label}: data file byte-for-byte untouched`, after === before);
    await stopServer(proc);
  }
  {
    // Missing schema_version = v1, migrates.
    const dir = mkdtempSync(join(tmpdir(), "ad4-v074-nofield-"));
    const d = seed(); delete d.schema_version;
    writeFileSync(join(dir, "admindash4.json"), JSON.stringify(d, null, 2));
    const port = P1 + 95;
    const proc = startServer(port, dir); procs.push(proc);
    const up = await waitUp(port, proc);
    check("missing schema_version boots (v1)", up, proc.log.slice(-300));
    if (up) { await sleep(300); check("missing field -> 38", dataJson(dir).schema_version === 38); }
    await stopServer(proc);
  }

  // ================= sync conflict minidiff + export (Lock scenario)
  const PA = P1 + 120, PB = P1 + 121;
  const BA = `http://127.0.0.1:${PA}`, BB = `http://127.0.0.1:${PB}`;
  const DA = mkdtempSync(join(tmpdir(), "ad4-v074-sync-a-"));
  const DB = mkdtempSync(join(tmpdir(), "ad4-v074-sync-b-"));
  for (const dir of [DA, DB]) writeFileSync(join(dir, "admindash4.json"), JSON.stringify(seed(), null, 2));
  let procA = startServer(PA, DA); procs.push(procA);
  let procB = startServer(PB, DB); procs.push(procB);
  check("sync copies boot", (await waitUp(PA, procA)) && (await waitUp(PB, procB)));
  const TOKEN = "v074-test-token-0123456789";
  const saveSync = async (base, name, peerUrl) => {
    await login(base, "admin", "admin");
    await post("/admin/sync/toggle", { sync_enabled: "1" });
    return post("/admin/sync/save", {
      node_name: name, token: TOKEN, poll_secs: "2", reload_secs: "30",
      peer_name: "peer", peer_url: peerUrl,
    });
  };
  r = await saveSync(BA, "container01", BB);
  check("sync saved on container01", [200, 303].includes(r.status), `${r.status} ${r.text}`);
  r = await saveSync(BB, "container02", BA);
  check("sync saved on container02", [200, 303].includes(r.status), `${r.status} ${r.text}`);
  // Let them agree (identical seed -> automerge / agreement base).
  for (let i = 0; i < 3; i++) {
    await login(BA, "admin", "admin"); await post("/admin/sync/now", {});
    await login(BB, "admin", "admin"); await post("/admin/sync/now", {});
    await sleep(800);
  }
  check("base snapshot written after agreement",
    existsSync(join(DA, "sync/base.json")) || existsSync(join(DB, "sync/base.json")));
  // Shutdown 02, admin adds on 01.
  await stopServer(procB);
  await login(BA, "admin", "admin");
  r = await post("/panels/board/posts", { title: "Added on container01", html: "<p>a</p>", author: "admin" });
  check("post added on container01 while 02 down", [200, 303].includes(r.status), `${r.status}`);
  await post("/admin/sync/now", {});
  await sleep(500);
  // Shutdown 01, power on 02, other admin adds there.
  await stopServer(procA);
  procB = startServer(PB, DB); procs.push(procB);
  check("container02 back up", await waitUp(PB, procB));
  await login(BB, "admin2", "admin2");
  r = await post("/panels/board/posts", { title: "Added on container02", html: "<p>b</p>", author: "admin2" });
  check("post added on container02 while 01 down", [200, 303].includes(r.status), `${r.status}`);
  await post("/admin/sync/now", {});
  await sleep(500);
  // Power on 01: conflict with both stories.
  procA = startServer(PA, DA); procs.push(procA);
  check("container01 back up", await waitUp(PA, procA));
  await login(BA, "admin", "admin");
  for (let i = 0; i < 4; i++) { await post("/admin/sync/now", {}); await sleep(700); }
  await page.goto(`${BA}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  const conflict = await page.evaluate(() => ({
    cards: document.querySelectorAll("[data-sync-candidate]").length,
    text: document.body.innerText,
    exportLink: !!document.querySelector("[data-sync-conflict-export]"),
    diffItems: [...document.querySelectorAll("ul.sync-diff li")].map((li) => li.textContent),
  }));
  check("conflict shows 2 candidate cards", conflict.cards === 2, JSON.stringify(conflict.diffItems));
  check("minidiff names container01 change",
    conflict.diffItems.some((t) => t.includes("Added on container01")), JSON.stringify(conflict.diffItems));
  check("minidiff names container02 change",
    conflict.diffItems.some((t) => t.includes("Added on container02")), JSON.stringify(conflict.diffItems));
  check("conflict basis names last agreed version",
    /last version every copy agreed on/.test(conflict.text));
  check("export zip button present", conflict.exportLink);
  // Export zip contents.
  const exported = await page.evaluate(async () => {
    const resp = await fetch("/admin/sync/conflict-export.zip");
    const buf = new Uint8Array(await resp.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 8192)
      bin += String.fromCharCode(...buf.subarray(i, i + 8192));
    return { status: resp.status, disp: resp.headers.get("content-disposition") ?? "", b64: btoa(bin) };
  });
  check("conflict export downloads zip", exported.status === 200 &&
    /admindash4-sync-conflict-\d{8}-\d{6}\.zip/.test(exported.disp), exported.disp);
  const zipPath = join(DA, "conflict-export.zip");
  writeFileSync(zipPath, Buffer.from(exported.b64, "base64"));
  const listing = execFileSync("python3", ["-c",
    "import zipfile,json,sys; z=zipfile.ZipFile(sys.argv[1]); print('\\n'.join(z.namelist())); " +
    "m=json.loads(z.read('conflict.json')); print(json.dumps({'cands':len(m['candidates']),'anc':bool(m['ancestor']),'diffs':[c['minidiff'] for c in m['candidates']]}))",
    zipPath], { encoding: "utf8" });
  check("export zip holds README + metadata + 2 candidates + ancestor",
    listing.includes("README.txt") && listing.includes("conflict.json") &&
    (listing.match(/candidate-.*\.json/g) ?? []).length === 2 &&
    /ancestor-.*\.json/.test(listing), listing);
  check("export metadata carries both minidiffs",
    listing.includes("Added on container01") && listing.includes("Added on container02"), listing);
  // Resolve keeping container02's version; both converge.
  const keepB = await page.evaluate(() => {
    const cards = [...document.querySelectorAll("[data-sync-candidate]")];
    const card = cards.find((c) => c.textContent.includes("container02"));
    const btn = card?.querySelector('form[data-sync-resolve] button[type="submit"]');
    btn?.click();
    return !!btn;
  });
  check("resolve: keep container02 clicked", keepB);
  await sleep(800);
  await page.evaluate(() => {
    const d = document.querySelector("#confirm-modal");
    if (d?.open) document.querySelector("#confirm-ok")?.click();
  });
  await sleep(1200);
  for (let i = 0; i < 4; i++) {
    await login(BA, "admin", "admin"); await post("/admin/sync/now", {});
    await login(BB, "admin", "admin"); await post("/admin/sync/now", {});
    await sleep(700);
  }
  const titlesA = JSON.stringify(dataJson(DA).posts);
  const titlesB = JSON.stringify(dataJson(DB).posts);
  check("resolution propagates: both hold container02 post",
    titlesA.includes("Added on container02") && titlesB.includes("Added on container02"));
  check("losing side replaced on container01 (kept in history/backups)",
    !titlesA.includes("Added on container01"));
  await page.goto(`${BA}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const afterResolve = await page.evaluate(() => document.querySelectorAll("[data-sync-candidate]").length);
  check("conflict cleared after resolution", afterResolve === 0, String(afterResolve));

  // ---- three-way fork: container03 joins, all three diverge
  const PC = P1 + 122, BC = `http://127.0.0.1:${PC}`;
  const DC = mkdtempSync(join(tmpdir(), "ad4-v074-sync-c-"));
  writeFileSync(join(DC, "admindash4.json"), JSON.stringify(seed(), null, 2));
  let procC = startServer(PC, DC); procs.push(procC);
  check("container03 boots", await waitUp(PC, procC));
  // Point A at both peers, C at A; B already points at A.
  await login(BA, "admin", "admin");
  await post("/admin/sync/save", {
    node_name: "container01", token: TOKEN, poll_secs: "2", reload_secs: "30",
    peer_name: "peer", peer_url: BB,
  });
  await page.evaluate(async (urls) => {
    const body = new URLSearchParams();
    body.set("node_name", "container01");
    body.set("token", "v074-test-token-0123456789");
    body.set("poll_secs", "2"); body.set("reload_secs", "30");
    for (const u of urls) { body.append("peer_name", "peer"); body.append("peer_url", u); }
    await fetch("/admin/sync/save", { method: "POST", body });
  }, [BB, BC]);
  r = await saveSync(BC, "container03", BA);
  check("sync saved on container03", [200, 303].includes(r.status), `${r.status}`);
  for (let i = 0; i < 5; i++) {
    for (const b of [BA, BB, BC]) { await login(b, "admin", "admin"); await post("/admin/sync/now", {}); }
    await sleep(700);
  }
  // A fresh copy joining a diverged group conflicts by design
  // (never silently overwritten): resolve on C keeping
  // container01's version, then everyone converges.
  await login(BC, "admin", "admin");
  await page.goto(`${BC}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const joinCards = await page.evaluate(() => document.querySelectorAll("[data-sync-candidate]").length);
  if (joinCards > 0) {
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll("[data-sync-candidate]")];
      const card = cards.find((c) => c.textContent.includes("container01")) ?? cards[0];
      card?.querySelector('form[data-sync-resolve] button[type="submit"]')?.click();
    });
    await sleep(700);
    await page.evaluate(() => {
      const d = document.querySelector("#confirm-modal");
      if (d?.open) document.querySelector("#confirm-ok")?.click();
    });
    await sleep(1000);
    for (let i = 0; i < 5; i++) {
      for (const b of [BA, BB, BC]) { await login(b, "admin", "admin"); await post("/admin/sync/now", {}); }
      await sleep(700);
    }
  }
  check("container03 converged before fork (join conflict resolved)",
    JSON.stringify(dataJson(DC).posts).includes("Added on container02"),
    `joinCards=${joinCards}`);
  // Partition all three, one change each.
  await stopServer(procB); await stopServer(procC);
  await login(BA, "admin", "admin");
  await post("/panels/board/posts", { title: "Fork A", html: "<p>a</p>", author: "admin" });
  await post("/admin/sync/now", {}); await sleep(400);
  await stopServer(procA);
  procB = startServer(PB, DB); procs.push(procB);
  await waitUp(PB, procB);
  await login(BB, "admin", "admin");
  await post("/panels/board/posts", { title: "Fork B", html: "<p>b</p>", author: "admin" });
  await post("/admin/sync/now", {}); await sleep(400);
  await stopServer(procB);
  procC = startServer(PC, DC); procs.push(procC);
  await waitUp(PC, procC);
  await login(BC, "admin", "admin");
  await post("/panels/board/posts", { title: "Fork C", html: "<p>c</p>", author: "admin" });
  await post("/admin/sync/now", {}); await sleep(400);
  // Everyone back: three cards, three stories.
  procA = startServer(PA, DA); procs.push(procA);
  procB = startServer(PB, DB); procs.push(procB);
  await waitUp(PA, procA); await waitUp(PB, procB);
  for (let i = 0; i < 5; i++) {
    for (const b of [BA, BB, BC]) { await login(b, "admin", "admin"); await post("/admin/sync/now", {}); }
    await sleep(700);
  }
  await login(BA, "admin", "admin");
  await page.goto(`${BA}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  const three = await page.evaluate(() => ({
    cards: document.querySelectorAll("[data-sync-candidate]").length,
    diffItems: [...document.querySelectorAll("ul.sync-diff li")].map((li) => li.textContent),
  }));
  check("three-way fork shows 3 candidate cards", three.cards === 3, JSON.stringify(three));
  check("three-way minidiffs name Fork A/B/C",
    ["Fork A", "Fork B", "Fork C"].every((t) => three.diffItems.some((x) => x.includes(t))),
    JSON.stringify(three.diffItems));
  await stopServer(procA);
  await stopServer(procB);
  await stopServer(procC);
} catch (e) {
  failed++;
  console.log(`FAIL harness error — ${e.stack ?? e}`);
} finally {
  console.log(`\n${passed} passed, ${failed} failed`);
  await browser?.close().catch(() => {});
  for (const p of procs) { try { p.kill("SIGKILL"); } catch {} }
  process.exit(failed ? 1 : 0);
}
