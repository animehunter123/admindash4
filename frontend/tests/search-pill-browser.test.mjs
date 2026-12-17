
// v0.0.40 — the "Searching: …" scope pill: hidden by default,
// shown only when the new Manage setting is on, rendered BELOW
// the search box, and never interfering with the results
// dropdown (Figa's request 3). Driven through the real UI:
// the setting is flipped with the real Manage site form, the
// search is typed into the real box.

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
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-pill-"));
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

  // -- default: NO pill anywhere (logged out, home) ---------------
  await page.goto(`${base}/`, { waitUntil: "networkidle0" });
  check("default (logged out): no scope pill rendered",
    await page.evaluate(() => !document.querySelector(".search-scope-label")));

  await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);
  await page.goto(`${base}/`, { waitUntil: "networkidle0" });
  check("default (logged in): no scope pill rendered",
    await page.evaluate(() => !document.querySelector(".search-scope-label")));

  // -- turn the setting ON through the real Manage form -----------
  await page.goto(`${base}/admin/tree`, { waitUntil: "networkidle0" });
  const box = await page.$('input[name="show_search_scope_label"]');
  check("Manage site form has the scope-label checkbox", !!box);
  await box.click();
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.evaluate(() => document.querySelector('form[action="/admin/site"] button[type="submit"], form[action="/admin/site"] input[type="submit"]')?.click()),
  ]);
  const data = JSON.parse(fs.readFileSync(path.join(dataDir, "admindash4.json"), "utf8"));
  check("setting persisted to admindash4.json", data.site.show_search_scope_label === true);

  // -- pill present, BELOW the box, results unaffected ------------
  await page.goto(`${base}/`, { waitUntil: "networkidle0" });
  const geom = await page.evaluate(() => {
    const pill = document.querySelector(".search-scope-label");
    const input = document.querySelector("#q");
    if (!pill || !input) return null;
    const p = pill.getBoundingClientRect();
    const i = input.getBoundingClientRect();
    return { text: pill.textContent.trim(), pillTop: p.top, inputBottom: i.bottom };
  });
  check("enabled: pill rendered with the scope text", !!geom && /Searching:/.test(geom.text), JSON.stringify(geom));
  check("enabled: pill sits BELOW the search box", !!geom && geom.pillTop >= geom.inputBottom - 1, JSON.stringify(geom));

  // Results dropdown: type a query with matches; the results
  // must render and the element at their centre must be the
  // results list, not the pill (pill never covers them).
  const inputSel = "#q";
  const resultsGeom = async () => page.evaluate(() => {
    const res = document.querySelector("#results");
    if (!res) return null;
    const r = res.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + Math.min(30, r.height / 2);
    const atPoint = document.elementFromPoint(cx, cy);
    return {
      visible: r.height > 0 && res.children.length > 0,
      top: r.top,
      atPointInResults: !!atPoint?.closest("#results"),
    };
  });
  await page.click(inputSel);
  await page.type(inputSel, "rust");
  await page.waitForFunction(() => {
    const res = document.querySelector("#results");
    return res && res.getBoundingClientRect().height > 0 && res.children.length > 0;
  }, { timeout: 8000 }).catch(() => {});
  const rg = await resultsGeom();
  check("results dropdown renders with the pill enabled", !!rg && rg.visible, JSON.stringify(rg));
  check("pill never covers the results (element at results centre is the results)", !!rg && rg.atPointInResults, JSON.stringify(rg));

  // -- same checks in TOPBAR mode ----------------------------------
  await page.goto(`${base}/admin/tree`, { waitUntil: "networkidle0" });
  const topRadio = await page.$('input[name="navbar_position"][value="top"]');
  check("Manage form has the top navbar position radio", !!topRadio);
  if (topRadio) {
    // The position radio quick-saves on click (app.ts radio-card
    // handler posts the site form silently) — no submit needed.
    await topRadio.click();
    await sleep(1800);
    const data2 = JSON.parse(fs.readFileSync(path.join(dataDir, "admindash4.json"), "utf8"));
    check("navbar position persisted as top", data2.site.navbar_position === "top", data2.site.navbar_position);
    await page.goto(`${base}/`, { waitUntil: "networkidle0" });
    const topGeom = await page.evaluate(() => {
      const pill = document.querySelector(".search-scope-label");
      const input = document.querySelector("#search-wrap.in-topbar #q");
      if (!pill || !input) return null;
      const p = pill.getBoundingClientRect();
      const i = input.getBoundingClientRect();
      return { pillTop: p.top, inputBottom: i.bottom, inTopbar: !!document.querySelector("#search-wrap.in-topbar") };
    });
    check("topbar mode: pill rendered below the topbar search box", !!topGeom && topGeom.inTopbar && topGeom.pillTop >= topGeom.inputBottom - 1, JSON.stringify(topGeom));
    await page.focus("#search-wrap.in-topbar #q").catch(() => {});
    await page.keyboard.type("rust");
    await page.waitForFunction(() => {
      const res = document.querySelector("#search-wrap.in-topbar #results");
      return res && res.getBoundingClientRect().height > 0 && res.children.length > 0;
    }, { timeout: 8000 }).catch(() => {});
    const topRg = await page.evaluate(() => {
      const res = document.querySelector("#search-wrap.in-topbar #results");
      if (!res) return null;
      const r = res.getBoundingClientRect();
      const atPoint = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(30, r.height / 2));
      return { visible: r.height > 0 && res.children.length > 0, atPointInResults: !!atPoint?.closest("#results") };
    });
    check("topbar mode: results render + pill does not cover them", !!topRg && topRg.visible && topRg.atPointInResults, JSON.stringify(topRg));
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures ? `search-pill-browser: ${failures} FAILURE(S)` : "search-pill-browser: all passed");
process.exit(failures ? 1 : 0);


