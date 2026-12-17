

// Headless test for the CopyPasta whitespace round-trip (v0.0.4).
//
// No jsdom, no browser: the built dist/copypasta.js is loaded in
// Node with a small hand-rolled DOM stub, and the bundle's real
// handlers are driven with synthetic events — the same approach as
// frontend/tests/copypasta-keys.test.mjs.
//
// Run from the repo root, after building the frontend:
//   cd frontend && npm run build && node tests/copypasta-whitespace.test.mjs
//
// The tricky string (leading spaces, a tab, multiple consecutive
// spaces, & < > ", blank lines, trailing spaces) must survive
// byte-identical through:
//   1. create-note: the New modal textarea -> POST /copypasta/notes
//      (this is where the v0.0.3 frontend `.trim()` in saveNew ate
//      the edges — the server's create_note did the same; both are
//      fixed in v0.0.4, see copypasta.rs);
//   2. copy back: the `c` key path AND the per-card Copy button,
//      both of which fetch GET /api/copypasta/{id}/content and
//      write it to the clipboard verbatim;
//   3. edit-save: openEdit loads the content endpoint into the
//      editor, saveEdit POSTs it back verbatim.
// The harness has NO live server: step 1 captures what the browser
// SENDS (that is the frontend half of the leak), and steps 2-3 feed
// the tricky string back through a stubbed content endpoint (the
// server half — that the stored JSON keeps it byte-identical — is
// proved by the curl smoke test in the v0.0.4 changelog, which
// POSTs the same string to a real dev server and byte-compares the
// data file and the content endpoint).
//
// Also proved here: the card preview keeps the whitespace
// (highlight escapes but never collapses it, and the built
// pages.css gives .cp-preview `white-space: pre-wrap`); a
// whitespace-only note is still refused; double-click on an image
// card opens the lightbox (and on a non-image file opens the
// download in a new tab); and the favourite star toggles
// optimistically (immediate class/icon change, POST confirms,
// failure reverts + error toast).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUNDLE = join(ROOT, "..", "dist", "copypasta.js");
const PAGES_CSS = join(ROOT, "..", "dist", "pages.css");

const TRICKY =
  "  leading spaces\n" +
  "\ttabbed line\n" +
  "multiple   spaces   here\n" +
  '&amp; <tag> "quoted"\n' +
  "\n" +
  "blank line above\n" +
  "trailing spaces   \n";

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
    title: "",
    src: "",
    alt: "",
    href: "",
    _focused: false,
    _listeners: listeners,
    _attrs: new Set(),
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
    after(n) {
      el._after = n;
    },
    remove() {
      el._removed = true;
    },
    setAttribute(k, v) {
      el._attrs.add(k);
      el[k] = v;
    },
    getAttribute(k) {
      return el[k] ?? null;
    },
    removeAttribute(k) {
      el._attrs.delete(k);
    },
    hasAttribute(k) {
      return el._attrs.has(k);
    },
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
    click() {
      (listeners.click ?? []).forEach((fn) => fn({ target: el, preventDefault() {} }));
    },
    scrollIntoView() {},
  };
  return el;
}

function makeCard(id, kind, createdAt, opts = {}) {
  const el = makeEl(id);
  el.dataset = {
    cpId: id,
    cpKind: kind,
    cpCreated: createdAt,
    cpTitle: opts.title || id,
    cpFilename: opts.filename || "",
  };
  const head = makeEl("");
  head.after = (n) => {
    el._favLine = n;
  };
  const img = opts.image ? makeEl("") : null;
  el._icon = null;
  el.querySelector = (sel) => {
    if (sel === ".cp-head") return head;
    if (sel === ":scope > .cp-fav-line") return el._favLine || null;
    if (sel === ".cp-file img") return img;
    return null;
  };
  el.closest = (sel) => (sel === ".cp-item" ? el : null);
  return el;
}

/** A fake per-card action button wired to its card. */
function makeCardButton(card, attr) {
  const btn = makeEl("");
  btn._attrs.add(attr);
  const icon = makeEl("");
  icon.textContent = attr === "data-cp-fav" ? "star_border" : "";
  btn._icon = icon;
  btn.querySelector = (sel) => (sel === ".material-symbols-rounded" ? icon : null);
  btn.closest = (sel) => {
    if (sel === "button, a") return btn;
    if (sel === ".cp-item") return card;
    return null;
  };
  return btn;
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
let reloads = 0;
globalThis.location = { origin: "http://localhost:9999", reload: () => reloads++ };
const opened = [];
globalThis.open = (url, target) => {
  opened.push({ url, target });
  return null;
};

let clipboardText = null;
Object.defineProperty(globalThis, "navigator", {
  value: { clipboard: { writeText: async (t) => { clipboardText = t; } } },
  configurable: true,
});
const toastCalls = [];
globalThis.Ad4Toast = (msg, type) => toastCalls.push({ msg, type });

// The stubbed "server": what GET /api/copypasta/{id}/content returns.
// The test wires it to the tricky string after the save step, the way
// a real server would store exactly what was POSTed.
let serverContent = TRICKY;
let serverTitle = "ws-test";
let failFavorite = false;
const fetchCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  fetchCalls.push({ url, method: opts.method || "GET", body: opts.body ? String(opts.body) : undefined });
  const json = (obj) => ({
    ok: true,
    status: 200,
    headers: { get: (n) => (n.toLowerCase() === "content-type" ? "application/json" : null) },
    json: async () => obj,
  });
  if (url === "/api/copypasta/disk") {
    return json({ totalSize: 3, totalItems: 1, expiredItems: 0, diskSpace: { free_human: "10 GB", mount: "/" } });
  }
  if (url === "/api/copypasta/clean-expired") return json({ removed: 0 });
  if (url.endsWith("/favorite") && failFavorite) {
    return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({}) };
  }
  const m = url.match(/^\/api\/copypasta\/([^/]+)\/content$/);
  if (m) return json({ id: m[1], title: serverTitle, content: serverContent });
  return { ok: true, status: 303, headers: { get: () => null }, json: async () => ({}) };
};

// ---------- load the built bundle ----------
const code = readFileSync(BUNDLE, "utf8");
eval(code);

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
async function press(key) {
  keydownHandler({
    key,
    target: { tagName: "BODY", closest: () => null },
    preventDefault() {},
    stopPropagation() {},
    ctrlKey: false,
    metaKey: false,
    altKey: false,
  });
  await sleep(50);
}
const postsTo = (url) =>
  fetchCalls.filter((c) => c.url === url && c.method === "POST").map((c) => c.body);
const fireList = (type, ev) => (listEl._listeners[type] ?? []).forEach((fn) => fn(ev));

// 1. Create-note sends the content VERBATIM (no .trim()).
getEl("cp-new-content").value = TRICKY;
getEl("cp-new-title").value = "";
getEl("cp-new-lang").value = "plaintext";
getEl("cp-new-expiry").value = "336";
fetchCalls.length = 0;
getEl("cp-new-save").click();
await sleep(50);
const noteBodies = postsTo("/copypasta/notes");
check("save: exactly one POST to /copypasta/notes", noteBodies.length === 1, noteBodies.join(" | "));
const sent = new URLSearchParams(noteBodies[0] || "");
check(
  "save: posted content is byte-identical to what was typed (leading spaces, tab, triple spaces, trailing spaces kept)",
  sent.get("content") === TRICKY,
  JSON.stringify(sent.get("content")),
);
check(
  "save: title still derives from the first non-blank line",
  sent.get("title") === "leading spaces",
  JSON.stringify(sent.get("title")),
);
check("save: success toasts and reloads", toastCalls.some((t) => t.msg === "Note saved") && reloads === 1);

// The stubbed server now holds exactly what was posted (as a real
// server would after the v0.0.4 fix); the copy tests read it back.
serverContent = sent.get("content");
serverTitle = sent.get("title");

// 2. Copy back via the `c` key path — byte-identical.
cards = [makeCard("ws-note", "note", "2026-11-23T10:00:00Z", { title: "ws-test" })];
fetchCalls.length = 0;
clipboardText = null;
await press("c");
check(
  "copy: 'c' fetches the note's content endpoint",
  fetchCalls.some((c) => c.url === "/api/copypasta/ws-note/content"),
  fetchCalls.map((c) => c.url).join(", "),
);
check("copy: 'c' writes byte-identical text to the clipboard", clipboardText === TRICKY, JSON.stringify(clipboardText));

// 3. Copy back via the per-card Copy button — same path, byte-identical.
const copyBtn = makeCardButton(cards[0], "data-cp-copy");
fetchCalls.length = 0;
clipboardText = null;
fireList("click", { target: copyBtn, preventDefault() {} });
await sleep(50);
check(
  "copy: card Copy button fetches the content endpoint",
  fetchCalls.some((c) => c.url === "/api/copypasta/ws-note/content"),
  fetchCalls.map((c) => c.url).join(", "),
);
check("copy: card Copy button writes byte-identical text to the clipboard", clipboardText === TRICKY, JSON.stringify(clipboardText));

// 4. Favourite star toggles optimistically, confirms, and reverts on failure.
const favBtn = makeCardButton(cards[0], "data-cp-fav");
fetchCalls.length = 0;
toastCalls.length = 0;
fireList("click", { target: favBtn, preventDefault() {} });
await sleep(50);
check(
  "fav: star changes state immediately (is-favorite + filled star + gold card class)",
  favBtn.classList.contains("is-favorite") &&
    favBtn._icon.innerHTML.includes("#star") &&
    cards[0].classList.contains("favorite-card"),
  `fav=${favBtn.classList.contains("is-favorite")} icon=${favBtn._icon.textContent}`,
);
check(
  "fav: the FAVORITE line appears immediately",
  cards[0]._favLine !== undefined && cards[0]._favLine.className === "cp-fav-line",
);
check(
  "fav: the toggle POSTs, then toasts success (no reload)",
  fetchCalls.some((c) => c.url === "/copypasta/ws-note/favorite" && c.method === "POST") &&
    toastCalls.some((t) => t.msg.startsWith("Favorited —")),
  `${fetchCalls.map((c) => c.url).join(", ")} / ${toastCalls.map((t) => t.msg).join(" | ")}`,
);
const reloadsBeforeUnfav = reloads;
fireList("click", { target: favBtn, preventDefault() {} });
await sleep(50);
check(
  "fav: second click unfavourites immediately (star_border, gold class gone)",
  !favBtn.classList.contains("is-favorite") &&
    favBtn._icon.innerHTML.includes("#star") &&
    !cards[0].classList.contains("favorite-card"),
);
check("fav: no reload on either toggle", reloads === reloadsBeforeUnfav, `reloads=${reloads}`);
// Failure: the server refuses, the UI goes back, error toast.
failFavorite = true;
fireList("click", { target: favBtn, preventDefault() {} });
await sleep(50);
check(
  "fav: on POST failure the star reverts and an error toasts",
  !favBtn.classList.contains("is-favorite") &&
    favBtn._icon.innerHTML.includes("#star") &&
    toastCalls.some((t) => t.msg === "Could not update favorite" && t.type === "error"),
  `fav=${favBtn.classList.contains("is-favorite")} toasts=${toastCalls.map((t) => t.msg).join(" | ")}`,
);
failFavorite = false;

// 5. Double-click: image card -> lightbox, other file -> new tab.
const imgCard = makeCard("img-1", "file", "2026-11-23T11:00:00Z", { title: "px1.png", filename: "px1.png", image: true });
const binCard = makeCard("bin-1", "file", "2026-11-23T11:30:00Z", { title: "data.zip", filename: "data.zip" });
const lightbox = getEl("cp-lightbox-modal");
const lightboxImg = getEl("cp-lightbox-img");
fireList("dblclick", { target: imgCard });
await sleep(20);
check("lightbox: double-click on an image card opens the lightbox", lightbox.hidden === false, `hidden=${lightbox.hidden}`);
check(
  "lightbox: the image src is the ?inline=1 URL",
  lightboxImg.src === "/copypasta/files/img-1?inline=1",
  lightboxImg.src,
);
check(
  "lightbox: the title is the filename and Download/Open-in-new point at the file",
  getEl("cp-lightbox-title").textContent === "px1.png" &&
    getEl("cp-lightbox-download").href === "/copypasta/files/img-1" &&
    getEl("cp-lightbox-open").href === "/copypasta/files/img-1?inline=1",
  `title=${getEl("cp-lightbox-title").textContent} dl=${getEl("cp-lightbox-download").href} open=${getEl("cp-lightbox-open").href}`,
);
await press("Escape");
check("lightbox: Esc closes it again", lightbox.hidden === true, `hidden=${lightbox.hidden}`);
opened.length = 0;
fireList("dblclick", { target: binCard });
await sleep(20);
check(
  "lightbox: double-click on a non-image file opens the download in a new tab (no lightbox)",
  opened.length === 1 &&
    opened[0].url === "/copypasta/files/bin-1" &&
    opened[0].target === "_blank" &&
    lightbox.hidden === true,
  JSON.stringify(opened),
);

// 6. Edit round-trip: openEdit loads the raw content, saveEdit POSTs it back verbatim.
const noteCard = makeCard("ws-note", "note", "2026-11-23T10:00:00Z", { title: "ws-test" });
cards = [noteCard];
fetchCalls.length = 0;
fireList("dblclick", { target: noteCard });
await sleep(100);
check(
  "edit: double-click on a text card opens the editor with the raw content",
  getEl("cp-edit-modal").hidden === false && getEl("cp-edit-content").value === TRICKY,
  `hidden=${getEl("cp-edit-modal").hidden} value=${JSON.stringify(getEl("cp-edit-content").value)}`,
);
fetchCalls.length = 0;
getEl("cp-edit-save").click();
await sleep(50);
const editBodies = postsTo("/copypasta/ws-note");
check("edit: exactly one POST to /copypasta/ws-note", editBodies.length === 1, editBodies.join(" | "));
const editSent = new URLSearchParams(editBodies[0] || "");
check(
  "edit: posted content is byte-identical to the original",
  editSent.get("content") === TRICKY,
  JSON.stringify(editSent.get("content")),
);

// 7. A whitespace-only note is still refused (emptiness check trims, content does not).
fetchCalls.length = 0;
getEl("cp-new-content").value = "   \n\t  ";
getEl("cp-new-save").click();
await sleep(50);
check("save: a whitespace-only note posts nothing", postsTo("/copypasta/notes").length === 0);

// 8. The preview keeps the whitespace (escaped, never collapsed) and the CSS pre-wraps it.
const ed = globalThis.__cpEditor;
const preview = ed.highlightCardPreview(TRICKY, "plaintext");
check(
  "preview: highlight keeps leading spaces, the tab and the triple spaces verbatim",
  preview.includes("  leading spaces") && preview.includes("\ttabbed line") && preview.includes("multiple   spaces"),
  JSON.stringify(preview),
);
check(
  "preview: user HTML is escaped, never rendered",
  preview.includes("&lt;tag&gt;") && !preview.includes("<tag>") && preview.includes("&amp;amp;"),
  JSON.stringify(preview),
);
const css = readFileSync(PAGES_CSS, "utf8");
check(
  "preview: built pages.css gives .cp-preview white-space: pre-wrap (no collapsing)",
  /\.cp-preview\s*\{[^}]*white-space:\s*pre-wrap/.test(css),
);
check(
  "fav css: built pages.css has the gold favorite-card rule (light #d6a72c) and the dark override (#c7a34b)",
  css.includes(".cp-item.favorite-card") && css.includes("#d6a72c") && css.includes("#c7a34b"),
);
check(
  // v0.0.24 harness repair: the filled star is no longer a
  // Material-Symbols font variation — the app moved to the SVG
  // icon sprite, and the favourited star fills via
  // `fill: currentColor` on the .ic glyph (pages.css, the
  // [data-cp-fav].is-favorite rule). Same guard, current
  // mechanism: remove the fill rule and this fails again.
  "fav css: built pages.css has the protected-card rule and the filled-star rule",
  css.includes(".cp-item.protected-card") &&
    /\.cp-card-btn\[data-cp-fav\]\.is-favorite[^{]*\{[^}]*color:\s*#d6a72c/.test(css) &&
    /\.cp-card-btn\[data-cp-fav\]\.is-favorite[^{]*\.ic[^{]*\{[^}]*fill:\s*currentColor/.test(css),
);
check(
  "lightbox css: built pages.css sizes the lightbox modal and caps its image",
  css.includes(".cp-modal.cp-lightbox") && css.includes(".cp-lightbox img"),
);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);








