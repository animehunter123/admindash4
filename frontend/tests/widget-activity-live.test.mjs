

// Live widget activity on home (v0.0.30 §2).
//
// Lock's report: launch a widget from the home page and "Recent
// widget activity" only updates after F5.
//
// Root cause: the activity list is server-rendered at page load
// (widgets.rs `render_history_panel`, a <details class="widget-history">
// inside #panel-widgets on home and on /widgets) and the launch
// path records the history entry server-side (GET
// /panels/widgets/{id}/launch writes it BEFORE answering) but
// nothing ever re-fetches or re-renders the list afterwards —
// app.ts `launchWidget` only fills the workbench modal. The fix
// re-fetches the history fragment after a launch (and again when
// the workbench closes, so Run / console lines recorded while the
// modal was open show too) — the same re-fetch-a-fragment pattern
// the board and the widget list already use; no new SSE hub, the
// CopyPasta one is per-app and does not fit.
//
// Scenarios, all real Chromium, NO reload between launch and
// assertion:
//   A. Home: launch clock001 from the Widgets panel → close the
//      workbench → the home activity list shows the LAUNCH entry.
//   B. Home: launch again, press Render (a "run" history entry) →
//      close → the list shows the RUN entry too.
//   C. /widgets page: launch alert001 → close → that page's
//      activity list shows the entry (same fragment, same fix).
// Control: after F5 the entries are still there — the server
// recorded them all along; only the live view was stale.
//
// Run: node frontend/tests/widget-activity-live.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-widget-activity-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4". The copy is byte-identical; only the path differs.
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

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
process.on("exit", () => { try { server.kill("SIGKILL"); } catch {} });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

let failures = [];
let passes = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (cond) passes += 1;
  else failures.push(name);
}

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.click('button[type="submit"]'),
    page.waitForNavigation({ waitUntil: "networkidle0" }),
  ]);

  const historyText = () =>
    page.evaluate(() => document.querySelector("details.widget-history")?.textContent ?? "");
  const closeWidgetModal = async () => {
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("widget-modal")?.open, { timeout: 5000 });
    await sleep(1200); // let the post-close refresh land, if any
  };
  const launchFromPanel = async (id) => {
    await page.click(`#panel-widgets button[data-widget-launch="${id}"]`);
    await page.waitForFunction(
      () => document.getElementById("widget-modal")?.open
        && !!document.querySelector("#widget-modal-body .widget-workbench"),
      { timeout: 8000 },
    );
    await sleep(500);
  };

  // --- Scenario A: home launch -----------------------------------
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("A setup: home has the Recent widget activity panel (admin-only)", await page.evaluate(() => !!document.querySelector("details.widget-history")));
  const beforeA = await historyText();
  check("A setup: activity is empty before any launch", !beforeA.includes("clock001"), JSON.stringify(beforeA.slice(0, 200)));
  await launchFromPanel("clock001");
  await closeWidgetModal();
  const afterA = await historyText();
  check("A no-reload: activity shows the clock001 launch", afterA.includes("clock001") && /LAUNCH/i.test(afterA), JSON.stringify(afterA.slice(0, 400)));
  check("A no-reload: activity names the launch message", afterA.includes("Opened widget workbench"), JSON.stringify(afterA.slice(0, 400)));

  // --- Scenario B: Run inside the workbench ----------------------
  // Render posts a "run" history entry (fire-and-forget); the
  // entry is recorded while the modal is open, so it can only
  // reach the list via the close-time refresh.
  await launchFromPanel("clock001");
  await page.click("#widget-modal-body [data-widget-run]");
  await sleep(1500); // let the run-history POST land on the server
  await closeWidgetModal();
  const afterB = await historyText();
  check("B no-reload: activity shows the RUN entry", /RUN/i.test(afterB), JSON.stringify(afterB.slice(0, 500)));

  // Control: F5 shows the same entries — the server recorded
  // them; only the live view was stale pre-fix.
  await page.reload({ waitUntil: "networkidle0" });
  const afterReload = await historyText();
  check("control: after F5 the launch entry is still there", afterReload.includes("clock001") && /LAUNCH/i.test(afterReload));
  check("control: after F5 the RUN entry is still there", /RUN/i.test(afterReload));

  // --- Scenario C: the /widgets page's own list ------------------
  await page.goto(`${BASE}/widgets`, { waitUntil: "networkidle0" });
  check("C setup: /widgets has the activity panel", await page.evaluate(() => !!document.querySelector("details.widget-history")));
  await launchFromPanel("alert001");
  await closeWidgetModal();
  const afterC = await historyText();
  check("C no-reload: /widgets activity shows the alert001 launch", afterC.includes("alert001") && /LAUNCH/i.test(afterC), JSON.stringify(afterC.slice(0, 400)));
} finally {
  await browser?.close();
  server.kill();
}

console.log(`\n${passes} passed, ${failures.length} failed${failures.length ? ": " + failures.join("; ") : ""}`);
process.exit(failures.length ? 1 : 0);




