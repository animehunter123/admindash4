// v0.0.60 — item 5 end to end, in a real Chromium (puppeteer).
// The CopyPasta age-off warning: BOLD RED, at the top of the
// page, for everyone (logged in and anonymous, no toggle, no
// collapse). The rule it states is the real one from
// backend/src/apps/copypasta/mod.rs: EXPIRATION_DAYS = 14 by
// default (Never / 1 / 7 / 14 / 30 days at creation), favorites
// never expire. The sweep-unlink behaviour (expired file bytes
// actually removed from disk) is covered by the cargo test
// clean_expired_unlinks_expired_file_bytes, not here — this
// harness checks what the user SEES: the warning, its colour
// and weight, its position, and the layout at 1440px and 360px
// in both themes.
//
// Run: node frontend/tests/v060-items.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v060-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
function startServer(port, data) {
  return spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: data, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
async function waitForServer(base) {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${base}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error(`server did not come up: ${base}`);
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

function parseRgb(s) {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(s || "");
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
// "Red" in every theme: the --bad reds are #ff6b6b (dark),
// #d63b3b (light), #fb7185 (ocean), #f87171, #dc2626 — all
// clearly red-dominant, never a grey or the body text colour.
function isRed(rgb) {
  return rgb !== null && rgb[0] >= 150 && rgb[0] - rgb[1] >= 40 && rgb[0] - rgb[2] >= 40;
}

let browser;
let server = startServer(PORT, DATA);
try {
  await waitForServer(BASE);
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch({ headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  page.on("dialog", (d) => void d.accept());
  async function login(p, user = "admin", pass = "admin") {
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', user);
    await p.type('input[name="password"]', pass);
    await Promise.all([
      p.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
      p.click('button[type="submit"]').catch(() => p.keyboard.press("Enter")),
    ]);
    for (let i = 0; i < 30; i++) {
      try { if (await p.evaluate(() => !!document.querySelector(".who"))) return; } catch { /* mid-navigation */ }
      await sleep(250);
    }
  }
  async function setTheme(p, theme) {
    await p.evaluate((t) => { document.cookie = `eu_theme=${t}; path=/`; }, theme);
    await p.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#cp-age-warning", { timeout: 10000 });
    await sleep(600);
  }
  // Everything the eye needs to judge the warning, in one read.
  async function warnState(p) {
    return p.evaluate(() => {
      const el = document.querySelector("#cp-age-warning");
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const firstCard = document.querySelector(".cp-item");
      const cr = firstCard ? firstCard.getBoundingClientRect() : null;
      return {
        text: (el.textContent || "").trim(),
        visible: r.height > 0 && r.width > 0 && cs.display !== "none" && cs.visibility !== "hidden" && el.offsetParent !== null,
        fontWeight: Number(cs.fontWeight),
        color: cs.color,
        backgroundColor: cs.backgroundColor,
        borderColor: cs.borderColor,
        borderWidth: cs.borderWidth,
        top: Math.round(r.top + window.scrollY),
        aboveFirstCard: cr === null ? true : r.bottom <= cr.top,
        role: el.getAttribute("role"),
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
  }

  await login(page);

  // ================= Dark theme, 1440px (logged in) =================
  await page.setViewport({ width: 1440, height: 1000 });
  await setTheme(page, "dark");
  let w = await warnState(page);
  check("item5: warning exists on /copypasta (dark, logged in)", w !== null, JSON.stringify(w));
  check("item5: warning is visible (not hidden/collapsed)", w !== null && w.visible === true, JSON.stringify(w));
  check("item5: warning states the real rule (14 days, favorited, attachments)", w !== null
    && /WARNING/.test(w.text) && /14 days/.test(w.text) && /favorit/i.test(w.text) && /attach/i.test(w.text),
    JSON.stringify(w?.text));
  check("item5: warning is BOLD (font-weight 800)", w !== null && w.fontWeight >= 700, `fontWeight=${w?.fontWeight}`);
  check("item5: warning text is RED (dark theme)", w !== null && isRed(parseRgb(w.color)), `color=${w?.color}`);
  check("item5: warning has a red border (not plain text)", w !== null && isRed(parseRgb(w.borderColor)) && parseFloat(w.borderWidth) >= 1, `border=${w?.borderColor} ${w?.borderWidth}`);
  check("item5: warning is at the top, above the cards", w !== null && w.aboveFirstCard === true && w.top < 800, `top=${w?.top}`);
  check("item5: no horizontal overflow at 1440px", w !== null && w.overflowX === false);
  check("item5: warning is a role=alert live region", w !== null && w.role === "alert", `role=${w?.role}`);

  // ================= Dark theme, 360px =================
  await page.setViewport({ width: 360, height: 800 });
  await sleep(600);
  w = await warnState(page);
  check("item5: warning still visible at 360px (dark)", w !== null && w.visible === true, JSON.stringify(w));
  check("item5: warning still BOLD RED at 360px", w !== null && w.fontWeight >= 700 && isRed(parseRgb(w.color)), `fontWeight=${w?.fontWeight} color=${w?.color}`);
  check("item5: no horizontal overflow at 360px", w !== null && w.overflowX === false);
  await page.setViewport({ width: 1440, height: 1000 });
  await sleep(400);

  // ================= Light theme, 1440px =================
  await setTheme(page, "light");
  w = await warnState(page);
  check("item5: warning exists in light theme", w !== null, JSON.stringify(w));
  check("item5: warning is BOLD RED in light theme", w !== null && w.visible === true && w.fontWeight >= 700 && isRed(parseRgb(w.color)), `fontWeight=${w?.fontWeight} color=${w?.color}`);
  check("item5: warning readable in light theme (text differs from its background)", w !== null && w.color !== w.backgroundColor, `color=${w?.color} bg=${w?.backgroundColor}`);
  check("item5: warning at the top in light theme", w !== null && w.aboveFirstCard === true, `top=${w?.top}`);
  check("item5: no horizontal overflow in light theme", w !== null && w.overflowX === false);

  // ================= Anonymous visitors see it too =================
  // A fresh browser CONTEXT: pages in the default context share
  // the admin session (cookies + localStorage), so a plain
  // newPage() would still be logged in as admin here.
  const anonCtx = await browser.createBrowserContext();
  const anon = await anonCtx.newPage();
  anon.on("dialog", (d) => void d.accept());
  await anon.setViewport({ width: 1440, height: 1000 });
  await anon.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await anon.waitForSelector("#cp-age-warning", { timeout: 10000 });
  await sleep(600);
  const anonW = await warnState(anon);
  check("item5: anonymous visitors see the warning", anonW !== null && anonW.visible === true, JSON.stringify(anonW));
  check("item5: anonymous warning is the same BOLD RED text", anonW !== null && anonW.fontWeight >= 700 && isRed(parseRgb(anonW.color)) && /14 days/.test(anonW.text), `fontWeight=${anonW?.fontWeight} color=${anonW?.color}`);
  await anon.setViewport({ width: 360, height: 800 });
  await sleep(600);
  const anonW360 = await warnState(anon);
  check("item5: anonymous warning visible at 360px, no overflow", anonW360 !== null && anonW360.visible === true && anonW360.overflowX === false, JSON.stringify(anonW360));
  await anonCtx.close();

  // ================= The page still works around it =================
  // A fresh seed has NO cards at all (the empty state is by
  // design), so create one through the API first, then prove it
  // renders below the warning.
  await page.evaluate(async () => {
    const fd = new URLSearchParams();
    fd.set("title", "V060 harness note");
    fd.set("content", "still renders below the warning");
    fd.set("language", "plaintext");
    fd.set("expires_hours", "0");
    await fetch("/copypasta/notes", { method: "POST", body: fd });
  });
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 15000 });
  await sleep(500);
  const cardBelow = await page.evaluate(() => {
    const warn = document.querySelector("#cp-age-warning");
    const card = document.querySelector(".cp-item");
    if (!warn || !card) return false;
    return warn.getBoundingClientRect().bottom <= card.getBoundingClientRect().top;
  });
  const pageOk = await page.evaluate(() => ({
    hasCards: document.querySelectorAll(".cp-item").length > 0,
    hasNewBtn: !!document.querySelector("#cp-new-btn"),
    subnavVisible: (() => { const s = document.querySelector(".cp-subnav"); if (!s) return false; const r = s.getBoundingClientRect(); return r.height > 0; })(),
  }));
  check("item5: a card renders below the warning (not under it)", pageOk.hasCards === true && pageOk.hasNewBtn === true && cardBelow === true, JSON.stringify({ ...pageOk, cardBelow }));
  check("item5: subnav still visible above the warning", pageOk.subnavVisible === true, JSON.stringify(pageOk));
} catch (e) {
  failed++;
  console.log(`FAIL harness error: ${e?.stack || e}`);
} finally {
  try { if (browser) await browser.close(); } catch {}
  try { if (server) server.kill(); } catch {}
  try { rmSync(DATA, { recursive: true, force: true }); } catch {}
  try { rmSync(BIN_DIR, { recursive: true, force: true }); } catch {}
}
console.log(`\nv060-items: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
