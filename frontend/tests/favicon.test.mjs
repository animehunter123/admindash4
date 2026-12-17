

// Favicon — the browser-tab icon (v0.0.33 item 1, reworked v0.0.34).
// Boots the real server with fresh DATA_DIRs and checks, in real
// Brave (Lock's browser — /usr/bin/brave-browser when present,
// else the puppeteer Chromium), the exact path a browser tab uses.
//
// v0.0.34 — WHY THE v0.0.33 FIX WAS NOT ENOUGH (measured, not
// guessed). The v0.0.33 ICO (/static/favicon.ico, PNG-compressed
// entries) was exonerated in the sandbox: stock Chromium 157 AND
// real Brave 158, fresh profile and upgrade profile, default
// Shields — every run fetched the ICO (200, image/x-icon), decoded
// it (<img> naturalWidth 64, PNG entries decode), stored 16x16 +
// 32x32 bitmaps in the profile's Favicons DB (252/256 opaque),
// and remapped the page to the new icon on upgrade; a 404-then-
// 200 profile recovered too. What the sandbox CANNOT reproduce is
// Lock's months-old Brave profile state (or his exact Brave
// version): the tab still shows the generic globe while Firefox
// shows the icon. So the fix stops depending on the old URL and
// on ICO decoding at all:
//   * the tab icon is now a plain PNG at a NEW URL,
//     /static/favicon.png (type="image/png", 48x48) — the one
//     format every browser decodes identically in the favicon
//     path, and a new URL forces every browser to treat it as a
//     brand-new icon (fresh fetch, fresh icon_id, fresh mapping),
//     bypassing whatever stale/poisoned mapping a long-lived
//     profile holds for /static/favicon.ico.
//   * the ICO itself is regenerated BMP/DIB-encoded (no PNG
//     entries) for the /favicon.ico fallback route.
//   * schema v21 -> v22 rewrites exactly "/static/favicon.ico"
//     (the v0.0.33 default, baked into live files) to the PNG;
//     custom uploads and deliberate picks are never touched.
//   * the navbar brand keeps using the same URL (v0.0.19 design:
//     one image, favicon + brand), now the PNG at 20x20.
//   * the apple-touch-icon is untouched.
//
// Checks:
//   A. Fresh install: schema v23 (v0.0.37), stored favicon_url is the PNG;
//      <link rel="icon"> href + type + sizes; the browser really
//      requests /static/favicon.png (200, image/png) and the PNG
//      decodes mostly opaque; GET /favicon.ico is 200
//      image/x-icon and is the generated BMP ICO (no PNG
//      entries); the profile's Favicons DB maps the home page to
//      the PNG URL with a mostly-opaque stored bitmap (read back
//      with python3+sqlite3+PIL — the repo already needs
//      python3+Pillow for make-favicon.py / download-assets.sh);
//      brand icon loads at 20x20 from the same URL; apple-touch-
//      icon resolves 200.
//   B. A v20 file with the old home.svg default migrates to v22
//      with the PNG URL; unknown fields survive.
//   C. A v20 file with a custom upload is left alone (v22).
//   D. A v20 file with a deliberately picked icon is left alone.
//   E. A v21 file with the v0.0.33 ICO default migrates to v22
//      with the PNG URL (the v21->v22 step itself).
//   F. A v21 file with a custom upload is left alone (v22).
//   G. A profile that previously cached the OLD favicon (the
//      v0.0.33 ICO, i.e. Lock's Brave today) revisits after the
//      fix: the browser requests the NEW PNG URL and the
//      Favicons DB remaps the page to it with the new bitmap —
//      the tab icon changes without anyone clearing a cache.
//
// Run: node frontend/tests/favicon.test.mjs
//   (starts its own servers on random ports and kills them)
import puppeteer from "puppeteer";
import { spawn, execSync } from "node:child_process";
import {
  mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";

const ROOT = new URL("../..", import.meta.url).pathname;

// Renamed server copy — see dnsdhcp-cleaner.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// Lock's browser first: real Brave when it is installed (it is the
// browser the bug was reported in); else the puppeteer Chromium.
const BRAVE = "/usr/bin/brave-browser";
const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(BRAVE)
  ? { headless: true, pipe: true, executablePath: BRAVE, args: ["--no-sandbox", "--disable-dev-shm-usage", "--no-first-run", "--no-proxy-server"] }
  : existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
const BROWSER_NAME = existsSync(BRAVE) ? "Brave" : "Chromium";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const DIST_PNG = readFileSync(join(ROOT, "frontend/dist/favicon.png"));
const DIST_ICO = readFileSync(join(ROOT, "frontend/dist/favicon.ico"));
const DIST_APPLE = readFileSync(join(ROOT, "frontend/dist/apple-touch-icon.png"));

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

async function boot(dataDir, port) {
  const PORT = port ?? 10000 + Math.floor(Math.random() * 900);
  const BASE = `http://127.0.0.1:${PORT}`;
  const server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, STATIC_DIR: "../frontend/dist", DEV: "1", RUST_LOG: "debug" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  server.stdout.on("data", (d) => { out += d.toString(); });
  server.stderr.on("data", (d) => { out += d.toString(); });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) break;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  return { server, BASE, PORT, log: () => out };
}

async function stop(server, dataDir) {
  server.kill("SIGTERM");
  await sleep(300);
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
}

async function fetchBytes(base, path) {
  const r = await fetch(`${base}${path}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return { status: r.status, ct: r.headers.get("content-type"), size: buf.length, buf };
}

// The ICO must be BMP/DIB-encoded: every entry's image data must
// NOT start with the PNG signature (Pillow's ICO writer emits
// PNG-compressed entries; v0.0.34 writes DIB entries by hand).
function icoHasNoPngEntries(buf) {
  if (buf.length < 6 || buf[0] !== 0 || buf[1] !== 0 || buf[2] !== 1 || buf[3] !== 0) return false;
  const count = buf.readUInt16LE(4);
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16;
    const size = buf.readUInt32LE(o + 8);
    const off = buf.readUInt32LE(o + 12);
    if (off + 4 > buf.length) return false;
    if (buf[off] === 0x89 && buf[off + 1] === 0x50 && buf[off + 2] === 0x4e && buf[off + 3] === 0x47) return false;
    if (size < 100) return false;
  }
  return count >= 3;
}

// What the tab would show, read back from the browser's own
// favicon store: copy the profile's Favicons DB and, with
// python3+sqlite3+PIL, report the page mapping + the stored
// bitmap's opacity. Returns null when the DB is absent.
function faviconDb(profDir, pageUrl) {
  const db = join(profDir, "Default", "Favicons");
  if (!existsSync(db)) return null;
  const tmp = join(tmpdir(), `ad4-favdb-${process.pid}.db`);
  copyFileSync(db, tmp);
  const py = `
import sqlite3, sys, io
from PIL import Image
c = sqlite3.connect(sys.argv[1])
page = sys.argv[2]
rows = list(c.execute("select page_url, icon_id from icon_mapping where page_url = ?", (page,)))
if not rows:
    print("NOMAPPING"); sys.exit(0)
icon_id = rows[0][1]
urls = [r[0] for r in c.execute("select url from favicons where id = ?", (icon_id,))]
print("ICON_URL", urls[0] if urls else "")
for row in c.execute("select width, height, image_data from favicon_bitmaps where icon_id = ? order by width", (icon_id,)):
    data = row[2]
    try:
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        px = list(im.getdata())
        op = sum(1 for p in px if p[3] > 10)
        print(f"BITMAP {row[0]}x{row[1]} opaque={op}/{len(px)}")
    except Exception as e:
        print(f"BITMAP {row[0]}x{row[1]} DECODE-FAILED {e}")
`;
  const helper = join(tmpdir(), `ad4-favdb-${process.pid}.py`);
  writeFileSync(helper, py);
  try {
    return execSync(`python3 "${helper}" "${tmp}" "${pageUrl}"`, { encoding: "utf8" }).trim();
  } finally {
    rmSync(tmp, { force: true });
    rmSync(helper, { force: true });
  }
}

async function launchProfile(profDir) {
  return puppeteer.launch({ ...launchOpts, userDataDir: profDir });
}

let browser;
try {
  console.log(`browser under test: ${BROWSER_NAME}`);
  browser = await puppeteer.launch(launchOpts);

  // ---- Phase A: fresh install (seed, no favicon_url key) ----
  const DATA_A = mkdtempSync(join(tmpdir(), "ad4-favicon-a-"));
  const a = await boot(DATA_A);
  const PROF_A = mkdtempSync(join(tmpdir(), "ad4-favicon-prof-a-"));
  try {
    const home = await fetch(`${a.BASE}/`);
    check("fresh install: home is 200", home.status === 200, `status=${home.status}`);
    const liveA = JSON.parse(readFileSync(join(DATA_A, "admindash4.json"), "utf8"));
    check("fresh install: live file is schema v33 (v0.0.63: tree visibility switches; was v32 in v0.0.62)", liveA.schema_version === 33, `schema_version=${liveA.schema_version}`);
    check("fresh install: stored favicon_url is the PNG", liveA.site?.favicon_url === "/static/favicon.png", `favicon_url=${liveA.site?.favicon_url}`);

    // The generated ICO must be BMP/DIB, not PNG-compressed.
    check("fresh install: generated ICO has no PNG-compressed entries", icoHasNoPngEntries(DIST_ICO), `size=${DIST_ICO.length}`);

    const profBrowserA = await launchProfile(PROF_A);
    const page = await profBrowserA.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    const favReqs = [];
    page.on("request", (r) => {
      if (/favicon/i.test(r.url())) favReqs.push(r.url().replace(a.BASE, ""));
    });
    page.on("response", (res) => {
      if (/favicon/i.test(res.url())) {
        console.log(`  resp ${res.status()} ${res.url().replace(a.BASE, "")} ct=${res.headers()["content-type"]}`);
      }
    });
    await page.goto(`${a.BASE}/`, { waitUntil: "networkidle0", timeout: 30000 });
    await sleep(2000);
    check("fresh install: browser requests the new PNG favicon URL", favReqs.includes("/static/favicon.png"), `reqs=${JSON.stringify(favReqs)}`);
    check("fresh install: browser does NOT request the old ICO URL as the tab icon", !favReqs.includes("/static/favicon.ico"), `reqs=${JSON.stringify(favReqs)}`);
    const dom = await page.evaluate(async () => {
      const link = document.querySelector('link[rel="icon"]');
      const apple = document.querySelector('link[rel="apple-touch-icon"]');
      const brand = document.querySelector("img.brand-icon");
      const out = {
        iconHref: link?.getAttribute("href") ?? null,
        iconType: link?.getAttribute("type") ?? null,
        iconSizes: link?.getAttribute("sizes") ?? null,
        appleHref: apple?.getAttribute("href") ?? null,
        brandSrc: brand?.getAttribute("src") ?? null,
        brandLoaded: brand ? brand.complete && brand.naturalWidth > 0 : false,
        brandBox: null,
      };
      if (brand) {
        const r = brand.getBoundingClientRect();
        // v0.0.44: rects are VISUAL px under the built-in html
        // zoom (0.8); the brand box is 20 LAYOUT px. Divide by
        // the measured zoom (a no-op at zoom 1).
        const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
        out.brandBox = { w: Math.round(r.width / zoom), h: Math.round(r.height / zoom), naturalW: brand.naturalWidth, naturalH: brand.naturalHeight };
      }
      return out;
    });
    check("fresh install: <link rel=icon> points at /static/favicon.png", dom.iconHref === "/static/favicon.png", `href=${dom.iconHref}`);
    check("fresh install: <link rel=icon> declares type=image/png", dom.iconType === "image/png", `type=${dom.iconType}`);
    check("fresh install: <link rel=icon> declares sizes=48x48", dom.iconSizes === "48x48", `sizes=${dom.iconSizes}`);
    check("fresh install: apple-touch-icon is linked", dom.appleHref === "/static/apple-touch-icon.png", `href=${dom.appleHref}`);
    check("fresh install: navbar brand uses the same favicon URL", dom.brandSrc === dom.iconHref, `brand src=${dom.brandSrc}`);
    check("fresh install: navbar brand icon loads and is 20x20", dom.brandLoaded && dom.brandBox?.w === 20 && dom.brandBox?.h === 20, JSON.stringify(dom.brandBox));

    // The linked PNG, fetched + decoded the way a tab would use
    // it: 200, an image content-type, and mostly opaque.
    const linked = await fetchBytes(a.BASE, dom.iconHref);
    check("fresh install: linked icon fetches 200 as an image", linked.status === 200 && (linked.ct || "").startsWith("image/"), `status=${linked.status} ct=${linked.ct}`);
    check("fresh install: linked icon is the generated PNG file", linked.buf.equals(DIST_PNG), `sha256=${sha256(linked.buf).slice(0, 12)} dist=${sha256(DIST_PNG).slice(0, 12)}`);
    const opaque = await page.evaluate(async (href) => {
      const res = await fetch(href);
      const buf = await res.arrayBuffer();
      const blob = new Blob([buf], { type: res.headers.get("content-type") || "image/png" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      const r = await new Promise((resolve) => {
        img.onload = () => resolve({ ok: true, w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve({ ok: false, w: 0, h: 0 });
        img.src = url;
      });
      if (!r.ok) return -1;
      const c = document.createElement("canvas");
      c.width = 16; c.height = 16;
      const ctx2 = c.getContext("2d");
      ctx2.drawImage(img, 0, 0, 16, 16);
      const d = ctx2.getImageData(0, 0, 16, 16).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 10) n++;
      return n;
    }, dom.iconHref);
    // The PNG is 252/256 opaque at 16x16 (same drawing as the
    // ICO); the old home.svg outline was 120/256.
    check("fresh install: linked icon decodes mostly opaque at 16x16 (reads on any tab colour)", opaque > 200, `opaque=${opaque}/256`);

    // The default /favicon.ico request (browsers make it even
    // with no <link> at all) still serves the BMP ICO.
    const root = await fetchBytes(a.BASE, "/favicon.ico");
    check("fresh install: GET /favicon.ico is 200 image/x-icon", root.status === 200 && root.ct === "image/x-icon", `status=${root.status} ct=${root.ct}`);
    check("fresh install: GET /favicon.ico is the generated BMP ICO file", root.buf.equals(DIST_ICO), `size=${root.size}`);
    check("fresh install: served /favicon.ico has no PNG entries", icoHasNoPngEntries(root.buf));
    const stat = await fetchBytes(a.BASE, "/static/favicon.png");
    check("fresh install: GET /static/favicon.png is the generated PNG file", stat.status === 200 && stat.buf.equals(DIST_PNG), `status=${stat.status} size=${stat.size}`);
    const touch = await fetchBytes(a.BASE, "/static/apple-touch-icon.png");
    check("fresh install: GET /static/apple-touch-icon.png is 200 image/png, the generated file", touch.status === 200 && touch.ct === "image/png" && touch.buf.equals(DIST_APPLE), `status=${touch.status} ct=${touch.ct} size=${touch.size}`);
    await page.close();
    await profBrowserA.close();
    await sleep(500);

    // The tab icon itself, as the browser stored it: the profile's
    // Favicons DB must map the home page to the PNG URL with a
    // mostly-opaque stored bitmap. (createBrowserContext with a
    // userDataDir may not persist the DB in every puppeteer
    // version — a missing DB is reported, not silently passed.)
    const dbA = faviconDb(PROF_A, `${a.BASE}/`);
    console.log(`  favicon DB (fresh): ${dbA === null ? "(no DB written for this context)" : "\n" + dbA}`);
    if (dbA !== null) {
      check("fresh install: favicon DB maps home to the PNG URL", dbA.includes(`ICON_URL ${a.BASE}/static/favicon.png`), dbA.split("\n")[0]);
      check("fresh install: favicon DB stored bitmap is mostly opaque", /BITMAP 16x16 opaque=(\d+)\/256/.test(dbA) && Number(dbA.match(/BITMAP 16x16 opaque=(\d+)\/256/)[1]) > 200, dbA.split("\n").slice(1).join(" "));
    } else {
      check("fresh install: favicon DB exists for the profile (else the tab-icon check cannot run)", false, "no Default/Favicons in profile dir");
    }
  } finally {
    await stop(a.server, DATA_A);
    rmSync(PROF_A, { recursive: true, force: true });
  }

  // ---- Phase B: an existing v20 file with the old default baked in ----
  const DATA_B = mkdtempSync(join(tmpdir(), "ad4-favicon-b-"));
  {
    const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
    seed.schema_version = 20;
    seed.site.favicon_url = "/static/icons/home.svg";
    seed.weird_unknown_key = { kept: true };
    writeFileSync(join(DATA_B, "admindash4.json"), JSON.stringify(seed, null, 2));
  }
  const b = await boot(DATA_B);
  try {
    const liveB = JSON.parse(readFileSync(join(DATA_B, "admindash4.json"), "utf8"));
    check("existing v20 file: migrates to schema v33", liveB.schema_version === 33, `schema_version=${liveB.schema_version}`);
    check("existing v20 file: old-default favicon_url rewritten to the PNG", liveB.site?.favicon_url === "/static/favicon.png", `favicon_url=${liveB.site?.favicon_url}`);
    check("existing v20 file: unknown fields survive the migration", liveB.weird_unknown_key?.kept === true);
    check("existing v20 file: migration steps are in the boot log", b.log().includes("v20 -> v21") && b.log().includes("v21 -> v22"), b.log().split("\n").filter((l) => l.includes("[migrate]")).slice(-2).join(" | "));
  } finally {
    await stop(b.server, DATA_B);
  }

  // ---- Phase C: an existing v20 file with a deliberate custom favicon ----
  const DATA_C = mkdtempSync(join(tmpdir(), "ad4-favicon-c-"));
  {
    const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
    seed.schema_version = 20;
    seed.site.favicon_url = "/uploads/favicons/0123456789abcdef0123456789abcdef.png";
    writeFileSync(join(DATA_C, "admindash4.json"), JSON.stringify(seed, null, 2));
  }
  const c = await boot(DATA_C);
  try {
    const liveC = JSON.parse(readFileSync(join(DATA_C, "admindash4.json"), "utf8"));
    check("existing v20 file: custom upload favicon is left alone", liveC.site?.favicon_url === "/uploads/favicons/0123456789abcdef0123456789abcdef.png", `favicon_url=${liveC.site?.favicon_url}`);
    check("existing v20 file: custom-upload file still migrates to v30 (via v22, v23, v24, v25, v26, v27, v28, v29)", liveC.schema_version === 30, `schema_version=${liveC.schema_version}`);
  } finally {
    await stop(c.server, DATA_C);
  }

  // ---- Phase D: a v20 file with another deliberately picked icon ----
  const DATA_D = mkdtempSync(join(tmpdir(), "ad4-favicon-d-"));
  {
    const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
    seed.schema_version = 20;
    seed.site.favicon_url = "/static/icons/star.svg";
    writeFileSync(join(DATA_D, "admindash4.json"), JSON.stringify(seed, null, 2));
  }
  const d = await boot(DATA_D);
  try {
    const liveD = JSON.parse(readFileSync(join(DATA_D, "admindash4.json"), "utf8"));
    check("existing v20 file: a deliberately picked built-in icon is left alone", liveD.site?.favicon_url === "/static/icons/star.svg", `favicon_url=${liveD.site?.favicon_url}`);
  } finally {
    await stop(d.server, DATA_D);
  }

  // ---- Phase E: a v21 file with the v0.0.33 ICO default (the v21->v22 step) ----
  const DATA_E = mkdtempSync(join(tmpdir(), "ad4-favicon-e-"));
  {
    const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
    seed.schema_version = 21;
    seed.site.favicon_url = "/static/favicon.ico";
    writeFileSync(join(DATA_E, "admindash4.json"), JSON.stringify(seed, null, 2));
  }
  const e = await boot(DATA_E);
  try {
    const liveE = JSON.parse(readFileSync(join(DATA_E, "admindash4.json"), "utf8"));
    check("existing v21 file: migrates to schema v33", liveE.schema_version === 33, `schema_version=${liveE.schema_version}`);
    check("existing v21 file: v0.0.33 ICO default rewritten to the PNG", liveE.site?.favicon_url === "/static/favicon.png", `favicon_url=${liveE.site?.favicon_url}`);
    check("existing v21 file: migration step is in the boot log", e.log().includes("v21 -> v22"));
  } finally {
    await stop(e.server, DATA_E);
  }

  // ---- Phase F: a v21 file with a custom upload is left alone ----
  const DATA_F = mkdtempSync(join(tmpdir(), "ad4-favicon-f-"));
  {
    const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
    seed.schema_version = 21;
    seed.site.favicon_url = "/uploads/favicons/0123456789abcdef0123456789abcdef.png";
    writeFileSync(join(DATA_F, "admindash4.json"), JSON.stringify(seed, null, 2));
  }
  const f = await boot(DATA_F);
  try {
    const liveF = JSON.parse(readFileSync(join(DATA_F, "admindash4.json"), "utf8"));
    check("existing v21 file: custom upload favicon is left alone", liveF.site?.favicon_url === "/uploads/favicons/0123456789abcdef0123456789abcdef.png", `favicon_url=${liveF.site?.favicon_url}`);
  } finally {
    await stop(f.server, DATA_F);
  }

  // ---- Phase G: Lock's Brave today — a profile that cached the old ICO ----
  // The old visit pins the ICO as the favicon (a v22 file with the
  // ICO deliberately set, so no migration rewrites it mid-visit);
  // the new visit is a fresh install (PNG default) on the SAME
  // origin. The browser must request the NEW URL and remap the
  // page to it — no cache clearing.
  const PORT_G = 10000 + Math.floor(Math.random() * 900);
  const PROF_G = mkdtempSync(join(tmpdir(), "ad4-favicon-prof-g-"));
  const DATA_G1 = mkdtempSync(join(tmpdir(), "ad4-favicon-g1-"));
  {
    const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
    seed.schema_version = 22;
    seed.site.favicon_url = "/static/favicon.ico";
    writeFileSync(join(DATA_G1, "admindash4.json"), JSON.stringify(seed, null, 2));
  }
  const g1 = await boot(DATA_G1, PORT_G);
  try {
    const profBrowserG1 = await launchProfile(PROF_G);
    const pG1 = await profBrowserG1.newPage();
    const reqsG1 = [];
    pG1.on("request", (r) => { if (/favicon/i.test(r.url())) reqsG1.push(r.url().replace(g1.BASE, "")); });
    await pG1.goto(`${g1.BASE}/`, { waitUntil: "networkidle0", timeout: 30000 });
    await sleep(2000);
    const linkG1 = await pG1.evaluate(() => document.querySelector('link[rel="icon"]')?.getAttribute("href"));
    check("cached profile: old visit links the ICO", linkG1 === "/static/favicon.ico", `href=${linkG1}`);
    check("cached profile: old visit requests the ICO", reqsG1.includes("/static/favicon.ico"), `reqs=${JSON.stringify(reqsG1)}`);
    await pG1.close();
    await profBrowserG1.close();
    await sleep(500);
  } finally {
    await stop(g1.server, DATA_G1);
  }
  const DATA_G2 = mkdtempSync(join(tmpdir(), "ad4-favicon-g2-"));
  const g2 = await boot(DATA_G2, PORT_G);
  try {
    const profBrowserG2 = await launchProfile(PROF_G);
    const pG2 = await profBrowserG2.newPage();
    const reqsG2 = [];
    pG2.on("request", (r) => { if (/favicon/i.test(r.url())) reqsG2.push(r.url().replace(g2.BASE, "")); });
    await pG2.goto(`${g2.BASE}/`, { waitUntil: "networkidle0", timeout: 30000 });
    await sleep(2000);
    const linkG2 = await pG2.evaluate(() => document.querySelector('link[rel="icon"]')?.getAttribute("href"));
    check("cached profile: revisit links the PNG", linkG2 === "/static/favicon.png", `href=${linkG2}`);
    check("cached profile: revisit requests the NEW PNG URL (not the cached ICO)", reqsG2.includes("/static/favicon.png"), `reqs=${JSON.stringify(reqsG2)}`);
    await pG2.close();
    await profBrowserG2.close();
    await sleep(500);
    const dbG = faviconDb(PROF_G, `${g2.BASE}/`);
    console.log(`  favicon DB (upgraded): ${dbG === null ? "(no DB written for this context)" : "\n" + dbG}`);
    if (dbG !== null) {
      check("cached profile: favicon DB remaps home to the PNG URL", dbG.includes(`ICON_URL ${g2.BASE}/static/favicon.png`), dbG.split("\n")[0]);
      check("cached profile: favicon DB stored bitmap is mostly opaque", /BITMAP 16x16 opaque=(\d+)\/256/.test(dbG) && Number(dbG.match(/BITMAP 16x16 opaque=(\d+)\/256/)[1]) > 200, dbG.split("\n").slice(1).join(" "));
    } else {
      check("cached profile: favicon DB exists for the profile (else the tab-icon check cannot run)", false, "no Default/Favicons in profile dir");
    }
  } finally {
    await stop(g2.server, DATA_G2);
    rmSync(PROF_G, { recursive: true, force: true });
  }

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




