

// Headless test for the v0.0.4 §1 flyout bug: the UNPINNED hover chain.
//
// Run from the repo root (no build needed, it reads the source):
//   node frontend/tests/flyout-unpinned.test.mjs
//
// The bug (reproduced here, not assumed): hover System Bookmarks >
// Virtualization (do NOT click/pin), then hover Proxmox. Opening
// Proxmox's flyout CLOSED the unpinned Virtualization flyout — and
// its parent, the System Bookmarks dropdown — first, then measured
// the Proxmox row inside the just-hidden panel (rect all zeros) and
// landed node01/node02 at (8, 8), top-left.
//
// Why (two defects that combine):
//   1. `ancestorFlyouts(node)` walked the DOM parent chain. An open
//      flyout is MOVED to <body>, so a node inside it is no longer a
//      DOM descendant of its GRANDPARENT flyout: walking up from
//      Proxmox finds only the Virtualization panel, not the System
//      Bookmarks dropdown. openFlyout then closes every open flyout
//      not in that set — the root dropdown — and closeFlyout(root)
//      recursively closes Virtualization too (its home <li> IS still
//      inside the root panel). The pinned path never hit this:
//      pinFlyoutChain records the ancestors in `pinnedFlyouts` and
//      hover opens pass keepPinned, so pinned ancestors survive.
//   2. `positionFlyout` then measured the row inside the
//      just-hidden panel (all zeros) — the v3.4 (8, 8) bug, back
//      through the hover path. openFlyout also decided `downward`
//      AFTER the closes, when the row's chain led back through the
//      re-homed panels into .topnav, so the level-3 flyout even
//      thought it was a root dropdown.
//
// The fix (app.ts, same section): the ancestor chain is recorded at
// open time (`flyoutParent`: each flyout remembers the panel its
// home row lived in), so ancestor detection walks the recorded
// chain instead of the broken DOM chain; closeFlyout closes
// descendants via that chain too; and openFlyout measures the row
// rect + the `downward` flag BEFORE closing anything, passing the
// pre-measured rect to positionFlyout.
//
// Method (same pattern as flyout.test.mjs, no jsdom, no browser):
// the harness extracts the REAL flyout functions out of
// frontend/src/app.ts (from the `flyoutHomes` comment to the hover
// section) and evaluates them in a `vm` context against a minimal
// fake DOM that mirrors layout.rs: li.tree-node > div.tree-row +
// div.tree-flyout > ul > li.tree-node ..., with the move-to-<body>
// on open, `hidden` panels returning all-zero rects (as a real
// browser does), and `closest(".topnav")` only true inside the top
// navbar. It then drives the real openFlyout the way the 150 ms
// hover timer does (openFlyout(node, row, { keepPinned: true })),
// in BOTH top and left modes, pinned and unpinned, at every depth.
//
// What it proves:
//   1. Unpinned hover chain, TOP mode: System > Virtualization >
//      Proxmox leaves all three flyouts open, and node01/node02's
//      flyout lands immediately RIGHT of the Proxmox row
//      (left = row.right + 8, top = row.top), NOT downward.
//   2. Same, LEFT mode.
//   3. Pinned chain (click-pin at every level), both modes: same
//      positions (regression: the pinned path must keep working).
//   4. Depth 2 (the Virtualization flyout itself) is rightward in
//      both modes, pinned and unpinned.
//   5. v3.4 regression: no flyout ever lands at (8, 8).
//   6. closeFlyout(root) closes the whole chain, including the
//      level-3 flyout whose home lives inside the moved level-2
//      panel (the old `flyout.contains(home)` check missed it).
//   7. Source guards: openFlyout measures the row BEFORE the close
//      loop (the rect/`downward` reads sit above the
//      `openFlyouts().forEach` close), and positionFlyout still
//      reads only the row's own rect (see flyout.test.mjs).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { transformSync } from "esbuild";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(join(ROOT, "..", "src", "app.ts"), "utf8");

// ---- extract the real flyout section from app.ts -----------------
const START = SRC.indexOf("/** Where each open flyout belongs");
// v0.0.53 (item 2): the hover section is the ONE HOVER
// UNIT block now; the primitives this harness drives end
// where it begins.
const END = SRC.indexOf("// v0.0.53 (item 2) — ONE HOVER UNIT");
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
// v0.0.53: positionFlyout also reserves the row's cluster
// slot (clusterReserveFor) and closeAllFlyouts resets the
// hover unit — both live outside the extraction window.
// The fake DOM has no clusters, so the reserve is 0 (the
// geometry asserted below: left = row.right + 8).
const STRIP_STUBS = "let openStrip = null; const stripHome = new WeakMap(); function closeTopnavStrip() {} const UI_ZOOM = 1; function toLayoutPx(v) { return v; } function clusterReserveFor() { return 0; } function resetHoverUnit() {}\n";
const FLYOUT_SRC = STRIP_STUBS + transformSync(SRC.slice(START, END), { loader: "ts" }).code;
// The extracted span is TypeScript (HTMLElement annotations), so it
// is transpiled with the project's own esbuild before evaluating —
// the harness still runs the REAL functions, only without types.

// ---- minimal fake DOM --------------------------------------------
// Only what the flyout code touches: parent/children, classList,
// dataset, style, hidden, appendChild (moves), contains, closest,
// querySelector (":scope > .tree-flyout" / ":scope > .tree-row >
// .tree-toggle"), querySelectorAll (".tree-flyout.open" on the
// document), getBoundingClientRect (all zeros when the element or
// any ancestor panel is hidden — as in a real browser), and
// offsetWidth/offsetHeight (the panel's size once visible).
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
    // Hidden panel (or a row inside one) measures all zeros.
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

// The vm context: a document with just body + querySelectorAll, a
// window with a viewport, and $$ (app.ts's helper, defined at the
// top of the file so it is not in the extracted span).
function freshContext() {
  allEls.length = 0;
  allEls.push(bodyEl);
  bodyEl.children = [];
  bodyEl.parentElement = null;
  const document = {
    body: bodyEl,
    querySelectorAll: (sel) => bodyEl.querySelectorAll(sel),
    querySelector: () => null,
  };
  const window = { innerWidth: 1280, innerHeight: 800 };
  const ctx = vm.createContext({
    document,
    window,
    console,
    $$: (s, root = document) => Array.from(root.querySelectorAll(s)),
  });
  vm.runInContext(FLYOUT_SRC, ctx);
  return ctx;
}

// ---- build the System > Virtualization > Proxmox tree ------------
// Mirrors layout.rs menu_item: li.tree-node > div.tree-row +
// div.tree-flyout > ul.tree-flyout-list > li.tree-node ... The
// top-mode root is div.tree-node.topnav-root inside .topnav; the
// left-mode root is a plain li.tree-node in the sidebar (no
// .topnav anywhere). Row rects are plausible on-screen positions.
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
  // Root row: top bar in top mode, sidebar in left mode.
  const sys = mkNode(mode === "top"
    ? { left: 100, top: 10, right: 260, bottom: 40 }
    : { left: 10, top: 100, right: 210, bottom: 130 });
  if (mode === "top") sys.node.classList.add("topnav-root");
  container.appendChild(sys.node);
  // Virtualization lives inside the root flyout; its row sits where
  // that panel drops (top mode: below the trigger; left mode: right
  // of the sidebar row).
  const virt = mkNode(mode === "top"
    ? { left: 110, top: 60, right: 350, bottom: 90 }
    : { left: 218, top: 100, right: 458, bottom: 130 });
  sys.ul.appendChild(virt.node);
  // Proxmox lives inside the Virtualization flyout.
  const prox = mkNode(mode === "top"
    ? { left: 368, top: 70, right: 618, bottom: 100 }
    : { left: 476, top: 100, right: 716, bottom: 130 });
  virt.ul.appendChild(prox.node);
  const n1 = mkLeaf({ left: 636, top: 70, right: 876, bottom: 100 });
  const n2 = mkLeaf({ left: 636, top: 100, right: 876, bottom: 130 });
  prox.ul.appendChild(n1.node);
  prox.ul.appendChild(n2.node);
  return { ctx, sys, virt, prox, n1, n2 };
}

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const ok = actual === expected;
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

// Hover in the harness = what the 150 ms timer calls.
function hover(ctx, node, row) {
  vm.runInContext(`openFlyout(__node, __row, { keepPinned: true })`, ctx);
}
function pin(ctx, node, row) {
  vm.runInContext(`openFlyout(__node, __row, { pinned: true })`, ctx);
}
function runWith(ctx, node, row, expr) {
  ctx.__node = node;
  ctx.__row = row;
  return vm.runInContext(expr, ctx);
}
function isOpen(flyout) {
  return flyout.classList.contains("open") && !flyout.hidden;
}

for (const mode of ["top", "left"]) {
  // --- unpinned hover chain -------------------------------------
  {
    const { ctx, sys, virt, prox } = buildTree(mode);
    runWith(ctx, sys.node, sys.row, `openFlyout(__node, __row, { keepPinned: true })`);
    runWith(ctx, virt.node, virt.row, `openFlyout(__node, __row, { keepPinned: true })`);
    check(`[${mode}] unpinned hover: level-2 flyout stays open`, isOpen(virt.flyout), true);
    runWith(ctx, prox.node, prox.row, `openFlyout(__node, __row, { keepPinned: true })`);
    check(`[${mode}] unpinned hover: root flyout stays open`, isOpen(sys.flyout), true);
    check(`[${mode}] unpinned hover: level-2 flyout stays open`, isOpen(virt.flyout), true);
    check(`[${mode}] unpinned hover: level-3 flyout opens`, isOpen(prox.flyout), true);
    check(`[${mode}] unpinned hover: level-3 flyout is NOT downward`, prox.flyout.dataset.downward, undefined);
    check(
      `[${mode}] unpinned hover: level-3 lands right of the Proxmox row`,
      prox.flyout.style.left,
      `${prox.row._rect.right + 8}px`,
    );
    check(
      `[${mode}] unpinned hover: level-3 aligns with the Proxmox row top`,
      prox.flyout.style.top,
      `${prox.row._rect.top}px`,
    );
    check(`[${mode}] unpinned hover: level-3 is not at (8,8)`, prox.flyout.style.left === "8px" && prox.flyout.style.top === "8px", false);
    // Depth 2 on its own chain: the Virtualization flyout is
    // rightward too (checked before Proxmox opened it is still
    // measurable from the same run — re-check its stored style).
    check(
      `[${mode}] unpinned hover: level-2 lands right of the Virtualization row`,
      virt.flyout.style.left,
      `${virt.row._rect.right + 8}px`,
    );
  }
  // --- pinned chain (click-pin at every level) -------------------
  // Flow B: the user clicks every row to pin it. Before the fix
  // this ALSO landed at (8, 8): a pinned open is an explicit
  // switch (keepPinned is off), so the pinned root was closed as a
  // non-ancestor and the chain collapsed the same way.
  {
    const { ctx, sys, virt, prox } = buildTree(mode);
    runWith(ctx, sys.node, sys.row, `openFlyout(__node, __row, { pinned: true })`);
    runWith(ctx, virt.node, virt.row, `openFlyout(__node, __row, { pinned: true })`);
    runWith(ctx, prox.node, prox.row, `openFlyout(__node, __row, { pinned: true })`);
    check(`[${mode}] pinned chain: root flyout stays open`, isOpen(sys.flyout), true);
    check(`[${mode}] pinned chain: level-2 flyout stays open`, isOpen(virt.flyout), true);
    check(`[${mode}] pinned chain: level-3 flyout opens`, isOpen(prox.flyout), true);
    check(
      `[${mode}] pinned chain: level-3 lands right of the Proxmox row`,
      prox.flyout.style.left,
      `${prox.row._rect.right + 8}px`,
    );
    check(
      `[${mode}] pinned chain: level-3 aligns with the Proxmox row top`,
      prox.flyout.style.top,
      `${prox.row._rect.top}px`,
    );
  }
  // --- pinned root + hover the rest (flow A, the control) --------
  // Click-pin ONLY the root, then hover deeper. Before the fix this
  // already worked (keepPinned keeps the pinned root, and the
  // level-2 panel is the immediate ancestor, so the DOM walk finds
  // it) — it must keep working after the fix.
  {
    const { ctx, sys, virt, prox } = buildTree(mode);
    runWith(ctx, sys.node, sys.row, `openFlyout(__node, __row, { pinned: true })`);
    runWith(ctx, virt.node, virt.row, `openFlyout(__node, __row, { keepPinned: true })`);
    runWith(ctx, prox.node, prox.row, `openFlyout(__node, __row, { keepPinned: true })`);
    check(`[${mode}] pin-root + hover: root flyout stays open`, isOpen(sys.flyout), true);
    check(`[${mode}] pin-root + hover: level-2 flyout stays open`, isOpen(virt.flyout), true);
    check(`[${mode}] pin-root + hover: level-3 flyout opens`, isOpen(prox.flyout), true);
    check(
      `[${mode}] pin-root + hover: level-3 lands right of the Proxmox row`,
      prox.flyout.style.left,
      `${prox.row._rect.right + 8}px`,
    );
    check(
      `[${mode}] pin-root + hover: level-3 aligns with the Proxmox row top`,
      prox.flyout.style.top,
      `${prox.row._rect.top}px`,
    );
  }
  // --- closing the root closes the whole chain -------------------
  // Uses flow A so all three flyouts are genuinely open before the
  // close (in the unpinned flow the bug has already closed two of
  // them, which would make this check vacuous).
  {
    const { ctx, sys, virt, prox } = buildTree(mode);
    runWith(ctx, sys.node, sys.row, `openFlyout(__node, __row, { pinned: true })`);
    runWith(ctx, virt.node, virt.row, `openFlyout(__node, __row, { keepPinned: true })`);
    runWith(ctx, prox.node, prox.row, `openFlyout(__node, __row, { keepPinned: true })`);
    check(`[${mode}] close root: all three open before closing`, isOpen(sys.flyout) && isOpen(virt.flyout) && isOpen(prox.flyout), true);
    vm.runInContext(`closeFlyout(__rootFlyout)`, Object.assign(ctx, { __rootFlyout: sys.flyout }));
    check(`[${mode}] close root: level-2 closes too`, isOpen(virt.flyout), false);
    check(`[${mode}] close root: level-3 closes too`, isOpen(prox.flyout), false);
  }
}

// ---- source guards: measure before any close --------------------
// openFlyout must read the row rect + the `downward` flag BEFORE
// the close loop (openFlyouts().forEach ... closeFlyout), or a row
// inside a panel closed by that loop measures all zeros.
{
  const openFn = SRC.match(/function openFlyout\([\s\S]*?\n\}/);
  if (!openFn) {
    console.log("FAIL  could not find function openFlyout in app.ts");
    fail++;
  } else {
    const body = openFn[0];
    const rectAt = body.indexOf("getBoundingClientRect()");
    const downAt = body.indexOf('const downward =');
    const closeAt = body.indexOf("openFlyouts().forEach");
    check("openFlyout measures the row before the close loop", rectAt >= 0 && closeAt >= 0 && rectAt < closeAt, true);
    check("openFlyout decides downward before the close loop", downAt >= 0 && closeAt >= 0 && downAt < closeAt, true);
    check("openFlyout passes the pre-measured rect to positionFlyout", body.includes("positionFlyout(flyout, row, rect)"), true);
  }
  const closeFn = SRC.match(/function closeFlyout[\s\S]*?\n\}/);
  if (!closeFn) {
    console.log("FAIL  could not find function closeFlyout in app.ts");
    fail++;
  } else {
    check(
      "closeFlyout finds descendants via the recorded chain, not only contains()",
      closeFn[0].includes("flyoutAncestors"),
      true,
    );
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);








