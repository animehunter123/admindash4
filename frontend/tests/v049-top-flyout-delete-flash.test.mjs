
// admindash4 v0.0.49 (item 6) — TOP navbar mode: deleting an item
// from a flyout must SHOW the ~600 ms red flash (.nav-deleting)
// on the row, in the still-open flyout.
//
// Figa's repro (v0.0.48 eye-check): hover a tree (Bookmarks) ->
// flyout opens -> hover a row -> Pencil -> Delete -> the flyout
// was already gone by the time the "Delete this item?" confirm
// appeared, and confirming deleted the item with NO visible red
// flash — the flash class was applied to a row inside a closed,
// hidden panel. Root cause (measured in this harness's browser
// before the fix): the chain was only HOVER-open (unpinned), and
// the pointer's trip from the panel to the edit modal started the
// hover-close countdown, which shut the chain behind the modal;
// the Delete click inside the modal also counted as an outside
// click for the flyout handler (a <dialog> is neither a
// .tree-flyout nor a .tree-row), and so did the confirm's OK.
//
// The fix (app.ts): a nav action launched from a flyout (pencil /
// clone / +) PINS its flyout chain — the v0.0.47 link-click pin,
// shared via pinFlyoutChainFor; clicks inside any <dialog> no
// longer count as flyout outside-clicks; the hover-close timer
// stands down while any dialog is open; and the delete handler
// re-pins the flash row's chain for the flash window. After the
// delete lands, the usual refresh closes/refreshes the flyout —
// no F5. Cancel choice: cancelling the delete confirm returns to
// the edit modal with the chain still pinned open; cancelling
// the edit modal leaves it pinned too (the user is mid-task in
// that menu) — a later click outside or Esc closes it, which
// this suite also proves still works.
//
// Everything is driven with the REAL mouse in headless Chromium,
// in a SERVER-RENDERED top mode (seed stamped navbar_position=
// top, the v048 pattern). Visibility assertions are scoped to
// OPEN flyouts on <body> — the v048 matrix's flash recorder only
// proved the class existed SOMEWHERE in the DOM (the hidden
// sidebar copy of the row also carries it), which is exactly how
// this bug shipped green.
//
// Run: node frontend/tests/v049-top-flyout-delete-flash.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v049fly-"));
copyFileSync(join(ROOT, "backend/seed/admindash4.json"), join(DATA, "admindash4.json"));
{
  const d0 = JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
  d0.site.navbar_position = "top";
  d0.site.navbar_position_user = "top";
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d0));
}
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
// Spawn the binary through a uniquely-NAMED symlink: parallel
// suite runs on a shared box pkill -x admindash4, which would
// otherwise kill this suite's server mid-flow (observed as
// cascading timeouts). A symlink, not a copy — the debug binary
// is ~200 MB and /tmp is a small tmpfs (a copy filled it, which
// then failed the server's data writes the same way).
const BIN = join(DATA, "ad4-v049fly-server");
try {
  symlinkSync(join(ROOT, "backend/target/debug/admindash4"), BIN);
} catch {
  // Filesystem without symlinks: fall back to the plain binary.
}
const server = spawn(existsSync(BIN) ? BIN : join(ROOT, "backend/target/debug/admindash4"), [], {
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
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
const dataText = () => JSON.stringify(readData());

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await sleep(500);
  check("top mode active (server-rendered)", await page.evaluate(() => document.body.classList.contains("nav-top")));
  await page.evaluate(() => { window.__mark49 = "alive"; });
  const marked = () => page.evaluate(() => window.__mark49 === "alive");

  // ---- shared probes (all scoped to OPEN flyouts on <body>) ---
  const chainState = () => page.evaluate(() => {
    const flys = [...document.querySelectorAll("body > .tree-flyout")];
    return {
      open: flys.filter((f) => f.classList.contains("open") && !f.hidden).length,
      total: flys.length,
    };
  });
  // Info about a row AS SEEN in an open flyout, or null when no
  // open flyout holds it.
  const flyRow = (title) => page.evaluate((t) => {
    for (const f of document.querySelectorAll("body > .tree-flyout.open")) {
      if (f.hidden) continue;
      const li = [...f.querySelectorAll("li.tree-node")].find((e) => e.dataset.nodeTitle === t && e.closest(".tree-flyout") === f);
      if (!li) continue;
      const row = li.querySelector(":scope > .tree-row");
      const r = row?.getBoundingClientRect();
      return {
        id: li.dataset.id,
        visible: !!r && r.width > 0 && r.height > 0,
        deleting: li.classList.contains("nav-deleting") || !!row?.classList.contains("nav-deleting"),
        anim: row ? getComputedStyle(row).animationName : "",
      };
    }
    return null;
  }, title);
  const ptOfFlyRowBtn = (title, sel) => page.evaluate((t, s) => {
    for (const f of document.querySelectorAll("body > .tree-flyout.open")) {
      const li = [...f.querySelectorAll("li.tree-node")].find((e) => e.dataset.nodeTitle === t && e.closest(".tree-flyout") === f);
      const b = li?.querySelector(`:scope > .tree-row ${s}`);
      if (b) {
        const r = b.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
    return null;
  }, title, sel);
  const ptOfFlyRow = (title) => page.evaluate((t) => {
    for (const f of document.querySelectorAll("body > .tree-flyout.open")) {
      const li = [...f.querySelectorAll("li.tree-node")].find((e) => e.dataset.nodeTitle === t && e.closest(".tree-flyout") === f);
      const row = li?.querySelector(":scope > .tree-row");
      if (row) {
        const r = row.getBoundingClientRect();
        return { x: r.left + 40, y: r.top + r.height / 2 };
      }
    }
    return null;
  }, title);
  const ptOfEl = (sel) => page.evaluate((s) => {
    const b = document.querySelector(s);
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel);
  const realClick = async (pt) => {
    if (!pt) return false;
    await page.mouse.move(pt.x, pt.y, { steps: 4 });
    await sleep(250);
    await page.mouse.click(pt.x, pt.y);
    return true;
  };
  // Open Bookmarks -> Storage with the real mouse (hover chain).
  // Retried: on a loaded box a single hover pass can be starved
  // past the hover-open beat; the ASSERTIONS stay the same.
  const openStorageChain = async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const trig = await page.evaluate(() => {
        const row = document.querySelector('.topnav-root[data-nav-section="bookmarks"] > .tree-row');
        const r = row.getBoundingClientRect();
        return { x: r.left + 30, y: r.top + r.height / 2 };
      });
      await page.mouse.move(trig.x, trig.y, { steps: 5 });
      await sleep(850);
      const stor = await ptOfFlyRow("Storage");
      if (stor) { await page.mouse.move(stor.x, stor.y, { steps: 5 }); await sleep(850); }
      if ((await chainState()).open >= 2) return true;
    }
    return false;
  };
  const waitModal = async () => {
    await page.waitForSelector("#modal[open] form", { timeout: 8000 }).catch(() => {});
    await sleep(350);
  };
  // Travel to a row INSIDE the Storage panel the way a user's
  // mouse actually goes: enter the panel at its first row, then
  // move (mostly) vertically within the panel to the target.
  // A straight diagonal from the root panel crosses unrelated
  // root rows (Docs & friends), whose 150 ms hover-open switches
  // the unpinned chain away mid-travel — the Storage panel then
  // closes and the click lands on whatever opened instead
  // (observed in this suite's development: a rename landing on
  // a Docs-subtree node). Inside one panel the travel is safe:
  // leaf rows open nothing, and the row hover is also what makes
  // the row's pencil the topmost element at its point (a cold
  // pencil point hit-tests to the row's label span instead).
  const travelToFlyRow = async (title) => {
    // Entry = the target panel's OWN first row, read live: a
    // hardcoded entry row breaks the moment an earlier flow
    // deletes it (flow A deletes this panel's first row, and the
    // fallback diagonal across the root panel's Docs row then
    // hover-opens Docs and closes this panel mid-travel).
    const pts = await page.evaluate((t) => {
      for (const f of document.querySelectorAll("body > .tree-flyout.open")) {
        const lis = [...f.querySelectorAll("li.tree-node")].filter((e) => e.closest(".tree-flyout") === f);
        const li = lis.find((e) => e.dataset.nodeTitle === t);
        if (!li) continue;
        const pt = (r) => { const b = r.getBoundingClientRect(); return { x: b.left + 40, y: b.top + b.height / 2 }; };
        const entryRow = lis[0]?.querySelector(":scope > .tree-row");
        const row = li.querySelector(":scope > .tree-row");
        return { entry: entryRow ? pt(entryRow) : null, row: row ? pt(row) : null };
      }
      return null;
    }, title);
    if (pts?.entry) { await page.mouse.move(pts.entry.x, pts.entry.y, { steps: 4 }); await sleep(200); }
    if (pts?.row) { await page.mouse.move(pts.row.x, pts.row.y, { steps: 4 }); await sleep(550); }
    return pts?.row ?? null;
  };
  // Open the pencil editor for `title` and PROVE it is that
  // node's editor (the modal's title field carries its name)
  // before returning. A wrong editor is closed and retried.
  const openEditorFor = async (title) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      await openStorageChain();
      await travelToFlyRow(title);
      const penPt = await ptOfFlyRowBtn(title, ".nav-edit");
      if (!penPt) continue;
      await realClick(penPt);
      await waitModal();
      const val = await page.evaluate(() => document.querySelector('#modal input[name="title"]')?.value ?? null);
      if (val === title) return true;
      await realClick(await ptOfEl('#modal [data-action="close-modal"]'));
      await sleep(600);
    }
    return false;
  };

  // ============ A. Delete: flyout stays, flash is SEEN =========
  check("A: Bookmarks > Storage flyout chain opens on hover", await openStorageChain());
  const cephBefore = await flyRow("Ceph Dashboard");
  check("A: Ceph Dashboard row visible in the open flyout", !!cephBefore?.visible, JSON.stringify(cephBefore));
  check("A: pencil opens the Ceph Dashboard editor (title verified)", await openEditorFor("Ceph Dashboard"));
  check("A: edit modal is open", await page.evaluate(() => !!document.querySelector("#modal[open]")));
  check("A: flyout chain STILL OPEN behind the edit modal", (await chainState()).open >= 2,
    JSON.stringify(await chainState()));
  // The pre-fix killer: travel to the Delete button and wait out
  // the full hover-close grace (600 ms) without clicking.
  const delPt = await ptOfEl('#modal [data-action="delete-item"]');
  check("A: Delete button found in the edit modal", !!delPt);
  await page.mouse.move(delPt.x, delPt.y, { steps: 8 });
  await sleep(1100);
  check("A: chain still open after the hover-close grace under the modal",
    (await chainState()).open >= 2, JSON.stringify(await chainState()));
  await page.mouse.click(delPt.x, delPt.y);
  await page.waitForSelector("#confirm-modal[open]", { timeout: 8000 }).catch(() => {});
  await sleep(300);
  check("A: the delete confirm modal is open", await page.evaluate(() => !!document.querySelector("#confirm-modal[open]")));
  const duringConfirm = await flyRow("Ceph Dashboard");
  check("A: flyout chain STILL OPEN while the confirm modal is up",
    (await chainState()).open >= 2 && !!duringConfirm?.visible, JSON.stringify(duringConfirm));
  check("A: confirm OK clicked", await realClick(await ptOfEl("#confirm-ok")));
  // Poll DURING the ~600 ms flash window: the row must carry the
  // class AND be visible inside the still-open flyout, running
  // the actual red-flash animation.
  let flashSeen = null;
  for (let i = 0; i < 16; i++) {
    const s = await flyRow("Ceph Dashboard");
    if (s?.deleting && s.visible) { flashSeen = s; break; }
    await sleep(45);
  }
  check("A: row carries .nav-deleting WHILE VISIBLE in the open flyout", !!flashSeen, JSON.stringify(flashSeen));
  check("A: the visible flash is the red nav-deleting-flash animation",
    !!flashSeen && flashSeen.anim.includes("nav-deleting-flash"), flashSeen?.anim ?? "");
  await page.waitForFunction(() =>
    ![...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === "Ceph Dashboard"),
    { timeout: 25000 }).catch(() => {});
  await sleep(600);
  check("A: row gone from every nav WITHOUT reload",
    await page.evaluate(() => ![...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === "Ceph Dashboard")) && await marked());
  // Gone from the TREES (the undo stash elsewhere in the JSON
  // keeps the deleted node by design, so scope the check to the
  // node lists, the v048 pattern).
  check("A: node gone from the trees in the data file",
    !JSON.stringify(readData().tree.nodes).includes("ceph0001")
    && !JSON.stringify(readData().admin_tree.nodes).includes("ceph0001"));
  const settled = await page.evaluate(() => {
    // No open flyout may still present the deleted row, and no
    // orphan panel may linger open over a removed home.
    const stale = [...document.querySelectorAll("body > .tree-flyout.open")]
      .some((f) => [...f.querySelectorAll("li.tree-node")].some((li) => li.dataset.nodeTitle === "Ceph Dashboard"));
    return { stale, open: document.querySelectorAll("body > .tree-flyout.open").length };
  });
  check("A: flyout state consistent after the refresh (no stale open panel)", settled.stale === false, JSON.stringify(settled));

  // Click-outside still dismisses flyouts AFTER the flow ends.
  check("A: chain reopens for the click-outside check", await openStorageChain());
  await page.mouse.click(1750, 950);
  await sleep(700);
  check("A: click outside closes the flyouts again (post-flow)", (await chainState()).open === 0,
    JSON.stringify(await chainState()));

  // ============ B. Cancel path: item intact, chain sane ========
  check("B: chain opens for the cancel flow", await openStorageChain());
  check("B: pencil opens the TrueNAS editor (title verified)", await openEditorFor("TrueNAS"));
  const delPtB = await ptOfEl('#modal [data-action="delete-item"]');
  await page.mouse.move(delPtB.x, delPtB.y, { steps: 6 });
  await sleep(300);
  await page.mouse.click(delPtB.x, delPtB.y);
  await page.waitForSelector("#confirm-modal[open]", { timeout: 8000 }).catch(() => {});
  await sleep(300);
  check("B: confirm modal open over the still-open chain", (await chainState()).open >= 2);
  check("B: confirm Cancel clicked", await realClick(await ptOfEl("#confirm-cancel")));
  await sleep(500);
  check("B: item intact after cancelling the delete (flyout + data)",
    !!(await flyRow("TrueNAS"))?.visible && dataText().includes("tnas0001"));
  check("B: back at the edit modal after the cancel", await page.evaluate(() => !!document.querySelector("#modal[open]")));
  // Cancel the edit modal itself: the chosen behaviour is the
  // chain STAYS pinned open (the user is mid-task in that menu);
  // an outside click then closes it.
  check("B: edit modal Cancel clicked", await realClick(await ptOfEl('#modal [data-action="close-modal"]')));
  await sleep(600);
  check("B: edit modal closed", await page.evaluate(() => !document.querySelector("#modal[open]")));
  const afterCancel = await flyRow("TrueNAS");
  check("B: chain stays pinned open after cancelling the edit modal (chosen behaviour)",
    !!afterCancel?.visible, JSON.stringify(afterCancel));
  await page.mouse.click(1750, 950);
  await sleep(700);
  check("B: click outside closes the pinned chain afterwards", (await chainState()).open === 0);

  // ============ C. Edit save from the flyout (sibling) =========
  check("C: chain opens for the edit flow", await openStorageChain());
  check("C: pencil opens the NetApp ONTAP editor (title verified)", await openEditorFor("NetApp ONTAP"));
  await page.evaluate(() => { const i = document.querySelector('#modal input[name="title"]'); i.value = ""; });
  await page.type('#modal input[name="title"]', "NetApp ONTAP 49");
  check("C: Save clicked", await realClick(await ptOfEl('#modal form button[type="submit"], #modal form input[type="submit"]')));
  await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 9000 }).catch(() => {});
  // The save refresh is two sequential full-page fetches and the
  // reveal lands last — poll for it (the v048 matrix waits 9-12 s
  // for the same refreshes).
  let edited = null;
  for (let i = 0; i < 50; i++) {
    edited = await flyRow("NetApp ONTAP 49");
    if (edited?.visible) break;
    await sleep(300);
  }
  check("C: renamed row shows VISIBLE in an open flyout WITHOUT reload", !!edited?.visible && await marked(),
    JSON.stringify(edited));
  let dataHas = false;
  for (let i = 0; i < 30 && !dataHas; i++) { dataHas = dataText().includes("NetApp ONTAP 49"); if (!dataHas) await sleep(300); }
  check("C: data file carries the new title", dataHas);
  await page.mouse.click(1750, 950);
  await sleep(600);

  // ============ D. Row clone from the flyout (sibling) =========
  check("D: chain opens for the clone flow", await openStorageChain());
  const truRow = await travelToFlyRow("TrueNAS");
  check("D: TrueNAS row located in the open flyout", !!truRow);
  let clonePt = null;
  for (let i = 0; i < 10 && !clonePt; i++) { clonePt = await ptOfFlyRowBtn("TrueNAS", ".nav-clone"); if (!clonePt) await sleep(300); }
  check("D: row clone clicked (TrueNAS)", await realClick(clonePt));
  await page.waitForSelector("#confirm-modal[open]", { timeout: 12000 }).catch(() => {});
  await sleep(300);
  check("D: clone confirm open AND chain still open under it", (await chainState()).open >= 2,
    JSON.stringify(await chainState()));
  check("D: clone confirm OK clicked", await realClick(await ptOfEl("#confirm-ok")));
  await page.waitForFunction(() =>
    [...document.querySelectorAll("li.tree-node")].some((li) => (li.dataset.nodeTitle ?? "").startsWith("TrueNAS (copy")),
    { timeout: 12000 }).catch(() => {});
  await sleep(500);
  check("D: the copy appears in the nav WITHOUT reload",
    await page.evaluate(() => [...document.querySelectorAll("li.tree-node")].some((li) => (li.dataset.nodeTitle ?? "").startsWith("TrueNAS (copy"))) && await marked());
  check("D: copy is in the data file", dataText().includes("TrueNAS (copy"));
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


