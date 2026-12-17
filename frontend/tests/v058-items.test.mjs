// v0.0.58 — items 1–5 end to end, in a real Chromium (puppeteer).
// Item 1: autologout after 60 minutes (test seam shortens it) —
//   warning toast, all tabs log out together via the shared
//   timestamp + storage signal, fresh login works, dirty work
//   asks first (Stay snoozes, Log out discards).
// Item 2: the double-confirm Cancel — reset (Cancel on the 2nd
//   modal closes it, trees unchanged; Confirm on the 2nd submits),
//   the protected-delete two-step, single confirms, Esc.
// Item 3: delete-tree red flash — Manage switch + rename modal.
// Item 4: /buttonboard per-tree Add / Clone / Delete.
// Item 5: collapsed rail at 700/860/861/1000/1440/1920 — no
//   chevron, click/hover opens the submenu, Esc / elsewhere
//   closes, un-collapse restores the in-flow list.
//
// Run: node frontend/tests/v058-items.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v058-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
function startServer(port, data) {
  return spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: data, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: "ignore",
  });
}
async function waitForServer(base) {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${base}/`); if (r.ok) return; } catch { /* not up */ }
    await sleep(200);
  }
  throw new Error(`server did not come up: ${base}`);
}
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
let server = startServer(PORT, DATA);
try {
  await waitForServer(BASE);
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch({ headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  page.on("dialog", (d) => void d.accept());
  async function login(p) {
    await p.bringToFront().catch(() => {});
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', "admin");
    await p.type('input[name="password"]', "admin");
    await Promise.all([
      p.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
      p.click('button[type="submit"]').catch(() => p.keyboard.press("Enter")),
    ]);
    // Wait for the logged-in state, not a fixed sleep: the next
    // evaluate must not race the post-login navigation.
    for (let i = 0; i < 30; i++) {
      try { if (await p.evaluate(() => !!document.querySelector(".who"))) return; } catch { /* mid-navigation */ }
      await sleep(250);
    }
  }
  async function clickEl(p, sel) {
    const box = await p.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    if (!box) return false;
    await p.mouse.click(box.x, box.y);
    return true;
  }
  async function waitFor(p, fn, timeout = 20000, step = 250) {
    const t0 = Date.now();
    for (;;) {
      try { if (await p.evaluate(fn)) return true; } catch { /* navigation */ }
      if (Date.now() - t0 > timeout) return false;
      await sleep(step);
    }
  }
  const loggedIn = (p) => p.evaluate(() => !!document.querySelector(".who"));

  // ================= Item 1: autologout =================
  // page1: short seam (9 s total, warn at 4.5 s, 500 ms checks).
  // page2: long seam (own timer never fires) — it must log out
  // only through page1's storage signal.
  await page.evaluateOnNewDocument(() => {
    window.__AD4_AUTOLOGOUT = { totalMs: 9000, warnMs: 4500, checkMs: 500 };
  });
  await login(page);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const start1 = await ev(() => localStorage.getItem("eu_session_started_at"));
  check("item1: login writes the shared start timestamp", start1 !== null && Math.abs(Date.now() - Number(start1)) < 30000, `start=${start1}`);
  const page2 = await browser.newPage();
  await page2.setViewport({ width: 1440, height: 1000 });
  page2.on("dialog", (d) => void d.accept());
  await page2.evaluateOnNewDocument(() => {
    window.__AD4_AUTOLOGOUT = { totalMs: 60000, warnMs: 55000, checkMs: 500 };
  });
  await page2.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const start2 = await page2.evaluate(() => localStorage.getItem("eu_session_started_at"));
  check("item1: second tab reads the SAME start timestamp", start2 === start1, `start2=${start2}`);
  // Warning toast on page1 (~4.5 s in).
  const warned = await waitFor(page, () => {
    const t = document.querySelector("#toasts")?.innerText || "";
    return t.includes("logged out in");
  }, 12000);
  check("item1: warning toast appears before logout", warned === true);
  // Both tabs log out; page2 must follow page1 closely (signal).
  const t0 = Date.now();
  const p1Out = await waitFor(page, () => !document.querySelector(".who"), 25000);
  const t1 = Date.now();
  const p2Out = await waitFor(page2, () => !document.querySelector(".who"), 10000);
  const t2 = Date.now();
  check("item1: tab 1 logs out at the deadline", p1Out === true, `took ${t1 - t0}ms`);
  check("item1: tab 2 logs out with it (storage signal, not its own timer)", p2Out === true && t2 - t1 < 5000, `gap=${t2 - t1}ms`);
  const notice = await waitFor(page, () => (document.querySelector("#toasts")?.innerText || "").includes("logged out after 60 minutes"), 8000);
  check("item1: logged-out page says why (60-minute notice)", notice === true);
  // Fresh login works and starts a new 60 minutes.
  await login(page);
  const start3 = await ev(() => localStorage.getItem("eu_session_started_at"));
  check("item1: fresh login works and writes a new start timestamp", (await loggedIn(page)) === true && start3 !== null && start3 !== start1, `start3=${start3}`);
  await page2.close();
  // Dirty work asks first: make Manage dirty, force the deadline.
  await page.evaluateOnNewDocument(() => {
    window.__AD4_AUTOLOGOUT = { totalMs: 6000, warnMs: 3000, checkMs: 500 };
  });
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => {
    const cb = document.querySelector('form[action="/admin/trees/expand-defaults"] input[type="checkbox"]');
    if (cb) cb.click();
  });
  await sleep(400);
  const dirtyBefore = await ev(() => !!document.querySelector(".manage-form-dirty"));
  check("item1: Manage edit marks the form dirty (setup)", dirtyBefore === true);
  await ev(() => { localStorage.setItem("eu_session_started_at", String(Date.now() - 10000)); });
  const asked = await waitFor(page, () => {
    const d = document.getElementById("confirm-modal");
    return !!d?.open && (document.getElementById("confirm-title")?.textContent || "").includes("session has expired");
  }, 8000);
  check("item1: dirty work gets the discard prompt instead of a silent logout", asked === true);
  await clickEl(page, "#confirm-cancel");
  await sleep(600);
  const stayed = await ev(() => ({
    in: !!document.querySelector(".who"),
    snooze: localStorage.getItem("eu_autologout_snooze_until"),
    modalOpen: !!document.getElementById("confirm-modal")?.open,
  }));
  check("item1: Stay keeps the page (and snoozes 10 minutes)", stayed.in === true && stayed.snooze !== null && stayed.modalOpen === false, JSON.stringify(stayed));
  await ev(() => {
    localStorage.removeItem("eu_autologout_snooze_until");
    localStorage.setItem("eu_session_started_at", String(Date.now() - 10000));
  });
  const asked2 = await waitFor(page, () => !!document.getElementById("confirm-modal")?.open, 8000);
  check("item1: the prompt comes back after the snooze is cleared", asked2 === true);
  await clickEl(page, "#confirm-ok");
  const out2 = await waitFor(page, () => !document.querySelector(".who"), 15000);
  check("item1: Log out now logs out (dirty work discarded by choice)", out2 === true);
  // Back in, with the PRODUCTION timer (no seam) for the rest:
  // the test seam stays on the page otherwise and would log the
  // browser out 6 s after every re-login. This puppeteer has no
  // removeAllEvaluateOnNewDocument, so register a deleter — the
  // scripts run in registration order, so it runs after both
  // setters and clears the property before app.js reads it.
  await page.evaluateOnNewDocument(() => { delete window.__AD4_AUTOLOGOUT; });
  await page.evaluate(() => { localStorage.removeItem("eu_session_started_at"); });
  await login(page);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);

  // v0.0.63 (item 2): Administrative now starts hidden from
  // navbar + buttonboard by default. This harness's item 5/4
  // checks predate that and assume both trees visible, so
  // tick Administrative back on (both switches) first —
  // through the real Manage form endpoint.
  await ev(async () => {
    const body = new URLSearchParams({
      show_navbar_bookmarks_present: "1", show_navbar_bookmarks: "1",
      show_buttonboard_bookmarks_present: "1", show_buttonboard_bookmarks: "1",
      show_navbar_admin_present: "1", show_navbar_admin: "1",
      show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
      expand_bookmarks_present: "1", expand_bookmarks: "1",
      expand_admin_present: "1",
    });
    await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  });

  // ================= Item 5: collapsed rail =================
  for (const width of [700, 860, 861, 1000, 1440, 1920]) {
    await page.setViewport({ width, height: 1000 });
    await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
    await sleep(600);
    await ev(() => { localStorage.setItem("eu_sidebar_collapsed", "1"); });
    await page.reload({ waitUntil: "domcontentloaded" });
    await sleep(700);
    const rail = await ev(() => {
      const vis = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== "none" && r.width > 0 && r.height > 0;
      };
      const toggles = Array.from(document.querySelectorAll(".sidebar .tree-toggle")).filter(vis).length;
      const home = document.querySelector(".side-home");
      const head = document.querySelector("summary.side-bookmarks-head");
      const hr = home?.getBoundingClientRect();
      const br = head?.getBoundingClientRect();
      return {
        toggles,
        centred: hr && br ? Math.abs((hr.x + hr.width / 2) - (br.x + br.width / 2)) : null,
        bodyClass: document.body.className,
      };
    });
    check(`item5 w${width}: no chevron visible in the collapsed rail`, rail.toggles === 0, `visible toggles=${rail.toggles}`);
    check(`item5 w${width}: rail icons sit on one centre line`, rail.centred !== null && rail.centred <= 3, `offset=${rail.centred}`);
    // Click the Bookmarks header: its submenu opens as a flyout.
    await clickEl(page, "summary.side-bookmarks-head");
    await sleep(600);
    const opened = await ev(() => {
      const f = document.querySelector(".tree-flyout.open");
      if (!f) return null;
      const r = f.getBoundingClientRect();
      return { left: Math.round(r.left), text: f.textContent || "" };
    });
    check(`item5 w${width}: click opens the tree submenu`, opened !== null && opened.left >= 70 && /Virtualization|Docs/.test(opened.text), JSON.stringify(opened));
    // Hover the Administrative header: its flyout opens instead.
    const adminBox = await ev(() => {
      const heads = Array.from(document.querySelectorAll("summary.side-bookmarks-head"));
      const h = heads.find((x) => x.textContent.includes("Administrative"));
      if (!h) return null;
      const r = h.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    if (adminBox) {
      await page.mouse.move(adminBox.x, adminBox.y, { steps: 5 });
      await sleep(900);
      const hovered = await ev(() => {
        const fs = Array.from(document.querySelectorAll(".tree-flyout.open"));
        return fs.map((f) => (f.getAttribute("aria-label") || f.textContent || "").slice(0, 30));
      });
      // The app-wide pin contract (v3.7 §4): the click-PINNED
      // Bookmarks flyout survives a hover-open, so both are open
      // — hover must open Administrative, not close Bookmarks.
      check(`item5 w${width}: hover opens the other tree submenu`, hovered.some((s) => /Administrative/.test(s)), JSON.stringify(hovered));
    }
    // Esc closes the TOPMOST flyout first (v3.3 §1): one press
    // folds Administrative, the second folds the pinned one.
    await page.keyboard.press("Escape");
    await sleep(500);
    const afterEsc1 = await ev(() => Array.from(document.querySelectorAll(".tree-flyout.open")).map((f) => f.getAttribute("aria-label") || ""));
    check(`item5 w${width}: Esc closes the topmost submenu, pinned stays`, afterEsc1.length === 1 && /Bookmarks/.test(afterEsc1[0] || ""), JSON.stringify(afterEsc1));
    await page.keyboard.press("Escape");
    await sleep(500);
    check(`item5 w${width}: second Esc closes the pinned submenu`, (await ev(() => document.querySelectorAll(".tree-flyout.open").length)) === 0);
    // Click opens again; clicking elsewhere closes it.
    await clickEl(page, "summary.side-bookmarks-head");
    await sleep(500);
    await clickEl(page, "h1");
    await sleep(500);
    check(`item5 w${width}: click elsewhere closes the submenu`, (await ev(() => document.querySelectorAll(".tree-flyout.open").length)) === 0);
    await page.screenshot({ path: `/tmp/v058-rail-${width}.png` });
  }
  // Un-collapse: the in-flow list is back under its header, and a
  // header click toggles the details natively (no flyout).
  await page.setViewport({ width: 1440, height: 1000 });
  await ev(() => { localStorage.setItem("eu_sidebar_collapsed", "0"); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(700);
  const restored = await ev(() => {
    const det = document.querySelector("details.side-bookmarks[data-tree-id='bookmarks']");
    const ul = det?.querySelector(":scope > ul.side-bookmarks-list");
    return {
      ulInDetails: !!ul,
      ulVisible: !!ul && getComputedStyle(ul).display !== "none",
      flyouts: document.querySelectorAll(".tree-flyout.open").length,
    };
  });
  check("item5: un-collapse restores the in-flow list under its header", restored.ulInDetails === true && restored.ulVisible === true && restored.flyouts === 0, JSON.stringify(restored));
  const beforeToggle = await ev(() => document.querySelector("details.side-bookmarks[data-tree-id='bookmarks']").open);
  await clickEl(page, "summary.side-bookmarks-head");
  await sleep(500);
  const afterToggle = await ev(() => ({
    open: document.querySelector("details.side-bookmarks[data-tree-id='bookmarks']").open,
    flyouts: document.querySelectorAll(".tree-flyout.open").length,
  }));
  check("item5: expanded header click toggles the details, opens no flyout", afterToggle.open === !beforeToggle && afterToggle.flyouts === 0, JSON.stringify(afterToggle));
  // Expanded spot check: a parent row's flyout still works as before.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await ev(() => {
    const det = document.querySelector("details.side-bookmarks[data-tree-id='bookmarks']");
    if (det && !det.open) det.open = true;
  });
  await sleep(400);
  const virtBox = await ev(() => {
    const rows = Array.from(document.querySelectorAll("li.tree-node > .tree-row"));
    const row = rows.find((r) => r.textContent.includes("Virtualization"));
    if (!row) return null;
    const r = row.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (virtBox) {
    await page.mouse.move(virtBox.x, virtBox.y, { steps: 5 });
    await sleep(900);
    const fly = await ev(() => document.querySelectorAll(".tree-flyout.open").length);
    check("item5: expanded parent row still opens its flyout on hover", fly > 0, `open=${fly}`);
  } else {
    check("item5: expanded parent row still opens its flyout on hover", false, "Virtualization row not found");
  }

  // ================= Item 4: /buttonboard CRUD per tree =================
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  const bbSections = () => page.evaluate(() => {
    const out = [];
    for (const sec of document.querySelectorAll("section.bb-section")) {
      const h2 = sec.querySelector("h2");
      const btn = (cls) => !!h2?.querySelector(`.${cls}`);
      out.push({
        name: (h2?.textContent || "").trim().slice(0, 40),
        add: btn("bb-section-add"),
        clone: btn("bb-section-clone"),
        del: btn("bb-section-delete"),
      });
    }
    return out;
  });
  let secs = await bbSections();
  check("item4: Bookmarks section has Add + Clone, no Delete (built-in)", secs.some((s) => s.name.includes("Bookmarks") && s.add && s.clone && !s.del), JSON.stringify(secs));
  check("item4: Administrative section has Add + Clone, no Delete (built-in)", secs.some((s) => s.name.includes("Administrative") && s.add && s.clone && !s.del), JSON.stringify(secs));
  // Clone Bookmarks from its section button -> Bookmarks2 section.
  await ev(() => {
    const sec = [...document.querySelectorAll("section.bb-section")].find((s) => s.querySelector("h2")?.textContent.includes("Bookmarks"));
    sec?.querySelector(".bb-section-clone")?.click();
  });
  await sleep(1000);
  const bbClone = await ev(() => {
    const inp = document.querySelector("#modal-body input[name='name']");
    return { open: !!document.querySelector("#modal")?.open, value: inp?.value ?? null };
  });
  check("item4: section Clone opens the clone modal (suggests Bookmarks2)", bbClone.open === true && bbClone.value === "Bookmarks2", JSON.stringify(bbClone));
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await waitFor(page, () => document.querySelectorAll("section.bb-section").length >= 3, 15000);
  await sleep(600);
  secs = await bbSections();
  check("item4: cloned tree appears as its own section with Add + Clone + Delete", secs.some((s) => s.name.includes("Bookmarks2") && s.add && s.clone && s.del), JSON.stringify(secs));
  const bbUndo = await ev(() => (document.querySelector("#toasts")?.innerText || "").includes("Undo"));
  check("item4: clone from /buttonboard returns there with the Undo toast", bbUndo === true);
  // Add opens the add-item modal for THAT tree (form carries the clone id).
  const bb2Id = await ev(() => {
    const a = [...document.querySelectorAll("section.bb-section")].find((s) => s.querySelector("h2")?.textContent.includes("Bookmarks2"));
    return a?.dataset.treeId || null;
  });
  await ev(() => {
    const sec = [...document.querySelectorAll("section.bb-section")].find((s) => s.querySelector("h2")?.textContent.includes("Bookmarks2"));
    sec?.querySelector(".bb-section-add")?.click();
  });
  await sleep(1000);
  const addModal = await ev(() => {
    const f = document.querySelector("#modal-body form");
    const html = document.querySelector("#modal-body")?.innerHTML || "";
    return {
      open: !!document.querySelector("#modal")?.open,
      hasTitle: !!f?.querySelector("input[name='title'], input[name='name']"),
      treeMarker: html.includes("clone:") || html.includes("tree=") || (f?.getAttribute("hx-post") || "").includes("tree") || (f?.getAttribute("action") || "").includes("tree"),
      raw: (f?.getAttribute("hx-post") || f?.getAttribute("action") || "").slice(0, 120),
    };
  });
  check("item4: section Add opens the add-item modal for that tree", addModal.open === true && addModal.hasTitle === true && addModal.treeMarker === true, JSON.stringify({ ...addModal, raw: addModal.raw }));
  // Close the modal via Esc, then clone the clone with a duplicate name.
  await page.keyboard.press("Escape");
  await sleep(600);
  await ev(() => {
    const sec = [...document.querySelectorAll("section.bb-section")].find((s) => s.querySelector("h2")?.textContent.includes("Bookmarks2"));
    sec?.querySelector(".bb-section-clone")?.click();
  });
  await sleep(1000);
  await ev(() => {
    const i = document.querySelector("#modal-body input[name='name']");
    if (i) { i.focus(); i.select(); }
  });
  await page.type("#modal-body input[name='name']", "Bookmarks", { delay: 5 });
  await sleep(400);
  const bbDup = await ev(() => ({
    red: document.querySelector("#modal-body input[name='name']")?.classList.contains("field-error") ?? null,
    msgs: document.querySelectorAll("#modal-body .dup-error").length,
  }));
  check("item4: cloning to an existing name goes red (v0.0.57 dup check)", bbDup.red === true && bbDup.msgs === 1, JSON.stringify(bbDup));
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(800);
  check("item4: duplicate clone submit is blocked, modal stays open", (await ev(() => !!document.querySelector("#modal")?.open && !!document.querySelector("#modal-body form"))) === true);
  await page.keyboard.press("Escape");
  await sleep(500);
  // Delete the clone from its section: asks first, flashes red, Undo.
  // Clear stale toasts first: the earlier clone's own Undo toast
  // ("Cloned …") still sits in #toasts for its 20 s window, and
  // the undo poll below must only fire on the DELETE toast.
  await ev(() => { document.getElementById("toasts")?.replaceChildren(); });
  await ev(() => {
    window.__flashSeen = false;
    new MutationObserver((ms) => {
      for (const m of ms) if (m.type === "attributes" && document.querySelector(".nav-deleting")) window.__flashSeen = true;
    }).observe(document.documentElement, { attributes: true, subtree: true });
  });
  await ev(() => {
    const sec = [...document.querySelectorAll("section.bb-section")].find((s) => s.querySelector("h2")?.textContent.includes("Bookmarks2"));
    sec?.querySelector(".bb-section-delete")?.click();
  });
  await sleep(900);
  const bbDelAsk = await ev(() => ({ open: !!document.getElementById("confirm-modal")?.open, title: document.getElementById("confirm-title")?.textContent || null }));
  check("item4: section Delete asks first", bbDelAsk.open === true && /delete tree/i.test(bbDelAsk.title || ""), JSON.stringify(bbDelAsk));
  await clickEl(page, "#confirm-ok");
  // Poll while the old document still lives: the flash flag is
  // window-scoped, so a read after the redirect would miss it.
  let bbDel = { flash: false, undo: false, gone: false };
  for (let i = 0; i < 20; i++) {
    await sleep(100);
    try {
      bbDel = await ev(() => ({
        flash: window.__flashSeen === true,
        undo: (document.querySelector("#toasts")?.innerText || "").includes("Undo"),
        gone: ![...document.querySelectorAll("section.bb-section h2")].some((h) => h.textContent.includes("Bookmarks2")),
      }));
    } catch { /* mid-navigation */ }
    if (bbDel.flash) break;
  }
  await sleep(800);
  // (bbDel.flash was captured before the redirect; the rest is
  // read on the landing page — do not reference the Node-side
  // variable inside the page-side evaluate callback. Poll: the
  // 600 ms flash pushes the redirect later than the old
  // no-flash path, so a single read can land before the new
  // page's initPendingUndos has shown the toast.)
  let bbDelTail = { undo: false, gone: false };
  for (let i = 0; i < 40; i++) {
    try {
      bbDelTail = await ev(() => ({
        undo: (document.querySelector("#toasts")?.innerText || "").includes("Deleted"),
        gone: ![...document.querySelectorAll("section.bb-section h2")].some((h) => h.textContent.includes("Bookmarks2")),
      }));
    } catch { /* mid-navigation */ }
    if (bbDelTail.undo && bbDelTail.gone) break;
    await sleep(250);
  }
  bbDel = { flash: bbDel.flash, ...bbDelTail };
  check("item4: delete flashes red, shows Undo, removes the section", bbDel.flash === true && bbDel.undo === true && bbDel.gone === true, JSON.stringify(bbDel));
  check("item4: home board panel has NO section buttons (buttonboard only)", (await (async () => {
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await sleep(800);
    return page.evaluate(() => document.querySelectorAll(".bb-section-add, .bb-section-clone, .bb-section-delete").length);
  })()) === 0);

  // ================= Item 3: delete-tree red flash =================
  // Clone Bookmarks again (navbar clone), then delete via Manage.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await ev(() => {
    [...document.querySelectorAll("button.nav-clone.tree-name-clone")].find((b) => b.getAttribute("aria-label") === "Clone the Bookmarks tree")?.click();
  });
  await sleep(1000);
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await waitFor(page, () => Array.from(document.querySelectorAll(".tree-switch-tab")).some((a) => a.textContent.includes("Bookmarks2")), 15000).catch(() => {});
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  await ev(() => { [...document.querySelectorAll(".tree-switch-tab")].find((a) => a.textContent.includes("Bookmarks2"))?.click(); });
  await sleep(1200);
  await ev(() => {
    window.__flashSeen = false;
    window.__flashOn = null;
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === "attributes" && m.target.classList?.contains("nav-deleting")) {
          window.__flashSeen = true;
          window.__flashOn = (m.target.getAttribute("data-tree-flash") || m.target.tagName) + "";
        }
      }
    }).observe(document.documentElement, { attributes: true, subtree: true });
  });
  await ev(() => { document.getElementById("toasts")?.replaceChildren(); });
  await ev(() => { document.querySelector(".tree-admin button[hx-post$='/delete']")?.click(); });
  await sleep(900);
  await clickEl(page, "#confirm-ok");
  let flash1 = { seen: false, on: null, undo: false };
  for (let i = 0; i < 20; i++) {
    await sleep(100);
    try { flash1 = await ev(() => ({ seen: window.__flashSeen === true, on: window.__flashOn, undo: (document.querySelector("#toasts")?.innerText || "").includes("Undo") })); } catch { /* mid-navigation */ }
    if (flash1.seen) break;
  }
  await sleep(800);
  for (let i = 0; i < 40 && !flash1.undo; i++) {
    try { flash1.undo = await ev(() => (document.querySelector("#toasts")?.innerText || "").includes("Deleted")); } catch { /* mid-navigation */ }
    if (!flash1.undo) await sleep(250);
  }
  // flash1.seen was captured on the pre-redirect document by the
  // poll loop above — it must NOT be re-read after navigation
  // (window.__flashSeen does not survive the redirect).
  check("item3: Manage Delete tree flashes the section red before it goes", flash1.seen === true && flash1.undo === true, JSON.stringify(flash1));
  const gone1 = await waitFor(page, () => !Array.from(document.querySelectorAll(".tree-switch-tab")).some((a) => a.textContent.includes("Bookmarks2")), 15000);
  check("item3: the tree is gone after the flash + Undo toast", gone1 === true);
  // Rename-modal delete path: clone again, open Rename from the
  // navbar pencil, Delete from inside the modal.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(800);
  await ev(() => {
    [...document.querySelectorAll("button.nav-clone.tree-name-clone")].find((b) => b.getAttribute("aria-label") === "Clone the Bookmarks tree")?.click();
  });
  await sleep(1000);
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(1200);
  await ev(() => {
    window.__flashSeen = false;
    window.__flashOn = null;
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === "attributes" && m.target.classList?.contains("nav-deleting")) {
          window.__flashSeen = true;
          window.__flashOn = (m.target.getAttribute("data-tree-flash") || m.target.tagName) + "";
        }
      }
    }).observe(document.documentElement, { attributes: true, subtree: true });
  });
  await ev(() => {
    [...document.querySelectorAll("button.nav-edit.tree-name-edit")].find((b) => b.getAttribute("aria-label") === "Rename the Bookmarks2 tree")?.click();
  });
  await sleep(1000);
  const renameDel = await ev(() => {
    document.getElementById("toasts")?.replaceChildren();
    const b = [...document.querySelectorAll("#modal-body button")].find((x) => x.textContent.trim() === "Delete tree");
    if (!b) return { present: false };
    b.click();
    return { present: true };
  });
  check("item3: rename modal has a Delete tree button", renameDel.present === true);
  await sleep(900);
  await clickEl(page, "#confirm-ok");
  let flash2 = { seen: false, on: null, undo: false };
  for (let i = 0; i < 20; i++) {
    await sleep(100);
    try { flash2 = await ev(() => ({ seen: window.__flashSeen === true, on: window.__flashOn, undo: (document.querySelector("#toasts")?.innerText || "").includes("Undo") })); } catch { /* mid-navigation */ }
    if (flash2.seen) break;
  }
  await sleep(800);
  for (let i = 0; i < 40 && !flash2.undo; i++) {
    try { flash2.undo = await ev(() => (document.querySelector("#toasts")?.innerText || "").includes("Deleted")); } catch { /* mid-navigation */ }
    if (!flash2.undo) await sleep(250);
  }
  check("item3: rename-modal Delete tree flashes red too", flash2.seen === true && flash2.undo === true, JSON.stringify(flash2));
  // Clone still shows its animation (existing behaviour, unchanged).
  const cloneFlash = await ev(() => {
    const el = document.querySelector("[data-tree-flash='bookmarks']");
    return { hasTarget: !!el, cls: el?.className || null };
  });
  check("item3: flash targets exist on the nav (clone animation path intact)", cloneFlash.hasTarget === true, JSON.stringify(cloneFlash));

  // ================= Item 2: double-confirm Cancel =================
  // The shared confirm: Cancel on the 2nd modal, three cycles,
  // then the protected-delete two-step, then single confirms + Esc.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const nodesBefore = await ev(() => document.querySelectorAll("li.tree-node").length);
  for (let cycle = 1; cycle <= 3; cycle++) {
    await ev(() => {
      const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Reset to empty trees"));
      b?.click();
    });
    await sleep(800);
    const firstOpen = await ev(() => !!document.getElementById("confirm-modal")?.open);
    await clickEl(page, "#confirm-ok");
    await sleep(700);
    const secondOpen = await ev(() => ({
      open: !!document.getElementById("confirm-modal")?.open,
      title: document.getElementById("confirm-title")?.textContent || null,
    }));
    await clickEl(page, "#confirm-cancel");
    await sleep(700);
    const after = await ev(() => ({
      open: !!document.getElementById("confirm-modal")?.open,
      nodes: document.querySelectorAll("li.tree-node").length,
    }));
    check(`item2 reset cycle ${cycle}: Cancel on the 2nd modal closes it, trees unchanged`, firstOpen === true && secondOpen.open === true && /absolutely sure/i.test(secondOpen.title || "") && after.open === false && after.nodes === nodesBefore, JSON.stringify({ firstOpen, secondOpen, after }));
  }
  // Protected-delete two-step (direct call to the shared flow).
  await ev(() => {
    window.__dd = window.Ad4ConfirmDelete("post", "Test post", true, "Delete this post?", "Are you sure?");
    window.__dd.then((v) => { window.__ddResult = v; });
  });
  await sleep(500);
  await clickEl(page, "#confirm-ok");
  await sleep(600);
  const dd2 = await ev(() => ({ open: !!document.getElementById("confirm-modal")?.open, title: document.getElementById("confirm-title")?.textContent || null }));
  await clickEl(page, "#confirm-cancel");
  await sleep(600);
  const dd2After = await ev(() => ({ open: !!document.getElementById("confirm-modal")?.open, result: window.__ddResult }));
  check("item2: protected delete 2nd-modal Cancel closes it and returns false", /protected/i.test(dd2.title || "") && dd2After.open === false && dd2After.result === false, JSON.stringify({ dd2, dd2After }));
  await ev(() => {
    window.__dd = window.Ad4ConfirmDelete("post", "Test post", true, "Delete this post?", "Are you sure?");
    window.__dd.then((v) => { window.__ddResult = v; });
  });
  await sleep(500);
  await clickEl(page, "#confirm-ok");
  await sleep(600);
  await clickEl(page, "#confirm-ok");
  await sleep(600);
  const ddOk = await ev(() => ({ open: !!document.getElementById("confirm-modal")?.open, result: window.__ddResult }));
  check("item2: protected delete OK + OK returns true", ddOk.open === false && ddOk.result === true, JSON.stringify(ddOk));
  // Single confirm: Cancel, OK, Esc.
  const single = async (action) => {
    await ev(() => {
      window.__sc = window.EUConfirm("Single?", "One ask only.");
      window.__sc.then((v) => { window.__scResult = v; });
    });
    await sleep(500);
    if (action === "ok") await clickEl(page, "#confirm-ok");
    else if (action === "cancel") await clickEl(page, "#confirm-cancel");
    else await page.keyboard.press("Escape");
    await sleep(500);
    return ev(() => ({ open: !!document.getElementById("confirm-modal")?.open, result: window.__scResult }));
  };
  const sCancel = await single("cancel");
  check("item2: single confirm Cancel closes it and returns false", sCancel.open === false && sCancel.result === false, JSON.stringify(sCancel));
  const sOk = await single("ok");
  check("item2: single confirm OK returns true", sOk.open === false && sOk.result === true, JSON.stringify(sOk));
  const sEsc = await single("esc");
  check("item2: single confirm Esc closes it and returns false", sEsc.open === false && sEsc.result === false, JSON.stringify(sEsc));
  // DESTRUCTIVE, last: Confirm on the 2nd reset modal really resets.
  await ev(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Reset to empty trees"));
    b?.click();
  });
  await sleep(800);
  await clickEl(page, "#confirm-ok");
  await sleep(700);
  await clickEl(page, "#confirm-ok");
  const resetDone = await waitFor(page, () => location.search.includes("reset=empty") || document.querySelectorAll("li.tree-node").length === 0, 15000);
  check("item2: Confirm on the 2nd reset modal performs the reset", resetDone === true, `url=${await page.url()}`);
} catch (e) {
  console.log("HARNESS ERROR:", e?.message || e);
  failed++;
} finally {
  try { if (browser) await browser.close(); } catch { /* already closed */ }
  try { server.kill(); } catch { /* already dead */ }
  rmSync(DATA, { recursive: true, force: true });
  console.log(failed === 0 ? "PASS" : `FAIL (${failed} of ${passed + failed} checks failed)`);
  process.exit(failed === 0 ? 0 : 1);
}
