

// Headless test for the CopyPasta key handler (v0.0.2).
//
// No jsdom, no browser: the built dist/copypasta.js is loaded in
// Node with a small hand-rolled DOM stub, and the captured
// capture-phase keydown handler is driven with synthetic events.
//
// Run from the repo root, after building the frontend:
//   cd frontend && npm run build && node tests/copypasta-keys.test.mjs
//
// What it proves:
//   1. Pure resolver (window.__cpResolveCopyTarget, exported by
//      copypasta.ts for this harness): fresh state (no selection)
//      + 'c' resolves to the most recent TEXT note id; with a
//      selection it resolves to the selected id; with no text notes
//      it resolves to the "No text card found" toast path.
//   2. The real handler in the built bundle: fresh 'c' fetches
//      GET /api/copypasta/{most-recent-note}/content and writes
//      that content to the clipboard (a newer FILE card must not
//      win); 'c' with a selected card copies the selected card;
//      'c' with no text notes fetches nothing and toasts
//      "No text card found"; '?' opens the help modal and calls
//      stopPropagation (so the global app.ts shortcuts modal never
//      sees it); ArrowDown/j move the selection between cards;
//      'n' opens the New Item modal; Esc closes it again.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUNDLE = join(ROOT, "..", "dist", "copypasta.js");

// ---------- minimal DOM stub ----------
function makeClassList() {
  const s = new Set();
  return {
    add: (c) => s.add(c),
    remove: (c) => s.delete(c),
    toggle: (c, force) => {
      if (force === undefined) s.has(c) ? s.delete(c) : s.add(c);
      else force ? s.add(c) : s.delete(c);
    },
    contains: (c) => s.has(c),
  };
}

function makeEl(id = "") {
  const listeners = {};
  const el = {
    id,
    tagName: "DIV",
    dataset: {},
    style: {},
    hidden: false,
    children: [],
    textContent: "",
    innerHTML: "",
    value: "",
    disabled: false,
    _focused: false,
    _listeners: listeners,
    classList: makeClassList(),
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    removeEventListener() {},
    append(...nodes) {
      el.children.push(...nodes);
    },
    appendChild(n) {
      el.children.push(n);
      return n;
    },
    remove() {},
    setAttribute(k, v) {
      el[k] = v;
    },
    getAttribute(k) {
      return el[k] ?? null;
    },
    removeAttribute() {},
    dispatchEvent() {
      return true;
    },
    setSelectionRange() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    closest() {
      return null;
    },
    focus() {
      el._focused = true;
    },
    click() {},
    scrollIntoView() {},
  };
  return el;
}

function makeCard(id, kind, createdAt) {
  const el = makeEl(id);
  el.dataset = { cpId: id, cpKind: kind, cpCreated: createdAt, cpTitle: id };
  el.closest = (sel) => (sel === ".cp-item" ? el : null);
  return el;
}

const byId = {};
const getEl = (id) => (byId[id] ??= makeEl(id));

let cards = [];
const listEl = getEl("cp-list");
listEl.querySelectorAll = (sel) => (sel === ".cp-item" ? cards : sel === ".cp-preview" ? [] : []);
listEl.querySelector = () => null;

const bodyEl = makeEl("body");
bodyEl.dataset = {};

const docListeners = {};
const windowListeners = {};
globalThis.window = globalThis;
globalThis.addEventListener = (type, fn) => {
  (windowListeners[type] ??= []).push(fn);
};
globalThis.document = {
  // Auto-create: the bundle looks up every modal/field id at load,
  // and the test reads the same objects back by id afterwards.
  getElementById: (id) => (byId[id] ??= makeEl(id)),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: (type, fn) => {
    (docListeners[type] ??= []).push(fn);
  },
  removeEventListener: () => {},
  createElement: (tag) => makeEl(""),
  createTextNode: (t) => ({ textContent: t, nodeType: 3 }),
  body: bodyEl,
  activeElement: null,
};
globalThis.CSS = { escape: (s) => s };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.location = { origin: "http://localhost:9999", reload: () => {} };

let clipboardText = null;
Object.defineProperty(globalThis, "navigator", {
  value: {
    clipboard: {
      writeText: async (t) => {
        clipboardText = t;
      },
    },
  },
  configurable: true,
});

// v0.0.4 §3: toasts moved to the ONE shared helper
// (window.Ad4Toast, app.ts) — the local #cp-toasts container the
// old toastTexts() below read from is unused now, so the bundle's
// toast calls would vanish into `?.` silence here. Capture them.
const toastCalls = [];
globalThis.Ad4Toast = (msg) => toastCalls.push(msg);

const fetchCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  fetchCalls.push({ url, method: opts.method || "GET" });
  const json = (obj) => ({
    ok: true,
    status: 200,
    headers: { get: (n) => (n.toLowerCase() === "content-type" ? "application/json" : null) },
    json: async () => obj,
  });
  if (url === "/api/copypasta/disk") {
    return json({ totalSize: 3, totalItems: 3, expiredItems: 0, diskSpace: { free_human: "10 GB", mount: "/" } });
  }
  if (url === "/api/copypasta/clean-expired") return json({ removed: 0 });
  const m = url.match(/^\/api\/copypasta\/([^/]+)\/content$/);
  if (m) return json({ id: m[1], title: m[1], content: `content-of-${m[1]}` });
  return json({});
};

// ---------- load the built bundle ----------
const code = readFileSync(BUNDLE, "utf8");
eval(code);

const resolve = globalThis.__cpResolveCopyTarget;
if (typeof resolve !== "function") {
  console.error("FAIL: built bundle does not expose __cpResolveCopyTarget");
  process.exit(1);
}

// ---------- tiny test runner ----------
let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const keydownHandler = (docListeners.keydown ?? []).find((fn) => fn);
function keyEvent(key) {
  let stopped = false;
  let prevented = false;
  return {
    event: {
      key,
      target: { tagName: "BODY", closest: () => null },
      preventDefault() {
        prevented = true;
      },
      stopPropagation() {
        stopped = true;
      },
      ctrlKey: false,
      metaKey: false,
      altKey: false,
    },
    get stopped() {
      return stopped;
    },
    get prevented() {
      return prevented;
    },
  };
}
async function press(key) {
  const k = keyEvent(key);
  keydownHandler(k.event);
  await sleep(50);
  return k;
}
const contentFetches = () => fetchCalls.filter((c) => /\/content$/.test(c.url)).map((c) => c.url);
const toastTexts = () => toastCalls;

const ITEMS = [
  { id: "note-new", kind: "note", createdAt: "2026-11-23T10:00:00Z" },
  { id: "note-old", kind: "note", createdAt: "2026-11-20T10:00:00Z" },
  { id: "file-1", kind: "file", createdAt: "2026-11-23T11:00:00Z" },
];

// 1. Pure resolver.
check(
  "resolver: no selection -> most recent text note",
  resolve(null, ITEMS).id === "note-new",
  JSON.stringify(resolve(null, ITEMS)),
);
check(
  "resolver: selection wins over recency",
  resolve("note-old", ITEMS).id === "note-old",
);
check(
  "resolver: no text notes -> toast path",
  resolve(null, [{ id: "file-1", kind: "file", createdAt: "2026-11-23T11:00:00Z" }]).toast ===
    "No text card found",
);
check("resolver: empty list -> toast path", resolve(null, []).toast === "No text card found");

// 2. Real handler in the built bundle.
cards = ITEMS.map((i) => makeCard(i.id, i.kind, i.createdAt));
fetchCalls.length = 0;
clipboardText = null;
await press("c");
check(
  "handler: fresh 'c' fetches the most recent NOTE (not the newer file)",
  contentFetches().includes("/api/copypasta/note-new/content"),
  contentFetches().join(", "),
);
check("handler: fresh 'c' writes that note's content to the clipboard", clipboardText === "content-of-note-new", clipboardText);

// No text notes: nothing fetched, "No text card found" toasted.
// (Runs before any selection exists — a stale selection would win.)
cards = [makeCard("file-1", "file", "2026-11-23T11:00:00Z")];
fetchCalls.length = 0;
clipboardText = null;
await press("c");
check("handler: 'c' with no text notes fetches no content", contentFetches().length === 0);
check(
  "handler: 'c' with no text notes toasts 'No text card found'",
  toastTexts().some((t) => t.includes("No text card found")),
  toastTexts().join(" | "),
);

// Select the old note by clicking it, then 'c' must copy the selection.
cards = ITEMS.map((i) => makeCard(i.id, i.kind, i.createdAt));
const clickers = listEl._listeners.click ?? [];
clickers.forEach((fn) => fn({ target: cards[1] }));
fetchCalls.length = 0;
clipboardText = null;
await press("c");
check(
  "handler: 'c' with a selection copies the selected card",
  contentFetches().includes("/api/copypasta/note-old/content") && clipboardText === "content-of-note-old",
  `${contentFetches().join(", ")} / clipboard=${clipboardText}`,
);

// Arrow keys move the selection between cards. (The selection is
// still the second card from the click above.)
await press("ArrowDown");
check("handler: ArrowDown moves the selection to the third card", cards[2].classList.contains("cp-selected"));
await press("j");
check("handler: j at the last card stays on the last card", cards[2].classList.contains("cp-selected"));
await press("ArrowUp");
check("handler: ArrowUp moves the selection back", cards[1].classList.contains("cp-selected"));

// '?' opens the CopyPasta help modal and stops the global handler.
const helpModal = getEl("cp-help-modal");
const q = await press("?");
check("handler: '?' opens the help modal", helpModal.hidden === false, `hidden=${helpModal.hidden}`);
check("handler: '?' stops propagation (global shortcuts modal never sees it)", q.stopped === true);

// Esc closes the topmost modal again (the help modal is open now).
await press("Escape");
check("handler: Esc closes the topmost modal", helpModal.hidden === true, `hidden=${helpModal.hidden}`);

// 'n' opens the New Item modal.
const newModal = getEl("cp-new-modal");
await press("n");
check("handler: 'n' opens the New Item modal", newModal.hidden === false, `hidden=${newModal.hidden}`);
await press("Escape");
check("handler: Esc closes the New Item modal", newModal.hidden === true, `hidden=${newModal.hidden}`);

// 3. VSCode-like editor tricks (v0.0.3 §e/f/g): the pure functions
// exposed as window.__cpEditor by copypasta.ts.
const ed = globalThis.__cpEditor;
check("editor: __cpEditor is exposed by the bundle", typeof ed === "object" && ed !== null);

const S = (value, start, end) => ({ value, selectionStart: start, selectionEnd: end ?? start });

let r = ed.duplicateLine(S("a\nb\nc", 2), "down");
check("editor: duplicate line down copies the line below", r.value === "a\nb\nb\nc" && r.selectionStart === 4 && r.selectionEnd === 5, JSON.stringify(r));
r = ed.duplicateLine(S("a\nb\nc", 2), "up");
check("editor: duplicate line up copies the line above", r.value === "a\nb\nb\nc" && r.selectionStart === 2 && r.selectionEnd === 3, JSON.stringify(r));
r = ed.moveLine(S("a\nb\nc", 2), "down");
check("editor: move line down swaps with the next line", r.value === "a\nc\nb" && r.selectionStart === 4 && r.selectionEnd === 5, JSON.stringify(r));
r = ed.moveLine(S("a\nb\nc", 0), "up");
check("editor: move line up at the top edge is a no-op", r.value === "a\nb\nc", JSON.stringify(r));
r = ed.moveLine(S("a\nb\nc", 4), "down");
check("editor: move line down at the bottom edge is a no-op", r.value === "a\nb\nc", JSON.stringify(r));
r = ed.deleteLine(S("a\nb\nc", 2));
check("editor: delete line removes the middle line, cursor at the next line", r.value === "a\nc" && r.selectionStart === 2 && r.selectionEnd === 2, JSON.stringify(r));
r = ed.deleteLine(S("x", 0));
check("editor: delete the only line leaves an empty box", r.value === "" && r.selectionStart === 0, JSON.stringify(r));

const rustNote = "fn main() {\n    let x = 1;\n}";
r = ed.toggleLineComment(S(rustNote, 0, rustNote.length), "rust");
check(
  "editor: toggle comment (rust) prefixes // after the indent",
  r.value === "// fn main() {\n    // let x = 1;\n// }",
  JSON.stringify(r.value),
);
r = ed.toggleLineComment(r, "rust");
check("editor: toggle comment again uncomments back", r.value === rustNote, JSON.stringify(r.value));
r = ed.toggleLineComment(S("def f():\n    pass", 0, 15), "python");
check("editor: toggle comment (python) uses #", r.value === "# def f():\n    # pass", JSON.stringify(r.value));
r = ed.toggleLineComment(S("<div>\n  hi\n</div>", 0, 17), "html");
check(
  "editor: toggle comment (html) wraps each line in <!-- -->",
  r.value === "<!-- <div> -->\n  <!-- hi -->\n<!-- </div> -->",
  JSON.stringify(r.value),
);
check(
  "editor: comment markers — powershell #, sql --, plaintext none, js //",
  ed.commentMarker("powershell") === "#" &&
    ed.commentMarker("sql") === "--" &&
    ed.commentMarker("plaintext") === null &&
    ed.commentMarker("javascript") === "//",
);

r = ed.indentSelection(S("a\nb\nc", 0, 3), false);
check("editor: Tab indents the selected lines by two spaces", r.value === "  a\n  b\nc" && r.selectionStart === 2 && r.selectionEnd === 7, JSON.stringify(r));
r = ed.indentSelection(S("  a\n  b\nc", 0, 7), true);
check("editor: Shift+Tab outdents the selected lines", r.value === "a\nb\nc", JSON.stringify(r));
r = ed.indentSelection(S("ab", 1), false);
check("editor: Tab with no selection inserts two spaces at the cursor", r.value === "a  b" && r.selectionStart === 3, JSON.stringify(r));

const rustPreview = ed.highlightCardPreview('fn main() {\n    let x = 42;\n    println!("hi");\n}', "rust");
check(
  "highlight: a saved `fn main` Rust note renders highlighted spans",
  rustPreview.includes('<span class="tok-kw">let</span>') &&
    rustPreview.includes('<span class="tok-num">42</span>') &&
    rustPreview.includes('<span class="tok-str">"hi"</span>'),
  rustPreview,
);
const escaped = ed.highlightCardPreview("<script>alert(1)</script>", "plaintext");
check(
  "highlight: user HTML is escaped first, never rendered",
  escaped.includes("&lt;script&gt;") && !escaped.includes("<script>"),
  escaped,
);

const fakeFile = { name: "shot.png", size: 10, lastModified: 1, type: "image/png" };
const fileItem = { kind: "file", getAsFile: () => fakeFile };
const stringItem = { kind: "string", getAsFile: () => null };
check(
  "paste: a file in .items is found, and the same file in .files is deduped",
  ed.extractPastedFiles([fakeFile], [fileItem, stringItem]).length === 1,
);
check(
  "paste: text-only clipboard yields no files (normal paste proceeds)",
  ed.extractPastedFiles([], [stringItem]).length === 0,
);
check("paste: empty clipboard yields no files", ed.extractPastedFiles(null, null).length === 0);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);








