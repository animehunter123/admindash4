

// Headless test for CopyPasta live updates / SSE (v0.0.6 §live).
//
// No jsdom, no browser: the built dist/copypasta.js is loaded in
// Node with a small hand-rolled DOM stub (parent/children tracking,
// so in-place card surgery is observable), a fake EventSource, and
// synthetic events — the same pattern as copypasta-keys.test.mjs.
//
// Run from the repo root, after building the frontend:
//   cd frontend && npm run build && node tests/copypasta-sse.test.mjs
//
// What it proves:
//   1. The page opens exactly one EventSource to
//      /api/copypasta/events; open → "Live updates on" badge,
//      error → "Live updates off" badge, silently (no toast).
//   2. In-place apply, no reload: created → a new card appears
//      in sort order (favourites first, newest first) with a
//      "New card: <title>" toast; updated → that card is replaced
//      in place; deleted → it is removed; favorite / protect →
//      that card's classes (and its star/lock buttons) update.
//   3. Dedupe: an event echoing the local user's own mutation
//      (marked via __cpLive.markLocal) is not applied twice.
//   4. `c` after a live update: a note that arrived via SSE is
//      visible to resolveCopyTarget — pressing 'c' copies it.
//   5. Resync: deleted-all / an update for an unknown card / a
//      reconnect (second open) each re-fetch GET /copypasta once
//      and swap the list; a malformed message is ignored.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const BUNDLE = join(ROOT, "..", "dist", "copypasta.js");

// ---------- minimal DOM stub with parent/children tracking ----------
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
    _set: s,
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
    _parent: null,
    _listeners: listeners,
    classList: makeClassList(),
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    removeEventListener() {},
    append(...nodes) {
      for (const n of nodes) {
        n._parent = el;
        el.children.push(n);
      }
    },
    appendChild(n) {
      n._parent = el;
      el.children.push(n);
      return n;
    },
    after(node) {
      node._parent = el._parent;
      if (el._parent) {
        const i = el._parent.children.indexOf(el);
        el._parent.children.splice(i + 1, 0, node);
      }
    },
    remove() {
      if (el._parent) {
        const i = el._parent.children.indexOf(el);
        if (i >= 0) el._parent.children.splice(i, 1);
        el._parent = null;
      }
    },
    replaceWith(node) {
      if (el._parent) {
        const i = el._parent.children.indexOf(el);
        if (i >= 0) {
          el._parent.children[i] = node;
          node._parent = el._parent;
        }
        el._parent = null;
      }
    },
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

// A server-rendered card, with the sub-elements the favourite /
// protect appliers query for (star button + icon, lock button +
// icon, head for the FAVORITE line, foot for the protected tag).
function makeCard(id, kind, createdAt, favorite = false) {
  const el = makeEl(id);
  el.dataset = { cpId: id, cpKind: kind, cpCreated: createdAt, cpTitle: id, cpLang: "", cpFilename: kind === "file" ? `${id}.png` : "" };
  el.classList.add("cp-item");
  if (favorite) el.classList.add("favorite-card");
  const icon = makeEl("");
  icon.textContent = favorite ? "star" : "star_border";
  const favBtn = makeEl("");
  favBtn.querySelector = (sel) => (sel === ".material-symbols-rounded" ? icon : null);
  if (favorite) favBtn.classList.add("is-favorite");
  const lockIcon = makeEl("");
  lockIcon.textContent = "lock_open";
  const protectBtn = makeEl("");
  protectBtn.querySelector = (sel) => (sel === ".material-symbols-rounded" ? lockIcon : null);
  const head = makeEl("");
  const foot = makeEl("");
  el._favBtn = favBtn;
  el._favIcon = icon;
  el._protectBtn = protectBtn;
  el._lockIcon = lockIcon;
  el._head = head;
  el._foot = foot;
  el._favLine = null;
  if (favorite) {
    const line = makeEl("");
    line.remove = () => {
      el._favLine = null;
    };
    el._favLine = line;
  }
  head.after = (node) => {
    el._favLine = node;
    node.remove = () => {
      el._favLine = null;
    };
  };
  el.querySelector = (sel) => {
    if (sel === "[data-cp-fav]") return favBtn;
    if (sel === "[data-cp-protect]") return protectBtn;
    if (sel === ".cp-head") return head;
    if (sel === ".cp-foot") return foot;
    if (sel === ":scope > .cp-fav-line") return el._favLine;
    if (sel === ".cp-protected-tag") return el._protTag ?? null;
    return null;
  };
  el.closest = (sel) => (sel === ".cp-item" ? el : null);
  return el;
}

const byId = {};
const getEl = (id) => (byId[id] ??= makeEl(id));

const listChildren = [];
const listEl = getEl("cp-list");
listEl.children = listChildren;
listEl.querySelectorAll = (sel) => {
  if (sel === ".cp-item") return listChildren.filter((c) => c.classList.contains("cp-item"));
  if (sel === ".cp-preview") return [];
  return [];
};
listEl.querySelector = (sel) => {
  const m = sel.match(/\.cp-item\[data-cp-id="([^"]+)"\]/);
  if (m) return listChildren.find((c) => c.dataset.cpId === m[1]) ?? null;
  return null; // this stub page shows no protect buttons in the list
};
listEl.append = (node) => {
  node._parent = listEl;
  listChildren.push(node);
};
listEl.insertBefore = (node, ref) => {
  node._parent = listEl;
  const i = listChildren.indexOf(ref);
  if (i >= 0) listChildren.splice(i, 0, node);
  else listChildren.push(node);
};

const bodyEl = makeEl("body");
bodyEl.dataset = {};

const docListeners = {};
const windowListeners = {};
globalThis.window = globalThis;
globalThis.addEventListener = (type, fn) => {
  (windowListeners[type] ??= []).push(fn);
};
// Fake MutationObserver: the test drives body-class mutations by hand.
const moInstances = [];
globalThis.MutationObserver = class {
  constructor(cb) {
    this.cb = cb;
    this.observed = [];
    moInstances.push(this);
  }
  observe(target, opts) {
    this.observed.push([target, opts]);
  }
  disconnect() {}
};

// The live top bar is switchable: null in left mode (it rides in a
// <template>, which querySelector cannot see into), an element with
// an offsetHeight in top mode.
let topbarEl = null;
globalThis.document = {
  getElementById: (id) => (byId[id] ??= makeEl(id)),
  querySelector: (sel) => (sel === ".topbar" ? topbarEl : null),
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
globalThis.location = { origin: "http://localhost:9999", reload: () => { reloads++; } };
globalThis.URL.createObjectURL = () => "blob:fake";
globalThis.URL.revokeObjectURL = () => {};

let clipboardText = null;
Object.defineProperty(globalThis, "navigator", {
  value: { clipboard: { writeText: async (t) => { clipboardText = t; } } },
  configurable: true,
});

const toastCalls = [];
globalThis.Ad4Toast = (msg) => toastCalls.push(msg);

// Fake EventSource: the test drives open / message / error by hand.
const esInstances = [];
globalThis.EventSource = class {
  constructor(url) {
    this.url = url;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.closed = false;
    esInstances.push(this);
  }
  close() {
    this.closed = true;
  }
};

globalThis.DOMParser = class {
  parseFromString() {
    return { getElementById: (id) => (id === "cp-list" ? { innerHTML: "<p>fresh-list</p>" } : null) };
  }
};

const fetchCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  fetchCalls.push({ url, method: opts.method || "GET" });
  const json = (obj) => ({
    ok: true,
    status: 200,
    headers: { get: (n) => (n.toLowerCase() === "content-type" ? "application/json" : null) },
    json: async () => obj,
    text: async () => "<html>fresh</html>",
  });
  if (url === "/api/copypasta/disk") {
    return json({ totalSize: 0, totalItems: 0, expiredItems: 0, diskSpace: { free_human: "10 GB", mount: "/" } });
  }
  if (url === "/api/copypasta/clean-expired") return json({ removed: 0 });
  if (url === "/copypasta") return json({});
  const m = url.match(/^\/api\/copypasta\/([^/]+)\/content$/);
  if (m) return json({ id: m[1], title: m[1], content: `content-of-${m[1]}` });
  return json({});
};

// ---------- seed: a newer file + an older note (server order) ----------
const file1 = makeCard("file-1", "file", "2026-11-23T11:00:00Z");
const noteOld = makeCard("note-old", "note", "2026-11-20T10:00:00Z");
// Never updated or deleted below, so the favourite / protect
// sections can assert on its real button + FAVORITE-line state
// (note-old is replaced by a live-built card in §4, which the
// stub cannot query inside — its button state is unobservable).
const noteKeep = makeCard("note-keep", "note", "2026-11-19T10:00:00Z");
for (const c of [file1, noteOld, noteKeep]) {
  c._parent = listEl;
  listChildren.push(c);
}

// ---------- load the built bundle ----------
const code = readFileSync(BUNDLE, "utf8");
eval(code);

const live = globalThis.__cpLive;
if (!live || typeof live.applyEvent !== "function") {
  console.error("FAIL: built bundle does not expose __cpLive.applyEvent");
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
const es = () => esInstances[0];
const emit = async (ev) => {
  es().onmessage?.({ data: JSON.stringify(ev) });
  await sleep(50);
};
const emitRaw = async (data) => {
  es().onmessage?.({ data });
  await sleep(50);
};
const cardById = (id) => listChildren.find((c) => c.dataset.cpId === id) ?? null;
const contentFetches = (id) => fetchCalls.filter((c) => c.url === `/api/copypasta/${id}/content`).length;
const resyncFetches = () => fetchCalls.filter((c) => c.url === "/copypasta" && c.method === "GET").length;
const liveBadge = getEl("cp-live-badge");

// ---------- 1. Connect + badge ----------
check("live: exactly one EventSource opened to /api/copypasta/events", esInstances.length === 1 && es().url === "/api/copypasta/events", `${esInstances.length} streams, url=${esInstances[0]?.url}`);
es().onopen?.();
check("live: open flips the badge to 'Live updates on'", liveBadge.textContent === "Live updates on", liveBadge.textContent);

// ---------- 2. Created note → card in order + toast + `c` sees it ----------
await emit({ type: "created", id: "live-1", title: "Live note", kind: "note", created_at: "2026-11-23T12:00:00Z" });
const liveCard = cardById("live-1");
check("live: created note appears as a card in the list", liveCard !== null);
check("live: created note carries kind/created/title for `c` ordering", liveCard?.dataset.cpKind === "note" && liveCard?.dataset.cpCreated === "2026-11-23T12:00:00Z" && liveCard?.dataset.cpTitle === "Live note", JSON.stringify(liveCard?.dataset));
check("live: created note sorts before the older cards (newest first)", listChildren[0] === liveCard, `first=${listChildren[0]?.dataset.cpId}`);
check("live: created note's preview is fetched once from the content endpoint", contentFetches("live-1") === 1, `${contentFetches("live-1")} fetches`);
check("live: created note toasts 'New card: Live note'", toastCalls.some((t) => t === "New card: Live note"), toastCalls.join(" | "));
check("live: no reload for a live create", reloads === 0, `reloads=${reloads}`);

clipboardText = null;
await press("c");
check("live: `c` after the update copies the live note (newest text card)", clipboardText === "content-of-live-1", `clipboard=${clipboardText}`);

// ---------- 3. Created file (image) → card, no content fetch ----------
const contentBefore = fetchCalls.length;
await emit({ type: "created", id: "img-1", title: "photo.png", kind: "file", filename: "photo.png", created_at: "2026-11-23T12:30:00Z" });
const imgCard = cardById("img-1");
check("live: created file appears as a file card", imgCard !== null && imgCard.dataset.cpKind === "file" && imgCard.dataset.cpFilename === "photo.png");
check("live: created file sorts first (newest)", listChildren[0] === imgCard, `first=${listChildren[0]?.dataset.cpId}`);
check("live: created file fetches no note content", contentFetches("img-1") === 0 && fetchCalls.length === contentBefore, `fetches=${fetchCalls.length - contentBefore}`);

// ---------- 4. Updated → same card replaced in place ----------
// (the old element object leaves the list; the id stays)
const oldNoteEl = cardById("note-old");
await emit({ type: "updated", id: "note-old", title: "Renamed note", kind: "note", favorite: false, protected: false });
const newNoteEl = cardById("note-old");
check("live: updated card keeps its id in the list", newNoteEl !== null);
check("live: updated card is a new element with the new title (replaced in place)", newNoteEl !== oldNoteEl && newNoteEl?.dataset.cpTitle === "Renamed note", `same=${newNoteEl === oldNoteEl} title=${newNoteEl?.dataset.cpTitle}`);
check("live: updated card does not duplicate the list", listChildren.filter((c) => c.dataset.cpId === "note-old").length === 1);

// ---------- 5. Deleted → card removed ----------
await emit({ type: "deleted", id: "file-1", title: "file-1" });
check("live: deleted card leaves the list", cardById("file-1") === null);
check("live: other cards survive a delete", cardById("live-1") !== null && cardById("note-old") !== null);

// ---------- 6. Favourite toggle on a server card ----------
await emit({ type: "favorite", id: "note-keep", favorite: true });
check("live: favorite event adds favorite-card to the card", cardById("note-keep").classList.contains("favorite-card"));
check("live: favorite event fills the star button", noteKeep._favBtn.classList.contains("is-favorite") && noteKeep._favIcon.innerHTML.includes("#star"), `icon=${noteKeep._favIcon.textContent}`);
check("live: favorite event adds the FAVORITE line", noteKeep._favLine !== null);
await emit({ type: "favorite", id: "note-keep", favorite: false });
check("live: unfavorite event removes favorite-card + the FAVORITE line", !cardById("note-keep").classList.contains("favorite-card") && noteKeep._favLine === null && noteKeep._favIcon.innerHTML.includes("#star"));

// Dedupe: our own favourite, echoed back, must not double-apply.
live.markLocal("favorite", "note-keep");
await emit({ type: "favorite", id: "note-keep", favorite: true });
check("live: own favourite echo is deduped (card stays unfavourited)", !cardById("note-keep").classList.contains("favorite-card"));

// ---------- 7. Protect toggle on a server card ----------
await emit({ type: "protect", id: "note-keep", protected: true });
check("live: protect event adds protected-card + filled lock", cardById("note-keep").classList.contains("protected-card") && noteKeep._protectBtn.classList.contains("is-protected") && noteKeep._lockIcon.innerHTML.includes("#lock"));
await emit({ type: "protect", id: "note-keep", protected: false });
check("live: unprotect event removes protected-card", !cardById("note-keep").classList.contains("protected-card"));

// ---------- 8. Created echo dedupe ----------
live.markLocal("created", "echo-1");
const toastsBefore = toastCalls.length;
await emit({ type: "created", id: "echo-1", title: "Echo", kind: "note", created_at: "2026-11-23T13:00:00Z" });
check("live: own created echo adds no card", cardById("echo-1") === null);
check("live: own created echo toasts nothing", toastCalls.length === toastsBefore);

// ---------- 9. Malformed message is ignored ----------
await emitRaw("not json{{{");
check("live: malformed message is ignored silently", toastCalls.length === toastsBefore && cardById("echo-1") === null);

// ---------- 10. Update for an unknown card → resync ----------
const resyncBefore = resyncFetches();
await emit({ type: "updated", id: "ghost-1", title: "Ghost", kind: "note" });
check("live: update for an unknown card re-fetches the list once", resyncFetches() === resyncBefore + 1, `${resyncFetches() - resyncBefore} fetches`);

// ---------- 11. Deleted-all → resync; reconnect → resync; error → silent badge ----------
await emit({ type: "deleted-all" });
check("live: deleted-all re-fetches the list and swaps it in", resyncFetches() === resyncBefore + 2 && listEl.innerHTML === "<p>fresh-list</p>", `resyncs=${resyncFetches() - resyncBefore} innerHTML=${listEl.innerHTML}`);
const toastsBeforeErr = toastCalls.length;
es().onerror?.();
check("live: stream error flips the badge off silently (no toast)", liveBadge.textContent === "Live updates off" && toastCalls.length === toastsBeforeErr, `badge=${liveBadge.textContent} toasts=${toastCalls.length - toastsBeforeErr}`);
const resyncBeforeReconnect = resyncFetches();
es().onopen?.();
await sleep(50);
check("live: reconnect (second open) re-fetches the list once to resync", resyncFetches() === resyncBeforeReconnect + 1, `${resyncFetches() - resyncBeforeReconnect} fetches`);
check("live: reconnect flips the badge back on", liveBadge.textContent === "Live updates on", liveBadge.textContent);

// ---------- 12. Sticky subnav offset (v0.0.6 §subnav) ----------
// No live top bar in this stub (left mode) — the subnav must pin
// to the top instead of keeping its CSS `top: 52px`.
const subnavEl = getEl("cp-subnav");
check("subnav: no live top bar → subnav top is 8px on load", subnavEl.style.top === "8px", `top=${subnavEl.style.top}`);

// Top mode: a live bar 60px tall → 68px, via the resize listener.
topbarEl = { offsetHeight: 60 };
(windowListeners.resize ?? []).forEach((fn) => fn());
check("subnav: live top bar → subnav sits under it (bar + 8px)", subnavEl.style.top === "68px", `top=${subnavEl.style.top}`);

// A body-class mutation that is NOT a class change must not
// re-run placeSubnav (the observer filters on attributeName).
subnavEl.style.top = "999px";
moInstances[0].cb([{ attributeName: "style" }]);
check("subnav: non-class body mutation leaves the inline top alone", subnavEl.style.top === "999px", `top=${subnavEl.style.top}`);

// Live top→left switch: the bar is stashed (querySelector sees
// nothing) and the body class flips — the observer re-runs
// placeSubnav, clearing the stale 68px/999px inline value.
topbarEl = null;
moInstances[0].cb([{ attributeName: "class" }]);
check("subnav: live switch to left clears the stale inline top back to 8px", subnavEl.style.top === "8px", `top=${subnavEl.style.top}`);
check(
  "subnav: a MutationObserver watches the body class for mode switches",
  moInstances.length === 1 &&
    moInstances[0].observed.length === 1 &&
    moInstances[0].observed[0][0] === bodyEl &&
    moInstances[0].observed[0][1].attributeFilter.includes("class"),
  JSON.stringify(moInstances[0]?.observed),
);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);








