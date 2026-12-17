

// Manage — greyed-out cleaner checkboxes toast why (v0.0.36 §1).
// End to end in real headless Chromium against a fresh seed:
//
//   * fresh seed (master flag off): the cleaner row's three boxes
//     are disabled + greyed, their labels carry `.master-gated`,
//     and they are the ONLY disabled inputs on the whole Manage
//     page (the audit: no other master-gated control exists there).
//   * a REAL mouse click on a greyed box toasts (b): "Turn on
//     “Enable Active Directory / DNS tools” in Site settings
//     first, then you can turn the cleaner on." — the click used
//     to die silently, because a disabled checkbox fires NO click
//     event of its own in Chrome (measured: elementFromPoint
//     finds the INPUT and zero click events reach the form); the
//     fix is `pointer-events: none` on the disabled input
//     (app.css) so the click lands on its parent label and
//     bubbles to manage.ts §5.
//   * ticking the master switch WITHOUT saving, then clicking a
//     greyed box, toasts (a): "Save “Enable Active Directory /
//     DNS tools” first, then you can turn the cleaner on." — and
//     the box stays disabled and unchecked (the toast is the only
//     effect; nothing is marked dirty).
//   * clicking an ENABLED box (the board's Homepage box) toasts
//     nothing about the master switch.
//   * saving the master switch enables the three boxes and the
//     `.master-gated` labels are gone; clicking a now-enabled
//     cleaner box toggles it with no toast.
//
// Run: node frontend/tests/manage-greyed-toast.test.mjs
//   (starts its own server on a random port and kills it)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-manage-greyed-toast-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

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
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

const TURN_ON_FIRST = "Turn on “Enable Active Directory / DNS tools” in Site settings first, then you can turn the cleaner on.";
const SAVE_FIRST = "Save “Enable Active Directory / DNS tools” first, then you can turn the cleaner on.";

let server;
async function startServer() {
  server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}
async function stopServer() {
  if (server) {
    const s = server;
    server = null;
    s.kill("SIGTERM");
    await Promise.race([new Promise((r) => s.once("exit", r)), sleep(3000)]);
  }
}

let browser;
try {
  await startServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(400);

  // ---- fresh seed: the audit + the greyed row ----------------------
  const audit = await page.evaluate(() => {
    const disabled = [...document.querySelectorAll("#manage-apps-form input:disabled")].map((c) => c.name);
    const gated = [...document.querySelectorAll("label.master-gated")].length;
    const allDisabled = [...document.querySelectorAll("input:disabled, button:disabled, select:disabled")]
      .map((el) => el.name || el.id || el.tagName);
    return { disabled, gated, allDisabled };
  });
  // v0.0.45: the row's boxes are the shared 2x2 grid's FOUR cells.
  check("greyed-toast: cleaner row's four grid boxes are the disabled ones",
    JSON.stringify(audit.disabled) === JSON.stringify(["vis_dns-dhcp-cleaner_homepage_anon", "vis_dns-dhcp-cleaner_homepage_user", "vis_dns-dhcp-cleaner_navbar_anon", "vis_dns-dhcp-cleaner_navbar_user"]),
    JSON.stringify(audit.disabled));
  check("greyed-toast: exactly four .master-gated labels (one per box)", audit.gated === 4, `got ${audit.gated}`);
  // v0.0.73: the Role access matrix's admin column is 11 more
  // disabled boxes (access_admin_*), checked + disabled by
  // design — admin is always read/write and cannot be unticked.
  check("greyed-toast: no other disabled control anywhere on the Manage page",
    audit.allDisabled.filter((n) => !n.startsWith("access_admin_")).length === 4 &&
    audit.allDisabled.filter((n) => n.startsWith("access_admin_")).length === 11,
    JSON.stringify(audit.allDisabled));

  // A real mouse click on a greyed box: scroll it into the
  // viewport first (it sits below the fold at 900px height) and
  // click its centre — the same click a user makes.
  const clickCleanerBox = async () => {
    const pt = await page.evaluate(() => {
      const c = document.querySelector('tr[data-app-row="dns-dhcp-cleaner"] input[type="checkbox"]');
      c.scrollIntoView({ block: "center" });
      const b = c.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    });
    await sleep(200);
    await page.mouse.click(pt.x, pt.y);
    await sleep(400);
  };
  const lastToast = () => page.evaluate(() => {
    const t = [...document.querySelectorAll("#toasts .toast")];
    return t.length ? t[t.length - 1].textContent : "";
  });
  const toastCount = () => page.evaluate(() => document.querySelectorAll("#toasts .toast").length);

  await clickCleanerBox();
  check("greyed-toast: click on greyed box (master off) toasts turn-on-first",
    (await lastToast()) === TURN_ON_FIRST, JSON.stringify(await lastToast()));

  // ---- an enabled box toasts nothing -------------------------------
  const beforeEnabled = await toastCount();
  await page.evaluate(() => {
    const c = document.querySelector('tr[data-app-row="board"] input[name="vis_board_homepage_anon"]');
    c.scrollIntoView({ block: "center" });
  });
  await sleep(200);
  const boardPt = await page.evaluate(() => {
    const c = document.querySelector('tr[data-app-row="board"] input[name="vis_board_homepage_anon"]');
    const b = c.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  await page.mouse.click(boardPt.x, boardPt.y);
  await sleep(400);
  const afterEnabled = await page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((t) => t.textContent));
  check("greyed-toast: clicking an enabled box toasts nothing about the master switch",
    !afterEnabled.slice(beforeEnabled).some((t) => t.includes("Active Directory / DNS tools")),
    JSON.stringify(afterEnabled.slice(beforeEnabled)));
  // The board click toggled a box (dirty now) — reload to discard.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(400);

  // ---- master ticked but NOT saved ---------------------------------
  await page.evaluate(() => {
    document.querySelector('input[name="ad_tools_enabled"]').checked = true;
  });
  await clickCleanerBox();
  check("greyed-toast: click with master checked-but-unsaved toasts save-first",
    (await lastToast()) === SAVE_FIRST, JSON.stringify(await lastToast()));
  check("greyed-toast: the toast is the only effect — box still disabled and unchecked",
    await page.evaluate(() => {
      const c = document.querySelector('tr[data-app-row="dns-dhcp-cleaner"] input[type="checkbox"]');
      return c.disabled === true && c.checked === false;
    }));

  // ---- save the master switch: boxes enable, toasts stop -----------
  await page.evaluate(async () => {
    const form = document.querySelector("#manage-site-form");
    await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
  });
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(400);
  check("greyed-toast: after saving master on, the three boxes are enabled",
    await page.evaluate(() => [...document.querySelectorAll('tr[data-app-row="dns-dhcp-cleaner"] input[type="checkbox"]')].every((c) => !c.disabled)));
  check("greyed-toast: after saving master on, no .master-gated labels remain",
    await page.evaluate(() => document.querySelectorAll("label.master-gated").length === 0));
  const toastsBefore = await toastCount();
  await clickCleanerBox();
  check("greyed-toast: clicking a now-enabled cleaner box toggles it with no toast",
    (await page.evaluate(() => document.querySelector('tr[data-app-row="dns-dhcp-cleaner"] input[type="checkbox"]').checked === true))
    && (await toastCount()) === toastsBefore,
    `toasts ${toastsBefore} -> ${await toastCount()}`);

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  await stopServer();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




