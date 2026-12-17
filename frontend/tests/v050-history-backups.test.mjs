
// admindash4 v0.0.50 (items 3+4) — the unified History &
// backups page, driven through the REAL UI in headless
// Chromium (admin + editor logins):
//   A. /admin/backups redirects to /admin/history#backups;
//      the unified page is History-first with the explainer,
//      both sections, and cross-links in both directions.
//   B. Manage's Backup section carries Figa's "View all
//      history (minidiffs)" button beside Download backup /
//      View all backups / Backup now, all route-relative.
//   C. Backup now (from the unified page) lands back on it
//      with the banner, the new snapshot highlighted in the
//      History list, and its row described "Manual backup
//      created." with Restore/Download/Delete actions.
//   D. Deleting that snapshot from its History row asks the
//      shared confirm, swaps the list in place, and Undo
//      brings the row back.
//   E. Restoring the manual snapshot from its History row
//      undoes a later change (the quick-undo Figa loves).
//   F. Whole-data ZIP: download from the Backups section,
//      mutate, restore from that ZIP through the upload form
//      — the mutation is gone.
//   G. Old /admin/backups bookmarks with query banners land
//      on the unified page with banner + highlight intact.
//   H. Editor gate: History visible, Backups section and all
//      restore/file actions absent (admin-only), and the old
//      /admin/backups route still lands them on History.
//
// Run: node frontend/tests/v050-history-backups.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v050hb-"));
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
const hasCmd = (label) => readData().remoteshell.saved_commands.some((c) => c.label === label);

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...args) => page.evaluate(fn, ...args);

  const login = async (p, user, pass) => {
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', user);
    await p.type('input[name="password"]', pass);
    await Promise.all([p.waitForNavigation({ waitUntil: "domcontentloaded" }), p.keyboard.press("Enter")]);
  };
  await login(page, "admin", "admin");

  const waitConfirm = () => page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 8000 });
  const confirmOkNav = async () => {
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null),
      page.click("#confirm-ok"),
    ]);
    await sleep(800);
  };
  const mkCmd = (label) => ev(async (l) => {
    const r = await fetch("/api/remoteshell/commands", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: l, method: "bash", command: "echo probe", is_script: false, tags: "", target_host: "", target_group: "", target: "", username: "", password: "" }),
    });
    return r.status;
  }, label);

  // ---------- A. redirect + unified layout ----------
  await page.goto(`${BASE}/admin/backups`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const landed = new URL(page.url());
  check("A1 /admin/backups redirects to the unified page's Backups section", landed.pathname === "/admin/history" && landed.hash === "#backups", page.url());
  const layout = await ev(() => {
    const h = document.querySelector("section#history");
    const b = document.querySelector("section#backups");
    return {
      h1: document.querySelector("main h1")?.textContent ?? "",
      explainer: document.body.textContent?.includes("History and Backups are the same snapshots seen two ways") ?? false,
      historyFirst: !!h && !!b && (h.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      headLinks: Array.from(document.querySelectorAll("main .panel-head a")).map((a) => a.getAttribute("href")),
      historyToBackups: !!document.querySelector('section#history a[href="#backups"]'),
      backupsToHistory: !!document.querySelector('section#backups a[href="#history"]'),
      backupNow: !!document.querySelector('section#backups form[action="/admin/backups/now"]'),
      downloadZip: document.querySelector('section#backups a[href="/admin/backup/download"]')?.textContent ?? "",
      upload: !!document.querySelector('section#backups form[action="/admin/backup/restore"] input[type="file"]'),
      filesNote: document.body.textContent?.includes("Each snapshot file is one row in the History list above") ?? false,
    };
  });
  check("A2 page heading is 'History & backups'", layout.h1 === "History & backups", layout.h1);
  check("A3 explainer teaches the one-store model", layout.explainer);
  check("A4 History section comes before Backups", layout.historyFirst);
  check("A5 header cross-links to both sections", layout.headLinks.includes("#history") && layout.headLinks.includes("#backups"), layout.headLinks.join(","));
  check("A6 sections cross-link to each other", layout.historyToBackups && layout.backupsToHistory);
  check("A7 Backups section carries Backup now + ZIP download + ZIP upload", layout.backupNow && layout.downloadZip.includes("Download backup (.zip)") && layout.upload, layout.downloadZip);
  check("A8 Backups section points at the History rows as the file list", layout.filesNote);

  // ---------- B. Manage backup buttons ----------
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const manageBtns = await ev(() => {
    const sec = document.getElementById("manage-backup");
    return Array.from(sec?.querySelectorAll("a, button") ?? []).map((el) => ({
      text: (el.textContent ?? "").trim(),
      href: el.getAttribute("href") ?? "",
    }));
  });
  const byText = (t) => manageBtns.find((b) => b.text.includes(t));
  check("B1 Manage has 'View all history (minidiffs)' -> /admin/history", byText("View all history (minidiffs)")?.href === "/admin/history", JSON.stringify(manageBtns));
  check("B2 Manage 'View all backups' lands on the Backups section", byText("View all backups")?.href === "/admin/history#backups", JSON.stringify(byText("View all backups")));
  check("B3 Download backup + Backup now still beside them", byText("Download backup (.zip)")?.href === "/admin/backup/download" && !!byText("Backup now"), JSON.stringify(manageBtns.map((b) => b.text)));

  // ---------- C. Backup now -> manual History row ----------
  await page.goto(`${BASE}/admin/history#backups`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null),
    page.click('section#backups form[action="/admin/backups/now"] button[type="submit"]'),
  ]);
  await sleep(900);
  const afterNow = new URL(page.url());
  const manualName = afterNow.searchParams.get("backed_up") ?? "";
  check("C1 Backup now lands on the unified page naming the snapshot", afterNow.pathname === "/admin/history" && manualName.length > 0 && afterNow.hash === "#backups", page.url());
  const manualRow = () => ev((name) => {
    const rows = Array.from(document.querySelectorAll("#history-tables table.history tr"));
    // Match the row whose NAME cell is this snapshot — a later
    // restore's safety row also mentions the name in its
    // description, and it sorts above the manual row.
    const row = rows.find((r) => Array.from(r.querySelectorAll("td:first-child span.muted")).some((x) => (x.textContent ?? "").trim() === name));
    if (!row) return null;
    return {
      fresh: row.classList.contains("backup-fresh"),
      text: row.textContent ?? "",
      restore: !!row.querySelector('form[action="/admin/history/restore-backup"] button'),
      restoreLabel: row.querySelector('form[action="/admin/history/restore-backup"] button')?.textContent ?? "",
      download: row.querySelector('a[href$="/download"]')?.getAttribute("href") ?? "",
      del: !!row.querySelector("button[hx-delete]"),
    };
  }, manualName);
  let row = await manualRow();
  check("C2 banner announces the written backup", await ev(() => document.body.textContent?.includes("Backup written") ?? false));
  check("C3 the manual snapshot is a History row: 'Manual backup created.'", !!row && row.text.includes("Manual backup created."), row?.text.slice(0, 160));
  check("C4 its row is highlighted as the just-written backup", !!row && row.fresh);
  check("C5 row carries Restore folder + Download + Delete", !!row && row.restore && row.restoreLabel.includes("Restore folder") && row.download === `/admin/backups/${manualName}/download` && row.del, JSON.stringify(row));
  check("C6 manual row notes Restore returns to exactly its state", !!row && row.text.includes("Restore returns to exactly the state it holds"), row?.text.slice(0, 200));

  // ---------- D. delete the snapshot + undo ----------
  await ev((name) => {
    const rows = Array.from(document.querySelectorAll("#history-tables table.history tr"));
    rows.find((r) => Array.from(r.querySelectorAll("td:first-child span.muted")).some((x) => (x.textContent ?? "").trim() === name))?.querySelector("button[hx-delete]")?.click();
  }, manualName);
  await waitConfirm();
  const delText = await ev(() => document.getElementById("confirm-message")?.textContent ?? "");
  check("D1 Delete asks the shared confirm naming the snapshot", delText.includes(manualName), delText.slice(0, 120));
  await page.click("#confirm-ok");
  await page.waitForFunction((name) => !Array.from(document.querySelectorAll("#history-tables table.history tr")).some((r) => (r.textContent ?? "").includes(name)), { timeout: 10000 }, manualName).catch(() => {});
  check("D2 the row leaves the list in place (no full reload needed)", !(await manualRow()));
  await page.waitForFunction(() => !!document.querySelector(".toast.undo .undo-btn"), { timeout: 10000 });
  await ev((name) => {
    const toasts = Array.from(document.querySelectorAll(".toast.undo"));
    const matches = toasts.filter((t) => (t.textContent ?? "").includes(name) && t.querySelector(".undo-btn"));
    (matches[matches.length - 1] ?? toasts[toasts.length - 1])?.querySelector(".undo-btn")?.click();
  }, manualName);
  await waitConfirm();
  await confirmOkNav();
  await sleep(500);
  check("D3 Undo brings the snapshot row back", !!(await manualRow()));

  // ---------- E. restore the manual row undoes a change ----------
  check("E0 setup: probe command created after the manual backup", (await mkCmd("v050 hist probe")) >= 200 && hasCmd("v050 hist probe"));
  await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await ev((name) => {
    const rows = Array.from(document.querySelectorAll("#history-tables table.history tr"));
    rows.find((r) => Array.from(r.querySelectorAll("td:first-child span.muted")).some((x) => (x.textContent ?? "").trim() === name))?.querySelector('form[action="/admin/history/restore-backup"] button')?.click();
  }, manualName);
  await waitConfirm();
  await confirmOkNav();
  check("E1 History-row restore lands with the restored banner", new URL(page.url()).searchParams.get("restored") === "1" && (await ev(() => document.body.textContent?.includes("Backup restored") ?? false)), page.url());
  check("E2 the later change is undone by the restore", !hasCmd("v050 hist probe"));

  // ---------- F. ZIP download -> mutate -> ZIP upload restore ----------
  await page.goto(`${BASE}/admin/history#backups`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const zipB64 = await ev(async () => {
    const r = await fetch("/admin/backup/download");
    if (!r.ok) return "";
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode(...buf.subarray(i, i + 8192));
    return btoa(bin);
  });
  check("F1 ZIP download returns bytes", zipB64.length > 100, `b64=${zipB64.length}`);
  const zipPath = join(DATA, "roundtrip.zip");
  writeFileSync(zipPath, Buffer.from(zipB64, "base64"));
  check("F2 setup: second probe created after the download", (await mkCmd("v050 zip probe")) >= 200 && hasCmd("v050 zip probe"));
  const fileInput = await page.$('section#backups form[action="/admin/backup/restore"] input[type="file"]');
  await fileInput.uploadFile(zipPath);
  await page.click('section#backups form[action="/admin/backup/restore"] button[type="submit"]');
  await waitConfirm();
  await confirmOkNav();
  check("F3 ZIP upload restore lands restored", new URL(page.url()).searchParams.get("restored") === "1", page.url());
  check("F4 the post-download change is gone after ZIP restore", !hasCmd("v050 zip probe"));

  // ---------- G. old bookmarks with query ----------
  await page.goto(`${BASE}/admin/backups?backed_up=${encodeURIComponent(manualName)}`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  row = await manualRow();
  check("G1 old ?backed_up= bookmark lands unified with banner + highlight", new URL(page.url()).pathname === "/admin/history" && !!row && row.fresh && (await ev(() => document.body.textContent?.includes("Backup written") ?? false)), page.url());
  await page.goto(`${BASE}/admin/backups?restore_error=probe-error-text`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("G2 old ?restore_error= bookmark shows the error banner", (await ev(() => document.body.textContent?.includes("probe-error-text") ?? false)) && new URL(page.url()).hash === "#backups", page.url());

  // ---------- H. editor gate ----------
  const ctx = await browser.createBrowserContext();
  const ep = await ctx.newPage();
  await ep.setViewport({ width: 1440, height: 1000 });
  await login(ep, "editor", "editor");
  await ep.goto(`${BASE}/admin/backups`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const ed = await ep.evaluate(() => ({
    path: location.pathname,
    history: !!document.querySelector("section#history"),
    backups: !!document.querySelector("section#backups"),
    restoreBtns: document.querySelectorAll('#history-tables form[action="/admin/history/restore-backup"] button').length,
    downloads: document.querySelectorAll('#history-tables a[href$="/download"]').length,
    deletes: document.querySelectorAll("#history-tables button[hx-delete]").length,
    adminOnly: (document.body.textContent ?? "").toLowerCase().includes("admin only"),
  }));
  // v0.0.74: editor is power, and power is Manage read-only
  // by default — History is admin territory now, so the old
  // Backups route bounces editor to login like any non-admin.
  check("H1 editor (power, Manage RO) is bounced from History", ed.path === "/login" && !ed.history, JSON.stringify(ed));
  check("H2 editor sees no Backups section and no restore/file actions", !ed.backups && ed.restoreBtns === 0 && ed.downloads === 0 && ed.deletes === 0, JSON.stringify(ed));
  await ctx.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


