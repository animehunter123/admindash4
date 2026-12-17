

// Headless test for the v0.0.8 left-mode hero search:
//
//   * the sidebar search slot is GONE (no #sidebar-search-slot, no
//     .side-search input home anywhere in the served markup) — and
//     since v0.0.12 \u00a72 the sidebar "Search" BUTTON is gone too:
//     the hero search at the top of <main> is the search, and it
//     is autofocused on load (v0.0.12 \u00a71); never a second #q;
//   * in LEFT mode the ONE #search-wrap lives in the hero in <main>
//     (section.hero > #hero-search-home) at ANY width — wide and
//     narrow alike — with its results list in the flow inside
//     <main>, before the panels, so opening results pushes the
//     sections below down;
//   * the hero is full main width (CSS: width 100%, no 680px cap,
//     no 16vh top margin);
//   * `/` focuses the hero input; on load the home search is
//     AUTOFOCUSED in both modes (autofocusHomeSearch), and a
//     restored query is fully selected so typing replaces it;
//   * F5 persistence: with `eu_last_query` stored, a fresh load
//     restores the query into the hero input AND re-renders its
//     results (the hero is inherently open — no separate open-state
//     flag exists);
//   * a live top -> left switch creates the hero in <main> (before
//     .panels) and moves the wrap into it; a switch back to top
//     moves the wrap to the top-bar slot and hides the hero;
//   * non-home pages in left mode have no search-wrap, no hero —
//     and no gap above Login (v0.0.6 §9).
//
// Method: jsdom + the REAL search.ts IIFE and the REAL
// placeSearchWrap / ensureHeroHome / sidebar-button functions out
// of frontend/src/app.ts (transpiled with esbuild, same pattern as
// the search-expand harness), plus source guards on layout.rs /
// pages.rs / app.css. jsdom does no layout, so widths are asserted
// structurally here (wrap + results inside <main>, hero before the
// panels, #results position: static in-flow) and by CSS rule — the
// real pixel measurements (input/results width vs <main> width, no
// horizontal overflow) live in browser-left-hero-search.test.mjs.
//
// Run: node frontend/tests/left-hero-search.test.mjs
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { transformSync } from "esbuild";
import vm from "node:vm";

const appSrc = readFileSync(new URL("../src/app.ts", import.meta.url), "utf8");
const searchSrc = readFileSync(new URL("../src/search.ts", import.meta.url), "utf8");
const layoutSrc = readFileSync(new URL("../../backend/src/layout.rs", import.meta.url), "utf8");
const pagesSrc = readFileSync(new URL("../../backend/src/pages.rs", import.meta.url), "utf8");
const cssSrc = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");

function extract(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  if (start < 0) throw new Error(`marker not found: ${startMarker}`);
  const end = endMarker ? src.indexOf(endMarker, start) : src.length;
  if (end < 0) throw new Error(`end marker not found: ${endMarker}`);
  return src.slice(start, end);
}

const helpers = extract(appSrc, "const $ = ", "window.Ad4Toast = toast;");
const placementFns = extract(appSrc, "function searchWrap()", "// Navigation position (v0.0.3");
const appJs = transformSync(`${helpers}\nwindow.Ad4Toast = toast;\n${placementFns}`, { loader: "ts" }).code;
const searchJs = transformSync(searchSrc.replace(/^import \{ t \} from "\.\/i18n";$/m, ""), { loader: "ts" }).code;
// v0.0.44 harness repair: the source under test now resolves UI text
// through the i18n catalog (import { t } from "…/i18n"). The vm
// sandbox cannot run ES imports, so the import line is stripped
// from the transformed code and the sandbox supplies t() backed by
// the real catalog's English values (these harnesses run en pages),
// with {name} interpolation — the same contract as src/i18n.ts.
const __catalog = JSON.parse(readFileSync(new URL("../../i18n/catalog.json", import.meta.url), "utf8"));
function __t(key, args) {
  let s = __catalog[key]?.en ?? key;
  if (args) for (const [k, v] of Object.entries(args)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}


let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

// ---- 1. Source guards -----------------------------------------------
// No sidebar search slot anywhere in the served markup; the sidebar
// keeps only the button, rendered inside the home-only guard.
check(
  "no #sidebar-search-slot anywhere in layout.rs",
  !layoutSrc.includes("#sidebar-search-slot"),
);
check(
  "no .side-search slot rule in layout.rs",
  !/div\.side-search[^ -]/.test(layoutSrc),
);
{
  const sideStart = layoutSrc.indexOf("aside.sidebar #sidebar");
  const userStart = layoutSrc.indexOf("div.side-user {", sideStart);
  const sidebar = layoutSrc.slice(sideStart, userStart);
  check(
    "sidebar carries no search slot",
    !sidebar.includes("sidebar-search-slot"),
  );
  // v0.0.12 \u00a72: the sidebar Search button is REMOVED entirely —
  // no markup anywhere in layout.rs.
  check(
    "no sidebar Search button anywhere (v0.0.12 \u00a72)",
    !layoutSrc.includes("#sidebar-search-btn") && !layoutSrc.includes("side-search-btn"),
  );
}
// placeSearchWrap: left always goes to the hero, no width branch,
// no sidebar slot reference at all.
{
  const fn = extract(appSrc, "function placeSearchWrap(", "\n}\n");
  check("placeSearchWrap has no sidebar slot", !fn.includes("sidebar-search-slot") && !fn.includes("sideSlot"));
  check("placeSearchWrap has no width branch for left mode", !fn.includes("innerWidth"));
  check("placeSearchWrap sends left mode to the hero", fn.includes("ensureHeroHome()"));
}
// pages.rs renders the hero only in left mode, before the panels.
{
  const heroIdx = pagesSrc.indexOf("section.hero {");
  const panelsIdx = pagesSrc.indexOf("div.panels {", heroIdx);
  check(
    "pages.rs renders the hero in left mode only, before the panels",
    heroIdx > 0 && panelsIdx > heroIdx && pagesSrc.lastIndexOf("@if !nav_top {", heroIdx) > 0,
  );
}
// CSS: the hero is a full-width strip at the top of <main> (no
// 680px cap, no 16vh top margin), and the old slot rules are gone.
check(
  "hero is full main width (app.css)",
  /\.hero\s*\{[^}]*width:\s*100%[^}]*max-width:\s*none/s.test(cssSrc),
  (cssSrc.match(/\.hero\s*\{[^}]*\}/s) || ["?"])[0],
);
check("hero has no 16vh top margin (app.css)", !/\.hero\s*\{[^}]*16vh/s.test(cssSrc));
check("no .side-search slot rule left (app.css)", !/\.side-search\s*\{/.test(cssSrc));
check(
  "no sidebar Search button rules left (app.css, v0.0.12 \u00a72)",
  !/\.side-search-btn/.test(cssSrc) && !/\.side-search-key/.test(cssSrc),
);
check(
  "hero results are in-flow, not an overlay (app.css)",
  /#results\s*\{[^}]*position:\s*static/s.test(cssSrc)
    && /#search-wrap\.in-topbar #results\s*\{[^}]*position:\s*absolute/s.test(cssSrc),
);

// ---- 2. Live behaviour in jsdom --------------------------------------
const INDEX = JSON.stringify([
  { t: "Proxmox VE", u: "https://192.168.1.10:8006/", p: "System" },
  { t: "Kanban Board", u: "/kanban", p: "App" },
  { t: "CopyPasta", u: "/copypasta", p: "App" },
]);

function makePage({ mode = "left", restoredQuery = "", home = true, width = 1440 } = {}) {
  // Left-rendered home: hero in <main> with the wrap. Top-rendered
  // home: wrap in the top-bar slot,
  // no hero (a live switch to left must create one). Non-home left
  // page: no button, no wrap, no hero, no search-index.
  const wrap = home
    ? `<div id="search-wrap"><form role="search" onsubmit="return false">
         <input id="q" type="search" placeholder="Search…" autocomplete="off">
       </form><ul id="results" role="listbox" hidden></ul></div>`
    : "";
  const hero = home && mode === "left"
    ? `<section class="hero"><div id="hero-search-home">${wrap}</div></section>`
    : "";
  const topbar = home && mode === "top"
    ? `<header class="topbar"><div class="topbar-search-slot search-expandable search-expanded" id="topbar-search-slot">${wrap}</div></header>`
    : "";
  // v0.0.12 \u00a72: no sidebar Search button in the fixture either —
  // it is not rendered on any page any more.
  const sidebarBtn = "";
  const searchIndex = home ? `<script id="search-index" type="application/json">${INDEX}</script>` : "";
  const dom = new JSDOM(
    `<!DOCTYPE html><html class="js"><head></head><body class="nav-${mode}${mode === "top" && home ? " search-expanded" : ""}">
     <div class="shell">
       <aside class="sidebar" id="sidebar">
         <div class="side-head"><a class="brand side-home" href="/">admindash4</a></div>
         <nav class="side-nav"><nav class="side-apps" aria-label="Applications"></nav></nav>
         ${sidebarBtn}
         <div class="side-user"><a class="btn small" href="/login">Login</a></div>
         <div class="side-foot"><span>v0.0.7</span></div>
       </aside>
       <div class="shell-main">${topbar}<main class="wide">${hero}<div class="panels"><section class="panel" id="panel-board">board</section></div></main></div>
     </div>
     ${searchIndex}
     </body></html>`,
    { url: home ? "http://localhost/" : "http://localhost/board", runScripts: "outside-only" },
  );
  const { window } = dom;
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  // jsdom has no scrolling: stub it so the button handler's
  // scrollIntoView call is a no-op instead of noise.
  window.Element.prototype.scrollIntoView = () => {};
  if (restoredQuery) window.localStorage.setItem("eu_last_query", restoredQuery);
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
  // Mirror the bundle init for the search placement only (the full
  // init also wires themes/flyouts — out of scope here).
  vm.runInContext("initExpandableSearch();", sandbox);
  return { window, sandbox };
}

function keydown(window, key, opts = {}, target = window.document) {
  const ev = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts });
  target.dispatchEvent(ev);
  return ev;
}

function heroChain(window) {
  // The structural width proof jsdom CAN give: wrap -> hero home ->
  // hero section -> <main>, hero before the panels, results in-flow
  // inside the wrap (so they push the panels down, not over them).
  const wrap = window.document.getElementById("search-wrap");
  const results = window.document.getElementById("results");
  const hero = window.document.querySelector("main .hero");
  const panels = window.document.querySelector("main .panels");
  const home = window.document.getElementById("hero-search-home");
  return {
    wrapInMain: !!wrap && !!wrap.closest("main"),
    wrapInHero: !!wrap && !!home && home.contains(wrap),
    heroVisible: !!hero && hero.style.display !== "none",
    heroBeforePanels: !!hero && !!panels
      && !!(hero.compareDocumentPosition(panels) & window.Node.DOCUMENT_POSITION_FOLLOWING),
    resultsInMain: !!results && !!results.closest("main"),
    resultsInWrap: !!wrap && !!results && wrap.contains(results),
    oneWrap: window.document.querySelectorAll("#search-wrap").length === 1,
    oneInput: window.document.querySelectorAll("#q").length === 1,
    noSidebarInput: !window.document.querySelector("#sidebar #q"),
  };
}

// Left home, wide (1440px): the wrap stays in the hero — the old
// code moved it into the sidebar above 860px.
{
  const { window, sandbox } = makePage({ mode: "left", width: 1440 });
  vm.runInContext('placeSearchWrap("left");', sandbox);
  const c = heroChain(window);
  check("left wide: wrap is in the hero in <main>", c.wrapInMain && c.wrapInHero, JSON.stringify(c));
  check("left wide: hero is visible", c.heroVisible);
  check("left wide: hero sits before the panels", c.heroBeforePanels);
  check("left wide: exactly one #search-wrap / #q", c.oneWrap && c.oneInput, JSON.stringify(c));
  check("left wide: no input in the sidebar", c.noSidebarInput);
  check("left wide: results list lives in <main>", c.resultsInMain && c.resultsInWrap, JSON.stringify(c));
}

// Left home, narrow (800px): same home — the left home no longer
// depends on width at all.
{
  const { window, sandbox } = makePage({ mode: "left", width: 800 });
  vm.runInContext('placeSearchWrap("left");', sandbox);
  const c = heroChain(window);
  check("left narrow: wrap is in the hero in <main>", c.wrapInMain && c.wrapInHero, JSON.stringify(c));
  check("left narrow: hero is visible", c.heroVisible);
}

// Typing a query renders results in <main> (in-flow, before the
// panels) — the squeezed-sidebar failure, fixed.
{
  const { window, sandbox } = makePage({ mode: "left" });
  vm.runInContext('placeSearchWrap("left");', sandbox);
  const input = window.document.getElementById("q");
  const results = window.document.getElementById("results");
  input.value = "prox";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  check("typing renders results (not hidden)", !results.hidden, `hidden=${results.hidden}`);
  const rows = results.querySelectorAll("li");
  check("typing finds the Proxmox result", rows.length >= 1 && [...rows].some((li) => li.textContent.includes("Proxmox")), `rows=${rows.length}`);
  check("results stay inside <main> while open", !!results.closest("main") && !!results.closest(".hero"));
  const panels = window.document.querySelector("main .panels");
  const hero = window.document.querySelector("main .hero");
  check(
    "results are before the panels in the DOM (in-flow push-down)",
    !!(hero.compareDocumentPosition(panels) & window.Node.DOCUMENT_POSITION_FOLLOWING),
  );
}

// `/` focuses the hero input (cold, and after a mode switch).
{
  const { window } = makePage({ mode: "left" });
  keydown(window, "/");
  check(
    "one / focuses the hero input",
    window.document.activeElement === window.document.getElementById("q"),
    `activeElement=${window.document.activeElement?.id || window.document.activeElement?.tagName}`,
  );
  const { window: w2, sandbox: s2 } = makePage({ mode: "top" });
  vm.runInContext('placeSearchWrap("left");', s2);
  keydown(w2, "/");
  check(
    "one / focuses the hero input after a top->left switch",
    w2.document.activeElement === w2.document.getElementById("q"),
  );
}

// v0.0.12 \u00a71: on load the home search is autofocused in BOTH
// modes (autofocusHomeSearch — the call the bundle init ends
// with), and v0.0.12 \u00a72: there is no sidebar Search button.
{
  const { window, sandbox } = makePage({ mode: "left" });
  const input = window.document.getElementById("q");
  check("no sidebar Search button on home (v0.0.12 \u00a72)", !window.document.getElementById("sidebar-search-btn"));
  vm.runInContext("autofocusHomeSearch();", sandbox);
  check(
    "autofocus: left-mode home load focuses the hero input",
    window.document.activeElement === input,
    `activeElement=${window.document.activeElement?.id || window.document.activeElement?.tagName}`,
  );
  check("autofocus adds no second input", window.document.querySelectorAll("#q").length === 1);
}
{
  const { window, sandbox } = makePage({ mode: "top" });
  vm.runInContext("autofocusHomeSearch();", sandbox);
  check(
    "autofocus: top-mode home load focuses the topbar input",
    window.document.activeElement === window.document.getElementById("q"),
  );
}
{
  const { window, sandbox } = makePage({ mode: "left", home: false });
  vm.runInContext("autofocusHomeSearch();", sandbox);
  check(
    "autofocus: non-home pages are never autofocused",
    window.document.activeElement === window.document.body,
  );
}

// F5 persistence: a fresh load with eu_last_query stored restores
// the query into the hero input AND re-renders its results.
{
  const { window, sandbox } = makePage({ mode: "left", restoredQuery: "kanban" });
  vm.runInContext('placeSearchWrap("left");', sandbox);
  const input = window.document.getElementById("q");
  const results = window.document.getElementById("results");
  check("F5: query is restored into the hero input", input.value === "kanban", `value=${JSON.stringify(input.value)}`);
  check("F5: results are rendered (hero open)", !results.hidden && results.querySelectorAll("li").length >= 1, `hidden=${results.hidden} rows=${results.querySelectorAll("li").length}`);
  check("F5: restored results live in the hero in <main>", !!results.closest("main .hero"));
  // v0.0.12 \u00a71: the restored query is focused AND fully
  // selected, so the next keystroke replaces it.
  vm.runInContext("autofocusHomeSearch();", sandbox);
  check("F5: restored query is focused", window.document.activeElement === input);
  check(
    "F5: restored query is fully selected",
    input.selectionStart === 0 && input.selectionEnd === input.value.length,
    `sel=${input.selectionStart}..${input.selectionEnd} of ${input.value.length}`,
  );
}

// Live mode switch: top-rendered home (no hero) -> left creates the
// hero in <main> before .panels and moves the one wrap into it;
// back to top moves the wrap to the top-bar slot and hides the hero.
{
  const { window, sandbox } = makePage({ mode: "top" });
  check("switch setup: top-rendered home has no hero", !window.document.querySelector(".hero"));
  vm.runInContext('placeSearchWrap("left");', sandbox);
  const c = heroChain(window);
  check("top->left: hero is created in <main>", c.wrapInMain && c.wrapInHero && c.heroVisible, JSON.stringify(c));
  check("top->left: created hero sits before the panels", c.heroBeforePanels);
  check("top->left: still exactly one #search-wrap", c.oneWrap);
  vm.runInContext('placeSearchWrap("top");', sandbox);
  const wrap = window.document.getElementById("search-wrap");
  const slot = window.document.getElementById("topbar-search-slot");
  const hero = window.document.querySelector(".hero");
  check("left->top: wrap moves back to the top-bar slot", slot.contains(wrap));
  check("left->top: wrap is .in-topbar again", wrap.classList.contains("in-topbar"));
  check("left->top: hero is hidden once the wrap leaves it", hero.style.display === "none", `display=${hero.style.display}`);
  check("left->top: still exactly one #search-wrap", window.document.querySelectorAll("#search-wrap").length === 1);
}

// Non-home left page: no button, no wrap, no hero, no crash — and
// no gap above Login (nothing rendered between nav and .side-user
// except the button wrapper, which is absent here).
{
  const { window, sandbox } = makePage({ mode: "left", home: false });
  check("non-home left: no sidebar Search button", !window.document.getElementById("sidebar-search-btn"));
  check("non-home left: no search-wrap", !window.document.getElementById("search-wrap"));
  check("non-home left: no hero", !window.document.querySelector(".hero"));
  check("non-home left: no search-index script", !window.document.getElementById("search-index"));
  vm.runInContext('placeSearchWrap("left");', sandbox);
  check("non-home left: placeSearchWrap is a no-op, no crash", !window.document.getElementById("search-wrap"));
  const nav = window.document.querySelector(".side-nav");
  const user = window.document.querySelector(".side-user");
  check(
    "non-home left: nothing sits between the nav and Login",
    nav.nextElementSibling === user,
    `next=${nav.nextElementSibling?.className || nav.nextElementSibling?.tagName}`,
  );
}

console.log(failures === 0 ? "left-hero-search: all passed" : `left-hero-search: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);








