

// Widgets from template (v0.0.30): the Widgets page has a
// "+ From template" picker next to "+ New" (v0.0.54 item 1:
// was "+ New widget from template" next to "+ New widget")
// listing the three shipped templates (clock001 / alert001 /
// async001 — the same seed constants the shipped widgets use).
// Picking one opens the ordinary New-widget form pre-filled
// from that template; the admin edits it, saves it, and the new
// widget runs in the workbench.
//
// Run: node frontend/tests/widget-from-template.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-widget-template-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something
// in this VM SIGTERMs any process whose command line contains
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

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);

  // The three templates, straight from the endpoints (no UI):
  // each pre-fills its own code, and an unknown id opens a
  // blank form instead of erroring.
  const prefill = async (template) => {
    const html = await page.evaluate(async (t) => {
      const r = await fetch(`/panels/widgets/new?template=${t}`);
      return { status: r.status, text: await r.text() };
    }, template);
    return html;
  };
  {
    const clock = await prefill("clock001");
    check("clock001 prefill: 200 + server-time JS", clock.status === 200 && clock.text.includes("/api/widget/time"),
      `status=${clock.status}`);
    check("clock001 prefill: title", clock.text.includes("Server time (calls /api/widget/time)"));
    const alert = await prefill("alert001");
    check("alert001 prefill: three-button JS (dataset.n)", alert.status === 200 && alert.text.includes("dataset.n"),
      `status=${alert.status}`);
    check("alert001 prefill: title", alert.text.includes("Plain JavaScript button"));
    const async = await prefill("async001");
    check("async001 prefill: echo POST JS", async.status === 200 && async.text.includes("/api/widget/echo"),
      `status=${async.status}`);
    check("async001 prefill: title", async.text.includes("Async button (red while a POST + sleep runs)"));
    const nope = await prefill("nope");
    check("unknown template: blank form, still 200", nope.status === 200 && !nope.text.includes("dataset.n"),
      `status=${nope.status}`);
  }

  // The picker, the real way: on /widgets, next to "+ New".
  // v0.0.54 (item 1): the plain button is "+ New" now (was
  // "+ New widget"); the picker summary is "+ From template".
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#widget-list [data-widget-row]");
  const picker = await page.evaluate(() => {
    const summaries = [...document.querySelectorAll("details.widget-template-picker summary")];
    const s = summaries.find((el) => el.textContent.includes("From template"));
    return { found: !!s, plain: !! [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "＋ New") };
  });
  check("picker sits next to + New", picker.found && picker.plain, JSON.stringify(picker));
  await page.evaluate(() => {
    document.querySelector("details.widget-template-picker summary").click();
  });
  await sleep(300);
  const templates = await page.evaluate(() =>
    [...document.querySelectorAll("details.widget-template-picker [hx-get]")].map((b) => ({
      label: b.textContent.trim(),
      hx: b.getAttribute("hx-get"),
    })),
  );
  console.log("picker entries:", JSON.stringify(templates));
  check("picker lists all three shipped templates",
    templates.length === 3
      && templates.some((t) => t.hx.includes("template=clock001"))
      && templates.some((t) => t.hx.includes("template=alert001"))
      && templates.some((t) => t.hx.includes("template=async001")),
    JSON.stringify(templates));

  // Pick alert001: the New-widget form opens pre-filled.
  await page.evaluate(() => {
    [...document.querySelectorAll("details.widget-template-picker [hx-get]")]
      .find((b) => b.getAttribute("hx-get").includes("template=alert001")).click();
  });
  await page.waitForSelector("#widget-form form", { timeout: 8000 });
  const form = await page.evaluate(() => {
    const f = document.querySelector("#widget-form form");
    if (!f) return null;
    const val = (name) => f.querySelector(`[name="${name}"]`)?.value ?? null;
    return { title: val("title"), html: val("html"), js: val("js"), css: val("css"), height: val("height"), action: f.getAttribute("hx-post") || f.action };
  });
  console.log("prefilled form:", JSON.stringify({ ...form, js: (form?.js || "").slice(0, 60), html: (form?.html || "").slice(0, 60) }));
  check("alert001 opens the NEW form pre-filled (title)", form?.title === "Plain JavaScript button", `title=${JSON.stringify(form?.title)}`);
  check("alert001 pre-fills the three-button HTML", (form?.html || "").includes("Say hello 1"));
  check("alert001 pre-fills the three-button JS", (form?.js || "").includes("dataset.n"));
  check("alert001 pre-fills height 80", form?.height === "80", `height=${form?.height}`);
  check("prefilled form still CREATES (posts to /panels/widgets)", (form?.action || "").endsWith("/panels/widgets"),
    `action=${form?.action}`);

  // Edit before saving (the flow matches "+New widget"): give
  // it a unique title, save, and the widget appears + runs.
  await page.evaluate(() => {
    const f = document.querySelector("#widget-form form");
    const title = f.querySelector('[name="title"]');
    title.value = "Template Probe Widget";
  });
  await page.click('#widget-form form button[type="submit"]');
  await page.waitForFunction(
    () => [...document.querySelectorAll("#widget-list .widget-name")].some((e) => e.textContent.trim() === "Template Probe Widget"),
    { timeout: 8000 },
  );
  check("saved template widget appears in the list", true);
  const launch = await page.evaluate(() => {
    const row = [...document.querySelectorAll("#widget-list [data-widget-row]")].find((r) =>
      r.querySelector(".widget-name")?.textContent.trim() === "Template Probe Widget");
    const btn = row?.querySelector("[data-widget-launch]");
    if (!btn) return false;
    btn.click();
    return true;
  });
  check("new widget has a launcher", launch);
  await page.waitForSelector("#widget-modal-body .widget-workbench", { timeout: 8000 });
  const wb = await page.evaluate(() => {
    const w = document.querySelector("#widget-modal-body .widget-workbench");
    return { title: w?.querySelector("h2")?.textContent?.trim() ?? null, hasFrame: !!w?.querySelector("iframe.widget-frame") };
  });
  console.log("workbench:", JSON.stringify(wb));
  check("new widget runs in the workbench", wb.title === "Template Probe Widget" && wb.hasFrame, JSON.stringify(wb));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? "widget-from-template: all passed" : `widget-from-template: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




