
// admindash4 v0.0.51 (item 3) — the Button Board quick toggle
// must be a pure no-op (besides the toast) when the
// administrator has the Button Board disabled for the
// visitor's audience.
//
// Bug: with the homepage section not rendered at all,
// clicking the sidebar toggle toasted "Button Board is
// hidden by the administrator" — correct — but STILL flipped
// aria-pressed and wrote localStorage ad4_bb_local, so the
// button claimed a change that never happened. The fix
// returns before any state write in that case.
//
// Proves, through the real UI:
//   1. Disabled setup (both logged-out visibility boxes off):
//      no homepage section; click -> toast; aria-pressed and
//      localStorage byte-identical before/after; second click
//      the same.
//   2. Admin re-enables the logged-out boxes in Manage: the
//      section renders and the toggle works normally again
//      (pressed flips, localStorage written, section hides).
//
// Run: node frontend/tests/v051-bb-toggle-disabled.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v051bb-"));
const PORT = 12000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Pre-seed from the shipped seed with the Button Board hidden
// from logged-out visitors everywhere (the old single
// `homepage` flag migrates to homepage_anon=false).
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  for (const a of seed.apps) {
    if (a.id === "buttonboard") a.visibility = { homepage: false, navbar_anon: false, navbar_logged_in: true };
  }
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed));
  writeFileSync(join(DATA, "usage-video.mp4"), "");
}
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
const dataFile = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const anonCtx = await browser.createBrowserContext();
  const anon = await anonCtx.newPage();
  await anon.setViewport({ width: 1600, height: 1000 });
  await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  const state = () => anon.evaluate(() => ({
    section: !!document.querySelector("#panel-buttonboard"),
    pressed: document.querySelector(".side-bb-toggle")?.getAttribute("aria-pressed") ?? null,
    ls: localStorage.getItem("ad4_bb_local"),
    toast: [...document.querySelectorAll(".toast")].map((t) => t.textContent ?? "").join(" | "),
  }));

  // v0.0.63 (item 5) SUPERSEDES the v0.0.51 behaviour this
  // harness was written for: the Manage boxes set only the
  // DEFAULT, the section always renders (hidden), and the
  // toggle ALWAYS reveals — no administrator toast.
  const s0 = await state();
  check("disabled: section rendered but hidden by default", s0.section === true && s0.pressed === "false", JSON.stringify(s0));
  check("disabled: toggle button present in sidebar", s0.pressed !== null, JSON.stringify(s0));

  await anon.click(".side-bb-toggle");
  await sleep(400);
  const s1 = await state();
  check("disabled click: NO administrator toast", !/hidden by the administrator/i.test(s1.toast), s1.toast);
  check("disabled click: aria-pressed flips to true (revealed)", s1.pressed === "true", `before=${s0.pressed} after=${s1.pressed}`);
  check("disabled click: localStorage records the reveal", s1.ls === "1", `before=${s0.ls} after=${s1.ls}`);

  await anon.click(".side-bb-toggle");
  await sleep(400);
  const s2 = await state();
  check("disabled click 2: hides again", s2.pressed === "false" && s2.ls === "0", JSON.stringify(s2));

  // --- Admin re-enables the logged-out boxes -------------------
  const adminCtx = await browser.createBrowserContext();
  const admin = await adminCtx.newPage();
  await admin.setViewport({ width: 1600, height: 1000 });
  await admin.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await admin.type('input[name="username"]', "admin");
  await admin.type('input[name="password"]', "admin");
  await Promise.all([admin.waitForNavigation({ waitUntil: "networkidle0" }), admin.keyboard.press("Enter")]);
  await admin.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await admin.evaluate(() => {
    for (const name of ["vis_buttonboard_homepage_anon", "vis_buttonboard_navbar_anon"]) {
      const box = document.querySelector(`input[name="${name}"]`);
      if (box && !box.checked) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
    }
  });
  await Promise.all([
    admin.waitForNavigation({ waitUntil: "networkidle0", timeout: 15000 }).catch(() => {}),
    admin.click('#manage-apps-form button[type="submit"]'),
  ]);
  await sleep(400);
  const vis = dataFile().apps.find((a) => a.id === "buttonboard")?.visibility;
  check("admin re-enabled both logged-out boxes", vis?.homepage_anon === true && vis?.navbar_anon === true, JSON.stringify(vis));

  await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const s3 = await state();
  check("enabled: section renders for anon", s3.section === true, JSON.stringify(s3));
  await anon.click(".side-bb-toggle");
  await sleep(400);
  const s4 = await anon.evaluate(() => ({
    visible: document.querySelector("#panel-buttonboard")?.checkVisibility() ?? false,
    pressed: document.querySelector(".side-bb-toggle")?.getAttribute("aria-pressed"),
    ls: localStorage.getItem("ad4_bb_local"),
  }));
  check("enabled: toggle shows the section and records the choice", s4.visible === true && s4.pressed === "true" && s4.ls === "1", JSON.stringify(s4));
  await anon.click(".side-bb-toggle");
  await sleep(400);
  const s5 = await anon.evaluate(() => ({
    visible: document.querySelector("#panel-buttonboard")?.checkVisibility() ?? false,
    pressed: document.querySelector(".side-bb-toggle")?.getAttribute("aria-pressed"),
    ls: localStorage.getItem("ad4_bb_local"),
  }));
  check("enabled: toggle hides it again", s5.visible === false && s5.pressed === "false" && s5.ls === "0", JSON.stringify(s5));
} finally {
  await browser?.close();
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "v051-bb-toggle-disabled: all passed" : `v051-bb-toggle-disabled: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


