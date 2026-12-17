

// DNS/DHCP Cleaner — log noise (v0.0.31 item 4d). Boots the real
// server twice and reads what it actually logs:
//
//   * Phase 1 — the default (`RUST_LOG=debug`, the dev.sh +
//     docker-compose default): a cleaner fetch must produce the
//     useful `[cleaner]` / `[http]` lines and (near-)zero
//     winrm-rs / reqwest / hyper / html5ever lines. Before this
//     round a plain `debug` meant "everything at debug", so the
//     winrm-rs crate's own DEBUG lines (every SOAP request, every
//     connection-pool event, full base64 commands) drowned the
//     useful lines; now a plain level means "admindash4 at that
//     level, third-party crates at WARN".
//   * Phase 2 — the escape hatch (`RUST_LOG=admindash4=debug,
//     winrm_rs=debug`): the server must still boot and still log
//     its own `[cleaner]` lines. (With the fake WinRM executor
//     there is no real winrm-rs call to re-enable, so the
//     escape-hatch proof that winrm-rs DEBUG actually flows again
//     lives in the Rust unit test `escape_hatch_reenables_
//     winrm_debug` in backend/src/main.rs, which drives the real
//     subscriber with a capturing writer — this harness proves the
//     hatch does not break a real boot.)
//
// The server logs to stdout; both stdout and stderr are captured
// (the log must not leak to either stream unfiltered).
//
// Run: node frontend/tests/cleaner-log-noise.test.mjs
//   (starts its own servers on random ports and kills them)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { homedir } from "node:os";

const ROOT = new URL("../..", import.meta.url).pathname;

// Renamed server copy — see dnsdhcp-cleaner.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4", and the server exits cleanly on SIGTERM.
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

async function bootAndFetch(rustLog, label) {
  const DATA = mkdtempSync(join(tmpdir(), "ad4-cleaner-lognoise-"));
  const PORT = 10000 + Math.floor(Math.random() * 900);
  const BASE = `http://127.0.0.1:${PORT}`;
  let out = "";
  const server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1", AD4_CLEANER_FAKE_WINRM: "1", RUST_LOG: rustLog },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => { out += d.toString(); });
  server.stderr.on("data", (d) => { out += d.toString(); });
  try {
    for (let i = 0; i < 50; i++) {
      try {
        const r = await fetch(`${BASE}/`);
        if (r.ok) break;
      } catch { /* not up yet */ }
      await sleep(200);
    }
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await page.type('input[name="username"]', "admin");
    await page.type('input[name="password"]', "admin");
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      page.keyboard.press("Enter"),
    ]);
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => {
      const form = document.querySelector("#manage-site-form");
      form.querySelector('input[name="ad_tools_enabled"]').checked = true;
      await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    });
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => {
      const form = document.querySelector("#manage-apps-form");
      form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
      await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    });
    await page.evaluate(async () => {
      const c = await (await fetch("/dns-dhcp-cleaner/api/config")).json();
      c.creds.use_ad_service_account = false;
      c.creds.username = "testadmin@example.local";
      c.creds.password = "draft-password-1";
      await fetch("/dns-dhcp-cleaner/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
    });
    const fetched = await page.evaluate(async () => {
      const dns = await (await fetch("/dns-dhcp-cleaner/api/fetch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "dns" }) })).json();
      const dhcp = await (await fetch("/dns-dhcp-cleaner/api/fetch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "dhcp" }) })).json();
      return { dns, dhcp };
    });
    check(`${label}: fetch DNS + DHCP succeed (fake WinRM)`, fetched.dns.dns_a === 8 && fetched.dhcp.leases === 6, JSON.stringify(fetched));
    await page.close();
    await sleep(500); // let the last log lines flush
    return out;
  } finally {
    server.kill("SIGTERM");
    await sleep(300);
    rmSync(DATA, { recursive: true, force: true });
  }
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  const def = await bootAndFetch("debug", "default RUST_LOG=debug");
  const lines = def.split("\n").filter((l) => l.trim() !== "");
  check("default: the boot line is logged", lines.some((l) => l.includes("[boot]")), lines.slice(0, 3).join(" | "));
  check("default: the cleaner fetch lines are logged", lines.some((l) => l.includes("[cleaner] fetch DNS")) && lines.some((l) => l.includes("[cleaner] fetch DHCP")), lines.filter((l) => l.includes("[cleaner]")).join(" | "));
  check("default: the HTTP request lines are logged", lines.some((l) => l.includes("[http]") && l.includes("/dns-dhcp-cleaner/api/fetch")), lines.filter((l) => l.includes("[http]")).slice(0, 2).join(" | "));
  const noisy = lines.filter((l) => /winrm_rs|SOAP|hyper|reqwest|html5ever|connection pool|base64/i.test(l));
  check("default: (near-)zero winrm-rs / reqwest / hyper / html5ever lines", noisy.length === 0, noisy.slice(0, 3).join(" | "));
  const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
  check("default: no giant log line (no base64 SOAP blob)", longest < 1000, `longest=${longest}`);

  const hatch = await bootAndFetch("admindash4=debug,winrm_rs=debug", "escape hatch");
  const hlines = hatch.split("\n").filter((l) => l.trim() !== "");
  check("escape hatch: the server boots and logs", hlines.some((l) => l.includes("[boot]")));
  check("escape hatch: the cleaner fetch lines are still logged", hlines.some((l) => l.includes("[cleaner] fetch DNS")) && hlines.some((l) => l.includes("[cleaner] fetch DHCP")));

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




