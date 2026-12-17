
// admindash4 v0.0.42 — responsive viewport sweep (REAL Chromium / puppeteer)
//
// For a matrix of viewport widths x key pages, in LEFT nav mode
// (full matrix) and TOP nav mode (spot-check 360/1366/3440):
//   1. No unintended DOCUMENT horizontal overflow
//      (documentElement.scrollWidth <= clientWidth + 2).
//      On overflow, culprit elements are named (tag/class/id,
//      rect, overflow px) so a CSS fix can be targeted.
//   2. Topbar / sidebar controls do not overlap (pairwise bbox
//      check among visible controls in the live header/sidebar).
//   3. Any openable dialog/modal fits inside the viewport.
//   4. Kanban: .kanban-subnav sticky floater stays in viewport.
//   5. Intentional internal scrollers (overflow-x:auto/scroll
//      elements whose content scrolls internally, e.g. topbar
//      nav, kanban columns area, table wrappers) are NOT failures
//      when the document itself does not overflow — PASS w/ note.
//
// Widths: 360, 768, 1024, 1366, 1920, 2560, 3440 (+5120 attempted;
// skipped with a note if the browser refuses that viewport).
// Height: 1000 throughout.
//
// Run: node frontend/tests/responsive-viewports.test.mjs
// (needs: cargo build, frontend dist prebuilt)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-responsive-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0;
let failures = 0;
let notes = 0;
const failureDetails = [];
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (cond) passes++;
  else { failures++; failureDetails.push(`${name}${extra ? ` — ${extra}` : ""}`); }
}
function note(msg) { console.log(`NOTE  ${msg}`); notes++; }

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}

// Pages are discovered partly statically (known routes verified
// in backend source) and partly dynamically from the rendered nav.
const STATIC_PAGES = [
  { path: "/", label: "home" },
  { path: "/kanban", label: "kanban" },
  { path: "/panels/board", label: "message-board" },
  { path: "/copypasta", label: "copypasta" },
  { path: "/buttonboard", label: "buttonboard" },
  { path: "/admin/tree", label: "manage-tree" },
  { path: "/admin/history", label: "history" },
];

const WIDTHS = [360, 768, 1024, 1366, 1920, 2560, 3440];
const HEIGHT = 1000;
const TOP_SPOT_WIDTHS = [360, 1366, 3440];

// ---- in-page probes (serialisable functions) -------------------

function probeOverflow() {
  const de = document.documentElement;
  const clientWidth = de.clientWidth;
  const scrollWidth = de.scrollWidth;
  // v0.0.44 (Overhaul A): under the built-in CSS `zoom: 0.8`,
  // body.scrollWidth is measured in PRE-zoom (layout) px while
  // documentElement.clientWidth/scrollWidth are POST-zoom
  // (visual) px — comparing them raw reports a phantom 25%
  // overflow on every page. Normalize the body width into
  // visual space with the page's own zoom factor (1 when an
  // engine has no CSS zoom, so this is a no-op there).
  const zoom = parseFloat(getComputedStyle(de).zoom) || 1;
  const bodyScrollWidthRaw = document.body ? document.body.scrollWidth : scrollWidth;
  const bodyScrollWidth = bodyScrollWidthRaw * zoom;
  const overflowPx = Math.max(scrollWidth, bodyScrollWidth) - clientWidth;

  // Culprits: visible elements whose border box sticks out of
  // the viewport horizontally. Skip elements that are inside
  // an intentional internal scroller (overflow-x auto/scroll
  // ancestor) or inside a <template> / hidden subtree — those
  // scroll internally by design and don't cause doc overflow
  // by themselves; but if the DOCUMENT overflows we still want
  // the outermost offenders, so we record the scroller context.
  function isVisible(el) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  }
  function insideScroller(el) {
    let p = el.parentElement;
    while (p && p !== document.body) {
      const cs = getComputedStyle(p);
      if ((cs.overflowX === "auto" || cs.overflowX === "scroll") && p.scrollWidth > p.clientWidth + 2) return true;
      // A clipped ancestor also contains the overflow visually.
      if (cs.overflowX === "hidden" || cs.overflowX === "clip") return "clipped";
      p = p.parentElement;
    }
    return false;
  }
  function describe(el) {
    const r = el.getBoundingClientRect();
    const cls = (typeof el.className === "string" ? el.className : "").trim().split(/\s+/).filter(Boolean).slice(0, 4).join(".");
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || "",
      cls,
      left: Math.round(r.left),
      right: Math.round(r.right),
      width: Math.round(r.width),
      overRight: Math.round(r.right - clientWidth),
      overLeft: Math.round(-r.left),
      text: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40),
    };
  }
  const culprits = [];
  const all = document.querySelectorAll("body *");
  for (const el of all) {
    if (!isVisible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right > clientWidth + 2 || r.left < -2) {
      const sc = insideScroller(el);
      // Elements fully contained by a clipping ancestor don't
      // visually overflow; scroller-contained ones are listed
      // separately below. Only uncontained ones are culprits.
      if (sc === "clipped") continue;
      culprits.push({ ...describe(el), inScroller: sc === true });
    }
  }
  // Dedupe / trim: prefer outermost — drop an element if its
  // parent is already in the list with >= overflow.
  const culpritKeys = new Set(culprits.map((c) => `${c.tag}|${c.id}|${c.cls}|${c.left}|${c.right}`));
  // Keep at most 8, sorted by overflow desc, preferring non-scroller ones.
  const sorted = culprits
    .filter((c) => culpritKeys.has(`${c.tag}|${c.id}|${c.cls}|${c.left}|${c.right}`))
    .sort((a, b) => (a.inScroller - b.inScroller) || (Math.max(b.overRight, b.overLeft) - Math.max(a.overRight, a.overLeft)))
    .slice(0, 8);

  // Intentional internal scrollers: elements that scroll
  // horizontally internally (scrollWidth > clientWidth) with
  // overflow-x auto/scroll. Recorded as notes, not failures.
  const scrollers = [];
  for (const el of all) {
    const cs = getComputedStyle(el);
    if ((cs.overflowX === "auto" || cs.overflowX === "scroll") && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
      const cls = (typeof el.className === "string" ? el.className : "").trim().split(/\s+/).filter(Boolean).slice(0, 3).join(".");
      scrollers.push(`${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${cls ? "." + cls : ""} (scroll ${el.scrollWidth} > client ${el.clientWidth})`);
      if (scrollers.length >= 5) break;
    }
  }
  return { clientWidth, scrollWidth, bodyScrollWidth, overflowPx, culprits: sorted, scrollers };
}

function probeControlsOverlap(mode) {
  // Collect candidate controls. In top mode: live header.topbar
  // children groups. In left mode: sidebar head controls + main
  // header-ish controls that are visible.
  const selectorsTop = [
    ["brand", "header.topbar .brand"],
    ["nav-toggle", "header.topbar #nav-toggle"],
    ["topnav", "header.topbar nav.topnav, header.topbar .topnav"],
    ["search-slot", "header.topbar #topbar-search-slot"],
    ["search-wrap", "header.topbar #search-wrap"],
    ["theme", "header.topbar .nav-theme, header.topbar [data-theme-control], header.topbar .theme-control"],
    ["manage", 'header.topbar a[href="/admin/tree"]'],
    ["user-chip", "header.topbar .user-menu, header.topbar .user-chip"],
    ["login", 'header.topbar a[href="/login"]'],
  ];
  const selectorsLeft = [
    ["side-brand", "#sidebar .side-brand, .sidebar .side-brand, aside .brand, .side-head .brand"],
    ["nav-toggle", "#sidebar #nav-toggle, .sidebar #nav-toggle, aside #nav-toggle"],
    ["theme", "#sidebar .nav-theme, .sidebar .nav-theme, aside .nav-theme, .side-foot .nav-theme"],
    ["user-chip", "#sidebar .user-menu, .sidebar .user-menu, aside .user-menu, .side-foot .user-menu"],
    ["search-wrap", "#sidebar #search-wrap, .sidebar #search-wrap, aside #search-wrap"],
  ];
  const sels = mode === "top" ? selectorsTop : selectorsLeft;
  const boxes = [];
  for (const [name, sel] of sels) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    // Element must be at least partially in the viewport to count.
    if (r.right <= 0 || r.left >= document.documentElement.clientWidth) continue;
    boxes.push({ name, sel, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height });
  }
  const overlaps = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      // search-wrap lives INSIDE search-slot by design (containment, not overlap).
      const pair = [a.name, b.name].sort().join("+");
      if (pair === "search-slot+search-wrap") continue;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      // Tolerate 1px rounding / intentional layering of tiny icon buttons.
      if (ox > 2 && oy > 2) overlaps.push(`${a.name} x ${b.name}: overlap ${Math.round(ox)}x${Math.round(oy)}px`);
    }
  }
  return { boxes: boxes.map((b) => `${b.name} [${Math.round(b.left)}..${Math.round(b.right)} x ${Math.round(b.top)}..${Math.round(b.bottom)}]`), overlaps };
}

function probeDialogs() {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const out = [];
  for (const d of document.querySelectorAll("dialog")) {
    if (!d.open) continue;
    const r = d.getBoundingClientRect();
    out.push({
      id: d.id || "(no id)",
      cls: (typeof d.className === "string" ? d.className : "").slice(0, 60),
      left: Math.round(r.left), right: Math.round(r.right),
      top: Math.round(r.top), bottom: Math.round(r.bottom),
      width: Math.round(r.width), height: Math.round(r.height),
      fits: r.left >= -2 && r.right <= vw + 2 && r.top >= -2 && r.bottom <= vh + 2,
    });
  }
  return out;
}

function probeKanbanSubnav() {
  const el = document.querySelector(".kanban-subnav, [data-kanban-subnav]");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), vw, fits: r.left >= -2 && r.right <= vw + 2 };
}

// ---- driver ------------------------------------------------------

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  page.on("pageerror", () => {}); // page JS errors are not this suite's subject

  // Log in as admin/admin.
  await page.setViewport({ width: 1366, height: HEIGHT });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);

  // Discover routes from the rendered nav (confirm the static list,
  // and note any nav route not covered).
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const navHrefs = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute("href")).filter((h, i, arr) => h && arr.indexOf(h) === i));
  note(`nav hrefs discovered on /: ${navHrefs.join(", ")}`);
  const pages = [...STATIC_PAGES];
  // If nav exposes /board (page wrapper for message board) ensure
  // /panels/board is the real panel route — it is (backend route).
  for (const h of navHrefs) {
    const clean = h.split("#")[0].split("?")[0];
    if (["/copypasta", "/buttonboard", "/kanban", "/board", "/panels/board"].includes(clean) && !pages.some((p) => p.path === clean)) {
      pages.push({ path: clean, label: `nav-${clean.replace(/\//g, "-")}` });
      note(`added nav-discovered page ${clean}`);
    }
  }

  async function setNavMode(mode) {
    await page.evaluate((m) => { try { localStorage.setItem("ad4_nav_position", m); } catch {} }, mode);
    await page.reload({ waitUntil: "networkidle0" }).catch(() => {});
    await sleep(350);
    const bodyMode = await page.evaluate(() =>
      document.body.classList.contains("nav-top") ? "top" : document.body.classList.contains("nav-left") ? "left" : "unknown");
    return bodyMode;
  }

  async function tryOpenModal(label) {
    // Cheap modal triggers, in order:
    //  1. an already-open dialog (just probe)
    //  2. #modal / #confirm-modal via showModal() if present
    //  3. login modal trigger [data-action="open-login"] (anon only;
    //     we are logged in, so usually absent — that's fine)
    const before = await page.evaluate(probeDialogs);
    if (before.length) return before;
    const opened = await page.evaluate(() => {
      for (const id of ["modal", "confirm-modal"]) {
        const d = document.getElementById(id);
        if (d && typeof d.showModal === "function" && !d.open) {
          try { d.showModal(); return id; } catch { /* needs user gesture / already handled */ }
        }
      }
      const trig = document.querySelector('[data-action="open-login"]');
      if (trig) { trig.click(); return "login-trigger"; }
      return null;
    });
    if (opened) {
      await sleep(300);
      const ds = await page.evaluate(probeDialogs);
      // close whatever we opened so it doesn't pollute later checks
      await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) { try { d.close(); } catch {} } });
      return ds;
    }
    return [];
  }

  async function sweep(mode, widths) {
    for (const width of widths) {
      let viewportOk = true;
      try {
        await page.setViewport({ width, height: HEIGHT });
      } catch (e) {
        note(`[${mode}] viewport ${width}px refused by browser: ${e.message} — skipped`);
        continue;
      }
      // Re-apply mode after viewport change is unnecessary, but
      // ensure mode survives: navigate to home first.
      await page.goto(`${BASE}/`, { waitUntil: "networkidle0" }).catch(() => {});
      const actualMode = await setNavMode(mode);
      if (actualMode !== mode && actualMode !== "unknown") {
        note(`[${mode} ${width}] body mode after setNavMode is "${actualMode}" (localStorage may be overridden by server default) — checks labelled with requested mode`);
      }
      for (const p of pages) {
        const tag = `[${mode} ${width}px] ${p.label} (${p.path})`;
        let status = 0;
        try {
          // domcontentloaded, NOT networkidle0: /copypasta holds an
          // SSE stream open forever, so networkidle0 never fires
          // there (test-harness bug in v1 of this suite — every
          // copypasta load timed out at 30s while the page was fine).
          const resp = await page.goto(`${BASE}${p.path}`, { waitUntil: "domcontentloaded", timeout: 30000 });
          status = resp ? resp.status() : 0;
        } catch (e) {
          check(`${tag} loads`, false, e.message.slice(0, 120));
          continue;
        }
        await sleep(700);
        check(`${tag} loads (HTTP ${status})`, status < 400, `status=${status}`);
        if (status >= 400) continue;

        // 1. Document horizontal overflow + culprits
        const ov = await page.evaluate(probeOverflow);
        const docOk = ov.scrollWidth <= ov.clientWidth + 2 && ov.bodyScrollWidth <= ov.clientWidth + 2;
        if (ov.scrollers.length) note(`${tag} internal scrollers (intentional): ${ov.scrollers.join("; ")}`);
        if (docOk) {
          check(`${tag} no document horizontal overflow`, true, `scrollWidth=${ov.scrollWidth} clientWidth=${ov.clientWidth}`);
        } else {
          const culpritStr = ov.culprits.length
            ? ov.culprits.map((c) => `${c.tag}${c.id ? "#" + c.id : ""}${c.cls ? "." + c.cls : ""} [left=${c.left} right=${c.right} w=${c.width} overRight=${c.overRight}px overLeft=${c.overLeft}px${c.inScroller ? " inScroller" : ""}] "${c.text}"`).join(" | ")
            : "(no element culprit found — overflow from margin/pseudo?)";
          check(`${tag} no document horizontal overflow`, false, `scrollWidth=${ov.scrollWidth} bodyScrollWidth=${ov.bodyScrollWidth} clientWidth=${ov.clientWidth} overflow=${ov.overflowPx}px culprits: ${culpritStr}`);
        }

        // 2. Controls overlap
        const ov2 = await page.evaluate(probeControlsOverlap, mode);
        check(`${tag} ${mode === "top" ? "topbar" : "sidebar"} controls do not overlap`, ov2.overlaps.length === 0,
          ov2.overlaps.length ? ov2.overlaps.join("; ") : `boxes: ${ov2.boxes.join(", ") || "(none found)"}`);

        // 3. Modal fit (cheap probe on home + kanban only, to keep the sweep fast)
        if (p.path === "/" || p.path === "/kanban") {
          const dialogs = await tryOpenModal(p.label);
          if (dialogs.length === 0) {
            note(`${tag} modal check: no dialog could be cheaply opened — skipped (not a failure)`);
          } else {
            for (const d of dialogs) {
              check(`${tag} dialog #${d.id} fits viewport`, d.fits, `rect=[${d.left}..${d.right} x ${d.top}..${d.bottom}] ${d.width}x${d.height} vw=${width} vh=${HEIGHT}`);
            }
          }
        }

        // 4. Kanban subnav
        if (p.path === "/kanban") {
          const ks = await page.evaluate(probeKanbanSubnav);
          if (!ks) check(`${tag} .kanban-subnav present`, false, "element not found");
          else check(`${tag} .kanban-subnav within viewport`, ks.fits, `left=${ks.left} right=${ks.right} width=${ks.width} vw=${ks.vw}`);
        }
      }
    }
  }

  // Full matrix in LEFT mode.
  await sweep("left", WIDTHS);
  // Spot-check TOP mode.
  await sweep("top", TOP_SPOT_WIDTHS);
  // Reset to left for cleanliness.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" }).catch(() => {});
  await setNavMode("left").catch(() => {});

  // 5120 attempt (tolerate harness failure).
  try {
    await page.setViewport({ width: 5120, height: HEIGHT });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle0", timeout: 30000 });
    await sleep(300);
    const ov = await page.evaluate(probeOverflow);
    const actual = await page.evaluate(() => ({ iw: window.innerWidth, cw: document.documentElement.clientWidth }));
    if (actual.cw < 4000) {
      note(`5120px: browser clamped viewport (innerWidth=${actual.iw} clientWidth=${actual.cw}) — 5120 not genuinely tested`);
    } else {
      check(`[left 5120px] home (/) no document horizontal overflow`, ov.scrollWidth <= ov.clientWidth + 2,
        `scrollWidth=${ov.scrollWidth} clientWidth=${ov.clientWidth} culprits: ${ov.culprits.map((c) => `${c.tag}.${c.cls} overRight=${c.overRight}px`).join(" | ") || "none"}`);
      note(`5120px: home probed OK at clientWidth=${actual.cw}, scrollWidth=${ov.scrollWidth}`);
    }
  } catch (e) {
    note(`5120px: harness/browser refused viewport or navigation (${e.message.slice(0, 160)}) — skipped per brief`);
  }
} finally {
  await browser?.close().catch(() => {});
  server.kill("SIGKILL");
}
console.log(`\nresponsive-viewports: ${passes} passed, ${failures} FAILED, ${notes} notes`);
if (failureDetails.length) {
  console.log("\n--- FAILURES (detail) ---");
  for (const f of failureDetails) console.log(`FAIL  ${f}`);
}
process.exit(failures === 0 ? 0 : 1);


