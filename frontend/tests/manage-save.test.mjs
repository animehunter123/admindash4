

// Headless test for the v0.0.6 Manage floating Save / Revert bar and
// fetch-submit (frontend/src/pages/manage.ts).
//
// Run from the repo root (no build needed, it reads the source):
//   node frontend/tests/manage-save.test.mjs
//
// What it proves:
//   1. Dirty tracking: the floating bar (#manage-floating-bar) is
//      hidden until a tracked form changes, and hides again when
//      the change is undone. The navbar-position radios alone never
//      make a form dirty (app.ts saves them live on pick).
//   2. Per-section submit: submitting a tracked form posts it with
//      fetch (no navigation), toasts "<label> saved ✓" on success
//      and schedules one reload; a 400 shows the server's message
//      inline in the form's .manage-form-error slot (+ the field
//      gets .field-error) and a toast naming the problem, with no
//      reload; a network failure toasts "Could not reach the
//      server…". Typing in the form clears its inline error.
//   3. Floating Save: submits every dirty section in section order
//      via fetch, one success toast per section; a failure in one
//      section does not skip the ones after it, the failed section
//      stays dirty, the bar stays up, and there is no reload; when
//      every section saves, the bar hides and exactly one reload is
//      scheduled.
//   4. Floating Revert: asks the shared confirm modal
//      (window.EUConfirm — never window.confirm); on Confirm it
//      restores every dirty form to its server values (the
//      live-saved nav radios are held across the reset), hides the
//      bar and toasts; on Cancel nothing changes; with no confirm
//      modal available it toasts and reverts nothing.
//   5. "Backup now" is a fetch-submit too, but its success is a
//      navigation to the redirect target (?backed_up= banner),
//      not a reload.
//   6. Combined theme picker: an admin pick POSTs the same value to
//      /admin/theme (the site-default half); an editor pick posts
//      nothing there (browser-only); a failed default save shows
//      inline + toasts while the browser theme still applies.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { transformSync } from "esbuild";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(join(ROOT, "..", "src", "pages", "manage.ts"), "utf8");
const CODE = transformSync(SRC.replace(/^import \{ t \} from "\.\.\/i18n";$/m, ""), { loader: "ts" }).code;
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


const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- minimal fake DOM ----------------------------------------------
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
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  closest(sel) {
    let n = this;
    while (n) {
      if (n.tagName && n.tagName.toLowerCase() === sel.toLowerCase()) return n;
      n = n.parentNode;
    }
    return null;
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
    if (sel === 'input[type="radio"][name="navbar_position"]:checked') {
      return this.elements.find((e) => e.name === "navbar_position" && e.type === "radio" && e.checked) ?? null;
    }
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

// ---- load manage.ts into a fresh fake page -------------------------
function loadManage({ themeAdmin = null, withConfirm = true } = {}) {
  const toasts = [];
  const fetchCalls = [];
  const timers = [];
  const confirmCalls = [];
  let reloadCalls = 0;
  let confirmResult = true;
  let fetchImpl = async (url) => ({ ok: true, status: 200, url, text: async () => "" });

  const siteForm = new FakeForm(
    "manage-site-form",
    { manageFetch: "1", manageLabel: "Site settings", manageDirty: "1" },
    "/admin/site",
  );
  const siteTitle = siteForm.addField(new FakeInput({ name: "site_title", value: "admindash4" }));
  siteForm.addField(new FakeInput({ name: "search_placeholder", value: "Search…" }));
  const navTop = siteForm.addField(new FakeInput({ name: "navbar_position", type: "radio", value: "top", checked: true }));
  const navLeft = siteForm.addField(new FakeInput({ name: "navbar_position", type: "radio", value: "left", checked: false }));
  siteForm.addField(new FakeInput({ name: "allow_saved_theme", type: "checkbox", checked: true }));

  const appsForm = new FakeForm(
    "manage-apps-form",
    { manageFetch: "1", manageLabel: "Pages & sections", manageDirty: "1" },
    "/admin/apps",
  );
  const homeBoard = appsForm.addField(new FakeInput({ name: "home_board", type: "checkbox", checked: true }));
  appsForm.addField(new FakeInput({ name: "nav_anon_remoteshell", type: "checkbox", checked: false }));

  const scForm = new FakeForm(
    "sc-toggle-theme",
    { manageFetch: "1", manageLabel: "Shortcut", manageDirty: "1" },
    "/admin/shortcuts/toggle-theme",
  );
  scForm.addField(new FakeInput({ name: "key", value: "T" }));
  scForm.addField(new FakeInput({ name: "label", value: "Toggle dark / light" }));

  const addForm = new FakeForm(
    "shortcut-add-form",
    { manageFetch: "1", manageLabel: "New shortcut", manageDirty: "1" },
    "/admin/shortcuts",
  );
  const addKey = addForm.addField(new FakeInput({ name: "key", value: "" }));
  addForm.addField(new FakeInput({ name: "label", value: "" }));

  const backupForm = new FakeForm(
    "manage-backup-now-form",
    { manageFetch: "1", manageLabel: "Backup now", manageNavigate: "1" },
    "/admin/backups/now",
  );

  let themeForm = null;
  let picker = null;
  if (themeAdmin !== null) {
    // v0.0.57 (item 5): the theme form is dirty-tracked like the
    // other Manage forms (data-manage-dirty), and the picker is
    // one of its fields — the bar and the floating save both read
    // the form's elements.
    themeForm = new FakeForm("theme-form", { manageDirty: "1", manageLabel: "Theme" }, "/prefs/theme");
    themeForm.dataset.admin = themeAdmin;
    themeForm.dataset.saveDefault = "/admin/theme";
    picker = new FakeInput({ name: "theme", value: "dark" });
    picker.id = "theme-picker";
    themeForm.addField(picker);
  }

  const bar = el("div", "manage-floating-bar");
  bar.hidden = true;
  const saveBtn = el("button", "manage-floating-save");
  const revertBtn = el("button", "manage-floating-revert");

  const fetchForms = [siteForm, appsForm, scForm, addForm, backupForm];
  const dirtyForms = [siteForm, appsForm, scForm, addForm];
  if (themeForm) dirtyForms.push(themeForm);

  const docListeners = {};
  const documentStub = {
    activeElement: null,
    body: el("body"),
    getElementById: (id) => {
      if (id === "manage-floating-bar") return bar;
      if (id === "manage-floating-save") return saveBtn;
      if (id === "manage-floating-revert") return revertBtn;
      if (id === "theme-form") return themeForm;
      if (id === "theme-picker") return picker;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === "form[data-manage-fetch]") return fetchForms;
      if (sel === "form[data-manage-dirty]") return dirtyForms;
      return [];
    },
    // v0.0.24 harness repair: manage.ts grew a module-scope
    // querySelector probe (the v0.0.20 site favicon picker) after
    // this stub was written. Null = "not on this page" — the
    // picker bails, exactly as it does on a Manage page without
    // the favicon controls.
    querySelector: () => null,
    createElement: (tag) => el(tag),
    createTextNode: (t) => ({ nodeType: 3, textContent: t, parentNode: null }),
    addEventListener(type, fn) { (docListeners[type] ??= []).push(fn); },
    dispatch(type, ev = {}) {
      for (const fn of docListeners[type] ?? []) fn({ ...ev, target: ev.target ?? null });
    },
  };

  const windowStub = {
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
    location: { href: "http://localhost/admin/tree", reload: () => { reloadCalls += 1; } },
    Ad4Toast: (msg, type) => { toasts.push([msg, type ?? ""]); },
  };
  if (withConfirm) {
    windowStub.EUConfirm = async (...args) => { confirmCalls.push(args); return confirmResult; };
  }

  const ctx = vm.createContext({
    document: documentStub,
    window: windowStub,
    fetch: async (url, opts) => { fetchCalls.push({ url, opts }); return fetchImpl(url, opts); },
    // v0.0.11 \u00a71: a WORKING FormData stub \u2014 it walks the fake
    // form's elements like a real FormData (named fields only,
    // unchecked checkboxes/radios omitted, a checked checkbox
    // with no value submits "on"), because submitManageForm now
    // converts FormData \u2192 URLSearchParams and the checks below
    // assert the encoded body. The old stub only stored the form,
    // which is exactly how the multipart bug hid from this
    // harness for so long.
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
    // v0.0.24 harness repair: submitManageForm now resolves the
    // form action with the URL constructor (a proxy-prefix fix
    // from the v0.0.17-22 work); the sandbox never provided it,
    // so every submit died on a ReferenceError inside its own
    // try/catch and no fetch ever happened.
    URL,
    HTMLInputElement: FakeInput,
    HTMLSelectElement: class {},
    HTMLTextAreaElement: class {},
    console,
    t: __t,
  });
  vm.runInContext(CODE, ctx);

  return {
    siteForm, siteTitle, navTop, navLeft, appsForm, homeBoard, scForm, addForm, addKey,
    backupForm, themeForm, picker, bar, saveBtn, revertBtn,
    toasts, fetchCalls, confirmCalls,
    get reloadCalls() { return reloadCalls; },
    get locationHref() { return windowStub.location.href; },
    setFetchImpl(fn) { fetchImpl = fn; },
    setConfirmResult(v) { confirmResult = v; },
    runTimers() { const pending = timers.splice(0); for (const fn of pending) fn(); },
    docInput(target) { documentStub.dispatch("input", { target }); },
    docChange(target) { documentStub.dispatch("change", { target }); },
    async submit(form) {
      let prevented = false;
      form.dispatch("submit", { preventDefault: () => { prevented = true; } });
      await sleep(20);
      return prevented;
    },
    async click(btn) { btn.dispatch("click"); await sleep(20); },
  };
}

// ---- checks ---------------------------------------------------------
let pass = 0;
let fail = 0;
function check(name, cond) {
  if (cond) { pass += 1; }
  else { fail += 1; console.log(`FAIL  ${name}`); }
}
const toastTexts = (h) => h.toasts.map(([m]) => m);

// 1. Dirty tracking.
{
  const h = loadManage();
  check("dirty: bar hidden at load", h.bar.hidden === true);
  h.siteTitle.value = "renamed";
  h.docInput(h.siteTitle);
  check("dirty: bar appears after a title edit", h.bar.hidden === false);
  h.siteTitle.value = "admindash4";
  h.docInput(h.siteTitle);
  check("dirty: bar hides when the edit is undone", h.bar.hidden === true);
  h.homeBoard.checked = false;
  h.docChange(h.homeBoard);
  check("dirty: bar appears after an apps checkbox change", h.bar.hidden === false);
  h.homeBoard.checked = true;
  h.docChange(h.homeBoard);
  check("dirty: bar hides when the checkbox is restored", h.bar.hidden === true);
  // Nav radios alone never make a form dirty (app.ts saves them live).
  h.navTop.checked = false;
  h.navLeft.checked = true;
  h.docChange(h.navLeft);
  check("dirty: nav radio alone does not show the bar", h.bar.hidden === true);
}

// 2. Per-section submit: success, 400, network failure.
{
  const h = loadManage();
  const prevented = await h.submit(h.siteForm);
  check("submit: submit event is prevented (no navigation)", prevented === true);
  check("submit: one fetch to /admin/site", h.fetchCalls.length === 1 && h.fetchCalls[0].url === "/admin/site");
  // v0.0.11 \u00a71 regression: the body must be URLSearchParams
  // (fetch sends it as application/x-www-form-urlencoded). A raw
  // FormData body would go out as multipart/form-data and the
  // server would reject it 415 \u2014 the bug that made every
  // Manage section unsaveable in a real browser.
  check("submit: body is urlencoded URLSearchParams, not FormData",
    h.fetchCalls[0].opts.body instanceof URLSearchParams);
  check("submit: encoded body carries the fields",
    h.fetchCalls[0].opts.body.get("site_title") === "admindash4" &&
    h.fetchCalls[0].opts.body.get("navbar_position") === "top");
  check("submit: success toast", toastTexts(h).includes("Site settings saved ✓"));
  check("submit: no reload before the timer fires", h.reloadCalls === 0);
  h.runTimers();
  check("submit: exactly one reload after the timer", h.reloadCalls === 1);
}
{
  const h = loadManage();
  h.setFetchImpl(async (url) => ({
    ok: false, status: 400, url,
    text: async () => "“/” is already used by another shortcut.",
  }));
  h.addKey.value = "/";
  await h.submit(h.addForm);
  check("submit-400: error shown inline under the Key field", h.addForm.errorSlot.textContent.includes("already used") && h.addForm.errorSlot.hidden === false);
  check("submit-400: key field marked", h.addKey.classList.contains("field-error"));
  check("submit-400: toast names the problem", toastTexts(h).some((t) => t.includes("New shortcut") && t.includes("already used")));
  check("submit-400: no reload scheduled", h.reloadCalls === 0);
  h.runTimers();
  check("submit-400: still no reload after timers", h.reloadCalls === 0);
  // Typing in the form clears its inline error.
  h.addKey.value = "G";
  h.docInput(h.addKey);
  check("submit-400: typing clears the inline error", h.addForm.errorSlot.hidden === true && !h.addKey.classList.contains("field-error"));
}
{
  const h = loadManage();
  h.setFetchImpl(async () => { throw new Error("down"); });
  await h.submit(h.appsForm);
  check("submit-net: toast says the server could not be reached", toastTexts(h).some((t) => t.includes("Could not reach the server")));
  check("submit-net: inline error shown too", h.appsForm.errorSlot.hidden === false);
  check("submit-net: no reload", h.reloadCalls === 0);
}

// 3. Floating Save: order, per-section toasts, failure does not skip.
{
  const h = loadManage();
  h.siteTitle.value = "renamed";
  h.docInput(h.siteTitle);
  h.homeBoard.checked = false;
  h.docChange(h.homeBoard);
  await h.click(h.saveBtn);
  check("save-all: both dirty sections posted in order", h.fetchCalls.map((c) => c.url).join(",") === "/admin/site,/admin/apps");
  check("save-all: one success toast per section", toastTexts(h).includes("Site settings saved ✓") && toastTexts(h).includes("Pages & sections saved ✓"));
  check("save-all: bar hides when all saved", h.bar.hidden === true);
  check("save-all: exactly one reload scheduled", h.reloadCalls === 0);
  h.runTimers();
  check("save-all: reload fires once", h.reloadCalls === 1);
}
{
  const h = loadManage();
  h.setFetchImpl(async (url) => {
    if (url === "/admin/site") return { ok: false, status: 400, url, text: async () => "The site title must not be empty." };
    return { ok: true, status: 200, url, text: async () => "" };
  });
  h.siteTitle.value = "";
  h.docInput(h.siteTitle);
  h.homeBoard.checked = false;
  h.docChange(h.homeBoard);
  await h.click(h.saveBtn);
  check("save-partial: failed section still posted the next one", h.fetchCalls.map((c) => c.url).join(",") === "/admin/site,/admin/apps");
  check("save-partial: error toast for the failed section", toastTexts(h).some((t) => t.includes("Site settings") && t.includes("must not be empty")));
  check("save-partial: success toast for the saved section", toastTexts(h).includes("Pages & sections saved ✓"));
  check("save-partial: no reload when a section failed", h.reloadCalls === 0);
  h.runTimers();
  check("save-partial: still no reload after timers", h.reloadCalls === 0);
  check("save-partial: bar stays up (failed section still dirty)", h.bar.hidden === false);
  check("save-partial: failed section keeps its inline error", h.siteForm.errorSlot.hidden === false);
}

// 4. Floating Revert.
{
  const h = loadManage();
  h.siteTitle.value = "renamed";
  h.docInput(h.siteTitle);
  h.homeBoard.checked = false;
  h.docChange(h.homeBoard);
  h.navTop.checked = false;
  h.navLeft.checked = true;
  await h.click(h.revertBtn);
  check("revert: confirm modal asked", h.confirmCalls.length === 1 && h.confirmCalls[0][0] === "Discard unsaved Manage changes?");
  check("revert: confirm offers Revert / Keep editing", h.confirmCalls[0][2] === "Revert" && h.confirmCalls[0][3] === "Keep editing");
  check("revert: title restored", h.siteTitle.value === "admindash4");
  check("revert: checkbox restored", h.homeBoard.checked === true);
  check("revert: nav radio held (live-saved, not reverted)", h.navLeft.checked === true && h.navTop.checked === false);
  check("revert: bar hides", h.bar.hidden === true);
  check("revert: toast confirms", toastTexts(h).includes("Unsaved Manage changes reverted."));
}
{
  const h = loadManage();
  h.setConfirmResult(false);
  h.siteTitle.value = "renamed";
  h.docInput(h.siteTitle);
  await h.click(h.revertBtn);
  check("revert-cancel: value unchanged", h.siteTitle.value === "renamed");
  check("revert-cancel: bar stays up", h.bar.hidden === false);
  check("revert-cancel: no toast", h.toasts.length === 0);
}
{
  const h = loadManage({ withConfirm: false });
  h.siteTitle.value = "renamed";
  h.docInput(h.siteTitle);
  await h.click(h.revertBtn);
  check("revert-no-modal: value unchanged", h.siteTitle.value === "renamed");
  check("revert-no-modal: toast says the dialog is unavailable", toastTexts(h).some((t) => t.includes("confirm dialog is not available")));
}

// 5. "Backup now": success navigates to the Backups page.
// v0.0.42 rewrite (the old block asserted the v0.0.41 behaviour,
// which was the bug): the fetch used to run redirect:"manual"
// and manage.ts navigated to r.url — the POST's own URL, a dead
// page. The server now answers a fetch with JSON {ok, name,
// next}; manage.ts toasts and navigates to `next` after a short
// beat. The mock models that contract (clone() + json()).
{
  const h = loadManage();
  const body = { ok: true, name: "20261123-120000-000", next: "/admin/backups?backed_up=20261123-120000-000" };
  h.setFetchImpl(async (url) => ({
    ok: true, status: 200, url: "/admin/backups/now",
    clone() { return this; },
    json: async () => body,
    text: async () => JSON.stringify(body),
  }));
  await h.submit(h.backupForm);
  check("backup-now: success toast shows", toastTexts(h).some((t) => t.includes("Backup now")), toastTexts(h).join(" | "));
  // The navigation rides a 350 ms timer (toast first, then go);
  // the harness queues window timers instead of running them —
  // flush them like the reload tests do.
  h.runTimers();
  check("backup-now: navigates to the JSON next (the Backups page)", h.locationHref === "/admin/backups?backed_up=20261123-120000-000", h.locationHref);
  check("backup-now: never navigates to the POST URL, no reload", h.locationHref !== "/admin/backups/now" && h.reloadCalls === 0);
}

// 6. Combined theme picker (v0.0.57 item 5): a pick asks the
// confirm modal first and applies NOTHING until the floating
// Save bar posts both halves — the browser half
// (/prefs/theme, the form's action) and, for admins, the
// site-default half (/admin/theme). Editors get the browser
// half only.
{
  const h = loadManage({ themeAdmin: "1" });
  h.picker.value = "ocean";
  h.picker.dispatch("change");
  await sleep(20);
  check("theme-admin: confirm asked before anything saves", h.confirmCalls.length === 1);
  check("theme-admin: bar appears, nothing posted yet", h.bar.hidden === false && h.fetchCalls.length === 0);
  await h.click(h.saveBtn);
  await sleep(30);
  check("theme-admin: two POSTs (browser half, then site default)",
    h.fetchCalls.length === 2 && h.fetchCalls[0].url === "/prefs/theme" && h.fetchCalls[1].url === "/admin/theme",
    JSON.stringify(h.fetchCalls.map((c) => c.url)));
  check("theme-admin: both halves carry the pick",
    h.fetchCalls[0].opts.body.get("theme") === "ocean" && h.fetchCalls[1].opts.body.get("theme") === "ocean");
  check("theme-admin: save toasts success", toastTexts(h).some((t) => t.includes("saved")));
}
{
  const h = loadManage({ themeAdmin: "0" });
  h.picker.value = "ocean";
  h.picker.dispatch("change");
  await sleep(20);
  await h.click(h.saveBtn);
  await sleep(30);
  check("theme-editor: browser half posted, nothing to /admin/theme",
    h.fetchCalls.length === 1 && h.fetchCalls[0].url === "/prefs/theme",
    JSON.stringify(h.fetchCalls.map((c) => c.url)));
}
{
  const h = loadManage({ themeAdmin: "1" });
  h.setConfirmResult(false);
  h.picker.value = "ocean";
  h.picker.dispatch("change");
  await sleep(20);
  check("theme-cancel: confirm asked, picker restored, bar hidden, nothing posted",
    h.confirmCalls.length === 1 && h.picker.value === "dark" && h.bar.hidden === true && h.fetchCalls.length === 0);
}
{
  const h = loadManage({ themeAdmin: "1" });
  h.setFetchImpl(async (url) => (url === "/admin/theme"
    ? { ok: false, status: 400, url, text: async () => "Unknown theme \"midnight\"." }
    : { ok: true, status: 200, url, text: async () => "" }));
  h.picker.value = "midnight";
  h.picker.dispatch("change");
  await sleep(20);
  await h.click(h.saveBtn);
  await sleep(30);
  check("theme-fail: inline error shown", h.themeForm.errorSlot.textContent.includes("Unknown theme") && h.themeForm.errorSlot.hidden === false);
  check("theme-fail: toast names the problem", toastTexts(h).some((t) => t.includes("site default did not save") && t.includes("Unknown theme")));
  check("theme-fail: bar stays up (nothing applied)", h.bar.hidden === false);
}

// Source guard: the ids/classes the coordinator styles are present.
check("guard: floating bar ids used", SRC.includes("manage-floating-bar") && SRC.includes("manage-floating-save") && SRC.includes("manage-floating-revert"));
check("guard: fetch/dirty markers used", SRC.includes("data-manage-fetch") && SRC.includes("data-manage-dirty"));
check("guard: EUConfirm used, no window.confirm call", SRC.includes("EUConfirm") && !SRC.includes("window.confirm("));

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);








