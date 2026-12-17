
// admindash4 v0.0.48 (RemoteShell items 1–3) — typed state is
// never lost, the script checkbox default, password Tab, the
// Ctrl/Cmd+Enter shortcut and script highlighting.
//
// Item 1's bug (reproduced through the real UI before the fix):
// fill host / username / password / command, save a new run
// timeout — v0.0.47 routed that save through saveAndReload, the
// location.reload() re-rendered the form EMPTY, and every typed
// field (and the scroll position) was gone. The timeout save is
// now in place, and the flows that genuinely re-render (CRUD
// saves/deletes reload so the server lists stay authoritative)
// round-trip through an in-memory History-API form snapshot.
//
// What this proves in real headless Chromium (admin login):
//   1. "Run as a script" is CHECKED on the initial render, and
//      an explicit uncheck persists across a CRUD reload;
//      a fresh tab/context still gets the checked default.
//   2. Fill EVERY step 1/2/3 field + scroll down, save the
//      timeout via the real UI: NO navigation happens, every
//      value/selection/scroll is intact, and the data file
//      carries the new timeout_sec.
//   3. After a real Run, every field is still intact.
//   4. After a genuine re-render (add-host dialog save →
//      reload), every field + the unchecked script choice +
//      scroll are restored from the snapshot (password included
//      — it transits only in this tab's in-memory history state, never the
//      DB or served HTML; the served page is checked for it).
//   5. Plain Tab from #rs-password focuses #rs-script-text
//      (script mode on); with script mode off the natural order
//      (saved picker next) stands.
//   6. Ctrl+Enter inside the script box opens the run confirm
//      and runs; Cmd+Enter in the one-line command box does the
//      same for a command.
//   7. Highlighting: the script overlay underlay carries
//      tok-com/tok-str/tok-var/tok-kw/tok-fn spans for bash, and
//      tok-fn (cmdlet) / tok-attr (-parameter) / tok-var for
//      PowerShell, and the underlay's scroll tracks the
//      textarea's scroll.
//
// Run: node frontend/tests/v048-remoteshell-state.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v048rs-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs.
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
const storedTimeout = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8")).remoteshell.timeout_sec;

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const login = async (p) => {
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', "admin");
    await p.type('input[name="password"]', "admin");
    await Promise.all([p.waitForNavigation({ waitUntil: "domcontentloaded" }), p.keyboard.press("Enter")]);
  };
  await login(page);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(800);

  const fields = () => page.evaluate(() => ({
    hostPicker: document.getElementById("rs-host-picker")?.value ?? null,
    target: document.getElementById("rs-target")?.value ?? null,
    method: document.getElementById("rs-method")?.value ?? null,
    username: document.getElementById("rs-username")?.value ?? null,
    password: document.getElementById("rs-password")?.value ?? null,
    savedPicker: document.getElementById("rs-saved-picker")?.value ?? null,
    isScript: document.getElementById("rs-is-script")?.checked ?? null,
    command: document.getElementById("rs-command")?.value ?? null,
    script: document.getElementById("rs-script-text")?.value ?? null,
    timeout: document.getElementById("rs-timeout-sec")?.value ?? null,
    scrollY: Math.round(window.scrollY),
    output: document.getElementById("rs-output")?.textContent ?? "",
  }));

  // ---- 1. Initial render: script mode ON by default ----
  let f = await fields();
  check("initial render: 'Run as a script' is CHECKED by default", f.isScript === true);

  // Seed one host + one saved command through the real API so
  // both pickers have a real selection to preserve.
  const seeded = await page.evaluate(async () => {
    const post = async (url, body) => {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`${url} -> ${r.status}`);
      return r.json();
    };
    const host = await post("/api/remoteshell/hosts", { name: "State Host", hostname: "localhost", method: "bash", username: "hostuser", tags: "" });
    const cmd = await post("/api/remoteshell/commands", { label: "State echo", method: "bash", command: "echo seeded", is_script: false, tags: "", target_host: "", target_group: "" });
    return { hostId: host.id, cmdId: cmd.id };
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(800);

  // ---- 2. Fill every field, scroll, save the timeout ----
  // Host picker first (it fills target/method/username from the
  // host), then the rest by real typing.
  await page.select("#rs-host-picker", `host:${seeded.hostId}`);
  await sleep(200);
  await page.click("#rs-password");
  await page.type("#rs-password", "statepw-123");
  // Script box (mode is ON): a multi-line bash script.
  await page.click("#rs-script-text");
  await page.type("#rs-script-text", "echo state-echo\necho line-two");
  // The one-line command too: flip the toggle off, type, flip on.
  await page.click("#rs-is-script");
  await sleep(200);
  await page.click("#rs-command");
  await page.type("#rs-command", "echo one-line-state");
  await page.click("#rs-is-script");
  await sleep(200);
  // Saved-command picker selection (set programmatically — a
  // real change would load the command into the form, which is
  // a different feature; here only the SELECTION must survive).
  await page.evaluate((id) => { document.getElementById("rs-saved-picker").value = id; }, seeded.cmdId);
  // Timeout: type the new value (not saved yet).
  await page.click("#rs-timeout-sec");
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control");
  await page.type("#rs-timeout-sec", "33");
  await page.evaluate(() => window.scrollTo(0, 700));
  await sleep(250);

  const before = await fields();
  check("setup: every field filled", before.target === "localhost" && before.username === "hostuser"
    && before.password === "statepw-123" && before.command === "echo one-line-state"
    && before.script === "echo state-echo\necho line-two" && before.isScript === true
    && before.hostPicker === `host:${seeded.hostId}` && before.savedPicker === seeded.cmdId
    && before.timeout === "33", JSON.stringify(before));

  // A marker that only survives if NO navigation/reload happens.
  await page.evaluate(() => { window.__rsMarker = 424242; });
  await page.click("#rs-timeout-save");
  for (let i = 0; i < 25 && storedTimeout() !== 33; i++) await sleep(200);
  await sleep(300);
  const marker = await page.evaluate(() => window.__rsMarker ?? null);
  check("timeout save: NO navigation/reload happened", marker === 424242, `marker=${marker}`);
  check("timeout save: server persisted timeout_sec 33", storedTimeout() === 33, `stored=${storedTimeout()}`);
  f = await fields();
  check("timeout save: target + username preserved", f.target === "localhost" && f.username === "hostuser", JSON.stringify(f));
  check("timeout save: password preserved", f.password === "statepw-123");
  check("timeout save: command + script preserved", f.command === "echo one-line-state" && f.script === "echo state-echo\necho line-two");
  check("timeout save: selections + script toggle preserved", f.hostPicker === `host:${seeded.hostId}` && f.savedPicker === seeded.cmdId && f.isScript === true);
  check("timeout save: timeout field shows 33", f.timeout === "33", `timeout=${f.timeout}`);
  check("timeout save: scroll preserved", Math.abs(f.scrollY - before.scrollY) <= 30, `before=${before.scrollY} after=${f.scrollY}`);

  // The password must not be echoed in served HTML.
  const servedHtml = await (await fetch(`${BASE}/remoteshell`, { headers: { cookie: await page.cookies().then((cs) => cs.map((c) => `${c.name}=${c.value}`).join("; ")) } })).text();
  check("password is NOT echoed in the served page HTML", !servedHtml.includes("statepw-123"));

  // ---- 3. After a real Run, fields are preserved ----
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click(".rs-run-big");
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
  await page.click("#confirm-ok");
  for (let i = 0; i < 25; i++) {
    f = await fields();
    if (f.output.includes("state-echo") && f.output.includes("line-two")) break;
    await sleep(300);
  }
  check("run: script output landed", f.output.includes("state-echo") && f.output.includes("line-two"), f.output.slice(0, 140));
  check("after run: all fields preserved", f.target === "localhost" && f.username === "hostuser"
    && f.password === "statepw-123" && f.command === "echo one-line-state"
    && f.script === "echo state-echo\necho line-two" && f.isScript === true && f.timeout === "33",
    JSON.stringify({ ...f, output: undefined }));

  // ---- 4. Explicit uncheck + a genuine re-render (CRUD reload) ----
  await page.click("#rs-is-script"); // user explicitly unchecks
  await sleep(200);
  await page.evaluate(() => window.scrollTo(0, 700));
  await sleep(250);
  // The add-host button lives in the collapsed Saved-hosts
  // <details> — open it first, as a user would.
  await page.evaluate(() => { document.getElementById("rs-details-hosts").open = true; });
  await sleep(200);
  await page.click("#rs-add-host-btn");
  await page.waitForSelector("#rs-host-dialog[open]", { timeout: 5000 });
  await page.type("#rs-host-name", "Reload Host");
  await page.type("#rs-host-hostname", "reload.local");
  await page.type("#rs-host-username", "reloaduser"); // ssh-password (the dialog default) requires one
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 8000 }),
    page.click('#rs-host-form button[type="submit"]'),
  ]);
  await sleep(900);
  f = await fields();
  check("CRUD reload: explicit script UNCHECK persists across the re-render", f.isScript === false);
  check("CRUD reload: target + username preserved", f.target === "localhost" && f.username === "hostuser", JSON.stringify(f));
  check("CRUD reload: password preserved (in-memory history-state snapshot only)", f.password === "statepw-123");
  check("CRUD reload: command + script preserved", f.command === "echo one-line-state" && f.script === "echo state-echo\necho line-two");
  check("CRUD reload: host picker selection preserved", f.hostPicker === `host:${seeded.hostId}`, `picker=${f.hostPicker}`);
  check("CRUD reload: timeout still 33", f.timeout === "33", `timeout=${f.timeout}`);
  check("CRUD reload: scroll restored", Math.abs(f.scrollY - 700) <= 60, `scrollY=${f.scrollY}`);

  // ---- 5. Tab order: password -> script ----
  // Script mode is OFF now (the uncheck above persisted): Tab
  // from the password keeps the natural order.
  await page.evaluate(() => document.getElementById("rs-password").focus());
  await page.keyboard.press("Tab");
  await sleep(150);
  let active = await page.evaluate(() => document.activeElement?.id || "");
  check("script OFF: Tab from password goes to the saved picker (natural order)", active === "rs-saved-picker", `active=${active}`);
  // Turn script mode back on: Tab from the password jumps
  // straight into the script box.
  await page.click("#rs-is-script");
  await sleep(200);
  await page.evaluate(() => document.getElementById("rs-password").focus());
  await page.keyboard.press("Tab");
  await sleep(150);
  active = await page.evaluate(() => document.activeElement?.id || "");
  check("script ON: Tab from password focuses the script box", active === "rs-script-text", `active=${active}`);

  // ---- 6. Ctrl+Enter in the script box; Cmd+Enter in the command box ----
  await page.evaluate(() => document.getElementById("rs-script-text").focus());
  await page.keyboard.down("Control");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Control");
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 }).catch(() => {});
  await sleep(300);
  let confirmOpen = await page.evaluate(() => !!document.querySelector("#confirm-modal[open]"));
  check("Ctrl+Enter in script box: run confirm opens", confirmOpen === true);
  await page.click("#confirm-ok");
  for (let i = 0; i < 25; i++) {
    f = await fields();
    if (f.output.includes("state-echo")) break;
    await sleep(300);
  }
  check("Ctrl+Enter in script box: the run executes after confirm", f.output.includes("state-echo"), f.output.slice(0, 120));

  await page.click("#rs-is-script"); // back to one-line command mode
  await sleep(200);
  await page.evaluate(() => document.getElementById("rs-command").focus());
  await page.keyboard.down("Meta");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Meta");
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 }).catch(() => {});
  await sleep(300);
  confirmOpen = await page.evaluate(() => !!document.querySelector("#confirm-modal[open]"));
  check("Cmd+Enter in command box: run confirm opens", confirmOpen === true);
  await page.click("#confirm-ok");
  for (let i = 0; i < 25; i++) {
    f = await fields();
    if (f.output.includes("one-line-state")) break;
    await sleep(300);
  }
  check("Cmd+Enter in command box: the run executes after confirm", f.output.includes("one-line-state"), f.output.slice(0, 120));

  // ---- 7. Highlighting: bash tokens, PowerShell tokens, scroll sync ----
  await page.click("#rs-is-script");
  await sleep(200);
  const setScriptText = (txt) => page.evaluate((txt) => {
    const ta = document.getElementById("rs-script-text");
    ta.value = txt;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }, txt);
  const overlayHtml = () => page.evaluate(() => document.querySelector("#rs-script-wrap pre.rs-code-pre code")?.innerHTML ?? "");
  await setScriptText("# a comment\nNAME=$HOME\necho \"$NAME\" 'lit' 42\nif true; then sleep 1; fi");
  await sleep(200);
  let html = await overlayHtml();
  check("bash highlight: comment span (tok-com)", html.includes('class="tok-com"'), html.slice(0, 200));
  check("bash highlight: string span (tok-str)", html.includes('class="tok-str"'));
  check("bash highlight: variable span (tok-var) for $HOME", html.includes('class="tok-var"') && html.includes("$HOME"));
  check("bash highlight: keyword span (tok-kw)", html.includes('class="tok-kw"'));
  check("bash highlight: command span (tok-fn)", html.includes('class="tok-fn"'));
  check("bash highlight: number span (tok-num)", html.includes('class="tok-num"'));

  // Scroll sync: scroll the textarea, the underlay follows.
  const sync = await page.evaluate(() => {
    const ta = document.getElementById("rs-script-text");
    ta.value = Array.from({ length: 40 }, (_, i) => `echo line${i}`).join("\n");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    ta.scrollTop = 60;
    ta.dispatchEvent(new Event("scroll"));
    const pre = document.querySelector("#rs-script-wrap pre.rs-code-pre");
    return { ta: ta.scrollTop, pre: pre.scrollTop };
  });
  check("highlight scroll sync: underlay tracks the textarea", sync.pre === sync.ta && sync.ta === 60, JSON.stringify(sync));

  // PowerShell flavour follows the method select.
  await page.select("#rs-method", "powershell-winrm");
  await sleep(200);
  await setScriptText("Get-Process -Name $target # list them\nWrite-Output 'done'");
  await sleep(200);
  html = await overlayHtml();
  check("powershell highlight: cmdlet span (tok-fn) for Get-Process", html.includes('class="tok-fn"') && html.includes("Get-Process"), html.slice(0, 240));
  check("powershell highlight: parameter span (tok-attr) for -Name", html.includes('class="tok-attr"') && html.includes("-Name"));
  check("powershell highlight: variable span (tok-var) for $target", html.includes('class="tok-var"') && html.includes("$target"));
  check("powershell highlight: comment span (tok-com)", html.includes('class="tok-com"'));

  // ---- 1b. A fresh context still gets the checked default ----
  const ctx = await browser.createBrowserContext();
  const page2 = await ctx.newPage();
  await page2.setViewport({ width: 1440, height: 900 });
  await login(page2);
  await page2.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  const fresh = await page2.evaluate(() => document.getElementById("rs-is-script")?.checked ?? null);
  check("fresh tab/context: script checkbox CHECKED by default again", fresh === true);
  await ctx.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "v048-remoteshell-state: all passed" : `v048-remoteshell-state: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


