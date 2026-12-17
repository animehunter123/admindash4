
// admindash4 v0.0.45 — the feature suite, driven through the
// real UI in headless Chromium:
//   A. Visibility is a 2x2 grid (place x audience): the Manage
//      Pages & sections table and the navbar eye modal render
//      the SAME four checkboxes per app; the homepage slot is
//      per-audience (anon off, user on -> anon loses the panel,
//      the logged-in home keeps it).
//   B. Graying (v0.0.49 rule, superseding the v0.0.45 rule
//      this suite was written for): a navbar row is grayed ⟺
//      BOTH logged-out boxes are off; logged-in boxes no longer
//      affect graying (see the section-B comment for the
//      re-derived assertions).
//   C. The homepage Button Board is the FULL boards grouped per
//      tree: admin sees Bookmarks + Administrative with edit
//      pencils and folder drill-in; anon sees the public trees
//      only — the Administrative data is not in the page at all.
//   D. The per-browser Button Board toggle (localStorage
//      ad4_bb_local): with Manage homepage OFF for anon but the
//      navbar slot on, the section is rendered hidden; the
//      toggle shows it, the choice survives reloads, and the
//      Manage settings in the data file never change.
//   E. The visitor help button: anon homepage only, conic ring
//      on hover, modal with H1/H2/paragraph/H3 + the usage
//      video; Japanese strings under a ja Accept-Language.
//   F. New-node icon defaults: folder creates start with the
//      folder icon, URL creates with none; switching Type
//      follows until a manual pick; created nodes land in the
//      data with the folder icon / an empty icon respectively.
// Run: node frontend/tests/v045-features-browser.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v045-"));
const PORT = 12000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Pre-seed: the shipped seed (schema 11, old single `homepage`
// flag) with the Button Board homepage switched on, so the run
// also exercises the real migration chain up to v27. NOTE: the
// historical v11->v12 step forces the board's navbar_anon OFF
// (the v0.0.23 rule "Button Board stays out of the navbar until
// login"), whatever the file says — section D turns it back on
// through Manage, as an admin would. The 0-byte usage-video
// placeholder sits in the data dir exactly as it does in the
// repo's data/ folder.
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  for (const a of seed.apps) {
    if (a.id === "buttonboard") a.visibility = { homepage: true, navbar_anon: true, navbar_logged_in: true };
  }
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed));
  writeFileSync(join(DATA, "usage-video.mp4"), "");
}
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
const dataFile = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
// The Manage apps form's submit navigates (303 back to the
// Manage page); a fixed sleep raced that redirect chain — the
// follow-up goto() then aborted with ERR_ABORTED whenever the
// server was slow. Wait for the navigation + network to settle
// instead (the persistence assertions read the data file after).
async function submitAppsForm(page) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 15000 }).catch(() => {}),
    page.click('#manage-apps-form button[type="submit"]'),
  ]);
  await page.waitForNetworkIdle({ timeout: 10000 }).catch(() => {});
  await sleep(300);
}
const appVis = (id) => dataFile().apps.find((a) => a.id === id)?.visibility;
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
async function login(page, user, pass) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', user);
  await page.type('input[name="password"]', pass);
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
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
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);

  const adminCtx = await browser.createBrowserContext();
  const admin = await adminCtx.newPage();
  await admin.setViewport({ width: 1600, height: 1000 });
  await login(admin, "admin", "admin");
  const anonCtx = await browser.createBrowserContext();
  const anon = await anonCtx.newPage();
  await anon.setViewport({ width: 1600, height: 1000 });
  await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  // ---------- A. the 2x2 grid in Manage + per-audience homepage ----------
  await admin.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const gridNames = await admin.evaluate(() =>
    ["vis_board_homepage_anon", "vis_board_homepage_user", "vis_board_navbar_anon", "vis_board_navbar_user"]
      .map((n) => !!document.querySelector(`#manage-apps-form input[name="${n}"]`)));
  check("A: Manage renders the 2x2 grid for an app (4 named boxes)", gridNames.every(Boolean), JSON.stringify(gridNames));
  await admin.evaluate(() => {
    const box = document.querySelector('#manage-apps-form input[name="vis_board_homepage_anon"]');
    box.checked = false;
    box.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await submitAppsForm(admin);
  check("A: unchecking homepage_anon persists (homepage_user untouched)",
    appVis("board")?.homepage_anon === false && appVis("board")?.homepage_user === true,
    JSON.stringify(appVis("board")));
  await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("A: anon home loses the board panel", await anon.evaluate(() => !document.querySelector("#panel-board")));
  await admin.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("A: logged-in home keeps the board panel", await admin.evaluate(() => !!document.querySelector("#panel-board")));

  // The eye modal renders the SAME grid.
  await admin.evaluate(() => {
    document.querySelector('.side-apps [data-nav-app="kanban"] .nav-vis, .side-apps .nav-vis')?.click();
  });
  await admin.waitForFunction(() => !!document.querySelector('#modal-body form input[name="vis_homepage_anon"]'), { timeout: 5000 });
  const eyeNames = await admin.evaluate(() =>
    ["vis_homepage_anon", "vis_homepage_user", "vis_navbar_anon", "vis_navbar_user"]
      .map((n) => !!document.querySelector(`#modal-body form input[name="${n}"]`)));
  check("A: the eye modal renders the same 2x2 grid", eyeNames.every(Boolean), JSON.stringify(eyeNames));
  await admin.evaluate(() => document.getElementById("modal")?.close());
  await sleep(300);

  // ---------- B. graying: v0.0.49 rule (both logged-out boxes off) ----------
  // v0.0.49 RULE CHANGE (supersedes the v0.0.45 all-four-off
  // truth table this section asserted before): grayed ⟺ BOTH
  // logged-out boxes off (homepage_anon AND navbar_anon); the
  // logged-in boxes no longer affect graying. Assertions below
  // are re-derived from that truth table — the all-off case
  // still grays, but a logged-in box alone no longer un-grays.
  await admin.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await admin.evaluate(() => {
    for (const n of ["vis_kanban_homepage_anon", "vis_kanban_homepage_user", "vis_kanban_navbar_anon", "vis_kanban_navbar_user"]) {
      const box = document.querySelector(`#manage-apps-form input[name="${n}"]`);
      box.checked = false;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await submitAppsForm(admin);
  await admin.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const gray = await admin.evaluate(() => {
    const k = document.querySelector('.side-apps a[href="/kanban"]');
    const w = document.querySelector('.side-apps a[href="/widgets"]');
    return { kanban: k?.className ?? "", widgets: w?.className ?? "", kanbanThere: !!k };
  });
  check("B: all-off kanban row is present for the admin and GRAYED",
    gray.kanbanThere && /nav-hidden/.test(gray.kanban), JSON.stringify(gray));
  check("B: widgets (homepage_anon on) is NOT grayed",
    !/nav-hidden/.test(gray.widgets), JSON.stringify(gray));
  // A LOGGED-IN box back on alone -> STILL grayed under the
  // v0.0.49 rule (both logged-out boxes are still off). This
  // assertion replaces the v0.0.45 one ("one box back on ->
  // normal color"), which the rule change deliberately breaks.
  await admin.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await admin.evaluate(() => {
    const box = document.querySelector('#manage-apps-form input[name="vis_kanban_navbar_user"]');
    box.checked = true;
    box.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await submitAppsForm(admin);
  await admin.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const stillGray = await admin.evaluate(() =>
    document.querySelector('.side-apps a[href="/kanban"]')?.className ?? "");
  check("B: logged-in box back on alone -> STILL grayed [v0.0.49 rule]", /nav-hidden/.test(stillGray), stillGray);
  // A LOGGED-OUT box back on -> normal color again.
  await admin.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await admin.evaluate(() => {
    const box = document.querySelector('#manage-apps-form input[name="vis_kanban_homepage_anon"]');
    box.checked = true;
    box.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await submitAppsForm(admin);
  await admin.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const ungray = await admin.evaluate(() =>
    document.querySelector('.side-apps a[href="/kanban"]')?.className ?? "");
  check("B: logged-out box back on -> kanban row normal color", !/nav-hidden/.test(ungray), ungray);

  // ---------- C. homepage Button Board = one board (v0.0.70:
  // only Bookmarks when DEFAULT_SITE_BOARD is unset; every
  // board grouped per tree on the /buttonboard page) ----------
  const cAdmin = await admin.evaluate(() => {
    const panel = document.querySelector("#panel-buttonboard");
    const sections = [...document.querySelectorAll("#panel-buttonboard [data-bb-section]")].map((s) => s.dataset.bbSection);
    return {
      panel: !!panel,
      hidden: panel?.hidden ?? null,
      sections,
      adminTiles: document.querySelectorAll('#panel-buttonboard [data-bb-section="admin"] .bb-btn').length,
      pencils: document.querySelectorAll("#panel-buttonboard .bb-edit").length,
      openFullLink: !!document.querySelector('#panel-buttonboard a[href="/buttonboard"]'),
    };
  });
  check("C: admin home shows the buttonboard panel with ONLY Bookmarks (v0.0.70)",
    cAdmin.panel && JSON.stringify(cAdmin.sections) === JSON.stringify(["bookmarks"]), JSON.stringify(cAdmin));
  check("C: home Bookmarks section has edit pencils (full perms mode)",
    cAdmin.pencils > 0, JSON.stringify(cAdmin));
  check("C: no 'Open full board' link in the panel anymore", !cAdmin.openFullLink);
  // Folder drill-in from the homepage panel (the Virtualization
  // folder, whose child "Proxmox" the assertion names).
  await admin.evaluate(() => {
    const tile = [...document.querySelectorAll('#panel-buttonboard [data-bb-open]')]
      .find((b) => b.textContent.includes("Virtualization"));
    tile?.click();
  });
  await sleep(700);
  const drill = await admin.evaluate(() => {
    const m = document.querySelector("#panel-buttonboard #bb-modal");
    return { open: !!m?.open, body: m?.textContent ?? "" };
  });
  check("C: folder tile drills in (modal opens with children)",
    drill.open && drill.body.includes("Proxmox"), JSON.stringify(drill).slice(0, 160));
  await admin.evaluate(() => document.querySelector("#panel-buttonboard #bb-modal")?.close());

  await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const cAnon = await anon.evaluate(() => ({
    sections: [...document.querySelectorAll("#panel-buttonboard [data-bb-section]")].map((s) => s.dataset.bbSection),
    pencils: document.querySelectorAll("#panel-buttonboard .bb-edit").length,
  }));
  const anonHtml = await anon.content();
  check("C: anon home shows the public trees only",
    cAnon.sections.includes("bookmarks") && !cAnon.sections.includes("admin"), JSON.stringify(cAnon));
  check("C: anon gets NO Administrative data in the page at all",
    !anonHtml.includes("Dioxus Framework") && !anonHtml.includes("NaviButton"));
  check("C: anon tiles are read-only (no pencils)", cAnon.pencils === 0);

  // ---------- D. the per-browser toggle ----------
  // Manage: homepage OFF for anon; the navbar slot ON (the
  // migration chain turned it off — see the pre-seed note — so
  // D switches it back on here, through the real form).
  await admin.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await admin.evaluate(() => {
    const home = document.querySelector('#manage-apps-form input[name="vis_buttonboard_homepage_anon"]');
    home.checked = false;
    home.dispatchEvent(new Event("change", { bubbles: true }));
    const nav = document.querySelector('#manage-apps-form input[name="vis_buttonboard_navbar_anon"]');
    nav.checked = true;
    nav.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await submitAppsForm(admin);
  const visBefore = JSON.stringify(appVis("buttonboard"));
  const anon2Ctx = await browser.createBrowserContext();
  const anon2 = await anon2Ctx.newPage();
  await anon2.setViewport({ width: 1600, height: 1000 });
  await anon2.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const d0 = await anon2.evaluate(() => {
    const s = document.querySelector("#panel-buttonboard");
    return { rendered: !!s, hidden: s?.hidden ?? null, ls: localStorage.getItem("ad4_bb_local") };
  });
  check("D: Manage off -> section rendered but hidden, no local override yet",
    d0.rendered && d0.hidden === true && d0.ls === null, JSON.stringify(d0));
  await anon2.click(".side-bb-toggle");
  await sleep(300);
  const d1 = await anon2.evaluate(() => ({
    visible: document.querySelector("#panel-buttonboard")?.checkVisibility() ?? false,
    pressed: document.querySelector(".side-bb-toggle")?.getAttribute("aria-pressed"),
    ls: localStorage.getItem("ad4_bb_local"),
    tiles: document.querySelectorAll('#panel-buttonboard [data-bb-section="bookmarks"] .bb-btn').length,
  }));
  check("D: toggle shows the full boards (public trees), pressed state on",
    d1.visible && d1.pressed === "true" && d1.ls === "1" && d1.tiles > 0, JSON.stringify(d1));
  await anon2.reload({ waitUntil: "networkidle0" });
  const d2 = await anon2.evaluate(() => document.querySelector("#panel-buttonboard")?.checkVisibility() ?? false);
  check("D: the local choice survives a reload (still shown)", d2 === true);
  await anon2.click(".side-bb-toggle");
  await sleep(300);
  await anon2.reload({ waitUntil: "networkidle0" });
  const d3 = await anon2.evaluate(() => ({
    visible: document.querySelector("#panel-buttonboard")?.checkVisibility() ?? false,
    ls: localStorage.getItem("ad4_bb_local"),
  }));
  check("D: toggling off also survives a reload", d3.visible === false && d3.ls === "0", JSON.stringify(d3));
  check("D: Manage settings in the data file never changed",
    JSON.stringify(appVis("buttonboard")) === visBefore,
    `before=${visBefore} after=${JSON.stringify(appVis("buttonboard"))}`);

  // ---------- E. visitor help ----------
  await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("E: anon homepage has the floating help button",
    await anon.evaluate(() => !!document.querySelector(".help-fab")));
  check("E: admin homepage does NOT",
    await admin.evaluate(() => !document.querySelector(".help-fab")));
  await anon.hover(".help-fab");
  await sleep(450);
  const conic = await anon.evaluate(() => {
    // v0.0.49 (item 4, stale guard updated): the conic/halo ring
    // is GONE — hover is a plain solid accent fill and there is
    // no .help-fab-halo element at all.
    const fab = document.querySelector(".help-fab");
    const cs = getComputedStyle(fab);
    return { halo: !!document.querySelector(".help-fab-halo"), bg: cs.backgroundColor, anim: cs.animationName };
  });
  check("E: hover is a plain solid fill, no halo/conic (v0.0.49)",
    conic.halo === false && conic.anim === "none" && conic.bg !== "rgba(0, 0, 0, 0)" && conic.bg !== "transparent", JSON.stringify(conic));
  await anon.click(".help-fab");
  await sleep(400);
  const help = await anon.evaluate(() => {
    const m = document.querySelector("#help-modal");
    return {
      open: !!m?.open,
      h1: m?.querySelector("h1")?.textContent ?? "",
      h2: m?.querySelector("h2")?.textContent ?? "",
      h3: m?.querySelector("h3")?.textContent ?? "",
      video: m?.querySelector("video")?.getAttribute("src") ?? "",
    };
  });
  check("E: click opens the modal with H1/H2/H3 + the usage video",
    help.open && help.h1 === "Welcome to admindash4" && help.h2.length > 0 &&
    help.h3 === "Watch: using the dashboard" && help.video.endsWith("/usage-video.mp4"),
    JSON.stringify(help));
  const videoRes = await fetch(`${BASE}/usage-video.mp4`);
  check("E: /usage-video.mp4 serves the 0-byte placeholder cleanly",
    videoRes.status === 200 && (await videoRes.arrayBuffer()).byteLength === 0, `status=${videoRes.status}`);
  const jaCtx = await browser.createBrowserContext();
  const ja = await jaCtx.newPage();
  await ja.setExtraHTTPHeaders({ "Accept-Language": "ja" });
  await ja.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await ja.click(".help-fab");
  await sleep(400);
  const jaHelp = await ja.evaluate(() => ({
    h1: document.querySelector("#help-modal h1")?.textContent ?? "",
    h3: document.querySelector("#help-modal h3")?.textContent ?? "",
  }));
  check("E: ja locale renders the Japanese help strings",
    jaHelp.h1 === "admindash4 へようこそ" && jaHelp.h3 === "動画:ダッシュボードの使い方", JSON.stringify(jaHelp));

  // ---------- F. new-node icon defaults ----------
  await admin.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const waitKindForm = () => admin.waitForFunction(
    () => !!document.querySelector('#modal-body form select[name="kind"]'), { timeout: 5000 });
  // Top-level create (the tree header's +): Folder is the
  // default type, so the folder icon must be preselected. (A
  // ROW's + would default to the row's own placement instead —
  // the header button is the top-level create.)
  await admin.evaluate(() => {
    document.querySelector('details[data-tree-id="bookmarks"] > summary .nav-add')?.click();
  });
  await waitKindForm();
  await sleep(400);
  const f1 = await admin.evaluate(() => ({
    kind: document.querySelector('#modal-body select[name="kind"]')?.value,
    icon: document.querySelector("#icon-field")?.value,
    selected: document.querySelector('.icon-picker-item[data-icon="folder"]')?.classList.contains("selected"),
  }));
  check("F: top-level (folder) create preselects the folder icon",
    f1.kind === "folder" && f1.icon === "folder" && f1.selected === true, JSON.stringify(f1));
  await admin.select('#modal-body select[name="kind"]', "link");
  await sleep(200);
  const f2 = await admin.evaluate(() => document.querySelector("#icon-field")?.value);
  check("F: switching Type to URL clears the icon default (none)", f2 === "", `icon=${f2}`);
  await admin.select('#modal-body select[name="kind"]', "folder");
  await sleep(200);
  check("F: switching back to Folder restores the folder icon",
    (await admin.evaluate(() => document.querySelector("#icon-field")?.value)) === "folder");
  // A manual pick must survive Type switches (the dirty flag).
  await admin.evaluate(() => {
    document.querySelector('.icon-picker-item[data-icon="star"]')?.click();
  });
  await sleep(200);
  await admin.select('#modal-body select[name="kind"]', "link");
  await sleep(200);
  check("F: a manual icon pick is NOT overridden by Type switches",
    (await admin.evaluate(() => document.querySelector("#icon-field")?.value)) === "star");
  await admin.evaluate(() => document.getElementById("modal")?.close());
  await sleep(300);
  // Nested create (inside the Virtualization folder): URL is the
  // default type -> NO icon.
  await admin.evaluate(() => {
    const li = [...document.querySelectorAll(".side-nav li.tree-node")].find((x) => x.dataset.nodeTitle === "Virtualization");
    li?.querySelector(".nav-add")?.click();
  });
  await waitKindForm();
  await sleep(400);
  const f3 = await admin.evaluate(() => ({
    kind: document.querySelector('#modal-body select[name="kind"]')?.value,
    icon: document.querySelector("#icon-field")?.value,
  }));
  check("F: nested (URL) create starts with NO icon",
    f3.kind === "link" && f3.icon === "", JSON.stringify(f3));
  // Create the URL node for real; it must land with an empty icon.
  await admin.type('#modal-body input[name="title"]', "ZZ LINK NODE");
  await admin.type('#modal-body input[name="url"]', "https://zz.example/");
  await admin.click('#modal-body form button[type="submit"]');
  await sleep(900);
  const findNode = (nodes, title) => {
    for (const n of nodes ?? []) {
      if (n.title === title) return n;
      const hit = findNode(n.children, title);
      if (hit) return hit;
    }
    return null;
  };
  const linkNode = findNode(dataFile().tree.nodes, "ZZ LINK NODE");
  check("F: the created URL node lands with an empty icon",
    !!linkNode && !linkNode.icon, JSON.stringify(linkNode?.icon ?? null));
  // And a folder created for real lands with the folder icon.
  await admin.evaluate(() => {
    document.querySelector('details[data-tree-id="bookmarks"] > summary .nav-add')?.click();
  });
  await waitKindForm();
  await sleep(400);
  await admin.type('#modal-body input[name="title"]', "ZZ FOLDER NODE");
  await admin.click('#modal-body form button[type="submit"]');
  await sleep(900);
  const folderNode = findNode(dataFile().tree.nodes, "ZZ FOLDER NODE");
  check("F: the created folder node lands with the folder icon",
    folderNode?.icon === "folder", JSON.stringify(folderNode?.icon ?? null));
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(400);
}
console.log(failures === 0 ? "v045-features-browser: all passed" : `v045-features-browser: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


