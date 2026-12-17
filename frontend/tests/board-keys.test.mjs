

// Headless test for the v0.0.6 Message Board keyboard flow (§6):
//   `n` opens the New Post composer (when not typing, no dialog),
//   Tab order in the composer is Author -> Title -> message field
//   -> Save (the Tiptap toolbar buttons are tabindex=-1),
//   Ctrl/Cmd+Enter from Author, Title or the message field saves,
//   Alt+T enters the toolbar deliberately.
//
// Method: jsdom + the REAL board-keys keydown handler out of
// frontend/src/app.ts (transpiled with esbuild, same pattern as the
// flyout harnesses), with a fixture composer. The toolbar's
// tabindex=-1 is set by editor.ts at mount (Tiptap cannot run in
// jsdom), so the fixture renders the toolbar as mounted and the
// harness asserts the mounted state + the Alt+T entry; a source
// guard pins the `b.tabIndex = -1` line in editor.ts.
//
// Run: node frontend/tests/board-keys.test.mjs
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { transformSync } from "esbuild";
import vm from "node:vm";

const appSrc = readFileSync(new URL("../src/app.ts", import.meta.url), "utf8");
const editorSrc = readFileSync(new URL("../src/editor.ts", import.meta.url), "utf8");

function extract(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  if (start < 0) throw new Error(`marker not found: ${startMarker}`);
  const end = endMarker ? src.indexOf(endMarker, start) : src.length;
  if (end < 0) throw new Error(`end marker not found: ${endMarker}`);
  return src.slice(start, end);
}

// anyDialogOpen + its DIALOG_IDS/dialog helpers (small span).
const helpers = extract(appSrc, "const DIALOG_IDS", "function anyDialogOpen");
const anyDialog = extract(appSrc, "function anyDialogOpen", "// ------------------------------------------------------------------\n// Dirty-modal guard");
const keysHandler = extract(
  appSrc,
  "// Message Board composer keys (v0.0.6 §6).",
  "// ------------------------------------------------------------------\n// Sidebar refresh after a node mutation",
);
const js = transformSync(`${helpers}\n${anyDialog}\n${keysHandler}`, { loader: "ts" }).code;

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

function makePage({ copypasta = false } = {}) {
  const dom = new JSDOM(
    `<!DOCTYPE html><html><head></head><body${copypasta ? ' data-page="copypasta"' : ""}>
     <div id="board">
       <button class="btn primary small" hx-get="/panels/board/compose" hx-target="#composer" id="new-post">+ New post</button>
       <div id="composer"><form method="post" action="/panels/board/posts">
         <label>Author <input name="author" placeholder="Your name"></label>
         <input name="title" placeholder="Title">
         <div class="tt-bar"><button type="button" tabindex="-1">B</button><button type="button" tabindex="-1">I</button><button type="button" tabindex="-1">Link</button></div>
         <div data-editor><div class="tt-content" contenteditable="true">hello</div></div>
         <input type="hidden" name="html" value="">
         <div class="actions"><button class="btn primary" type="submit" id="save">Save</button><button class="btn" type="button">Cancel</button></div>
       </form></div>
       <div id="board-list"></div>
     </div>
     </body></html>`,
    { url: "http://localhost/board", runScripts: "outside-only" },
  );
  const { window } = dom;
  const sandbox = {
    window,
    document: window.document,
    setTimeout,
    clearTimeout,
    console,
    URL,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(js, sandbox);
  return { window, sandbox };
}

function keydown(window, key, opts = {}) {
  const ev = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts });
  // Dispatch on the focused element (bubbles to the document
  // handler); dispatching on document too would fire it twice.
  (window.document.activeElement || window.document.body).dispatchEvent(ev);
  return ev;
}

// Source guard: the toolbar buttons are tabindex=-1 in editor.ts.
check("editor.ts sets toolbar buttons tabindex=-1", /b\.tabIndex = -1;/.test(editorSrc));
check("editor.ts documents the Alt+T / roving-toolbar rule", /Alt\+T/.test(editorSrc));

{
  const { window } = makePage();
  const doc = window.document;
  let newClicked = 0;
  doc.getElementById("new-post").addEventListener("click", () => newClicked++);
  // `n` with nothing focused opens the composer.
  keydown(window, "n");
  check("n opens the New Post composer", newClicked === 1, `clicks=${newClicked}`);
  // `n` while typing in the Author field does nothing.
  doc.querySelector('input[name="author"]').focus();
  keydown(window, "n");
  check("n while typing does nothing", newClicked === 1, `clicks=${newClicked}`);
  // `n` with modifiers does nothing.
  doc.body.focus();
  keydown(window, "n", { ctrlKey: true });
  check("Ctrl+n does nothing", newClicked === 1, `clicks=${newClicked}`);
}

{
  // `n` on the CopyPasta page is CopyPasta's own key, not the board's.
  const { window } = makePage({ copypasta: true });
  let newClicked = 0;
  window.document.getElementById("new-post").addEventListener("click", () => newClicked++);
  keydown(window, "n");
  check("n on the CopyPasta page does nothing", newClicked === 0, `clicks=${newClicked}`);
}

{
  // Ctrl+Enter saves from Author, Title and the message field.
  const { window } = makePage();
  const doc = window.document;
  let submits = 0;
  const form = doc.querySelector("#composer form");
  form.requestSubmit = () => submits++;
  for (const [name, sel] of [["Author", 'input[name="author"]'], ["Title", 'input[name="title"]'], ["message", ".tt-content"]]) {
    const el = doc.querySelector(sel);
    el.focus();
    keydown(window, "Enter", { ctrlKey: true });
    check(`Ctrl+Enter in ${name} submits the form`, submits === 1, `submits=${submits}`);
    submits = 0;
  }
  // Plain Enter in Title does NOT submit (it is not Ctrl+Enter).
  doc.querySelector('input[name="title"]').focus();
  keydown(window, "Enter");
  check("plain Enter in Title does not submit", submits === 0, `submits=${submits}`);
}

{
  // Tab order: Author -> Title -> message -> Save, toolbar skipped.
  // (jsdom reports tabIndex -1 for a contenteditable host, while a
  // real browser treats editing hosts as tabbable — so assert DOM
  // order + that the toolbar buttons are the ONLY tabindex=-1
  // elements, which is what actually decides the order.)
  const { window } = makePage();
  const doc = window.document;
  const focusables = [...doc.querySelectorAll("#composer input, #composer [contenteditable], #composer button")]
    // Toolbar buttons are tabindex=-1 and skipped; a contenteditable
    // host reports tabIndex -1 in jsdom but is tabbable in a real
    // browser, so it stays in the order.
    .filter((el) => el.type !== "hidden" && (el.tabIndex !== -1 || el.hasAttribute("contenteditable")))
    .map((el) => el.name || el.id || el.className || el.textContent.trim());
  check(
    "tab order is Author, Title, message, Save, Cancel (no toolbar buttons)",
    JSON.stringify(focusables) === JSON.stringify(["author", "title", "tt-content", "save", "btn"]),
    `order=${JSON.stringify(focusables)}`,
  );
  const explicitNeg = [...doc.querySelectorAll("#composer [tabindex='-1']")];
  check(
    "only the toolbar buttons are tabindex=-1",
    explicitNeg.length === 3 && explicitNeg.every((b) => b.closest(".tt-bar")),
    `count=${explicitNeg.length}`,
  );
}

{
  // Alt+T enters the toolbar: first button becomes tabbable + focused.
  const { window } = makePage();
  const doc = window.document;
  doc.querySelector('input[name="title"]').focus();
  keydown(window, "t", { altKey: true });
  const first = doc.querySelector(".tt-bar button");
  check("Alt+T focuses the first toolbar button", doc.activeElement === first, `active=${doc.activeElement?.textContent}`);
  check("Alt+T makes that button tabbable", first.tabIndex === 0, `tabIndex=${first.tabIndex}`);
}

console.log(failures === 0 ? "board-keys: all passed" : `board-keys: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);








