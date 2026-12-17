

// Headless test for the v0.0.5 flyout changes: the SINGLE-PIN rule
// (§1) and the configurable hover-close delay (§2).
//
// Run from the repo root (no build needed, it reads the source):
//   node frontend/tests/flyout-pin.test.mjs
//
// §1 — SINGLE-PIN RULE. Before this change, pinning a flyout only
// unpinned the others on the openFlyout pinned path (a click that
// OPENS a closed flyout). The toggleFlyout path — click a
// HOVER-opened flyout to pin it — called pinFlyoutChain directly
// with no close at all: hover Docs open (the hover path keeps
// pinned flyouts alone), click Docs to pin it, and both Docs AND
// the earlier Virtualization pin stayed pinned. The rule now:
// pinning any flyout unpins + closes every previously pinned
// flyout that is NOT an ancestor of the newly pinned one.
// Pinning a nested child pins its whole ancestor chain (as before)
// and unpins everything else. Clicking an already-pinned flyout
// still unpins just that level (as before). Esc still closes the
// topmost only. Hover never unpins anything.
//
// §2 — CLOSE DELAY. The hover-close grace was a hardcoded 200 ms
// in scheduleHoverClose. It is now `SiteConfig.flyout_close_delay_ms`
// (default 600, Manage → Site settings, 0–2 s), read by app.ts
// from `data-flyout-close-delay` on <html> (falling back to the
// search input #q, like the search settings' data attributes) and
// used for the hover-close timer in BOTH nav modes. The hover-OPEN
// delay stays 150 ms. (v0.0.53 item 2: the timer is the hover
// unit's scheduleUnitClose, waiting max(500, the configured
// delay) — the assertions below follow it.)
//
// Method (same pattern as flyout-unpinned.test.mjs, no jsdom, no
// browser): the harness extracts the REAL flyout functions out of
// frontend/src/app.ts (from the `flyoutHomes` comment through
// the v0.0.53 hover-unit block — a wider span than
// flyout-unpinned, so it also covers scheduleUnitClose and
// flyoutCloseDelayMs) and evaluates them in a `vm` context against
// a minimal fake DOM that mirrors layout.rs, with TWO top-level
// menus — System > Virtualization > Proxmox and an unrelated Docs
// — so a pin can be shown to kill the other chain.
//
// What it proves:
//   1. Pin Virtualization, then pin Docs: Virtualization (and its
//      ancestor System) close, Docs stays open and pinned.
//   2. The regression case: pin the level-3 chain by clicking each
//      row (toggleFlyout), hover Docs open, then click Docs to pin
//      it — the whole level-3 chain closes and only Docs stays
//      pinned. (Before the fix, both chains stayed pinned.)
//   3. Pin a level-3 chain, then pin an unrelated top-level: only
//      the new chain stays pinned.
//   4. Clicking a pinned flyout unpins just that level: unpinning
//      Proxmox leaves System + Virtualization open and pinned.
//   5. Esc (closeTopFlyout) closes only the topmost flyout.
//   6. Hover never unpins: hovering Docs while Virtualization is
//      pinned leaves the pin alone (Docs itself stays unpinned).
//   7. Close delay: scheduleUnitClose uses the configured value
//      from <html> (preferred) or #q (fallback), defaults to 600
//      with no attribute, and clamps to 0..=2000 ms (floored at
//      the unit's 500); a non-number falls back to 600.
//   8. Source guards: no hardcoded 200 ms delay remains in the
//      flyout code, the hover-open delay is still 150 ms, and
//      pinFlyoutChain closes non-ancestor pinned flyouts.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { transformSync } from "esbuild";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(join(ROOT, "..", "src", "app.ts"), "utf8");

// ---- extract the real flyout section from app.ts -----------------
const START = SRC.indexOf("/** Where each open flyout belongs");
// v0.0.53 (item 2): the hover timers became the ONE
// HOVER UNIT block (pointermove-driven); the extraction
// runs to the end of that block (the top-mode strip
// section follows it).
const END = SRC.indexOf("// v0.0.44 (Fix 1) — TOP MODE");
if (START < 0 || END < 0 || END <= START) {
  console.log("FAIL  could not find the flyout section in app.ts — it moved; update this harness");
  process.exit(1);
}
// v0.0.44 harness repair: openFlyout/positionFlyout now consult
// the topbar action strip's state (Fix 1) — stripHome / openStrip
// / closeTopnavStrip are declared outside this harness's
// extraction window. The fake DOM has no strip, so stub the state
// as "no strip open" (closeTopnavStrip is then never called).
// (Also: positionFlyout converts rect->style px through
// UI_ZOOM/toLayoutPx — the fake geometry here is unzoomed, so
// the factor is 1 and the conversion is the identity; the zoomed
// behaviour is proven in real Chromium by v044-scale-browser.)
// v0.0.53: the unit block (inside the extraction window
// now) also consults the cluster/strip state declared
// below it in app.ts. The fake DOM has neither, so stub
// them as "nothing open" (the unit's open/close callbacks
// are captured by the fake setTimeout, never run).
const STRIP_STUBS = "let openStrip = null; const stripHome = new WeakMap(); function closeTopnavStrip() {} const UI_ZOOM = 1; function toLayoutPx(v) { return v; } let openCluster = null; const clusterHome = new WeakMap(); function closeSidenavCluster() {} function cancelClusterShow() {} function cancelClusterClose() {} function scheduleClusterClose() {} function clusterRow() { return null; } function openSidenavCluster() {} function clusterReserveFor() { return 0; } function cancelStripClose() {} function scheduleStripClose() {} function stripTriggerRow() { return null; } function openTopnavStrip() {} function anyDialogOpen() { return false; }\n";
const FLYOUT_SRC = STRIP_STUBS + transformSync(SRC.slice(START, END), { loader: "ts" }).code;

// ---- minimal fake DOM (as flyout-unpinned.test.mjs, extended) ----
// Adds: document.documentElement (for the <html> data attribute),
// document.getElementById (for the #q fallback), and a capturing
// setTimeout (so scheduleHoverClose's delay is observable).
class ClassList {
  constructor() { this.s = new Set(); }
  add(c) { this.s.add(c); }
  remove(c) { this.s.delete(c); }
  contains(c) { return this.s.has(c); }
  toggle(c, force) {
    if (force === undefined) this.s.has(c) ? this.s.delete(c) : this.s.add(c);
    else force ? this.s.add(c) : this.s.delete(c);
  }
}

const allEls = [];
class El {
  constructor(tag, classes = []) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.dataset = {};
    this.style = {};
    this.hidden = false;
    this.classList = new ClassList();
    classes.forEach((c) => this.classList.add(c));
    this._rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    this._w = 260;
    this._h = 200;
    allEls.push(this);
  }
  appendChild(child) {
    if (child.parentElement) {
      const i = child.parentElement.children.indexOf(child);
      if (i >= 0) child.parentElement.children.splice(i, 1);
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  contains(node) {
    let el = node;
    while (el) {
      if (el === this) return true;
      el = el.parentElement;
    }
    return false;
  }
  closest(sel) {
    const cls = sel.replace(/^\./, "");
    let el = this;
    while (el) {
      if (el.classList && el.classList.contains(cls)) return el;
      el = el.parentElement;
    }
    return null;
  }
  querySelector(sel) {
    if (sel === ":scope > .tree-flyout") {
      return this.children.find((c) => c.classList.contains("tree-flyout")) ?? null;
    }
    if (sel === ":scope > .tree-row > .tree-toggle") {
      const row = this.children.find((c) => c.classList.contains("tree-row"));
      if (!row) return null;
      return row.children.find((c) => c.classList.contains("tree-toggle")) ?? null;
    }
    return null;
  }
  querySelectorAll(sel) {
    if (sel === ".tree-flyout.open") {
      return allEls.filter((e) => e.classList.contains("tree-flyout") && e.classList.contains("open"));
    }
    return [];
  }
  setAttribute() {}
  getBoundingClientRect() {
    let el = this;
    while (el) {
      if (el.hidden) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
      if (el.classList.contains("tree-flyout") && !el.classList.contains("open")) {
        return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
      }
      el = el.parentElement;
    }
    return { ...this._rect };
  }
  get offsetWidth() { return this.hidden ? 0 : this._w; }
  get offsetHeight() { return this.hidden ? 0 : this._h; }
}

const bodyEl = new El("body");

function freshContext() {
  allEls.length = 0;
  allEls.push(bodyEl);
  bodyEl.children = [];
  bodyEl.parentElement = null;
  const htmlEl = new El("html");
  const qEl = new El("input");
  const delays = [];
  const document = {
    body: bodyEl,
    documentElement: htmlEl,
    querySelectorAll: (sel) => bodyEl.querySelectorAll(sel),
    querySelector: () => null,
    getElementById: (id) => (id === "q" ? qEl : null),
    hasFocus: () => true,
    // v0.0.53: the unit block registers pointermove/focus
    // listeners on document and mouseleave on <html>; the
    // harness drives the unit's functions directly, so the
    // registrations are accepted and ignored.
    addEventListener: () => {},
  };
  htmlEl.addEventListener = () => {};
  // v0.0.47: the extracted flyout section now registers a
  // window "blur" listener (the hover-close stand-down while
  // the window is unfocused) and its close callback reads
  // document.hasFocus() — the fakes grow both stubs. The fake
  // window is focused, like the real one in these scenarios.
  // v0.0.53: the unit schedules through window.setTimeout —
  // the same capturing fake as the global one.
  const window = {
    innerWidth: 1280, innerHeight: 800, addEventListener: () => {},
    setTimeout: (fn, ms) => { delays.push(ms); return delays.length; },
    clearTimeout: () => {},
  };
  const ctx = vm.createContext({
    document,
    window,
    console,
    $$: (s, root = document) => Array.from(root.querySelectorAll(s)),
    setTimeout: (fn, ms) => { delays.push(ms); return delays.length; },
    clearTimeout: () => {},
  });
  vm.runInContext(FLYOUT_SRC, ctx);
  ctx.__htmlEl = htmlEl;
  ctx.__qEl = qEl;
  ctx.__delays = delays;
  return ctx;
}

// ---- build the System > Virtualization > Proxmox + Docs tree ----
// Mirrors layout.rs menu_item: li.tree-node > div.tree-row +
// div.tree-flyout > ul > li.tree-node ... Docs is a second,
// unrelated top-level menu with one leaf child.
function buildTree(mode) {
  const ctx = freshContext();
  const body = bodyEl;
  const container = new El(mode === "top" ? "div" : "nav", mode === "top" ? ["topnav"] : ["side-nav"]);
  body.appendChild(container);
  const mkNode = (rowRect) => {
    const node = new El("li", ["tree-node", "has-sub"]);
    const row = new El("div", ["tree-row"]);
    row._rect = { ...rowRect, width: rowRect.right - rowRect.left, height: rowRect.bottom - rowRect.top };
    const toggle = new El("button", ["tree-toggle"]);
    row.appendChild(toggle);
    const flyout = new El("div", ["tree-flyout"]);
    flyout.hidden = true;
    const ul = new El("ul", ["tree-flyout-list"]);
    flyout.appendChild(ul);
    node.appendChild(row);
    node.appendChild(flyout);
    return { node, row, flyout, ul };
  };
  const mkLeaf = (rowRect) => {
    const node = new El("li", ["tree-node"]);
    const row = new El("div", ["tree-row"]);
    row._rect = { ...rowRect, width: rowRect.right - rowRect.left, height: rowRect.bottom - rowRect.top };
    node.appendChild(row);
    return { node, row };
  };
  const sys = mkNode(mode === "top"
    ? { left: 100, top: 10, right: 260, bottom: 40 }
    : { left: 10, top: 100, right: 210, bottom: 130 });
  if (mode === "top") sys.node.classList.add("topnav-root");
  container.appendChild(sys.node);
  const virt = mkNode(mode === "top"
    ? { left: 110, top: 60, right: 350, bottom: 90 }
    : { left: 218, top: 100, right: 458, bottom: 130 });
  sys.ul.appendChild(virt.node);
  const prox = mkNode(mode === "top"
    ? { left: 368, top: 70, right: 618, bottom: 100 }
    : { left: 476, top: 100, right: 716, bottom: 130 });
  virt.ul.appendChild(prox.node);
  const n1 = mkLeaf({ left: 636, top: 70, right: 876, bottom: 100 });
  prox.ul.appendChild(n1.node);
  const docs = mkNode(mode === "top"
    ? { left: 300, top: 10, right: 420, bottom: 40 }
    : { left: 10, top: 150, right: 210, bottom: 180 });
  container.appendChild(docs.node);
  const d1 = mkLeaf(mode === "top"
    ? { left: 310, top: 60, right: 550, bottom: 90 }
    : { left: 218, top: 150, right: 458, bottom: 180 });
  docs.ul.appendChild(d1.node);
  return { ctx, sys, virt, prox, docs };
}

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const ok = actual === expected;
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

function runWith(ctx, node, row, expr) {
  ctx.__node = node;
  ctx.__row = row;
  return vm.runInContext(expr, ctx);
}
function callWith(ctx, flyout, expr) {
  ctx.__f = flyout;
  return vm.runInContext(expr, ctx);
}
function isOpen(flyout) {
  return flyout.classList.contains("open") && !flyout.hidden;
}
function isPinned(ctx, flyout) {
  return callWith(ctx, flyout, `pinnedFlyouts.has(__f)`);
}
function openPinned(ctx, node, row) {
  runWith(ctx, node, row, `openFlyout(__node, __row, { pinned: true })`);
}
function openHover(ctx, node, row) {
  runWith(ctx, node, row, `openFlyout(__node, __row, { keepPinned: true })`);
}
function toggle(ctx, node, row) {
  runWith(ctx, node, row, `toggleFlyout(__node, __row)`);
}
function closeUnpinned(ctx) {
  vm.runInContext(`closeUnpinnedFlyouts()`, ctx);
}
// Pin a whole chain the way a user does: click each row in turn.
function pinChain(ctx, ...levels) {
  for (const { node, row } of levels) toggle(ctx, node, row);
}

for (const mode of ["top", "left"]) {
  // --- 1. pin Virtualization, then pin Docs -----------------------
  {
    const { ctx, sys, virt, docs } = buildTree(mode);
    openPinned(ctx, virt.node, virt.row);
    check(`[${mode}] pin Virt: Virtualization opens pinned`, isOpen(virt.flyout) && isPinned(ctx, virt.flyout), true);
    check(`[${mode}] pin Virt: System pins with it (ancestor chain)`, isPinned(ctx, sys.flyout), true);
    openPinned(ctx, docs.node, docs.row);
    check(`[${mode}] pin Docs: Virtualization closes`, isOpen(virt.flyout), false);
    check(`[${mode}] pin Docs: Virtualization unpins`, isPinned(ctx, virt.flyout), false);
    check(`[${mode}] pin Docs: System closes too`, isOpen(sys.flyout), false);
    check(`[${mode}] pin Docs: Docs opens pinned`, isOpen(docs.flyout) && isPinned(ctx, docs.flyout), true);
    closeUnpinned(ctx);
    check(`[${mode}] pin Docs: Docs survives the hover-close (still pinned)`, isOpen(docs.flyout), true);
  }
  // --- 2. the regression: hover-open, then CLICK to pin ----------
  // Pin the level-3 chain by clicking each row, hover Docs open,
  // then click Docs to pin it. Before the fix both chains stayed
  // pinned: toggleFlyout's pin path called pinFlyoutChain with no
  // close at all (only the openFlyout pinned path closed
  // non-ancestors).
  {
    const { ctx, sys, virt, prox, docs } = buildTree(mode);
    pinChain(ctx, sys, virt, prox);
    check(`[${mode}] click-pin chain: all three open + pinned`, isOpen(sys.flyout) && isOpen(virt.flyout) && isOpen(prox.flyout) && isPinned(ctx, prox.flyout), true);
    openHover(ctx, docs.node, docs.row);
    check(`[${mode}] hover Docs: chain stays open (hover keeps pins)`, isOpen(sys.flyout) && isOpen(virt.flyout) && isOpen(prox.flyout), true);
    check(`[${mode}] hover Docs: Docs opens unpinned`, isOpen(docs.flyout) && !isPinned(ctx, docs.flyout), true);
    toggle(ctx, docs.node, docs.row);
    check(`[${mode}] click-pin Docs: level-3 closes`, isOpen(prox.flyout), false);
    check(`[${mode}] click-pin Docs: level-2 closes`, isOpen(virt.flyout), false);
    check(`[${mode}] click-pin Docs: root closes`, isOpen(sys.flyout), false);
    check(`[${mode}] click-pin Docs: old chain unpins`, !isPinned(ctx, sys.flyout) && !isPinned(ctx, virt.flyout) && !isPinned(ctx, prox.flyout), true);
    check(`[${mode}] click-pin Docs: Docs stays open + pinned`, isOpen(docs.flyout) && isPinned(ctx, docs.flyout), true);
    closeUnpinned(ctx);
    check(`[${mode}] click-pin Docs: Docs survives the hover-close`, isOpen(docs.flyout), true);
  }
  // --- 3. pin a level-3 chain, then pin an unrelated top-level ---
  {
    const { ctx, sys, virt, prox, docs } = buildTree(mode);
    pinChain(ctx, sys, virt, prox);
    pinChain(ctx, docs);
    check(`[${mode}] re-pin: level-3 closes`, isOpen(prox.flyout), false);
    check(`[${mode}] re-pin: level-2 closes`, isOpen(virt.flyout), false);
    check(`[${mode}] re-pin: old root closes`, isOpen(sys.flyout), false);
    check(`[${mode}] re-pin: only the new chain stays pinned`, isOpen(docs.flyout) && isPinned(ctx, docs.flyout) && !isPinned(ctx, prox.flyout), true);
  }
  // --- 4. clicking a pinned flyout unpins just that level --------
  {
    const { ctx, sys, virt, prox } = buildTree(mode);
    pinChain(ctx, sys, virt, prox);
    toggle(ctx, prox.node, prox.row);
    check(`[${mode}] unpin level-3: Proxmox closes`, isOpen(prox.flyout), false);
    check(`[${mode}] unpin level-3: Proxmox unpins`, isPinned(ctx, prox.flyout), false);
    check(`[${mode}] unpin level-3: level-2 stays open`, isOpen(virt.flyout), true);
    check(`[${mode}] unpin level-3: root stays open`, isOpen(sys.flyout), true);
    closeUnpinned(ctx);
    check(`[${mode}] unpin level-3: level-2 stays pinned`, isOpen(virt.flyout) && isPinned(ctx, virt.flyout), true);
    check(`[${mode}] unpin level-3: root stays pinned`, isOpen(sys.flyout) && isPinned(ctx, sys.flyout), true);
  }
  // --- 5. Esc closes only the topmost -----------------------------
  {
    const { ctx, sys, virt, prox } = buildTree(mode);
    pinChain(ctx, sys, virt, prox);
    vm.runInContext(`closeTopFlyout()`, ctx);
    check(`[${mode}] Esc: topmost (level-3) closes`, isOpen(prox.flyout), false);
    check(`[${mode}] Esc: level-2 stays open`, isOpen(virt.flyout), true);
    check(`[${mode}] Esc: root stays open`, isOpen(sys.flyout), true);
    vm.runInContext(`closeTopFlyout()`, ctx);
    check(`[${mode}] Esc again: level-2 closes`, isOpen(virt.flyout), false);
    check(`[${mode}] Esc again: root stays open`, isOpen(sys.flyout), true);
  }
  // --- 6. hover never unpins --------------------------------------
  {
    const { ctx, sys, virt, docs } = buildTree(mode);
    pinChain(ctx, sys, virt);
    openHover(ctx, docs.node, docs.row);
    check(`[${mode}] hover: pinned chain stays open`, isOpen(sys.flyout) && isOpen(virt.flyout), true);
    closeUnpinned(ctx);
    check(`[${mode}] hover: pinned chain survives the hover-close`, isOpen(sys.flyout) && isOpen(virt.flyout), true);
    check(`[${mode}] hover: hover-opened Docs closes (unpinned)`, isOpen(docs.flyout), false);
  }
}

// ---- 7. close delay: configured value, default, clamp -------------
// v0.0.53 (item 2): the close is the hover unit's now —
// scheduleUnitClose waits unitGraceMs() = max(500, the
// configured flyout-close delay): the unit's grace is
// generous by design and never shorter than the Manage
// setting, so sub-500 settings floor at 500.
function delayFor(htmlDelay, qDelay) {
  const ctx = freshContext();
  if (htmlDelay !== undefined) ctx.__htmlEl.dataset.flyoutCloseDelay = htmlDelay;
  if (qDelay !== undefined) ctx.__qEl.dataset.flyoutCloseDelay = qDelay;
  vm.runInContext(`scheduleUnitClose()`, ctx);
  return ctx.__delays[0];
}
check("close delay: no attribute anywhere defaults to 600 ms", delayFor(undefined, undefined), 600);
check("close delay: <html> data attribute is used", delayFor("1200", undefined), 1200);
check("close delay: #q data attribute is the fallback (floored at the unit's 500)", delayFor(undefined, "250"), 500);
check("close delay: <html> wins over #q", delayFor("900", "250"), 900);
check("close delay: above 2000 ms clamps to 2000", delayFor("5000", undefined), 2000);
check("close delay: below 0 clamps to 0, floored at 500", delayFor("-50", undefined), 500);
check("close delay: 0 ms floors at the unit's 500", delayFor("0", undefined), 500);
check("close delay: a non-number falls back to 600", delayFor("soon", undefined), 600);
check("close delay: an empty attribute falls back to 600", delayFor("", undefined), 600);

// ---- 8. source guards ---------------------------------------------
{
  const pinFn = SRC.match(/function pinFlyoutChain\([\s\S]*?\n\}/);
  if (!pinFn) {
    console.log("FAIL  could not find function pinFlyoutChain in app.ts");
    fail++;
  } else {
    check(
      "pinFlyoutChain closes non-ancestor pinned flyouts",
      pinFn[0].includes("closeFlyout(f)") && pinFn[0].includes("pinnedFlyouts"),
      true,
    );
    check(
      "pinFlyoutChain keeps the new pin's ancestors",
      pinFn[0].includes("ancestorFlyouts(node)"),
      true,
    );
  }
  // v0.0.53 (item 2): scheduleHoverClose became the unit's
  // scheduleUnitClose, waiting unitGraceMs() — which is
  // where the configured delay (floored at 500) lives.
  const schedFn = SRC.match(/function scheduleUnitClose\([\s\S]*?\n\}/);
  if (!schedFn) {
    console.log("FAIL  could not find function scheduleUnitClose in app.ts");
    fail++;
  } else {
    check(
      "scheduleUnitClose waits the unit grace, not a literal",
      schedFn[0].includes("unitGraceMs()"),
      true,
    );
    check(
      "scheduleUnitClose has no hardcoded 200 ms delay",
      !schedFn[0].includes("200"),
      true,
    );
  }
  const graceFn = SRC.match(/function unitGraceMs\([\s\S]*?\n\}/);
  check(
    "unitGraceMs floors the configured delay at 500 ms",
    !!graceFn && graceFn[0].includes("Math.max(500, flyoutCloseDelayMs())"),
    true,
  );
  const hoverFn = SRC.match(/function flyoutCloseDelayMs\([\s\S]*?\n\}/);
  if (!hoverFn) {
    console.log("FAIL  could not find function flyoutCloseDelayMs in app.ts");
    fail++;
  } else {
    check(
      "flyoutCloseDelayMs reads the <html> data attribute",
      hoverFn[0].includes("documentElement.dataset.flyoutCloseDelay"),
      true,
    );
    check(
      "flyoutCloseDelayMs falls back to #q",
      hoverFn[0].includes('getElementById("q")'),
      true,
    );
    check(
      "flyoutCloseDelayMs clamps to 0..=2000 ms",
      hoverFn[0].includes("Math.min(2000") && hoverFn[0].includes("Math.max(0"),
      true,
    );
    check(
      "flyoutCloseDelayMs defaults to 600 ms",
      hoverFn[0].includes("return 600"),
      true,
    );
  }
  // The hover-OPEN delay is still a fixed 150 ms — the
  // unit's UNIT_FLYOUT_OPEN_DELAY since v0.0.53 (the
  // mouseover listener it lived in is gone).
  check(
    "hover-open delay is still 150 ms",
    SRC.includes("const UNIT_FLYOUT_OPEN_DELAY = 150;"),
    true,
  );
  check(
    "the unit is driven by one pointermove listener",
    SRC.includes('document.addEventListener("pointermove"'),
    true,
  );
  // No hardcoded 200 ms anywhere in the flyout section.
  const flyoutSpan = SRC.slice(START, END);
  check(
    "no literal 200 ms delay remains in the flyout code",
    !/setTimeout\([^)]*,\s*200\s*\)/.test(flyoutSpan) && !flyoutSpan.includes("200 ms"),
    true,
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);








