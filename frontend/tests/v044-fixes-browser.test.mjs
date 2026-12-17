
// admindash4 v0.0.44 — the six fixes, driven through the REAL UI
// in headless Chromium (per the verify-through-real-UI rule):
//   Fix 2: clone modals pre-select the prefilled name (tree clone
//          + My Bookmarks list clone: selectionStart 0 / End len).
//   Fix 3: left sidebar scroll position survives a full page
//          navigation (scroll → click CopyPasta → same offset),
//          and a ?hl= reveal landing wins over the restore.
//   Fix 4: duplicate tree rename / clone names surface as a
//          toast on the same page (no white error page, nothing
//          changed); a forced navigable error renders INSIDE the
//          app layout; an htmx caller still gets plain text.
//   Fix 5: anonymous visitors cannot arm any navbar drag (no
//          draggable, no toast, no mutation request).
//   Fix 6: the navbar visibility eye — (v0.0.45: the eye opens
//          the shared 2x2 grid; Kanban grayed for admin only once
//          ALL four boxes are off, undo offered, restored on
//          re-check; the Board homepage box flips the home panel
//          live.
//   Fix 7: the + modal's Type defaults — Folder at a tree's top
//          level, URL inside a folder; labels read Folder/URL;
//          switching the dropdown before saving works.
//
// Run: node frontend/tests/v044-fixes-browser.test.mjs
// (needs: cargo build --bins, node build.mjs)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v044-"));
const PORT = 11000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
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
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
const registryNames = () => readData().tree.trees.map((t) => t.name);

let browser;
try {
  await waitForServer();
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
  check("left nav mode", await page.evaluate(() => document.body.classList.contains("nav-left")));
  check("html stamps data-can-edit=true for admin", await page.evaluate(() => document.documentElement.dataset.canEdit === "true"));

  const waitModalForm = () => page.waitForFunction(() => !!document.querySelector("#modal-body form"), { timeout: 5000 });
  // Strict variants: #modal-body keeps the PREVIOUS form until the
  // next hx-get swaps it, so waiting for "a form" can read a stale
  // modal. These wait for the specific form each flow must show.
  const waitKindForm = () => page.waitForFunction(() => !!document.querySelector('#modal-body form select[name="kind"]'), { timeout: 5000 });
  // v0.0.45: the eye form's boxes are the shared 2x2 grid's.
  const waitVisForm = () => page.waitForFunction(() => !!document.querySelector('#modal-body form input[name="vis_homepage_anon"]'), { timeout: 5000 });
  // Real clicks, but tolerant of the nav refresh detaching a node
  // mid-click after a save: wait for a stable, connected element
  // and retry once on a detach error.
  const clickStable = async (sel) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.waitForFunction((s) => {
        const el = document.querySelector(s);
        return !!el && el.isConnected;
      }, { timeout: 5000 }, sel);
      await sleep(150);
      try { await page.click(sel); return; } catch (e) {
        if (attempt === 1 || !/detached/i.test(e.message)) throw e;
      }
    }
  };
  const waitModalClosed = () => page.waitForFunction(() => !document.getElementById("modal")?.open, { timeout: 5000 }).catch(() => {});
  const closeModal = async () => {
    await page.evaluate(() => document.getElementById("modal")?.close());
    await sleep(250);
  };
  const toastText = () => page.evaluate(() =>
    [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" | "));

  // ---------- Fix 2 + Fix 4: tree clone (select-all, duplicate) ----------
  await page.evaluate(() => {
    document.querySelector('details.side-bookmarks[data-tree-id="bookmarks"] summary .nav-clone')?.click();
  });
  await waitModalForm();
  const cloneSel = await page.evaluate(() => {
    const inp = document.querySelector('#modal-body form input[name="name"]');
    return inp ? { v: inp.value, s: inp.selectionStart, e: inp.selectionEnd } : null;
  });
  check("Fix2: tree clone name is prefilled + fully selected",
    !!cloneSel && cloneSel.v.length > 0 && cloneSel.s === 0 && cloneSel.e === cloneSel.v.length,
    JSON.stringify(cloneSel));
  // Fix 4: rename the clone target to an EXISTING tree name.
  // v0.0.57 (item 1): the live duplicate check flags it red and
  // blocks the submit client-side now — no request, no error
  // toast, no navigation. The server backstop (303 to ?error=)
  // is covered by v057-items.test.mjs; this checks the UI half.
  await page.evaluate(() => {
    const inp = document.querySelector('#modal-body form input[name="name"]');
    inp.value = "Administrative";
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await sleep(400);
  const dupClone = await page.evaluate(() => {
    const inp = document.querySelector('#modal-body form input[name="name"]');
    const msg = document.querySelector('#modal-body p.error.dup-error');
    return { fieldError: inp?.classList.contains("field-error"), msg: msg?.textContent?.trim() ?? null, msgVisible: !!msg && msg.offsetParent !== null };
  });
  check("Fix4: duplicate clone name goes red with the duplicate message",
    dupClone.fieldError === true && dupClone.msgVisible === true && (dupClone.msg ?? "").includes("already used"), JSON.stringify(dupClone));
  const treesBefore = registryNames().join(",");
  await page.click('#modal-body form button[type="submit"]');
  await sleep(600);
  check("Fix4: duplicate clone submit is blocked (modal stays open, still on the page)",
    (await page.evaluate(() => !!document.querySelector("#modal")?.open)) === true && new URL(page.url()).pathname === "/", page.url());
  check("Fix4: duplicate clone changed nothing", registryNames().join(",") === treesBefore, registryNames().join(","));
  await closeModal();

  // ---------- Fix 4: duplicate tree rename via the real modal ----------
  // v0.0.57 (item 1): same as the clone above — the live check
  // goes red and blocks the submit; no error toast any more.
  // Wait for the RENAME form itself, not just "a form":
  // #modal-body still holds the stale clone form until the
  // hx-get swaps it in, and typing into the stale input would
  // test nothing (the race that failed this check first).
  await page.evaluate(() => {
    document.querySelector('details.side-bookmarks[data-tree-id="bookmarks"] summary .nav-edit')?.click();
  });
  await page.waitForFunction(() => document.querySelector("#modal-body h2")?.textContent?.includes("Rename"), { timeout: 5000 });
  await page.evaluate(() => {
    const inp = document.querySelector('#modal-body form input[name="name"]');
    inp.value = "Administrative";
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await sleep(400);
  const dupRename = await page.evaluate(() => {
    const inp = document.querySelector('#modal-body form input[name="name"]');
    const msg = document.querySelector('#modal-body p.error.dup-error');
    return { fieldError: inp?.classList.contains("field-error"), msg: msg?.textContent?.trim() ?? null, msgVisible: !!msg && msg.offsetParent !== null };
  });
  check("Fix4: duplicate rename goes red with the duplicate message",
    dupRename.fieldError === true && dupRename.msgVisible === true && (dupRename.msg ?? "").includes("already used"), JSON.stringify(dupRename));
  await page.click('#modal-body form button[type="submit"]');
  await sleep(600);
  check("Fix4: duplicate rename submit is blocked (modal stays open)", (await page.evaluate(() => !!document.querySelector("#modal")?.open)) === true, page.url());
  check("Fix4: the tree is still called Bookmarks", registryNames().includes("Bookmarks"), registryNames().join(","));
  await closeModal();

  // ---------- Fix 4b: styled error page + htmx stays plain ----------
  const errResp = await page.goto(`${BASE}/admin/nodes/definitely-not-a-node/edit`, { waitUntil: "networkidle0" });
  const errHtml = await page.content();
  check("Fix4b: navigable error keeps its 404 status", errResp.status() === 404, `status=${errResp.status()}`);
  check("Fix4b: error renders inside the app layout",
    errHtml.includes("item not found") && errHtml.includes("Back to home") && (errHtml.includes("sidebar") || errHtml.includes("topbar")));
  const htmxErr = await page.evaluate(async () => {
    const r = await fetch("/admin/nodes/definitely-not-a-node/edit", { headers: { "HX-Request": "true" } });
    return { status: r.status, ct: r.headers.get("content-type") ?? "", body: (await r.text()).trim() };
  });
  check("Fix4b: htmx caller still gets the plain-text error",
    htmxErr.status === 404 && htmxErr.ct.includes("text/plain") && htmxErr.body === "item not found",
    JSON.stringify(htmxErr));

  // ---------- Fix 2: My Bookmarks list clone select-all ----------
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const hasListClone = await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".nav-clone")].find((b) => (b.getAttribute("hx-get") ?? "").includes("/bookmarks/lists/"));
    if (btn) { btn.click(); return true; }
    return false;
  });
  check("Fix2: a My Bookmarks list clone button exists", hasListClone);
  if (hasListClone) {
    await waitModalForm();
    const listSel = await page.evaluate(() => {
      const inp = document.querySelector('#modal-body form input[name="name"]');
      return inp ? { v: inp.value, s: inp.selectionStart, e: inp.selectionEnd } : null;
    });
    check("Fix2: list clone name is prefilled + fully selected",
      !!listSel && listSel.v.length > 0 && listSel.s === 0 && listSel.e === listSel.v.length,
      JSON.stringify(listSel));
    await closeModal();
  }

  // ---------- Fix 7: Type defaults by level ----------
  const openPlus = async (finder) => {
    // Snapshot first: the wait must see the FRESH form, not the
    // stale one #modal-body still holds from the previous modal.
    const before = await page.evaluate(() => document.querySelector("#modal-body")?.innerHTML ?? "");
    await page.evaluate(finder);
    await page.waitForFunction((b) => {
      const mb = document.querySelector("#modal-body");
      return !!mb && mb.innerHTML !== b && !!mb.querySelector('form select[name="kind"]');
    }, { timeout: 5000 }, before);
    return page.evaluate(() => {
      const sel = document.querySelector('#modal-body form select[name="kind"]');
      return sel ? { value: sel.value, options: [...sel.options].map((o) => o.textContent.trim()) } : null;
    });
  };
  // Header + (top level) → Folder.
  let kind = await openPlus(() => {
    document.querySelector('details.side-bookmarks[data-tree-id="bookmarks"] summary .nav-add')?.click();
  });
  check("Fix7: header + defaults to Folder", kind?.value === "folder", JSON.stringify(kind));
  check("Fix7: options are labelled Folder / URL",
    !!kind && kind.options[0] === "Folder" && kind.options[1] === "URL", JSON.stringify(kind?.options));
  await closeModal();
  // Folder row's + (inside Virtualization) → URL.
  // v0.0.54 (item 2): the folder's + lives in its flyout's
  // action row now — hover the row until the flyout opens,
  // then click the action row's + (a real mouse path, so the
  // hover unit stays open en route).
  await page.evaluate(() => {
    const li = [...document.querySelectorAll('.side-nav li.tree-node')].find((x) => x.dataset.nodeTitle === "Virtualization");
    const r = li?.querySelector(':scope > .tree-row')?.getBoundingClientRect();
    if (r) window.__v044FolderPt = { x: r.left + 40, y: r.top + r.height / 2 };
  });
  const fpt = await page.evaluate(() => window.__v044FolderPt);
  await page.mouse.move(fpt.x, fpt.y, { steps: 8 });
  await page.waitForSelector(".tree-flyout.open .tree-flyout-actions .nav-add", { timeout: 5000 });
  kind = await openPlus(() => {
    document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-add")?.click();
  });
  check("Fix7: folder + defaults to URL", kind?.value === "link", JSON.stringify(kind));
  // Switch to Folder and save — the created node must be a folder (no URL).
  await page.evaluate(() => {
    const sel = document.querySelector('#modal-body form select[name="kind"]');
    sel.value = "folder";
    const title = document.querySelector('#modal-body form input[name="title"]');
    title.value = "ZZ FOLDER";
    title.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.click('#modal-body form button[type="submit"]');
  await waitModalClosed();
  await sleep(600);
  const zz = (() => {
    const find = (nodes) => { for (const n of nodes) { if (n.title === "ZZ FOLDER") return n; const f = find(n.children ?? []); if (f) return f; } return null; };
    return find(readData().tree.nodes);
  })();
  check("Fix7: switching to Folder before saving creates a folder (no URL)",
    !!zz && (zz.url === null || zz.url === undefined), JSON.stringify(zz && { title: zz.title, url: zz.url }));
  // Root link row's + → Folder (same level as a top-level link).
  // Direct children of the section's root <ul> only — a nested
  // link would (correctly) default to URL instead.
  kind = await openPlus(() => {
    const li = [...document.querySelectorAll('.side-nav details[data-tree-id="bookmarks"] > ul > li.tree-node')]
      .find((x) => x.querySelector(':scope > .tree-row a'));
    li?.querySelector(':scope > .tree-row .nav-add')?.click();
  });
  check("Fix7: root link + defaults to Folder", kind?.value === "folder", JSON.stringify(kind));
  await closeModal();

  // ---------- Fix 6: visibility eye ----------
  const eyeClick = async (href) => {
    await closeModal();
    const itemPt = await page.evaluate((h) => {
      const item = [...document.querySelectorAll(".side-apps .app-item")].find((x) => x.querySelector(`a[href="${h}"]`));
      if (!item) return null;
      item.scrollIntoView({ block: "center" });
      const r = item.getBoundingClientRect();
      return { x: r.left + 30, y: r.top + r.height / 2 };
    }, href);
    if (!itemPt) return false;
    await page.mouse.move(itemPt.x, itemPt.y, { steps: 6 });
    // v0.0.54 (item 2): the eye is back IN the row (no
    // cluster for app rows) — hover reveals it in place;
    // wait until THIS row's eye is visible, then click
    // it at its centre.
    const opened = await page.waitForFunction((h) => {
      const item = [...document.querySelectorAll(".side-apps .app-item")].find((x) => x.querySelector(`a[href="${h}"]`));
      const eye = item?.querySelector(":scope > .nav-vis");
      return !!eye && getComputedStyle(eye).visibility === "visible";
    }, { timeout: 5000 }, href).then(() => true).catch(() => false);
    if (!opened) return false;
    const pt = await page.evaluate((h) => {
      const item = [...document.querySelectorAll(".side-apps .app-item")].find((x) => x.querySelector(`a[href="${h}"]`));
      const r = item.querySelector(":scope > .nav-vis").getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, href);
    await page.mouse.move(pt.x, pt.y, { steps: 6 });
    await page.mouse.click(pt.x, pt.y);
    return true;
  };
  check("Fix6: Kanban eye is clickable", await eyeClick("/kanban"));
  await waitVisForm();
  const visForm = await page.evaluate(() => {
    const f = document.querySelector("#modal-body form");
    return {
      title: document.querySelector("#modal-body h2, #modal .modal-title")?.textContent ?? "",
      boxes: [...f.querySelectorAll('input[type="checkbox"]')].map((b) => ({ name: b.name, checked: b.checked, label: b.closest("label")?.textContent.trim() ?? "" })),
    };
  });
  check("Fix6: modal is titled with the app name", visForm.title.includes("Kanban"), visForm.title);
  // Prefilled from the app's CURRENT visibility (the seed has
  // Kanban's homepage flags OFF — it has no home panel — and both
  // navbar flags on; assert against the data file, not a guess).
  // v0.0.45: the modal renders the SAME 2x2 grid as Manage — four
  // boxes (Homepage/Navbar x Logged out/Logged in).
  const kanbanVis = readData().apps.find((a) => a.id === "kanban").visibility;
  const byName = Object.fromEntries(visForm.boxes.map((b) => [b.name, b.checked]));
  const gridHeads = await page.evaluate(() => document.querySelector("#modal-body form")?.textContent ?? "");
  check("Fix6: the shared 2x2 grid, prefilled from the data",
    visForm.boxes.length === 4
      && byName.vis_homepage_anon === kanbanVis.homepage_anon
      && byName.vis_homepage_user === kanbanVis.homepage_user
      && byName.vis_navbar_anon === kanbanVis.navbar_anon
      && byName.vis_navbar_user === kanbanVis.navbar_logged_in
      && gridHeads.includes("Homepage") && gridHeads.includes("Navbar")
      && gridHeads.includes("Logged out") && gridHeads.includes("Logged in"),
    JSON.stringify(visForm.boxes));
  // Graying rule (v0.0.49, superseding v0.0.45's all-four-off
  // rule): the row grays ⟺ BOTH logged-out boxes are off. The
  // flow below still holds under the new truth table: uncheck
  // every box (both anon off → grayed), then re-check
  // navbar_anon — a logged-out box — which un-grays it.
  for (const n of ["vis_homepage_anon", "vis_homepage_user", "vis_navbar_anon", "vis_navbar_user"]) {
    const st = await page.evaluate((name) => document.querySelector(`#modal-body form input[name="${name}"]`)?.checked, n);
    if (st) await clickStable(`#modal-body form input[name="${n}"]`);
  }
  await page.click('#modal-body form button[type="submit"]');
  await sleep(1000);
  check("Fix6: undo toast offered for the visibility change", (await toastText()).includes("Undo"), await toastText());
  check("Fix6: admin sees Kanban grayed (nav-hidden) once it is shown nowhere",
    await page.evaluate(() => !!document.querySelector('.side-apps a[href="/kanban"].nav-hidden')));
  // Restore via the modal again.
  check("Fix6: eye still clickable on the grayed row", await eyeClick("/kanban"));
  await waitVisForm();
  await clickStable('#modal-body form input[name="vis_navbar_anon"]');
  await page.click('#modal-body form button[type="submit"]');
  await sleep(1000);
  check("Fix6: re-checking a logged-out box (navbar_anon) restores the row (no longer grayed)",
    await page.evaluate(() => !document.querySelector('.side-apps a[href="/kanban"].nav-hidden')));

  // Homepage checkbox from the homepage itself (Message Board
  // panel — the seed app whose homepage flag is ON with its panel
  // enabled; the Links panel's seed homepage flag is off).
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("Fix6: Board panel present on the homepage before",
    await page.evaluate(() => !!document.querySelector("#panel-board")));
  check("Fix6: Board eye is clickable", await eyeClick("/board"));
  await waitVisForm();
  // The viewer here is logged in, so the Homepage box that owns
  // this panel is the Logged-in one (vis_homepage_user).
  await clickStable('#modal-body form input[name="vis_homepage_user"]');
  await page.click('#modal-body form button[type="submit"]');
  await sleep(1200);
  check("Fix6: unchecking Homepage (logged in) removes the panel live (no reload)",
    await page.evaluate(() => !document.querySelector("#panel-board")));
  check("Fix6: Board eye clickable again", await eyeClick("/board"));
  await waitVisForm();
  await clickStable('#modal-body form input[name="vis_homepage_user"]');
  await page.click('#modal-body form button[type="submit"]');
  await sleep(1200);
  check("Fix6: re-checking Homepage (logged in) restores the panel",
    await page.evaluate(() => !!document.querySelector("#panel-board")));

  // ---------- Fix 5 + anon side of Fix 6 ----------
  const ctx = await browser.createBrowserContext();
  const anon = await ctx.newPage();
  await anon.setViewport({ width: 1440, height: 1000 });
  const mutations = [];
  await anon.on("request", (r) => {
    if (r.method() === "POST" && /drag|reorder/.test(r.url())) mutations.push(r.url());
  });
  await anon.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("Fix5: anon html stamps data-can-edit=false",
    await anon.evaluate(() => document.documentElement.dataset.canEdit === "false"));
  check("Fix6: anon does not see the eye buttons",
    await anon.evaluate(() => document.querySelectorAll(".nav-vis").length === 0));
  const dragAttempt = async (sel, dy) => {
    const pt = await anon.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + 30, y: r.top + r.height / 2 };
    }, sel);
    if (!pt) return false;
    await anon.mouse.move(pt.x, pt.y);
    await anon.mouse.down();
    await sleep(120);
    for (let i = 1; i <= 10; i++) { await anon.mouse.move(pt.x, pt.y + dy * (i / 10)); await sleep(30); }
    await sleep(300);
    await anon.mouse.up();
    await sleep(300);
    return true;
  };
  await dragAttempt(".side-nav li.tree-node > .tree-row", 90);
  await dragAttempt('details.side-bookmarks[data-tree-id="bookmarks"] > summary', 90);
  check("Fix5: anon drag attempts fire no mutation requests", mutations.length === 0, mutations.join(","));
  check("Fix5: anon drag attempts show no 'not allowed' toast",
    await anon.evaluate(() => ![...document.querySelectorAll(".toast")].some((t) => /not allowed/i.test(t.textContent))));
  check("Fix5: anon rows never became draggable",
    await anon.evaluate(() => ![...document.querySelectorAll(".side-nav li.tree-node")].some((li) => li.draggable)));
  await ctx.close();

  // ---------- Fix 3: sidebar scroll survives navigation ----------
  await page.setViewport({ width: 1280, height: 700 });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  // Scroll the sidebar so the CopyPasta link is VISIBLE (like a
  // user who scrolled down to it), record the offset, then click
  // with the real mouse — page.click() would scroll-into-view
  // first and move the very offset being tested.
  const cpPoint = await page.evaluate(() => {
    // Open the trees with real summary CLICKS — a programmatic
    // .open=true does not record the user's explicit choice for
    // the Administrative tree (v0.0.34 §7), so the next page
    // would close it by design and the scroll clamp would be
    // the app's intent, not a restore failure.
    document.querySelectorAll(".side-nav details").forEach((d) => {
      if (!d.open) d.querySelector("summary")?.click();
    });
    const nav = document.querySelector(".side-nav");
    const link = document.querySelector('.side-apps a[href="/copypasta"]');
    const nr = nav.getBoundingClientRect();
    const lr = link.getBoundingClientRect();
    nav.scrollTop += (lr.top - nr.top) - 120;
    return null;
  });
  await sleep(150);
  const savedY = await page.evaluate(() => document.querySelector(".side-nav").scrollTop);
  const cpRect = await page.evaluate(() => {
    const r = document.querySelector('.side-apps a[href="/copypasta"]').getBoundingClientRect();
    return { x: r.left + 24, y: r.top + r.height / 2 };
  });
  check("Fix3: sidebar scrolled to a known offset with CopyPasta visible", savedY >= 150, `scrollTop=${savedY}`);
  await sleep(30); // click fast: the pagehide flush, not the debounce, must carry it
  // CopyPasta holds an SSE stream open, so networkidle0 never
  // settles there — wait for the navigation + the new sidebar.
  await Promise.all([
    page.waitForNavigation({ waitUntil: "load", timeout: 15000 }),
    page.mouse.click(cpRect.x, cpRect.y),
  ]);
  await page.waitForFunction(() => !!document.querySelector(".side-nav"), { timeout: 10000 });
  await sleep(400);
  const restoredY = await page.evaluate(() => document.querySelector(".side-nav")?.scrollTop ?? -1);
  check("Fix3: sidebar scroll survives navigation to CopyPasta",
    Math.abs(restoredY - savedY) <= 44, `saved=${savedY} restored=${restoredY}`);
  // Reveal wins: clone a tree from the navbar; the landing carries
  // ?hl= and must reveal the new section, not restore the offset.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    document.querySelector('details.side-bookmarks[data-tree-id="bookmarks"] summary .nav-clone')?.click();
  });
  await waitModalForm();
  await page.evaluate(() => {
    const inp = document.querySelector('#modal-body form input[name="name"]');
    inp.value = "ScrollTest Tree";
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }).catch(() => {}),
    page.click('#modal-body form button[type="submit"]'),
  ]);
  await sleep(900);
  const reveal = await page.evaluate(() => {
    const nav = document.querySelector(".side-nav");
    const sec = [...document.querySelectorAll(".side-nav details.side-bookmarks")]
      .find((d) => (d.querySelector("summary")?.textContent ?? "").includes("ScrollTest"));
    if (!nav || !sec) return { found: false };
    const nr = nav.getBoundingClientRect();
    const sr = sec.querySelector("summary").getBoundingClientRect();
    return { found: true, visible: sr.top >= nr.top - 2 && sr.bottom <= nr.bottom + 40 };
  });
  check("Fix3: a ?hl= landing reveals the cloned section (restore skipped)", reveal.found && reveal.visible, JSON.stringify(reveal));
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(400);
}
console.log(failures === 0 ? "v044-fixes-browser: all passed" : `v044-fixes-browser: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


