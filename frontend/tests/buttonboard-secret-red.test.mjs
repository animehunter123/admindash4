

// Real-browser test for ButtonBoard secrets rendering in red
// (v0.0.36 item 7).
//
// BEFORE (v0.0.35): a secret shown in a ButtonBoard folder-modal
// row (`.bb-row-secret`, logged in) rendered in the theme's plain
// text colour — rgb(232, 234, 238) dark / rgb(27, 31, 39) light —
// so a password looked like any other metadata.
// AFTER: the secret is the theme's danger red (var(--bad)):
// rgb(255, 107, 107) dark, rgb(214, 59, 59) light — red and
// readable in both themes. Anonymous viewers still get only the
// 🔑 key, never the secret text (leak guard, unchanged).
//
// v0.0.46 (item 7): a revealed secret now shows the key icon AND
// the text together inside .bb-row-secret (the text used to
// REPLACE the key), so the span's textContent carries a leading
// space before the secret. The visibility assertions below
// compare the TRIMMED text and additionally assert the key icon
// rides along — same red-secret guarantee, new intended shape.
//
// The seed ships secrets on folder children: TrueNAS (inside the
// Storage folder) and the Dioxus Drag&Drop Library (inside the
// Dioxus Framework folder), so no data setup is needed.
//
// Run: node frontend/tests/buttonboard-secret-red.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-bb-secret-red-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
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
// Red, readable on the surface in both themes: a high red channel
// clearly above green and blue (dark --bad #ff6b6b is 255,107,107;
// light --bad #d63b3b is 214,59,59; plain text would be ~232 grey
// dark / ~27 near-black light, i.e. r≈g≈b).
function isRed(rgb) {
  const m = String(rgb || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return false;
  const [r, g, b] = m.slice(1).map(Number);
  return r >= 180 && r - g >= 80 && r - b >= 80;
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
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const openFolder = async (title) => {
    await page.click(`button[data-bb-open][data-bb-title="${title}"]`);
    await page.waitForFunction(() => document.getElementById("bb-modal")?.open, { timeout: 5000 });
    await sleep(400);
  };
  const closeModal = () => ev(() => { const m = document.getElementById("bb-modal"); if (m?.open) m.close(); });
  const modalText = () => ev(() => document.getElementById("bb-modal-body")?.innerText ?? "");
  // Every visible secret in the open folder modal: its text and
  // its computed colour. Empty when the modal shows no secret.
  const visibleSecrets = () => ev(() => Array.from(document.querySelectorAll("#bb-modal-body .bb-row-secret"))
    .map((el) => ({ text: el.textContent, color: getComputedStyle(el).color, hasKey: !!el.querySelector('use[href$="#key"]') })));
  const setTheme = (theme) => ev((t) => document.documentElement.setAttribute("data-theme", t), theme);

  // (1) Logged OUT: a key, never the secret text.
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await openFolder("Storage");
  const anonText = await modalText();
  check("anon: TrueNAS row shows a key for its secret", anonText.includes("🔑"), JSON.stringify(anonText.slice(0, 300)));
  check("anon: secret text never leaks", !anonText.includes("admin / change-me"), JSON.stringify(anonText.slice(0, 300)));
  check("anon: no .bb-row-secret element exists", (await visibleSecrets()).length === 0);
  await closeModal();

  // (2) Logged IN, dark (default) theme: the secret shows, in red.
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  // v0.0.63: Administrative + My Bookmarks start hidden from
  // navbar + buttonboard. This harness predates that and
  // assumes both visible, so tick them back on (both
  // switches) through the real Manage form endpoint.
  await page.evaluate(async () => {
    const body = new URLSearchParams({
      show_navbar_admin_present: "1", show_navbar_admin: "1",
      show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
      "show_navbar_my-bookmarks_present": "1", "show_navbar_my-bookmarks": "1",
      "show_buttonboard_my-bookmarks_present": "1", "show_buttonboard_my-bookmarks": "1",
    });
    await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  });
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await openFolder("Storage");
  const darkSecrets = await visibleSecrets();
  check("dark: a secret is visible in the Storage folder", darkSecrets.length === 1 && darkSecrets[0].text.trim() === "admin / change-me" && darkSecrets[0].hasKey, JSON.stringify(darkSecrets));
  check("dark: every visible secret is red", darkSecrets.length > 0 && darkSecrets.every((s) => isRed(s.color)), JSON.stringify(darkSecrets));

  // (3) Same modal, light theme: still red (not plain dark text).
  await setTheme("light");
  await sleep(300);
  const lightSecrets = await visibleSecrets();
  check("light: the secret is still shown", lightSecrets.length === 1 && lightSecrets[0].text.trim() === "admin / change-me" && lightSecrets[0].hasKey, JSON.stringify(lightSecrets));
  check("light: every visible secret is red", lightSecrets.length > 0 && lightSecrets.every((s) => isRed(s.color)), JSON.stringify(lightSecrets));
  await closeModal();

  // (4) A second secret, in the other folder, red in both themes.
  await openFolder("Dioxus Framework");
  const dioxusLight = await visibleSecrets();
  check("light: Dioxus secret is visible", dioxusLight.length === 1 && dioxusLight[0].text.trim() === "aministrator password1234" && dioxusLight[0].hasKey, JSON.stringify(dioxusLight));
  check("light: Dioxus secret is red", dioxusLight.length > 0 && dioxusLight.every((s) => isRed(s.color)), JSON.stringify(dioxusLight));
  await setTheme("dark");
  await sleep(300);
  const dioxusDark = await visibleSecrets();
  check("dark: Dioxus secret is still shown", dioxusDark.length === 1 && dioxusDark[0].text.trim() === "aministrator password1234" && dioxusDark[0].hasKey, JSON.stringify(dioxusDark));
  check("dark: Dioxus secret is red", dioxusDark.length > 0 && dioxusDark.every((s) => isRed(s.color)), JSON.stringify(dioxusDark));
  await closeModal();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);




