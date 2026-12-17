

// v0.0.15 — the editor submit gate (the paste-then-save fix), in
// jsdom with the REAL Tiptap bundle:
//   1. Paste an image whose upload takes 400 ms, then submit the
//      form IMMEDIATELY: the gate must hold the submit (prevented),
//      then re-fire it once the upload lands — and the re-fired
//      submit's hidden field must contain the uploaded image.
//      (Before the gate, that first submit posted a body with no
//      image; pressing Enter first masked it by forcing a sync.)
//   2. A file over 50 MB is refused before any fetch happens.
// Run: cd frontend && npm run build && node tests/v015-editor.test.mjs
import { JSDOM } from "jsdom";
import fs from "node:fs";

let failures = 0;
const check = (name, cond, extra = "") => {
  if (cond) console.log(`ok - ${name}`);
  else { failures++; console.log(`FAIL - ${name} ${extra}`); }
};

const dom = new JSDOM(`<!doctype html><body>
<form class="composer" id="composer-form">
  <input name="author" value="bob"><input name="title" value="t">
  <div class="editor" data-editor data-upload-url="/api/uploads" data-initial-html=""></div>
  <input type="hidden" name="html" value="">
</form></body>`, { url: "http://localhost/", pretendToBeVisual: true, runScripts: "outside-only" });
const { window } = dom;
window.HTMLElement.prototype.getClientRects = () => [];
window.Range.prototype.getClientRects = () => [];
window.Range.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} });
window.Element.prototype.scrollIntoView = () => {};
const toasts = [];
window.Ad4Toast = (m) => toasts.push(m);
let fetchCalls = 0;
window.fetch = (url, opts) => {
  fetchCalls++;
  return new Promise((resolve) => setTimeout(() => resolve({
    ok: true,
    json: async () => ({ url: "/uploads/slow.png", name: "slow.png", kind: "image" }),
    text: async () => "",
  }), 400));
};
for (const k of ["document", "HTMLElement", "Element", "Node", "Event", "CustomEvent", "DOMParser", "FormData", "File", "Blob", "MutationObserver", "getComputedStyle", "requestAnimationFrame", "Selection", "Range", "Text", "DocumentFragment", "SVGElement", "HTMLDialogElement"]) {
  if (window[k] !== undefined) globalThis[k] = window[k];
}
globalThis.window = window;
try { Object.defineProperty(globalThis, "navigator", { value: window.navigator }); } catch { /* already set */ }
window.eval(fs.readFileSync("dist/editor.js", "utf8"));

const host = window.document.querySelector(".editor");
window.EUEditor.mount(host);
await new Promise((r) => setTimeout(r, 300));
const area = window.document.querySelector(".tt-content");
const form = window.document.getElementById("composer-form");
// jsdom does not implement requestSubmit (real browsers do); shim
// it with the equivalent submit event so the gate's re-fire path
// is exercised as-is.
form.requestSubmit = () => form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
const hidden = window.document.querySelector('input[name="html"]');
area.focus();

const paste = (file) => {
  const ev = new window.Event("paste", { bubbles: true, cancelable: true });
  ev.clipboardData = { files: [file], items: [{ kind: "file", type: file.type, getAsFile: () => file }], getData: () => "", setData: () => {} };
  area.dispatchEvent(ev);
};

// --- 1: paste with a slow upload, submit at once ----------------------
// The gate stops the held submit in the capture phase, so a submit
// only ever REACHES the form's own listeners once it is final —
// submits[] therefore collects exactly the submits htmx would see.
const submits = [];
form.addEventListener("submit", (e) => { submits.push({ prevented: e.defaultPrevented, html: hidden.value }); });
const png = new window.File([new Uint8Array([137, 80, 78, 71])], "slow.png", { type: "image/png" });
paste(png);
await new Promise((r) => setTimeout(r, 50)); // upload in flight, image NOT inserted yet
const firstDispatch = form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
check("submit during an in-flight upload is held by the gate", firstDispatch === false);
check("the held submit never reached the form's listeners", submits.length === 0, `submits=${submits.length}`);
await new Promise((r) => setTimeout(r, 1200)); // upload lands (400ms) + gate polls (150ms) + resubmit
check("gate re-fires the submit once the upload settles", submits.length === 1, `submits=${submits.length}`);
const last = submits[submits.length - 1];
check("the re-fired submit is not held", last && last.prevented === false);
check("the posted html contains the pasted image", !!last && last.html.includes("/uploads/slow.png"), last?.html);

// --- 2: the 50 MB guard ------------------------------------------------
fetchCalls = 0;
toasts.length = 0;
const big = new window.File([new Uint8Array(51 * 1024 * 1024)], "huge.zip", { type: "application/zip" });
paste(big);
await new Promise((r) => setTimeout(r, 200));
check("a >50MB file is never fetched", fetchCalls === 0, `fetchCalls=${fetchCalls}`);
check("the refusal toast names the 50 MB limit", toasts.some((t) => t.includes("50 MB")), JSON.stringify(toasts));

console.log(failures === 0 ? "v015-editor: all passed" : `${failures} failure(s)`);
process.exit(failures ? 1 : 0);








