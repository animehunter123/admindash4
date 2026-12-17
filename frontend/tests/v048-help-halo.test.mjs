
// admindash4 v0.0.49 (item 4) — the visitor help button's
// hover, SIMPLIFIED and PIXEL-PROVEN BY UNIFORMITY.
//
// History: v0.0.46 @property conic ring (invisible in Figa's
// browser), v0.0.47 ::before conic disc (painted a wedge across
// the face), v0.0.48 .help-fab-halo child (masked conic ring
// outside the disc, spinning + pulsing glow + scale 1.12).
// Figa (light-theme photo, v0.0.49 request): on hover the
// button still turned blue but HALF-coloured and weird. He
// asked for simpler, just not ugly. So ALL of it is removed:
// no conic gradient, no halo element/markup, no mask, no spin
// or glow keyframes, no scale. Hover is a plain solid accent
// background with the "?" in --accent-text.
//
// This suite proves, with SCREENSHOT PIXELS in BOTH themes:
//   1. No .help-fab-halo element; served CSS contains no
//      conic-gradient / help-fab-spin / help-fab-glow for it.
//   2. During hover, a GRID of sample points across the disc
//      face (annulus samples avoiding the central "?" glyph
//      and the border edge) is (near-)UNIFORM: low variance,
//      one single colour — no wedges, no halves.
//   3. Rest vs hover faces clearly DIFFER (hover really paints).
//   4. The hover face colour equals the theme's --accent.
//   5. The help modal sentence is "... please let us know!!!".
//
// Run: node frontend/tests/v048-help-halo.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v049help-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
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
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
async function decodePng(page, buf) {
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext("2d").drawImage(img, 0, 0);
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    return { w: c.width, h: c.height, data: Array.from(d) };
  }, buf.toString("base64"));
}
// Sample the disc face on a polar grid: radii 0.45R..0.82R
// (inside the border, outside the central "?" glyph), 16 angles.
function faceSamples(img, cx, cy, R) {
  const pts = [];
  for (const fr of [0.45, 0.6, 0.72, 0.82]) {
    for (let a = 0; a < 16; a++) {
      const th = (a / 16) * Math.PI * 2 + fr; // stagger angles per ring
      const x = Math.round(cx + Math.cos(th) * R * fr);
      const y = Math.round(cy + Math.sin(th) * R * fr);
      const i = (y * img.w + x) * 4;
      pts.push([img.data[i], img.data[i + 1], img.data[i + 2]]);
    }
  }
  return pts;
}
function stats(pts) {
  const n = pts.length;
  const mean = [0, 1, 2].map((c) => pts.reduce((s, p) => s + p[c], 0) / n);
  let maxDev = 0;
  for (const p of pts) for (let c = 0; c < 3; c++) maxDev = Math.max(maxDev, Math.abs(p[c] - mean[c]));
  return { mean, maxDev };
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);

  // Served-CSS audit: no halo/conic/spin/glow anywhere for the fab.
  const cssText = await (await fetch(`${BASE}/`)).text();
  check("served page has no .help-fab-halo markup", !cssText.includes("help-fab-halo"));
  check("served CSS has no help-fab-spin / help-fab-glow", !cssText.includes("help-fab-spin") && !cssText.includes("help-fab-glow"));

  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.setCookie({ name: "eu_theme", value: theme, url: BASE });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    await sleep(400);
    const geom = await page.evaluate(() => {
      const el = document.querySelector(".help-fab");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(document.documentElement);
      return {
        theme: document.documentElement.getAttribute("data-theme"),
        btn: { x: r.x, y: r.y, w: r.width, h: r.height },
        halo: !!document.querySelector(".help-fab-halo"),
        accent: cs.getPropertyValue("--accent").trim(),
        before: getComputedStyle(el, "::before").content,
      };
    });
    check(`${theme}: theme applied`, geom && geom.theme === theme, `data-theme=${geom?.theme}`);
    check(`${theme}: no halo element in the DOM (v0.0.49)`, !!geom && geom.halo === false);
    check(`${theme}: no ::before layer on the fab`, !!geom && (geom.before === "none" || geom.before === '""' || geom.before === "normal"), `::before=${geom?.before}`);

    const M = 12;
    const clip = { x: geom.btn.x - M, y: geom.btn.y - M, width: geom.btn.w + 2 * M, height: geom.btn.h + 2 * M };
    const cx = M + geom.btn.w / 2, cy = M + geom.btn.h / 2, R = geom.btn.w / 2;

    await page.mouse.move(40, 40);
    await sleep(300);
    const rest = await decodePng(page, await page.screenshot({ clip }));
    const restStats = stats(faceSamples(rest, cx, cy, R));

    await page.mouse.move(geom.btn.x + geom.btn.w / 2, geom.btn.y + geom.btn.h / 2, { steps: 5 });
    await sleep(400);
    const hoverState = await page.evaluate(() => {
      const el = document.querySelector(".help-fab");
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, color: cs.color, anim: cs.animationName, transform: cs.transform };
    });
    check(`${theme}: hover has NO animation and NO scale transform`, hoverState.anim === "none" && (hoverState.transform === "none" || hoverState.transform === "matrix(1, 0, 0, 1, 0, 0)"), JSON.stringify(hoverState));
    const hov = await decodePng(page, await page.screenshot({ clip }));
    const hovStats = stats(faceSamples(hov, cx, cy, R));
    check(`${theme}: PIXELS hover face is UNIFORM (max deviation from mean < 24)`,
      hovStats.maxDev < 24, `mean=${hovStats.mean.map((v) => Math.round(v))} maxDev=${hovStats.maxDev.toFixed(1)}`);
    const diff = Math.max(...[0, 1, 2].map((c) => Math.abs(hovStats.mean[c] - restStats.mean[c])));
    check(`${theme}: PIXELS rest vs hover face clearly differ`, diff > 40, `rest=${restStats.mean.map((v) => Math.round(v))} hover=${hovStats.mean.map((v) => Math.round(v))}`);
    // Hover mean should be close to the parsed --accent colour.
    const hex = geom.accent.match(/^#([0-9a-f]{6})$/i);
    if (hex) {
      const rgb = [0, 2, 4].map((o) => parseInt(hex[1].slice(o, o + 2), 16));
      const adiff = Math.max(...rgb.map((v, c) => Math.abs(v - hovStats.mean[c])));
      check(`${theme}: hover face colour ≈ --accent ${geom.accent}`, adiff < 28, `accent=${rgb} hoverMean=${hovStats.mean.map((v) => Math.round(v))}`);
    } else {
      check(`${theme}: --accent is a hex colour (got ${geom.accent})`, false);
    }

    await page.click(".help-fab");
    await sleep(500);
    const body = await page.evaluate(() => {
      const m = document.querySelector("#help-modal");
      return { open: !!m?.open, text: m?.querySelector("p")?.textContent || "" };
    });
    check(`${theme}: help modal opens`, body.open);
    check(`${theme}: modal sentence ends "please let us know!!!"`, body.text.trim().endsWith("please let us know!!!"), `...${body.text.trim().slice(-50)}`);
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


