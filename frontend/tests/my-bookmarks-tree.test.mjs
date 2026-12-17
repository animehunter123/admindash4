
// admindash4 v0.0.39 — My Bookmarks is a REAL tree (Requests 5+6+3+7).
//
// In headless Chromium against a fresh server:
//   1. Geometry: in EACH navbar tree (Bookmarks, Administrative,
//      My Bookmarks) a root-level LINK row's label starts at the
//      same x as a root-level FOLDER row's label (within 1px) —
//      the v0.0.38 Administrative "+" alignment bug class, now
//      asserted for My Bookmarks too (its rows are the shared
//      site-tree markup since the v25 migration).
//   2. A freshly CLONED tree renders CLOSED in the navbar.
//   3. The rename modal of a DEFAULT tree shows the italic
//      "can't be deleted" note and no Delete button; a clone's
//      rename modal keeps its Delete button.
//
// Fixtures go through the real HTTP APIs (the same node editor
// POSTs the modal submits).
//
// Run: node frontend/tests/my-bookmarks-tree.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-my-tree-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
const server = spawn(SERVER_BIN, [], {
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
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
const cookies = new Map();
async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (cookies.size) headers.cookie = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  const r = await fetch(`${BASE}${path}`, { redirect: "manual", ...opts, headers });
  for (const sc of r.headers.getSetCookie?.() ?? []) {
    const [pair] = sc.split(";");
    const i = pair.indexOf("=");
    if (i > 0) cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
  return r;
}
const form = (obj) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(obj).toString(),
});

let browser;
try {
  await waitForServer();
  let r = await api("/login", form({ username: "admin", password: "admin" }));
  if (r.status !== 303 && r.status !== 302) throw new Error(`login: HTTP ${r.status}`);

  // Fixtures: a root folder + a root link in each of the three trees.
  // (in_navbar must be sent explicitly — a bare POST without
  // the checkbox value creates a not-in-navbar node.)
  for (const tree of ["bookmarks", "admin"]) {
    r = await api(`/admin/nodes?tree=${tree}`, form({ kind: "folder", title: "ZqxFolder", in_navbar: "1" }));
    if (!r.ok) throw new Error(`folder in ${tree}: HTTP ${r.status}`);
    r = await api(`/admin/nodes?tree=${tree}`, form({ kind: "link", title: "ZqxLink", url: "https://zqxlink.example", in_navbar: "1" }));
    if (!r.ok) throw new Error(`link in ${tree}: HTTP ${r.status}`);
  }
  r = await api("/bookmarks", form({ kind: "folder", title: "ZqxFolder", in_navbar: "1" }));
  if (!r.ok) throw new Error(`my folder: HTTP ${r.status}`);
  r = await api("/bookmarks", form({ kind: "link", title: "ZqxLink", url: "https://zqxlink.example", in_navbar: "1" }));
  if (!r.ok) throw new Error(`my link: HTTP ${r.status}`);

  // Clone Bookmarks (for the closed-by-default + delete-button checks).
  r = await api("/admin/trees/bookmarks/clone", form({ name: "ZqxCloneTree" }));
  const loc = r.headers.get("location") ?? "";
  const cloneId = (loc.match(/clone:([A-Za-z0-9_-]+)/) || [])[1];
  if (!cloneId) throw new Error(`clone: no id in Location (${loc})`);

  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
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

  // --- 2. The cloned tree starts CLOSED ---------------------------
  // (Checked FIRST, on the fresh page load — the alignment
  // probe below opens sections to measure their rows.)
  const cloneState = await page.evaluate((id) => {
    const det = document.querySelector(`details.side-bookmarks[data-tree-id='${id}']`);
    return { found: !!det, open: det ? det.open : null };
  }, cloneId);
  check("clone: section present in the navbar", cloneState.found, JSON.stringify(cloneState));
  check("clone: starts CLOSED", cloneState.open === false, JSON.stringify(cloneState));


  // --- 1. Root-row label alignment in all three trees ------------
  // Same probe shape as navbar-refresh-align.test.mjs (the
  // v0.0.38 alignment suite): sidebar sections are
  // details.side-bookmarks[data-tree-id], root rows are the
  // direct li.tree-node children of its list.
  const align = await page.evaluate(() => {
    const out = {};
    for (const det of document.querySelectorAll("details.side-bookmarks")) {
      const key = det.getAttribute("data-tree-id");
      if (!det.open) det.querySelector("summary")?.click();
      const rows = {};
      const list = det.querySelector("ul.side-bookmarks-list");
      for (const li of list ? list.querySelectorAll(":scope > li.tree-node") : []) {
        const label = li.querySelector(".tree-row .nav-label, .tree-row .side-label, .tree-row a, .tree-row .menu-btn");
        if (!label) continue;
        const text = label.textContent?.trim() ?? "";
        if (text === "ZqxFolder" || text === "ZqxLink") {
          rows[text] = Math.round(label.getBoundingClientRect().left * 10) / 10;
        }
      }
      if (Object.keys(rows).length) out[key] = rows;
    }
    return out;
  });
  for (const key of ["bookmarks", "admin", "my-bookmarks"]) {
    const rows = align[key];
    check(`${key}: folder + link rows found`, !!rows && rows.ZqxFolder !== undefined && rows.ZqxLink !== undefined, JSON.stringify(align));
    if (rows) {
      check(
        `${key}: root link label aligns with root folder label (≤1px)`,
        Math.abs(rows.ZqxFolder - rows.ZqxLink) <= 1,
        `folder=${rows.ZqxFolder} link=${rows.ZqxLink}`,
      );
    }
  }

  // --- 3. Rename-modal delete note --------------------------------
  const note = async (path) => {
    const rr = await api(path);
    return rr.ok ? await rr.text() : "";
  };
  const bookmarksForm = await note("/admin/trees/bookmarks/rename");
  check("rename modal: Bookmarks shows the can't-be-deleted note", /can’t be deleted|can't be deleted/.test(bookmarksForm));
  check("rename modal: Bookmarks has NO Delete button", !/Delete tree/.test(bookmarksForm));
  const myForm = await note("/bookmarks/lists/default/rename");
  check("rename modal: My Bookmarks shows the can't-be-deleted note", /can’t be deleted|can't be deleted/.test(myForm));
  const cloneForm = await note(`/admin/trees/clone:${cloneId}/rename`);
  check("rename modal: clone keeps its Delete button", /Delete/.test(cloneForm), cloneForm.slice(0, 120));

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  await sleep(200);
}


