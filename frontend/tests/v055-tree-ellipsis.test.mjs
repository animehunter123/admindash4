// v0.0.55 (item 9) — Manage > Trees long column.
//
// Photo 4 (Lock): a long URL rendered one character per line
// in a very tall narrow column. The mechanism: .tree.meta
// was `flex: 1` (basis 0%), so it only got whatever was left
// after the title took its full content width — ~56px at
// Lock's width — and .tree.meta code had overflow-wrap:
// anywhere, so the URL broke anywhere down to one character.
// The fix: the title truncates with an ellipsis (flex basis
// 10rem, min-width: 0), the meta claims a 16rem basis up
// front, and the URL truncates with an ellipsis too
// (white-space: nowrap) — the full values stay reachable on
// the title attributes.
//
// This suite drives the real UI, as an admin, at 1440px and
// at 1142px with the sidebar dragged to 373px (the photo's
// conditions), on the SEEDED long-title item and on a
// lengthened 120-character URL (data file edited, server
// restarted):
//   * the row stays a normal height (<= 64px);
//   * the URL code is truncated (scrollWidth > clientWidth
//     with text-overflow: ellipsis) — never wrapped over
//     many lines;
//   * the full title and URL are on the title attributes.
//   * the title itself truncates rather than claiming the
//     whole row.
//
// Run: node frontend/tests/v055-tree-ellipsis.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v055-ellipsis-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
function startServer() {
  return spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${BASE}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
let server = startServer();
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);

  const measureLongRow = () => ev(() => {
    const rows = Array.from(document.querySelectorAll("#manage-tree .tree .row"));
    const row = rows.find((r) => r.textContent.includes("A very long menu title"));
    if (!row) return null;
    const title = row.querySelector("span.title");
    const code = row.querySelector(".meta code");
    const meta = row.querySelector(".meta");
    const cs = (el) => el ? getComputedStyle(el) : null;
    return {
      rowH: Math.round(row.getBoundingClientRect().height),
      titleW: title ? Math.round(title.getBoundingClientRect().width) : -1,
      titleTruncated: title ? title.scrollWidth > title.clientWidth + 1 : false,
      titleEllipsis: cs(title)?.textOverflow === "ellipsis",
      titleAttr: title?.getAttribute("title") ?? "",
      metaW: meta ? Math.round(meta.getBoundingClientRect().width) : -1,
      codeH: code ? Math.round(code.getBoundingClientRect().height) : -1,
      codeTruncated: code ? code.scrollWidth > code.clientWidth + 1 : false,
      codeEllipsis: cs(code)?.textOverflow === "ellipsis",
      codeWhiteSpace: cs(code)?.whiteSpace ?? "",
      codeAttr: code?.getAttribute("title") ?? "",
      codeText: code?.textContent ?? "",
    };
  });

  // --- Seeded item, 1440px ---------------------------------
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const wide = await measureLongRow();
  check("seeded long row exists", !!wide, JSON.stringify(wide));
  check("1440px: row stays a normal height", !!wide && wide.rowH <= 64, JSON.stringify(wide));
  check("1440px: full title reachable on the title attribute", !!wide && wide.titleAttr.includes("A very long menu title"), JSON.stringify(wide));
  check("1440px: full URL reachable on the code title attribute", !!wide && wide.codeAttr === wide.codeText && wide.codeAttr.length > 0, JSON.stringify(wide));

  // --- Seeded item, 1142px + sidebar 373 (photo) -----------
  await page.setViewport({ width: 1142, height: 1000 });
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("eu_sidebar_width", "373"); } catch {} });
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const narrow = await measureLongRow();
  check("1142px sidebar 373: row stays a normal height", !!narrow && narrow.rowH <= 64, JSON.stringify(narrow));
  check("1142px sidebar 373: URL does not wrap over many lines", !!narrow && narrow.codeH <= 24, JSON.stringify(narrow));
  check("1142px sidebar 373: URL truncates with ellipsis", !!narrow && narrow.codeEllipsis && narrow.codeWhiteSpace === "nowrap", JSON.stringify(narrow));
  check("1142px sidebar 373: title truncates with ellipsis", !!narrow && narrow.titleEllipsis, JSON.stringify(narrow));

  // --- A 120-character URL, same conditions ---------------
  server.kill();
  await sleep(500);
  const dataFile = join(DATA, "admindash4.json");
  const data = JSON.parse(readFileSync(dataFile, "utf8"));
  const findNode = (nodes) => {
    for (const n of nodes || []) {
      if (n.title && n.title.includes("A very long menu title")) return n;
      const hit = findNode(n.children);
      if (hit) return hit;
    }
    return null;
  };
  const node = findNode(data.tree.nodes);
  check("the seeded long-title node exists in the data file", !!node);
  if (node) {
    node.url = "https://example.com/" + "very-long-path-segment/".repeat(5) + "end";
    writeFileSync(dataFile, JSON.stringify(data));
  }
  server = startServer();
  await waitForServer();
  // A restart drops the login session, so log in again.
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
  ]);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const long = await measureLongRow();
  check("120-char URL: row stays a normal height", !!long && long.rowH <= 64, JSON.stringify(long));
  check("120-char URL: URL does not wrap over many lines", !!long && long.codeH <= 24, JSON.stringify(long));
  check("120-char URL: URL truncates with ellipsis", !!long && long.codeEllipsis && long.codeTruncated, JSON.stringify(long));
  check("120-char URL: full URL reachable on the title attribute", !!long && long.codeAttr.length > 100, JSON.stringify(long));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(failed === 0 ? `PASS (${passed} checks)` : `FAIL (${failed} of ${passed + failed} checks failed)`);
process.exit(failed === 0 ? 0 : 1);
