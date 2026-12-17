
// admindash4 v0.0.46 (item 7) — a revealed secret shows the key
// icon AND the secret text together.
//
// For logged-in users the secret text used to REPLACE the key
// marker in every place a secret renders for editors: the
// ButtonBoard folder-modal rows, the search dropdown, and the
// Links page rows. All three now render the key first, then the
// text, so the row keeps its "this is a secret" marker exactly
// when the secret is visible. Logged-out rendering is unchanged
// and re-asserted here: no secret text anywhere (the value never
// reaches the anon page — the server blanks it before
// serialising), the key marker alone where a has-secret flag
// shows.
//
// Fixture: the seed's TrueNAS node (Bookmarks → Storage) carries
// the secret "admin / change-me".
//
// Run: node frontend/tests/v046-secrets-key-plus-text.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v046secret-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const SECRET = "admin / change-me";
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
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
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);

  // --- Links page (editor): key icon + text together --------------
  await page.goto(`${BASE}/links`, { waitUntil: "networkidle0" });
  const links = await page.evaluate((secret) => {
    const rows = [...document.querySelectorAll("li")].filter((li) => li.textContent.includes("TrueNAS"));
    const row = rows[rows.length - 1];
    if (!row) return null;
    const wrap = row.querySelector(".secret-revealed");
    return {
      hasWrap: !!wrap,
      wrapHasKeySvg: !!wrap?.querySelector('use[href$="#key"]'),
      wrapHasText: !!wrap && wrap.textContent.includes(secret),
    };
  }, SECRET);
  check("links page: revealed secret renders key icon + text together",
    !!links?.hasWrap && links.wrapHasKeySvg && links.wrapHasText, JSON.stringify(links));

  // --- ButtonBoard folder modal (editor) ---------------------------
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  await sleep(500);
  const opened = await page.evaluate(() => {
    const tile = [...document.querySelectorAll("[data-bb-open]")].find((b) => b.getAttribute("data-bb-title") === "Storage");
    if (!tile) return false;
    tile.click();
    return true;
  });
  check("buttonboard: Storage folder tile clicked", opened);
  await sleep(900);
  const bb = await page.evaluate((secret) => {
    const row = [...document.querySelectorAll(".bb-modal-row")].find((r) => r.textContent.includes("TrueNAS"));
    if (!row) return null;
    const sec = row.querySelector(".bb-row-secret");
    return {
      hasSecretSpan: !!sec,
      hasKeySvg: !!sec?.querySelector('use[href$="#key"]'),
      hasText: !!sec && sec.textContent.includes(secret),
    };
  }, SECRET);
  check("buttonboard rows: revealed secret renders key icon + text together",
    !!bb?.hasSecretSpan && bb.hasKeySvg && bb.hasText, JSON.stringify(bb));
  await page.keyboard.press("Escape");
  await sleep(300);

  // --- Search dropdown (editor) ------------------------------------
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await sleep(400);
  await page.click("#q");
  await page.type("#q", "TrueNAS");
  await sleep(1200);
  const search = await page.evaluate((secret) => {
    const res = [...document.querySelectorAll("#results li")]
      .find((li) => li.textContent.includes("TrueNAS"));
    if (!res) return null;
    const code = res.querySelector("code.secret");
    return {
      hasCode: !!code,
      codeText: code?.textContent ?? "",
      hasKeyChip: res.textContent.includes("🔑"),
      keyBeforeText: res.textContent.indexOf("🔑") > -1 && res.textContent.indexOf("🔑") < res.textContent.indexOf(secret),
    };
  }, SECRET);
  check("search results: secret text present for editor", !!search?.hasCode && search.codeText.includes(SECRET),
    JSON.stringify(search));
  check("search results: key chip shown WITH the text, icon first",
    !!search?.hasKeyChip && search.keyBeforeText === true, JSON.stringify(search));

  // --- Anonymous: no secret text anywhere, key alone ---------------
  // A FRESH browser context — a second page in the same context
  // would share the admin session cookie and not be anonymous
  // at all (the first version of this suite made exactly that
  // mistake and "found" a leak that was its own login).
  const anonCtx = await browser.createBrowserContext();
  const anon = await anonCtx.newPage();
  await anon.setViewport({ width: 1440, height: 900 });
  await anon.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  await sleep(500);
  const anonBb = await anon.evaluate((secret) => ({
    pageHasSecret: document.documentElement.innerHTML.includes(secret),
    dataHasSecret: (document.getElementById("bb-tree-data")?.textContent ?? "").includes(secret),
  }), SECRET);
  check("anon buttonboard: secret text is NOT in the page or its tree data",
    !anonBb.pageHasSecret && !anonBb.dataHasSecret, JSON.stringify(anonBb));
  await anon.evaluate(() => {
    const tile = [...document.querySelectorAll("[data-bb-open]")].find((b) => b.getAttribute("data-bb-title") === "Storage");
    tile?.click();
  });
  await sleep(900);
  const anonRow = await anon.evaluate((secret) => {
    const row = [...document.querySelectorAll(".bb-modal-row")].find((r) => r.textContent.includes("TrueNAS"));
    if (!row) return null;
    return {
      hasKeyMarker: !!row.querySelector(".bb-row-key"),
      hasSecretSpan: !!row.querySelector(".bb-row-secret"),
      leaksText: row.textContent.includes(secret),
    };
  }, SECRET);
  check("anon buttonboard row: key marker only, no secret span, no leak",
    !!anonRow?.hasKeyMarker && !anonRow.hasSecretSpan && !anonRow.leaksText, JSON.stringify(anonRow));
  await anonCtx.close();
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


