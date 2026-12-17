

// Real-browser test for the CopyPasta status badges living in the
// instructions section (v0.0.36 item 4).
//
// BEFORE (v0.0.35): the three status badges — "Total Size: …",
// "Disk: … available on …" and the "Live updates on/off" badge —
// lived in #cp-subnav, between the filter and the action buttons,
// so the subnav carried non-action content and could wrap.
// AFTER: they live in the instructions paragraph below the subnav
// (#cp-instructions — the same place other webapp pages put their
// instructions), with the same ids, so copypasta.ts keeps updating
// their values live (size/disk re-fetched on every page load, the
// live badge driven by the SSE stream).
//
// Run: node frontend/tests/copypasta-subnav-info.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cp-subnav-info-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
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
  await page.setViewport({ width: 1440, height: 900 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const subnavText = () => ev(() => document.getElementById("cp-subnav")?.innerText ?? "");
  const instructionsText = () => ev(() => document.getElementById("cp-instructions")?.innerText ?? "");
  const subnavGeom = () => ev(() => {
    const s = document.getElementById("cp-subnav");
    const r = s.getBoundingClientRect();
    const tops = Array.from(s.children).map((c) => Math.round(c.getBoundingClientRect().top));
    return { height: Math.round(r.height * 10) / 10, rows: new Set(tops).size, tops };
  });
  // "Total Size: 31.0 B" -> bytes; "Total Size: 1.2 KB" -> 1228.8.
  const totalSizeBytes = (text) => {
    const m = text.match(/Total Size:\s*([\d.]+)\s*(B|KB|MB|GB|TB)/);
    if (!m) return null;
    const mult = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 }[m[2]];
    return parseFloat(m[1]) * mult;
  };
  const visibleTitles = () => ev(() => Array.from(document.querySelectorAll(".cp-item"))
    .filter((c) => c.style.display !== "none").map((c) => c.dataset.cpTitle || ""));
  // Wait until the instructions carry live values: the disk fetch
  // has landed ("available on") and the SSE stream is connected
  // ("Live updates on"). Without this the badge text could still
  // read "Disk: loading…" / "Live updates: connecting…".
  const waitForLiveBadges = () => page.waitForFunction(
    () => {
      const t = document.getElementById("cp-instructions")?.innerText ?? "";
      return t.includes("available on") && t.includes("Live updates on");
    },
    { timeout: 10000 },
  );
  async function createNote(text) {
    await page.click("#cp-new-btn");
    await page.waitForSelector("#cp-new-modal:not([hidden])", { timeout: 5000 });
    await sleep(500);
    await page.type("#cp-new-content", text);
    await page.keyboard.down("Control");
    await page.keyboard.press("Enter");
    await page.keyboard.up("Control");
    await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
    await sleep(900);
  }

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-new-btn", { timeout: 10000 });
  await sleep(800);

  // (1) The subnav holds none of the three status strings.
  const sub0 = await subnavText();
  check("subnav: no 'Total Size:'", !sub0.includes("Total Size:"), JSON.stringify(sub0));
  check("subnav: no 'Disk:'", !sub0.includes("Disk:"), JSON.stringify(sub0));
  check("subnav: no 'Live updates'", !sub0.includes("Live updates"), JSON.stringify(sub0));

  // (2) The badges still exist (same ids) and live in the
  // instructions section, not the subnav.
  check("badges: all three ids exist", await ev(() => ["cp-size-badge", "cp-disk-badge", "cp-live-badge"].every((id) => !!document.getElementById(id))));
  check("badges: all three are inside #cp-instructions", await ev(() => ["cp-size-badge", "cp-disk-badge", "cp-live-badge"].every((id) => !!document.getElementById(id)?.closest("#cp-instructions"))));
  check("badges: none is inside #cp-subnav", await ev(() => ["cp-size-badge", "cp-disk-badge", "cp-live-badge"].every((id) => !document.getElementById(id)?.closest("#cp-subnav"))));

  // (3) Create two notes, reload for a fresh disk fetch, and the
  // instructions section carries all three values, live.
  for (const text of ["alpha zebra note", "beta mango note"]) await createNote(text);
  check("setup: two notes created", (await visibleTitles()).length === 2, JSON.stringify(await visibleTitles()));
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-new-btn", { timeout: 10000 });
  await waitForLiveBadges();
  const inst2 = await instructionsText();
  check("instructions: contains 'Total Size:'", inst2.includes("Total Size:"), JSON.stringify(inst2));
  check("instructions: total size is non-zero with notes present", (totalSizeBytes(inst2) ?? 0) > 0, JSON.stringify(inst2));
  check("instructions: disk shows free space ('available on')", /Disk: .* available on /.test(inst2), JSON.stringify(inst2));
  check("instructions: live badge reads 'Live updates on'", inst2.includes("Live updates on"), JSON.stringify(inst2));

  // (4) The size value is live: one more note, one more reload,
  // and the total grows.
  const sizeBefore = totalSizeBytes(inst2);
  await createNote("gamma kiwi note");
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#cp-new-btn", { timeout: 10000 });
  await waitForLiveBadges();
  const inst3 = await instructionsText();
  const sizeAfter = totalSizeBytes(inst3);
  check("instructions: total size grows after another note", sizeBefore !== null && sizeAfter !== null && sizeAfter > sizeBefore, `${sizeBefore} -> ${sizeAfter}`);
  check("instructions: live badge still 'on' after reload", inst3.includes("Live updates on"), JSON.stringify(inst3));

  // (5) The subnav is one row at desktop width, like the other
  // webapp subnavs (was 43.4px / 1 row with the badges in it too —
  // the move must not regress it).
  const geom = await subnavGeom();
  check("1440: subnav is exactly one row", geom.rows === 1 && geom.height <= 50, JSON.stringify(geom));

  // (6) The subnav still works: search filters as before.
  await page.click("#cp-search-btn");
  await sleep(400);
  await page.type("#cp-search-input", "mango");
  await sleep(400);
  check("search 'mango': only 'beta mango note' shows", JSON.stringify(await visibleTitles()) === JSON.stringify(["beta mango note"]), JSON.stringify(await visibleTitles()));
  await page.keyboard.press("Escape");
  await sleep(400);
  check("Esc: all three notes back", (await visibleTitles()).length === 3, JSON.stringify(await visibleTitles()));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




