

// admindash4 v0.0.7 browser checks — real Chromium via Puppeteer.
// Home search open on load (+ restored query), left-mode two-line
// brand, no top search on /admin/tree, fit-based icon-only nav on
// Manage at 1024/860px (one row), left-mode hero search present.
// Usage: node frontend/tests/browser-v007.test.mjs  (from the project root)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT = 9996;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-browser-v007-"));
fs.copyFileSync(path.join(ROOT, "backend/seed/admindash4.json"), path.join(DATA, "admindash4.json"));
// v0.0.24 harness repair: sections 1-2 test TOP mode and relied
// on the seed defaulting to it; the default became "left" in
// v0.0.15. Set the precondition explicitly (the left-mode
// sections switch live via the nav toggle, as before).
{
  const d0 = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
  d0.site.navbar_position = "top";
  fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d0));
}

let failures = [];
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures.push(name);
}

function startServer() {
  return spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
    stdio: "ignore",
  });
}

const server = startServer();
await new Promise((r) => setTimeout(r, 1500));
// This VM's default puppeteer launch goes through the
// hatch-chromium-sandbox wrapper, whose Chromium has no network and
// cannot reach a localhost server (ERR_CONNECTION_REFUSED). The
// real Chrome binary from the puppeteer cache reaches it fine, so
// prefer it and fall back to the default launch elsewhere.
const REAL_CHROME = path.join(
  os.homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = fs.existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
const browser = await puppeteer.launch(launchOpts);
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // --- 1. Home, top mode: search open on load, restored query populated.
  // (No evaluateOnNewDocument: it would re-run on every navigation and
  // wipe ad4_nav_position. Instead: land once, set storage, reload.)
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    localStorage.setItem("eu_last_query", "kanban");
    localStorage.removeItem("ad4_nav_position");
  });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const search = await page.evaluate(() => {
    const slot = document.getElementById("topbar-search-slot");
    const q = document.getElementById("q");
    const r = q ? q.getBoundingClientRect() : null;
    return {
      expanded: slot?.classList.contains("search-expanded"),
      collapsed: slot?.classList.contains("search-collapsed"),
      visible: !!r && r.width > 100 && r.height > 0,
      value: q?.value ?? null,
      placeholder: q?.placeholder ?? null,
      magnifierVisible: (() => {
        const b = document.getElementById("search-expand-btn");
        if (!b) return false;
        const br = b.getBoundingClientRect();
        return br.width > 0 && br.height > 0;
      })(),
    };
  });
  check("home top: search slot expanded on load", search.expanded && !search.collapsed, JSON.stringify(search));
  check("home top: search input visible", search.visible);
  check("home top: restored query populated", search.value === "kanban", `value=${search.value}`);
  check("home top: placeholder is Search…", search.placeholder === "Search…", `placeholder=${search.placeholder}`);
  check("home top: magnifier toggle visible while expanded", search.magnifierVisible);

  // One `/` focuses the (already open) input.
  await page.evaluate(() => document.body.focus());
  await page.keyboard.press("Slash");
  check("home top: / focuses #q", await page.evaluate(() => document.activeElement?.id === "q"));

  // --- 2. Left mode: two-line brand, full text, toggle visible.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const brand = await page.evaluate(() => {
    const head = document.querySelector(".side-head");
    const brandEl = document.querySelector(".side-head .side-home");
    const label = brandEl?.querySelector(".side-label");
    const toggle = document.querySelector(".side-head #nav-toggle");
    const hr = head?.getBoundingClientRect();
    const br = brandEl?.getBoundingClientRect();
    const tr = toggle?.getBoundingClientRect();
    return {
      headHeight: hr?.height ?? 0,
      brandText: label?.textContent?.trim() ?? null,
      labelTruncated: label ? label.scrollWidth > label.clientWidth + 1 : null,
      toggleVisible: !!tr && tr.width > 0 && tr.height > 0,
      toggleAboveBrand: !!tr && !!br && tr.bottom <= br.top + 1,
      toggleClipped: !!tr && !!hr && (tr.right > hr.right + 1 || tr.left < hr.left - 1),
    };
  });
  check("left: brand text is full admindash4", brand.brandText === "admindash4", `text=${brand.brandText}`);
  check("left: brand label not truncated", brand.labelTruncated === false, JSON.stringify(brand));
  // v0.0.24 harness repair: v0.0.9 deliberately put the toggle
  // BESIDE the brand in one row (Lock's photo fix then) — the
  // "own line above the brand" expectation predates it. The
  // surviving invariants: toggle visible, not clipped.
  check("left: toggle visible beside the brand, not clipped", brand.toggleVisible && !brand.toggleClipped, JSON.stringify(brand));
  check("left: head is two rows tall", brand.headHeight > 60, `height=${brand.headHeight}`);

  // --- 3. Manage page: no top search, Manage search present, one-row bar.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.click('button[type="submit"]'), page.waitForNavigation({ waitUntil: "networkidle0" })]);
  for (const width of [1440, 1024, 860]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
    const m = await page.evaluate(() => {
      const bar = document.querySelector("header.topbar");
      const slot = document.getElementById("topbar-search-slot");
      const br = bar?.getBoundingClientRect();
      return {
        expandBtn: !!document.getElementById("search-expand-btn"),
        slotChildren: slot?.children.length ?? -1,
        manageSearch: !!document.getElementById("manage-search-toggle"),
        barHeight: br?.height ?? 0,
        barScrollW: bar?.scrollWidth ?? 0,
        barClientW: bar?.clientWidth ?? 0,
        fitIcons: document.body.classList.contains("topnav-fit-icons"),
      };
    });
    check(`manage @${width}: no top search-expand button`, !m.expandBtn, JSON.stringify(m));
    check(`manage @${width}: top search slot empty`, m.slotChildren === 0, `children=${m.slotChildren}`);
    check(`manage @${width}: Manage subnav search present`, m.manageSearch);
    check(`manage @${width}: top bar one row (<=72px)`, m.barHeight <= 72, `height=${m.barHeight}`);
    check(`manage @${width}: bar does not overflow`, m.barScrollW <= m.barClientW + 1, `scroll=${m.barScrollW} client=${m.barClientW}`);
  }

  // --- 4. Left-mode home: hero search present, no live topbar.
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const leftHome = await page.evaluate(() => ({
    liveTopbar: !!document.querySelector("header.topbar"),
    // v0.0.8: the sidebar search slot is gone — the search lives in
    // the hero in <main>, and the sidebar keeps only the Search
    // button that focuses it.
    heroSearch: !!document.querySelector("main .hero #search-wrap"),
    sidebarSlot: !!document.querySelector("#sidebar-search-slot"),
    sidebarBtn: !!document.getElementById("sidebar-search-btn"),
  }));
  check("left home: no live topbar", !leftHome.liveTopbar);
  // v0.0.24: sidebarBtn must be FALSE — the sidebar Search
  // button was removed in v0.0.12 (see browser-v006).
  check("left home: hero search present in <main>, no sidebar slot", leftHome.heroSearch && !leftHome.sidebarSlot && !leftHome.sidebarBtn, JSON.stringify(leftHome));
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
}

if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nbrowser-v007: all passed");








