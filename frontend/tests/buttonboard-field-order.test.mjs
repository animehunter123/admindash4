

// ButtonBoard edit-modal field order (v0.0.30 §1) + save still works.
//
// Lock's ask: in the ButtonBoard item editor, Comments and Secrets
// move UP to sit above the "launch widget clock001" field, and the
// launch-widget field moves BELOW the icon section. The editor is
// the shared node form (GET /admin/nodes/{id}/edit into #modal-body
// — the same form the navbar pencils open), so the order is checked
// here through the ButtonBoard path: open the Virtualization folder,
// pencil Proxmox, read the field order in the opened editor.
//
// Expected order AFTER the fix (the two moves applied in order:
//   1. Comments + Secret up to directly above Launch widget, then
//   2. Launch widget below the Icon picker):
//     Title < URL < Comments < Secret < Icon picker < Launch widget
// (Comments/Secret sit above Launch, with only the Icon picker
// between them — the picker and the widget field are one block.)
// BEFORE the fix the order is Title < URL < Launch widget < Icon
// picker < … < Comments < Secret, so the order assertions fail.
//
// Save check (same harness, no reload): edit Proxmox's title +
// comment + secret, save — the open folder modal's row must show
// all three new values at once (the v0.0.29 stale-board refresh).
//
// Run: node frontend/tests/buttonboard-field-order.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-bb-field-order-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4". The copy is byte-identical; only the path differs.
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
process.on("exit", () => { try { server.kill("SIGKILL"); } catch {} });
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

let failures = [];
let passes = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (cond) passes += 1;
  else failures.push(name);
}

const NEW_COMMENT = "ORDER-TEST comment 9917";
const NEW_SECRET = "ORDER-TEST secret 9917";

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.click('button[type="submit"]'),
    page.waitForNavigation({ waitUntil: "networkidle0" }),
  ]);

  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  await page.click('button[data-bb-open][data-bb-title="Virtualization"]');
  await page.waitForFunction(() => document.getElementById("bb-modal")?.open, { timeout: 5000 });
  await sleep(300);
  await page.click('.bb-modal-row[data-bb-tile="pve00001"] button[title="Edit"]');
  await page.waitForFunction(
    () => document.querySelector('#modal-body input[name="title"]')?.value === "Proxmox",
    { timeout: 5000 },
  );

  // Field order = DOM order of the landmark elements inside the
  // opened edit form. Landmarks: Title, URL, Comments, Secret,
  // the Icon picker block (.icon-picker, labelled "Icon
  // (optional)"), and the Launch-widget input (name=widget_id,
  // placeholder "e.g. clock001").
  const order = await page.evaluate(() => {
    const form = document.querySelector("#modal-body form");
    const all = [...form.querySelectorAll("*")];
    const idx = (sel) => all.indexOf(form.querySelector(sel));
    return {
      title: idx('input[name="title"]'),
      url: idx('input[name="url"]'),
      comments: idx('textarea[name="comments"]'),
      secret: idx('input[name="secret"]'),
      icon: idx(".icon-picker"),
      widget: idx('input[name="widget_id"]'),
      widgetPlaceholder: form.querySelector('input[name="widget_id"]')?.placeholder ?? "",
    };
  });
  check("field order: launch-widget placeholder names clock001", order.widgetPlaceholder.includes("clock001"), JSON.stringify(order));
  check("field order: Title before URL", order.title >= 0 && order.title < order.url, JSON.stringify(order));
  check("field order: URL before Comments", order.url < order.comments, JSON.stringify(order));
  check("field order: Comments directly above Secret (adjacent landmarks)", order.comments < order.secret, JSON.stringify(order));
  check("field order: Comments + Secret above the Launch-widget field", order.secret < order.widget, JSON.stringify(order));
  check("field order: Icon picker above the Launch-widget field", order.icon < order.widget, JSON.stringify(order));
  check("field order: Comments + Secret above the Icon picker", order.secret < order.icon, JSON.stringify(order));
  check(
    "field order: full sequence Title < URL < Comments < Secret < Icon < Launch widget",
    order.title < order.url && order.url < order.comments && order.comments < order.secret
      && order.secret < order.icon && order.icon < order.widget,
    JSON.stringify(order),
  );

  // --- Save still works, no reload -------------------------------
  await page.evaluate((comment, secret) => {
    const set = (sel, v) => {
      const el = document.querySelector(`#modal-body ${sel}`);
      el.value = v;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    set('input[name="title"]', "PVE-Order");
    set('textarea[name="comments"]', comment);
    set('input[name="secret"]', secret);
  }, NEW_COMMENT, NEW_SECRET);
  await page.click('#modal-body button[type="submit"]');
  await page.waitForFunction(() => !document.getElementById("modal")?.open, { timeout: 5000 });
  await sleep(2000);
  const folderStillOpen = await page.evaluate(() => !!document.getElementById("bb-modal")?.open);
  check("save: folder modal is still open after the save", folderStillOpen);
  const afterSave = await page.evaluate(() => document.getElementById("bb-modal-body")?.innerText ?? "");
  check("save no-reload: row shows the new title", afterSave.includes("PVE-Order"), JSON.stringify(afterSave.slice(0, 300)));
  check("save no-reload: row shows the new comment", afterSave.includes(NEW_COMMENT), JSON.stringify(afterSave.slice(0, 300)));
  check("save no-reload: row shows the new secret", afterSave.includes(NEW_SECRET), JSON.stringify(afterSave.slice(0, 300)));
  await page.reload({ waitUntil: "networkidle0" });
  await page.click('button[data-bb-open][data-bb-title="Virtualization"]');
  await page.waitForFunction(() => document.getElementById("bb-modal")?.open, { timeout: 5000 });
  await sleep(300);
  const afterReload = await page.evaluate(() => document.getElementById("bb-modal-body")?.innerText ?? "");
  check("save control: after F5 the row still shows the new comment", afterReload.includes(NEW_COMMENT));
  check("save control: after F5 the row still shows the new secret", afterReload.includes(NEW_SECRET));
} finally {
  await browser?.close();
  server.kill();
}

console.log(`\n${passes} passed, ${failures.length} failed${failures.length ? ": " + failures.join("; ") : ""}`);
process.exit(failures.length ? 1 : 0);




