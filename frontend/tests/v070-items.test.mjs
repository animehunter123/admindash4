// v0.0.70 items harness — DEFAULT_SITE_BOARD made
// EXCLUSIVE + the Manage section moved below the floating
// subnav. Real Chromium + three real server processes:
// A runs with DEFAULT_SITE_BOARD=OR, B with SW (A and B
// sync with each other), C unset (later restarted with an
// unmatched name, a hidden tree, and a logged-in-only
// tree). The seed deliberately expands Bookmarks,
// Administrative and My Bookmarks by default and shows
// them everywhere, so "only OR open / only OR board" is
// proven against Manage settings that would otherwise
// open/show them.
// Run: node tests/v070-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const BASE_PORT = 18000 + Math.floor(Math.random() * 800);
const TOKEN = "v070-harness-token-0123456789abcdef";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

function seedData() {
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  const node = (id, title) => ({
    id, kind: "link", title, url: `https://example.invalid/${id}`,
    children: [], in_navbar: true, in_cards: true,
  });
  const tree = (id, name, extra) => ({
    id, name, builtin: false, nodes_key: "", nodes: [],
    icon: "star", expand_by_default: false,
    show_in_navbar: true, show_in_buttonboard: true,
    autosort: true, admin_only: false, ...extra,
  });
  seed.tree = {
    nodes: [node("u-bm-1", "Bookmarks Link")],
    trees: [
      tree("bookmarks", "Bookmarks", { builtin: true, nodes_key: "tree", icon: "bookmark", expand_by_default: true }),
      tree("admin", "Administrative", { builtin: true, nodes_key: "admin_tree", icon: "shield", expand_by_default: true, admin_only: true }),
      tree("ortree", "OR", { nodes: [node("u-or-1", "OR Link")] }),
      tree("swtree", "SW", { nodes: [node("u-sw-1", "SW Link")] }),
      tree("admintree", "AdminOnlyTree", { nodes: [node("u-ao-1", "AdminOnly Link")], expand_by_default: true, admin_only: true }),
      tree("hidtree", "HiddenTree", { nodes: [node("u-hid-1", "Hidden Link")], show_in_navbar: false, show_in_buttonboard: false }),
    ],
  };
  seed.admin_tree = { nodes: [node("u-adm-1", "Admin Link")] };
  seed.admin_bookmarks = {
    lists: [{
      id: "default", username: "admin", name: "My Bookmarks",
      nodes: [node("u-my-1", "My Link")],
      expand_by_default: true, show_in_navbar: true,
      show_in_buttonboard: true, autosort: true,
    }],
  };
  seed.apps = [
    ["buttonboard", "Button Board", "/buttonboard", 1],
    ["copypasta", "CopyPasta", "/copypasta", 2],
    ["board", "Message Board", "/board", 3],
    ["widgets", "Widgets", "/widgets", 4],
    ["kanban", "Kanban", "/kanban", 5],
    ["remoteshell", "RemoteShell", "/remoteshell", 6],
    ["links", "Links", "/links", 7],
    ["dns-dhcp-cleaner", "DNS/DHCP Cleaner", "/dns-dhcp-cleaner", 8],
    ["sync", "Sync", "/sync", 9],
  ].map(([id, name, route, order]) => ({
    id, name, route, order,
    visibility: {
      homepage_anon: id === "buttonboard" || id === "board",
      homepage_user: id === "buttonboard" || id === "board",
      navbar_anon: id !== "sync" && id !== "dns-dhcp-cleaner",
      navbar_logged_in: id !== "sync" && id !== "dns-dhcp-cleaner",
    },
  }));
  return seed;
}

const nodes = {};
function makeNode(name, idx, config, envBoard) {
  const data = mkdtempSync(join(tmpdir(), `ad4-v070-${name}-`));
  writeFileSync(join(data, "admindash4.json"), JSON.stringify(seedData(), null, 2));
  if (config) {
    mkdirSync(join(data, "sync"), { recursive: true });
    writeFileSync(join(data, "sync", "config.json"), JSON.stringify(config, null, 2));
  }
  const port = BASE_PORT + idx;
  nodes[name] = { name, data, port, base: `http://127.0.0.1:${port}`, proc: null, envBoard };
  return nodes[name];
}
const cfg = (name, other) => ({
  enabled: false,
  node_id: `v070node${name.toLowerCase()}0000000000000000000000`,
  node_name: `node-${name.toLowerCase()}`,
  token: TOKEN,
  peers: [{ name: `node-${other.toLowerCase()}`, url: `http://127.0.0.1:${BASE_PORT + (other === "B" ? 1 : 0)}` }],
  poll_secs: 300,
  reload_secs: 30,
});
makeNode("A", 0, cfg("A", "B"), "OR");
makeNode("B", 1, cfg("B", "A"), "SW");
makeNode("C", 2, null, null);

function start(node) {
  const env = { ...process.env, PORT: String(node.port), DATA_DIR: node.data, STATIC_DIR: "../frontend/dist", DEV: "1" };
  delete env.DEFAULT_SITE_BOARD;
  if (node.envBoard !== null) env.DEFAULT_SITE_BOARD = node.envBoard;
  node.proc = spawn(SERVER_BIN, [], { cwd: join(ROOT, "backend"), env, stdio: "ignore" });
}
async function waitUp(node) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`${node.base}/healthz`); if (r.ok) return true; } catch {}
    await sleep(200);
  }
  return false;
}
async function restart(node, envBoard) {
  node.proc?.kill();
  await sleep(400);
  node.envBoard = envBoard;
  start(node);
  return waitUp(node);
}
const dataJson = (node) => JSON.parse(readFileSync(join(node.data, "admindash4.json"), "utf8"));

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
try {
  for (const n of Object.values(nodes)) { start(n); check(`server ${n.name} starts`, await waitUp(n)); }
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
  const homeState = (page) => page.evaluate(() => ({
    open: Object.fromEntries([...document.querySelectorAll(".sidebar details[data-tree-id]")].map((d) => [d.dataset.treeId, d.open])),
    marked: document.querySelector('details[data-default-site-board="1"]')?.dataset.treeId ?? null,
    bbOrder: [...document.querySelectorAll("#panel-buttonboard .bb-section")].map((s) => s.dataset.bbSection),
    panelText: document.querySelector("#panel-buttonboard")?.textContent ?? "",
    bbData: document.querySelector("#bb-tree-data")?.textContent ?? "",
    bodyClass: document.body.className,
  }));
  const onlyOpen = (open, id) =>
    Object.entries(open).every(([k, v]) => v === (k === id));

  // ---- A (OR): exclusive nav + only OR board ----
  const pageA = await loginPage(nodes.A);
  let home = await homeState(pageA);
  check("A (OR): OR marked and the ONLY tree open (Bookmarks/Administrative/My Bookmarks/SW/AdminOnlyTree closed)",
    home.marked === "ortree" && onlyOpen(home.open, "ortree")
      && home.open.bookmarks === false && home.open.admin === false
      && home.open["my-bookmarks"] === false && home.open.swtree === false,
    JSON.stringify(home.open));
  check("A (OR): home panel shows ONLY the OR board",
    JSON.stringify(home.bbOrder) === JSON.stringify(["clone:ortree"])
      && home.panelText.includes("OR Link")
      && !home.panelText.includes("SW Link")
      && !home.panelText.includes("Bookmarks Link")
      && !home.panelText.includes("Admin Link")
      && !home.panelText.includes("My Link"),
    JSON.stringify(home.bbOrder));
  check("A (OR): other boards' data absent from home folder JSON too",
    !home.bbData.includes("SW Link") && !home.bbData.includes("Bookmarks Link")
      && !home.bbData.includes("My Link") && home.bbData.includes("OR Link"));

  // /buttonboard page: every board, restriction is home-only.
  await pageA.goto(`${nodes.A.base}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const bbPage = await pageA.evaluate(() =>
    [...document.querySelectorAll(".bb-section")].map((s) => s.dataset.bbSection));
  check("A: /buttonboard page still shows ALL boards",
    ["bookmarks", "admin", "clone:ortree", "clone:swtree", "clone:admintree", "my:default"]
      .every((k) => bbPage.includes(k)),
    JSON.stringify(bbPage));
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);

  // Manual open/close sticks across reload (no fighting).
  await pageA.evaluate(() => {
    document.querySelector('details[data-tree-id="bookmarks"] summary').click();
    document.querySelector('details[data-tree-id="ortree"] summary').click();
  });
  await sleep(300);
  await pageA.reload({ waitUntil: "domcontentloaded" });
  await sleep(400);
  home = await homeState(pageA);
  check("A: manual Bookmarks-open + OR-closed sticks across reload",
    home.open.bookmarks === true && home.open.ortree === false,
    JSON.stringify(home.open));

  // Stored-state browser from v0.0.69 (additive mix + bare
  // seen-marker) lands on the exclusive state ONCE.
  const pageA2 = await loginPage(nodes.A);
  await pageA2.evaluate(() => {
    localStorage.setItem("eu_sidebar_open", JSON.stringify(
      ["bookmarks", "Bookmarks", "ortree", "OR", "my-bookmarks", "My Bookmarks", "admin", "Administrative"]));
    localStorage.setItem("ad4_default_site_board_seen", "ortree"); // v0.0.69 bare id
  });
  await pageA2.reload({ waitUntil: "domcontentloaded" });
  await sleep(400);
  home = await homeState(pageA2);
  const seen = await pageA2.evaluate(() => localStorage.getItem("ad4_default_site_board_seen"));
  check("A: v0.0.69 stored state re-applies exclusive once (only OR open, marker upgraded)",
    onlyOpen(home.open, "ortree") && seen === "v070:ortree",
    JSON.stringify({ open: home.open, seen }));
  await pageA2.evaluate(() => {
    document.querySelector('details[data-tree-id="bookmarks"] summary').click();
  });
  await sleep(300);
  await pageA2.reload({ waitUntil: "domcontentloaded" });
  await sleep(400);
  home = await homeState(pageA2);
  check("A: after the one-time apply, manual opening sticks again",
    home.open.bookmarks === true && home.open.ortree === true,
    JSON.stringify(home.open));

  // side-bb-toggle still reveals the panel, with the single board.
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const toggle = await pageA.evaluate(async () => {
    const btn = document.querySelector(".side-bb-toggle");
    const panel = document.querySelector("#panel-buttonboard");
    const before = panel.checkVisibility();
    btn.click();
    await new Promise((r) => setTimeout(r, 300));
    const afterOne = panel.checkVisibility();
    btn.click();
    await new Promise((r) => setTimeout(r, 300));
    return {
      before, afterOne,
      afterTwo: panel.checkVisibility(),
      sections: [...panel.querySelectorAll(".bb-section")].map((s) => s.dataset.bbSection),
    };
  });
  check("A: side-bb-toggle hides/reveals panel with only the OR board",
    toggle.before === true && toggle.afterOne === false && toggle.afterTwo === true
      && JSON.stringify(toggle.sections) === JSON.stringify(["clone:ortree"]),
    JSON.stringify(toggle));

  // ---- B (SW) + C (unset) ----
  const pageB = await loginPage(nodes.B);
  home = await homeState(pageB);
  check("B (SW): only SW open, only SW board",
    home.marked === "swtree" && onlyOpen(home.open, "swtree")
      && JSON.stringify(home.bbOrder) === JSON.stringify(["clone:swtree"]),
    JSON.stringify(home));

  const pageC = await loginPage(nodes.C);
  home = await homeState(pageC);
  check("C (unset): left nav keeps Manage defaults (Bookmarks/Administrative/My Bookmarks open)",
    home.marked === null && home.open.bookmarks === true && home.open.admin === true
      && home.open["my-bookmarks"] === true && home.open.ortree === false,
    JSON.stringify(home.open));
  check("C (unset): home panel shows ONLY Bookmarks",
    JSON.stringify(home.bbOrder) === JSON.stringify(["bookmarks"])
      && home.panelText.includes("Bookmarks Link")
      && !home.panelText.includes("OR Link")
      && !home.panelText.includes("Admin Link")
      && !home.panelText.includes("My Link"),
    JSON.stringify(home.bbOrder));

  // ---- Manage section: below floating subnav, section format ----
  const manageMeasure = (page) => page.evaluate(() => {
    const nav = document.querySelector("nav.manage-nav");
    const sec = document.querySelector("[data-default-site-board-state]");
    const intro = [...document.querySelectorAll("main p.muted")]
      .find((p) => p.textContent.includes("Two tree lists feed the navbar"));
    const secP = sec?.querySelector("p.muted");
    const r = (e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; };
    return {
      state: sec?.dataset.defaultSiteBoardState ?? null,
      text: sec?.textContent ?? "",
      nav: r(nav), sec: r(sec),
      heading: sec?.querySelector(".panel-head h2")?.textContent.trim() ?? null,
      secPColor: secP ? getComputedStyle(secP).color : null,
      introColor: intro ? getComputedStyle(intro).color : null,
      secPSize: secP ? getComputedStyle(secP).fontSize : null,
      introSize: intro ? getComputedStyle(intro).fontSize : null,
      secClass: sec?.className ?? "",
    };
  });
  await pageA.goto(`${nodes.A.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  let m = await manageMeasure(pageA);
  check("Manage A (left nav): DSB section BELOW the floating subnav",
    m.sec.top >= m.nav.bottom - 1, JSON.stringify({ nav: m.nav, sec: m.sec }));
  check("Manage A: section-block formatting (panel-head h2 + p.muted matching intro text)",
    m.heading === "Description"
      && m.secPColor === m.introColor && m.secPSize === m.introSize
      && !m.secClass.includes("banner"),
    JSON.stringify(m));
  check("Manage A: exclusive wording (only OR open, only OR board, source, not synced)",
    m.state === "matched" && m.text.includes("DEFAULT_SITE_BOARD=OR")
      && m.text.includes("Left navbar starts with only “OR” open")
      && m.text.includes("Home-page ButtonBoard shows only: OR")
      && m.text.includes("not synced") && m.text.includes("Read-only"),
    m.text.slice(0, 300));

  // Top-nav mode: home rule + Manage placement both hold.
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  await pageA.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(500);
  home = await homeState(pageA);
  check("A top-nav mode: home panel still only OR board",
    home.bodyClass.includes("nav-top")
      && JSON.stringify(home.bbOrder) === JSON.stringify(["clone:ortree"]),
    JSON.stringify({ body: home.bodyClass, bb: home.bbOrder }));
  await pageA.goto(`${nodes.A.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  m = await manageMeasure(pageA);
  check("Manage A (top nav): DSB section still below the floating subnav",
    m.sec.top >= m.nav.bottom - 1, JSON.stringify({ nav: m.nav, sec: m.sec }));
  await pageA.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(500);

  await pageC.goto(`${nodes.C.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  m = await manageMeasure(pageC);
  check("Manage C (unset): below subnav, only-Bookmarks wording",
    m.state === "unset" && m.sec.top >= m.nav.bottom - 1
      && m.text.includes("not set")
      && m.text.includes("Home-page ButtonBoard shows only: Bookmarks"),
    m.text.slice(0, 300));

  // ---- C restarts: unmatched, hidden, logged-in-only ----
  check("C restarts with unmatched DEFAULT_SITE_BOARD=NOPE", await restart(nodes.C, "NOPE"));
  const pageC2 = await loginPage(nodes.C);
  home = await homeState(pageC2);
  check("C unmatched: Manage nav defaults + only Bookmarks board",
    home.marked === null && home.open.bookmarks === true && home.open.admin === true
      && JSON.stringify(home.bbOrder) === JSON.stringify(["bookmarks"]),
    JSON.stringify(home));
  await pageC2.goto(`${nodes.C.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  m = await manageMeasure(pageC2);
  check("Manage C unmatched: warning naming NOPE + only-Bookmarks fallback",
    m.state === "unmatched" && m.text.includes("Warning") && m.text.includes("NOPE")
      && m.text.includes("Home-page ButtonBoard shows only: Bookmarks"),
    m.text.slice(0, 300));

  check("C restarts with DEFAULT_SITE_BOARD=HiddenTree", await restart(nodes.C, "HiddenTree"));
  const pageC3 = await loginPage(nodes.C);
  home = await homeState(pageC3);
  check("C hidden candidate: no board section + muted note, navbar falls back to Manage",
    home.marked === null && home.bbOrder.length === 0
      && home.panelText.includes("No board to show here")
      && home.open.bookmarks === true && !("hidtree" in home.open),
    JSON.stringify({ bb: home.bbOrder, open: home.open }));
  await pageC3.goto(`${nodes.C.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  m = await manageMeasure(pageC3);
  check("Manage C hidden: matched + hidden notes + shows only (none)",
    m.state === "matched" && m.text.includes("hidden from the navbar")
      && m.text.includes("hidden from the ButtonBoard")
      && m.text.includes("Home-page ButtonBoard shows only: (none)"),
    m.text.slice(0, 400));

  check("C restarts with DEFAULT_SITE_BOARD=AdminOnlyTree", await restart(nodes.C, "AdminOnlyTree"));
  const pageC4 = await loginPage(nodes.C);
  home = await homeState(pageC4);
  check("C logged-in-only candidate (logged in): only it open, only its board",
    home.marked === "admintree" && onlyOpen(home.open, "admintree")
      && JSON.stringify(home.bbOrder) === JSON.stringify(["clone:admintree"]),
    JSON.stringify(home));
  const anonCtxC = await browser.createBrowserContext();
  const anonC = await anonCtxC.newPage();
  await anonC.goto(`${nodes.C.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  home = await homeState(anonC);
  check("C logged-in-only candidate (anon): no board, no data leak, navbar Manage fallback",
    home.bbOrder.length === 0 && home.panelText.includes("No board to show here")
      && !home.panelText.includes("AdminOnly Link")
      && home.open.bookmarks === true && !("admintree" in home.open),
    JSON.stringify({ bb: home.bbOrder, open: home.open }));
  await pageC4.goto(`${nodes.C.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  m = await manageMeasure(pageC4);
  check("Manage C logged-in-only: note explains anon fallback",
    m.state === "matched" && m.text.includes("logged-in only")
      && m.text.includes("anonymous visitors"),
    m.text.slice(0, 400));

  // ---- Anonymous on A ----
  const anonCtx = await browser.createBrowserContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  home = await homeState(anonPage);
  check("anon A: only OR board, only OR open, Administrative data absent",
    JSON.stringify(home.bbOrder) === JSON.stringify(["clone:ortree"])
      && home.open.ortree === true && home.open.bookmarks === false
      && !home.panelText.includes("Admin Link"),
    JSON.stringify({ bb: home.bbOrder, open: home.open }));

  // ---- Sync proof: A<->B, defaults stay per-copy ----
  for (const [page, node] of [[pageA, nodes.A], [pageB, nodes.B]]) {
    await page.goto(`${node.base}/sync`, { waitUntil: "domcontentloaded" });
    await sleep(400);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
      page.evaluate(() => document.querySelector("input[data-sync-toggle]").click()),
    ]);
    await sleep(500);
  }
  for (const [page, node] of [[pageA, nodes.A], [pageB, nodes.B], [pageA, nodes.A], [pageB, nodes.B]]) {
    await page.goto(`${node.base}/sync`, { waitUntil: "domcontentloaded" });
    await sleep(300);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null),
      page.evaluate(() => document.querySelector("button[data-sync-force]").click()),
    ]);
    await sleep(400);
  }
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const editStatus = await pageA.evaluate(async () => {
    const res = await fetch("/admin/nodes", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" },
      body: new URLSearchParams({ title: "Synced From A", url: "https://example.invalid/synced-from-a", kind: "link", in_navbar: "1", in_cards: "1" }),
    });
    return res.status;
  });
  check("edit on A saved", editStatus < 400, String(editStatus));
  await pageB.goto(`${nodes.B.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  await Promise.all([
    pageB.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null),
    pageB.evaluate(() => document.querySelector("button[data-sync-force]").click()),
  ]);
  await sleep(600);
  const bData = JSON.stringify(dataJson(nodes.B));
  check("sync: A's edit arrived on B", bData.includes("Synced From A"));
  check("sync: DEFAULT_SITE_BOARD never entered either dataset",
    !bData.includes("DEFAULT_SITE_BOARD")
      && !JSON.stringify(dataJson(nodes.A)).includes("DEFAULT_SITE_BOARD"));
  let historyHasEnv = false;
  const histDir = join(nodes.B.data, "history");
  if (existsSync(histDir)) {
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
    for (const f of walk(histDir)) {
      try { if (readFileSync(f, "utf8").includes("DEFAULT_SITE_BOARD")) historyHasEnv = true; } catch {}
    }
  }
  check("sync: DEFAULT_SITE_BOARD absent from B's history snapshots", !historyHasEnv);
  await pageB.goto(`${nodes.B.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  home = await homeState(pageB);
  check("after sync B still exclusive SW (only board + marked)",
    home.marked === "swtree"
      && JSON.stringify(home.bbOrder) === JSON.stringify(["clone:swtree"]),
    JSON.stringify(home.bbOrder));
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  home = await homeState(pageA);
  check("after sync A still exclusive OR (only board + marked)",
    home.marked === "ortree"
      && JSON.stringify(home.bbOrder) === JSON.stringify(["clone:ortree"]),
    JSON.stringify(home.bbOrder));
} catch (e) {
  failed++;
  console.log(`FAIL harness threw — ${e?.stack ?? e}`);
} finally {
  try { await browser?.close(); } catch {}
  for (const n of Object.values(nodes)) { try { n.proc?.kill(); } catch {} }
}
console.log(`\nv070-items: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
