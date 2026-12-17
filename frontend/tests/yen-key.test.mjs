

// v0.0.29 — ¥ (U+00A5, yen) IS backslash on a Japanese Mac keyboard:
// the physical backslash key produces ¥, so `e.key` is "¥", not "\\".
// ¥ must behave EXACTLY like backslash everywhere backslash has a
// meaning: the global open-login shortcut (incl. from a field at
// caret 0 and while a dialog is open), the search box, and a
// stored "¥" shortcut key normalises to "\\".
// A ¥ mid-text in a post body or a note field must still type
// literally. In the SEARCH BOX, v0.0.52 changed the rule: `\` / ¥
// toggles at ANY point while typing (mid-query included) and
// never enters the query — section 6 below pins the new rule
// (the pre-v0.0.52 first-character-only checks were re-derived,
// not weakened: mid-text now toggles + preventDefaults).
//
// Same stub style as v015-backslash.test.mjs / shortcuts.test.mjs:
// dist/app.js + dist/search.js load with stubbed globals, the REAL
// listeners are recorded and driven with synthetic events, and a
// fake #login-modal records showModal/close. The search box is a
// stub #q whose own keydown listeners are recorded separately, so
// the harness can drive search.ts's first-character handler first
// and only let the event reach the document handlers when it did
// NOT stopPropagation — the same ordering a browser gives.
//
// Run: cd frontend && npm run build && node tests/yen-key.test.mjs
//   (or point at other bundles: AD4_APP_BUNDLE / AD4_SEARCH_BUNDLE
//   — the "before" check builds the pre-fix sources into /tmp and
//   runs this file against those bundles, where the ¥ checks fail
//   and every \ check still passes.)
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const APP_BUNDLE = process.env.AD4_APP_BUNDLE || join(ROOT, "..", "dist", "app.js");
const SEARCH_BUNDLE = process.env.AD4_SEARCH_BUNDLE || join(ROOT, "..", "dist", "search.js");

let failures = 0;
function check(name, cond, extra = "") {
  if (cond) console.log(`ok - ${name}`);
  else { failures++; console.log(`FAIL - ${name} ${extra}`); }
}

const keydownHandlers = []; // document-level (app.js global + composer + search.ts "/")
const searchInputHandlers = []; // #q keydown listeners (search.ts first-char rule)
const navigations = [];
let loggedInFlag = false;
let logoutFocused = false;

const loginDlg = {
  id: "login-modal",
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
const logoutBtn = { focus() { logoutFocused = true; } };
const userMenu = {
  open: false,
  querySelector() { return logoutBtn; },
  querySelectorAll() { return []; },
};
const registryEl = {
  textContent: JSON.stringify([
    { id: "focus-search", key: "/", action: "focus-search", label: "Focus search", enabled: true },
    { id: "open-help", key: "?", action: "open-help", label: "Keyboard shortcuts", enabled: true },
    { id: "toggle-theme", key: "T", action: "toggle-theme", label: "Toggle dark / light", enabled: true },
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
// The search box stub. `value` / selection are plain mutable
// fields so each check can set the exact caret situation; the
// handlers search.ts registered are recorded, not run, until the
// harness drives them.
const searchInput = {
  value: "",
  selectionStart: 0,
  selectionEnd: 0,
  dataset: {},
  style: {},
  classList: elStub().classList,
  addEventListener(type, fn) { if (type === "keydown") searchInputHandlers.push(fn); },
  removeEventListener() {},
  querySelector() { return null; },
  querySelectorAll() { return []; },
  closest: () => ({}), // it IS a field
  focus() {},
  select() {},
  blur() {},
};
const searchBox = { ...elStub(), hidden: true };
const searchIndexEl = { textContent: "[]" };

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
  activeElement: null,
  addEventListener(type, fn) { if (type === "keydown") keydownHandlers.push(fn); },
  removeEventListener() {},
  getElementById(id) {
    if (id === "shortcuts-registry") return registryEl;
    if (id === "login-modal") return loginDlg;
    if (id === "q") return searchInput;
    if (id === "results") return searchBox;
    if (id === "search-index") return searchIndexEl;
    return null;
  },
  querySelector(sel) {
    // Gated on loggedInFlag so load-time inits (flag off) see the
    // same "nothing here" a logged-out page gives them.
    if (!loggedInFlag) return null;
    if (sel === ".who") return {};
    if (typeof sel === "string" && sel.includes("user-menu")) return userMenu;
    return null;
  },
  querySelectorAll() { return []; },
  createElement() { return elStub(); },
};
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.sessionStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
// v0.0.64: the login form is fetched on first open
// (GET /login/fragment) — serve it here; anything else is offline.
globalThis.fetch = (url) => String(url).includes("/login/fragment")
  ? Promise.resolve({ ok: true, text: async () => '<form method="post" action="/login"></form>' })
  : Promise.reject(new Error("offline"));
globalThis.location = { pathname: "/", assign(u) { navigations.push(u); }, reload() {} };
globalThis.history = { replaceState() {} };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.requestAnimationFrame = (fn) => { fn(); return 0; };
globalThis.getComputedStyle = () => ({ getPropertyValue() { return ""; } });
globalThis.Element = class Element {};
globalThis.HTMLElement = class {};
globalThis.HTMLDialogElement = class {};
globalThis.customElements = { define() {}, get() { return undefined; } };
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.IntersectionObserver = class { observe() {} disconnect() {} };

async function loadBundle(path) {
  try {
    await import(pathToFileURL(path).href + "?t=" + Date.now());
  } catch {
    (0, eval)(readFileSync(path, "utf8"));
  }
}
await loadBundle(APP_BUNDLE);
await loadBundle(SEARCH_BUNDLE);

const tick = () => new Promise((r) => setTimeout(r, 0));

function keyEvent(key, { target = null, inField = false, selStart = 0, selEnd = 0 } = {}) {
  const ev = {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: key.length === 1 && key !== key.toLowerCase(),
    target: target || {
      closest: () => (inField ? {} : null),
      selectionStart: selStart,
      selectionEnd: selEnd,
      blur() {},
    },
    prevented: false,
    stopped: false,
    preventDefault() { this.prevented = true; },
    stopPropagation() { this.stopped = true; },
  };
  return ev;
}
// A global press (nothing focused, or a generic field): straight
// to the document listeners, as the browser delivers it.
async function pressGlobal(key, opts = {}) {
  navigations.length = 0;
  const ev = keyEvent(key, opts);
  for (const fn of keydownHandlers) fn(ev);
  await tick(); await tick();
  return ev;
}
// A press inside the search box: the input's own listeners first
// (search.ts owns the first-character rule); only when it did NOT
// stopPropagation does the event reach the document listeners —
// exactly the browser's ordering.
async function pressSearch(key, { value = "", selStart = 0, selEnd = 0 } = {}) {
  navigations.length = 0;
  searchInput.value = value;
  searchInput.selectionStart = selStart;
  searchInput.selectionEnd = selEnd;
  document.activeElement = searchInput;
  const ev = keyEvent(key, { target: searchInput });
  for (const fn of searchInputHandlers) fn(ev);
  if (!ev.stopped) for (const fn of keydownHandlers) fn(ev);
  await tick(); await tick();
  document.activeElement = null;
  return ev;
}
function resetLogin() {
  loginDlg.open = false;
  loginDlg.dataset = {};
  userMenu.open = false;
  logoutFocused = false;
  loggedInFlag = false;
}

check("app.js registered document keydown listeners", keydownHandlers.length > 0, `got ${keydownHandlers.length}`);
check("search.js registered a #q keydown listener", searchInputHandlers.length > 0, `got ${searchInputHandlers.length}`);

// ---------- 1. ¥ as the global login toggle (logged out) ----------
resetLogin();
await pressGlobal("¥");
check("¥ with nothing focused opens the login modal", loginDlg.open === true);
await pressGlobal("¥");
check("¥ again fronts the open login modal (still open)", loginDlg.open === true && loginDlg.dataset.fronted === "1", `fronted=${loginDlg.dataset.fronted}`);
await pressGlobal("¥");
check("¥ a third time closes the login modal", loginDlg.open === false);

// ---------- 2. \\ still works exactly as before (regression) ----------
resetLogin();
await pressGlobal("\\");
check("\\ with nothing focused opens the login modal", loginDlg.open === true);
await pressGlobal("\\");
check("\\ again fronts the open login modal", loginDlg.open === true && loginDlg.dataset.fronted === "1");
await pressGlobal("\\");
check("\\ a third time closes the login modal", loginDlg.open === false);

// ---------- 3. ¥ from inside a field: caret-0 only ----------
resetLogin();
let ev = await pressGlobal("¥", { inField: true, selStart: 0, selEnd: 0 });
check("¥ as a field's first character (caret 0) opens the login modal", loginDlg.open === true);
check("¥ as a first character is preventDefaulted (no literal ¥ typed)", ev.prevented === true);

resetLogin();
ev = await pressGlobal("¥", { inField: true, selStart: 3, selEnd: 3 });
check("¥ mid-text (post body / note, caret 3) does NOT toggle", loginDlg.open === false);
check("¥ mid-text is NOT preventDefaulted (it types literally)", ev.prevented === false);

resetLogin();
ev = await pressGlobal("¥", { inField: true, selStart: 0, selEnd: 4 });
check("¥ with a selection does NOT toggle from the global handler", loginDlg.open === false);

resetLogin();
ev = await pressGlobal("\\", { inField: true, selStart: 0, selEnd: 0 });
check("\\ as a field's first character still opens the login modal", loginDlg.open === true);
resetLogin();
ev = await pressGlobal("\\", { inField: true, selStart: 3, selEnd: 3 });
check("\\ mid-text (C:\\…) still does NOT toggle", loginDlg.open === false);

resetLogin();
await pressGlobal("g", { inField: true, selStart: 0, selEnd: 0 });
check("other shortcuts still do not fire from fields", navigations.length === 0);

// ---------- 4. ¥ while a dialog is open (the guard) ----------
resetLogin();
await pressGlobal("\\"); // login modal open -> a dialog IS open now
check("setup: \\ opened the login modal", loginDlg.open === true);
await pressGlobal("g");
check("while a dialog is open, 'g' still navigates nowhere", navigations.length === 0, `got ${JSON.stringify(navigations)}`);
await pressGlobal("¥");
check("¥ reaches through the dialog-open guard (fronts the login modal)", loginDlg.open === true && loginDlg.dataset.fronted === "1");
await pressGlobal("¥");
check("¥ with the login modal fronted closes it", loginDlg.open === false);

// ---------- 5. ¥ logged in: the account menu ----------
resetLogin();
loggedInFlag = true;
await pressGlobal("¥");
check("¥ logged in opens the account menu", userMenu.open === true);
check("¥ logged in focuses Log out", logoutFocused === true);
resetLogin();

// ---------- 6. ¥ in the search box (v0.0.52: any point) ----------
resetLogin();
ev = await pressSearch("¥", { value: "", selStart: 0, selEnd: 0 });
check("¥ as the first char in the empty search box opens the login modal", loginDlg.open === true);
check("¥ in the search box leaves the box empty (no literal ¥)", searchInput.value === "");
check("¥ in the search box is preventDefaulted + stopped (no double toggle)", ev.prevented === true && ev.stopped === true);

resetLogin();
ev = await pressSearch("\\", { value: "", selStart: 0, selEnd: 0 });
check("\\ as the first char in the empty search box still opens the login modal", loginDlg.open === true);
check("\\ in the search box leaves the box empty", searchInput.value === "");

resetLogin();
ev = await pressSearch("¥", { value: "proxmox", selStart: 0, selEnd: 7 });
check("¥ over a fully-selected restored query still toggles", loginDlg.open === true);
check("¥ over a selection does not change the query text", searchInput.value === "proxmox");

// v0.0.52: mid-query in the search box toggles too (this pair
// replaces the pre-v0.0.52 "mid-text types literally" checks —
// the rule changed, so the checks were re-derived from it).
resetLogin();
ev = await pressSearch("¥", { value: "ab", selStart: 2, selEnd: 2 });
check("¥ mid-text in the search box toggles (v0.0.52)", loginDlg.open === true);
check("¥ mid-text in the search box is preventDefaulted + stopped (never enters the query)", ev.prevented === true && ev.stopped === true);
check("¥ mid-text in the search box does not change the query text", searchInput.value === "ab");

resetLogin();
ev = await pressSearch("\\", { value: "prox", selStart: 4, selEnd: 4 });
check("\\ mid-text in the search box toggles (v0.0.52)", loginDlg.open === true);
check("\\ mid-text in the search box is preventDefaulted + stopped", ev.prevented === true && ev.stopped === true);
check("\\ mid-text in the search box does not change the query text", searchInput.value === "prox");

// ---------- 7. the stored-key side: ¥ normalises to backslash ----------
const hooks = globalThis.__ad4Shortcuts;
check("app.js exposes the shortcuts test hook", !!hooks && typeof hooks.sanitize === "function");
if (hooks) {
  const rows = hooks.sanitize([{ id: "y", key: "¥", action: "open-login", label: "", enabled: true }]);
  check('a stored "¥" key sanitises to "\\"', rows.some((s) => s.id === "y" && s.key === "\\"), JSON.stringify(rows));
  const kept = hooks.sanitize([{ id: "b", key: "\\", action: "open-login", label: "", enabled: true }]);
  check('a stored "\\" key stays "\\"', kept.some((s) => s.id === "b" && s.key === "\\"));
  const defs = hooks.sanitize([]);
  check("the defaults are still /, ?, T, \\", JSON.stringify(defs.map((s) => s.key)) === JSON.stringify(["/", "?", "T", "\\"]), JSON.stringify(defs.map((s) => s.key)));
}

console.log(failures === 0 ? "yen-key: all passed" : `${failures} failure(s)`);
process.exit(failures ? 1 : 0);




