// v0.0.59 — items 2–4 end to end, in a real Chromium (puppeteer).
// Item 2: ButtonBoard "+ + New top-level item" is one + now —
//   the label lost its own fullwidth ＋ (it lives in the i18n
//   string, the button already renders a plus icon), and the
//   icon-less nav button in Manage gained the icon instead, so
//   both render icon + clean text. Sweep: no button anywhere on
//   the checked pages renders a plus icon AND a label starting
//   with +/＋. Clone tree is unchanged.
// Item 3: the gap between /buttonboard tree sections — measured
//   before (baseline: 0px) and after at 1440px and 360px; tiles
//   unchanged, no overflow.
// Item 4: "+ New Tree" in the /buttonboard head, right after the
//   Autosort control — the existing +New Tree modal (icon
//   required, dup-name check, discard warning on outside-click
//   with typed text), and the new tree appears as its own section
//   on /buttonboard and in Manage.
//
// Run: node frontend/tests/v059-items.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v059-"));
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
  async function login(p, user = "admin", pass = "admin") {
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', user);
    await p.type('input[name="password"]', pass);
    await Promise.all([
      p.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
      p.click('button[type="submit"]').catch(() => p.keyboard.press("Enter")),
    ]);
    for (let i = 0; i < 30; i++) {
      try {
        if (await p.evaluate(() => !!document.querySelector(".who"))) {
        // v0.0.63: Administrative starts hidden from navbar +
        // buttonboard. Item 3/4 measure the gaps between the
        // Bookmarks and Administrative sections (and the new
        // tree's), so tick Administrative back on (both
        // switches) through the real Manage form endpoint.
        // My Bookmarks stays hidden: it was never a ButtonBoard
        // section before v0.0.63, and ticking it on would add
        // a fourth section item 4 does not expect.
        await p.evaluate(async () => {
          const body = new URLSearchParams({
            show_navbar_admin_present: "1", show_navbar_admin: "1",
            show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
          });
          await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
        });
          return;
        }
      } catch { /* mid-navigation */ }
      await sleep(250);
    }
  }
  async function waitFor(p, fn, timeout = 20000, step = 250) {
    const t0 = Date.now();
    for (;;) {
      try { if (await p.evaluate(fn)) return true; } catch { /* navigation */ }
      if (Date.now() - t0 > timeout) return false;
      await sleep(step);
    }
  }
  // Gap between the bottom of one .bb-section and the top of the
  // next, in px (0 when the sections touch, as on the baseline).
  async function sectionGaps() {
    return ev(() => {
      const secs = Array.from(document.querySelectorAll(".bb-page .bb-section"));
      const gaps = [];
      for (let i = 1; i < secs.length; i++) {
        gaps.push(Math.round(secs[i].getBoundingClientRect().top - secs[i - 1].getBoundingClientRect().bottom));
      }
      return gaps;
    });
  }
  // Any button on this page that renders BOTH a plus icon and a
  // label starting with +/＋ — the double-plus shape.
  async function doublePlusButtons() {
    return ev(() => Array.from(document.querySelectorAll("button")).filter((b) => {
      const hasPlusIcon = !!b.querySelector('use[href$="#plus"]');
      const text = (b.textContent || "").trim();
      return hasPlusIcon && (text.startsWith("+") || text.startsWith("＋"));
    }).map((b) => (b.textContent || "").trim().slice(0, 40)));
  }

  await login(page);

  // ================= Item 2: one + on the Add button =================
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const addBtn = await ev(() => {
    const b = Array.from(document.querySelectorAll(".bb-section-add")).find((x) => (x.textContent || "").includes("New top-level item"));
    if (!b) return null;
    return {
      text: (b.textContent || "").trim(),
      plusCount: ((b.textContent || "").match(/[+＋]/g) || []).length,
      hasPlusIcon: !!b.querySelector('use[href$="#plus"]'),
    };
  });
  check("item2: Add button text is exactly one + (icon) + clean text", addBtn !== null && addBtn.plusCount === 0 && addBtn.hasPlusIcon === true && addBtn.text === "New top-level item", JSON.stringify(addBtn));
  const cloneBtn = await ev(() => {
    const b = Array.from(document.querySelectorAll(".bb-section-clone"))[0];
    return b ? (b.textContent || "").trim() : null;
  });
  check("item2: Clone tree button unchanged", cloneBtn === "Clone tree", JSON.stringify(cloneBtn));
  const bbDoubles = await doublePlusButtons();
  check("item2: no double-plus button on /buttonboard", bbDoubles.length === 0, JSON.stringify(bbDoubles));
  // The Manage nav button (icon-less before) now carries the icon
  // and the same clean text — exactly one + there too.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const manageAdd = await ev(() => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes("New top-level item"));
    if (!b) return null;
    return {
      text: (b.textContent || "").trim(),
      plusInText: ((b.textContent || "").match(/[+＋]/g) || []).length,
      hasPlusIcon: !!b.querySelector('use[href$="#plus"]'),
    };
  });
  check("item2: Manage add button is icon + clean text (one +)", manageAdd !== null && manageAdd.plusInText === 0 && manageAdd.hasPlusIcon === true && manageAdd.text === "New top-level item", JSON.stringify(manageAdd));
  const manageDoubles = await doublePlusButtons();
  check("item2: no double-plus button on Manage", manageDoubles.length === 0, JSON.stringify(manageDoubles));
  // Widgets header: text-only ＋ buttons, no icon — still one +.
  await page.goto(`${BASE}/widgets`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const widgetsDoubles = await doublePlusButtons();
  const widgetsNew = await ev(() => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").trim().startsWith("＋ New"));
    return b ? { text: (b.textContent || "").trim(), hasPlusIcon: !!b.querySelector('use[href$="#plus"]') } : null;
  });
  check("item2: Widgets '+ New' stays a single text ＋ (no icon added)", widgetsNew !== null && widgetsNew.hasPlusIcon === false, JSON.stringify(widgetsNew));
  check("item2: no double-plus button on /widgets", widgetsDoubles.length === 0, JSON.stringify(widgetsDoubles));

  // ================= Item 3: section spacing =================
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const gaps1440 = await sectionGaps();
  const tiles1440 = await ev(() => document.querySelectorAll(".bb-page .bb-grid > *").length);
  check("item3: sections clearly separated at 1440px (gap >= 20px)", gaps1440.length > 0 && gaps1440.every((g) => g >= 20), JSON.stringify(gaps1440));
  check("item3: tiles present at 1440px", tiles1440 > 0, `tiles=${tiles1440}`);
  const overflow1440 = await ev(() => document.documentElement.scrollWidth > window.innerWidth);
  check("item3: no horizontal overflow at 1440px", overflow1440 === false);
  await page.setViewport({ width: 360, height: 800 });
  await sleep(600);
  const gaps360 = await sectionGaps();
  const tiles360 = await ev(() => document.querySelectorAll(".bb-page .bb-grid > *").length);
  check("item3: sections clearly separated at 360px (gap >= 20px)", gaps360.length > 0 && gaps360.every((g) => g >= 20), JSON.stringify(gaps360));
  check("item3: same tile count at 360px (grid unchanged)", tiles360 === tiles1440, `tiles360=${tiles360} tiles1440=${tiles1440}`);
  const overflow360 = await ev(() => document.documentElement.scrollWidth > window.innerWidth);
  check("item3: no horizontal overflow at 360px", overflow360 === false);
  await page.setViewport({ width: 1440, height: 1000 });
  await sleep(400);

  // ================= Item 4: + New Tree in the head =================
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const headBtn = await ev(() => {
    const actions = document.querySelector(".bb-head span.actions");
    if (!actions) return null;
    const kids = Array.from(actions.children).map((el) => ({
      tag: el.tagName.toLowerCase(),
      cls: el.className || "",
      text: (el.textContent || "").trim().slice(0, 30),
      x: Math.round(el.getBoundingClientRect().x),
    }));
    const btn = Array.from(actions.querySelectorAll("button")).find((b) => (b.textContent || "").includes("New Tree"));
    return { kids, found: !!btn, btnText: btn ? (btn.textContent || "").trim() : null };
  });
  check("item4: + New Tree button is in the head actions", headBtn !== null && headBtn.found === true, JSON.stringify(headBtn));
  check("item4: button sits after Autosort and before Tags in all trees", headBtn !== null && (() => {
    const order = headBtn.kids.map((k) => (k.text.includes("Autosort") ? "autosort" : k.text.includes("New Tree") ? "newtree" : k.text.includes("Tags in all") ? "tags" : "?"));
    return order.indexOf("autosort") !== -1 && order.indexOf("newtree") === order.indexOf("autosort") + 1 && order.indexOf("tags") === order.indexOf("newtree") + 1;
  })(), JSON.stringify(headBtn?.kids));
  // Anonymous visitors must not see it (admin-only modal behind it).
  // A fresh browser CONTEXT: pages in the default context share the
  // admin session (cookies + localStorage), so a plain newPage()
  // would still be logged in as admin here.
  const anonCtx = await browser.createBrowserContext();
  const anon = await anonCtx.newPage();
  await anon.setViewport({ width: 1440, height: 1000 });
  await anon.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const anonSees = await anon.evaluate(() => Array.from(document.querySelectorAll(".bb-head button")).some((b) => (b.textContent || "").includes("New Tree")));
  check("item4: anonymous visitors do not see + New Tree", anonSees === false);
  await anonCtx.close();
  // v0.0.74: editor is power, Button Board read-only by
  // default — neither + New Tree nor Add.
  const edCtx = await browser.createBrowserContext();
  const ed = await edCtx.newPage();
  await ed.setViewport({ width: 1440, height: 1000 });
  await login(ed, "editor", "editor");
  await ed.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const edSees = await ed.evaluate(() => ({
    newTree: Array.from(document.querySelectorAll(".bb-head button")).some((b) => (b.textContent || "").includes("New Tree")),
    add: document.querySelectorAll(".bb-section-add").length,
  }));
  check("item4: editors (power, BB RO) see neither + New Tree nor Add", edSees.newTree === false && edSees.add === 0, JSON.stringify(edSees));
  await edCtx.close();
  // Click -> the existing +New Tree modal.
  await ev(() => {
    Array.from(document.querySelectorAll(".bb-head button")).find((b) => (b.textContent || "").includes("New Tree"))?.click();
  });
  const modalOpen = await waitFor(page, () => !!document.querySelector("#modal-body form[data-new-tree-form]"), 10000);
  check("item4: click opens the +New Tree modal", modalOpen === true);
  // Save with no icon: blocked, error line shows, modal stays open.
  // (Type the name first: the name field is `required`, so an empty
  // name stops the submit in the browser before the icon check runs.)
  await page.type('#modal-body input[name="name"]', "V059 Harness Tree");
  await sleep(200);
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  await sleep(600);
  const noIcon = await ev(() => ({
    modalStillOpen: !!document.querySelector("#modal-body form"),
    err: document.querySelector("#modal-body [data-new-tree-icon-error]")?.hidden === false,
    errText: document.querySelector("#modal-body [data-new-tree-icon-error]")?.textContent?.trim() || null,
  }));
  check("item4: tree without an icon is refused", noIcon.modalStillOpen === true && noIcon.err === true && /icon/i.test(noIcon.errText || ""), JSON.stringify(noIcon));
  // Duplicate name goes red and blocks (live check).
  await ev(() => { const i = document.querySelector('#modal-body input[name="name"]'); if (i) i.value = ""; i?.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.type('#modal-body input[name="name"]', "Bookmarks");
  await sleep(500);
  const dup = await ev(() => {
    const input = document.querySelector('#modal-body input[name="name"]');
    return { red: input?.classList.contains("field-error") === true, msg: document.querySelector("#modal-body .field-error-msg, #modal-body .dup-msg")?.textContent?.trim() || null };
  });
  check("item4: duplicate tree name goes red", dup.red === true, JSON.stringify(dup));
  // Outside-click with typed text warns; Keep editing keeps it.
  await ev(() => { document.querySelector("#modal")?.click(); });
  await sleep(600);
  const discard = await ev(() => ({
    open: document.querySelector("#confirm-modal")?.open || false,
    title: document.querySelector("#confirm-title")?.textContent || null,
    okLabel: document.querySelector("#confirm-ok")?.textContent || null,
    cancelLabel: document.querySelector("#confirm-cancel")?.textContent || null,
  }));
  check("item4: outside-click with unsaved text prompts discard", discard.open === true && discard.title === "Close without saving?" && discard.okLabel === "Discard" && discard.cancelLabel === "Keep editing", JSON.stringify(discard));
  await ev(() => { document.querySelector("#confirm-cancel")?.click(); });
  await sleep(500);
  const kept = await ev(() => document.querySelector("#modal")?.open === true && document.querySelector('#modal-body input[name="name"]')?.value === "Bookmarks");
  check("item4: Keep editing keeps the modal + typed name", kept === true);
  // Clear the name, pick an icon, save with a fresh name.
  await ev(() => { const i = document.querySelector('#modal-body input[name="name"]'); if (i) i.value = ""; i?.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.type('#modal-body input[name="name"]', "V059 Harness Tree");
  await sleep(300);
  await ev(() => {
    const grid = document.querySelector("#modal-body #icon-grid");
    const real = Array.from(grid?.querySelectorAll("button") || []).find((b) => (b.getAttribute("data-icon") || "") !== "" && !/none/i.test(b.getAttribute("data-icon") || "x"));
    real?.click();
  });
  await sleep(300);
  await ev(() => { document.querySelector("#modal-body form button[type='submit']")?.click(); });
  const created = await waitFor(page, () => document.body.innerText.includes("V059 Harness Tree"), 15000);
  check("item4: new tree saves and appears on /buttonboard", created === true);
  const sectionPresent = await ev(() => {
    const secs = Array.from(document.querySelectorAll(".bb-page .bb-section h2"));
    return secs.some((h) => (h.textContent || "").includes("V059 Harness Tree"));
  });
  check("item4: new tree has its own section on the page", sectionPresent === true);
  const undoShown = await ev(() => (document.querySelector("#toasts")?.innerText || "").includes("Undo"));
  check("item4: Undo toast follows the create", undoShown === true);
  const gapsAfter = await sectionGaps();
  check("item4: spacing holds with the new third section", gapsAfter.length === 2 && gapsAfter.every((g) => g >= 20), JSON.stringify(gapsAfter));
  // The tree is a normal tree: it shows in Manage too.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(900);
  const inManage = await ev(() => document.body.innerText.includes("V059 Harness Tree"));
  check("item4: new tree appears in Manage as a normal tree", inManage === true);
} catch (e) {
  failed++;
  console.log(`FAIL harness error: ${e?.stack || e}`);
} finally {
  try { if (browser) await browser.close(); } catch {}
  try { if (server) server.kill(); } catch {}
  try { rmSync(DATA, { recursive: true, force: true }); } catch {}
  try { rmSync(BIN_DIR, { recursive: true, force: true }); } catch {}
}
console.log(`\nv059-items: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
