// v0.0.73 items harness — tree export/import zip, role ACL
// groups (admin/power/none) with per-webapp read-only vs
// read/write, admin2 seed, user create/delete safeguards, and
// the Alt-drag DIVIDERnn renumber fix. Starts from a v35-style
// dataset (no groups, no access section, no admin2) so the
// v35->v36 migration is exercised too. Real Chromium + one
// real server process; ACL refusals checked with real logins
// plus direct POSTs from the logged-in page.
// Run: node tests/v073-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const PORT = 19000 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

function seedData() {
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  // Rewind to a v35 dataset: schema 35, role-only users, no
  // access section, no admin2 — the upgrade path Lock hits.
  seed.schema_version = 35;
  delete seed.access;
  seed.users = { users: [
    { username: "admin", password: "admin", role: "admin" },
    { username: "editor", password: "editor", role: "editor" },
    { username: "sas", password: "operator", role: "user" },
  ] };
  const node = (id, title, kind = "link", children = [], extra = {}) => ({
    id, kind, title,
    ...(kind === "link" && !children.length ? { url: `https://example.invalid/${id}` } : {}),
    children, in_navbar: true, in_cards: true, ...extra,
  });
  const tree = (id, name, extra) => ({
    id, name, builtin: false, nodes_key: "", nodes: [],
    icon: "star", expand_by_default: false,
    show_in_navbar: true, show_in_buttonboard: true,
    autosort: true, admin_only: false, ...extra,
  });
  seed.tree = {
    nodes: [
      node("docs", "Docs", "link", [node("apple", "apple")]),
      node("div1", "DIVIDER01", "divider"),
      node("plainlink", "Plain Link"),
    ],
    trees: [
      tree("bookmarks", "Bookmarks", { builtin: true, nodes_key: "tree", icon: "bookmark", expand_by_default: true }),
      tree("admin", "Administrative", { builtin: true, nodes_key: "admin_tree", icon: "shield", show_in_navbar: false, admin_only: true }),
      tree("tree1", "Tree1", { nodes: [
        node("t1a", "Tree1 Link"),
        node("t1div", "DIVIDER01", "divider"),
        node("t1folder", "Tree1 Folder", "link", [node("t1kid", "Tree1 Kid")]),
      ] }),
    ],
  };
  seed.admin_tree = { nodes: [node("adm1", "Admin Link")] };
  return seed;
}

const DATA = mkdtempSync(join(tmpdir(), "ad4-v073-"));
writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seedData(), null, 2));
const proc = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const dataJson = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
function allTitles(nodes, out = []) {
  for (const n of nodes ?? []) { out.push(n.title); allTitles(n.children, out); }
  return out;
}
const registry = () => dataJson().tree.trees;

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
try {
  let up = false;
  for (let i = 0; i < 80 && !up; i++) {
    try { const r = await fetch(`${BASE}/healthz`); up = r.ok; } catch {}
    if (!up) await sleep(200);
  }
  check("server starts", up);
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on("dialog", (d) => void d.accept());

  const login = async (username, password) => {
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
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

  // ---- migration v35 -> v36 + admin2 ----
  let r = await login("admin", "admin");
  check("admin logs in after upgrade", r.who.username === "admin" && r.who.group === "admin", JSON.stringify(r.who));
  await sleep(400);
  let d = dataJson();
  check("dataset migrated to schema 38 (v0.0.76 chain)", d.schema_version === 38, String(d.schema_version));
  const users = Object.fromEntries(d.users.users.map((u) => [u.username, u]));
  check("admin2 seeded as admin", users.admin2?.group === "admin" && users.admin2?.password === "admin2");
  check("editor mapped to power", users.editor?.group === "power");
  check("sas promoted to power (v0.0.74)", users.sas?.group === "power");
  check("none/none added (v0.0.74)", users.none?.group === "none" && users.none?.password === "none");
  check("access defaults v0.0.74: none read-only everywhere",
    d.access?.none?.navbar === false && d.access?.none?.board === false);
  check("access defaults v0.0.74: power board+kanban only",
    d.access?.power?.manage === false && d.access?.power?.sync === false &&
    d.access?.power?.navbar === false && d.access?.power?.board === true &&
    d.access?.power?.kanban === true);

  r = await login("admin2", "admin2");
  check("admin2 can log in", r.who.username === "admin2" && r.who.group === "admin", JSON.stringify(r.who));
  await login("admin", "admin");

  // ---- Manage: access matrix + export/import buttons ----
  await page.goto(`${BASE}/admin/tree?tree=clone:tree1#manage-tree`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const manage = await page.evaluate(() => ({
    accessForm: !!document.querySelector('form[action="/admin/access"]'),
    accessRows: document.querySelectorAll('form[action="/admin/access"] tbody tr').length,
    adminBoxesDisabled: [...document.querySelectorAll('form[action="/admin/access"] input[type="checkbox"][disabled]')].length,
    exportBtn: !!document.querySelector('a[href="/admin/trees/tree1/export"]'),
    importBtn: !!document.querySelector('button[hx-get="/admin/trees/tree1/import-form"]'),
    groupSelects: document.querySelectorAll('select[name="group"]').length,
  }));
  check("Manage shows role access matrix", manage.accessForm && manage.accessRows >= 11, JSON.stringify(manage));
  check("admin column is checked+disabled (cannot lock out)", manage.adminBoxesDisabled === 11);
  check("export + import buttons beside selected tree", manage.exportBtn && manage.importBtn);
  await page.evaluate(() => document.querySelector('button[hx-get="/admin/users/new"]')?.click());
  await sleep(700);
  const groupOpts = await page.evaluate(() =>
    [...document.querySelectorAll('#modal select[name="group"] option')].map((o) => o.value));
  check("create-user modal carries group select (admin/power/none)",
    JSON.stringify(groupOpts) === JSON.stringify(["admin", "power", "none"]), groupOpts.join(","));
  await page.keyboard.press("Escape"); await sleep(400);

  // ---- export Tree1, import as new ----
  const exported = await page.evaluate(async () => {
    const resp = await fetch("/admin/trees/tree1/export");
    const buf = new Uint8Array(await resp.arrayBuffer());
    let bin = "";
    for (const b of buf) bin += String.fromCharCode(b);
    return { status: resp.status, disp: resp.headers.get("content-disposition") ?? "",
             magic: String.fromCharCode(buf[0], buf[1]), b64: btoa(bin) };
  });
  check("export downloads a zip", exported.status === 200 && exported.magic === "PK", exported.disp);
  check("export filename names the tree", /admindash4-tree-tree1-\d{8}-\d{6}\.zip/.test(exported.disp), exported.disp);
  const zipPath = join(DATA, "tree1-export.zip");
  writeFileSync(zipPath, Buffer.from(exported.b64, "base64"));

  const openImport = async () => {
    await page.evaluate(() =>
      document.querySelector('button[hx-get$="/import-form"]')?.click());
    for (let i = 0; i < 40; i++) {
      if (await page.evaluate(() => !!document.querySelector('#modal[open] form[data-ask-import-tree]'))) return true;
      await sleep(150);
    }
    return false;
  };
  check("import modal opens", await openImport());
  let fileInput = await page.$('#modal form[data-ask-import-tree] input[type="file"]');
  await fileInput.uploadFile(zipPath);
  await page.evaluate(() => {
    document.querySelector('#modal input[name="mode"][value="new"]').click();
    document.querySelector('#modal form[data-ask-import-tree] button[type="submit"]').click();
  });
  await sleep(1200);
  let reg = registry();
  const imported = reg.find((t) => t.name === "Tree1 (copy)" || (t.name.startsWith("Tree1") && t.id !== "tree1"));
  check("import as new adds a tree", !!imported, reg.map((t) => t.name).join(","));
  check("imported tree keeps contents", imported && allTitles(imported.nodes).includes("Tree1 Kid"));
  const origIds = new Set();
  (function walk(ns) { for (const n of ns ?? []) { origIds.add(n.id); walk(n.children); } })(reg.find((t) => t.id === "tree1").nodes);
  let freshIds = true;
  (function walk(ns) { for (const n of ns ?? []) { if (origIds.has(n.id)) freshIds = false; walk(n.children); } })(imported?.nodes);
  check("imported node ids are regenerated", freshIds);


  const clickUndo = async () => {
    const clicked = await page.evaluate(() => {
      const b = document.querySelector(".toast.undo button");
      b?.click(); return !!b;
    });
    await sleep(600);
    // Every undo asks first (v0.0.38): confirm it.
    await page.evaluate(() => {
      const d = document.querySelector("#confirm-modal");
      if (d?.open) document.querySelector("#confirm-ok")?.click();
    });
    await sleep(900);
    return clicked;
  };
  // Undo the import-as-new (toast button if present, else skip).
  const undoClicked = await clickUndo();
  if (undoClicked) check("undo removes imported tree", !registry().some((t) => t.id === imported.id));
  else check("undo removes imported tree", false, "no undo toast found");

  // ---- corrupt import rejected, no change ----
  const before = JSON.stringify(registry().map((t) => [t.id, t.name]));
  const badPath = join(DATA, "bad.zip");
  writeFileSync(badPath, "this is not a zip");
  await page.goto(`${BASE}/admin/tree?tree=clone:tree1#manage-tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("import modal reopens", await openImport());
  fileInput = await page.$('#modal form[data-ask-import-tree] input[type="file"]');
  await fileInput.uploadFile(badPath);
  await page.evaluate(() => {
    document.querySelector('#modal input[name="mode"][value="new"]').click();
    document.querySelector('#modal form[data-ask-import-tree] button[type="submit"]').click();
  });
  await sleep(1200);
  check("corrupt zip rejected with no change",
    JSON.stringify(registry().map((t) => [t.id, t.name])) === before);

  // ---- import over Bookmarks, with confirm, then Undo ----
  await page.goto(`${BASE}/admin/tree#manage-tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("import modal opens for Bookmarks", await openImport());
  fileInput = await page.$('#modal form[data-ask-import-tree] input[type="file"]');
  await fileInput.uploadFile(zipPath);
  await page.evaluate(() =>
    document.querySelector('#modal form[data-ask-import-tree] button[type="submit"]').click());
  await sleep(700);
  const confirm = await page.evaluate(() => ({
    open: !!document.querySelector("#confirm-modal")?.open,
    msg: document.querySelector("#confirm-message")?.textContent ?? "",
  }));
  check("import-over asks confirm naming the target",
    confirm.open && confirm.msg.includes("Bookmarks"), JSON.stringify(confirm));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(1200);
  d = dataJson();
  check("import-over replaces Bookmarks contents",
    allTitles(d.tree.nodes).includes("Tree1 Link") && !allTitles(d.tree.nodes).includes("Plain Link"));
  check("import-over keeps target name by default",
    registry().find((t) => t.id === "bookmarks")?.name === "Bookmarks");
  const undo2 = await clickUndo();
  check("undo restores overwritten tree",
    undo2 && allTitles(dataJson().tree.nodes).includes("Plain Link"));

  // ---- Alt-drag divider renumber (direct drag endpoint) ----
  r = await post("/admin/nodes/div1/drag", { clone: true }, true);
  await sleep(400);
  const divTitles = allTitles(dataJson().tree.nodes).filter((t) => /^DIVIDER\d+$/.test(t));
  check("alt-drag clone of DIVIDER01 renumbers, no (copy)",
    r.status === 200 && divTitles.length === 2 && new Set(divTitles).size === 2 &&
    !allTitles(dataJson().tree.nodes).some((t) => t.includes("(copy)")),
    JSON.stringify(divTitles));

  // ---- sas (power since v0.0.74): navbar RO, board RW ----
  r = await login("sas", "operator");
  check("sas logs in as power", r.who.group === "power", JSON.stringify(r.who));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const sasHome = await page.evaluate(() => ({
    pencils: document.querySelectorAll('button[hx-get*="/admin/nodes/"][hx-get*="/edit"], a[href*="/admin/nodes/"]').length,
  }));
  check("sas sees no navbar edit pencils", sasHome.pencils === 0, JSON.stringify(sasHome));
  r = await post("/admin/nodes/plainlink/drag", { clone: true }, true);
  check("sas direct navbar POST refused 403", r.status === 403, `${r.status} ${r.text}`);
  r = await post("/panels/board/posts", { title: "sas board post", html: "<p>hello from sas</p>", author: "sas" });
  check("sas can write Message Board", r.status === 200 || r.status === 303, `${r.status} ${r.text}`);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  check("sas Manage redirects to login", page.url().includes("/login"), page.url());

  // ---- editor (power): trees RO since v0.0.74, users/access refused ----
  r = await login("editor", "editor");
  check("editor logs in as power", r.who.group === "power", JSON.stringify(r.who));
  r = await post("/admin/nodes/plainlink/drag", { clone: true }, true);
  check("power cannot write navbar trees (v0.0.74 defaults)", r.status === 403, `${r.status} ${r.text}`);
  r = await post("/admin/access", { access_power_navbar_present: "1" });
  check("power cannot save access matrix", r.status === 403, `${r.status}`);
  r = await post("/admin/users", { username: "sneaky", password: "sneaky", group: "admin" });
  check("power cannot create users", r.status === 403 && !dataJson().users.users.some((u) => u.username === "sneaky"),
    `${r.status}`);

  // ---- admin: matrix change takes effect, user create/delete ----
  await login("admin", "admin");
  r = await post("/admin/access", {
    access_power_navbar_present: "1", access_power_navbar: "1",
    access_power_board_present: "1", access_power_board: "1",
    access_none_navbar_present: "1", access_none_board_present: "1",
  });
  check("admin saves access matrix", r.status === 200 || r.status === 303, `${r.status} ${r.text}`);
  await login("editor", "editor");
  r = await post("/admin/nodes/plainlink/drag", { clone: true }, true);
  check("matrix change: power navbar ticked back to read/write", r.status === 200, `${r.status}`);
  await login("admin", "admin");
  // restore defaults-ish for the rest of the run
  const restore = {};
  for (const app of ["navbar","buttonboard","board","widgets","links","kanban","copypasta","remoteshell","cleaner","sync","manage"]) {
    restore[`access_power_${app}_present`] = "1"; restore[`access_none_${app}_present`] = "1";
    if (["board","kanban"].includes(app)) restore[`access_power_${app}`] = "1";
  }
  await post("/admin/access", restore);

  r = await post("/admin/users", { username: "newbie", password: "newbie", group: "none" });
  check("admin creates user in none group",
    (r.status === 200 || r.status === 303) &&
    dataJson().users.users.find((u) => u.username === "newbie")?.group === "none", `${r.status}`);
  r = await post("/admin/users", { username: "NEWBIE", password: "x", group: "admin" });
  check("duplicate username blocked (case-insensitive)", r.status >= 400, `${r.status}`);
  r = await login("newbie", "newbie");
  check("new user can log in", r.who.group === "none", JSON.stringify(r.who));
  await login("admin", "admin");
  r = await page.evaluate(async () => { const resp = await fetch("/admin/users/admin", { method: "DELETE" }); return { status: resp.status }; });
  check("cannot delete yourself", r.status >= 400 &&
    dataJson().users.users.some((u) => u.username === "admin"), `${r.status}`);
  r = await page.evaluate(async () => { const resp = await fetch("/admin/users/newbie", { method: "DELETE" }); return { status: resp.status }; });
  check("admin deletes user", (r.status === 200 || r.status === 303) &&
    !dataJson().users.users.some((u) => u.username === "newbie"), `${r.status}`);
  r = await login("newbie", "newbie");
  check("deleted user cannot log in", r.who.username !== "newbie", JSON.stringify(r.who));
} catch (e) {
  failed++;
  console.log(`FAIL harness error — ${e.stack ?? e}`);
} finally {
  console.log(`\n${passed} passed, ${failed} failed`);
  await browser?.close().catch(() => {});
  proc.kill();
  process.exit(failed ? 1 : 0);
}
