
// v0.0.40 — navbar CRUD state preservation + reveal (request 4).
// After any navbar CRUD the re-render must preserve the nav
// scroll position and every section/folder's open state, EXCEPT
// it reveals the changed item: ancestors-only flyout chain
// opened, item scrolled to the centre of the nav viewport, and
// a ~3s fading highlight (.nav-changed). Three proofs, real UI,
// left nav mode:
//   (i)  add a URL inside a nested folder via its + → folder
//        chain still open, item visible, centred, highlighted,
//        highlight gone after the fade;
//   (ii) clone a tree while scrolled down → land on the new
//        CLOSED tree's header, highlighted;
//   (iii) an edit to an already-visible item preserves the
//        other sections' open state and roughly the scroll.

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BINARY = path.join(ROOT, "backend/target/debug/admindash4");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on("error", reject);
  });
}
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-navreveal-"));
const server = spawn(BINARY, [], {
  cwd: path.join(ROOT, "backend"),
  env: { ...process.env, DATA_DIR: dataDir, STATIC_DIR: path.join(ROOT, "frontend/dist"), PORT: String(port), DEV: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : ` — ${extra}`}`); if (!cond) failures++; };

let browser;
try {
  for (let i = 0; i < 50; i++) { try { const r = await fetch(`${base}/login`); if (r.ok) break; } catch {} await sleep(200); }
  browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);
  await page.goto(`${base}/`, { waitUntil: "networkidle0" });
  await page.waitForSelector('.side-nav li.tree-node[data-node-title="Docs"]');

  const rowByTitle = (title) => page.evaluateHandle((t) =>
    [...document.querySelectorAll("li.tree-node")].find((li) => li.dataset.nodeTitle === t), title);

  // ---- (i) add inside the nested Guides folder ------------------
  // Open Docs flyout, then the Guides flyout inside it (pinned).
  const docsRow = await rowByTitle("Docs");
  await docsRow.evaluate((li) => li.querySelector(":scope > .tree-row .tree-toggle")?.click());
  await sleep(500);
  const guidesRow = await rowByTitle("Guides");
  check("(i) Guides row reachable inside the Docs flyout", !!guidesRow);
  await guidesRow.evaluate((li) => li.querySelector(":scope > .tree-row .tree-toggle")?.click());
  await sleep(500);
  // Scroll the nav a little, then click Guides' + (adds INSIDE).
  await page.evaluate(() => { document.querySelector(".side-nav").scrollTop = 80; });
  await guidesRow.evaluate((li) => li.querySelector(":scope > .tree-row .nav-add")?.click());
  await page.waitForSelector('#modal form input[name="title"]', { visible: true });
  await page.type('#modal form input[name="title"]', "Zqx Nested Probe");
  await page.type('#modal form input[name="url"]', "https://example.com/zqx-nested");
  await page.click('#modal form button[type="submit"]');
  // The reveal runs right after the nav swap.
  await page.waitForFunction(() =>
    [...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === "Zqx Nested Probe"), { timeout: 8000 });
  await sleep(400);
  const probe = await page.evaluate(() => {
    const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === "Zqx Nested Probe");
    if (!li) return null;
    const fly = li.closest(".tree-flyout");
    const nav = document.querySelector(".side-nav");
    // v0.0.42: the reference viewport is the one the reveal
    // actually centres in — scrollIntoView centres the row in
    // its nearest scrolling viewport, which for a nested item
    // is the FLYOUT, not the whole .side-nav. The old probe
    // compared against the .side-nav centre and passed only
    // because the two centres happened to sit within tolerance
    // of each other; the v0.0.42 Open-all row in .side-head
    // (an approved addition) moved the nav's centre ~18px and
    // exposed the coincidence. Same ±70px demand, measured
    // against the viewport the row is revealed in.
    const nr = (fly ?? nav).getBoundingClientRect();
    const rr = li.querySelector(".tree-row").getBoundingClientRect();
    return {
      flyoutOpen: !!fly?.classList.contains("open"),
      highlighted: li.querySelector(".tree-row").classList.contains("nav-changed"),
      rowCentre: rr.top + rr.height / 2,
      navCentre: nr.top + nr.height / 2,
      bookmarksOpen: document.querySelector('details[data-tree-id="bookmarks"]')?.open === true,
    };
  });
  check("(i) new item exists in the Guides flyout, flyout open", !!probe && probe.flyoutOpen, JSON.stringify(probe));
  check("(i) Bookmarks section still open", !!probe && probe.bookmarksOpen);
  check("(i) new item carries the .nav-changed highlight", !!probe && probe.highlighted, JSON.stringify(probe));
  check("(i) new item scrolled to its viewport centre", !!probe && Math.abs(probe.rowCentre - probe.navCentre) <= 70,
    probe ? `row=${probe.rowCentre} nav=${probe.navCentre}` : "no probe");
  await sleep(3600);
  check("(i) highlight gone after the fade", await page.evaluate(() => {
    const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === "Zqx Nested Probe");
    return !!li && !li.querySelector(".tree-row").classList.contains("nav-changed");
  }));

  // ---- (iii) unrelated state preserved on a visible-item edit ---
  const beforeState = await page.evaluate(() => {
    const open = {};
    document.querySelectorAll("details.side-bookmarks").forEach((d) => { open[d.dataset.treeId] = d.open; });
    return { open, scrollTop: document.querySelector(".side-nav").scrollTop };
  });
  const probeRow = await rowByTitle("Zqx Nested Probe");
  await probeRow.evaluate((li) => li.querySelector(":scope > .tree-row .nav-edit")?.click());
  await page.waitForSelector('#modal form input[name="title"]', { visible: true });
  await page.evaluate(() => { document.querySelector('#modal form input[name="title"]').value = ""; });
  await page.type('#modal form input[name="title"]', "Zqx Nested Probe Renamed");
  await page.click('#modal form button[type="submit"]');
  await page.waitForFunction(() =>
    [...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === "Zqx Nested Probe Renamed"), { timeout: 8000 });
  await sleep(400);
  const afterState = await page.evaluate(() => {
    const open = {};
    document.querySelectorAll("details.side-bookmarks").forEach((d) => { open[d.dataset.treeId] = d.open; });
    return { open, scrollTop: document.querySelector(".side-nav").scrollTop };
  });
  check("(iii) every section's open state preserved",
    JSON.stringify(beforeState.open) === JSON.stringify(afterState.open),
    `before=${JSON.stringify(beforeState.open)} after=${JSON.stringify(afterState.open)}`);
  check("(iii) scroll roughly preserved (no jump to top / full reset)",
    Math.abs(afterState.scrollTop - beforeState.scrollTop) <= 200,
    `before=${beforeState.scrollTop} after=${afterState.scrollTop}`);

  // ---- (ii) clone a tree while scrolled down ---------------------
  const sectionsBefore = await page.evaluate(() =>
    [...document.querySelectorAll("details.side-bookmarks")].map((d) => d.dataset.treeId));
  await page.evaluate(() => { const n = document.querySelector(".side-nav"); n.scrollTop = n.scrollHeight; });
  await sleep(300);
  await page.evaluate(() => {
    document.querySelector('details[data-tree-id="bookmarks"] .nav-clone')?.click();
  });
  await page.waitForSelector("#modal form", { visible: true });
  // The clone form asks for a name; accept what's offered.
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 15000 }).catch(() => {}),
    page.click('#modal form button[type="submit"]'),
  ]);
  await sleep(900);
  const cloneInfo = await page.evaluate((before) => {
    // A cloned tree's section id is its bare registry id — the
    // new section is the one that wasn't there before the clone.
    const sec = [...document.querySelectorAll("details.side-bookmarks")]
      .find((d) => !before.includes(d.dataset.treeId) && d.dataset.treeId !== "my-bookmarks");
    if (!sec) return null;
    const nav = document.querySelector(".side-nav");
    const nr = nav.getBoundingClientRect();
    const sr = sec.querySelector("summary").getBoundingClientRect();
    return {
      closed: !sec.open,
      highlighted: sec.querySelector("summary").classList.contains("nav-changed")
        || !!sec.querySelector(".nav-changed"),
      summaryVisible: sr.top >= nr.top - 2 && sr.bottom <= nr.bottom + 2,
      name: sec.querySelector(".side-label")?.textContent.trim(),
    };
  }, sectionsBefore);
  check("(ii) cloned tree section exists", !!cloneInfo, "no clone: section");
  if (cloneInfo) {
    check("(ii) cloned tree starts CLOSED", cloneInfo.closed);
    check("(ii) cloned tree header highlighted", cloneInfo.highlighted, JSON.stringify(cloneInfo));
    check("(ii) view landed on the clone header (visible in nav viewport)", cloneInfo.summaryVisible, JSON.stringify(cloneInfo));
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures ? `nav-reveal-browser: ${failures} FAILURE(S)` : "nav-reveal-browser: all passed");
process.exit(failures ? 1 : 0);


