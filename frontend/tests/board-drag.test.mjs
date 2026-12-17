

// Headless reproduction for the v0.0.6 board-drag bug (two sequential
// drags): Lock reported that after cloning a few posts, the FIRST drag
// re-order works and updates the list visually, but a SECOND drag does
// NOT work. This harness runs the REAL initBoardDrag + reloadBoard out
// of frontend/src/app.ts (extracted and transpiled with esbuild, the
// same pattern as the flyout harnesses) against a jsdom document, with
// a stubbed fetch that plays the server (move applies the reorder,
// list re-renders the board), and performs two full drag sequences
// (mousedown on the grip -> dragstart -> dragover -> drop) on the
// CURRENT nodes each time — the second drag targets nodes created by
// the first drag's reload, exactly like a real browser.
//
// Run: node frontend/tests/board-drag.test.mjs
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { transformSync } from "esbuild";
import vm from "node:vm";

const src = readFileSync(new URL("../src/app.ts", import.meta.url), "utf8");
// v0.0.44 harness repair: the extracted helpers now resolve UI text
// through the i18n catalog (t("ui.…")). The sandbox supplies the same
// function the bundle uses, backed by the real catalog's English
// values (this harness's page is en), with {name} interpolation.
const catalog = JSON.parse(readFileSync(new URL("../../i18n/catalog.json", import.meta.url), "utf8"));
function t(key, args) {
  let s = catalog[key]?.en ?? key;
  if (args) for (const [k, v] of Object.entries(args)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

function extract(startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  if (start < 0) throw new Error(`marker not found: ${startMarker}`);
  const end = endMarker ? src.indexOf(endMarker, start) : src.length;
  if (end < 0) throw new Error(`end marker not found: ${endMarker}`);
  return src.slice(start, end);
}

const helpers = extract("const $ = ", "window.Ad4Toast = toast;");
const boardFns = extract(
  "function boardViewFromPage()",
  "// Manage page: Expand all / Collapse all",
);

const js = transformSync(`${helpers}\nwindow.Ad4Toast = toast;\n${boardFns}`, {
  loader: "ts",
}).code;

// ---- fake server -------------------------------------------------------
// p1 is PINNED (data-pinned="1"); p2/p3 are not. The server applies
// the move to the displayed list and re-sorts pinned first — so a
// cross-boundary move is a silent no-op server-side, which is why
// the client must refuse it with a toast instead (v0.0.6 §7).
let order = ["p1", "p2", "p3"];
let moveCalls = [];
const PINNED = new Set(["p1"]);
function renderList() {
  return order
    .map(
      (id) =>
        `<details class="post single-line" id="post-${id}" data-post-id="${id}"${PINNED.has(id) ? ' data-pinned="1"' : ""}><summary><span class="post-drag" title="Drag to re-order this post">⠿</span><strong class="post-title">Post ${id}</strong></summary><div class="post-body">body ${id}</div></details>`,
    )
    .join("\n");
}
async function fakeFetch(url, opts = {}) {
  const move = url.match(/^\/panels\/board\/posts\/([^/]+)\/move$/);
  if (move && opts.method === "POST") {
    const id = decodeURIComponent(move[1]);
    const { before } = JSON.parse(opts.body);
    moveCalls.push({ id, before });
    order = order.filter((x) => x !== id);
    const idx = before ? order.indexOf(before) : order.length;
    order.splice(idx < 0 ? order.length : idx, 0, id);
    return { ok: true, text: async () => "" };
  }
  if (url.startsWith("/panels/board/list")) {
    return { ok: true, text: async () => renderList() };
  }
  throw new Error(`unexpected fetch ${url}`);
}

// ---- jsdom page --------------------------------------------------------
const dom = new JSDOM(
  `<!DOCTYPE html><html><head></head><body class="nav-top">
   <div id="toasts"></div>
   <button data-board-single aria-pressed="true"></button>
   <select data-board-size><option selected>10</option></select>
   <select data-board-sort><option selected>newest</option></select>
   <div id="board-list">${renderList()}</div>
   </body></html>`,
  { url: "http://localhost/board", runScripts: "outside-only" },
);
const { window } = dom;
// jsdom returns all-zero rects; the drop handler divides by the
// target's height, so give every post a real rect: 87px tall on a
// 100px pitch (the real .post margin-bottom gap), positioned by its
// index in the list — a drop at clientY=10 is then "above the
// midpoint" -> before the target, and clientY=95 lands in the gap
// between the first and second post.
window.Element.prototype.getBoundingClientRect = function () {
  let top = 0;
  if (this.hasAttribute?.("data-post-id")) {
    const list = this.closest?.("#board-list");
    const posts = list ? [...list.querySelectorAll("[data-post-id]")] : [];
    top = Math.max(0, posts.indexOf(this)) * 100;
  }
  return { top, left: 0, bottom: top + 87, right: 100, width: 100, height: 87, x: 0, y: top, toJSON() { return {}; } };
};
const sandbox = {
  window,
  document: window.document,
  fetch: fakeFetch,
  setTimeout,
  clearTimeout,
  console,
  URL,
  // v0.0.24 harness repair: the board drop handler now names the
  // posts in its confirm dialog and looks rows up with
  // CSS.escape (a browser global jsdom does not provide). The
  // polyfill follows the CSSOM serialisation for identifier
  // characters — ids here are server-generated, so this is the
  // identity for them and an escape for anything else.
  CSS: window.CSS ?? {
    escape: (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`),
  },
  // v0.0.40 harness repair: the board move handler now surfaces
  // the response's undo token via undoFromResponse (defined in
  // app.ts AFTER this harness's extract window). The fake server
  // sends no token, so the stub returns null and the handler
  // falls back to its plain "Post moved" toast — the behaviour
  // this suite was written against. (Undo surfacing itself is
  // covered by undo-matrix + undo-sweep-browser.)
  undoFromResponse: () => null,
  t,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(js, sandbox);
sandbox.initBoardDrag();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function makeDataTransfer() {
  const data = {};
  return {
    data,
    setData(k, v) { data[k] = v; },
    getData(k) { return data[k] || ""; },
    effectAllowed: "move",
    dropEffect: "move",
  };
}
function dispatch(el, type, init = {}) {
  const ev = new window.Event(type, { bubbles: true, cancelable: true });
  Object.assign(ev, init);
  el.dispatchEvent(ev);
  return ev;
}
function dragEvent(el, type, dt, clientY = 10) {
  const ev = new window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, "dataTransfer", { value: dt });
  Object.defineProperty(ev, "clientY", { value: clientY });
  el.dispatchEvent(ev);
  return ev;
}
async function dragPost(dragId, targetId) {
  const doc = window.document;
  const post = doc.querySelector(`[data-post-id="${dragId}"]`);
  const target = doc.querySelector(`[data-post-id="${targetId}"]`);
  if (!post || !target) throw new Error(`missing post ${dragId} or target ${targetId}`);
  const handle = post.querySelector(".post-drag");
  dispatch(handle, "mousedown");
  const dt = makeDataTransfer();
  dragEvent(post, "dragstart", dt);
  dragEvent(target, "dragover", dt);
  dragEvent(target, "drop", dt);
  dispatch(post, "dragend");
  // The drop handler awaits two fetches (move, then list reload).
  for (let i = 0; i < 10; i++) await sleep(10);
  return { post, target };
}
function domOrder() {
  return [...window.document.querySelectorAll("#board-list [data-post-id]")].map(
    (el) => el.dataset.postId,
  );
}

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

// Drag 1: p3 onto p1 — CROSS-GROUP (p3 unpinned, p1 pinned): the
// drop must be refused with a toast and NO move POST, because the
// server would silently un-do it (pinned posts re-sort to the top).
// This is the v0.0.6 §7 reproduction: before the fix the move was
// posted, returned 200, and the displayed order did not change.
await dragPost("p3", "p1");
check("cross-boundary drop posts NO move", moveCalls.length === 0, `moves=${moveCalls.length}`);
check("cross-boundary drop leaves the order alone", order.join(",") === "p1,p2,p3", `order=${order}`);
check(
  "cross-boundary drop toasts the reason",
  window.document.getElementById("toasts").textContent.includes("Pinned posts always stay at the top"),
  `toasts=${window.document.getElementById("toasts").textContent}`,
);

// Drag 2: p3 onto p2 (same unpinned group) -> [p1, p3, p2]
await dragPost("p3", "p2");
check("drag 2 moves the post (server order)", order.join(",") === "p1,p3,p2", `order=${order}`);
check("drag 2 updates the list visually (DOM order)", domOrder().join(",") === "p1,p3,p2", `dom=${domOrder()}`);
check("drag 2 issued exactly one move", moveCalls.length === 1, `moves=${moveCalls.length}`);

// Drag 3: p2 (a node created by drag 2's reload) onto p3 -> [p1, p2, p3]
// — the second drag on reloaded nodes, the original report.
await dragPost("p2", "p3");
check("drag 3 moves the post", order.join(",") === "p1,p2,p3", `order=${order}`);
check("drag 3 issued a second move", moveCalls.length === 2, `moves=${moveCalls.length}`);

// Drag 4: p3 onto p2 again — a third sequential drag on reloaded nodes.
await dragPost("p3", "p2");
check("drag 4 moves the post", order.join(",") === "p1,p3,p2", `order=${order}`);
check("drag 4 issued a third move", moveCalls.length === 3, `moves=${moveCalls.length}`);

// Gap drop (v0.0.6 §7 follow-up): the pointer is in the margin gap
// between posts, so the event target is #board-list itself, not a
// post — the drop must still land, above the post below the gap.
// Order is [p1,p3,p2] (tops 0/100/200); clientY=95 is the gap
// between p1 and p3, so the drop resolves to p3 and moves p2
// before it -> [p1,p2,p3].
{
  const doc = window.document;
  const post = doc.querySelector('[data-post-id="p2"]');
  const list = doc.getElementById("board-list");
  const dt = makeDataTransfer();
  dispatch(post.querySelector(".post-drag"), "mousedown");
  dragEvent(post, "dragstart", dt);
  // dragenter is canceled (the fix: without it Chrome stops
  // dispatching dragover on a fast drag across a gap/new post).
  const enter = dragEvent(list, "dragenter", dt, 95);
  check("dragenter on the gap is canceled", enter.defaultPrevented, `defaultPrevented=${enter.defaultPrevented}`);
  const over = dragEvent(list, "dragover", dt, 95);
  check("dragover on the gap is canceled", over.defaultPrevented, `defaultPrevented=${over.defaultPrevented}`);
  dragEvent(list, "drop", dt, 95);
  dispatch(post, "dragend");
  for (let i = 0; i < 10; i++) await sleep(10);
  check("gap drop issues a move", moveCalls.length === 4, `moves=${moveCalls.length}`);
  check("gap drop moves p2 before p3", moveCalls[3]?.id === "p2" && moveCalls[3]?.before === "p3", JSON.stringify(moveCalls[3]));
  check("gap drop reorders the server order", order.join(",") === "p1,p2,p3", `order=${order}`);
}

console.log(failures === 0 ? "board-drag: all passed" : `board-drag: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);








