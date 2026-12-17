
// v0.0.52 (item 1) — the app-page visibility sentence.
//
// Figa's report: the Widgets page showed "Widgets are not
// shown in the navbar to visitors right now — only logged-in
// users see the link." ABOVE the heading, and the wording
// mentioned only the navbar although visibility is the 2×2
// grid (Homepage × Navbar). The fix: one shared renderer
// (layout::vis_banner) placed BELOW each page's heading (the
// RemoteShell spot), wording accurate to BOTH logged-out
// slots; fully public → no notice (the old convention).
//
// This suite drives the REAL Manage "Pages & sections" form
// for the four logged-out combos on Widgets + RemoteShell
// and asserts the sentence text + DOM order below the
// heading, then spot-checks the other four banner pages
// (Board, Kanban, CopyPasta, Links) in the both-off and
// homepage-only states. Anonymous and non-editor views must
// never see the notice.
//
// Run: node frontend/tests/v052-visibility-banner.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v052-vis-"));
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

const TEXT = {
  homeOnly: (n) => `${n} is shown on the homepage to visitors, but not in the navbar — only logged-in users see the navbar link. Change it from “Pages & sections” on /admin/tree.`,
  navbarOnly: (n) => `${n} is shown in the navbar to visitors, but not on the homepage. Change it from “Pages & sections” on /admin/tree.`,
  hidden: (n) => `${n} is not shown to visitors — only logged-in users see it. Change it from “Pages & sections” on /admin/tree.`,
};

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });

  async function login(user, pass) {
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
      const form = await page.waitForSelector('input[name="username"]', { timeout: 8000 }).catch(() => null);
      if (!form) continue;
      await page.type('input[name="username"]', user);
      await page.type('input[name="password"]', pass);
      await Promise.all([
        page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
        page.click('button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press("Enter")),
      ]);
      await sleep(500);
      // The right user, not just any session (a stale admin
      // session would also show a user menu).
      const who = await page.evaluate(() => document.querySelector(".side-user .who, .user-menu .who")?.textContent?.trim() ?? "");
      if (who === user) return;
    }
    throw new Error(`login failed for ${user}`);
  }
  // /logout is POST-only; a GET silently keeps the session.
  async function logout() {
    await page.evaluate(() => fetch("/logout", { method: "POST" }).then(() => {}).catch(() => {}));
    // The logout can race a page-initiated reload (ERR_ABORTED);
    // one retry settles it.
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" })
      .catch(async () => { await sleep(600); await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); });
    await sleep(400);
  }
  await login("admin", "admin");

  // Set one app's four boxes through the REAL Manage form
  // (real checkbox clicks; logged-in slots stay on so the
  // editor can always reach the page). Clicks go through
  // scroll-to-centre + mouse.click: puppeteer's page.click
  // scrolls minimally, which parks the submit button at the
  // viewport's bottom edge where the click is eaten (found
  // by probe — no POST fired). The save is proven by
  // polling the data file, not by sleeping.
  const { readFileSync } = await import("node:fs");
  const appVis = (id) => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8")).apps.find((a) => a.id === id)?.visibility;
  async function clickCentred(sel) {
    const pt = await page.evaluate((s) => {
      const el = document.querySelector(s);
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    await sleep(120);
    await page.mouse.click(pt.x, pt.y);
  }
  async function setVis(app, ha, na) {
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#manage-apps-form", { timeout: 10000 });
    await sleep(400);
    const want = {
      [`vis_${app}_homepage_anon`]: ha,
      [`vis_${app}_homepage_user`]: true,
      [`vis_${app}_navbar_anon`]: na,
      [`vis_${app}_navbar_user`]: true,
    };
    for (const [name, on] of Object.entries(want)) {
      const sel = `#manage-apps-form input[name="${name}"]`;
      for (let attempt = 0; attempt < 4; attempt++) {
        const is = await page.$eval(sel, (el) => el.checked);
        if (is === on) break;
        await clickCentred(sel);
        await sleep(150);
      }
    }
    await clickCentred('#manage-apps-form button[type="submit"]');
    const wantVis = { homepage_anon: ha, homepage_user: true, navbar_anon: na, navbar_logged_in: true };
    for (let i = 0; i < 50; i++) {
      if (JSON.stringify(appVis(app)) === JSON.stringify(wantVis)) break;
      await sleep(200);
    }
    check(`setVis ${app} (${ha ? "home" : "no-home"}, ${na ? "nav" : "no-nav"}) saved`, JSON.stringify(appVis(app)) === JSON.stringify(wantVis), JSON.stringify(appVis(app)));
    await sleep(400);
  }

  // The banner state on a page: text (or null), and whether
  // it sits below the page heading in DOM order + geometry.
  async function bannerState(path, headingSel) {
    // domcontentloaded, not networkidle0: CopyPasta holds an
    // SSE stream open, so the network never idles there.
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(headingSel, { timeout: 10000 }).catch(() => {});
    await sleep(400);
    return page.evaluate((hs) => {
      const banner = document.querySelector("main .banner");
      const heading = document.querySelector(hs);
      if (!banner) return { text: null, below: false, heading: heading?.textContent?.trim() ?? null };
      const below = heading
        ? (heading.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
          && banner.getBoundingClientRect().top >= heading.getBoundingClientRect().top
        : false;
      return { text: banner.textContent.trim(), below, heading: heading?.textContent?.trim() ?? null };
    }, headingSel);
  }

  const PAGES = [
    { app: "widgets", path: "/widgets", name: "Widgets", heading: "#panel-widgets .panel-head h2" },
    { app: "remoteshell", path: "/remoteshell", name: "RemoteShell", heading: ".rs-subnav h1" },
  ];
  const COMBOS = [
    { label: "both on", ha: true, na: true, want: null },
    { label: "homepage only", ha: true, na: false, want: "homeOnly" },
    { label: "navbar only", ha: false, na: true, want: "navbarOnly" },
    { label: "both off", ha: false, na: false, want: "hidden" },
  ];
  for (const p of PAGES) {
    for (const c of COMBOS) {
      await setVis(p.app, c.ha, c.na);
      const st = await bannerState(p.path, p.heading);
      if (c.want === null) {
        check(`${p.name} [${c.label}]: no banner when fully public`, st.text === null, JSON.stringify(st));
      } else {
        check(`${p.name} [${c.label}]: banner text matches the state`, st.text === TEXT[c.want](p.name), st.text ?? "(none)");
        check(`${p.name} [${c.label}]: banner sits below the heading`, st.below === true, JSON.stringify(st));
      }
    }
  }

  // Spot-check the other four banner pages (both-off +
  // homepage-only), same wording + placement rules.
  const SPOT = [
    { app: "board", path: "/board", name: "Message Board", heading: "#panel-board .panel-head h2" },
    { app: "kanban", path: "/kanban", name: "Kanban", heading: "main .panel-head h1" },
    { app: "copypasta", path: "/copypasta", name: "CopyPasta", heading: "#cp-title" },
    { app: "links", path: "/links", name: "Links", heading: "#panel-links .panel-head h2" },
  ];
  for (const p of SPOT) {
    await setVis(p.app, false, false);
    let st = await bannerState(p.path, p.heading);
    check(`${p.name} [both off]: banner text`, st.text === TEXT.hidden(p.name), st.text ?? "(none)");
    check(`${p.name} [both off]: below heading`, st.below === true, JSON.stringify(st));
    await setVis(p.app, true, false);
    st = await bannerState(p.path, p.heading);
    check(`${p.name} [homepage only]: banner text`, st.text === TEXT.homeOnly(p.name), st.text ?? "(none)");
    check(`${p.name} [homepage only]: below heading`, st.below === true, JSON.stringify(st));
  }

  // A non-editor (sas, power since v0.0.74) never sees the
  // notice; neither does editor any more — power is widgets
  // read-only by default, and the banner is for writers.
  await setVis("widgets", false, true);
  await logout();
  await login("sas", "operator");
  let st = await bannerState("/widgets", "#panel-widgets .panel-head h2");
  check("sas (power, widgets RO): no banner", st.text === null, JSON.stringify(st));
  await logout();
  await login("editor", "editor");
  st = await bannerState("/widgets", "#panel-widgets .panel-head h2");
  check("editor (power, widgets RO since v0.0.74): no banner", st.text === null, st.text ?? "(none)");

  // Anonymous: reachable in the navbar-only state, no banner.
  await logout();
  st = await bannerState("/widgets", "#panel-widgets .panel-head h2");
  check("anonymous: page reachable, no banner", st.text === null && st.heading === "Widgets", JSON.stringify(st));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


