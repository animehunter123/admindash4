

// Headless test for the v0.0.7 left-nav brand two-liner, Manage
// table hover and 5-second change flash
// (frontend/src/pages/manage.ts + frontend/src/app.ts flashChanged,
// frontend/src/styles/app.css + panels.css).
//
// Run from the repo root (no build needed, it reads the source):
//   node frontend/tests/manage-flash.test.mjs
//
// What it proves:
//   1. Save a setting (site form) -> its section carries the
//      .row-changed flash class; the removal timer is 5000 ms; once
//      it fires the class is gone.
//   2. Save a shortcut row -> the <tr> (not the whole section)
//      carries the flash.
//   3. A failed save (400) flashes nothing and stashes nothing.
//   4. Re-flashing an element restarts the 5s: the old removal
//      timer is cleared, exactly one flash timer is pending.
//   5. The flash survives the post-save reload: the save stashes
//      its key in sessionStorage; a fresh load restores the flash
//      on the fresh row/section for the time still left of its 5s,
//      and the stash is consumed (a second load does not re-flash).
//   6. Theme pick success flashes the Site settings section.
//   7. The hover rule is present in the built CSS for Manage table
//      rows (table.history) in both themes: the rule uses
//      var(--hover), and --hover is defined per theme (light
//      #eaf0fe pale blue, dark #202638 dark slate-blue) — the same
//      token the Link tree hovers with.
//   8. The flash CSS is one 5s animation (.row-changed, keyframes
//      starting from the hover blue deepened with accent), and the
//      old 2.6s tree-only `.flash` / `tree-flash` is gone.
//   9. Source guards: app.ts exposes one flash (Ad4FlashChanged,
//      FLASH_MS = 5000) and revealTreeNode uses it; the left-nav
//      two-line brand rule exists and the collapsed-rail head rule
//      is intact.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { transformSync } from "esbuild";

const ROOT = dirname(fileURLToPath(import.meta.url));
const MANAGE_SRC = readFileSync(join(ROOT, "..", "src", "pages", "manage.ts"), "utf8");
const MANAGE_CODE = transformSync(MANAGE_SRC.replace(/^import \{ t \} from "\.\.\/i18n";$/m, ""), { loader: "ts" }).code;
// v0.0.44 harness repair: the source under test now resolves UI text
// through the i18n catalog (import { t } from "…/i18n"). The vm
// sandbox cannot run ES imports, so the import line is stripped
// from the transformed code and the sandbox supplies t() backed by
// the real catalog's English values (these harnesses run en pages),
// with {name} interpolation — the same contract as src/i18n.ts.
const __catalog = JSON.parse(readFileSync(new URL("../../i18n/catalog.json", import.meta.url), "utf8"));
function __t(key, args) {
  let s = __catalog[key]?.en ?? key;
  if (args) for (const [k, v] of Object.entries(args)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

const APP_SRC = readFileSync(join(ROOT, "..", "src", "app.ts"), "utf8");
const APP_CSS = readFileSync(join(ROOT, "..", "src", "styles", "app.css"), "utf8");
const PANELS_CSS = readFileSync(join(ROOT, "..", "src", "styles", "panels.css"), "utf8");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- minimal fake DOM ----------------------------------------------
// Same shape as manage-save.test.mjs, extended: style objects,
// closest() / querySelector(All) with tag / .class / #id /
// [attr] / [attr="v"] parts and descendant chains, so the flash
// target resolution (closest("tr") / closest("section...")) and
// the reload restore (querySelectorAll("#users table.history tr"))
// can be exercised.
class ClassList {
  constructor() { this.s = new Set(); }
  add(c) { this.s.add(c); }
  remove(c) { this.s.delete(c); }
  contains(c) { return this.s.has(c); }
  toggle(c, force) {
    if (force === undefined) this.s.has(c) ? this.s.delete(c) : this.s.add(c);
    else force ? this.s.add(c) : this.s.delete(c);
  }
}

function parsePart(part) {
  // tag, #id, .class, [attr], [attr="v"] — in any combination.
  const m = /^(?:([a-zA-Z][\w-]*))?(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(part);
  if (!m) return null;
  return { tag: m[1] ?? null, id: m[2] ?? null, cls: m[3] ?? null, attr: m[4] ?? null, val: m[5] ?? null };
}

function matchesPart(el, part) {
  if (!el || el.nodeType !== 1) return false;
  const p = parsePart(part);
  if (!p) return false;
  if (p.tag && el.tagName.toLowerCase() !== p.tag.toLowerCase()) return false;
  if (p.id && el.id !== p.id) return false;
  if (p.cls && !el.classList.contains(p.cls)) return false;
  if (p.attr) {
    const v = el.getAttribute(p.attr);
    if (v === null) return false;
    if (p.val !== null && v !== p.val) return false;
  }
  return true;
}

function matchesSelector(el, sel) {
  if (sel.startsWith(":scope > ")) {
    const part = sel.slice(":scope > ".length);
    return el.parentNode !== null && matchesPart(el, part) && el.parentNode === el.__scopeParent;
  }
  const parts = sel.split(" ");
  let cur = el;
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (i === parts.length - 1) {
      // v0.0.57: the subject (rightmost part) must match the
      // element ITSELF. The old code walked ancestors for every
      // part, so every descendant of a dirty-tracked form matched
      // "form[data-manage-dirty]" too — the theme picker's fake
      // input landed in trackedForms and snapshotForm crashed on
      // its missing .elements. Ancestor-walking is only for the
      // earlier parts (the "section form" half of a chain).
      if (!matchesPart(cur, parts[i])) return false;
    } else {
      let found = false;
      while (cur) {
        if (matchesPart(cur, parts[i])) { found = true; break; }
        cur = cur.parentNode;
      }
      if (!found) return false;
    }
    if (i > 0) cur = cur.parentNode;
  }
  return true;
}

class El {
  constructor(tag, id = "") {
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.children = [];
    this.childNodes = this.children;
    this.parentNode = null;
    this.dataset = {};
    this.attrs = {};
    this.classList = new ClassList();
    this.listeners = {};
    this.value = "";
    this.disabled = false;
    this.hidden = false;
    this.offsetWidth = 100;
    this.style = {
      _props: {},
      setProperty(k, v) { this._props[k] = v; },
      removeProperty(k) { delete this._props[k]; },
      getPropertyValue(k) { return this._props[k] ?? ""; },
    };
  }
  get textContent() {
    return this.children.map((c) => c.textContent ?? "").join("");
  }
  set textContent(v) {
    this.children = [{ nodeType: 3, textContent: v, parentNode: this }];
    this.childNodes = this.children;
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  dispatch(type, ev = {}) {
    for (const fn of this.listeners[type] ?? []) fn({ ...ev, target: this });
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  closest(sel) {
    let n = this;
    while (n) {
      if (matchesPart(n, sel)) return n;
      n = n.parentNode;
    }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (el) => {
      for (const c of el.children ?? []) {
        if (c.nodeType !== 1) continue;
        if (matchesSelector(c, sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) {
    if (sel.startsWith(":scope > ")) {
      const part = sel.slice(":scope > ".length);
      return this.children.find((c) => c.nodeType === 1 && matchesPart(c, part)) ?? null;
    }
    return this.querySelectorAll(sel)[0] ?? null;
  }
  contains(el) {
    if (!el) return false;
    if (el === this) return true;
    return this.children.some((c) => c.nodeType === 1 && c.contains(el));
  }
  focus() {}
  blur() {}
  scrollIntoView() {}
}

function el(tag, id, text) {
  const e = new El(tag, id);
  if (text !== undefined) e.textContent = text;
  return e;
}

class FakeInput extends El {
  constructor({ name, type = "text", value = "", checked = false }) {
    super("input");
    this.name = name;
    this.type = type;
    this.value = value;
    this.defaultValue = value;
    this.checked = checked;
    this.defaultChecked = checked;
  }
}

const DATASET_TO_ATTR = {
  manageFetch: "data-manage-fetch",
  manageLabel: "data-manage-label",
  manageDirty: "data-manage-dirty",
  manageOk: "data-manage-ok",
  manageNavigate: "data-manage-navigate",
};

class FakeForm extends El {
  constructor(id, dataset, action) {
    super("form", id);
    this.dataset = { ...dataset };
    for (const [k, v] of Object.entries(this.dataset)) {
      if (DATASET_TO_ATTR[k]) this.attrs[DATASET_TO_ATTR[k]] = v;
    }
    this.action = action;
    this.elements = [];
    this.errorSlot = el("p", "");
    this.errorSlot.hidden = true;
  }
  addField(input) {
    input.parentNode = this;
    this.elements.push(input);
    return input;
  }
  querySelector(sel) {
    if (sel === ".manage-form-error") return this.errorSlot;
    if (sel === 'input[name="key"]') return this.elements.find((e) => e.name === "key") ?? null;
    if (sel === "#theme-picker") return this.elements.find((e) => e.id === "theme-picker") ?? null;
    return null;
  }
  querySelectorAll(sel) {
    if (sel === ".field-error") return this.elements.filter((e) => e.classList.contains("field-error"));
    if (sel === 'input[type="radio"][name="navbar_position"]') {
      return this.elements.filter((e) => e.name === "navbar_position");
    }
    return [];
  }
  reset() {
    for (const e of this.elements) {
      e.value = e.defaultValue;
      e.checked = e.defaultChecked;
    }
  }
}

function createSessionStore() {
  const data = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

// ---- load manage.ts into a fresh fake page -------------------------
function loadManage({ sessionStore = createSessionStore() } = {}) {
  const toasts = [];
  const fetchCalls = [];
  const timers = [];
  const confirmCalls = [];
  let timerSeq = 0;
  let reloadCalls = 0;
  let fetchImpl = async (url) => ({ ok: true, status: 200, url, text: async () => "" });

  const body = el("body");

  // section#manage-site > form#manage-site-form (site settings).
  const siteSection = el("section", "manage-site");
  siteSection.classList.add("manage-section");
  const siteForm = new FakeForm(
    "manage-site-form",
    { manageFetch: "1", manageLabel: "Site settings", manageDirty: "1" },
    "/admin/site",
  );
  const siteTitle = siteForm.addField(new FakeInput({ name: "site_title", value: "admindash4" }));
  siteSection.appendChild(siteForm);
  body.appendChild(siteSection);

  // section#manage-help > table.history > tr > td > form#sc-toggle-theme.
  const helpSection = el("section", "manage-help");
  helpSection.classList.add("manage-section");
  const table = el("table");
  table.classList.add("history");
  const scRow = el("tr");
  const scCell = el("td");
  const scForm = new FakeForm(
    "sc-toggle-theme",
    { manageFetch: "1", manageLabel: "Shortcut", manageDirty: "1" },
    "/admin/shortcuts/toggle-theme",
  );
  scForm.addField(new FakeInput({ name: "key", value: "T" }));
  scCell.appendChild(scForm);
  scRow.appendChild(scCell);
  table.appendChild(scRow);
  helpSection.appendChild(table);
  body.appendChild(helpSection);

  // #users table (for the user: restore key).
  const usersDiv = el("div", "users");
  const usersTable = el("table");
  usersTable.classList.add("history");
  const userRow = el("tr");
  const userCell = el("td");
  const userCode = el("code", "", "bob");
  userCell.appendChild(userCode);
  userRow.appendChild(userCell);
  usersTable.appendChild(userRow);
  usersDiv.appendChild(usersTable);
  body.appendChild(usersDiv);

  // Theme form lives in the Site settings section too.
  // v0.0.57 (item 5): it is dirty-tracked like the other
  // Manage forms (data-manage-dirty).
  const themeForm = new FakeForm("theme-form", { manageDirty: "1", manageLabel: "Theme" }, "/prefs/theme");
  themeForm.dataset.admin = "1";
  themeForm.dataset.saveDefault = "/admin/theme";
  const picker = new FakeInput({ name: "theme", value: "dark" });
  picker.id = "theme-picker";
  themeForm.addField(picker);
  themeForm.appendChild(picker); // addField alone only sets parentNode; the id registry walks children.
  siteSection.appendChild(themeForm);

  const bar = el("div", "manage-floating-bar");
  bar.hidden = true;
  const saveBtn = el("button", "manage-floating-save");
  const revertBtn = el("button", "manage-floating-revert");
  body.appendChild(bar);
  body.appendChild(saveBtn);
  body.appendChild(revertBtn);

  const byId = new Map();
  const register = (root) => {
    if (root.id) byId.set(root.id, root);
    for (const c of root.children ?? []) register(c);
  };
  register(body);

  const docListeners = {};
  const documentStub = {
    activeElement: null,
    body,
    getElementById: (id) => byId.get(id) ?? null,
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    querySelector: (sel) => body.querySelector(sel),
    createElement: (tag) => el(tag),
    createTextNode: (t) => ({ nodeType: 3, textContent: t, parentNode: null }),
    addEventListener(type, fn) { (docListeners[type] ??= []).push(fn); },
    dispatch(type, ev = {}) {
      for (const fn of docListeners[type] ?? []) fn({ ...ev, target: ev.target ?? null });
    },
  };

  const windowStub = {
    setTimeout: (fn, ms) => { const id = ++timerSeq; timers.push({ id, fn, ms: ms ?? 0 }); return id; },
    clearTimeout: (id) => {
      const at = timers.findIndex((t) => t.id === id);
      if (at >= 0) timers.splice(at, 1);
    },
    location: { href: "http://localhost/admin/tree", reload: () => { reloadCalls += 1; } },
    Ad4Toast: (msg, type) => { toasts.push([msg, type ?? ""]); },
    // v0.0.57 (item 5): the theme pick asks EUConfirm first —
    // the stub resolves true (confirm) like manage-save's.
    EUConfirm: async (...args) => { confirmCalls.push(args); return true; },
  };

  const ctx = vm.createContext({
    document: documentStub,
    window: windowStub,
    sessionStorage: sessionStore,
    fetch: async (url, opts) => { fetchCalls.push({ url, opts }); return fetchImpl(url, opts); },
    // v0.0.11 \u00a71: working FormData stub (see manage-save.test.mjs)
    // \u2014 submitManageForm converts FormData \u2192 URLSearchParams via
    // forEach, so the stub must actually enumerate the fake
    // form's fields or every save "fails" in this harness.
    FormData: class {
      constructor(form) {
        this.entriesList = [];
        for (const f of form?.elements ?? []) {
          if (!f.name) continue;
          if ((f.type === "checkbox" || f.type === "radio") && !f.checked) continue;
          const v = f.type === "checkbox" && f.value === "" ? "on" : f.value;
          this.entriesList.push([f.name, v]);
        }
      }
      forEach(cb) { for (const [k, v] of this.entriesList) cb(v, k); }
    },
    URLSearchParams,
    // v0.0.24 harness repair: same missing-URL drift as
    // manage-save — without it every submit throws inside
    // submitManageForm's try/catch and no save (hence no flash)
    // ever happens.
    URL,
    HTMLInputElement: FakeInput,
    HTMLSelectElement: class {},
    HTMLTextAreaElement: class {},
    console,
    t: __t,
  });
  vm.runInContext(MANAGE_CODE, ctx);

  return {
    siteSection, siteForm, siteTitle, helpSection, scRow, scForm,
    usersDiv, userRow, themeForm, picker, bar, saveBtn, revertBtn,
    toasts, fetchCalls, confirmCalls, timers,
    sessionStore,
    get reloadCalls() { return reloadCalls; },
    setFetchImpl(fn) { fetchImpl = fn; },
    async click(btn) { btn.dispatch("click"); await sleep(20); },
    // Flash timers are the 5s ones (a restored flash: the time
    // still left of its 5s). The 900 ms reload timer is not one.
    flashTimers() { return timers.filter((t) => t.ms > 1000); },
    runTimers() { const pending = timers.splice(0); for (const t of pending) t.fn(); },
    runTimerByMs(ms) {
      const at = timers.findIndex((t) => t.ms === ms);
      if (at < 0) return false;
      const [t] = timers.splice(at, 1);
      t.fn();
      return true;
    },
    async submit(form) {
      let prevented = false;
      form.dispatch("submit", { preventDefault: () => { prevented = true; } });
      await sleep(20);
      return prevented;
    },
  };
}

// ---- checks ---------------------------------------------------------
let pass = 0;
let fail = 0;
function check(name, cond) {
  if (cond) { pass += 1; }
  else { fail += 1; console.log(`FAIL  ${name}`); }
}

// 1. Save a setting -> the section flashes for 5s, then it is gone.
{
  const h = loadManage();
  await h.submit(h.siteForm);
  check("save: site section carries .row-changed", h.siteSection.classList.contains("row-changed"));
  check("save: exactly one 5s removal timer pending", h.flashTimers().length === 1 && h.flashTimers()[0].ms === 5000);
  check("save: --ad4-flash-ms is 5000ms", h.siteSection.style.getPropertyValue("--ad4-flash-ms") === "5000ms");
  h.runTimerByMs(5000);
  check("save: class gone after the 5s timer", !h.siteSection.classList.contains("row-changed"));
}

// 2. Save a shortcut row -> the <tr> flashes, not the section.
{
  const h = loadManage();
  await h.submit(h.scForm);
  check("row: shortcut <tr> carries .row-changed", h.scRow.classList.contains("row-changed"));
  check("row: the section does not flash", !h.helpSection.classList.contains("row-changed"));
  const stash = JSON.parse(h.sessionStore.getItem("ad4-row-changed") ?? "[]");
  check("row: stash holds form:sc-toggle-theme", stash.some((e) => e.key === "form:sc-toggle-theme"));
}

// 3. A failed save flashes nothing and stashes nothing.
{
  const h = loadManage();
  h.setFetchImpl(async (url) => ({ ok: false, status: 400, url, text: async () => "The site title must not be empty." }));
  await h.submit(h.siteForm);
  check("fail: no flash on a 400 save", !h.siteSection.classList.contains("row-changed"));
  check("fail: no stash entry on a 400 save", h.sessionStore.getItem("ad4-row-changed") === null);
  check("fail: no 5s timer pending", h.flashTimers().length === 0);
}

// 4. Re-flashing restarts the 5s (old timer cleared, one pending).
{
  const h = loadManage();
  await h.submit(h.siteForm);
  await h.submit(h.siteForm);
  check("reflash: class still present after a second save", h.siteSection.classList.contains("row-changed"));
  check("reflash: exactly one 5s timer pending (old one cleared)", h.flashTimers().length === 1);
}

// 5. The flash survives the post-save reload, for the time left.
{
  const store = createSessionStore();
  const h1 = loadManage({ sessionStore: store });
  await h1.submit(h1.siteForm);
  check("reload: stash written before the reload", (store.getItem("ad4-row-changed") ?? "").includes("form:manage-site-form"));
  // Fresh page load, same sessionStorage: the restore re-flashes
  // the fresh section for the remaining time, then consumes the stash.
  const h2 = loadManage({ sessionStore: store });
  check("reload: fresh section flashes after load", h2.siteSection.classList.contains("row-changed"));
  check("reload: stash consumed (no second re-flash)", store.getItem("ad4-row-changed") === null);
  const remaining = h2.flashTimers()[0]?.ms;
  check("reload: remaining timer is within its 5s", typeof remaining === "number" && remaining > 4000 && remaining <= 5000);
  h2.runTimerByMs(remaining);
  check("reload: class gone after the remaining time", !h2.siteSection.classList.contains("row-changed"));
  // A third load flashes nothing (the stash is gone).
  const h3 = loadManage({ sessionStore: store });
  check("reload: third load does not re-flash", !h3.siteSection.classList.contains("row-changed"));
}

// 5b. A user: stash key restores the flash onto the matching row.
{
  const store = createSessionStore();
  store.setItem("ad4-row-changed", JSON.stringify([{ key: "user:bob", until: Date.now() + 5000 }]));
  const h = loadManage({ sessionStore: store });
  check("reload-user: matching user row flashes", h.userRow.classList.contains("row-changed"));
}

// 5c. An expired stash entry restores nothing.
{
  const store = createSessionStore();
  store.setItem("ad4-row-changed", JSON.stringify([{ key: "form:manage-site-form", until: Date.now() - 1000 }]));
  const h = loadManage({ sessionStore: store });
  check("reload-expired: expired entry flashes nothing", !h.siteSection.classList.contains("row-changed"));
}

// 6. Theme pick success flashes the Site settings section.
// v0.0.57 (item 5): a pick asks the confirm modal first and
// posts NOTHING until the floating Save bar saves both halves
// (/prefs/theme, then /admin/theme for the site default).
{
  const h = loadManage();
  h.picker.value = "ocean";
  h.picker.dispatch("change");
  await sleep(20);
  check("theme: confirm asked before anything saves", h.confirmCalls.length === 1);
  check("theme: bar appears, nothing posted yet", h.bar.hidden === false && h.fetchCalls.length === 0);
  await h.click(h.saveBtn);
  await sleep(30);
  check("theme: two POSTs (browser half, then site default)",
    h.fetchCalls.length === 2 && h.fetchCalls[0].url === "/prefs/theme" && h.fetchCalls[1].url === "/admin/theme",
    JSON.stringify(h.fetchCalls.map((c) => c.url)));
  check("theme: site section flashes", h.siteSection.classList.contains("row-changed"));
}

// 7. Hover rule present in CSS for Manage table rows, both themes.
check("css-hover: table.history row hover rule uses var(--hover)",
  PANELS_CSS.includes("table.history tbody tr:hover td") && PANELS_CSS.includes("table.history tbody tr:hover td { background: var(--hover); }"));
check("css-hover: light theme --hover is pale blue #eaf0fe",
  APP_CSS.includes('[data-theme="light"]') && APP_CSS.includes("--hover: #eaf0fe"));
check("css-hover: dark theme --hover is dark slate-blue #202638",
  APP_CSS.includes('[data-theme="dark"]') && APP_CSS.includes("--hover: #202638"));
check("css-hover: no per-table hover copies (one shared rule)",
  (PANELS_CSS.match(/table\.history tbody tr:hover/g) ?? []).length === 1);

// 8. One 5s flash in CSS; the old 2.6s tree-only flash is gone.
check("css-flash: .row-changed animates for 5s",
  PANELS_CSS.includes(".row-changed { animation: row-changed-flash 5s ease-out forwards;"));
check("css-flash: keyframes start from hover blue deepened with accent",
  PANELS_CSS.includes("@keyframes row-changed-flash") && PANELS_CSS.includes("color-mix(in srgb, var(--accent) 30%, var(--hover))"));
check("css-flash: tr cells animate too (border-collapse)",
  PANELS_CSS.includes("table.history tr.row-changed > td { animation: row-changed-flash"));
check("css-flash: old .tree .row.flash rule is gone", !PANELS_CSS.includes(".tree .row.flash {"));
check("css-flash: old tree-flash keyframes are gone", !PANELS_CSS.includes("@keyframes tree-flash"));

// 9. Source guards: one flash helper, one class, brand two-liner.
check("guard: app.ts exposes one flash (Ad4FlashChanged, 5s)",
  APP_SRC.includes("window.Ad4FlashChanged = flashChanged") && APP_SRC.includes("const FLASH_MS = 5000"));
check("guard: revealTreeNode uses the shared flash, not .flash",
  APP_SRC.includes("flashChanged(row, { key: `tree:${id}` })") && !APP_SRC.includes('classList.add("flash")'));
check("guard: manage.ts calls the shared flash + restores across reload",
  MANAGE_SRC.includes("Ad4FlashChanged") && MANAGE_SRC.includes("restoreFlashes()") && MANAGE_SRC.includes("flashTargetFor"));
check("guard: left-nav two-line brand rule (toggle row 1, brand row 2, no ellipsis)",
  APP_CSS.includes("body.nav-left:not(.sidebar-collapsed) .side-head") &&
  APP_CSS.includes("flex: 1 1 100%") &&
  APP_CSS.includes("white-space: normal"));
check("guard: collapsed-rail head rule intact",
  APP_CSS.includes("body.nav-left.sidebar-collapsed .side-head { flex-direction: column;"));

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);








