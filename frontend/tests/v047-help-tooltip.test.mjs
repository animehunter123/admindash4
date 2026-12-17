
// admindash4 v0.0.47 (item 3) — the visitor help button: a
// spin that actually animates, and a tooltip that waits a
// full 3 seconds.
//
// Figa on v0.0.46: the hover ring was conic but he saw NO
// rotation (the @property --help-angle animation does not run
// in his browser), and the tooltip should read "Help for
// visitors" only after hovering for 3 SECONDS. v0.0.47 spins
// the ring LAYER with a plain transform keyframe animation
// (supported everywhere @property is not) over an asymmetric
// conic gradient, and the tooltip is a CSS ::after whose
// transition carries a 3 s delay — pure CSS, so no timer can
// drift, fire early, or survive the pointer leaving.
//
// What this proves in real Chromium (anon on the homepage,
// the only place the fab renders):
//   1. v0.0.49 (item 4, stale guard updated): there is NO ring
//      layer any more — no .help-fab-halo element, no spin.
//      Hover is a plain solid fill (pixel uniformity proof is
//      in the v048 suite). This suite keeps the tooltip timing.
//   2. The tooltip (text "Help for visitors", from the
//      catalog via data-tip) is NOT visible at ~1.2 s of
//      continuous hover.
//   3. It IS visible after > 3 s of continuous hover.
//   4. It disappears when the pointer leaves.
//
// Run: node frontend/tests/v047-help-tooltip.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v047help-"));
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
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await sleep(400);

  const fab = await page.evaluate(() => {
    const el = document.querySelector(".help-fab");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, tip: el.getAttribute("data-tip"), title: el.getAttribute("title") };
  });
  check("help fab renders for anon on home", !!fab);
  check("tooltip text comes from the catalog key (data-tip)", fab.tip === "Help for visitors", `data-tip=${fab.tip}`);
  check("no native title (it would fire at ~1 s and double up)", fab.title === null);

  const tipState = () => page.evaluate(() => {
    const el = document.querySelector(".help-fab");
    const cs = getComputedStyle(el, "::after");
    return { opacity: parseFloat(cs.opacity), visibility: cs.visibility, content: cs.content };
  });

  // Hover and hold: v0.0.49 — assert NO halo/spin, then timing.
  await page.mouse.move(fab.x, fab.y, { steps: 3 });
  await sleep(300);
  const haloGone = await page.evaluate(() => !document.querySelector(".help-fab-halo")
    && getComputedStyle(document.querySelector(".help-fab")).animationName === "none");
  check("v0.0.49: no halo element and no spin animation on hover", haloGone);
  await sleep(600);

  // ~1.5 s into the hover now — the tooltip must still be hidden.
  await sleep(600);
  const early = await tipState();
  check("tooltip NOT visible at ~1.5 s hover", early.opacity === 0 && early.visibility === "hidden", JSON.stringify(early));
  check("tooltip content is the catalog text", early.content.includes("Help for visitors"), early.content);

  // Past 3 s of continuous hover — visible.
  await sleep(2100);
  const late = await tipState();
  check("tooltip IS visible after > 3 s hover", late.opacity > 0.9 && late.visibility === "visible", JSON.stringify(late));

  // Leave — gone (and the spin stops with the hover).
  await page.mouse.move(40, 40);
  await sleep(700);
  const gone = await tipState();
  check("tooltip disappears on mouse-leave", gone.opacity === 0 && gone.visibility === "hidden", JSON.stringify(gone));
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


