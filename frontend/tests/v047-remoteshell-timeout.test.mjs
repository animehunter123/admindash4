
// admindash4 v0.0.47 (item 1) — the RemoteShell run timeout is
// a setting, not a hard-coded 15 s.
//
// Figa: "3. Run" killed every command at a hard-coded 15
// seconds, so a legitimate `sleep 600` could never finish. The
// timeout now lives in admindash4.json (schema v28,
// remoteshell.timeout_sec), edited from a numeric field in the
// step-3 section; the runner reads it for every run kind, and
// the kill message names the CONFIGURED seconds.
//
// What this proves in real Chromium (bash on localhost is the
// suite fixture — the same runner path the SSH/WinRM kinds
// share through RunTimeout):
//   1. The field renders in step 3 with the default 15.
//   2. Setting it to 2 via the real UI persists (the data file
//      itself carries timeout_sec: 2) with the value in the
//      field. v0.0.48 commented update: the save no longer
//      reloads the page at all (that reload wiped every typed
//      run-form field — the bug v0.0.48 item 1 fixes), so this
//      suite waits for the DATA FILE to carry the value instead
//      of waiting for a navigation that must never happen.
//   3. A `sleep 5` run is then killed at 2 s and the output
//      says "took longer than 2 seconds (TIMEOUT_SEC)".
//   4. An out-of-range value (0) is rejected with the range in
//      the message and the stored value is untouched.
//   5. A generous value (30) lets a short sleep finish.
//   6. The value survives a full server restart (it is data,
//      not session state).
//
// Run: node frontend/tests/v047-remoteshell-timeout.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v047rs-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
function startServer() {
  return spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
const storedTimeout = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8")).remoteshell.timeout_sec;

let server = startServer();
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
  // v0.0.56 (item 4): the RemoteShell steps page now guards
  // navigation with a native beforeunload prompt when the run
  // form is dirty — and this suite reloads the page with goto
  // after typing. Accept the native prompt so the reload
  // proceeds (the snapshot restores the typed state afterwards,
  // as designed).
  page.on("dialog", async (d) => { await d.accept(); });

  const login = async () => {
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
    await page.type('input[name="username"]', "admin");
    await page.type('input[name="password"]', "admin");
    await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  };
  await login();
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "networkidle0" });
  await sleep(500);

  // 1. The field, with the default.
  const initial = await page.evaluate(() => document.getElementById("rs-timeout-sec")?.value);
  check("step 3 renders the timeout field with the default 15", initial === "15", `value=${initial}`);

  // Save a new value through the real UI (select-all + type +
  // click Save — a triple-click does not select the text of a
  // number input in Chromium, it just focuses it).
  const setTimeoutViaUi = async (v) => {
    await page.click("#rs-timeout-sec");
    await page.keyboard.down("Control");
    await page.keyboard.press("a");
    await page.keyboard.up("Control");
    await page.type("#rs-timeout-sec", String(v));
    // v0.0.48: NO waitForNavigation — the save is in place now.
    // Poll the data file until the value lands instead.
    await page.click("#rs-timeout-save");
    for (let i = 0; i < 25 && storedTimeout() !== v; i++) await sleep(200);
    await sleep(200);
    return page.evaluate(() => document.getElementById("rs-timeout-sec")?.value);
  };

  // 2. Persist 2 s.
  check("saving 2 s via the UI sticks (field after the in-place save)", (await setTimeoutViaUi(2)) === "2");
  check("the data file itself carries timeout_sec: 2", storedTimeout() === 2, `stored=${storedTimeout()}`);

  // Run a command through the real form (same flow as the
  // v0.0.46 spinner suite).
  const runCommand = async (command, waitMs) => {
    // v0.0.48 commented update: script mode now starts CHECKED;
    // this helper drives the one-line command box, so it first
    // unchecks the box if needed (explicit state, not a toggle).
    await page.evaluate(() => {
      const cb = document.getElementById("rs-is-script");
      if (cb?.checked) cb.click();
    });
    await page.evaluate((cmd) => {
      const set = (id, v) => {
        const el = document.getElementById(id);
        el.value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      set("rs-target", "localhost");
      set("rs-command", cmd);
      const m = document.getElementById("rs-method");
      m.value = "bash";
      m.dispatchEvent(new Event("change", { bubbles: true }));
    }, command);
    const before = await page.evaluate(() => document.getElementById("rs-output")?.textContent ?? "");
    await page.click(".rs-run-big");
    await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
    await sleep(300);
    await page.click("#confirm-ok");
    const t0 = Date.now();
    for (;;) {
      const out = await page.evaluate(() => document.getElementById("rs-output")?.textContent ?? "");
      // Wait for THIS run's output (not a previous run's text):
      // the panel first flips to the "Running…" line, then to
      // the result.
      if (out !== before && (out.includes("ERROR") || out.includes("timeout-ok")) || Date.now() - t0 > waitMs) return out;
      await sleep(400);
    }
  };

  // 3. sleep 5 dies at the configured 2 s, message names 2.
  const killed = await runCommand("sleep 5", 15000);
  check("sleep 5 is killed with the CONFIGURED seconds in the message",
    killed.includes("ERROR: command took longer than 2 seconds (TIMEOUT_SEC) and was killed"),
    killed.slice(0, 160));

  // 4. Out-of-range is rejected, stored value untouched.
  await page.click("#rs-timeout-sec");
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.type("#rs-timeout-sec", "0");
  await page.click("#rs-timeout-save");
  await sleep(900);
  const rejected = await page.evaluate(() => document.getElementById("rs-output")?.textContent ?? "");
  check("0 is rejected with the range in the message", rejected.includes("between 1 and 3600"), rejected.slice(0, 160));
  check("the stored value is still 2 after the rejection", storedTimeout() === 2, `stored=${storedTimeout()}`);

  // 5. A generous value lets a short sleep finish.
  check("saving 30 s via the UI sticks", (await setTimeoutViaUi(30)) === "30");
  const done = await runCommand("sleep 1; echo timeout-ok", 15000);
  check("sleep 1 completes under the 30 s timeout", done.includes("timeout-ok") && !done.includes("ERROR"), done.slice(0, 160));

  // 6. Restart: the value is data, not session state.
  server.kill();
  await sleep(600);
  server = startServer();
  await waitForServer();
  await login();
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "networkidle0" });
  await sleep(500);
  const afterRestart = await page.evaluate(() => document.getElementById("rs-timeout-sec")?.value);
  check("the timeout survives a server restart", afterRestart === "30", `value=${afterRestart}`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


