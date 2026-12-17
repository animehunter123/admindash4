// v0.0.68 items harness — Sync page toggle + force-sync icon,
// hidden login hints, Sync navbar entry follows the Cleaner
// model, webapp order (Cleaner before Sync), search-result
// icons at the end of the line. Real Chromium + two real
// server processes (A, B) for the force-sync check.
// A starts from a schema-v34 file so the v34->v35 migration
// is exercised; both copies poll every 300s, so a change
// arriving quickly can only be the force-sync click.
// Run: node tests/v068-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const BASE_PORT = 16000 + Math.floor(Math.random() * 800);
const TOKEN = "v068-harness-token-0123456789abcdef";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

function seedData() {
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  seed.schema_version = 34;
  const node = (id, title, extra = {}) => ({
    id, kind: "link", title, url: `https://example.invalid/${id}`,
    children: [], in_navbar: true, in_cards: true, ...extra,
  });
  seed.tree = {
    nodes: [
      node("u-alpha-icon", "Alpha Icon", { icon: "server", tags: ["alpha"] }),
      node("u-alpha-plain", "Alpha Plain", { tags: ["alpha"] }),
      node("u-alpha-custom", "Alpha Custom", { custom_icon: "/uploads/icons/alpha.png", tags: ["alpha"] }),
      node("u-alpha-long", "Alpha Long Title That Keeps Going And Going", { icon: "globe", comments: "alpha comment line" }),
    ],
    trees: [
      { id: "bookmarks", name: "Bookmarks", builtin: true, nodes_key: "tree", nodes: [], icon: "bookmark", show_in_navbar: true, show_in_buttonboard: true, autosort: true },
      { id: "admin", name: "Administrative", builtin: true, nodes_key: "admin_tree", nodes: [], icon: "shield", show_in_navbar: false, show_in_buttonboard: false, autosort: true },
    ],
  };
  // v0.0.67 order: Sync (8) before Cleaner (9), both all-off.
  seed.apps = [
    ["buttonboard", "Button Board", "/buttonboard", 1, false, true],
    ["copypasta", "CopyPasta", "/copypasta", 2, true, true],
    ["board", "Message Board", "/board", 3, true, true],
    ["widgets", "Widgets", "/widgets", 4, false, true],
    ["kanban", "Kanban", "/kanban", 5, true, true],
    ["remoteshell", "RemoteShell", "/remoteshell", 6, false, true],
    ["links", "Links", "/links", 7, false, true],
    ["sync", "Sync", "/sync", 8, false, false],
    ["dns-dhcp-cleaner", "DNS/DHCP Cleaner", "/dns-dhcp-cleaner", 9, false, false],
  ].map(([id, name, route, order, anon, user]) => ({
    id, name, route, order,
    visibility: { homepage_anon: id === "board" || id === "widgets", homepage_user: id === "board" || id === "widgets", navbar_anon: anon, navbar_logged_in: user },
  }));
  return seed;
}

const nodes = {};
function makeNode(name, idx, config) {
  const data = mkdtempSync(join(tmpdir(), `ad4-v068-${name}-`));
  writeFileSync(join(data, "admindash4.json"), JSON.stringify(seedData(), null, 2));
  if (config) {
    mkdirSync(join(data, "sync"), { recursive: true });
    writeFileSync(join(data, "sync", "config.json"), JSON.stringify(config, null, 2));
  }
  const port = BASE_PORT + idx;
  nodes[name] = { name, data, port, base: `http://127.0.0.1:${port}`, proc: null };
  return nodes[name];
}
const cfg = (name, other) => ({
  enabled: false,
  node_id: `v068node${name.toLowerCase()}0000000000000000000000`,
  node_name: `node-${name.toLowerCase()}`,
  token: TOKEN,
  peers: [{ name: `node-${other.toLowerCase()}`, url: `http://127.0.0.1:${BASE_PORT + (other === "B" ? 1 : 0)}` }],
  poll_secs: 300,
  reload_secs: 30,
});
makeNode("A", 0, cfg("A", "B"));
makeNode("B", 1, cfg("B", "A"));

function start(node) {
  node.proc = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(node.port), DATA_DIR: node.data, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
async function waitUp(node) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`${node.base}/healthz`); if (r.ok) return true; } catch {}
    await sleep(200);
  }
  return false;
}
const dataJson = (node) => JSON.parse(readFileSync(join(node.data, "admindash4.json"), "utf8"));
const syncCfg = (node) => JSON.parse(readFileSync(join(node.data, "sync", "config.json"), "utf8"));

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

  async function loginPage(node, username = "admin", password = "admin") {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1440, height: 1000 });
    page.on("dialog", (d) => void d.accept());
    await page.goto(`${node.base}/login`, { waitUntil: "domcontentloaded" });
    await page.evaluate(async ([u, p]) => {
      await fetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ username: u, password: p }),
      });
    }, [username, password]);
    await page.goto(`${node.base}/`, { waitUntil: "domcontentloaded" });
    await sleep(400);
    return page;
  }
  const navLinks = (page) => page.evaluate(() => ({
    sync: document.querySelectorAll('a[href="/sync"]').length,
    cleaner: document.querySelectorAll('a[href="/dns-dhcp-cleaner"]').length,
    side: [...document.querySelectorAll(".sidebar .side-link")].map((a) => a.textContent.trim()).filter(Boolean),
  }));

  // ---- item 2: login hints hidden everywhere ----
  const loginHtml = await (await fetch(`${nodes.A.base}/login?next=/sync`)).text();
  check("login page: no default-accounts hint", !loginHtml.includes("Default accounts live in"));
  check("login page: no Windows auto-login hint", !loginHtml.includes("Windows auto-login is not configured"));
  check("login page: form still there", loginHtml.includes('name="password"'));
  const frag = await (await fetch(`${nodes.A.base}/login/fragment`)).text().catch(() => "");
  const fragAlt = frag || await (await fetch(`${nodes.A.base}/api/login-fragment`)).text().catch(() => "");
  check("login modal fragment: no domain_users hint", !fragAlt.includes("domain_users"), fragAlt.slice(0, 80));

  // Converge A+B first (identical seeds): enable both via the
  // sync-page toggle and force-sync, so later A edits are
  // descendants of the shared version and B can fast-forward.
  // Then turn A back OFF for the navbar matrix below. (If A
  // edited while sync had never run, its first version and
  // B's first version would be divergent roots = a conflict,
  // which is correct sync behaviour but not this test.)
  const pageA = await loginPage(nodes.A);
  const pageB0 = await loginPage(nodes.B);
  for (const [page, node] of [[pageA, nodes.A], [pageB0, nodes.B]]) {
    await page.goto(`${node.base}/sync`, { waitUntil: "domcontentloaded" });
    await sleep(400);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
      page.evaluate(() => document.querySelector("input[data-sync-toggle]").click()),
    ]);
    await sleep(500);
  }
  for (const [page, node] of [[pageA, nodes.A], [pageB0, nodes.B], [pageA, nodes.A], [pageB0, nodes.B]]) {
    await page.goto(`${node.base}/sync`, { waitUntil: "domcontentloaded" });
    await sleep(300);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null),
      page.evaluate(() => document.querySelector("button[data-sync-force]").click()),
    ]);
    await sleep(400);
  }
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector("input[data-sync-toggle]").click()),
  ]);
  await sleep(500);
  check("setup: A+B converged, A back OFF for matrix", syncCfg(nodes.A).enabled === false && syncCfg(nodes.B).enabled === true);

  // ---- items 3+4: sync off + all boxes off = no entry; order ----
  let nav = await navLinks(pageA);
  check("admin, sync OFF, all boxes off: NO Sync nav entry", nav.sync === 0, JSON.stringify(nav));
  check("admin, cleaner master OFF, all boxes off: NO Cleaner entry (same)", nav.cleaner === 0);
  const anonCtx = await browser.createBrowserContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  nav = await navLinks(anonPage);
  check("anon: no Sync / Cleaner entries", nav.sync === 0 && nav.cleaner === 0, JSON.stringify(nav));
  const editorPage = await loginPage(nodes.A, "editor", "editor");
  nav = await navLinks(editorPage);
  check("editor (non-admin), sync OFF: no Sync entry", nav.sync === 0, JSON.stringify(nav));

  // ---- item 1: toggle on the Sync page ----
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  let top = await pageA.evaluate(() => ({
    badge: document.querySelector("[data-sync-status]")?.dataset.syncStatus,
    toggle: document.querySelector("input[data-sync-toggle]")?.checked,
    forceDisabled: document.querySelector("button[data-sync-force]")?.disabled,
    forceIcon: !!document.querySelector("button[data-sync-force] svg"),
  }));
  check("sync page: badge off, toggle unchecked, force icon disabled+present",
    top.badge === "off" && top.toggle === false && top.forceDisabled === true && top.forceIcon, JSON.stringify(top));
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector("input[data-sync-toggle]").click()),
  ]);
  await sleep(600);
  top = await pageA.evaluate(() => ({
    badge: document.querySelector("[data-sync-status]")?.dataset.syncStatus,
    toggle: document.querySelector("input[data-sync-toggle]")?.checked,
    forceDisabled: document.querySelector("button[data-sync-force]")?.disabled,
  }));
  check("toggle ON via sync page: badge leaves off, force enabled (token+peer set)",
    top.toggle === true && top.badge !== "off" && top.forceDisabled === false, JSON.stringify(top));
  check("config.json enabled=true (one flag)", syncCfg(nodes.A).enabled === true);
  // Manage reflects the same flag.
  await pageA.goto(`${nodes.A.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  check("Manage Enable Sync checkbox reflects sync-page toggle",
    await pageA.evaluate(() => document.querySelector('input[name="sync_enabled"]')?.checked) === true);
  // Sync ON + all boxes off: admin greyed row appears (Cleaner
  // with master on behaves the same); anon/editor still none.
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  nav = await navLinks(pageA);
  check("admin, sync ON, all boxes off: Sync entry present (greyed model)", nav.sync > 0, JSON.stringify(nav.side));
  const orderSide = nav.side.filter((t) => ["Button Board", "CopyPasta", "Message Board", "Widgets", "Kanban", "RemoteShell", "Links", "DNS/DHCP Cleaner", "Sync", "Manage"].includes(t));
  check("sidebar order: Cleaner slot before Sync (Cleaner hidden, Sync last before Manage)",
    orderSide[orderSide.length - 2] === "Sync" && orderSide[orderSide.length - 1] === "Manage", JSON.stringify(orderSide));
  await anonPage.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(300);
  nav = await navLinks(anonPage);
  check("anon, sync ON, boxes off: still no Sync entry", nav.sync === 0);
  await editorPage.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(300);
  nav = await navLinks(editorPage);
  check("editor, sync ON, boxes off: still no Sync entry", nav.sync === 0);

  // Tick navbar_logged_in for Sync AND Cleaner + cleaner master
  // on, then both show to logged-in, neither to anon, in order.
  await pageA.goto(`${nodes.A.base}/admin/tree#manage-pages`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await pageA.evaluate(() => {
    for (const name of ["vis_sync_navbar_user", "vis_dns-dhcp-cleaner_navbar_user"]) {
      const box = document.querySelector(`input[name="${name}"]`);
      if (box && !box.disabled) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
    }
  });
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#manage-apps-form button[type="submit"]').click()),
  ]);
  await sleep(600);
  await pageA.goto(`${nodes.A.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await pageA.evaluate(() => {
    const box = document.querySelector('input[name="ad_tools_enabled"]');
    if (box) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#manage-site-form button[type="submit"]').click()),
  ]);
  await sleep(600);
  // Cleaner boxes were disabled while master off, so tick now.
  await pageA.goto(`${nodes.A.base}/admin/tree#manage-pages`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await pageA.evaluate(() => {
    const box = document.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]');
    if (box) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#manage-apps-form button[type="submit"]').click()),
  ]);
  await sleep(600);
  const after = dataJson(nodes.A);
  check("file migrated to schema 38", after.schema_version === 38, String(after.schema_version));
  check("stored order: Cleaner before Sync",
    JSON.stringify(after.apps.map((a) => a.id)) ===
      JSON.stringify(["buttonboard", "copypasta", "board", "widgets", "kanban", "remoteshell", "links", "dns-dhcp-cleaner", "sync"]),
    JSON.stringify(after.apps.map((a) => a.id)));
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  nav = await navLinks(pageA);
  const seq = nav.side.filter((t) => ["Button Board", "CopyPasta", "Message Board", "Widgets", "Kanban", "RemoteShell", "Links", "DNS/DHCP Cleaner", "Sync", "Manage"].includes(t));
  check("admin sidebar order exactly Lock's sequence",
    JSON.stringify(seq) === JSON.stringify(["Button Board", "CopyPasta", "Message Board", "Widgets", "Kanban", "RemoteShell", "Links", "DNS/DHCP Cleaner", "Sync", "Manage"]),
    JSON.stringify(seq));
  await editorPage.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(300);
  nav = await navLinks(editorPage);
  check("editor, navbar_logged_in ticked: Sync + Cleaner shown", nav.sync > 0 && nav.cleaner > 0, JSON.stringify(nav));
  await anonPage.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(300);
  nav = await navLinks(anonPage);
  check("anon, only logged-in box ticked: neither shown", nav.sync === 0 && nav.cleaner === 0);

  // Toggle OFF again from the sync page: entry disappears even
  // though navbar_logged_in stays ticked (Cleaner master-off).
  await pageA.goto(`${nodes.A.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector("input[data-sync-toggle]").click()),
  ]);
  await sleep(600);
  check("toggle OFF via sync page: config enabled=false", syncCfg(nodes.A).enabled === false);
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  nav = await navLinks(pageA);
  check("admin, sync OFF but box ticked: NO Sync entry (Cleaner model)", nav.sync === 0, JSON.stringify(nav.side));
  check("Cleaner still shown (its master is on)", nav.cleaner > 0);

  // ---- item 5: search icons at end of line ----
  for (const [label, page, width] of [["admin 1440", pageA, 1440], ["anon 1440", anonPage, 1440], ["admin 800", pageA, 800]]) {
    await page.setViewport({ width, height: 1000 });
    await page.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
    await sleep(500);
    await page.evaluate(() => {
      const q = document.getElementById("q");
      q.focus();
      q.value = "alpha";
      q.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await sleep(600);
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll("#results li .res")].map((a) => {
        const slot = a.querySelector(".res-icon");
        const main = a.querySelector(".res-main");
        const r = a.getBoundingClientRect();
        const s = slot?.getBoundingClientRect();
        return {
          text: a.textContent.trim().slice(0, 30),
          hasSlot: !!slot,
          hasIcon: !!slot?.querySelector("svg,img"),
          slotRight: s ? Math.round(r.right - s.right) : null,
          slotW: s ? Math.round(s.width) : null,
          mainRight: main ? Math.round(main.getBoundingClientRect().right) : null,
          rowH: Math.round(r.height),
        };
      }));
    check(`search (${label}): rows found with icon slots`, rows.length >= 4 && rows.every((r) => r.hasSlot), JSON.stringify(rows));
    check(`search (${label}): icon rows have glyph, plain row empty slot`,
      rows.some((r) => r.hasIcon) && rows.some((r) => !r.hasIcon), JSON.stringify(rows));
    check(`search (${label}): every slot same width + same right offset (aligned)`,
      new Set(rows.map((r) => r.slotW)).size === 1 && new Set(rows.map((r) => r.slotRight)).size === 1,
      JSON.stringify(rows));
    // Keyboard: ArrowDown moves selection.
    await page.keyboard.press("ArrowDown");
    await sleep(200);
    const sel = await page.evaluate(() => document.querySelectorAll("#results .res.sel").length);
    check(`search (${label}): ArrowDown keeps one selected row`, sel === 1, String(sel));
    await page.keyboard.press("Escape");
  }
  // Top-nav mode: flip the navbar position in Manage, then
  // the same search checks in the top bar (the one
  // #search-wrap component moves there).
  await pageA.setViewport({ width: 1440, height: 1000 });
  await pageA.goto(`${nodes.A.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await pageA.evaluate(() => {
    const radio = document.querySelector('input[name="navbar_position_user"][value="top"]')
      || document.querySelector('input[name="navbar_position"][value="top"]');
    if (radio) { radio.checked = true; radio.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#manage-site-form button[type="submit"]').click()),
  ]);
  await sleep(600);
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const topRows = await pageA.evaluate(async () => {
    const q = document.getElementById("q");
    q.focus();
    q.value = "alpha";
    q.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 600));
    return {
      inTopbar: !!document.querySelector("#search-wrap.in-topbar"),
      rows: [...document.querySelectorAll("#results li .res")].map((a) => {
        const slot = a.querySelector(".res-icon");
        const r = a.getBoundingClientRect();
        const sl = slot?.getBoundingClientRect();
        return { hasIcon: !!slot?.querySelector("svg,img"), slotRight: sl ? Math.round(r.right - sl.right) : null, slotW: sl ? Math.round(sl.width) : null };
      }),
    };
  });
  check("search (top-nav): wrap in topbar, rows aligned with icon slots",
    topRows.inTopbar && topRows.rows.length >= 4
      && new Set(topRows.rows.map((r) => r.slotW)).size === 1
      && new Set(topRows.rows.map((r) => r.slotRight)).size === 1
      && topRows.rows.some((r) => r.hasIcon) && topRows.rows.some((r) => !r.hasIcon),
    JSON.stringify(topRows));
  // Flip back to left for the force-sync section.
  await pageA.goto(`${nodes.A.base}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await pageA.evaluate(() => {
    const radio = document.querySelector('input[name="navbar_position_user"][value="left"]')
      || document.querySelector('input[name="navbar_position"][value="left"]');
    if (radio) { radio.checked = true; radio.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    pageA.evaluate(() => document.querySelector('#manage-site-form button[type="submit"]').click()),
  ]);
  await sleep(600);

  // ---- item 1 force-sync: A on, B on, edit A, force on B ----
  const pageB = pageB0;
  for (const page of [pageA, pageB]) {
    await page.goto(`${page === pageA ? nodes.A.base : nodes.B.base}/sync`, { waitUntil: "domcontentloaded" });
    await sleep(500);
    const on = await page.evaluate(() => document.querySelector("input[data-sync-toggle]")?.checked);
    if (!on) {
      await Promise.all([
        page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
        page.evaluate(() => document.querySelector("input[data-sync-toggle]").click()),
      ]);
      await sleep(600);
    }
  }
  check("both copies sync ON", syncCfg(nodes.A).enabled && syncCfg(nodes.B).enabled);
  // Converge first (force on both; identical seeds merge).
  for (const page of [pageA, pageB, pageA, pageB]) {
    const base = page === pageA ? nodes.A.base : nodes.B.base;
    await page.goto(`${base}/sync`, { waitUntil: "domcontentloaded" });
    await sleep(400);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null),
      page.evaluate(() => document.querySelector("button[data-sync-force]").click()),
    ]);
    await sleep(500);
  }
  // Edit on A (poll is 300s on both, so B cannot get it by waiting).
  const title = `ForceSync ${Date.now()}`;
  const status = await pageA.evaluate(async (t) => {
    const res = await fetch("/admin/nodes", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" },
      body: new URLSearchParams({ title: t, url: "https://example.invalid/force", kind: "link", in_navbar: "1", in_cards: "1" }),
    });
    return res.status;
  }, title);
  check("edit on A saved", status < 400, String(status));
  await sleep(1000);
  check("B does not have it yet (300s poll)", !JSON.stringify(dataJson(nodes.B)).includes(title));
  await pageB.goto(`${nodes.B.base}/sync`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  await Promise.all([
    pageB.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null),
    pageB.evaluate(() => document.querySelector("button[data-sync-force]").click()),
  ]);
  await sleep(800);
  check("force-sync on B pulled A's edit without waiting for poll",
    JSON.stringify(dataJson(nodes.B)).includes(title));
  const badgeB = await pageB.evaluate(() => document.querySelector("[data-sync-status]")?.dataset.syncStatus);
  check("B badge ok after force-sync", badgeB === "ok", badgeB);
} catch (e) {
  failed++;
  console.log(`FAIL harness error — ${e.stack || e}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const n of Object.values(nodes)) if (n.proc) n.proc.kill("SIGKILL");
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
