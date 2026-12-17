

// DNS/DHCP Cleaner — Manage AD-service-account checkbox layout
// (v0.0.34, item 3). The "Use the AD service account from
// /admin/ad" checkbox sat on another line from its
// label, in TWO places: the Step 0 · Connect form and the
// Settings form (both built by the shared `labeled()` helper in
// dnsdhcp.ts — the fix lives there, so both are fixed at once).
// v0.0.35 dropped the "(default)" suffix from the label (the box
// is unchecked by default now) — this harness matches the new
// label text without "(default)".
//
// End-to-end in real headless Chromium: render the cleaner page
// and assert, for BOTH checkboxes, that the box and its label
// text share one visual line (same bounding-box top within a few
// pixels, the box vertically inside the label row, and the label
// row a single line tall) — and that the label carries the
// `check` row class from the existing `.stack label.check`
// pattern. A regression (column flexbox again) would put the box
// a full line below the text and fail every check here.
//
// Run: node frontend/tests/manage-ad-checkbox.test.mjs
//   (starts its own server on a random port and kills it)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;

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

let browser;
try {
  const DATA = mkdtempSync(join(tmpdir(), "ad4-manage-cb-"));
  const PORT = 10000 + Math.floor(Math.random() * 900);
  const BASE = `http://127.0.0.1:${PORT}`;
  const server = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1", AD4_CLEANER_FAKE_WINRM: "1" },
    stdio: "ignore",
  });
  try {
    for (let i = 0; i < 50; i++) {
      try {
        const r = await fetch(`${BASE}/`);
        if (r.ok) break;
      } catch { /* not up yet */ }
      await sleep(200);
    }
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
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => {
      const form = document.querySelector("#manage-site-form");
      if (!form) return;
      form.querySelector('input[name="ad_tools_enabled"]').checked = true;
      await fetch("/admin/site", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    });
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => {
      const form = document.querySelector("#manage-apps-form");
      if (!form) return;
      form.querySelector('input[name="vis_dns-dhcp-cleaner_navbar_user"]').checked = true;
      await fetch("/admin/apps", { method: "POST", body: new URLSearchParams(new FormData(form)) });
    });

    await page.goto(`${BASE}/dns-dhcp-cleaner`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#ddc-c-use-ad", { timeout: 15000 });
    await page.waitForFunction(
      () => Array.from(document.querySelectorAll("#ddc-settings label")).some((l) => l.textContent.includes("Use the AD service account from /admin/ad")),
      { timeout: 15000 },
    );

    // Measure both rows: the checkbox's box vs its label's box.
    const rows = await page.evaluate(() => {
      const measure = (box) => {
        if (!box) return null;
        const label = box.closest("label");
        if (!label) return { found: false };
        const b = box.getBoundingClientRect();
        const l = label.getBoundingClientRect();
        return {
          found: true,
          labelClass: label.className,
          labelText: label.textContent.trim().slice(0, 60),
          boxTop: b.top, boxBottom: b.bottom, boxHeight: b.height, boxWidth: b.width,
          labelTop: l.top, labelBottom: l.bottom, labelHeight: l.height,
          topDelta: Math.abs(b.top - l.top),
          boxInsideLabel: b.top >= l.top - 1 && b.bottom <= l.bottom + 1,
          labelDisplay: getComputedStyle(label).display,
          labelDirection: getComputedStyle(label).flexDirection,
        };
      };
      const connectBox = document.querySelector("#ddc-c-use-ad");
      const settingsLabel = Array.from(document.querySelectorAll("#ddc-settings label"))
        .find((l) => l.textContent.includes("Use the AD service account from /admin/ad"));
      const settingsBox = settingsLabel?.querySelector('input[type="checkbox"]') ?? null;
      return { connect: measure(connectBox), settings: measure(settingsBox) };
    });

    for (const [where, row] of [["connect", rows.connect], ["settings", rows.settings]]) {
      check(`checkbox ${where}: row found with its label`, !!row?.found, JSON.stringify(row));
      if (!row?.found) continue;
      check(`checkbox ${where}: label carries the check row class`, row.labelClass.split(" ").includes("check"), row.labelClass);
      check(`checkbox ${where}: label is a row flexbox, not a column`, row.labelDisplay === "flex" && row.labelDirection === "row", `${row.labelDisplay} / ${row.labelDirection}`);
      check(`checkbox ${where}: box top is on the label's top line (delta ${row.topDelta.toFixed(1)}px)`, row.topDelta <= 6, JSON.stringify({ boxTop: row.boxTop, labelTop: row.labelTop }));
      check(`checkbox ${where}: box sits inside the label row`, row.boxInsideLabel === true, JSON.stringify({ boxTop: row.boxTop, boxBottom: row.boxBottom, labelTop: row.labelTop, labelBottom: row.labelBottom }));
      check(`checkbox ${where}: label row is a single line tall`, row.labelHeight < 40, `labelHeight=${row.labelHeight.toFixed(1)}`);
      check(`checkbox ${where}: box is visible (non-zero size)`, row.boxWidth > 0 && row.boxHeight > 0, `${row.boxWidth}x${row.boxHeight}`);
    }
    // The two rows are the same helper's output: same text, both fixed.
    check("checkbox: both rows show the same AD label text", rows.connect?.labelText === rows.settings?.labelText && (rows.connect?.labelText || "").includes("Use the AD service account"), JSON.stringify([rows.connect?.labelText, rows.settings?.labelText]));

    await page.close();
  } finally {
    server.kill("SIGTERM");
    rmSync(DATA, { recursive: true, force: true });
  }

  console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (e) {
  console.log("FAIL  harness error", e);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  rmSync(BIN_DIR, { recursive: true, force: true });
}
process.exit(failures === 0 ? 0 : 1);




