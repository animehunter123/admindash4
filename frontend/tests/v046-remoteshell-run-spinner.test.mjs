
// admindash4 v0.0.46 (item 2) — the RemoteShell step-3 Run
// button spins and locks while a run is in flight.
//
// Figa: the Run button under "3. Run — and see the output per
// host" should show a spinner animation and not be clickable
// while running, then return to normal when the output is fully
// complete. remoteshell.ts confirmAndRun now holds setRunBusy
// for exactly the run promise's life (dispatchRun returns it;
// the runners settle only when every host's output has landed),
// clearing in a finally so error paths re-enable too.
//
// What this proves in real Chromium, with the run endpoint held
// open by request interception (a deliberately slow host):
//   1. During the run: the big Run button is disabled, carries
//      aria-busy, and contains the .ddc-spinner ring (whose
//      animation is running); the subnav Run is disabled too.
//   2. A second click during the run fires NO second request.
//   3. After the response lands: the button is re-enabled, the
//      spinner is gone, aria-busy is removed, the output shows,
//      and exactly ONE run request was ever made.
//
// Run: node frontend/tests/v046-remoteshell-run-spinner.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v046rs-"));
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
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "networkidle0" });
  await sleep(600);

  // Hold the run endpoint open for 2.6 s — the "slow host".
  let runRequests = 0;
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().includes("/api/remoteshell/execute")) {
      runRequests++;
      setTimeout(() => void req.continue().catch(() => {}), 2600);
    } else {
      void req.continue().catch(() => {});
    }
  });

  // v0.0.48 commented update: "Run as a script" now starts
  // CHECKED on the initial render, so this suite (which drives
  // the one-line command box) unchecks it first — a blind
  // set-checked, matching the state the suite always assumed.
  await page.evaluate(() => {
    const cb = document.getElementById("rs-is-script");
    if (cb?.checked) cb.click();
  });
  await sleep(200);

  // Fill a valid run (localhost bash echo) and click the big Run.
  await page.evaluate(() => {
    const set = (id, v) => {
      const el = document.getElementById(id);
      el.value = v;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    set("rs-target", "localhost");
    set("rs-command", "echo spinner-ok");
    const m = document.getElementById("rs-method");
    m.value = "bash";
    m.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.click(".rs-run-big");
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
  await sleep(300);
  await page.click("#confirm-ok");

  // During the run (the response is still ~2.3 s out).
  await sleep(700);
  const during = await page.evaluate(() => {
    const big = document.querySelector(".rs-run-big");
    const spin = big?.querySelector(".ddc-spinner");
    return {
      disabled: big?.disabled === true,
      ariaBusy: big?.getAttribute("aria-busy"),
      hasSpinner: !!spin,
      spinAnim: spin ? getComputedStyle(spin).animationName : "",
      subnavDisabled: document.querySelector("#rs-subnav-run")?.disabled === true,
    };
  });
  check("during run: big Run button disabled", during.disabled, JSON.stringify(during));
  check("during run: aria-busy set", during.ariaBusy === "true");
  check("during run: spinner ring present + animating", during.hasSpinner && during.spinAnim === "ddc-spin",
    `anim=${during.spinAnim}`);
  check("during run: subnav Run disabled too", during.subnavDisabled);

  // A second click during the run must fire no second request.
  await page.evaluate(() => document.querySelector(".rs-run-big")?.click());
  await sleep(300);
  check("second click during run: still exactly one request", runRequests === 1, `requests=${runRequests}`);

  // After completion.
  await sleep(2600);
  const after = await page.evaluate(() => {
    const big = document.querySelector(".rs-run-big");
    return {
      disabled: big?.disabled === true,
      ariaBusy: big?.getAttribute("aria-busy"),
      hasSpinner: !!big?.querySelector(".ddc-spinner"),
      output: document.getElementById("rs-output")?.textContent ?? "",
    };
  });
  check("after run: button re-enabled", after.disabled === false, JSON.stringify(after));
  check("after run: spinner gone, aria-busy removed", !after.hasSpinner && after.ariaBusy === null);
  check("after run: output landed (real echo result, no error)",
    after.output.includes("spinner-ok") && !after.output.includes("ERROR"), after.output.slice(0, 120));
  check("exactly one run request overall", runRequests === 1, `requests=${runRequests}`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


