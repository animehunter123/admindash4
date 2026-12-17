

// RemoteShell Ctrl+Enter confirm + script gating (v0.0.30 §1/§2).
//
// What it proves, in a real server + real headless Chromium
// (logged in as admin), on /remoteshell:
//   Script OFF:
//     1. the Script block is really hidden AND disabled, the
//        one-line command box is enabled;
//     2. Tab goes host -> method -> username -> password ->
//        saved picker -> script checkbox -> command -> Run,
//        and never lands in the script box (pre-fix it did —
//        `.stack label { display:flex }` beat `[hidden]`, the
//        box rendered, and the Tab-indent handler trapped focus
//        there, appending spaces on every Tab);
//     3. Ctrl+Enter with missing fields shows the Run button's
//        own validation message and starts no run;
//     4. Ctrl+Enter with fields filled opens the shared confirm
//        modal naming the command AND the host, and starts
//        nothing until confirmed; Cancel runs nothing, Confirm
//        runs it (POST /api/remoteshell/execute).
//   Script ON:
//     5. the Script block is enabled and typeable, the command
//        box is disabled + hidden, Tab from the checkbox lands
//        in the script box;
//     6. Ctrl+Enter from inside the script box confirms (naming
//        host + first script line) and runs via
//        POST /api/remoteshell/run-script; an empty script is
//        refused with the same validation message;
//     7. toggling the checkbox off re-disables the script box
//        immediately and re-enables the command box.
//
// Run: node frontend/tests/remoteshell-ctrl-enter.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-rs-ctrl-enter-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the copy lives under ~/.cache (big overlay
// disk), not /tmp (512M tmpfs).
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
  const apiCalls = [];
  page.on("request", (req) => {
    const u = req.url().replace(BASE, "");
    if (u.startsWith("/api/remoteshell/execute") || u.startsWith("/api/remoteshell/run-script")) {
      apiCalls.push(`${req.method()} ${u}`);
    }
  });
  const runCalls = () => [...apiCalls];

  // Log in as admin (admin/admin seed).
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(800);

  const state = () => page.evaluate(() => {
    const rect = (id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    };
    const dlg = document.querySelector("#confirm-modal");
    return {
      active: document.activeElement?.id || "",
      scriptDisabled: document.getElementById("rs-script-text")?.disabled ?? null,
      scriptWrap: rect("rs-script-wrap"),
      scriptChecked: document.getElementById("rs-is-script")?.checked ?? null,
      cmdDisabled: document.getElementById("rs-command")?.disabled ?? null,
      cmdWrap: rect("rs-command-wrap"),
      output: document.getElementById("rs-output")?.textContent ?? "",
      confirmOpen: !!document.querySelector("#confirm-modal[open]"),
      confirmTitle: document.getElementById("confirm-title")?.textContent ?? "",
      confirmMsg: document.getElementById("confirm-message")?.textContent ?? "",
      confirmOk: document.getElementById("confirm-ok")?.textContent ?? "",
    };
  });
  const activeDesc = () => page.evaluate(() => {
    const a = document.activeElement;
    if (!a) return "?";
    if (a.id) return a.id;
    return `${a.tagName}.${String(a.className).split(" ").join(".")}`;
  });
  async function tabSeq(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      await page.keyboard.press("Tab");
      await sleep(80);
      out.push(await activeDesc());
    }
    return out;
  }
  async function ctrlEnter() {
    await page.keyboard.down("Control");
    await page.keyboard.press("Enter");
    await page.keyboard.up("Control");
    await sleep(500);
  }
  const setField = (id, value) => page.evaluate((id, value) => {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, id, value);
  const setMethod = (value) => page.evaluate((value) => {
    document.getElementById("rs-method").value = value;
  }, value);

  // ---- v0.0.48 commented update ----
  // "Run as a script" is now CHECKED on the initial render (it
  // used to start unchecked), so the page boots in script mode.
  // The v0.0.30 Script-OFF pins below are unchanged in substance
  // — OFF is reached by unchecking the box, exactly as a user
  // would. One Tab pin DID change with intent in v0.0.48: plain
  // Tab from the password field now jumps to the script box
  // while script mode is ON; the OFF order pinned below (password
  // -> saved picker -> checkbox -> command) still holds because
  // the jump only fires while the script box is enabled.
  {
    const s0 = await state();
    check("v0.0.48: script checkbox CHECKED on the initial render", s0.scriptChecked === true);
    check("v0.0.48: script box enabled + visible on the initial render", s0.scriptDisabled === false && (s0.scriptWrap?.h ?? 0) > 0, JSON.stringify(s0.scriptWrap));
    check("v0.0.48: command box disabled on the initial render", s0.cmdDisabled === true);
  }
  await page.click("#rs-is-script");
  await sleep(300);

  // ---- Script OFF: gating + Tab order ----
  let s = await state();
  check("script OFF: script wrap really hidden (0 height)", s.scriptWrap?.h === 0, JSON.stringify(s.scriptWrap));
  check("script OFF: script textarea disabled", s.scriptDisabled === true);
  check("script OFF: command input enabled", s.cmdDisabled === false);
  check("script OFF: command wrap visible", (s.cmdWrap?.h ?? 0) > 0, JSON.stringify(s.cmdWrap));

  // A disabled field cannot take focus even from JS.
  await page.evaluate(() => {
    document.getElementById("rs-target").focus();
    document.getElementById("rs-script-text").focus();
  });
  s = await state();
  check("script OFF: script textarea cannot be focused", s.active === "rs-target", `active=${s.active}`);

  // Tab order from the host field (script OFF).
  await page.click("#rs-target");
  const tabs = await tabSeq(7);
  console.log("  tab order (script OFF):", JSON.stringify(tabs));
  check(
    "script OFF: Tab order is host -> method -> username -> password -> saved picker -> checkbox -> command",
    JSON.stringify(tabs.slice(0, 6)) === JSON.stringify(["rs-method", "rs-username", "rs-password", "rs-saved-picker", "rs-is-script", "rs-command"]),
    JSON.stringify(tabs),
  );
  check("script OFF: Tab after command lands on the Run button", tabs[6]?.includes("rs-run-big"), tabs[6]);
  check("script OFF: Tab never lands in the script box", !tabs.includes("rs-script-text"), JSON.stringify(tabs));

  // ---- Ctrl+Enter with missing fields ----
  await setField("rs-target", "");
  await setField("rs-command", "");
  await page.evaluate(() => document.getElementById("rs-target").focus());
  apiCalls.length = 0;
  await ctrlEnter();
  s = await state();
  check(
    "Ctrl+Enter, fields missing: Run button's validation message shown",
    s.output === "Pick a host (or a host group) and type a command first.",
    JSON.stringify(s.output),
  );
  check("Ctrl+Enter, fields missing: no confirm modal", s.confirmOpen === false);
  check("Ctrl+Enter, fields missing: no run starts", runCalls().length === 0, runCalls().join(", "));
  check("Ctrl+Enter, fields missing: focus moves to the host field", s.active === "rs-target", `active=${s.active}`);

  // ---- Ctrl+Enter with fields filled: confirm, cancel, confirm ----
  await setField("rs-target", "localhost");
  await setField("rs-command", "echo hi");
  await setMethod("bash");
  await page.evaluate(() => document.getElementById("rs-command").focus());
  apiCalls.length = 0;
  await ctrlEnter();
  s = await state();
  check("Ctrl+Enter, fields filled: confirm modal opens", s.confirmOpen === true);
  check("Ctrl+Enter, fields filled: title is 'Run command?'", s.confirmTitle === "Run command?", JSON.stringify(s.confirmTitle));
  check(
    "Ctrl+Enter, fields filled: message names the command AND the host",
    s.confirmMsg.includes("echo hi") && s.confirmMsg.includes("localhost"),
    JSON.stringify(s.confirmMsg),
  );
  check("Ctrl+Enter, fields filled: confirm button says 'Run'", s.confirmOk === "Run", JSON.stringify(s.confirmOk));
  check("Ctrl+Enter, fields filled: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));

  await page.click("#confirm-cancel");
  await sleep(300);
  s = await state();
  check("cancel: confirm modal closes", s.confirmOpen === false);
  check("cancel: still no run", runCalls().length === 0, runCalls().join(", "));

  await page.evaluate(() => document.getElementById("rs-command").focus());
  await ctrlEnter();
  s = await state();
  check("second Ctrl+Enter: confirm modal opens again", s.confirmOpen === true);
  await page.click("#confirm-ok");
  await sleep(1500);
  s = await state();
  check("confirm: POST /api/remoteshell/execute fires", runCalls().includes("POST /api/remoteshell/execute"), runCalls().join(", "));
  check(
    "confirm: run output appears",
    s.output.includes("--- echo hi (rc=0) ---") && s.output.includes("hi"),
    JSON.stringify(s.output.slice(0, 120)),
  );

  // Target filled, command empty: same validation, no modal.
  await setField("rs-command", "");
  await page.evaluate(() => document.getElementById("rs-target").focus());
  apiCalls.length = 0;
  await ctrlEnter();
  s = await state();
  check(
    "Ctrl+Enter, command empty: validation message, no modal, no run",
    s.output === "Pick a host (or a host group) and type a command first." && s.confirmOpen === false && runCalls().length === 0,
    `output=${JSON.stringify(s.output)} confirm=${s.confirmOpen} calls=${runCalls().join(", ")}`,
  );

  // ---- Script ON: gating + Tab + typeable ----
  await page.click("#rs-is-script");
  await sleep(300);
  s = await state();
  check("script ON: checkbox checked", s.scriptChecked === true);
  check("script ON: script wrap visible", (s.scriptWrap?.h ?? 0) > 0, JSON.stringify(s.scriptWrap));
  check("script ON: script textarea enabled", s.scriptDisabled === false);
  check("script ON: command input disabled", s.cmdDisabled === true);
  check("script ON: command wrap really hidden (0 height)", s.cmdWrap?.h === 0, JSON.stringify(s.cmdWrap));

  // Tab from the checkbox lands in the script box.
  await page.evaluate(() => document.getElementById("rs-is-script").focus());
  const tabIntoScript = await tabSeq(1);
  check("script ON: Tab from the checkbox lands in the script box", tabIntoScript[0] === "rs-script-text", JSON.stringify(tabIntoScript));

  // The script box is typeable (real keystrokes, multi-line).
  await page.click("#rs-script-text");
  await page.type("#rs-script-text", "echo s1\necho s2");
  await sleep(200);
  const scriptValue = await page.evaluate(() => document.getElementById("rs-script-text").value);
  check("script ON: script box takes multi-line typing", scriptValue === "echo s1\necho s2", JSON.stringify(scriptValue));

  // ---- Ctrl+Enter from inside the script box ----
  await setField("rs-target", "localhost");
  await setMethod("bash");
  await page.evaluate(() => document.getElementById("rs-script-text").focus());
  apiCalls.length = 0;
  await ctrlEnter();
  s = await state();
  check("Ctrl+Enter in script: confirm modal opens", s.confirmOpen === true);
  check("Ctrl+Enter in script: title is 'Run script?'", s.confirmTitle === "Run script?", JSON.stringify(s.confirmTitle));
  check(
    "Ctrl+Enter in script: message names the host + first script line",
    s.confirmMsg.includes("localhost") && s.confirmMsg.includes("echo s1") && s.confirmMsg.includes("2 lines"),
    JSON.stringify(s.confirmMsg),
  );
  check("Ctrl+Enter in script: nothing runs before confirming", runCalls().length === 0, runCalls().join(", "));

  await page.click("#confirm-cancel");
  await sleep(300);
  s = await state();
  check("script cancel: modal closes, still no run", s.confirmOpen === false && runCalls().length === 0, runCalls().join(", "));

  await page.evaluate(() => document.getElementById("rs-script-text").focus());
  await ctrlEnter();
  await page.click("#confirm-ok");
  await sleep(1500);
  s = await state();
  check("script confirm: POST /api/remoteshell/run-script fires", runCalls().includes("POST /api/remoteshell/run-script"), runCalls().join(", "));
  check(
    "script confirm: script output appears",
    s.output.includes("script on localhost") && s.output.includes("s1") && s.output.includes("s2"),
    JSON.stringify(s.output.slice(0, 160)),
  );

  // Empty script: same validation, no modal, no run.
  await setField("rs-script-text", "");
  await page.evaluate(() => document.getElementById("rs-script-text").focus());
  apiCalls.length = 0;
  await ctrlEnter();
  s = await state();
  check(
    "Ctrl+Enter, script empty: validation message, no modal, no run",
    s.output === "Pick a host (or a host group) and type a command first." && s.confirmOpen === false && runCalls().length === 0,
    `output=${JSON.stringify(s.output)} confirm=${s.confirmOpen} calls=${runCalls().join(", ")}`,
  );

  // ---- Toggle off: gating flips back immediately ----
  await page.click("#rs-is-script");
  await sleep(300);
  s = await state();
  check("toggle OFF: script textarea disabled again immediately", s.scriptDisabled === true);
  check("toggle OFF: script wrap hidden again", s.scriptWrap?.h === 0, JSON.stringify(s.scriptWrap));
  check("toggle OFF: command input enabled again", s.cmdDisabled === false);
  await page.evaluate(() => document.getElementById("rs-command").focus());
  const tabToRun = await tabSeq(1);
  check("toggle OFF: Tab from command lands on the Run button again", tabToRun[0]?.includes("rs-run-big"), JSON.stringify(tabToRun));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "remoteshell-ctrl-enter: all passed" : `remoteshell-ctrl-enter: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




