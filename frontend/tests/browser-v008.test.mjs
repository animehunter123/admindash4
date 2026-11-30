// admindash4 v0.0.8 browser checks — real Chromium via Puppeteer.
// 1. Brand active: no underline (no box-shadow, no text-decoration) on home, top + left.
// 2. Top-mode search at the right: search slot hugs Login at 1440px, bar one row;
//    empty slot on /admin/tree is still a spacer (:empty matches, Login at right edge);
//    live switch left->top on home keeps the slot fixed-width (not a flex share).
// 3. Hidden-from-visitors: no "hidden" pill in either nav when logged in;
//    RemoteShell link is .nav-hidden, muted, titled "Hidden from visitors", in both themes.
// Usage: node frontend/tests/browser-v008.test.mjs  (from the project root)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT = 9997;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-browser-v008-"));
fs.copyFileSync(path.join(ROOT, "backend/seed/admindash4.json"), path.join(DATA, "admindash4.json"));
// v0.0.24 harness repair: the suite's baseline (no
// ad4_nav_position override) meant "site default = top" when it
// was written; the site default became "left" in v0.0.15. Set
// the baseline explicitly; the per-section localStorage flips
// are unchanged.
{
  const d0 = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
  d0.site.navbar_position = "top";
  fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d0));
}

let failures = [];
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures.push(name);
}

function startServer() {
  return spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
    stdio: "ignore",
  });
}

const server = startServer();
await new Promise((r) => setTimeout(r, 1500));
// This VM's default puppeteer launch goes through the
// hatch-chromium-sandbox wrapper, whose Chromium has no network and
// cannot reach a localhost server (ERR_CONNECTION_REFUSED). The
// real Chrome binary from the puppeteer cache reaches it fine, so
// prefer it and fall back to the default launch elsewhere.
const REAL_CHROME = path.join(
  os.homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = fs.existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
const browser = await puppeteer.launch(launchOpts);
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // --- 1+2. Home, top mode, anonymous: brand underline + search position.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.removeItem("ad4_nav_position"));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const homeTop = await page.evaluate(() => {
    const cs = (el) => getComputedStyle(el);
    const brand = document.querySelector("header.topbar a.brand");
    const slot = document.getElementById("topbar-search-slot");
    const login = document.querySelector('header.topbar a[href="/login"]');
    const bar = document.querySelector("header.topbar");
    const sr = slot?.getBoundingClientRect();
    const lr = login?.getBoundingClientRect();
    const br = bar?.getBoundingClientRect();
    return {
      brandActive: brand?.classList.contains("active"),
      brandTextDecoration: brand ? cs(brand).textDecorationLine : null,
      brandBoxShadow: brand ? cs(brand).boxShadow : null,
      brandBg: brand ? cs(brand).backgroundColor : null,
      slotRight: sr?.right ?? 0, slotWidth: sr?.width ?? 0,
      loginLeft: lr?.left ?? 0, loginRight: lr?.right ?? 0,
      barRight: br?.right ?? 0, barHeight: br?.height ?? 0,
      gapSlotToLogin: (lr?.left ?? 0) - (sr?.right ?? 0),
      // v0.0.24: the Theme control joined the top bar in v0.0.20
      // and is now the slot's immediate neighbour — the "hug"
      // invariant is about the NEXT control, whoever it is.
      gapSlotToNext: (() => { const n = document.querySelector("header.topbar .nav-theme") ?? login; const nr = n?.getBoundingClientRect(); return (nr?.left ?? 0) - (sr?.right ?? 0); })(),
      gapLoginToBarEdge: (br?.right ?? 0) - (lr?.right ?? 0),
    };
  });
  check("brand: active on home", homeTop.brandActive, JSON.stringify(homeTop));
  check("brand: no text-decoration underline", homeTop.brandTextDecoration === "none", `decoration=${homeTop.brandTextDecoration}`);
  check("brand: no accent box-shadow underline", homeTop.brandBoxShadow === "none", `shadow=${homeTop.brandBoxShadow}`);
  check("brand: keeps soft tint background", homeTop.brandBg !== "rgba(0, 0, 0, 0)" && homeTop.brandBg !== "transparent", `bg=${homeTop.brandBg}`);
  check("search: slot hugs the next control (gap <= 20px)", homeTop.gapSlotToNext >= 0 && homeTop.gapSlotToNext <= 20, `gap=${homeTop.gapSlotToNext.toFixed(1)} slotW=${homeTop.slotWidth.toFixed(1)}`);
  check("search: slot fixed width (<= 380px)", homeTop.slotWidth <= 380, `slotW=${homeTop.slotWidth.toFixed(1)}`);
  check("search: Login at bar right edge (gap <= 20px)", homeTop.gapLoginToBarEdge >= 0 && homeTop.gapLoginToBarEdge <= 20, `gap=${homeTop.gapLoginToBarEdge.toFixed(1)}`);
  check("top bar: one row (<= 72px)", homeTop.barHeight <= 72, `height=${homeTop.barHeight}`);

  // --- 1b. Left mode: sidebar brand, no underline either.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const leftBrand = await page.evaluate(() => {
    const brand = document.querySelector(".side-head a.brand");
    if (!brand) return null;
    const cs = getComputedStyle(brand);
    return { active: brand.classList.contains("active"), decoration: cs.textDecorationLine, shadow: cs.boxShadow, bg: cs.backgroundColor };
  });
  check("left brand: active, no underline, no shadow, tinted", !!leftBrand && leftBrand.active && leftBrand.decoration === "none" && leftBrand.shadow === "none" && leftBrand.bg !== "rgba(0, 0, 0, 0)", JSON.stringify(leftBrand));

  // --- 3. Log in as admin; check hidden treatment in both navs, both themes.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.click('button[type="submit"]'), page.waitForNavigation({ waitUntil: "networkidle0" })]);

  async function navHiddenState() {
    return await page.evaluate(() => {
      const navHtml = (document.querySelector("header.topbar")?.outerHTML ?? "") + (document.querySelector("#sidebar")?.outerHTML ?? "");
      const rs = document.querySelector('a[href="/remoteshell"]');
      const cs = rs ? getComputedStyle(rs) : null;
      const icon = rs?.querySelector(".ic");
      const muted = getComputedStyle(document.documentElement).getPropertyValue("--muted").trim();
      return {
        navHasHiddenBadge: navHtml.includes("hidden-badge"),
        navHasHiddenText: />hidden</.test(navHtml),
        rsPresent: !!rs,
        rsNavHidden: rs?.classList.contains("nav-hidden"),
        rsTitle: rs?.getAttribute("title"),
        rsColor: cs?.color ?? null,
        rsIconOpacity: icon ? getComputedStyle(icon).opacity : null,
        mutedVar: muted,
        rsTopnav: !!document.querySelector("header.topbar a[href='/remoteshell']"),
        rsSidebar: !!document.querySelector("#sidebar a[href='/remoteshell']"),
      };
    });
  }

  // Dark theme, top mode (headless Chromium defaults to light, so pin it).
  await page.evaluate(() => { document.cookie = "eu_theme=dark; path=/"; });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const dark = await navHiddenState();
  check("hidden: no hidden-badge in nav HTML (dark, top)", !dark.navHasHiddenBadge && !dark.navHasHiddenText, JSON.stringify(dark));
  check("hidden: RemoteShell link present + .nav-hidden (dark, top)", dark.rsPresent && dark.rsNavHidden && dark.rsTopnav, JSON.stringify(dark));
  check("hidden: title says Hidden from visitors (dark)", dark.rsTitle === "RemoteShell — Hidden from visitors", `title=${dark.rsTitle}`);
  check("hidden: link colour is the muted variable (dark)", dark.rsColor === "rgb(139, 147, 163)", `color=${dark.rsColor} --muted=${dark.mutedVar}`);
  check("hidden: icon dimmed to 0.55 (dark)", dark.rsIconOpacity === "0.55", `opacity=${dark.rsIconOpacity}`);

  // Light theme, top mode (cookie, then reload).
  await page.evaluate(() => { document.cookie = "eu_theme=light; path=/"; });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const light = await navHiddenState();
  check("hidden: no hidden-badge in nav HTML (light, top)", !light.navHasHiddenBadge && !light.navHasHiddenText, JSON.stringify(light));
  check("hidden: link colour is the muted variable (light)", light.rsColor === "rgb(106, 114, 128)", `color=${light.rsColor} --muted=${light.mutedVar}`);
  check("hidden: icon dimmed to 0.55 (light)", light.rsIconOpacity === "0.55", `opacity=${light.rsIconOpacity}`);

  // Sidebar (left mode), dark theme.
  await page.evaluate(() => { document.cookie = "eu_theme=dark; path=/"; localStorage.setItem("ad4_nav_position", "left"); });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const left = await navHiddenState();
  check("hidden: sidebar RemoteShell .nav-hidden + title (left)", left.rsSidebar && left.rsNavHidden && left.rsTitle === "RemoteShell — Hidden from visitors", JSON.stringify(left));
  check("hidden: no hidden-badge in nav HTML (left)", !left.navHasHiddenBadge && !left.navHasHiddenText, JSON.stringify(left));

  // --- 2b. Manage page (logged in, top mode): empty slot still a spacer, Login right.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const manage = await page.evaluate(() => {
    const slot = document.getElementById("topbar-search-slot");
    const bar = document.querySelector("header.topbar");
    const chip = document.querySelector("header.topbar .user-chip");
    const br = bar?.getBoundingClientRect();
    const cr = chip?.getBoundingClientRect();
    return {
      slotEmpty: slot?.matches(":empty"),
      slotChildren: slot?.children.length ?? -1,
      slotWidth: slot?.getBoundingClientRect().width ?? 0,
      barHeight: br?.height ?? 0,
      gapChipToBarEdge: (br?.right ?? 0) - (cr?.right ?? 0),
    };
  });
  check("manage: search slot :empty", manage.slotEmpty && manage.slotChildren === 0, JSON.stringify(manage));
  check("manage: user chip at bar right edge (gap <= 20px)", manage.gapChipToBarEdge >= 0 && manage.gapChipToBarEdge <= 20, `gap=${manage.gapChipToBarEdge.toFixed(1)}`);
  check("manage: bar one row (<= 72px)", manage.barHeight <= 72, `height=${manage.barHeight}`);

  // --- 2c. Live switch left -> top on home: slot stays fixed-width (the :empty
  // rule must follow the moved wrap, not the server-rendered template copy).
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.click(".side-head #nav-toggle");
  await new Promise((r) => setTimeout(r, 500));
  const switched = await page.evaluate(() => {
    const slot = document.getElementById("topbar-search-slot");
    // The slot's immediate neighbour is the Theme control since
    // v0.0.20 (before that it was Manage / the chip directly) —
    // the search hugs the next control, whatever follows it.
    const next = document.querySelector("header.topbar .nav-theme") ?? document.querySelector("header.topbar a[href='/admin/tree']") ?? document.querySelector("header.topbar .user-chip, header.topbar a[href='/login']");
    const sr = slot?.getBoundingClientRect();
    const lr = next?.getBoundingClientRect();
    return {
      liveTopbar: !!document.querySelector("header.topbar"),
      slotEmpty: slot?.matches(":empty"),
      slotWidth: sr?.width ?? 0,
      gapSlotToNext: (lr?.left ?? 0) - (sr?.right ?? 0),
      hasWrap: !!slot?.querySelector("#search-wrap"),
    };
  });
  check("live switch: topbar restored, wrap moved into slot", switched.liveTopbar && switched.hasWrap && !switched.slotEmpty, JSON.stringify(switched));
  check("live switch: slot fixed width (<= 380px), hugs next control", switched.slotWidth <= 380 && switched.gapSlotToNext >= 0 && switched.gapSlotToNext <= 20, `slotW=${switched.slotWidth.toFixed(1)} gap=${switched.gapSlotToNext.toFixed(1)}`);

  // --- 3b. Anonymous: RemoteShell link absent entirely (no leak via muted treatment).
  // Fresh browser context = no session cookie, no localStorage.
  const anonCtx = await browser.createBrowserContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.setViewport({ width: 1440, height: 900 });
  await anonPage.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const anon = await anonPage.evaluate(() => {
    const html = document.querySelector("header.topbar")?.outerHTML ?? "";
    // "hidden" as a bare word also matches the `hidden` attribute on
    // flyout panels — only a badge element or a >hidden< text node counts.
    return {
      rsTopnav: !!document.querySelector("header.topbar a[href='/remoteshell']"),
      navHasHiddenBadge: html.includes("hidden-badge"),
      navHasHiddenText: />hidden</.test(html),
    };
  });
  check("anon: no RemoteShell link, no hidden badge/text in topbar", !anon.rsTopnav && !anon.navHasHiddenBadge && !anon.navHasHiddenText, JSON.stringify(anon));
  await anonCtx.close();
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
}

if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nbrowser-v008: all passed");




