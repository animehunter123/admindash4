

// Headless test for the CopyPasta upload flow (v0.0.6 §upload).
//
// No jsdom, no browser: the built dist/copypasta.js is loaded in
// Node with a small hand-rolled DOM stub, a fake XMLHttpRequest,
// and synthetic events — the same pattern as
// copypasta-keys.test.mjs.
//
// Run from the repo root, after building the frontend:
//   cd frontend && npm run build && node tests/copypasta-upload.test.mjs
//
// What it proves (the v0.0.5 bug, reproduced first — see the
// "before" counts in the v0.0.6 report):
//   1. Progress completion: a progress event stuck at 87% is
//      followed by upload.onload (bytes out) → the bar reads
//      100%; xhr.onload (server answer) → the label reads "Ready"
//      and the Save button becomes "Done" — with NO page reload
//      yet. Before the fix nothing ever wrote 100% (the only
//      writer was onprogress, which often never fires a
//      loaded === total event), so the bar froze below 100% and
//      the label stayed "Uploading…" until the reload.
//   2. Small files: zero progress events at all → upload.onload
//      + onload still reach 100% + "Ready" (before: stuck at 0%).
//   3. Ctrl+Enter while the upload is in flight → toast
//      "Still uploading… — will save when ready", no reload yet,
//      no second upload — and the save is QUEUED: finishing the
//      upload reloads the page (v0.0.7 §1; v0.0.6 toasted and
//      abandoned the save).
//   4. Ctrl+Enter once Ready → closes the modal (reload) exactly
//      once, with no second XHR — for a manual upload AND for a
//      Ctrl+V pasted image (both funnel through saveNew). A
//      manual Upload click with no Ctrl+Enter still stops at
//      Ready with no reload until Done / Ctrl+Enter is pressed.
//   5. A failed upload (HTTP 500) resets the bar, re-enables
//      Save, and a retry starts a fresh XHR.
//   6. Ctrl+Enter in the text editor still saves the note exactly
//      once (the modal-level handler must not double-fire with
//      the textarea's own handler), and Alt+1/Alt+2 tab switching
//      still works.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUNDLE = join(ROOT, "..", "dist", "copypasta.js");

// ---------- minimal DOM stub (copypasta-keys.test.mjs pattern) ----------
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
  activeElement: null,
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
const fileInput = getEl("cp-new-file");
const tabText = getEl("cp-tab-text");
const tabUpload = getEl("cp-tab-upload");
const textPane = getEl("cp-new-text-pane");
const uploadPane = getEl("cp-new-upload-pane");
const uploadProgress = getEl("cp-upload-progress");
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
const fireProgress = (x, loaded, total) =>
  x.upload.onprogress?.({ lengthComputable: true, loaded, total });
const finishUpload = (x, status = 200) => {
  x.upload.onload?.();
  x.status = status;
  x.onload?.();
};

async function openNew() {
  await pressDoc("n");
  check("setup: 'n' opens the New Item modal", newModal.hidden === false, `hidden=${newModal.hidden}`);
}
async function switchToUploadTab() {
  fire(tabUpload, "click");
  await sleep(10);
}
function pickFakeFile(name = "report.pdf", size = 123456, type = "application/pdf") {
  const f = { name, size, lastModified: 1, type };
  fileInput.files = [f];
  fire(fileInput, "change");
  return f;
}
async function closeNewModal() {
  // Esc; if the discard prompt appears (unsaved draft), confirm it.
  await pressDoc("Escape");
  if (discardModal.hidden === false) {
    fire(discardConfirm, "click");
    await sleep(10);
  }
}

// ---------- 1-4. Manual upload: progress to 100% + Ready + Ctrl+Enter ----------
await openNew();
await switchToUploadTab();
check("upload: upload pane shows after Alt-free tab click", uploadPane.hidden === false && textPane.hidden === true);
pickFakeFile();
check("upload: Save enabled once a file is chosen", newSave.disabled === false, `disabled=${newSave.disabled}`);
const reloadsBefore = reloads;
fire(newSave, "click");
await sleep(10);
check("upload: Save starts exactly one XHR to /api/copypasta/files", xhrInstances.length === 1 && lastXhr().method === "POST" && lastXhr().url === "/api/copypasta/files", `${xhrInstances.length} XHRs`);
check("upload: progress row appears at 0%", uploadProgress.hidden === false && uploadBar.value === 0, `hidden=${uploadProgress.hidden} value=${uploadBar.value}`);

// The progress events stop short of 100% (the reported stall).
fireProgress(lastXhr(), 87, 100);
check("upload: progress event updates the bar to 87%", uploadBar.value === 87 && uploadPct.textContent === "87%", `bar=${uploadBar.value} pct=${uploadPct.textContent}`);
check("upload: label still Uploading… mid-flight", uploadLabel.textContent === "Uploading…", uploadLabel.textContent);

// Ctrl+Enter WHILE uploading: toast, no reload, no second XHR.
fire(newModal, "keydown", { key: "Enter", ctrlKey: true, target: getEl("cp-upload-area") });
await sleep(10);
check("upload: Ctrl+Enter while uploading toasts 'Still uploading…'", toastCalls.some((t) => t.includes("Still uploading")), toastCalls.join(" | "));
check("upload: Ctrl+Enter while uploading does not reload", reloads === reloadsBefore, `reloads=${reloads}`);
check("upload: Ctrl+Enter while uploading starts no second XHR", xhrInstances.length === 1);

// The bytes finish: upload.onload is the 100% signal — no
// progress event with loaded === total ever fired.
lastXhr().upload.onload?.();
check("upload: upload.onload sets the bar to 100% with no 100% progress event", uploadBar.value === 100 && uploadPct.textContent === "100%", `bar=${uploadBar.value} pct=${uploadPct.textContent}`);

// The server answers: label flips to Ready — and the queued
// Ctrl+Enter save fires, closing the modal (reload) exactly once.
// v0.0.7 §1: the save is no longer abandoned, it waits for Ready.
lastXhr().status = 200;
lastXhr().onload?.();
await sleep(10);
check("upload: onload 200 shows Ready at 100%", uploadBar.value === 100 && uploadPct.textContent === "100%" && uploadLabel.textContent === "Ready", `bar=${uploadBar.value} pct=${uploadPct.textContent} label=${uploadLabel.textContent}`);
check("upload: Save becomes Done once Ready (no re-upload on click)", newSave.disabled === false && saveLabel.textContent === "Done", `disabled=${newSave.disabled} label=${saveLabel.textContent}`);
check("upload: queued Ctrl+Enter save reloads on completion (no second Ctrl+Enter needed)", reloads === reloadsBefore + 1, `reloads=${reloads}`);
check("upload: queued save uploads exactly once", xhrInstances.length === 1);
await closeNewModal();

// ---------- 4b. Manual Upload click: stops at Ready, no auto-close ----------
await openNew();
await switchToUploadTab();
pickFakeFile("manual.pdf", 777, "application/pdf");
const reloadsBeforeManual = reloads;
const xhrBeforeManual = xhrInstances.length;
fire(newSave, "click");
await sleep(10);
check("upload: manual click starts exactly one upload", xhrInstances.length === xhrBeforeManual + 1);
finishUpload(lastXhr(), 200);
await sleep(10);
check("upload: manual click reaches Ready with NO reload (waits for Done)", uploadLabel.textContent === "Ready" && reloads === reloadsBeforeManual, `label=${uploadLabel.textContent} reloads=${reloads}`);
// Ctrl+Enter once Ready closes the modal (reload), uploading nothing again.
fire(newModal, "keydown", { key: "Enter", ctrlKey: true, target: getEl("cp-upload-area") });
await sleep(10);
check("upload: Ctrl+Enter once Ready reloads the page", reloads === reloadsBeforeManual + 1, `reloads=${reloads}`);
check("upload: Ctrl+Enter once Ready starts no second XHR", xhrInstances.length === xhrBeforeManual + 1);
await closeNewModal();

// ---------- 5. Small file: zero progress events ----------
await openNew();
await switchToUploadTab();
pickFakeFile("tiny.txt", 12, "text/plain");
fire(newSave, "click");
await sleep(10);
const x2 = lastXhr();
check("upload: small file starts an upload with no progress events yet", x2.sent === true && uploadBar.value === 0, `bar=${uploadBar.value}`);
finishUpload(x2, 200);
await sleep(10);
check("upload: small file reaches 100% + Ready with no progress events at all", uploadBar.value === 100 && uploadLabel.textContent === "Ready", `bar=${uploadBar.value} label=${uploadLabel.textContent}`);
await closeNewModal();
check("upload: Esc after Ready closes the modal outright (no discard prompt)", newModal.hidden === true, `hidden=${newModal.hidden}`);

// ---------- 6. Failed upload resets and retries ----------
await openNew();
await switchToUploadTab();
pickFakeFile("boom.bin", 999, "application/octet-stream");
fire(newSave, "click");
await sleep(10);
const x3 = lastXhr();
const xhrCountBeforeRetry = xhrInstances.length;
fireProgress(x3, 50, 100);
x3.status = 500;
x3.onload?.();
await sleep(10);
check("upload: HTTP 500 toasts an error and resets the bar", toastCalls.some((t) => t.includes("Failed to upload file")) && uploadBar.value === 0 && uploadLabel.textContent === "Uploading…", `bar=${uploadBar.value} label=${uploadLabel.textContent}`);
check("upload: HTTP 500 re-enables Save for a retry", newSave.disabled === false, `disabled=${newSave.disabled}`);
fire(newSave, "click");
await sleep(10);
check("upload: retry after failure starts a fresh XHR", xhrInstances.length === xhrCountBeforeRetry + 1);
finishUpload(lastXhr(), 200);
await sleep(10);
check("upload: retry succeeds to Ready", uploadLabel.textContent === "Ready");
await closeNewModal();

// ---------- 7. Ctrl+V pasted image: same path as the manual button ----------
await openNew();
const imgFile = { name: "shot.png", size: 54321, lastModified: 7, type: "image/png" };
fire(newModal, "paste", {
  clipboardData: { files: [imgFile], items: [] },
  target: newContent,
});
await sleep(10);
check("upload: pasting an image opens the upload pane with the file attached", uploadPane.hidden === false && newSave.disabled === false, `uploadHidden=${uploadPane.hidden} disabled=${newSave.disabled}`);
const reloadsBeforePaste = reloads;
const xhrBeforePaste = xhrInstances.length;
fire(newModal, "keydown", { key: "Enter", ctrlKey: true, target: getEl("cp-upload-area") });
await sleep(10);
check("upload: Ctrl+Enter on a pasted image starts the upload", xhrInstances.length === xhrBeforePaste + 1);
check("upload: Ctrl+Enter on a pasted image does not reload before the upload finishes", reloads === reloadsBeforePaste, `reloads=${reloads}`);
finishUpload(lastXhr(), 200);
await sleep(10);
check("upload: pasted image reaches Ready", uploadLabel.textContent === "Ready");
check("upload: pasted image auto-closes (reloads) once Ready — no second Ctrl+Enter needed", reloads === reloadsBeforePaste + 1, `reloads=${reloads}`);
check("upload: pasted image uploaded exactly once", xhrInstances.length === xhrBeforePaste + 1);
await closeNewModal();

// ---------- 8. Text note Ctrl+Enter: exactly one save, no double-fire ----------
await openNew();
newContent.value = "hello upload test";
const noteFetchesBefore = fetchCalls.filter((c) => c.url === "/copypasta/notes").length;
const reloadsBeforeNote = reloads;
// Simulate real-browser bubbling: the textarea handler runs,
// then the event bubbles to the modal handler. Both must not
// save — the modal handler skips the textarea target.
const ctrlEnter = { key: "Enter", ctrlKey: true, target: newContent };
(newContent._listeners.keydown ?? []).forEach((fn) => fn({ ...ctrlEnter, preventDefault() {}, stopPropagation() {} }));
(newModal._listeners.keydown ?? []).forEach((fn) => fn({ ...ctrlEnter, preventDefault() {}, stopPropagation() {} }));
await sleep(50);
const noteFetches = fetchCalls.filter((c) => c.url === "/copypasta/notes").length - noteFetchesBefore;
check("upload: Ctrl+Enter in the editor saves the note exactly once", noteFetches === 1, `${noteFetches} POSTs`);
check("upload: Ctrl+Enter in the editor reloads after save", reloads === reloadsBeforeNote + 1, `reloads=${reloads}`);
await closeNewModal();

// ---------- 9. Alt+1 / Alt+2 tabs still work ----------
await openNew();
await pressDoc("2", { altKey: true });
check("upload: Alt+2 switches to the Upload tab", uploadPane.hidden === false, `hidden=${uploadPane.hidden}`);
await pressDoc("1", { altKey: true });
check("upload: Alt+1 switches back to the Text Note tab", textPane.hidden === false && uploadPane.hidden === true, `textHidden=${textPane.hidden} uploadHidden=${uploadPane.hidden}`);
await closeNewModal();

// ---------- 10. Esc while uploading: the modal stays open ----------
await openNew();
await switchToUploadTab();
pickFakeFile("slow.bin", 1000, "application/octet-stream");
fire(newSave, "click");
await sleep(10);
await pressDoc("Escape");
check("upload: Esc while uploading keeps the modal open", newModal.hidden === false, `hidden=${newModal.hidden}`);
check("upload: Esc while uploading toasts to wait", toastCalls.some((t) => t.includes("wait for the upload to finish")), toastCalls.join(" | "));
finishUpload(lastXhr(), 200);
await sleep(10);
await closeNewModal();

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);








