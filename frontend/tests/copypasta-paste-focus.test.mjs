

// Headless test for the CopyPasta paste-focus + Ctrl+Enter
// upload-and-close flow (v0.0.7 §1).
//
// No jsdom, no browser: the built dist/copypasta.js is loaded in
// Node with a small hand-rolled DOM stub, a fake XMLHttpRequest,
// and synthetic events — the same pattern as
// copypasta-upload.test.mjs, plus focus tracking (the stub's
// document.activeElement follows the last .focus() call).
//
// Run from the repo root, after building the frontend:
//   cd frontend && npm run build && node tests/copypasta-paste-focus.test.mjs
//
// What it proves:
//   1. Paste focus: pasting an image or file into the New modal
//      lands keyboard focus on the Save/Done button — NOT on the
//      upload area (the v0.0.6 bug: focus went to the Upload
//      button, whose Enter/Space just re-opens the file picker).
//      Same for a paste with no modal open (page-level handler).
//   2. Full flow: paste -> Ctrl+Enter -> the upload runs (progress
//      to 100% / Ready) -> the modal closes with the card created,
//      with NO separate click on Upload first, and exactly one XHR.
//   3. In-flight Ctrl+Enter: pressing Ctrl+Enter again while the
//      upload is still running queues the save — no second XHR, no
//      early close — and the card is still created once the upload
//      completes and the modal closes.
//   4. Manual button unchanged: clicking Upload (no Ctrl+Enter)
//      stops at Ready with no reload; clicking Done then closes.
//   5. A failed upload with a queued save clears the queue: the
//      modal stays open, the error toasts, and a retry + Ctrl+Enter
//      still saves exactly once.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUNDLE = join(ROOT, "..", "dist", "copypasta.js");

// ---------- minimal DOM stub (copypasta-upload.test.mjs pattern) ----------
function makeClassList() {
  const s = new Set();
  const cl = {
    add: (c) => s.add(c),
    remove: (c) => s.delete(c),
    toggle: (c, force) => {
      if (force === undefined) s.has(c) ? s.delete(c) : s.add(c);
      else force ? s.add(c) : s.delete(c);
    },
    contains: (c) => s.has(c),
    _set: s,
  };
  return cl;
}

// v0.0.7 §1: the stub tracks focus so the harness can assert
// document.activeElement after a paste (the upload harness never
// needed it — its elements only ever set _focused).
let focusedEl = null;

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
      focusedEl = el;
    },
    click() {},
    scrollIntoView() {},
  };
  Object.defineProperty(el, "className", {
    get: () => [...el.classList._set].join(" "),
    set: (v) => {
      el.classList._set.clear();
      String(v || "")
        .split(/\s+/)
        .filter(Boolean)
        .forEach((c) => el.classList._set.add(c));
    },
  });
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
  getElementById: (id) => (byId[id] ??= makeEl(id)),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: (type, fn) => {
    (docListeners[type] ??= []).push(fn);
  },
  removeEventListener: () => {},
  createElement: (tag) => {
    const el = makeEl("");
    el.tagName = String(tag).toUpperCase();
    return el;
  },
  createTextNode: (t) => ({ textContent: t, nodeType: 3 }),
  body: bodyEl,
  get activeElement() {
    return focusedEl;
  },
};
globalThis.CSS = { escape: (s) => s };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
let reloads = 0;
globalThis.location = {
  origin: "http://localhost:9999",
  reload: () => {
    reloads++;
  },
};
globalThis.URL.createObjectURL = () => "blob:fake";
globalThis.URL.revokeObjectURL = () => {};

let clipboardText = null;
Object.defineProperty(globalThis, "navigator", {
  value: { clipboard: { writeText: async (t) => { clipboardText = t; } } },
  configurable: true,
});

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
    return json({ totalSize: 0, totalItems: 0, expiredItems: 0, diskSpace: { free_human: "10 GB", mount: "/" } });
  }
  if (url === "/api/copypasta/clean-expired") return json({ removed: 0 });
  return json({});
};

// Fake XHR: the test drives upload progress / load by hand.
const xhrInstances = [];
globalThis.XMLHttpRequest = class {
  constructor() {
    this.upload = {};
    this.status = 0;
    this.method = "";
    this.url = "";
    this.sent = false;
    xhrInstances.push(this);
  }
  open(method, url) {
    this.method = method;
    this.url = url;
  }
  send(body) {
    this.sent = true;
    this.body = body;
  }
};
globalThis.FormData = class {
  constructor() {
    this.parts = [];
  }
  append(k, v) {
    this.parts.push([k, v]);
  }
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
const fire = (el, type, ev = {}) => {
  (el._listeners[type] ?? []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {}, ...ev }));
};
const keydownHandler = (docListeners.keydown ?? []).find((fn) => fn);
function keyEvent(key, opts = {}) {
  return {
    key,
    target: opts.target ?? { tagName: "BODY", closest: () => null },
    preventDefault() {},
    stopPropagation() {},
    ctrlKey: !!opts.ctrlKey,
    metaKey: !!opts.metaKey,
    altKey: !!opts.altKey,
    shiftKey: !!opts.shiftKey,
  };
}
async function pressDoc(key, opts = {}) {
  keydownHandler(keyEvent(key, opts));
  await sleep(50);
}

const newModal = getEl("cp-new-modal");
const newSave = getEl("cp-new-save");
const newContent = getEl("cp-new-content");
const newTitle = getEl("cp-new-title");
const uploadArea = getEl("cp-upload-area");
const uploadPane = getEl("cp-new-upload-pane");
const uploadBar = getEl("cp-upload-bar");
const uploadPct = getEl("cp-upload-pct");
const uploadLabel = getEl("cp-upload-label");
const discardModal = getEl("cp-discard-modal");
const discardConfirm = getEl("cp-discard-confirm");

// The Save button's label/icon spans are real children in the
// browser; the stub's querySelector returns null, so wire fakes
// for them before the first save (refreshNewSave writes through
// newSave.querySelector).
const saveLabel = makeEl("");
saveLabel.textContent = "Save";
const saveIcon = makeEl("");
newSave.querySelector = (sel) =>
  sel === "span:last-child" ? saveLabel : sel === ".material-symbols-rounded" ? saveIcon : null;

const lastXhr = () => xhrInstances[xhrInstances.length - 1];
const finishUpload = (x, status = 200) => {
  x.upload.onload?.();
  x.status = status;
  x.onload?.();
};
const ctrlEnterOnModal = () =>
  fire(newModal, "keydown", { key: "Enter", ctrlKey: true, target: uploadArea });

async function openNew() {
  await pressDoc("n");
  check("setup: 'n' opens the New Item modal", newModal.hidden === false, `hidden=${newModal.hidden}`);
}
function pasteFile(file, target = newContent) {
  fire(newModal, "paste", {
    clipboardData: { files: [file], items: [] },
    target,
  });
}
async function closeNewModal() {
  // Esc; if the discard prompt appears (unsaved draft), confirm it.
  await pressDoc("Escape");
  if (discardModal.hidden === false) {
    fire(discardConfirm, "click");
    await sleep(10);
  }
}

// ---------- 1. Paste focus: image pasted into the open modal ----------
await openNew();
const imgFile = { name: "shot.png", size: 54321, lastModified: 7, type: "image/png" };
pasteFile(imgFile);
await sleep(70); // attachFileToNew focuses after a 50ms setTimeout
check("paste-focus: pasting an image opens the upload pane with the file attached", uploadPane.hidden === false && newSave.disabled === false, `uploadHidden=${uploadPane.hidden} disabled=${newSave.disabled}`);
check("paste-focus: focus lands on the Save/Done button after paste", document.activeElement === newSave, `activeElement=${document.activeElement?.id ?? "null"}`);
check("paste-focus: focus does NOT land on the Upload button/area", document.activeElement !== uploadArea);
check("paste-focus: the focused button reads Upload before the file is on the server", saveLabel.textContent === "Upload", saveLabel.textContent);
await closeNewModal();

// ---------- 2. Full flow: paste -> Ctrl+Enter -> upload -> auto-close ----------
await openNew();
pasteFile(imgFile);
await sleep(70);
const reloadsBeforeFlow = reloads;
const xhrBeforeFlow = xhrInstances.length;
ctrlEnterOnModal();
await sleep(10);
check("flow: Ctrl+Enter on a pasted image starts the upload with no prior Upload click", xhrInstances.length === xhrBeforeFlow + 1 && lastXhr().method === "POST" && lastXhr().url === "/api/copypasta/files", `${xhrInstances.length - xhrBeforeFlow} XHRs`);
check("flow: no reload before the upload finishes", reloads === reloadsBeforeFlow, `reloads=${reloads}`);
finishUpload(lastXhr(), 200);
await sleep(10);
check("flow: upload reaches 100% + Ready", uploadBar.value === 100 && uploadLabel.textContent === "Ready", `bar=${uploadBar.value} label=${uploadLabel.textContent}`);
check("flow: modal closes (reloads) once the upload is Ready", reloads === reloadsBeforeFlow + 1, `reloads=${reloads}`);
check("flow: pasted image uploaded exactly once", xhrInstances.length === xhrBeforeFlow + 1);
await closeNewModal();

// ---------- 3. Ctrl+Enter while the upload is still in flight ----------
await openNew();
pasteFile(imgFile);
await sleep(70);
const reloadsBeforeInflight = reloads;
const xhrBeforeInflight = xhrInstances.length;
ctrlEnterOnModal(); // starts the upload AND queues the close
await sleep(10);
check("in-flight: first Ctrl+Enter starts the upload", xhrInstances.length === xhrBeforeInflight + 1);
ctrlEnterOnModal(); // second Ctrl+Enter, upload still running
await sleep(10);
check("in-flight: second Ctrl+Enter toasts that the save is queued", toastCalls.some((t) => t.includes("Still uploading") && t.includes("will save when ready")), toastCalls.join(" | "));
check("in-flight: second Ctrl+Enter starts no second upload", xhrInstances.length === xhrBeforeInflight + 1);
check("in-flight: second Ctrl+Enter does not close the modal early", reloads === reloadsBeforeInflight, `reloads=${reloads}`);
finishUpload(lastXhr(), 200);
await sleep(10);
check("in-flight: card is still created once the upload completes", uploadLabel.textContent === "Ready" && reloads === reloadsBeforeInflight + 1, `label=${uploadLabel.textContent} reloads=${reloads}`);
check("in-flight: exactly one upload for the whole flow", xhrInstances.length === xhrBeforeInflight + 1);
await closeNewModal();

// ---------- 4. Manual Upload button: stops at Ready, Done closes ----------
await openNew();
pasteFile(imgFile);
await sleep(70);
const reloadsBeforeManual = reloads;
const xhrBeforeManual = xhrInstances.length;
fire(newSave, "click"); // the Upload button, no Ctrl+Enter
await sleep(10);
check("manual: clicking Upload starts exactly one upload", xhrInstances.length === xhrBeforeManual + 1);
finishUpload(lastXhr(), 200);
await sleep(10);
check("manual: clicked upload reaches Ready with NO reload (waits for Done)", uploadLabel.textContent === "Ready" && reloads === reloadsBeforeManual, `label=${uploadLabel.textContent} reloads=${reloads}`);
check("manual: button now reads Done", saveLabel.textContent === "Done", saveLabel.textContent);
fire(newSave, "click"); // Done
await sleep(10);
check("manual: clicking Done closes the modal", reloads === reloadsBeforeManual + 1, `reloads=${reloads}`);
check("manual: Done click uploads nothing again", xhrInstances.length === xhrBeforeManual + 1);
await closeNewModal();

// ---------- 5. Non-image file paste: same focus, same flow ----------
await openNew();
const pdfFile = { name: "report.pdf", size: 123456, lastModified: 3, type: "application/pdf" };
pasteFile(pdfFile);
await sleep(70);
check("paste-focus: pasting a PDF also focuses the Save/Done button", document.activeElement === newSave && document.activeElement !== uploadArea, `activeElement=${document.activeElement?.id ?? "null"}`);
const reloadsBeforePdf = reloads;
const xhrBeforePdf = xhrInstances.length;
ctrlEnterOnModal();
await sleep(10);
finishUpload(lastXhr(), 200);
await sleep(10);
check("paste-focus: pasted PDF uploads once and auto-closes on Ready", xhrInstances.length === xhrBeforePdf + 1 && reloads === reloadsBeforePdf + 1, `xhr=${xhrInstances.length - xhrBeforePdf} reloads=${reloads}`);
await closeNewModal();

// ---------- 6. Failed upload with a queued save: queue clears, retry works ----------
await openNew();
pasteFile(imgFile);
await sleep(70);
const reloadsBeforeFail = reloads;
const xhrBeforeFail = xhrInstances.length;
ctrlEnterOnModal();
await sleep(10);
const failedXhr = lastXhr();
failedXhr.upload.onload?.();
failedXhr.status = 500;
failedXhr.onload?.();
await sleep(10);
check("fail: HTTP 500 toasts an error and the modal stays open", toastCalls.some((t) => t.includes("Failed to upload file")) && reloads === reloadsBeforeFail, `reloads=${reloads}`);
check("fail: HTTP 500 re-enables Save for a retry", newSave.disabled === false, `disabled=${newSave.disabled}`);
// Retry with Ctrl+Enter again: fresh upload, queued close, succeeds once.
ctrlEnterOnModal();
await sleep(10);
check("fail: retry after failure starts a fresh XHR", xhrInstances.length === xhrBeforeFail + 2);
finishUpload(lastXhr(), 200);
await sleep(10);
check("fail: retry succeeds and the queued save closes the modal", uploadLabel.textContent === "Ready" && reloads === reloadsBeforeFail + 1, `label=${uploadLabel.textContent} reloads=${reloads}`);
await closeNewModal();

// ---------- 7. Paste with no modal open: modal opens, focus still on Done ----------
check("setup: modal is closed before the page-level paste", newModal.hidden === true, `hidden=${newModal.hidden}`);
const pageFile = { name: "clip.png", size: 1111, lastModified: 9, type: "image/png" };
(docListeners.paste ?? []).forEach((fn) =>
  fn({
    clipboardData: { files: [pageFile], items: [] },
    target: bodyEl,
    preventDefault() {},
    stopPropagation() {},
  }),
);
await sleep(70);
check("paste-focus: page-level paste opens the New modal with the file attached", newModal.hidden === false && uploadPane.hidden === false, `modalHidden=${newModal.hidden} uploadHidden=${uploadPane.hidden}`);
check("paste-focus: page-level paste also focuses the Save/Done button", document.activeElement === newSave && document.activeElement !== uploadArea, `activeElement=${document.activeElement?.id ?? "null"}`);
await closeNewModal();

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);








