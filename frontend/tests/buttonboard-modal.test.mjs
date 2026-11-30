// admindash4 v0.0.27 browser checks — ButtonBoard modal + search + open-full.
// Real Chromium via Puppeteer (same pattern as browser-v008.test.mjs).
//
// What it proves, against the seed data (temp DATA_DIR):
//   §8 metadata — a folder modal row shows Title + Url + Comments +
//     secret (logged in) or a key (logged out, secret never leaks);
//     nested lists (Back-button navigation) show metadata too.
//   §8 drag/resize — the #bb-modal dialog drags by its title bar and
//     resizes horizontally AND vertically (the shared Ad4Modal wiring).
//   §9 search — logged in, the search box is on /buttonboard in BOTH
//     nav modes (top-bar slot in top mode, hero in left mode); logged
//     out there is none; Manage still has none (v0.0.7 rule).
//   §7 open-full — the home Button Board section shows every button
//     by default (the 15th tile, Extra H, is visible — the harness
//     seeds 8 extra links so the board exceeds the 12/6 cut);
//     turning the Manage setting off collapses the extras into a
//     closed "Show all" control, and back on restores them.
//
// Usage: node frontend/tests/buttonboard-modal.test.mjs (from the project root)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT = 9996;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-buttonboard-modal-"));
fs.copyFileSync(path.join(ROOT, "backend/seed/admindash4.json"), path.join(DATA, "admindash4.json"));
{
  // Baseline: top nav, and the Button Board home section ON (its seed
  // default is homepage off — without this there is no home panel to
  // check §7 against). The open-full setting itself is left at its
  // shipped default (field absent = on, model.rs default_true).
  const d0 = JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
  d0.site.navbar_position = "top";
  const bb = d0.apps.find((a) => a.id === "buttonboard");
  if (bb) bb.visibility.homepage = true;
  // §7 needs a board bigger than the 12/6 cut to tell open-full ON
  // from OFF: the seed's Bookmarks list has only 7 top-level nodes
  // (and every Administrative top-level node is a folder, which the
  // home panel renders as no tile at all). Eight extra leaf links
  // make 15: the first 12 show when OFF, Extra F/G/H hide in the
  // closed "Show all" control, and all 15 show when ON.
  for (let i = 1; i <= 8; i++) {
    d0.tree.nodes.push({
      id: `extra${i}`,
      kind: "link",
      title: `Extra ${"ABCDEFGH"[i - 1]}`,
      url: `https://example.com/extra-${i}`,
      new_window: true,
      in_navbar: true,
      in_cards: true,
      children: [],
    });
  }
  fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d0));
}

let failures = [];
let passes = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (cond) passes += 1;
  else failures.push(name);
}

function startServer() {
  const p = spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
    stdio: "ignore",
  });
  currentServer = p;
  return p;
}

// v0.0.27 — stale-server guard. A harness killed mid-run (timeout,
// crash, pkill) orphans its server on this fixed port, and the next
// run would silently test THAT server's data — its sessions, its
// clones — instead of its own fresh DATA dir. (browser-v006 was
// bitten exactly this way: a stale server kept the first login's
// session across the "restart", so the second login found Log-out
// buttons instead of a form.) Refuse to start if the port already
// answers: kill the stale server first (ss -ltnp | grep <port>,
// then kill <pid>), then re-run. The process "exit" handler below
// is the other half: a node killed by timeout/pkill never runs its
// finally blocks, so the child is SIGKILLed synchronously on exit.
let currentServer = null;
process.on("exit", () => { try { currentServer?.kill("SIGKILL"); } catch {} });
async function assertPortFree() {
  try {
    const r = await fetch(`${BASE}/healthz`);
    if (r.ok) { console.error(`FAIL  stale server already listening on ${PORT} — kill it first, then re-run`); process.exit(1); }
  } catch { /* free */ }
}
await assertPortFree();
const server = startServer();
// The server needs ~1s to boot on a quiet machine; 3s covers a busy
// one (another worker's cargo build once made the 1500ms wait lose
// the race and the first goto failed — the harness then passed 25/25
// on the immediate re-run).
await new Promise((r) => setTimeout(r, 3000));
// This VM's agent runtime forces Puppeteer onto a sandboxed Chromium
// wrapper (PUPPETEER_EXECUTABLE_PATH) that launches only with
// pipe:true AND cannot reach 127.0.0.1 at all — the dev server is
// unreachable from it. Drop just that variable so Puppeteer uses
// its own cached Chrome (the same browser the other harnesses use
// outside this sandbox); on a machine without the wrapper set, this
// is a no-op.
if (process.env.PUPPETEER_EXECUTABLE_PATH?.includes("hatch-chromium-sandbox")) {
  delete process.env.PUPPETEER_EXECUTABLE_PATH;
}
// This VM's default puppeteer launch goes through the
// hatch-chromium-sandbox wrapper, whose Chromium has no network and
// cannot reach a localhost server (ERR_CONNECTION_REFUSED). The
// real Chrome binary from the puppeteer cache reaches it fine, so
// prefer it and fall back to the default launch elsewhere.
const REAL_CHROME = path.join(
  os.homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = fs.existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
const browser = await puppeteer.launch(launchOpts);
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const modalText = () =>
    page.evaluate(() => document.getElementById("bb-modal-body")?.innerText ?? "");
  const closeModal = () =>
    page.evaluate(() => {
      const m = document.getElementById("bb-modal");
      if (m?.open) m.close();
    });
  async function openFolder(title) {
    await page.click(`button[data-bb-open][data-bb-title="${title}"]`);
    await page.waitForFunction(
      () => document.getElementById("bb-modal")?.open,
      { timeout: 5000 },
    );
    await new Promise((r) => setTimeout(r, 200));
  }

  // --- §9 + §8, logged OUT: no search on /buttonboard; metadata rows
  // show title + url, a key for the secret — never the secret text.
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  check("logged out: no search box on /buttonboard", await page.evaluate(() => !document.querySelector("#q")));
  check("logged out: no search-index script on /buttonboard", await page.evaluate(() => !document.getElementById("search-index")));
  await openFolder("Storage");
  const storageAnon = await modalText();
  check("anon modal: TrueNAS row shows its URL", storageAnon.includes("https://truenas.lab.local"), JSON.stringify(storageAnon.slice(0, 400)));
  check("anon modal: TrueNAS row shows a key for its secret", storageAnon.includes("🔑"), JSON.stringify(storageAnon.slice(0, 400)));
  check("anon modal: secret text never leaks", !storageAnon.includes("admin / change-me"), JSON.stringify(storageAnon.slice(0, 400)));
  // Nested list via the folder row, then Back.
  await page.click('button[data-bb-open][data-bb-title="Monitoring"]');
  await new Promise((r) => setTimeout(r, 200));
  const nestedAnon = await modalText();
  check("anon nested: Grafana row shows its URL", nestedAnon.includes("https://grafana.lab.local"), JSON.stringify(nestedAnon.slice(0, 300)));
  await page.click("#bb-back");
  await new Promise((r) => setTimeout(r, 200));
  check("anon nested: Back returns to the Storage list", (await modalText()).includes("TrueNAS"));
  await closeModal();

  // --- Log in as admin.
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.click('button[type="submit"]'), page.waitForNavigation({ waitUntil: "networkidle0" })]);

  // --- §9, logged IN, top mode: search in the top-bar slot.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  check("logged in top: search box in the top-bar slot", await page.evaluate(() => !!document.querySelector("#topbar-search-slot #q")));
  check("logged in top: search-index script present", await page.evaluate(() => !!document.getElementById("search-index")));

  // --- §8, logged IN: comments + secret text in the rows.
  await openFolder("Ubuntu Stuff");
  const ubuntu = await modalText();
  check("admin modal: Ubuntu Homepage row shows its URL", ubuntu.includes("http://ubuntu.com"), JSON.stringify(ubuntu.slice(0, 400)));
  check("admin modal: Ubuntu Homepage row shows its comments", ubuntu.includes("This is some notes about thie thingyThis"), JSON.stringify(ubuntu.slice(0, 400)));
  await closeModal();
  await openFolder("Dioxus Framework");
  const dioxus = await modalText();
  check("admin modal: secret text shown when logged in", dioxus.includes("aministrator password1234"), JSON.stringify(dioxus.slice(0, 400)));
  await closeModal();

  // --- §8 drag: drag the modal by its title bar; position must move.
  await openFolder("Storage");
  const beforeDrag = await page.evaluate(() => {
    const r = document.getElementById("bb-modal").getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });
  const titleBox = await page.evaluate(() => {
    const r = document.getElementById("bb-modal-title").getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(titleBox.x, titleBox.y);
  await page.mouse.down();
  await page.mouse.move(titleBox.x + 120, titleBox.y + 60, { steps: 12 });
  await page.mouse.up();
  const afterDrag = await page.evaluate(() => {
    const r = document.getElementById("bb-modal").getBoundingClientRect();
    return { left: r.left, top: r.top };
  });
  check(
    "modal drag: title-bar drag moves the dialog",
    afterDrag.left - beforeDrag.left >= 50 && afterDrag.top - beforeDrag.top >= 30,
    `before=${JSON.stringify(beforeDrag)} after=${JSON.stringify(afterDrag)}`,
  );

  // --- §8 resize: the shared grip grows the dialog both ways.
  const gripPresent = await page.evaluate(() => !!document.querySelector("#bb-modal .ad4-resize-handle"));
  check("modal resize: shared resize grip is wired", gripPresent);
  if (gripPresent) {
    // Drag from the grip's OUTER (top-left) part: the inner ~16px
    // of the corner belongs to the browser's native resize grip
    // (it owns hit-testing there), so a drag started on the grip's
    // centre never reaches the shared JS handler — and the release
    // click lands on the dialog, which the backdrop-close closes.
    // The enlarged 28px grip (panels.css) is grabbable at its
    // top-left; a drag from there resizes and stays open.
    const gripBox = await page.evaluate(() => {
      const r = document.querySelector("#bb-modal .ad4-resize-handle").getBoundingClientRect();
      return { x: r.left + 4, y: r.top + 4 };
    });
    await page.mouse.move(gripBox.x, gripBox.y);
    await page.mouse.down();
    await page.mouse.move(gripBox.x + 150, gripBox.y + 90, { steps: 12 });
    await page.mouse.up();
    const afterResize = await page.evaluate(() => {
      const r = document.getElementById("bb-modal").getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    check(
      "modal resize: horizontal drag grows the width",
      afterResize.width - beforeDrag.width >= 50,
      `before w=${beforeDrag.width.toFixed(0)} after w=${afterResize.width.toFixed(0)}`,
    );
    check(
      "modal resize: vertical drag grows the height",
      afterResize.height - beforeDrag.height >= 30,
      `before h=${beforeDrag.height.toFixed(0)} after h=${afterResize.height.toFixed(0)}`,
    );
  }
  await closeModal();

  // --- §9, logged IN, left mode: search in the hero, no live top bar.
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "left"));
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  check("logged in left: search box in the hero", await page.evaluate(() => !!document.querySelector("#hero-search-home #q")));
  check("logged in left: no live top bar", await page.evaluate(() => !document.querySelector("header.topbar")));
  await page.evaluate(() => localStorage.setItem("ad4_nav_position", "top"));

  // --- §7 + v0.0.7: Manage has no top search; the setting is on.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  check("Manage: no search box (v0.0.7 rule holds)", await page.evaluate(() => !document.querySelector("#q")));
  check(
    "Manage: Open-full checkbox present and checked by default",
    await page.evaluate(() => {
      const el = document.querySelector('input[name="buttonboard_open_full_default"]');
      return !!el && el.checked;
    }),
  );

  // Home tiles: "visible" means actually painted. Closed
  // <details> content keeps layout boxes (offsetParent and
  // getClientRects still report it), so only checkVisibility()
  // tells hidden from shown — measured on a bare <details> in
  // this Chromium (see pages.rs home_buttonboard_panel).
  const homeTiles = async () =>
    page.evaluate(() =>
      [...document.querySelectorAll("#panel-buttonboard .bb-btn-label")]
        .filter((el) => el.checkVisibility())
        .map((el) => el.textContent.trim()),
    );
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const tilesOn = await homeTiles();
  check("home open-full ON: Extra H (15th tile) is visible", tilesOn.includes("Extra H"), JSON.stringify(tilesOn));

  // Turn the setting OFF via the real Site form post, reload, re-check.
  async function setOpenFull(on) {
    await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
    await page.evaluate((wantOn) => {
      const form = document.getElementById("manage-site-form");
      const fd = new FormData(form);
      if (wantOn) fd.set("buttonboard_open_full_default", "1");
      else fd.delete("buttonboard_open_full_default");
      return fetch("/admin/site", { method: "POST", body: new URLSearchParams(fd) });
    }, on);
    await new Promise((r) => setTimeout(r, 500));
  }
  await setOpenFull(false);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const tilesOff = await homeTiles();
  const detailsClosed = await page.evaluate(() => {
    const d = document.querySelector("details.bb-home-more");
    return !!d && !d.open;
  });
  check("home open-full OFF: Extra H is hidden", !tilesOff.includes("Extra H"), JSON.stringify(tilesOff));
  check("home open-full OFF: extras sit in a closed Show-all control", detailsClosed);
  check(
    "home open-full OFF: the control names the hidden count",
    await page.evaluate(() => (document.querySelector("details.bb-home-more summary")?.textContent ?? "").includes("more")),
  );

  // And back ON again: the tile returns.
  await setOpenFull(true);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const tilesBackOn = await homeTiles();
  check("home open-full back ON: Extra H is visible again", tilesBackOn.includes("Extra H"), JSON.stringify(tilesBackOn));
} finally {
  await browser.close();
  server.kill();
}

console.log(`\n${passes} passed, ${failures.length} failed${failures.length ? ": " + failures.join("; ") : ""}`);
process.exit(failures.length ? 1 : 0);
