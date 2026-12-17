// v0.0.66 items harness — Sync page + Enable Sync toggle +
// peer remove + SQLite storage mode, real Chromium + real
// server processes. Covers: sync off = greyed navbar entry,
// grey/unclickable Sync page fields, badge "off"; Enable Sync
// in Manage → Site settings unlocks the page (badge "setup");
// guided top-to-bottom copy order; mixed-mode sync (A JSON,
// B SQLite) both directions; peer Remove with confirm;
// conflict across modes resolved on the Sync page; mode
// switch SQLite->JSON and JSON->SQLite through the GUI with
// data intact; kill -9 during SQLite writes leaves an
// integrity-ok database; corrupt SQLite file = refuse to
// start, bytes untouched; backup download carries the
// .sqlite3 file in SQLite mode.
// Run: node tests/v066-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const BASE_PORT = 14000 + Math.floor(Math.random() * 800);
const TOKEN = "v066-harness-token-0123456789abcdef";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

const nodes = {};
function makeNode(name, idx, config) {
  const data = mkdtempSync(join(tmpdir(), `ad4-v066-${name}-`));
  const port = BASE_PORT + idx;
  const node = { name, data, port, base: `http://127.0.0.1:${port}`, proc: null };
  if (config) {
    mkdirSync(join(data, "sync"), { recursive: true });
    writeFileSync(join(data, "sync", "config.json"), JSON.stringify(config, null, 2));
  }
  nodes[name] = node;
  return node;
}
function configFor(name, peers) {
  return {
    enabled: true,
    node_id: `v066node${name.toLowerCase()}0000000000000000000000`,
    node_name: `node-${name.toLowerCase()}`,
    token: TOKEN,
    peers,
    poll_secs: 2,
    reload_secs: 30,
  };
}
const urlOf = (idx) => `http://127.0.0.1:${BASE_PORT + idx}`;
// A starts unconfigured (GUI flow). B starts sync-configured
// listing A; A will list B through the GUI.
makeNode("A", 0, null);
makeNode("B", 1, configFor("B", [{ name: "node-a", url: urlOf(0) }]));
makeNode("D", 2, null);

function start(node) {
  node.proc = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(node.port), DATA_DIR: node.data, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
function stop(node, signal = "SIGKILL") {
  if (node.proc) { node.proc.kill(signal); node.proc = null; }
}
async function waitUp(node) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`${node.base}/healthz`); if (r.ok) return true; } catch {}
    await sleep(200);
  }
  return false;
}
async function head(node) {
  const r = await fetch(`${node.base}/api/sync/head`, { headers: { "x-admindash4-sync-token": TOKEN } });
  if (!r.ok) return { status: r.status };
  return r.json();
}
function dataText(node) {
  try { return readFileSync(join(node.data, "admindash4.json"), "utf8"); } catch { return ""; }
}
function sqliteText(node) {
  try { return readFileSync(join(node.data, "admindash4.sqlite3"), "latin1"); } catch { return ""; }
}
async function waitFor(label, fn, timeoutMs = 30000) {
  const startAt = Date.now();
  while (Date.now() - startAt < timeoutMs) {
    try { if (await fn()) return true; } catch {}
    await sleep(300);
  }
  console.log(`     (timed out waiting: ${label})`);
  return false;
}

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
try {
  for (const n of [nodes.A, nodes.B]) { start(n); check(`${n.name} starts`, await waitUp(n)); }
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  async function loginPage(node) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1440, height: 1000 });
    page.on("dialog", (d) => void d.accept());
    await page.goto(`${node.base}/login`, { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => {
      await fetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ username: "admin", password: "admin" }),
      });
    });
    await page.goto(`${node.base}/`, { waitUntil: "domcontentloaded" });
    await sleep(400);
    return page;
  }
  async function addNode(page, title) {
    return page.evaluate(async (t) => {
      const res = await fetch("/admin/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" },
        body: new URLSearchParams({ title: t, url: `https://example.com/v066/${encodeURIComponent(t)}`, kind: "link", in_navbar: "1", in_cards: "1" }),
      });
      return res.status;
    }, title);
  }

  // ---- Sync OFF: no navbar entry (v0.0.68 item 3, Cleaner
  // model), grey page, badge off ----
  const anonSync = await fetch(`${nodes.A.base}/sync`, { redirect: "manual" });
  check("anonymous /sync redirects to login", anonSync.status >= 300 && (anonSync.headers.get("location") || "").includes("/login"), String(anonSync.status));
  const pageA = await loginPage(nodes.A);
  const navGrey = await pageA.evaluate(() =>
    document.querySelectorAll('a[href="/sync"]').length === 0);
  check("navbar Sync entry absent while disabled (v0.0.68)", navGrey);
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const offState = await pageA.evaluate(() => ({
    badge: document.querySelector("[data-sync-status]")?.dataset.syncStatus,
    disabled: document.querySelector("fieldset.sync-settings")?.disabled,
    tokenDisabled: document.querySelector('input[name="token"]')?.matches(':disabled'),
    text: document.body.textContent,
  }));
  check("Sync page badge is off", offState.badge === "off", offState.badge);
  check("Sync page fields grey/unclickable while off (fieldset disabled)", offState.disabled === true && offState.tokenDisabled === true);
  const order = ["Step 1", "Step 2", "Step 3", "Other copies (peers)", "sqlite3 -readonly"]
    .map((t) => offState.text.indexOf(t));
  check("guided flow reads top to bottom (step1<step2<step3<peers<sqlite cli)",
    order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), JSON.stringify(order));
  check("page states countdowns are logged-in + sync-enabled only",
    offState.text.includes("ONLY when sync is enabled AND the browser is logged in"));
  check("page answers safety without overclaiming 100%",
    offState.text.includes('no system is "100% safe"') && offState.text.includes("NOTHING is overwritten") || offState.text.includes("nothing is overwritten"));
  check("Manage no longer carries the sync section",
    !(await (await fetch(`${nodes.A.base}/admin/tree`, { headers: { cookie: "" } })).text()).includes('id="manage-sync"'));

  // ---- Enable Sync in Manage → Site settings ----
  await pageA.goto(`${nodes.A.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const hasToggle = await pageA.evaluate(() => !!document.querySelector('input[name="sync_enabled"]'));
  check("Manage Site settings has Enable Sync toggle", hasToggle);
  const hasStorage = await pageA.evaluate(() => !!document.querySelector('form[data-storage-switch] input[name="mode"][value="sqlite"]'));
  check("Manage Site settings has storage mode switch", hasStorage);
  await pageA.evaluate(() => {
    const box = document.querySelector('input[name="sync_enabled"]');
    box.checked = true;
    box.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#manage-site-form button[type="submit"]').click()),
  ]);
  await sleep(800);
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const setupState = await pageA.evaluate(() => ({
    badge: document.querySelector("[data-sync-status]")?.dataset.syncStatus,
    disabled: document.querySelector("fieldset.sync-settings")?.disabled,
    navGrey: [...document.querySelectorAll('a[href="/sync"]')].some((el) => el.classList.contains("nav-hidden")),
  }));
  check("after Enable Sync: fields usable", setupState.disabled === false);
  check("after Enable Sync: badge needs setup (no token/peers yet)", setupState.badge === "setup", setupState.badge);
  // v0.0.67 (item 2): Sync is a registry row, all four
  // visibility boxes off by default, so the entry stays
  // greyed for admins (the v0.0.49 grey rule) until a
  // logged-out box is ticked in Manage > Pages & sections —
  // Enable Sync alone no longer un-greys it.
  check("after Enable Sync: navbar entry still greyed (visibility all-off, v0.0.67)", setupState.navGrey === true);

  // ---- B switches to SQLite through the GUI ----
  const pageB = await loginPage(nodes.B);
  await pageB.goto(`${nodes.B.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await pageB.evaluate(() => {
    document.querySelector('form[data-storage-switch] input[name="mode"][value="sqlite"]').checked = true;
  });
  await pageB.evaluate(() => document.querySelector('form[data-storage-switch] button[type="submit"]').click());
  const storageConfirm = await waitFor("storage confirm modal", () =>
    pageB.evaluate(() => !!document.querySelector("#confirm-modal[open] #confirm-ok")), 10000);
  check("storage switch asks for confirmation", storageConfirm);
  await Promise.all([
    pageB.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageB.evaluate(() => document.querySelector("#confirm-ok")?.click()),
  ]);
  await sleep(800);
  check("B created admindash4.sqlite3", existsSync(join(nodes.B.data, "admindash4.sqlite3")));
  check("B mode file says sqlite",
    JSON.parse(readFileSync(join(nodes.B.data, "storage", "mode.json"), "utf8")).mode === "sqlite");
  const integrity = execFileSync("sqlite3", ["-readonly", join(nodes.B.data, "admindash4.sqlite3"), "PRAGMA integrity_check;"], { encoding: "utf8" }).trim();
  check("sqlite3 CLI integrity_check ok", integrity === "ok", integrity);
  const tables = execFileSync("sqlite3", ["-readonly", join(nodes.B.data, "admindash4.sqlite3"), ".tables"], { encoding: "utf8" });
  check("sqlite3 CLI lists meta + sections tables", tables.includes("meta") && tables.includes("sections"), tables);
  const sectionRows = execFileSync("sqlite3", ["-readonly", join(nodes.B.data, "admindash4.sqlite3"),
    "SELECT count(*) FROM sections;"], { encoding: "utf8" }).trim();
  check("sections table holds the dataset sections", Number(sectionRows) >= 10, sectionRows);

  // ---- Configure A sync via GUI; mixed-mode sync both ways ----
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await pageA.evaluate((token, peerUrl) => {
    const page = document.getElementById("sync-page");
    page.querySelector('input[name="node_name"]').value = "node-a";
    page.querySelector('input[name="token"]').value = token;
    page.querySelector('input[name="poll_secs"]').value = "2";
    const row = page.querySelector("tr.sync-peer-row");
    row.querySelector('input[name="peer_name"]').value = "node-b";
    row.querySelector('input[name="peer_url"]').value = peerUrl;
  }, TOKEN, urlOf(1));
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#sync-save-settings').click()),
  ]);
  await sleep(800);
  const converged = await waitFor("mixed-mode convergence", async () => {
    const [a, b] = await Promise.all([head(nodes.A), head(nodes.B)]);
    return a.local_vid && a.local_vid === b.local_vid && a.tips.length === 1;
  });
  check("JSON-mode A and SQLite-mode B converge", converged);
  await addNode(pageA, "V066 FROM-JSON-A");
  check("edit on JSON A reaches SQLite B (mirror)",
    await waitFor("B mirror", () => dataText(nodes.B).includes("V066 FROM-JSON-A"), 15000));
  check("edit on JSON A reaches SQLite B (database bytes)",
    await waitFor("B sqlite", () => sqliteText(nodes.B).includes("V066 FROM-JSON-A"), 15000));
  await addNode(pageB, "V066 FROM-SQLITE-B");
  check("edit on SQLite B reaches JSON A",
    await waitFor("A data", () => dataText(nodes.A).includes("V066 FROM-SQLITE-B"), 15000));
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const okBadge = await pageA.evaluate(() => ({
    badge: document.querySelector("[data-sync-status]")?.dataset.syncStatus,
    cls: document.querySelector(".sync-badge")?.className,
  }));
  check("badge ok after successful mixed-mode sync", okBadge.badge === "ok", JSON.stringify(okBadge));

  // ---- Peer remove ----
  await pageA.evaluate(() => {
    const rows = document.querySelectorAll("tr.sync-peer-row");
    rows[1].querySelector('input[name="peer_name"]').value = "dummy";
    rows[1].querySelector('input[name="peer_url"]').value = "http://127.0.0.1:9";
  });
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#sync-save-settings').click()),
  ]);
  await sleep(800);
  check("dummy peer saved", JSON.parse(readFileSync(join(nodes.A.data, "sync", "config.json"), "utf8")).peers.length === 2);
  await pageA.evaluate(() => document.querySelector('button[data-sync-remove="http://127.0.0.1:9"]')?.click());
  const removeConfirm = await waitFor("remove confirm modal", () =>
    pageA.evaluate(() => !!document.querySelector("#confirm-modal[open] #confirm-ok")), 10000);
  check("peer Remove asks for confirmation", removeConfirm);
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector("#confirm-ok")?.click()),
  ]);
  await sleep(800);
  const peersAfter = JSON.parse(readFileSync(join(nodes.A.data, "sync", "config.json"), "utf8")).peers;
  check("peer removed from config, real peer kept",
    peersAfter.length === 1 && peersAfter[0].url === urlOf(1), JSON.stringify(peersAfter));
  check("data received before removal stays", dataText(nodes.A).includes("V066 FROM-SQLITE-B"));

  // ---- Conflict across modes ----
  stop(nodes.B); await sleep(400);
  await addNode(pageA, "V066 CONFLICT-A");
  await sleep(1500);
  stop(nodes.A); await sleep(400);
  start(nodes.B); check("B restarts alone (SQLite)", await waitUp(nodes.B));
  const pageB2 = await loginPage(nodes.B);
  await addNode(pageB2, "V066 CONFLICT-B");
  await sleep(1000);
  start(nodes.A); check("A restarts", await waitUp(nodes.A));
  const conflictSeen = await waitFor("conflict tips", async () => {
    const a = await head(nodes.A);
    return a.tips && a.tips.length === 2;
  }, 30000);
  check("cross-mode conflict: 2 tips, nothing overwritten", conflictSeen
    && dataText(nodes.A).includes("V066 CONFLICT-A") && !dataText(nodes.A).includes("V066 CONFLICT-B")
    && dataText(nodes.B).includes("V066 CONFLICT-B"));
  const pageA2 = await loginPage(nodes.A);
  await pageA2.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const conflictBadge = await pageA2.evaluate(() => document.querySelector("[data-sync-status]")?.dataset.syncStatus);
  check("badge shows conflict", conflictBadge === "conflict", conflictBadge);
  const clicked = await pageA2.evaluate(() => {
    const cards = [...document.querySelectorAll(".sync-candidate")];
    const winner = cards.find((el) => el.textContent.includes("node-a"));
    if (!winner) return false;
    winner.querySelector('form[data-sync-resolve] button[type="submit"]').click();
    return true;
  });
  check("clicked Keep on A candidate", clicked);
  await waitFor("resolve confirm", () =>
    pageA2.evaluate(() => !!document.querySelector("#confirm-modal[open] #confirm-ok")), 10000);
  await pageA2.evaluate(() => document.querySelector("#confirm-ok")?.click());
  check("resolution converges B (SQLite) on A version",
    await waitFor("B converged", () => dataText(nodes.B).includes("V066 CONFLICT-A"), 30000));

  // ---- Backup download in SQLite mode carries .sqlite3 ----
  const zipBytes = await pageB2.evaluate(async () => {
    const r = await fetch("/admin/backup/download");
    const buf = new Uint8Array(await r.arrayBuffer());
    return new TextDecoder("latin1").decode(buf);
  });
  check("backup download contains admindash4.sqlite3 + admindash4.json",
    zipBytes.includes("admindash4.sqlite3") && zipBytes.includes("admindash4.json"));

  // ---- Kill -9 during SQLite writes: database stays sound ----
  const hammer = pageB2.evaluate(async () => {
    for (let i = 0; i < 200; i++) {
      try {
        await fetch("/admin/nodes", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" },
          body: new URLSearchParams({ title: `V066 HAMMER-${i}`, url: `https://example.com/h${i}`, kind: "link", in_navbar: "1", in_cards: "1" }),
        });
      } catch { break; }
    }
  }).catch(() => null);
  await sleep(700);
  stop(nodes.B, "SIGKILL");
  await hammer;
  await sleep(400);
  const integrity2 = execFileSync("sqlite3", ["-readonly", join(nodes.B.data, "admindash4.sqlite3"), "PRAGMA integrity_check;"], { encoding: "utf8" }).trim();
  check("kill -9 mid-writes: integrity_check still ok", integrity2 === "ok", integrity2);
  start(nodes.B);
  check("B restarts after kill -9 and serves", await waitUp(nodes.B));

  // ---- Switch B back to JSON, A to SQLite (GUI) ----
  const pageB3 = await loginPage(nodes.B);
  await pageB3.goto(`${nodes.B.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await pageB3.evaluate(() => {
    document.querySelector('form[data-storage-switch] input[name="mode"][value="json"]').checked = true;
    document.querySelector('form[data-storage-switch] button[type="submit"]').click();
  });
  await waitFor("switch-back confirm", () =>
    pageB3.evaluate(() => !!document.querySelector("#confirm-modal[open] #confirm-ok")), 10000);
  await Promise.all([
    pageB3.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageB3.evaluate(() => document.querySelector("#confirm-ok")?.click()),
  ]);
  await sleep(800);
  check("B switched back to JSON, data intact",
    JSON.parse(readFileSync(join(nodes.B.data, "storage", "mode.json"), "utf8")).mode === "json"
    && dataText(nodes.B).includes("V066 CONFLICT-A"));
  check("B sqlite file kept (frozen, not deleted)", existsSync(join(nodes.B.data, "admindash4.sqlite3")));

  // ---- Corrupt SQLite: refuse to start, bytes untouched ----
  start(nodes.D); check("D starts (JSON)", await waitUp(nodes.D));
  const pageD = await loginPage(nodes.D);
  await pageD.goto(`${nodes.D.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await pageD.evaluate(() => {
    document.querySelector('form[data-storage-switch] input[name="mode"][value="sqlite"]').checked = true;
    document.querySelector('form[data-storage-switch] button[type="submit"]').click();
  });
  await waitFor("D switch confirm", () =>
    pageD.evaluate(() => !!document.querySelector("#confirm-modal[open] #confirm-ok")), 10000);
  await Promise.all([
    pageD.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageD.evaluate(() => document.querySelector("#confirm-ok")?.click()),
  ]);
  await sleep(800);
  check("D switched to SQLite via GUI", existsSync(join(nodes.D.data, "admindash4.sqlite3")));
  stop(nodes.D); await sleep(400);
  const garbage = Buffer.from("corrupted by the v066 harness - not a database");
  writeFileSync(join(nodes.D.data, "admindash4.sqlite3"), garbage);
  for (const suffix of ["-wal", "-shm"]) { try { rmSync(join(nodes.D.data, `admindash4.sqlite3${suffix}`)); } catch {} }
  start(nodes.D);
  const dUp = await waitUp(nodes.D);
  check("corrupt SQLite: server refuses to start", !dUp);
  check("corrupt SQLite: bytes untouched",
    readFileSync(join(nodes.D.data, "admindash4.sqlite3")).equals(garbage));
  stop(nodes.D);
  // Documented recovery: flip mode file back to JSON.
  writeFileSync(join(nodes.D.data, "storage", "mode.json"), JSON.stringify({ mode: "json" }));
  start(nodes.D);
  check("recovery via mode.json flip: D serves from JSON mirror", await waitUp(nodes.D));
} catch (e) {
  failed++;
  console.log("FAIL harness exception", e && e.stack || e);
} finally {
  for (const n of Object.values(nodes)) stop(n);
  if (browser) await browser.close().catch(() => null);
}
console.log(`\nv066-items: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
