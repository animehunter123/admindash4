

// Headless test for the v0.0.7 search / top-nav changes (§2, §4, §5):
// the top-bar search starts OPEN on the home page (served expanded,
// no flash, no JS fix-up on load), a restored `eu_last_query` is
// populated in it, ONE `/` (or Ctrl+K) still focuses it, Esc with an
// empty input collapses it (and it stays collapsed), the magnifier
// is a toggle (click to collapse, click again to expand + focus),
// /admin/* pages have NO top-bar magnifier at all, and the top nav
// goes icon-only when its items do not fit (measured, not just
// viewport width).
//
// Method: jsdom + the REAL search.ts IIFE and the REAL expandable-
// search / nav-fit functions out of frontend/src/app.ts (transpiled
// with esbuild, same pattern as the flyout harnesses), plus source
// guards on layout.rs / app.css for the served rendering.
//
// Run: node frontend/tests/search-expand.test.mjs
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { transformSync } from "esbuild";
import vm from "node:vm";

const appSrc = readFileSync(new URL("../src/app.ts", import.meta.url), "utf8");
const searchSrc = readFileSync(new URL("../src/search.ts", import.meta.url), "utf8");
const layoutSrc = readFileSync(new URL("../../backend/src/layout.rs", import.meta.url), "utf8");
const cssSrc = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");

function extract(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  if (start < 0) throw new Error(`marker not found: ${startMarker}`);
  const end = endMarker ? src.indexOf(endMarker, start) : src.length;
  if (end < 0) throw new Error(`end marker not found: ${endMarker}`);
  return src.slice(start, end);
}

const helpers = extract(appSrc, "const $ = ", "window.Ad4Toast = toast;");
const expandFns = extract(appSrc, "function searchWrap()", "// Navigation position (v0.0.3");
const appJs = transformSync(`${helpers}\nwindow.Ad4Toast = toast;\n${expandFns}`, { loader: "ts" }).code;
const searchJs = transformSync(searchSrc.replace(/^import \{ t \} from "\.\/i18n";$/m, ""), { loader: "ts" }).code;
// v0.0.44 harness repair: the sources under test now resolve UI
// text through the i18n catalog (import { t } from "./i18n"). The
// vm sandbox cannot run ES imports, so the import line is stripped
// above and the sandbox supplies t() backed by the real catalog's
// English values (this harness's pages are en), with {name}
// interpolation — the same contract as src/i18n.ts.
const __catalog = JSON.parse(readFileSync(new URL("../../i18n/catalog.json", import.meta.url), "utf8"));
function __t(key, args) {
  let v = __catalog[key]?.en ?? key;
  if (args) for (const [k, val] of Object.entries(args)) v = v.replaceAll(`{${k}}`, String(val));
  return v;
}

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

// ---- 1. Source guards: served open on home, no magnifier on Manage --
// The slot must carry the expanded state in the SERVED markup on
// home (not only after the deferred bundle runs), the body must
// carry `search-expanded` too (the pill's state marker — since
// v0.0.10 it no longer hides the app labels; fit decides that),
// and the collapse rule must still be gated on a `js` class on
// <html> (set by an inline head script) so no-JS still gets the
// plain visible input. The magnifier button must live INSIDE the
// `has_search` guard in topbar() — on /admin/* there is no search,
// so there must be no button.
const topbarSrc = extract(layoutSrc, "fn topbar(", "pub fn shell(");
check(
  "served slot starts expanded on home (layout.rs)",
  /search-expanded\[has_search\]\s*#topbar-search-slot/.test(layoutSrc),
);
check(
  "served body carries search-expanded on home (layout.rs)",
  /"nav-top search-expanded"/.test(layoutSrc),
);
check(
  "magnifier rendered only inside the has_search guard (layout.rs)",
  topbarSrc.indexOf("#search-expand-btn") > topbarSrc.indexOf("@if has_search"),
);
check(
  "collapse rule gated on html.js (app.css)",
  /html\.js[^{]*\.topbar-search-slot\.search-collapsed[^{]*#search-wrap/.test(cssSrc),
);
check(
  "search-expanded does NOT hide app labels (app.css, v0.0.10 \u00a71: fit decides icon-only)",
  !/body[^{]*\.search-expanded[^{]*\.topnav-app-label[^}]*display:\s*none/.test(cssSrc),
);
check(
  "magnifier stays visible while expanded (app.css)",
  !/\.topbar-search-slot\.search-expanded\s+#search-expand-btn\s*\{\s*display:\s*none/.test(cssSrc),
);
check(
  "fit rule hides topnav app labels (app.css)",
  /body\.nav-top\.topnav-fit-icons[^{]*\.topnav-app-label[^}]*display:\s*none/.test(cssSrc),
);
check(
  "inline head script adds the js class (layout.rs)",
  /classList\.add\(\\?["']js\\?["']\)/.test(layoutSrc),
);

// ---- 2. Live behaviour in jsdom ----------------------------------------
function makePage({ restoredQuery = "", manage = false } = {}) {
  // Home serves the slot OPEN (search-expanded) with the button +
  // the wrap, the body carrying search-expanded, and the
  // #search-index script; a Manage page serves an EMPTY slot (no
  // button, no wrap), no search-index script, and a plain body.
  const searchSlot = manage
    ? `<div class="topbar-search-slot search-expandable" id="topbar-search-slot"></div>`
    : `<div class="topbar-search-slot search-expandable search-expanded" id="topbar-search-slot">
         <button class="icon-btn" id="search-expand-btn" type="button" aria-label="Search">🔍</button>
         <div id="search-wrap" class="in-topbar"><form role="search" onsubmit="return false">
           <input id="q" type="search" placeholder="Search…" autocomplete="off">
           <ul id="results" hidden></ul>
         </form></div>
       </div>`;
  const searchIndex = manage ? "" : `<script id="search-index" type="application/json">[]</script>`;
  const bodyClass = manage ? "nav-top" : "nav-top search-expanded";
  const dom = new JSDOM(
    `<!DOCTYPE html><html class="js"><head></head><body class="${bodyClass}">
     <header class="topbar">
       <a class="brand" href="/">admindash4</a>
       <button class="icon-btn" id="nav-toggle"></button>
       <nav class="topnav"><nav class="topnav-apps">
         <a class="topnav-app" href="/copypasta"><span class="topnav-app-label">CopyPasta</span></a>
         <a class="topnav-app" href="/board"><span class="topnav-app-label">Message Board</span></a>
       </nav></nav>
       ${searchSlot}
       <a href="/login">Login</a>
     </header>
     ${searchIndex}
     </body></html>`,
    { url: manage ? "http://localhost/admin/tree" : "http://localhost/", runScripts: "outside-only" },
  );
  const { window } = dom;
  if (restoredQuery) {
    // The REAL restore path: search.ts reads eu_last_query itself.
    window.localStorage.setItem("eu_last_query", restoredQuery);
  }
  const sandbox = {
    window,
    document: window.document,
    localStorage: window.localStorage,
    setTimeout,
    clearTimeout,
    console,
    URL,
    t: __t,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(searchJs, sandbox);
  vm.runInContext(appJs, sandbox);
  // The bundle's own init (initExpandableSearch) runs at the end of
  // the extracted span? No — init is called at the bottom of app.ts,
  // outside the span, so call it explicitly like the bundle does.
  vm.runInContext("initExpandableSearch();", sandbox);
  return { window, sandbox };
}

function keydown(window, key, opts = {}, target = window.document) {
  const ev = new window.KeyboardEvent("keydown", {
    key, bubbles: true, cancelable: true, ...opts,
  });
  target.dispatchEvent(ev);
  return ev;
}

// Cold home load, empty input: the search starts OPEN (v0.0.7 §2) —
// no magnifier-only state — and stays open through the init sync.
{
  const { window } = makePage();
  const slot = window.document.getElementById("topbar-search-slot");
  check("cold home load starts expanded", slot.classList.contains("search-expanded"));
  check("cold home load is not collapsed", !slot.classList.contains("search-collapsed"));
  check(
    "cold home load keeps the icon-only body class",
    window.document.body.classList.contains("search-expanded"),
    `body classes=${[...window.document.body.classList].join(" ")}`,
  );
}

// ONE `/` (or Ctrl+K) still focuses the input, from the open state.
{
  const { window } = makePage();
  keydown(window, "/");
  check(
    "one / focuses the input",
    window.document.activeElement === window.document.getElementById("q"),
    `activeElement=${window.document.activeElement?.id || window.document.activeElement?.tagName}`,
  );
  const { window: w2 } = makePage();
  keydown(w2, "k", { ctrlKey: true });
  check("one Ctrl+K focuses the input", w2.document.activeElement === w2.document.getElementById("q"));
}

// Restored query: populated from localStorage by search.ts, slot
// expanded, app labels collapsed to icon-only.
{
  const { window } = makePage({ restoredQuery: "proxmox" });
  const input = window.document.getElementById("q");
  const slot = window.document.getElementById("topbar-search-slot");
  check("restored query is populated in the input", input.value === "proxmox", `value=${JSON.stringify(input.value)}`);
  check("restored query starts expanded", slot.classList.contains("search-expanded"));
  check(
    "restored query adds the search-expanded body class",
    window.document.body.classList.contains("search-expanded"),
    `body classes=${[...window.document.body.classList].join(" ")}`,
  );
  check(
    "CSS does not hide topnav app labels while search-expanded (v0.0.10 \u00a71)",
    !/body[^{]*\.search-expanded[^{]*\.topnav-app-label[^}]*display:\s*none/.test(cssSrc),
  );
}

// Esc with an empty input collapses — and the collapse STANDS: a
// later sync must not re-open it behind the user's back.
{
  const { window, sandbox } = makePage();
  const input = window.document.getElementById("q");
  const slot = window.document.getElementById("topbar-search-slot");
  input.focus();
  keydown(window, "Escape", {}, input);
  check("Esc with empty input collapses", slot.classList.contains("search-collapsed"));
  check(
    "collapse removes the icon-only body class",
    !window.document.body.classList.contains("search-expanded"),
  );
  vm.runInContext("syncSearchExpandState();", sandbox);
  check("collapse stands through a later sync", slot.classList.contains("search-collapsed"));
}

// The magnifier is a toggle: click while expanded collapses, click
// again expands AND focuses.
{
  const { window } = makePage();
  const slot = window.document.getElementById("topbar-search-slot");
  const btn = window.document.getElementById("search-expand-btn");
  const input = window.document.getElementById("q");
  btn.click();
  check("magnifier click collapses when expanded", slot.classList.contains("search-collapsed"));
  btn.click();
  check("magnifier click re-expands when collapsed", slot.classList.contains("search-expanded"));
  check(
    "magnifier re-expand focuses the input",
    window.document.activeElement === input,
    `activeElement=${window.document.activeElement?.id || window.document.activeElement?.tagName}`,
  );
}

// Manage page: NO top-bar magnifier, no search box, no search-index
// script — the slot is an empty spacer and init must not crash.
{
  const { window } = makePage({ manage: true });
  check("Manage page has no magnifier button", !window.document.getElementById("search-expand-btn"));
  check("Manage page has no search box", !window.document.getElementById("search-wrap"));
  check("Manage page has no search-index script", !window.document.getElementById("search-index"));
  const slot = window.document.getElementById("topbar-search-slot");
  check("Manage page slot is empty", slot && slot.children.length === 0);
}

// Fit-based icon-only (v0.0.7 §4): a nav whose content is wider
// than its box gets the fit class (labels hide); fitting again
// removes it; below 860px the class never applies (the Menu button
// owns the nav there, and its panel must keep its labels).
{
  const { window, sandbox } = makePage();
  const nav = window.document.querySelector("nav.topnav");
  const slot = window.document.getElementById("topbar-search-slot");
  const input = window.document.getElementById("q");
  // Collapse first, so the labels are actually shown — the
  // realistic overflowing state (labels visible, nav too wide).
  input.focus();
  keydown(window, "Escape", {}, input);
  check("fit setup: search collapsed", slot.classList.contains("search-collapsed"));
  // jsdom does no layout, so mock the measurement: content 1200px
  // wide in an 800px box.
  Object.defineProperty(nav, "scrollWidth", { configurable: true, get: () => 1200 });
  Object.defineProperty(nav, "clientWidth", { configurable: true, get: () => 800 });
  vm.runInContext("checkTopNavFit();", sandbox);
  check(
    "overflowing nav adds the fit class",
    window.document.body.classList.contains("topnav-fit-icons"),
    `body classes=${[...window.document.body.classList].join(" ")}`,
  );
  // Wide again: the labels fit, the class goes away.
  Object.defineProperty(nav, "clientWidth", { configurable: true, get: () => 1300 });
  vm.runInContext("checkTopNavFit();", sandbox);
  check("fitting nav removes the fit class", !window.document.body.classList.contains("topnav-fit-icons"));
  // Below 860px: never icon-only, even when overflowing.
  Object.defineProperty(nav, "clientWidth", { configurable: true, get: () => 800 });
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 800 });
  vm.runInContext("checkTopNavFit();", sandbox);
  check("below 860px the fit class is never added", !window.document.body.classList.contains("topnav-fit-icons"));
}

// Placeholder: the seed default must be "Search…" (the schema
// worker owns the seed + the v6→v7 migration of the old default).
{
  const seed = JSON.parse(readFileSync(new URL("../../backend/seed/admindash4.json", import.meta.url), "utf8"));
  check(
    "seed search_placeholder is Search…",
    seed.site && seed.site.search_placeholder === "Search…",
    `placeholder=${JSON.stringify(seed.site && seed.site.search_placeholder)}`,
  );
}

console.log(failures === 0 ? "search-expand: all passed" : `search-expand: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);








