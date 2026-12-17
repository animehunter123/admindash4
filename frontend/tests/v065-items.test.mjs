// v0.0.65 items harness — multi-instance sync, real Chromium +
// three real server processes (A, B, C) with separate data dirs.
// Covers: sync OFF means off (404 endpoints, no page marker);
// GUI configuration on A; identical seeds merge silently; save
// on A reaches B and C; logged-in toast with countdown, Stay
// cancels, countdown reloads; anonymous gets no toast; unsaved
// Manage work is never yanked; save on B reaches A and C;
// simultaneous divergent edits (A vs C while C is down) produce
// a conflict B also sees, nobody overwritten, resolution on B
// converges everyone; peer down = local normal + error status,
// rejoin catches up; history shows the sync; attachment limit
// is stated in the GUI.
// Run: node tests/v065-items.test.mjs [BIN]  (BIN default debug build)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const BASE_PORT = 12000 + Math.floor(Math.random() * 800);
const TOKEN = "v065-harness-token-0123456789abcdef";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

const nodes = {};
function makeNode(name, idx, config) {
  const data = mkdtempSync(join(tmpdir(), `ad4-v065-${name}-`));
  const port = BASE_PORT + idx;
  const node = { name, data, port, base: `http://127.0.0.1:${port}`, proc: null };
  if (config) {
    mkdirSync(join(data, "sync"), { recursive: true });
    writeFileSync(join(data, "sync", "config.json"), JSON.stringify(config, null, 2));
  }
  nodes[name] = node;
  return node;
}
function peerList(self) {
  return ["A", "B", "C"].filter((n) => n !== self).map((n) => ({
    name: `node-${n.toLowerCase()}`,
    url: `http://127.0.0.1:${BASE_PORT + "ABC".indexOf(n)}`,
  }));
}
function configFor(name, reloadSecs) {
  return {
    enabled: true,
    node_id: `v065node${name.toLowerCase()}0000000000000000000000`,
    node_name: `node-${name.toLowerCase()}`,
    token: TOKEN,
    peers: peerList(name),
    poll_secs: 2,
    reload_secs: reloadSecs,
  };
}
// A is configured through the GUI below; B and C start from a
// config file (the same file the GUI writes). D never enables
// sync at all.
makeNode("A", 0, null);
makeNode("B", 1, configFor("B", 4));
makeNode("C", 2, configFor("C", 30));
makeNode("D", 3, null);

function start(node) {
  node.proc = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(node.port), DATA_DIR: node.data, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
function stop(node) {
  if (node.proc) { node.proc.kill("SIGKILL"); node.proc = null; }
}
async function waitUp(node) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`${node.base}/healthz`); if (r.ok) return; } catch {}
    await sleep(200);
  }
  throw new Error(`server ${node.name} did not come up`);
}
async function head(node) {
  const r = await fetch(`${node.base}/api/sync/head`, { headers: { "x-admindash4-sync-token": TOKEN } });
  if (!r.ok) return { status: r.status };
  return r.json();
}
function dataText(node) {
  try { return readFileSync(join(node.data, "admindash4.json"), "utf8"); } catch { return ""; }
}
async function waitFor(label, fn, timeoutMs = 30000) {
  const startAt = Date.now();
  while (Date.now() - startAt < timeoutMs) {
    try { if (await fn()) return true; } catch { /* navigation in flight */ }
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
  for (const n of Object.values(nodes)) { start(n); await waitUp(n); }
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  async function loginPage(node) {
    // Separate browser context per copy: cookies ignore the
    // port, so logging into B in the same context would
    // overwrite A's session cookie (same host, 127.0.0.1).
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
        body: new URLSearchParams({ title: t, url: `https://example.com/v065/${encodeURIComponent(t)}`, kind: "link", in_navbar: "1", in_cards: "1" }),
      });
      return res.status;
    }, title);
  }

  // ---- Sync OFF means off (node D, never configured) ----
  const dHead = await fetch(`${nodes.D.base}/api/sync/head`, { headers: { "x-admindash4-sync-token": TOKEN } });
  check("disabled copy: /api/sync/head is 404", dHead.status === 404, String(dHead.status));
  const dHome = await (await fetch(`${nodes.D.base}/`)).text();
  check("disabled copy: home has no data-sync marker", !dHome.includes("data-sync"));
  check("disabled copy: no data/sync directory created", !existsSync(join(nodes.D.data, "sync")));

  // ---- Configure A through the real GUI (v0.0.66 flow:
  // Enable Sync in Manage → Site settings, then the Sync page) ----
  const pageA = await loginPage(nodes.A);
  check("login on A works", await pageA.evaluate(() => !!document.querySelector(".who")));
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("Sync page fields grey/disabled while sync is off",
    await pageA.evaluate(() => document.querySelector("fieldset.sync-settings")?.disabled === true));
  await pageA.goto(`${nodes.A.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(600);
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
  await sleep(600);
  const gui = await pageA.evaluate((peers, token) => {
    const section = document.getElementById("sync-page");
    if (!section) return "no section";
    if (section.querySelector("fieldset.sync-settings")?.disabled) return "still disabled";
    section.querySelector('input[name="node_name"]').value = "node-a";
    section.querySelector('input[name="token"]').value = token;
    section.querySelector('input[name="poll_secs"]').value = "2";
    section.querySelector('input[name="reload_secs"]').value = "30";
    const rows = section.querySelectorAll("tr.sync-peer-row");
    peers.forEach((p, i) => {
      rows[i].querySelector('input[name="peer_name"]').value = p.name;
      rows[i].querySelector('input[name="peer_url"]').value = p.url;
    });
    return section.textContent.includes("CopyPasta attachment files") ? "ok+attachment-note" : "ok-no-note";
  }, peerList("A"), TOKEN);
  check("Sync page renders with attachment limit stated", gui === "ok+attachment-note", gui);
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#sync-save-settings').click()),
  ]);
  await sleep(800);
  const banner = await pageA.evaluate(() => document.body.textContent.includes("Sync settings saved"));
  check("GUI save reports success banner", banner);

  // Identical seeds merge silently; all three converge.
  const converged = await waitFor("initial convergence", async () => {
    const [a, b, c] = await Promise.all([head(nodes.A), head(nodes.B), head(nodes.C)]);
    return a.local_vid && a.local_vid === b.local_vid && b.local_vid === c.local_vid
      && a.tips.length === 1 && b.tips.length === 1 && c.tips.length === 1;
  });
  check("three identical seeds converge to one version (automatic merge)", converged);

  // Wrong token is refused.
  const badToken = await fetch(`${nodes.B.base}/api/sync/head`, { headers: { "x-admindash4-sync-token": "wrong-token-wrong-token" } });
  check("wrong token refused with 401", badToken.status === 401, String(badToken.status));

  // ---- Save on A reaches B and C; toast on B (logged in) ----
  const pageB = await loginPage(nodes.B);
  await pageB.evaluate(() => { window.__v065marker = "still-here"; });
  check("B page carries data-sync marker when logged in + enabled",
    await pageB.evaluate(() => document.documentElement.dataset.sync === "1"));
  const editStatus = await addNode(pageA, "V065 FROM-A-1");
  check("edit on A accepted", editStatus < 300, String(editStatus));
  check("A data file holds FROM-A-1", dataText(nodes.A).includes("V065 FROM-A-1"));
  const toastSeen = await waitFor("toast on B", () =>
    pageB.evaluate(() => !!document.querySelector(".toast.sync .sync-msg")), 20000);
  check("logged-in B sees sync toast after save on A", toastSeen);
  const toastText = await pageB.evaluate(() => document.querySelector(".toast.sync .sync-msg")?.textContent ?? "");
  check("toast names origin + countdown", /node-a/.test(toastText) && /reloads itself in \d+s/.test(toastText), toastText);
  const bGot = await waitFor("B data", () => dataText(nodes.B).includes("V065 FROM-A-1"), 10000);
  if (!bGot) {
    for (const n of [nodes.A, nodes.B, nodes.C]) {
      try {
        const st = JSON.parse(readFileSync(join(n.data, "sync", "state.json"), "utf8"));
        console.log(`     ${n.name} local=${st.local_vid} tips-log=`, st.log.slice(-4).map((e) => e.message));
        console.log(`     ${n.name} peers=`, JSON.stringify(st.peers).slice(0, 400));
      } catch (e) { console.log(`     ${n.name} state unreadable`, String(e)); }
    }
  }
  check("B data file received FROM-A-1", bGot);
  check("C data file received FROM-A-1 (relayed/mesh)", await waitFor("C data", () => dataText(nodes.C).includes("V065 FROM-A-1"), 10000));
  // Stay cancels the countdown (B reload_secs = 4).
  await pageB.evaluate(() => document.querySelector(".toast.sync .sync-stay")?.click());
  await sleep(5500);
  check("Stay cancels auto-reload (page not reloaded)",
    await pageB.evaluate(() => window.__v065marker === "still-here"));

  // Countdown reloads when not cancelled.
  await addNode(pageA, "V065 FROM-A-2");
  const reloaded = await waitFor("B auto-reload", () =>
    pageB.evaluate(() => window.__v065marker === undefined && !!document.querySelector(".who")), 25000);
  check("countdown reloads B by itself", reloaded);

  // ---- Anonymous: no marker, no toast ----
  const anonCtx = await browser.createBrowserContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.goto(`${nodes.B.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  check("anonymous page has no data-sync marker",
    await anonPage.evaluate(() => document.documentElement.dataset.sync === undefined));
  await addNode(pageA, "V065 FROM-A-3");
  await waitFor("B receives FROM-A-3", () => dataText(nodes.B).includes("V065 FROM-A-3"), 15000);
  await sleep(1500);
  check("anonymous sees no sync toast",
    await anonPage.evaluate(() => !document.querySelector(".toast.sync")));
  await anonCtx.close();

  // ---- Unsaved Manage work is never yanked ----
  await pageB.goto(`${nodes.B.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await pageB.evaluate(() => {
    const input = document.querySelector('#manage-site-form input[name="site_title"]');
    input.value = "Unsaved title typed by a human";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    window.__v065marker = "manage-dirty";
  });
  await sleep(400);
  const dirtyMarked = await pageB.evaluate(() => !!document.querySelector(".manage-form-dirty"));
  check("Manage form marked dirty after typing", dirtyMarked);
  await addNode(pageA, "V065 FROM-A-4");
  const dirtyToast = await waitFor("dirty toast on B", () =>
    pageB.evaluate(() => (document.querySelector(".toast.sync .sync-msg")?.textContent ?? "").includes("unsaved work")), 20000);
  check("dirty page gets no-countdown toast", dirtyToast);
  await sleep(6000); // longer than B's 4s countdown
  check("dirty page was NOT reloaded", await pageB.evaluate(() => window.__v065marker === "manage-dirty"));
  await pageB.evaluate(() => document.querySelector(".toast.sync .sync-stay")?.click());

  // ---- Save on B reaches A and C ----
  await pageB.goto(`${nodes.B.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  await addNode(pageB, "V065 FROM-B-1");
  check("save on B reaches A", await waitFor("A gets FROM-B-1", () => dataText(nodes.A).includes("V065 FROM-B-1"), 15000));
  check("save on B reaches C", await waitFor("C gets FROM-B-1", () => dataText(nodes.C).includes("V065 FROM-B-1"), 15000));

  // ---- History shows the sync on B ----
  await pageB.goto(`${nodes.B.base}/admin/history`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const historyText = await pageB.evaluate(() => document.body.textContent);
  check("History page shows a Sync entry (EN)", historyText.includes("Sync: received by sync"));
  // v0.0.77: one language per browser — EN page, no JA half.
  check("History sync entry is English only (v0.0.77)", !historyText.includes("同期"));

  // ---- Conflict: C down, A saves, C hand-edited, C returns ----
  stop(nodes.C);
  await sleep(500);
  await addNode(pageA, "V065 CONFLICT-A");
  check("B receives CONFLICT-A while C is down",
    await waitFor("B conflict-a", () => dataText(nodes.B).includes("V065 CONFLICT-A"), 15000));
  // Hand-edit C's dataset while it is down (a save C made
  // while cut off).
  const cData = JSON.parse(dataText(nodes.C));
  cData.tree.nodes.push({
    id: "v065conflictc", title: "V065 CONFLICT-C", url: "https://example.com/c",
    kind: "link", in_navbar: true, in_cards: true, children: [],
  });
  writeFileSync(join(nodes.C.data, "admindash4.json"), JSON.stringify(cData, null, 2));
  start(nodes.C);
  await waitUp(nodes.C);
  const conflictSeen = await waitFor("conflict on B head", async () => {
    const b = await head(nodes.B);
    return b.tips && b.tips.length === 2;
  }, 30000);
  check("B sees the A-vs-C conflict (2 tips)", conflictSeen);
  check("A was not overwritten by C", dataText(nodes.A).includes("V065 CONFLICT-A") && !dataText(nodes.A).includes("V065 CONFLICT-C"));
  check("C was not overwritten by A", dataText(nodes.C).includes("V065 CONFLICT-C") && !dataText(nodes.C).includes("V065 CONFLICT-A"));
  check("B kept its (A-side) data during conflict", dataText(nodes.B).includes("V065 CONFLICT-A"));

  // Resolve on B through the GUI, keeping the A version.
  await pageB.goto(`${nodes.B.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const candidates = await pageB.evaluate(() =>
    [...document.querySelectorAll(".sync-candidate")].map((el) => el.textContent));
  check("conflict panel lists both candidates on B", candidates.length === 2, JSON.stringify(candidates).slice(0, 200));
  const clicked = await pageB.evaluate(() => {
    const cards = [...document.querySelectorAll(".sync-candidate")];
    const winner = cards.find((el) => el.textContent.includes("node-a"));
    if (!winner) return false;
    winner.querySelector('form[data-sync-resolve] button[type="submit"]').click();
    return true;
  });
  check("clicked Keep on the node-a candidate", clicked);
  // EUConfirm modal: accept it (#confirm-ok is the shared
  // confirm dialog's OK button, app.ts confirmDialog).
  const confirmShown = await waitFor("resolve confirm modal", () =>
    pageB.evaluate(() => !!document.querySelector("#confirm-modal[open] #confirm-ok")), 10000);
  check("resolve asks for confirmation first", confirmShown);
  await pageB.evaluate(() => document.querySelector("#confirm-ok")?.click());
  const resolved = await waitFor("all converge after resolution", async () => {
    const [a, b, c] = await Promise.all([head(nodes.A), head(nodes.B), head(nodes.C)]);
    return a.local_vid && a.local_vid === b.local_vid && b.local_vid === c.local_vid && a.tips.length === 1;
  }, 30000);
  check("resolution on B converges A, B and C", resolved);
  check("C now holds the kept A version", dataText(nodes.C).includes("V065 CONFLICT-A"));
  check("losing C version not in live data", !dataText(nodes.C).includes("V065 CONFLICT-C"));

  // ---- Peer down: local normal, error status, rejoin catches up ----
  stop(nodes.C);
  await sleep(500);
  await addNode(pageA, "V065 WHILE-C-DOWN");
  check("B still receives while C is down",
    await waitFor("B while-c-down", () => dataText(nodes.B).includes("V065 WHILE-C-DOWN"), 15000));
  const errStatus = await waitFor("A peer status shows C error", async () => {
    const state = JSON.parse(readFileSync(join(nodes.A.data, "sync", "state.json"), "utf8"));
    const cUrl = `http://127.0.0.1:${nodes.C.port}`;
    return !!(state.peers[cUrl] && state.peers[cUrl].last_error);
  }, 20000);
  check("peer-down error recorded in status", errStatus);
  start(nodes.C);
  await waitUp(nodes.C);
  check("C catches up after rejoining without overwriting newer work",
    await waitFor("C catch-up", () => dataText(nodes.C).includes("V065 WHILE-C-DOWN"), 30000));

  // ---- Log + state sanity ----
  // Resolution happened on B, so B's log carries "resolved";
  // A and B together must show every direction kind.
  const aState = JSON.parse(readFileSync(join(nodes.A.data, "sync", "state.json"), "utf8"));
  const bState = JSON.parse(readFileSync(join(nodes.B.data, "sync", "state.json"), "utf8"));
  aState.log = [...aState.log, ...bState.log];
  check("sync log records received/sent/conflict/resolved kinds",
    ["received", "sent", "conflict", "resolved"].every((k) =>
      JSON.stringify(aState.log).includes(`"kind": "${k}"`) || aState.log.some((e) => e.kind === k)),
    JSON.stringify(aState.log.map((e) => e.kind)));
} catch (e) {
  failed++;
  console.log(`FAIL harness error — ${e.stack ?? e}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const n of Object.values(nodes)) {
    stop(n);
    rmSync(n.data, { recursive: true, force: true });
  }
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\nv065-items: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
