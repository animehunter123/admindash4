
// v0.0.41 — navbar actions matrix (Tasks 1 + 2 + 5).
// For each of {Bookmarks, Administrative, My Bookmarks default}
// and each of {root folder, root URL, nested folder, nested URL}
// rows, drive the REAL UI and assert:
//   * the row carries pencil + plus + clone (.nav-edit/.nav-add/
//     .nav-clone — the v0.0.41 row clone);
//   * pencil opens the edit modal with the row's title;
//   * + opens the add modal with the right placement text
//     (folder → inside it; link → after it);
//   * row clone creates a copy: a fresh id in
//     the nav, titled "<title> (copy)", also present in the data
//     file on disk.
// Plus the My Bookmarks DEFAULT-list header clone end-to-end for
// a FRESH user with no stored default-list entry (the Task 2
// "list not found" bug): sas/operator clones the default list
// from its header button and the new list section appears.
// Administrative and My Bookmarks have no suitable seed rows for
// some cells, so those fixtures are built through the UI first
// (header + / folder +), which also exercises the add flow.
// One server, one browser, sequential steps (house pattern:
// evaluate clicks for the hover-only nav buttons, real
// page.click/type inside modals — cf. nav-reveal-browser).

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
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-navmatrix-"));
const server = spawn(BINARY, [], {
  cwd: path.join(ROOT, "backend"),
  env: { ...process.env, DATA_DIR: dataDir, STATIC_DIR: path.join(ROOT, "frontend/dist"), PORT: String(port), DEV: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : ` — ${extra}`}`); if (!cond) failures++; };
const dataText = () => {
  let out = "";
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== "history" && e.name !== "backups") walk(p); }
    else if (e.name.endsWith(".json")) out += fs.readFileSync(p, "utf8");
  });
  walk(dataDir);
  return out;
};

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

  async function login(page, user, pass) {
    await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
    await page.type('input[name="username"]', user);
    await page.type('input[name="password"]', pass);
    await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click('button[type="submit"]')]);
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
    await page.goto(`${base}/`, { waitUntil: "networkidle0" });
    await page.waitForSelector(".side-nav");
  }
  // Find a row by tree key + exact title (titles repeat across trees).
  const findRow = (page, tree, title) => page.evaluateHandle((tr, t) =>
    [...document.querySelectorAll("li.tree-node")].find((li) => li.dataset.navTree === tr && li.dataset.nodeTitle === t), tree, title);
  // Find a row by its TITLE PATH (top-level title first). A
  // clone keeps its children's titles ("Setup" under both
  // "Guides" and "Guides (copy)"), and open flyouts move to
  // <body> so document order no longer tells the original
  // from the copy — the data-node-parent links do (the copy's
  // children point at the copy's id, the original's at the
  // original's). The path walk follows those links, so it
  // always lands on the intended row.
  const findRowByPath = (page, tree, path) => page.evaluateHandle((tr, p) => {
    const all = [...document.querySelectorAll("li.tree-node")].filter((x) => x.dataset.navTree === tr);
    let parentId = "";
    let li = null;
    for (const seg of p) {
      li = all.find((x) => x.dataset.nodeTitle === seg && (x.dataset.nodeParent || "") === parentId);
      if (!li) return null;
      parentId = li.dataset.id ?? "";
    }
    return li;
  }, tree, path);
  const rowExists = (page, tree, title) => page.evaluate((tr, t) =>
    [...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.navTree === tr && li.dataset.nodeTitle === t), tree, title);
  // v0.0.45: fixture rows are asserted after the post-create nav
  // refresh lands. The refresh re-fetches the homepage (sidebar,
  // topbar and panels each take their fragment), and the home
  // page now renders the FULL Button Board, so the third fetch
  // can land ~1s after the modal closes — past the old fixed
  // 400ms sleep (the row was in the data file the whole time).
  // Wait for the row the same way the clone step below does
  // (waitForFunction, 8s) instead of sleeping a fixed amount.
  const waitRow = async (page, tree, title) => {
    await page.waitForFunction((tr, t) =>
      [...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.navTree === tr && li.dataset.nodeTitle === t),
      { timeout: 8000 }, tree, title).catch(() => {});
    return rowExists(page, tree, title);
  };
  async function clickRowBtn(page, tree, path, sel) {
    // v0.0.54 (item 2): the button lives in the hover cluster
    // (leaf rows) or the flyout's action row (parent rows) —
    // hover the row with the real mouse so the hover unit
    // opens it, then evaluate-click the button. Nested rows
    // live inside a closed parent flyout, so first walk the
    // ancestor chain open (hover each ancestor folder row
    // in turn). The chain comes from the data-node-parent
    // links, not the DOM parents — an open flyout moves to
    // <body>, which severs the DOM chain — and each
    // ancestor's point is re-measured just before hovering
    // it, because its rect is 0x0 while its own parent
    // flyout is still closed. The row is found by TITLE
    // PATH (findRowByPath): a clone keeps its children's
    // titles, so a flat title lookup can land on the copy.
    const title = path[path.length - 1];
    const li = await findRowByPath(page, tree, path);
    if (!li) throw new Error(`no row for ${tree}/${path.join(" / ")}`);
    // The row's section may be closed (the Administrative
    // tree starts closed on login) — a closed <details>
    // gives the row a 0x0 rect no hover can reach. Open it
    // first; the chain hover below opens the flyouts.
    await li.evaluate((el) => {
      const det = el.closest("details");
      if (det && !det.open) det.open = true;
    });
    const isParent = await li.evaluate((el) => el.classList.contains("has-sub"));
    const chainIds = await li.evaluate((el) => {
      const byId = new Map([...document.querySelectorAll("li.tree-node")].map((x) => [x.dataset.id, x]));
      const ids = [];
      let cur = el;
      while (cur) {
        const pid = cur.dataset.nodeParent || "";
        if (!pid) break;
        const p = byId.get(pid);
        if (!p) break;
        ids.unshift(pid);
        cur = p;
      }
      return ids;
    });
    for (const id of chainIds) {
      const pt = await page.evaluate((i) => {
        const row = document.querySelector(`li.tree-node[data-id="${i}"]`).querySelector(":scope > .tree-row");
        // The row may sit below the fold (the section above
        // grew with clones) — scroll it into the sidebar
        // before measuring, or the hover point lands
        // outside the viewport and no hover ever fires.
        row.scrollIntoView({ block: "center" });
        const r = row.getBoundingClientRect();
        return { x: r.left + 40, y: r.top + r.height / 2 };
      }, id);
      await page.mouse.move(pt.x, pt.y, { steps: 8 });
      await sleep(400);
    }
    const pt = await li.evaluate((el) => {
      const row = el.querySelector(":scope > .tree-row");
      row.scrollIntoView({ block: "center" });
      const r = row.getBoundingClientRect();
      return { x: r.left + 40, y: r.top + r.height / 2 };
    });
    const targetId = await li.evaluate((el) => el.dataset.id ?? "");
    await page.mouse.move(pt.x, pt.y, { steps: 8 });
    if (isParent) {
      // Wait for the TARGET's own flyout: the last open
      // flyout whose action-row buttons name this row's id
      // (a modal-launch pin can leave the flyout already
      // open from the previous button, so a bare count
      // would wait forever; and an ancestor's flyout
      // already satisfies "last open flyout has the
      // button", so the id check is what makes this the
      // target's flyout and not its parent's). The action
      // row is scoped with :scope > — an unscoped
      // ".tree-flyout-actions button" descends into the
      // NESTED flyouts a parent flyout carries, so Docs'
      // flyout would falsely match Guides' id.
      await page.waitForFunction((s, id) => {
        const fs = [...document.querySelectorAll(".tree-flyout.open")];
        const last = fs[fs.length - 1];
        if (!last || !last.querySelector(`:scope > .tree-flyout-actions ${s}`)) return false;
        return [...last.querySelectorAll(":scope > .tree-flyout-actions button")].some((b) =>
          (b.getAttribute("hx-get") || b.dataset.url || "").includes(id));
      }, { timeout: 5000 }, sel, targetId);
      const ok = await page.evaluate((s, id) => {
        const fs = [...document.querySelectorAll(".tree-flyout.open")];
        const last = fs[fs.length - 1];
        const mine = last && [...last.querySelectorAll(":scope > .tree-flyout-actions button")].some((b) =>
          (b.getAttribute("hx-get") || b.dataset.url || "").includes(id));
        const b = mine ? last.querySelector(`:scope > .tree-flyout-actions ${s}`) : null;
        if (!b) return false; b.click(); return true;
      }, sel, targetId);
      if (!ok) throw new Error(`no ${sel} on ${tree}/${title}`);
    } else {
      // Leaf: the open cluster must belong to THIS row
      // (vertical overlap with the row's band, resolved by
      // id — a clone can duplicate the title), not a stale
      // cluster left over from an earlier hover.
      await page.waitForFunction((id, s) => {
        const row = document.querySelector(`li.tree-node[data-id="${id}"]`)?.querySelector(":scope > .tree-row");
        const c = document.querySelector(".sidenav-actions.open");
        if (!row || !c || !c.querySelector(s)) return false;
        const rr = row.getBoundingClientRect();
        const cr = c.getBoundingClientRect();
        const cy = cr.y + cr.height / 2;
        return cy >= rr.y - 6 && cy <= rr.bottom + 6;
      }, { timeout: 5000 }, targetId, sel);
      const ok = await page.evaluate((s) => { const b = document.querySelector(`.sidenav-actions.open ${s}`); if (!b) return false; b.click(); return true; }, sel);
      if (!ok) throw new Error(`no ${sel} on ${tree}/${title}`);
    }
  }
  async function waitModal(page) {
    await page.waitForSelector('#modal form input[name="title"]', { visible: true, timeout: 8000 });
    await sleep(150);
  }
  async function cancelModal(page) {
    await page.evaluate(() => {
      const b = [...document.querySelectorAll("#modal button")].find((x) => x.textContent.trim() === "Cancel");
      b?.click();
    });
    await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 5000 }).catch(() => {});
    await sleep(200);
  }
  async function submitModal(page) {
    await page.click('#modal form button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 8000 }).catch(() => {});
    await sleep(400);
  }
  // Add an item through an already-open add modal.
  async function fillAdd(page, { title, url, kind }) {
    await waitModal(page);
    if (kind) await page.select('#modal form select[name="kind"]', kind);
    await page.type('#modal form input[name="title"]', title);
    if (url) await page.type('#modal form input[name="url"]', url);
    await submitModal(page);
  }

  async function matrixRow(page, tree, path, { plusText }) {
    const title = path[path.length - 1];
    const tag = `${tree} / ${title}`;
    // Buttons present. v0.0.54 (item 2): a parent row's
    // buttons ride in its flyout's action row (still inside
    // the li in the DOM until the flyout opens), a leaf
    // row's in its row cluster span. Resolved by title
    // path (findRowByPath): a clone duplicates titles.
    // The resolver looks in BOTH places: the li's subtree
    // (flyout closed) and the open flyout in <body> (the
    // previous step's modal-launch pin + reveal can leave
    // this row's flyout open across the refresh — the
    // buttons then live in the body flyout, not the li).
    const resolveBtns = (tr, p) => {
      const all = [...document.querySelectorAll("li.tree-node")].filter((x) => x.dataset.navTree === tr);
      let parentId = "";
      let li = null;
      for (const seg of p) {
        li = all.find((x) => x.dataset.nodeTitle === seg && (x.dataset.nodeParent || "") === parentId);
        if (!li) return null;
        parentId = li.dataset.id ?? "";
      }
      const id = li.dataset.id ?? "";
      const q = (s) => li.querySelector(`:scope > .tree-row ${s}, .tree-flyout .tree-flyout-actions ${s}`);
      let b = { edit: q(".nav-edit"), add: q(".nav-add"), clone: q(".nav-clone") };
      if (!b.edit) {
        const fly = [...document.querySelectorAll(".tree-flyout.open")].find((f) =>
          [...f.querySelectorAll(":scope > .tree-flyout-actions button")].some((x) =>
            (x.getAttribute("hx-get") || x.dataset.url || "").includes(id)));
        if (fly) {
          const fq = (s) => fly.querySelector(`:scope > .tree-flyout-actions ${s}`);
          b = { edit: fq(".nav-edit"), add: fq(".nav-add"), clone: fq(".nav-clone") };
        }
      }
      if (!b.edit || !b.add || !b.clone) return null;
      return { edit: true, add: true, clone: true, cloneUrl: b.clone.dataset.url ?? "", cloneAction: b.clone.dataset.action ?? "" };
    };
    await page.waitForFunction(resolveBtns, { timeout: 8000 }, tree, path).catch(() => {});
    const btns = await page.evaluate(resolveBtns, tree, path) ?? { edit: false, add: false, clone: false, cloneUrl: "", cloneAction: "" };
    check(`${tag}: row has pencil + plus + clone`, btns.edit && btns.add && btns.clone, JSON.stringify(btns));
    check(`${tag}: clone uses the clone-item mechanism`, btns.cloneAction === "clone-item" && btns.cloneUrl.includes("/clone"), btns.cloneUrl);
    // Pencil → edit modal with the title.
    await clickRowBtn(page, tree, path, ".nav-edit");
    await waitModal(page);
    const editTitle = await page.evaluate(() => document.querySelector('#modal form input[name="title"]')?.value ?? "");
    check(`${tag}: pencil opens the edit modal`, editTitle === title, `got "${editTitle}"`);
    await cancelModal(page);
    // Plus → add modal with the right placement text.
    await clickRowBtn(page, tree, path, ".nav-add");
    await waitModal(page);
    const modalText = await page.evaluate(() => document.querySelector("#modal-body")?.textContent ?? "");
    check(`${tag}: + opens the add modal, placement "${plusText}"`, modalText.includes(plusText), modalText.slice(0, 200));
    await cancelModal(page);
    // Clone → a copy with a fresh id, in nav + data file.
    // v0.0.42: the row clone asks EUConfirm FIRST now (Figa's
    // rule — navbar clones always confirm), so the flow is:
    // click clone, assert the confirm names the row, confirm,
    // then the copy lands. (This block asserted the v0.0.41
    // instant clone; the confirm step is the new contract, and
    // nav-extras.test.mjs covers Cancel-clones-nothing.)
    const beforeIds = await page.evaluate((tr, t) =>
      [...document.querySelectorAll("li.tree-node")].filter((li) => li.dataset.navTree === tr && (li.dataset.nodeTitle === t || li.dataset.nodeTitle.startsWith(`${t} (copy`))).map((li) => li.dataset.id), tree, title);
    await clickRowBtn(page, tree, path, ".nav-clone");
    await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 8000 }).catch(() => {});
    const confirmText = await page.evaluate(() => document.getElementById("confirm-title")?.textContent ?? "");
    check(`${tag}: clone asks first (EUConfirm names the row)`, confirmText.includes(title), confirmText);
    await page.evaluate(() => document.getElementById("confirm-ok")?.click());
    await page.waitForFunction((tr, t, before) =>
      [...document.querySelectorAll("li.tree-node")].some((li) => li.dataset.navTree === tr && li.dataset.nodeTitle.startsWith(`${t} (copy`) && !before.includes(li.dataset.id)),
      { timeout: 8000 }, tree, title, beforeIds).catch(() => {});
    const copy = await page.evaluate((tr, t, before) => {
      const li = [...document.querySelectorAll("li.tree-node")].find((x) => x.dataset.navTree === tr && x.dataset.nodeTitle.startsWith(`${t} (copy`) && !before.includes(x.dataset.id));
      return li ? { id: li.dataset.id, title: li.dataset.nodeTitle } : null;
    }, tree, title, beforeIds);
    check(`${tag}: clone creates a copy in the nav (fresh id)`, !!copy, `before=${JSON.stringify(beforeIds)}`);
    check(`${tag}: clone opened no EDITOR modal (the confirm is the only dialog)`, await page.evaluate(() => !document.querySelector("#modal[open]")));
    if (copy) check(`${tag}: copy present in the data file`, dataText().includes(copy.id), `id=${copy.id}`);
    await sleep(300);
  }

  // ================= admin context =================
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await login(page, "admin", "admin");
  await page.waitForSelector('.side-nav li.tree-node[data-node-title="Virtualization"]');

  // ---- Bookmarks (seed rows) ----
  await matrixRow(page, "bookmarks", ["Virtualization"], { plusText: "inside the folder “Virtualization”" });
  await matrixRow(page, "bookmarks", ["wiki/"], { plusText: "directly after “wiki/”" });
  await matrixRow(page, "bookmarks", ["Docs", "Guides"], { plusText: "inside the folder “Guides”" });
  await matrixRow(page, "bookmarks", ["Docs", "Guides", "Setup"], { plusText: "directly after “Setup”" });

  // ---- Administrative: build the missing fixture cells ----
  await page.evaluate(() => document.querySelector('details[data-tree-id="admin"] summary .nav-add')?.click());
  // v0.0.44 (Fix 7): a root-level add now defaults the Type to
  // Folder, so creating a root LINK means choosing URL in the
  // dropdown first — exactly what a user does. (The My Bookmarks
  // fixtures below already pass kind explicitly.)
  await fillAdd(page, { title: "Zqx Admin Root Link", url: "https://example.com/admin-root", kind: "link" });
  check("admin fixture: root URL created", await waitRow(page, "admin", "Zqx Admin Root Link"));
  await clickRowBtn(page, "admin", ["Ubuntu Stuff"], ".nav-add");
  // v0.0.50 (item 2): an add INSIDE a folder defaults Type=URL
  // and a URL item now requires its URL — creating a nested
  // FOLDER means choosing Folder in the dropdown first.
  await fillAdd(page, { title: "Zqx Admin Nested Folder", kind: "folder" });
  check("admin fixture: nested folder created", await waitRow(page, "admin", "Zqx Admin Nested Folder"));
  await clickRowBtn(page, "admin", ["Ubuntu Stuff", "Zqx Admin Nested Folder"], ".nav-add");
  await fillAdd(page, { title: "Zqx Admin Nested Link", url: "https://example.com/admin-nested" });
  check("admin fixture: nested URL created", await waitRow(page, "admin", "Zqx Admin Nested Link"));

  await matrixRow(page, "admin", ["Ubuntu Stuff"], { plusText: "inside the folder “Ubuntu Stuff”" });
  await matrixRow(page, "admin", ["Zqx Admin Root Link"], { plusText: "directly after “Zqx Admin Root Link”" });
  await matrixRow(page, "admin", ["Ubuntu Stuff", "Zqx Admin Nested Folder"], { plusText: "inside the folder “Zqx Admin Nested Folder”" });
  await matrixRow(page, "admin", ["Ubuntu Stuff", "Zqx Admin Nested Folder", "Zqx Admin Nested Link"], { plusText: "directly after “Zqx Admin Nested Link”" });

  // ---- My Bookmarks default: build all four fixture cells ----
  await page.evaluate(() => document.querySelector('details[data-tree-id="my-bookmarks"] summary .nav-add')?.click());
  await fillAdd(page, { title: "Zqx My Root Folder", kind: "folder" });
  check("my fixture: root folder created", await waitRow(page, "my:default", "Zqx My Root Folder"));
  await page.evaluate(() => document.querySelector('details[data-tree-id="my-bookmarks"] summary .nav-add')?.click());
  await fillAdd(page, { title: "Zqx My Root Link", url: "https://example.com/my-root", kind: "link" });
  check("my fixture: root URL created", await waitRow(page, "my:default", "Zqx My Root Link"));
  await clickRowBtn(page, "my:default", ["Zqx My Root Folder"], ".nav-add");
  await fillAdd(page, { title: "Zqx My Nested Folder", kind: "folder" });
  check("my fixture: nested folder created", await waitRow(page, "my:default", "Zqx My Nested Folder"));
  await clickRowBtn(page, "my:default", ["Zqx My Root Folder", "Zqx My Nested Folder"], ".nav-add");
  await fillAdd(page, { title: "Zqx My Nested Link", url: "https://example.com/my-nested", kind: "link" });
  check("my fixture: nested URL created", await waitRow(page, "my:default", "Zqx My Nested Link"));

  await matrixRow(page, "my:default", ["Zqx My Root Folder"], { plusText: "New item inside “Zqx My Root Folder”" });
  await matrixRow(page, "my:default", ["Zqx My Root Link"], { plusText: "right after the item you clicked" });
  await matrixRow(page, "my:default", ["Zqx My Root Folder", "Zqx My Nested Folder"], { plusText: "New item inside “Zqx My Nested Folder”" });
  await matrixRow(page, "my:default", ["Zqx My Root Folder", "Zqx My Nested Folder", "Zqx My Nested Link"], { plusText: "right after the item you clicked" });
  await ctx.close();

  // ---- Task 2 E2E: fresh user clones the DEFAULT list header ----
  const ctx2 = await browser.createBrowserContext();
  const page2 = await ctx2.newPage();
  await page2.setViewport({ width: 1400, height: 900 });
  await login(page2, "sas", "operator");
  await page2.waitForSelector('details[data-tree-id="my-bookmarks"]');
  check("fresh user: no cloned-list sections yet",
    await page2.evaluate(() => ![...document.querySelectorAll("details.side-bookmarks")].some((d) => d.dataset.treeId.startsWith("my-list-"))));
  await page2.evaluate(() => document.querySelector('details[data-tree-id="my-bookmarks"] summary .nav-clone')?.click());
  await page2.waitForSelector("#modal form", { visible: true, timeout: 8000 });
  check("fresh user: default-list clone form opens", await page2.evaluate(() =>
    (document.querySelector("#modal-body")?.textContent ?? "").includes("Clone the")));
  await Promise.all([
    page2.waitForNavigation({ waitUntil: "networkidle0", timeout: 15000 }).catch(() => {}),
    page2.click('#modal form button[type="submit"]'),
  ]);
  await sleep(800);
  const cloned = await page2.evaluate(() => {
    const sec = [...document.querySelectorAll("details.side-bookmarks")].find((d) => d.dataset.treeId.startsWith("my-list-"));
    return sec ? { id: sec.dataset.treeId, label: sec.querySelector(".side-label")?.textContent.trim() ?? "" } : null;
  });
  check("fresh user: default-list clone lands (new list section in nav)", !!cloned, "no my-list-* section");
  if (cloned) check("fresh user: cloned list is the (copy)", cloned.label.includes("(copy)"), cloned.label);
  check("fresh user: cloned list present in the data file", dataText().includes("My Bookmarks (copy)"));
  await ctx2.close();
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGKILL");
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures ? `navbar-actions-matrix-browser: ${failures} FAILURE(S)` : "navbar-actions-matrix-browser: all passed");
process.exit(failures ? 1 : 0);


