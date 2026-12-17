
// admindash4 v0.0.49 (item 1) — the NEW visibility graying rule,
// driven through the real UI (Manage "Pages & sections" form)
// in headless Chromium, in BOTH nav modes:
//
//   grayed ⟺ BOTH logged-out boxes off (!homepage_anon &&
//   !navbar_anon) — the ONE shared helper
//   `AppVisibility::grayed`. The logged-in boxes no longer
//   affect graying. This supersedes the v0.0.45 rule (grayed
//   only when all four boxes were off).
//
// Cases (Kanban's row):
//   C: both anon off, navbar logged-in on        -> GRAY
//   A: only logged-in slots on (anon both off)   -> GRAY
//      (the two logged-in cases differ only in homepage_user,
//      proving the logged-in flags are irrelevant now)
//   B: homepage-anon on ALONE                    -> NOT grayed
//      (asserted on the Manage row, the surface that always
//      renders the app; in the navs the row is simply absent
//      because both navbar slots are off — navbar visibility
//      itself did not change in v0.0.49)
//   B2: homepage-anon on + navbar logged-in on   -> NOT grayed
//      (row present in both nav modes)
//   D: navbar-anon on (homepage off)             -> NOT grayed
// The eye modal's displayed state follows the same helper:
// its icon is eye-off exactly in the grayed cases.
//
// Run: node frontend/tests/v049-graying-browser.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v049gray-"));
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
const appVis = (id) => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8")).apps.find((a) => a.id === id)?.visibility;

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);

  // Set Kanban's four boxes through the REAL Manage form.
  async function setVis({ ha, hu, na, nu }) {
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
    await page.evaluate(({ ha, hu, na, nu }) => {
      const set = (n, on) => {
        const box = document.querySelector(`#manage-apps-form input[name="${n}"]`);
        box.checked = on;
        box.dispatchEvent(new Event("change", { bubbles: true }));
      };
      set("vis_kanban_homepage_anon", ha);
      set("vis_kanban_homepage_user", hu);
      set("vis_kanban_navbar_anon", na);
      set("vis_kanban_navbar_user", nu);
    }, { ha, hu, na, nu });
    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle0", timeout: 15000 }).catch(() => {}),
      page.click('#manage-apps-form button[type="submit"]'),
    ]);
    await page.waitForNetworkIdle({ timeout: 10000 }).catch(() => {});
    await sleep(300);
  }
  const manageRowOff = async () => {
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
    return page.evaluate(() => document.querySelector('tr[data-app-row="kanban"]')?.classList.contains("app-row-off"));
  };
  // Gray state in one nav mode: "gray" | "normal" | "absent",
  // plus the eye icon name rendered on the row.
  async function navState(mode) {
    await page.evaluate((m) => localStorage.setItem("ad4_nav_position", m), mode);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    await sleep(300);
    return page.evaluate((m) => {
      const sel = m === "top" ? '.topnav-apps a[href="/kanban"]' : '.side-apps a[href="/kanban"]';
      const a = document.querySelector(sel);
      if (!a) return { state: "absent", eye: null };
      const item = a.closest(".app-item");
      const use = item?.querySelector(".nav-vis use");
      const href = use?.getAttribute("href") ?? "";
      return { state: a.classList.contains("nav-hidden") ? "gray" : "normal", eye: href.split("#")[1] ?? null };
    }, mode);
  }
  async function expectBothModes(label, vis, want) {
    await setVis(vis);
    check(`${label}: data file carries the row`, JSON.stringify(appVis("kanban")) === JSON.stringify({
      homepage_anon: vis.ha, homepage_user: vis.hu, navbar_anon: vis.na, navbar_logged_in: vis.nu,
    }), JSON.stringify(appVis("kanban")));
    const left = await navState("left");
    const top = await navState("top");
    check(`${label}: LEFT nav ${want}`, left.state === want, JSON.stringify(left));
    check(`${label}: TOP nav ${want}`, top.state === want, JSON.stringify(top));
    return { left, top };
  }

  // --- C: both anon off, logged-in navbar on -> GRAY ----------
  const c = await expectBothModes("C both-anon-off + navbar-user on", { ha: false, hu: false, na: false, nu: true }, "gray");
  check("C: eye icon is eye-off (grayed state) in both modes", c.left.eye === "eye-off" && c.top.eye === "eye-off", JSON.stringify(c));
  check("C: Manage row is grayed (.app-row-off)", (await manageRowOff()) === true);

  // --- A: only logged-in slots on -> GRAY (formula case) ------
  // Differs from C only in homepage_user: the logged-in flags
  // no longer affect graying, so the outcome is identical.
  await expectBothModes("A only-logged-in slots on", { ha: false, hu: true, na: false, nu: true }, "gray");

  // --- B: homepage-anon on alone -> NOT grayed ----------------
  await setVis({ ha: true, hu: false, na: false, nu: false });
  check("B homepage-anon alone: Manage row NOT grayed", (await manageRowOff()) === false);
  const bLeft = await navState("left");
  const bTop = await navState("top");
  check("B homepage-anon alone: no grayed row in either nav (row absent — navbar slots off)",
    bLeft.state !== "gray" && bTop.state !== "gray", JSON.stringify({ bLeft, bTop }));

  // --- B2: homepage-anon on + navbar logged-in on -> NOT gray -
  const b2 = await expectBothModes("B2 homepage-anon on + navbar-user on", { ha: true, hu: false, na: false, nu: true }, "normal");
  check("B2: eye icon is eye (not grayed) in both modes", b2.left.eye === "eye" && b2.top.eye === "eye", JSON.stringify(b2));
  check("B2: Manage row NOT grayed", (await manageRowOff()) === false);

  // --- D: navbar-anon on alone (for logged-in presence add nu) -
  await expectBothModes("D navbar-anon on + navbar-user on", { ha: false, hu: false, na: true, nu: true }, "normal");
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(400);
}
console.log(failures === 0 ? "v049-graying-browser: all passed" : `v049-graying-browser: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


