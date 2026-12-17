// v0.0.71 items harness — search filter row, tree icon
// editor in the rename modal, tree drag reorder with a
// hidden registry tree (Lock's exact clone scenario),
// divider rows (autosort segments + hover pencil), and
// the docker-compose recreate wording. Real Chromium +
// three real server processes: A runs with
// DEFAULT_SITE_BOARD=Tree1, B unset, C is the minimal
// Bookmarks+hidden-Administrative seed for the exact
// clone -> drag reproduction.
// Run: node tests/v071-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const BASE_PORT = 19000 + Math.floor(Math.random() * 800);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

function seedData(full) {
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  const node = (id, title, kind = "link", children = []) => ({
    id, kind, title,
    ...(kind === "link" && !children.length ? { url: `https://example.invalid/${id}` } : {}),
    children, in_navbar: true, in_cards: true,
  });
  const tree = (id, name, extra) => ({
    id, name, builtin: false, nodes_key: "", nodes: [],
    icon: "star", expand_by_default: false,
    show_in_navbar: true, show_in_buttonboard: true,
    autosort: true, admin_only: false, ...extra,
  });
  const docs = node("docs", "Docs", "link", [
    node("z", "zebra"), node("a", "apple"),
    node("d1", "Divider", "divider"),
    node("m", "mango"), node("b", "banana"),
    node("d2", "Servers", "divider"),
    node("d3", "Divider", "divider"),
    node("d4", "Divider", "divider"),
  ]);
  seed.tree = {
    nodes: full
      ? [docs, node("shared-bm", "Shared Link"),
         node("div-top", "Board Section", "divider"),
         node("alpha", "Alpha Link")]
      : [node("bm-1", "Bookmarks Link")],
    trees: [
      tree("bookmarks", "Bookmarks", { builtin: true, nodes_key: "tree", icon: "bookmark", expand_by_default: true }),
      // Administrative hidden from the navbar — the exact
      // condition that made every tree drag fail (item 3).
      tree("admin", "Administrative", { builtin: true, nodes_key: "admin_tree", icon: "shield", show_in_navbar: false, admin_only: true }),
      ...(full ? [
        tree("tree1", "Tree1", { nodes: [node("shared-t1", "Shared Link"), node("t1-only", "Tree1 Only")] }),
        tree("tree2", "Tree2", { nodes: [node("shared-t2", "Shared Link"), node("t2-only", "Tree2 Only")] }),
      ] : []),
    ],
  };
  seed.admin_tree = { nodes: full
    ? [node("shared-adm", "Shared Link"), node("adm-only", "Admin Only Link")]
    : [node("adm-1", "Admin Link")] };
  seed.admin_bookmarks = {
    lists: [{
      id: "default", username: "admin", name: "My Bookmarks",
      nodes: full ? [node("shared-my", "Shared Link")] : [],
      expand_by_default: true, show_in_navbar: true,
      show_in_buttonboard: true, autosort: true,
    }],
  };
  seed.apps = [
    ["buttonboard", "Button Board", "/buttonboard", 1],
    ["board", "Message Board", "/board", 2],
    ["links", "Links", "/links", 3],
  ].map(([id, name, route, order]) => ({
    id, name, route, order,
    visibility: {
      homepage_anon: true, homepage_user: true,
      navbar_anon: true, navbar_logged_in: true,
    },
  }));
  return seed;
}

const nodes = {};
function makeNode(name, idx, envBoard, full) {
  const data = mkdtempSync(join(tmpdir(), `ad4-v071-${name}-`));
  writeFileSync(join(data, "admindash4.json"), JSON.stringify(seedData(full), null, 2));
  const port = BASE_PORT + idx;
  nodes[name] = { name, data, port, base: `http://127.0.0.1:${port}`, proc: null, envBoard };
  return nodes[name];
}
makeNode("A", 0, "Tree1", true);
makeNode("B", 1, null, true);
makeNode("C", 2, null, false);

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
const dataJson = (node) => JSON.parse(readFileSync(join(node.data, "admindash4.json"), "utf8"));

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
try {
  // ---- item 5: wording (static) ----
  const compose = readFileSync(join(ROOT, "docker-compose.yml"), "utf8");
  const syncMd = readFileSync(join(ROOT, "notes/SYNC.md"), "utf8");
  check("wording: compose says recreate (docker compose up -d app), not restart",
    compose.includes("docker compose up -d app")
      && !compose.includes("Restart the app after changing this"));
  check("wording: SYNC.md says recreate, warns plain restart reuses old environment",
    syncMd.includes("docker compose up -d app")
      && syncMd.includes("reuses the old container")
      && !syncMd.includes("and restart\n  the app"));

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
    await sleep(500);
    return page;
  }
  const searchState = (page) => page.evaluate(() => ({
    pills: [...document.querySelectorAll(".res-filter-pill")].map((b) => ({
      key: b.dataset.filter,
      label: b.querySelector(".res-filter-name")?.textContent,
      count: b.querySelector(".res-filter-count")?.textContent,
      on: b.classList.contains("on"),
    })),
    rows: [...document.querySelectorAll("#results .res .res-t")].map((e) => e.textContent),
    rowHeights: [...document.querySelectorAll("#results .res")].map((e) => Math.round(e.getBoundingClientRect().height)),
    filterH: Math.round(document.querySelector(".res-filter")?.getBoundingClientRect().height ?? 0),
    empty: document.querySelector(".res-empty")?.textContent ?? null,
    boxHidden: document.querySelector("#results")?.hidden ?? true,
    sel: [...document.querySelectorAll("#results .res")].findIndex((e) => e.classList.contains("sel")),
  }));
  async function typeSearch(page, q) {
    await page.evaluate(() => { const i = document.querySelector("#q"); i.focus(); i.select(); });
    await page.keyboard.type(q);
    await sleep(400);
  }
  const clickPill = async (page, key) => {
    await page.evaluate((k) => document.querySelector(`.res-filter-pill[data-filter="${k}"]`)?.click(), key);
    await sleep(350);
  };

  // ---- item 1: filter default = DEFAULT_SITE_BOARD tree (A) ----
  const pageA = await loginPage(nodes.A);
  await typeSearch(pageA, "shared");
  let st = await searchState(pageA);
  check("search A: pills ALL + every searchable tree, counts over all matches",
    JSON.stringify(st.pills.map((p) => [p.label, p.count]))
      === JSON.stringify([["ALL", "5"], ["Bookmarks", "1"], ["Administrative", "1"], ["Tree1", "1"], ["Tree2", "1"], ["My Bookmarks", "1"]]),
    JSON.stringify(st.pills));
  check("search A: default pill is Tree1 (DEFAULT_SITE_BOARD), only its row shows",
    st.pills.find((p) => p.on)?.key === "clone:tree1" && st.rows.length === 1,
    JSON.stringify(st));
  check("search A: filter row compact, result row height unchanged shape",
    st.filterH > 0 && st.filterH <= 42 && st.rowHeights.every((h) => h >= 38 && h <= 64),
    JSON.stringify({ filterH: st.filterH, rowHeights: st.rowHeights }));

  await clickPill(pageA, "all");
  st = await searchState(pageA);
  check("search A: ALL shows all 5 Shared rows", st.rows.length === 5, JSON.stringify(st.rows));
  await pageA.keyboard.press("ArrowDown");
  await sleep(200);
  st = await searchState(pageA);
  check("search A: ArrowDown moves selection in filtered list", st.sel === 1, JSON.stringify(st.sel));

  await clickPill(pageA, "clone:tree2");
  st = await searchState(pageA);
  check("search A: Tree2 pill narrows to its row",
    st.pills.find((p) => p.on)?.key === "clone:tree2" && st.rows.length === 1,
    JSON.stringify(st));
  await pageA.reload({ waitUntil: "domcontentloaded" });
  await sleep(600);
  await typeSearch(pageA, "shared");
  st = await searchState(pageA);
  check("search A: pill choice remembered for the tab session",
    st.pills.find((p) => p.on)?.key === "clone:tree2", JSON.stringify(st.pills));

  const pageA2 = await loginPage(nodes.A);
  await typeSearch(pageA2, "shared");
  st = await searchState(pageA2);
  check("search A fresh session: env default Tree1 again (no localStorage fight)",
    st.pills.find((p) => p.on)?.key === "clone:tree1", JSON.stringify(st.pills));

  // Filtered-empty: matches exist, none in the selected tree.
  await typeSearch(pageA2, "Admin Only");
  st = await searchState(pageA2);
  check("search A: no match in Tree1 keeps box open with pills + empty note",
    !st.boxHidden && st.rows.length === 0 && !!st.empty && st.pills.length === 6,
    JSON.stringify(st));
  await clickPill(pageA2, "all");
  st = await searchState(pageA2);
  check("search A: ALL from the empty state reveals the Admin row",
    st.rows.length === 1 && st.rows[0].includes("Admin Only"), JSON.stringify(st.rows));

  // Dividers never enter the index.
  await typeSearch(pageA2, "Servers");
  st = await searchState(pageA2);
  check("search: divider titles are not searchable", st.boxHidden || st.rows.length === 0,
    JSON.stringify(st));

  // ---- item 1: unset env defaults to ALL (B); anon scope (A) ----
  const pageB = await loginPage(nodes.B);
  await typeSearch(pageB, "shared");
  st = await searchState(pageB);
  check("search B (unset): default ALL, all rows",
    st.pills.find((p) => p.on)?.key === "all" && st.rows.length === 5,
    JSON.stringify(st.pills));

  const anonCtx = await browser.createBrowserContext();
  const anonA = await anonCtx.newPage();
  await anonA.setViewport({ width: 1440, height: 1000 });
  await anonA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await typeSearch(anonA, "shared");
  st = await searchState(anonA);
  check("search anon A: only public trees as pills, default Tree1, count 3",
    JSON.stringify(st.pills.map((p) => p.label)) === JSON.stringify(["ALL", "Bookmarks", "Tree1", "Tree2"])
      && st.pills[0].count === "3"
      && st.pills.find((p) => p.on)?.key === "clone:tree1",
    JSON.stringify(st.pills));

  // ---- item 1: top-navbar mode geometry ----
  await pageA2.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await pageA2.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(600);
  const topBefore = await pageA2.evaluate(() =>
    Math.round(document.querySelector(".topbar")?.getBoundingClientRect().height ?? 0));
  await typeSearch(pageA2, "shared");
  const topGeo = await pageA2.evaluate(() => {
    const bar = document.querySelector(".topbar").getBoundingClientRect();
    const res = document.querySelector("#results").getBoundingClientRect();
    const row = document.querySelector(".res-filter")?.getBoundingClientRect();
    return {
      barH: Math.round(bar.height), resTop: Math.round(res.top), barBottom: Math.round(bar.bottom),
      filterH: row ? Math.round(row.height) : 0,
      docScrollW: document.documentElement.scrollWidth, winW: window.innerWidth,
    };
  });
  check("search top mode: bar height unchanged, dropdown hangs below it, no h-scroll",
    topGeo.barH === topBefore && topGeo.resTop >= topGeo.barBottom - 12
      && topGeo.filterH > 0 && topGeo.filterH <= 42
      && topGeo.docScrollW <= topGeo.winW,
    JSON.stringify({ topBefore, ...topGeo }));
  await pageA2.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(500);

  // ---- item 4: divider rows in the flyout (autosort segments) ----
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const docsPt = await pageA.evaluate(() => {
    const li = [...document.querySelectorAll(".sidebar li.tree-node")]
      .find((e) => e.dataset.nodeTitle === "Docs");
    const r = li.getBoundingClientRect();
    return { x: r.left + 40, y: r.top + r.height / 2 };
  });
  await pageA.mouse.move(docsPt.x, docsPt.y);
  await sleep(900);
  await pageA.evaluate(() => {
    if (!document.querySelector(".tree-flyout.open")) {
      [...document.querySelectorAll(".sidebar li.tree-node")]
        .find((e) => e.dataset.nodeTitle === "Docs")
        ?.querySelector(".tree-toggle")?.click();
    }
  });
  await sleep(600);
  const fly = await pageA.evaluate(() => {
    const f = document.querySelector(".tree-flyout.open, .tree-flyout:not([hidden])");
    if (!f) return null;
    return [...f.querySelectorAll(".tree-flyout-list > li")].map((li) => ({
      title: li.dataset.nodeTitle ?? null,
      sep: li.classList.contains("sep-node"),
      h: Math.round(li.getBoundingClientRect().height),
      label: li.querySelector(".sep-label")?.textContent ?? null,
      pencils: li.querySelectorAll(".nav-edit").length,
    }));
  });
  check("dividers: flyout order = autosort segments (apple,zebra | banana,mango | Servers,div,div)",
    JSON.stringify((fly ?? []).map((r) => r.title))
      === JSON.stringify(["apple", "zebra", "Divider", "banana", "mango", "Servers", "Divider", "Divider"]),
    JSON.stringify(fly));
  check("dividers: compact rows, label only on the named one, pencil on every divider",
    (fly ?? []).filter((r) => r.sep).length === 4
      && fly.filter((r) => r.sep).every((r) => r.h >= 16 && r.h <= 24 && r.pencils === 1)
      && fly.find((r) => r.title === "Servers")?.label === "Servers"
      && fly.filter((r) => r.title === "Divider").every((r) => r.label === null),
    JSON.stringify(fly));

  // Hover a divider -> cluster -> pencil -> editor (kind=divider),
  // switch it back to a URL and save.
  const sepPt = await pageA.evaluate(() => {
    const f = document.querySelector(".tree-flyout.open, .tree-flyout:not([hidden])");
    const li = [...f.querySelectorAll("li.sep-node")][0];
    const r = li.getBoundingClientRect();
    return { x: r.left + 60, y: r.top + r.height / 2 };
  });
  await pageA.mouse.move(sepPt.x, sepPt.y);
  await sleep(900);
  const cluster = await pageA.evaluate(() => {
    const c = document.querySelector(".sidenav-actions.open");
    return c ? [...c.querySelectorAll("button")].map((b) => b.className) : null;
  });
  check("dividers: hover cluster opens with pencil/+ /clone",
    !!cluster && cluster.some((c) => c.includes("nav-edit"))
      && cluster.some((c) => c.includes("nav-add"))
      && cluster.some((c) => c.includes("nav-clone")),
    JSON.stringify(cluster));
  await pageA.evaluate(() =>
    document.querySelector(".sidenav-actions.open .nav-edit")?.click());
  await sleep(700);
  const editor = await pageA.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    return d ? {
      kind: d.querySelector('select[name="kind"]')?.value,
      title: d.querySelector('input[name="title"]')?.value,
      hasDelete: [...d.querySelectorAll("button")].some((b) => /delete/i.test(b.textContent)),
    } : null;
  });
  check("dividers: pencil opens editor as Divider with Delete",
    editor?.kind === "divider" && editor?.hasDelete, JSON.stringify(editor));
  await pageA.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    const sel = d.querySelector('select[name="kind"]');
    sel.value = "link";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    d.querySelector('input[name="title"]').value = "Was Divider";
    const url = d.querySelector('input[name="url"]');
    url.disabled = false;
    url.value = "https://example.invalid/was-divider";
    d.querySelector('button[type="submit"], button.primary')?.click();
  });
  await sleep(700);
  // v0.0.72 (item 2): changing the type now warns first —
  // confirm the Divider -> URL change to complete the save.
  await pageA.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(1000);
  const d1 = dataJson(nodes.A).tree.nodes[0].children.find((n) => n.id === "d1");
  check("dividers: switched back to a URL and saved",
    d1?.kind === "link" && d1?.title === "Was Divider", JSON.stringify(d1));

  // ButtonBoard: top-level divider row + folder-modal divider rows.
  await pageA.goto(`${nodes.A.base}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const bb = await pageA.evaluate(() => {
    const sec = document.querySelector('[data-bb-section="bookmarks"]');
    const row = sec?.querySelector(".bb-divider-row");
    return {
      label: row?.querySelector(".sep-label")?.textContent ?? null,
      pencil: !!row?.querySelector(".bb-edit"),
      headingIcon: sec?.querySelector("h2 use")?.getAttribute("href") ?? "",
    };
  });
  check("dividers: ButtonBoard grid divider row with label + pencil",
    bb.label === "Board Section" && bb.pencil, JSON.stringify(bb));
  await pageA.evaluate(() =>
    document.querySelector('[data-bb-section="bookmarks"] [data-bb-open="docs"]')?.click());
  await sleep(600);
  const bbModal = await pageA.evaluate(() => {
    const rows = [...document.querySelectorAll("#bb-modal .bb-modal-row")];
    return {
      total: rows.length,
      seps: rows.filter((r) => r.classList.contains("bb-modal-divider")).length,
      sepPencils: rows.filter((r) => r.classList.contains("bb-modal-divider"))
        .every((r) => [...r.querySelectorAll("button")].some((b) => b.title === "Edit")),
    };
  });
  check("dividers: folder modal shows divider rows with edit pencils",
    bbModal.seps === 3 && bbModal.sepPencils, JSON.stringify(bbModal));
  await pageA.keyboard.press("Escape");
  await sleep(300);

  // Anon: divider line, no pencil anywhere.
  await anonA.goto(`${nodes.A.base}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const anonBb = await anonA.evaluate(() => ({
    row: !!document.querySelector(".bb-divider-row"),
    pencil: !!document.querySelector(".bb-divider-row .bb-edit"),
  }));
  check("dividers anon: board line renders, no pencil",
    anonBb.row && !anonBb.pencil, JSON.stringify(anonBb));

  // ---- item 2: rename modal icon editor ----
  await pageA.goto(`${nodes.A.base}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const headPt = await pageA.evaluate(() => {
    const s = document.querySelector('.sidebar details[data-tree-id="bookmarks"] summary');
    const r = s.getBoundingClientRect();
    return { x: r.left + 50, y: r.top + r.height / 2 };
  });
  await pageA.mouse.move(headPt.x, headPt.y);
  await sleep(900);
  await pageA.evaluate(() =>
    document.querySelector(".sidenav-actions.open .nav-edit")?.click());
  await sleep(700);
  const rename1 = await pageA.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    return d ? {
      heading: d.querySelector("h2")?.textContent,
      toggle: !!d.querySelector("[data-tree-icon-toggle]"),
      editorHidden: d.querySelector("#tree-icon-editor")?.hidden,
      upload: !!d.querySelector('#tree-icon-editor input[type="file"]'),
    } : null;
  });
  check("icon: rename modal has Edit tree icon button, editor collapsed, no upload row",
    !!rename1?.toggle && rename1.editorHidden === true && rename1.upload === false,
    JSON.stringify(rename1));
  await pageA.evaluate(() =>
    document.querySelector("dialog[open] [data-tree-icon-toggle]")?.click());
  await sleep(400);
  const rename2 = await pageA.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    const cur = d.querySelector('.icon-picker-item[data-icon="bookmark"]');
    return {
      editorHidden: d.querySelector("#tree-icon-editor")?.hidden,
      expanded: d.querySelector("[data-tree-icon-toggle]")?.getAttribute("aria-expanded"),
      currentMarked: cur?.classList.contains("selected") || cur?.getAttribute("aria-selected") === "true",
      iconValue: d.querySelector('input[name="icon"]')?.value,
    };
  });
  check("icon: editor expands in-modal, current icon preselected",
    rename2.editorHidden === false && rename2.expanded === "true"
      && rename2.iconValue === "bookmark",
    JSON.stringify(rename2));
  await pageA.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    d.querySelector('.icon-picker-item[data-icon="star"]')?.click();
  });
  await sleep(300);
  await Promise.all([
    pageA.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null),
    pageA.evaluate(() =>
      document.querySelector('dialog[open] button[type="submit"]')?.click()),
  ]);
  await sleep(700);
  const regA = dataJson(nodes.A).tree.trees.find((t) => t.id === "bookmarks");
  const navIcon = await pageA.evaluate(() =>
    document.querySelector('.sidebar details[data-tree-id="bookmarks"] summary use')
      ?.getAttribute("href") ?? "");
  check("icon: saved with Rename, navbar header shows the new icon",
    regA?.icon === "star" && navIcon.endsWith("#star"),
    JSON.stringify({ icon: regA?.icon, navIcon }));
  // Undo on the landing toast restores the old icon too.
  const undoClicked = await pageA.evaluate(() => {
    const b = [...document.querySelectorAll("button")]
      .find((x) => x.textContent.trim() === "Undo");
    if (b) { b.click(); return true; }
    return false;
  });
  await sleep(600);
  // Undo always asks its confirm first (app.ts
  // defaultUndoConfirm) — accept it.
  await pageA.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    [...(d?.querySelectorAll("button") ?? [])]
      .find((b) => /undo|yes|ok|confirm/i.test(b.textContent))?.click();
  });
  await sleep(900);
  const regUndo = dataJson(nodes.A).tree.trees.find((t) => t.id === "bookmarks");
  check("icon: Undo toast restores the previous icon",
    undoClicked && regUndo?.icon === "bookmark",
    JSON.stringify({ undoClicked, icon: regUndo?.icon }));
  // Put the star back (plain rename POST) for the heading check.
  await pageA.evaluate(async () => {
    await fetch("/admin/trees/bookmarks/rename", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ name: "Bookmarks", icon: "star", from: "nav" }),
    });
  });
  await pageA.goto(`${nodes.A.base}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const bbIcon = await pageA.evaluate(() =>
    document.querySelector('[data-bb-section="bookmarks"] h2 use')?.getAttribute("href") ?? "");
  check("icon: ButtonBoard heading follows the tree icon", bbIcon.endsWith("#star"), bbIcon);

  // ---- item 3: Lock's exact scenario on C ----
  const pageC = await loginPage(nodes.C);
  const reorderStatuses = [];
  pageC.on("response", (r) => {
    if (r.url().includes("/admin/trees/reorder")) reorderStatuses.push(r.status());
  });
  for (const name of ["Tree1", "Tree2"]) {
    const status = await pageC.evaluate(async (n) => {
      const r = await fetch("/admin/trees/bookmarks/clone", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ name: n, from: "nav" }),
      });
      return r.status;
    }, name);
    check(`clone Bookmarks -> ${name}`, status < 400, String(status));
  }
  await pageC.reload({ waitUntil: "domcontentloaded" });
  await sleep(600);
  const navNames = (page) => page.evaluate(() =>
    [...document.querySelectorAll(".sidebar details[data-nav-section] .side-label")]
      .map((e) => e.textContent));
  check("C: navbar shows Bookmarks, Tree1, Tree2 (Administrative hidden)",
    JSON.stringify(await navNames(pageC)) === JSON.stringify(["Bookmarks", "Tree1", "Tree2"]),
    JSON.stringify(await navNames(pageC)));

  async function dragTree(page, fromName, toName) {
    const pts = await page.evaluate((from, to) => {
      const find = (n) => [...document.querySelectorAll(".sidebar details[data-nav-section]")]
        .find((d) => d.querySelector(".side-label")?.textContent === n);
      const s = find(from).querySelector("summary").getBoundingClientRect();
      const d = find(to).querySelector("summary").getBoundingClientRect();
      return { sx: s.left + 40, sy: s.top + s.height / 2, dx: d.left + 40, dy: d.top + 3 };
    }, fromName, toName);
    await page.mouse.move(pts.sx, pts.sy);
    await page.mouse.down();
    await sleep(150);
    for (let i = 1; i <= 20; i++) {
      await page.mouse.move(pts.sx + (pts.dx - pts.sx) * i / 20, pts.sy + (pts.dy - pts.sy) * i / 20);
      await sleep(30);
    }
    await page.mouse.up();
    await sleep(600);
    const confirmText = await page.evaluate(() =>
      document.querySelector("dialog[open]")?.textContent?.trim().slice(0, 200) ?? null);
    await page.evaluate(() => {
      const d = document.querySelector("dialog[open]");
      [...d.querySelectorAll("button")].find((x) => /move|ok/i.test(x.textContent))?.click();
    });
    await sleep(1000);
    return confirmText;
  }

  const confirm1 = await dragTree(pageC, "Tree2", "Tree1");
  check("drag Tree2 above Tree1: confirm modal names the move",
    !!confirm1 && confirm1.includes("Tree2") && confirm1.includes("Tree1"),
    String(confirm1));
  check("drag Tree2 above Tree1: reorder POST succeeds (was always 400)",
    reorderStatuses.at(-1) === 200, JSON.stringify(reorderStatuses));
  check("drag Tree2 above Tree1: navbar order updated",
    JSON.stringify(await navNames(pageC)) === JSON.stringify(["Bookmarks", "Tree2", "Tree1"]),
    JSON.stringify(await navNames(pageC)));
  const regC = dataJson(nodes.C).tree.trees.map((t) => t.name);
  check("drag: hidden Administrative keeps its registry slot",
    JSON.stringify(regC) === JSON.stringify(["Bookmarks", "Administrative", "Tree2", "Tree1"]),
    JSON.stringify(regC));

  // Drag after delete.
  const tree1Id = dataJson(nodes.C).tree.trees.find((t) => t.name === "Tree1").id;
  const delStatus = await pageC.evaluate(async (id) => {
    const r = await fetch(`/admin/trees/${id}/delete?from=nav`, { method: "POST" });
    return r.status;
  }, tree1Id);
  check("delete Tree1", delStatus < 400, String(delStatus));
  await pageC.reload({ waitUntil: "domcontentloaded" });
  await sleep(600);
  await dragTree(pageC, "Tree2", "Bookmarks");
  check("drag after delete: reorder succeeds, Tree2 first",
    reorderStatuses.at(-1) === 200
      && JSON.stringify(await navNames(pageC)) === JSON.stringify(["Tree2", "Bookmarks"]),
    JSON.stringify({ statuses: reorderStatuses, nav: await navNames(pageC) }));
  const regC2 = dataJson(nodes.C).tree.trees.map((t) => t.name);
  check("drag after delete: Administrative slot still preserved",
    JSON.stringify(regC2) === JSON.stringify(["Tree2", "Administrative", "Bookmarks"]),
    JSON.stringify(regC2));
} catch (e) {
  failed++;
  console.log(`FAIL harness threw — ${e?.stack ?? e}`);
} finally {
  try { await browser?.close(); } catch {}
  for (const n of Object.values(nodes)) { try { n.proc?.kill(); } catch {} }
}
console.log(`\nv071-items: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
