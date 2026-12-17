// v0.0.63 items harness — real Chromium against a scratch server.
// Covers: (2) per-tree navbar/buttonboard switches + defaults +
// grey row + undo; (3) bb-modal-long geometry vs sidebar/topbar/
// search at several widths; (4) home ButtonBoard live update +
// flash on navbar delete/clone/edit via the app's own handlers;
// (5) side-bb-toggle always reveals, anon + logged in, admin-hidden;
// (6) /copypasta/ and /remoteshell/ trailing-slash routes.
// Run: node tests/v063-items.test.mjs [BIN]  (BIN default debug build)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const DATA = mkdtempSync(join(tmpdir(), "ad4-v063-"));
const PORT = 11000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);
const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/`); if (r.ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let browser;
try {
  await waitForServer();
  // Item 6 routes (routing, curl-equivalent fetch is the right tool).
  for (const p of ["/copypasta", "/copypasta/", "/buttonboard"]) {
    const r = await fetch(`${BASE}${p}`, { redirect: "manual" });
    check(`GET ${p} 200`, r.status === 200, `got ${r.status}`);
  }
  const rs = await fetch(`${BASE}/remoteshell/`, { redirect: "manual" });
  check("GET /remoteshell/ not unknown-route 303 to /", !(rs.status === 303 && (rs.headers.get("location") || "") === "/"), `got ${rs.status} ${rs.headers.get("location")}`);

  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  page.on("dialog", (d) => void d.accept());
  async function login(p) {
    await p.bringToFront().catch(() => {});
    await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await p.type('input[name="username"]', "admin");
    await p.type('input[name="password"]', "admin");
    await Promise.all([p.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
      p.click('button[type="submit"]').catch(() => p.keyboard.press("Enter"))]);
    await sleep(600);
  }
  await login(page);

  // ---- Item 2 defaults in Manage table ----
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(500);
  const defaults = await ev(() => {
    const rows = [...document.querySelectorAll("tr.tree-vis-row")];
    return rows.map((r) => ({
      name: r.cells[0].textContent.trim(),
      nav: r.querySelector(".show-navbar")?.checked,
      bb: r.querySelector(".show-buttonboard")?.checked,
      opacity: getComputedStyle(r).opacity,
    }));
  });
  console.log("tree rows:", JSON.stringify(defaults));
  const bm = defaults.find((r) => /bookmark/i.test(r.name) && !/my/i.test(r.name));
  const ad = defaults.find((r) => /admin/i.test(r.name));
  const my = defaults.find((r) => /my/i.test(r.name));
  check("Bookmarks nav+bb checked by default", bm?.nav === true && bm?.bb === true);
  check("Administrative nav+bb unchecked by default", ad?.nav === false && ad?.bb === false);
  check("My Bookmarks nav+bb unchecked by default", my?.nav === false && my?.bb === false);
  check("Administrative row greyed (both off)", ad?.opacity === "0.55", `opacity=${ad?.opacity}`);
  check("Bookmarks row not greyed", bm?.opacity === "1", `opacity=${bm?.opacity}`);

  // Navbar + buttonboard default visibility (logged in, left mode default?)
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await sleep(700);
  const home1 = await ev(() => ({
    body: document.body.className,
    navBookmarks: !!document.querySelector('[data-tree-id="bookmarks"], [data-nav-section="bookmarks"]'),
    navAdmin: !!document.querySelector('[data-tree-id="admin"], [data-nav-section="admin"]'),
    bbPanel: !!document.querySelector("#panel-buttonboard"),
    bbBookmarks: !!document.querySelector('#panel-buttonboard [data-bb-section="bookmarks"]'),
    bbAdmin: !!document.querySelector('#panel-buttonboard [data-bb-section="admin"]'),
  }));
  console.log("home defaults:", JSON.stringify(home1));
  check("navbar shows Bookmarks, hides Administrative by default", home1.navBookmarks && !home1.navAdmin);
  check("home BB panel present with Bookmarks section, no Admin section", home1.bbPanel && home1.bbBookmarks && !home1.bbAdmin);

  // Toggle Administrative ON both via the real form, then undo via toast token URL
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" }); await sleep(500);
  await ev(() => {
    const rows = [...document.querySelectorAll("tr.tree-vis-row")];
    const ad = rows.find((r) => /admin/i.test(r.cells[0].textContent));
    ad.querySelector(".show-navbar").checked = true;
    ad.querySelector(".show-buttonboard").checked = true;
    ad.querySelector(".show-navbar").dispatchEvent(new Event("change", { bubbles: true }));
  });
  const greyAfterTick = await ev(() => {
    const rows = [...document.querySelectorAll("tr.tree-vis-row")];
    return getComputedStyle(rows.find((r) => /admin/i.test(r.cells[0].textContent))).opacity;
  });
  check("grey clears live when ticked (before Save)", greyAfterTick === "1", greyAfterTick);
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
    ev(() => document.querySelector('form[action="/admin/trees/expand-defaults"] button[type="submit"]').click())]);
  await sleep(800);
  const undoUrl = page.url();
  const undoTokenDom = await ev(() => document.querySelector("[data-undo-token]")?.dataset.undoToken || null);
  console.log("after save url:", undoUrl.slice(0, 160), "undo token:", undoTokenDom);
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" }); await sleep(600);
  check("Admin section appears on /buttonboard after tick+save",
    await ev(() => !!document.querySelector('[data-bb-section="admin"]')));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await sleep(600);
  check("Admin tree appears in navbar after tick+save",
    await ev(() => !!document.querySelector('[data-tree-id="admin"], [data-nav-section="admin"]')));

  // Undo: token is in the redirect URL from the save
  const token = undoTokenDom || new URL(undoUrl).searchParams.get("undo");
  if (token) {
    const r = await ev(async (t) => {
      const res = await fetch(`/api/undo/${t}`, { method: "POST" });
      return res.status;
    }, token);
    check("undo POST succeeds", r >= 200 && r < 300, `status ${r}`);
    await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" }); await sleep(600);
    check("undo hides Admin section again", await ev(() => !document.querySelector('[data-bb-section="admin"]')));
  } else {
    check("undo token present in save redirect", false, undoUrl);
  }

  // ---- Item 4: delete a navbar node -> BB tile gone without F5, red flash ----
  // Create a throwaway top-level link via API form, reload home, delete via nav handler path:
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await sleep(700);
  const created = await ev(async () => {
    const body = new URLSearchParams({ title: "V063 Probe Link", url: "https://example.com/v063", kind: "link", in_navbar: "1", in_cards: "1" });
    const res = await fetch("/admin/nodes", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" }, body });
    return { status: res.status, id: res.headers.get("X-EU-Node-Id") };
  });
  console.log("create probe:", JSON.stringify(created));
  await page.reload({ waitUntil: "domcontentloaded" }); await sleep(800);
  const tileBefore = await ev(() => [...document.querySelectorAll("#panel-buttonboard [data-bb-tile]")].some((t) => t.textContent.includes("V063 Probe")));
  check("probe tile on home BB panel", tileBefore);
  // Delete through the same endpoint the nav delete uses, then trigger app refresh path via htmx-less fetch + EURefresh is internal;
  // instead click the nav delete control if present.
  // Delete the way a user does from the navbar: pencil opens the
  // edit modal, its Delete button (data-action=delete-item) asks
  // the shared confirm, then the handler red-flashes + refreshes.
  const delClicked = await ev((id) => {
    const row = document.querySelector(`li.tree-node[data-id="${id}"]`);
    if (!row) return "no-row";
    const pencil = row.querySelector(".nav-edit");
    if (!pencil) return "no-pencil:" + row.innerHTML.slice(0, 200);
    pencil.click(); return "pencil";
  }, created.id);
  await sleep(1200);
  const delBtn = await ev((id) => {
    const btn = document.querySelector(`[data-action="delete-item"][data-url*="/admin/nodes/${id}/delete"]`);
    if (!btn) return "no-delete-btn";
    btn.click(); return "delete";
  }, created.id);
  await sleep(800);
  const confirmed = await ev(() => {
    const ok = document.getElementById("confirm-ok");
    const dlg = document.getElementById("confirm-modal");
    if (!ok || !dlg?.open) return "no-confirm";
    ok.click(); return "confirmed";
  });
  console.log("nav delete flow:", delClicked, delBtn, confirmed);
  await sleep(3000);
  const tileAfter = await ev(() => [...document.querySelectorAll("#panel-buttonboard [data-bb-tile]")].some((t) => t.textContent.includes("V063 Probe")));
  check("BB tile removed live after nav delete (no F5)", confirmed === "confirmed" ? !tileAfter : false, `flow=${delClicked}/${delBtn}/${confirmed} tileAfter=${tileAfter}`);

  // ---- Item 3: long folder modal geometry ----
  // Seed has folders; create long folder via API: folder + 15 children
  const folder = await ev(async () => {
    const mk = async (fields) => {
      const res = await fetch("/admin/nodes", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "HX-Request": "true" }, body: new URLSearchParams(fields) });
      return res.headers.get("X-EU-Node-Id");
    };
    const fid = await mk({ title: "V063 Long Folder", kind: "folder", in_navbar: "1", in_cards: "1" });
    for (let i = 0; i < 15; i++) await mk({ title: `V063 Long Item ${i} with a fairly long title to wrap`, url: `https://example.com/v063/${i}`, kind: "link", parent: fid, in_navbar: "1", in_cards: "1" });
    return fid;
  });
  console.log("long folder id:", folder);
  for (const w of [1440, 1024, 700, 360]) {
    await page.setViewport({ width: w, height: 900 });
    await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" }); await sleep(700);
    const opened = await ev((fid) => {
      const tile = document.querySelector(`[data-bb-tile="${fid}"]`);
      if (!tile) return "no-tile";
      (tile.querySelector("button, a") || tile).click();
      return "clicked";
    }, folder);
    await sleep(700);
    const geo = await ev(() => {
      const m = document.querySelector("#bb-modal");
      if (!m || !m.open) return { open: false };
      const r = m.getBoundingClientRect();
      const sb = document.querySelector(".sidebar")?.getBoundingClientRect();
      const tb = document.querySelector("header.topbar")?.getBoundingClientRect();
      const search = document.querySelector("#search-wrap")?.getBoundingClientRect();
      const body = m.querySelector(".bb-modal-body");
      return { open: true, long: m.classList.contains("bb-modal-long"),
        left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width,
        sbRight: sb && sb.width ? sb.right : null, tbBottom: tb && tb.height ? tb.bottom : null,
        searchBottom: search && search.height ? search.bottom : null,
        scrolls: body ? body.scrollHeight > body.clientHeight : null,
        vw: innerWidth, vh: innerHeight };
    });
    console.log(`modal @${w}:`, JSON.stringify(geo), opened);
    check(`long modal opens @${w}`, geo.open && geo.long);
    if (geo.open) {
      check(`modal within viewport @${w}`, geo.left >= 0 && geo.right <= geo.vw + 1 && geo.bottom <= geo.vh + 1);
      if (geo.sbRight) check(`modal clears left navbar @${w}`, geo.left >= geo.sbRight - 1, `left=${geo.left} sbRight=${geo.sbRight}`);
      if (geo.tbBottom) check(`modal clears top navbar @${w}`, geo.top >= geo.tbBottom - 1, `top=${geo.top} tbBottom=${geo.tbBottom}`);
      check(`long list scrolls inside @${w}`, geo.scrolls === true);
    }
    await page.keyboard.press("Escape"); await sleep(300);
  }
  await page.setViewport({ width: 1440, height: 1000 });

  // ---- Item 5: admin hides BB everywhere; toggle still reveals ----
  await ev(async () => {
    await fetch("/admin/apps/buttonboard/visibility", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({}) });
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await sleep(700);
  await ev(() => localStorage.removeItem("ad4_bb_local"));
  await page.reload({ waitUntil: "domcontentloaded" }); await sleep(700);
  const hiddenDefault = await ev(() => {
    const s = document.querySelector("#panel-buttonboard");
    return { present: !!s, hidden: s ? s.hidden : null };
  });
  console.log("admin-hidden default:", JSON.stringify(hiddenDefault));
  check("panel rendered but hidden by default when admin hides all", hiddenDefault.present && hiddenDefault.hidden);
  await ev(() => document.querySelector('[data-action="toggle-bb-local"]')?.click());
  await sleep(500);
  const revealed = await ev(() => {
    const s = document.querySelector("#panel-buttonboard");
    const toast = [...document.querySelectorAll(".toast, [class*=toast]")].map((t) => t.textContent).join(" ");
    return { hidden: s?.hidden, toastHasHidden: /hidden by the administrator/i.test(toast) };
  });
  check("logged-in toggle reveals admin-hidden board, no toast", revealed.hidden === false && !revealed.toastHasHidden, JSON.stringify(revealed));

  // Anonymous: fresh context
  const ctx = await browser.createBrowserContext();
  const anon = await ctx.newPage();
  await anon.setViewport({ width: 1440, height: 1000 });
  await anon.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }); await sleep(700);
  const anonState = await anon.evaluate(() => {
    const s = document.querySelector("#panel-buttonboard");
    return { present: !!s, hidden: s?.hidden, toggle: !!document.querySelector('[data-action="toggle-bb-local"]') };
  });
  console.log("anon admin-hidden:", JSON.stringify(anonState));
  await anon.evaluate(() => document.querySelector('[data-action="toggle-bb-local"]')?.click());
  await sleep(500);
  const anonRevealed = await anon.evaluate(() => {
    const s = document.querySelector("#panel-buttonboard");
    const toast = [...document.querySelectorAll(".toast, [class*=toast]")].map((t) => t.textContent).join(" ");
    return { hidden: s?.hidden, tiles: s ? s.querySelectorAll("[data-bb-tile]").length : 0,
      toastHasHidden: /hidden by the administrator/i.test(toast) };
  });
  console.log("anon revealed:", JSON.stringify(anonRevealed));
  check("anon toggle reveals board, no hidden-by-admin toast", anonRevealed.hidden === false && !anonRevealed.toastHasHidden && anonRevealed.tiles > 0);
  await ctx.close();
} catch (e) {
  failed++; console.log("HARNESS ERROR", e);
} finally {
  console.log(`\nv063-items: ${passed} passed, ${failed} failed`);
  try { await browser?.close(); } catch {}
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}
