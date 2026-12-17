// v0.0.69 items harness — Sync floating subnav + the
// DEFAULT_SITE_BOARD environment override (expectations
// updated in v0.0.70 for the EXCLUSIVE model: only the
// named tree starts open, only its board on the home
// panel; unset = only Bookmarks on the home panel).
// Real Chromium +
// three real server processes: A runs with
// DEFAULT_SITE_BOARD=" or " (padded, lower-case — must still
// match the OR tree), B with "SW", C with the variable unset
// (later restarted with an unmatched name, then with a hidden
// tree). A and B sync with each other (300s poll, so anything
// arriving quickly came from the force-sync click) to prove
// the data syncs while each copy keeps its own default board
// and the variable never enters the dataset.
// Run: node tests/v069-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const BASE_PORT = 17000 + Math.floor(Math.random() * 800);
const TOKEN = "v069-harness-token-0123456789abcdef";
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
  seed.tree = {
    nodes: [node("u-bm-1", "Bookmarks Link")],
    trees: [
      { id: "bookmarks", name: "Bookmarks", builtin: true, nodes_key: "tree", nodes: [], icon: "bookmark", expand_by_default: true, show_in_navbar: true, show_in_buttonboard: true, autosort: true },
      { id: "admin", name: "Administrative", builtin: true, nodes_key: "admin_tree", nodes: [], icon: "shield", expand_by_default: false, show_in_navbar: false, show_in_buttonboard: false, autosort: true },
      { id: "ortree", name: "OR", builtin: false, nodes_key: "", nodes: [node("u-or-1", "OR Link")], icon: "star", expand_by_default: false, show_in_navbar: true, show_in_buttonboard: true, autosort: true },
      { id: "swtree", name: "SW", builtin: false, nodes_key: "", nodes: [node("u-sw-1", "SW Link")], icon: "star", expand_by_default: false, show_in_navbar: true, show_in_buttonboard: true, autosort: true },
      { id: "hidtree", name: "HiddenTree", builtin: false, nodes_key: "", nodes: [node("u-hid-1", "Hidden Link")], icon: "star", expand_by_default: false, show_in_navbar: false, show_in_buttonboard: false, autosort: true },
    ],
  };
  seed.admin_tree = { nodes: [node("u-adm-1", "Admin Link")] };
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
  const data = mkdtempSync(join(tmpdir(), `ad4-v069-${name}-`));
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
  node_id: `v069node${name.toLowerCase()}0000000000000000000000`,
  node_name: `node-${name.toLowerCase()}`,
  token: TOKEN,
  peers: [{ name: `node-${other.toLowerCase()}`, url: `http://127.0.0.1:${BASE_PORT + (other === "B" ? 1 : 0)}` }],
  poll_secs: 300,
  reload_secs: 30,
});
makeNode("A", 0, cfg("A", "B"), " or ");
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
  // Home state: sidebar tree open states + home ButtonBoard order.
  const homeState = (page) => page.evaluate(() => ({
    open: Object.fromEntries([...document.querySelectorAll(".sidebar details[data-tree-id]")].map((d) => [d.dataset.treeId, d.open])),
    marked: document.querySelector('details[data-default-site-board="1"]')?.dataset.treeId ?? null,
    bbOrder: [...document.querySelectorAll(".bb-section")].map((s) => s.dataset.bbSection),
    bbHeadings: [...document.querySelectorAll(".bb-section h2")].map((h) => h.textContent.trim()),
  }));

  // ---- item 2: A defaults to OR, B to SW, C to Manage ----
  const pageA = await loginPage(nodes.A);
  let home = await homeState(pageA);
  check("A (DEFAULT_SITE_BOARD=' or '): OR marked + expanded in left nav",
    home.marked === "ortree" && home.open.ortree === true, JSON.stringify(home));
  check("A: SW and Bookmarks start closed (exclusive, v0.0.70)",
    home.open.swtree === false && home.open.bookmarks === false, JSON.stringify(home.open));
  check("A: home ButtonBoard shows ONLY the OR board",
    JSON.stringify(home.bbOrder) === JSON.stringify(["clone:ortree"]), JSON.stringify(home.bbOrder));

  const pageB = await loginPage(nodes.B);
  home = await homeState(pageB);
  check("B (DEFAULT_SITE_BOARD=SW): SW marked + expanded, OR collapsed",
    home.marked === "swtree" && home.open.swtree === true && home.open.ortree === false, JSON.stringify(home));
  check("B: home ButtonBoard shows ONLY the SW board, Bookmarks closed",
    JSON.stringify(home.bbOrder) === JSON.stringify(["clone:swtree"]) && home.open.bookmarks === false,
    JSON.stringify(home));

  const pageC = await loginPage(nodes.C);
  home = await homeState(pageC);
  check("C (unset): nothing marked, Manage expand only (Bookmarks)",
    home.marked === null && home.open.bookmarks === true && home.open.ortree === false && home.open.swtree === false,
    JSON.stringify(home));
  check("C (unset): home ButtonBoard shows ONLY Bookmarks (v0.0.70)",
    JSON.stringify(home.bbOrder) === JSON.stringify(["bookmarks"]), JSON.stringify(home.bbOrder));

  // The /buttonboard PAGE order is unchanged on A (home only).
  await pageA.goto(`${nodes.A.base}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  const bbPageOrder = await pageA.evaluate(() =>
    [...document.querySelectorAll(".bb-section")].map((s) => s.dataset.bbSection));
  check("A: /buttonboard page still shows every board (Bookmarks first)",
    JSON.stringify(bbPageOrder) === JSON.stringify(["bookmarks", "clone:ortree", "clone:swtree"]),
    JSON.stringify(bbPageOrder));
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);

  // Collapsing OR on A sticks across reload (seen-marker: the
  // override opens it once, then the user's choice governs).
  await pageA.evaluate(() => {
    document.querySelector('details[data-tree-id="ortree"] summary').click();
  });
  await sleep(300);
  await pageA.reload({ waitUntil: "domcontentloaded" });
  await sleep(400);
  home = await homeState(pageA);
  check("A: user collapsing OR sticks across reload", home.open.ortree === false, JSON.stringify(home.open));

  // ---- item 1: the floating subnav on /sync ----
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const sub = await pageA.evaluate(() => {
    const bar = document.querySelector(".sync-subnav");
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; };
    return {
      position: getComputedStyle(bar).position,
      top: getComputedStyle(bar).top,
      bar: r(".sync-subnav"), badge: r("[data-sync-status]"), msg: r(".sync-badge-msg"),
      toggle: r(".sync-toggle"), force: r("button[data-sync-force]"),
      controlsInBar: ["input[data-sync-toggle]", "button[data-sync-force]"].every((s) => bar.contains(document.querySelector(s)))
        && [...bar.querySelectorAll("button, a.btn")].some((e) => e.textContent.includes("Check peers now"))
        && [...bar.querySelectorAll("a.btn")].some((e) => e.textContent.trim() === "Manage"),
      badgeInBar: bar.contains(document.querySelector("[data-sync-status]")),
      step1Top: document.querySelector(".sync-step")?.getBoundingClientRect().top ?? 0,
      bg: getComputedStyle(bar).backgroundColor,
    };
  });
  check("subnav: sticky (floating), top pinned in left-nav mode",
    sub.position === "sticky" && sub.top === "8px", JSON.stringify(sub));
  check("subnav: badge + toggle + force + Check peers now + Manage all inside",
    sub.badgeInBar && sub.controlsInBar);
  check("subnav: toggle no longer tight against the badge (gap > 40px at 1440)",
    sub.toggle.x - sub.badge.right > 40, `gap=${Math.round(sub.toggle.x - sub.badge.right)}`);
  check("subnav: badge message on its own row below the controls",
    sub.msg.y >= sub.force.bottom - 2, JSON.stringify({ msg: sub.msg, force: sub.force }));
  check("subnav: does not cover the guided steps at load",
    sub.bar.bottom <= sub.step1Top + 1, JSON.stringify({ bar: sub.bar, step1Top: sub.step1Top }));

  // Sticky while scrolling: bar stays pinned, steps scroll under.
  await pageA.evaluate(() => window.scrollTo(0, 900));
  await sleep(300);
  const scrolled = await pageA.evaluate(() => {
    const b = document.querySelector(".sync-subnav").getBoundingClientRect();
    return { y: b.y, h: b.height };
  });
  check("subnav: stays pinned at top while scrolling", Math.abs(scrolled.y - 8) <= 2, JSON.stringify(scrolled));
  await pageA.evaluate(() => window.scrollTo(0, 0));
  await sleep(200);

  // Widths + themes: no horizontal overflow, controls reachable.
  for (const width of [800, 390]) {
    await pageA.setViewport({ width, height: 900 });
    await sleep(300);
    const m = await pageA.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      toggleVisible: !!document.querySelector("input[data-sync-toggle]")?.offsetParent,
      forceVisible: !!document.querySelector("button[data-sync-force]")?.offsetParent,
    }));
    check(`subnav at ${width}px: no horizontal overflow, controls visible`,
      m.overflow <= 1 && m.toggleVisible && m.forceVisible, JSON.stringify(m));
  }
  await pageA.setViewport({ width: 1440, height: 1000 });
  const themeBgs = {};
  for (const theme of ["light", "dark"]) {
    await pageA.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    await sleep(200);
    themeBgs[theme] = await pageA.evaluate(() =>
      getComputedStyle(document.querySelector(".sync-subnav")).backgroundColor);
  }
  check("subnav: surface follows theme (light != dark background)",
    themeBgs.light !== themeBgs.dark, JSON.stringify(themeBgs));
  await pageA.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));

  // Top-nav mode: subnav pins below the top bar, OR tree present.
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  await pageA.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(500);
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  // Scroll so the sticky bar reaches its pin point, then
  // measure: at load it sits in flow below the top bar, which
  // is lower than the pin offset — that is sticky working,
  // not a gap.
  await pageA.evaluate(() => window.scrollTo(0, 900));
  await sleep(300);
  const topMode = await pageA.evaluate(() => {
    const bar = document.querySelector(".sync-subnav");
    const topbar = document.querySelector(".topbar");
    return {
      bodyClass: document.body.className,
      position: getComputedStyle(bar).position,
      barTop: bar.getBoundingClientRect().top,
      topbarBottom: topbar ? topbar.getBoundingClientRect().bottom : null,
      topStyle: bar.style.top,
    };
  });
  await pageA.evaluate(() => window.scrollTo(0, 0));
  await sleep(200);
  check("subnav top-nav mode: sticky below the top bar (placeSubnav measured it)",
    topMode.position === "sticky" && topMode.topbarBottom !== null
      && Math.abs(topMode.barTop - (topMode.topbarBottom + 8)) <= 3,
    JSON.stringify(topMode));
  // Back to left mode for the rest.
  await pageA.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(500);

  // ---- Manage banner: A matched, C unset ----
  await pageA.goto(`${nodes.A.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  let banner = await pageA.evaluate(() => {
    const b = document.querySelector("[data-default-site-board-state]");
    return b ? { state: b.dataset.defaultSiteBoardState, text: b.textContent } : null;
  });
  check("Manage A: section matched, names OR + environment + exclusive state",
    banner?.state === "matched" && banner.text.includes("DEFAULT_SITE_BOARD=or")
      && banner.text.includes("“OR”") && banner.text.includes("not synced")
      && banner.text.includes("Left navbar starts with only “OR” open")
      && banner.text.includes("Home-page ButtonBoard shows only: OR"),
    JSON.stringify(banner));
  await pageC.goto(`${nodes.C.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  banner = await pageC.evaluate(() => {
    const b = document.querySelector("[data-default-site-board-state]");
    return b ? { state: b.dataset.defaultSiteBoardState, text: b.textContent } : null;
  });
  check("Manage C: section unset, Manage settings + only-Bookmarks named",
    banner?.state === "unset" && banner.text.includes("not set")
      && banner.text.includes("Left navbar starts expanded: Bookmarks")
      && banner.text.includes("Home-page ButtonBoard shows only: Bookmarks"),
    JSON.stringify(banner));

  // ---- C restarted: unmatched name, then hidden tree ----
  check("C restarts with unmatched DEFAULT_SITE_BOARD=NOPE", await restart(nodes.C, "NOPE"));
  const pageC2 = await loginPage(nodes.C);
  home = await homeState(pageC2);
  check("C unmatched: falls back (Bookmarks expanded, only Bookmarks board)",
    home.marked === null && home.open.bookmarks === true
      && JSON.stringify(home.bbOrder) === JSON.stringify(["bookmarks"]),
    JSON.stringify(home));
  await pageC2.goto(`${nodes.C.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  banner = await pageC2.evaluate(() => {
    const b = document.querySelector("[data-default-site-board-state]");
    return b ? { state: b.dataset.defaultSiteBoardState, text: b.textContent } : null;
  });
  check("Manage C unmatched: warning state naming NOPE",
    banner?.state === "unmatched" && banner.text.includes("Warning")
      && banner.text.includes("NOPE") && banner.text.includes("names no existing tree"),
    JSON.stringify(banner));

  check("C restarts with DEFAULT_SITE_BOARD=HiddenTree", await restart(nodes.C, "HiddenTree"));
  const pageC3 = await loginPage(nodes.C);
  home = await homeState(pageC3);
  check("C hidden tree: visibility wins (not in nav, home panel shows no board, navbar falls back)",
    home.marked === null && !("hidtree" in home.open)
      && home.bbOrder.length === 0 && home.open.bookmarks === true,
    JSON.stringify(home));
  await pageC3.goto(`${nodes.C.base}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  banner = await pageC3.evaluate(() => {
    const b = document.querySelector("[data-default-site-board-state]");
    return b ? { state: b.dataset.defaultSiteBoardState, text: b.textContent } : null;
  });
  check("Manage C hidden tree: matched + hidden-from-navbar/ButtonBoard notes",
    banner?.state === "matched" && banner.text.includes("hidden from the navbar")
      && banner.text.includes("hidden from the ButtonBoard"),
    JSON.stringify(banner));

  // ---- Sync proof: A<->B converge, edit syncs, defaults stay ----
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
  // Edit on A (new bookmark), force-sync on B: it must arrive.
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
  check("sync: A's edit arrived on B via force-sync icon", bData.includes("Synced From A"));
  check("sync: DEFAULT_SITE_BOARD never entered B's dataset", !bData.includes("DEFAULT_SITE_BOARD"));
  const aData = JSON.stringify(dataJson(nodes.A));
  check("sync: DEFAULT_SITE_BOARD never entered A's dataset", !aData.includes("DEFAULT_SITE_BOARD"));
  // History snapshots on B must not carry it either.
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

  // Defaults stayed per-copy after the sync.
  await pageB.goto(`${nodes.B.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  home = await homeState(pageB);
  check("after sync B still defaults to SW (only board + marked)",
    home.marked === "swtree"
      && JSON.stringify(home.bbOrder) === JSON.stringify(["clone:swtree"]), JSON.stringify(home));
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  home = await homeState(pageA);
  check("after sync A still defaults to OR (only board + marked)",
    home.marked === "ortree"
      && JSON.stringify(home.bbOrder) === JSON.stringify(["clone:ortree"]), JSON.stringify(home));

  // Anonymous on A: OR is public so it is the only board
  // and the only open tree; the Administrative tree still
  // never reaches an anon page.
  const anonCtx = await browser.createBrowserContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const anon = await anonPage.evaluate(() => ({
    bbOrder: [...document.querySelectorAll(".bb-section")].map((s) => s.dataset.bbSection),
    hasAdminLink: document.body.textContent.includes("Admin Link"),
    orOpen: document.querySelector('details[data-tree-id="ortree"]')?.open ?? null,
  }));
  check("anon A: OR only board + expanded, Administrative data absent",
    JSON.stringify(anon.bbOrder) === JSON.stringify(["clone:ortree"])
      && anon.orOpen === true && !anon.hasAdminLink,
    JSON.stringify(anon));
} catch (e) {
  failed++;
  console.log(`FAIL harness threw — ${e?.stack ?? e}`);
} finally {
  try { await browser?.close(); } catch {}
  for (const n of Object.values(nodes)) { try { n.proc?.kill(); } catch {} }
}
console.log(`\nv069-items: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
