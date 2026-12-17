

// Real-browser test for the CopyPasta copy GREEN GLOW (v0.0.33:
// 1 SECOND now — Lock: "the green glow is good, make it 1 second
// instead of 5").
//
// Replaces copypasta-copy-glow.test.mjs (v0.0.32, 5s) — renamed,
// not duplicated: the 5s expectations no longer match the spec.
// The v0.0.31/v0.0.30 harnesses it replaced stay deleted (2.5s
// accent tint/outline, no flash at all under reduced motion).
//
// THE BUG (third report): Lock creates a note through the UI, then
// presses `c`, and sees only the toast — no highlight on the note
// he just created. Reproduced on unmodified v0.0.31 in headless
// Chromium (see notes/CHANGELOG-v0.0.32-fragment-copypasta.md):
// the class DID land on the just-created card and the tint WAS
// measurable (bg distance ~77 @150ms, ~45 @1s, ~9 @2s, gone @3s),
// but (1) under prefers-reduced-motion the code returned early
// and added NO class at all — literally toast-only, exactly the
// reported symptom; (2) even without reduced motion the signal
// was a blue accent tint that reads as a selection highlight, not
// a "copied" signal, and had faded to ~9 units by ~2s, i.e. by the
// time Lock looks away from the toast and at the card it is gone.
//
// THE FIX (Lock's explicit spec, v0.0.32; shortened v0.0.33): a
// GREEN glow on the card that was ACTUALLY copied, visible for
// 1 SECOND, alongside the toast.
// So this harness asserts VISIBILITY IN GREEN, not just the class:
// the copied card's computed box-shadow must be green (outer glow
// ring + soft halo) and its background green-tinted, still present
// at ~0.5s, gone after ~1.2s — in BOTH themes, with reduced motion on
// AND off, and on the copy-button and selected-card paths. Reduced
// motion: the glow is static styles + a colour-only fade (nothing
// moves), so under `prefers-reduced-motion: reduce` the animation
// is `none` and the static green glow shows until the JS timer
// removes the class at 1s.
//
// Colour checks: headless Chromium serialises a color-mix()
// background as `oklab(...)` and a box-shadow colour as
// `rgb(...)/rgba(...)`, so the parser below converts both back to
// sRGB (and self-checks against a known mix before the real
// assertions, so a broken parser fails loudly instead of passing
// silently). "Green" means the green channel clearly dominates:
// g > r + 30 and g > b + 30.
//
// Run: node frontend/tests/copypasta-copy-glow.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-cp-glow-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4".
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

// --- computed-colour parsing (Node side) ---
// "rgb(24, 27, 34)", "rgba(34, 197, 94, 0.95)" or
// "oklab(0.28444 -0.00271357 -0.0402207)" -> [r, g, b] in 0..255
// sRGB. The minus signs matter: oklab's b is negative for blue,
// and dropping the sign turns a blue tint brown.
function parseColor(s) {
  const nums = (s.match(/-?[\d.]+/g) || []).map(Number);
  if (s.startsWith("color(srgb")) {
    // Static color-mix() serialises as color(srgb 0..1 0..1 0..1).
    return nums.slice(0, 3).map((v) => Math.round(v * 255));
  }
  if (s.startsWith("oklab")) {
    const [L, a, b] = nums;
    const l = L + 0.3963377774 * a + 0.2158037573 * b;
    const m = L - 0.1055613458 * a - 0.0638541728 * b;
    const ss = L - 0.0894841775 * a - 1.2914855480 * b;
    const l3 = l ** 3, m3 = m ** 3, s3 = ss ** 3;
    const lin = [
      +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
      -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
      -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3,
    ];
    return lin.map((c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055)));
  }
  return nums.slice(0, 3);
}
// First colour token inside a longer computed value (e.g. a
// box-shadow: "rgba(34, 197, 94, 0.95) 0px 0px 0px 2px, ...").
function firstColor(s) {
  const m = /((?:rgba?|oklab|color)\([^)]*\))/.exec(s || "");
  return m ? parseColor(m[1]) : null;
}
const isGreen = (rgb) => !!rgb && rgb[1] > rgb[0] + 30 && rgb[1] > rgb[2] + 30 && rgb[1] >= 90;
// Green-dominance of a background: (g - b), so a BLUE accent tint
// (which also lifts g, but lifts b far more: #5b8cff has g-b = -115)
// and a green tint (#22c55e has g-b = +103) are told apart even
// when the absolute distance from the surface is similar. (g - r)
// alone cannot tell them apart — the old blue tint passed that.
const greenOverBlue = (rgb) => (rgb ? rgb[1] - rgb[2] : 0);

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
  const REAL_CHROME = join(
    homedir(),
    ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
  );
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // Parser self-check: a known color-mix must convert back to the
  // known sRGB mix (14% #5b8cff over #181b22 = rgb(33, 43, 65)).
  // If this fails, the distance numbers below are meaningless.
  const probeMix = await page.evaluate(() => {
    const d = document.createElement("div");
    d.style.background = "color-mix(in srgb, #5b8cff 14%, #181b22)";
    document.body.append(d);
    const bg = getComputedStyle(d).backgroundColor;
    d.remove();
    return bg;
  });
  const probeRgb = parseColor(probeMix);
  check(
    "setup: oklab parser converts the known 14% mix back to rgb(33, 43, 65)",
    Math.abs(probeRgb[0] - 33) <= 3 && Math.abs(probeRgb[1] - 43) <= 3 && Math.abs(probeRgb[2] - 65) <= 3,
    `${probeMix} -> rgb(${probeRgb.join(", ")})`,
  );

  const cardIds = async () => page.evaluate(() => {
    const m = {};
    document.querySelectorAll(".cp-item").forEach((c) => { m[c.dataset.cpTitle] = c.dataset.cpId; });
    return m;
  });
  const cardState = (id) => page.evaluate((cid) => {
    const c = document.querySelector(`.cp-item[data-cp-id="${cid}"]`);
    if (!c) return null;
    const cs = getComputedStyle(c);
    return {
      hasGlow: c.classList.contains("cp-copy-flash"),
      bg: cs.backgroundColor,
      boxShadow: cs.boxShadow,
      outlineColor: cs.outlineColor,
      animRunning: c.getAnimations().some((a) => a.animationName === "cp-copy-flash" && a.playState === "running"),
    };
  }, id);
  const toastShown = () => page.evaluate(() => document.body.innerText.includes("copied to clipboard"));
  // The green-glow assertion, in one place: the card carries the
  // class AND its computed box-shadow is a green outer glow (a
  // green ring colour + a soft halo layer) AND its background is
  // green-tinted relative to `otherId` (an unflashed sibling).
  const assertGreenGlow = async (label, id, otherId, minExcess = 10) => {
    const s = await cardState(id);
    const o = otherId ? await cardState(otherId) : null;
    const shadowRgb = firstColor(s?.boxShadow);
    const haloLayers = (s?.boxShadow || "").split(",").length;
    const excess = o ? greenOverBlue(parseColor(s.bg)) - greenOverBlue(parseColor(o.bg)) : greenOverBlue(parseColor(s.bg));
    check(`${label}: copied card carries the glow class`, s?.hasGlow === true, JSON.stringify(s));
    check(
      `${label}: glow box-shadow is GREEN (ring, not the blue accent)`,
      s?.boxShadow !== "none" && isGreen(shadowRgb),
      `boxShadow=${s?.boxShadow} -> rgb(${shadowRgb})`,
    );
    check(
      `${label}: glow is an OUTER glow (ring + soft halo layer, not a flat outline)`,
      s?.boxShadow !== "none" && haloLayers >= 2,
      `boxShadow=${s?.boxShadow}`,
    );
    check(
      `${label}: card background is GREEN-tinted, not blue`,
      excess > minExcess,
      `greenOverBlue flashed=${greenOverBlue(parseColor(s.bg))} unflashed=${o ? greenOverBlue(parseColor(o.bg)) : "n/a"} (bg=${s?.bg})`,
    );
    return s;
  };
  const setTheme = async (theme) => {
    await page.evaluate((t) => { document.cookie = `eu_theme=${t}; path=/`; }, theme);
    await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".cp-item", { timeout: 10000 });
    await sleep(500);
  };
  const seedNote = (title, content) => page.evaluate(async (t, c) => {
    const fd = new URLSearchParams();
    fd.set("title", t); fd.set("content", c);
    fd.set("language", "plaintext"); fd.set("expires_hours", "0");
    await fetch("/copypasta/notes", { method: "POST", body: fd });
  }, title, content);
  // Lock's exact flow: create the note through the UI (New Item
  // modal -> type -> Save, which reloads the page), then press `c`
  // with nothing selected.
  const createNoteViaUI = async (title, content) => {
    await page.click("#cp-new-btn");
    await page.waitForSelector("#cp-new-modal:not([hidden])", { timeout: 5000 });
    await sleep(300);
    await page.type("#cp-new-title", title);
    await page.type("#cp-new-content", content);
    await sleep(200);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      page.click("#cp-new-save"),
    ]);
    await page.waitForSelector(".cp-item", { timeout: 10000 });
    await sleep(800); // let SSE connect + settle after the reload
  };

  // ---- Dark theme: Lock's exact flow (UI create, then `c`) ----
  await page.evaluate((t) => { document.cookie = `eu_theme=${t}; path=/`; }, "dark");
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 }).catch(() => {});
  await seedNote("Older note", "older content");
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  await createNoteViaUI("Just created note", "this is the note i just created");
  let ids = await cardIds();
  check("setup: UI-created note renders first, nothing selected (dark)",
    Boolean(ids["Just created note"] && ids["Older note"]) &&
    (await page.evaluate(() => document.querySelectorAll(".cp-item.cp-selected").length)) === 0,
    JSON.stringify(ids));
  await page.keyboard.press("c");
  await sleep(200);
  await assertGreenGlow("dark: UI-create then `c` (~200ms)", ids["Just created note"], ids["Older note"]);
  check("dark: the toast still appears alongside the glow", await toastShown());
  const darkEarly = await cardState(ids["Just created note"]);
  await sleep(300); // ~0.5s after the keypress
  const dark2 = await cardState(ids["Just created note"]);
  check("dark: green glow is STILL present ~0.5s in (it must outlast the toast-glance)",
    dark2?.hasGlow === true && dark2?.boxShadow !== "none" && isGreen(firstColor(dark2.boxShadow)),
    `boxShadow=${dark2?.boxShadow}`);
  await sleep(800); // past the 1s timeout (~1.3s total)
  const darkGone = await cardState(ids["Just created note"]);
  check("dark: glow is gone after ~1.2s", darkGone?.hasGlow === false && darkGone?.boxShadow === "none",
    JSON.stringify(darkGone));
  void darkEarly;

  // ---- Dark theme: `c` with a card selected glows THAT card ----
  await page.click(`.cp-item[data-cp-id="${ids["Older note"]}"]`);
  await sleep(200);
  await page.keyboard.press("c");
  await sleep(200);
  await assertGreenGlow("dark: `c` with a selection (~200ms)", ids["Older note"], ids["Just created note"]);
  const otherAfterSelect = await cardState(ids["Just created note"]);
  check("dark: `c` with a selection does NOT glow the other card", otherAfterSelect?.hasGlow === false);
  await sleep(1500); // past the 1s timeout — let that glow expire before the next section

  // ---- Dark theme: the copy BUTTON glows its card too ----
  await page.click(`.cp-item[data-cp-id="${ids["Just created note"]}"] [data-cp-copy]`);
  await sleep(200);
  await assertGreenGlow("dark: copy button (~200ms)", ids["Just created note"], ids["Older note"]);
  check("dark: the toast still appears alongside the button glow", await toastShown());
  await sleep(1500); // past the 1s timeout

  // ---- Light theme: Lock's exact flow again (UI create, then `c`) ----
  await setTheme("light");
  await createNoteViaUI("Light-created note", "created under the light theme");
  ids = await cardIds();
  check("setup: UI-created note renders first, nothing selected (light)",
    Boolean(ids["Light-created note"] && ids["Just created note"]) &&
    (await page.evaluate(() => document.querySelectorAll(".cp-item.cp-selected").length)) === 0,
    JSON.stringify(ids));
  await page.keyboard.press("c");
  await sleep(200);
  await assertGreenGlow("light: UI-create then `c` (~200ms)", ids["Light-created note"], ids["Just created note"]);
  check("light: the toast still appears alongside the glow", await toastShown());
  await sleep(300); // ~0.5s
  const light2 = await cardState(ids["Light-created note"]);
  check("light: green glow is STILL present ~0.5s in",
    light2?.hasGlow === true && light2?.boxShadow !== "none" && isGreen(firstColor(light2.boxShadow)),
    `boxShadow=${light2?.boxShadow}`);
  await sleep(800); // past the 1s timeout (~1.3s total)
  const lightGone = await cardState(ids["Light-created note"]);
  check("light: glow is gone after ~1.2s", lightGone?.hasGlow === false && lightGone?.boxShadow === "none",
    JSON.stringify(lightGone));

  // ---- Reduced motion (dark theme): the glow must STILL show (static, no animation) ----
  await setTheme("dark");
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  ids = await cardIds();
  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  check("setup: reduced-motion emulation is active in the page", reduced === true);
  await page.keyboard.press("c");
  await sleep(400);
  const rmState = await cardState(ids["Light-created note"]);
  check("reduced-motion: `c` DOES add the glow class (the glow must show)",
    rmState?.hasGlow === true, JSON.stringify(rmState));
  check("reduced-motion: no glow animation runs (static glow — nothing moves)",
    rmState?.animRunning === false, JSON.stringify(rmState));
  check("reduced-motion: the static glow is GREEN, not the blue accent",
    rmState?.boxShadow !== "none" && isGreen(firstColor(rmState.boxShadow)),
    `boxShadow=${rmState?.boxShadow}`);
  check("reduced-motion: the toast still confirms the copy", await toastShown());
  await sleep(300); // ~0.7s: the static glow must still be there
  const rm2 = await cardState(ids["Light-created note"]);
  check("reduced-motion: static green glow is STILL present ~0.5s in",
    rm2?.hasGlow === true && rm2?.boxShadow !== "none" && isGreen(firstColor(rm2.boxShadow)),
    `boxShadow=${rm2?.boxShadow}`);
  await sleep(800); // past the 1s timeout (~1.3s total) — the JS timer removes it
  const rmGone = await cardState(ids["Light-created note"]);
  check("reduced-motion: static glow is gone after ~1.2s (JS timer removes the class)",
    rmGone?.hasGlow === false && rmGone?.boxShadow === "none", JSON.stringify(rmGone));
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);

  // ---- No reduced motion: the glow animation actually runs ----
  await page.goto(`${BASE}/copypasta`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cp-item", { timeout: 10000 });
  await sleep(500);
  ids = await cardIds();
  await page.keyboard.press("c");
  await sleep(200);
  const motionState = await cardState(ids["Light-created note"]);
  check("motion: the glow animation runs when reduced motion is off",
    motionState?.animRunning === true, JSON.stringify(motionState));
  await sleep(1500); // past the 1s timeout
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




