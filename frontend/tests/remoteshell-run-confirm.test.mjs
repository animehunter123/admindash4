

// RemoteShell Run-button confirm (v0.0.31).
//
// v0.0.30 added the "Are you sure you want to run this command on
// this host …?" confirm to Ctrl+Enter only. The blue ▶ Run button
// (form submit), the subnavbar ▶ Run button, plain Enter in a form
// field, and a saved command's ▶ Run row all called runFromForm,
// which validated and then dispatched with NO confirm — so they
// ran unconfirmed. v0.0.31 deletes runFromForm: confirmAndRun is
// now the single "validate → confirm → run" entry point, and every
// trigger calls it.
//
// What it proves, in a real server + real headless Chromium
// (logged in as admin), on /remoteshell:
//   1. the big ▶ Run button with fields filled opens the shared
//      confirm modal naming the command AND the host, runs
//      nothing until confirmed; Cancel runs nothing, Confirm
//      runs it (POST /api/remoteshell/execute);
//   2. the big ▶ Run button with missing fields shows the
//      validation message, no modal, no run;
//   3. the subnavbar ▶ Run button asks the same confirm and runs
//      on Confirm;
//   4. plain Enter in the command box asks the same confirm
//      (Cancel runs nothing);
//   5. Ctrl+Enter still behaves as in v0.0.30 (confirm → run;
//      cancel → nothing);
//   6. the big ▶ Run button in script mode asks "Run script?"
//      naming the first line + host, and runs via
//      POST /api/remoteshell/run-script on Confirm;
//   7. a saved command's ▶ Run row asks the same confirm (naming
//      the saved command + its host) and runs on Confirm —
//      and a saved command with no target is refused with the
//      validation message instead, no modal, no run.
//   8. a host-group run from the big ▶ Run button with an empty
//      target asks the same confirm naming the group, and runs
//      via POST /api/remoteshell/run-host-group on Confirm.
//      (This also proves the `required` fix below: with an empty
//      target the browser used to stop the submit before the app
//      ever saw it, so a group run could never start from the
//      button at all.)
//
// Found while writing the harness: the run form's #rs-target and
// #rs-command carried HTML `required`, so clicking ▶ Run with a
// missing field never fired the submit event — the browser's
// native validation stopped it, focused the field, and showed its
// own bubble, while the app's validation message never appeared.
// v0.0.31 removes `required` from those two fields only (backend
// mod.rs): validateRun() owns the check now, with its message in
// the output panel + focus on the field to fix. The dialogs'
// `required` fields are untouched.
//
// Audit (see the changelog fragment): those four triggers plus
// Ctrl+Enter are the only run paths on the page. run/runScript/
// runHostGroup are only ever called from dispatchRun, which is
// only ever called from confirmAndRun; there is no test/try
// button on this page (the cleaner's Test button lives on the
// cleaner page, not here), the add/edit dialogs only save, and
// the form carries no data-ctrl-enter-submit (that belongs to an
// admin.rs form). Nothing is exempt.
//
// Run: node frontend/tests/remoteshell-run-confirm.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-rs-run-confirm-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4".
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

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let browser;
try {
  await waitForServer();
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

  const apiCalls = [];
  page.on("request", (req) => {
    const u = req.url().replace(BASE, "");
    if (u.startsWith("/api/remoteshell/execute") || u.startsWith("/api/remoteshell/run-script") || u.startsWith("/api/remoteshell/run-host-group")) {
      apiCalls.push(`${req.method()} ${u}`);
    }
  });
  const runCalls = () => [...apiCalls];

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(800);

  const state = () => page.evaluate(() => ({
    output: document.getElementById("rs-output")?.textContent ?? "",
    confirmOpen: !!document.querySelector("#confirm-modal[open]"),
    confirmTitle: document.getElementById("confirm-title")?.textContent ?? "",
    confirmMsg: document.getElementById("confirm-message")?.textContent ?? "",
    confirmOk: document.getElementById("confirm-ok")?.textContent ?? "",
  }));
  const setField = (id, value) => page.evaluate((id, value) => {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, id, value);
  const setMethod = (value) => page.evaluate((value) => {
    document.getElementById("rs-method").value = value;
  }, value);
  async function ctrlEnter() {
    await page.keyboard.down("Control");
    await page.keyboard.press("Enter");
    await page.keyboard.up("Control");
    await sleep(500);
  }
  const fillCommandRun = async () => {
    await setField("rs-target", "localhost");
    await setField("rs-command", "echo hi");
    await setMethod("bash");
  };
  // v0.0.48 commented update: "Run as a script" now starts
  // CHECKED on the initial render, so sections 1–5 (which drive
  // the one-line command box) first set the checkbox EXPLICITLY
  // to the state each section needs instead of assuming the old
  // unchecked default. setScript clicks only on a mismatch, like
  // a user correcting the toggle.
  const setScript = async (want) => {
    const cur = await page.evaluate(() => document.getElementById("rs-is-script")?.checked ?? false);
    if (cur !== want) {
      await page.click("#rs-is-script");
      await sleep(300);
    }
  };
  await setScript(false);

  // ---- 1. Big Run button, fields filled: confirm, cancel, confirm ----
  await fillCommandRun();
  await page.evaluate(() => document.getElementById("rs-command").focus());
  apiCalls.length = 0;
  await page.click(".rs-run-big");
  await sleep(500);
  let s = await state();
  check("Run button, fields filled: confirm modal opens", s.confirmOpen === true);
  check("Run button, fields filled: title is 'Run command?'", s.confirmTitle === "Run command?", JSON.stringify(s.confirmTitle));
  check(
    "Run button, fields filled: message names the command AND the host",
    s.confirmMsg.includes("echo hi") && s.confirmMsg.includes("localhost"),
    JSON.stringify(s.confirmMsg),
  );
  check("Run button, fields filled: confirm button says 'Run'", s.confirmOk === "Run", JSON.stringify(s.confirmOk));
  check("Run button, fields filled: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));

  await page.click("#confirm-cancel");
  await sleep(300);
  s = await state();
  check("Run button, cancel: modal closes, still no run", s.confirmOpen === false && runCalls().length === 0, runCalls().join(", "));

  await page.click(".rs-run-big");
  await sleep(500);
  s = await state();
  check("Run button, second click: confirm modal opens again", s.confirmOpen === true);
  await page.click("#confirm-ok");
  await sleep(1500);
  s = await state();
  check("Run button, confirm: POST /api/remoteshell/execute fires", runCalls().includes("POST /api/remoteshell/execute"), runCalls().join(", "));
  check(
    "Run button, confirm: run output appears",
    s.output.includes("--- echo hi (rc=0) ---") && s.output.includes("hi"),
    JSON.stringify(s.output.slice(0, 120)),
  );

  // ---- 2. Big Run button, missing fields: validation, no modal, no run ----
  await setField("rs-target", "");
  await setField("rs-command", "");
  apiCalls.length = 0;
  await page.click(".rs-run-big");
  await sleep(500);
  s = await state();
  check(
    "Run button, fields missing: validation message, no modal, no run",
    s.output === "Pick a host (or a host group) and type a command first." && s.confirmOpen === false && runCalls().length === 0,
    `output=${JSON.stringify(s.output)} confirm=${s.confirmOpen} calls=${runCalls().join(", ")}`,
  );

  // ---- 3. Subnav Run button: same confirm, runs on Confirm ----
  await fillCommandRun();
  apiCalls.length = 0;
  await page.click("#rs-subnav-run");
  await sleep(500);
  s = await state();
  check(
    "Subnav Run: confirm modal opens naming command + host",
    s.confirmOpen === true && s.confirmMsg.includes("echo hi") && s.confirmMsg.includes("localhost"),
    JSON.stringify(s.confirmMsg),
  );
  check("Subnav Run: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));
  await page.click("#confirm-ok");
  await sleep(1500);
  s = await state();
  check("Subnav Run, confirm: POST /api/remoteshell/execute fires", runCalls().includes("POST /api/remoteshell/execute"), runCalls().join(", "));
  check("Subnav Run, confirm: run output appears", s.output.includes("--- echo hi (rc=0) ---"), JSON.stringify(s.output.slice(0, 120)));

  // ---- 4. Plain Enter in the command box: same confirm, Cancel runs nothing ----
  await fillCommandRun();
  await page.evaluate(() => document.getElementById("rs-command").focus());
  apiCalls.length = 0;
  await page.keyboard.press("Enter");
  await sleep(500);
  s = await state();
  check(
    "Plain Enter in command box: confirm modal opens naming command + host",
    s.confirmOpen === true && s.confirmMsg.includes("echo hi") && s.confirmMsg.includes("localhost"),
    JSON.stringify(s.confirmMsg),
  );
  check("Plain Enter: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));
  await page.click("#confirm-cancel");
  await sleep(300);
  s = await state();
  check("Plain Enter, cancel: modal closes, still no run", s.confirmOpen === false && runCalls().length === 0, runCalls().join(", "));

  // ---- 5. Ctrl+Enter regression: confirm → run; cancel → nothing ----
  await fillCommandRun();
  await page.evaluate(() => document.getElementById("rs-command").focus());
  apiCalls.length = 0;
  await ctrlEnter();
  s = await state();
  check("Ctrl+Enter: confirm modal still opens", s.confirmOpen === true);
  check("Ctrl+Enter: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));
  await page.click("#confirm-cancel");
  await sleep(300);
  check("Ctrl+Enter, cancel: still no run", runCalls().length === 0, runCalls().join(", "));
  await page.evaluate(() => document.getElementById("rs-command").focus());
  await ctrlEnter();
  await page.click("#confirm-ok");
  await sleep(1500);
  check("Ctrl+Enter, confirm: POST /api/remoteshell/execute fires", runCalls().includes("POST /api/remoteshell/execute"), runCalls().join(", "));

  // ---- 6. Script mode via the big Run button ----
  await setScript(true); // v0.0.48: explicit state, not a blind toggle (see setScript above)
  await page.click("#rs-script-text");
  await page.type("#rs-script-text", "echo s1\necho s2");
  await setField("rs-target", "localhost");
  await setMethod("bash");
  apiCalls.length = 0;
  await page.click(".rs-run-big");
  await sleep(500);
  s = await state();
  check("Run button, script: confirm modal opens", s.confirmOpen === true);
  check("Run button, script: title is 'Run script?'", s.confirmTitle === "Run script?", JSON.stringify(s.confirmTitle));
  check(
    "Run button, script: message names the host + first script line",
    s.confirmMsg.includes("localhost") && s.confirmMsg.includes("echo s1") && s.confirmMsg.includes("2 lines"),
    JSON.stringify(s.confirmMsg),
  );
  check("Run button, script: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));
  await page.click("#confirm-ok");
  await sleep(1500);
  s = await state();
  check("Run button, script confirm: POST /api/remoteshell/run-script fires", runCalls().includes("POST /api/remoteshell/run-script"), runCalls().join(", "));
  check(
    "Run button, script confirm: script output appears",
    s.output.includes("script on localhost") && s.output.includes("s1") && s.output.includes("s2"),
    JSON.stringify(s.output.slice(0, 160)),
  );
  await setScript(false); // v0.0.48: explicit state, not a blind toggle (see setScript above)

  // ---- 7. Saved-command Run rows ----
  // Seed one host + two saved commands through the real API (one
  // with the host, one with no target at all), then reload so the
  // server-rendered rows exist.
  const seeded = await page.evaluate(async () => {
    const post = async (url, body) => {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`${url} -> ${r.status}`);
      return r.json();
    };
    const host = await post("/api/remoteshell/hosts", { name: "Local test host", hostname: "localhost", method: "bash", username: "admin", tags: "" });
    const group = await post("/api/remoteshell/host-groups", { name: "Local test group", host_ids: [host.id], tags: "" });
    const withHost = await post("/api/remoteshell/commands", { label: "Saved echo", method: "bash", command: "echo saved", is_script: false, tags: "", target_host: host.id, target_group: "" });
    const noTarget = await post("/api/remoteshell/commands", { label: "No-target echo", method: "bash", command: "echo nowhere", is_script: false, tags: "", target_host: "", target_group: "" });
    return { host, group, withHost, noTarget };
  });
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await page.evaluate(() => { document.getElementById("rs-details-commands").open = true; });
  await sleep(300);
  const rowExists = (id) => page.evaluate((id) => !!document.querySelector(`[data-rs-run-cmd="${id}"]`), id);
  check("setup: saved-command Run rows render for both seeded commands", (await rowExists(seeded.withHost.id)) && (await rowExists(seeded.noTarget.id)));

  // 7a. No-target row: refused with the validation message.
  // v0.0.48 commented update: the page.goto above no longer
  // blanks the form — typed state now survives reloads (the
  // form snapshot), so the target typed in earlier sections is
  // still there, and loadCmdIntoForm for a target-less command
  // (correctly) leaves it alone. The refusal this section pins
  // is "no target anywhere", so clear the box explicitly first,
  // as a user with an empty target box would present it.
  await setField("rs-target", "");
  apiCalls.length = 0;
  await page.click(`[data-rs-run-cmd="${seeded.noTarget.id}"]`);
  await sleep(500);
  s = await state();
  check(
    "Saved Run row, no target: validation message, no modal, no run",
    s.output === "Pick a host (or a host group) and type a command first." && s.confirmOpen === false && runCalls().length === 0,
    `output=${JSON.stringify(s.output)} confirm=${s.confirmOpen} calls=${runCalls().join(", ")}`,
  );

  // 7b. With-host row: same confirm (naming saved command + host), runs on Confirm.
  apiCalls.length = 0;
  await page.click(`[data-rs-run-cmd="${seeded.withHost.id}"]`);
  await sleep(500);
  s = await state();
  check("Saved Run row: confirm modal opens", s.confirmOpen === true);
  check(
    "Saved Run row: message names the saved command AND its host",
    s.confirmMsg.includes("echo saved") && s.confirmMsg.includes("Local test host (localhost)"),
    JSON.stringify(s.confirmMsg),
  );
  check("Saved Run row: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));
  await page.click("#confirm-cancel");
  await sleep(300);
  s = await state();
  check("Saved Run row, cancel: modal closes, still no run", s.confirmOpen === false && runCalls().length === 0, runCalls().join(", "));
  await page.click(`[data-rs-run-cmd="${seeded.withHost.id}"]`);
  await sleep(500);
  await page.click("#confirm-ok");
  await sleep(1500);
  s = await state();
  check("Saved Run row, confirm: POST /api/remoteshell/execute fires", runCalls().includes("POST /api/remoteshell/execute"), runCalls().join(", "));
  check(
    "Saved Run row, confirm: saved command's output appears",
    s.output.includes("--- Saved echo (rc=0) ---") && s.output.includes("saved"),
    JSON.stringify(s.output.slice(0, 120)),
  );

  // ---- 8. Group run via the big Run button, target empty ----
  // This is the second half of the `required` fix: with an empty
  // target the browser's native validation used to stop the submit
  // before the app ever saw it, so a host-group run could never
  // start from the Run button at all. Now it reaches the same
  // confirm, naming the group.
  await page.evaluate((groupId) => {
    document.getElementById("rs-run-group-id").value = groupId;
    document.getElementById("rs-run-host").value = "";
    document.getElementById("rs-target").value = "";
  }, seeded.group.id);
  await setField("rs-command", "echo hi");
  await setMethod("bash");
  apiCalls.length = 0;
  await page.click(".rs-run-big");
  await sleep(500);
  s = await state();
  check("Group Run, target empty: confirm modal opens", s.confirmOpen === true);
  check(
    "Group Run, target empty: message names the command AND the group",
    s.confirmMsg.includes("echo hi") && s.confirmMsg.includes("Local test group") && s.confirmMsg.includes("1 hosts"),
    JSON.stringify(s.confirmMsg),
  );
  check("Group Run: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));
  await page.click("#confirm-ok");
  await sleep(1500);
  s = await state();
  check("Group Run, confirm: POST /api/remoteshell/run-host-group fires", runCalls().includes("POST /api/remoteshell/run-host-group"), runCalls().join(", "));
  check(
    "Group Run, confirm: group output appears",
    s.output.includes("=== host group: Local test group (rc=0) ===") && s.output.includes("hi"),
    JSON.stringify(s.output.slice(0, 160)),
  );
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "remoteshell-run-confirm: all passed" : `remoteshell-run-confirm: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




