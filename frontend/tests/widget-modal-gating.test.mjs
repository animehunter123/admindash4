

// Widget render-modal gating (§15, v0.0.27): in the widget
// workbench modal, a logged-out visitor sees ONLY the preview and
// the console (preview first, console second); a logged-in user
// sees all sections in the same top order (preview, console,
// toolbar, code editors). The preview still renders from the
// server-built srcdoc and the console still works for a visitor —
// they just cannot see or change the code.
//
// The modal is opened the real way: click the widget card's
// "Open Widget Launcher" button, which fetches the launch fragment
// into #widget-modal-body. Logged-out first, then logged in as
// admin on the same server.
//
// Run: node frontend/tests/widget-modal-gating.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-widget-gating-"));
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

  // Open the workbench modal for the first widget card found, on
  // /widgets first, falling back to the home page's widget panel.
  async function openWorkbench() {
    for (const path of ["/widgets", "/"]) {
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
      const btn = await page.$("[data-widget-launch]");
      if (!btn) continue;
      await btn.click();
      await page.waitForSelector("#widget-modal-body .widget-workbench", { timeout: 8000 });
      return true;
    }
    return false;
  }
  // The modal's sections, in DOM order (the order the user reads).
  const modalSections = () =>
    page.evaluate(() => {
      const wb = document.querySelector("#widget-modal-body .widget-workbench");
      if (!wb) return null;
      const sections = [...wb.children]
        .map((el) => el.className.split(" ")[0])
        .filter((c) => ["widget-preview", "widget-console", "workbench-toolbar", "code-editors"].includes(c));
      return {
        sections,
        runLabel: wb.querySelector("[data-widget-run]")?.textContent?.trim() ?? null,
        hasSave: !!wb.querySelector("[data-widget-save]"),
        textareas: [...wb.querySelectorAll("textarea.code-input")].map((t) => t.getAttribute("name")),
        hasFrame: !!wb.querySelector("iframe.widget-frame"),
      };
    });
  async function closeModal() {
    await page.evaluate(() => {
      document.querySelector("#widget-modal [data-close-dialog], #widget-modal .modal-close")?.dispatchEvent(
        new MouseEvent("click", { bubbles: true }),
      );
    }).catch(() => {});
    await page.keyboard.press("Escape").catch(() => {});
    await sleep(300);
  }

  // ---- Logged out ----
  check("logged-out launcher found", await openWorkbench());
  const out = await modalSections();
  console.log("logged-out modal:", JSON.stringify(out));
  check("logged-out shows ONLY preview + console",
    JSON.stringify(out?.sections) === JSON.stringify(["widget-preview", "widget-console"]),
    `sections=${JSON.stringify(out?.sections)}`);
  check("logged-out preview is first, console second",
    out?.sections?.[0] === "widget-preview" && out?.sections?.[1] === "widget-console");
  check("logged-out has a preview frame", out?.hasFrame === true);
  check("logged-out has NO Render button", out?.runLabel === null, `runLabel=${out?.runLabel}`);
  check("logged-out has NO Save button", out?.hasSave === false);
  check("logged-out has NO code editors", (out?.textareas ?? []).length === 0,
    `textareas=${JSON.stringify(out?.textareas)}`);
  await closeModal();

  // ---- Logged in (admin) ----
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  check("logged-in launcher found", await openWorkbench());
  const inn = await modalSections();
  console.log("logged-in modal:", JSON.stringify(inn));
  check("logged-in shows all sections in the same top order",
    JSON.stringify(inn?.sections) === JSON.stringify(["widget-preview", "widget-console", "workbench-toolbar", "code-editors"]),
    `sections=${JSON.stringify(inn?.sections)}`);
  check("logged-in preview is first, console second",
    inn?.sections?.[0] === "widget-preview" && inn?.sections?.[1] === "widget-console");
  check("logged-in Render button has the new label",
    inn?.runLabel === "Render view in sandbox iframe…", `runLabel=${JSON.stringify(inn?.runLabel)}`);
  check("logged-in has a Save button", inn?.hasSave === true);
  check("logged-in has all three code editors",
    JSON.stringify(inn?.textareas) === JSON.stringify(["html", "css", "js"]),
    `textareas=${JSON.stringify(inn?.textareas)}`);
  await closeModal();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "widget-modal-gating: all passed" : `widget-modal-gating: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




