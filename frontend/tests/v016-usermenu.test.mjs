

// v0.0.16 — `\` after login must open the account menu of the
// ACTIVE nav mode. The shell renders the user chip twice
// (sidebar + top bar); the old code took the FIRST `.user-menu`
// in the DOM (the sidebar's), so in TOP mode the toggle opened
// an inert menu and focused a hidden Log out button — Lock's
// "backslash does nothing after login in top mode" bug.
// toggleLoginModal now picks `header.topbar .user-menu` in top
// mode and `#sidebar .user-menu` in left mode.
//
// Same stub style as v015-backslash.test.mjs.
// Run: cd frontend && npm run build && node tests/v016-usermenu.test.mjs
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

function makeMenu(name) {
  const logout = { name, focused: false, focus() { this.focused = true; } };
  return { name, open: false, logout, querySelector() { return logout; } };
}
const topMenu = makeMenu("top");
const sideMenu = makeMenu("side");
const bodyClasses = new Set(["nav-top"]);

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.document = {
  cookie: "",
  body: {
    dataset: { page: "" },
    classList: { add() {}, remove() {}, toggle() {}, contains(c) { return bodyClasses.has(c); } },
    appendChild() {},
    style: {},
  },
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
  querySelector(sel) {
    if (sel === ".who") return { textContent: "admin" }; // logged in
    if (sel === "header.topbar .user-menu") return topMenu;
    if (sel === "#sidebar .user-menu") return sideMenu;
    if (sel === ".user-menu") return sideMenu; // first in DOM = sidebar
    return null;
  },
  querySelectorAll() { return []; },
  createElement() { return elStub(); },
};
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.fetch = () => Promise.reject(new Error("offline"));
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
if (!keydownHandlers.length) {
  (0, eval)(readFileSync(BUNDLE, "utf8"));
}

function press(key) {
  const ev = {
    key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
    target: { closest: () => null, selectionStart: 0, selectionEnd: 0, blur() {} },
    preventDefault() {}, stopPropagation() {},
  };
  for (const fn of keydownHandlers) fn(ev);
}

check("a keydown listener was registered", keydownHandlers.length > 0, `got ${keydownHandlers.length}`);

// TOP mode: the TOPBAR menu must open, its Log out focused.
press("\\");
check("top mode: topbar account menu opens", topMenu.open === true);
check("top mode: sidebar menu stays closed", sideMenu.open === false);
check("top mode: the topbar Log out button is focused (Enter logs out)", topMenu.logout.focused === true);
check("top mode: the login dialog did NOT open (already logged in)", loginDlg.open === false);

// LEFT mode: the SIDEBAR menu must open.
topMenu.open = false; topMenu.logout.focused = false;
bodyClasses.delete("nav-top"); bodyClasses.add("nav-left");
press("\\");
check("left mode: sidebar account menu opens", sideMenu.open === true);
check("left mode: topbar menu stays closed", topMenu.open === false);
check("left mode: the sidebar Log out button is focused", sideMenu.logout.focused === true);

console.log(failures === 0 ? "v016-usermenu: all passed" : `${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);








