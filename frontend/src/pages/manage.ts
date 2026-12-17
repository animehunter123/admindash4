

import { t } from "../i18n";
// Manage-page scripts (v0.0.5 §9 search, v0.0.6 §1–§4).
//
// This file loads ONLY on /admin/tree (admin.rs) — the global app.js
// stays free of page-specific behaviour. Four jobs, all guarded so a
// missing element degrades to silence:
//
//   §2  Manage search: a magnifier in the "On this page" subnavbar
//       that expands into the search input. Typing filters the
//       Manage sections live (never the bookmarks, never the nav):
//       sections whose text does not contain the query hide,
//       matching ones stay and get their matches highlighted with
//       <mark>, the first match scrolls into view, and the matching
//       "On this page" links hide with their sections. Esc with text
//       clears the box (staying expanded, so a new query can be
//       typed); Esc with an empty box, or moving focus away from an
//       empty box, collapses it again. The highlighting walks
//       childNodes recursively (no TreeWalker, no innerHTML rewrite)
//       so form fields, buttons and existing markup are never
//       touched: only plain text nodes get <mark> wrappers, and
//       clearing unwraps them again.
//   §1  Combined Theme picker: picking a theme asks the shared
//       confirm modal first ("are you sure you want to change
//       theme"), then the pick becomes a pending Manage change —
//       the floating Save bar appears and the theme only applies
//       when it is saved (the browser half POSTs /prefs/theme,
//       the site-default half POSTs /admin/theme for admins).
//       Editors get the browser half only. A failed default save
//       toasts + shows inline, and the browser theme still applies
//       — the two halves fail independently.
//   §3  Fetch-submit for the Manage section forms
//       (form[data-manage-fetch]): a plain POST used to navigate
//       away to a bare 400 error page and swallow the message. Now
//       the submit is intercepted, posted with fetch, and a non-2xx
//       shows the server's message inline in the form's
//       .manage-form-error slot (plus a toast naming the problem)
//       while the page stays put. Success toasts and reloads after a
//       short beat (900 ms, so the toast is readable) — the saved
//       state is server-rendered (site title, nav visibility, the
//       shortcuts table), so a reload is the honest refresh, exactly
//       as the old redirect did. The restore form is deliberately
//       NOT intercepted: app.ts asks the shared confirm modal and
//       then calls form.submit(), which bypasses submit listeners;
//       its errors surface as a ?restore_error= banner instead (see
//       admin.rs backup_restore). The theme form is not intercepted
//       either — it saves through the floating bar / submitManageForm
//       (§3) like every other dirty-tracked form, and the no-JS
//       fallback is the plain POST to /prefs/theme).
//   §4  Floating Save / Revert bar (#manage-floating-bar): appears
//       when any dirty-tracked form (form[data-manage-dirty])
//       differs from its page-load values. Save submits every dirty
//       section in section order via fetch, one toast per section —
//       a failure in one section never skips the ones after it —
//       and reloads once at the end only when every section saved.
//       Revert asks the shared confirm modal (window.EUConfirm, the
//       same modal as the delete/restore confirms — never
//       window.confirm) and resets every dirty form to its server
//       values. The per-section Save buttons stay and keep working.
//       Two things are NOT dirty-tracked, on purpose: the
//       navbar-position radios (app.ts saves them the moment one is
//       picked, so they are already server state — tracking them
//       would offer a Revert that lies, and resetting them would
//       desync the page from the server). v0.0.57 (item 5 audit):
//       the radios are the ONE Manage control that still applies
//       immediately with no confirm — a deliberate live-layout
//       preview (picking a card moves the navbar at once, and
//       picking the other card puts it straight back); see the
//       audit table in notes/changelogs/CHANGELOG-v0.0.57.md §5. The theme picker
//       used to be the second one; it is dirty-tracked now (§1).

// Shared helpers owned by app.ts (v0.0.4 §2/§3): the ONE toast and
// the shared confirm modal. app.js loads deferred, in document
// order, before this page script, so both exist by the time any
// handler below runs; every use is guarded so a missing app.js
// degrades instead of throwing. (A `declare global` augmentation
// would need this file to be a module, and the node harness loads
// the esbuild output as a plain script — so the window shape lives
// in this local interface instead, the same guarded pattern
// copypasta.ts uses.)
interface ManageWindow {
  Ad4Toast?: (message: string, type?: "success" | "error") => void;
  Ad4FlashChanged?: (el: HTMLElement | null, opts?: { key?: string; ms?: number }) => void;
  // v0.0.30 §undo-delete — the ONE undo toast (app.ts Ad4Undo).
  // Delete forms read it the same guarded way as Ad4Toast above.
  Ad4Undo?: {
    show(token: string, label: string): void;
    fromResponse(res: Response, fallbackLabel: string): string | null;
    windowMs: number;
  };
  // The shared drag computation (app.ts window.Ad4Drag, v0.0.27
  // §5). Guarded like the rest: the tree drag falls back to
  // identical local lines when app.js has not run.
  Ad4Drag?: {
    after: (rect: { top: number; height: number }, clientY: number, startY: number | null) => boolean;
  };
  EUConfirm?: (
    title: string,
    message: string,
    okLabel?: string,
    cancelLabel?: string,
  ) => Promise<boolean>;
}
const appWindow = window as unknown as ManageWindow;

// ------------------------------------------------------------------
// Shared helpers
// ------------------------------------------------------------------

function showToast(message: string, type?: "success" | "error"): void {
  if (appWindow.Ad4Toast) {
    appWindow.Ad4Toast(message, type);
    return;
  }
  // app.js missing (or not loaded yet): the same markup it uses,
  // so the message is still visible instead of vanishing.
  const box = document.getElementById("toasts") ?? document.body;
  const t = document.createElement("div");
  t.className = `toast${type === "error" ? " error" : type === "success" ? " ok" : ""}`;
  t.textContent = message;
  box.appendChild(t);
  window.setTimeout(() => t.remove(), 3000);
}

/** The form's inline error slot (`.manage-form-error`, rendered by
 *  admin.rs next to the form's Save button / under the Add-shortcut
 *  Key field). Absent on the delete / reset forms, which have no
 *  fields — those report through the toast alone. */
function formErrorSlot(form: HTMLFormElement): HTMLElement | null {
  return form.querySelector<HTMLElement>(".manage-form-error");
}

function showFormError(form: HTMLFormElement, message: string): void {
  const slot = formErrorSlot(form);
  if (slot) {
    slot.textContent = message;
    slot.hidden = false;
  }
  // The Add-shortcut error is about the Key field: mark the field
  // itself too (the coordinator styles .field-error), so the eye
  // lands on what to fix.
  const key = form.querySelector<HTMLInputElement>('input[name="key"]');
  if (key) key.classList.add("field-error");
}

function clearFormError(form: HTMLFormElement): void {
  const slot = formErrorSlot(form);
  if (slot) {
    slot.textContent = "";
    slot.hidden = true;
  }
  form.querySelectorAll(".field-error").forEach((el) => {
    // v0.0.56 (item 1): app.ts's live duplicate check marks its
    // inputs .field-error too — and this listener (the §4 refresh)
    // runs AFTER app.ts's on every keystroke, so a plain remove
    // here would wipe the red border the moment it appears
    // (the red message survived, the border didn't — caught by
    // the v0.0.56 browser pass on the tree rename form). Only
    // clear the Manage form's own error marks (the shortcut Key
    // field); a dup input's mark is app.ts's to own.
    if (
      el instanceof HTMLInputElement &&
      (el.hasAttribute("data-dup-titles") || el.hasAttribute("data-dup-urls"))
    ) {
      return;
    }
    el.classList.remove("field-error");
  });
}

// ------------------------------------------------------------------
// §6b (v0.0.7) — the 5-second change flash, shared with app.ts
// ------------------------------------------------------------------
// The canonical implementation lives in app.ts as
// window.Ad4FlashChanged (one class `.row-changed`, one 5s
// mechanism, one colour — see app.ts flashChanged). This file calls
// it for every Manage save; the local code below only (a) resolves
// WHICH row/section a save changed, (b) restores a flash across
// the 900 ms post-save reload, and (c) falls back to an identical
// local implementation when app.js is absent (or in the node
// harness, which loads this file alone) — same class, same 5s,
// same stash — so the fallback never behaves differently from the
// canonical one.
//
// How a save flashes: submitManageForm (§3) flashes the form's
// row — the closest <tr> for a per-row form (one shortcut row),
// else the closest section.manage-section (site settings, Pages &
// sections, the Add-shortcut form, Backup now, Reset) — and the
// theme picker (§1) flashes the Site settings section. The flash
// key is stable across a reload, so restoreFlashes() (below) can
// find the FRESH row after the re-render: `form:<form id>` (the
// form re-derives its row/section), `section:<section id>`,
// `tree:<node id>` and `user:<username>` (both written by app.ts).
// A flash is re-applied WITHOUT its key, so it cannot re-stash
// itself and extend the 5s forever across loads.
const FLASH_MS = 5000;
const FLASH_CLASS = "row-changed";
const FLASH_STORE_KEY = "ad4-row-changed";
const flashTimers = new WeakMap<HTMLElement, number>();

/** Stash one flash (key + deadline) in sessionStorage, so the
 *  post-save reload can restore it. Guarded: sessionStorage can
 *  be absent (node harness) or throw (private mode) — then the
 *  flash is live-only instead of crashing the save. */
function stashFlash(key: string, ms: number): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    const raw = sessionStorage.getItem(FLASH_STORE_KEY);
    // v0.0.55 (item 6): the stored value is VALIDATED now — a
    // hand-edited value that parses to a non-array (or an array
    // of non-objects) used to throw in the filter below
    // (`e.until` on null) and lose the flash entirely.
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const entries: Array<{ key: string; until: number }> = Array.isArray(parsed)
      ? parsed.filter((e): e is { key: string; until: number } =>
          typeof e === "object" && e !== null &&
          typeof (e as { key: unknown }).key === "string" &&
          typeof (e as { until: unknown }).until === "number")
      : [];
    const now = Date.now();
    const kept = entries.filter((e) => e.until > now && e.key !== key);
    kept.push({ key, until: now + ms });
    sessionStorage.setItem(FLASH_STORE_KEY, JSON.stringify(kept));
  } catch {
    // sessionStorage unavailable — the flash is live-only.
  }
}

function flashChanged(el: HTMLElement | null, opts: { key?: string; ms?: number } = {}): void {
  if (!el) return;
  if (appWindow.Ad4FlashChanged) {
    appWindow.Ad4FlashChanged(el, opts);
    return;
  }
  // Fallback (no app.js): identical behaviour to app.ts
  // flashChanged — same class, same 5s, same stash.
  const ms = opts.ms ?? FLASH_MS;
  const prev = flashTimers.get(el);
  if (prev !== undefined) window.clearTimeout(prev);
  el.classList.remove(FLASH_CLASS);
  void el.offsetWidth;
  // The style access is guarded: the node harness's fake elements
  // have no .style, and the flash must not crash a save there.
  el.style?.setProperty("--ad4-flash-ms", `${ms}ms`);
  el.classList.add(FLASH_CLASS);
  flashTimers.set(
    el,
    window.setTimeout(() => {
      el.classList.remove(FLASH_CLASS);
      el.style?.removeProperty("--ad4-flash-ms");
      flashTimers.delete(el);
    }, ms),
  );
  if (opts.key) stashFlash(opts.key, ms);
}

/** The row/section a Manage form's save changed, plus the stable
 *  key that finds the same row/section after a reload. */
function flashTargetFor(form: HTMLFormElement): { el: HTMLElement; key: string | null } {
  const el =
    (form.closest("tr") as HTMLElement | null) ??
    (form.closest("section.manage-section") as HTMLElement | null) ??
    form;
  const key = form.id ? `form:${form.id}` : el.id ? `section:${el.id}` : null;
  return { el, key };
}

function resolveFlashTarget(key: string): HTMLElement | null {
  if (key.startsWith("form:")) {
    const form = document.getElementById(key.slice(5)) as HTMLFormElement | null;
    return form ? flashTargetFor(form).el : null;
  }
  if (key.startsWith("section:")) {
    return document.getElementById(key.slice(8));
  }
  if (key.startsWith("tree:")) {
    const li = document.querySelector(`#tree li[data-id="${key.slice(5)}"]`);
    return (li?.querySelector(":scope > .row") as HTMLElement | null) ?? null;
  }
  if (key.startsWith("user:")) {
    const name = key.slice(5);
    const found = Array.from(document.querySelectorAll("#users table.history tr")).find(
      (tr) =>
        (tr.querySelector("td code") as HTMLElement | null)?.textContent?.trim() === name,
    ) as HTMLElement | undefined;
    return found ?? null;
  }
  return null;
}

/** Re-apply, for the time still left of their 5s, every flash
 *  stashed before the post-save reload. The stash is consumed
 *  (removed) on read, so a second load never re-flashes. Expired
 *  entries and keys with no matching row are dropped silently —
 *  e.g. a tree flash whose node sits under a collapsed parent
 *  after the reload (revealTreeNode only expands it live). */
function restoreFlashes(): void {
  let entries: Array<{ key: string; until: number }>;
  try {
    if (typeof sessionStorage === "undefined") return;
    // v0.0.55 (item 6): the stored value is VALIDATED now — a
    // hand-edited value that parses to a non-array (or an array
    // of non-objects) used to throw in the loop BELOW the try
    // (`entry.until` on null), breaking the rest of Manage
    // init. A bad value now reads as "no flashes".
    const parsed: unknown = JSON.parse(
      sessionStorage.getItem(FLASH_STORE_KEY) ?? "[]",
    );
    entries = Array.isArray(parsed)
      ? parsed.filter((e): e is { key: string; until: number } =>
          typeof e === "object" && e !== null &&
          typeof (e as { key: unknown }).key === "string" &&
          typeof (e as { until: unknown }).until === "number")
      : [];
    sessionStorage.removeItem(FLASH_STORE_KEY);
  } catch {
    return;
  }
  const now = Date.now();
  for (const entry of entries) {
    const remain = entry.until - now;
    if (remain <= 0 || !entry.key) continue;
    const el = resolveFlashTarget(entry.key);
    if (el) flashChanged(el, { ms: remain });
  }
}

// A save reloads the page 900 ms after success (scheduleReload in
// §3) — restore any flash stashed before that reload, for the time
// still left of its 5s.
restoreFlashes();

// ------------------------------------------------------------------
// §2 — Manage search as a subnavbar icon
// ------------------------------------------------------------------

const input = document.getElementById("manage-search") as HTMLInputElement | null;
const searchWrap = document.getElementById("manage-search-wrap");
const searchToggle = document.getElementById("manage-search-toggle") as HTMLButtonElement | null;

function setSearchExpanded(expand: boolean, focusInput = false): void {
  // Without the wrap (an old cached page, or the harness) the input
  // is just always visible — nothing to expand.
  if (!searchWrap) return;
  searchWrap.classList.toggle("manage-search-collapsed", !expand);
  searchWrap.classList.toggle("manage-search-expanded", expand);
  searchToggle?.setAttribute("aria-expanded", expand ? "true" : "false");
  if (expand && focusInput) input?.focus();
}

if (input) {
  const sections = Array.from(
    document.querySelectorAll<HTMLElement>("section.manage-section"),
  );
  const navLinks = Array.from(
    document.querySelectorAll<HTMLElement>("[data-manage-nav]"),
  );
  const HIDDEN = "manage-search-hidden";
  const MARK = "manage-search-mark";
  const SKIP = new Set(["INPUT", "TEXTAREA", "SELECT", "BUTTON", "SCRIPT", "STYLE", "MARK"]);
  let lastFirst: HTMLElement | null = null;

  function clearMarks(section: HTMLElement) {
    section.querySelectorAll(`mark.${MARK}`).forEach((m) => {
      const text = document.createTextNode(m.textContent ?? "");
      m.replaceWith(text);
    });
    section.normalize();
  }

  function highlightIn(node: Node, query: string) {
    // Text node: wrap the first match in this node, then recurse
    // into the remainder (a node can hold several matches).
    if (node.nodeType === 3) {
      const text = node.textContent ?? "";
      const at = text.toLowerCase().indexOf(query);
      if (at < 0) return;
      const before = document.createTextNode(text.slice(0, at));
      const mark = document.createElement("mark");
      mark.className = MARK;
      mark.textContent = text.slice(at, at + query.length);
      const after = document.createTextNode(text.slice(at + query.length));
      const parent = node.parentNode;
      if (!parent) return;
      parent.insertBefore(before, node);
      parent.insertBefore(mark, node);
      parent.insertBefore(after, node);
      parent.removeChild(node);
      highlightIn(after, query);
      return;
    }
    // Element node: recurse into children, skipping form fields,
    // buttons and existing marks (their text is not searchable text).
    if (node.nodeType !== 1) return;
    const el = node as HTMLElement;
    if (SKIP.has(el.tagName)) return;
    for (const child of Array.from(node.childNodes)) highlightIn(child, query);
  }

  function apply() {
    const query = input!.value.trim().toLowerCase();
    let first: HTMLElement | null = null;
    for (const section of sections) {
      clearMarks(section);
      if (!query) {
        section.classList.remove(HIDDEN);
        if (!first) first = section;
        continue;
      }
      const hit = (section.textContent ?? "").toLowerCase().includes(query);
      section.classList.toggle(HIDDEN, !hit);
      if (hit) {
        highlightIn(section, query);
        if (!first) first = section;
      }
    }
    for (const link of navLinks) {
      const id = link.dataset.manageNav;
      const section = sections.find((s) => s.id === id);
      link.classList.toggle(
        HIDDEN,
        !!query && !!section && section.classList.contains(HIDDEN),
      );
    }
    // Scroll only when the first match changes, not on every
    // keystroke — otherwise typing keeps yanking the page around.
    if (query && first && first !== lastFirst) first.scrollIntoView({ block: "start" });
    lastFirst = query ? first : null;
  }

  // The magnifier only ever expands (same as the top-bar search):
  // collapsing is Esc-with-empty or moving focus away from an empty
  // box, below.
  searchToggle?.addEventListener("click", () => setSearchExpanded(true, true));

  input.addEventListener("input", apply);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (input.value !== "") {
      // First Esc clears the query and shows everything again —
      // staying expanded and focused, so a new query can be typed.
      input.value = "";
      apply();
      return;
    }
    // Second Esc (empty box) collapses the search back to its icon.
    setSearchExpanded(false);
    input.blur();
  });
  input.addEventListener("focusout", () => {
    // Give the newly-focused element a beat to land: collapsing
    // first would hide the input under the click (same 120 ms
    // grace as the top-bar search in app.ts).
    window.setTimeout(() => {
      if (input.value !== "") return;
      if (searchWrap && searchWrap.contains(document.activeElement)) return;
      setSearchExpanded(false);
    }, 120);
  });
}

// ------------------------------------------------------------------
// §1 — Combined Theme picker: confirm, then save via the bar
// ------------------------------------------------------------------
//
// v0.0.57 (item 5): picking a theme NO LONGER applies it on the
// spot. The old flow (app.ts setTheme + POST /prefs/theme on the
// change event, and this file POSTing /admin/theme right after)
// switched the whole page to Forest the moment the dropdown
// moved — no prompt, no save step, and the floating Save bar
// never appeared. Now the picker is a dirty-tracked Manage field
// like every other one (admin.rs: #theme-form carries
// data-manage-dirty):
//
//   1. Change -> the shared confirm modal asks "are you sure you
//      want to change theme" (EUConfirm, the app's own modal —
//      never window.confirm). While the modal is open the picker
//      is parked back on the current theme, so nothing — not even
//      the floating bar — moves before the answer.
//   2. Cancel -> nothing changes; the picker already shows the
//      old theme again.
//   3. Confirm -> the new value is put back in the picker and the
//      floating Save bar appears (the form is dirty against its
//      page-load baseline, §4). The theme is still NOT applied.
//   4. Save (floating bar, or a per-section save) -> submitManageForm
//      (§3) POSTs the browser half (/prefs/theme), then the
//      site-default half for admins (POST /admin/theme, with the
//      Undo toast), and the reload applies the new theme. A failed
//      default save keeps the bar up and reports the error — the
//      two halves fail independently, as they always have.
//   5. Revert -> the picker resets to its page-load value (§4),
//      which also resets `themeConfirmedValue` below.
//
// Editors get the browser half only (no /admin/theme POST —
// there is no default for them to save, so a 403 here would only
// be noise). The wheel-over-picker path in app.ts dispatches the
// same change event, so it goes through the same confirm; while
// a confirm is already open a further change is parked back
// instead of stacking modals.

const themeForm = document.getElementById("theme-form") as HTMLFormElement | null;
const themePicker = document.getElementById("theme-picker") as HTMLSelectElement | null;

// The theme the picker showed when the page loaded, or the last
// value the user confirmed — the "before" for the confirm's
// Cancel (restore) path, and the value the bar's Revert resets to.
let themeConfirmedValue = themePicker?.value ?? "";
let themeConfirmPending = false;

if (themeForm && themePicker) {
  themePicker.addEventListener("change", () => {
    const next = themePicker.value;
    if (next === themeConfirmedValue) return;
    if (themeConfirmPending) {
      // A confirm is already open (a fast second change, or a
      // wheel step while the modal is up): park the picker back
      // instead of stacking another modal.
      themePicker.value = themeConfirmedValue;
      return;
    }
    const ask = appWindow.EUConfirm;
    if (typeof ask !== "function") {
      showToast(t("ui.confirm_unavailable"), "error");
      themePicker.value = themeConfirmedValue;
      return;
    }
    // Park the picker on the current theme until the answer: the
    // floating bar (§4 refresh, on the bubbling change) must not
    // appear for a change the user has not confirmed yet. The
    // picked label is read FIRST — after the park, the selected
    // option is the old theme again. (options?. — a fake input
    // in the manage-save harness has no options list; a real
    // <select> always does, and the value is the fallback.)
    const pickedLabel =
      themePicker.options?.[themePicker.selectedIndex]?.textContent?.trim() ?? next;
    themePicker.value = themeConfirmedValue;
    themeConfirmPending = true;
    void ask(
      t("manage.theme_change_title"),
      t("manage.theme_change_msg", { theme: pickedLabel }),
      t("manage.theme_change_ok"),
      t("ui.cancel"),
    ).then((ok) => {
      themeConfirmPending = false;
      if (!ok) return; // picker already shows the old theme again
      themeConfirmedValue = next;
      themePicker.value = next;
      // The dirty tracker (§4) is snapshot-based: the value set
      // above is enough, and updateBar() re-reads it — no
      // re-dispatched change event needed. (An earlier version
      // re-dispatched one here; a direct call does the same work
      // without depending on the Event constructor.)
      updateBar();
    });
  });
}

// ------------------------------------------------------------------
// §3 — Fetch-submit for the Manage section forms
// ------------------------------------------------------------------

let reloadTimer: number | undefined;

function scheduleReload(): void {
  window.clearTimeout(reloadTimer);
  reloadTimer = window.setTimeout(() => window.location.reload(), 900);
}

/** POST one Manage form with fetch. Returns true on success.
 *  `reload` (per-section Save) schedules the 900 ms reload; the
 *  floating Save (§4) passes false and reloads once at the end. */
async function submitManageForm(
  form: HTMLFormElement,
  opts: { reload: boolean } = { reload: true },
): Promise<boolean> {
  const label = form.dataset.manageLabel ?? t("manage.settings");
  const okText = form.dataset.manageOk ?? t("manage.saved_ok", { label });
  // v0.0.30 §undo-delete: whether this is a delete form (the
  // shortcut delete) — its fetch follows the redirect (below) so
  // the undo token reaches the success path, instead of the
  // manual-redirect path every other Manage form takes.
  const isDeleteForm = (form.getAttribute("action") || "").includes("/delete");
  // v0.0.40: the site save, the Pages & sections save and the
  // shortcut create/edit forms are undoable too — their 303s
  // carry the token the same way, so they follow the redirect
  // and share the undo success path below.
  // v0.0.56 (item 10): the expand-defaults save joins them — its
  // 303 carries the Undo token too, and a "manual" fetch would
  // swallow it (the Location header is unreadable), leaving only
  // a plain saved toast. Following keeps the Undo toast after a
  // floating-bar or per-form save. (The tree rename / clone saves
  // were here too until v0.0.57 item 3 replaced the inline forms
  // with modal buttons — the modals POST plainly, not by fetch.)
  const formAction = form.getAttribute("action") || "";
  const isUndoableSaveForm =
    formAction === "/admin/site" ||
    formAction === "/admin/apps" ||
    formAction === "/admin/shortcuts" ||
    formAction === "/admin/trees/expand-defaults" ||
    /^\/admin\/shortcuts\/[^/]+$/.test(formAction);
  const followsUndoRedirect = isDeleteForm || isUndoableSaveForm;
  // "Backup now" is the one form whose success is a navigation, not
  // a reload: the redirect target carries the ?backed_up= banner.
  const navigate = form.dataset.manageNavigate === "1";
  clearFormError(form);
  let r: Response;
  try {
    // v0.0.11 §1: send the form URLENCODED, never as a raw
    // FormData. A FormData body makes fetch use
    // multipart/form-data, and the server's form extractor
    // (axum `Form` — every Manage handler) only accepts
    // application/x-www-form-urlencoded, so EVERY fetch-save
    // was rejected 415 "Form requests must have `Content-Type:
    // application/x-www-form-urlencoded`" in a real browser —
    // no Manage setting could be saved at all. The jsdom
    // harness mocks fetch and the Rust tests post urlencoded,
    // so the gap between the two test layers hid it; kanban.ts
    // already converts exactly this way, and the theme picker
    // below always did. A URLSearchParams body makes fetch set
    // the right Content-Type itself. File values cannot occur
    // in these forms (the one file form — backup restore —
    // submits natively, not through here) and are skipped
    // defensively.
    const params = new URLSearchParams();
    new FormData(form).forEach((value, key) => {
      if (typeof value === "string") params.append(key, value);
    });
    // Prefer the attribute path (always root-absolute like /admin/site)
    // over form.action, which the browser resolves against the current
    // URL and can go wrong behind a path-prefix reverse proxy.
    const actionAttr = form.getAttribute("action") || form.action || "";
    const actionUrl = actionAttr.startsWith("http")
      ? actionAttr
      : new URL(actionAttr || ".", window.location.href).pathname
          + (actionAttr.includes("?") ? actionAttr.slice(actionAttr.indexOf("?")) : "");
    r = await fetch(actionUrl, {
      method: "POST",
      body: params,
      credentials: "same-origin",
      headers: {
        Accept: "text/plain, application/json, */*",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      // Manual: a 303 from the server is success (do not follow into a
      // GET that might 404 under a mismatched proxy). The previous
      // "follow" path could surface the *followed* response status and
      // produce a confusing bare 404 toast even when the POST worked.
      // v0.0.30 §undo-delete — the ONE exception: a DELETE form
      // (the shortcut delete) answers 303 to
      // /admin/tree?undo=<token>&undo_label=<label>#manage-help,
      // and the token only reaches this page if the fetch FOLLOWS
      // the redirect (with "manual" the response is an opaque
      // redirect whose Location header JS cannot read). So delete
      // forms follow, and the success path below reads the token
      // off the final URL (r.url) and shows the Undo toast before
      // the reload — show() records the pending undo in
      // sessionStorage, so the toast is still there on the fresh
      // page. A followed GET that 404s is still a failure here,
      // exactly as before.
      redirect: followsUndoRedirect ? "follow" : "manual",
    });
  } catch {
    const detail = t("manage.no_server_nothing_saved");
    showFormError(form, detail);
    showToast(t("manage.label_detail", { label, detail }), "error");
    return false;
  }
  // 0 = opaque opaque-redirect in some browsers; 3xx = Redirect success.
  const okish = (r.status >= 200 && r.status < 400) || r.status === 0 || r.type === "opaqueredirect";
  if (!okish) {
    let msg = "";
    try {
      msg = (await r.text()).trim();
    } catch {
      // Ignore — the fallback below names the status instead.
    }
    if (msg.length > 200) msg = `${msg.slice(0, 200)}…`;
    // v0.0.9 §4: a BARE 404 (empty body) gets an explanation, not
    // just "Save failed (404)." Every error this app itself
    // returns carries a plain-text body (error.rs AppError), so an
    // empty 404 means the request never matched a route on the
    // server that answered — the page (or its cached manage.js)
    // is older than the server, or an older binary is still
    // running behind the same address. A reload fetches fresh
    // assets (their ?v= is the app version); if it persists, the
    // deployment is mixed-version — say so instead of leaving a
    // number with no next step.
    const detail =
      msg ||
      (r.status === 404
        ? t("manage.save_failed_404")
        : t("manage.save_failed_status", { status: String(r.status) }));
    showFormError(form, detail);
    showToast(t("manage.label_detail", { label, detail }), "error");
    return false;
  }
  // v0.0.57 (item 5): the theme form's SECOND half — the site
  // default for admins (POST /admin/theme). The generic POST above
  // already saved the browser half (/prefs/theme, the form's
  // action). A failed default save reports and returns false, so
  // the floating bar stays up and the page does NOT reload: the
  // theme is not applied yet. The Undo toast rides the JSON answer
  // (v0.0.40), exactly as the old change-time save showed it.
  // Editors skip this half — there is no default for them to save.
  if (form.id === "theme-form" && form.dataset.admin === "1") {
    const url = form.dataset.saveDefault ?? "/admin/theme";
    const picked = form.querySelector<HTMLSelectElement>("#theme-picker")?.value ?? "";
    let r2: Response;
    try {
      r2 = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ theme: picked }),
      });
    } catch {
      const detail = t("manage.no_server_default");
      showFormError(form, detail);
      showToast(t("manage.theme_default_not_saved", { detail }), "error");
      return false;
    }
    if (!r2.ok) {
      let msg = "";
      try {
        msg = (await r2.text()).trim();
      } catch {
        // Ignore — the fallback below names the status instead.
      }
      const detail = msg || t("manage.save_failed_status", { status: String(r2.status) });
      showFormError(form, detail);
      showToast(t("manage.theme_default_not_saved", { detail }), "error");
      return false;
    }
    try {
      const d = (await r2.clone().json()) as { undo_token?: string; undo_label?: string };
      if (d.undo_token && appWindow.Ad4Undo) {
        (appWindow.Ad4Undo.show as (t: string, l: string, e?: number, o?: { verb?: string }) => void)(
          d.undo_token,
          d.undo_label || t("ui.site_settings"),
          undefined,
          { verb: "Edited" },
        );
      }
    } catch {
      /* the flash below still confirms the save */
    }
  }
  // v0.0.7 §6b: the changed row (or its section — see
  // flashTargetFor) flashes blue for 5s. This runs BEFORE the
  // navigate / reload below, so the flash is stashed and restored
  // on the fresh page for the time still left of its 5s; the
  // floating Save (§4) needs no extra wiring — it calls this
  // function for every dirty section, so each one flashes. A
  // failed save never flashes: nothing changed.
  const target = flashTargetFor(form);
  flashChanged(target.el, target.key ? { key: target.key } : {});
  // v0.0.30 §undo-delete: a followed delete redirect lands on a
  // URL carrying ?undo=<token>&undo_label=<label> — offer Undo
  // instead of the plain saved toast. show() records the pending
  // undo in sessionStorage, so the toast survives the reload below
  // (and the 900 ms beat gives the user a first glimpse of it).
  // v0.0.40: the undoable SAVE forms (site / apps / shortcuts)
  // take the same path — `followsUndoRedirect` is computed from
  // the form's own action (the fetch's actionUrl is try-scoped,
  // so it is not visible down here).
  if (followsUndoRedirect && appWindow.Ad4Undo) {
    try {
      const followed = new URL(r.url, window.location.href).searchParams;
      const token = followed.get("undo");
      if (token) {
        let undoLabel = label;
        try {
          undoLabel = decodeURIComponent(followed.get("undo_label") ?? "") || label;
        } catch {
          /* keep the form label */
        }
        // v0.0.40: a SAVE's undo toast must not say "Deleted" —
        // pass the verb for the redirect's undo_action.
        // v0.0.56 (item 10): "rename" maps to "Renamed" (the
        // tree rename's undo_action) instead of falling through
        // to "Edited".
        const action = followed.get("undo_action");
        const verb =
          action === "add"
            ? "Added"
            : action === "clone"
              ? "Cloned"
              : action === "rename"
                ? "Renamed"
                : action
                  ? "Edited"
                  : undefined;
        (appWindow.Ad4Undo.show as (t: string, l: string, e?: number, o?: { verb?: string }) => void)(
          token,
          undoLabel,
          undefined,
          verb ? { verb } : undefined,
        );
        markClean(form);
        if (opts.reload) scheduleReload();
        return true;
      }
    } catch {
      /* fall through to the plain toast below */
    }
  }
  if (navigate) {
    // v0.0.42: do NOT navigate to r.url. For the Backup-now form
    // the fetch runs with redirect:"manual", so r.url is the
    // POST's own URL (/admin/backups/now — a POST-only route,
    // i.e. the dead page Figa landed on) or empty for an opaque
    // redirect. The server now answers a fetch with JSON
    // {ok, name, next}: toast the success, then go to `next`
    // (the unified History & backups page's Backups section,
    // banner + the new backup highlighted in the History list).
    // Any failure to parse falls back to that section itself —
    // never to the POST URL.
    let next = "/admin/history#backups";
    try {
      const j = (await r.clone().json()) as { next?: string };
      if (j && typeof j.next === "string" && j.next) next = j.next;
    } catch {
      /* keep the fallback */
    }
    showToast(okText, "success");
    window.setTimeout(() => {
      window.location.href = next;
    }, 350);
    return true;
  }
  showToast(okText, "success");
  markClean(form);
  if (opts.reload) scheduleReload();
  return true;
}

document
  .querySelectorAll<HTMLFormElement>("form[data-manage-fetch]")
  .forEach((form) => {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      // v0.0.57 (item 5 audit): the shortcut DELETE form deleted
      // the moment it was clicked — no confirm, unlike every other
      // delete on the Manage page (tree items, users, trees,
      // restore, resets). A delete is undoable (the Undo toast),
      // but the click still asks first now, naming the shortcut.
      if ((form.getAttribute("action") || "").includes("/delete")) {
        const ask = appWindow.EUConfirm;
        const keyInput = form.closest("tr")?.querySelector<HTMLInputElement>('input[name="key"]');
        void (async () => {
          if (typeof ask !== "function") {
            showToast(t("ui.confirm_unavailable"), "error");
            return;
          }
          const ok = await ask(
            t("manage.shortcut_delete_title"),
            t("manage.shortcut_delete_msg", { key: keyInput?.value ?? "" }),
            t("admin.delete"),
            t("ui.cancel"),
          );
          if (ok) void submitManageForm(form);
        })();
        return;
      }
      void submitManageForm(form);
    });
  });

// ------------------------------------------------------------------
// §5 — Greyed-out cleaner checkboxes toast why (v0.0.36 §1)
// ------------------------------------------------------------------
// The DNS/DHCP Cleaner row in Pages & sections renders its three
// boxes DISABLED while the "Enable Active Directory / DNS tools"
// master switch is off (admin.rs, `master_off`) — the cleaner
// page cannot exist then, so a checked box would be a lie. The
// trouble: a disabled checkbox fires NO click event of its own in
// any browser — measured in headless Chromium, the click is
// swallowed at the input itself (elementFromPoint finds the INPUT
// and zero click events reach the form), it does NOT retarget to
// the label the way one might expect. So the labels carry
// `.master-gated` while disabled, and app.css gives their disabled
// input `pointer-events: none`, which takes the input out of
// hit-testing: the click lands on the label instead and bubbles up
// through the form to this listener. The input stays disabled
// either way — this changes nothing about what it can do, only
// which element the click is reported against.
// Which toast depends on the master switch's CURRENT form state,
// not the saved server state:
//   (a) the master box is ticked in the form but not saved yet —
//       the fix is one Save away, so say so;
//   (b) the master box is unticked — name the switch to turn on
//       first (Site settings, above the table).
// The toast is the only effect: the box stays disabled and
// unchecked, nothing is marked dirty, and the click never
// reaches the form's submit. Once the master switch IS saved,
// the page reloads with enabled boxes and the `.master-gated`
// labels (and this listener's target) are gone.
//
// AUDIT (v0.0.36 §1): this is the ONLY greyed/disabled control
// on the Manage page gated by a master switch — `disabled[`
// appears in admin.rs only for these three cleaner boxes. The
// other disabled controls in the tree are elsewhere and gated
// by something else (the widget workbench inputs, disabled
// while a widget is not editable; the ButtonBoard auto-sort box,
// disabled for viewers who cannot edit; the cleaner page's own
// Fetch/Run buttons, disabled until their step's prerequisites
// are met), so the same pattern does not apply to them.
(function initMasterGatedToast() {
  const appsForm = document.getElementById("manage-apps-form") as HTMLFormElement | null;
  if (!appsForm) return;
  appsForm.addEventListener("click", (e) => {
    const label = (e.target as HTMLElement | null)?.closest?.("label.master-gated");
    if (!label || !appsForm.contains(label)) return;
    const box = label.querySelector<HTMLInputElement>('input[type="checkbox"]');
    // A label without a disabled checkbox is a live control — its
    // own click toggles it, and no toast belongs here.
    if (!box || !box.disabled) return;
    const master = document.querySelector<HTMLInputElement>(
      '#manage-site-form input[name="ad_tools_enabled"]',
    );
    if (master && master.checked) {
      showToast(
        t("manage.gated_save_first"),
        "error",
      );
    } else {
      showToast(
        t("manage.gated_turn_on_first"),
        "error",
      );
    }
  });
})();

// ------------------------------------------------------------------
// Pages & sections: drag the rows to set the homepage order
// (v0.0.23). The grip makes the row draggable; a drop moves the
// DOM row and rewrites the form's hidden `app_order` field with
// the new id order — submitManageForm picks it up like any other
// field, the dirty bar notices the change, and update_apps makes
// that order THE homepage order. Until the first drag the field
// stays empty, which the server reads as "order untouched".
// ------------------------------------------------------------------
(function initAppsOrderDrag() {
  const form = document.getElementById("manage-apps-form") as HTMLFormElement | null;
  const hidden = document.getElementById("manage-apps-order") as HTMLInputElement | null;
  if (!form || !hidden) return;
  const rowOf = (t: EventTarget | null): HTMLTableRowElement | null =>
    (t as HTMLElement | null)?.closest?.("tr[data-app-row]") as HTMLTableRowElement | null;
  let src: HTMLTableRowElement | null = null;
  const sync = () => {
    hidden.value = [...form.querySelectorAll("tr[data-app-row]")]
      .map((r) => (r as HTMLElement).dataset.appRow!)
      .join(",");
    hidden.dispatchEvent(new Event("input", { bubbles: true }));
    hidden.dispatchEvent(new Event("change", { bubbles: true }));
  };
  // v0.0.24: the drag arms from ANYWHERE on the row, not just the
  // grip. v0.0.23 armed from the grip only (the board's pattern) —
  // but a settings row is mostly text, so a natural drag on the
  // row just selected text, the drop never fired, app_order stayed
  // empty and Save silently saved the old order (Lock's report).
  // Interactive elements keep their own mousedown (checkboxes,
  // labels, buttons), so ticking boxes still works.
  form.addEventListener("mousedown", (e) => {
    if ((e.target as HTMLElement).closest("input, select, textarea, button, a, label")) return;
    const row = rowOf(e.target);
    if (row) row.draggable = true;
  });
  // Belt and braces: whatever the DOM order is when the form is
  // submitted is what gets saved — synced in the CAPTURE phase on
  // the document, before the form's own submit handler reads its
  // FormData.
  document.addEventListener("submit", (e) => {
    if (e.target === form) sync();
  }, true);
  form.addEventListener("mouseup", () => {
    form.querySelectorAll("tr[data-app-row]").forEach((r) => ((r as HTMLTableRowElement).draggable = false));
  });
  form.addEventListener("dragstart", (e) => {
    src = rowOf(e.target);
    if (!src) return;
    (e as DragEvent).dataTransfer!.effectAllowed = "move";
    (e as DragEvent).dataTransfer!.setData("text/eu-app-row", src.dataset.appRow!);
    src.classList.add("dragging");
  });
  form.addEventListener("dragend", () => {
    src = null;
    form.querySelectorAll("tr[data-app-row]").forEach((r) => {
      (r as HTMLTableRowElement).draggable = false;
      r.classList.remove("dragging", "drop-target");
    });
  });
  // v0.0.27 §5 — cancel dragenter too, not just dragover: Chrome
  // only keeps dispatching dragover on elements whose dragenter
  // was cancelled, so without this a fast drag can stop getting
  // dragover events and the live reorder silently stops.
  form.addEventListener("dragenter", (e) => {
    if (rowOf(e.target)) (e as DragEvent).preventDefault();
  });
  form.addEventListener("dragover", (e) => {
    const row = rowOf(e.target);
    if (!row || !src || row === src) return;
    (e as DragEvent).preventDefault();
    (e as DragEvent).dataTransfer!.dropEffect = "move";
    const rect = row.getBoundingClientRect();
    const after = ((e as DragEvent).clientY - rect.top) / rect.height > 0.5;
    row.parentElement!.insertBefore(src, after ? row.nextSibling : row);
  });
  form.addEventListener("drop", (e) => {
    (e as DragEvent).preventDefault();
    if (src) sync();
  });
})();

// ------------------------------------------------------------------
// §13 (v0.0.27) — Drag a tree row to move it
// ------------------------------------------------------------------
// The Trees editor had Move up/down/add buttons but no drag. This
// adds a ⠿ grip to every row (first child of div.row) and the one
// shared drag story (§5): the slot is the row under the pointer,
// or the nearest row below it in a gap; before/after comes from
// the shared direction-aware computation (window.Ad4Drag, with an
// identical local fallback — manage.ts is a separate esbuild entry,
// so it cannot import app.ts); the landing is drawn by the same
// slot the drop commits through, so what you see is where it
// lands. A folder row's MIDDLE band (0.33–0.67 of the visible row)
// means INTO that folder (appended at its end, outlined); the line
// above/below the row means before/after it. The drop asks first
// (EUConfirm, naming the item and the destination) and only then
// commits — cancelling leaves the tree exactly as it was.
//
// The commit goes through the EXISTING endpoints (no new one was
// needed): POST /admin/nodes/{id}/place (Form parent + index, the
// page's ?tree= kept) for every move EXCEPT down-by-one, which goes
// through POST /admin/nodes/{id}/down. Why the split: model::place
// inserts at `index` in the POST-removal list, but its no-op check
// compares the index against the PRE-removal position — so a move
// down by exactly one sibling (index = src + 1) is swallowed as a
// no-op, while the same index overshoots any longer downward move.
// The down endpoint (model::shift +1) is the exact one-slot move.
// Both endpoints answer the fresh #tree markup, which replaces
// #tree (outerHTML) exactly like the ↑/↓ buttons do.
//
// Binding is on `document`, not on #tree: htmx swaps #tree's
// outerHTML on every tree mutation, which would drop listeners
// bound to the old element. The grips are re-injected after every
// swap (htmx:afterSwap / afterSettle) and after this code's own
// swap. On ?tree=my (My Bookmarks) there is no Node tree, so the
// init no-ops.
(function initTreeDrag() {
  if (!document.getElementById("tree")) return; // no Node tree on this page
  // Shared before/after (v0.0.27 §5): window.Ad4Drag when app.js
  // has run, else identical local lines (see app.ts for the
  // canonical copy with the full comment).
  const treeAfter = (rect: { top: number; height: number }, clientY: number, startY: number | null): boolean => {
    const frac = (clientY - rect.top) / Math.max(rect.height, 1);
    if (frac < 0.35) return false;
    if (frac > 0.65) return true;
    if (startY === null) return frac > 0.5;
    return clientY >= startY;
  };
  const afterFn = appWindow.Ad4Drag?.after ?? treeAfter;

  const GRIP_CLASS = "tree-drag";
  const decorate = () => {
    document.querySelectorAll("#tree li[data-id] > div.row").forEach((row) => {
      const r = row as HTMLElement;
      if (r.querySelector(`:scope > .${GRIP_CLASS}`)) return;
      const grip = document.createElement("span");
      grip.className = GRIP_CLASS;
      grip.textContent = "⠿";
      grip.title = t("manage.drag_to_move");
      grip.setAttribute("aria-hidden", "true");
      r.insertBefore(grip, r.firstChild);
    });
  };
  decorate();
  // #tree is outerHTML-swapped by htmx on every tree mutation —
  // re-inject the grips on the fresh markup.
  const redecorateIfTree = (e: Event) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.id === "tree" || t.closest?.("#tree"))) decorate();
  };
  document.addEventListener("htmx:afterSwap", redecorateIfTree);
  document.addEventListener("htmx:afterSettle", redecorateIfTree);

  const rowOf = (t: EventTarget | null): HTMLElement | null =>
    (t as HTMLElement | null)?.closest?.("#tree li[data-id]") as HTMLElement | null;
  // The row a drag event belongs to: the row under the pointer, or
  // the nearest row BELOW it in a gap (shared story rule 2).
  const rowBelow = (clientY: number): HTMLElement | null => {
    const rows = [...document.querySelectorAll<HTMLElement>("#tree li[data-id]")];
    if (!rows.length) return null;
    for (const r of rows) {
      if (r.getBoundingClientRect().top > clientY) return r;
    }
    return rows[rows.length - 1];
  };
  // The VISIBLE row: an li's rect includes its children, so the
  // fraction is measured against the div.row at its top, not the
  // whole subtree.
  const rowRect = (li: HTMLElement): DOMRect =>
    (li.querySelector(":scope > div.row") as HTMLElement).getBoundingClientRect();
  const rowTitle = (li: HTMLElement): string =>
    li.querySelector(":scope > div.row > span.title")?.textContent?.trim() || "this item";
  // The destination parent of a row: the li that owns the ul.tree
  // it sits in, or null for the top level.
  const parentIdOf = (li: HTMLElement): string | null => {
    const owner = li.parentElement?.closest("li[data-id]") as HTMLElement | null;
    return owner ? owner.dataset.id! : null;
  };
  const siblingsOf = (li: HTMLElement): HTMLElement[] =>
    [...(li.parentElement?.querySelectorAll<HTMLElement>(":scope > li[data-id]") ?? [])];

  type TreeSlot = { row: HTMLElement; mode: "before" | "after" | "into" };
  let treeSrcId: string | null = null;
  let treeSrcLi: HTMLElement | null = null;
  let treeDragStartY: number | null = null;

  const slotFor = (e: DragEvent): TreeSlot | null => {
    const row = rowOf(e.target) ?? rowBelow(e.clientY);
    if (!row) return null;
    if (row === treeSrcLi) return null; // never drop on itself
    if (treeSrcLi && treeSrcLi.contains(row)) return null; // never into its own subtree
    const rect = rowRect(row);
    const frac = (e.clientY - rect.top) / Math.max(rect.height, 1);
    const isFolder = !!row.querySelector(":scope > details.subtree");
    if (isFolder && frac >= 0.33 && frac <= 0.67) return { row, mode: "into" };
    return { row, mode: afterFn(rect, e.clientY, treeDragStartY) ? "after" : "before" };
  };

  // The landing indication, drawn on the visible div.row (never
  // on the li — a folder li's box covers its whole subtree, so a
  // line under it would sit under the last child, not the row).
  const clearIndicators = () => {
    document.querySelectorAll<HTMLElement>("#tree li[data-id] > div.row").forEach((r) => {
      r.style.boxShadow = "";
      r.style.outline = "";
    });
  };
  const showSlot = (slot: TreeSlot | null) => {
    clearIndicators();
    if (!slot) return;
    const r = slot.row.querySelector(":scope > div.row") as HTMLElement;
    if (slot.mode === "into") {
      r.style.outline = "2px solid var(--accent)";
      r.style.outlineOffset = "-2px";
    } else {
      r.style.boxShadow = slot.mode === "after" ? "0 3px 0 0 var(--accent)" : "0 -3px 0 0 var(--accent)";
    }
  };

  document.addEventListener("mousedown", (e) => {
    const grip = (e.target as HTMLElement | null)?.closest?.(".tree-drag");
    if (!grip) return;
    const li = rowOf(grip);
    if (li) li.draggable = true;
  });
  document.addEventListener("mouseup", () => {
    document
      .querySelectorAll<HTMLElement>("#tree li[data-id][draggable='true']")
      .forEach((li) => (li.draggable = false));
  });
  document.addEventListener("dragstart", (e) => {
    const li = rowOf(e.target);
    if (!li) return;
    const de = e as DragEvent;
    treeSrcId = li.dataset.id!;
    treeSrcLi = li;
    treeDragStartY = de.clientY;
    de.dataTransfer!.effectAllowed = "move";
    de.dataTransfer!.setData("text/eu-tree-node", treeSrcId);
    li.classList.add("dragging");
    // Grips stop being hit targets while dragging (the board's
    // v0.0.23 lesson): a drop released on another row's grip would
    // land on the grip, not the row.
    document.querySelectorAll<HTMLElement>("#tree .tree-drag").forEach((g) => (g.style.pointerEvents = "none"));
  });
  document.addEventListener("dragend", () => {
    treeSrcId = null;
    treeSrcLi = null;
    treeDragStartY = null;
    clearIndicators();
    document.querySelectorAll<HTMLElement>("#tree .tree-drag").forEach((g) => (g.style.pointerEvents = ""));
    document.querySelectorAll<HTMLElement>("#tree li[data-id]").forEach((li) => {
      li.draggable = false;
      li.classList.remove("dragging");
    });
  });
  document.addEventListener("dragenter", (e) => {
    if (!treeSrcId) return;
    if (!(e.target as HTMLElement | null)?.closest?.("#tree")) return;
    const slot = slotFor(e as DragEvent);
    if (!slot) return;
    (e as DragEvent).preventDefault();
    (e as DragEvent).dataTransfer!.dropEffect = "move";
    showSlot(slot);
  });
  document.addEventListener("dragover", (e) => {
    if (!treeSrcId) return;
    if (!(e.target as HTMLElement | null)?.closest?.("#tree")) return;
    const slot = slotFor(e as DragEvent);
    if (!slot) return;
    (e as DragEvent).preventDefault();
    (e as DragEvent).dataTransfer!.dropEffect = "move";
    showSlot(slot);
  });
  document.addEventListener("dragleave", (e) => {
    if (!treeSrcId) return;
    // Only clear when the drag actually leaves #tree — clearing
    // on every child transition flickers the landing line off (a
    // leave can land after the dragover that drew it; see the
    // board's dragleave note in app.ts).
    const rel = (e as DragEvent).relatedTarget as Node | null;
    if (!rel || !document.getElementById("tree")?.contains(rel)) clearIndicators();
  });
  document.addEventListener("drop", (e) => {
    if (!treeSrcId || !treeSrcLi) return;
    const t = e.target as HTMLElement | null;
    if (!t?.closest?.("#tree")) return;
    const slot = slotFor(e as DragEvent);
    (e as DragEvent).preventDefault();
    clearIndicators();
    if (!slot) return;
    const srcId = treeSrcId;
    const srcLi = treeSrcLi;
    treeSrcId = null;
    treeSrcLi = null;
    treeDragStartY = null;
    void commitTreeMove(srcId, srcLi, slot);
  });

  async function commitTreeMove(srcId: string, srcLi: HTMLElement, slot: TreeSlot): Promise<void> {
    const srcTitle = rowTitle(srcLi);
    // Destination as (parentId, beforeId | null for end).
    let parentId: string | null;
    let beforeId: string | null;
    let destName: string;
    if (slot.mode === "into") {
      parentId = slot.row.dataset.id!;
      beforeId = null;
      destName = t("manage.move_into", { title: rowTitle(slot.row) });
    } else {
      parentId = parentIdOf(slot.row);
      const sibs = siblingsOf(slot.row);
      const idx = sibs.indexOf(slot.row);
      if (slot.mode === "before") {
        beforeId = slot.row.dataset.id!;
        destName = t("manage.move_above", { title: rowTitle(slot.row) });
      } else {
        beforeId = idx + 1 < sibs.length ? sibs[idx + 1].dataset.id! : null;
        destName = beforeId
          ? t("manage.move_below", { title: rowTitle(sibs[idx + 1]) })
          : t("manage.move_end");
      }
    }
    // Confirm first — cancelling leaves the tree exactly as it was.
    const ok = appWindow.EUConfirm
      ? await appWindow.EUConfirm(t("manage.move_item_title"), t("manage.move_item_msg", { title: srcTitle, dest: destName }), t("ui.move"))
      : true;
    if (!ok) return;
    const q = location.search; // keeps ?tree=admin / ?tree=clone:…
    const swapTree = async (html: string): Promise<void> => {
      const old = document.getElementById("tree");
      if (!old) return;
      old.outerHTML = html;
      const htmx = (window as unknown as { htmx?: { process: (el: HTMLElement) => void } }).htmx;
      const fresh = document.getElementById("tree");
      if (fresh && htmx) htmx.process(fresh);
      decorate();
      // Reveal: open every collapsed ancestor folder so the moved
      // row is visible, then flash it (key tree:<id> — the same
      // key resolveFlashTarget already knows).
      const moved = document.querySelector<HTMLElement>(`#tree li[data-id="${CSS.escape(srcId)}"]`);
      if (!moved) return;
      let anc = moved.parentElement?.closest("li[data-id]") as HTMLElement | null;
      while (anc) {
        const det = anc.querySelector(":scope > details.subtree") as HTMLDetailsElement | null;
        if (det) det.open = true;
        anc = anc.parentElement?.closest("li[data-id]") as HTMLElement | null;
      }
      flashChanged(moved.querySelector(":scope > div.row") as HTMLElement | null, { key: `tree:${srcId}` });
    };
    // v0.0.40: place/down are undoable now — read the undo
    // headers off the response before the body is consumed.
    const showMoveUndo = (res: Response): void => {
      const undo = (window as unknown as {
        Ad4Undo?: { fromResponse(r: Response, fallbackLabel: string): boolean };
      }).Ad4Undo;
      undo?.fromResponse(res, srcTitle);
    };
    const postPlace = async (parent: string | null, index: number): Promise<void> => {
      const fd = new URLSearchParams();
      fd.set("parent", parent ?? "");
      fd.set("index", String(index));
      const res = await fetch(`/admin/nodes/${encodeURIComponent(srcId)}/place${q}`, { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.text()).slice(0, 200) || `HTTP ${res.status}`);
      showMoveUndo(res);
      await swapTree(await res.text());
    };
    const postDown = async (): Promise<void> => {
      const res = await fetch(`/admin/nodes/${encodeURIComponent(srcId)}/down${q}`, { method: "POST" });
      if (!res.ok) throw new Error((await res.text()).slice(0, 200) || `HTTP ${res.status}`);
      showMoveUndo(res);
      await swapTree(await res.text());
    };
    try {
      if (slot.mode === "into") {
        await postPlace(parentId, 999999);
      } else {
        const sibs = siblingsOf(slot.row);
        const srcSibs = siblingsOf(srcLi);
        const srcIdx = srcSibs.indexOf(srcLi);
        const sameParent = parentIdOf(srcLi) === parentId;
        if (sameParent) {
          if (beforeId === null && srcIdx === sibs.length - 1) return; // already last
          const beforePre = beforeId === null ? sibs.length : sibs.findIndex((s) => s.dataset.id === beforeId);
          // beforePre is the PRE-removal index; removing the
          // source shifts every later sibling down one.
          const postIdx = beforePre > srcIdx ? beforePre - 1 : beforePre;
          if (postIdx === srcIdx) return; // no-op: before itself / its next sibling
          if (postIdx === srcIdx + 1) await postDown(); // the place() down-by-one trap
          else await postPlace(parentId, postIdx);
        } else {
          // Another parent: the removal does not shift this list.
          const beforePre = beforeId === null ? sibs.length : sibs.findIndex((s) => s.dataset.id === beforeId);
          await postPlace(parentId, beforeId === null ? 999999 : beforePre);
        }
      }
      showToast(t("manage.item_moved"), "success");
    } catch (err) {
      showToast(t("manage.move_item_failed", { detail: err instanceof Error ? err.message : String(err) }), "error");
    }
  }
})();

// ------------------------------------------------------------------
// §4 — Floating Save / Revert bar
// ------------------------------------------------------------------

const trackedForms = Array.from(
  document.querySelectorAll<HTMLFormElement>("form[data-manage-dirty]"),
);
const baselines = new Map<HTMLFormElement, string>();
const fieldBaselines = new WeakMap<HTMLFormElement, Map<HTMLElement, string>>();
const floatingBar = document.getElementById("manage-floating-bar");
const floatingSave = document.getElementById("manage-floating-save") as HTMLButtonElement | null;
const floatingRevert = document.getElementById("manage-floating-revert") as HTMLButtonElement | null;

/** The form's current values as one string. Checkboxes/radios are
 *  recorded by checked-ness (FormData would silently drop an
 *  unchecked box, so it cannot tell "unchecked" from "absent").
 *  The navbar-position radios are skipped: app.ts saves them the
 *  moment one is picked, so they are already server state — see
 *  the header note. Elements without a name cannot be submitted,
 *  so they cannot be dirty either. */
function snapshotForm(form: HTMLFormElement): string {
  const parts: string[] = [];
  for (const el of Array.from(form.elements)) {
    const field = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (!field.name) continue;
    if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) {
      if (field.name === "navbar_position") continue;
      parts.push(`${field.name}=${field.checked ? "1" : "0"}`);
    } else {
      parts.push(`${field.name}=${field.value}`);
    }
  }
  return parts.join("&");
}

function fieldValue(el: HTMLElement): string {
  const field = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) {
    return field.checked ? "1" : "0";
  }
  return field.value;
}

function captureFieldBaseline(form: HTMLFormElement): Map<HTMLElement, string> {
  const values = new Map<HTMLElement, string>();
  for (const el of Array.from(form.elements)) {
    const field = el as HTMLElement & { name?: string };
    if (field.name && field.name !== "navbar_position") values.set(field, fieldValue(field));
  }
  return values;
}

for (const form of trackedForms) {
  baselines.set(form, snapshotForm(form));
  fieldBaselines.set(form, captureFieldBaseline(form));
}

function isDirty(form: HTMLFormElement): boolean {
  return snapshotForm(form) !== baselines.get(form);
}

/** The values just saved are the new baseline — the form is clean
 *  again without a reload. */
function markClean(form: HTMLFormElement): void {
  baselines.set(form, snapshotForm(form));
  fieldBaselines.set(form, captureFieldBaseline(form));
  form.querySelectorAll(".manage-dirty-field").forEach((el) => el.classList.remove("manage-dirty-field"));
  form.classList.remove("manage-form-dirty");
  updateBar();
}

function updateBar(): void {
  for (const form of trackedForms) {
    const baseline = fieldBaselines.get(form);
    let anyFieldDirty = false;
    for (const el of Array.from(form.elements)) {
      const field = el as HTMLElement & { name?: string };
      if (!field.name || field.name === "navbar_position") continue;
      const changed = baseline?.get(field) !== fieldValue(field);
      field.classList.toggle("manage-dirty-field", changed);
      if (changed) anyFieldDirty = true;
    }
    form.classList.toggle("manage-form-dirty", anyFieldDirty);
  }
  if (!floatingBar) return;
  floatingBar.hidden = !trackedForms.some((f) => isDirty(f));
}

if (trackedForms.length > 0) {
  const refresh = (e: Event) => {
    // Typing in a form clears that form's inline error: the user
    // is already fixing whatever it said.
    const target = e.target as HTMLElement | null;
    const form = target?.closest?.("form") as HTMLFormElement | null;
    if (form && form.hasAttribute("data-manage-fetch")) clearFormError(form);
    updateBar();
  };
  document.addEventListener("input", refresh);
  document.addEventListener("change", refresh);
}

floatingSave?.addEventListener("click", () => {
  void (async () => {
    const dirty = trackedForms.filter((f) => isDirty(f));
    if (dirty.length === 0) return;
    floatingSave.disabled = true;
    try {
      let allOk = true;
      // One section at a time, in section order — and a failure
      // never skips the sections after it (each submit is its own
      // try, inside submitManageForm).
      for (const form of dirty) {
        const ok = await submitManageForm(form, { reload: false });
        if (!ok) allOk = false;
      }
      // Reload once at the end, only when every section saved, so
      // the toasts stay readable and the failed sections stay
      // dirty (and the bar stays up) otherwise.
      if (allOk) scheduleReload();
    } finally {
      floatingSave.disabled = false;
    }
  })();
});

floatingRevert?.addEventListener("click", () => {
  void (async () => {
    const dirty = trackedForms.filter((f) => isDirty(f));
    if (dirty.length === 0) return;
    const ask = appWindow.EUConfirm;
    if (typeof ask !== "function") {
      showToast(t("ui.confirm_unavailable"), "error");
      return;
    }
    const ok = await ask(
      t("manage.revert_title"),
      t("manage.revert_msg"),
      t("manage.revert"),
      t("ui.keep_editing"),
    );
    if (!ok) return;
    for (const form of dirty) {
      // form.reset() would also reset the live-saved nav radios to
      // their page-load values while the server already holds the
      // new one — hold their current choice across the reset.
      const nav = form.querySelector<HTMLInputElement>(
        'input[type="radio"][name="navbar_position"]:checked',
      );
      const navValue = nav?.value ?? null;
      form.reset();
      if (navValue !== null) {
        form
          .querySelectorAll<HTMLInputElement>('input[type="radio"][name="navbar_position"]')
          .forEach((r) => {
            r.checked = r.value === navValue;
          });
      }
      // v0.0.57 (item 5): a reverted theme picker is back on its
      // page-load value — the confirm flow's "before" must match,
      // or the next change would offer to restore the wrong theme.
      if (form === themeForm && themePicker) themeConfirmedValue = themePicker.value;
      clearFormError(form);
      baselines.set(form, snapshotForm(form));
      fieldBaselines.set(form, captureFieldBaseline(form));
    }
    updateBar();
    showToast(t("manage.reverted"));
  })();
});


// v0.0.20 — Site favicon picker with a visual icon grid (and upload).
// The hidden favicon_url field is part of the Site settings dirty/save flow.
function initSiteFaviconPicker(): void {
  const form = document.querySelector<HTMLFormElement>("#manage-site-form");
  const field = document.querySelector<HTMLInputElement>("#site-favicon-url");
  const upload = document.querySelector<HTMLInputElement>("#site-favicon-upload");
  const preview = document.querySelector<HTMLImageElement>("#site-favicon-preview");
  const status = document.querySelector<HTMLElement>("#site-favicon-status");
  const grid = document.querySelector<HTMLElement>("#site-favicon-grid");
  const filter = document.querySelector<HTMLInputElement>("#site-favicon-filter");
  const resetBtn = document.querySelector<HTMLButtonElement>("#site-favicon-reset");
  const nameEl = document.querySelector<HTMLElement>("#site-favicon-name");
  if (!form || !field || !upload || !preview || !grid || grid.dataset.bound) return;
  grid.dataset.bound = "1";
  const setUrl = (url: string, label?: string) => {
    field.value = url;
    preview.src = url;
    if (nameEl) nameEl.textContent = label || (url === "/static/favicon.png" ? t("manage.default_icon") : url.split("/").pop() || url);
    grid.querySelectorAll<HTMLElement>(".icon-picker-item").forEach((btn) => {
      btn.classList.toggle("selected", btn.dataset.favicon === url);
    });
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  };
  grid.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest?.(".icon-picker-item") as HTMLElement | null;
    if (!btn || !btn.dataset.favicon) return;
    ev.preventDefault();
    const label = btn.getAttribute("title") || btn.querySelector("span")?.textContent || "";
    setUrl(btn.dataset.favicon, label);
    if (status) status.textContent = "";
  });
  filter?.addEventListener("input", () => {
    const q = (filter.value || "").trim().toLowerCase();
    grid.querySelectorAll<HTMLElement>(".icon-picker-item").forEach((btn) => {
      const label = (
        btn.getAttribute("title")
        || btn.getAttribute("data-favicon")
        || btn.textContent
        || ""
      ).toLowerCase();
      const show = !q || label.includes(q);
      btn.hidden = !show;
      btn.style.display = show ? "" : "none";
    });
  });
  resetBtn?.addEventListener("click", () => {
    setUrl("/static/favicon.png", t("manage.default_icon"));
    if (status) status.textContent = t("manage.favicon_reset");
  });
  form.addEventListener("reset", () => {
    queueMicrotask(() => {
      preview.src = field.value;
      grid.querySelectorAll<HTMLElement>(".icon-picker-item").forEach((btn) => {
        btn.classList.toggle("selected", btn.dataset.favicon === field.value);
      });
      if (status) status.textContent = "";
    });
  });
  upload.addEventListener("change", () => {
    const file = upload.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      if (status) status.textContent = t("manage.image_too_big");
      upload.value = "";
      return;
    }
    const kb = Math.round(file.size / 1024);
    const body = new FormData();
    body.append("subdir", "favicons");
    body.append("file", file);
    if (status) status.textContent = t("manage.uploading_favicon", { kb: String(kb) });
    fetch("/api/uploads", { method: "POST", body, credentials: "same-origin" })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({})) as { url?: string; error?: string; message?: string };
        if (!response.ok || !payload.url) throw new Error(payload.error || payload.message || t("manage.upload_failed_status", { status: String(response.status) }));
        setUrl(payload.url, t("manage.custom_upload", { kb: String(kb) }));
        const sizeNote = kb > 200 ? t("manage.size_tip") : "";
        if (status) status.textContent = t("manage.favicon_uploaded", { name: file.name, kb: String(kb), note: sizeNote });
      })
      .catch((error: unknown) => {
        if (status) status.textContent = error instanceof Error ? error.message : t("manage.favicon_upload_failed");
      })
      .finally(() => { upload.value = ""; });
  });
}

initSiteFaviconPicker();

// ------------------------------------------------------------------
// §9 (v0.0.42) — a navbar tree/app reorder lands while THIS page
// is open: app.ts fires `ad4:changed` (the same event the History
// page live-refresh rides), and the two order-driven lists on
// this page — the "Pages & sections" rows and the tree-switcher
// tabs — re-order themselves from GET /admin/nav-order. Only the
// ROW ORDER moves: no field value is read or written (the hidden
// app_order is rewritten from the new row order, exactly what
// the drag-and-submit sync would write), so an admin mid-edit
// loses nothing.
// ------------------------------------------------------------------
let navOrderSyncBusy = false;
async function syncManageNavOrder(): Promise<void> {
  if (navOrderSyncBusy) return;
  navOrderSyncBusy = true;
  try {
    const res = await fetch("/admin/nav-order", {
      headers: { "X-Requested-With": "fetch" },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { trees?: string[]; apps?: string[] };
    if (Array.isArray(data.apps)) {
      const form = document.getElementById("manage-apps-form");
      const firstRow = form?.querySelector<HTMLElement>("tr[data-app-row]");
      const parent = firstRow?.parentElement;
      if (form && parent) {
        const byId = new Map<string, HTMLElement>();
        form
          .querySelectorAll<HTMLElement>("tr[data-app-row]")
          .forEach((r) => byId.set(r.dataset.appRow ?? "", r));
        for (const id of data.apps) {
          const row = byId.get(id);
          if (row) parent.appendChild(row);
        }
        const hidden = document.getElementById(
          "manage-apps-order",
        ) as HTMLInputElement | null;
        if (hidden) {
          hidden.value = Array.from(
            form.querySelectorAll<HTMLElement>("tr[data-app-row]"),
          )
            .map((r) => r.dataset.appRow ?? "")
            .filter(Boolean)
            .join(",");
        }
      }
    }
    if (Array.isArray(data.trees)) {
      const switcher = document.querySelector(".tree-switch");
      if (switcher) {
        const idOf = (a: HTMLElement): string | null => {
          const href = a.getAttribute("href") ?? "";
          const clone = /[?&]tree=clone:([^#&]+)/.exec(href);
          if (clone) return decodeURIComponent(clone[1]);
          if (/[?&]tree=admin(?:#|&|$)/.test(href)) return "admin";
          if (/[?&]tree=my(?:#|&|$)/.test(href)) return null; // fixed last
          if (href.startsWith("/admin/tree")) return "bookmarks";
          return null;
        };
        const byId = new Map<string, HTMLElement>();
        switcher
          .querySelectorAll<HTMLElement>("a.tree-switch-tab")
          .forEach((a) => {
            const id = idOf(a);
            if (id) byId.set(id, a);
          });
        // Re-append in registry order; the My Bookmarks tab (id
        // null) is never in the map, and appendChild moves the
        // registry tabs ahead of it only if it came first — it
        // renders last and appends preserve that: registry tabs
        // move among themselves, My stays after them because
        // each append puts the tab after all current children
        // EXCEPT later appends… so re-append My last explicitly.
        const myTab = Array.from(
          switcher.querySelectorAll<HTMLElement>("a.tree-switch-tab"),
        ).find((a) => idOf(a) === null);
        for (const id of data.trees) {
          const tab = byId.get(id);
          if (tab) switcher.appendChild(tab);
        }
        if (myTab) switcher.appendChild(myTab);
      }
    }
  } catch {
    /* a failed sync just leaves the page as rendered */
  } finally {
    navOrderSyncBusy = false;
  }
}
// app.ts dispatches ad4:changed ON document (non-bubbling), so
// the listener lives on document too — a window listener would
// never see it (the History refresh in app.ts listens the same
// way).
document.addEventListener("ad4:changed", () => {
  void syncManageNavOrder();
});









// ------------------------------------------------------------------
// §5  "Filter items" as-you-type (v0.0.56, item 6).
//
// The cleanup filter used to need Enter: a plain GET that
// reloaded the whole page. Now typing in either filter field
// narrows the list below after a 250 ms pause (the board-search
// debounce in app.ts) — the form's GET URL is fetched, the
// #manage-tree-list region is taken out of the returned page
// and swapped in place, the input keeps focus (the form itself
// is never re-rendered), and history.replaceState keeps the URL
// in step so a refresh lands on the same filter. Enter still
// does the full GET (the form's native submit is untouched),
// and the Clear link — always rendered now, hidden when no
// filter is active — is toggled here. A failed fetch leaves the
// current list exactly as it was; the next keystroke retries.
{
  const filterForm = document.querySelector<HTMLFormElement>("form.cleanup-filter");
  const listRegion = document.getElementById("manage-tree-list");
  if (filterForm && listRegion) {
    let timer = 0;
    let seq = 0;
    const runFilter = () => {
      const params = new URLSearchParams(new FormData(filterForm) as unknown as URLSearchParams);
      const url = `${filterForm.action}?${params.toString()}`;
      const mySeq = ++seq;
      void fetch(url, { headers: { Accept: "text/html" } })
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
        .then((html) => {
          if (mySeq !== seq) return; // a newer keystroke already superseded this one
          const doc = new DOMParser().parseFromString(html, "text/html");
          const fresh = doc.getElementById("manage-tree-list");
          if (!fresh) return;
          listRegion.innerHTML = fresh.innerHTML;
          history.replaceState(null, "", url);
          const clear = filterForm.querySelector<HTMLElement>("[data-filter-clear]");
          if (clear) {
            const cq = (filterForm.querySelector<HTMLInputElement>('input[name="cq"]')?.value ?? "").trim();
            const ctag = (filterForm.querySelector<HTMLInputElement>('input[name="ctag"]')?.value ?? "").trim();
            clear.hidden = cq === "" && ctag === "";
          }
        })
        .catch(() => {
          // Leave the current list alone; the next keystroke retries.
        });
    };
    filterForm.querySelectorAll<HTMLInputElement>('input[name="cq"], input[name="ctag"]').forEach((inp) => {
      inp.addEventListener("input", () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(runFilter, 250);
      });
    });
  }
}

// ------------------------------------------------------------------
// v0.0.66 — storage mode switch confirm (Manage → Site
// settings). The sync helpers that lived here in v0.0.65 moved
// to pages/sync.ts with the Sync page. Switching storage is
// confirmed in the shared modal, naming what happens: current
// dataset copied into the other store (replacing the older
// copy there), safety backup first, nothing deleted. Without
// JS the plain form posts as-is.
(() => {
  const form = document.querySelector<HTMLFormElement>("form[data-storage-switch]");
  if (!form) return;
  form.addEventListener("submit", (e) => {
    if (form.dataset.storageConfirmed === "1") return;
    e.preventDefault();
    const ask = appWindow.EUConfirm;
    if (typeof ask !== "function") {
      form.dataset.storageConfirmed = "1";
      form.submit();
      return;
    }
    void ask(t("admin.storage_confirm_title"), t("admin.storage_confirm")).then((go) => {
      if (go) {
        form.dataset.storageConfirmed = "1";
        form.submit();
      }
    });
  });
})();
