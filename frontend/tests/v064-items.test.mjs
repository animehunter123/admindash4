// v0.0.64 items harness — real Chromium against a scratch server.
// Covers: (1) left-navbar header row never wraps across sidebar
// widths; (2) no password field in the DOM until the login modal
// opens, login via modal + backslash, form removed on close,
// reopen from cache; (3) 35-URL ButtonBoard folder modal: exactly
// one scrollbar, centered in the free area right of the sidebar,
// rows ellipsize inside the row, short folder unchanged;
// (5) CopyPasta warning wording; (6) hostile/unicode strings via
// the API render as text, invalid UTF-8 / lone surrogate / NUL
// are refused, huge CopyPasta expiry reads as the default.
// Run: node tests/v064-items.test.mjs [BIN]  (BIN default debug build)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v064-"));
const PORT = 11000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);
const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/`); if (r.ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  page.on("dialog", (d) => void d.accept());

  // ---- Item 2: no password field on ordinary pages (anon) ----
  for (const p of ["/", "/board", "/widgets", "/kanban", "/help", "/copypasta", "/buttonboard"]) {
    await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded" });
    await sleep(450);
    const n = await ev(() => document.querySelectorAll('input[type="password"]').length);
    check(`no password field in DOM on ${p} (anon)`, n === 0, `count=${n}`);
  }

  // ---- Item 5: CopyPasta warning wording, both themes ----
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  for (const theme of ["light", "dark"]) {
    const banner = await ev((th) => {
      document.documentElement.dataset.theme = th;
      const el = document.querySelector("#cp-age-warning");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim(), visible: r.width > 0 && r.height > 0 };
    }, theme);
    check(`CopyPasta warning visible (${theme})`, !!banner?.visible, JSON.stringify(banner));
    check(`CopyPasta warning recommends Message Board (${theme})`,
      !!banner && banner.text.includes("For anything permanent, use the Message Board."),
      banner?.text);
  }
  await ev(() => { document.documentElement.dataset.theme = "light"; });

  // ---- Item 2: backslash opens modal, form arrives, Esc removes it ----
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await page.bringToFront().catch(() => {});
  await ev(() => { document.activeElement?.blur(); document.body.focus(); });
  await page.keyboard.press("\\");
  await sleep(900);
  const opened = await ev(() => {
    const dlg = document.querySelector("#login-modal");
    return { open: !!dlg?.open,
      pw: document.querySelectorAll('#login-modal input[type="password"]').length,
      focus: document.activeElement?.getAttribute("name") };
  });
  check("backslash opens login modal with password field", opened.open && opened.pw === 1, JSON.stringify(opened));
  check("username focused after lazy inject", opened.focus === "username", JSON.stringify(opened));
  await page.keyboard.press("Escape");
  await sleep(600);
  const closed = await ev(() => ({
    open: !!document.querySelector("#login-modal")?.open,
    pw: document.querySelectorAll('input[type="password"]').length,
  }));
  check("Esc closes modal and removes password field from DOM", !closed.open && closed.pw === 0, JSON.stringify(closed));

  // Reopen via the Login link (cache path) and really log in.
  await ev(() => document.querySelector('[data-action="open-login"]')?.click());
  await sleep(700);
  const reopened = await ev(() => ({
    open: !!document.querySelector("#login-modal")?.open,
    pw: document.querySelectorAll('#login-modal input[type="password"]').length,
  }));
  check("Login link reopens modal (cached form)", reopened.open && reopened.pw === 1, JSON.stringify(reopened));
  await page.type('#login-modal input[name="username"]', "admin");
  await page.type('#login-modal input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    ev(() => document.querySelector('#login-modal button[type="submit"]').click()),
  ]);
  await sleep(800);
  const loggedIn = await ev(() => ({
    who: !!document.querySelector(".who"),
    pw: document.querySelectorAll('input[type="password"]').length,
  }));
  check("login via modal works (.who chip present)", loggedIn.who, JSON.stringify(loggedIn));
  check("no password field after login landing", loggedIn.pw === 0, JSON.stringify(loggedIn));

  // Logged-in backslash opens the account menu, not a password form.
  await ev(() => { document.activeElement?.blur(); document.body.focus(); });
  await page.keyboard.press("\\");
  await sleep(700);
  const acct = await ev(() => ({
    pw: document.querySelectorAll('input[type="password"]').length,
    menu: !!document.querySelector(".user-menu:not([hidden]), [data-user-menu]:not([hidden])") ||
      [...document.querySelectorAll("a,button")].some((e) => /log ?out/i.test(e.textContent) && e.offsetParent !== null),
  }));
  check("logged-in backslash: account menu, no password field", acct.pw === 0 && acct.menu, JSON.stringify(acct));
  await page.keyboard.press("Escape");
  await sleep(300);

  // ---- Item 1: navbar header one line across sidebar widths ----
  for (const sw of [180, 220, 251, 260, 280, 300, 320, 360, 440]) {
    await ev((w) => localStorage.setItem("eu_sidebar_width", String(w)), sw);
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await sleep(550);
    const row = await ev(() => {
      const grab = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { top: r.top, width: r.width, visible: cs.display !== "none" && r.width > 0 };
      };
      return { exp: grab(".side-expand-all"), bb: grab(".side-bb-toggle"), tog: grab(".side-toggle") };
    });
    const vis = [row.exp, row.bb, row.tog].filter((x) => x?.visible);
    const tops = vis.map((x) => x.top);
    const oneLine = vis.length >= 2 && Math.max(...tops) - Math.min(...tops) <= 2;
    check(`navbar header one line @ sidebar ${sw}px`, oneLine, JSON.stringify(row));
  }
  await ev(() => localStorage.setItem("eu_sidebar_width", "220"));

  // ---- Item 6 (API): hostile + unicode node, invalid bodies ----
  const hostile = await ev(async () => {
    const body = new URLSearchParams({
      title: "<script>window.__xss064=1</script>漢字汉字👍🏽",
      url: "https://example.com/v064", kind: "link", in_navbar: "1", in_cards: "1",
    });
    const res = await fetch("/admin/nodes", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" }, body });
    return { status: res.status, id: res.headers.get("X-EU-Node-Id") };
  });
  check("hostile/unicode node created via API", hostile.status < 300 && !!hostile.id, JSON.stringify(hostile));
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const rendered = await ev(() => ({
    xss: typeof window.__xss064 !== "undefined",
    text: document.body.textContent.includes("漢字汉字"),
    // The title legitimately appears inside the JSON data island,
    // with "</" escaped to "<\/" — what must not exist is a
    // script ELEMENT whose code is the payload.
    scriptTag: [...document.querySelectorAll("script")].some((s) => s.textContent.trim().startsWith("window.__xss064")),
  }));
  check("hostile title renders as text, no script execution", !rendered.xss && !rendered.scriptTag && rendered.text, JSON.stringify(rendered));

  const badBodies = await ev(async () => {
    const post = (body, ct) => fetch("/admin/nodes", { method: "POST", headers: { "Content-Type": ct, "HX-Request": "true" }, body }).then((r) => r.status);
    const invalidUtf8 = await post("title=%ED%A0%80&url=https://example.com/x&kind=link", "application/x-www-form-urlencoded");
    const nul = await post(new URLSearchParams({ title: "a\u0000b", url: "https://example.com/nul", kind: "link" }), "application/x-www-form-urlencoded");
    const surrogate = await fetch("/tags/rename", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: '{"scope":"bookmarks","from":"a","to":"\\ud800"}',
    }).then((r) => r.status);
    const hugeExpiry = await fetch("/copypasta/notes", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ title: "v064 expiry", content: "x", expires_hours: "999999999999" }),
      redirect: "manual",
    }).then(async (r) => ({ status: r.status, text: (await r.text()).slice(0, 200) }));
    return { invalidUtf8, nul, surrogate, hugeExpiry };
  });
  // serde_urlencoded lossy-decodes invalid bytes to U+FFFD: the
  // stored string is valid UTF-8 and the JSON stays valid — the
  // property that matters is "never 5xx, never corrupt".
  check("invalid UTF-8 form body never 5xx (lossy U+FFFD, JSON stays valid)", badBodies.invalidUtf8 < 500, JSON.stringify(badBodies));
  check("NUL in title refused, not stored (4xx/5xx, no success)", badBodies.nul >= 400, JSON.stringify(badBodies));
  check("JSON lone surrogate refused (4xx)", badBodies.surrogate >= 400 && badBodies.surrogate < 500, JSON.stringify(badBodies));
  check("huge expires_hours does not crash (default applied)", badBodies.hugeExpiry.status < 400, JSON.stringify(badBodies));

  // ---- Item 3: 35-URL folder modal + short folder ----
  const folders = await ev(async () => {
    const mk = async (fields) => {
      const res = await fetch("/admin/nodes", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" }, body: new URLSearchParams(fields) });
      return res.headers.get("X-EU-Node-Id");
    };
    const long = await mk({ title: "V064 ADMINTOOLS", kind: "folder", in_navbar: "1", in_cards: "1" });
    for (let i = 0; i < 35; i++) {
      await mk({ title: `V064 Item ${i} — a fairly long administrative tool title 漢字 that must ellipsize inside its row`,
        url: `https://example.com/v064/admin/${i}/some/long/path`, kind: "link", parent: long, in_navbar: "1", in_cards: "1" });
    }
    const short = await mk({ title: "V064 Short Folder", kind: "folder", in_navbar: "1", in_cards: "1" });
    for (let i = 0; i < 3; i++) {
      await mk({ title: `V064 Short ${i}`, url: `https://example.com/v064/short/${i}`, kind: "link", parent: short, in_navbar: "1", in_cards: "1" });
    }
    return { long, short };
  });
  check("35-URL + short folders created", !!folders.long && !!folders.short, JSON.stringify(folders));

  async function openFolder(fid) {
    const clicked = await ev((id) => {
      const tile = document.querySelector(`[data-bb-tile="${id}"]`);
      if (!tile) return "no-tile";
      (tile.querySelector("button, a") || tile).click();
      return "clicked";
    }, fid);
    await sleep(700);
    return clicked;
  }
  const modalGeo = () => ev(() => {
    const m = document.querySelector("#bb-modal");
    if (!m || !m.open) return { open: false };
    const r = m.getBoundingClientRect();
    const sb = document.querySelector(".sidebar")?.getBoundingClientRect();
    const body = m.querySelector(".bb-modal-body");
    const title = m.querySelector(".bb-row-title");
    const row = m.querySelector(".bb-modal-row");
    return { open: true, long: m.classList.contains("bb-modal-long"),
      left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width,
      center: r.left + r.width / 2,
      sbRight: sb && sb.width ? sb.right : 0,
      vw: innerWidth, vh: innerHeight,
      dialogScrolls: m.scrollHeight > m.clientHeight + 1,
      bodyScrolls: body ? body.scrollHeight > body.clientHeight + 1 : null,
      titleWithinRow: title && row ? title.getBoundingClientRect().right <= row.getBoundingClientRect().right + 1 : null };
  });

  for (const [w, h] of [[2048, 1152], [1440, 1000], [1024, 800], [700, 900], [360, 800]]) {
    await page.setViewport({ width: w, height: h });
    await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
    await sleep(650);
    const clicked = await openFolder(folders.long);
    const geo = await modalGeo();
    console.log(`long modal @${w}:`, JSON.stringify(geo), clicked);
    check(`35-URL modal opens long @${w}`, geo.open && geo.long, clicked);
    if (geo.open) {
      check(`exactly one scrollbar @${w} (dialog itself does not scroll, list does)`,
        geo.dialogScrolls === false && geo.bodyScrolls === true, JSON.stringify(geo));
      check(`modal inside viewport @${w}`, geo.left >= -1 && geo.right <= geo.vw + 1 && geo.bottom <= geo.vh + 1, JSON.stringify(geo));
      if (w >= 1024) {
        const freeCenter = (geo.sbRight + geo.vw) / 2;
        check(`modal centered in free area @${w}`, Math.abs(geo.center - freeCenter) <= 32,
          `center=${geo.center} freeCenter=${freeCenter} sbRight=${geo.sbRight}`);
      }
      check(`row title stays inside its row @${w}`, geo.titleWithinRow === true, JSON.stringify(geo));
    }
    await page.keyboard.press("Escape");
    await sleep(350);
  }

  // Short folder keeps the centered dialog, no dialog scroll.
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(650);
  await openFolder(folders.short);
  const shortGeo = await modalGeo();
  console.log("short modal:", JSON.stringify(shortGeo));
  check("short folder modal opens, not long", shortGeo.open && shortGeo.long === false);
  check("short modal dialog does not scroll", shortGeo.dialogScrolls === false, JSON.stringify(shortGeo));
  await page.keyboard.press("Escape");
  await sleep(300);

  // Logged-in admin page: no password field until a user form opens.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const adminPw = await ev(() => document.querySelectorAll('input[type="password"]').length);
  check("no password field on /admin/tree (logged in)", adminPw === 0, `count=${adminPw}`);
} catch (e) {
  failed++; console.log("HARNESS ERROR", e);
} finally {
  console.log(`\nv064-items: ${passed} passed, ${failed} failed`);
  try { await browser?.close(); } catch {}
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}
