

// Headless test for the CopyPasta New/Edit preview toggle (v0.0.5).
//
// No jsdom, no browser: the built dist/copypasta.js is loaded in
// Node with a small hand-rolled DOM stub, and the bundle's real
// handlers are driven with synthetic events — the same approach as
// frontend/tests/copypasta-keys.test.mjs and
// frontend/tests/copypasta-whitespace.test.mjs.
//
// Run from the repo root, after building the frontend:
//   cd frontend && npm run build && node tests/copypasta-preview.test.mjs
//
// THE BUG (reproduced here, cases 5-7): the preview toggle
// persists per browser in localStorage "cp_preview" ("show" |
// "hide"), but copypasta.ts only reads that value ONCE, at init
// (previewShown is captured at load; applyPreviewPref() runs once
// at init), and openNew() never re-applies it. So the New modal's
// preview visibility — and its toggle label / aria-expanded — is
// whatever init-time state it was left in, not the stored pref:
//   - if localStorage changes after load (another tab toggles it,
//     or it is cleared), reopening New shows the STALE state;
//   - openEdit()'s file branch writes `editPreview.hidden = true`
//     directly, bypassing the pref, so with cp_preview="show" the
//     Edit modal hides the preview while its toggle still reads
//     "Hide preview" / aria-expanded="true" — label and state lie
//     to each other.
// THE FIX: applyPreviewPref() re-reads localStorage on every call
// and is called on EVERY modal open (openNew, attachFileToNew, and
// both branches of openEdit), so the preview + toggle label +
// aria-expanded always reflect the stored pref on open. The rule:
// hidden on every fresh open UNLESS the stored pref is "show"
// (which persists across sessions, as before); a fresh browser /
// cleared storage shows it hidden.
//
// Cases 1-4 pin the intended rule (fresh -> hidden; toggle on ->
// visible; reopen -> still visible; toggle off -> hidden).
// Cases 5-7 are the bug: they FAIL on the v0.0.4 bundle and PASS
// once the fix lands. Case 8 pins the Edit-note branch. Case 9
// pins the v0.0.5 card-style fix in the built CSS + the card
// markup in backend/src/apps/copypasta/mod.rs (fixed header, image
// treatment, filename once).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUNDLE = readFileSync(join(ROOT, "..", "dist", "copypasta.js"), "utf8");
const PAGES_CSS = readFileSync(join(ROOT, "..", "dist", "pages.css"), "utf8");
const RS = readFileSync(join(ROOT, "..", "..", "backend", "src", "apps", "copypasta", "mod.rs"), "utf8");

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

// ---------- minimal DOM stub (rebuilt per scenario) ----------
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
    _attrs: {},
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
      el._attrs[k] = String(v);
    },
    getAttribute(k) {
      return k in el._attrs ? el._attrs[k] : null;
    },
    removeAttribute(k) {
      delete el._attrs[k];
    },
    hasAttribute(k) {
      return k in el._attrs;
    },
    dispatchEvent() {
      return true;
    },
    setSelectionRange() {},
    select() {},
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

function makeCard(id, kind, opts = {}) {
  const el = makeEl(id);
  el.dataset = {
    cpId: id,
    cpKind: kind,
    cpCreated: "2026-11-23T10:00:00Z",
    cpTitle: opts.title || id,
    cpFilename: opts.filename || "",
  };
  const img = opts.image ? makeEl("") : null;
  el.querySelector = (sel) => (sel === ".cp-file img" ? img : null);
  el.closest = (sel) => (sel === ".cp-item" ? el : null);
  return el;
}

/** A fake per-card action button wired to its card (as in
 *  copypasta-whitespace.test.mjs). */
function makeCardButton(card, attr) {
  const btn = makeEl("");
  btn._attrs[attr] = "";
  btn.closest = (sel) => {
    if (sel === "button, a") return btn;
    if (sel === ".cp-item") return card;
    return null;
  };
  return btn;
}

// One fresh stub world + bundle load per scenario, so the
// init-time localStorage read sees exactly the preset storage.
function setup(preset = {}) {
  const store = new Map(Object.entries(preset));
  const byId = {};
  const getEl = (id) => (byId[id] ??= makeEl(id));
  // Mirror the real markup: the modal overlays and the live
  // previews start with the `hidden` attribute (attachFileToNew
  // decides whether the New modal is already open by reading
  // newModal.hidden, so a default of false would lie to it).
  ["cp-new-modal", "cp-edit-modal", "cp-delete-modal", "cp-delete-all-modal", "cp-help-modal", "cp-lightbox-modal", "cp-discard-modal", "cp-new-preview", "cp-edit-preview"].forEach(
    (id) => {
      getEl(id).hidden = true;
    },
  );
  let cards = [];
  const listEl = getEl("cp-list");
  listEl.querySelectorAll = (sel) => (sel === ".cp-item" ? cards : []);
  listEl.querySelector = (sel) => {
    const m = sel.match(/\.cp-item\[data-cp-id="([^"]+)"\]/);
    return m ? cards.find((c) => c.dataset.cpId === m[1]) || null : null;
  };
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
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.URL.createObjectURL = () => "blob:stub";
  globalThis.URL.revokeObjectURL = () => {};
  let reloads = 0;
  globalThis.location = { origin: "http://localhost:9999", reload: () => reloads++ };
  const opened = [];
  globalThis.open = (url, target) => {
    opened.push({ url, target });
    return null;
  };
  Object.defineProperty(globalThis, "navigator", {
    value: { clipboard: { writeText: async () => {} } },
    configurable: true,
  });
  const toastCalls = [];
  globalThis.Ad4Toast = (msg, type) => toastCalls.push({ msg, type });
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
    const m = url.match(/^\/api\/copypasta\/([^/]+)\/content$/);
    if (m) return json({ id: m[1], title: "preview-test", content: "hello preview\nline two" });
    return { ok: true, status: 303, headers: { get: () => null }, json: async () => ({}) };
  };

  eval(BUNDLE);

  const fireList = (type, ev) => (listEl._listeners[type] ?? []).forEach((fn) => fn(ev));
  const fireDoc = (type, ev) => (docListeners[type] ?? []).forEach((fn) => fn(ev));
  const keydownHandler = (docListeners.keydown ?? []).find((fn) => fn);
  const press = async (key) => {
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
  };
  const openNew = () => getEl("cp-new-btn").click();
  const closeTopmost = () => press("Escape");
  const previewState = () => ({
    newHidden: getEl("cp-new-preview").hidden,
    editHidden: getEl("cp-edit-preview").hidden,
    newLabel: getEl("cp-new-preview-toggle").textContent,
    editLabel: getEl("cp-edit-preview-toggle").textContent,
    newExpanded: getEl("cp-new-preview-toggle").getAttribute("aria-expanded"),
    editExpanded: getEl("cp-edit-preview-toggle").getAttribute("aria-expanded"),
  });
  return {
    store,
    getEl,
    fetchCalls,
    opened,
    setCards: (c) => {
      cards = c;
    },
    fireList,
    fireDoc,
    press,
    openNew,
    closeTopmost,
    previewState,
    makeCard,
  };
}

// 1. Fresh storage: opening New shows the preview hidden.
{
  const t = setup({});
  t.openNew();
  await sleep(20);
  const s = t.previewState();
  check("1 fresh storage: New modal opens with the preview hidden", s.newHidden === true, `hidden=${s.newHidden}`);
  check(
    "1 fresh storage: toggle reads 'Show preview' / aria-expanded=false",
    s.newLabel === "Show preview" && s.newExpanded === "false",
    `label=${JSON.stringify(s.newLabel)} aria=${s.newExpanded}`,
  );
}

// 2. Stored "show": the persisted choice is honoured on open.
{
  const t = setup({ cp_preview: "show" });
  t.openNew();
  await sleep(20);
  const s = t.previewState();
  check("2 stored show: New modal opens with the preview visible", s.newHidden === false, `hidden=${s.newHidden}`);
  check(
    "2 stored show: toggle reads 'Hide preview' / aria-expanded=true",
    s.newLabel === "Hide preview" && s.newExpanded === "true",
    `label=${JSON.stringify(s.newLabel)} aria=${s.newExpanded}`,
  );
}

// 3. Toggle on -> visible; close; reopen -> still visible (persisted).
// 4. Toggle off -> hidden; close; reopen -> still hidden.
{
  const t = setup({});
  t.openNew();
  await sleep(20);
  t.getEl("cp-new-preview-toggle").click();
  const on = t.previewState();
  check("3 toggle on: preview becomes visible + label flips", on.newHidden === false && on.newLabel === "Hide preview", `hidden=${on.newHidden} label=${JSON.stringify(on.newLabel)}`);
  check("3 toggle on: the choice is persisted as cp_preview=show", t.store.get("cp_preview") === "show", t.store.get("cp_preview"));
  await t.closeTopmost();
  check("3 toggle on: Esc closes the New modal", t.getEl("cp-new-modal").hidden === true);
  t.openNew();
  await sleep(20);
  const reopened = t.previewState();
  check("3 toggle on: reopening New still shows the preview (persisted)", reopened.newHidden === false, `hidden=${reopened.newHidden}`);

  t.getEl("cp-new-preview-toggle").click();
  const off = t.previewState();
  check("4 toggle off: preview hides again + label flips back", off.newHidden === true && off.newLabel === "Show preview", `hidden=${off.newHidden} label=${JSON.stringify(off.newLabel)}`);
  check("4 toggle off: the choice is persisted as cp_preview=hide", t.store.get("cp_preview") === "hide", t.store.get("cp_preview"));
  await t.closeTopmost();
  t.openNew();
  await sleep(20);
  check("4 toggle off: reopening New still hides the preview (persisted)", t.previewState().newHidden === true, `hidden=${t.previewState().newHidden}`);
}

// 5. BUG: storage changed after load — reopening New must follow
//    the CURRENT stored pref, not the init-time snapshot.
{
  const t = setup({});
  t.openNew();
  await sleep(20);
  await t.closeTopmost();
  t.store.set("cp_preview", "show"); // another tab toggled it on
  t.openNew();
  await sleep(20);
  check(
    "5 stale pref: storage set to show after load -> reopening New shows the preview",
    t.previewState().newHidden === false,
    `hidden=${t.previewState().newHidden} (openNew never re-applied the pref)`,
  );
}

// 6. BUG, reverse: stored "show" at load, cleared/changed to
//    "hide" after load — reopening New must hide the preview.
{
  const t = setup({ cp_preview: "show" });
  t.openNew();
  await sleep(20);
  await t.closeTopmost();
  t.store.set("cp_preview", "hide");
  t.openNew();
  await sleep(20);
  check(
    "6 stale pref: storage set to hide after load -> reopening New hides the preview",
    t.previewState().newHidden === true,
    `hidden=${t.previewState().newHidden} (openNew never re-applied the pref)`,
  );
}

// 7. BUG: with cp_preview="show", opening Edit on a FILE card
//    (via its Edit/Rename button) must not hide the preview while
//    the toggle still claims it is shown ("Hide preview" /
//    aria-expanded=true).
{
  const t = setup({ cp_preview: "show" });
  const fileCard = t.makeCard("img-1", "file", { title: "px1.png", filename: "px1.png", image: true });
  t.setCards([fileCard]);
  const editBtn = makeCardButton(fileCard, "data-cp-edit");
  t.fireList("click", { target: editBtn, preventDefault() {} });
  await sleep(50);
  const s = t.previewState();
  check("7 file edit: the Edit modal opens", t.getEl("cp-edit-modal").hidden === false, `hidden=${t.getEl("cp-edit-modal").hidden}`);
  check(
    "7 file edit: preview visibility matches the stored pref (not forced hidden)",
    s.editHidden === false,
    `editHidden=${s.editHidden} (file branch forced hidden=true directly)`,
  );
  check(
    "7 file edit: toggle label + aria-expanded agree with the preview state",
    s.editLabel === "Hide preview" && s.editExpanded === "true" && s.editHidden === false,
    `label=${JSON.stringify(s.editLabel)} aria=${s.editExpanded} hidden=${s.editHidden}`,
  );
}

// 8. Edit on a NOTE card follows the pref too (both storages).
{
  const t = setup({ cp_preview: "show" });
  const noteCard = t.makeCard("n-1", "note", { title: "preview-test" });
  t.setCards([noteCard]);
  t.fireList("dblclick", { target: noteCard, preventDefault() {} });
  await sleep(100);
  const s = t.previewState();
  check("8 edit note (show): editor opens with the preview visible", t.getEl("cp-edit-modal").hidden === false && s.editHidden === false, `modalHidden=${t.getEl("cp-edit-modal").hidden} previewHidden=${s.editHidden}`);
  check("8 edit note (show): editor loaded the note content", t.getEl("cp-edit-content").value === "hello preview\nline two", JSON.stringify(t.getEl("cp-edit-content").value));

  const t2 = setup({});
  const noteCard2 = t2.makeCard("n-1", "note", { title: "preview-test" });
  t2.setCards([noteCard2]);
  t2.fireList("dblclick", { target: noteCard2, preventDefault() {} });
  await sleep(100);
  check("8 edit note (fresh): editor opens with the preview hidden", t2.getEl("cp-edit-modal").hidden === false && t2.previewState().editHidden === true, `previewHidden=${t2.previewState().editHidden}`);
}

// 9b. Paste-to-attach opens the New modal through attachFileToNew,
//     which must apply the pref too (same stale-state bug as openNew).
{
  const t = setup({});
  t.store.set("cp_preview", "show"); // changed after load
  t.fireDoc("paste", {
    target: { tagName: "BODY", closest: () => null },
    clipboardData: {
      files: [{ name: "a.pdf", size: 10, lastModified: 1, type: "application/pdf" }],
      items: [],
    },
    preventDefault() {},
    stopPropagation() {},
  });
  await sleep(50);
  check("9b paste: pasting a file opens the New modal", t.getEl("cp-new-modal").hidden === false, `hidden=${t.getEl("cp-new-modal").hidden}`);
  check(
    "9b paste: the pasted file is attached and the preview follows the stored pref",
    t.getEl("cp-new-file-name").textContent === "a.pdf" && t.previewState().newHidden === false,
    `file=${JSON.stringify(t.getEl("cp-new-file-name").textContent)} previewHidden=${t.previewState().newHidden}`,
  );
}

// 10. Card-style fix: built CSS + card markup.
//    (a) Fixed header: no wrapping, title ellipsises, actions a
//        fixed non-wrapping row of 30px buttons.
check(
  "10a css: .cp-item .cp-head never wraps (flex-wrap: nowrap)",
  /\.cp-item\s+\.cp-head\s*\{[^}]*flex-wrap:\s*nowrap/.test(PAGES_CSS),
);
check(
  "10a css: .cp-item .cp-actions never wraps and cannot shrink (flex:none, nowrap)",
  /\.cp-item\s+\.cp-actions\s*\{[^}]*flex-wrap:\s*nowrap/.test(PAGES_CSS) &&
    /\.cp-item\s+\.cp-actions\s*\{[^}]*flex:\s*none/.test(PAGES_CSS),
);
check(
  "10a css: card title ellipsises instead of wrapping (.cp-name)",
  /\.cp-item\s+\.cp-name\s*\{[^}]*text-overflow:\s*ellipsis/.test(PAGES_CSS) &&
    /\.cp-item\s+\.cp-name\s*\{[^}]*white-space:\s*nowrap/.test(PAGES_CSS),
);
check(
  "10a css: card buttons cannot shrink (.cp-card-btn flex:none, still 30px)",
  /\.cp-card-btn\s*\{[^}]*flex:\s*none/.test(PAGES_CSS) &&
    /\.cp-card-btn\s*\{[^}]*width:\s*30px/.test(PAGES_CSS),
);
//    (b) Image cards: one treatment per view, no inline style,
//        filename once (header only).
check(
  "10b css: grid image is full-width, fixed 16:10, cover",
  /#cp-list\.cp-grid-view\s+\.cp-file\s+img\{[^}]*width:\s*100%/.test(PAGES_CSS) &&
    /#cp-list\.cp-grid-view\s+\.cp-file\s+img\{[^}]*aspect-ratio:\s*16\s*\/\s*10/.test(PAGES_CSS) &&
    /\.cp-file\s+img\{[^}]*object-fit:\s*cover/.test(PAGES_CSS),
);
check(
  "10b css: list image is a fixed 120px thumb, same 16:10, cover",
  /#cp-list\.cp-list-view\s+\.cp-file\s+img\{[^}]*width:\s*120px/.test(PAGES_CSS) &&
    /#cp-list\.cp-list-view\s+\.cp-file\s+img\{[^}]*aspect-ratio:\s*16\s*\/\s*10/.test(PAGES_CSS) &&
    /\.cp-file\s+img\{[^}]*object-fit:\s*cover/.test(PAGES_CSS),
);
check(
  "10b markup: card <img> keeps the ?inline=1 src and has a class (no inline style)",
  RS.includes('img.cp-file-img src=(format!("/copypasta/files/{}?inline=1", it.id))') &&
    !RS.includes('style="max-height:180px;max-width:100%;object-fit:contain;display:block;border-radius:6px;"'),
);
check(
  "10b markup: the duplicate span.cp-filename is gone from the .cp-file block (filename lives in the header only)",
  !RS.includes("span.cp-filename") && RS.includes("span.cp-filetype"),
);
check(
  "10b markup: the PNG/type badge (.cp-filetype) is kept",
  RS.includes("span.cp-filetype"),
);
//    (c) Meta line in one place: grid cards are flex columns
//        with the foot pinned to the bottom.
check(
  "10c css: grid cards are flex columns with the foot pinned (margin-top:auto)",
  /#cp-list\.cp-grid-view\s+\.cp-item\s*\{[^}]*display:\s*flex/.test(PAGES_CSS) &&
    /#cp-list\.cp-grid-view\s+\.cp-item\s+\.cp-foot\s*\{[^}]*margin-top:\s*auto/.test(PAGES_CSS),
);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);








