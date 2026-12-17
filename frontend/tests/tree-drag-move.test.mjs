

// Tree drag-and-drop (§13, v0.0.27): the Trees editor had Move
// up/down/add buttons but no drag. This harness runs the REAL
// initTreeDrag out of frontend/src/pages/manage.ts (extracted and
// transpiled with esbuild, the same pattern as board-drag.test.mjs)
// against a jsdom document, with a stubbed fetch that plays the
// server — including the REAL model::place semantics (the no-op
// check against the pre-removal position, so a down-by-one place
// is swallowed) — and asserts the landing indicator, the confirm
// modal, the new order, and that cancelling leaves the order alone.
//
// The tree is: Alpha, Beta (folder: Beta One, Beta Two), Gamma.
// Rows are 30px tall on a 34px pitch in document order, so a
// clientY picks a row and a fraction of it (the real code measures
// against the visible div.row, not the li, whose box covers the
// whole subtree for a folder).
//
// Run: node frontend/tests/tree-drag-move.test.mjs
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { transformSync } from "esbuild";
import vm from "node:vm";

const src = readFileSync(new URL("../src/pages/manage.ts", import.meta.url), "utf8");

function extract(startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  if (start < 0) throw new Error(`marker not found: ${startMarker}`);
  const end = endMarker ? src.indexOf(endMarker, start) : src.length;
  if (end < 0) throw new Error(`end marker not found: ${endMarker}`);
  return src.slice(start, end);
}

const js = transformSync(
  [
    extract("interface ManageWindow {", "function showToast"),
    extract("function showToast", "function formErrorSlot"),
    extract("const FLASH_MS = 5000;", "function flashTargetFor"),
    extract("// §13 (v0.0.27) — Drag a tree row to move it", "// §4 — Floating Save / Revert bar"),
  ].join("\n"),
  { loader: "ts" },
).code;

// ---- fake server -------------------------------------------------------
// Nodes: { id, title, children: [] }. The fake place() mirrors
// backend/src/model.rs place() exactly: the no-op check compares
// the index against the PRE-removal position, then the node is
// removed and inserted at min(index, len) of the POST-removal list.
let model = freshModel();
function freshModel() {
  return [
    { id: "alpha", title: "Alpha", children: [] },
    { id: "beta", title: "Beta", children: [
      { id: "beta1", title: "Beta One", children: [] },
      { id: "beta2", title: "Beta Two", children: [] },
    ] },
    { id: "gamma", title: "Gamma", children: [] },
  ];
}
function find(list, id) {
  for (const n of list) {
    if (n.id === id) return n;
    const c = find(n.children, id);
    if (c) return c;
  }
  return null;
}
function removeFrom(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return list.splice(i, 1)[0];
    const r = removeFrom(list[i].children, id);
    if (r) return r;
  }
  return null;
}
function siblingsOf(list, id) {
  // The array that directly contains id (top level or a folder).
  for (const n of list) {
    if (n.children.some((c) => c.id === id)) return n.children;
    const s = siblingsOf(n.children, id);
    if (s) return s;
  }
  return list.some((n) => n.id === id) ? list : null;
}
function place(id, parentId, index) {
  const sibs = siblingsOf(model, id);
  const srcIdx = sibs.findIndex((n) => n.id === id);
  const destList = parentId ? find(model, parentId).children : model;
  const sameParent = parentId === (parentIdOf(model, id));
  if (sameParent && (srcIdx === index || srcIdx + 1 === index)) return "noop"; // the place() trap
  const node = removeFrom(model, id);
  destList.splice(Math.min(index, destList.length), 0, node);
  return "moved";
}
function parentIdOf(list, id) {
  for (const n of list) {
    if (n.children.some((c) => c.id === id)) return n.id;
    const p = parentIdOf(n.children, id);
    if (p) return p;
  }
  return null;
}
function shift(id, delta) {
  const sibs = siblingsOf(model, id);
  const i = sibs.findIndex((n) => n.id === id);
  const to = i + delta;
  if (to >= 0 && to < sibs.length) [sibs[i], sibs[to]] = [sibs[to], sibs[i]];
}
function renderNode(n) {
  const kids = n.children.length
    ? `<details class="subtree"><summary>${n.children.length} child item(s)</summary><ul class="tree">${n.children.map(renderNode).join("")}</ul></details>`
    : "";
  return `<li data-id="${n.id}"><div class="row"><span class="title">${n.title}</span><span class="actions"><button>↑</button><button>↓</button></span></div>${kids}</li>`;
}
function renderTree() {
  return `<div id="tree"><ul class="tree">${model.map(renderNode).join("")}</ul></div>`;
}

let fetchCalls = [];
async function fakeFetch(url, opts = {}) {
  const m = url.match(/^\/admin\/nodes\/([^/]+)\/(place|down)(\?tree=.*)?$/);
  if (!m) throw new Error(`unexpected fetch ${url}`);
  const id = decodeURIComponent(m[1]);
  const verb = m[2];
  if (verb === "place") {
    const body = new URLSearchParams(opts.body);
    const parent = body.get("parent") || null;
    const index = Number(body.get("index"));
    fetchCalls.push({ verb, id, parent, index, query: m[3] || "" });
    place(id, parent, index);
  } else {
    fetchCalls.push({ verb, id, query: m[3] || "" });
    shift(id, 1);
  }
  return { ok: true, text: async () => renderTree() };
}

// ---- jsdom page --------------------------------------------------------
// The confirm modal is stubbed: EUConfirm records the call and
// answers with `confirmAnswer` (flipped per test).
let confirmCalls = [];
let confirmAnswer = true;
const dom = new JSDOM(
  `<!DOCTYPE html><html><head></head><body><div id="toasts"></div>${renderTree()}</body></html>`,
  { url: "http://localhost/manage/trees?tree=admin", runScripts: "outside-only" },
);
const { window } = dom;
window.EUConfirm = async (title, message, okLabel) => {
  confirmCalls.push({ title, message, okLabel });
  return confirmAnswer;
};
// Rows are 30px tall on a 34px pitch, in document order: the stub
// gives every li and its div.row the same top (the row's top), so
// the code's "visible row" measurement and the gap rule both work.
window.Element.prototype.getBoundingClientRect = function () {
  const li = this.matches?.("li[data-id]") ? this : this.closest?.("li[data-id]");
  if (!li) return { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON() { return {}; } };
  const rows = [...window.document.querySelectorAll("#tree li[data-id]")];
  const top = rows.indexOf(li) * 34;
  const height = this.matches?.("div.row") ? 30 : 30;
  return { top, left: 0, bottom: top + height, right: 100, width: 100, height, x: 0, y: top, toJSON() { return {}; } };
};
// v0.0.44 harness repair: the extracted manage.ts code resolves
// UI text through the i18n catalog; the sandbox supplies t()
// backed by the real catalog's English values (this harness's
// pages are en), with {name} interpolation.
const __catalog = JSON.parse(readFileSync(new URL("../../i18n/catalog.json", import.meta.url), "utf8"));
function __t(key, args) {
  let v = __catalog[key]?.en ?? key;
  if (args) for (const [k, val] of Object.entries(args)) v = v.replaceAll(`{${k}}`, String(val));
  return v;
}
const sandbox = {
  window,
  document: window.document,
  fetch: fakeFetch,
  t: __t,
  setTimeout,
  clearTimeout,
  console,
  URL,
  URLSearchParams,
  location: window.location,
  sessionStorage: window.sessionStorage,
  CSS: window.CSS ?? {
    escape: (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`),
  },
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(js, sandbox);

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
function rowEl(id) {
  return window.document.querySelector(`#tree li[data-id="${id}"] > div.row`);
}
function rowTop(id) {
  return rowEl(id).getBoundingClientRect().top;
}
function domOrder() {
  return [...window.document.querySelectorAll("#tree li[data-id]")].map((el) => el.dataset.id);
}
function reset() {
  model = freshModel();
  fetchCalls = [];
  confirmCalls = [];
  confirmAnswer = true;
  window.document.getElementById("tree").outerHTML = renderTree();
  // The fresh markup has no grips until the code re-decorates (it
  // does so on htmx:afterSwap); fire one to mimic the swap.
  window.document.getElementById("tree").dispatchEvent(new window.Event("htmx:afterSwap", { bubbles: true }));
}
async function dragRow(srcId, clientY, targetEl) {
  const doc = window.document;
  const src = doc.querySelector(`#tree li[data-id="${srcId}"]`);
  const grip = src.querySelector(".tree-drag");
  if (!grip) throw new Error(`no grip on ${srcId} (decorate did not run?)`);
  dispatch(grip, "mousedown");
  const dt = makeDataTransfer();
  dragEvent(src, "dragstart", dt);
  const target = targetEl ?? doc.getElementById("tree");
  dragEvent(target, "dragenter", dt, clientY);
  dragEvent(target, "dragover", dt, clientY);
  return { dt, target };
}
async function finishDrag(dt, target, clientY = 10) {
  // The drop carries the pointer's clientY in a real browser; the
  // helper must pass it through (the default 10 would re-resolve
  // the slot at the top of the list and silently change the drop).
  dragEvent(target, "drop", dt, clientY);
  dispatch(window.document.querySelector("#tree li[data-id]") ?? window.document.body, "dragend");
  for (let i = 0; i < 20; i++) await sleep(10);
}

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

// The grips exist: decorate ran at load.
check("grips injected on every row", [...window.document.querySelectorAll("#tree .tree-drag")].length === 5,
  `grips=${window.document.querySelectorAll("#tree .tree-drag").length}`);

// 1. Landing indicator + confirm + move before a row.
// Drag Gamma (top 136) onto Alpha's top (clientY 5, frac 0.17).
{
  reset();
  const { dt, target } = await dragRow("gamma", rowTop("alpha") + 5, rowEl("alpha"));
  check("1 landing line shows above Alpha", (rowEl("alpha").style.boxShadow || "") === "0 -3px 0 0 var(--accent)",
    `shadow=${rowEl("alpha").style.boxShadow}`);
  await finishDrag(dt, target, rowTop("alpha") + 5);
  check("1 confirm asks about moving Gamma above Alpha",
    confirmCalls.length === 1 && confirmCalls[0].title === "Move item?"
      && confirmCalls[0].message.includes("Gamma") && confirmCalls[0].message.includes("above"),
    JSON.stringify(confirmCalls));
  check("1 place posts parent='' index=0 (keeps ?tree=admin)",
    fetchCalls.length === 1 && fetchCalls[0].verb === "place" && fetchCalls[0].parent === null
      && fetchCalls[0].index === 0 && fetchCalls[0].query === "?tree=admin",
    JSON.stringify(fetchCalls));
  check("1 new order is Gamma first", domOrder().join(",") === "gamma,alpha,beta,beta1,beta2",
    `dom=${domOrder()}`);
  check("1 moved row is flashed", rowEl("gamma").classList.contains("row-changed"),
    `class=${rowEl("gamma").className}`);
}

// 2. Cancelling the confirm leaves the order unchanged.
// Drag Gamma onto Beta's bottom (clientY = Beta top + 25, frac 0.83 -> after Beta).
{
  reset();
  confirmAnswer = false;
  const { dt, target } = await dragRow("gamma", rowTop("beta") + 25, rowEl("beta"));
  check("2 landing line shows below Beta", (rowEl("beta").style.boxShadow || "") === "0 3px 0 0 var(--accent)",
    `shadow=${rowEl("beta").style.boxShadow}`);
  await finishDrag(dt, target, rowTop("beta") + 25);
  check("2 confirm was asked", confirmCalls.length === 1, `confirms=${confirmCalls.length}`);
  check("2 cancel posts nothing", fetchCalls.length === 0, `fetches=${fetchCalls.length}`);
  check("2 order unchanged after cancel", domOrder().join(",") === "alpha,beta,beta1,beta2,gamma",
    `dom=${domOrder()}`);
}

// 3. Into a folder: the middle band of a folder row.
// Drag Gamma onto Beta's middle (clientY = Beta top + 15, frac 0.5).
{
  reset();
  const { dt, target } = await dragRow("gamma", rowTop("beta") + 15, rowEl("beta"));
  check("3 folder row is outlined (into)", (rowEl("beta").style.outline || "").startsWith("2px solid"),
    `outline=${rowEl("beta").style.outline}`);
  await finishDrag(dt, target, rowTop("beta") + 15);
  check("3 confirm names the folder",
    confirmCalls.length === 1 && confirmCalls[0].message.includes("into") && confirmCalls[0].message.includes("Beta"),
    JSON.stringify(confirmCalls));
  check("3 place posts parent=beta (append)",
    fetchCalls.length === 1 && fetchCalls[0].verb === "place" && fetchCalls[0].parent === "beta",
    JSON.stringify(fetchCalls));
  check("3 Gamma is now Beta's child", domOrder().join(",") === "alpha,beta,beta1,beta2,gamma",
    `dom=${domOrder()}`);
  const beta = window.document.querySelector('#tree li[data-id="beta"]');
  check("3 Beta's folder is opened so the move is visible",
    beta.querySelector("details.subtree").open === true, `open=${beta.querySelector("details.subtree").open}`);
  const gammaParent = window.document.querySelector('#tree li[data-id="gamma"]').parentElement.closest("li[data-id]");
  check("3 Gamma's parent in the DOM is Beta", gammaParent?.dataset.id === "beta",
    `parent=${gammaParent?.dataset.id}`);
}

// 4. Down-by-one goes through /down, not /place (the place() trap:
// a place with index = src + 1 is swallowed as a no-op by the
// server's pre-removal check). Drag Alpha below Beta.
{
  reset();
  const { dt, target } = await dragRow("alpha", rowTop("beta") + 25, rowEl("beta"));
  await finishDrag(dt, target, rowTop("beta") + 25);
  check("4 down-by-one posts /down, not /place",
    fetchCalls.length === 1 && fetchCalls[0].verb === "down" && fetchCalls[0].id === "alpha",
    JSON.stringify(fetchCalls));
  check("4 order is Beta (+children), Alpha, Gamma", domOrder().join(",") === "beta,beta1,beta2,alpha,gamma",
    `dom=${domOrder()}`);
}

// 5. A drop onto its own child is refused: no indicator, no
// confirm, no fetch. Drag Beta onto Beta One.
{
  reset();
  const { dt, target } = await dragRow("beta", rowTop("beta1") + 5, rowEl("beta1"));
  const anyIndicator = [...window.document.querySelectorAll("#tree div.row")]
    .some((r) => r.style.boxShadow || r.style.outline);
  check("5 no landing indicator on a descendant drop", !anyIndicator, "an indicator was drawn");
  await finishDrag(dt, target, rowTop("beta1") + 5);
  check("5 no confirm for a descendant drop", confirmCalls.length === 0, `confirms=${confirmCalls.length}`);
  check("5 no fetch for a descendant drop", fetchCalls.length === 0, `fetches=${fetchCalls.length}`);
  check("5 order unchanged", domOrder().join(",") === "alpha,beta,beta1,beta2,gamma", `dom=${domOrder()}`);
}

// 6. Gap drop: the pointer between Alpha's row (bottom 30) and
// Beta's top (34) belongs to Beta, above it. Drag Gamma there.
{
  reset();
  const { dt, target } = await dragRow("gamma", 32, window.document.getElementById("tree"));
  check("6 gap shows the line above Beta", (rowEl("beta").style.boxShadow || "") === "0 -3px 0 0 var(--accent)",
    `shadow=${rowEl("beta").style.boxShadow}`);
  await finishDrag(dt, target, 32);
  check("6 gap drop lands Gamma before Beta", domOrder().join(",") === "alpha,gamma,beta,beta1,beta2",
    `dom=${domOrder()}`);
}

console.log(failures === 0 ? "tree-drag-move: all passed" : `tree-drag-move: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);




