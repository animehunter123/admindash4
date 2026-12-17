
// admindash4 v0.0.51 (item 2) — History descriptions for
// toggles, through the real UI.
//
// Figa pinned items in CopyPasta / Message Board / Widgets
// and the History rows showed "No description for this
// backup (it was taken before descriptions existed)" with
// raw diff lines. Root causes: toggles described only as a
// generic "Edited …", and snapshots nobody stamped (the
// Manage resets, the DNS/DHCP cleaner) kept an empty
// description + a minidiff against the PREVIOUS backup, so
// an earlier pin showed up as an undescribed raw diff.
//
// This suite drives the real pin/protect/favorite buttons
// and then reads Manage > History the way Figa does:
//   1. Board pin + unpin + protect name themselves.
//   2. Widget pin + protect name themselves.
//   3. CopyPasta favorite + protect name themselves.
//   4. No History row anywhere says "No description".
//   5. Every backup manifest on disk carries a description
//      (the stamp-everything guarantee).
//   6. A Manage reset's safety snapshot is described
//      ("Safety snapshot taken before emptying…").
//
// Run: node frontend/tests/v051-history-descriptions.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v051hist-"));
const PORT = 12000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Pre-seed: the shipped seed plus one CopyPasta note (the
// seed ships none) so the favorite/protect buttons exist.
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  seed.copypasta = seed.copypasta ?? {};
  seed.copypasta.items = [
    { id: "cp1", kind: "note", title: "Zqx Note", content: "hello", favorite: false, protected: false, created_at: "2026-12-07T00:00:00Z" },
  ];
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed));
  writeFileSync(join(DATA, "usage-video.mp4"), "");
}
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);

  // --- Message Board: pin, unpin, protect -------------------
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  const pinBtn = '[data-board-action="pin"][data-board-id="welcome1"]';
  await page.waitForSelector(pinBtn);
  await page.click(pinBtn);
  await sleep(700);
  await page.click(pinBtn);
  await sleep(700);
  await page.click('[data-board-action="protect"][data-board-id="welcome1"]');
  await sleep(700);

  // --- Widgets: pin + protect -------------------------------
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  const wPin = 'form[hx-post="/panels/widgets/clock001/pin"] button';
  await page.waitForSelector(wPin);
  await page.click(wPin);
  await sleep(700);
  await page.click('form[hx-post="/panels/widgets/clock001/protect"] button');
  await sleep(700);

  // --- CopyPasta: favorite + protect -------------------------
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-cp-fav="cp1"]');
  await page.click('[data-cp-fav="cp1"]');
  await sleep(700);
  const cpProtect = await page.evaluate(() => {
    const el = document.querySelector('[data-cp-protect="cp1"], [hx-post="/copypasta/cp1/protect"], [data-cp-action="protect"]');
    if (el) { el.click(); return el.outerHTML.slice(0, 120); }
    return null;
  });
  if (!cpProtect) {
    // Fall back to the API the button calls, still through
    // the logged-in browser session.
    await page.evaluate(async () => { await fetch("/copypasta/cp1/protect", { method: "POST" }); });
  }
  await sleep(700);

  // --- History: every toggle names itself --------------------
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  const hist = await page.evaluate(() => document.body.textContent ?? "");
  check("board pin described", hist.includes("Pinned the post “Welcome!”"));
  check("board unpin described", hist.includes("Unpinned the post “Welcome!”"));
  check("board protect described", hist.includes("Protected the post “Welcome!”"));
  check("widget pin described", /Pinned the widget “Server time/.test(hist));
  check("widget protect described", /Protected the widget “Server time/.test(hist));
  check("copypasta favorite described", hist.includes("Marked the CopyPasta item “Zqx Note” as a favorite"));
  check("copypasta protect described", hist.includes("Protected the CopyPasta item “Zqx Note”"));
  check("no 'No description' rows", !hist.includes("No description for this backup"));

  // --- Every manifest on disk is described -------------------
  const backupsDir = join(DATA, "backups");
  const stamps = existsSync(backupsDir) ? readdirSync(backupsDir) : [];
  let undescribed = 0;
  for (const s of stamps) {
    const mf = join(backupsDir, s, "manifest.json");
    if (!existsSync(mf)) continue;
    const m = JSON.parse(readFileSync(mf, "utf8"));
    if (!m.description || !String(m.description).trim()) undescribed++;
  }
  check("every backup manifest carries a description", stamps.length > 0 && undescribed === 0, `${stamps.length} backups, ${undescribed} undescribed`);

  // --- Reset safety snapshot is described ---------------------
  await page.evaluate(async () => {
    await fetch("/admin/reset/empty-trees", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "",
    });
  });
  await sleep(500);
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  const hist2 = await page.evaluate(() => document.body.textContent ?? "");
  check("reset safety snapshot described", hist2.includes("Safety snapshot taken before emptying the bookmark trees"));
  check("still no 'No description' rows after reset", !hist2.includes("No description for this backup"));

  console.log(failures === 0 ? "\nv051-history-descriptions: all passed" : `\nv051-history-descriptions: ${failures} FAILED`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  await sleep(200);
}


