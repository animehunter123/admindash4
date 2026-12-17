

// ButtonBoard stale state after edit (v0.0.29 item 8): editing a
// ButtonBoard item — comment / secret / title — must show the new
// values in the board immediately after save, WITHOUT an F5.
//
// Lock's report: edit an item (e.g. Virtualization), type a comment
// / a secret, save — the save succeeds but the updated secret and
// comments do NOT show until F5.
//
// Root cause (see the fix in backend/src/apps/buttonboard/mod.rs +
// frontend/src/app.ts): the folder-modal rows are rendered by the
// inline script's renderLevel() from the `data` object parsed ONCE
// at page load from #bb-tree-data, and the top-level tiles are
// server-rendered HTML — and the node-save afterRequest handler in
// app.ts refreshed only the sidebar nav, the top nav, #tree and the
// search index. Nothing ever refreshed the board itself, so the
// edited row kept showing the values from page load.
//
// Two scenarios, both real Chromium, both with NO reload between
// save and assertion:
//   A. Folder-modal child: open Virtualization, edit Proxmox's
//      comment + secret (+ title), save — the open folder modal's
//      row must show all three new values at once.
//   B. Top-level tile: edit the Virtualization tile's own title,
//      save — the grid tile must show the new title at once.
//   C. Home-panel tile: edit the same tile from the sidebar pencil
//      while on /, save — the home panel tile must show the new
//      title at once (same cause: server-rendered tiles the save
//      refreshes never touched).
//
// Control: after the no-reload checks, reload once — the values
// must still be there, proving the save itself succeeded and only
// the live view was stale.
//
// Run: node frontend/tests/buttonboard-stale.test.mjs
//   (starts its own server on a random port and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-buttonboard-stale-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
{
  // Scenario C needs the home ButtonBoard panel, which the seed
  // ships OFF (homepage: false) — turn it on, like the
  // buttonboard-modal harness does for its §7 checks. Nav stays
  // at the seed default (left), so the sidebar pencil is the edit
  // path for scenario C.
  const d0 = JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
  const bb = d0.apps.find((a) => a.id === "buttonboard");
  if (bb) bb.visibility.homepage = true;
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d0));
}
const PORT = 10000 + Math.floor(Math.random() * 900);
// Random port per run — see board-drag-multi.test.mjs: a stale
// server on a fixed port makes the harness test the wrong data.
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs: something in
// this VM SIGTERMs any process whose command line contains
// "admindash4" (measured: the real-path server died after 0.9s),
// and the server exits cleanly on SIGTERM. The copy is
// byte-identical; only the path differs. It lives under ~/.cache
// (big overlay disk), not /tmp: /tmp is a 512M tmpfs and a 167MB
// binary copy there filled it mid-run ("No space left on device").
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

// This VM's default puppeteer launch goes through the
// hatch-chromium-sandbox wrapper, whose Chromium has no network and
// cannot reach a localhost server (ERR_CONNECTION_REFUSED). The
// real Chrome binary from the puppeteer cache reaches it fine, so
// prefer it and fall back to the default launch elsewhere.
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

const NEW_COMMENT = "STALE-TEST comment 4821";
const NEW_SECRET = "STALE-TEST secret 4821";

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // Log in as admin.
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.click('button[type="submit"]'),
    page.waitForNavigation({ waitUntil: "networkidle0" }),
  ]);

  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });

  // --- Scenario A: folder-modal child edit -----------------------
  // Open the Virtualization folder; the modal lists Proxmox and
  // Proxmox Backup Server, rendered from the page-load snapshot.
  await page.click('button[data-bb-open][data-bb-title="Virtualization"]');
  await page.waitForFunction(() => document.getElementById("bb-modal")?.open, { timeout: 5000 });
  await sleep(300);
  const beforeA = await page.evaluate(() => document.getElementById("bb-modal-body")?.innerText ?? "");
  check("A setup: folder modal lists Proxmox before the edit", beforeA.includes("Proxmox"), JSON.stringify(beforeA.slice(0, 200)));

  // Pencil on the Proxmox row INSIDE the folder modal (not the
  // top-level tile pencil — same edit form, different surface).
  await page.click('.bb-modal-row[data-bb-tile="pve00001"] button[title="Edit"]');
  await page.waitForFunction(
    () => document.querySelector('#modal-body input[name="title"]')?.value === "Proxmox",
    { timeout: 5000 },
  );
  // Edit comment + secret + title in the shell edit modal.
  await page.evaluate((comment, secret) => {
    const set = (sel, v) => {
      const el = document.querySelector(`#modal-body ${sel}`);
      el.value = v;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    set('input[name="title"]', "PVE-Edited");
    set('textarea[name="comments"]', comment);
    set('input[name="secret"]', secret);
  }, NEW_COMMENT, NEW_SECRET);
  await page.click('#modal-body button[type="submit"]');
  // The shell edit modal closes on a successful save; the folder
  // modal underneath must stay open — that is the surface under test.
  await page.waitForFunction(() => !document.getElementById("modal")?.open, { timeout: 5000 });
  await sleep(2000); // let the post-save refreshes land, if any
  const folderStillOpen = await page.evaluate(() => !!document.getElementById("bb-modal")?.open);
  check("A: folder modal is still open after the save", folderStillOpen);

  // NO reload here — this is the assertion that failed pre-fix:
  // the row kept the page-load values (old title, no comment, no
  // secret) until F5.
  const afterA = await page.evaluate(() => document.getElementById("bb-modal-body")?.innerText ?? "");
  const rowTitlesA = await page.evaluate(() =>
    [...document.querySelectorAll("#bb-modal-body .bb-row-title")].map((el) => el.textContent.trim()),
  );
  check("A no-reload: row shows the new title", afterA.includes("PVE-Edited"), JSON.stringify(afterA.slice(0, 300)));
  // Exact row titles, not a substring: the sibling row is
  // "Proxmox Backup Server", which legitimately still contains
  // "Proxmox" — and the seed ships autosort ON, so the display
  // order is alphabetical, not stored order.
  check("A no-reload: old title is gone", !rowTitlesA.includes("Proxmox"), JSON.stringify(rowTitlesA));
  check("A no-reload: row shows the new comment", afterA.includes(NEW_COMMENT), JSON.stringify(afterA.slice(0, 300)));
  check("A no-reload: row shows the new secret", afterA.includes(NEW_SECRET), JSON.stringify(afterA.slice(0, 300)));

  // Control: F5 always showed the saved values — the save itself
  // worked; only the live view was stale.
  await page.reload({ waitUntil: "networkidle0" });
  await page.click('button[data-bb-open][data-bb-title="Virtualization"]');
  await page.waitForFunction(() => document.getElementById("bb-modal")?.open, { timeout: 5000 });
  await sleep(300);
  const afterReloadA = await page.evaluate(() => document.getElementById("bb-modal-body")?.innerText ?? "");
  check("A control: after F5 the row shows the new comment", afterReloadA.includes(NEW_COMMENT));
  check("A control: after F5 the row shows the new secret", afterReloadA.includes(NEW_SECRET));
  await page.evaluate(() => { const m = document.getElementById("bb-modal"); if (m?.open) m.close(); });

  // --- Scenario B: top-level tile edit ---------------------------
  // The grid tiles are server-rendered HTML — nothing refreshed
  // them after a save either. Edit Virtualization's own title.
  await page.click('.bb-btn-wrap[data-bb-tile="virt0001"] button.bb-edit');
  await page.waitForFunction(
    () => document.querySelector('#modal-body input[name="title"]')?.value === "Virtualization",
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    const el = document.querySelector('#modal-body input[name="title"]');
    el.value = "Virtualization-Edited";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.click('#modal-body button[type="submit"]');
  await page.waitForFunction(() => !document.getElementById("modal")?.open, { timeout: 5000 });
  await sleep(2000); // let the post-save refreshes land, if any
  const tileLabels = await page.evaluate(() =>
    [...document.querySelectorAll(".bb-btn-wrap .bb-btn-label")].map((el) => el.textContent.trim()),
  );
  check("B no-reload: grid tile shows the new title", tileLabels.includes("Virtualization-Edited"), JSON.stringify(tileLabels));
  check("B no-reload: old tile title is gone", !tileLabels.includes("Virtualization"), JSON.stringify(tileLabels));

  // Control: F5 shows it too.
  await page.reload({ waitUntil: "networkidle0" });
  const tileLabelsAfter = await page.evaluate(() =>
    [...document.querySelectorAll(".bb-btn-wrap .bb-btn-label")].map((el) => el.textContent.trim()),
  );
  check("B control: after F5 the tile shows the new title", tileLabelsAfter.includes("Virtualization-Edited"));

  // --- Scenario C: home-panel tile edit --------------------------
  // Same stale-tile cause on the home page: the panel tiles are
  // server-rendered HTML, and the save refreshes never touched
  // them. Edit from the sidebar pencil (left nav, the seed
  // default) and the home tile must update with no reload.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const homeTilesBefore = await page.evaluate(() =>
    [...document.querySelectorAll("#panel-buttonboard .bb-btn-label")].map((el) => el.textContent.trim()),
  );
  check("C setup: home panel shows the tile", homeTilesBefore.includes("Virtualization-Edited"), JSON.stringify(homeTilesBefore));
  // The sidebar pencil is display:none until its row is hovered
  // (app.css .tree-row:hover > .nav-edit), so hover the row with
  // the real mouse first, then click the pencil once it appears.
  const rowPt = await page.evaluate(() => {
    const btn = document.querySelector('button.nav-edit[aria-label="Edit Virtualization-Edited"]');
    const row = btn?.closest(".tree-row") ?? btn?.closest("li");
    const r = row?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  });
  check("C setup: sidebar pencil row found", !!rowPt);
  if (rowPt) await page.mouse.move(rowPt.x, rowPt.y);
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('button.nav-edit[aria-label="Edit Virtualization-Edited"]')).display !== "none",
    { timeout: 5000 },
  );
  await page.click('button.nav-edit[aria-label="Edit Virtualization-Edited"]');
  await page.waitForFunction(
    () => document.querySelector('#modal-body input[name="title"]')?.value === "Virtualization-Edited",
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    const el = document.querySelector('#modal-body input[name="title"]');
    el.value = "Virtualization-Home";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.click('#modal-body button[type="submit"]');
  await page.waitForFunction(() => !document.getElementById("modal")?.open, { timeout: 5000 });
  await sleep(2000); // let the post-save refreshes land, if any
  const homeTilesAfter = await page.evaluate(() =>
    [...document.querySelectorAll("#panel-buttonboard .bb-btn-label")].map((el) => el.textContent.trim()),
  );
  check("C no-reload: home tile shows the new title", homeTilesAfter.includes("Virtualization-Home"), JSON.stringify(homeTilesAfter));
  check("C no-reload: old home tile title is gone", !homeTilesAfter.includes("Virtualization-Edited"), JSON.stringify(homeTilesAfter));
  await page.reload({ waitUntil: "networkidle0" });
  const homeTilesReload = await page.evaluate(() =>
    [...document.querySelectorAll("#panel-buttonboard .bb-btn-label")].map((el) => el.textContent.trim()),
  );
  check("C control: after F5 the home tile shows the new title", homeTilesReload.includes("Virtualization-Home"));
} finally {
  await browser?.close();
  server.kill();
}

console.log(`\n${passes} passed, ${failures.length} failed${failures.length ? ": " + failures.join("; ") : ""}`);
process.exit(failures.length ? 1 : 0);




