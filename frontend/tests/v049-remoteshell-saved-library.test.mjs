
// admindash4 v0.0.49 (item 2) — the RemoteShell saved
// commands/scripts library, driven through the REAL UI in
// headless Chromium (admin login):
//   A. Layout: "Commands & scripts" is the FIRST section on the
//      page (above the wizard), COLLAPSED by default, and the
//      page autofocus is still the one-off host field
//      (#rs-target). The seeded examples are listed, tagged
//      #example, with "—" for their (missing) saved_at.
//   B. Save-modal label: generated as <hostname> + the first 20
//      chars of the current text (plain concatenation) — the
//      literal "host" when nothing is entered/selected, the
//      selected saved host's NAME when the target box is empty —
//      and the label input is focused with the whole value
//      SELECTED, ready to overtype.
//   C. Save -> scramble -> Load restores EVERY field: typed
//      target, username, PASSWORD, method, script-mode toggle
//      and the script text; the record in admindash4.json
//      carries saved_at + target/username/password; the list
//      shows the stamp and orders newest first; Load scrolls
//      the "2. What" step into view; a started Run scrolls to
//      the Output heading.
//   D. Saved-host mode: Load also restores the host-picker
//      selection, and the record's own username wins over the
//      host's current one.
//   E. Manage resets (driven on /admin/tree): "Erase seeded
//      examples" removes the #example saved commands and keeps
//      the user's; "Reset to defaults" restores the seeded set.
//
// Runs use ssh-password against unresolvable placeholder hosts:
// the run "starts" (confirm -> POST -> error output) exactly as
// a real run does, which is all the save path needs (lastRun is
// set from the run's response either way).
//
// Run: node frontend/tests/v049-remoteshell-saved-library.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v049rs-"));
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

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (cond) passed++; else failed++;
}
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
const savedCmds = () => readData().remoteshell.saved_commands;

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

  const ev = (fn, ...args) => page.evaluate(fn, ...args);

  const login = async (p) => {
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', "admin");
    await p.type('input[name="password"]', "admin");
    await Promise.all([p.waitForNavigation({ waitUntil: "domcontentloaded" }), p.keyboard.press("Enter")]);
  };
  await login(page);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(900);

  // ---------- A. layout: section at top, collapsed, autofocus ----------
  const layout = await ev(() => {
    const det = document.getElementById("rs-details-commands");
    const wiz = document.querySelector("section.rs-wizard");
    return {
      exists: !!det,
      open: det?.open ?? null,
      detTop: det?.getBoundingClientRect().top ?? -1,
      wizTop: wiz?.getBoundingClientRect().top ?? -1,
      active: document.activeElement?.id ?? "",
      rows: Array.from(document.querySelectorAll("#rs-cmd-list .rs-item")).map((r) => r.textContent ?? ""),
    };
  });
  check("A1 commands section exists and is COLLAPSED by default", layout.exists && layout.open === false);
  check("A2 commands section sits ABOVE the wizard", layout.detTop >= 0 && layout.wizTop > layout.detTop, `det=${Math.round(layout.detTop)} wiz=${Math.round(layout.wizTop)}`);
  check("A3 page autofocus is the one-off host field (#rs-target)", layout.active === "rs-target", `active=${layout.active}`);
  check("A4 seeded examples migrated into the list (8 rows)", layout.rows.length === 8, `rows=${layout.rows.length}`);
  check("A5 seeded rows carry the #example tag", layout.rows.every((r) => r.includes("#example")), layout.rows[0]?.slice(0, 80));
  check("A6 legacy (seeded) rows render — for the missing saved_at", layout.rows.every((r) => r.includes("—")), layout.rows[0]?.slice(0, 80));

  // ---------- B. generated label + select-all (Add flow) ----------
  const SCRIPT1 = "echo hello-from-script\ndf -h";
  await page.click("#rs-script-text");
  await page.type("#rs-script-text", SCRIPT1);
  await ev(() => { document.getElementById("rs-details-commands").open = true; });
  await page.click("#rs-add-cmd-btn");
  await sleep(600);
  const labelState = () => ev(() => {
    const el = document.getElementById("rs-cmd-label");
    return { value: el?.value ?? "", start: el?.selectionStart ?? -1, end: el?.selectionEnd ?? -1, active: document.activeElement?.id ?? "" };
  });
  let ls = await labelState();
  check("B1 no host entered/selected -> label starts with the literal 'host'", ls.value === "host" + SCRIPT1.slice(0, 20), JSON.stringify(ls.value));
  check("B2 label field focused with the WHOLE value selected", ls.active === "rs-cmd-label" && ls.start === 0 && ls.end === ls.value.length, JSON.stringify(ls));
  await ev(() => document.querySelector('[data-rs-close-dialog="rs-cmd-dialog"]')?.click());
  await sleep(400);

  // A saved host for the fallback + saved-host-mode phases.
  const hostId = await ev(async () => {
    const r = await fetch("/api/remoteshell/hosts", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "MyBox", hostname: "mybox.lan", method: "ssh-password", username: "hostuser", tags: "" }),
    });
    const h = await r.json();
    return h.id;
  });
  check("B3 setup: saved host created via the API", typeof hostId === "string" && hostId.length > 0, hostId);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev((id) => {
    const p = document.getElementById("rs-host-picker");
    p.value = `host:${id}`;
    p.dispatchEvent(new Event("change", { bubbles: true }));
  }, hostId);
  await sleep(200);
  // Clear ONLY the target box's value (no input event): the
  // picker selection stands, so the label must fall back to the
  // selected host's NAME.
  await ev(() => { document.getElementById("rs-target").value = ""; });
  await ev(() => { document.getElementById("rs-details-commands").open = true; });
  await page.click("#rs-add-cmd-btn");
  await sleep(600);
  ls = await labelState();
  check("B4 empty target + saved host selected -> label uses the host NAME", ls.value === "MyBox" + SCRIPT1.slice(0, 20), JSON.stringify(ls.value));
  check("B5 fallback label is also fully selected", ls.start === 0 && ls.end === ls.value.length, JSON.stringify(ls));
  await ev(() => document.querySelector('[data-rs-close-dialog="rs-cmd-dialog"]')?.click());
  await sleep(400);

  // ---------- C. run -> save -> scramble -> Load ----------
  const runAndConfirm = async () => {
    await page.click(".rs-run-big");
    await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 8000 });
    await page.click("#confirm-ok");
    // The run has settled when the big Run button re-enables
    // (v0.0.46 busy state clears in a finally).
    await page.waitForFunction(() => {
      const b = document.querySelector(".rs-run-big");
      return b && !b.disabled;
    }, { timeout: 30000 });
    await sleep(300);
  };
  const fillRunForm = async ({ target, username, password, method, scriptText, commandText, scriptMode, keepHostLink = false }) => {
    await ev((v) => {
      const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
      set("rs-target", v.target); set("rs-username", v.username); set("rs-password", v.password); set("rs-method", v.method);
      const cb = document.getElementById("rs-is-script");
      if (cb.checked !== v.scriptMode) { cb.checked = v.scriptMode; cb.dispatchEvent(new Event("change", { bubbles: true })); }
      set("rs-script-text", v.scriptText); set("rs-command", v.commandText);
      document.getElementById("rs-script-text").dispatchEvent(new Event("input", { bubbles: true }));
      // Typing a target by hand breaks the link to a picked host
      // (the app's own input handler clears the hidden host/group
      // fields + the picker) — dispatch it like a real typist,
      // unless the caller just picked the host on purpose.
      if (!v.keepHostLink) document.getElementById("rs-target").dispatchEvent(new Event("input", { bubbles: true }));
    }, { target, username, password, method, scriptText, commandText, scriptMode, keepHostLink });
  };

  await fillRunForm({ target: "box1.lan", username: "operator", password: "s3cret!", method: "ssh-password", scriptText: SCRIPT1, commandText: "", scriptMode: true });
  await runAndConfirm();
  const runScroll = await ev(() => {
    const h = document.getElementById("rs-output-heading")?.getBoundingClientRect();
    const o = document.getElementById("rs-output")?.getBoundingClientRect();
    return { top: h?.top ?? -999, outTop: o?.top ?? -999, scrollY: Math.round(window.scrollY) };
  });
  // The Output section sits near the page bottom (only the
  // collapsed sections + dialogs follow it), so the page cannot
  // scroll far enough to put the heading at viewport top 0 —
  // "scrolled to Output" = the page scrolled AND both the
  // heading and the output box are inside the viewport.
  check("C1 a started run scrolls the Output section into view", runScroll.scrollY > 0 && runScroll.top >= 0 && runScroll.top < 900 && runScroll.outTop >= 0 && runScroll.outTop < 900, JSON.stringify(runScroll));

  await page.click("#rs-save-output");
  await sleep(600);
  ls = await labelState();
  const LABEL1 = "box1.lan" + SCRIPT1.slice(0, 20);
  check("C2 save-after-run label = typed hostname + first 20 chars", ls.value === LABEL1, JSON.stringify(ls.value));
  check("C3 save-after-run label fully selected", ls.start === 0 && ls.end === ls.value.length, JSON.stringify(ls));
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null),
    ev(() => document.querySelector('#rs-cmd-form button[type="submit"]')?.click()),
  ]);
  await sleep(1200);
  const rec1 = savedCmds().find((c) => c.label === LABEL1);
  check("C4 the saved record is in admindash4.json", !!rec1, JSON.stringify(savedCmds().map((c) => c.label)));
  check("C5 saved_at stamped on the new save (ISO string)", !!rec1 && typeof rec1.saved_at === "string" && /^\d{4}-\d{2}-\d{2}T/.test(rec1.saved_at), rec1?.saved_at);
  check("C6 record captured target/username/password", !!rec1 && rec1.target === "box1.lan" && rec1.username === "operator" && rec1.password === "s3cret!", JSON.stringify({ t: rec1?.target, u: rec1?.username, p: rec1?.password }));
  check("C7 record captured method + script mode + text", !!rec1 && rec1.method === "ssh-password" && rec1.is_script === true && rec1.command === SCRIPT1);

  // List: newest first + the stamp is displayed.
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const listState = () => ev(() => Array.from(document.querySelectorAll("#rs-cmd-list .rs-item")).map((r) => r.textContent ?? ""));
  let rows = await listState();
  check("C8 list is newest-first (the new save leads)", rows.length > 0 && rows[0].includes(LABEL1), rows[0]?.slice(0, 80));
  check("C9 the new row displays its saved_at stamp", !!rec1 && rows[0].includes(rec1.saved_at), rows[0]?.slice(0, 120));
  check("C10 seeded rows still show — (no stamp)", rows.slice(1).every((r) => r.includes("—")));

  // Scramble every field, then Load and compare EVERY field.
  await fillRunForm({ target: "other.lan", username: "nobody", password: "wrongpw", method: "bash", scriptText: "zzz scrambled", commandText: "zzz", scriptMode: false });
  await ev(() => window.scrollTo(0, document.body.scrollHeight));
  await sleep(300);
  await ev((label) => {
    const row = Array.from(document.querySelectorAll("#rs-cmd-list .rs-item")).find((r) => (r.textContent ?? "").includes(label));
    row?.querySelector("[data-rs-load-cmd]")?.click();
  }, LABEL1);
  await sleep(700);
  const loaded = await ev(() => ({
    target: document.getElementById("rs-target")?.value ?? "",
    username: document.getElementById("rs-username")?.value ?? "",
    password: document.getElementById("rs-password")?.value ?? "",
    method: document.getElementById("rs-method")?.value ?? "",
    isScript: document.getElementById("rs-is-script")?.checked ?? null,
    script: document.getElementById("rs-script-text")?.value ?? "",
    hostPicker: document.getElementById("rs-host-picker")?.value ?? "",
    stepTop: document.getElementById("rs-step-what")?.getBoundingClientRect().top ?? -999,
    stepBottom: document.getElementById("rs-step-what")?.getBoundingClientRect().bottom ?? -999,
    scrollY: Math.round(window.scrollY),
  }));
  check("C11 Load restores the typed target", loaded.target === "box1.lan", loaded.target);
  check("C12 Load restores the username", loaded.username === "operator", loaded.username);
  check("C13 Load restores the PASSWORD", loaded.password === "s3cret!", loaded.password);
  check("C14 Load restores method + script mode + script text", loaded.method === "ssh-password" && loaded.isScript === true && loaded.script === SCRIPT1, JSON.stringify({ m: loaded.method, s: loaded.isScript }));
  check("C15 Load in typed mode clears the host picker", loaded.hostPicker === "", loaded.hostPicker);
  check("C16 Load scrolls the '2. What' step into view", loaded.scrollY > 0 && loaded.stepTop < 900 && loaded.stepBottom > 0, JSON.stringify({ top: Math.round(loaded.stepTop), y: loaded.scrollY }));

  // Second save -> order flips (newest first). Sleep past the
  // 1-second saved_at resolution so the stamps differ.
  await sleep(1200);
  const SCRIPT2 = "echo second-save-wins";
  await fillRunForm({ target: "box1.lan", username: "operator", password: "s3cret!", method: "ssh-password", scriptText: SCRIPT2, commandText: "", scriptMode: true });
  await runAndConfirm();
  await page.click("#rs-save-output");
  await sleep(600);
  ls = await labelState();
  const LABEL2 = "box1.lan" + SCRIPT2.slice(0, 20);
  check("C17 second save's label generated the same way", ls.value === LABEL2, JSON.stringify(ls.value));
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null),
    ev(() => document.querySelector('#rs-cmd-form button[type="submit"]')?.click()),
  ]);
  await sleep(1200);
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  rows = await listState();
  check("C18 newest-first: second save now leads, first save second", rows.length >= 2 && rows[0].includes(LABEL2) && rows[1].includes(LABEL1), JSON.stringify(rows.slice(0, 2).map((r) => r.slice(0, 40))));

  // ---------- D. saved-host mode Load ----------
  await ev((id) => {
    const p = document.getElementById("rs-host-picker");
    p.value = `host:${id}`;
    p.dispatchEvent(new Event("change", { bubbles: true }));
  }, hostId);
  await sleep(200);
  // The picker filled username=hostuser; the user overtypes a
  // custom username + password, command mode, and runs. The
  // host link stays (keepHostLink): the target still names the
  // picked host, exactly as a real user's edit would leave it.
  await fillRunForm({ target: "mybox.lan", username: "customuser", password: "pw2!", method: "ssh-password", scriptText: "", commandText: "uptime", scriptMode: false, keepHostLink: true });
  await runAndConfirm();
  await page.click("#rs-save-output");
  await sleep(600);
  ls = await labelState();
  const LABEL3 = "mybox.lan" + "uptime".slice(0, 20);
  check("D1 saved-host run's label uses the entered target", ls.value === LABEL3, JSON.stringify(ls.value));
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null),
    ev(() => document.querySelector('#rs-cmd-form button[type="submit"]')?.click()),
  ]);
  await sleep(1200);
  const rec3 = savedCmds().find((c) => c.label === LABEL3);
  check("D2 record points at the saved host and keeps the custom username/password", !!rec3 && rec3.target_host === hostId && rec3.username === "customuser" && rec3.password === "pw2!", JSON.stringify(rec3 && { th: rec3.target_host, u: rec3.username, p: rec3.password }));
  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await fillRunForm({ target: "scramble.lan", username: "nobody", password: "nope", method: "bash", scriptText: "zzz", commandText: "zzz", scriptMode: true });
  await ev((label) => {
    const row = Array.from(document.querySelectorAll("#rs-cmd-list .rs-item")).find((r) => (r.textContent ?? "").includes(label));
    row?.querySelector("[data-rs-load-cmd]")?.click();
  }, LABEL3);
  await sleep(700);
  const loaded3 = await ev(() => ({
    target: document.getElementById("rs-target")?.value ?? "",
    username: document.getElementById("rs-username")?.value ?? "",
    password: document.getElementById("rs-password")?.value ?? "",
    method: document.getElementById("rs-method")?.value ?? "",
    isScript: document.getElementById("rs-is-script")?.checked ?? null,
    command: document.getElementById("rs-command")?.value ?? "",
    hostPicker: document.getElementById("rs-host-picker")?.value ?? "",
  }));
  check("D3 Load restores the host-picker selection", loaded3.hostPicker === `host:${hostId}`, loaded3.hostPicker);
  check("D4 Load restores target from the host + the RECORD's username (not the host's)", loaded3.target === "mybox.lan" && loaded3.username === "customuser", JSON.stringify(loaded3));
  check("D5 Load restores password + command mode + text", loaded3.password === "pw2!" && loaded3.isScript === false && loaded3.command === "uptime" && loaded3.method === "ssh-password", JSON.stringify(loaded3));

  // ---------- E. Manage resets ----------
  const confirmReset = async (formAction) => {
    await page.click(`#manage-reset form[action="${formAction}"] button[type="submit"]`);
    await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 8000 });
    await page.click("#confirm-ok");
    await page.waitForFunction(() => document.getElementById("confirm-title")?.textContent === "Are you absolutely sure?", { timeout: 8000 });
    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle0", timeout: 20000 }),
      page.click("#confirm-ok"),
    ]);
    await sleep(600);
  };
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await confirmReset("/admin/reset/erase-examples");
  let after = savedCmds();
  check("E1 erase-examples removes every #example saved command", after.every((c) => !(c.tags ?? []).some((t) => String(t).replace(/^#/, "").toLowerCase() === "example")), `left=${after.length}`);
  check("E2 erase-examples keeps the user's own saved commands", [LABEL1, LABEL2, LABEL3].every((l) => after.some((c) => c.label === l)), JSON.stringify(after.map((c) => c.label)));
  await confirmReset("/admin/reset/seed");
  after = savedCmds();
  check("E3 reset-to-defaults restores the seeded example set (8, all #example)", after.length === 8 && after.every((c) => (c.tags ?? []).some((t) => String(t).replace(/^#/, "").toLowerCase() === "example")), `n=${after.length}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


