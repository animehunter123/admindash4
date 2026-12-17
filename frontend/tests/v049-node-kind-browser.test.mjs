
// admindash4 v0.0.49 (item 7) — Folder/URL kind integrity,
// driven through the REAL UI in headless Chromium at every
// editor entry point. The shared node editor renders in two
// server-side forms (admin.rs `node_form` — used by the navbar
// +, the topbar flyout +, the ButtonBoard pencils and the
// Manage tree editor — and bookmarks.rs `node_form` for My
// Bookmarks); both render the shared icon picker, whose
// type→picker sync (app.ts `initIconPicker`) and hidden
// `icon_manual` signal are what this suite exercises:
//
//   * create/edit Type=Folder, picker untouched -> stored
//     icon "folder", no url.
//   * create/edit Type=URL, picker untouched -> stored icon
//     EMPTY, url = the entered link.
//   * switching Type in the OPEN modal moves the picker
//     selection immediately (folder <-> none), at every
//     entry point — including EDIT modals (pre-v0.0.49 the
//     sync was create-only, so edit modals never moved).
//   * a manual icon pick AFTER a type switch is respected
//     (stored verbatim) for URLs and folders alike.
//
// Run: node frontend/tests/v049-node-kind-browser.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

async function startServer(topMode) {
  const DATA = mkdtempSync(join(tmpdir(), "ad4-v049kind-"));
  if (topMode) {
    copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
    const d0 = JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
    d0.site.navbar_position = "top";
    d0.site.navbar_position_user = "top";
    writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d0));
  }
  const PORT = 10000 + Math.floor(Math.random() * 900);
  const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
  const BASE = `http://127.0.0.1:${PORT}`;
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return { server, BASE, DATA }; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
async function login(page, BASE) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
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
function findNode(nodes, title) {
  for (const n of nodes || []) {
    if (n.title === title) return n;
    const r = findNode(n.children, title);
    if (r) return r;
  }
  return null;
}
// Poll the data file until `pred(node)` holds (up to ~6 s) —
// a fixed sleep after a modal submit races the POST + file
// write under load, which made an early run of this suite read
// the pre-save node. Returns the last node seen either way, so
// the caller's check still reports the real stored state.
async function waitStored(readData, title, pred) {
  let n = null;
  for (let i = 0; i < 30; i++) {
    n = findNode(readData().tree.nodes, title);
    if (n && pred(n)) return n;
    await sleep(200);
  }
  return n;
}

let browser;
try {
  browser = await puppeteer.launch(launchOpts);

  // ================= LEFT mode: +, edit, ButtonBoard, Manage, My Bookmarks
  {
    const { server, BASE, DATA } = await startServer(false);
    const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900 });
      await login(page, BASE);
      // Wait for the modal's node form — when `title` is given,
      // wait until the form is THE edit form for that node (its
      // title field prefilled), so a stale previous modal can
      // never satisfy the wait (that race bit an early run of
      // this suite: the pencil-edit assertions read the closing
      // create form and the real edit form was submitted
      // untouched).
      const waitForm = async (title) => {
        await page.waitForFunction((t) => {
          const f = document.querySelector('#modal-body form select[name="kind"]');
          if (!f) return false;
          if (!t) return true;
          // v0.0.50: the title alone is not proof — the just-
          // submitted CREATE form (same title) lingers in
          // #modal-body until the edit swap lands, and acting on
          // it submits the wrong form (the swap then replaces it
          // mid-flow). An EDIT form posts to /admin/nodes/<id>;
          // a create form posts to /admin/nodes. Require the id.
          const post = document.querySelector("#modal-body form[data-node-form]")?.getAttribute("hx-post") ?? "";
          return document.querySelector('#modal-body form input[name="title"]')?.value === t
            && /\/admin\/nodes\/[^/?]+/.test(post);
        }, { timeout: 6000 }, title ?? null);
        await sleep(450);
      };
      const iconField = () => page.evaluate(() => document.querySelector("#modal-body #icon-field")?.value);
      const manualField = () => page.evaluate(() => document.querySelector("#modal-body #icon-manual-field")?.value);
      const submit = async () => {
        await page.evaluate(() => document.querySelector("#modal-body form")?.requestSubmit());
        await sleep(600);
        // v0.0.72 (item 2): an EDIT that changes the Type now
        // warns first — confirm it to complete the save this
        // harness is measuring (creates never warn).
        await page.evaluate(() => {
          const d = document.querySelector("#confirm-modal");
          if (d?.open) document.querySelector("#confirm-ok")?.click();
        });
        await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 8000 }).catch(() => {});
        await sleep(700);
      };

      // -- 1. left + : Folder create, picker untouched ---------
      await page.evaluate(() => document.querySelector('details[data-tree-id="bookmarks"] > summary .nav-add')?.click());
      await waitForm();
      check("left+: folder create starts with picker on 'folder', manual=0",
        (await iconField()) === "folder" && (await manualField()) === "0");
      await page.type('#modal-body input[name="title"]', "K49 Folder");
      await submit();
      let n = await waitStored(readData, "K49 Folder", (x) => x.icon === "folder" && !x.url);
      check("left+: stored folder has icon 'folder' and NO url", n?.icon === "folder" && !n?.url, JSON.stringify(n));

      // -- 2. left + : switch to URL in the OPEN modal ---------
      await page.evaluate(() => document.querySelector('details[data-tree-id="bookmarks"] > summary .nav-add')?.click());
      await waitForm();
      await page.select('#modal-body select[name="kind"]', "link");
      await sleep(250);
      check("left+: switching Type to URL moves the picker to none IMMEDIATELY", (await iconField()) === "");
      check("left+: the sync does NOT set the manual signal", (await manualField()) === "0");
      await page.type('#modal-body input[name="title"]', "K49 Link");
      await page.type('#modal-body input[name="url"]', "https://k49.example/");
      await submit();
      n = await waitStored(readData, "K49 Link", (x) => !x.icon && x.url === "https://k49.example/");
      check("left+: stored URL node has NO icon and the entered url", !!n && !n.icon && n.url === "https://k49.example/", JSON.stringify(n));

      // -- 3. EDIT via the sidebar pencil: URL -> Folder -------
      // v0.0.51: wait for the nav refresh to land the new row
      // before clicking its pencil — the refresh fetch takes
      // ~1 s, and clicking into a not-yet-refreshed nav was a
      // silent no-op that starved waitForm (timing race, the
      // row does appear; this only synchronises the click).
      await page.waitForFunction(() =>
        [...document.querySelectorAll(".side-nav li.tree-node")].some((x) => x.dataset.nodeTitle === "K49 Link"),
      { timeout: 8000 });
      await page.evaluate(() => {
        const li = [...document.querySelectorAll(".side-nav li.tree-node")].find((x) => x.dataset.nodeTitle === "K49 Link");
        li?.querySelector(".nav-edit")?.click();
      });
      await waitForm("K49 Link");
      const e0 = await page.evaluate(() => ({
        kind: document.querySelector('#modal-body select[name="kind"]')?.value,
        icon: document.querySelector("#modal-body #icon-field")?.value,
      }));
      check("edit (pencil): opens as URL with no icon", e0.kind === "link" && e0.icon === "", JSON.stringify(e0));
      await page.select('#modal-body select[name="kind"]', "folder");
      await sleep(250);
      check("edit (pencil): switching Type to Folder moves the picker to 'folder' IMMEDIATELY", (await iconField()) === "folder");
      await submit();
      n = await waitStored(readData, "K49 Link", (x) => x.icon === "folder" && !x.url);
      check("edit (pencil): stored node is now a folder — icon 'folder', url CLEARED", n?.icon === "folder" && !n?.url, JSON.stringify(n));

      // -- 4. EDIT via the ButtonBoard pencil: Folder -> URL + manual pick
      await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
      await sleep(400);
      const tileClicked = await page.evaluate((id) => {
        const b = document.querySelector(`.bb-btn-wrap[data-bb-tile="${id}"] .bb-edit`);
        if (!b) return false;
        b.click();
        return true;
      }, n.id);
      check("buttonboard: tile edit pencil found", tileClicked);
      await waitForm("K49 Link");
      await page.select('#modal-body select[name="kind"]', "link");
      await sleep(250);
      check("buttonboard edit: switching Type to URL moves the picker to none IMMEDIATELY", (await iconField()) === "");
      await page.evaluate(() => document.querySelector('#modal-body .icon-picker-item[data-icon="star"]')?.click());
      await sleep(250);
      check("buttonboard edit: manual pick after the switch sets icon_manual=1", (await manualField()) === "1" && (await iconField()) === "star");
      await page.evaluate(() => { document.querySelector('#modal-body input[name="url"]').value = "https://k49-back.example/"; });
      await submit();
      n = await waitStored(readData, "K49 Link", (x) => x.icon === "star" && x.url === "https://k49-back.example/");
      check("buttonboard edit: stored URL node keeps the MANUAL icon 'star' + the url",
        n?.icon === "star" && n.url === "https://k49-back.example/", JSON.stringify(n));
      // ButtonBoard renders the same node consistently (star icon tile).
      await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
      await sleep(400);
      const bbIcon = await page.evaluate((id) => document.querySelector(`.bb-btn-wrap[data-bb-tile="${id}"] use`)?.getAttribute("href") ?? "", n.id);
      check("buttonboard: the board renders the stored 'star' icon for the node", bbIcon.endsWith("#star"), bbIcon);

      // -- 5. EDIT via Manage tree editor: URL -> Folder -------
      await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
      const manageClicked = await page.evaluate((id) => {
        const b = document.querySelector(`#manage-tree li[data-id="${id}"] .actions button[hx-get*="/edit"]`);
        if (!b) return false;
        b.click();
        return true;
      }, n.id);
      check("manage: tree row edit button found", manageClicked);
      await waitForm("K49 Link");
      await page.select('#modal-body select[name="kind"]', "folder");
      await sleep(250);
      check("manage edit: switching Type to Folder moves the picker to 'folder' IMMEDIATELY", (await iconField()) === "folder");
      await submit();
      n = await waitStored(readData, "K49 Link", (x) => x.icon === "folder" && !x.url);
      check("manage edit: stored node is a folder again — icon 'folder', url CLEARED", n?.icon === "folder" && !n?.url, JSON.stringify(n));

      // -- 6. My Bookmarks create (bookmarks.rs form) ----------
      await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
      await page.evaluate(() => {
        const d = document.querySelector('details[data-tree-id="my-bookmarks"]');
        if (d) d.open = true;
        d?.querySelector(".nav-add")?.click();
      });
      await waitForm();
      const mb0 = await page.evaluate(() => ({
        kind: document.querySelector('#modal-body select[name="kind"]')?.value,
        icon: document.querySelector("#modal-body #icon-field")?.value,
      }));
      check("my-bookmarks: top-level create defaults to Folder + folder icon", mb0.kind === "folder" && mb0.icon === "folder", JSON.stringify(mb0));
      await page.select('#modal-body select[name="kind"]', "link");
      await sleep(250);
      check("my-bookmarks: switching Type to URL moves the picker to none IMMEDIATELY", (await iconField()) === "");
      await page.type('#modal-body input[name="title"]', "K49 Mine");
      await page.type('#modal-body input[name="url"]', "k49mine.example/");
      await page.evaluate(() => document.querySelector("#modal-body form")?.requestSubmit());
      await sleep(1200);
      const lists = readData().admin_bookmarks.lists ?? [];
      const mine = lists.flatMap((l) => l.nodes ?? []).find((x) => x.title === "K49 Mine");
      check("my-bookmarks: stored URL node has NO icon and the (normalised) url",
        !!mine && !mine.icon && mine.url === "https://k49mine.example/", JSON.stringify(mine));
      await page.close();
    } finally {
      server.kill("SIGTERM");
      await sleep(300);
    }
  }

  // ================= TOP mode: flyout trigger + =================
  {
    const { server, BASE, DATA } = await startServer(true);
    const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1920, height: 1080 });
      await login(page, BASE);
      check("top: server-rendered top mode", await page.evaluate(() => document.body.classList.contains("nav-top")));
      // Hover the Bookmarks trigger so its action strip opens,
      // then click the strip's + (the v048 pattern).
      const pt = await page.evaluate(() => {
        const row = document.querySelector('.topnav-root[data-nav-section="bookmarks"] > .tree-row');
        if (!row) return null;
        const r = row.getBoundingClientRect();
        return { x: r.left + 30, y: r.top + r.height / 2 };
      });
      await page.mouse.move(pt.x, pt.y, { steps: 4 });
      await sleep(800);
      const clicked = await page.evaluate(() => {
        const b = document.querySelector(".topnav-actions.open .nav-add");
        if (!b) return false;
        b.click();
        return true;
      });
      check("top flyout: trigger strip + clicked", clicked);
      await page.waitForFunction(() => !!document.querySelector('#modal-body form select[name="kind"]'), { timeout: 6000 });
      await sleep(450);
      const iconField = () => page.evaluate(() => document.querySelector("#modal-body #icon-field")?.value);
      check("top flyout+: folder create starts with picker on 'folder'", (await iconField()) === "folder");
      await page.select('#modal-body select[name="kind"]', "link");
      await sleep(250);
      check("top flyout+: switching Type to URL moves the picker to none IMMEDIATELY", (await iconField()) === "");
      await page.type('#modal-body input[name="title"]', "K49 Top Link");
      await page.type('#modal-body input[name="url"]', "https://k49top.example/");
      await page.evaluate(() => document.querySelector("#modal-body form")?.requestSubmit());
      await sleep(1200);
      const n = findNode(readData().tree.nodes, "K49 Top Link");
      check("top flyout+: stored URL node has NO icon and the entered url", !!n && !n.icon && n.url === "https://k49top.example/", JSON.stringify(n));
      await page.close();
    } finally {
      server.kill("SIGTERM");
      await sleep(300);
    }
  }
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
}
console.log(failures === 0 ? "v049-node-kind-browser: all passed" : `v049-node-kind-browser: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


