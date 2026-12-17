

// Real-browser test for the Links duplicate banner (v0.0.34 §5).
//
// THE BUG: logged in as admin, /links showed the sentence, then
// the h1, then the sentence again — the banner rendered in TWO
// places (backend/src/pages.rs links_page AND
// backend/src/apps/links/mod.rs render_panel). The pages.rs copy
// is removed; the panel's copy (under the "Links" heading) is
// kept. Harness: the sentence appears exactly once on /links,
// after the heading.
//
// v0.0.52 (item 1): the sentence itself is now the shared
// 2×2-accurate vis_banner wording. The seed's Links app has
// BOTH visitor slots off, so the expected copy is the
// both-off variant below; the once-and-after-heading intent
// of this suite is unchanged.
//
// Run: node frontend/tests/links-banner-once.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-links-once-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SENTENCE = "Links is not shown to visitors — only logged-in users see it.";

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

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  await page.goto(`${BASE}/links`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  const found = await ev((sentence) => {
    const banners = Array.from(document.querySelectorAll(".banner"))
      .map((b) => b.textContent || "").filter((t) => t.includes(sentence));
    const heading = document.querySelector("#panel-links h2, #panel-links h1");
    const headingTop = heading?.getBoundingClientRect().top ?? -1;
    const bannerTop = document.querySelector(".banner")?.getBoundingClientRect().top ?? -1;
    return { count: banners.length, text: banners[0] || "", headingTop, bannerTop, headingText: heading?.textContent || "" };
  }, SENTENCE);
  check("links: the sentence appears exactly once", found.count === 1, `count=${found.count}`);
  check("links: the copy is the both-off vis_banner wording", found.text.includes(SENTENCE) && found.text.includes("Change it from “Pages & sections” on /admin/tree."), found.text);
  check("links: the sentence sits after the heading (not before it)", found.bannerTop > found.headingTop && found.headingText === "Links", JSON.stringify(found));
  // The home page does NOT render the Links panel at all (the
  // seed's links homepage flag is off), so there is nothing to
  // double there — assert that instead of a panel count.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  check("home: no Links panel on home (homepage flag off in the seed)", await ev(() => !document.getElementById("panel-links")));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




