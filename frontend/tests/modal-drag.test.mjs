

// Headless test for the v0.0.4 §2 shared modal drag/resize helper.
//
// Run from the repo root (no build needed, it reads the source):
//   node frontend/tests/modal-drag.test.mjs
//
// The bug it proves fixed: CopyPasta's "New card" modal was NOT
// draggable from its top. Its old local handler wrote
// `modal.style.left/top` on drag — but a .cp-modal is a STATIC flex
// item inside its overlay (no `position` set), and left/top do
// NOTHING on a static element. The handler ran, the numbers were
// written, the modal never moved. The shared startModalDrag (app.ts,
// window.Ad4Modal) switches the element to position:fixed at its
// current rect BEFORE moving it, so the same code drags a <dialog>
// and a .cp-modal alike.
//
// Method (same pattern as flyout-unpinned.test.mjs, no jsdom, no
// browser): the harness extracts the REAL helper functions out of
// frontend/src/app.ts (clampModalPos, startModalDrag,
// toggleModalMaximized, makeModalDraggable, makeModalResizable, plus
// the window.Ad4Modal export), transpiles them with the project's
// esbuild, and evaluates them in a `vm` context against minimal
// fake elements (a static div modal shaped like .cp-modal, and a
// fake HTMLDialogElement).
//
// What it proves:
//   1. Dragging a STATIC div modal moves it: position becomes
//      fixed at its rect, then follows the pointer by the delta.
//   2. Dragging a <dialog> moves it the same way (the old
//      delegated behaviour, now shared).
//   3. A drag started on a button inside the header does nothing
//      (the ✕ / tab buttons keep working).
//   4. The position clamps to the viewport (never off the top/left,
//      never so far right/down that no grabbable strip remains).
//   5. Double-click maximises / restores: dialogs via the
//      .maximized class, div modals via saved inline geometry.
//   6. makeResizable adds a bottom-right grip — except on an
//      element whose CSS says resize:none (CopyPasta's
//      .cp-modal-small), which gets none; dragging the grip resizes
//      with a 240x160 minimum.
//   7. makeDraggable is idempotent (a second call adds no second
//      pointerdown handler) and window.Ad4Modal exposes both
//      functions.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { transformSync } from "esbuild";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(join(ROOT, "..", "src", "app.ts"), "utf8");

const START = SRC.indexOf("/** Clamp a dragged modal's top-left");
const END = SRC.indexOf("// Drag a modal by its title — delegated");
if (START < 0 || END < 0 || END <= START) {
  console.log("FAIL  could not find the shared modal helper in app.ts — it moved; update this harness");
  process.exit(1);
}
const HELPER_SRC = transformSync(SRC.slice(START, END), { loader: "ts" }).code;
// v0.0.44 harness repair (same as the manage suites): the extracted
// helpers resolve the resize grip's title through the i18n catalog;
// the sandbox supplies t() backed by the catalog's English values.
const __catalog = JSON.parse(readFileSync(new URL("../../i18n/catalog.json", import.meta.url), "utf8"));
function __t(key, args) {
  let v = __catalog[key]?.en ?? key;
  if (args) for (const [k, val] of Object.entries(args)) v = v.replaceAll(`{${k}}`, String(val));
  return v;
}

// ---- minimal fake DOM --------------------------------------------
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

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.style = {};
    this._listeners = {};
    this.classList = new ClassList();
    this._rect = { left: 200, top: 120, right: 920, bottom: 600, width: 720, height: 480 };
    this._position = "static";
    this._resize = "both";
    this._captured = null;
  }
  appendChild(child) { this.children.push(child); return child; }
  setAttribute(k, v) { (this._attrs ??= {})[k] = v; }
  getAttribute(k) { return this._attrs?.[k] ?? null; }
  querySelectorAll(sel) {
    if (sel === ".modal-title" || sel === ".cp-modal-head") return this._handles ?? [];
    return [];
  }
  addEventListener(type, fn) { (this._listeners[type] ??= []).push(fn); }
  removeEventListener(type, fn) {
    const l = this._listeners[type];
    if (!l) return;
    const i = l.indexOf(fn);
    if (i >= 0) l.splice(i, 1);
  }
  setPointerCapture(id) { this._captured = id; }
  getBoundingClientRect() { return { ...this._rect }; }
}

class FakeDialog extends El {
  constructor() { super("dialog"); this._position = "absolute"; this.open = true; }
}

// The vm context needs HTMLDialogElement (toggleModalMaximized
// does `el instanceof HTMLDialogElement`), a window with a
// viewport + getComputedStyle, and document.createElement.
function freshContext() {
  const created = [];
  const ctx = vm.createContext({
    console,
    window: {
      innerWidth: 1280,
      innerHeight: 800,
      getComputedStyle: (el) => ({ position: el._position, resize: el._resize }),
    },
    document: {
      createElement: (tag) => {
        const el = new El(tag);
        created.push(el);
        return el;
      },
    },
    HTMLDialogElement: FakeDialog,
    // v0.0.44 harness repair: the extracted helpers now convert
    // rect->style px through UI_ZOOM/toLayoutPx (Overhaul A). This
    // harness's fake geometry is unzoomed, so the probe's result
    // here is 1 and the conversion is the identity — the zoomed
    // behaviour itself is proven in real Chromium by
    // v044-scale-browser.test.mjs.
    UI_ZOOM: 1,
    toLayoutPx: (v) => v,
    t: __t,
  });
  ctx.__created = created;
  vm.runInContext(HELPER_SRC, ctx);
  return ctx;
}

function fire(el, type, ev) {
  (el._listeners[type] ?? []).forEach((fn) => fn(ev));
}

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const ok = actual === expected;
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

// A pointer event whose target is the handle itself (a drag from
// the title text), or a button inside the header.
function pointerEvent(target, x, y) {
  return {
    target,
    clientX: x,
    clientY: y,
    pointerId: 1,
    preventDefault() {},
    stopPropagation() {},
  };
}
const targetSelf = { closest: () => null };
const targetButton = { closest: (sel) => (sel.includes("button") ? {} : null) };

{
  const ctx = freshContext();
  check("window.Ad4Modal exposes makeDraggable", typeof ctx.window.Ad4Modal.makeDraggable, "function");
  check("window.Ad4Modal exposes makeResizable", typeof ctx.window.Ad4Modal.makeResizable, "function");
}

// 1. Static div modal (the CopyPasta case) drags.
{
  const ctx = freshContext();
  const modal = new El("div");
  const head = new El("div");
  modal._handles = [head];
  vm.runInContext(`window.Ad4Modal.makeDraggable(__modal, ".cp-modal-head")`, Object.assign(ctx, { __modal: modal }));
  fire(head, "pointerdown", pointerEvent(targetSelf, 300, 150));
  check("static modal: drag switches it to position:fixed", modal.style.position, "fixed");
  check("static modal: drag starts at its rect left", modal.style.left, "200px");
  check("static modal: drag starts at its rect top", modal.style.top, "120px");
  fire(head, "pointermove", pointerEvent(targetSelf, 400, 200));
  check("static modal: drag follows the pointer (+100/+50)", modal.style.left, "300px");
  check("static modal: drag follows the pointer vertically", modal.style.top, "170px");
  fire(head, "pointerup", pointerEvent(targetSelf, 400, 200));
}

// 2. A <dialog> drags the same way.
{
  const ctx = freshContext();
  const dlg = new FakeDialog();
  const title = new El("h2");
  dlg._handles = [title];
  vm.runInContext(`window.Ad4Modal.makeDraggable(__dlg)`, Object.assign(ctx, { __dlg: dlg }));
  fire(title, "pointerdown", pointerEvent(targetSelf, 300, 150));
  fire(title, "pointermove", pointerEvent(targetSelf, 250, 130));
  check("dialog: drag follows the pointer (-50/-20)", dlg.style.left, "150px");
  check("dialog: drag follows the pointer vertically", dlg.style.top, "100px");
}

// 3. A drag started on a header button does nothing.
{
  const ctx = freshContext();
  const modal = new El("div");
  const head = new El("div");
  modal._handles = [head];
  vm.runInContext(`window.Ad4Modal.makeDraggable(__modal, ".cp-modal-head")`, Object.assign(ctx, { __modal: modal }));
  fire(head, "pointerdown", pointerEvent(targetButton, 300, 150));
  check("drag from a header button leaves position alone", modal.style.position, undefined);
  check("drag from a header button leaves left alone", modal.style.left, undefined);
}

// 4. Clamping to the viewport.
{
  const ctx = freshContext();
  const modal = new El("div");
  const head = new El("div");
  modal._handles = [head];
  vm.runInContext(`window.Ad4Modal.makeDraggable(__modal, ".cp-modal-head")`, Object.assign(ctx, { __modal: modal }));
  fire(head, "pointerdown", pointerEvent(targetSelf, 300, 150));
  fire(head, "pointermove", pointerEvent(targetSelf, -500, -500));
  check("clamp: never off the left edge", modal.style.left, "0px");
  check("clamp: never off the top edge", modal.style.top, "0px");
  fire(head, "pointermove", pointerEvent(targetSelf, 5000, 5000));
  check("clamp: never past the right edge", modal.style.left, "1200px");
  check("clamp: never past the bottom edge", modal.style.top, "760px");
}

// 5. Double-click maximise / restore.
{
  const ctx = freshContext();
  const dlg = new FakeDialog();
  const title = new El("h2");
  dlg._handles = [title];
  vm.runInContext(`window.Ad4Modal.makeDraggable(__dlg)`, Object.assign(ctx, { __dlg: dlg }));
  fire(title, "dblclick", {});
  check("dialog: double-click maximises (.maximized)", dlg.classList.contains("maximized"), true);
  fire(title, "dblclick", {});
  check("dialog: second double-click restores", dlg.classList.contains("maximized"), false);

  const modal = new El("div");
  const head = new El("div");
  modal._handles = [head];
  modal.style.left = "200px";
  modal.style.top = "120px";
  vm.runInContext(`window.Ad4Modal.makeDraggable(__modal, ".cp-modal-head")`, Object.assign(ctx, { __modal: modal }));
  fire(head, "dblclick", {});
  // v0.0.51 (item 4): maximise writes computed layout px, not
  // vw/vh — under the app's 90% CSS zoom 96vw renders at
  // 86.4% of the visual width. The fake viewport is
  // 1280x800 at zoom 1, so 96%/92% are 1228.8px/736px.
  check("div modal: double-click maximises (96% of viewport width)", modal.style.width, "1228.8px");
  check("div modal: double-click maximises (92% of viewport height)", modal.style.height, "736px");
  fire(head, "dblclick", {});
  check("div modal: second double-click restores left", modal.style.left, "200px");
  check("div modal: second double-click restores top", modal.style.top, "120px");
}

// 6. Resize grip (and the resize:none exception).
{
  const ctx = freshContext();
  const modal = new El("div");
  vm.runInContext(`window.Ad4Modal.makeResizable(__modal)`, Object.assign(ctx, { __modal: modal }));
  const grip = ctx.__created.find((el) => el.className === "ad4-resize-handle");
  check("makeResizable adds a grip", !!grip, true);
  fire(grip, "pointerdown", pointerEvent(targetSelf, 920, 600));
  fire(grip, "pointermove", pointerEvent(targetSelf, 1020, 650));
  check("grip drag widens the modal (+100)", modal.style.width, "820px");
  check("grip drag lengthens the modal (+50)", modal.style.height, "530px");
  fire(grip, "pointermove", pointerEvent(targetSelf, -5000, -5000));
  check("grip drag respects the 240px minimum width", modal.style.width, "240px");
  check("grip drag respects the 160px minimum height", modal.style.height, "160px");

  const small = new El("div");
  small._resize = "none";
  vm.runInContext(`window.Ad4Modal.makeResizable(__small)`, Object.assign(ctx, { __small: small }));
  check(
    "resize:none modal (cp-modal-small) gets no grip",
    ctx.__created.filter((el) => el.className === "ad4-resize-handle").length,
    1,
  );
}

// 7. Idempotence: a second makeDraggable adds no second handler.
{
  const ctx = freshContext();
  const modal = new El("div");
  const head = new El("div");
  modal._handles = [head];
  vm.runInContext(`window.Ad4Modal.makeDraggable(__modal, ".cp-modal-head"); window.Ad4Modal.makeDraggable(__modal, ".cp-modal-head")`, Object.assign(ctx, { __modal: modal }));
  check("makeDraggable twice still binds one pointerdown", (head._listeners.pointerdown ?? []).length, 1);
  check("makeDraggable twice still binds one dblclick", (head._listeners.dblclick ?? []).length, 1);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);








