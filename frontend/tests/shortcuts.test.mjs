

// Headless test for the editable global shortcuts (v0.0.4).
//
// No jsdom, no browser: the built dist/app.js is loaded in Node
// with stubbed globals, and the sanitiser the dispatcher uses
// (window.__ad4Shortcuts.sanitize, exported by app.ts for this
// harness) is driven directly.
//
// Run from the repo root, after building the frontend:
//   cd frontend && npm run build && node tests/shortcuts.test.mjs
//
// What it proves:
//   1. A malformed stored registry is sanitised row by row — a
//      reserved key (Esc), an unknown action and a duplicate key
//      are dropped (with a console warning each), a good row and a
//      disabled row survive, a blank label is filled from the
//      action, and any missing built-in row is filled back in.
//   2. Key canonicalisation: "ctrl+k" -> "Ctrl+K", "shift+ctrl+k"
//      -> "Ctrl+K" (Shift is already in a single character), and
//      a bare "c" / "d" survives sanitising (v0.0.8 — the
//      CopyPasta page keys are allowed as globals now; the page
//      claims them first on its own page, see §4).
//   3. An empty stored list still yields the four built-in
//      defaults, and a stored duplicate of a default does not
//      duplicate it.
//   4. Dispatch (v0.0.8): the REAL document keydown listener
//      captured at load, driven with synthetic events against
//      the inlined #shortcuts-registry (d -> go-copypasta,
//      g -> go-board, C -> go-links). A bare "d" navigates to
//      /copypasta off the CopyPasta page; on the CopyPasta page
//      the page-local key wins and nothing navigates — including
//      Shift+D ("C" is the case-insensitive-guard check: without
//      the toLowerCase in the app.ts guard it would navigate to
//      /links on the CopyPasta page); a non-CopyPasta key ("g")
//      still fires on that page; a "d" typed in a field fires
//      nothing. (The CopyPasta capture-phase handler itself is
//      covered by copypasta-keys.test.mjs — this file proves the
//      app.ts half of the precedence rule.)
// The dialog-open guard is NOT covered here (the stub has no
// open <dialog> to query) — it is covered by the dev-server
// smoke check in the changelog instead. The synthetic events
// below drive the real listener, not a re-implementation of it:
// the harness only records the listener app.js registered and
// calls it with a fake event, so a regression in the listener
// itself fails here.
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUNDLE = join(ROOT, "..", "dist", "app.js");

let failures = 0;
function check(name, cond, extra = "") {
  if (cond) {
    console.log(`ok - ${name}`);
  } else {
    failures++;
    console.log(`FAIL - ${name} ${extra}`);
  }
}

// ---------- stubbed globals (just enough for app.js to load) ----------
// app.js registers listeners and runs its init functions at load;
// every DOM query below answers "nothing here", so the inits
// no-op, and the fetch for /api/shortcuts rejects (the built-in
// defaults stay — exactly the fallback the code promises).
//
// Two stubs are load-bearing for §4 (dispatch): document's
// keydown listeners are RECORDED so the harness can drive the
// real global handler, and #shortcuts-registry is an inlined
// registry that includes the v0.0.8 row (d -> go-copypasta) —
// loadShortcuts reads it at import, so the dispatcher under
// test has the row Lock asked for.
const keydownHandlers = [];
const navigations = [];
const registryEl = {
  textContent: JSON.stringify([
    { id: "focus-search", key: "/", action: "focus-search", label: "Focus search", enabled: true },
    { id: "open-help", key: "?", action: "open-help", label: "Keyboard shortcuts", enabled: true },
    { id: "toggle-theme", key: "T", action: "toggle-theme", label: "Toggle dark / light", enabled: true },
    { id: "open-login", key: "\\", action: "open-login", label: "Open / close the login dialog", enabled: true },
    { id: "go-cp", key: "d", action: "go-copypasta", label: "Go to CopyPasta", enabled: true },
    { id: "go-b", key: "g", action: "go-board", label: "Go to the Message Board", enabled: true },
    { id: "go-l", key: "C", action: "go-links", label: "Go to Links", enabled: true },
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
// v0.0.24 harness repair: app.js now references the bare global
// `Element` at load (the nav-edit guard's `root instanceof
// Element` probe). Browsers always have it; the stub sandbox
// must provide it. The stub document is a plain object, so the
// probe is false and the guard moves on to querySelectorAll —
// the same answer a non-Element root gets in a browser.
globalThis.Element = class Element {};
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
  addEventListener(type, fn) {
    if (type === "keydown") keydownHandlers.push(fn);
  },
  removeEventListener() {},
  querySelector() { return null; },
  querySelectorAll() { return []; },
  getElementById(id) { return id === "shortcuts-registry" ? registryEl : null; },
  createElement: elStub,
};
globalThis.localStorage = {
  getItem() { return null; },
  setItem() {},
  removeItem() {},
};
globalThis.fetch = () => Promise.reject(new Error("no network in test"));
globalThis.location = { pathname: "/", href: "http://localhost/", assign(url) { navigations.push(url); } };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
// navigator is a getter-only global in Node — app.js only reads
// it inside event handlers, so leave the real one alone.

// Silence the sanitiser's own console.warns (they are the expected
// behaviour under test, not noise) — count them instead.
let warnings = 0;
const origWarn = console.warn;
console.warn = (...a) => {
  if (String(a[0]).startsWith("[shortcuts]")) warnings++;
  else origWarn(...a);
};

await import(pathToFileURL(BUNDLE).href);

const hooks = globalThis.__ad4Shortcuts;
check("app.js exposes the shortcuts test hook", !!hooks && typeof hooks.sanitize === "function");
if (!hooks) {
  console.log(`${failures} failure(s)`);
  process.exit(1);
}
const { sanitize } = hooks;

// ---------- 1. malformed rows are dropped, good rows kept ----------
warnings = 0;
const eff = sanitize([
  { id: "a", key: "G", action: "go-home", label: "Home", enabled: true },
  { id: "b", key: "Esc", action: "go-board", label: "bad key", enabled: true },
  { id: "c", key: "H", action: "nope", label: "bad action", enabled: true },
  { id: "d", key: "g", action: "go-kanban", label: "duplicate of G", enabled: true },
  { id: "e", key: "J", action: "go-links", label: "", enabled: false },
]);
check("the good row survives", eff.some((s) => s.id === "a" && s.key === "G"), JSON.stringify(eff));
check("the reserved-key row is dropped", !eff.some((s) => s.id === "b"));
check("the unknown-action row is dropped", !eff.some((s) => s.id === "c"));
check("the duplicate-key row is dropped", !eff.some((s) => s.id === "d"));
const eRow = eff.find((s) => s.id === "e");
check("a disabled row is kept, not dropped", !!eRow && eRow.enabled === false);
check("a blank label is filled from the action", eRow?.label === "Go to Links", `got ${eRow?.label}`);
check("each dropped row warned once", warnings === 3, `got ${warnings}`);
for (const d of hooks.defaults) {
  check(`missing default ${d.id} is filled back in`, eff.some((s) => s.id === d.id));
}

// ---------- 2. canonicalisation + page-local refusal ----------
const canon = sanitize([
  { id: "k1", key: "ctrl+k", action: "focus-search", label: "Search", enabled: true },
  { id: "k2", key: "shift+ctrl+k", action: "go-home", label: "dup", enabled: true },
  { id: "k3", key: "c", action: "go-board", label: "CopyPasta key", enabled: true },
]);
check('"ctrl+k" canonicalises to "Ctrl+K"', canon.some((s) => s.id === "k1" && s.key === "Ctrl+K"), JSON.stringify(canon));
check('"shift+ctrl+k" is the same key and is dropped as a duplicate', !canon.some((s) => s.id === "k2"));
check('the CopyPasta page key "c" is allowed now (v0.0.8)', canon.some((s) => s.id === "k3" && s.key === "c"), JSON.stringify(canon));

// ---------- 3. empty list -> defaults, no duplication ----------
const empty = sanitize([]);
check("an empty stored list yields the four defaults", empty.length === 4, `got ${empty.length}`);
check(
  "the defaults are /, ?, T, \\",
  JSON.stringify(empty.map((s) => s.key)) === JSON.stringify(["/", "?", "T", "\\"]),
  JSON.stringify(empty.map((s) => s.key)),
);
const dupDefault = sanitize([{ id: "x", key: "/", action: "go-home", label: "steals /", enabled: true }]);
check(
  "a stored row that took a default's key keeps it, and the default is not duplicated",
  dupDefault.filter((s) => s.key === "/").length === 1
    && dupDefault.some((s) => s.id === "x" && s.action === "go-home")
    && !dupDefault.some((s) => s.id === "focus-search")
    && dupDefault.some((s) => s.id === "open-help"),
  JSON.stringify(dupDefault),
);

// ---------- 4. dispatch: the real global listener, synthetic keys ----------
// The inlined registry (§4 stub) is d -> go-copypasta, g -> go-board,
// C -> go-links, plus the four defaults. Drive every keydown
// listener app.js registered (the global one plus the board-composer
// one, which no-ops for these keys) with a fake event whose target
// is not a field — unless the check says in-field.
function keyEvent(key, inField = false) {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: key.length === 1 && key !== key.toLowerCase(),
    target: { closest: () => (inField ? {} : null) },
    preventDefault() {},
    stopPropagation() {},
  };
}
function press(key, inField = false) {
  navigations.length = 0;
  for (const fn of keydownHandlers) fn(keyEvent(key, inField));
  return [...navigations];
}
check("a keydown listener was registered", keydownHandlers.length > 0, `got ${keydownHandlers.length}`);

document.body.dataset.page = "";
check('bare "d" off CopyPasta navigates to /copypasta', JSON.stringify(press("d")) === JSON.stringify(["/copypasta"]));
check('bare "g" navigates to /board', JSON.stringify(press("g")) === JSON.stringify(["/board"]));
check('bare "C" navigates to /links', JSON.stringify(press("C")) === JSON.stringify(["/links"]));
check('bare "?" off CopyPasta navigates to /help', JSON.stringify(press("?")) === JSON.stringify(["/help"]));
check('a "d" typed in a field navigates nowhere', press("d", true).length === 0);

document.body.dataset.page = "copypasta";
check('on the CopyPasta page "d" does NOT navigate (page-local wins)', press("d").length === 0);
check('on the CopyPasta page "?" does NOT navigate (page-local wins)', press("?").length === 0);
check('on the CopyPasta page Shift+D ("D") does NOT navigate', press("D").length === 0);
check('on the CopyPasta page "C" does NOT navigate (case-insensitive guard)', press("C").length === 0);
check('on the CopyPasta page "g" still navigates to /board (not a page key)', JSON.stringify(press("g")) === JSON.stringify(["/board"]));
document.body.dataset.page = "";

console.log(failures === 0 ? "all shortcut dispatch tests passed" : `${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);








