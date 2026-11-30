// Favicon — the browser-tab icon (v0.0.33 item 1). Boots the real
// server with a fresh DATA_DIR and checks, in real headless
// Chromium, the exact path a browser tab uses:
//
//   * the <link rel="icon"> in the shell must point at the
//     generated ICO (/static/favicon.ico), NOT at the Lucide
//     "home" SVG — that SVG is a thin stroke="currentColor"
//     outline with a transparent background (the same file the
//     navbar brand uses), so as a tab icon it is a faint black
//     house outline on a light tab and near-invisible on a dark
//     tab, while the ICO is a solid indigo square (252/256
//     opaque pixels at 16x16, vs 120/256 for the SVG).
//   * GET /favicon.ico (the request browsers make on their own,
//     no <link> needed) must be 200, image/x-icon, and byte-for-
//     byte the generated file in frontend/dist/.
//   * the apple-touch-icon must resolve 200 too.
//   * the navbar brand icon must still render (it shares the
//     same site.favicon_url — the brand is the favicon, by the
//     v0.0.19 design — so this harness asserts they stay the
//     same URL and the brand <img> actually loads).
//
// Headless Chromium has no visible tab to look at, so the
// checkable proxy for "the tab shows the icon" is: the linked
// icon resolves to 200 with an image content-type AND decodes
// to a mostly-opaque 16x16 image (an icon with a solid
// background reads on any tab colour; a transparent outline
// does not).
//
// Migration (schema v20 -> v21): a stored favicon_url of exactly
// "/static/icons/home.svg" — the old code default, baked into
// every live file on first boot (the store persists the whole
// struct, serde defaults included, so even the seed, which has
// NO favicon_url key, lands in data/admindash4.json WITH the
// old default) — is rewritten to "/static/favicon.ico". Any
// other value is left alone: a custom upload
// (/uploads/favicons/...) and a deliberately picked built-in
// icon are the admin's choice, and the step must never guess
// which home.svg was "the default" vs "picked on purpose" —
// it rewrites the exact old-default string, and a picker choice
// of home.svg can be re-picked in Manage afterwards.
//
// Run: node frontend/tests/favicon.test.mjs
//   (starts its own servers on random ports and kills them)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import {
  mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync,
  writeFileSync, mkdirSync,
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

const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const DIST_FAVICON = readFileSync(join(ROOT, "frontend/dist/favicon.ico"));
const DIST_APPLE = readFileSync(join(ROOT, "frontend/dist/apple-touch-icon.png"));

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

async function boot(dataDir) {
  const PORT = 10000 + Math.floor(Math.random() * 900);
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
  return { server, BASE, log: () => out };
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

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // ---- Phase A: fresh install (seed, no favicon_url key) ----
  const DATA_A = mkdtempSync(join(tmpdir(), "ad4-favicon-a-"));
  const a = await boot(DATA_A);
  try {
    const home = await fetch(`${a.BASE}/`);
    check("fresh install: home is 200", home.status === 200, `status=${home.status}`);
    const liveA = JSON.parse(readFileSync(join(DATA_A, "admindash4.json"), "utf8"));
    check("fresh install: live file is schema v21", liveA.schema_version === 21, `schema_version=${liveA.schema_version}`);
    check("fresh install: stored favicon_url is the generated ICO", liveA.site?.favicon_url === "/static/favicon.ico", `favicon_url=${liveA.site?.favicon_url}`);

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${a.BASE}/`, { waitUntil: "domcontentloaded" });
    const dom = await page.evaluate(async () => {
      const link = document.querySelector('link[rel="icon"]');
      const apple = document.querySelector('link[rel="apple-touch-icon"]');
      const brand = document.querySelector("img.brand-icon");
      const out = {
        iconHref: link?.getAttribute("href") ?? null,
        appleHref: apple?.getAttribute("href") ?? null,
        brandSrc: brand?.getAttribute("src") ?? null,
        brandLoaded: brand ? brand.complete && brand.naturalWidth > 0 : false,
        brandBox: null,
      };
      if (brand) {
        const r = brand.getBoundingClientRect();
        out.brandBox = { w: r.width, h: r.height, naturalW: brand.naturalWidth, naturalH: brand.naturalHeight };
      }
      return out;
    });
    check("fresh install: <link rel=icon> points at /static/favicon.ico", dom.iconHref === "/static/favicon.ico", `href=${dom.iconHref}`);
    check("fresh install: apple-touch-icon is linked", dom.appleHref === "/static/apple-touch-icon.png", `href=${dom.appleHref}`);
    check("fresh install: navbar brand uses the same favicon URL", dom.brandSrc === dom.iconHref, `brand src=${dom.brandSrc}`);
    check("fresh install: navbar brand icon loads and is 20x20", dom.brandLoaded && dom.brandBox?.w === 20 && dom.brandBox?.h === 20, JSON.stringify(dom.brandBox));

    // The linked icon, fetched + decoded the way a tab would use
    // it: 200, an image content-type, and mostly opaque at 16x16.
    const linked = await fetchBytes(a.BASE, dom.iconHref);
    check("fresh install: linked icon fetches 200 as an image", linked.status === 200 && (linked.ct || "").startsWith("image/"), `status=${linked.status} ct=${linked.ct}`);
    check("fresh install: linked icon is non-trivially sized", linked.size > 1000, `size=${linked.size}`);
    check("fresh install: linked icon is the generated ICO file", linked.buf.equals(DIST_FAVICON), `sha256=${sha256(linked.buf).slice(0, 12)} dist=${sha256(DIST_FAVICON).slice(0, 12)}`);
    const opaque = await page.evaluate(async (href) => {
      const res = await fetch(href);
      const buf = await res.arrayBuffer();
      const blob = new Blob([buf], { type: res.headers.get("content-type") || "image/x-icon" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = url; });
      const c = document.createElement("canvas");
      c.width = 16; c.height = 16;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 16, 16);
      const d = ctx.getImageData(0, 0, 16, 16).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 10) n++;
      return n;
    }, dom.iconHref);
    // The ICO is 252/256 opaque; the old home.svg outline was
    // 120/256 (thin black strokes, transparent background).
    check("fresh install: linked icon decodes mostly opaque at 16x16 (reads on any tab colour)", opaque > 200, `opaque=${opaque}/256`);

    // The default /favicon.ico request (browsers make it even
    // with no <link> at all).
    const root = await fetchBytes(a.BASE, "/favicon.ico");
    check("fresh install: GET /favicon.ico is 200 image/x-icon", root.status === 200 && root.ct === "image/x-icon", `status=${root.status} ct=${root.ct}`);
    check("fresh install: GET /favicon.ico is the generated ICO file", root.buf.equals(DIST_FAVICON), `size=${root.size}`);
    const stat = await fetchBytes(a.BASE, "/static/favicon.ico");
    check("fresh install: GET /static/favicon.ico is the generated ICO file", stat.status === 200 && stat.buf.equals(DIST_FAVICON), `status=${stat.status} size=${stat.size}`);
    const touch = await fetchBytes(a.BASE, "/static/apple-touch-icon.png");
    check("fresh install: GET /static/apple-touch-icon.png is 200 image/png, the generated file", touch.status === 200 && touch.ct === "image/png" && touch.buf.equals(DIST_APPLE), `status=${touch.status} ct=${touch.ct} size=${touch.size}`);
    await page.close();
  } finally {
    await stop(a.server, DATA_A);
  }

  // ---- Phase B: an existing v20 file with the old default baked in ----
  // (what Lock's live file looks like: the store persisted the
  // serde default on first boot, so the key IS present.)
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
    check("existing v20 file: migrates to schema v21", liveB.schema_version === 21, `schema_version=${liveB.schema_version}`);
    check("existing v20 file: old-default favicon_url rewritten to the ICO", liveB.site?.favicon_url === "/static/favicon.ico", `favicon_url=${liveB.site?.favicon_url}`);
    check("existing v20 file: unknown fields survive the migration", liveB.weird_unknown_key?.kept === true);
    check("existing v20 file: migration step is in the boot log", b.log().includes("v20 -> v21"), b.log().split("\n").filter((l) => l.includes("[migrate]")).slice(-2).join(" | "));
  } finally {
    await stop(b.server, DATA_B);
  }

  // ---- Phase C: an existing v20 file with a deliberate custom favicon ----
  // A custom upload (and any other picked icon) must NEVER be
  // rewritten — only the exact old-default string moves.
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
    check("existing v20 file: custom-upload file still migrates to v21", liveC.schema_version === 21, `schema_version=${liveC.schema_version}`);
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

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);
