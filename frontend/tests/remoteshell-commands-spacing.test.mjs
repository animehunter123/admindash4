

// Real-browser test for the RemoteShell list spacing fix (v0.0.33 §6).
//
// THE BUG: in "Commands & scripts" every row read like
// "lsssh-key · command" — the command label ran straight into the
// method badge with no space. Same disease on the Saved hosts rows
// ("localhostlocalhost · bash") and the host-group rows
// ("My group(2 hosts)").
//
// ROOT CAUSE (a Maud fact, not CSS): Maud emits NO whitespace
// between sibling elements, and the three rows were written as
// `strong { (name) } span.muted { (method) … }` with nothing
// between them. The fix is a literal " " text node between the
// <strong> and the <span> at the source (remoteshell/mod.rs) —
// not a CSS margin, which would have moved every .row on the page.
// remoteshell.ts never rebuilds these rows (it only appends job
// <p> lines, which already carry their spaces), so the Rust
// template is the only place the text is built.
//
// This harness asserts the rendered TEXT of every row, in all
// three lists, including a script row (is_script) and a host
// group created through the API (the seed ships no groups):
//   row text === "<name> <detail>" with the detail starting at the
//   method (commands/hosts) or "(N hosts)" (groups).
//
// Run: node frontend/tests/remoteshell-commands-spacing.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-rs-spacing-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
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
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

const METHODS = ["bash", "ssh-key", "ssh-password", "powershell-winrm"];
// Read each .rs-item's first .row as {label, detail, text}: the
// <strong> is the name, the <span class="muted"> is the detail.
const readRows = (sel) => page.evaluate((s) => Array.from(document.querySelectorAll(s)).map((r) => ({
  label: r.querySelector("strong")?.textContent ?? "",
  detail: r.querySelector("span.muted")?.textContent ?? "",
  text: r.textContent ?? "",
})), sel);

let browser;
let page;
try {
  await waitForServer();
  const REAL_CHROME = join(
    homedir(),
    ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
  );
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // A script row (the seed ships commands only) + a host group
  // (the seed ships none) through the JSON API, so all three
  // lists have the shape the bug lived in.
  const hosts = await page.evaluate(async () => {
    const r = await fetch("/api/remoteshell/hosts");
    return r.json();
  });
  check("setup: seed ships saved hosts to group", Array.isArray(hosts) && hosts.length >= 1, JSON.stringify(hosts?.length));
  await page.evaluate(async (hid) => {
    await fetch("/api/remoteshell/commands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "Spacing script", method: "bash", command: "echo hi\necho bye", is_script: true, tags: "", target_host: "", target_group: "" }),
    });
    await fetch("/api/remoteshell/host-groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Spacing group", host_ids: [hid], tags: "" }),
    });
  }, hosts[0].id);

  await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#rs-cmd-list .rs-item", { timeout: 10000 });
  await sleep(500);

  // ---- Commands & scripts: every row, label + space + method ----
  const cmdRows = await readRows("#rs-cmd-list .rs-item .row");
  check("setup: 8 seed commands + 1 script row render", cmdRows.length === 9, `got ${cmdRows.length}`);
  for (const row of cmdRows) {
    const method = METHODS.find((m) => row.detail.startsWith(m));
    check(
      `commands: "${row.label}" row reads "<label> <method> · <kind>"`,
      row.text === `${row.label} ${row.detail}`
        && !!method
        && / · (command|script)$/.test(row.detail)
        && !row.text.startsWith(`${row.label}${method}`),
      JSON.stringify(row),
    );
  }
  const scriptRow = cmdRows.find((r) => r.label === "Spacing script");
  check("commands: the script row says '· script', not '· command'",
    scriptRow?.detail === "bash · script", JSON.stringify(scriptRow));
  const lsRow = cmdRows.find((r) => r.label === "ls");
  check("commands: the reported row now reads 'ls ssh-key · command'",
    lsRow?.text === "ls ssh-key · command", JSON.stringify(lsRow));

  // ---- Saved hosts: every row, name + space + hostname ----
  const hostRows = await readRows("#rs-host-list .rs-item .row");
  check("setup: seed hosts render", hostRows.length >= 1, `got ${hostRows.length}`);
  for (const row of hostRows) {
    const method = METHODS.find((m) => row.detail.includes(m));
    check(
      `hosts: "${row.label}" row reads "<name> <hostname> · <method>…"`,
      row.text === `${row.label} ${row.detail}`
        && !!method
        && row.detail.includes(" · ")
        && !row.text.startsWith(`${row.label}${row.detail.split(" ")[0]}`),
      JSON.stringify(row),
    );
  }
  const localhostRow = hostRows.find((r) => r.label === "localhost");
  check("hosts: the localhost row reads 'localhost localhost · bash'",
    localhostRow?.text === "localhost localhost · bash", JSON.stringify(localhostRow));

  // ---- Host groups: name + space + "(N hosts)" ----
  const groupRows = await readRows("#rs-host-group-list .rs-item .row");
  check("setup: the API-created group renders", groupRows.length === 1, `got ${groupRows.length}`);
  for (const row of groupRows) {
    check(
      `groups: "${row.label}" row reads "<name> (N hosts)"`,
      row.text === `${row.label} ${row.detail}`
        && /^\(\d+ hosts?\)$/.test(row.detail)
        && !row.text.startsWith(`${row.label}(`),
      JSON.stringify(row),
    );
  }
  check("groups: the group row reads 'Spacing group (1 hosts)'",
    groupRows[0]?.text === "Spacing group (1 hosts)", JSON.stringify(groupRows[0]));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




