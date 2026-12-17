
// admindash4 v0.0.44 Overhaul B — i18n browser proof.
// The UI language follows the browser's Accept-Language (no manual
// toggle): a ja-JP browser gets Japanese chrome, an en-US browser
// gets English. Expected strings are READ FROM i18n/catalog.json —
// the same catalog the app renders from — so this suite can never
// drift from the shipped translations.
//   - <html lang> stamped by the server per request;
//   - server-rendered pages: home (anon), kanban, Manage;
//   - the styled error page;
//   - a TypeScript-rendered EUConfirm modal (navbar row clone),
//     proving the frontend bundle uses the same catalog + the
//     server-stamped language.
// Run: node frontend/tests/i18n-browser.test.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import puppeteer from "puppeteer-core";

const ROOT = new URL("../..", import.meta.url).pathname;
const CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
const CAT = JSON.parse(readFileSync(join(ROOT, "i18n/catalog.json"), "utf-8"));
const ja = (k) => CAT[k].ja;
const en = (k) => CAT[k].en;
let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

const DATA = mkdtempSync(join(tmpdir(), "ad4-i18n-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const server = spawn(SERVER_BIN, [], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: join(ROOT, "frontend/dist"), DEV: "1" },
  stdio: "ignore",
});
let browser;
try {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + "/"); if (r.ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });

  async function pageWithLang(langHeader, locale) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1600, height: 1000 });
    await page.setExtraHTTPHeaders({ "Accept-Language": langHeader });
    try {
      const client = await page.createCDPSession();
      await client.send("Emulation.setLocaleOverride", { locale });
    } catch { /* header alone is the contract */ }
    return { ctx, page };
  }
  const bodyText = (page) => page.evaluate(() => document.body.innerText);
  // textContent reaches labels inside closed dropdowns/details too
  // (rendered, just not unfolded) — innerText would miss them.
  const allText = (page) => page.evaluate(() => document.body.textContent || "");
  const htmlLang = (page) => page.evaluate(() => document.documentElement.lang);

  // ---------- Japanese ----------
  {
    const { ctx, page } = await pageWithLang("ja-JP,ja;q=0.9", "ja-JP");
    await page.goto(BASE + "/", { waitUntil: "load" });
    check("ja: <html lang=ja> on home", (await htmlLang(page)) === "ja");
    let text = await bodyText(page);
    check("ja: home shows the Japanese Log in label", text.includes(ja("auth.log_in")), ja("auth.log_in"));
    check("ja: home shows the Japanese Theme label", (await allText(page)).includes(ja("chrome.theme")), ja("chrome.theme"));
    // The login LINK specifically is Japanese (the seed board post
    // contains the English words "Log in" as user data — not chrome).
    const loginLink = await page.evaluate(() => document.querySelector('a[href="/login"]')?.textContent || "");
    check("ja: the login link itself is Japanese", loginLink.includes(ja("auth.log_in")) && !loginLink.includes("Log in"), loginLink.trim());

    // Login (the login page itself renders in Japanese too).
    await page.goto(BASE + "/login", { waitUntil: "load" });
    text = await bodyText(page);
    check("ja: login page is Japanese", text.includes(ja("auth.log_in")));
    await page.type('input[name="username"]', "admin");
    await page.type('input[name="password"]', "admin");
    await Promise.all([page.waitForNavigation({ waitUntil: "load" }), page.click('button[type="submit"]')]);

    // Kanban: server-rendered app chrome in Japanese.
    await page.goto(BASE + "/kanban", { waitUntil: "load" });
    text = await bodyText(page);
    check("ja: kanban shows Japanese add-column", text.includes(ja("kanban.add_column").trim()), ja("kanban.add_column"));
    check("ja: kanban shows Japanese new-board", text.includes(ja("kanban.new_board").trim()), ja("kanban.new_board"));

    // Manage: Japanese section headings (panels stream in — wait
    // for the string itself).
    await page.goto(BASE + "/admin/tree", { waitUntil: "load" });
    let manageJa = true;
    try {
      await page.waitForFunction((s) => (document.body.textContent || "").includes(s), { timeout: 6000 }, ja("admin.pages_sections"));
    } catch { manageJa = false; }
    check("ja: Manage shows Japanese Pages & sections", manageJa, ja("admin.pages_sections"));

    // TypeScript-rendered modal: navbar row clone confirm (app.ts).
    await page.goto(BASE + "/", { waitUntil: "load" });
    // v0.0.54 (item 2): parent rows have no cluster any more —
    // hover a LEAF row (its cluster carries the clone button).
    await page.hover(".side-bookmarks-list > li.tree-node:not(.has-sub) > .tree-row");
    // v0.0.52: the row actions live in the hover cluster
    // (portaled outside the row) — wait for it to open,
    // then click the clone button at its centre.
    await page.waitForSelector(".sidenav-actions.open .nav-clone", { timeout: 5000 });
    const clonePt = await page.evaluate(() => {
      const r = document.querySelector(".sidenav-actions.open .nav-clone").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(clonePt.x, clonePt.y, { steps: 6 });
    await page.mouse.click(clonePt.x, clonePt.y);
    await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
    const confirmTitle = await page.evaluate(() => document.getElementById("confirm-title")?.textContent || "");
    check("ja: TS-rendered clone confirm is Japanese", confirmTitle.includes("を複製しますか？"), confirmTitle);
    await page.keyboard.press("Escape");

    // Styled error page in Japanese (a matched route whose handler
    // 404s — unknown paths redirect home by design).
    await page.goto(BASE + "/admin/nodes/definitely-not-a-node/edit", { waitUntil: "load" });
    text = await bodyText(page);
    check("ja: styled 404 shows the Japanese back-home link", text.includes(ja("error.back_home")), ja("error.back_home"));
    check("ja: styled 404 has lang=ja", (await htmlLang(page)) === "ja");
    await ctx.close();
  }

  // ---------- English ----------
  {
    const { ctx, page } = await pageWithLang("en-US,en;q=0.9", "en-US");
    await page.goto(BASE + "/", { waitUntil: "load" });
    check("en: <html lang=en> on home", (await htmlLang(page)) === "en");
    const text = await bodyText(page);
    check("en: home shows English Log in", text.includes(en("auth.log_in")));
    check("en: home does NOT show the Japanese Log in", !text.includes(ja("auth.log_in")));
    await ctx.close();
  }
} catch (e) {
  console.error("ERROR", e);
  failures++;
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "i18n-browser: all passed" : `i18n-browser: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


