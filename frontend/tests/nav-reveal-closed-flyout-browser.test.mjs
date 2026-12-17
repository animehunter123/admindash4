
// v0.0.41 — reveal after a + add from a folder's flyout
// (Figa's report: clicked + inside the "Virtualization" folder,
// the row was added, but after the nav re-render the folder pane
// was closed again and nothing was highlighted).
//
// Root cause found (two parts):
//  1. The document flyout click handler exempted .nav-edit /
//     .nav-clone but NOT .nav-add: a + click on a folder row fell
//     into toggleFlyout, so on a PINNED-open folder the + click
//     CLOSED the flyout before the add modal even opened (and on
//     a closed folder it spuriously opened one). The pane the
//     user was adding into was shut by the + click itself, and
//     the post-save refresh's flyout-chain snapshot was empty.
//  2. The two nav refreshes ran concurrently (a fetch race) or,
//     in refreshAfterModalChange, sidebar-then-topnav — while
//     refreshTopNav's first act is closeAllFlyouts(), so the
//     second refresh could close the chain the first reveal had
//     just opened. They now run serialized, ACTIVE nav last
//     (refreshBothNavs).
//
// Proofs, real UI, left nav mode:
//  (1) hover-open (unpinned) Virtualization, travel into its
//      flyout, real-click the + on a child row, submit the add
//      modal → the new row exists, its ancestor flyout is OPEN,
//      its box is inside the visible viewport/flyout panel, and
//      it carries .nav-changed;
//  (2) caret-pin Virtualization open, real-click the folder
//      row's OWN + → the flyout must STILL be open while the
//      add modal is open (the pre-fix toggle closed it — this
//      assertion failed before the fix), then submit → same
//      reveal assertions as (1), and the flyout is STILL open
//      1.5 s later (no late close);
//  (3) Task 4: deleting a navbar item via its pencil modal
//      flashes the row .nav-deleting (red) BEFORE the row is
//      removed from the DOM.

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BINARY = path.join(ROOT, "backend/target/debug/admindash4");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on("error", reject);
  });
}
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-navreveal-closed-"));
const server = spawn(BINARY, [], {
  cwd: path.join(ROOT, "backend"),
  env: { ...process.env, DATA_DIR: dataDir, STATIC_DIR: path.join(ROOT, "frontend/dist"), PORT: String(port), DEV: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : ` — ${extra}`}`); if (!cond) failures++; };

let browser;
try {
  for (let i = 0; i < 50; i++) { try { const r = await fetch(`${base}/login`); if (r.ok) break; } catch {} await sleep(200); }
  // v0.0.54 (item 2): the sandbox Chromium rejects
  // --remote-debugging-port, so launch with pipe:true and the
  // real Chrome binary (the v0.0.53 harness pattern).
  const REAL_CHROME = path.join(os.homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = fs.existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);
  await page.goto(`${base}/`, { waitUntil: "networkidle0" });
  await page.waitForSelector('.side-nav li.tree-node[data-node-title="Virtualization"]');

  const rowCenter = (title, sel) => page.evaluate((t, s) => {
    const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === t);
    const el = li?.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, title, sel);
  const probe = (title) => page.evaluate((t) => {
    const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === t);
    if (!li) return null;
    const fly = li.closest(".tree-flyout");
    const rr = li.querySelector(".tree-row").getBoundingClientRect();
    const fr = fly ? fly.getBoundingClientRect() : null;
    return {
      flyoutOpen: !!fly?.classList.contains("open"),
      highlighted: li.querySelector(".tree-row").classList.contains("nav-changed"),
      inViewport: rr.width > 0 && rr.top >= 0 && rr.bottom <= innerHeight && rr.left >= 0 && rr.right <= innerWidth,
      inFlyout: !!fr && rr.top >= fr.top - 1 && rr.bottom <= fr.bottom + 1 && rr.left >= fr.left - 1 && rr.right <= fr.right + 1,
    };
  }, title);
  // v0.0.52: row actions live in the hover cluster,
  // portaled outside the row once it opens — hover the
  // row, wait for ITS cluster (vertical overlap), then
  // click the button's centre with a real mouse path.
  // v0.0.54 (item 2): a PARENT row has no cluster — its
  // actions ride in its flyout's action row. Leaf rows
  // (and flyout leaf children) keep the cluster path.
  const clusterBtnClick = async (title, btnSel) => {
    const isParent = await page.evaluate((t) => {
      const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === t);
      return !!li?.classList.contains("has-sub");
    }, title);
    const c = await rowCenter(title, ":scope > .tree-row");
    await page.mouse.move(c.x, c.y, { steps: 8 });
    const btnScope = isParent ? ".tree-flyout.open .tree-flyout-actions" : ".sidenav-actions.open";
    await page.waitForFunction((t, bs, scope) => {
      const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === t);
      const row = li?.querySelector(":scope > .tree-row");
      const host = document.querySelector(scope);
      if (!row || !host || !host.querySelector(bs)) return false;
      // The flyout's action row sits at the flyout's TOP,
      // not in the row's own band — no overlap check there.
      if (scope.startsWith(".tree-flyout")) return true;
      const rr = row.getBoundingClientRect();
      const cr = host.getBoundingClientRect();
      const cy = cr.y + cr.height / 2;
      return cy >= rr.y - 6 && cy <= rr.bottom + 6;
    }, { timeout: 5000 }, title, btnSel, btnScope);
    const pt = await page.evaluate((bs, scope) => {
      const r = document.querySelector(`${scope} ${bs}`).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, btnSel, btnScope);
    await page.mouse.move(pt.x, pt.y, { steps: 8 });
    await page.mouse.click(pt.x, pt.y);
    await sleep(300);
  };
  const submitAdd = async (title, url) => {
    await page.waitForSelector('#modal form input[name="title"]', { visible: true, timeout: 8000 });
    await page.type('#modal form input[name="title"]', title);
    await page.type('#modal form input[name="url"]', url);
    await page.click('#modal form button[type="submit"]');
    await page.waitForFunction((t) =>
      [...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === t), { timeout: 8000 }, title);
    await sleep(500);
  };

  // ---- (1) hover-open flyout, real-mouse + on a child row ------
  const vc = await rowCenter("Virtualization", ":scope > .tree-row");
  await page.mouse.move(vc.x, vc.y, { steps: 10 });
  await sleep(700); // hover-open (unpinned)
  check("(1) Virtualization flyout hover-opened", await page.evaluate(() => document.querySelectorAll(".tree-flyout.open").length === 1));
  await clusterBtnClick("Proxmox Backup Server", ".nav-add");
  await submitAdd("Zqx Closed Flyout Probe", "https://example.com/closed-flyout");
  const p1 = await probe("Zqx Closed Flyout Probe");
  check("(1) new row exists", !!p1);
  check("(1) ancestor flyout OPEN after the refresh", !!p1 && p1.flyoutOpen, JSON.stringify(p1));
  check("(1) row inside the visible viewport", !!p1 && p1.inViewport, JSON.stringify(p1));
  check("(1) row inside its flyout panel", !!p1 && p1.inFlyout, JSON.stringify(p1));
  check("(1) row carries .nav-changed", !!p1 && p1.highlighted, JSON.stringify(p1));

  // ---- (2) pinned flyout + the folder row's OWN + --------------
  await page.evaluate(() => {
    // Close the (1) flyout chain first: click Virtualization's caret toggles.
    const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === "Virtualization");
    li?.querySelector(":scope > .tree-row .tree-toggle")?.click();
  });
  await sleep(400);
  await page.evaluate(() => {
    const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === "Virtualization");
    li?.querySelector(":scope > .tree-row .tree-toggle")?.click();
  });
  await sleep(500);
  check("(2) Virtualization flyout pinned open", await page.evaluate(() => document.querySelectorAll(".tree-flyout.open").length === 1));
  await clusterBtnClick("Virtualization", ".nav-add");
  await page.waitForSelector('#modal form input[name="title"]', { visible: true, timeout: 8000 });
  check("(2) flyout STILL OPEN while the add modal is open (+ must not toggle it)",
    await page.evaluate(() => document.querySelectorAll(".tree-flyout.open").length === 1),
    "the + click closed the pinned flyout (the pre-fix toggle bug)");
  await submitAdd("Zqx Pinned Flyout Probe", "https://example.com/pinned-flyout");
  const p2 = await probe("Zqx Pinned Flyout Probe");
  check("(2) new row exists, flyout open, highlighted, visible",
    !!p2 && p2.flyoutOpen && p2.highlighted && p2.inViewport && p2.inFlyout, JSON.stringify(p2));
  await sleep(1500);
  const p2b = await probe("Zqx Pinned Flyout Probe");
  check("(2) flyout STILL open 1.5 s after the reveal (no late close)", !!p2b && p2b.flyoutOpen, JSON.stringify(p2b));

  // ---- (3) Task 4: delete flashes .nav-deleting first ----------
  const delId = await page.evaluate(() => {
    const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.nodeTitle === "Zqx Pinned Flyout Probe");
    return li?.dataset.id ?? null;
  });
  check("(3) delete target id found", !!delId);
  await clusterBtnClick("Zqx Pinned Flyout Probe", ".nav-edit");
  await page.waitForSelector('#modal [data-action="delete-item"]', { visible: true, timeout: 8000 });
  await page.click('#modal [data-action="delete-item"]');
  await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
  // Record the row's state every 40 ms from the confirm click on.
  await page.evaluate((id) => {
    window.__delLog = [];
    const t0 = Date.now();
    window.__delTimer = setInterval(() => {
      const li = document.querySelector(`li.tree-node[data-id="${id}"]`);
      window.__delLog.push({
        t: Date.now() - t0,
        exists: !!li,
        flashing: !!li && (li.classList.contains("nav-deleting") || !!li.querySelector(".nav-deleting")),
      });
    }, 40);
  }, delId);
  await page.click("#confirm-ok");
  const gone = await page.waitForFunction((id) => !document.querySelector(`li.tree-node[data-id="${id}"]`), { timeout: 10000 }, delId)
    .then(() => true).catch(() => false);
  if (!gone) {
    console.log("diag (3): toasts =", await page.evaluate(() => document.querySelector("#toasts")?.textContent?.slice(0, 200) ?? ""));
    console.log("diag (3): modal open =", await page.evaluate(() => !!document.querySelector("#modal[open]")));
  }
  const delLog = await page.evaluate(() => { clearInterval(window.__delTimer); return window.__delLog; });
  const firstFlash = delLog.find((e) => e.flashing && e.exists);
  const firstGone = delLog.find((e) => !e.exists);
  check("(3) row gained .nav-deleting before it was removed",
    !!firstFlash && !!firstGone && firstFlash.t < firstGone.t,
    JSON.stringify({ firstFlash, firstGone }));
  check("(3) row is gone after the delete", gone && !!firstGone);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures ? `nav-reveal-closed-flyout-browser: ${failures} FAILURE(S)` : "nav-reveal-closed-flyout-browser: all passed");
process.exit(failures ? 1 : 0);


