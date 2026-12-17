// v0.0.67 items harness — home link from short hostnames, Sync
// visibility, per-tree + master autosort, export script, widget
// hide-JS-preview, webapp order. Real Chromium + real server.
// The server starts from a schema-v33 file so the v33->v34
// migration is exercised end to end.
// Run: node tests/v067-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import http from "node:http";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const PORT = 15000 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);
const data = mkdtempSync(join(tmpdir(), "ad4-v067-"));

// Schema-v33 starting file: old webapp order, no sync row,
// autosort off, unsorted Bookmarks tree (folder, URL, folder, URL).
const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
seed.schema_version = 33;
seed.site = { ...seed.site, autosort: false };
delete seed.site.autosort_navbar;
const node = (id, title, url, children = []) => ({
  id, kind: "link", title, url, children, in_navbar: true, in_cards: true,
});
seed.tree = {
  nodes: [
    node("f-beta", "beta folder", null, [
      node("u-zebra", "zebra", "https://example.invalid/zebra"),
      node("u-apple", "apple", "https://example.invalid/apple"),
    ]),
    node("u-middle", "Middle", "https://example.invalid/middle"),
    node("f-aard", "aardvark folder", null, [node("u-in", "inside", "https://example.invalid/in")]),
    node("u-banana", "banana", "https://example.invalid/banana"),
  ],
  trees: [
    { id: "bookmarks", name: "Bookmarks", builtin: true, nodes_key: "tree", nodes: [], icon: "bookmark", show_in_navbar: true, show_in_buttonboard: true },
    { id: "admin", name: "Administrative", builtin: true, nodes_key: "admin_tree", nodes: [], icon: "shield", show_in_navbar: false, show_in_buttonboard: false },
  ],
};
seed.apps = [
  ["buttonboard", "Button Board", "/buttonboard", 1, false, true],
  ["copypasta", "CopyPasta", "/copypasta", 2, true, true],
  ["remoteshell", "RemoteShell", "/remoteshell", 3, false, true],
  ["board", "Message Board", "/board", 4, true, true],
  ["widgets", "Widgets", "/widgets", 5, false, true],
  ["kanban", "Kanban", "/kanban", 6, true, true],
  ["links", "Links", "/links", 7, false, true],
  ["dns-dhcp-cleaner", "DNS/DHCP Cleaner", "/dns-dhcp-cleaner", 8, false, false],
].map(([id, name, route, order, anon, user]) => ({
  id, name, route, order,
  visibility: { homepage_anon: id === "board" || id === "widgets", homepage_user: id === "board" || id === "widgets", navbar_anon: anon, navbar_logged_in: user },
}));
writeFileSync(join(data, "admindash4.json"), JSON.stringify(seed, null, 2));

const proc = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: data, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}
async function waitUp() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`${BASE}/healthz`); if (r.ok) return true; } catch {}
    await sleep(200);
  }
  return false;
}
function rawGet(path, headers) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path, headers }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode, body }));
    });
    req.on("error", reject);
    req.end();
  });
}
const dataJson = () => JSON.parse(readFileSync(join(data, "admindash4.json"), "utf8"));

let browser;
try {
  check("server starts", await waitUp());

  // ---- item 2/3/6: migration ----
  // First write happens on a save; force one via login-less page
  // load is not a write, so check the in-memory truth through
  // the pages first, then the file after a save below.
  const anonHome = await (await fetch(`${BASE}/`)).text();
  check("anonymous home has no Sync nav entry", !anonHome.includes('href="/sync"'));
  const anonSync = await fetch(`${BASE}/sync`, { redirect: "manual" });
  check("anonymous /sync redirects to login (admin-only regardless)",
    anonSync.status >= 300 && (anonSync.headers.get("location") || "").includes("/login"));

  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on("dialog", (d) => void d.accept());
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username: "admin", password: "admin" }),
    });
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);

  const nav = await page.evaluate(() => {
    const labels = (sel) => [...document.querySelectorAll(sel)].map((a) => a.textContent.trim());
    const syncLinks = [...document.querySelectorAll('a[href="/sync"]')];
    return {
      side: labels(".side-apps a.side-link"),
      top: (() => {
        const live = labels(".topnav-apps a.topnav-app");
        if (live.length) return live;
        const tpl = document.querySelector("#topbar-template");
        return tpl ? [...tpl.content.querySelectorAll(".topnav-apps a.topnav-app")].map((a) => a.textContent.trim()) : [];
      })(),
      syncCount: syncLinks.length,
      syncGrey: syncLinks.length > 0 && syncLinks.every((a) => a.classList.contains("nav-hidden")),
      syncEye: !!document.querySelector('button.nav-vis[hx-get="/admin/apps/sync/visibility-form"]'),
      brand: document.querySelector("a.brand")?.getAttribute("href"),
    };
  });
  // v0.0.68 (item 4): Cleaner before Sync; sync is OFF here and
  // all boxes off, so neither Cleaner nor Sync appears (item 3).
  const wantOrder = ["Button Board", "CopyPasta", "Message Board", "Widgets", "Kanban", "RemoteShell", "Links", "Manage"];
  check("sidebar webapp order is Lock's sequence", JSON.stringify(nav.side) === JSON.stringify(wantOrder), JSON.stringify(nav.side));
  check("topnav webapp order is Lock's sequence (Manage in topbar)",
    JSON.stringify(nav.top) === JSON.stringify(wantOrder.slice(0, 7)), JSON.stringify(nav.top));
  check("admin sees NO Sync entry (all-off + sync disabled, v0.0.68)", nav.syncCount === 0);
  check("Sync entry absent so no visibility eye yet (v0.0.68)", !nav.syncEye);
  check("brand home is / on the main host", nav.brand === "/", nav.brand);

  // ---- item 3: autosort display (navbar + ButtonBoard) ----
  const navRows = await page.evaluate(() =>
    [...document.querySelectorAll(".side-bookmarks .tree-node[data-nav-tree='bookmarks'][data-node-parent='']")]
      .map((li) => li.dataset.nodeTitle));
  check("navbar autosort: URLs first then folders",
    JSON.stringify(navRows.slice(0, 4)) === JSON.stringify(["banana", "Middle", "aardvark folder", "beta folder"]),
    JSON.stringify(navRows));
  const autosortStamp = await page.evaluate(() =>
    [...document.querySelectorAll(".tree-node[data-nav-tree='bookmarks']")].every((li) => li.dataset.autosort === "1"));
  check("autosorted nav rows stamped data-autosort (drag off)", autosortStamp);
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const bb = await page.evaluate(() => ({
    tiles: [...document.querySelectorAll('[data-bb-section="bookmarks"] .bb-btn-label')].map((e) => e.textContent.trim()),
    grips: document.querySelectorAll('[data-bb-section="bookmarks"] .bb-drag').length,
    autosortBox: document.querySelector("#bb-autosort")?.checked,
  }));
  check("ButtonBoard autosort: URLs first then folders",
    JSON.stringify(bb.tiles.slice(0, 4)) === JSON.stringify(["banana", "Middle", "aardvark folder", "beta folder"]),
    JSON.stringify(bb.tiles));
  check("ButtonBoard drag grips off while autosort effective", bb.grips === 0);
  check("ButtonBoard Autosort checkbox ON (master default)", bb.autosortBox === true);

  // ---- item 2: Manage visibility row, all unchecked ----
  await page.goto(`${BASE}/admin/tree#manage-pages`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const syncRow = await page.evaluate(() => {
    const row = document.querySelector('tr[data-app-row="sync"]');
    if (!row) return null;
    return [...row.querySelectorAll('input[type="checkbox"]')].map((c) => c.checked);
  });
  check("Manage Pages & sections has Sync row, 4 boxes unchecked",
    JSON.stringify(syncRow) === JSON.stringify([false, false, false, false]), JSON.stringify(syncRow));
  const masters = await page.evaluate(() => ({
    nav: document.querySelector('input[name="autosort_navbar"]')?.checked,
    bb: document.querySelector('input[name="autosort"]')?.checked,
    host: !!document.querySelector('input[name="canonical_host"]'),
    treeCol: [...document.querySelectorAll('input[name="autosort_bookmarks"]')].map((c) => c.checked),
  }));
  check("Manage autosort masters both ON", masters.nav === true && masters.bb === true, JSON.stringify(masters));
  check("Manage main-hostname field present", masters.host);
  check("Trees table Autosort column ON for Bookmarks", JSON.stringify(masters.treeCol) === "[true]");

  // Tick Sync navbar_logged_in + set main hostname + enable sync,
  // through the real forms.
  await page.evaluate(() => {
    const box = document.querySelector('input[name="vis_sync_navbar_user"]');
    box.checked = true;
    box.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    page.evaluate(() => document.querySelector('#manage-apps-form button[type="submit"]').click()),
  ]);
  await sleep(700);
  await page.goto(`${BASE}/admin/tree#manage-site`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  await page.evaluate(() => {
    document.querySelector('input[name="canonical_host"]').value = "admindash4";
    const en = document.querySelector('input[name="sync_enabled"]');
    en.checked = true;
    en.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null),
    page.evaluate(() => document.querySelector('#manage-site-form button[type="submit"]').click()),
  ]);
  await sleep(700);
  const after = dataJson();
  check("file migrated to schema 38", after.schema_version === 38, String(after.schema_version));
  const syncApp = after.apps.find((a) => a.id === "sync");
  check("sync row stored, navbar_logged_in ticked, others off",
    syncApp && syncApp.visibility.navbar_logged_in === true && !syncApp.visibility.navbar_anon
      && !syncApp.visibility.homepage_anon && !syncApp.visibility.homepage_user,
    JSON.stringify(syncApp));
  check("stored app order is Lock's sequence (cleaner before Sync, v0.0.68)",
    JSON.stringify(after.apps.map((a) => a.id)) ===
      JSON.stringify(["buttonboard", "copypasta", "board", "widgets", "kanban", "remoteshell", "links", "dns-dhcp-cleaner", "sync"]),
    JSON.stringify(after.apps.map((a) => a.id)));
  check("autosort masters stored on", after.site.autosort === true && after.site.autosort_navbar === true);
  check("canonical host stored", after.site.canonical_host === "admindash4");
  check("per-tree autosort on (absent = on, skip-serialised)",
    after.tree.trees.find((t) => t.id === "bookmarks").autosort !== false);
  check("manual node order untouched in storage",
    JSON.stringify(after.tree.nodes.map((n) => n.title)) ===
      JSON.stringify(["beta folder", "Middle", "aardvark folder", "banana"]));

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  // v0.0.76: scope to the NAVBAR entries — the sync-not-green
  // home banner also links /sync, and it is not a nav entry
  // (it correctly has no nav-hidden grey tell).
  const syncNow = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav a[href="/sync"], .topnav a[href="/sync"]')].map((a) => a.classList.contains("nav-hidden")));
  // Grey rule (v0.0.49): both logged-out boxes off = greyed
  // for admins, same as RemoteShell. Ticking only
  // navbar_logged_in shows it to logged-in users, still greyed
  // in the admin's nav as the "hidden from visitors" tell.
  check("Sync entry shown to logged-in, greyed tell remains (logged-out boxes off)",
    syncNow.length > 0 && syncNow.every((g) => g === true), JSON.stringify(syncNow));

  // ---- item 1: home link from short hostnames ----
  for (const host of ["cp", "remoteshell"]) {
    const r = await rawGet("/copypasta", { Host: host });
    check(`brand home leaves ${host} for the main hostname`,
      r.body.includes('href="http://admindash4/"'), `status ${r.status}`);
  }
  const hdr = await rawGet("/copypasta", { Host: "whatever", "X-Admindash4-Short-Host": "cp" });
  check("nginx short-host header also triggers it", hdr.body.includes('href="http://admindash4/"'));
  const main = await rawGet("/", { Host: "admindash4" });
  check("brand home stays / on the main hostname", main.body.includes('class="brand') && !main.body.includes('href="http://admindash4/"'));

  // ---- item 3: per-tree toggle off via rename modal ----
  const renameForm = await page.evaluate(async () => {
    const r = await fetch("/admin/trees/bookmarks/rename");
    return r.text();
  });
  check("rename modal has Autosort checkbox, ticked",
    renameForm.includes('name="autosort"') && /name="autosort"[^>]*checked/.test(renameForm));
  await page.evaluate(async () => {
    await fetch("/admin/trees/bookmarks/rename", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ name: "Bookmarks", autosort_present: "1" }),
    });
  });
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const bbOff = await page.evaluate(() => ({
    tiles: [...document.querySelectorAll('[data-bb-section="bookmarks"] .bb-btn-label')].map((e) => e.textContent.trim()),
    grips: document.querySelectorAll('[data-bb-section="bookmarks"] .bb-drag').length,
  }));
  check("tree autosort off: manual order back on ButtonBoard",
    JSON.stringify(bbOff.tiles.slice(0, 4)) === JSON.stringify(["beta folder", "Middle", "aardvark folder", "banana"]),
    JSON.stringify(bbOff.tiles));
  check("tree autosort off: drag grips return", bbOff.grips > 0);

  // ---- item 5: widget hide JS preview ----
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const previewsBefore = await page.evaluate(() => document.querySelectorAll(".widget-preview").length);
  check("existing widgets still show JS preview", previewsBefore > 0, String(previewsBefore));
  const newForm = await page.evaluate(async () => {
    const r = await fetch("/panels/widgets/new");
    return r.text();
  });
  check("new-widget form hide-preview box ticked by default",
    /name="hide_js_preview"[^>]*checked/.test(newForm));
  await page.evaluate(async () => {
    await fetch("/panels/widgets", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" },
      body: new URLSearchParams({
        title: "V067 Secret JS Widget", js: "console.log('v067-secret-marker')",
        hide_js_preview: "1", hide_js_preview_present: "1", login_only_present: "1", is_new_present: "1",
      }),
    });
  });
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const widgetState = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".widget-row")];
    const mine = rows.find((r) => r.textContent.includes("V067 Secret JS Widget"));
    return {
      found: !!mine,
      preview: mine ? !!mine.querySelector(".widget-preview") : null,
      leaks: document.body.textContent.includes("v067-secret-marker"),
      launch: mine ? !!mine.querySelector("[data-widget-launch]") : null,
    };
  });
  check("new widget row present, preview hidden, JS not in page",
    widgetState.found && widgetState.preview === false && !widgetState.leaks, JSON.stringify(widgetState));
  check("hidden-preview widget still launchable", widgetState.launch === true);
  const storedWidget = dataJson().widgets.widgets.find((w) => w.title === "V067 Secret JS Widget");
  check("hide_js_preview stored true", storedWidget?.hide_js_preview === true);

  // ---- item 4: export script ----
  const outPath = join(data, "cleaned.json");
  execFileSync("python3", [join(ROOT, "scripts/export-admindash4-json.py"),
    "--data", join(data, "admindash4.json"), "--out", outPath], { encoding: "utf8" });
  const cleaned = readFileSync(outPath, "utf8");
  const cleanedJson = JSON.parse(cleaned);
  check("export keeps schema_version 38", cleanedJson.schema_version === 38);
  check("export leaks no titles/URLs/hostname",
    !cleaned.includes("beta folder") && !cleaned.includes("example.invalid")
      && !cleaned.includes("V067 Secret") && !cleaned.includes("admindash4\""),
    "");
  check("export keeps shape (apps length, tree nodes length)",
    cleanedJson.apps.length === 9 && cleanedJson.tree.nodes.length === 4);
} catch (e) {
  failed++;
  console.log(`FAIL harness error — ${e.stack || e}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  proc.kill("SIGKILL");
}
console.log(`\nv067-items: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
