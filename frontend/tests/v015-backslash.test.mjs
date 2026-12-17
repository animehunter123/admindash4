

// v0.0.15 — the `\` login toggle must work ANYWHERE (Lock: "on the
// page anywhere, press \ and it toggles the login modal — it is
// not working now"). The old global handler returned early for ANY
// key pressed while a field had focus, so \ only worked with
// nothing focused. The rule now: \ fires from a field only as its
// FIRST character (caret at 0, nothing selected) — a \ inside
// text (C:\…) still types.
//
// Same stub style as shortcuts.test.mjs: dist/app.js loads with
// stubbed globals, the REAL document keydown listeners are
// recorded and driven with synthetic events, and a fake
// #login-modal records showModal/close.
// Run: cd frontend && npm run build && node tests/v015-backslash.test.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUNDLE = join(ROOT, "..", "dist", "app.js");

let failures = 0;
function check(name, cond, extra = "") {
  if (cond) console.log(`ok - ${name}`);
  else { failures++; console.log(`FAIL - ${name} ${extra}`); }
}

const keydownHandlers = [];
const loginDlg = {
  open: false,
  dataset: {},
  style: {},
  classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
  addEventListener() {},
  removeEventListener() {},
  querySelector() { return null; },
  querySelectorAll() { return []; },
  getAttribute() { return null; },
  setAttribute() {},
  appendChild() {},
  focus() {},
  showModal() { this.open = true; },
  close() { this.open = false; },
};
const registryEl = {
  textContent: JSON.stringify([
    { id: "open-login", key: "\\", action: "open-login", label: "Open / close the login dialog", enabled: true },
    { id: "go-b", key: "g", action: "go-board", label: "Go to the Message Board", enabled: true },
  ]),
};
const elStub = () => ({
  dataset: {},
  style: {},
  classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
  addEventListener() {},
  removeEventListener() {},
  querySelector() { return null; },
  querySelectorAll() { return []; },
  getAttribute() { return null; },
  setAttribute() {},
  appendChild() {},
  focus() {},
  click() {},
});

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.document = {
  cookie: "",
  body: { dataset: { page: "" }, classList: elStub().classList, appendChild() {}, style: {} },
  documentElement: {
    dataset: {},
    style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    getAttribute() { return null; },
    setAttribute() {},
    // v0.0.53 (item 2): the hover unit listens for mouseleave
    // on <html> to close menus when the pointer leaves the
    // window — the stub just needs the method to exist.
    addEventListener() {},
  },
  head: { appendChild() {} },
  addEventListener(type, fn) { if (type === "keydown") keydownHandlers.push(fn); },
  removeEventListener() {},
  getElementById(id) {
    if (id === "shortcuts-registry") return registryEl;
    if (id === "login-modal") return loginDlg;
    return null;
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement() { return elStub(); },
};
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
// v0.0.64: the login form is fetched on first open
// (GET /login/fragment) — serve it here; anything else is offline.
globalThis.fetch = (url) => String(url).includes("/login/fragment")
  ? Promise.resolve({ ok: true, text: async () => '<form method="post" action="/login"></form>' })
  : Promise.reject(new Error("offline"));
globalThis.location = { pathname: "/", assign() {}, reload() {} };
globalThis.history = { replaceState() {} };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.requestAnimationFrame = (fn) => { fn(); return 0; };
globalThis.getComputedStyle = () => ({ getPropertyValue() { return ""; } });
// v0.0.24 harness repair: app.js references the bare global
// `Element` at load (nav-edit guard probe) — browsers always
// have it; the stub sandbox must provide it (see shortcuts).
globalThis.Element = class Element {};
globalThis.HTMLElement = class {};
globalThis.HTMLDialogElement = class {};
globalThis.customElements = { define() {}, get() { return undefined; } };
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.IntersectionObserver = class { observe() {} disconnect() {} };

await import("file://" + BUNDLE).catch(() => null);
// app.js is an IIFE bundle (not a module): evaluate it if import failed.
if (!keydownHandlers.length) {
  (0, eval)(readFileSync(BUNDLE, "utf8"));
}

function keyEvent(key, { inField = false, selStart = 0, selEnd = 0 } = {}) {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    target: {
      closest: () => (inField ? {} : null),
      selectionStart: selStart,
      selectionEnd: selEnd,
      blur() {},
    },
    preventDefault() {},
    stopPropagation() {},
  };
}
function press(key, opts) {
  for (const fn of keydownHandlers) fn(keyEvent(key, opts));
}

check("a keydown listener was registered", keydownHandlers.length > 0, `got ${keydownHandlers.length}`);

loginDlg.open = false;
press("\\", { inField: false });
check("\\ with nothing focused opens the login modal", loginDlg.open === true);

loginDlg.open = false;
press("\\", { inField: true, selStart: 0, selEnd: 0 });
check("\\ as a field's first character (caret 0) opens the login modal", loginDlg.open === true);

loginDlg.open = false;
press("\\", { inField: true, selStart: 3, selEnd: 3 });
check("\\ mid-text (C:\\…) does NOT toggle — it types", loginDlg.open === false);

loginDlg.open = false;
press("\\", { inField: true, selStart: 0, selEnd: 4 });
check("\\ with a selection does NOT toggle from the global handler (search.ts owns that case)",
  loginDlg.open === false);

loginDlg.open = false;
press("g", { inField: true, selStart: 0, selEnd: 0 });
check("other shortcuts still do not fire from fields", loginDlg.open === false);

console.log(failures === 0 ? "v015-backslash: all passed" : `${failures} failure(s)`);
process.exit(failures ? 1 : 0);








