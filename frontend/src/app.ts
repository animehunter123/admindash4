// Main UI glue for the dashboard. The page is server-rendered (Maud)
// and htmx swaps fragments; this file only adds behaviour the server
// cannot: theme (+ OS / site-default on first load), the sidebar
// collapse (icon rail, nav-left mode only) / tree flyout menus (only
// the ROOT dropdown of the top navbar drops DOWNWARD — every nested
// submenu opens RIGHTWARD from its own row, in both modes, v0.0.3 §2),
// keyboard shortcuts,
// panel + post dragging, the modal manager (drag / resize / maximize /
// Esc / ✕), widget + navitemjs launching, the board view toggles, and
// lazy-loading the editor + search islands.
//
// v0.0.28 refactor note: the per-app page scripts moved to
// frontend/src/apps/ (copypasta.ts, remoteshell.ts, kanban.ts), but
// this file STAYS the shared shell monolith on purpose — splitting
// it (theme / shortcuts / modal manager / dragging) is future work,
// not part of the webapp-folders refactor.
//
// One rule: panel order is a per-user preference, so only logged-in
// users can drag panels. Board POSTS are different — the board is
// open (v3.9 §4), so anyone can drag a post to re-order it
// (v3.11 §5); the order lives on the server (the `user_prefs`
// section for panels, the `posts` section for posts) — never in localStorage.
// (localStorage is still used for the *view*: theme, and the
// anonymous board view. The order is not a view.)

import { ICON_GROUPS } from "./icons";
import { highlight } from "./highlight";

/** v0.0.34 §4 — options for the ONE shared tag autocomplete
 *  (attachTagAutocomplete, below the dialog helpers).
 *  `format` is how a picked tag is written into the field:
 *  "hash" writes `#tag` (RemoteShell + tree-node forms, whose
 *  parsers strip the `#`), "bare" writes `tag` (Kanban + the
 *  ButtonBoard Tag Editor, whose parsers keep the text as-is).
 *  `separator` is what follows a picked tag when the field holds
 *  a LIST (space for the #-fields, ", " for the comma fields);
 *  `single` replaces the whole field (the Tag Editor's one-tag
 *  inputs). `getTags` overrides the tag pool for a page that
 *  already knows its own tags (RemoteShell's chips); without it
 *  the pool is the DOM + /api/search-index.
 *  `toggle` (v0.0.35, RemoteShell's #tag filter only) turns a
 *  pick into a toggle: picking a tag already present as a token
 *  REMOVES it instead of adding it, and the list marks
 *  already-on tags `active` + aria-pressed="true" so the user
 *  can see what is on. `onEnter` (v0.0.35, same filter) runs
 *  when Enter is pressed with NO option highlighted — the box
 *  closes first, then the callback runs (the filter scrolls to
 *  the first match); it fires whether the box was open or
 *  already closed. Both are opt-in: every other site keeps
 *  today's add behaviour and no Enter callback. */
export interface TagAutocompleteOptions {
  getTags?: () => string[];
  format?: "hash" | "bare";
  separator?: string;
  single?: boolean;
  onPick?: (tag: string) => void;
  toggle?: boolean;
  onEnter?: () => void;
}

declare global {
  interface Window {
    EUEditor?: { mount(el: HTMLElement): void };
    EUlaunchWidget?: (id: string, command?: number) => void;
    EULaunchNavJs?: (id: string) => void;
    /** Toggle the login modal (logged out) / account menu (logged in) — see toggleLoginModal. search.ts calls this for `\` as the first search character. */
    EUToggleLogin?: () => void;
    /** Promise-based confirm dialog — see confirmDialog. The
     *  optional labels relabel the buttons for one call only (the
     *  dirty-modal guard asks Discard / Keep editing); without them
     *  the buttons stay "Confirm" / "Cancel". */
    EUConfirm?: (title: string, message: string, okLabel?: string, cancelLabel?: string) => Promise<boolean>;
    /** v0.0.30 §protected-delete — the ONE two-step delete confirm.
     *  Asks the normal delete confirm first (firstTitle /
     *  firstMessage); when that passes AND the item is protected,
     *  asks a second, protection-specific confirm that names the
     *  item ("Are you really sure you want to delete "X"? It was
     *  marked as protected."). Resolves true only when every asked
     *  confirm was confirmed. Unprotected items get the one
     *  confirm only. Used by the board delete (this file), the
     *  widget delete (through its hx-on--confirm inline handler in
     *  widgets/mod.rs), and the board edit-modal delete below;
     *  CopyPasta has its own div modals instead, so it implements
     *  the same two steps natively in copypasta.ts. Kanban cards
     *  have no protected flag (see the v0.0.30 audit in the
     *  delivery notes), so kanban.ts keeps its single confirm —
     *  if a protected flag is ever added there, this is the helper
     *  to call, with kind "card". */
    Ad4ConfirmDelete?: (
      kind: string,
      name: string,
      isProtected: boolean,
      firstTitle: string,
      firstMessage: string,
    ) => Promise<boolean>;
    /** The user-dismiss path for dialogs — see requestClose. Asks
     *  first when the dialog is dirty (v3.4 §7). editor.ts uses it
     *  for the link dialog's Cancel button. */
    EURequestClose?: (dlg: HTMLDialogElement | null) => Promise<boolean>;
    /** The ONE shared toast (v0.0.4 §3) — app.ts's toast, exposed
     *  for page scripts (editor.ts, kanban.ts, copypasta.ts) that
     *  used to carry their own copies. */
    Ad4Toast?: (message: string, type?: "success" | "error") => void;
    /** v0.0.30 §undo-delete — the ONE undo toast (see Ad4Undo
     *  below). `show` offers Undo for one trash token; `fromResponse`
     *  reads the undo token/label off a delete response's headers
     *  and shows the toast when one is there (null when the
     *  response carried none — a delete the server could not stash).
     *  Page scripts (kanban.ts, copypasta.ts, remoteshell.ts) call
     *  it guarded, the same way they call Ad4Toast. */
    Ad4Undo?: {
      show(token: string, label: string): void;
      fromResponse(res: Response, fallbackLabel: string): string | null;
      windowMs: number;
    };
    /** The ONE 5-second change flash (v0.0.7 §6b) — see
     *  flashChanged below. Page scripts (manage.ts) call it
     *  guarded, the same way they call Ad4Toast. */
    Ad4FlashChanged?: (el: HTMLElement | null, opts?: { key?: string; ms?: number }) => void;
    /** The ONE shared modal drag/resize helper (v0.0.4 §2) — see
     *  makeDraggable / makeResizable below. CopyPasta's custom div
     *  modals wire themselves to it (guarded). */
    Ad4Modal?: {
      makeDraggable(el: HTMLElement, handleSelector?: string): void;
      makeResizable(el: HTMLElement): void;
    };
    /** The ONE drag story (v0.0.27 §5) — the shared drop-target
     *  computation every HTML5 drag in the app uses (board,
     *  widget board, panels, kanban, Manage tree rows). Exposed
     *  so the other bundles (kanban.ts, manage.ts — separate
     *  esbuild entries with no shared module) use the same
     *  functions; each keeps a local copy of the same lines as
     *  a fallback for when app.js has not loaded. */
    Ad4Drag?: {
      /** Row under the pointer, or the nearest row BELOW it when
       *  the pointer is in a gap / below the last row. */
      rowBelow(container: HTMLElement, selector: string, clientY: number): HTMLElement | null;
      /** Before (false) or after (true) the row, from the
       *  pointer's fraction down the row and the drag direction
       *  (startY is the dragstart clientY; null = no direction). */
      after(rect: { top: number; height: number }, clientY: number, startY: number | null): boolean;
      /** Show (or clear, with null) the landing line on a row:
       *  an inline box-shadow above (before) or below (after)
       *  it — the same 3px accent line the Button Board's
       *  .bb-drop-before / .bb-drop-after rules draw, inline so
       *  no stylesheet change is needed. */
      setSlot(row: HTMLElement | null, after: boolean | null): void;
      clearSlots(container: HTMLElement, selector: string): void;
    };
    /** htmx, loaded as /static/htmx.min.js (deferred, before this
     *  bundle). Only `process` is used here — see processHtmx. */
    htmx?: { process(elt: Element): void };
    /** v0.0.34 §4 — the ONE shared tag autocomplete (see
     *  attachTagAutocomplete below). Page scripts (kanban.ts,
     *  remoteshell.ts) call it guarded, the same way they call
     *  Ad4Toast; this file wires the #modal node/bookmark forms
     *  and the ButtonBoard Tag Editor itself. */
    Ad4TagAutocomplete?: {
      attach(input: HTMLInputElement, opts?: TagAutocompleteOptions): void;
      tags(extra?: () => string[]): string[];
    };
  }
}

const $ = (s: string, root: ParentNode = document) => root.querySelector(s) as HTMLElement | null;
const $$ = (s: string, root: ParentNode = document) => Array.from(root.querySelectorAll(s)) as HTMLElement[];

// v3.15 §2 — toasts go in the #toasts container (top-right, fixed;
// see panels.css), NOT in document.body. Appending to body made
// them plain block divs at the END of the page — that is why they
// showed up at the bottom of the window. kanban.ts and editor.ts
// already used #toasts; this one was the odd one out, so every
// toast in the app now shares the one location.
//
// v0.0.4 §3 — this is now the ONE toast in the app. editor.ts,
// kanban.ts and copypasta.ts used to carry their own copies (same
// markup, same 2600 ms timing, three places to drift — CopyPasta's
// even lived in a different container, #cp-toasts bottom-right, with
// its own 3000 ms timing and icon). They now call window.Ad4Toast
// (this function) instead; there is exactly one toast definition
// left in frontend/src. `type` is optional on purpose: callers that
// pass nothing get the plain toast every existing call site already
// shows (the Manage navigation-position toast is one of those —
// its look is unchanged), "error" adds the .error border (panels.css
// --danger), "success" adds the .ok border (--accent).
function toast(message: string, type?: "success" | "error") {
  const box = document.getElementById("toasts");
  const t = document.createElement("div");
  t.className = `toast${type === "error" ? " error" : type === "success" ? " ok" : ""}`;
  t.textContent = message;
  (box ?? document.body).appendChild(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 400); }, 2600);
}

// v0.0.29 §3 — the hidden-app redirect landing (the server half is
// pages.rs `hidden_app_redirect`). A denied page visit answers 303
// to `/?denied=<app-id>&reason=<login|disabled>[&why=<gate>]`, and
// this turns that query into the toast (+ the login modal for
// anonymous viewers). The query carries only the app's id slug —
// the display name comes from the map below, so the URL never
// leaks more than the name, and an unknown id is prettified, never
// rendered as HTML (toast uses textContent). `why` names the gate
// that blocked (cleaner only — see dnsdhcp/mod.rs `page_gate`);
// an unknown or absent `why` falls back to the generic disabled
// sentence. The query is stripped with replaceState FIRST, so a
// refresh or a back-navigation never re-toasts or re-opens the
// modal. Runs at the end of init (after autofocusHomeSearch),
// because opening the login modal must win the focus.
const DENIED_APP_NAMES: Record<string, string> = {
  board: "Message Board",
  widgets: "Widgets",
  links: "Links",
  buttonboard: "Button Board",
  copypasta: "CopyPasta",
  remoteshell: "RemoteShell",
  kanban: "Kanban",
  "dns-dhcp-cleaner": "DNS/DHCP Cleaner",
  "ad-tools": "Active Directory / DNS tools",
};
const DENIED_WHY_MESSAGES: Record<string, string> = {
  "dns-dhcp-cleaner:master":
    "DNS/DHCP Cleaner is disabled — turn on “Active Directory / DNS tools” in Manage (Site settings, /admin/tree).",
  "dns-dhcp-cleaner:apps":
    "DNS/DHCP Cleaner is off — turn on at least one visibility box on Manage (/admin/tree), in the Pages & sections section.",
  "dns-dhcp-cleaner:ad-switch":
    "DNS/DHCP Cleaner is disabled in Active Directory settings (/admin/ad) — turn on “Enable DNS/DHCP Cleaner” there.",
  "dns-dhcp-cleaner:own-switch":
    "DNS/DHCP Cleaner is disabled in its own settings — turn on “Enable cleaner” in the Settings section of the cleaner page.",
  "ad-tools:master":
    "Active Directory / DNS tools are disabled — turn on “Active Directory / DNS tools” in Manage (Site settings, /admin/tree).",
};
function handleDeniedRedirect() {
  const params = new URLSearchParams(window.location.search);
  const denied = params.get("denied");
  if (!denied) return;
  const reason = params.get("reason") === "disabled" ? "disabled" : "login";
  const why = params.get("why") ?? "";
  window.history.replaceState(null, "", window.location.pathname);
  const name = DENIED_APP_NAMES[denied]
    ?? denied.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  if (reason === "login" && !loggedIn()) {
    toast(`You tried to access ${name}, but it requires a login`, "error");
    toggleLoginModal();
    return;
  }
  toast(DENIED_WHY_MESSAGES[`${denied}:${why}`] ?? `${name} is disabled — enable it in Manage`, "error");
}

// ------------------------------------------------------------------
// ONE drag story (v0.0.27 §5) — the shared drop-target computation
// every HTML5 drag in the app uses, so a fix in one place is a fix
// everywhere. The audit behind it is in
// notes/CHANGELOG-v0.0.27-fragment-drag-search.md; the short version:
//   * Message board, widget board, panels, kanban cards/columns,
//     Manage Pages & sections rows, Manage tree rows: all HTML5
//     DnD (no pointer-based drag anywhere). The Button Board's
//     tiles are the same API in an inline script in pages.rs.
//   * Two real bugs kept coming back. (1) A dragenter that is
//     never cancelled: Chrome only keeps dispatching dragover —
//     and only fires drop — on elements whose dragenter was
//     cancelled. Kanban had NO dragenter handler (drops never
//     fired at all — reproduced in the browser harness), and the
//     widget list only cancelled it on rows, never in the 8px gap
//     between them (a gap release fired no drop either).
//     (2) The drop slot is the row's vertical midpoint, but a
//     single-line post's grip/title sit at 0.566 of its 74px row
//     (the visible summary is only 40px), so "drop it on that
//     post" always landed AFTER it — with no indicator showing
//     which side would win, the same aim landed on different
//     sides depending on the exact pixel.
//   * The shared rules, in order:
//       1. dragenter is ALWAYS cancelled over a valid target.
//       2. The target row is the row under the pointer, or — in
//          a gap, or below the last row — the nearest row BELOW
//          the pointer (a gap belongs to the row below it).
//       3. The slot is the pointer's fraction down the row:
//          clearly above the middle band (< 0.35) is before,
//          clearly below it (> 0.65) is after, and inside the
//          band the DRAG DIRECTION decides (moving down lands
//          after, moving up lands before) — so dropping on a
//          post's grip/title, which sits in the band, follows the
//          gesture instead of a sub-pixel coin flip.
//       4. The landing is SHOWN while dragging (an inline
//          box-shadow line above/below the target row) and the
//          drop commits through the SAME computation — indicator
//          and commit can never disagree.
//       5. Commit is server-confirmed, then re-render; no
//          optimistic DOM move that can diverge (the panel drag
//          is the one exception: it moves the DOM and reverts it
//          if the save fails — see savePanelOrder).
//   These live up here, right after the toast, so the jsdom
//   harnesses (which extract app.ts by markers, helpers first)
//   get them with the helpers.
// ------------------------------------------------------------------

/** The row a drag event belongs to: the row under the pointer, or
 *  the nearest row BELOW it when the pointer is in a gap between
 *  rows (where the event target is the container itself) or below
 *  them all (the last row — a drop there lands after it). */
function ad4RowBelow(container: HTMLElement, selector: string, clientY: number): HTMLElement | null {
  const rows = [...container.querySelectorAll(selector)] as HTMLElement[];
  if (!rows.length) return null;
  for (const r of rows) {
    if (r.getBoundingClientRect().top > clientY) return r;
  }
  return rows[rows.length - 1];
}

/** Before (false) or after (true) the row. `startY` is the
 *  dragstart clientY (null when the drag did not record one): in
 *  the middle band the drag direction decides, so a drop on a
 *  row's grip/title follows the gesture. */
function ad4After(rect: { top: number; height: number }, clientY: number, startY: number | null): boolean {
  const frac = (clientY - rect.top) / Math.max(rect.height, 1);
  if (frac < 0.35) return false;
  if (frac > 0.65) return true;
  if (startY === null) return frac > 0.5;
  return clientY >= startY;
}

/** The landing line: an inline 3px accent shadow above the row
 *  (before) or below it (after). `null` clears it. Inline on
 *  purpose — the stylesheets are owned by another worker this
 *  round, and the values are the Button Board's .bb-drop-before /
 *  .bb-drop-after rules exactly. */
function ad4SetSlot(row: HTMLElement | null, after: boolean | null): void {
  if (!row) return;
  row.style.boxShadow = after === null ? "" : after ? "0 3px 0 0 var(--accent)" : "0 -3px 0 0 var(--accent)";
}

function ad4ClearSlots(container: HTMLElement, selector: string): void {
  container.querySelectorAll(selector).forEach((r) => {
    (r as HTMLElement).style.boxShadow = "";
  });
}

window.Ad4Drag = {
  rowBelow: ad4RowBelow,
  after: ad4After,
  setSlot: ad4SetSlot,
  clearSlots: ad4ClearSlots,
};

// window.Ad4Toast sits AFTER the drag helpers on purpose: the jsdom
// harnesses extract app.ts from `const $ = ` to this line, and the
// board drag code they also extract calls ad4After — if this line
// came first, the helpers would fall outside the extraction and the
// harness would die with "ad4After is not defined".
window.Ad4Toast = toast;

// ------------------------------------------------------------------
// v0.0.30 §undo-delete — the ONE undo toast (Lock's "savestate"
// rule: ANY delete must be undoable from the page where it
// happened). Every delete handler on the server stashes the
// deleted item whole in `data/trash.json` (see backend/src/trash.rs)
// and hands the browser a one-time token — in a response header
// (`X-Ad4-Undo-Token` / `X-Ad4-Undo-Label`), in the delete's
// redirect (`?undo=<token>&undo_label=<label>`), or in a JSON
// body (`undo_token`). This is the single place that turns a token
// into the toast: "Deleted “X” [Undo] [×]" with a countdown bar
// for UNDO_WINDOW_MS (20 s, the same number as the server's
// `UNDO_WINDOW_SECS` — keep them in step).
//
// How a toast survives a reload: `show` records the pending undo
// in sessionStorage (`ad4-pending-undo`, a LIST — two quick
// deletes give two toasts, and the second never eats the first),
// and `initPendingUndos` (called at the bottom of this file)
// re-shows every entry that has not expired yet, with the time
// remaining. A manual F5 inside the window therefore keeps the
// Undo button; closing the tab drops it (sessionStorage is
// per-tab), and the server entry itself expires after 5 minutes
// anyway. Undo, dismiss and expiry all forget the entry, so a
// spent token is never offered twice.
//
// Undo itself is one POST to /api/undo/{token} — no login is
// needed, the token IS the permission (a random 128-bit uuid the
// delete only ever showed to the browser that did it). On
// success the page reloads, so the restored item is visible
// wherever it lives (board, nav, search index); on failure the
// toast says why and the page is left alone.
// ------------------------------------------------------------------
const UNDO_WINDOW_MS = 20_000;
const UNDO_PENDING_KEY = "ad4-pending-undo";

interface PendingUndo {
  token: string;
  label: string;
  expiresAt: number;
}

function readPendingUndos(): PendingUndo[] {
  try {
    const raw = sessionStorage.getItem(UNDO_PENDING_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as PendingUndo[];
    if (!Array.isArray(list)) return [];
    return list.filter((u) => u && typeof u.token === "string" && typeof u.expiresAt === "number");
  } catch {
    return [];
  }
}

function writePendingUndos(list: PendingUndo[]): void {
  try {
    if (list.length === 0) sessionStorage.removeItem(UNDO_PENDING_KEY);
    else sessionStorage.setItem(UNDO_PENDING_KEY, JSON.stringify(list));
  } catch {
    /* private mode / storage full: the toast still shows, it just
       will not survive a reload — the server entry is unaffected. */
  }
}

function forgetPendingUndo(token: string): void {
  writePendingUndos(readPendingUndos().filter((u) => u.token !== token));
}

function decodeUndoLabel(raw: string | null): string {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function showUndoToast(token: string, label: string, expiresAt?: number): void {
  const box = document.getElementById("toasts");
  if (!box) return;
  const until = expiresAt ?? Date.now() + UNDO_WINDOW_MS;
  const remaining = until - Date.now();
  if (remaining <= 0) return;
  // A toast for this token already on screen (a re-show after a
  // reload races the old one) is a duplicate — keep the first.
  if (box.querySelector(`[data-undo-token="${CSS.escape(token)}"]`)) return;
  const cleanLabel = label.trim() || "Deleted item";
  writePendingUndos([
    ...readPendingUndos().filter((u) => u.token !== token && u.expiresAt > Date.now()),
    { token, label: cleanLabel, expiresAt: until },
  ]);
  const t = document.createElement("div");
  t.className = "toast undo show";
  t.dataset.undoToken = token;
  const msg = document.createElement("span");
  msg.className = "undo-msg";
  msg.textContent = `Deleted “${cleanLabel}”`;
  const undoBtn = document.createElement("button");
  undoBtn.type = "button";
  undoBtn.className = "undo-btn";
  undoBtn.textContent = "Undo";
  const dismissBtn = document.createElement("button");
  dismissBtn.type = "button";
  dismissBtn.className = "undo-dismiss";
  dismissBtn.textContent = "×";
  dismissBtn.setAttribute("aria-label", "Dismiss");
  const bar = document.createElement("div");
  bar.className = "undo-bar";
  t.append(msg, undoBtn, dismissBtn, bar);
  box.appendChild(t);
  // The countdown bar drains over the time REMAINING (a re-show
  // after a reload starts part-drained, not full).
  requestAnimationFrame(() => {
    bar.style.transition = `width linear ${remaining}ms`;
    bar.style.width = "0%";
  });
  const expire = () => {
    forgetPendingUndo(token);
    t.classList.remove("show");
    setTimeout(() => t.remove(), 400);
  };
  const timer = window.setTimeout(expire, remaining);
  const clear = () => {
    window.clearTimeout(timer);
    t.remove();
  };
  dismissBtn.addEventListener("click", () => {
    forgetPendingUndo(token);
    clear();
  });
  undoBtn.addEventListener("click", async () => {
    undoBtn.setAttribute("disabled", "");
    undoBtn.textContent = "Undoing…";
    forgetPendingUndo(token);
    try {
      const res = await fetch(`/api/undo/${encodeURIComponent(token)}`, { method: "POST" });
      if (!res.ok) {
        const why = (await res.text()).trim();
        clear();
        toast(why || "Could not undo that — the undo window may have expired.", "error");
        return;
      }
      clear();
      toast(`Restored “${cleanLabel}” ✓`, "success");
      // The restore is server-side and complete; reload so every
      // view of the item (list, nav, search) shows it again.
      location.reload();
    } catch {
      clear();
      toast("Could not undo that — please check your connection and try again.", "error");
    }
  });
}

/** Read the undo token/label off a delete response's headers and
 *  show the toast when one is there. Returns the token, or null
 *  when the response carried none (the caller then falls back to
 *  its plain "Deleted ✓" toast). The label header is
 *  percent-encoded server-side (trash.rs `encode_label`); the
 *  fallback is only for responses that predate the header. */
function undoFromResponse(res: Response, fallbackLabel: string): string | null {
  const token = res.headers.get("x-ad4-undo-token");
  if (!token) return null;
  const label = decodeUndoLabel(res.headers.get("x-ad4-undo-label")) || fallbackLabel;
  showUndoToast(token, label);
  return token;
}

/** Re-show pending undos after a load: the `?undo=` (+
 *  `?undo_label=`) a redirect delete landed on, and any entries
 *  `showUndoToast` recorded in sessionStorage before a reload.
 *  Both params are stripped with replaceState FIRST, so a refresh
 *  or a back-navigation never re-offers an already-shown undo.
 *  Unknown/expired tokens simply never toast — the server 404s
 *  them if Undo is somehow still clicked. */
function initPendingUndos(): void {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("undo");
  if (token) {
    const label = decodeUndoLabel(params.get("undo_label")) || "Deleted item";
    params.delete("undo");
    params.delete("undo_label");
    const rest = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
    showUndoToast(token, label);
  }
  const now = Date.now();
  for (const u of readPendingUndos()) {
    if (u.expiresAt > now) showUndoToast(u.token, u.label, u.expiresAt);
  }
  writePendingUndos(readPendingUndos().filter((u) => u.expiresAt > now));
}

window.Ad4Undo = { show: showUndoToast, fromResponse: undoFromResponse, windowMs: UNDO_WINDOW_MS };

// ------------------------------------------------------------------
// 5-second change flash (v0.0.7 §6b) — the ONE flash in the app.
//
// Every Manage save (site setting, visibility checkbox, shortcut
// add/edit, link-tree edit, user add/edit, theme pick, flyout
// delay, nav position) flashes the changed row — or its section,
// when the change has no single row — blue for 5 seconds. This
// replaces the v3.13 §2 tree-only `.flash` (2.5s, tree rows only):
// revealTreeNode() below now calls this, and manage.ts calls it
// for every fetch-save, so there is one class (.row-changed, see
// panels.css), one colour (the hover blue deepened with accent)
// and one 5s mechanism. Re-flashing an element that is already
// flashing restarts the 5s (the class is removed + re-added, with
// a forced reflow so the animation restarts, and the old timer is
// cleared), so a rapid second save cannot leave a stale timer
// removing the new flash early.
//
// The 5s timer vs the 900 ms reload: a Manage save reloads the
// page 900 ms after success (manage.ts scheduleReload), which
// would kill a live flash at 0.9s. So a flash with a `key` is also
// stashed in sessionStorage (key + deadline); manage.ts reads the
// stash on load (restoreFlashes) and re-applies the flash to the
// FRESH row/section for the REMAINING time — the timer survives
// the re-render. Keys are stable across a reload: `form:<form id>`
// (the form re-derives its row/section), `section:<section id>`,
// `tree:<node id>`, `user:<username>`. A flash without a key is
// live-only (no re-render to survive). Stash access is guarded:
// private mode can throw on sessionStorage, and then the flash
// is simply live-only instead of crashing the save.
const FLASH_MS = 5000;
const FLASH_CLASS = "row-changed";
const FLASH_STORE_KEY = "ad4-row-changed";
const flashTimers = new WeakMap<HTMLElement, number>();

interface FlashEntry {
  key: string;
  until: number;
}

function flashChanged(el: HTMLElement | null, opts: { key?: string; ms?: number } = {}): void {
  if (!el) return;
  const ms = opts.ms ?? FLASH_MS;
  const prev = flashTimers.get(el);
  if (prev !== undefined) window.clearTimeout(prev);
  // Remove + re-add restarts the CSS animation; the reflow forces
  // the browser to notice the removal first.
  el.classList.remove(FLASH_CLASS);
  void el.offsetWidth;
  // Guarded like the manage.ts fallback: a style-less element
  // must not crash the save that flashes it.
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
  if (!opts.key) return;
  try {
    const raw = sessionStorage.getItem(FLASH_STORE_KEY);
    const entries: FlashEntry[] = raw ? (JSON.parse(raw) as FlashEntry[]) : [];
    const now = Date.now();
    const kept = entries.filter((e) => e.until > now && e.key !== opts.key);
    kept.push({ key: opts.key, until: now + ms });
    sessionStorage.setItem(FLASH_STORE_KEY, JSON.stringify(kept));
  } catch {
    // sessionStorage unavailable — the flash is live-only.
  }
}

window.Ad4FlashChanged = flashChanged;

// Logged in iff the top bar shows the username (the `.who` span is
// only rendered for a logged-in viewer — see layout.rs). Do NOT use a
// body data attribute for this: there isn't one, and inventing one in
// JS would silently break every logged-in-only check below.
const loggedIn = () => !!document.querySelector(".who");

// ------------------------------------------------------------------
// Themes (10 names, v3 §3 + v3.1 §1)
// ------------------------------------------------------------------
//
// The theme lives on <html data-theme="…"> — the CSS hooks off
// `:root[data-theme="…"]`. The server renders the same attribute, and
// the inline <head> script in layout.rs sets it before first paint
// (cookie, else the site default, else the OS preference), so there
// is no theme flash.

const THEMES = ["dark", "light", "ocean", "forest", "sunset", "lavender", "solar", "mono", "glass-dark", "glass-light"];

/** The Manage setting (v3.9 §1), rendered as
 *  `data-allow-saved-theme` on <html> by the server. When false, a
 *  picked theme is never saved anywhere — the page always follows
 *  the OS. Defaults to true when the attribute is missing. */
function allowSavedTheme(): boolean {
  return document.documentElement.dataset.allowSavedTheme !== "false";
}

function getCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function setThemeCookie(theme: string) {
  document.cookie = `eu_theme=${theme}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
}

function clearThemeCookie() {
  document.cookie = `eu_theme=; path=/; max-age=0; SameSite=Lax`;
}

function osTheme(): string {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** The site default theme for a visitor with no saved choice
 *  (v0.0.2, `SiteConfig.default_theme`, rendered as
 *  `data-default-theme` on <html> by layout.rs): "system" = follow
 *  the OS, else one of the ten names. An unknown value is "system"
 *  — a hand-edited config cannot inject an arbitrary theme name. */
function defaultTheme(): string {
  const d = document.documentElement.dataset.defaultTheme ?? "system";
  return THEMES.includes(d) ? d : "system";
}

/** Are we following the OS right now (no saved choice)? v3.10 §2:
 *  the navbar picker no longer has a "System" entry, so this flag —
 *  not the picker's value — is what says "following the OS". The
 *  picker itself always shows a concrete theme: the OS-derived one
 *  (Light or Dark) while following, the saved one after a choice. */
let followingOs = false;

function currentTheme(): string {
  return document.documentElement.dataset.theme || "dark";
}

/** Apply a theme to the page. `persist` means "write it to
 *  localStorage + cookie" — only an explicit user choice does
 *  that, and only when the Manage setting allows it. */
function applyTheme(theme: string, persist: boolean) {
  document.documentElement.dataset.theme = theme;
  if (persist) {
    localStorage.setItem("eu_theme", theme);
    setThemeCookie(theme);
  }
  const picker = $("#theme-picker") as HTMLSelectElement | null;
  if (picker) picker.value = theme;
  updateThemePickerLabel(theme);
}

/** Display label for a theme name ("Glass Dark", not "glass-dark"). */
function themeLabel(theme: string): string {
  if (theme === "system") return "System";
  if (theme === "glass-dark") return "Glass Dark";
  if (theme === "glass-light") return "Glass Light";
  return theme.charAt(0).toUpperCase() + theme.slice(1);
}

/** Announce the current theme on the picker itself, and that the
 *  mouse wheel over it changes the theme (v3.1 §5). While following
 *  the OS (v3.10 §2) the label says so — a tooltip, not a dropdown
 *  entry — so the picker can show "Light" while the OS is what is
 *  really choosing it. The picker lives on the Manage page now
 *  (v0.0.2); this only runs when it is on the page. */
function updateThemePickerLabel(theme?: string) {
  const picker = $("#theme-picker") as HTMLSelectElement | null;
  if (!picker) return;
  const label = `Theme: ${themeLabel(theme ?? picker.value)}${followingOs ? " (following OS)" : ""} — scroll over the picker to change theme`;
  picker.title = label;
  picker.setAttribute("aria-label", label);
}

/** Follow the OS live (v3.9 §1): when the OS flips dark <-> light
 *  while the page is open and there is no saved choice, the page
 *  follows it. Attached once; the listener re-checks the
 *  `followingOs` flag each time (v3.10 §2 — the picker no longer
 *  carries a "system" value to test), so a saved choice stops it
 *  from firing — unless saved themes are disallowed, in which case
 *  the OS always wins. */
let osListenerAttached = false;
function followOs() {
  if (osListenerAttached || !window.matchMedia) return;
  osListenerAttached = true;
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (!followingOs && allowSavedTheme()) return;
    applyTheme(osTheme(), false);
  });
}

function syncTheme() {
  // v3.9 §1 — the fix for "Windows dark mode, reboot, page still
  // light": a saved choice (cookie, then localStorage) wins, but
  // ONLY when the Manage setting allows saved themes. With no saved
  // choice, the SITE DEFAULT wins (v0.0.2: a concrete theme from
  // Manage → Site settings, or "system" = follow the OS) — and the
  // OS value is NOT saved. The old code saved it on first load,
  // freezing the OS value at that moment into a permanent choice, so
  // a later OS change (or a reboot into dark mode) never took effect.
  // v3.10 §2: the picker shows the OS-derived theme (Light or Dark)
  // while following — applyTheme sets its value — there is no
  // "System" entry any more, and `followingOs` is what remembers
  // the state. `followingOs` is true only while actually following
  // the OS: a concrete site default is a choice, not OS-following,
  // so an OS change must not override it (followOs checks the flag).
  const saved = allowSavedTheme() ? (getCookie("eu_theme") || localStorage.getItem("eu_theme")) : null;
  if (saved && THEMES.includes(saved)) {
    followingOs = false;
    applyTheme(saved, false);
  } else if (allowSavedTheme() && defaultTheme() !== "system") {
    // A concrete site default — but only when saved themes are
    // allowed at all: with allow_saved_theme off (v3.9 §1) the OS
    // always wins, over the site default too (same rule as the
    // first-paint script in layout.rs).
    followingOs = false;
    applyTheme(defaultTheme(), false);
  } else {
    followingOs = true;
    applyTheme(osTheme(), false);
  }
  followOs();
}

/** POST /prefs/theme (form-encoded, as today) and apply the theme in
 *  place. Unknown names are refused here (the server 400s them too).
 *  v0.0.6 §14 (Manage form audit): a failed save used to be
 *  swallowed silently (`.catch(() => {})`, no `r.ok` check) — the
 *  theme looked applied but wasn't saved. Now it toasts the failure
 *  with the status, so the browser and the server can't disagree
 *  in silence. */
async function postTheme(theme: string) {
  // /prefs/theme is a form endpoint (the no-JS theme form posts the
  // same form), so send it form-encoded, not JSON.
  try {
    const r = await fetch("/prefs/theme", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Requested-With": "fetch" },
      body: new URLSearchParams({ theme }),
    });
    if (!r.ok) toast(`Theme did not save (${r.status}) — try again.`, "error");
  } catch {
    toast("Theme did not save — could not reach the server.", "error");
  }
}

function setTheme(theme: string) {
  if (theme === "system") {
    // "Follow the OS": clear the saved choice everywhere (the
    // server clears the server-side pref and expires the cookie
    // too) and apply the OS theme without saving it. The picker
    // shows the OS-derived theme (v3.10 §2) — applyTheme sets its
    // value — and `followingOs` remembers the state. This path is
    // no longer reachable from the Manage picker (it has no System
    // entry); it stays as the programmatic "follow the OS" call,
    // used when the Manage setting disallows saved themes.
    localStorage.removeItem("eu_theme");
    clearThemeCookie();
    followingOs = true;
    applyTheme(osTheme(), false);
    void postTheme("system");
    return;
  }
  if (!THEMES.includes(theme)) return;
  // An explicit choice: save it only when the Manage setting
  // allows saved themes. When it doesn't, the choice applies for
  // this page only (the server wouldn't save it either).
  followingOs = false;
  const persist = allowSavedTheme();
  applyTheme(theme, persist);
  if (persist) void postTheme(theme);
}

// v0.0.2: the live clock is gone — the top bar has no #clock any
// more (layout.rs), and nothing else read the time. Deleted, not
// moved: the "Server time" widget still shows the time on demand.

// ------------------------------------------------------------------
// Modal manager — every <dialog> in the page shell (layout.rs).
//
// Behaviour, same for all modals:
//   * red ✕ button top right (data-action="close-dialog") closes it
//   * drag it by its title (.modal-title): pointer drag moves it
//   * bottom-right resize: native, CSS `resize: both` on the dialog
//   * double-click the title: maximize / restore
//   * Esc: the browser's native dialog behaviour closes ONLY the
//     topmost dialog, leaving the others (and their z-order) intact
//   * dirty-modal guard (v3.4 §7): if the user has typed or changed
//     anything in a dialog, backdrop click / ✕ / Cancel / Esc / `\`
//     closing it asks "Close without saving?" first (Discard / Keep
//     editing, via EUConfirm) instead of silently dropping the text.
//     A clean dialog still closes at once. See isDirty / requestClose
//     below; the confirm modal itself is never guarded.
//   * login modal is always brought to the front when it is opened:
//     opening a dialog puts it on top of the top layer, and
//     bringToFront() re-opens an already-open dialog so it moves up
//
// Why close + re-open to "bring to front"? A <dialog> lives in the
// browser's top layer, where z-index does not apply — the last dialog
// opened is the one on top. Closing and immediately re-opening the
// same dialog moves it to the top without losing its content.
// ------------------------------------------------------------------

const DIALOG_IDS = ["login-modal", "widget-modal", "navjs-modal", "modal", "confirm-modal"];

function dialog(id: string): HTMLDialogElement | null {
  return document.getElementById(id) as HTMLDialogElement | null;
}

/** Tag a dialog's title so dragging / double-click can find it.
 *  The #modal title lives inside the loaded form, so it is tagged
 *  after every htmx swap into #modal-body too. */
function tagModalTitle(dlg: HTMLDialogElement) {
  const h = dlg.querySelector("h2");
  if (h && !h.classList.contains("modal-title")) h.classList.add("modal-title");
}

function openDialog(id: string) {
  const dlg = dialog(id);
  if (!dlg) return;
  tagModalTitle(dlg);
  if (dlg.open) {
    // Already open: bring it to the front (top of the top layer).
    // The `close` listener below clears the dirty flag on close, so
    // preserve it across this close + re-open: the user has not
    // discarded anything, they only moved the dialog to the front.
    const wasDirty = dirtyDialogs.has(dlg);
    dlg.close();
    if (wasDirty) dirtyDialogs.add(dlg);
  }
  dlg.showModal();
  dlg.classList.remove("maximized");
  // v0.0.4 §2: the shared resize grip (makeResizable is idempotent,
  // so re-opening never adds a second one). Native CSS `resize:
  // both` still applies too — a dialog resizes either way.
  makeModalResizable(dlg);
  dlg.style.left = "";
  dlg.style.top = "";
  dlg.style.margin = "";
  // Autofocus (v3.1 §4, fixed in v3.2 §7, extended v3.12 §3): the
  // first VISIBLE field inside the dialog — the old selector was
  // just `input, ...`, and a hidden input matches `input`. The login
  // form's FIRST input in DOM order is the hidden `next` field
  // (layout.rs), so focus used to land on an invisible field and the
  // username never got it. Skipping [type="hidden"] fixes every
  // dialog at once; the login modal additionally focuses its
  // username by name (see toggleLoginModal), so it never depends on
  // DOM order again. v3.12 §3: a field carrying the `autofocus`
  // attribute wins over DOM order — the node form's Title has it
  // (admin.rs), but the Type <select> sits before Title in the DOM,
  // so without this the "Add item" modal opened on the dropdown
  // instead of Title. (The attribute alone does nothing here: it
  // only fires on initial page load, and these forms arrive via
  // htmx, so the manager must honour it.)
  const first = (dlg.querySelector("[autofocus]") as HTMLElement | null)
    ?? (dlg.querySelector("input:not([type='hidden']), textarea, select") as HTMLElement | null);
  (first ?? dlg).focus();
}

function closeDialog(dlg: HTMLDialogElement | null) {
  if (!dlg || !dlg.open) return;
  dlg.close();
}

/** Focus the first field of an open dialog (v0.0.33 autofocus
 *  sweep): the field carrying `autofocus` wins, else the first
 *  visible input / textarea / select — the same rule openDialog
 *  uses above. The attribute alone does nothing for a form that
 *  arrives by htmx: `autofocus` only fires on initial page load,
 *  so the opener must honour it. #modal is shown by the
 *  htmx:afterSwap handler (showModal directly, never through
 *  openDialog) and by editNodeFromSearch, so its forms — node
 *  add/edit, user add/edit/clone, bookmark add/edit, tree
 *  rename/clone, kanban card/column — never got this until now:
 *  Chrome happened to honour the attribute on insertion for some
 *  of them (node Title, user Username) and not for others (kanban
 *  card landed on a button), which is exactly the inconsistency
 *  the sweep removes. Every #modal form's first field is its
 *  Title/Username/Name, so the fallback covers forms whose
 *  markup carries no `autofocus` (bookmarks.rs). */
function focusDialogFirstField(dlg: HTMLDialogElement | null): void {
  if (!dlg) return;
  const first = (dlg.querySelector("[autofocus]") as HTMLElement | null)
    ?? (dlg.querySelector("input:not([type='hidden']), textarea, select") as HTMLElement | null);
  (first ?? dlg).focus();
}

function anyDialogOpen(): boolean {
  return DIALOG_IDS.some((id) => dialog(id)?.open);
}

// ------------------------------------------------------------------
// Tag autocomplete (v0.0.34 §4) — ONE shared helper, used
// everywhere a tag is filtered or entered. Do NOT hand-roll
// another one per page: RemoteShell, Kanban, the #modal
// node/bookmark forms and the ButtonBoard Tag Editor all call
// attachTagAutocomplete (exposed as window.Ad4TagAutocomplete).
//
// Behaviour, identical at every site:
//   * the suggestion list appears on focus AND on click, showing
//     every known tag when the current token is empty, and
//     narrowing as you type (prefix matches first, then
//     substring matches, max 10);
//   * ArrowDown / ArrowUp move through the list, Enter / Tab
//     picks the highlighted one, Esc closes, a mouse click picks;
//   * picking replaces ONLY the token under the caret (the text
//     after the last space or comma) and dispatches an `input`
//     event, so a filter input re-filters at once;
//   * when no tag matches, the list simply hides — free text is
//     still allowed wherever it was allowed before (the helper
//     never validates, never blocks a save).
//  Opt-in (v0.0.35, RemoteShell's #tag filter only — see
//  TagAutocompleteOptions): `toggle` makes a pick REMOVE a tag
//  that is already a token (options already on are marked
//  `active` + aria-pressed="true"), and `onEnter` runs when
//  Enter is pressed with no option highlighted (box closes
//  first, then the callback). Neither changes any other site.
// The pool is the tags the page already shows (RemoteShell chips,
// Kanban card tags, `.chip` labels, the embedded #search-index)
// PLUS a cached GET /api/search-index (its entries carry `g`
// tag arrays) — so a tag that exists only in the other tree
// still suggests. A failed fetch just leaves the DOM pool.
// Tags are stored BARE in the pool (no `#`); `format` decides
// how a pick is written back (see TagAutocompleteOptions).
// ------------------------------------------------------------------

let tagPoolCache: string[] | null = null;
let tagPoolFetch: Promise<string[]> | null = null;

function collectDomTags(): string[] {
  const out: string[] = [];
  const push = (raw: string | null | undefined) => {
    if (!raw) return;
    const t = raw.trim().replace(/^#+/, "");
    if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  };
  document.querySelectorAll<HTMLElement>("[data-rs-chip-tag]").forEach((el) => push(el.dataset.rsChipTag));
  document.querySelectorAll<HTMLElement>(".kanban-tag").forEach((el) => push(el.textContent));
  document.querySelectorAll<HTMLElement>(".chip").forEach((el) => push(el.textContent));
  const rawIndex = document.getElementById("search-index");
  if (rawIndex) {
    try {
      const entries = JSON.parse(rawIndex.textContent || "[]") as { g?: string[] }[];
      entries.forEach((e) => (e.g || []).forEach((g) => push(g)));
    } catch {
      /* a malformed embedded index just contributes nothing */
    }
  }
  return out;
}

function fetchTagPool(): Promise<string[]> {
  if (tagPoolCache) return Promise.resolve(tagPoolCache);
  if (!tagPoolFetch) {
    tagPoolFetch = fetch("/api/search-index")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: unknown) => {
        const tags: string[] = [];
        if (Array.isArray(data)) {
          (data as { g?: string[] }[]).forEach((e) =>
            (e.g || []).forEach((g) => {
              const t = String(g).trim().replace(/^#+/, "");
              if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
            }),
          );
        }
        tagPoolCache = tags;
        return tags;
      })
      .catch(() => []);
  }
  return tagPoolFetch;
}

/** Every known tag, bare, sorted: the DOM pool first, then the
 *  fetched pool (once it lands). `extra` is a page's own pool
 *  (RemoteShell's chips + item tags) merged in front. */
function allKnownTags(extra?: () => string[]): string[] {
  const out: string[] = [];
  const pushAll = (list: string[]) => {
    for (const raw of list) {
      const t = String(raw).trim().replace(/^#+/, "");
      if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    }
  };
  if (extra) {
    try {
      pushAll(extra());
    } catch {
      /* a page pool that throws contributes nothing */
    }
  }
  pushAll(collectDomTags());
  if (tagPoolCache) pushAll(tagPoolCache);
  return out.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

function attachTagAutocomplete(input: HTMLInputElement, opts: TagAutocompleteOptions = {}): void {
  if (input.dataset.ad4TagAc === "1") return;
  input.dataset.ad4TagAc = "1";
  // The dropdown is positioned against the input's parent, so the
  // parent must be a positioning context (a static parent would
  // anchor it to some ancestor instead).
  const parent = input.parentElement;
  if (parent && getComputedStyle(parent).position === "static") parent.style.position = "relative";
  const box = document.createElement("div");
  box.className = "ad4-tag-suggest";
  box.setAttribute("role", "listbox");
  box.hidden = true;
  (parent ?? input.parentElement ?? document.body).appendChild(box);
  let matches: string[] = [];
  let active = -1;
  let open = false;

  const tokenAtCaret = (): { token: string; start: number; end: number } => {
    const pos = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, pos);
    const sep = Math.max(before.lastIndexOf(" "), before.lastIndexOf(","));
    const start = sep + 1;
    const after = input.value.slice(pos);
    const endSep = after.search(/[\s,]/);
    const end = endSep === -1 ? input.value.length : pos + endSep;
    return { token: before.slice(start).trim(), start, end };
  };

  // The tags currently in the input, bare + lowercased, for
  // the toggle marking in render() (v0.0.35): a token is "#tag"
  // or "tag" here, the pool is bare, so strip the leading #'s.
  const currentTokens = (): Set<string> => {
    const out = new Set<string>();
    for (const w of input.value.split(/[\s,]+/)) {
      const t = w.trim().replace(/^#+/, "").toLowerCase();
      if (t) out.add(t);
    }
    return out;
  };

  const close = () => {
    open = false;
    active = -1;
    box.hidden = true;
    box.textContent = "";
  };

  const render = () => {
    const q = tokenAtCaret().token.replace(/^#+/, "").toLowerCase();
    const pool = allKnownTags(opts.getTags);
    const starts = pool.filter((t) => t.toLowerCase().startsWith(q));
    const contains = pool.filter((t) => !t.toLowerCase().startsWith(q) && t.toLowerCase().includes(q));
    matches = [...starts, ...contains].slice(0, 10);
    if (!matches.length) {
      close();
      return;
    }
    if (active >= matches.length) active = matches.length - 1;
    // v0.0.35 `toggle`: an option whose tag is already a token
    // in the input reads as ON — the same `active` class the
    // keyboard highlight already uses (its .ad4-tag-option.active
    // style in app.css fits: a highlighted background), plus
    // aria-pressed so the state is explicit. Without `toggle`
    // nothing is marked and no other site changes.
    const on = opts.toggle ? currentTokens() : null;
    box.textContent = "";
    matches.forEach((tag, i) => {
      const b = document.createElement("button");
      b.type = "button";
      const isOn = on?.has(tag.toLowerCase()) ?? false;
      b.className = `ad4-tag-option${i === active || isOn ? " active" : ""}`;
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", String(i === active));
      if (opts.toggle) b.setAttribute("aria-pressed", String(isOn));
      b.textContent = `#${tag}`;
      // mousedown, not click: the input blurs (and the box
      // closes) before a click fires, so a click would never
      // land. preventDefault keeps the focus in the input.
      b.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        pick(tag);
      });
      box.appendChild(b);
    });
    box.hidden = false;
    open = true;
  };

  const pick = (tag: string) => {
    const { start, end } = tokenAtCaret();
    const written = opts.format === "bare" ? tag : `#${tag}`;
    // v0.0.35 `toggle`: the tag is already a token — remove it
    // instead of adding it. Drop the existing token AND the
    // fragment under the caret (the half-typed "win" the user
    // typed to find it), so the tag is gone entirely and the
    // dispatched `input` re-runs the filter at once. Toggling
    // the LAST tag off leaves an empty filter, which shows the
    // full list again. Without `toggle` this branch never runs.
    if (opts.toggle && !opts.single) {
      const norm = (w: string) => w.replace(/^#+/, "").toLowerCase();
      const present = input.value
        .split(/[\s,]+/)
        .filter(Boolean)
        .some((w) => norm(w) === tag.toLowerCase());
      if (present) {
        const sep = opts.separator ?? (opts.format === "bare" ? ", " : " ");
        const withoutCaret = input.value.slice(0, start) + input.value.slice(end);
        const kept = withoutCaret
          .split(/[\s,]+/)
          .map((w) => w.trim())
          .filter(Boolean)
          .filter((w) => norm(w) !== tag.toLowerCase());
        input.value = kept.length ? kept.join(sep) + sep : "";
        try {
          input.setSelectionRange(input.value.length, input.value.length);
        } catch {
          /* a field that rejects a caret just keeps focus */
        }
        close();
        input.dispatchEvent(new Event("input", { bubbles: true }));
        opts.onPick?.(tag);
        input.focus();
        return;
      }
    }
    if (opts.single) {
      input.value = written;
    } else {
      const sep = opts.separator ?? (opts.format === "bare" ? ", " : " ");
      const tail = input.value.slice(end);
      const needsSep = tail === "" || !/^[\s,]/.test(tail);
      input.value = input.value.slice(0, start) + written + (needsSep ? sep : "") + tail;
      const caret = start + written.length + (needsSep ? sep.length : 0);
      try {
        input.setSelectionRange(caret, caret);
      } catch {
        /* a field that rejects a caret just keeps focus */
      }
    }
    close();
    input.dispatchEvent(new Event("input", { bubbles: true }));
    opts.onPick?.(tag);
    input.focus();
  };

  const refreshPool = () => {
    void fetchTagPool().then(() => {
      if (open) render();
    });
  };

  input.addEventListener("focus", () => {
    render();
    refreshPool();
  });
  input.addEventListener("click", () => {
    render();
    refreshPool();
  });
  input.addEventListener("input", () => {
    active = -1;
    render();
  });
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown" && open) {
      ev.preventDefault();
      active = Math.min(matches.length - 1, active + 1);
      render();
    } else if (ev.key === "ArrowUp" && open) {
      ev.preventDefault();
      active = Math.max(0, active - 1);
      render();
    } else if ((ev.key === "Enter" || ev.key === "Tab") && open && active >= 0) {
      ev.preventDefault();
      ev.stopPropagation();
      pick(matches[active]);
    } else if (ev.key === "Enter" && active < 0 && opts.onEnter) {
      // v0.0.35 `onEnter`: no option is highlighted, so Enter
      // confirms the filter instead of picking — close the box
      // FIRST, then run the callback (RemoteShell scrolls to
      // the first match). Fires whether the box was open or
      // already closed, so a free-text token with no matches
      // still confirms. With a highlighted option the branch
      // above still picks it first. Without `onEnter` Enter
      // keeps its old behaviour (nothing here).
      ev.preventDefault();
      ev.stopPropagation();
      close();
      opts.onEnter();
    } else if (ev.key === "Escape" && open) {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    }
  });
  input.addEventListener("blur", () => {
    // The pick is on mousedown, so a short delay is enough for
    // it to land before the box disappears.
    window.setTimeout(() => {
      if (document.activeElement !== input) close();
    }, 150);
  });
}

(window as unknown as { Ad4TagAutocomplete?: unknown }).Ad4TagAutocomplete = {
  attach: attachTagAutocomplete,
  tags: allKnownTags,
};

/** Attach the autocomplete to every tag field inside `root` —
 *  the Manage node form and the My Bookmarks form, both of which
 *  arrive in #modal-body. The format follows the form's action:
 *  a bookmark form stores comma-joined bare tags, a node form
 *  stores space-joined `#tags` (its parser strips the `#`). */
function attachModalTagInputs(root: ParentNode): void {
  // Kanban owns its own modal's Tags input (kanban.ts attaches
  // it bare + comma-separated, the shape its parse_tags reads) —
  // this hook must not claim it first with the #-format, or the
  // attach guard (dataset.ad4TagAc) would lock the wrong format
  // in. CopyPasta's modals are divs, not #modal-body, so they
  // never reach this hook at all.
  if (window.location.pathname === "/kanban") return;
  root.querySelectorAll<HTMLInputElement>('input[name="tags"]').forEach((input) => {
    const form = input.closest("form");
    const action = form?.getAttribute("action") || form?.getAttribute("hx-post") || "";
    if (action.includes("/bookmarks")) {
      attachTagAutocomplete(input, { format: "bare", separator: ", " });
    } else {
      attachTagAutocomplete(input, { format: "hash", separator: " " });
    }
  });
}

/** The ButtonBoard Tag Editor (buttonboard/mod.rs renders it
 *  inline, so there is no buttonboard.ts to own this): its Add
 *  input and every Rename input take ONE tag each, bare — the
 *  server's rename/add endpoints take one word. */
function initButtonBoardTagAutocomplete(): void {
  const add = document.getElementById("bb-tag-new") as HTMLInputElement | null;
  if (add) attachTagAutocomplete(add, { format: "bare", single: true });
  document.querySelectorAll<HTMLInputElement>("#bb-tags-list .bb-tag-row input").forEach((input) => {
    attachTagAutocomplete(input, { format: "bare", single: true });
  });
}
initButtonBoardTagAutocomplete();

// ------------------------------------------------------------------
// Dirty-modal guard (v3.4 §7) — don't lose typed text.
//
// Mechanism (one, used everywhere): an "input event since open"
// flag. Any `input` or `change` event bubbling up from inside an
// open <dialog> marks that dialog dirty; programmatic value sets
// fire no such event, so an untouched dialog is never dirty. That
// distinction is the whole reason for this mechanism over comparing
// each field against its defaultValue: the link dialog (editor.ts)
// prefills its URL / text fields programmatically when it opens
// ("https://" + the selected text), so a defaultValue comparison
// would call it dirty before the user typed a thing and prompt on
// every backdrop click. With input events, prefill is silent and
// only a real keystroke / pick / tick marks the dialog. The same
// holds for server-rendered forms (their initial values are in the
// HTML, no events fire) and for htmx swaps (swapping in a form
// fires no input event).
//   * the listeners below are delegated on `document`, so they work
//     on swapped-in content (node / user / bookmark / kanban forms
//     land in #modal-body after open) and on dialogs built
//     dynamically (the link dialog in editor.ts) — nothing is bound
//     to load-time inputs;
//   * the flag is cleared when the dialog closes (`close` event) —
//     every close path goes through `.close()`, so a successful save
//     (which closes the dialog) resets it, and so does Discard;
//   * "bring to front" (openDialog / toggleLoginModal) closes and
//     immediately re-opens the same dialog: those two sites snapshot
//     the flag and restore it, so re-fronting never loses it.
// `requestClose(dlg)` is the user-dismiss path: backdrop click, the
// red ✕ / Cancel buttons, Esc (the `cancel` event), and `\` closing
// the login modal all go through it. Programmatic closes (save
// handlers, closeOtherDialogs, bringing a dialog to the front) keep
// using the unconditional closeDialog() — a save must never ask.
// The guard never applies to #confirm-modal itself (no inputs, and
// asking about closing the question would recurse — the guard asks
// through this very modal); requestClose closes it directly, which
// is how EUConfirm resolves `false`.
// ------------------------------------------------------------------

/** Dialogs with unsaved user edits (see the guard note above). */
const dirtyDialogs = new WeakSet<HTMLDialogElement>();
/** Dialogs with a guard confirm already open — a second dismiss
 *  while asking must not open a second confirm. */
const guardPending = new WeakSet<HTMLDialogElement>();

/** Has the user typed or changed anything in this dialog since it
 *  was opened (or since its last save)? */
function isDirty(dlg: HTMLDialogElement | null): boolean {
  return !!dlg && dirtyDialogs.has(dlg);
}

/** Reset the dirty flag. A successful save closes the dialog, which
 *  clears it via the `close` listener below — this is the explicit
 *  form, for save paths that keep the dialog open. */
function clearDirty(dlg: HTMLDialogElement | null) {
  if (dlg) dirtyDialogs.delete(dlg);
}

// Any real edit inside a dialog marks it dirty. `input` covers
// typing (text inputs, textareas, contenteditable); `change` covers
// selects, checkboxes / radios and file pickers. Programmatic
// `.value = …` sets — the link dialog's prefill, a form's initial
// values — fire neither event, so they never mark a dialog dirty.
// NOTE for future pickers (e.g. the v3.4 icon picker): if you set a
// field's value from code, dispatch an `input` (or `change`) event
// on it afterwards, or the guard will not see the change.
function markDirtyFromEvent(e: Event) {
  const t = e.target as HTMLElement | null;
  const dlg = t?.closest("dialog") as HTMLDialogElement | null;
  if (dlg?.open) dirtyDialogs.add(dlg);
}
document.addEventListener("input", markDirtyFromEvent);
document.addEventListener("change", markDirtyFromEvent);

// A dialog closing clears its flag: a save (which closes it), a
// Discard, a Cancel on a clean dialog, or any programmatic close
// all leave the next open clean. `close` does not bubble, so this
// listens in the capture phase.
document.addEventListener("close", (e) => {
  const dlg = e.target as HTMLDialogElement | null;
  if (dlg instanceof HTMLDialogElement) clearDirty(dlg);
}, true);

/** Ask before closing a dialog that has unsaved edits; close a clean
 *  dialog at once. Returns true when the dialog was closed. */
async function requestClose(dlg: HTMLDialogElement | null): Promise<boolean> {
  if (!dlg || !dlg.open) return false;
  // The confirm modal itself is never guarded: it has no inputs, and
  // guarding it would ask about closing the question (and recurse —
  // the guard asks through this very modal).
  if (dlg.id === "confirm-modal") {
    closeDialog(dlg);
    return true;
  }
  if (!isDirty(dlg)) {
    closeDialog(dlg);
    return true;
  }
  if (guardPending.has(dlg)) return false;
  guardPending.add(dlg);
  let discard = false;
  try {
    const ask = window.EUConfirm;
    if (typeof ask !== "function") {
      toast("The confirm dialog is not available yet — please try again in a moment.");
      return false;
    }
    discard = await ask(
      "Close without saving?",
      "Are you sure you want to close without saving? Your changes will be lost.",
      "Discard",
      "Keep editing",
    );
  } catch {
    discard = false;
  } finally {
    guardPending.delete(dlg);
  }
  if (discard) {
    closeDialog(dlg);
    return true;
  }
  // Keep editing: return focus to the modal (its autofocus field
  // when it has one — the node form's Title — else its first field,
  // so the user can carry on typing where they left off).
  const first = (dlg.querySelector("[autofocus]") as HTMLElement | null)
    ?? (dlg.querySelector("input:not([type='hidden']), textarea, select, button") as HTMLElement | null);
  (first ?? dlg).focus();
  return false;
}

function toggleLoginModal() {
  const dlg = dialog("login-modal");
  if (!dlg) return;
  if (dlg.open) {
    // \ while the login modal is open brings it to the front, then a
    // second \ closes it — same as the Dioxus version. "To the front"
    // means: close any other open dialog first, then close + re-open
    // login, so login is the LAST dialog opened — and in the top
    // layer the last one opened is the one on top (§7).
    if (dlg.dataset.fronted) {
      delete dlg.dataset.fronted;
      // Second `\` closes the login modal — a user dismiss, so it
      // goes through the dirty guard (asks first if typed in).
      void requestClose(dlg);
    } else {
      closeOtherDialogs("login-modal");
      // Bring to the front: close + re-open. Preserve the dirty flag
      // across it (see openDialog — same pattern).
      const wasDirty = dirtyDialogs.has(dlg);
      dlg.close();
      dlg.showModal();
      if (wasDirty) dirtyDialogs.add(dlg);
      dlg.dataset.fronted = "1";
      focusLoginUsername();
    }
    return;
  }
  if (loggedIn()) {
    // Already logged in: \ opens the account menu with the Log out
    // button focused, so Enter logs out instantly (v3.1 §4). The
    // logout is a POST /logout form in the user menu — it stays one.
    // (SSO logins have no Log out button: the menu just opens.)
    // v0.0.16: the shell renders the user chip TWICE (sidebar +
    // top bar) and only one is live per nav mode — the first
    // `.user-menu` in the DOM is the SIDEBAR's, so in TOP mode
    // this used to open the inert menu and focus a hidden button
    // (Lock's "\" does nothing after login" bug — top mode only,
    // Manage page included). Pick the menu of the ACTIVE mode.
    const inTop = document.body.classList.contains("nav-top");
    const menu = (document.querySelector(inTop ? "header.topbar .user-menu" : "#sidebar .user-menu")
      ?? document.querySelector(".user-menu")) as HTMLDetailsElement | null;
    if (menu) {
      menu.open = true;
      const logout = menu.querySelector(".user-menu-body button[type='submit']") as HTMLElement | null;
      if (logout) logout.focus();
    }
    return;
  }
  // Login is always the topmost dialog (§7): close any other open
  // dialog first, open login LAST, then focus the username field by
  // name — never by "first input in DOM order" (that was the hidden
  // `next` field, which stole focus in v3.1).
  closeOtherDialogs("login-modal");
  openDialog("login-modal");
  focusLoginUsername();
}

/** Close every open dialog except `except`. A <dialog> lives in the
 *  browser's top layer, where z-index does not apply — the last dialog
 *  opened is on top — so "login is always on top" is done by opening
 *  it last, after closing the others (§7). */
function closeOtherDialogs(except: string) {
  DIALOG_IDS.forEach((id) => {
    if (id !== except) closeDialog(dialog(id));
  });
}

/** Focus the login modal's username field, by name — the one field
 *  `\` must land on (§7). */
function focusLoginUsername() {
  const dlg = dialog("login-modal");
  const u = dlg?.querySelector("input[name='username']") as HTMLElement | null;
  u?.focus();
}

// search.ts calls this when `\` is the first character typed into
// the search box. The global `\` shortcut below never double-fires
// with it: search.ts stops the event propagating, and this handler
// is the fallback for every other field / page (v0.0.15).
window.EUToggleLogin = toggleLoginModal;

// v0.0.15: open the tree editor for ONE node from a search
// result's pencil (search.ts EUEditNode caller). Same form the
// nav pencils load (GET /admin/nodes/{id}/edit, ?tree=admin for
// the Administrative tree), fetched into #modal-body and shown
// exactly the way the htmx afterSwap handler shows it. Saving
// runs through the normal modal flow — the afterRequest handler
// below refreshes the nav AND the search index.
async function editNodeFromSearch(id: string, tree?: string): Promise<void> {
  const body = document.getElementById("modal-body");
  if (!body) return;
  const url = `/admin/nodes/${encodeURIComponent(id)}/edit${tree === "a" ? "?tree=admin" : tree && tree.startsWith("clone:") ? `?tree=${encodeURIComponent(tree)}` : ""}`;
  try {
    const res = await fetch(url, { headers: { "HX-Request": "true" } });
    if (!res.ok) throw new Error(String(res.status));
    body.innerHTML = await res.text();
    processHtmx(body);
    const dlg = dialog("modal");
    if (dlg) tagModalTitle(dlg);
    if (dlg && !dlg.open) dlg.showModal();
    initIconPicker(body);
    // v0.0.34 §4: the node form's Tags field gets the shared tag
    // autocomplete here too (this path shows #modal without htmx).
    attachModalTagInputs(body);
    // v0.0.33 autofocus sweep: same first-field focus as the
    // htmx:afterSwap #modal-body branch — this path shows #modal
    // without htmx, so it needs the call too.
    focusDialogFirstField(dlg);
  } catch {
    toast("Could not open the editor for that entry.");
  }
}
(window as unknown as { EUEditNode?: (id: string, tree?: string) => void }).EUEditNode = editNodeFromSearch;

/** Promise-based confirm dialog (v3.1 §4, for §8e).
 *
 *  Contract — `await EUConfirm(title, message, okLabel?, cancelLabel?): Promise<boolean>`:
 *    * opens #confirm-modal with the given title + message
 *    * resolves `true` only when Confirm is clicked
 *    * resolves `false` on Cancel, backdrop click, the red ✕, or Esc
 *    * the dialog's autofocus puts focus on Cancel (the safe default:
 *      pressing Enter dismisses instead of confirming a destructive
 *      action)
 *    * `okLabel` / `cancelLabel` relabel the buttons for this call
 *      only (the dirty-modal guard asks Discard / Keep editing, with
 *      focus still on Keep editing — the safe default); the labels
 *      are restored when the promise settles, so the next caller
 *      gets plain Confirm / Cancel again.
 *  Wired up in v3.1: board post delete (this file), kanban
 *  card/column delete (kanban.ts), bookmark delete and widget delete
 *  (through their htmx handlers), tree-item delete (admin.rs) and
 *  history restore (the submit handler below).
 *  Never call it twice without awaiting: a second call while the
 *  dialog is open closes it first and the first promise resolves
 *  `false`. Sequential awaits (the v0.0.30 two-step protected
 *  delete) are fine — see the stale-close guard on `onClose`
 *  below. */
function confirmDialog(title: string, message: string, okLabel?: string, cancelLabel?: string): Promise<boolean> {
  const dlg = dialog("confirm-modal");
  if (!dlg) return Promise.resolve(false);
  const titleEl = document.getElementById("confirm-title");
  const msgEl = document.getElementById("confirm-message");
  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  // If a previous confirm is still open, close it first — its promise
  // resolves false via the `close` listener below, before we attach
  // this call's listeners.
  if (dlg.open) dlg.close();
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const ok = document.getElementById("confirm-ok");
    const cancel = document.getElementById("confirm-cancel");
    // Relabelled buttons are restored on settle, so a Discard /
    // Keep editing call never leaks its labels into the next
    // (destructive-action) confirm.
    const okText = ok?.textContent ?? "Confirm";
    const cancelText = cancel?.textContent ?? "Cancel";
    if (okLabel !== undefined && ok) ok.textContent = okLabel;
    if (cancelLabel !== undefined && cancel) cancel.textContent = cancelLabel;
    const cleanup = () => {
      if (ok) ok.textContent = okText;
      if (cancel) cancel.textContent = cancelText;
      ok?.removeEventListener("click", onOk);
      cancel?.removeEventListener("click", onCancel);
      dlg.removeEventListener("close", onClose);
    };
    const done = (v: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(v);
    };
    // Confirm: resolve true, then close (the `close` event fires but
    // `settled` makes it a no-op). Cancel / ✕ / backdrop / Esc only
    // close the dialog — the `close` event resolves false.
    const onOk = () => { done(true); dlg.close(); };
    const onCancel = () => { dlg.close(); };
    // v0.0.30 §protected-delete — the stale-close guard (a
    // PRE-EXISTING EUConfirm bug, first tripped by the two-step
    // delete, which awaits one confirm and then immediately asks
    // a second). Measured in this Chromium: a <dialog> `close`
    // event is delivered ASYNCHRONOUSLY — it lands after the
    // .click() that closed the dialog returns. So the first
    // confirm's OK closes the dialog, the second confirm
    // re-opens it, and THEN the first close's event is delivered
    // — straight into the SECOND promise's listener, resolving
    // it false and stripping its buttons before the user has
    // clicked anything (Cancel then does nothing and the dialog
    // sticks open; the delete is correctly blocked, but the
    // modal never goes away). The discriminator is the event's
    // own timeStamp against when THIS call opened the dialog:
    // a stale event was created before this call opened it, a
    // real one after. (The overlapping case still works too: a
    // second call made while the first is open pre-closes the
    // dialog, and that close's event postdates the FIRST call's
    // open, so the first promise still resolves false while the
    // second ignores the same event.) When timeStamp is 0
    // (unavailable) the guard is skipped rather than risking a
    // real dismissal being ignored.
    const openedAt = typeof performance !== "undefined" ? performance.now() : 0;
    const onClose = (ev: Event) => {
      if (ev.timeStamp > 0 && ev.timeStamp < openedAt) return;
      done(false);
    };
    ok?.addEventListener("click", onOk);
    cancel?.addEventListener("click", onCancel);
    dlg.addEventListener("close", onClose);
    openDialog("confirm-modal");
    // openDialog focuses the first field, or the dialog when there is
    // none — a confirm has no fields, so focus Cancel explicitly.
    cancel?.focus();
  });
}

window.EUConfirm = confirmDialog;
window.EURequestClose = requestClose;

/** v0.0.30 §protected-delete — the ONE two-step delete confirm
 *  (see the Ad4ConfirmDelete declaration on Window above).
 *  Sequential, never parallel: EUConfirm resolves false when a
 *  second call closes the still-open dialog (see confirmDialog),
 *  so the second ask only runs after the first has settled true.
 *  The second modal's title names the kind ("Delete protected
 *  post?") and its message names the item and says it was
 *  protected — the exact wording the protected-delete harness
 *  asserts. When EUConfirm itself is missing (app.js half-loaded)
 *  this resolves false: nothing is deleted without a confirm. */
async function confirmDeleteWithProtection(
  kind: string,
  name: string,
  isProtected: boolean,
  firstTitle: string,
  firstMessage: string,
): Promise<boolean> {
  const ask = window.EUConfirm;
  if (typeof ask !== "function") return false;
  let ok = false;
  try {
    ok = await ask(firstTitle, firstMessage);
  } catch {
    return false;
  }
  if (!ok) return false;
  if (!isProtected) return true;
  try {
    ok = await ask(
      `Delete protected ${kind}?`,
      `Are you really sure you want to delete “${name}”? It was marked as protected.`,
    );
  } catch {
    return false;
  }
  return ok;
}

window.Ad4ConfirmDelete = confirmDeleteWithProtection;

// Focus trap for modal dialogs (v3.10 §4) — Tab must never leave a
// dialog, and it must never land on <body>.
//
// Why a hand-rolled trap when <dialog> + showModal() is supposed to
// trap Tab natively? Because it doesn't, quite: measured in this
// headless Chromium — and in a plain <dialog> with no app code at
// all — Tab from the LAST control in a modal dialog lands on
// <body> (no visible focus ring) instead of wrapping to the first
// control, and only the NEXT Tab comes back into the dialog. So
// pressing Tab feels like it "doesn't work in the modal": the focus
// visibly disappears for one press. Lock reported exactly that on
// the delete-post confirm, and the same slip happens in every
// dialog (login, edit-item — all audited, all modal via
// showModal, all focusing correctly on open, all slipping the same
// way at the wrap point).
//
// This handler wraps Tab explicitly, for every dialog in the app:
// the five shell dialogs (openDialog) and the link dialog editor.ts
// builds — it is delegated on `document`, so it covers dialogs
// created later too, and it runs in the capture phase so it wraps
// before any other Tab handling. Focus on open is already right
// (openDialog focuses the first field, confirmDialog focuses
// Cancel, toggleLoginModal focuses the username) and focus on close
// is the browser's own restore (verified: Esc from the delete
// confirm returns focus to the delete button) — only the Tab wrap
// needed fixing.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Tab") return;
  // v3.11 §2: a code field in the widget workbench handles Tab
  // itself (it inserts two spaces, like a real editor) — the trap
  // must not steal it. The field's own keydown handler (in
  // initWidgetWorkbench) preventDefaults, so the trap never sees
  // the key; this is the belt-and-braces skip for Shift+Tab, which
  // the field leaves alone and the browser moves natively.
  if ((e.target as HTMLElement).closest?.(".code-input")) return;
  const dlg = (e.target as HTMLElement).closest("dialog") as HTMLDialogElement | null;
  if (!dlg || !dlg.open) return;
  const focusables = [...dlg.querySelectorAll<HTMLElement>(
    "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])",
  )].filter((el) => el.getClientRects().length > 0);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  // Focus can also sit on the dialog itself (a dialog with no
  // fields, e.g. the confirm dialog, opens focused on the dialog) — treat
  // that as "before first", so Shift+Tab from it wraps to last.
  const atFirst = document.activeElement === first || document.activeElement === dlg;
  const atLast = document.activeElement === last;
  if (e.shiftKey && atFirst) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && atLast) {
    e.preventDefault();
    first.focus();
  }
}, true);

// Ctrl+Enter (Cmd+Enter on a Mac) submits a modal form (v3.12 §3).
// The node form carries `data-ctrl-enter-submit` (admin.rs): Lock
// hand-jams ~100 bookmarks, so Title → Tab → URL → Ctrl+Enter must
// be enough to make one, without reaching for the mouse. Scoped to
// that attribute on purpose — the board composer and the widget
// workbench have their own Enter behaviour, and a code field must
// never submit on Enter. `requestSubmit()` (not `form.submit()`) so
// htmx sees the submit event and native validation still runs; an
// invalid form reports its message instead of submitting.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || (!e.ctrlKey && !e.metaKey)) return;
  const form = (e.target as HTMLElement).closest?.("form[data-ctrl-enter-submit]") as HTMLFormElement | null;
  if (!form) return;
  e.preventDefault();
  if (form.reportValidity()) form.requestSubmit();
});

// Backdrop click closes EVERY dialog (v3.1 §4, no exceptions —
// including the login modal and the confirm modal): a click whose
// target IS the <dialog> element itself landed on its backdrop, not
// on any content inside it. One delegated listener covers the dialogs
// in the shell and any dialog opened later (the link dialog built by
// editor.ts). Since v3.4 §7 the close goes through requestClose: a
// dialog with unsaved edits asks first instead of closing.
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (!(t instanceof HTMLDialogElement) || !t.open) return;
  // A click whose target IS the <dialog> landed on its backdrop —
  // but the bottom-right ~20px is the native CSS `resize: both`
  // grip, not the backdrop: a resize release lands there and must
  // not close the dialog (measured 2026-11-28: elementFromPoint on
  // the shared grip returns the <dialog> itself while native resize
  // is on — the ButtonBoard modal's resize grip). A genuine backdrop
  // click in that corner is ignored too; that corner is the resize
  // zone, not content, so in practice nothing is lost.
  const r = t.getBoundingClientRect();
  if (e.clientX >= r.right - 20 && e.clientY >= r.bottom - 20) return;
  void requestClose(t);
});

// Esc on a dialog fires the `cancel` event (`cancel` does not bubble,
// so this listens in the capture phase). A clean dialog closes
// natively — do not interfere. A dirty dialog must NOT close
// natively: prevent the close, ask through requestClose, and only
// close on Discard. The confirm modal itself is never intercepted
// (Esc there means "no" — it resolves the pending confirm false).
// The global keydown handler below never closes dialogs itself; it
// only handles flyouts / the composer when no dialog is open.
document.addEventListener("cancel", (e) => {
  const dlg = e.target as HTMLDialogElement | null;
  if (!(dlg instanceof HTMLDialogElement) || !dlg.open) return;
  if (dlg.id === "confirm-modal") return;
  if (!isDirty(dlg)) return;
  e.preventDefault();
  void requestClose(dlg);
}, true);

/** Open the widget workbench directly. The widget list's explicit
 *  "Open Widget Launcher" action is the deliberate launch gesture;
 *  the workbench itself shows the sandbox warning before Run. This
 *  removes the redundant confirmation modal while keeping execution
 *  behind the separate Run-in-sandbox action. */
async function launchWidget(id: string, command?: number) {
  const dlg = dialog("widget-modal");
  const body = $("#widget-modal-body");
  if (!dlg || !body) return;
  body.innerHTML = "Loading…";
  openDialog("widget-modal");
  const q = command !== undefined ? `?command=${command}` : "";
  fetch(`/panels/widgets/${encodeURIComponent(id)}/launch${q}`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.text();
    })
    .then((html) => {
      body.innerHTML = html;
      const h = body.querySelector("h2");
      if (h) h.classList.add("modal-title");
      initWidgetWorkbench(body);
      // v0.0.30 §2: the launch just recorded a history entry on
      // the server (widgets.rs `launch` writes it before answering),
      // so the "Recent widget activity" list behind the modal is
      // already stale — refresh it now, no F5 needed.
      void refreshHomeWidgetActivity();
    })
    .catch(() => { body.innerHTML = `<p class="err">Failed to load that widget.</p>`; });
}

// ------------------------------------------------------------------
// Widget workbench (v3.11 §2): the modal's code editor, preview and
// console. The server renders the fragment (widgets.rs `launch`);
// this wires it up once it lands in #widget-modal-body.
// ------------------------------------------------------------------
//
// The code fields are the overlay pattern: a <pre> shows the
// highlighted code and a <textarea> sits on top of it with
// transparent text, so you see the colours and type in the
// textarea. Both share the same font, padding and line-height, so
// the highlight never drifts. Highlighting runs on every keystroke
// (highlight.ts, a few regexes — no library, no fetch), and the
// <pre> scrolls with the <textarea>. Tab inside a code field
// inserts two spaces instead of leaving the field (the dialog Tab
// trap, below, skips .code-input for exactly this reason).
//
// The preview is a sandboxed iframe. Run rebuilds its srcdoc from
// the three fields (buildWidgetSrcdoc, which mirrors the server's
// srcdoc in widgets.rs — same shape, same console shim) and clears
// the console. The console shim inside the iframe postMessages
// every console.log/info/warn/error to this page; the listener
// below prints them in the console pane, filtered to this widget.

/** Build the iframe document from the current code fields — the
 *  client twin of widgets.rs `srcdoc`. Keep the two in sync: same
 *  document shape, same console shim (same message shape, same
 *  levels), so Run shows exactly what the server rendered — with
 *  ONE deliberate difference (v3.14 §3, changed v0.0.5 §7): this
 *  preview shim logs alert/confirm/prompt to the console pane AND,
 *  on an explicit Run (`allowModals = true`), still calls the
 *  original functions, so the real popup appears too (Lock: the
 *  popup used to work in eudashboard2, and the workbench iframe's
 *  sandbox already includes allow-modals). The live auto-rebuild
 *  (HTML/CSS typing, 800 ms debounce) passes `allowModals = false`,
 *  so it only logs — otherwise every keystroke that re-runs the
 *  script would pop a modal over the preview you are typing in.
 *  The server srcdoc (navbar launches) keeps the real
 *  alert/confirm/prompt with no shim at all. */
function buildWidgetSrcdoc(html: string, css: string, js: string, widgetId: string, allowModals = false): string {
  const shim =
    `<script>(function(){var send=function(l,a){try{parent.postMessage({type:"eu-widget-console",id:"${widgetId}",level:l,args:Array.prototype.map.call(a,function(x){try{return typeof x==="object"?JSON.stringify(x):String(x)}catch(e){return String(x)}})},"*")}catch(e){}};["log","info","warn","error"].forEach(function(l){var o=console[l].bind(console);console[l]=function(){send(l,arguments);o.apply(console,arguments)}});window.addEventListener("error",function(e){send("error",[e.message+" ("+(e.filename||"")+":"+(e.lineno||"")+")"])});var _alert=window.alert,_confirm=window.confirm,_prompt=window.prompt;window.alert=function(m){send("log",["alert: "+String(m)]);${allowModals ? "return _alert(m);" : ""}};window.confirm=function(m){send("log",["confirm: "+String(m)]);return ${allowModals ? "_confirm(m);" : "true;"}};window.prompt=function(m){send("log",["prompt: "+String(m)]);return ${allowModals ? "_prompt(m);" : "null;"}}})();</script>`;
  const script = js.trim() === "" ? "" : `<script>${js}</script>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><style>body{font-family:system-ui,sans-serif;margin:10px}${css}</style>${shim}</head><body>${html}${script}</body></html>`;
}

/** The console listener for the open workbench, if any. One
 *  listener, registered once; it only prints while a workbench is
 *  open and its widget id matches, so a stale message (or a widget
 *  launched from the navbar while another modal is open) is ignored.
 *  The iframe is sandboxed (opaque origin), so `event.origin` is
 *  "null" — the message shape (type + id) is the filter, not the
 *  origin. That is fine here: the widget author is the user. */
let workbenchConsoleFor: string | null = null;
function onWidgetConsole(e: MessageEvent) {
  const d = e.data as { type?: string; id?: string; level?: string; args?: string[] } | null;
  if (!d || d.type !== "eu-widget-console" || !workbenchConsoleFor || d.id !== workbenchConsoleFor) return;
  const log = document.querySelector(".widget-console-log") as HTMLElement | null;
  if (!log) return;
  if (log.dataset.empty === "1") {
    log.textContent = "";
    delete log.dataset.empty;
  }
  const line = document.createElement("div");
  line.className = `console-line console-${d.level || "log"}`;
  const message = (d.args ?? []).join(" ");
  line.textContent = `[${d.level || "log"}] ${message}`;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
  // The workbench console used to be transient browser-only output.
  // Persist each line so the admin Widgets activity log survives reloads.
  persistWidgetHistory("console", d.level || "log", message, d.id);
}
window.addEventListener("message", onWidgetConsole);

function persistWidgetHistory(event: "run" | "console", level: string, message: string, knownId?: string) {
  const wb = document.querySelector(".widget-workbench") as HTMLElement | null;
  const id = knownId || wb?.dataset.wbId || "";
  if (!id) return;
  const command = wb?.querySelector("h2")?.textContent?.trim() ?? "";
  void fetch(`/api/widgets/${encodeURIComponent(id)}/history`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, level, message, command }),
  }).catch(() => { /* a history write must never break the widget */ });
}

function initWidgetWorkbench(body: HTMLElement) {
  const wb = body.querySelector(".widget-workbench") as HTMLElement | null;
  if (!wb) return;
  const widgetId = wb.dataset.wbId ?? "";
  // data-wb-id (not data-widget-id): the global click handler
  // treats any click inside a [data-widget-id] element as a launch
  // request (nav/card buttons), so the workbench — a big container
  // full of fields — must not carry that attribute, or every click
  // in it would re-ask "Launch this widget?".
  const commandIdx = wb.dataset.widgetCommand === "" ? undefined : Number(wb.dataset.widgetCommand);
  workbenchConsoleFor = widgetId;
  const frame = wb.querySelector("iframe.widget-frame") as HTMLIFrameElement | null;
  const consoleLog = wb.querySelector(".widget-console-log") as HTMLElement | null;
  if (consoleLog && consoleLog.textContent?.includes("will appear here")) consoleLog.dataset.empty = "1";

  const codeValue = (lang: string): string => {
    const ta = wb.querySelector(`textarea.code-input[name="${lang}"]`) as HTMLTextAreaElement | null;
    return ta?.value ?? "";
  };
  /** Rebuild the preview iframe from the current fields, without
   *  touching the console. `allowModals` is false for the live
   *  auto-rebuild (log-only alerts, see buildWidgetSrcdoc) and true
   *  for an explicit Run, where the real popup should appear. */
  const rebuildPreview = (allowModals = false) => {
    if (!frame) return;
    frame.srcdoc = buildWidgetSrcdoc(codeValue("html"), codeValue("css"), codeValue("js"), widgetId, allowModals);
    const height = wb.querySelector<HTMLInputElement>('input[name="height"]');
    if (height) frame.style.height = `${Math.max(300, Number(height.value) || 300)}px`;
  };
  const runWidget = () => {
    persistWidgetHistory("run", "", "Pressed Render view in sandbox iframe");
    rebuildPreview(true);
    if (consoleLog) {
      consoleLog.textContent = "";
      consoleLog.dataset.empty = "1";
      const hint = document.createElement("span");
      hint.className = "muted";
      hint.textContent = "Console cleared — run the widget to see its output.";
      consoleLog.appendChild(hint);
    }
  };

  // The three code fields: highlight on input, keep the <pre>
  // scrolled with the <textarea>, Tab inserts two spaces.
  $$(".code-editor", wb).forEach((ed) => {
    const lang = (ed as HTMLElement).dataset.lang ?? "js";
    const pre = ed.querySelector("pre.code-highlight code") as HTMLElement | null;
    const ta = ed.querySelector("textarea.code-input") as HTMLTextAreaElement | null;
    if (!pre || !ta) return;
    const render = () => {
      pre.innerHTML = highlight(ta.value, lang);
      pre.parentElement!.scrollTop = ta.scrollTop;
      pre.parentElement!.scrollLeft = ta.scrollLeft;
    };
    ta.addEventListener("input", render);
    // v3.14 §3 — live preview for HTML/CSS: 800ms after you stop
    // typing in the HTML or CSS field, rebuild the preview, so the
    // HTML/CSS output shows as you type instead of waiting for Run.
    // The JS field does NOT auto-rebuild (re-running the script on
    // every keystroke would re-fire its side effects; Run is for
    // JS). The rebuild re-runs the JS too, but the preview shim
    // only LOGS alert/confirm/prompt on a live rebuild (v0.0.5 §7),
    // so a script with an alert cannot pop a modal over the preview
    // while you type — Run is the one that shows the real popup.
    if (lang === "html" || lang === "css") {
      let t: number | undefined;
      ta.addEventListener("input", () => {
        window.clearTimeout(t);
        t = window.setTimeout(() => rebuildPreview(), 800);
      });
    }
    ta.addEventListener("scroll", () => {
      pre.parentElement!.scrollTop = ta.scrollTop;
      pre.parentElement!.scrollLeft = ta.scrollLeft;
    });
    ta.addEventListener("keydown", (e) => {
      if (e.key !== "Tab" || e.shiftKey) return;
      e.preventDefault();
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      ta.setRangeText("  ", start, end, "end");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    });
    render();
  });

  wb.querySelector("[data-widget-run]")?.addEventListener("click", runWidget);
  wb.querySelector("[data-widget-clear-console]")?.addEventListener("click", () => {
    if (!consoleLog) return;
    consoleLog.textContent = "";
    consoleLog.dataset.empty = "1";
  });

  // Save: read the fields, rebuild the widget (the active command's
  // script comes from the JS field; the main script is untouched
  // while a command is active), POST it as a form to the update
  // endpoint, and stay open — a toast confirms, the dirty flag is
  // cleared, and the widgets list is refreshed in the background.
  wb.querySelector("[data-widget-save]")?.addEventListener("click", async () => {
    const title = wb.querySelector<HTMLInputElement>('input[name="title"]')?.value.trim() ?? "";
    if (!title) {
      toast("The widget needs a title.");
      return;
    }
    const height = wb.querySelector<HTMLInputElement>('input[name="height"]')?.value ?? "180";
    let commands: { label: string; js: string }[] = [];
    try {
      commands = JSON.parse(wb.dataset.commands ?? "[]") as { label: string; js: string }[];
    } catch {
      commands = [];
    }
    const js = codeValue("js");
    const mainJs = commandIdx === undefined ? js : (wb.dataset.mainJs ?? "");
    if (commandIdx !== undefined && commands[commandIdx]) commands[commandIdx] = { ...commands[commandIdx], js };
    // URL-encoded, not FormData: the server's update handler
    // takes an axum Form, which only accepts
    // application/x-www-form-urlencoded (a FormData body is
    // multipart, and the server refuses it with "Form requests must
    // have Content-Type: application/x-www-form-urlencoded").
    const fd = new URLSearchParams();
    fd.append("title", title);
    fd.append("html", codeValue("html"));
    fd.append("css", codeValue("css"));
    fd.append("js", mainJs);
    fd.append("height", height);
    for (const c of commands) {
      fd.append("command_label", c.label);
      fd.append("command_js", c.js);
    }
    let res: Response;
    try {
      res = await fetch(`/panels/widgets/${encodeURIComponent(widgetId)}`, { method: "POST", body: fd });
    } catch {
      toast("Could not save that widget — please try again.");
      return;
    }
    if (!res.ok) {
      toast((await res.text()).trim() || "Could not save that widget.");
      return;
    }
    const dlg = dialog("widget-modal");
    clearDirty(dlg);
    toast("Widget saved ✓");
    // Refresh the list behind the modal, so the new title shows.
    const list = document.querySelector("#widget-list") as HTMLElement | null;
    if (list) {
      try {
        const r = await fetch("/panels/widgets", { headers: { "X-Requested-With": "fetch" } });
        if (r.ok) {
          const doc = new DOMParser().parseFromString(await r.text(), "text/html");
          const fresh = doc.querySelector("#widget-list");
          // v0.0.29 item 8 (audit): this used to be a bare innerHTML
          // write with no htmx.process — the new title showed, but
          // the fresh rows' hx-get / hx-post buttons (edit pencil,
          // toggle, pin, clone, protect, delete) stayed inert until
          // F5, the same §6 fault processHtmx documents above for
          // reloadBoard. Drag needs no re-bind (initWidgetDrag is
          // delegated on the container, which this never replaces).
          if (fresh) {
            list.innerHTML = fresh.innerHTML;
            processHtmx(list);
          }
        }
      } catch { /* the list keeps its old titles; the save still worked */ }
    }
  });

  // Closing the modal forgets which widget the console belongs to.
  // v0.0.30 §2: Run / console lines recorded while the modal was
  // open (persistWidgetHistory) land in the history too — refresh
  // the activity list on close, so they show without an F5. The
  // launch entry itself was already refreshed by launchWidget.
  const dlg = dialog("widget-modal");
  dlg?.addEventListener("close", () => {
    workbenchConsoleFor = null;
    void refreshHomeWidgetActivity();
  }, { once: true });
}

/** Open a navitemjs in its own modal. The iframe inside is
 *  deliberately UNSANDBOXED (see widgets.rs → navjs_launch): the
 *  code can fetch, post and touch the page. */
function launchNavJs(id: string) {
  const dlg = dialog("navjs-modal");
  const body = $("#navjs-modal-body");
  if (!dlg || !body) return;
  body.innerHTML = "Loading…";
  openDialog("navjs-modal");
  fetch(`/panels/navjs/${encodeURIComponent(id)}/launch`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.text();
    })
    .then((html) => {
      body.innerHTML = html;
      const h = body.querySelector("h2");
      if (h) h.classList.add("modal-title");
    })
    .catch(() => { body.innerHTML = `<p class="err">Failed to load that JavaScript item.</p>`; });
}

window.EUlaunchWidget = launchWidget;
window.EULaunchNavJs = launchNavJs;

// ------------------------------------------------------------------
// Shared modal drag / resize (v0.0.4 §2) — ONE implementation for
// every modal in the app, exposed as window.Ad4Modal.
//
// The shell <dialog>s used to get this from two delegated listeners
// below (drag by .modal-title, double-click maximize, native CSS
// `resize: both` for the grip) — and CopyPasta's custom div modals
// had their OWN copy in copypasta.ts, which is why the "New card"
// modal was NOT draggable from its top even though the code looked
// like it should be:
//
//   Root cause (measured, not guessed): the CopyPasta handler set
//   `modal.style.left/top` on drag — but a .cp-modal is a STATIC
//   flex item inside its overlay (no `position` set), and left/top
//   do NOTHING on a static element. The handler ran, the numbers
//   were written, the modal never moved. (Its relative-offset math
//   was wrong for the same reason: left = e.clientX - startX is an
//   ABSOLUTE viewport coordinate, which is only correct once the
//   modal is position:fixed.)
//
//   The shared startModalDrag below switches the element to
//   position:fixed at its current rect BEFORE moving it, so the
//   same code drags a <dialog> and a .cp-modal alike. Drag is by
//   the header/title bar ONLY — never by a button or input inside
//   it (the ✕ and the CopyPasta tab buttons live in the header).
//   Position is clamped to the viewport (at least 80px of width and
//   40px of height stay on screen), so a modal can never be dragged
//   somewhere unreachable. Double-click the header maximises /
//   restores (dialogs: the .maximized class, as before; div modals:
//   saved inline geometry restored on the second click). Esc still
//   closes the topmost modal — that is native <dialog> behaviour
//   (plus the `cancel` handler above) for shell dialogs and
//   copypasta.ts's closeTopmost for its own modals; this helper
//   deliberately does not add a second Esc path.
//
//   Wiring: shell dialogs get drag/maximize from the two delegated
//   listeners below (delegation covers dialogs built later, like
//   the editor's link dialog, with no per-dialog call) and the
//   resize handle from openDialog; CopyPasta wires its div modals
//   with Ad4Modal.makeDraggable(modal, ".cp-modal-head") +
//   Ad4Modal.makeResizable(modal), guarded on window.Ad4Modal.
//   makeResizable adds an explicit bottom-right grip: <dialog>s
//   ALSO keep their native CSS resize grip (app.css `resize: both`),
//   so a dialog resizes either way; a div modal gets the JS grip
//   as its resize path (its CSS `resize: both` stays too).
// ------------------------------------------------------------------

/** Clamp a dragged modal's top-left so it stays reachable: never
 *  off the top/left, and never so far right/down that less than a
 *  grabbable strip remains on screen. */
function clampModalPos(left: number, top: number): { left: number; top: number } {
  return {
    left: Math.min(Math.max(0, left), Math.max(0, window.innerWidth - 80)),
    top: Math.min(Math.max(0, top), Math.max(0, window.innerHeight - 40)),
  };
}

/** The drag itself, shared by the delegated dialog handler and by
 *  Ad4Modal.makeDraggable. `handle` is the element the pointer went
 *  down on (the title / header); `el` is the modal to move. */
function startModalDrag(el: HTMLElement, handle: HTMLElement, e: PointerEvent) {
  // Never start a drag from a control inside the header: the ✕,
  // the CopyPasta tab buttons, a search box — those keep working.
  if ((e.target as HTMLElement).closest("button, input, select, textarea, a, [contenteditable]")) return;
  // A maximised modal does not drag: un-maximise first is the
  // behaviour users expect from a title drag, and it is what the
  // old handler did implicitly (it cleared left/top on restore).
  if (el.classList.contains("maximized") || el.dataset.ad4Maximized === "1") toggleModalMaximized(el);
  const rect = el.getBoundingClientRect();
  const startX = e.clientX;
  const startY = e.clientY;
  const startLeft = rect.left;
  const startTop = rect.top;
  // position:fixed at the current rect FIRST: a static element
  // (CopyPasta's .cp-modal, a flex item in its overlay) ignores
  // left/top entirely, which is the whole v0.0.4 §2 bug. A <dialog>
  // is already absolutely positioned by the browser, so this is a
  // no-op for it — except it also pins the rect, so the browser's
  // centering stops fighting the drag.
  el.style.position = "fixed";
  el.style.margin = "0";
  el.style.transform = "none";
  const at = clampModalPos(startLeft, startTop);
  el.style.left = `${at.left}px`;
  el.style.top = `${at.top}px`;
  handle.setPointerCapture(e.pointerId);
  const move = (ev: PointerEvent) => {
    const p = clampModalPos(startLeft + ev.clientX - startX, startTop + ev.clientY - startY);
    el.style.left = `${p.left}px`;
    el.style.top = `${p.top}px`;
  };
  const up = () => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", up);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", up);
  e.preventDefault();
}

/** Maximise / restore a modal. Dialogs use the .maximized class
 *  (app.css sizes it); div modals save their inline geometry in
 *  dataset and restore it, since they have no such class. */
function toggleModalMaximized(el: HTMLElement) {
  if (el instanceof HTMLDialogElement) {
    el.classList.toggle("maximized");
    if (el.classList.contains("maximized")) {
      el.style.left = "";
      el.style.top = "";
    } else {
      el.style.left = "";
      el.style.top = "";
      el.style.margin = "";
    }
    return;
  }
  if (el.dataset.ad4Maximized === "1") {
    delete el.dataset.ad4Maximized;
    el.style.left = el.dataset.ad4Left ?? "";
    el.style.top = el.dataset.ad4Top ?? "";
    el.style.width = el.dataset.ad4Width ?? "";
    el.style.height = el.dataset.ad4Height ?? "";
    return;
  }
  el.dataset.ad4Maximized = "1";
  el.dataset.ad4Left = el.style.left;
  el.dataset.ad4Top = el.style.top;
  el.dataset.ad4Width = el.style.width;
  el.dataset.ad4Height = el.style.height;
  el.style.position = "fixed";
  el.style.left = "2vw";
  el.style.top = "2vh";
  el.style.width = "96vw";
  el.style.height = "92vh";
}

/** Drag a modal by its header/title bar (makeDraggable), and add a
 *  bottom-right resize grip (makeResizable). Both are idempotent
 *  per element (dataset guards), so calling them again after a
 *  re-render never double-binds. `handleSelector` defaults to the
 *  shell dialogs' `.modal-title`; CopyPasta passes ".cp-modal-head". */
function makeModalDraggable(el: HTMLElement, handleSelector = ".modal-title") {
  el.querySelectorAll<HTMLElement>(handleSelector).forEach((handle) => {
    if (handle.dataset.ad4DragBound) return;
    handle.dataset.ad4DragBound = "1";
    handle.addEventListener("pointerdown", (e) => startModalDrag(el, handle, e));
    handle.addEventListener("dblclick", () => toggleModalMaximized(el));
  });
}

function makeModalResizable(el: HTMLElement) {
  if (el.dataset.ad4ResizeBound) return;
  // A modal whose CSS says resize:none (CopyPasta's .cp-modal-small:
  // delete / discard / palette) gets no JS grip either — the grip
  // would let it resize after CSS said no.
  if (window.getComputedStyle(el).resize === "none") return;
  el.dataset.ad4ResizeBound = "1";
  // A static element cannot anchor an absolutely-positioned grip:
  // give it `relative` (a dragged modal is switched to `fixed` by
  // startModalDrag, which re-anchors the grip for free).
  if (window.getComputedStyle(el).position === "static") el.style.position = "relative";
  const grip = document.createElement("div");
  grip.className = "ad4-resize-handle";
  grip.setAttribute("aria-hidden", "true");
  grip.title = "Drag to resize";
  el.appendChild(grip);
  grip.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = rect.width;
    const startH = rect.height;
    grip.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      el.style.width = `${Math.min(Math.max(240, startW + ev.clientX - startX), window.innerWidth * 0.96)}px`;
      el.style.height = `${Math.min(Math.max(160, startH + ev.clientY - startY), window.innerHeight * 0.92)}px`;
    };
    const up = () => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", up);
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up);
  });
}

window.Ad4Modal = { makeDraggable: makeModalDraggable, makeResizable: makeModalResizable };

// Drag a modal by its title — delegated, so it covers every
// <dialog> in the shell AND ones built later (the editor's link
// dialog, htmx-swapped #modal content) with no per-dialog wiring.
// The work is startModalDrag above: the same function the shared
// Ad4Modal.makeDraggable uses for div modals.
document.addEventListener("pointerdown", (e) => {
  const title = (e.target as HTMLElement).closest(".modal-title") as HTMLElement | null;
  if (!title) return;
  const dlg = title.closest("dialog") as HTMLDialogElement | null;
  if (!dlg || !dlg.open) return;
  startModalDrag(dlg, title, e);
});

// Double-click the title: maximize / restore (delegated, same
// coverage as the drag above).
document.addEventListener("dblclick", (e) => {
  const title = (e.target as HTMLElement).closest(".modal-title") as HTMLElement | null;
  if (!title) return;
  const dlg = title.closest("dialog") as HTMLDialogElement | null;
  if (!dlg || !dlg.open) return;
  toggleModalMaximized(dlg);
});

// Lazy resize grip for dialogs opened outside openDialog: #modal
// (htmx:afterSwap calls showModal() directly) and the editor's
// link dialog (editor.ts). The first pointerdown anywhere inside
// one attaches the grip (makeResizable is idempotent, so later
// clicks are no-ops). Native CSS `resize: both` covers them from
// first paint either way — this only adds the shared JS grip, so
// every <dialog> in the app ends up with the same resize path.
document.addEventListener("pointerdown", (e) => {
  const dlg = (e.target as HTMLElement).closest("dialog") as HTMLDialogElement | null;
  if (dlg && dlg.open) makeModalResizable(dlg);
});

// The ONE drag story lives up here, right after the toast, so
// the jsdom harnesses (which extract app.ts by markers) get it
// with the helpers — see the full comment on the functions below.
// ------------------------------------------------------------------
// Panel drag (home page): any logged-in user may drag the panels
// (board / links) by their ⠿ handle and the order is saved to the
// server (POST /prefs/panels, stored in the user_prefs section).
// Anonymous visitors get no handle and no drag at all.
// ------------------------------------------------------------------

function savePanelOrder(previous: string[]) {
  const order = $$(".panel[data-panel]").map((el) => el.dataset.panel!);
  fetch("/prefs/panels", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order }),
  })
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); })
    .catch(() => {
      // The DOM move below is optimistic (the one exception to
      // the server-confirmed rule — panels have no fragment to
      // re-render). A failed save must not leave the page showing
      // an order the server does not have, so put the panels back
      // where the server still has them.
      const parent = document.querySelector(".panel[data-panel]")?.parentElement;
      if (parent) {
        for (const id of previous) {
          const el = document.querySelector(`.panel[data-panel="${id}"]`);
          if (el) parent.appendChild(el);
        }
      }
      toast("Could not save the panel order — are you still logged in?");
    });
}

function initPanelDrag() {
  const panels = $$(".panel[data-panel]");
  if (panels.length < 2) return;
  panels.forEach((panel) => {
    const handle = panel.querySelector(".drag-handle");
    if (!handle) return;
    // The handle is the only thing that starts a drag: the panel
    // itself is not draggable, so text selection still works.
    handle.addEventListener("mousedown", () => {
      if (loggedIn()) (panel as HTMLElement).draggable = true;
    });
    handle.addEventListener("mouseup", () => { (panel as HTMLElement).draggable = false; });
    panel.addEventListener("dragstart", (e) => {
      if (!loggedIn()) { e.preventDefault(); return; }
      e.dataTransfer!.effectAllowed = "move";
      e.dataTransfer!.setData("text/eu-panel", panel.dataset.panel!);
      panel.classList.add("dragging");
    });
    panel.addEventListener("dragend", () => {
      panel.classList.remove("dragging");
      (panel as HTMLElement).draggable = false;
    });
    panel.addEventListener("dragover", (e) => {
      if (!loggedIn()) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = "move";
      const rect = panel.getBoundingClientRect();
      const after = (e.clientY - rect.top) / rect.height > 0.5;
      panel.classList.toggle("drop-before", !after);
      panel.classList.toggle("drop-after", after);
    });
    panel.addEventListener("dragleave", () => panel.classList.remove("drop-before", "drop-after"));
    // Shared story rule 1: cancel dragenter too, not just
    // dragover — Chrome only keeps dispatching dragover (and only
    // fires drop) on elements whose dragenter was cancelled, and a
    // fast drag across the gap between two panels starves without it.
    panel.addEventListener("dragenter", (e) => {
      if (!loggedIn()) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = "move";
    });
    panel.addEventListener("drop", (e) => {
      e.preventDefault();
      panel.classList.remove("drop-before", "drop-after");
      const id = e.dataTransfer!.getData("text/eu-panel");
      const dragged = $(`.panel[data-panel="${id}"]`);
      if (!dragged || dragged === panel) return;
      const previous = $$(".panel[data-panel]").map((el) => el.dataset.panel!);
      const rect = panel.getBoundingClientRect();
      const after = (e.clientY - rect.top) / rect.height > 0.5;
      if (after) panel.insertAdjacentElement("afterend", dragged);
      else panel.insertAdjacentElement("beforebegin", dragged);
      savePanelOrder(previous);
      toast("Panel order saved");
    });
  });
}

// ------------------------------------------------------------------
// Board: per-post actions + drag to re-order (logged-in only).
// ------------------------------------------------------------------

function boardViewFromPage(): { single: boolean; size: number; sort: string; page: number; q: string } {
  // Careful: the toggle button's data-board-single holds the value it
  // would switch TO ("1" = turn single-line on), not the current
  // view — so read the current view from aria-pressed instead.
  const btn = $("[data-board-single]");
  const sel = $("[data-board-size]") as HTMLSelectElement | null;
  const sortSel = $("[data-board-sort]") as HTMLSelectElement | null;
  // v0.0.6 §7: the page the list is showing (the pager renders it
  // as data-board-page, board.rs) — without it every reload after
  // a drag / pin / clone jumped back to page 1.
  const pager = document.querySelector(".pager") as HTMLElement | null;
  const page = pager ? Number(pager.dataset.boardPage || "1") : 1;
  // v0.0.13 §2: the search filter rides along in every reload,
  // read from the filter input (rendered in the panel head; the
  // server also puts it in the pager URLs).
  const searchInput = document.querySelector("[data-board-search]") as HTMLInputElement | null;
  return {
    single: btn ? btn.getAttribute("aria-pressed") === "true" : true,
    size: sel ? Number(sel.value) : 20,
    sort: sortSel ? sortSel.value : "newest",
    page: Number.isFinite(page) && page >= 1 ? page : 1,
    q: searchInput ? searchInput.value.trim() : "",
  };
}

/** htmx only wires up content that IT swaps in (v3.2 §6 — same
 *  diagnosis as kanban.ts). `reloadBoard` below replaces the board
 *  list with a raw innerHTML write, so the new nodes' htmx
 *  attributes (the edit pencils' hx-get, the pager buttons) would
 *  stay inert until a full refresh — exactly the kanban "+ Add
 *  card" fault, found here too by the §6 audit: after pin / clone /
 *  protect / delete / move, the edit pencil did nothing until F5.
 *  One `htmx.process` call after the write fixes it. */
function processHtmx(el: HTMLElement): void {
  window.htmx?.process(el);
}

async function reloadBoard(single: boolean, size: number, sort: string, page = 1, q?: string) {
  const list = $("#board-list");
  if (!list) return;
  // v0.0.13 §2: default the filter to whatever the search box
  // currently holds, so pin / clone / sort reloads keep it.
  const query = q ?? boardViewFromPage().q;
  const res = await fetch(`/panels/board/list?single=${single ? 1 : 0}&page_size=${size}&sort=${encodeURIComponent(sort)}&page=${page}&q=${encodeURIComponent(query)}`);
  if (res.ok) {
    list.innerHTML = await res.text();
    processHtmx(list);
    initBoardDrag();
  }
}

/** Pin / protect / clone: POST, then reload the board in the view
 *  the page is currently showing. */
document.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest("[data-board-action]") as HTMLElement | null;
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation(); // inside a <details> summary: don't toggle it
  const action = btn.dataset.boardAction!;
  const id = btn.dataset.boardId!;
  // Clone asks first (v3.10 §3): it is one click away from the pin
  // button, and an accidental clone litters the board with copies.
  // The shared confirm modal (EUConfirm) focuses Cancel, so Enter
  // dismisses instead of cloning. Pin / Protect stay instant.
  if (action === "clone") {
    const ask = window.EUConfirm;
    if (typeof ask !== "function") {
      toast("The confirm dialog is not available yet — please try again in a moment.");
      return;
    }
    let ok = false;
    try {
      ok = await ask("Clone this post?", "Clone this post? A copy will be added to the board.");
    } catch {
      return;
    }
    if (!ok) return;
  }
  const res = await fetch(`/panels/board/posts/${encodeURIComponent(id)}/${action}`, { method: "POST" });
  if (!res.ok) { toast("That didn't work — are you still logged in?"); return; }
  const view = boardViewFromPage();
  await reloadBoard(view.single, view.size, view.sort);
  toast(action === "clone" ? "Post cloned" : action === "pin" ? "Pin toggled" : "Protection toggled");
});

/** Delete a board post, both views (v3.1 §11). The diagnosis: the
 *  single-line button carried `data-action="delete-post"` but NO
 *  handler for it ever existed in app.ts — the `[data-board-action]`
 *  handler above only matches pin / clone / protect, and the global
 *  `[data-action]` switch has no `delete-post` case either — so the
 *  click did nothing at all (and, being inside a
 *  <details><summary>, it toggled the row open/closed instead). The
 *  full view used an htmx delete with a native prompt. Both views
 *  now share this one handler: stop the click from toggling the
 *  <details>, ask the shared confirm modal, and only then DELETE
 *  the post and reload the board in the current view. The server
 *  route itself (DELETE /panels/board/posts/{id}) already worked —
 *  it was the missing client handler, not the route.
 *  v0.0.30 §protected-delete: the confirm is now the shared
 *  two-step Ad4ConfirmDelete — a protected post (the row carries
 *  data-protected="1" from board/mod.rs) gets the second,
 *  protection-specific modal naming the post; an unprotected post
 *  keeps the single confirm. */
document.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest("[data-action='delete-post']") as HTMLElement | null;
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation(); // inside a <details> summary: don't toggle it
  const url = btn.dataset.deleteUrl;
  if (!url) return;
  const postEl = btn.closest("[data-post-id]") as HTMLElement | null;
  const isProtected = postEl?.dataset.protected === "1";
  const postTitle =
    postEl?.querySelector(".post-title")?.textContent?.trim() ||
    postEl?.querySelector("h3")?.textContent?.trim() ||
    "this post";
  const ask = window.Ad4ConfirmDelete;
  if (typeof ask !== "function") {
    toast("The confirm dialog is not available yet — please try again in a moment.");
    return;
  }
  let ok = false;
  try {
    ok = await ask("post", postTitle, isProtected, "Delete this post?", "Delete this post? This cannot be undone.");
  } catch {
    return;
  }
  if (!ok) return;
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) { toast("Could not delete that post — are you still logged in?"); return; }
  const view = boardViewFromPage();
  await reloadBoard(view.single, view.size, view.sort);
  // v0.0.30 §undo-delete: the server stashed the post and answers
  // with the undo token — offer Undo instead of the plain toast.
  // (The confirm still says "cannot be undone": that wording is
  // what the protected-delete harness asserts, and it is true
  // once the 20-second window closes.)
  if (!undoFromResponse(res, postTitle)) toast("Post deleted");
});

/** Drag a post by its ⠿ handle. Only the handle starts a drag, and
 *  only when logged in. On drop, the post is moved before the post
 *  it was dropped on (or to the end of the displayed list). */
// v3.11 §5: the board is open to anonymous users (v3.9 §4), and the
// server's move endpoint allows anyone to re-order — so the drag
// must not be gated on login either. It used to be: the mousedown
// only set draggable when logged in, and dragstart/dragover bailed
// out for anonymous visitors, so dragging a post just selected its
// text (the browser's default drag). The gates were left over from
// before the board opened up; the server already allowed the move.
// The PANEL drag (initPanelDrag, above) is different — panel order
// is a per-user preference, so that one stays logged-in only.
// A protected post has no grip at all for non-admins (board.rs
// only renders .post-drag when the viewer may move it), so the
// drag cannot start on one; move_post also refuses it server-side.
//
// v0.0.6 §7 — DELEGATED, and the pinned boundary is explicit.
// The old code bound a dragstart/dragover/drop listener to EVERY
// post node and re-bound them after every list reload (a
// `dragBound` guard per node). That worked in jsdom and in a real
// browser for the first drag — but it is fragile by construction:
// any swap that replaces #board-list's content without re-running
// the binder (an htmx swap, a second reload racing the first,
// a pager click) silently leaves the new rows undraggable, and
// the failure only shows up on the SECOND drag, after the first
// one already replaced the list. The listeners now live ONCE on
// #board-list itself, which reloadBoard / htmx never replace —
// only its innerHTML changes — so a drag works on the second,
// third and tenth row exactly as on the first, with no re-binding
// and no per-node guard at all. initBoardDrag is still called
// from the old call sites; it no-ops when the list is already
// bound (the `data-drag-delegated` flag on the list).
//
// The pinned boundary (the other half of Lock's report — verified
// against the live server: dragging an unpinned post above a
// pinned one returned 200 but the displayed order did NOT change,
// because move_post re-sorts pinned posts to the top on every
// render, so the cross-boundary move was a silent no-op): a drop
// whose dragged post and target are in different pin groups is
// refused HERE, with a toast that says why, instead of posting a
// move the server will silently un-do. `data-pinned` on the post
// (board.rs) is what the check reads. Dragging works within the
// pinned group and within the unpinned group, as move_post
// documents.
let boardDragSource: { id: string; pinned: boolean } | null = null;

function initBoardDrag() {
  const list = $("#board-list");
  if (!list) return;
  if ((list as HTMLElement).dataset.dragDelegated) return;
  (list as HTMLElement).dataset.dragDelegated = "1";
  const postOf = (t: EventTarget | null): HTMLElement | null =>
    (t as HTMLElement | null)?.closest?.("[data-post-id]") as HTMLElement | null;
  // The post a drag event belongs to — the post under the pointer,
  // or, when the pointer is in the margin GAP between posts (where
  // the event target is #board-list itself and postOf finds
  // nothing), the nearest post BELOW the pointer (shared story
  // rule 2 — the gap belongs to the post below it), or the last
  // post when below them all. Without this the gaps are dead
  // zones: dragover there never calls preventDefault, so Chrome
  // marks the spot not-a-drop-target, and a fast drag that crosses
  // a gap can stop getting dragover events at all.
  const dropPost = (e: DragEvent): HTMLElement | null => {
    const direct = postOf(e.target);
    if (direct) return direct;
    return ad4RowBelow(list as HTMLElement, "[data-post-id]", e.clientY);
  };
  // The ONE slot computation for this list (shared story rules
  // 3–4): the target row (gap-aware) + before/after from the
  // pointer's fraction down the row and the drag direction.
  // dragover (the landing line) and drop (the commit) both call
  // this, so they can never disagree. boardDragStartY is the
  // dragstart clientY — the direction a drop on a post's
  // grip/title (frac 0.566 of the 74px single-line row) follows.
  let boardDragStartY: number | null = null;
  const boardDropSlot = (e: DragEvent): { post: HTMLElement; after: boolean } | null => {
    const post = dropPost(e);
    if (!post) return null;
    return { post, after: ad4After(post.getBoundingClientRect(), e.clientY, boardDragStartY) };
  };
  list.addEventListener("mousedown", (e) => {
    const handle = (e.target as HTMLElement).closest(".post-drag");
    if (!handle) return;
    const post = postOf(handle);
    if (post) (post as HTMLElement).draggable = true;
  });
  list.addEventListener("mouseup", (e) => {
    const handle = (e.target as HTMLElement).closest(".post-drag");
    if (!handle) return;
    const post = postOf(handle);
    if (post) (post as HTMLElement).draggable = false;
  });
  list.addEventListener("dragstart", (e) => {
    const post = postOf(e.target);
    if (!post) return;
    const de = e as DragEvent;
    de.dataTransfer!.effectAllowed = "move";
    de.dataTransfer!.setData("text/eu-post", (post as HTMLElement).dataset.postId!);
    boardDragSource = { id: (post as HTMLElement).dataset.postId!, pinned: (post as HTMLElement).dataset.pinned === "1" };
    boardDragStartY = de.clientY;
    post.classList.add("dragging");
    // v0.0.23: while a drag is live, the grips stop being hit
    // targets (panels.css: .drag-active .post-drag). Lock's bug:
    // a drop released exactly on another post's grip never
    // reordered — the grip (and its SVG) is the one spot on the
    // row where the drop could be swallowed; with pointer-events
    // off, every drop lands on the row itself.
    list.classList.add("drag-active");
  });
  list.addEventListener("dragend", (e) => {
    const post = postOf(e.target);
    list.classList.remove("drag-active");
    ad4ClearSlots(list as HTMLElement, "[data-post-id]");
    boardDragStartY = null;
    if (!post) return;
    post.classList.remove("dragging");
    (post as HTMLElement).draggable = false;
    boardDragSource = null;
  });
  // Cancel dragenter too, not just dragover: Chrome only keeps
  // dispatching dragover — and only allows the drop — on elements
  // whose dragenter was canceled. Without this, a fast drag that
  // crosses a gap (or a new post) before the second dragover stops
  // getting dragover events entirely, so the drop never becomes
  // allowed and the drag silently does nothing (reproduced in the
  // headless-Chromium harness: dragover fired once at 130ms, then
  // never again, and the cross-boundary toast never appeared;
  // canceling dragenter makes dragover, drop and the toast fire).
  // dropPost (not postOf) so the gap counts as its post below.
  // The slot is ALSO drawn here, not only in dragover: measured
  // in headless Chrome (v0.0.27 §5), dragover fires only 1–3 times
  // over a 6–10 step synthetic drag while dragenter fires at every
  // element crossing, so a dragover-only line freezes on the row
  // where the last dragover happened. dragenter and dragover both
  // call boardDropSlot — the same computation the drop commits
  // through — so the line can never disagree with the landing.
  list.addEventListener("dragenter", (e) => {
    const slot = boardDropSlot(e as DragEvent);
    if (!slot) return;
    const de = e as DragEvent;
    de.preventDefault();
    de.dataTransfer!.dropEffect = "move";
    const sameGroup = !boardDragSource || boardDragSource.pinned === (slot.post.dataset.pinned === "1");
    ad4ClearSlots(list as HTMLElement, "[data-post-id]");
    ad4SetSlot(slot.post, sameGroup ? slot.after : null);
  });
  list.addEventListener("dragover", (e) => {
    // boardDropSlot (not postOf): the pointer may be in the margin
    // gap between posts, where the event target is the list itself
    // — the gap belongs to the post below it, so dragover still
    // calls preventDefault there and the drag stays alive.
    const slot = boardDropSlot(e as DragEvent);
    if (!slot) return;
    const de = e as DragEvent;
    de.preventDefault();
    de.dataTransfer!.dropEffect = "move";
    // The landing line (shared story rule 4): only the same pin
    // group gets one — a cross-group drop is refused on drop (with
    // a toast), and the missing line is the hint before the user
    // lets go. The line is drawn by the same computation the drop
    // commits through, so what you see is where it lands.
    const sameGroup = !boardDragSource || boardDragSource.pinned === (slot.post.dataset.pinned === "1");
    ad4ClearSlots(list as HTMLElement, "[data-post-id]");
    ad4SetSlot(slot.post, sameGroup ? slot.after : null);
  });
  list.addEventListener("dragleave", (e) => {
    // Only clear when the drag actually LEAVES the list (the
    // pointer entered something outside it, or left the window).
    // Clearing on every child transition made the landing line
    // flicker: Chrome fires dragleave when the pointer crosses
    // from one child to the next inside the same post, and that
    // leave can land AFTER the dragover that drew the line, so
    // the line vanished mid-drag even though the drop still
    // worked. dragover already clears + redraws the line on
    // every move, so it owns the line while the drag is inside.
    if (!list.contains((e as DragEvent).relatedTarget as Node | null)) {
      ad4ClearSlots(list as HTMLElement, "[data-post-id]");
    }
  });
  list.addEventListener("drop", async (e) => {
    // boardDropSlot (not postOf): a release in the margin gap
    // between posts still drops — above the post below the gap.
    const slot = boardDropSlot(e as DragEvent);
    if (!slot) return;
    const post = slot.post;
    const after = slot.after;
    const de = e as DragEvent;
    de.preventDefault();
    ad4ClearSlots(list as HTMLElement, "[data-post-id]");
    const id = de.dataTransfer!.getData("text/eu-post");
    if (!id || id === (post as HTMLElement).dataset.postId) return;
    const targetPinned = (post as HTMLElement).dataset.pinned === "1";
    if (boardDragSource && boardDragSource.pinned !== targetPinned) {
      toast("Pinned posts always stay at the top — drag within the pinned group or within the unpinned group.");
      return;
    }
    // "before" is this post, or the next post if dropped below it,
    // or null (end of the displayed list) if it was the last one.
    let before: string | null;
    if (after) {
      const next = post.nextElementSibling as HTMLElement | null;
      before = next && next.dataset.postId ? next.dataset.postId : null;
    } else {
      before = (post as HTMLElement).dataset.postId!;
    }
    // v0.0.24: a drop asks first (Lock) — the confirm names both
    // posts, and cancelling leaves the board exactly as it was.
    const titleOf = (pid: string | null): string => {
      if (!pid) return "";
      const row = list.querySelector<HTMLElement>(`[data-post-id="${CSS.escape(pid)}"]`);
      return row?.querySelector(".post-title")?.textContent?.trim() ?? "";
    };
    const srcTitle = titleOf(id) || "this post";
    const where = before === null
      ? "at the end of the board"
      : `${after ? "below" : "above"} “${titleOf(before) || "that post"}”`;
    const ok = window.EUConfirm
      ? await window.EUConfirm("Move post?", `Put “${srcTitle}” ${where}?`, "Move")
      : true;
    if (!ok) return;
    const res = await fetch(`/panels/board/posts/${encodeURIComponent(id)}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ before }),
    });
    if (!res.ok) { toast("Could not move that post."); return; }
    const view = boardViewFromPage();
    await reloadBoard(view.single, view.size, view.sort, view.page);
    toast("Post moved");
  });
}

// ------------------------------------------------------------------
// Widget list drag-and-drop reorder (v0.0.23) — the board's
// delegated pattern on #widget-list: mousedown on a row's grip
// makes the row draggable; a drop posts {before} to
// /panels/widgets/{id}/move and swaps in the returned fragment.
// The grip is pointer-events:none while a drag is live (the same
// drop-on-the-grip fix as the board). One binding on the
// container survives the fragment swaps the row buttons cause.
// ------------------------------------------------------------------
function initWidgetDrag() {
  const list = $("#widget-list");
  if (!list) return;
  if ((list as HTMLElement).dataset.widgetDragDelegated) return;
  (list as HTMLElement).dataset.widgetDragDelegated = "1";
  const rowOf = (t: EventTarget | null): HTMLElement | null =>
    (t as HTMLElement | null)?.closest?.("[data-widget-row]") as HTMLElement | null;
  // Shared story rules 2–4: the row under the pointer, or the
  // nearest row below it in a gap (the old code used rowOf only,
  // so a release in the 8px gap between rows never called
  // preventDefault and Chrome fired no drop at all — reproduced
  // in the browser harness: moves []), plus the one slot
  // computation dragover and drop share.
  const dropRow = (e: DragEvent): HTMLElement | null => {
    const direct = rowOf(e.target);
    if (direct) return direct;
    return ad4RowBelow(list as HTMLElement, "[data-widget-row]", e.clientY);
  };
  let widgetDragStartY: number | null = null;
  const widgetDropSlot = (e: DragEvent): { row: HTMLElement; after: boolean } | null => {
    const row = dropRow(e);
    if (!row) return null;
    return { row, after: ad4After(row.getBoundingClientRect(), e.clientY, widgetDragStartY) };
  };
  let srcId: string | null = null;
  list.addEventListener("mousedown", (e) => {
    const grip = (e.target as HTMLElement).closest(".widget-drag");
    if (!grip) return;
    const row = rowOf(grip);
    if (row) row.draggable = true;
  });
  list.addEventListener("mouseup", (e) => {
    const grip = (e.target as HTMLElement).closest(".widget-drag");
    if (!grip) return;
    const row = rowOf(grip);
    if (row) row.draggable = false;
  });
  list.addEventListener("dragstart", (e) => {
    const row = rowOf(e.target);
    if (!row) return;
    const de = e as DragEvent;
    srcId = row.dataset.widgetRow!;
    widgetDragStartY = de.clientY;
    de.dataTransfer!.effectAllowed = "move";
    de.dataTransfer!.setData("text/eu-widget", srcId);
    row.classList.add("dragging");
    list.classList.add("drag-active");
  });
  list.addEventListener("dragend", () => {
    srcId = null;
    widgetDragStartY = null;
    list.classList.remove("drag-active");
    ad4ClearSlots(list as HTMLElement, "[data-widget-row]");
    list.querySelectorAll("[data-widget-row]").forEach((r) => {
      (r as HTMLElement).draggable = false;
      r.classList.remove("dragging", "drop-target");
    });
  });
  list.addEventListener("dragenter", (e) => {
    // Gap-aware (dropRow, not rowOf): a dragenter in the gap
    // between rows must be cancelled too, or Chrome stops
    // dispatching dragover there and the drop never becomes
    // allowed — the widget half of the v0.0.6 board fix. The slot
    // is drawn here as well as in dragover (same reason as the
    // board's dragenter note: dragover fires sparsely in headless
    // Chrome while dragenter fires at every crossing).
    const slot = widgetDropSlot(e as DragEvent);
    if (!slot) return;
    (e as DragEvent).preventDefault();
    const srcRow = srcId
      ? list.querySelector<HTMLElement>(`[data-widget-row="${CSS.escape(srcId)}"]`)
      : null;
    const sameGroup = !srcRow || srcRow.dataset.pinned === slot.row.dataset.pinned;
    ad4ClearSlots(list as HTMLElement, "[data-widget-row]");
    ad4SetSlot(slot.row, sameGroup ? slot.after : null);
  });
  list.addEventListener("dragover", (e) => {
    const slot = widgetDropSlot(e as DragEvent);
    if (!slot) return;
    const de = e as DragEvent;
    de.preventDefault();
    de.dataTransfer!.dropEffect = "move";
    // Only the same pin group gets the landing line (the drop
    // refuses a cross-group move with a toast — the missing line
    // is the hint before letting go).
    const srcRow = srcId
      ? list.querySelector<HTMLElement>(`[data-widget-row="${CSS.escape(srcId)}"]`)
      : null;
    const sameGroup = !srcRow || srcRow.dataset.pinned === slot.row.dataset.pinned;
    ad4ClearSlots(list as HTMLElement, "[data-widget-row]");
    ad4SetSlot(slot.row, sameGroup ? slot.after : null);
  });
  list.addEventListener("dragleave", (e) => {
    // Only when the drag leaves the list entirely — see the board
    // dragleave note: clearing on every child transition flickers
    // the landing line off (a leave can land after the dragover
    // that drew it). dragover owns the line while inside.
    if (!list.contains((e as DragEvent).relatedTarget as Node | null)) {
      ad4ClearSlots(list as HTMLElement, "[data-widget-row]");
    }
  });
  list.addEventListener("drop", async (e) => {
    const slot = widgetDropSlot(e as DragEvent);
    if (!slot || !srcId) return;
    const row = slot.row;
    const after = slot.after;
    const de = e as DragEvent;
    de.preventDefault();
    ad4ClearSlots(list as HTMLElement, "[data-widget-row]");
    const id = srcId;
    srcId = null;
    if (id === row.dataset.widgetRow) return;
    let before: string | null;
    if (after) {
      const next = row.nextElementSibling as HTMLElement | null;
      before = next && next.dataset.widgetRow ? next.dataset.widgetRow : null;
    } else {
      before = row.dataset.widgetRow!;
    }
    if (before === id) return;
    // v0.0.24: pinned widgets stay on top — no cross-group drops,
    // and a drop asks first (Lock), like the board's.
    const srcRow = list.querySelector<HTMLElement>(`[data-widget-row="${CSS.escape(id)}"]`);
    const srcPinned = srcRow?.dataset.pinned === "1";
    const tgtPinned = row.dataset.pinned === "1";
    if (srcRow && srcPinned !== tgtPinned) {
      toast("Pinned widgets always stay at the top — drag within the pinned group or within the unpinned group.");
      return;
    }
    const nameOf = (r: HTMLElement | null): string =>
      r?.querySelector(".widget-name")?.textContent?.trim() ?? "";
    const where = before === null
      ? "at the end of the list"
      : `${after ? "below" : "above"} “${nameOf(list.querySelector<HTMLElement>(`[data-widget-row="${CSS.escape(before)}"]`)) || "that widget"}”`;
    const ok = window.EUConfirm
      ? await window.EUConfirm("Move widget?", `Put “${nameOf(srcRow) || "this widget"}” ${where}?`, "Move")
      : true;
    if (!ok) return;
    const res = await fetch(`/panels/widgets/${encodeURIComponent(id)}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ before }),
    });
    if (!res.ok) {
      toast("Could not move that widget.");
      return;
    }
    (list as HTMLElement).innerHTML = await res.text();
    if (window.htmx) window.htmx.process(list as HTMLElement);
    toast("Widget moved");
  });
}

// ------------------------------------------------------------------
// Manage page: Expand all / Collapse all (v3.4 §4).
// ------------------------------------------------------------------
//
// One delegated listener, bound once on `document`: the button lives
// inside #tree, so every tree swap re-renders it — delegation means
// the handler can never be lost by a swap, and no inline attribute
// is needed. (The v3.3 inline `hx-on--click` never ran at all: in
// htmx 2.x the double-dash form is the htmx-event shorthand, so
// `hx-on--click` registers for `htmx:click`, an event htmx never
// fires. See admin.rs `tree_markup` for the full diagnosis.)
// Every nested subtree IS `details.subtree` (tree_item renders one
// per node with children, at every depth), so one selector opens
// every level; Collapse closes every level. The label flips on the
// same rule the old handler intended: if any subtree is closed,
// Expand opens them all, otherwise Collapse closes them all.

// ------------------------------------------------------------------
// Manage page: in-page navigation scroll-spy (v3.11 §3).
// ------------------------------------------------------------------
//
// The sticky "On this page" nav (admin.rs) is plain anchor links —
// the browser jumps, no JavaScript needed for that part. This only
// highlights the section you are currently in, by measuring the
// section headings on scroll (see the note inside initManageNav for
// why it is not an IntersectionObserver). No-ops on every other
// page (there is no .manage-nav there).
function initManageNav() {
  const nav = $(".manage-nav");
  if (!nav) return;
  const links = $$("a[data-manage-nav]", nav);
  if (!links.length) return;
  const sections = links
    .map((a) => document.getElementById(a.dataset.manageNav!))
    .filter((s): s is HTMLElement => !!s);
  if (!sections.length) return;
  const setActive = (id: string) => {
    links.forEach((a) => a.classList.toggle("active", a.dataset.manageNav === id));
  };
  // Scroll-spy, done by measuring headings on scroll (not an
  // IntersectionObserver): a tall section — Users holds a whole
  // table — still overlaps the viewport long after you have scrolled
  // past its heading, so "any part in view" keeps highlighting it
  // while you are reading the NEXT section. The current section is
  // the last one whose heading has scrolled past the sticky nav
  // (top <= 130px, just below the ~72px top bar + ~45px nav). At the
  // very bottom the last section is current even though its heading
  // sits mid-viewport, because the page cannot scroll any further.
  const onScroll = () => {
    const threshold = 130;
    let current = sections[0].id;
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= threshold) current = sec.id;
    }
    const atBottom =
      window.scrollY + window.innerHeight >=
      document.documentElement.scrollHeight - 2;
    if (atBottom) current = sections[sections.length - 1].id;
    setActive(current);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

initManageNav();

// Manage page: the "what the search matches" checkboxes (v3.16 §3).
// At least one must stay on — unchecking the last one re-checks it
// and says why, instead of letting the form save a search that
// matches nothing. (The server forces Label back on if all three
// arrive off anyway; this is the friendly version, in the browser.)
document.addEventListener("change", (e) => {
  const box = e.target as HTMLElement;
  if (!box.matches('input[type="checkbox"][name^="search_match_"]')) return;
  if ((box as HTMLInputElement).checked) return;
  const form = box.closest("form");
  if (!form) return;
  const boxes = [...form.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name^="search_match_"]')];
  if (boxes.some((b) => b.checked)) return;
  (box as HTMLInputElement).checked = true;
  toast("At least one search field must stay on.");
});

document.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest("#expand-all-trees") as HTMLElement | null;
  if (!btn) return;
  const subs = $$("details.subtree") as HTMLDetailsElement[];
  const anyClosed = subs.some((d) => !d.open);
  subs.forEach((d) => { d.open = anyClosed; });
  btn.textContent = anyClosed ? "Collapse all" : "Expand all";
});

// ------------------------------------------------------------------
// Sidebar tree: flyout menus (v3.3 §1, hover added in v3.7 §4)
// ------------------------------------------------------------------
//
// TWO ways to open a submenu, and they mean different things:
//   * HOVER a parent row -> its submenu opens after a short beat
//     (150 ms, so sweeping the mouse across rows doesn't flicker
//     panels open) and closes when the mouse leaves the row AND the
//     panel (a configurable grace, default 600 ms — Manage → Site
//     settings, "Flyout menus: seconds…"; the 8px gap between row
//     and panel doesn't kill it mid-travel). Hover-opened flyouts
//     are NOT pinned.
//   * CLICK a parent row -> the submenu opens PINNED: it stays open
//     after the mouse leaves, until the row is clicked again, another
//     parent is clicked, the user clicks outside, presses Esc, or
//     navigates. Clicking a hover-opened flyout's row pins it.
//     Hovering another parent never closes a pinned flyout —
//     clicking another parent does (an explicit switch).
// The old downward-expanding accordion is gone.
//
// v0.0.2: the top navbar's dropdowns reuse this whole mechanism —
// their root node is a .tree-node in nav.topnav (layout.rs), and
// openFlyout marks ONLY that root panel data-downward, so
// positionFlyout drops it BELOW its row instead of rightward.
// v0.0.3 §2: EVERY nested submenu opens RIGHTWARD from its own row,
// in BOTH modes — a nested panel never inherits `data-downward`
// from its parent (the v0.0.2 rule did exactly that, so in TOP mode
// System Bookmarks > Virtualization > Proxmox dropped downward and
// node01/node02 landed top-left).
//
// The submenu is server-rendered inside `.tree-flyout` in the row's
// <li> (layout.rs). Opening moves that panel to <body> and positions
// it `position: fixed` against the clicked row: the sidebar has
// overflow hidden/auto and the glass themes put backdrop-filter on
// it, either of which could clip a fixed descendant, and moving it
// out also means the sidebar width never changes (no reflow).
// Closing moves it back into its <li> (it is the <li>'s last child,
// so appendChild restores its exact place). The open panel gets
// `.open`, its <li> gets `.flyout-open`, and the row's caret gets
// `aria-expanded="true"` — never :hover.

/** Where each open flyout belongs: its <li> in the sidebar tree. */
const flyoutHomes = new WeakMap<HTMLElement, HTMLElement>();

/** Flyouts opened by CLICK (pinned): hover never closes these. */
const pinnedFlyouts = new Set<HTMLElement>();

/** The reverse map (v3.7 §4, found by the jsdom harness): node -> its
 *  flyout. Needed because `flyoutOf` below must work while the
 *  flyout is OPEN — and an open flyout was moved to <body>, so the
 *  descendant query finds nothing. Without this map, `toggleFlyout`
 *  returned early on every click of an open row, so click-again
 *  NEVER closed a flyout (latent since v3.3 — pinning worked, which
 *  is why nobody noticed; the close paths that did work were
 *  outside-click and Esc). */
const flyoutByHome = new WeakMap<HTMLElement, HTMLElement>();

/** Parent flyout of each open flyout (v0.0.4 §1): the panel its home
 *  row lived in when it opened. Recorded at open time, because the
 *  move to <body> breaks the DOM chain a walk would need — see
 *  ancestorFlyouts below. A flyout with no entry has no parent
 *  panel (its row lives in the sidebar / top navbar itself). */
const flyoutParent = new WeakMap<HTMLElement, HTMLElement>();

/** The flyout panel `node`'s row lives in right now, if any — the
 *  immediate parent panel, found by a DOM walk. This walk only ever
 *  finds ONE level (the panel directly above the row), which is all
 *  a DOM walk can still prove after the move to <body>: the row
 *  really is inside that panel. Deeper levels come from
 *  flyoutParent, never from a longer walk. */
function containingFlyout(node: HTMLElement): HTMLElement | null {
  let el: HTMLElement | null = node.parentElement;
  while (el) {
    if (el.classList.contains("tree-flyout")) return el;
    el = el.parentElement;
  }
  return null;
}

/** Every ancestor panel of an open flyout, via the recorded chain:
 *  its parent, its parent's parent, and so on up to the root. */
function flyoutAncestors(flyout: HTMLElement): Set<HTMLElement> {
  const out = new Set<HTMLElement>();
  let cur = flyoutParent.get(flyout) ?? null;
  while (cur) {
    out.add(cur);
    cur = flyoutParent.get(cur) ?? null;
  }
  return out;
}

function flyoutOf(node: HTMLElement): HTMLElement | null {
  // Closed: the panel is still inside its <li>. Open: it lives in
  // <body>, so fall back to the reverse map.
  return (node.querySelector(":scope > .tree-flyout") as HTMLElement | null)
    ?? flyoutByHome.get(node) ?? null;
}

function openFlyouts(): HTMLElement[] {
  return $$(".tree-flyout.open");
}

function isFlyoutOpen(): boolean {
  return openFlyouts().length > 0;
}

/** Close one flyout: deeper flyouts first, then hide it and move it
 *  back into its <li>. A deeper flyout is one whose recorded
 *  ancestor chain (flyoutAncestors) contains this flyout — the old
 *  test, `flyout.contains(home)`, only found IMMEDIATE children: a
 *  grandchild's home <li> lives inside the child's panel, which was
 *  itself moved to <body>, so it is no longer inside this flyout at
 *  all. The contains() check is kept as a belt-and-braces fallback
 *  for a home that genuinely is inside this panel. */
function closeFlyout(flyout: HTMLElement) {
  openFlyouts().forEach((f) => {
    const home = flyoutHomes.get(f);
    if (f !== flyout && (flyoutAncestors(f).has(flyout) || (home && flyout.contains(home)))) closeFlyout(f);
  });
  flyout.classList.remove("open");
  flyout.hidden = true;
  flyout.style.left = "";
  flyout.style.top = "";
  delete flyout.dataset.downward;
  pinnedFlyouts.delete(flyout);
  flyoutParent.delete(flyout);
  const home = flyoutHomes.get(flyout);
  if (home) {
    home.classList.remove("flyout-open");
    home.querySelector(":scope > .tree-row > .tree-toggle")?.setAttribute("aria-expanded", "false");
    home.appendChild(flyout);
  }
}

function closeAllFlyouts() {
  // Snapshot: closing mutates the live list.
  openFlyouts().forEach((f) => closeFlyout(f));
}

/** Close the topmost (deepest) open flyout only — the Esc behaviour. */
function closeTopFlyout() {
  const open = openFlyouts();
  const top = open[open.length - 1];
  if (top) closeFlyout(top);
}

/** Every open flyout that contains `node` in the menu chain: the
 *  node's own ancestor panels.
 *
 *  v0.0.4 §1 — WHY THIS NO LONGER WALKS THE DOM: an open flyout is
 *  MOVED to <body>, so a node inside it is no longer a DOM
 *  descendant of its GRANDPARENT flyout. Walking up from Proxmox
 *  (inside the moved Virtualization panel) found only that panel —
 *  never the System Bookmarks dropdown — so opening Proxmox's
 *  flyout closed the root as a "non-ancestor", closeFlyout(root)
 *  then closed Virtualization too, and positionFlyout measured the
 *  Proxmox row inside the just-hidden panel (all zeros): (8, 8).
 *  The pinned path hid this (pinFlyoutChain + keepPinned kept
 *  pinned ancestors alive), and pinning ONLY the root then hovering
 *  deeper worked for the same reason — but the plain unpinned hover
 *  chain, and click-pinning every level in turn, both broke.
 *  Now: the immediate parent comes from the DOM walk
 *  (containingFlyout — the row really is inside that panel), and
 *  every deeper level comes from the chain recorded at open time
 *  (flyoutParent, set in openFlyout), which the move to <body>
 *  cannot break. */
function ancestorFlyouts(node: HTMLElement): Set<HTMLElement> {
  const out = new Set<HTMLElement>();
  const parent = containingFlyout(node);
  if (!parent) return out;
  out.add(parent);
  flyoutAncestors(parent).forEach((f) => out.add(f));
  return out;
}

/** Place an open flyout against its row (v3.4 §2).
 *
 *  ROOT CAUSE of the top-left bug — two defects that combined:
 *    1. `openFlyout` decided which flyouts are ancestors with
 *       `home.contains(node)` — but an open flyout was MOVED to
 *       `document.body`, so its rows no longer live inside their
 *       home `<li>`: `contains` returned false for the TRUE
 *       ancestor, and opening a level-3 flyout CLOSED its level-2
 *       parent first. (The old code, now removed:
 *       `if (f !== flyout && !(home && home.contains(node))) closeFlyout(f);`)
 *    2. `positionFlyout` then measured that parent with
 *       `row.closest(".tree-flyout")` — the just-closed, hidden
 *       panel — and a hidden element's `getBoundingClientRect()` is
 *       all zeros, so `left = 0 + 8` and `top = row.top = 0`: the
 *       panel landed at (8, 8), the top-left corner. (The old code:
 *       `left = parentFlyout.getBoundingClientRect().right + 8;`)
 *  The fix: ancestors are found by walking up from the clicked node
 *  (`ancestorFlyouts`, which works after the move to <body>), so
 *  they stay open; and positioning uses ONLY the clicked row —
 *  `left` = the row's right edge + 8px, `top` = the row's top —
 *  clamped into the viewport, flipping to the row's left side when
 *  there is no room on the right. No parent rect is ever read, so a
 *  hidden panel can no longer poison the position.
 *  v0.0.4 §1 adds the second half of that defence: openFlyout
 *  measures the row BEFORE closing anything and passes the rect in
 *  (`preRect`), so even if a future close ever hides the row first,
 *  positionFlyout still positions from the live measurement. The
 *  no-argument read (`row.getBoundingClientRect()`) stays as the
 *  fallback for direct callers. */
function positionFlyout(flyout: HTMLElement, row: HTMLElement, preRect?: DOMRect) {
  const GAP = 8;
  const rect = preRect ?? row.getBoundingClientRect();
  // v0.0.2: a flyout opened from the top navbar drops DOWNWARD
  // (below its row), not rightward — openFlyout marks such panels
  // `data-downward`. The clamping below is the same, mirrored: a
  // downward panel that would run off the right edge aligns its
  // right edge with the row's instead of flipping to the left.
  let left: number;
  let top: number;
  if (flyout.dataset.downward === "1") {
    left = rect.left;
    top = rect.bottom + GAP;
  } else {
    left = rect.right + GAP;
    top = rect.top;
  }
  flyout.style.left = `${left}px`;
  flyout.style.top = `${top}px`;
  // Measure now that it is visible (openFlyout un-hides it first),
  // then clamp into the viewport.
  const h = flyout.offsetHeight;
  const w = flyout.offsetWidth;
  if (top + h > window.innerHeight - GAP) top = Math.max(GAP, window.innerHeight - h - GAP);
  if (left + w > window.innerWidth - GAP) {
    if (flyout.dataset.downward === "1") {
      left = Math.max(GAP, rect.right - w);
    } else {
      // No room on the right: flip to the left side of the row.
      const flipped = rect.left - w - GAP;
      left = flipped >= GAP ? flipped : Math.max(GAP, window.innerWidth - w - GAP);
    }
  }
  if (left < GAP) left = GAP;
  if (top < GAP) top = GAP;
  flyout.style.left = `${left}px`;
  flyout.style.top = `${top}px`;
}

/** Pin a flyout AND its ancestor flyouts, so the whole chain stays
 *  open (v3.16 §2). This is what makes pinning a nested submenu work
 *  without pinning the top level first: the old behaviour pinned
 *  only the flyout you clicked, so when the mouse left, the
 *  UNPINNED parent closed on its hover timer — and closing a parent
 *  closes its deeper flyouts first (see closeFlyout), so the nested
 *  pin never stuck. Pinning the ancestors with the child keeps the
 *  whole chain open; clicking any level again unpins just that
 *  level (toggleFlyout closes it, which closes its deeper flyouts
 *  first, exactly as before).
 *
 *  v0.0.5 §1 — SINGLE-PIN RULE: pinning any flyout first unpins
 *  (and closes) every previously pinned flyout that is NOT an
 *  ancestor of the newly pinned one, so only one chain is ever
 *  pinned at a time. Before this, the toggleFlyout pin path called
 *  straight here with no close at all: hover Docs open (the hover
 *  path keeps pinned flyouts alone), then click Docs to pin it,
 *  and both Docs AND the earlier Virtualization pin stayed pinned
 *  — the openFlyout pinned path already closed non-ancestors, but
 *  this path did not. A pinned flyout that IS an ancestor stays
 *  (it is part of the new chain); a pinned DESCENDANT of the new
 *  pin does not — it is not an ancestor, so it closes too. That
 *  cannot strand the new pin: a descendant of a closed flyout
 *  cannot be an ancestor of the new one (the recorded
 *  flyoutParent chain is transitive — if it were, the closed
 *  flyout would be an ancestor too, and in `keep`). Closing only
 *  non-ancestors also means the new pin's own row is never inside
 *  a panel closed here, so no rect is ever measured inside a
 *  just-hidden panel (the v3.4 / v0.0.4 §1 (8, 8) rule). */
function pinFlyoutChain(flyout: HTMLElement, node: HTMLElement) {
  const keep = ancestorFlyouts(node);
  // Snapshot: closeFlyout mutates pinnedFlyouts.
  Array.from(pinnedFlyouts).forEach((f) => {
    if (f !== flyout && !keep.has(f)) closeFlyout(f);
  });
  pinnedFlyouts.add(flyout);
  ancestorFlyouts(node).forEach((f) => pinnedFlyouts.add(f));
}

/** Open a flyout against its row.
 *
 *  `opts.pinned` — the open came from a CLICK: the flyout is pinned
 *    (hover never closes it) and any other open flyout that is not
 *    an ancestor closes, pinned or not — a click is an explicit
 *    switch.
 *  `opts.keepPinned` — the open came from a HOVER: pinned flyouts
 *    that are not ancestors are LEFT ALONE (the user pinned them on
 *    purpose), only unpinned ones close.
 *  With neither flag the flyout opens unpinned (hover path).
 */
function openFlyout(node: HTMLElement, row: HTMLElement, opts?: { pinned?: boolean; keepPinned?: boolean }) {
  const flyout = flyoutOf(node);
  if (!flyout) return;
  // v0.0.4 §1 — MEASURE FIRST, CLOSE SECOND. Both reads below need
  // the row where it is RIGHT NOW, inside its (open) parent panel:
  // the rect, and whether the row is in the top navbar (the
  // `downward` flag). The close loop underneath can hide the row's
  // panel — before this fix it did exactly that for the unpinned
  // hover chain, so the rect came back all zeros ((8, 8)) and the
  // row's chain, re-homed back into .topnav by the closes, even
  // made a level-3 flyout think it was a root dropdown. Measuring
  // here, before any close, makes both reads immune to that.
  const rect = row.getBoundingClientRect();
  const downward = !!row.closest(".topnav");
  // Record this flyout's parent panel BEFORE the move to <body>
  // (containingFlyout needs the row inside its panel to find it):
  // the recorded chain is what ancestorFlyouts walks for the NEXT
  // level down, since the DOM chain breaks once panels move.
  const parentPanel = containingFlyout(node);
  // Switching parents: close every open flyout that is not an
  // ancestor of this node. Ancestors are found by walking up from
  // the node (ancestorFlyouts) — NOT with home.contains(node):
  // an open flyout lives in <body>, so its rows are no longer
  // inside their home <li> and `contains` lies about them (v3.4 §2:
  // that lie is what closed the parent and pinned level 3 to (8,8)).
  const keep = ancestorFlyouts(node);
  openFlyouts().forEach((f) => {
    if (f !== flyout && !keep.has(f) && !(opts?.keepPinned && pinnedFlyouts.has(f))) closeFlyout(f);
  });
  if (opts?.pinned) pinFlyoutChain(flyout, node);
  // v0.0.3 §2: ONLY the root dropdown drops downward — a flyout
  // whose home row is in the top navbar. A nested submenu's row
  // lives inside its parent flyout panel (never in .topnav), so
  // this test is false for it, and it opens RIGHTWARD from its own
  // row in both modes. The v0.0.2 code ALSO marked a flyout
  // downward when any ancestor panel already dropped downward
  // (`[...ancestorFlyouts(node)].some(f => f.dataset.downward)`),
  // which made every nested submenu in TOP mode drop downward
  // instead of rightward — that inheritance is gone, deliberately.
  // `downward` was decided BEFORE the close loop above (v0.0.4 §1),
  // not here: after the move to <body> below, row.closest(".topnav")
  // is null — and after a close it could even be wrong.
  if (downward) flyout.dataset.downward = "1";
  else delete flyout.dataset.downward;
  if (!flyoutHomes.has(flyout)) flyoutHomes.set(flyout, node);
  flyoutByHome.set(node, flyout);
  if (parentPanel) flyoutParent.set(flyout, parentPanel);
  else flyoutParent.delete(flyout);
  document.body.appendChild(flyout);
  flyout.hidden = false;
  flyout.classList.add("open");
  node.classList.add("flyout-open");
  node.querySelector(":scope > .tree-row > .tree-toggle")?.setAttribute("aria-expanded", "true");
  positionFlyout(flyout, row, rect);
}

/** Click toggles with pin semantics (v3.7 §4, v3.16 §2):
 *  closed flyout            -> open PINNED (with its ancestors)
 *  open + pinned flyout     -> close (click unpins)
 *  open + hover flyout      -> PIN it (stays open, mouse may leave)
 *  — pinning a hover-opened flyout pins its ancestors too, so a
 *  nested submenu can be pinned without pinning the top first. */
function toggleFlyout(node: HTMLElement, row: HTMLElement) {
  const flyout = flyoutOf(node);
  if (!flyout) return;
  if (flyout.classList.contains("open")) {
    if (pinnedFlyouts.has(flyout)) closeFlyout(flyout);
    else pinFlyoutChain(flyout, node);
  } else openFlyout(node, row, { pinned: true });
}

// Hover to open (v3.7 §4): a parent row hovered for 150 ms opens its
// flyout unpinned; leaving the menu system (every row and every open
// panel) closes the unpinned ones after the configured close grace
// (v0.0.5 §2: `flyoutCloseDelayMs`, default 600 ms). The two
// timers are what make it feel intentional instead of twitchy:
// without the open delay, sweeping the mouse down the sidebar
// flickers a panel open for every row you pass; without the close
// grace, the 8px gap between a row and its panel kills the panel
// while the pointer is still travelling to it. `mouseover` /
// `mouseout` (not `mouseenter` / `mouseleave`, which don't bubble)
// with a `relatedTarget` check: moving between children of the same
// row, or from a row into its own panel, must not start the close.
let hoverOpenTimer: ReturnType<typeof setTimeout> | null = null;
let hoverCloseTimer: ReturnType<typeof setTimeout> | null = null;
let hoverNode: HTMLElement | null = null;

function closeUnpinnedFlyouts() {
  openFlyouts().forEach((f) => {
    if (!pinnedFlyouts.has(f)) closeFlyout(f);
  });
}

/** How long an unpinned flyout waits after the mouse leaves the
 *  menu system before closing (v0.0.5 §2). The Manage setting
 *  (Site settings, "Flyout menus: seconds…") is stored as
 *  `SiteConfig.flyout_close_delay_ms` (default 600) and rendered
 *  on the served page as `data-flyout-close-delay` — on <html>
 *  (layout.rs, like `data-default-theme`), falling back to the
 *  search input #q (like the search settings' data attributes)
 *  for pages whose shell predates the <html> attribute. A missing
 *  attribute, a non-number, or a page with neither attribute
 *  means the 600 ms default; a present value is clamped to
 *  0..=2000 ms here too, so a hand-edited page can never stall
 *  the menus. Read on every close, not cached: the attribute is
 *  server-rendered per page load, and #q moves between slots.
 *  The hover-OPEN delay stays a fixed 150 ms (below). */
function flyoutCloseDelayMs(): number {
  const raw = document.documentElement.dataset.flyoutCloseDelay
    ?? (document.getElementById("q") as HTMLInputElement | null)?.dataset.flyoutCloseDelay;
  if (raw === undefined || raw === "") return 600;
  const ms = Number(raw);
  if (!Number.isFinite(ms)) return 600;
  return Math.min(2000, Math.max(0, Math.round(ms)));
}

function scheduleHoverClose() {
  if (hoverCloseTimer) return;
  hoverCloseTimer = setTimeout(() => {
    hoverCloseTimer = null;
    closeUnpinnedFlyouts();
  }, flyoutCloseDelayMs());
}

document.addEventListener("mouseover", (e) => {
  const t = e.target as HTMLElement;
  const row = t.closest(".tree-row") as HTMLElement | null;
  const node = row?.closest(".tree-node") as HTMLElement | null;
  if (node && flyoutOf(node)) {
    // Hovering a parent row: cancel any pending close, open after
    // a beat (unless this is the row the open timer is already for).
    if (hoverCloseTimer) { clearTimeout(hoverCloseTimer); hoverCloseTimer = null; }
    if (hoverNode !== node) {
      if (hoverOpenTimer) clearTimeout(hoverOpenTimer);
      hoverNode = node;
      const r = row!;
      hoverOpenTimer = setTimeout(() => {
        hoverOpenTimer = null;
        hoverNode = null;
        openFlyout(node, r, { keepPinned: true });
      }, 150);
    }
    return;
  }
  // Inside an open flyout panel (a row without children, its
  // padding): keep everything open.
  if (t.closest(".tree-flyout")) {
    if (hoverCloseTimer) { clearTimeout(hoverCloseTimer); hoverCloseTimer = null; }
  }
});

document.addEventListener("mouseout", (e) => {
  const rel = e.relatedTarget as HTMLElement | null;
  // Still inside the menu system (a row or an open panel)? Nothing
  // to do — this also covers moving from a row into its own panel.
  if (rel && (rel.closest(".tree-row") || rel.closest(".tree-flyout"))) return;
  const t = e.target as HTMLElement;
  if (!t.closest(".tree-row") && !t.closest(".tree-flyout")) return;
  // Left the menu system entirely: cancel a pending open, close the
  // unpinned flyouts after the grace period.
  if (hoverOpenTimer) { clearTimeout(hoverOpenTimer); hoverOpenTimer = null; }
  hoverNode = null;
  scheduleHoverClose();
});

// Make the pencil's edit click immune to the flyout row's delegated
// click-to-pin handler. htmx installs its hx-get click listener on the
// button when it processes the node; this listener is attached AFTER
// that processing and stops the event only as it leaves the button.
// Thus htmx still performs the edit request, but the document-level
// flyout handler never sees the pencil click. This is particularly
// important after a top-navbar flyout is moved under <body>.
const navEditGuarded = new WeakSet<HTMLElement>();
function guardNavEditButtons(root: ParentNode = document) {
  const buttons: HTMLElement[] = [];
  if (root instanceof Element && root.matches(".nav-edit")) buttons.push(root as HTMLElement);
  root.querySelectorAll?.<HTMLElement>(".nav-edit").forEach((button) => buttons.push(button));
  buttons.forEach((button) => {
    if (navEditGuarded.has(button)) return;
    navEditGuarded.add(button);
    button.addEventListener("click", (ev) => ev.stopPropagation());
  });
}

guardNavEditButtons();
document.addEventListener("htmx:afterProcessNode", (ev) => {
  const detail = (ev as CustomEvent<{ elt?: HTMLElement }>).detail;
  if (detail?.elt) guardNavEditButtons(detail.elt);
});
document.addEventListener("htmx:afterSwap", (ev) => {
  const detail = (ev as CustomEvent<{ target?: HTMLElement }>).detail;
  if (detail?.target) guardNavEditButtons(detail.target);
});

// Clicking a sidebar tree row toggles its flyout — with pin
// semantics (v3.7 §4): a closed flyout opens pinned, an open pinned
// flyout closes, an open hover flyout gets pinned. Not just the
// little caret. The rule, per node:
//   * node WITH children and NO URL (a plain menu button): the whole
//     row toggles, label included.
//   * node with BOTH a URL and children: the link text navigates
//     (and widget / navitemjs buttons launch), the caret button and
//     the row padding toggle.
//   * the ✎ pencil never toggles (it opens the edit form instead).
//   * a widget / navitemjs launch closes the flyouts first, so none
//     is left open behind the modal (the launch itself is handled by
//     the global delegation below, which runs after this listener).
// Clicking anywhere else — outside every flyout and every tree row —
// closes all flyouts. Clicks inside a flyout that are not on a row
// (its padding) leave the flyouts alone.
document.addEventListener("click", (e) => {
  const t = e.target as Element;
  // A pencil inside a re-homed top-navbar flyout must remain an edit
  // action, never a click-to-pin gesture. SVG <use> targets and other
  // nested SVG nodes are not HTMLElement instances, so inspect the
  // composed path rather than relying only on target.closest(). Do
  // not stop propagation: htmx needs the click for its hx-get.
  const path = typeof e.composedPath === "function" ? e.composedPath() : [];
  const clickedEdit = !!t?.closest?.(".nav-edit") || path.some((part) =>
    part instanceof Element && (part.matches(".nav-edit") || !!part.closest(".nav-edit")),
  );
  if (clickedEdit) return;
  // Any widget / navitemjs launch closes the flyouts first.
  if (t.closest("[data-widget-id], [data-navjs-id]")) {
    closeAllFlyouts();
    return;
  }
  const row = t.closest(".tree-row") as HTMLElement | null;
  const node = row?.closest(".tree-node") as HTMLElement | null;
  if (node && flyoutOf(node)) {
    // A click is an explicit toggle, not a hover: cancel any
    // pending hover-open first, or the row you just clicked to
    // CLOSE reopens 150 ms later while the mouse is still on it
    // (v3.16 §2 — moving the mouse onto the row to click it starts
    // the hover timer, and the click alone does not cancel it).
    if (hoverOpenTimer) { clearTimeout(hoverOpenTimer); hoverOpenTimer = null; }
    hoverNode = null;
    // Link text navigates — the caret and the row padding are what
    // toggle for those nodes.
    if (t.closest("a")) return;
    toggleFlyout(node, row!);
    return;
  }
  if (!t.closest(".tree-flyout") && !t.closest(".tree-row")) closeAllFlyouts();
});

// ------------------------------------------------------------------
// Icon picker (v3.4 §1) — the tree-editor "Edit item" form.
//
// The form (admin.rs `node_form`) carries the picker markup: a
// hidden `icon` field (Lucide name), a hidden `custom_icon` field
// (uploaded-image URL), a search box, an empty `#icon-grid` and an
// "Upload your own" file input. This builds the grid from
// `icons.ts` (one grouped section per category), wires search /
// select / upload, and keeps the live preview in sync. It runs
// after every htmx swap into #modal-body (see the htmx glue below)
// and once at load, in case the form is already on the page.
// Picking a Lucide icon clears the custom image and vice versa, so
// the two fields can never fight on save.
// ------------------------------------------------------------------

const ICON_SET = new Set(ICON_GROUPS.flatMap((g) => g.icons.map((i) => i.name)));

function initIconPicker(root: ParentNode = document) {
  const grid = $("#icon-grid", root) as HTMLElement | null;
  const field = $("#icon-field", root) as HTMLInputElement | null;
  const customField = $("#custom-icon-field", root) as HTMLInputElement | null;
  if (!grid || !field || !customField || grid.dataset.bound) return;
  grid.dataset.bound = "1";
  const search = $("#icon-search", root) as HTMLInputElement | null;
  const preview = $("#icon-preview", root) as HTMLElement | null;
  const nameEl = $("#icon-selected-name", root) as HTMLElement | null;
  const upload = $("#icon-upload", root) as HTMLInputElement | null;
  const status = $("#icon-upload-status", root) as HTMLElement | null;
  const clearBtn = $("#icon-clear-custom", root) as HTMLButtonElement | null;

  const setStatus = (msg: string) => {
    if (status) status.textContent = msg;
  };

  /** The live preview next to "Icon": the custom image, the Lucide
   *  icon, or nothing (name "None"). Names are only ever rendered
   *  after a membership check against ICON_SET, so no user text
   *  reaches innerHTML here. */
  const renderPreview = () => {
    if (!preview || !nameEl) return;
    preview.querySelectorAll("svg, img").forEach((el) => el.remove());
    const custom = customField.value.trim();
    const name = field.value.trim();
    if (custom) {
      const img = document.createElement("img");
      img.className = "nav-icon-img";
      img.src = custom;
      img.alt = "";
      img.setAttribute("aria-hidden", "true");
      preview.prepend(img);
      nameEl.textContent = "Custom image";
    } else if (ICON_SET.has(name)) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "ic");
      svg.setAttribute("aria-hidden", "true");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", `/static/icons.svg#${name}`);
      svg.appendChild(use);
      preview.prepend(svg);
      nameEl.textContent = name;
    } else {
      nameEl.textContent = "None";
    }
    grid.querySelectorAll(".icon-picker-item").forEach((b) => {
      const btn = b as HTMLElement;
      btn.classList.toggle("selected", !custom && btn.dataset.icon === name);
      btn.setAttribute("aria-pressed", String(!custom && btn.dataset.icon === name));
    });
    if (clearBtn) clearBtn.hidden = !custom;
  };

  const selectIcon = (name: string) => {
    field.value = name;
    customField.value = "";
    // Programmatic value sets fire no event, but the dirty-modal
    // guard (§7) only sees input/change events — so announce it.
    field.dispatchEvent(new Event("input", { bubbles: true }));
    renderPreview();
  };

  // Build the grid: a "None" button first, then one section per
  // group in icons.ts. Each button is type="button" so it can never
  // submit the edit form.
  grid.innerHTML = "";
  const noneBtn = document.createElement("button");
  noneBtn.type = "button";
  noneBtn.className = "icon-picker-item icon-picker-none";
  noneBtn.dataset.icon = "";
  noneBtn.title = "None — no icon";
  noneBtn.textContent = "None";
  noneBtn.addEventListener("click", () => selectIcon(""));
  grid.appendChild(noneBtn);
  const empty = document.createElement("p");
  empty.className = "muted icon-picker-empty";
  empty.hidden = true;
  empty.textContent = "No icons match that search.";
  for (const grp of ICON_GROUPS) {
    const section = document.createElement("div");
    section.className = "icon-picker-group";
    section.dataset.group = grp.group;
    const heading = document.createElement("div");
    heading.className = "icon-picker-group-title";
    heading.textContent = grp.group;
    section.appendChild(heading);
    const items = document.createElement("div");
    items.className = "icon-picker-items";
    for (const entry of grp.icons) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "icon-picker-item";
      btn.dataset.icon = entry.name;
      btn.title = entry.name;
      btn.setAttribute("aria-label", `Icon: ${entry.name}`);
      btn.innerHTML = `<svg class="ic" aria-hidden="true"><use href="/static/icons.svg#${entry.name}"></use></svg><span>${entry.name}</span>`;
      btn.addEventListener("click", () => selectIcon(entry.name));
      items.appendChild(btn);
    }
    section.appendChild(items);
    grid.appendChild(section);
  }
  grid.appendChild(empty);

  // Search filters live, across icon names AND group names.
  search?.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    let visible = 0;
    grid.querySelectorAll<HTMLElement>(".icon-picker-group").forEach((section) => {
      const groupHit = (section.dataset.group ?? "").toLowerCase().includes(q);
      let groupVisible = 0;
      section.querySelectorAll<HTMLElement>(".icon-picker-item").forEach((btn) => {
        const hit = !q || groupHit || (btn.dataset.icon ?? "").includes(q);
        btn.hidden = !hit;
        if (hit) groupVisible++;
      });
      section.hidden = groupVisible === 0;
      visible += groupVisible;
    });
    noneBtn.hidden = !!q && !"none".includes(q);
    if (!noneBtn.hidden) visible++;
    empty.hidden = visible > 0;
  });

  // "Upload your own": POST the file to /api/uploads with
  // subdir=icons FIRST (uploads.rs reads the fields in order and
  // validates icon uploads as images ≤ 2 MB, stored under
  // data/uploads/icons/). The returned URL becomes custom_icon.
  upload?.addEventListener("change", () => {
    const file = upload.files?.[0];
    if (!file) return;
    const okType = file.type.startsWith("image/") || /\.ico$/i.test(file.name);
    if (!okType) {
      setStatus("That file is not an image — pick a PNG, JPG, GIF, WEBP or ICO file.");
      upload.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setStatus(`That icon is ${(file.size / 1024 / 1024).toFixed(1)} MB — icons must be 2 MB or smaller.`);
      upload.value = "";
      return;
    }
    setStatus("Uploading…");
    const body = new FormData();
    body.append("subdir", "icons");
    body.append("file", file);
    fetch("/api/uploads", { method: "POST", body })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.text()) || `Upload failed (HTTP ${r.status})`);
        return r.json() as Promise<{ url: string }>;
      })
      .then((data) => {
        customField.value = data.url;
        field.value = "";
        // Announce the programmatic change to the dirty guard (§7).
        customField.dispatchEvent(new Event("input", { bubbles: true }));
        renderPreview();
        setStatus(`Uploaded ✓ — “${file.name}” is now this item's custom icon.`);
      })
      .catch((err: Error) => setStatus(err.message || "Upload failed."))
      .finally(() => { upload.value = ""; });
  });

  clearBtn?.addEventListener("click", () => {
    customField.value = "";
    // Announce the programmatic change to the dirty guard (§7).
    customField.dispatchEvent(new Event("input", { bubbles: true }));
    renderPreview();
    setStatus("Custom image removed.");
  });

  renderPreview();
}

// ------------------------------------------------------------------
// Global click delegation
// ------------------------------------------------------------------

// v0.0.28 collapsed sidebar — the expanded sidebar's scrollTop,
// captured synchronously when the rail is collapsed (see the
// toggle-sidebar-collapse case below). A plain variable, not just
// localStorage: the collapse itself clamps scrollTop toward 0 and
// fires a scroll event, so the debounced writer in
// initSidebarMemory would otherwise overwrite the good saved value
// with the clamped one before un-collapse ever reads it.
let sidebarScrollBeforeCollapse = 0;

document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  const actionEl = t.closest<HTMLElement>("[data-action]");
  const action = actionEl?.dataset.action;

  // v3.11 §2: the widgets LIST buttons (one per command, or a single
  // Launch when the widget has no commands). data-widget-command is
  // the command index; absent means "run the main script".
  const launchEl = t.closest<HTMLElement>("[data-widget-launch]");
  if (launchEl) {
    const id = launchEl.dataset.widgetLaunch!;
    const cmd = launchEl.dataset.widgetCommand;
    void launchWidget(id, cmd === undefined || cmd === "" ? undefined : Number(cmd));
    return;
  }
  if (t.closest("[data-widget-id]")) {
    const id = t.closest<HTMLElement>("[data-widget-id]")!.dataset.widgetId!;
    launchWidget(id);
    return;
  }
  // v3.11 §2: remove a command row from the widget form (DOM only —
  // no round trip; the row simply is not submitted).
  const removeCmd = t.closest<HTMLElement>("[data-remove-command-row]");
  if (removeCmd) {
    removeCmd.closest(".command-row")?.remove();
    return;
  }
  if (t.closest("[data-navjs-id]")) {
    const id = t.closest<HTMLElement>("[data-navjs-id]")!.dataset.navjsId!;
    launchNavJs(id);
    return;
  }
  if (!action) return;

  switch (action) {
    case "toggle-theme": {
      // Kept for the T shortcut: it cycles dark <-> light ONLY — the
      // other eight themes are picked from the theme picker.
      setTheme(currentTheme() === "dark" ? "light" : "dark");
      break;
    }
    case "toggle-sidebar-collapse": {
      // v0.0.28 collapsed sidebar — PRESERVE SCROLL + STATE ON
      // UN-COLLAPSE. Collapsing shrinks .side-nav's scrollHeight,
      // so scrollTop clamps toward 0, and the 80ms debounced writer
      // in initSidebarMemory can miss a fast toggle (and then writes
      // the clamped value) — so save scrollTop synchronously into
      // eu_sidebar_scroll BEFORE adding the collapsed class, and
      // keep a copy in sidebarScrollBeforeCollapse above.
      // Un-collapsing restores it on the next animation frame,
      // since layout must settle first or the restore clamps
      // again. Tree open state needs no help here: the lists are
      // hidden by CSS only, so no `toggle` event fires and
      // eu_sidebar_open survives untouched.
      const scroller = document.querySelector(".side-nav, .sidebar-nav, .side-scroll, .sidebar .nav") as HTMLElement | null;
      const wasCollapsed = document.body.classList.contains("sidebar-collapsed");
      if (!wasCollapsed && scroller && scroller.scrollTop > 0) {
        sidebarScrollBeforeCollapse = scroller.scrollTop;
        try { localStorage.setItem("eu_sidebar_scroll", String(scroller.scrollTop)); } catch { /* ignore */ }
      }
      const collapsed = document.body.classList.toggle("sidebar-collapsed");
      localStorage.setItem("eu_sidebar_collapsed", collapsed ? "1" : "0");
      if (!collapsed && scroller) {
        // The collapse-time capture wins; fall back to the stored
        // value (covers a reload while collapsed, where the
        // in-memory capture is gone).
        const saved = sidebarScrollBeforeCollapse > 0
          ? sidebarScrollBeforeCollapse
          : Number(localStorage.getItem("eu_sidebar_scroll") || "0");
        if (saved > 0) requestAnimationFrame(() => { scroller.scrollTop = saved; });
      }
      break;
    }
    case "open-login": {
      // v3.9: the button is an <a href="/login"> — without this the
      // click opens the modal AND navigates to the /login page
      // (found while reproducing the v3.9 footer bug). The /login
      // page stays as the no-JS fallback.
      e.preventDefault();
      toggleLoginModal();
      break;
    }
    case "close-user-menu": {
      // v0.0.16: the ✕ in the account panel (a <details>, not a
      // dialog) — close the menu it belongs to.
      const details = actionEl.closest("details.user-menu") as HTMLDetailsElement | null;
      if (details) details.open = false;
      break;
    }
    case "close-dialog": {
      // The red ✕ (and any Cancel button using close-dialog): a user
      // dismiss, so it goes through the dirty guard (v3.4 §7).
      void requestClose(actionEl.closest("dialog") as HTMLDialogElement);
      break;
    }
    case "close-login": {
      // The login modal's Cancel button.
      void requestClose(dialog("login-modal"));
      break;
    }
    case "close-modal": {
      // The tree editor / bookmark form Cancel button (targets #modal).
      void requestClose(dialog("modal"));
      break;
    }
    case "close-widget": {
      void requestClose(dialog("widget-modal"));
      break;
    }
    case "close-navjs": {
      void requestClose(dialog("navjs-modal"));
      break;
    }
    case "close-composer": {
      const c = $("#composer");
      if (c) c.innerHTML = "";
      break;
    }
    case "close-widget-form": {
      // The widget form's Cancel button (widgets.rs): clear the
      // form the same way close-composer clears the composer.
      const f = $("#widget-form");
      if (f) f.innerHTML = "";
      break;
    }
  }
});

// ------------------------------------------------------------------
// Keyboard shortcuts (see the table on Manage → Keyboard shortcuts
// or on the public /help page).
//
// v0.0.4: the set is DATA-DRIVEN now, from the stored registry
// (SiteConfig.shortcuts) — the table on Manage / /help and this
// dispatcher read the same list, so they cannot drift. The
// registry arrives as inlined JSON (#shortcuts-registry, written
// by layout::shortcuts_table on /help and /admin/tree) or, on
// pages without the table, from GET /api/shortcuts; either way a
// malformed stored list is sanitised row by row below (bad key,
// unknown action, duplicate — console warning, row ignored) and
// any missing built-in row is filled back in, so the page never
// breaks and never loses the defaults. Until the fetch answers,
// the built-in defaults are used — the default set behaves
// EXACTLY as in v0.0.3 (same keys, same actions: "/" focus
// search, "?" help, "T" theme, "\" login).
//
// Precedence (v0.0.8): page-local handlers run first and
// stopPropagation (CopyPasta's capture-phase handler claims ?,
// c, n, d on its page; the board composer and the widget
// workbench claim their keys the same way), so this document
// listener only ever sees keys nobody else claimed — and the
// guard below drops ?, c, n, d outright on the CopyPasta page,
// so a global binding for one of those keys can never steal it
// there even if the page script has not run yet. Bare "c" / "n" /
// "d" ARE allowed as global shortcuts now: on the CopyPasta page
// the page-local key wins ("d" opens the delete-all confirm,
// "c" copies, "n" opens a new card), everywhere else the global
// shortcut fires (so "d" -> go-copypasta navigates). Then: never
// while typing in a field / editor, never while a dialog is open
// — except \ (login) and Esc. "/" / Ctrl+K focus search is
// search.ts's job on the home page; this dispatcher only focuses
// the box when one exists on the page (on other pages "/" does
// nothing, as in v0.0.3).
// ------------------------------------------------------------------

interface ShortcutRow { id: string; key: string; action: string; label: string; enabled: boolean }

/** The fixed action registry — the same list as the Rust side
 *  (model::SHORTCUT_ACTIONS), with the same default labels. A
 *  stored row whose action is not here is ignored, never
 *  dispatched; a stored row with a blank label gets the action's
 *  label here. */
const SHORTCUT_ACTION_LABELS: Record<string, string> = {
  "focus-search": "Focus search",
  "open-help": "Keyboard shortcuts — this table on the Manage page, for editors and admins, or the /help page for everyone else. On CopyPasta, “?” opens CopyPasta help instead.",
  "toggle-theme": "Toggle dark / light (the theme picker on Manage has all 10 themes)",
  "open-login": "When logged out: open / close the login dialog. When logged in: open the account menu with Log out focused. As the first character in the (empty) search box it does the same instead of typing a backslash. On a Japanese Mac keyboard the same key produces ¥, which works exactly like backslash.",
  "toggle-nav": "Toggle the navigation position (top / left)",
  "go-home": "Go to the home page",
  "go-copypasta": "Go to CopyPasta",
  "go-remoteshell": "Go to RemoteShell",
  "go-board": "Go to the Message Board",
  "go-kanban": "Go to Kanban",
  "go-widgets": "Go to Widgets",
  "go-links": "Go to Links",
};
const SHORTCUT_ACTIONS = new Set(Object.keys(SHORTCUT_ACTION_LABELS));

/** The built-in defaults — the v0.0.3 set, verbatim. "T" is
 *  Shift+T (`e.key` is "T" only with Shift held); a plain "t"
 *  never toggled the theme, and still does not. */
const DEFAULT_SHORTCUTS: ShortcutRow[] = [
  { id: "focus-search", key: "/", action: "focus-search", label: "Focus search", enabled: true },
  { id: "open-help", key: "?", action: "open-help", label: "Keyboard shortcuts", enabled: true },
  { id: "toggle-theme", key: "T", action: "toggle-theme", label: "Toggle dark / light", enabled: true },
  { id: "open-login", key: "\\", action: "open-login", label: "Open / close the login dialog", enabled: true },
];

/** Keys a global shortcut may never take (mirrors the Rust
 *  validation in model::normalize_shortcut_key). */
const SHORTCUT_RESERVED = new Set([
  "esc", "escape", "tab", "enter", " ", "space", "spacebar", "backspace",
  "delete", "del", "arrowup", "arrowdown", "arrowleft", "arrowright",
  "up", "down", "left", "right", "home", "end", "pageup", "pagedown",
  "capslock", "insert", "contextmenu",
  "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11", "f12",
]);

/** Canonicalise a stored key ("ctrl+k" -> "Ctrl+K"). A bare
 *  single character keeps its case ("T" stays "T"); with a
 *  modifier held a single letter is upper-cased, so Ctrl+K and
 *  Ctrl+k are the same press. Returns null for a bad key. */
function normalizeShortcutKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // v0.0.29: a stored "¥" is a backslash — a JP admin typing the
  // login key into the Manage form produces ¥, and without this
  // the row would be stored as "¥" and never match (dispatch
  // canonicalises a ¥ press to "\\", see eventShortcutKey).
  // Normalising here keeps the stored key "\\", as always.
  const src = raw === "¥" ? "\\" : raw;
  const parts = src.split("+").map((p) => p.trim());
  if (parts.length === 0 || parts.some((p) => p === "")) return null;
  const key = parts[parts.length - 1];
  const mods = parts.slice(0, -1);
  if (mods.length === 0 && ["ctrl", "alt", "shift", "meta", "control", "cmd", "command"].includes(key.toLowerCase())) return null;
  const canonMods: string[] = [];
  for (const m of mods) {
    const c =
      m.toLowerCase() === "ctrl" || m.toLowerCase() === "control" ? "Ctrl"
      : m.toLowerCase() === "alt" ? "Alt"
      : m.toLowerCase() === "shift" ? "Shift"
      : ["meta", "cmd", "command"].includes(m.toLowerCase()) ? "Meta"
      : null;
    if (!c || canonMods.includes(c)) return null;
    canonMods.push(c);
  }
  canonMods.sort((a, b) => ["Ctrl", "Alt", "Shift", "Meta"].indexOf(a) - ["Ctrl", "Alt", "Shift", "Meta"].indexOf(b));
  // Shift is already IN a single character ("?" and "T" only exist
  // with Shift held), so "Shift+T" is just "T" — keep Shift only
  // for named keys. Same rule as the Rust side.
  if (key.length === 1) {
    const i = canonMods.indexOf("Shift");
    if (i >= 0) canonMods.splice(i, 1);
  }
  if (SHORTCUT_RESERVED.has(key.toLowerCase())) return null;
  // No ban on the CopyPasta page keys "c" / "n" / "d" (v0.0.8):
  // the page-local handler claims them on the CopyPasta page
  // (capture phase + stopPropagation, and the guard in the global
  // listener below), and the global binding fires everywhere
  // else. A stored row with one of those keys must survive
  // sanitising, or the dispatcher could never fire it.
  const keyOut = mods.length > 0 && key.length === 1 ? key.toUpperCase() : key;
  return canonMods.length === 0 ? keyOut : `${canonMods.join("+")}+${keyOut}`;
}

/** Sanitise a stored registry row by row: drop bad keys, unknown
 *  actions and duplicates (one console warning each), keep
 *  disabled rows (they show in the table as disabled), then fill
 *  any missing built-in row back in. Never throws, never empty. */
function sanitizeShortcuts(input: unknown): ShortcutRow[] {
  const out: ShortcutRow[] = [];
  const seen = new Set<string>();
  const rows = Array.isArray(input) ? input : [];
  for (const r of rows as Partial<ShortcutRow>[]) {
    const key = normalizeShortcutKey(r?.key);
    if (key === null) {
      console.warn("[shortcuts] ignoring row with a bad or reserved key:", r);
      continue;
    }
    if (typeof r?.action !== "string" || !SHORTCUT_ACTIONS.has(r.action)) {
      console.warn("[shortcuts] ignoring row with an unknown action:", r);
      continue;
    }
    if (seen.has(key.toLowerCase())) {
      console.warn("[shortcuts] ignoring duplicate key:", key);
      continue;
    }
    seen.add(key.toLowerCase());
    out.push({
      id: typeof r?.id === "string" && r.id ? r.id : r.action,
      key,
      action: r.action,
      label: typeof r?.label === "string" && r.label.trim() ? r.label : SHORTCUT_ACTION_LABELS[r.action],
      enabled: r?.enabled !== false,
    });
  }
  for (const d of DEFAULT_SHORTCUTS) {
    // Fill a missing default back in — but only when its KEY is
    // still free (see the Rust side for why: a stored row that
    // already took the key means the admin rebound it).
    if (!out.some((s) => s.id === d.id) && !seen.has(d.key.toLowerCase())) {
      seen.add(d.key.toLowerCase());
      out.push(d);
    }
  }
  return out;
}

// Test hook (also used by frontend/tests/shortcuts.test.mjs):
// the harness drives the sanitiser without a browser.
(window as unknown as { __ad4Shortcuts?: { sanitize: typeof sanitizeShortcuts; defaults: ShortcutRow[] } }).__ad4Shortcuts = {
  sanitize: sanitizeShortcuts,
  defaults: DEFAULT_SHORTCUTS,
};

let activeShortcuts: ShortcutRow[] = sanitizeShortcuts(DEFAULT_SHORTCUTS);

/** Load the registry: the inlined #shortcuts-registry JSON when
 *  this page has the table, else GET /api/shortcuts (same
 *  sanitised list the server returns). A failure of either leaves
 *  the built-in defaults in place — the page keeps working. */
function loadShortcuts(): void {
  const inline = document.getElementById("shortcuts-registry");
  if (inline) {
    try {
      activeShortcuts = sanitizeShortcuts(JSON.parse(inline.textContent || "[]"));
      return;
    } catch {
      console.warn("[shortcuts] inlined registry is not valid JSON — using the built-in defaults");
    }
  }
  fetch("/api/shortcuts")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((rows: unknown) => {
      activeShortcuts = sanitizeShortcuts(rows);
    })
    .catch(() => {
      // Defaults stay: a failed fetch must never break shortcuts.
    });
}
loadShortcuts();

/** v0.0.29 — ¥ IS backslash on a Japanese Mac keyboard: the
 *  physical backslash key produces ¥ (U+00A5), so `e.key` is "¥",
 *  not "\\". `e.code` is deliberately NOT used here: it varies by
 *  layout (IntlBackslash on a JP keyboard, Backslash on a US one)
 *  and names the physical key, not the character produced — a
 *  layout whose backslash key types something else would still
 *  match, and a layout that produces ¥ from another key would
 *  not. `e.key` is the character the user actually produced, so
 *  ¥-as-backslash is checked on the key value, in exactly the
 *  places "\\" is checked. */
function isBackslashKey(key: string): boolean {
  return key === "\\" || key === "¥";
}

/** The key this event pressed, in the same canonical form as the
 *  stored keys — so "Ctrl+K" matches whether or not Shift was
 *  held, and a bare "T" matches only Shift+T. Shift is NOT added
 *  for a single-character key: "?" and "T" already imply it.
 *  v0.0.29: a ¥ press canonicalises to "\\", so it matches the
 *  stored open-login row (or whatever row an admin rebound "\\"
 *  to) — the stored key stays "\\", the alias lives here, at
 *  dispatch time. */
function eventShortcutKey(e: KeyboardEvent): string {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey && e.key.length !== 1) mods.push("Shift");
  if (e.metaKey) mods.push("Meta");
  const rawKey = e.key === "¥" ? "\\" : e.key;
  const key = mods.length > 0 && rawKey.length === 1 ? rawKey.toUpperCase() : rawKey;
  return mods.length === 0 ? key : `${mods.join("+")}+${key}`;
}

/** Run one registry action. These are the same code paths the
 *  v0.0.3 switch called — only the dispatch table is data-driven
 *  now. focus-search focuses the search box when the page has
 *  one (on the home page search.ts handles "/" too — same focus,
 *  idempotent); the go-* actions are plain navigations. */
function runShortcutAction(action: string, e: KeyboardEvent): void {
  switch (action) {
    case "focus-search": {
      const q = document.getElementById("q") as HTMLInputElement | null;
      if (q) {
        e.preventDefault();
        q.focus();
      }
      break;
    }
    case "open-login":
      e.preventDefault();
      toggleLoginModal();
      break;
    case "open-help":
      e.preventDefault();
      // v0.0.2: '?' is help, not a modal — there is no
      // shortcuts-modal any more. Editors/admins get the shortcuts
      // section on Manage; everyone else gets the public /help page.
      // The Manage button in the top bar is only rendered for
      // editors/admins, so its presence is the can-edit signal (no
      // body data attribute exists for it). On /admin/tree itself
      // this just jumps to the section; on /help for a non-editor
      // it is already the help page, so nothing happens.
      if (document.querySelector('.topbar a[href="/admin/tree"]')) {
        if (window.location.pathname === "/admin/tree") {
          window.location.hash = "manage-help";
          document.getElementById("manage-help")?.scrollIntoView();
        } else {
          window.location.assign("/admin/tree#manage-help");
        }
      } else if (window.location.pathname !== "/help") {
        window.location.assign("/help");
      }
      break;
    case "toggle-theme":
      (e.target as HTMLElement).blur?.();
      // T cycles dark <-> light ONLY (the Manage theme picker has all 10).
      setTheme(currentTheme() === "dark" ? "light" : "dark");
      break;
    case "toggle-nav":
      e.preventDefault();
      (document.getElementById("nav-toggle") as HTMLButtonElement | null)?.click();
      break;
    case "go-home":
      window.location.assign("/");
      break;
    case "go-copypasta":
      window.location.assign("/copypasta");
      break;
    case "go-remoteshell":
      window.location.assign("/remoteshell");
      break;
    case "go-board":
      window.location.assign("/board");
      break;
    case "go-kanban":
      window.location.assign("/kanban");
      break;
    case "go-widgets":
      window.location.assign("/widgets");
      break;
    case "go-links":
      window.location.assign("/links");
      break;
    default:
      break;
  }
}

document.addEventListener("keydown", (e) => {
  const inField = (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]") !== null;

  if (e.key === "Escape") {
    // The account panel is a <details>, not a dialog. Treat it like
    // the other transient navigation surfaces in BOTH navbar modes.
    if (!anyDialogOpen()) {
      const userMenu = document.querySelector("details.user-menu[open]") as HTMLDetailsElement | null;
      if (userMenu) {
        userMenu.open = false;
        e.preventDefault();
        return;
      }
    }
    // Esc closes the topmost flyout first (v3.3 §1); the browser
    // closes the topmost <dialog> itself. Just make sure we don't
    // also run a shortcut, and close the composer if open.
    if (isFlyoutOpen() && !anyDialogOpen()) {
      closeTopFlyout();
      return;
    }
    const c = $("#composer");
    if (c && c.innerHTML !== "" && !anyDialogOpen()) c.innerHTML = "";
    return;
  }

  // Coordination contract with CopyPasta (copypasta.ts handles ?,
  // c, n, d itself, in the capture phase + stopPropagation): ignore
  // those keys here when document.body.dataset.page is "copypasta"
  // (set at init below from the URL, so it holds even if the page
  // script has not run yet). Esc above still works on CopyPasta —
  // it is not in the list — and neither are \ or T. The match is
  // case-insensitive on purpose: copypasta.ts lower-cases the key,
  // so Shift+D opens the delete-all confirm there too, and a
  // stored "D" row must not steal it (v0.0.8 — the guard is the
  // second half of the precedence rule, the capture handler the
  // first; either one alone is enough, both together leave no
  // ordering gap).
  if (document.body.dataset.page === "copypasta"
    && ["?", "c", "n", "d"].includes(e.key.toLowerCase())) return;

  // Find the registry row for this press (if any) BEFORE the
  // guards below: a row with modifiers (e.g. Ctrl+K) is allowed
  // to reach through the modifier guard, a bare row is not, and
  // a press with no row is not a shortcut at all.
  const row = activeShortcuts.find((s) => s.enabled && s.key === eventShortcutKey(e));
  if (!row) return;
  if (inField) {
    // v0.0.15: `\` (open-login) is the ONE shortcut that also
    // fires from inside a field — Lock: "on the page anywhere,
    // press \ and it toggles the login modal". Before, ANY
    // focused field swallowed it, so \ only worked with nothing
    // focused. The exception is narrow: the caret must be at the
    // very start with nothing selected — \ as a field's first
    // character toggles; a \ inside text (a Windows path like
    // C:\…) still types normally. (The search box has its own
    // wider first-character rule in search.ts, which stops the
    // event before it reaches this handler.)
    // v0.0.29: ¥ is backslash on a Japanese Mac keyboard
    // (isBackslashKey) — same rule, same caret-0 narrowness, so
    // a ¥ mid-text still types literally.
    if (row.action !== "open-login" || !isBackslashKey(e.key)) return;
    const t = e.target as HTMLInputElement | HTMLTextAreaElement;
    const atStart = typeof t.selectionStart === "number" && t.selectionStart === 0 && t.selectionEnd === 0;
    if (!atStart) return;
    runShortcutAction(row.action, e);
    return;
  }
  if (anyDialogOpen()) {
    // A dialog is open: only \ (open-login) may reach through
    // (to bring the login modal to the front / close it).
    // Everything else waits. v0.0.29: ¥ counts as \ here too.
    if (row.action !== "open-login" || !isBackslashKey(e.key)) return;
  }
  runShortcutAction(row.action, e);
});

// ------------------------------------------------------------------
// Message Board composer keys (v0.0.6 §6).
//
//   `n` — open the New Post composer (clicks the board's "+ New
//   post" button, which loads the composer via htmx; the existing
//   afterSwap handler focuses the Title when Author is already
//   filled in, else the Author field — v0.0.33). Only when not
//   typing in a field, no dialog is open, and not on the CopyPasta
//   page — CopyPasta owns `n` itself (see the guard in the global
//   handler above), and pages without a board have no button.
//   Ctrl/Cmd+Enter — save from inside the composer: Author, Title
//   or the message field. `requestSubmit()` runs the form's native
//   validation (Author + Title are required) and posts through
//   htmx exactly like the Save button, so the validation and the
//   toast are the same, not a second save path.
//   Alt+T — enter the editor toolbar deliberately (its buttons are
//   tabindex=-1, editor.ts, so Tab skips them: Author -> Title ->
//   message -> Save). Focuses the first toolbar button; ←/→ move
//   inside it (editor.ts roving tabindex).
// ------------------------------------------------------------------
// Board composer Ctrl+Enter — CAPTURE phase (v0.0.30). ProseMirror
// binds Mod-Enter to setHardBreak, which replaces the current
// selection with a hard break: with Ctrl+A then Ctrl+Enter the whole
// doc became `<p><br></p>` before the old bubble-phase save ran (the
// editor handles the key at the target before it bubbles to
// document). This listener runs first, stops the key reaching the
// editor keymap at all, and saves — Ctrl+Enter means "save" here
// and only "save". Same fix as the kanban editor's capture-phase
// handler in kanban.ts.
document.addEventListener("keydown", (e) => {
  if (!((e.ctrlKey || e.metaKey) && e.key === "Enter")) return;
  const target = e.target as HTMLElement | null;
  const form = target?.closest?.("#composer form") as HTMLFormElement | null;
  if (!form) return;
  e.preventDefault();
  e.stopPropagation();
  form.requestSubmit();
}, true);
document.addEventListener("keydown", (e) => {
  const target = e.target as HTMLElement | null;
  const inComposer = !!target?.closest?.("#composer");
  if (e.altKey && (e.key === "t" || e.key === "T") && inComposer) {
    const first = document.querySelector("#composer .tt-bar button") as HTMLButtonElement | null;
    if (first) {
      e.preventDefault();
      first.tabIndex = 0;
      first.focus();
    }
    return;
  }
  if (e.key !== "n" || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.body.dataset.page === "copypasta") return;
  if (target?.closest?.("input, textarea, select, [contenteditable]")) return;
  if (anyDialogOpen()) return;
  const btn = document.querySelector('button[hx-get="/panels/board/compose"]') as HTMLElement | null;
  if (!btn) return;
  e.preventDefault();
  btn.click();
});

// ------------------------------------------------------------------
// Widgets page: `n` + search (v0.0.34 §2, §3b).
//
// BOTH are gated on the pathname being exactly "/widgets": the
// home page renders the same #panel-widgets panel, and there `n`
// is the board's (new post, above) — the widgets panel on home
// must never steal it. Kanban owns its own `n` on /kanban
// (kanban.ts, capture phase); CopyPasta owns its on /copypasta.
//   `n` — capture phase + stopImmediatePropagation (the Kanban
//   pattern), same guards (never while typing, never with a modal
//   open, never with a modifier). It clicks the "+ New widget"
//   button, so the form + its Title focus (v0.0.33) come for
//   free. When the form is ALREADY open, `n` just focuses its
//   Title instead of re-clicking — re-clicking would reload the
//   form and throw away half-typed code.
//   Search — a filter box under the panel head (its own row, so
//   the New-widget buttons never move): typing filters the rows
//   in place by title + JS preview + owner, non-matching rows
//   hide, the count reads "N of M widgets". Enter scrolls to the
//   first match, highlights it, and opens its workbench (the
//   widget equivalent of opening a card); Esc clears and restores.
//   NO `/` shortcut for it: `/` is the GLOBAL search (the #q box
//   exists on every page, search.ts / the dispatcher above), and
//   stealing it here would break the search Lock already uses.
//   The box is click- / Tab-reachable instead. The filter is
//   re-applied after every #widget-list swap (see afterSwap).
// ------------------------------------------------------------------

let widgetsSearchQuery = "";
function applyWidgetsSearch(): void {
  const input = document.getElementById("ad4-widget-search") as HTMLInputElement | null;
  const q = (input?.value ?? widgetsSearchQuery).trim().toLowerCase();
  widgetsSearchQuery = q;
  const words = q.split(/\s+/).filter(Boolean);
  const rows = Array.from(document.querySelectorAll<HTMLElement>("#widget-list .widget-row"));
  let shown = 0;
  for (const row of rows) {
    const hay = (row.textContent || "").toLowerCase();
    const match = words.every((w) => hay.includes(w));
    row.style.display = words.length > 0 && !match ? "none" : "";
    if (row.style.display !== "none") shown++;
  }
  const count = document.getElementById("ad4-widget-search-count");
  if (count) {
    count.textContent =
      words.length === 0
        ? `${rows.length} widget${rows.length === 1 ? "" : "s"}`
        : shown === 0
          ? `No widgets match “${q}”`
          : `${shown} of ${rows.length} widget${rows.length === 1 ? "" : "s"}`;
  }
}

function initWidgetsPage(): void {
  if (window.location.pathname !== "/widgets") return;
  const head = document.querySelector("#panel-widgets .panel-head") as HTMLElement | null;
  if (head && !document.getElementById("ad4-widget-search")) {
    const wrap = document.createElement("div");
    wrap.className = "ad4-page-search";
    const input = document.createElement("input");
    input.id = "ad4-widget-search";
    input.type = "search";
    input.placeholder = "Filter widgets…";
    input.setAttribute("aria-label", "Filter widgets by title, code or owner");
    input.autocomplete = "off";
    const count = document.createElement("span");
    count.id = "ad4-widget-search-count";
    count.className = "ad4-search-count muted";
    wrap.append(input, count);
    head.after(wrap);
    // v0.0.36 §9 — the filter text sticks per browser: restore the
    // saved query (if any) and re-apply it, so a refresh keeps the
    // list filtered the way the user left it. Esc still clears it
    // (and the saved value with it) — see the keydown handler.
    try {
      const saved = localStorage.getItem("ad4_widget_search") || "";
      if (saved) input.value = saved;
    } catch { /* private mode: no restore, the filter still works */ }
    input.addEventListener("input", () => {
      try {
        localStorage.setItem("ad4_widget_search", input.value);
      } catch { /* private mode: no save, the filter still works */ }
      applyWidgetsSearch();
    });
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        const first = Array.from(document.querySelectorAll<HTMLElement>("#widget-list .widget-row")).find(
          (r) => r.style.display !== "none",
        );
        if (!first) return;
        first.scrollIntoView({ behavior: "smooth", block: "center" });
        first.classList.add("ad4-search-hit");
        window.setTimeout(() => first.classList.remove("ad4-search-hit"), 2500);
        (first.querySelector<HTMLElement>("[data-widget-launch]") as HTMLElement | null)?.click();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        input.value = "";
        try {
          localStorage.removeItem("ad4_widget_search");
        } catch { /* private mode */ }
        applyWidgetsSearch();
        input.blur();
      }
    });
    applyWidgetsSearch();
  }
  document.addEventListener(
    "keydown",
    (e) => {
      const ev = e as KeyboardEvent;
      if (ev.key !== "n" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (anyDialogOpen()) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const form = document.querySelector("#widget-form form") as HTMLElement | null;
      if (form) {
        ((form.querySelector("[autofocus]") as HTMLElement | null)
          ?? (form.querySelector("input[name='title']") as HTMLElement | null)
          ?? form
        ).focus();
        return;
      }
      (document.querySelector('#panel-widgets button[hx-get="/panels/widgets/new"]') as HTMLElement | null)?.click();
    },
    true,
  );
}
initWidgetsPage();

// ------------------------------------------------------------------
// Sidebar refresh after a node mutation (v3.5 §1, option (b)).
//
// The icon is server-rendered into the sidebar HTML, and a node
// save only swaps #tree / #modal-body — so the sidebar kept showing
// the OLD icon until a hard refresh. The fix: after a successful
// node save/add/delete/clone (and up/down/move/place too), re-fetch
// the current page and replace ONLY the sidebar nav's innerHTML.
// No full reload: the user keeps their scroll position and any open
// composer / dialog state.
//
// Why a fragment swap is safe here (verified in this file, not
// assumed):
//   * every flyout handler is delegated on `document` (the click
//     listener that toggles rows / closes on outside-click, and the
//     keydown listener for Esc), so no handler lives on a swapped
//     row — nothing is lost when the rows are replaced;
//   * the ONE listener bound to the nav itself is the `.side-nav`
//     scroll listener (close flyouts on scroll), and it is bound to
//     the <nav> element — this refresh replaces only the nav's
//     innerHTML, never the element, so that listener survives;
//   * the pencils' hx-get / bookmark buttons' hx-post DO need
//     re-wiring (htmx only processes content it swaps in itself),
//     so the refresh ends with processHtmx(nav) — the same fix as
//     reloadBoard / kanban.ts.
// One ordering rule: closeAllFlyouts() runs BEFORE the swap. An open
// flyout panel lives in <body> but belongs to a row inside this nav;
// swapping first would leave an orphaned panel pointing at a row
// that no longer exists. Closing moves each panel back into its <li>.
// ------------------------------------------------------------------

/** True when an htmx request mutated a tree node (create / update /
 *  move / place / up / down / clone / delete — every route under
 *  /admin/nodes in admin.rs). User and bookmark forms are NOT node
 *  mutations, so their saves never trigger a sidebar refresh. */
function isNodeMutationRequest(elt: HTMLElement | null, detail: unknown): boolean {
  const cfg = (detail as { requestConfig?: { path?: string; verb?: string } } | null)?.requestConfig;
  const path = cfg?.path ?? "";
  const verb = (cfg?.verb ?? "").toUpperCase();
  // htmx's own request record: any non-GET to /admin/nodes* is a
  // node mutation. GETs are the edit/move forms opening in #modal.
  if (verb && verb !== "GET" && (path === "/admin/nodes" || path.startsWith("/admin/nodes/"))) return true;
  // Fallback for an htmx detail without requestConfig: the element
  // that issued the request names its own hx-post (the node forms
  // and the tree buttons in admin.rs all carry hx-post + #tree).
  const post = elt?.getAttribute("hx-post") ?? "";
  return post === "/admin/nodes" || post.startsWith("/admin/nodes/");
}

// v0.0.7 §6b — USER ADD / EDIT / CLONE FLASH: the user modal forms
// (admin.rs user_form, hx-post to /admin/users*, hx-target="#users")
// swap #users in place — no reload, so the new/changed row is
// already there, but in a long Users table you cannot tell which
// row changed. afterRequest records the username from the form;
// afterSwap (below) flashes the fresh row with that username once
// the swap has landed. A delete has no row left to flash: its
// hx-delete button carries no form, so pendingUserFlash stays null
// and afterSwap flashes the whole Users section instead. (The
// modal's data-action Delete button is a different path — fetch
// DELETE + refreshAfterModalChange, which never re-renders #users
// — so it flashes nothing; that stale-list gap predates this and
// is out of scope here.)
let pendingUserFlash: string | null = null;

/** Re-fetch the current page and replace only `.side-nav`'s
 *  innerHTML with the fresh sidebar (same page, so the user stays
 *  exactly where they are). Silently no-ops when there is no
 *  sidebar nav, the fetch fails, or the fresh page has no nav. */
/** Re-fetch the current page and replace only `#tree`'s innerHTML
 *  with the fresh tree list (same page, so the user stays exactly
 *  where they are). Silently no-ops when there is no #tree on the
 *  page (the home page), the fetch fails, or the fresh page has no
 *  tree. Needed since v3.5 §1: the node form no longer swaps #tree
 *  itself (see admin.rs — its old hx-target="#tree" aborted the
 *  request entirely on pages without #tree), so the list is refreshed
 *  here instead, next to the sidebar refresh. */
async function refreshTree(): Promise<void> {
  const tree = document.querySelector("#tree") as HTMLElement | null;
  if (!tree) return;
  let res: Response;
  try {
    res = await fetch(window.location.href, { headers: { "X-Requested-With": "fetch" } });
  } catch {
    return;
  }
  if (!res.ok) return;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const fresh = doc.querySelector("#tree");
  if (!fresh) return;
  tree.innerHTML = fresh.innerHTML;
  processHtmx(tree);
}

// v3.13 §2 — after a node is added / edited / cloned, expand the
// tree to it and flash its row once, so you can see where it landed
// (a child under a collapsed parent would otherwise be invisible
// after the save, since the tree re-renders collapsed). The server
// sends the id in the X-EU-Node-Id response header; the afterRequest
// handler calls this AFTER refreshTree() resolves, so the fresh
// `li[data-id]` is already in the DOM. Structure: each node is
// `li[data-id]`; a node with children has a `details.subtree`
// holding a nested `ul.tree`. Climb from the target `li` up through
// each wrapping <details>, opening it, until the top-level list.
// Then scroll the row into view and flash it — v0.0.7 §6b: via the
// shared flashChanged() (5s .row-changed, key `tree:<id>` so the
// flash survives a reload), NOT the old 2.6s `.flash` class, which
// no longer exists anywhere.
function revealTreeNode(id: string): void {
  const tree = document.querySelector("#tree");
  if (!tree) return;
  const li = tree.querySelector(`li[data-id="${CSS.escape(id)}"]`) as HTMLElement | null;
  if (!li) return;
  let ancestor: HTMLElement | null = li.parentElement;
  while (ancestor) {
    const details = ancestor.closest("details.subtree") as HTMLDetailsElement | null;
    if (!details) break;
    details.open = true;
    ancestor = details.parentElement;
  }
  const row = li.querySelector(":scope > .row") as HTMLElement | null;
  if (!row) return;
  row.scrollIntoView({ block: "nearest" });
  flashChanged(row, { key: `tree:${id}` });
}

/** Re-fetch the current page and replace only `.topnav`'s
 *  innerHTML with the fresh top navbar — the nav-top twin of
 *  refreshSidebarNav below (same rules: close flyouts first so no
 *  panel is orphaned, silently no-op when there is no top navbar,
 *  the fetch fails, or the fresh page has none). Node mutations
 *  need it: the System Bookmarks dropdown is server-rendered, so a
 *  node save would otherwise leave it stale until a hard refresh.
 *  Bookmark mutations do not need it — their own swap targets
 *  (#user-bookmarks) already show the change. */
async function refreshTopNav(): Promise<void> {
  const nav = document.querySelector(".topnav") as HTMLElement | null;
  if (!nav) return;
  closeAllFlyouts();
  let res: Response;
  try {
    res = await fetch(window.location.href, { headers: { "X-Requested-With": "fetch" } });
  } catch {
    return;
  }
  if (!res.ok) return;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const fresh = doc.querySelector(".topnav");
  if (!fresh) return;
  nav.innerHTML = fresh.innerHTML;
  processHtmx(nav);
}

async function refreshSidebarNav(): Promise<void> {
  const nav = document.querySelector(".side-nav") as HTMLElement | null;
  if (!nav) return;
  closeAllFlyouts();
  let res: Response;
  try {
    res = await fetch(window.location.href, { headers: { "X-Requested-With": "fetch" } });
  } catch {
    return;
  }
  if (!res.ok) return;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const fresh = doc.querySelector(".side-nav");
  if (!fresh) return;
  nav.innerHTML = fresh.innerHTML;
  processHtmx(nav);
}

// v0.0.29 item 8 — the home page's ButtonBoard panel is the same
// server-rendered tiles as /buttonboard's grids: a node renamed from
// a navbar pencil left the home tile showing the old title until F5
// (the nav/tree refreshes above never touch the panel). Re-fetch the
// current page and replace only the panel's innerHTML — the whole
// panel, so the "Show all (N more)" count heals too when an add or
// delete moves a tile across the 12/6 cut. Silently no-ops when
// there is no ButtonBoard panel on this page (homepage flag off,
// or any non-home page). Panel drag is delegated on `document`
// (initPanelDrag), and the tiles carry no htmx of their own — the
// processHtmx call is still made, so any future hx-* in the panel
// stays live, matching refreshTree / refreshSidebarNav above.
async function refreshHomeButtonBoard(): Promise<void> {
  const panel = document.querySelector("#panel-buttonboard") as HTMLElement | null;
  if (!panel) return;
  let res: Response;
  try {
    res = await fetch(window.location.href, { headers: { "X-Requested-With": "fetch" } });
  } catch {
    return;
  }
  if (!res.ok) return;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const fresh = doc.querySelector("#panel-buttonboard");
  if (!fresh) return;
  panel.innerHTML = fresh.innerHTML;
  processHtmx(panel);
}

// v0.0.30 §2 — refresh the "Recent widget activity" list after a
// widget launch (and when the workbench closes — see launchWidget /
// initWidgetWorkbench). Root cause: the list is server-rendered at
// page load (widgets.rs `render_history_panel`) and nothing ever
// re-fetched it after a launch, so it kept showing the page-load
// entries until F5. This re-fetches just the history fragment
// (GET /panels/widgets/history — the same markup the page renders)
// and swaps the <details> in place, the same re-fetch-a-fragment
// pattern the board and the widget list already use; no new SSE
// hub (CopyPasta's is per-app and does not fit here). Silently
// no-ops where there is no activity list (non-admins never get one
// — the endpoint answers empty markup for them — and pages without
// a Widgets panel). The user's open/closed state is kept: a fresh
// fragment is closed by default, so a list the user opened stays
// open across the swap. No htmx inside the table, so no
// processHtmx call is needed.
async function refreshHomeWidgetActivity(): Promise<void> {
  const live = document.querySelector("details.widget-history") as HTMLDetailsElement | null;
  let res: Response;
  try {
    res = await fetch("/panels/widgets/history", { headers: { "X-Requested-With": "fetch" } });
  } catch {
    return;
  }
  if (!res.ok) return;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const fresh = doc.querySelector("details.widget-history") as HTMLDetailsElement | null;
  if (fresh && live) {
    if (live.open) fresh.open = true;
    live.replaceWith(fresh);
  } else if (fresh && !live) {
    // Defensive only: the <details> renders for every admin even
    // when empty, so a live list is normally present — but if this
    // page somehow has a Widgets panel without one, append the
    // fresh list there instead of dropping the launch on the floor.
    document.querySelector("#panel-widgets")?.append(fresh);
  } else if (!fresh && live) {
    live.remove();
  }
}

// v0.0.30 §3 — refresh the home Links panel after a node save /
// clone / delete. Same stale-panel disease as the ButtonBoard
// panel (v0.0.29 item 8): the cards are server-rendered HTML, and
// the node-save refreshes (sidebar, top nav, #tree, search index,
// ButtonBoard) never touched them, so a link renamed from its
// Links-panel pencil kept its old name until F5. Re-fetch the
// current page and replace only the panel's innerHTML, exactly
// like refreshHomeButtonBoard above; no-ops on pages without a
// Links panel. The pencils are hx-get, so processHtmx keeps them
// live after the swap.
async function refreshHomeLinks(): Promise<void> {
  const panel = document.querySelector("#panel-links") as HTMLElement | null;
  if (!panel) return;
  let res: Response;
  try {
    res = await fetch(window.location.href, { headers: { "X-Requested-With": "fetch" } });
  } catch {
    return;
  }
  if (!res.ok) return;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const fresh = doc.querySelector("#panel-links");
  if (!fresh) return;
  panel.innerHTML = fresh.innerHTML;
  processHtmx(panel);
}

// ------------------------------------------------------------------
// Edit-modal Clone / Delete buttons (v3.6)
// ------------------------------------------------------------------
//
// Every edit form in #modal (node, user, bookmark, kanban card) —
// and the board composer, which edits inline in #composer — carries
// Clone (left) + Delete (left, danger) next to Save/Cancel. One
// delegated handler does both, so no form needs its own wiring:
//
//   Clone:  POSTs the clone URL (the server duplicates the SAVED
//           item — unsaved edits in the form are NOT included, the
//           button's title says so), toasts, closes the modal.
//   Delete: asks EUConfirm first ("unsaved changes will be lost"),
//           then issues the request, toasts, closes the modal.
//
// After either, refreshAfterModalChange() re-fetches every fragment
// the change could affect; each refresh no-ops when its target is
// not on this page (home has no #tree, the Manage page has no
// #board-list, and so on).
async function refreshAfterModalChange(): Promise<void> {
  await refreshSidebarNav();
  await refreshTopNav();
  await refreshTree();
  // v0.0.29 item 8: a clone / delete from the edit modal changes
  // the board too (a cloned tile appears, a deleted row must go) —
  // the same stale-board gap as a save, so the board and the home
  // panel refresh here as well. Both no-op off their pages.
  await (window as unknown as { EURefreshButtonBoard?: () => Promise<void> }).EURefreshButtonBoard?.();
  await refreshHomeButtonBoard();
  // v0.0.30 §3: the same gap, two more places. A cloned / deleted
  // link kept its old name in the home Links panel (the save path
  // refreshes it now — see the afterRequest handler — but this
  // clone/delete path never did), and the search index kept the
  // old name too (the save path calls EURefreshSearchIndex, this
  // path never did). Both no-op where they have nothing to do.
  await refreshHomeLinks();
  (window as unknown as { EURefreshSearchIndex?: () => void }).EURefreshSearchIndex?.();
  const boardList = document.querySelector("#board-list") as HTMLElement | null;
  if (boardList) {
    try {
      const res = await fetch("/panels/board/list", { headers: { "X-Requested-With": "fetch" } });
      if (res.ok) {
        boardList.innerHTML = await res.text();
        processHtmx(boardList);
        initBoardDrag();
      }
    } catch { /* keep the old list */ }
  }
  // The board composer edits inline in #composer: after cloning or
  // deleting the post being edited, reload the fresh compose form so
  // the page is not left showing an edit form for a deleted post.
  const composer = document.querySelector("#composer") as HTMLElement | null;
  if (composer) {
    try {
      const res = await fetch("/panels/board/compose", { headers: { "X-Requested-With": "fetch" } });
      if (res.ok) {
        composer.innerHTML = await res.text();
        processHtmx(composer);
        mountEditors(composer);
      }
    } catch { /* keep the old composer */ }
  }
  const kb = document.getElementById("kanban-board");
  if (kb) {
    try {
      const res = await fetch("/kanban/board", { headers: { "X-Requested-With": "fetch" } });
      if (res.ok) {
        const scroll = kb.scrollLeft;
        kb.innerHTML = await res.text();
        processHtmx(kb);
        kb.scrollLeft = scroll;
      }
    } catch { /* keep the old board */ }
  }
}

document.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>(
    "[data-action='clone-item'], [data-action='delete-item']",
  );
  if (!btn || btn.hasAttribute("disabled")) return;
  const url = btn.dataset.url;
  if (!url) return;
  const method = (btn.dataset.method || "post").toUpperCase();
  const isDelete = btn.dataset.action === "delete-item";
  if (isDelete) {
    // v0.0.30 §protected-delete: this handler is shared by every
    // edit-modal delete — tree nodes, users, bookmarks, kanban
    // cards, board posts — and only a BOARD post can be protected
    // (no other item type has a protected flag; see the audit in
    // the delivery notes). So the second confirm is keyed on the
    // post's own row: the button's URL is
    // /panels/board/posts/{id}, and the row on the page still
    // carries data-protected="1" (board/mod.rs). The name comes
    // from the composer's title field — the post being edited.
    // Every other delete keeps the single confirm, byte for byte.
    const boardPostMatch = /^\/panels\/board\/posts\/([^/]+)$/.exec(url);
    const boardPostEl = boardPostMatch
      ? document.getElementById(`post-${boardPostMatch[1]}`)
      : null;
    if (boardPostEl?.dataset.protected === "1") {
      const titleInput = document.querySelector(
        '#composer input[name="title"]',
      ) as HTMLInputElement | null;
      const name = titleInput?.value?.trim() || "this post";
      const askProt = window.Ad4ConfirmDelete;
      if (typeof askProt !== "function") {
        toast("The confirm dialog is not available yet — please try again in a moment.");
        return;
      }
      let okProt = false;
      try {
        okProt = await askProt(
          "post",
          name,
          true,
          "Delete this item?",
          "This cannot be undone. Any unsaved changes in this form will be lost.",
        );
      } catch {
        return;
      }
      if (!okProt) return;
    } else {
      const ok = await confirmDialog(
        "Delete this item?",
        "This cannot be undone. Any unsaved changes in this form will be lost.",
      );
      if (!ok) return;
    }
  }
  btn.setAttribute("disabled", "");
  try {
    // v0.0.30 §3 — the bare POST used to 415. The node clone
    // endpoint takes `Form<CloneForm>` (admin.rs `clone` — the
    // title is optional, absent means the default "X (copy)"), and
    // axum's Form extractor refuses a request with no
    // Content-Type at all ("Form requests must have Content-Type:
    // application/x-www-form-urlencoded"). So a POST from this
    // button — the edit modal's Clone, which has no form fields
    // of its own — always came back 415 and the modal stayed open
    // with only a "Failed (415)" toast (the Manage tree's clone
    // never hit this: it posts a real htmx form, urlencoded, with
    // a title). An empty urlencoded body satisfies the extractor
    // and is harmless everywhere else this handler posts to: the
    // bookmark / kanban / board clone handlers and all the delete
    // handlers take no Form extractor, so they ignore the body.
    // DELETEs keep no body (their handlers take none either, and
    // a DELETE body buys nothing).
    const res =
      method === "POST"
        ? await fetch(url, {
            method,
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams(),
          })
        : await fetch(url, { method });
    if (!res.ok) {
      toast(`Failed (${res.status}) — nothing was changed.`);
      return;
    }
    // v0.0.30 §undo-delete: this handler is shared by every
    // edit-modal delete — tree nodes (incl. ButtonBoard tiles),
    // users, bookmarks, kanban cards, board posts. The server
    // stashed the item and answers with the undo token, so offer
    // Undo instead of the plain "Deleted ✓" toast. The label
    // falls back to the form's title field (or the URL's last
    // segment for a user delete, which has no title field) — the
    // header label wins whenever it is there, which is always for
    // a delete the server could stash.
    if (isDelete) {
      const titleInput = document.querySelector(
        '#modal-body input[name="title"]',
      ) as HTMLInputElement | null;
      const fallback =
        titleInput?.value?.trim()
        || decodeURIComponent(url.split("/").filter(Boolean).pop() ?? "")
        || "Deleted item";
      if (!undoFromResponse(res, fallback)) toast("Deleted ✓");
    } else {
      toast("Cloned ✓");
    }
    closeDialog(dialog("modal"));
    await refreshAfterModalChange();
  } catch {
    toast("Network error — please try again.");
  } finally {
    btn.removeAttribute("disabled");
  }
});

// ------------------------------------------------------------------
// htmx glue
// ------------------------------------------------------------------

/** Focus the board composer when it opens (v3.10 §1, v0.0.33):
 *  when the Author field is already populated (a logged-in user —
 *  the server prefills it with the viewer's name, e.g. "admin"),
 *  focus goes to the Title so the user can keep typing straight
 *  away; when Author is blank (anonymous visitor, or an empty
 *  prefill), focus stays on Author so the name gets typed first.
 *  Editing a post locks the Author (readonly), so focus goes to the
 *  Title instead — same branch, same reason (there is nothing left
 *  to type in Author). Only runs when the composer actually has a
 *  form — a successful save clears it (hx-swap-oob) and
 *  close-composer empties it, and both leave no input to focus, so
 *  this is a no-op there. The editor mount used to focus itself
 *  (editor.ts) and steal this a moment later — the mount no longer
 *  focuses, so the Author/Title focus sticks. */
function focusComposer(scope: HTMLElement) {
  const c = scope.closest("#composer") ?? document.querySelector("#composer");
  if (!c) return;
  const author = c.querySelector('input[name="author"]') as HTMLInputElement | null;
  // v0.0.33: a prefilled Author is DONE — do not make the user Tab
  // past their own name (or click into Title) on every new post.
  // Blank Author still focuses Author: the name is mandatory and
  // the user has not typed it yet.
  if (author && !author.readOnly && author.value.trim() === "") {
    author.focus();
    return;
  }
  const title = c.querySelector('input[name="title"]') as HTMLInputElement | null;
  title?.focus();
}

document.addEventListener("htmx:afterSwap", (e: Event) => {
  const t = (e as CustomEvent).detail.target as HTMLElement;
  if (t.id === "users") {
    // v0.0.7 §6b — see pendingUserFlash above: the #users fragment
    // just swapped in. Re-query it fresh (for an outerHTML swap
    // `t` is the replaced node, not the new one) and flash the row
    // whose first <code> is the saved username — or the whole Users
    // section when there is no row to point at (a delete).
    const users = document.getElementById("users");
    const name = pendingUserFlash;
    pendingUserFlash = null;
    let row: HTMLElement | null = null;
    if (users && name) {
      const found = Array.from(users.querySelectorAll("table.history tr")).find(
        (tr) => tr.querySelector("td code")?.textContent?.trim() === name,
      ) as HTMLElement | undefined;
      row = found ?? null;
    }
    if (row) {
      flashChanged(row, { key: `user:${name}` });
    } else {
      flashChanged(document.getElementById("manage-users"), {
        key: "section:manage-users",
      });
    }
  }
  if (t.id === "modal-body") {
    // The edit form just landed: tag its title for the modal manager.
    const dlg = dialog("modal");
    if (dlg) tagModalTitle(dlg);
    if (dlg && !dlg.open) dlg.showModal();
    // …and build the icon picker inside it (v3.4 §1).
    initIconPicker(t);
    // v0.0.33 autofocus sweep: focus the form's first field now
    // that the dialog is open (see focusDialogFirstField — the
    // [autofocus] attribute alone never fires for htmx swaps).
    focusDialogFirstField(dlg);
    // v0.0.34 §4: a node / bookmark form's Tags field gets the
    // shared tag autocomplete (same helper as RemoteShell /
    // Kanban — see attachTagAutocomplete).
    attachModalTagInputs(t);
  }
  if (t.id === "widget-form") {
    // v0.0.33 autofocus sweep: "+ New widget", "from template"
    // and the edit pencil all land here as an INLINE form (not a
    // dialog), so neither openDialog nor the #modal branch above
    // ever focused them — the new-widget form opened with focus
    // nowhere (BODY). Focus its Title (the [autofocus] field in
    // widgets/mod.rs form_markup). A swap that empties the form
    // (Cancel / after a save) has no field, so this is a no-op
    // there — it only runs when a form actually arrived.
    const title = (t.querySelector("[autofocus]") as HTMLElement | null)
      ?? (t.querySelector("input[name='title']") as HTMLElement | null);
    title?.focus();
  }
  if (t.id === "board-list") initBoardDrag();
  if (t.id === "widget-list") {
    initWidgetDrag();
    // v0.0.34 §3b: a swap (toggle / pin / clone / delete) rebuilt
    // the rows — re-apply the live search filter, if any.
    applyWidgetsSearch();
  }
  // v0.0.24: a swap whose target is an ANCESTOR (a whole panel
  // section) replaces the list element itself — the delegated
  // binding died with the old node and drag silently stopped
  // working until a full reload (Lock's "sometimes it doesn't
  // work"). Re-bind whenever a fresh list arrives inside a swap.
  if (t.querySelector?.("#board-list")) initBoardDrag();
  if (t.querySelector?.("#widget-list")) initWidgetDrag();
  if (t.closest("#composer")) {
    mountEditors(t);
    focusComposer(t);
  }
});

document.addEventListener("htmx:afterRequest", (e: Event) => {
  const d = (e as CustomEvent).detail;
  const form = d.elt as HTMLElement;
  if (!d.successful || !form) return;
  // v0.0.30 §undo-delete: any htmx delete that stashed a trash
  // entry answers with X-Ad4-Undo-Token (+ the percent-encoded
  // label). That is how the widget delete (hx-delete), the Manage
  // tree-node delete (hx-post), the backup delete (hx-delete) and
  // the cleanup delete (hx-post) all get their Undo toast — no
  // per-button wiring, one hook for every htmx delete in the app.
  // d.xhr is the request's XMLHttpRequest (the same object the
  // node-id flash below already reads its header from).
  const xhr = d.xhr as XMLHttpRequest | undefined;
  if (xhr) {
    try {
      const token = xhr.getResponseHeader("x-ad4-undo-token");
      if (token) {
        const label = decodeUndoLabel(xhr.getResponseHeader("x-ad4-undo-label")) || "Deleted item";
        showUndoToast(token, label);
      }
    } catch {
      /* a header read that throws must never break the swap */
    }
  }
  const nodeMutation = isNodeMutationRequest(form, d);
  // v0.0.7 §6b — user add / edit / clone: record the username for
  // the afterSwap flash (see pendingUserFlash). The form's Username
  // field holds the SAVED name (for a clone, the new name).
  const userAction = form.getAttribute("hx-post") ?? form.getAttribute("action") ?? "";
  if (userAction === "/admin/users" || userAction.startsWith("/admin/users/")) {
    pendingUserFlash =
      (form.querySelector('input[name="username"]') as HTMLInputElement | null)?.value?.trim() || null;
  }
  // A form submitted from inside the #modal editor (the ✎ edit form):
  // the server DID save (its handlers return the updated tree).
  if (form.closest("#modal")) {
    const dlg = dialog("modal");
    if (dlg) closeDialog(dlg);
    toast("Saved ✓");
    // Node save/add (v3.5 §1): the form swaps nothing itself
    // (hx-swap="none" — its old hx-target="#tree" aborted the whole
    // request on pages without #tree), so refresh both the sidebar
    // nav and the tree list, each only if it is on this page.
    // The old location.reload() here threw the user back to the top
    // and lost scroll / composer state for nothing. User and bookmark
    // modal forms are not node mutations, so they never refresh the
    // sidebar (their own swap targets already show the change).
    if (nodeMutation) {
      void refreshSidebarNav();
      void refreshTopNav();
    void refreshTopNav();
      // v3.13 §2: the server answers a create / edit / clone with
      // the node's id in the X-EU-Node-Id header. After the tree
      // refresh lands, expand to that node and flash its row.
      const nodeId = d.xhr?.getResponseHeader("X-EU-Node-Id") || null;
      if (nodeId) {
        void refreshTree().then(() => revealTreeNode(nodeId));
      } else {
        void refreshTree();
      }
    }
  } else if (nodeMutation) {
    // Node buttons on /admin/tree itself (up / down / clone /
    // delete — admin.rs `act()`): they swap #tree, but the sidebar
    // needs the same refresh, since add/delete/clone/reorder change
    // what it shows too.
    void refreshSidebarNav();
    void refreshTopNav();
  }
  if (nodeMutation) {
    // v0.0.15: the home search index is embedded at page load, so
    // an entry renamed anywhere (the Manage editor, a nav pencil,
    // a search result's own pencil) would stay stale until F5.
    // search.ts re-fetches it instead (no-op on pages without a
    // search box — the global simply isn't registered there).
    (window as unknown as { EURefreshSearchIndex?: () => void }).EURefreshSearchIndex?.();
    // v0.0.29 item 8: the ButtonBoard page keeps its own snapshot
    // (the folder modal renders from page-load JSON, the tiles are
    // server HTML) — neither was refreshed by the nav/tree refreshes
    // above, so an edited comment / secret / title stayed stale
    // until F5. The board's own refresh (defined by its inline
    // script) re-fetches the page and re-renders both; no-op on
    // pages without a board. The home panel's tiles are the same
    // server HTML, so they refresh here too.
    (window as unknown as { EURefreshButtonBoard?: () => void }).EURefreshButtonBoard?.();
    void refreshHomeButtonBoard();
    // v0.0.30 §3: the home Links panel is the same server HTML as
    // the ButtonBoard tiles — a renamed link kept its old name in
    // the panel until F5. Same refresh, same no-op off home.
    void refreshHomeLinks();
  }
  if (form.closest("#composer")) {
    // The composer posted to /panels/board/posts: the response is the
    // new board list, and the composer clears itself via hx-swap-oob.
    initBoardDrag();
  }
});

document.addEventListener("htmx:responseError", (e: Event) => {
  const d = (e as CustomEvent).detail;
  if (d.xhr.status === 401) window.location.href = "/login";
  // v3.11 §4: a failed htmx request used to fail silently — the
  // board composer is the worst case (an empty body gets a 400 "The
  // post is empty." and the form just sits there with no feedback).
  // Show the server's message as a toast, so validation is never
  // silent. 4xx = the server's own words (short plain text from
  // AppError); anything else gets a generic message, so a long 500
  // body is never dumped into a toast.
  if (d.xhr.status >= 400 && d.xhr.status < 500) {
    const msg = (d.xhr.responseText || "").trim();
    if (msg) toast(msg.length > 200 ? msg.slice(0, 200) + "…" : msg);
  } else if (d.xhr.status >= 500) {
    toast("Something went wrong — please try again.");
  }
});

// v3.11 §4: the board composer requires a body, but the only check
// was server-side (board.rs returns 400 "The post is empty.") — and
// htmx never swaps an error response, so the user got no feedback
// at all. Catch it BEFORE the request leaves: if the editor's HTML
// is blank (the same rule as the server's is_blank — text only, an
// <img> counts as content), cancel the request, toast, and put the
// cursor back in the editor with a red outline so the missing field
// is visible. The outline clears the moment the user types (below).
document.addEventListener("htmx:configRequest", (e: Event) => {
  const d = (e as CustomEvent).detail;
  const form = d.elt as HTMLElement | null;
  if (!form || !form.matches("form.composer")) return;
  const html = String(d.parameters?.html ?? "");
  const text = html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  const hasImg = /<img[\s>]/.test(html);
  if (text || hasImg) return;
  e.preventDefault();
  const editor = form.querySelector(".editor[data-editor]") as HTMLElement | null;
  if (editor) {
    editor.classList.add("editor-error");
    const area = editor.querySelector(".tt-content") as HTMLElement | null;
    (area ?? editor).focus();
  }
  toast("Write something in the post first — the body cannot be empty.");
});
// Clear the red outline the moment the user starts typing again.
document.addEventListener("input", (e) => {
  const t = e.target as HTMLElement;
  const editor = t.closest?.(".editor[data-editor]") as HTMLElement | null;
  editor?.classList.remove("editor-error");
});

// The restore/reset forms are plain POST forms (they redirect back), so
// the shared confirm modal is asked from here instead of an inline
// handler on the form. `form.submit()` posts natively and does not
// re-fire this listener, so there is no loop. Five forms share this
// one listener, each with its own message:
//   form[data-ask-restore]         — per-file tree snapshot (§v3)
//   form[data-ask-system-restore]  — whole-system backup (§10)
//   form[data-ask-backup]          — restore from an uploaded zip (§9)
//   form[data-ask-reset-seed]      — reset to #example seeded defaults (v0.0.29 item 6)
//   form[data-ask-reset-empty]     — empty the three trees (v0.0.29 item 6)
document.addEventListener("submit", (e) => {
  const form = e.target as HTMLFormElement;
  const msg: [string, string] | null =
    form.matches("form[data-ask-restore]")
      ? ["Restore this snapshot?", "Restore this snapshot? The current tree is snapshotted first, so a restore can be undone."]
      : form.matches("form[data-ask-system-restore]")
        ? ["Restore this backup?", "Restore this backup? This replaces all data. The current state is snapshotted first, so a restore can be undone."]
        : form.matches("form[data-ask-backup]")
          ? ["Restore this backup?", "Restore this backup? This replaces all data. The current state is snapshotted first, so a restore can be undone."]
          : form.matches("form[data-ask-reset-seed]")
            ? ["Reset to seeded defaults?", "Reset to the #example seeded defaults? This replaces the Bookmarks tree, the Administrative tree, My Bookmarks, the message-board posts, the widgets and the tags with the content a fresh install ships. Your users, site settings, apps, cleaner config, widget history and everything else stay as they are. A backup of the current state is taken first, so the reset can be undone from History."]
            : form.matches("form[data-ask-reset-empty]")
              ? ["Empty all three trees?", "Empty the Bookmarks tree, the Administrative tree and My Bookmarks (every user's bookmarks)? This deletes every link in all three trees. Users, settings, apps, cleaner config, widget history and everything else are untouched. A backup of the current state is taken first, so the reset can be undone from History."]
              : null;
  if (!msg) return;
  e.preventDefault();
  void (async () => {
    const ask = window.EUConfirm;
    if (typeof ask !== "function") {
      toast("The confirm dialog is not available yet — please try again in a moment.");
      return;
    }
    let ok = false;
    try {
      ok = await ask(msg[0], msg[1]);
    } catch {
      return;
    }
    if (ok) form.submit();
  })();
});

// ------------------------------------------------------------------
// Board view controls (toggle + per-page selector + sort)
// ------------------------------------------------------------------

// The sort (v3.2 §5c) travels with the other two view settings:
// logged in, it is saved per user (POST /prefs/board, `board_sort`);
// anonymous, it lives in localStorage like the toggle and the page
// size. Every list reload sends it as `?sort=…`, so paging keeps it.
async function saveBoardPrefs(single: boolean, size: number, sort: string) {
  if (loggedIn()) {
    await fetch("/prefs/board", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ board_single_line: single, board_page_size: size, board_sort: sort }),
    }).catch(() => {});
  } else {
    localStorage.setItem("eu_board_single", single ? "1" : "0");
    localStorage.setItem("eu_board_size", String(size));
    localStorage.setItem("eu_board_sort", sort);
  }
}

// v0.0.36 §9 — the anonymous board view, RESTORED. saveBoardPrefs
// (in saveBoardPrefs, below) has written `eu_board_*` to
// localStorage on every change since v3.2, but nothing ever READ
// them back: the server renders
// the panel from its own defaults for anonymous visitors (there
// are no server prefs without a login), so a refresh silently
// reset single-line / per-page / sort to the defaults — exactly
// what Lock reported. On load, an anonymous visitor's saved view
// is applied to the controls first (so the page never flashes the
// old values) and the list is re-fetched in that view. Logged-in
// users skip this entirely: the server renders THEIR saved prefs
// (POST /prefs/board), so the server wins for them and
// localStorage never fights it.
async function restoreBoardViewPrefs(): Promise<void> {
  if (loggedIn()) return;
  if (!document.querySelector("#panel-board")) return;
  const singleRaw = localStorage.getItem("eu_board_single");
  const sizeRaw = localStorage.getItem("eu_board_size");
  const sortRaw = localStorage.getItem("eu_board_sort");
  if (singleRaw === null && sizeRaw === null && sortRaw === null) return;
  const view = boardViewFromPage();
  const single = singleRaw === null ? view.single : singleRaw === "1";
  // The size only counts if the select actually offers it (a stale
  // value from an older build must not leave the select blank).
  const sizeSel = document.querySelector("[data-board-size]") as HTMLSelectElement | null;
  const sizeNum = sizeRaw === null ? NaN : Number(sizeRaw);
  const size =
    sizeSel && Number.isFinite(sizeNum) && sizeSel.querySelector(`option[value="${sizeNum}"]`)
      ? sizeNum
      : view.size;
  const sortSel = document.querySelector("[data-board-sort]") as HTMLSelectElement | null;
  const sort =
    sortSel && sortRaw !== null && sortSel.querySelector(`option[value="${sortRaw}"]`) ? sortRaw : view.sort;
  if (single === view.single && size === view.size && sort === view.sort) return;
  const btn = document.querySelector("[data-board-single]") as HTMLElement | null;
  if (btn) {
    // The button's dataset holds the value it would switch TO, and
    // aria-pressed holds the CURRENT view — both flip together.
    btn.dataset.boardSingle = single ? "0" : "1";
    btn.setAttribute("aria-pressed", String(single));
    btn.textContent = single ? "Single-line: on" : "Single-line: off";
  }
  if (sizeSel) sizeSel.value = String(size);
  if (sortSel) sortSel.value = sort;
  await reloadBoard(single, size, sort);
}

document.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest("[data-board-single]") as HTMLElement | null;
  if (!btn) return;
  const single = btn.dataset.boardSingle === "1";
  const view = boardViewFromPage();
  await saveBoardPrefs(single, view.size, view.sort);
  await reloadBoard(single, view.size, view.sort);
  // The toggle button itself lives in the panel header (not the list),
  // so flip its label in place.
  btn.dataset.boardSingle = single ? "0" : "1";
  btn.setAttribute("aria-pressed", String(single));
  btn.textContent = single ? "Single-line: on" : "Single-line: off";
});

document.addEventListener("change", async (e) => {
  const sel = (e.target as HTMLElement).closest("[data-board-size]") as HTMLSelectElement | null;
  if (!sel) return;
  const size = Number(sel.value);
  const view = boardViewFromPage();
  await saveBoardPrefs(view.single, size, view.sort);
  await reloadBoard(view.single, size, view.sort);
});

document.addEventListener("change", async (e) => {
  const sel = (e.target as HTMLElement).closest("[data-board-sort]") as HTMLSelectElement | null;
  if (!sel) return;
  const sort = sel.value;
  const view = boardViewFromPage();
  await saveBoardPrefs(view.single, view.size, sort);
  await reloadBoard(view.single, view.size, sort);
});

// Board search filter (v0.0.13 §2): the Search button in the
// panel head opens/closes the filter row; typing reloads the
// list (debounced, back to page 1) with ?q=; Clear empties the
// box and reloads unfiltered. Closing the row with text in it
// clears the filter too — a hidden filter that still filters
// would be a trap.
document.addEventListener("click", async (e) => {
  const t = e.target as HTMLElement;
  const toggle = t.closest("[data-board-search-toggle]") as HTMLElement | null;
  if (toggle) {
    const row = document.querySelector(".board-search-row") as HTMLElement | null;
    const input = document.querySelector("[data-board-search]") as HTMLInputElement | null;
    if (!row) return;
    const opening = row.hidden;
    row.hidden = !opening;
    toggle.setAttribute("aria-expanded", String(opening));
    if (opening) {
      input?.focus();
    } else if (input && input.value.trim() !== "") {
      input.value = "";
      const view = boardViewFromPage();
      await reloadBoard(view.single, view.size, view.sort, 1, "");
    }
    return;
  }
  if (t.closest("[data-board-search-clear]")) {
    const input = document.querySelector("[data-board-search]") as HTMLInputElement | null;
    if (input) input.value = "";
    const view = boardViewFromPage();
    await reloadBoard(view.single, view.size, view.sort, 1, "");
    input?.focus();
  }
});

let boardSearchTimer: number | undefined;
document.addEventListener("input", (e) => {
  const input = (e.target as HTMLElement).closest("[data-board-search]") as HTMLInputElement | null;
  if (!input) return;
  window.clearTimeout(boardSearchTimer);
  boardSearchTimer = window.setTimeout(() => {
    const view = boardViewFromPage();
    void reloadBoard(view.single, view.size, view.sort, 1, input.value.trim());
  }, 250);
});

// Theme picker (Manage page, v0.0.2 — the top-bar picker moved
// here): apply in place via fetch instead of submitting the form
// (the form itself is the no-JS fallback — see admin.rs).
document.addEventListener("change", (e) => {
  const picker = (e.target as HTMLElement).closest("#theme-picker") as HTMLSelectElement | null;
  if (!picker) return;
  setTheme(picker.value);
});

// Theme picker: scroll to change (v3.1 §5). The wheel only fires while
// hovering the picker, which is the point — scrolling the page is
// unaffected. Each step runs the same save path as a change event
// (setTheme → POST /prefs/theme, per user), wrapping around the list.
// The listener is not passive: it preventDefaults so the page does
// not scroll while the theme is cycling.
const themePicker = $("#theme-picker") as HTMLSelectElement | null;
themePicker?.addEventListener("wheel", (e) => {
  e.preventDefault();
  const n = themePicker.options.length;
  if (!n) return;
  themePicker.selectedIndex = (themePicker.selectedIndex + (e.deltaY > 0 ? 1 : -1) + n) % n;
  themePicker.dispatchEvent(new Event("change", { bubbles: true }));
}, { passive: false });

// v0.0.23: the account panel must never ARRIVE open. The server
// never renders <details class="user-menu"> with `open`, so an
// open one at load can only be stale state the browser carried
// over (Lock: "\" → log out → "\" → log in again, and the
// "Logged in as admin (admin)." panel was already open). Close
// it on first parse AND on pageshow (a bfcache restore does not
// re-run scripts, but it does fire pageshow), and close it the
// moment the Log out form is submitted, so no open state is
// ever left behind to restore.
(function closeStaleUserMenus() {
  const closeAll = () => {
    document.querySelectorAll<HTMLDetailsElement>("details.user-menu[open]").forEach((m) => {
      m.open = false;
    });
  };
  closeAll();
  window.addEventListener("pageshow", closeAll);
  document.addEventListener("submit", (e) => {
    const form = e.target as HTMLFormElement;
    if (form && form.action && form.action.endsWith("/logout")) {
      const menu = form.closest("details.user-menu") as HTMLDetailsElement | null;
      if (menu) menu.open = false;
    }
  });
})();

// v0.0.20: navbar theme control (click list + mousewheel cycle).
// v0.0.23: DELEGATED from `document`, not bound per control.
// The per-control version silently died in two real cases Lock
// hit: (1) TOP mode — the top bar is re-rendered by
// refreshTopNav() after tree edits, and a page that started in
// LEFT mode moves the top bar out of its <template> on toggle;
// in both, the live control is a node initNavTheme never saw, so
// its wheel (and option clicks) did nothing while the list still
// opened (the <details> toggle is native). (2) The sidebar
// control kept working because the sidebar is never re-rendered.
// Delegation cannot be lost by a swap, a move or a re-render.
(function initNavTheme() {
  // v0.0.24: "system" is no longer in the cycle or the list — it
  // only ever duplicated the OS-resolved theme (Lock). A stored
  // "system" still applies at load; the first wheel step lands on
  // a concrete theme.
  const order = ["dark", "light", "ocean", "forest", "sunset", "lavender", "solar", "mono", "glass-dark", "glass-light"] as const;
  const currentTheme = (): string => {
    const saved = localStorage.getItem("eu_theme");
    if (saved) return saved;
    return document.documentElement.getAttribute("data-theme") || "system";
  };
  const markCurrent = () => {
    const cur = currentTheme();
    document.querySelectorAll<HTMLElement>(".nav-theme-option").forEach((btn) => {
      btn.setAttribute("aria-current", btn.dataset.themeId === cur ? "true" : "false");
    });
  };
  markCurrent();
  document.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest?.(".nav-theme-option") as HTMLElement | null;
    if (!btn || !btn.dataset.themeId) return;
    ev.preventDefault();
    setTheme(btn.dataset.themeId);
    const details = btn.closest("details.nav-theme") as HTMLDetailsElement | null;
    if (details) details.open = false;
    markCurrent();
  });
  // Wheel over the control's SUMMARY (the "Theme" button) cycles
  // themes; wheel over the OPEN MENU scrolls the list (v0.0.24 —
  // cycling there made the dropdown feel unscrollable). Capture
  // at the document so a scroll container (the top bar) cannot
  // steal the event first — the actual v0.0.22 top-mode failure.
  document.addEventListener("wheel", (e) => {
    const t = e.target as HTMLElement | null;
    const host = t?.closest?.("details.nav-theme");
    if (!host) return;
    if (t?.closest?.(".nav-theme-menu")) return; // scroll the list
    e.preventDefault();
    e.stopPropagation();
    const cur = currentTheme();
    let idx = order.indexOf(cur as typeof order[number]);
    if (idx < 0) idx = 0;
    idx = (idx + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length;
    setTheme(order[idx]);
    markCurrent();
  }, { passive: false, capture: true });
})();

// v0.0.24: click-away closes the two <details> dropdowns that
// until now only closed by re-clicking their summaries — the
// theme list and the search-scope menu, in both nav modes. The
// summary's own click is INSIDE the details, so the native
// toggle is untouched.
document.addEventListener("click", (ev) => {
  const t = ev.target as Node | null;
  if (!t) return;
  document.querySelectorAll<HTMLDetailsElement>(
    "details.nav-theme[open], details.search-scope-toggle[open]",
  ).forEach((d) => {
    if (!d.contains(t)) d.open = false;
  });
});

// ------------------------------------------------------------------
// Search placement (v0.0.4 §1/§5, hero home v0.0.8) — the
// search-wrap move.
//
// The server renders the ONE #search-wrap in exactly one home: the
// top-bar slot in TOP mode, the hero in LEFT mode (pages.rs).
// `placeSearchWrap` moves that one element to its LIVE home for the
// current mode, so search.ts (bound to the input / #results /
// document) works identically everywhere:
//   top  -> #topbar-search-slot (expandable pill, .in-topbar)
//   left -> the hero in <main> (`#hero-search-home`), at ANY
//           width — v0.0.8: the sidebar slot is GONE. It used to
//           take the wrap on wide screens, but a ~220px sidebar
//           squeezed the results (cut off, horizontally
//           scrollable), so the search now lives in <main> at full
//           main width, where its in-flow results push the sections
//           below down. The sidebar keeps only a "Search" BUTTON
//           (layout.rs, home only) that scrolls to + focuses the
//           hero input — never a second input, so there is still
//           exactly one #search-wrap / #q in the document.
// The hero is hidden once the wrap leaves it (an empty hero would
// leave a gap above the panels) and shown again if the wrap ever
// comes back. On a page the server rendered in TOP mode there is
// no hero at all, so a left-mode switch creates one
// (`ensureHeroHome`) instead of stranding the search. Called on
// load, on every nav switch (inside `applyNavPosition`), and on a
// debounced resize (kept: a live top<->left switch after a resize
// still re-places; the left home no longer depends on width).
//
// `/` in left mode (v0.0.8 §c): NO new code was needed — the hero
// input IS #q, so search.ts's own "/" handler and the registry
// `focus-search` action (runShortcutAction) both focus it exactly
// as they focus the top-bar input in top mode; the capture-phase
// handler in initExpandableSearch is top-mode-only because its
// job is expanding the collapsed pill, which left mode has no
// equivalent of. Verified by the left-hero-search harness (one
// `/` focuses the hero input, cold and after a mode switch).
//
// F5 persistence (v0.0.8 §d): also no new code — search.ts already
// restores `eu_last_query` into #q on load and `run()` re-renders
// the results, and the hero is inherently OPEN (a full-width
// input in <main>, not a collapsible pill), so "open after F5"
// means the query + its results are back, with no separate
// open-state flag to persist. The key is `eu_last_query` in
// localStorage; the move in placeSearchWrap preserves the input
// value and the rendered results (moving a node keeps its
// children), so a restore that happened in the top-bar slot
// survives a live switch to left, and vice versa.
// ------------------------------------------------------------------

function searchWrap(): HTMLElement | null {
  return $("#search-wrap") as HTMLElement | null;
}

function searchInput(): HTMLInputElement | null {
  return $("#q") as HTMLInputElement | null;
}

/** The hero's search home (`section.hero > #hero-search-home`,
 *  pages.rs), creating it as the first content of <main> when the
 *  server did not render one (TOP-mode pages have no hero). It goes
 *  before `.panels` when there is one — not before the very first
 *  child — so an editor-only error banner (home's first child when
 *  present) stays on top, exactly as the server-rendered order
 *  (banner, hero, panels) has it. */
function ensureHeroHome(): HTMLElement | null {
  let home = document.getElementById("hero-search-home") as HTMLElement | null;
  if (home) return home;
  const main = document.querySelector("main");
  if (!main) return null;
  const hero = document.createElement("section");
  hero.className = "hero";
  home = document.createElement("div");
  home.id = "hero-search-home";
  hero.appendChild(home);
  const panels = main.querySelector(".panels");
  main.insertBefore(hero, panels ?? main.firstChild);
  return home;
}

function placeSearchWrap(pos: NavPosition) {
  const wrap = searchWrap();
  if (!wrap) return; // non-home pages have no search box at all
  const topSlot = document.getElementById("topbar-search-slot") as HTMLElement | null;
  let target: HTMLElement | null = null;
  let inTopbar = false;
  if (pos === "top") {
    target = topSlot;
    inTopbar = true;
  } else {
    // v0.0.8: left mode ALWAYS uses the hero — the sidebar slot is
    // gone at every width, so there is no width check here any
    // more (the old `>860px` branch moved the wrap into the 220px
    // sidebar, where its results were squeezed and cut off).
    target = ensureHeroHome();
  }
  if (target && wrap.parentElement !== target) target.appendChild(wrap);
  wrap.classList.toggle("in-topbar", inTopbar);
  // Hide the hero once the wrap has left it; show it again if the
  // wrap ever comes back (a switch back to left mode).
  const hero = document.querySelector(".hero") as HTMLElement | null;
  if (hero) {
    const home = document.getElementById("hero-search-home");
    hero.style.display = home && home.contains(wrap) ? "" : "none";
  }
}

// v0.0.12 \u00a72 \u2014 the sidebar Search button and its click
// handler (v0.0.8 \u00a7b) are removed along with the button
// itself (layout.rs): in left mode the hero search sits at the
// top of <main> and is autofocused on load (\u00a71 below), so the
// button had nothing left to do. `/` and Ctrl+K (search.ts)
// remain the from-anywhere way to focus the box.

// ------------------------------------------------------------------
// Top-bar restore / stash (v0.0.4 §1).
//
// In LEFT mode the server renders the top bar inside an inert
// <template id="topbar-template"> — no live header.topbar, no
// layout, `querySelector("header.topbar")` finds nothing. These two
// helpers move the live bar in and out of that template, so the
// toggle still needs NO reload and NO extra request:
//   restoreTopbar: move the bar out of the template to the front of
//     .shell-main (a no-op when a live bar already exists).
//   stashTopbar: move the live bar back into the template (creating
//     the template when the server rendered TOP mode and there is
//     none yet), so a later switch back can restore it.
// The #nav-toggle button is the one node that must ALSO move: the
// server renders a live toggle only in the nav that is visible, so
// a live switch to left would strand the sidebar without one (the
// bar takes its toggle into the template with it), and a switch to
// top would leave two live toggles with one id. `ensureSidebarToggle`
// creates the sidebar's toggle (same classes / icon / titles) when
// it is missing; the top switch removes the sidebar's copy, since
// the restored bar brings its own.
// ------------------------------------------------------------------

function topbarTemplateEl(): HTMLTemplateElement | null {
  return document.getElementById("topbar-template") as HTMLTemplateElement | null;
}

function restoreTopbar() {
  if (document.querySelector("header.topbar")) return;
  const tpl = topbarTemplateEl();
  const bar = tpl?.content.querySelector("header.topbar") as HTMLElement | null;
  const main = document.querySelector(".shell-main");
  if (!bar || !main) return;
  main.insertBefore(bar, main.firstChild);
  // The server keeps the top bar inside an inert <template> while
  // left-nav mode is active. htmx does not bind hx-get handlers in
  // template.content, so process the restored bar now, then attach
  // the pencil propagation guards AFTER htmx has bound its handlers.
  processHtmx(bar);
  guardNavEditButtons(bar);
}

function stashTopbar() {
  const bar = document.querySelector("header.topbar") as HTMLElement | null;
  if (!bar) return;
  let tpl = topbarTemplateEl();
  if (!tpl) {
    tpl = document.createElement("template");
    tpl.id = "topbar-template";
    document.querySelector(".shell")?.appendChild(tpl);
  }
  tpl.content.appendChild(bar);
}

function ensureSidebarToggle() {
  const head = document.querySelector("#sidebar .side-head");
  if (!head || head.querySelector("#nav-toggle")) return;
  const btn = document.createElement("button");
  // v0.0.9 §1: same labelled-row shape layout.rs serves — the
  // `side-toggle` class makes it a full-width "Toggle navbar" row
  // in the expanded sidebar (and the 40px icon box on the rail);
  // the span is a .side-label, so the rail's label-hiding rules
  // cover it with no extra code.
  btn.className = "icon-btn side-toggle";
  btn.id = "nav-toggle";
  btn.type = "button";
  btn.setAttribute("title", "Switch to top bar");
  btn.setAttribute("aria-label", "Switch to top bar");
  btn.innerHTML = '<svg class="ic" aria-hidden="true"><use href="/static/icons.svg#layout-dashboard"/></svg><span class="side-label">Toggle navbar</span>';
  head.insertBefore(btn, head.querySelector(".side-collapse"));
}

// ------------------------------------------------------------------
// Expandable search (v0.0.4 §5, top mode only; v0.0.7 §2 — HOME
// SEARCH OPEN BY DEFAULT).
//
// State lives on the top-bar slot: `.search-expandable` (JS is
// present — without it the button stays hidden and the input is
// always visible) + `.search-collapsed` / `.search-expanded`. The
// slot keeps its flex share while collapsed, so Manage / Login never
// shift.
//   default: OPEN on the home page (the served markup already says
//     so — layout.rs serves `.search-expanded` on the slot and
//     `search-expanded` on <body> — so there is no flash and no
//     JS fix-up on load); collapsed everywhere else there is a
//     search, and only with text/focus (the v0.0.6 rule).
//   expand: the magnifier button (a toggle now), or `/` / Ctrl+K.
//   collapse: the magnifier toggle, Esc with an empty input, or
//     blur with an empty input. A deliberate collapse stands for
//     the page session (`searchUserCollapsed`) — syncing the state
//     (load, mode switch) never re-opens it behind the user's back.
// Esc with TEXT keeps search.ts's contract (v3.5 §6): Esc only
// closes the results list, the text stays — clearing is the native
// ✕ button's job, so a second Esc does not collapse either; clear
// the text first, then Esc (or just click away).
// In LEFT mode the slot is inert (inside the template) and the
// search is the hero input in <main> — a full-width input, never
// a collapsible pill — so none of this applies there.
// ------------------------------------------------------------------

function topSearchSlot(): HTMLElement | null {
  return document.getElementById("topbar-search-slot") as HTMLElement | null;
}

function setSearchExpanded(expand: boolean, focusInput = false) {
  const slot = topSearchSlot();
  const input = searchInput();
  if (!slot || !input) return;
  if (!document.body.classList.contains("nav-top")) return;
  slot.classList.add("search-expandable");
  slot.classList.toggle("search-collapsed", !expand);
  slot.classList.toggle("search-expanded", expand);
  // v0.0.6 §1 (v0.0.10 §1: state marker only): the body class
  // records the pill's state — it used to ALSO collapse the
  // top-nav app labels to icon-only while the pill was open,
  // which iconized the home page's nav even when everything fit.
  // Labels are fit-driven now (see the checkTopNavFit call
  // below, which this state change feeds).
  document.body.classList.toggle("search-expanded", expand);
  if (expand && focusInput) input.focus();
  // v0.0.7 §4: expanding / collapsing the pill changes how much
  // room the nav has — re-measure the fit (labels may come back,
  // or stop fitting, either way).
  checkTopNavFit();
}

// v0.0.7 §2 — HOME SEARCH OPEN BY DEFAULT: the user can collapse
// the home search (Esc / blur / magnifier toggle below), and that
// choice stands for the page session — `syncSearchExpandState`
// must not re-open it on the next sync. Set ONLY by those three
// deliberate-collapse sites, never by `setSearchExpanded` itself
// (a programmatic sync is not a user choice).
let searchUserCollapsed = false;

function isHomeSearch(): boolean {
  // The #search-index script is rendered only on the home page
  // (layout.rs: `search_index: Some`), so its presence is the home
  // signal — no new marker needed.
  return !!document.getElementById("search-index");
}

function syncSearchExpandState() {
  const slot = topSearchSlot();
  if (!slot) return;
  if (!document.body.classList.contains("nav-top")) {
    slot.classList.remove("search-expandable", "search-collapsed", "search-expanded");
    document.body.classList.remove("search-expanded");
    return;
  }
  const input = searchInput();
  // Home in top mode: OPEN unless the user collapsed it — the
  // served `.search-expanded` is the default, this only confirms
  // it (and keeps a restored `eu_last_query` visible: search.ts
  // restores it into the input before this deferred bundle runs).
  // Any other page with a search starts expanded only with text or
  // focus (the v0.0.6 rule — in practice only home has a search).
  const open = !searchUserCollapsed && (isHomeSearch() || (!!input && (input.value !== "" || document.activeElement === input)));
  setSearchExpanded(open);
}

// v0.0.12 §1 — autofocus the home search on page load, in BOTH
// nav modes (Lock's request): the home page IS the search page,
// so the box takes focus as soon as the page is usable — no
// first click needed. It runs here, at the very end of init,
// because every earlier step can still move #search-wrap
// (placeSearchWrap / applyNavPosition), and moving a focused
// element drops its focus; after init nothing moves it again
// unprompted. search.ts (inlined, runs before this bundle) has
// already restored the saved query (eu_last_query) into the box
// and re-rendered its results, so the dropdown is ready too —
// and a restored query is FULLY SELECTED, so the next keystroke
// replaces it instead of appending (the F5-and-retype flow).
// An empty box is simply focused, caret ready. This also
// covers logging in: the login form (page or modal) lands back
// on "/" with a fresh page load, so an admin signing in arrives
// with the search focused like everyone else. Non-home pages
// have no #search-index and are never autofocused.
function autofocusHomeSearch() {
  if (!isHomeSearch()) return;
  const q = searchInput();
  if (!q) return;
  // Top mode: the pill must be open to hold focus. On the home
  // page syncSearchExpandState has just opened it (the served
  // default), so this is a no-op safeguard, not a behaviour.
  const slot = topSearchSlot();
  if (slot?.classList.contains("search-collapsed")) setSearchExpanded(true);
  q.focus();
  if (q.value) q.select();
}

function initExpandableSearch() {
  // Delegated: the top bar can be restored from its template after
  // load, so the button may not exist yet when this runs.
  // v0.0.7 §2 — the magnifier is a TOGGLE now, not expand-only:
  // the home search starts open, so the button stays visible while
  // expanded (app.css no longer hides it) and a click collapses.
  // Collapsing is unconditional — even with text in the box, a
  // deliberate click is not an accidental Esc (Esc with text still
  // only closes the results list, v3.5 §6); the query stays in the
  // input and comes back on the next expand. Clicking while
  // collapsed expands AND focuses, as before.
  document.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (!t.closest("#search-expand-btn")) return;
    const slot = topSearchSlot();
    if (slot?.classList.contains("search-expanded")) {
      searchUserCollapsed = true;
      setSearchExpanded(false);
    } else {
      setSearchExpanded(true, true);
    }
  });
  // `/` / Ctrl+K must expand AND focus in the SAME handler, in the
  // same task: search.ts's own keydown listener registered first
  // (its script is inlined, this bundle is deferred) and runs in
  // the bubble phase, so a capture-phase listener on document runs
  // first — but expanding in capture and leaving the focus to the
  // bubble handler is exactly the v0.0.5 bug Lock reported (first
  // `/` expanded without focusing, only the second one focused):
  // the input is still `visibility: hidden` until the class change
  // paints, and a focus call in that window silently fails in a
  // real browser. Focusing here, synchronously, right after the
  // expand — plus the instant `visibility 0s` transition in
  // app.css — makes ONE keypress expand and focus, cold or warm.
  // search.ts's bubble handler then focuses the already-focused
  // input again, which is a harmless no-op. The guards mirror
  // search.ts exactly — never while typing in a field, never
  // while a dialog is open, never with other modifiers.
  document.addEventListener("keydown", (ev) => {
    if (!document.body.classList.contains("nav-top")) return;
    const slot = topSearchSlot();
    if (!slot || !slot.classList.contains("search-collapsed")) return;
    const a = document.activeElement as HTMLElement | null;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    if (document.querySelector("dialog[open]")) return;
    const slash = ev.key === "/" && !ev.ctrlKey && !ev.metaKey && !ev.altKey;
    const ctrlK = (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k";
    if (slash || ctrlK) setSearchExpanded(true, true);
  }, true);
  // Esc on the input (bubble: search.ts's own input handler runs
  // first and closes the list) and blur-when-empty collapse.
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    const t = ev.target as HTMLElement | null;
    if (!t || t.id !== "q") return;
    const input = t as HTMLInputElement;
    if (input.value === "" && document.body.classList.contains("nav-top")) {
      searchUserCollapsed = true;
      setSearchExpanded(false);
      input.blur();
    }
  });
  document.addEventListener("focusout", (ev) => {
    const t = ev.target as HTMLElement | null;
    if (!t || t.id !== "q") return;
    // Give the newly-focused element a beat to land: clicking a
    // result moves focus inside #search-wrap, and collapsing first
    // would hide the list under the click.
    window.setTimeout(() => {
      const input = searchInput();
      const wrap = searchWrap();
      if (!input || !wrap) return;
      if (input.value !== "") return;
      if (wrap.contains(document.activeElement)) return;
      if (document.body.classList.contains("nav-top")) {
        searchUserCollapsed = true;
        setSearchExpanded(false);
      }
    }, 120);
  });
  syncSearchExpandState();
}

// ------------------------------------------------------------------
// Fit-based icon-only top nav (v0.0.7 §4).
//
// The viewport rule (861–1100px, app.css) is not enough: the Manage
// page, logged in, has MORE items in the same width (Manage link,
// user chip), so the bar overflows at widths where the home page
// still fits. So measure the real thing: when the nav group's
// content is wider than its visible box (`nav.topnav.scrollWidth >
// clientWidth`) the app + dropdown labels hide
// (`body.topnav-fit-icons`, the same selectors as the viewport rule)
// and the bar stays one row; when they fit again the labels return.
//   * Measured with the labels SHOWN (the class is removed first):
//     otherwise a fitted bar would measure "fits" with hidden labels
//     and flap the class off and on at every check.
//   * Below 860px the whole nav hides behind the Menu button, whose
//     overlay panel must keep its labels — so the class never
//     applies there (and a stale one is removed), whatever the
//     measurement says.
//   * The bar itself never overflows: it is `flex-wrap: nowrap`
//     (app.css, v0.0.4 §3) and the nav groups scroll internally, so
//     the bar's own scrollWidth would never tell us anything — the
//     nav group is the element that overflows.
// Checked on load, on the debounced window resize (same timer as
// placeSearchWrap), after every search expand/collapse (the pill
// takes / gives room), and after a nav-mode switch; a
// ResizeObserver on the live nav catches anything else that changes
// its width.
// ------------------------------------------------------------------

let topNavFitObserver: ResizeObserver | null = null;
let topNavFitTimer = 0;

function checkTopNavFit() {
  const body = document.body;
  // Below 860px (or not in top mode) the Menu button owns the nav:
  // never icon-only there, and drop a stale class.
  if (!body.classList.contains("nav-top") || window.innerWidth <= 860) {
    body.classList.remove("topnav-fit-icons", "topnav-fit-search", "topnav-fit-chip");
    return;
  }
  const nav = document.querySelector("nav.topnav") as HTMLElement | null;
  if (!nav) {
    body.classList.remove("topnav-fit-icons", "topnav-fit-search", "topnav-fit-chip");
    return;
  }
  // Measure with the labels shown, so the answer is stable across
  // repeated checks (see the header comment). The 1px tolerance is
  // for sub-pixel rounding, not for real overflow.
  // v0.0.9 §3: the measurement counts the apps strip's
  // own scrollWidth. While the strip was a nested scroll container
  // (pre-v0.0.9 CSS) its overflow was CONTAINED — nav.scrollWidth
  // only ever saw the strip's shrunken box, so this check never
  // fired and the strip clipped apps invisibly instead of the bar
  // going icon-only (Lock's Manage photo: full text labels at a
  // width where they no longer fit). The CSS half of the fix
  // makes the strip overflow visible so its width propagates;
  // this half keeps the check honest even if a future rule turns
  // the strip back into a scroll container: needed width = the
  // nav's box with the strip counted at its full content width.
  // v0.0.11 §2: the response is STAGED, not all-or-nothing.
  // Stage 1 narrows the search slot, stage 2 collapses the user
  // chip to its avatar, and only then do the labels drop
  // (topnav-fit-icons). Each stage is applied and RE-MEASURED
  // before the next is added (reading clientWidth after a class
  // change forces the layout that makes the new measurement
  // real), and every check starts from a clean slate, so the
  // outcome is deterministic and cannot flap.
  const overflows = (): boolean => {
    let needed = nav.scrollWidth;
    const apps = nav.querySelector(".topnav-apps") as HTMLElement | null;
    if (apps && apps.clientWidth > 0 && apps.scrollWidth > apps.clientWidth) {
      needed = Math.max(needed, nav.clientWidth - apps.clientWidth + apps.scrollWidth);
    }
    return needed > nav.clientWidth + 1;
  };
  body.classList.remove("topnav-fit-icons", "topnav-fit-search", "topnav-fit-chip");
  if (!overflows()) return;
  body.classList.add("topnav-fit-search");
  if (!overflows()) return;
  body.classList.add("topnav-fit-chip");
  if (!overflows()) return;
  body.classList.add("topnav-fit-icons");
}

function initTopNavFit() {
  // (Re-)attach the observer to the live nav: the bar can be
  // restored from its template after a mode switch, and the observer
  // follows the node, not the selector — so re-attach after
  // applyNavPosition (disconnect + observe the same node again is a
  // no-op when nothing changed). No ResizeObserver (jsdom / old
  // browsers): the load / resize / toggle checks still cover it.
  // Ends with a check, so every call site gets the measurement too.
  if (typeof ResizeObserver !== "undefined") {
    topNavFitObserver?.disconnect();
    topNavFitObserver = null;
    if (document.body.classList.contains("nav-top")) {
      const nav = document.querySelector("nav.topnav") as HTMLElement | null;
      if (nav) {
        topNavFitObserver = new ResizeObserver(() => {
          window.clearTimeout(topNavFitTimer);
          topNavFitTimer = window.setTimeout(checkTopNavFit, 100);
        });
        topNavFitObserver.observe(nav);
      }
    }
  }
  checkTopNavFit();
}

// ------------------------------------------------------------------
// Navigation position (v0.0.3 §3, §8a; v0.0.4 §1 — full left move).
//
// The server renders the default from SiteConfig.navbar_position as
// the body class (nav-top / nav-left). The sidebar is always live in
// the DOM; the TOP BAR is live only in top mode — in left mode it
// rides in <template id="topbar-template"> and `restoreTopbar` /
// `stashTopbar` above move it in and out, so switching is still a
// class swap + node move, not a reload. The per-browser choice lives
// in localStorage under `ad4_nav_position` ("top" | "left"): when
// present it wins for THIS browser (applied here, at script start —
// the earliest this deferred bundle can run); when absent, the
// server default (the body class the server rendered) wins.
// The Manage radio cards (§8a) call applyNavPosition too, and save
// the server default with the same click (fetch POST, no reload).
// ------------------------------------------------------------------
const NAV_KEY = "ad4_nav_position";
type NavPosition = "top" | "left";

function navPositionFromBody(): NavPosition {
  return document.body.classList.contains("nav-left") ? "left" : "top";
}

function storedNavPosition(): NavPosition | null {
  const v = localStorage.getItem(NAV_KEY);
  return v === "top" || v === "left" ? v : null;
}

function applyNavPosition(pos: NavPosition, save = true) {
  // Order matters: restoring the bar first gives placeSearchWrap a
  // live slot to move the search into; stashing last moves the bar
  // (without the search — already moved out) into the template.
  if (pos === "top") {
    restoreTopbar();
    document.querySelector("#sidebar #nav-toggle")?.remove();
  }
  document.body.classList.toggle("nav-top", pos === "top");
  document.body.classList.toggle("nav-left", pos === "left");
  if (save) {
    try { localStorage.setItem(NAV_KEY, pos); } catch { /* private mode: the server default still applies */ }
  }
  // The collapse only exists in nav-left mode: restoring it in top
  // mode would put the sidebar-collapsed class on a shell whose
  // sidebar is hidden, and the collapsed grid rule would squeeze
  // the single-column shell.
  document.body.classList.toggle(
    "sidebar-collapsed",
    pos === "left" && localStorage.getItem("eu_sidebar_collapsed") === "1",
  );
  // A flyout is positioned against its row at open time — a mode
  // switch moves every row, so open panels would drift.
  closeAllFlyouts();
  if (pos === "left") {
    placeSearchWrap("left");
    stashTopbar();
    ensureSidebarToggle();
  } else {
    placeSearchWrap("top");
  }
  // v0.0.4 §4: the toggle names the mode it switches TO.
  const btn = $("#nav-toggle");
  const label = pos === "top" ? "Switch to left sidebar" : "Switch to top bar";
  btn?.setAttribute("title", label);
  btn?.setAttribute("aria-label", label);
  // Keep the Manage radio cards (when present) in sync with the
  // live position, so the card highlight never disagrees with the bar.
  $$('input[type="radio"][name="navbar_position"]').forEach((r) => {
    (r as HTMLInputElement).checked = (r as HTMLInputElement).value === pos;
  });
  syncSearchExpandState();
  // v0.0.7 §4: the bar may have been restored from its template
  // (new live nav to observe) and the search state just changed —
  // re-measure the fit (initTopNavFit ends with a check).
  initTopNavFit();
}

// Nav-toggle button (#nav-toggle — in the top bar in top mode, in
// the sidebar head in left mode, layout.rs; visible in both modes,
// before login too) and the narrow-width Menu button
// (#topnav-menu-btn, v0.0.3 §4). Delegated, so they work on every
// page without per-page wiring. applyNavPosition restores / stashes
// the top bar as needed, so the toggle never reloads.
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  const navBtn = t.closest("#nav-toggle") as HTMLElement | null;
  if (navBtn) {
    const next: NavPosition = navPositionFromBody() === "top" ? "left" : "top";
    applyNavPosition(next);
    // v0.0.6 §12: the toggle is SILENT — no "Navigation: Left /
    // Top" toast. Switching modes is a deliberate click, not news.
    return;
  }
  const menuBtn = t.closest("#topnav-menu-btn") as HTMLElement | null;
  if (menuBtn) {
    const open = document.body.classList.toggle("topnav-menu-open");
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    return;
  }
  // Tapping anywhere outside the open narrow menu closes it (the
  // flyout outside-click handler below only knows about flyouts).
  if (document.body.classList.contains("topnav-menu-open") && !t.closest(".topbar")) {
    document.body.classList.remove("topnav-menu-open");
    $("#topnav-menu-btn")?.setAttribute("aria-expanded", "false");
  }
});

// Manage radio cards (v0.0.3 §8a): picking a card applies the mode
// immediately AND saves the server default (POST /admin/site, the
// same form the cards live in — sent with fetch so there is no
// reload). A failed save is reported instead of silently leaving
// the browser and the server disagreeing.
document.addEventListener("change", (e) => {
  const box = e.target as HTMLInputElement;
  if (!box.matches('input[type="radio"][name="navbar_position"]')) return;
  const pos = box.value === "left" ? "left" : "top";
  applyNavPosition(pos);
  const form = box.closest("form");
  if (!form) return;
  // v0.0.11 §1: urlencoded, not FormData — a multipart body is
  // rejected 415 by the server's form extractor (see manage.ts
  // submitManageForm for the full story).
  const params = new URLSearchParams();
  new FormData(form).forEach((value, key) => {
    if (typeof value === "string") params.append(key, value);
  });
  fetch(form.action, { method: "POST", body: params })
    .then((r) => {
      if (!r.ok) throw new Error(`save failed (${r.status})`);
      // v0.0.6 §12: the radio-card nav switch is SILENT too — no
      // "Navigation: Top / Left" toast on success. A failed save
      // still reports itself (below), because the browser and the
      // server would otherwise disagree in silence.
      // v0.0.7 §6b: the 5s flash IS the confirmation instead — the
      // Site settings section (which holds the radio cards) flashes
      // once the server has the new default. The #nav-toggle click
      // gets no flash: it only switches THIS browser (localStorage),
      // it changes no server setting, and the layout change itself
      // is the feedback.
      flashChanged(document.getElementById("manage-site"), {
        key: "section:manage-site",
      });
    })
    .catch(() => toast("Navigation switched in this browser, but the server setting did not save — try again."));
});

/** Drag the sidebar's right edge to choose a width. */
function initSidebarResizer() {
  const sidebar = document.querySelector("#sidebar.sidebar") as HTMLElement | null;
  const handle = sidebar?.querySelector(".sidebar-resizer") as HTMLElement | null;
  if (!sidebar || !handle) return;
  const saved = Number(localStorage.getItem("eu_sidebar_width"));
  if (Number.isFinite(saved) && saved >= 180 && saved <= 440) {
    document.body.style.setProperty("--sidebar-width", `${saved}px`);
  }
  let startX = 0;
  let startWidth = 220;
  handle.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || document.body.classList.contains("sidebar-collapsed")) return;
    startX = ev.clientX;
    startWidth = sidebar.getBoundingClientRect().width;
    handle.setPointerCapture(ev.pointerId);
    document.body.classList.add("sidebar-resizing");
    ev.preventDefault();
  });
  handle.addEventListener("pointermove", (ev) => {
    if (!handle.hasPointerCapture(ev.pointerId)) return;
    const width = Math.max(180, Math.min(440, Math.round(startWidth + ev.clientX - startX)));
    document.body.style.setProperty("--sidebar-width", `${width}px`);
    localStorage.setItem("eu_sidebar_width", String(width));
  });
  const stop = (ev: PointerEvent) => {
    if (handle.hasPointerCapture(ev.pointerId)) handle.releasePointerCapture(ev.pointerId);
    document.body.classList.remove("sidebar-resizing");
  };
  handle.addEventListener("pointerup", stop);
  handle.addEventListener("pointercancel", stop);
}

// ------------------------------------------------------------------
// Init
// ------------------------------------------------------------------

syncTheme();
initSidebarResizer();
// Per-browser nav choice wins over the server default (see above):
// apply it at script start, before anything positions itself
// against the nav (flyouts, the Manage nav spy).
{
  const stored = storedNavPosition();
  if (stored && stored !== navPositionFromBody()) applyNavPosition(stored, false);
}
// v0.0.27 §17a — the v0.0.9 fix is BACK (bug present again). The
// toggle still SAVES eu_sidebar_collapsed on click, and
// applyNavPosition restores it — but init only calls
// applyNavPosition when a STORED nav choice differs from the
// server default, so a left-default install (no stored choice)
// never restores the collapse on load: the rail silently
// re-expands on every navigation, exactly the v0.0.9 bug. Restore
// it here unconditionally whenever the effective mode is left
// (same condition applyNavPosition uses, so the two agree).
if (navPositionFromBody() === "left") {
  document.body.classList.toggle("sidebar-collapsed", localStorage.getItem("eu_sidebar_collapsed") === "1");
}
$("#theme-picker")?.removeAttribute("onchange"); // the picker form has an inline onchange (no-JS fallback: submit the form); with app.ts running, the change listener applies the theme via fetch instead.
updateThemePickerLabel();
// Coordination contract with CopyPasta (see the keydown guard
// above): mark this page so the global handler knows it is on
// CopyPasta even if copypasta.ts has not run yet. Only CopyPasta
// gets a marker — no other page needs one.
if (window.location.pathname === "/copypasta") document.body.dataset.page = "copypasta";
if (loggedIn()) document.body.classList.add("can-drag");

// A flyout is positioned against its row at open time, so it must
// close (not drift) when the sidebar scrolls under it or the
// viewport changes size (v3.3 §1).
$(".side-nav")?.addEventListener("scroll", () => closeAllFlyouts(), { passive: true });
window.addEventListener("resize", () => closeAllFlyouts());

// Tag every dialog title on load (the #modal one is tagged on swap).
DIALOG_IDS.forEach((id) => {
  const dlg = dialog(id);
  if (dlg) tagModalTitle(dlg);
});

initPanelDrag();
initBoardDrag();
// v0.0.36 §9 — restore an anonymous visitor's saved board view
// (single-line / per-page / sort) from localStorage; logged-in
// users get their server prefs from the render instead.
void restoreBoardViewPrefs();
initWidgetDrag();
initIconPicker();
initExpandableSearch();
// Place the search box in its live home for the current mode
// (hero in <main> in left mode, top-bar slot in top mode), and
// re-place it on a debounced resize (a live mode switch after a
// resize still re-places; the left-mode home no longer depends on
// width — see placeSearchWrap).
placeSearchWrap(navPositionFromBody());
initTopNavFit();
// v0.0.12 §1: LAST step of init — focus the home search (see
// autofocusHomeSearch). Nothing after this moves #search-wrap.
autofocusHomeSearch();
// v0.0.29 §3: AFTER the search focus — a denied-app landing
// (`?denied=…`) toasts and, for anonymous viewers, opens the
// login modal, which must win the focus (see handleDeniedRedirect).
handleDeniedRedirect();
initPendingUndos();
let searchResizeTimer = 0;
window.addEventListener("resize", () => {
  window.clearTimeout(searchResizeTimer);
  searchResizeTimer = window.setTimeout(() => {
    placeSearchWrap(navPositionFromBody());
    // v0.0.7 §4: the nav's share of the bar changed — re-measure
    // the fit on the same debounce as the search re-placement.
    checkTopNavFit();
  }, 150);
});

// The editor is its own bundle (editor.js), loaded on demand and
// cached in `editorLoad`. It registers window.EUEditor = { mount }.
let editorLoad: Promise<{ mount(el: HTMLElement): void }> | null = null;
function loadEditor() {
  if (editorLoad) return editorLoad;
  editorLoad = new Promise((resolve, reject) => {
    if (window.EUEditor) return resolve(window.EUEditor);
    const version = (document.querySelector("meta[name='eu-version']") as HTMLMetaElement | null)?.content || "1";
    const s = document.createElement("script");
    s.src = `/static/editor.js?v=${version}`;
    s.onload = () => (window.EUEditor ? resolve(window.EUEditor) : reject(new Error("editor missing")));
    s.onerror = () => reject(new Error("could not load editor"));
    document.head.append(s);
  });
  return editorLoad;
}

function mountEditors(root: ParentNode = document) {
  $$(".editor[data-editor]", root).forEach((el) => {
    if ((el as HTMLElement).dataset.mounted) return;
    (el as HTMLElement).dataset.mounted = "1";
    loadEditor().then((m) => m.mount(el as HTMLElement)).catch(() => {
      el.textContent = "Editor failed to load — you can still type in the box below.";
    });
  });
}

mountEditors();

export {};



// v0.0.22: persist left-sidebar scroll position + which <details>
// trees are open (Bookmarks / Administrative / My Bookmarks).
(function initSidebarMemory() {
  const side = document.querySelector(".sidebar, #sidebar, nav.side") as HTMLElement | null
    || document.querySelector("aside.sidebar") as HTMLElement | null
    || document.querySelector("[data-sidebar]") as HTMLElement | null;
  // The scrollable nav body is usually .side-nav or .sidebar-nav
  const scroller = (document.querySelector(".side-nav, .sidebar-nav, .side-scroll, .sidebar .nav") as HTMLElement | null)
    || side;
  if (!scroller) return;
  const SCROLL_KEY = "eu_sidebar_scroll";
  const OPEN_KEY = "eu_sidebar_open";
  try {
    const y = Number(localStorage.getItem(SCROLL_KEY) || "0");
    if (y > 0) scroller.scrollTop = y;
  } catch { /* ignore */ }
  try {
    // v0.0.27 §17b — EXACT restore, not open-only. The old code
    // only ever SET open = true, so a tree the user had collapsed
    // re-opened on every load: the server renders Bookmarks and
    // Administrative open by default, and nothing ever closed
    // them. When a stored value EXISTS — even "[]" (everything
    // collapsed) — it is the user's last state and wins exactly;
    // when there is none (first visit) the server defaults stand.
    // The toggle listener below already persists the full open
    // set on every toggle, so this only changes the read side.
    const raw = localStorage.getItem(OPEN_KEY);
    if (raw !== null) {
      const open = JSON.parse(raw) as string[];
      document.querySelectorAll(".sidebar details, .side-nav details").forEach((d) => {
        const det = d as HTMLDetailsElement;
        const id = det.getAttribute("data-tree-id") || det.id;
        const label = (det.querySelector("summary")?.textContent || "").trim();
        det.open = (id !== "" && open.includes(id)) || open.includes(label);
      });
    }
    // v0.0.34 §7 — the Administrative tree starts CLOSED. The
    // server still renders it `open` (layout.rs, not this file's
    // to change), and a stored open set from before this version
    // still lists "admin" — because it was open by default, not
    // because the user opened it. So the default is enforced
    // here, on every load, UNLESS the user has explicitly opened
    // the tree themselves since (a click on its summary header
    // records `eu_sidebar_admin_choice` — see the listener
    // below). A programmatic close never records the choice:
    // the flag is set on the summary CLICK, not on the toggle
    // event, so this close cannot mark itself "explicit". The
    // Bookmarks tree is untouched — it stays open by default
    // (v0.0.6 §10), and a stored set still governs it exactly.
    // The close fires a toggle event, which persists the closed
    // state — the next load then restores it closed even without
    // this block.
    let adminExplicit = false;
    try {
      adminExplicit = localStorage.getItem("eu_sidebar_admin_choice") === "1";
    } catch { /* ignore */ }
    if (!adminExplicit) {
      document.querySelectorAll(".sidebar details, .side-nav details").forEach((d) => {
        const det = d as HTMLDetailsElement;
        if ((det.getAttribute("data-tree-id") || det.id) === "admin") det.open = false;
      });
    }
  } catch { /* ignore */ }
  let t: number | undefined;
  scroller.addEventListener("scroll", () => {
    window.clearTimeout(t);
    t = window.setTimeout(() => {
      // v0.0.28: while the DESKTOP rail is collapsed, the clamp
      // has shrunk scrollTop toward 0 — do not let this writer
      // overwrite the expanded scroll saved at collapse time with
      // the clamped value (the toggle handler's capture would be
      // useless on a reload-then-un-collapse otherwise). Mobile
      // is exempt: the collapse class changes nothing there (the
      // 64px rail is permanent), so its scroll is real and still
      // persists.
      if (document.body.classList.contains("sidebar-collapsed")
        && window.matchMedia("(min-width: 861px)").matches) return;
      try { localStorage.setItem(SCROLL_KEY, String(scroller.scrollTop)); } catch { /* ignore */ }
    }, 80);
  }, { passive: true });
  document.querySelectorAll(".sidebar details, .side-nav details").forEach((d) => {
    // v0.0.34 §7: a CLICK on the Administrative tree's summary
    // is the user choosing its state — record it, so the
    // closed-by-default rule above stops overriding them. (A
    // toggle event would also fire for the programmatic close
    // above, so the choice is deliberately NOT recorded there.)
    if ((d as HTMLDetailsElement).getAttribute("data-tree-id") === "admin") {
      d.querySelector("summary")?.addEventListener("click", () => {
        try {
          localStorage.setItem("eu_sidebar_admin_choice", "1");
        } catch { /* ignore */ }
      });
    }
    d.addEventListener("toggle", () => {
      const open: string[] = [];
      document.querySelectorAll(".sidebar details, .side-nav details").forEach((x) => {
        const det = x as HTMLDetailsElement;
        if (!det.open) return;
        const id = det.getAttribute("data-tree-id") || det.id;
        if (id) open.push(id);
        const label = (det.querySelector("summary")?.textContent || "").trim();
        if (label) open.push(label);
      });
      try { localStorage.setItem(OPEN_KEY, JSON.stringify(open)); } catch { /* ignore */ }
    });
  });
})();



