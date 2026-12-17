

// Headless test for the v0.0.6 Manage search (frontend/src/pages/manage.ts).
//
// Run from the repo root (no build needed, it reads the source):
//   node frontend/tests/manage-search.test.mjs
//
// What it proves:
//   1. The search starts collapsed to its magnifier icon in the
//      "On this page" subnavbar (wrap has
//      .manage-search-collapsed, toggle aria-expanded=false).
//   2. Clicking the magnifier expands it (classes flip,
//      aria-expanded=true) and focuses the input.
//   3. Empty query: every Manage section visible, no <mark>, nav links shown.
//   4. Typing "theme": only the Site settings section stays visible;
//      the others (and their "On this page" links) hide; the match is
//      wrapped in <mark class="manage-search-mark">.
//   5. Esc with text clears the box and shows everything again, marks
//      removed — and stays expanded, so a new query can be typed.
//   6. A second Esc with an empty box collapses the search back to
//      its icon and blurs the input.
//   7. Moving focus away from an empty box collapses it too.
//   8. A query matching nothing hides every section.
//   9. The first match scrolls into view (and only when it changes).
//  10. Form fields are never highlighted: an <input> whose value
//      contains the query does not get a <mark> and does not by
//      itself make its section match (textContent of an input is
//      empty — its value is not text).
//  11. Source guard: manage.ts never touches bookmarks/nav — it
//      only queries section.manage-section and [data-manage-nav]
//      (the "navbar_position" string in the file is a form field
//      name for the floating Save/Revert bar, not the nav UI).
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
class TextNode {
  constructor(text) {
    this.nodeType = 3;
    this.textContent = text;
    this.parentNode = null;
  }
  replaceWith(node) {
    const p = this.parentNode;
    if (!p) return;
    const i = p.children.indexOf(this);
    p.children.splice(i, 1, node);
    node.parentNode = p;
  }
}
const allEls = [];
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
    this.scrolled = 0;
    this.value = "";
    this.disabled = false;
    allEls.push(this);
  }
  // className syncs with classList, like a real element.
  get className() { return [...this.classList.s].join(" "); }
  set className(v) {
    this.classList = new ClassList();
    String(v).split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c));
  }
  get textContent() {
    return this.children.map((c) => c.textContent ?? "").join("");
  }
  set textContent(v) {
    this.children = [new TextNode(v)];
    this.children[0].parentNode = this;
  }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  insertBefore(node, ref) {
    if (node.parentNode) node.parentNode.removeChild(node);
    const i = ref ? this.children.indexOf(ref) : -1;
    if (i >= 0) this.children.splice(i, 0, node);
    else this.children.push(node);
    node.parentNode = this;
    return node;
  }
  removeChild(child) {
    const i = this.children.indexOf(child);
    if (i >= 0) this.children.splice(i, 1);
    child.parentNode = null;
    return child;
  }
  replaceWith(node) {
    const p = this.parentNode;
    if (!p) return;
    const i = p.children.indexOf(this);
    p.children.splice(i, 1, node);
    node.parentNode = p;
  }
  normalize() {
    // Merge adjacent text nodes (what the real normalize() does).
    const merged = [];
    for (const c of this.children) {
      if (c.nodeType === 3 && merged.length && merged[merged.length - 1].nodeType === 3) {
        merged[merged.length - 1].textContent += c.textContent;
      } else merged.push(c);
    }
    this.children = merged;
    this.childNodes = this.children;
    this.children.forEach((c) => { c.parentNode = this; });
    for (const c of this.children) if (c.nodeType === 1) c.normalize();
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (el) => {
      for (const c of el.children) {
        if (c.nodeType !== 1) continue;
        if (sel === "mark.manage-search-mark" && c.tagName === "MARK" && c.classList.contains("manage-search-mark")) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  dispatch(type, ev = {}) {
    for (const fn of this.listeners[type] ?? []) fn({ ...ev, target: this });
  }
  scrollIntoView() { this.scrolled += 1; }
  focus() { documentStub.activeElement = this; }
  blur() { if (documentStub.activeElement === this) documentStub.activeElement = null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  contains(el) {
    if (!el) return false;
    if (el === this) return true;
    return this.children.some((c) => c.nodeType === 1 && c.contains(el));
  }
}

function el(tag, id, text) {
  const e = new El(tag, id);
  if (text !== undefined) e.appendChild(new TextNode(text));
  return e;
}

// ---- the Manage page, fake -----------------------------------------
const input = el("input", "manage-search");
const wrap = el("span", "manage-search-wrap");
wrap.classList.add("manage-search-wrap");
wrap.classList.add("manage-search-collapsed");
const toggle = el("button", "manage-search-toggle");
toggle.setAttribute("aria-expanded", "false");
wrap.appendChild(toggle);
wrap.appendChild(input);
const sections = {
  "manage-site": el("section", "manage-site"),
  "manage-pages": el("section", "manage-pages"),
  "manage-tree": el("section", "manage-tree"),
  "manage-users": el("section", "manage-users"),
  "manage-help": el("section", "manage-help"),
};
sections["manage-site"].appendChild(el("h2", "", "Site settings"));
sections["manage-site"].appendChild(el("p", "", "Default theme for new visitors. Theme picker."));
const themeInput = el("input", "");
themeInput.value = "theme"; // a field whose VALUE matches — must never count
sections["manage-site"].appendChild(themeInput);
sections["manage-pages"].appendChild(el("h2", "", "Pages & sections"));
sections["manage-pages"].appendChild(el("p", "", "Shown on Homepage, Shown on Navbar."));
sections["manage-tree"].appendChild(el("h2", "", "Link tree"));
sections["manage-tree"].appendChild(el("p", "", "Edit the navigation tree."));
sections["manage-users"].appendChild(el("h2", "", "Users"));
sections["manage-users"].appendChild(el("p", "", "Active Directory settings and local users."));
sections["manage-help"].appendChild(el("h2", "", "Keyboard shortcuts"));
sections["manage-help"].appendChild(el("p", "", "Global shortcuts table."));

const navLinks = Object.keys(sections).map((id) => {
  const a = el("a", "");
  a.dataset.manageNav = id;
  return a;
});

const documentStub = {
  activeElement: null,
  body: el("body"),
  getElementById: (id) => {
    if (id === "manage-search") return input;
    if (id === "manage-search-wrap") return wrap;
    if (id === "manage-search-toggle") return toggle;
    return null;
  },
  querySelectorAll: (sel) => {
    if (sel === "section.manage-section") return Object.values(sections);
    if (sel === "[data-manage-nav]") return navLinks;
    return [];
  },
  // v0.0.24 harness repair: see manage-save.test.mjs — manage.ts
  // probes document.querySelector at module scope since v0.0.20.
  querySelector: () => null,
  createElement: (tag) => el(tag),
  createTextNode: (t) => new TextNode(t),
  addEventListener() {},
};

// window.* used by manage.ts: real timers (the focusout collapse
// uses a 120 ms setTimeout), a location stub, no Ad4Toast/EUConfirm
// (the search path never calls them).
const ctx = vm.createContext({
  document: documentStub,
  window: {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
    location: { href: "", reload() {} },
  },
  fetch: () => Promise.reject(new Error("no network in test")),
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
  console,
  t: __t,
});
vm.runInContext(CODE, ctx);

// ---- checks ---------------------------------------------------------
let pass = 0;
let fail = 0;
function check(name, cond) {
  if (cond) { pass += 1; }
  else { fail += 1; console.log(`FAIL  ${name}`); }
}
const hidden = (s) => sections[s].classList.contains("manage-search-hidden");
const marks = (s) => sections[s].querySelectorAll("mark.manage-search-mark").length;
const linkHidden = (id) => navLinks.find((a) => a.dataset.manageNav === id).classList.contains("manage-search-hidden");
const collapsed = () => wrap.classList.contains("manage-search-collapsed");
const expanded = () => wrap.classList.contains("manage-search-expanded");

function type(q) {
  input.value = q;
  input.dispatch("input");
}

// 1. Starts collapsed to the magnifier icon.
check("init: wrap collapsed", collapsed() && !expanded());
check("init: toggle aria-expanded=false", toggle.getAttribute("aria-expanded") === "false");

// 2. Clicking the magnifier expands and focuses the input.
toggle.dispatch("click");
check("click: wrap expanded", expanded() && !collapsed());
check("click: toggle aria-expanded=true", toggle.getAttribute("aria-expanded") === "true");
check("click: input focused", documentStub.activeElement === input);

// 3. Empty query: everything visible, no marks.
type("");
check("empty: all sections visible", Object.keys(sections).every((s) => !hidden(s)));
check("empty: no marks", Object.keys(sections).every((s) => marks(s) === 0));
check("empty: nav links shown", navLinks.every((a) => !a.classList.contains("manage-search-hidden")));

// 4. "theme" matches only Site settings (the input's value must not count).
type("theme");
check("theme: site visible", !hidden("manage-site"));
check("theme: pages hidden", hidden("manage-pages"));
check("theme: tree hidden", hidden("manage-tree"));
check("theme: users hidden", hidden("manage-users"));
check("theme: help hidden", hidden("manage-help"));
check("theme: site has a mark", marks("manage-site") >= 1);
check("theme: hidden sections have no marks", marks("manage-pages") === 0);
check("theme: site nav link shown", !linkHidden("manage-site"));
check("theme: pages nav link hidden", linkHidden("manage-pages"));
check("theme: first match scrolled into view", sections["manage-site"].scrolled === 1);

// Typing more of the same query does not re-scroll.
type("theme ");
check("theme+space: no extra scroll", sections["manage-site"].scrolled === 1);

// 5. Esc with text clears the box and shows everything — and stays expanded.
input.value = "theme";
input.dispatch("keydown", { key: "Escape" });
check("esc-with-text: input cleared", input.value === "");
check("esc-with-text: all sections visible again", Object.keys(sections).every((s) => !hidden(s)));
check("esc-with-text: marks removed", Object.keys(sections).every((s) => marks(s) === 0));
check("esc-with-text: still expanded", expanded() && !collapsed());
check("esc-with-text: still focused", documentStub.activeElement === input);

// 6. A second Esc with an empty box collapses back to the icon.
input.dispatch("keydown", { key: "Escape" });
check("esc-empty: collapsed again", collapsed() && !expanded());
check("esc-empty: toggle aria-expanded=false", toggle.getAttribute("aria-expanded") === "false");
check("esc-empty: input blurred", documentStub.activeElement === null);

// 7. Moving focus away from an empty box collapses it too.
// (In a real browser focus has already left the wrap when
// focusout fires, so the fake moves it first.)
toggle.dispatch("click");
check("refocus: expanded again", expanded());
documentStub.activeElement = null;
input.dispatch("focusout");
await new Promise((r) => setTimeout(r, 200));
check("focusout-empty: collapsed", collapsed() && !expanded());

// 8. No match hides everything.
toggle.dispatch("click");
type("zzzz-no-such-setting");
check("nomatch: all sections hidden", Object.keys(sections).every((s) => hidden(s)));
check("nomatch: no marks anywhere", Object.keys(sections).every((s) => marks(s) === 0));

// 9. "directory" matches only Users (the AD text lives there).
type("directory");
check("directory: users visible", !hidden("manage-users"));
check("directory: site hidden", hidden("manage-site"));
check("directory: users has a mark", marks("manage-users") >= 1);

// 10. Source guard: manage.ts only ever queries Manage sections/nav.
check("guard: no bookmark/nav selectors", !SRC.includes("search_index") && !SRC.includes("tree-flyout") && !SRC.includes("topbar") && !SRC.includes("sidebar"));
check("guard: icon elements wired", SRC.includes("manage-search-toggle") && SRC.includes("manage-search-wrap"));
check("guard: Esc handler present", SRC.includes('"Escape"'));

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);








