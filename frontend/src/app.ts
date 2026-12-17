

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
import { t } from "./i18n";
import { highlight } from "./highlight";

/** v0.0.44 (Overhaul A) — the built-in scale is CSS `zoom`
 *  on <html> (app.css; 80% in v0.0.44, 90% since v0.0.45).
 *  Chromium splits the coordinate spaces
 *  under CSS zoom: getBoundingClientRect() and pointer
 *  coordinates are POST-zoom (visual) px, while style.left /
 *  top / width writes are PRE-zoom (layout) px, and offsetWidth
 *  is layout too. (Browser zoom — what Figa tested — unifies
 *  the spaces; the CSS property does not.) Every rect→style
 *  conversion must therefore divide by the zoom. UI_ZOOM is
 *  PROBED, not hard-coded: on an engine without CSS `zoom`
 *  (the @supports font-size fallback in app.css) the spaces
 *  stay equal and the probe returns 1, making toLayoutPx a
 *  no-op there. Keep app.css's `html { zoom: 0.9 }` the single
 *  source of the factor itself. */
export const UI_ZOOM = (() => {
  try {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;width:100px;height:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    const z = probe.getBoundingClientRect().width / 100;
    probe.remove();
    return z > 0.2 && z < 5 ? z : 1;
  } catch {
    return 1;
  }
})();
/** Convert a visual (rect/pointer) px value to a layout (style) px value. */
export const toLayoutPx = (visual: number) => visual / UI_ZOOM;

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
    /** v0.0.78 (item 6): the non-standard-URL classifier
     *  (twin of model::is_nonstandard_url), exposed for the
     *  v078-items harness. */
    Ad4IsNonStandardUrl?: (raw: string) => boolean;
    /** v0.0.30 §undo-delete — the ONE undo toast (see Ad4Undo
     *  below). `show` offers Undo for one trash token; `fromResponse`
     *  reads the undo token/label off a delete response's headers
     *  and shows the toast when one is there (null when the
     *  response carried none — a delete the server could not stash).
     *  Page scripts (kanban.ts, copypasta.ts, remoteshell.ts) call
     *  it guarded, the same way they call Ad4Toast. */
    Ad4Undo?: {
      show(token: string, label: string, expiresAt?: number, opts?: UndoOpts): void;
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
/** v0.0.51 (item 5): host #toasts inside the topmost open
 *  modal dialog, so a toast raised from inside a modal (the
 *  Tag Editor's undo toast) paints and clicks ABOVE that
 *  dialog instead of under its backdrop. A modal dialog
 *  makes everything outside it inert, so a body-level toast
 *  is unclickable while any modal is open; as a dialog
 *  child it joins the dialog's top-layer subtree. The
 *  container is position:fixed, so its corner spot is the
 *  same wherever it is hosted. When the host dialog closes
 *  the container moves back to <body> (a toast inside a
 *  closed dialog would be display:none). */
function raiseToasts(): void {
  const box = document.getElementById("toasts");
  if (!box) return;
  const open = document.querySelectorAll<HTMLDialogElement>("dialog[open]");
  const host: HTMLElement = open.length ? open[open.length - 1] : document.body;
  if (box.parentElement !== host) host.appendChild(box);
}
document.addEventListener("close", (e) => {
  const box = document.getElementById("toasts");
  if (box && e.target instanceof HTMLDialogElement && box.parentElement === e.target) {
    document.body.appendChild(box);
    raiseToasts();
  }
}, true);

function toast(message: string, type?: "success" | "error") {
  const box = document.getElementById("toasts");
  const t = document.createElement("div");
  t.className = `toast${type === "error" ? " error" : type === "success" ? " ok" : ""}`;
  t.textContent = message;
  (box ?? document.body).appendChild(t);
  raiseToasts();
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 400); }, 2600);
}

// ------------------------------------------------------------------
// v0.0.78 (item 6): non-standard URL clicks. A stored URL may
// be malformed on purpose (the JSON is the admin's notes and
// saving one has always been allowed) — clicking it still
// tries to open it exactly as before, and ADDITIONALLY raises
// a copyable toast naming the URL text (and the item's
// comments/description when it has one), so the text can be
// selected and copied by hand. The toast does not
// auto-expire (the plain toast's 2.6 s is too short to copy
// from); it stays until its × is clicked, and a new one
// replaces the old so they never stack up.
//
// Which anchors: server-rendered rows stamp
// data-nonstandard-url (+ data-nonstandard-comments) only
// when the server classifier (model::is_nonstandard_url)
// flags the stored URL — navbar/flyout/top-nav, ButtonBoard
// tiles, Links, My Bookmarks — so normal rows carry no extra
// bytes. Rows built in the browser (search results, the
// ButtonBoard folder modal) stamp data-node-url /
// data-node-comments and are classified here by the twin
// below. Iframe-mode items are not stamped: their click
// goes to the /open/{id} frame view, not the stored URL.
//
// Same-tab items: a plain same-tab click would navigate
// away and take the toast with it, so for a non-standard
// URL only, the attempt is opened in a NEW tab instead and
// this page (with the toast) stays. New-tab items
// (target=_blank, Ctrl/Cmd/middle click) are untouched —
// the browser opens its tab and the toast shows here.
// javascript:/data:/vbscript: are never attempted at all:
// only the toast shows.
// ------------------------------------------------------------------

/** The TypeScript twin of model::is_nonstandard_url — keep
 *  the two agreeing case for case (the v078-items harness
 *  clicks the same shapes through both). Standard: known
 *  schemes with a real host, mailto:/tel:, //host,
 *  site-relative paths, and the no-scheme short-hostname
 *  forms (`cp/`, `wiki`, `ubuntu.com`, `host:8080/path`). */
function isNonStandardUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (/[\s\u0000-\u001f\u007f\\<>"]/.test(s)) return true;
  const validAuthority = (authority: string): boolean => {
    const hostPort = authority.split("@").pop() ?? "";
    if (!hostPort) return false;
    let host = hostPort;
    let port: string | null = null;
    if (hostPort.startsWith("[")) {
      const close = hostPort.indexOf("]");
      if (close < 0) return false;
      host = hostPort.slice(1, close);
      const tail = hostPort.slice(close + 1);
      if (tail) {
        if (!tail.startsWith(":")) return false;
        port = tail.slice(1);
      }
    } else if (hostPort.includes(":")) {
      const i = hostPort.lastIndexOf(":");
      host = hostPort.slice(0, i);
      port = hostPort.slice(i + 1);
    }
    if (port !== null) {
      if (!/^\d+$/.test(port)) return false;
      const n = Number(port);
      if (n === 0 || n > 65535) return false;
    }
    if (host.includes(":")) return /^[0-9A-Fa-f:.]+$/.test(host);
    return host.length > 0 && host.split(".").every((label) => /^[A-Za-z0-9_-]+$/.test(label));
  };
  const m = s.match(/^([A-Za-z][A-Za-z0-9+.-]*):/);
  if (m) {
    const scheme = m[1].toLowerCase();
    const rest = s.slice(m[0].length);
    const slashSchemes = ["http", "https", "ftp", "ftps", "ws", "wss", "ssh", "sftp", "rdp", "smb", "vnc", "telnet", "ldap", "ldaps"];
    if (slashSchemes.includes(scheme)) {
      if (!rest.startsWith("//")) return true;
      return !validAuthority(rest.slice(2).split(/[/?#]/)[0]);
    }
    // host:port with no scheme (`host:8080/path`) looks
    // like a scheme named "host" — an unknown scheme whose
    // rest is just a port number is the short-hostname form.
    const portHead = rest.split(/[/?#]/)[0];
    if (/^\d+$/.test(portHead) && !["mailto", "tel", "callto", "sms", "sip", "sips", "geo"].includes(scheme)) {
      const first = s.split(/[/?#]/)[0];
      return first.includes("@") || !validAuthority(first);
    }
    if (scheme === "mailto") return !rest.includes("@") || rest.startsWith("@") || rest.endsWith("@");
    if (scheme === "tel" || scheme === "callto" || scheme === "sms") {
      return (rest.match(/\d/g) ?? []).length < 3 || !/^[0-9+().-]+$/.test(rest);
    }
    if (scheme === "sip" || scheme === "sips" || scheme === "geo") return rest.length === 0;
    return true;
  }
  if (s.startsWith("//")) return !validAuthority(s.slice(2).split(/[/?#]/)[0]);
  if (s.startsWith("/") || s.startsWith("#") || s.startsWith("?") || s.startsWith("./") || s.startsWith("../")) return false;
  const first = s.split(/[/?#]/)[0];
  return first.includes("@") || !validAuthority(first);
}
window.Ad4IsNonStandardUrl = isNonStandardUrl;

function showNonStandardUrlToast(url: string, comments: string): void {
  const box = document.getElementById("toasts");
  // One at a time: a fresh click replaces the previous toast.
  document.querySelectorAll(".toast.nonstandard").forEach((el) => el.remove());
  const el = document.createElement("div");
  el.className = "toast nonstandard show";
  el.dataset.nonstandardToast = "1";
  const head = document.createElement("div");
  head.className = "nonstandard-head";
  const title = document.createElement("strong");
  title.textContent = t("ui.nonstandard_url_clicked");
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = "nonstandard-dismiss";
  dismiss.textContent = "×";
  dismiss.setAttribute("aria-label", t("ui.dismiss"));
  dismiss.addEventListener("click", () => el.remove());
  head.append(title, dismiss);
  const hint = document.createElement("div");
  hint.className = "nonstandard-hint";
  hint.textContent = t("ui.nonstandard_url_hint");
  const code = document.createElement("code");
  code.className = "nonstandard-url";
  code.textContent = url;
  el.append(head, hint, code);
  if (comments.trim()) {
    const notes = document.createElement("div");
    notes.className = "nonstandard-comments";
    notes.textContent = comments;
    el.appendChild(notes);
  }
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "nonstandard-copy";
  copy.textContent = t("ui.nonstandard_url_copy");
  copy.addEventListener("click", () => {
    const done = () => { copy.textContent = t("ui.nonstandard_url_copied"); };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(() => selectNonStandardText(code));
    } else {
      selectNonStandardText(code);
    }
  });
  el.appendChild(copy);
  (box ?? document.body).appendChild(el);
  raiseToasts();
}

/** Clipboard API unavailable/refused (plain-http homelab):
 *  select the URL text so Ctrl+C copies it manually. */
function selectNonStandardText(code: HTMLElement): void {
  const range = document.createRange();
  range.selectNodeContents(code);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

function nonStandardAnchor(e: Event): { a: HTMLAnchorElement; url: string; comments: string } | null {
  const target = e.target as HTMLElement | null;
  const a = target?.closest?.("a[data-nonstandard-url], a[data-node-url]") as HTMLAnchorElement | null;
  if (!a) return null;
  if (a.dataset.nonstandardUrl) {
    return { a, url: a.dataset.nonstandardUrl, comments: a.dataset.nonstandardComments ?? "" };
  }
  const url = a.dataset.nodeUrl ?? "";
  if (!url || !isNonStandardUrl(url)) return null;
  return { a, url, comments: a.dataset.nodeComments ?? "" };
}

document.addEventListener("click", (e) => {
  const hit = nonStandardAnchor(e);
  if (!hit) return;
  const dangerous = /^\s*(javascript|data|vbscript):/i.test(hit.url);
  const newTab = hit.a.target === "_blank" || e.ctrlKey || e.metaKey || e.shiftKey;
  if (dangerous) {
    e.preventDefault();
  } else if (!newTab) {
    // Same-tab: open the attempt in a new tab so this page —
    // and the copyable toast — survives (see the header).
    e.preventDefault();
    window.open(hit.url, "_blank", "noopener,noreferrer");
  }
  showNonStandardUrlToast(hit.url, hit.comments);
});
document.addEventListener("auxclick", (e) => {
  if (e.button !== 1) return;
  const hit = nonStandardAnchor(e);
  if (!hit) return;
  if (/^\s*(javascript|data|vbscript):/i.test(hit.url)) e.preventDefault();
  showNonStandardUrlToast(hit.url, hit.comments);
});

// ------------------------------------------------------------------
// v0.0.78 (item 1): dragging an item in an autosort tree is
// blocked (the rows show sorted; a drag would write a manual
// order from a display nobody chose) — but until now it
// failed SILENTLY, so it read as "drag is broken". A genuine
// drag ATTEMPT now toasts why, and how to turn autosort off
// (the tree's edit pencil). Surfaces: every row stamped
// data-autosort="1" — navbar / flyout / top-nav / My
// Bookmarks rows (layout.rs, bookmarks.rs) and ButtonBoard
// tiles + folder-modal rows (buttonboard/mod.rs, stamped
// only when the viewer could otherwise drag). The Manage
// tree editor is NOT autosort-blocked (it edits the manual
// order), so it gets no toast. Only viewers who could
// otherwise drag see it (canEditNav — the same gate that
// arms the row drag).
//
// A plain click must NOT toast (clicking a row navigates):
// the attempt is a press that MOVES past a small threshold,
// or a native dragstart (the inner link's own drag ghost).
// Once per press, and throttled across presses so repeated
// tries do not stack toasts.
// ------------------------------------------------------------------
{
  let candidate: { x: number; y: number; toasted: boolean } | null = null;
  let lastToastAt = 0;
  // A drag attempt ends with mouseup on the row's link,
  // which would otherwise fire a click and navigate — the
  // user tried to DRAG, so swallow that one click.
  let suppressNextClick = false;
  const autosortToast = () => {
    const now = Date.now();
    if (now - lastToastAt < 2500) return;
    lastToastAt = now;
    toast(t("ui.autosort_drag_toast"));
  };
  const autosortRowOf = (e: Event): HTMLElement | null => {
    if (!canEditNav()) return null;
    const target = e.target as HTMLElement | null;
    if (target?.closest?.(".nav-edit, .nav-clone, .nav-add, .tree-toggle, .bb-edit, input, select, textarea")) return null;
    return target?.closest?.('[data-autosort="1"]') as HTMLElement | null;
  };
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    candidate = autosortRowOf(e) ? { x: e.clientX, y: e.clientY, toasted: false } : null;
  });
  document.addEventListener("mousemove", (e) => {
    if (!candidate || candidate.toasted) return;
    if (Math.hypot(e.clientX - candidate.x, e.clientY - candidate.y) > 7) {
      candidate.toasted = true;
      suppressNextClick = true;
      autosortToast();
    }
  });
  document.addEventListener("mouseup", () => {
    candidate = null;
    if (suppressNextClick) setTimeout(() => { suppressNextClick = false; }, 500);
  });
  document.addEventListener("click", (e) => {
    if (!suppressNextClick) return;
    suppressNextClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  document.addEventListener("dragstart", (e) => {
    if (!autosortRowOf(e)) return;
    // Stop the inner link's native drag ghost too — the item
    // is not draggable while autosort is on, and the toast
    // says why.
    e.preventDefault();
    autosortToast();
  });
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
    t("ui.denied_why_cleaner_master"),
  "dns-dhcp-cleaner:apps":
    t("ui.denied_why_cleaner_apps"),
  "dns-dhcp-cleaner:ad-switch":
    t("ui.denied_why_cleaner_ad"),
  "dns-dhcp-cleaner:own-switch":
    t("ui.denied_why_cleaner_own"),
  "ad-tools:master":
    t("ui.denied_why_ad_master"),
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
    toast(t("ui.denied_login", { name }), "error");
    toggleLoginModal();
    return;
  }
  toast(DENIED_WHY_MESSAGES[`${denied}:${why}`] ?? t("ui.denied_disabled", { name }), "error");
}

// v0.0.44 — the `?error=` landing (the server half is trash.rs
// `error_redirect`). A plain-form-post handler whose failure is
// a USER error (duplicate tree/list name, a validation miss)
// redirects back to the page the form was opened from carrying
// `?error=<message>` instead of returning AppError's bare text
// body — the browser used to land on that body as an unstyled
// white page (Figa's duplicate-tree-rename report). Toast the
// message and strip the param textually (like the undo params),
// so a refresh never re-toasts. The message is server text shown
// via textContent (toast), never HTML.
function handleErrorRedirect() {
  const raw = (window.location.search ?? "").replace(/^\?/, "");
  if (!raw) return;
  const parts = raw.split("&");
  const part = parts.find((p) => p.startsWith("error="));
  if (!part) return;
  const msg = decodeURIComponent(part.slice("error=".length).replace(/\+/g, " "));
  const rest = parts.filter((p) => !p.startsWith("error=")).join("&");
  window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
  if (msg) toast(msg, "error");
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
  /** v0.0.37: non-delete undos carry a verb ("Added" / "Moved")
   *  and an OPTIONAL confirm step: when `confirmMessage` is set,
   *  clicking Undo opens EUConfirm first and only undoes on
   *  confirm (the "+" add and navbar drag undos). Plain deletes
   *  leave both unset and keep their instant undo. */
  verb?: string;
  confirmTitle?: string;
  confirmMessage?: string;
}

interface UndoOpts {
  verb?: string;
  confirmTitle?: string;
  confirmMessage?: string;
}

/** v0.0.37: the confirm options for an undo of the given action
 *  kind (the server marks node creates with X-Ad4-Undo-Action:
 *  add, and drag answers carry undo_action). */
function undoOptsForAction(action: string | null, label: string): UndoOpts | undefined {
  if (action === "add") {
    return {
      verb: "Added",
      confirmTitle: t("ui.undo_add_title"),
      confirmMessage: t("ui.undo_add_msg", { label }),
    };
  }
  if (action === "drag") {
    return {
      verb: "Moved",
      confirmTitle: t("ui.undo_drag_title"),
      confirmMessage: t("ui.undo_drag_msg", { label }),
    };
  }
  if (action === "clone") {
    return {
      verb: "Cloned",
      confirmTitle: t("ui.undo_clone_title"),
      confirmMessage: t("ui.undo_clone_msg", { label }),
    };
  }
  // v0.0.39: edit / rename undos get their own verbs too, so the
  // toast never says "Deleted" for something that was edited.
  if (action === "edit") {
    return { verb: "Edited" };
  }
  if (action === "rename") {
    return { verb: "Renamed" };
  }
  return undefined;
}

/** v0.0.38 — EVERY undo asks first (Figa's site-wide audit):
 *  v0.0.37 confirmed only the + add and drag undos; deletes and
 *  every other kind undid instantly, which surprised him. Any
 *  undo whose caller did not supply its own confirm wording gets
 *  this per-verb default, so clicking Undo ALWAYS opens
 *  EUConfirm describing what is about to be reversed. */
function defaultUndoConfirm(verb: string, label: string): { confirmTitle: string; confirmMessage: string } {
  switch (verb) {
    case "Added":
      return {
        confirmTitle: t("ui.undo_addition_title"),
        confirmMessage: t("ui.undo_addition_msg", { label }),
      };
    case "Moved":
      return {
        confirmTitle: t("ui.undo_move_title"),
        confirmMessage: t("ui.undo_move_msg", { label }),
      };
    case "Cloned":
      return {
        confirmTitle: t("ui.undo_clone_title"),
        confirmMessage: t("ui.undo_clone_msg", { label }),
      };
    case "Deleted":
      return {
        confirmTitle: t("ui.undo_delete_title"),
        confirmMessage: t("ui.undo_delete_msg", { label }),
      };
    case "Edited":
      return {
        confirmTitle: t("ui.undo_edit_title"),
        confirmMessage: t("ui.undo_edit_msg", { label }),
      };
    case "Renamed":
      return {
        confirmTitle: t("ui.undo_rename_title"),
        confirmMessage: t("ui.undo_rename_msg", { label }),
      };
    default:
      return {
        confirmTitle: t("ui.undo_change_title"),
        confirmMessage: t("ui.undo_change_msg", { label }),
      };
  }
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

function showUndoToast(token: string, label: string, expiresAt?: number, opts?: UndoOpts): void {
  const box = document.getElementById("toasts");
  if (!box) return;
  const until = expiresAt ?? Date.now() + UNDO_WINDOW_MS;
  const remaining = until - Date.now();
  if (remaining <= 0) return;
  // A toast for this token already on screen (a re-show after a
  // reload races the old one) is a duplicate — keep the first.
  if (box.querySelector(`[data-undo-token="${CSS.escape(token)}"]`)) return;
  const cleanLabel = label.trim() || t("ui.deleted_item");
  // v0.0.38: every undo carries a confirm (see defaultUndoConfirm)
  // — fill in the per-verb default when the caller supplied none,
  // and persist the RESOLVED wording, so a toast re-shown after a
  // reload asks with the same words.
  const verb = opts?.verb ?? "Deleted";
  const fallback = defaultUndoConfirm(verb, cleanLabel);
  const confirmTitle = opts?.confirmTitle ?? fallback.confirmTitle;
  const confirmMessage = opts?.confirmMessage ?? fallback.confirmMessage;
  writePendingUndos([
    ...readPendingUndos().filter((u) => u.token !== token && u.expiresAt > Date.now()),
    { token, label: cleanLabel, expiresAt: until, verb, confirmTitle, confirmMessage },
  ]);
  const el = document.createElement("div");
  el.className = "toast undo show";
  el.dataset.undoToken = token;
  const msg = document.createElement("span");
  msg.className = "undo-msg";
  // v0.0.77: the verb is an internal code ("Added"/"Moved"/…,
  // also the defaultUndoConfirm switch key); the DISPLAYED
  // line is a catalog template so a Japanese browser reads
  // Japanese word order, not an English verb (the confirm
  // wording was already localized; this line was not).
  const verbKey =
    verb === "Added" ? "ui.undo_toast_added"
    : verb === "Moved" ? "ui.undo_toast_moved"
    : verb === "Cloned" ? "ui.undo_toast_cloned"
    : verb === "Edited" ? "ui.undo_toast_edited"
    : verb === "Renamed" ? "ui.undo_toast_renamed"
    : "ui.undo_toast_deleted";
  msg.textContent = t(verbKey, { label: cleanLabel });
  const undoBtn = document.createElement("button");
  undoBtn.type = "button";
  undoBtn.className = "undo-btn";
  undoBtn.textContent = t("ui.undo");
  const dismissBtn = document.createElement("button");
  dismissBtn.type = "button";
  dismissBtn.className = "undo-dismiss";
  dismissBtn.textContent = "×";
  dismissBtn.setAttribute("aria-label", t("ui.dismiss"));
  const bar = document.createElement("div");
  bar.className = "undo-bar";
  el.append(msg, undoBtn, dismissBtn, bar);
  box.appendChild(el);
  raiseToasts();
  // The countdown bar drains over the time REMAINING (a re-show
  // after a reload starts part-drained, not full).
  requestAnimationFrame(() => {
    bar.style.transition = `width linear ${remaining}ms`;
    bar.style.width = "0%";
  });
  const expire = () => {
    forgetPendingUndo(token);
    el.classList.remove("show");
    setTimeout(() => el.remove(), 400);
  };
  const timer = window.setTimeout(expire, remaining);
  const clear = () => {
    window.clearTimeout(timer);
    el.remove();
  };
  dismissBtn.addEventListener("click", () => {
    forgetPendingUndo(token);
    clear();
  });
  undoBtn.addEventListener("click", async () => {
    // v0.0.37: an undo with a confirm step (+ add / navbar drag)
    // asks FIRST; cancelling leaves the toast (and its pending
    // entry) exactly as it was. v0.0.38: EVERY undo has a confirm
    // step (defaultUndoConfirm fills the wording per verb), so
    // this ask is unconditional now.
    {
      const ask = window.EUConfirm;
      if (typeof ask !== "function") {
        toast(t("ui.confirm_unavailable"));
        return;
      }
      let ok = false;
      try {
        ok = await ask(confirmTitle, confirmMessage, t("ui.undo_it"));
      } catch {
        return;
      }
      if (!ok) return;
    }
    undoBtn.setAttribute("disabled", "");
    undoBtn.textContent = t("ui.undoing");
    forgetPendingUndo(token);
    try {
      const res = await fetch(`/api/undo/${encodeURIComponent(token)}`, { method: "POST" });
      if (!res.ok) {
        const why = (await res.text()).trim();
        clear();
        toast(why || t("ui.undo_expired"), "error");
        return;
      }
      clear();
      // v0.0.38: the success line matches the verb — undoing an
      // add/clone REMOVES the item, it does not "restore" it.
      toast(
        verb === "Added" || verb === "Cloned"
          ? t("ui.undo_removed", { label: cleanLabel })
          : verb === "Moved"
            ? t("ui.undo_moved_back", { label: cleanLabel })
            : t("ui.undo_restored", { label: cleanLabel }),
        "success",
      );
      // The restore is server-side and complete; reload so every
      // view of the item (list, nav, search) shows it again.
      location.reload();
    } catch {
      clear();
      toast(t("ui.undo_failed_conn"), "error");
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
  showUndoToast(token, label, undefined, undoOptsForAction(res.headers.get("x-ad4-undo-action"), label));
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
    const label = decodeUndoLabel(params.get("undo_label")) || t("ui.deleted_item");
    // v0.0.39: redirect undos can carry their action kind, so a
    // rename/clone/add undo toasts with the right verb.
    const action = params.get("undo_action");
    // Strip the three undo params TEXTUALLY, preserving the rest
    // of the query byte-for-byte: re-serialising through
    // URLSearchParams would re-encode values (e.g. the
    // `tree=clone:<id>` param's colon became %3A and broke
    // every `tree=clone:` string check in the app).
    const rest = window.location.search
      .replace(/^\?/, "")
      .split("&")
      .filter((p) => !/^(undo|undo_label|undo_action)=/.test(p))
      .join("&");
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
    showUndoToast(token, label, undefined, undoOptsForAction(action, label));
  }
  const now = Date.now();
  for (const u of readPendingUndos()) {
    if (u.expiresAt > now)
      showUndoToast(u.token, u.label, u.expiresAt, {
        verb: u.verb,
        confirmTitle: u.confirmTitle,
        confirmMessage: u.confirmMessage,
      });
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
    // v0.0.55 (item 6): the stored value is VALIDATED now — a
    // hand-edited value that parses to a non-array (or an array
    // of non-objects) used to throw in the filter below
    // (`e.until` on null) and lose the flash entirely.
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const entries: FlashEntry[] = Array.isArray(parsed)
      ? parsed.filter((e): e is FlashEntry =>
          typeof e === "object" && e !== null &&
          typeof (e as { key: unknown }).key === "string" &&
          typeof (e as { until: unknown }).until === "number")
      : [];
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

/** v0.0.44 (Fix 5): the server stamps `data-can-edit` on <html>
 *  (layout.rs `shell`) with the same `can_edit()` the nav hover
 *  buttons' rendering is gated on — they simply don't render for
 *  visitors who can't edit. The nav drag initializers gate
 *  ARMING on this: no edit permission → no draggable, no
 *  dragstart, and no "You are not allowed to do that" toast
 *  after the fact. */
const canEditNav = () => document.documentElement.dataset.canEdit === "true";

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
  if (theme === "system") return t("ui.theme_system");
  if (theme === "glass-dark") return t("ui.theme_glass_dark");
  if (theme === "glass-light") return t("ui.theme_glass_light");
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
  const label = t("ui.theme_picker_label", { theme: themeLabel(theme ?? picker.value), following: followingOs ? t("ui.theme_following_os") : "" });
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
    if (!r.ok) toast(t("ui.theme_save_failed_status", { status: String(r.status) }), "error");
  } catch {
    toast(t("ui.theme_save_failed_conn"), "error");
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

const DIALOG_IDS = ["login-modal", "widget-modal", "navjs-modal", "modal", "confirm-modal", "help-modal"];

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

/** Focus `el` (or `fallback` when null), honouring the
 *  v0.0.41 `data-select-all` rename-quick-type hook: a text-like
 *  input carrying that attribute gets its whole value selected
 *  right after focusing, so a rename form (kanban board / column
 *  rename, tree rename) can be typed over at once. Shared by the
 *  modal focus helpers below (openDialog, focusDialogFirstField
 *  and the dirty-guard refocus), which otherwise duplicated the
 *  same "[autofocus] wins, else first field" logic in three
 *  places. */
function focusWithSelectAll(el: HTMLElement | null, fallback: HTMLElement): void {
  const target = el ?? fallback;
  target.focus();
  // v0.0.41: structural check, NOT `instanceof HTMLInputElement`
  // — the jsdom test sandboxes don't define those globals, and
  // the first version of this helper crashed them with a
  // ReferenceError. An element carrying data-select-all with a
  // select() method is exactly the input/textarea meant here.
  const selectable = target as HTMLInputElement;
  if (typeof selectable.select === "function" && target.hasAttribute("data-select-all")) {
    selectable.select();
  }
}

// v0.0.56 (item 1) — live duplicate-title check. Any text input
// carrying `data-dup-titles` (a JSON array of the titles already
// in use, rendered by the server — the record being edited is
// already filtered out of it) is checked as the user types with
// the SAME rule as the server (model.rs `dup_norm`: trim +
// case-insensitive). A duplicate gets `.field-error` (the red
// border in panels.css) and ONE red message, and the form cannot
// be submitted: the capture-phase submit listener below stops
// the submit before htmx (bubble phase) ever sees it, so it
// works for htmx forms, fetch forms and plain posts alike. The
// check also runs after every htmx swap, so a prefilled title
// ("New from template") shows red the moment the form lands.
// v0.0.57 (item 4): the message is exactly one element per
// input, found by adjacency — see dupCheckInput.
function dupNorm(s: string): string {
  return s.trim().toLowerCase();
}

function dupCheckInput(input: HTMLInputElement): boolean {
  // v0.0.56 (item 1): the same check covers URL values too —
  // tree-node forms carry `data-dup-urls` on the URL input.
  const raw = input.getAttribute("data-dup-titles") ?? input.getAttribute("data-dup-urls") ?? "[]";
  let existing: string[] = [];
  try {
    existing = JSON.parse(raw) as string[];
  } catch {
    existing = [];
  }
  // v0.0.71 (item 4): a DIVIDER's title is just its line
  // label — several dividers may share one ("Divider",
  // "Divider", ...), so the node form's kind select set to
  // divider exempts the title from the duplicate check.
  // The server exempts it too (model.rs find_node_dup) and
  // no longer lists divider siblings as taken titles.
  const kindSel = input.closest("form")?.querySelector<HTMLSelectElement>('select[name="kind"]');
  const dividerTitle = input.name === "title" && kindSel?.value === "divider";
  const isDup = !dividerTitle && dupNorm(input.value) !== "" && existing.some((e) => dupNorm(e) === dupNorm(input.value));
  input.classList.toggle("field-error", isDup);
  // The message rides the form's own `p.error[data-form-error]`
  // when it has one (kanban rename; the RemoteShell dialog's
  // error line sits just OUTSIDE its form, inside the same
  // <dialog>, so the dialog is searched too); otherwise exactly
  // ONE `p.error.dup-error` lives right after the input's label
  // (or the input itself when it has no label).
  //
  // v0.0.57 (item 4) — WHY adjacency: the old code searched
  // `input.parentElement` for the message but CREATED it under
  // the label's parent, so on a label-wrapped input (the widget
  // form, the tree rename/clone forms, the node forms) the lookup
  // never found the node it had just made: every keystroke while
  // duplicate appended ANOTHER message, and when the name became
  // unique there was nothing to hide — the messages stayed
  // visible forever. The message is found by ADJACENCY now (the
  // element right after the anchor), so the lookup and the
  // creation can never disagree: one message per input, shown
  // while duplicate, hidden the moment the name is unique (or
  // the field is cleared).
  const scope = input.closest("dialog") ?? input.closest("form");
  let msg = scope?.querySelector<HTMLElement>("p.error[data-form-error]");
  if (!msg) {
    const anchor = input.closest("label") ?? input;
    const next = anchor.nextElementSibling;
    msg = next && next.matches("p.error.dup-error") ? (next as HTMLElement) : null;
    if (!msg && isDup) {
      msg = document.createElement("p");
      msg.className = "error dup-error";
      anchor.insertAdjacentElement("afterend", msg);
    }
  }
  if (msg) {
    msg.hidden = !isDup;
    if (isDup) msg.textContent = t("ui.duplicate_title");
  }
  return isDup;
}

function dupCheckForm(form: HTMLFormElement): boolean {
  let found = false;
  form.querySelectorAll<HTMLInputElement>("input[data-dup-titles], input[data-dup-urls]").forEach((input) => {
    if (dupCheckInput(input)) found = true;
  });
  return found;
}

document.addEventListener("input", (e) => {
  const t = e.target as HTMLElement | null;
  if (t && t.tagName === "INPUT" && (t.hasAttribute("data-dup-titles") || t.hasAttribute("data-dup-urls"))) {
    dupCheckInput(t as HTMLInputElement);
  }
});

// v0.0.71 (item 4): switching the node kind to/from divider
// changes whether the title may duplicate (above) — re-check
// the form's title the moment the kind changes, so the red
// message clears (or appears) without another keystroke.
document.addEventListener("change", (e) => {
  const t = e.target as HTMLElement | null;
  if (t && t.tagName === "SELECT" && (t as HTMLSelectElement).name === "kind") {
    const form = t.closest("form");
    form?.querySelectorAll<HTMLInputElement>("input[data-dup-titles]").forEach((input) => dupCheckInput(input));
  }
});

// v0.0.56 (item 1): the widget Title field always selects its
// whole value on focus, so a template name can be typed over in
// one keystroke. Scoped to #widget-form on purpose: the rename
// forms also carry `data-select-all`, but they select only when
// the dialog OPENS (focusWithSelectAll above) — selecting again
// every time the user clicks back into a rename field would wipe
// a half-edited name.
document.addEventListener("focusin", (e) => {
  const t = e.target as HTMLElement | null;
  if (
    t &&
    t.tagName === "INPUT" &&
    (t as HTMLInputElement).name === "title" &&
    t.closest("#widget-form") &&
    typeof (t as HTMLInputElement).select === "function"
  ) {
    (t as HTMLInputElement).select();
  }
});

document.addEventListener(
  "submit",
  (e) => {
    const form = e.target as HTMLFormElement | null;
    if (!form || form.tagName !== "FORM") return;
    if (dupCheckForm(form)) {
      e.preventDefault();
      e.stopPropagation();
      const first = form.querySelector<HTMLInputElement>("input[data-dup-titles].field-error, input[data-dup-urls].field-error");
      first?.focus();
    }
  },
  true,
);

document.addEventListener("htmx:afterSwap", () => {
  document.querySelectorAll<HTMLInputElement>("input[data-dup-titles], input[data-dup-urls]").forEach((input) => dupCheckInput(input));
});

// v0.0.56 (items 2/5): a new tree REQUIRES an icon. The picker
// starts with nothing selected; a save with no icon picked is
// blocked here (the modal stays open, the red line under the
// picker says why) and refused again by the server as the
// backstop. The form is a plain POST (like the rename/clone
// modals), so this is a submit listener, not htmx:configRequest.
document.addEventListener(
  "submit",
  (e) => {
    const form = e.target as HTMLFormElement | null;
    if (!form || !form.matches("form[data-new-tree-form]")) return;
    const icon = form.querySelector<HTMLInputElement>('input[name="icon"]');
    if (icon && !icon.value.trim()) {
      e.preventDefault();
      const err = form.querySelector<HTMLElement>("[data-new-tree-icon-error]");
      if (err) err.hidden = false;
      form.querySelector<HTMLElement>("#icon-search")?.focus();
    }
  },
  true,
);

// Picking an icon clears the "pick one" error line again.
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement | null;
  const item = t?.closest?.(".icon-picker-item") as HTMLElement | null;
  if (!item) return;
  const form = item.closest<HTMLFormElement>("form[data-new-tree-form]");
  const err = form?.querySelector<HTMLElement>("[data-new-tree-icon-error]");
  if (err) err.hidden = true;
});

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
  focusWithSelectAll(first, dlg);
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
  // v0.0.41: this is THE helper that runs when a modal form is
  // swapped into #modal-body (the htmx:afterSwap #modal-body
  // branch, and editNodeFromSearch) — the data-select-all hook
  // lives in focusWithSelectAll, so rename forms swapped in
  // here get their value pre-selected.
  focusWithSelectAll(first, dlg);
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
    matches = [...starts, ...contains];
    // v0.0.39: with `toggle`, tags already ON go first — the
    // pool grew when the search index started covering every
    // tree the user can see (search-follows-the-navbar), and
    // an already-on tag sliced off by the 10-option cap could
    // never be toggled off from the full list.
    if (opts.toggle) {
      const on = currentTokens();
      matches.sort((a, b) => Number(on.has(b.toLowerCase())) - Number(on.has(a.toLowerCase())));
    }
    matches = matches.slice(0, 10);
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
    // v0.0.55 (item 8): FLIP UP when the list would be cut off
    // below. The tag-editor dialog is overflow:hidden, so a
    // list dropping below the Add input (which sits at the
    // dialog's bottom) was clipped at the dialog's bottom edge
    // — photo 3 showed only #backup, #docs of eight tags.
    // After showing the box, compare its full height against
    // the room below the input inside the nearest <dialog>:
    // if it does not fit below but fits better above, flip it
    // above the input (.drop-up, app.css) and clamp its height
    // to the room above. When there IS room below, the class
    // is removed — the default drop-down stays everywhere else
    // (filters, node forms, RemoteShell).
    const dialog = input.closest("dialog");
    box.classList.remove("drop-up");
    box.style.maxHeight = "";
    if (dialog) {
      const dlgRect = dialog.getBoundingClientRect();
      const inputRect = input.getBoundingClientRect();
      const below = dlgRect.bottom - inputRect.bottom - 4;
      const above = inputRect.top - dlgRect.top - 4;
      if (box.scrollHeight > below && above > below) {
        box.classList.add("drop-up");
        box.style.maxHeight = `${Math.max(48, Math.min(220, above))}px`;
      }
    }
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

/** The shared Tag Editor's inputs (v0.0.51 item 5 — this was
 *  the ButtonBoard editor's hook): its Add input and every
 *  Rename input take ONE tag each, bare — the server's
 *  rename/add endpoints take one word. The dialog is built
 *  lazily and its rows re-render per scope/load, so this is
 *  called from tagEditorDialog/tagEditorLoad, not once at
 *  page load (the attach guard makes re-calls no-ops). */
function initTagEditorAutocomplete(): void {
  const add = document.getElementById("tag-editor-new") as HTMLInputElement | null;
  if (add) attachTagAutocomplete(add, { format: "bare", single: true });
  document.querySelectorAll<HTMLInputElement>("#tag-editor-list .tag-editor-row input").forEach((input) => {
    attachTagAutocomplete(input, { format: "bare", single: true });
  });
}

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
  if (dlg instanceof HTMLDialogElement) {
    clearDirty(dlg);
    // v0.0.64 (item 2): the login form leaves the DOM when the
    // modal closes, so no password field lingers on the page
    // (the Firefox insecure-page warning). The `close` event is
    // queued, and the bring-to-front path closes + immediately
    // re-opens — by the time this runs the dialog is open again,
    // and the form must stay. Only a dialog that is still
    // closed gets emptied.
    if (dlg.id === "login-modal" && !dlg.open) {
      const body = dlg.querySelector("#login-modal-body");
      if (body) body.innerHTML = "";
      delete dlg.dataset.fronted;
    }
  }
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
      toast(t("ui.confirm_unavailable"));
      return false;
    }
    discard = await ask(
      t("ui.close_without_saving_title"),
      t("ui.close_without_saving_msg"),
      t("ui.discard"),
      t("ui.keep_editing"),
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
  focusWithSelectAll(first, dlg);
  return false;
}

// v0.0.64 (item 2): the login form is NOT in the page until the
// modal is opened. Firefox warns "Password fields present on an
// insecure (http://) page" for any page merely containing a
// password input, and the shell rendered the hidden login dialog
// on every page — so the console warned on every load. Now the
// shell ships an empty #login-modal-body; opening the modal
// fetches GET /login/fragment (the identical form) and injects
// it, later opens reuse the cached HTML string (a string in
// memory is not a password field in the DOM), and the close
// listener below removes the form from the DOM again when the
// modal closes. The dialog itself opens synchronously, exactly
// as before (the form lands a moment later on first open, then
// the username field is focused); if the fetch fails the modal
// closes and the browser goes to the /login page, the same
// fallback no-JS users get. While the modal is OPEN on http
// Firefox still warns — that part needs HTTPS, which the
// homelab deliberately does not use yet. loggedIn() (.who chip)
// and the autologout timer never looked at this form, so
// neither is affected.
let loginFormHtml: string | null = null;

function injectLoginForm(dlg: HTMLDialogElement): boolean {
  const body = dlg.querySelector("#login-modal-body");
  if (!body || loginFormHtml === null) return false;
  if (!body.querySelector("form")) body.innerHTML = loginFormHtml;
  return true;
}

function loadLoginForm(dlg: HTMLDialogElement): void {
  if (injectLoginForm(dlg)) return;
  void fetch("/login/fragment", { headers: { "X-Requested-With": "fetch" } })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      loginFormHtml = await res.text();
      // Only inject into a modal that is still open: if the user
      // already closed it, the password field must not land in
      // the DOM of a closed dialog (that is the whole point).
      // The cached string makes the next open instant.
      if (dlg.open && injectLoginForm(dlg)) focusLoginUsername();
    })
    .catch(() => {
      if (dlg.open) closeDialog(dlg);
      window.location.assign("/login");
    });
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
  // v0.0.76 (item 2): remember a pinned-open folder across
  // the login reload (see snapshotLoginPinnedFlyout). Only
  // snapshot when a pin exists here — the click path already
  // snapshotted in the capture phase, before the
  // click-elsewhere closer shut the flyout, and that snapshot
  // must not be erased by finding no pin left now.
  snapshotLoginPinnedFlyout(false);
  closeOtherDialogs("login-modal");
  openDialog("login-modal");
  // v0.0.64 (item 2): inject/fetch the form now that the modal
  // is open (see loadLoginForm); focus lands on the username
  // field immediately when the form is cached, or when it
  // arrives on first open.
  loadLoginForm(dlg);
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
  // v0.0.39: a My Bookmarks result (tr "my:<list_id>") opens the
  // per-user node editor, not the admin tree editor.
  const url = tree && tree.startsWith("my:")
    ? `/bookmarks/${encodeURIComponent(id)}/edit?list=${encodeURIComponent(tree.slice(3))}`
    : `/admin/nodes/${encodeURIComponent(id)}/edit${tree === "a" ? "?tree=admin" : tree && tree.startsWith("clone:") ? `?tree=${encodeURIComponent(tree)}` : ""}`;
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
    toast(t("ui.editor_open_failed"));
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
 *  delete, the v0.0.37 double reset) are fine — see the
 *  pending-close counter below. */
let confirmClosesPending = 0;
let activeConfirm: { settle: (v: boolean) => void } | null = null;
let confirmDrainAttached = false;
/** v0.0.58 (item 2): the ONE `close` listener for #confirm-modal.
 *
 *  A <dialog> `close` event is delivered ASYNCHRONOUSLY — it lands
 *  after the .click() that closed the dialog returns (measured in
 *  this Chromium: the event fires on a later task, though its
 *  timeStamp is the close() time). So the first confirm's OK closes
 *  the dialog, the second confirm re-opens it, and THEN the first
 *  close's event is delivered. v0.0.30 guarded that stale event by
 *  comparing its timeStamp against when the second call opened the
 *  dialog — a comparison between two clocks that must agree. Lock's
 *  v0.0.58 report is exactly the failure that guard cannot rule
 *  out: Cancel on the second ("Are you absolutely sure?") modal did
 *  nothing, while the ✕ and a backdrop click still closed it — the
 *  second promise had already settled (so its Cancel listener was
 *  gone) while the dialog itself stayed open. The guard held in
 *  this sandbox's Chromium (8/8 double-confirm cycles, Cancel
 *  closing every time), so the failure could not be reproduced
 *  here — but the hazard is structural, not a misreading: any
 *  browser whose close-event timeStamp is stamped at dispatch
 *  time (or 0) settles the second promise early.
 *
 *  The fix counts instead of comparing clocks. Every close this
 *  code issues itself goes through issueConfirmClose, which bumps
 *  confirmClosesPending; this drain — the only `close` listener on
 *  the dialog — swallows exactly that many events and resolves the
 *  active promise `false` for any other close (Esc, backdrop, the
 *  ✕, closeOtherDialogs, requestClose). A stale event can never
 *  settle a later promise, because it is consumed by the count
 *  before any promise sees it, and a real dismissal always finds
 *  the count at zero. */
function confirmCloseDrain(): void {
  if (confirmClosesPending > 0) {
    confirmClosesPending--;
    return;
  }
  if (activeConfirm) {
    const cur = activeConfirm;
    activeConfirm = null;
    cur.settle(false);
  }
}
/** Close #confirm-modal for a reason the code itself chose
 *  (Confirm, Cancel, pre-closing for the next question): the
 *  matching `close` event is expected, so the drain ignores it. */
function issueConfirmClose(dlg: HTMLDialogElement): void {
  confirmClosesPending++;
  dlg.close();
}
function confirmDialog(title: string, message: string, okLabel?: string, cancelLabel?: string): Promise<boolean> {
  const dlg = dialog("confirm-modal");
  if (!dlg) return Promise.resolve(false);
  if (!confirmDrainAttached) {
    confirmDrainAttached = true;
    dlg.addEventListener("close", confirmCloseDrain);
  }
  const titleEl = document.getElementById("confirm-title");
  const msgEl = document.getElementById("confirm-message");
  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  // If a previous confirm is still open, settle it false FIRST
  // (explicitly — the old code relied on the close event for
  // this, which is the stale-event path) and then close it
  // through the counter, so its event is swallowed by the drain.
  if (dlg.open) {
    if (activeConfirm) {
      const prev = activeConfirm;
      activeConfirm = null;
      prev.settle(false);
    }
    issueConfirmClose(dlg);
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const ok = document.getElementById("confirm-ok");
    const cancel = document.getElementById("confirm-cancel");
    // Relabelled buttons are restored on settle, so a Discard /
    // Keep editing call never leaks its labels into the next
    // (destructive-action) confirm.
    const okText = ok?.textContent ?? t("ui.confirm");
    const cancelText = cancel?.textContent ?? t("ui.cancel");
    if (okLabel !== undefined && ok) ok.textContent = okLabel;
    if (cancelLabel !== undefined && cancel) cancel.textContent = cancelLabel;
    const cleanup = () => {
      if (ok) ok.textContent = okText;
      if (cancel) cancel.textContent = cancelText;
      ok?.removeEventListener("click", onOk);
      cancel?.removeEventListener("click", onCancel);
    };
    let controller: { settle: (v: boolean) => void } | null = null;
    const done = (v: boolean) => {
      if (settled) return;
      settled = true;
      if (controller && activeConfirm === controller) activeConfirm = null;
      cleanup();
      resolve(v);
    };
    // Confirm / Cancel resolve directly, then close through the
    // counter — neither waits on the `close` event, so a stale
    // event from an earlier confirm can never strand this one.
    // Esc / backdrop / ✕ close the dialog without touching the
    // buttons: the drain resolves this promise `false`.
    const onOk = () => { done(true); issueConfirmClose(dlg); };
    const onCancel = () => { done(false); issueConfirmClose(dlg); };
    controller = { settle: done };
    ok?.addEventListener("click", onOk);
    cancel?.addEventListener("click", onCancel);
    activeConfirm = controller;
    openDialog("confirm-modal");
    // openDialog focuses the first field, or the dialog when there is
    // none — a confirm has no fields, so focus Cancel explicitly.
    cancel?.focus();
  });
}

window.EUConfirm = confirmDialog;
window.EURequestClose = requestClose;

/** v0.0.58 (item 3): the red delete flash for a whole TREE.
 *
 *  The node-delete flash (the `data-action="delete-item"` handler
 *  below) only matches NODE urls (`/admin/nodes/{id}/delete`,
 *  DELETE /bookmarks/{id}) and only looks up `li.tree-node` /
 *  `#tree li` rows — a whole-tree delete posts to
 *  `/admin/trees/{id}/delete` through htmx (`ask_then_issue`,
 *  admin.rs), so it never passed through that handler at all:
 *  the tree vanished with no red wash, while every node delete
 *  flashed. This helper is the tree half: the caller (the
 *  htmx-confirm inline handler) awaits it AFTER the shared
 *  confirm resolves true and BEFORE issuing the request, so the
 *  tree's own areas wash red for ~600 ms first. The targets are
 *  every `[data-tree-flash="<reg id>"]` on the page — the navbar
 *  section (left `details.side-bookmarks` / top `.topnav-root`),
 *  the Manage > Trees section, and the ButtonBoard section —
 *  so one call flashes the tree wherever it is visible. The
 *  class is left on for the request itself (the page reloads or
 *  swaps the tree away right after) and cleared 1.5 s later if
 *  the elements are still there, so a refused delete never
 *  leaves a stuck-red section behind. No matching targets → no
 *  delay, the delete proceeds at once. */
(window as unknown as { EUFlashTreeDelete?: (id: string) => Promise<void> }).EUFlashTreeDelete = async function (
  id: string,
): Promise<void> {
  const targets = Array.from(document.querySelectorAll<HTMLElement>(`[data-tree-flash="${CSS.escape(id)}"]`));
  if (!targets.length) return;
  targets.forEach((el) => el.classList.add("nav-deleting"));
  await new Promise((r) => setTimeout(r, 600));
  window.setTimeout(() => {
    targets.forEach((el) => {
      if (el.isConnected) el.classList.remove("nav-deleting");
    });
  }, 900);
};

/** v0.0.51 (item 5): the ONE shared Tag Editor modal.
 *
 *  Figa loved the ButtonBoard tag editor and asked for it in
 *  three more places; this is the single implementation all
 *  of them open (the buttons carry `data-tag-editor` +
 *  `data-tag-scope` + `data-tag-label`):
 *    - the tree pencil modals (scope: that tree only)
 *    - the My Bookmarks list pencil modal (scope: that list)
 *    - Manage > Tags (per-tree + all-trees)
 *    - the Button Board page (all-trees head button +
 *      per-section editors)
 *  The scope rides on every request, so a rename from a tree
 *  pencil can never touch another tree's same-named tag.
 *  Rename/delete are undoable (the server stashes the exact
 *  nodes touched) and described in History; the navs + boards
 *  refresh in place after a save, no F5. The dialog is a flex
 *  column with a bounded, scrolling list between a fixed
 *  header and footer — the old editor's scrollbar "wasn't
 *  working well" because the whole dialog scrolled as one
 *  block.
 *
 *  v0.0.52 (item 2): explicit Save/Cancel staging. Figa hit
 *  two bugs in the v0.0.51 per-row-apply model: the ✕ carried
 *  data-action="close-modal" (which targets the tree editor
 *  #modal — from Manage it did nothing, from a tree pencil it
 *  closed the modal BEHIND this one), and typing a rename
 *  armed the dirty guard's "Close without saving?" prompt
 *  even though there was no Save button to save with. Now:
 *    - the ✕ uses data-action="close-dialog" like every other
 *      dialog ✕, so it dismisses THIS dialog;
 *    - edits STAGE: a changed name field stages a rename, the
 *      per-row Delete button stages a delete (click again —
 *      now labelled Keep — to un-stage; staging a delete drops
 *      any staged rename on that row), the Add row stages an
 *      add (shown as a "New" row with a Remove button).
 *      Nothing reaches the server until Save;
 *    - Save applies the staged set sequentially through the
 *      v0.0.51 endpoints: renames first, then deletes, then
 *      adds. (Rename A→B with B staged for deletion merges
 *      into B, then the delete removes the merged tag; delete
 *      A + rename C→A renames C onto the still-existing A and
 *      merges, then the delete removes A — either way the
 *      server's per-change semantics rule, in this fixed
 *      order.) Renaming A→B and B→C in one Save is likewise
 *      plain sequential: A→B lands first, so B→C then also
 *      catches the items that just became B. Each applied
 *      change shows its own undo toast as it lands (the
 *      v0.0.51 behaviour; the toasts stack, and each undoes
 *      exactly its own change, with its own History sentence).
 *      A change that fails stays staged: the list re-fetches,
 *      applied changes leave the stage, failed ones are
 *      re-applied to the fresh rows, and an error toast says
 *      so — fix and Save again, or Cancel. Full success
 *      closes the modal (a save never asks);
 *    - Cancel / ✕ / backdrop / Esc go through requestClose:
 *      with anything staged (or an invalid name field, or
 *      text typed in the Add box but not yet Added) the dirty
 *      guard asks "Close without saving?" — wording that now
 *      makes sense because there IS a Save button; with
 *      nothing staged they close at once. The guard flag is
 *      driven from the staged state (tagEditorSyncStage), not
 *      from raw typing: reverting a name field to its
 *      original un-stages the rename and the dialog is clean
 *      again;
 *    - an emptied or whitespace-containing name field is
 *      invalid staging: Save stays disabled and the field is
 *      marked aria-invalid until it holds a one-word name
 *      again (the server 400s both shapes). */
let tagEditorScope = "all";
let tagEditorLabel = "";
let tagEditorSaving = false;

/** Normalize a typed tag name the way the server does (trim +
 *  strip leading '#'); validity is judged separately. */
function tagEditorNorm(raw: string): string {
  return raw.trim().replace(/^#+/, "");
}

/** A stageable tag name: non-empty, one word (the server's
 *  rule for rename/add targets). */
function tagEditorNameValid(name: string): boolean {
  return name.length > 0 && !/\s/.test(name);
}

interface TagStage {
  renames: { from: string; to: string }[];
  deletes: string[];
  adds: string[];
  invalid: boolean;
  count: number;
}

/** Read the staged set off the DOM (the rows ARE the stage:
 *  a name field differing from its row's tag, a row marked
 *  is-staged-delete, a staged-add row). Name comparison is
 *  case-insensitive, matching the server's tag_key — a
 *  case-only "rename" is no rename (the server 400s it as
 *  err_same), so it stages nothing. */
function tagEditorCollectStage(): TagStage {
  const stage: TagStage = { renames: [], deletes: [], adds: [], invalid: false, count: 0 };
  document.querySelectorAll<HTMLElement>("#tag-editor-list .tag-editor-row").forEach((row) => {
    const typed = tagEditorNorm(row.querySelector<HTMLInputElement>("input")?.value ?? "");
    if (row.dataset.stagedAdd === "1") {
      if (!tagEditorNameValid(typed)) stage.invalid = true;
      else if (!stage.adds.some((a) => a.toLowerCase() === typed.toLowerCase())) stage.adds.push(typed);
      return;
    }
    const from = row.dataset.tag ?? "";
    if (row.classList.contains("is-staged-delete")) {
      stage.deletes.push(from);
      return;
    }
    if (typed.toLowerCase() === from.toLowerCase()) return;
    if (!tagEditorNameValid(typed)) {
      stage.invalid = true;
      return;
    }
    stage.renames.push({ from, to: typed });
  });
  stage.count = stage.renames.length + stage.deletes.length + stage.adds.length;
  return stage;
}

/** Re-derive everything the stage controls: row badges +
 *  classes, Save's enabled state, the footer summary, and
 *  the dirty-guard flag (dirty exactly when the stage is
 *  non-empty, a name field is invalid, or the Add box holds
 *  un-Added text — typed text the guard exists to protect,
 *  even though Save alone would not commit it). */
function tagEditorSyncStage(): void {
  const dlg = document.getElementById("tag-editor") as HTMLDialogElement | null;
  if (!dlg) return;
  document.querySelectorAll<HTMLElement>("#tag-editor-list .tag-editor-row").forEach((row) => {
    const input = row.querySelector<HTMLInputElement>("input");
    const badge = row.querySelector<HTMLElement>(".tag-editor-badge");
    const delBtn = row.querySelector<HTMLButtonElement>("[data-tag-delete]");
    const typed = tagEditorNorm(input?.value ?? "");
    const isAdd = row.dataset.stagedAdd === "1";
    const isDelete = row.classList.contains("is-staged-delete");
    const renamed = !isAdd && !isDelete && typed.toLowerCase() !== (row.dataset.tag ?? "").toLowerCase();
    const invalid = (isAdd || renamed) && !tagEditorNameValid(typed);
    row.classList.toggle("is-staged-rename", renamed && !invalid);
    row.classList.toggle("is-invalid", invalid);
    if (input) {
      input.disabled = tagEditorSaving || isDelete;
      if (invalid) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
    if (isAdd) {
      const name = row.querySelector(".tag-editor-name");
      if (name) name.textContent = `#${typed || "…"}`;
    }
    if (badge) {
      const text = isAdd ? t("tags.staged_new") : isDelete ? t("tags.staged_delete") : renamed && !invalid ? t("tags.staged_rename") : "";
      badge.textContent = text;
      badge.hidden = text === "";
    }
    if (delBtn) {
      delBtn.disabled = tagEditorSaving;
      if (!isAdd) {
        delBtn.textContent = isDelete ? t("tags.keep") : t("tags.delete");
        delBtn.setAttribute("aria-pressed", isDelete ? "true" : "false");
      }
    }
    const unstage = row.querySelector<HTMLButtonElement>("[data-tag-unstage-add]");
    if (unstage) unstage.disabled = tagEditorSaving;
  });
  const stage = tagEditorCollectStage();
  const save = document.getElementById("tag-editor-save") as HTMLButtonElement | null;
  if (save) save.disabled = tagEditorSaving || stage.invalid || stage.count === 0;
  const summary = document.getElementById("tag-editor-staged");
  if (summary) {
    summary.textContent = stage.invalid
      ? t("tags.name_required")
      : stage.count > 0
        ? t("tags.staged_count", { n: String(stage.count) })
        : "";
  }
  const emptyNote = document.querySelector<HTMLElement>("#tag-editor-list .tag-editor-empty");
  if (emptyNote) emptyNote.hidden = stage.adds.length > 0;
  const addInput = document.getElementById("tag-editor-new") as HTMLInputElement | null;
  const addBtn = document.getElementById("tag-editor-add-btn") as HTMLButtonElement | null;
  if (addInput) addInput.disabled = tagEditorSaving;
  if (addBtn) addBtn.disabled = tagEditorSaving;
  const addTyped = (addInput?.value.trim() ?? "") !== "";
  if (stage.count > 0 || stage.invalid || addTyped) dirtyDialogs.add(dlg);
  else dirtyDialogs.delete(dlg);
}

/** The staged state must have the LAST word over the generic
 *  dirty tracker: markDirtyFromEvent (a document bubble
 *  listener registered earlier in this module) marks this
 *  dialog dirty on ANY input/change — including typing that
 *  reverts a field to its original, and the `change` a field
 *  fires on blur when the ✕ click itself causes the blur.
 *  These listeners are registered after it (same phase,
 *  registration order), so within the very same event the
 *  flag is re-derived from the stage — synchronously, before
 *  any click handler can consult it. (A deferred sync lost
 *  exactly that race: blur-change re-marked dirty, the ✕
 *  click landed before the timer ran, and a reverted field
 *  still prompted.) */
function tagEditorSyncFromEvent(e: Event): void {
  const dlg = document.getElementById("tag-editor") as HTMLDialogElement | null;
  if (!dlg?.open) return;
  if (!(e.target as HTMLElement | null)?.closest?.("#tag-editor")) return;
  tagEditorSyncStage();
}
document.addEventListener("input", tagEditorSyncFromEvent);
document.addEventListener("change", tagEditorSyncFromEvent);

function tagEditorDialog(): HTMLDialogElement {
  let dlg = document.getElementById("tag-editor") as HTMLDialogElement | null;
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "tag-editor";
  dlg.className = "tag-editor";
  const x = document.createElement("button");
  x.type = "button";
  x.className = "modal-x";
  // v0.0.52: close-dialog (dismisses the closest dialog —
  // this one), NOT close-modal (which targets #modal, the
  // tree editor: from Manage the ✕ did nothing, from a tree
  // pencil it closed the modal behind this one).
  x.dataset.action = "close-dialog";
  x.setAttribute("aria-label", t("buttonboard.close_tag_editor"));
  x.textContent = "✕";
  const title = document.createElement("h2");
  title.id = "tag-editor-title";
  const intro = document.createElement("p");
  intro.className = "muted";
  intro.id = "tag-editor-intro";
  const list = document.createElement("div");
  list.className = "tag-editor-list";
  list.id = "tag-editor-list";
  const note = document.createElement("p");
  note.className = "muted tag-editor-note";
  note.id = "tag-editor-note";
  const addRow = document.createElement("div");
  addRow.className = "tag-editor-add";
  addRow.id = "tag-editor-add";
  const addLabel = document.createElement("label");
  addLabel.textContent = t("tags.add_label");
  const addInput = document.createElement("input");
  addInput.type = "text";
  addInput.id = "tag-editor-new";
  addInput.placeholder = t("tags.new_placeholder");
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn small";
  addBtn.id = "tag-editor-add-btn";
  addBtn.textContent = t("tags.add");
  addLabel.appendChild(addInput);
  addRow.append(addLabel, addBtn);
  // v0.0.52: the Save/Cancel footer (fixed at the bottom of
  // the flex column, under the add row). Cancel dismisses
  // through the same close-dialog path as the ✕, so the
  // dirty guard asks before dropping staged changes.
  const footer = document.createElement("div");
  footer.className = "tag-editor-footer";
  const summary = document.createElement("span");
  summary.className = "muted tag-editor-staged";
  summary.id = "tag-editor-staged";
  summary.setAttribute("aria-live", "polite");
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn";
  cancelBtn.dataset.action = "close-dialog";
  cancelBtn.textContent = t("ui.cancel");
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn primary";
  saveBtn.id = "tag-editor-save";
  saveBtn.disabled = true;
  saveBtn.textContent = t("tags.save");
  footer.append(summary, cancelBtn, saveBtn);
  dlg.append(x, title, intro, list, note, addRow, footer);
  document.body.appendChild(dlg);
  initTagEditorAutocomplete();
  addBtn.addEventListener("click", () => tagEditorStageAdd());
  addInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      tagEditorStageAdd();
    }
  });
  saveBtn.addEventListener("click", () => void tagEditorSave());
  list.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const row = target.closest(".tag-editor-row") as HTMLElement | null;
    if (!row) return;
    if (target.closest("[data-tag-delete]")) tagEditorToggleDelete(row);
    else if (target.closest("[data-tag-unstage-add]")) {
      row.remove();
      tagEditorSyncStage();
    }
  });
  // Typing (or an autocomplete pick, which dispatches a
  // bubbling input event) re-stages from the field values —
  // via the document listeners by tagEditorSyncStage, which
  // run after the generic dirty tracker (see there).
  return dlg;
}

async function tagEditorRefreshViews(): Promise<void> {
  await refreshBothNavs();
  notifyAd4Changed();
  await (window as unknown as { EURefreshButtonBoard?: () => Promise<void> }).EURefreshButtonBoard?.();
}

async function tagEditorLoad(): Promise<void> {
  const list = document.getElementById("tag-editor-list");
  if (!list) return;
  list.replaceChildren();
  let tags: { tag: string; count: number; in_list: boolean }[] = [];
  try {
    const res = await fetch(`/tags?scope=${encodeURIComponent(tagEditorScope)}`);
    if (!res.ok) throw new Error(String(res.status));
    tags = ((await res.json()) as { tags?: typeof tags }).tags ?? [];
  } catch {
    toast(t("tags.load_failed"), "error");
    tagEditorSyncStage();
    return;
  }
  if (tags.length === 0) {
    const p = document.createElement("p");
    p.className = "muted tag-editor-empty";
    p.textContent = t("tags.empty");
    list.appendChild(p);
    tagEditorSyncStage();
    return;
  }
  for (const { tag, count } of tags) {
    const row = document.createElement("div");
    row.className = "tag-editor-row";
    row.dataset.tag = tag;
    // v0.0.53 (item 4): the Save review modal names each
    // change's item count; keep the number on the row so
    // the review never parses localized count text.
    row.dataset.count = String(count);
    const name = document.createElement("span");
    name.className = "tag-editor-name";
    name.textContent = `#${tag}`;
    const countEl = document.createElement("span");
    countEl.className = "muted tag-editor-count";
    countEl.textContent = t("tags.items", { n: String(count) });
    const input = document.createElement("input");
    input.type = "text";
    input.value = tag;
    input.setAttribute("aria-label", t("buttonboard.new_name"));
    const badge = document.createElement("span");
    badge.className = "tag-editor-badge";
    badge.hidden = true;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn small danger";
    del.dataset.tagDelete = "1";
    del.setAttribute("aria-pressed", "false");
    del.textContent = t("tags.delete");
    row.append(name, countEl, input, badge, del);
    list.appendChild(row);
  }
  initTagEditorAutocomplete();
  tagEditorSyncStage();
}

/** A staged-add row (v0.0.52): a tag that exists only in
 *  the stage until Save posts it to the site list. Its name
 *  field stays editable; Remove un-stages it. */
function tagEditorAddRow(name: string): HTMLElement {
  const row = document.createElement("div");
  row.className = "tag-editor-row is-staged-add";
  row.dataset.tag = name;
  row.dataset.stagedAdd = "1";
  const nameEl = document.createElement("span");
  nameEl.className = "tag-editor-name";
  nameEl.textContent = `#${name}`;
  const countEl = document.createElement("span");
  countEl.className = "muted tag-editor-count";
  const input = document.createElement("input");
  input.type = "text";
  input.value = name;
  input.setAttribute("aria-label", t("buttonboard.new_name"));
  const badge = document.createElement("span");
  badge.className = "tag-editor-badge";
  badge.textContent = t("tags.staged_new");
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn small danger";
  remove.dataset.tagUnstageAdd = "1";
  remove.textContent = t("tags.remove");
  row.append(nameEl, countEl, input, badge, remove);
  return row;
}

/** Stage (or un-stage) a delete. Staging supersedes a
 *  staged rename on the same row: the name field resets to
 *  the original and disables until the delete is un-staged.
 *  No confirm here — the stage is reversible, Save is the
 *  commit, and the undo toast after Save brings the tag
 *  back (the v0.0.51 pre-delete confirm guarded an immediate
 *  apply; there is nothing immediate left to guard). */
function tagEditorToggleDelete(row: HTMLElement): void {
  const staging = !row.classList.contains("is-staged-delete");
  row.classList.toggle("is-staged-delete", staging);
  if (staging) {
    const input = row.querySelector<HTMLInputElement>("input");
    if (input) input.value = row.dataset.tag ?? "";
  }
  tagEditorSyncStage();
}

/** Stage an add from the Add box. A name already listed
 *  (a server row, or a staged add under its current field
 *  value) is pointed at instead of duplicated. */
function tagEditorStageAdd(): void {
  const input = document.getElementById("tag-editor-new") as HTMLInputElement | null;
  const name = tagEditorNorm(input?.value ?? "");
  if (!name) return;
  if (!tagEditorNameValid(name)) {
    toast(t("tags.name_required"), "error");
    return;
  }
  const existing = [...document.querySelectorAll<HTMLElement>("#tag-editor-list .tag-editor-row")].find((r) => {
    const cur = r.dataset.stagedAdd === "1"
      ? tagEditorNorm(r.querySelector<HTMLInputElement>("input")?.value ?? "")
      : (r.dataset.tag ?? "");
    return cur.toLowerCase() === name.toLowerCase();
  });
  if (input) input.value = "";
  if (existing) {
    toast(t("tags.already_listed"));
    existing.scrollIntoView({ block: "nearest" });
    existing.querySelector<HTMLInputElement>("input")?.focus();
    tagEditorSyncStage();
    return;
  }
  const list = document.getElementById("tag-editor-list");
  if (!list) return;
  const row = tagEditorAddRow(name);
  list.appendChild(row);
  initTagEditorAutocomplete();
  tagEditorSyncStage();
  row.scrollIntoView({ block: "nearest" });
  row.querySelector<HTMLInputElement>("input")?.focus();
}

async function tagEditorPost(path: string, body: Record<string, string>): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    /* error bodies are plain text; handled by caller */
  }
  return { ok: res.ok, data };
}

function tagEditorShowUndo(data: Record<string, unknown>): void {
  const token = data.undo_token;
  if (typeof token === "string" && token) {
    window.Ad4Undo?.show(token, typeof data.undo_label === "string" ? data.undo_label : t("tags.manage_heading"));
  }
}

/** Re-apply the un-applied remainder of a Save onto the
 *  freshly loaded rows (v0.0.52): failed renames refill
 *  their name fields, failed deletes re-mark their rows,
 *  failed adds re-appear as staged rows. A rename whose
 *  source row no longer exists (an earlier applied change
 *  already moved it) is moot and drops out. */
function tagEditorReapplyStage(failed: TagStage): void {
  const list = document.getElementById("tag-editor-list");
  if (!list) return;
  const rowFor = (tag: string) =>
    list.querySelector<HTMLElement>(`.tag-editor-row[data-tag="${CSS.escape(tag)}"]:not([data-staged-add])`);
  for (const r of failed.renames) {
    const input = rowFor(r.from)?.querySelector<HTMLInputElement>("input");
    if (input) input.value = r.to;
  }
  for (const tag of failed.deletes) {
    rowFor(tag)?.classList.add("is-staged-delete");
  }
  for (const tag of failed.adds) {
    const listed = [...list.querySelectorAll<HTMLElement>(".tag-editor-row")].some(
      (r) => (r.dataset.tag ?? "").toLowerCase() === tag.toLowerCase(),
    );
    if (!listed) list.appendChild(tagEditorAddRow(tag));
  }
  initTagEditorAutocomplete();
}

/** v0.0.53 (item 4): the Save review. Save no longer
 *  applies on the spot — it first opens the shared confirm
 *  modal listing every staged change in plain language
 *  (renames with their item counts, a merge called out
 *  when the target tag already exists, deletes, adds) and
 *  naming the scope, so the whole set can be read over
 *  before it touches the many records a tag change
 *  rewrites. Cancel resolves false and the caller returns
 *  with the stage exactly as it was — nothing here mutates
 *  the rows. */
async function tagEditorReview(stage: TagStage): Promise<boolean> {
  const counts = new Map<string, string>();
  const existing = new Set<string>();
  document.querySelectorAll<HTMLElement>("#tag-editor-list .tag-editor-row").forEach((row) => {
    const tag = (row.dataset.tag ?? "").toLowerCase();
    if (!tag) return;
    if (row.dataset.count !== undefined) counts.set(tag, row.dataset.count);
    if (row.dataset.stagedAdd !== "1") existing.add(tag);
  });
  const items = (tag: string): string => t("tags.items", { n: counts.get(tag.toLowerCase()) ?? "0" });
  const lines: string[] = [];
  for (const r of stage.renames) {
    const merges = existing.has(r.to.toLowerCase()) && r.to.toLowerCase() !== r.from.toLowerCase();
    lines.push(t(merges ? "tags.review_rename_merge" : "tags.review_rename", {
      from: r.from, to: r.to, items: items(r.from),
    }));
  }
  for (const tag of stage.deletes) {
    lines.push(t("tags.review_delete", { tag, items: items(tag) }));
  }
  for (const tag of stage.adds) {
    lines.push(t("tags.review_add", { tag }));
  }
  const intro = tagEditorScope === "all"
    ? t("tags.review_intro_all")
    : t("tags.review_intro_in", { name: tagEditorLabel });
  return confirmDialog(t("tags.review_title"), `${intro}\n\n${lines.join("\n")}`, t("tags.save"), t("ui.cancel"));
}

/** Save (v0.0.52): apply the staged set sequentially —
 *  renames, then deletes, then adds (see the header note) —
 *  through the v0.0.51 endpoints, showing each applied
 *  change's undo toast as it lands. Full success closes the
 *  modal; a partial failure keeps it open with the failed
 *  changes still staged on the re-fetched list. v0.0.53:
 *  the review modal (tagEditorReview) stands between the
 *  Save click and the first write. */
async function tagEditorSave(): Promise<void> {
  if (tagEditorSaving) return;
  const stage = tagEditorCollectStage();
  if (stage.invalid || stage.count === 0) return;
  // Hold the saving flag across the review so a double
  // Save click cannot stack two reviews; Cancel releases
  // it with the stage untouched.
  tagEditorSaving = true;
  tagEditorSyncStage();
  if (!(await tagEditorReview(stage))) {
    tagEditorSaving = false;
    tagEditorSyncStage();
    return;
  }
  const failed: TagStage = { renames: [], deletes: [], adds: [], invalid: false, count: 0 };
  let applied = 0;
  const apply = async (path: string, body: Record<string, string>): Promise<boolean> => {
    try {
      const { ok, data } = await tagEditorPost(path, body);
      if (!ok) return false;
      tagEditorShowUndo(data);
      applied++;
      return true;
    } catch {
      return false;
    }
  };
  for (const r of stage.renames) {
    if (!(await apply("/tags/rename", { scope: tagEditorScope, from: r.from, to: r.to }))) failed.renames.push(r);
  }
  for (const tag of stage.deletes) {
    if (!(await apply("/tags/delete", { scope: tagEditorScope, tag }))) failed.deletes.push(tag);
  }
  for (const tag of stage.adds) {
    if (!(await apply("/tags/add", { tag }))) failed.adds.push(tag);
  }
  tagEditorSaving = false;
  failed.count = failed.renames.length + failed.deletes.length + failed.adds.length;
  if (applied > 0) await tagEditorRefreshViews();
  const dlg = document.getElementById("tag-editor") as HTMLDialogElement | null;
  if (failed.count === 0) {
    // A save never asks: close directly, guard flag cleared.
    if (dlg) {
      clearDirty(dlg);
      closeDialog(dlg);
    }
    return;
  }
  toast(t("tags.change_failed"), "error");
  // The user may have discarded mid-save (Cancel stays live
  // while applying); the applied changes and their undo
  // toasts stand, and there is no stage left to restore.
  if (!dlg?.open) return;
  await tagEditorLoad();
  tagEditorReapplyStage(failed);
  tagEditorSyncStage();
}

function openTagEditor(scope: string, label: string): void {
  tagEditorScope = scope;
  tagEditorLabel = label;
  // v0.0.52: every open starts with an empty stage — the
  // list reload below rebuilds the rows, and the Add box
  // (the one staged-state survivor outside the list) clears.
  tagEditorSaving = false;
  const addInput = document.getElementById("tag-editor-new") as HTMLInputElement | null;
  if (addInput) addInput.value = "";
  const dlg = tagEditorDialog();
  const title = document.getElementById("tag-editor-title");
  if (title) title.textContent = scope === "all" ? t("tags.title_all") : t("tags.title_in", { name: label });
  const intro = document.getElementById("tag-editor-intro");
  if (intro) intro.textContent = scope === "all" ? t("tags.intro_all") : t("tags.intro");
  const note = document.getElementById("tag-editor-note");
  if (note) note.textContent = scope === "all" ? t("tags.zero_note") : "";
  const addRow = document.getElementById("tag-editor-add");
  // The site tag list is a site-scope concept; a personal
  // list's editor renames/deletes its own tags only.
  if (addRow) addRow.hidden = scope.startsWith("my:");
  openDialog("tag-editor");
  void tagEditorLoad();
  void dlg;
}

// Every Tag Editor entry point is a plain button carrying
// the scope — one delegated handler opens the shared modal.
document.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-tag-editor]");
  if (!btn) return;
  e.preventDefault();
  openTagEditor(btn.dataset.tagScope ?? "all", btn.dataset.tagLabel ?? "");
});

// v0.0.71 (item 2): the tree rename modal's "Edit tree icon"
// button expands the shared Icon editor INSIDE the modal
// (admin.rs tree_rename_form renders it hidden, preselected
// with the tree's current icon) — expanding in place keeps
// an unsaved name/autosort edit alive, where swapping the
// modal content would throw it away. The pick saves with
// the Rename submit; initIconPicker (htmx:afterSwap) has
// already wired the grid by the time this can be clicked.
document.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-tree-icon-toggle]");
  if (!btn) return;
  e.preventDefault();
  const panel = document.getElementById(btn.getAttribute("aria-controls") ?? "");
  if (!panel) return;
  const open = panel.hidden;
  panel.hidden = !open;
  btn.setAttribute("aria-expanded", open ? "true" : "false");
  if (open) panel.querySelector<HTMLInputElement>(".icon-search")?.focus();
});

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
      t("ui.delete_protected_title", { kind }),
      t("ui.delete_protected_msg", { name }),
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
  const r = t.getBoundingClientRect();
  // v0.0.46 (item 6): a click INSIDE the dialog's box is never a
  // backdrop click — but it can still TARGET the dialog element
  // itself: clicks on the dialog's own padding, on gaps between
  // its children, and on replaced elements like the help modal's
  // <video> (whose surface the browser attributes to the dialog
  // in some paths) all land here with target === dialog while
  // being plainly INSIDE the box. Figa hit exactly that: clicking
  // around inside the Welcome modal closed it. The old test —
  // "target is the dialog" — cannot tell an inside click from a
  // backdrop click; the coordinates can. Only a click OUTSIDE
  // the box is a backdrop click.
  if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
  // A click whose target IS the <dialog> landed on its backdrop —
  // but the bottom-right ~20px is the native CSS `resize: both`
  // grip, not the backdrop: a resize release lands there and must
  // not close the dialog (measured 2026-11-28: elementFromPoint on
  // the shared grip returns the <dialog> itself while native resize
  // is on — the ButtonBoard modal's resize grip). A genuine backdrop
  // click in that corner is ignored too; that corner is the resize
  // zone, not content, so in practice nothing is lost. (The rect
  // check above already covers the corner when the dialog is the
  // click's coordinate home; this stays for the portaled cases.)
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
  body.innerHTML = t("ui.loading");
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
    .catch(() => { body.innerHTML = `<p class="err">${t("ui.widget_load_failed")}</p>`; });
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
      hint.textContent = t("ui.console_cleared");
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
      toast(t("ui.widget_needs_title"));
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
      toast(t("ui.widget_save_failed_retry"));
      return;
    }
    if (!res.ok) {
      toast((await res.text()).trim() || t("ui.widget_save_failed"));
      return;
    }
    const dlg = dialog("widget-modal");
    clearDirty(dlg);
    // v0.0.40: widget edits are undoable — the undo toast
    // replaces the plain one when the server sent a token.
    if (!undoFromResponse(res, title)) toast(t("ui.widget_saved"));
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
  body.innerHTML = t("ui.loading");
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
    .catch(() => { body.innerHTML = `<p class="err">${t("ui.navjs_load_failed")}</p>`; });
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
  // v0.0.51 (item 4): a maximised modal un-maximises when a
  // title DRAG actually starts (pointer movement past a small
  // threshold), not on pointerdown. Un-maximising on
  // pointerdown moved the title out from under the pointer,
  // so the second click of a double-click-to-restore landed
  // on the backdrop and CLOSED the modal instead of restoring
  // it. With the threshold, a double-click's two stationary
  // presses leave the modal maximised and the dblclick
  // handler restores it; a real drag still un-maximises first,
  // as users expect from a title drag.
  const wasMaximized = el.classList.contains("maximized") || el.dataset.ad4Maximized === "1";
  let startX = e.clientX;
  let startY = e.clientY;
  let startLeft = 0;
  let startTop = 0;
  let dragging = false;
  const begin = (ev: PointerEvent) => {
    if (wasMaximized) {
      toggleModalMaximized(el);
      // The modal just shrank back to its prior geometry:
      // re-anchor the drag there so it follows the pointer
      // from where it now sits instead of jumping.
      startX = ev.clientX;
      startY = ev.clientY;
    }
    const rect = el.getBoundingClientRect();
    startLeft = rect.left;
    startTop = rect.top;
    // position:fixed at the current rect FIRST: a static element
    // (CopyPasta's .cp-modal, a flex item in its overlay) ignores
    // left/top entirely, which is the whole v0.0.4 §2 bug. A <dialog>
    // is already absolutely positioned by the browser, so this is a
    // no-op for it — except it also pins the rect, so the browser's
    // centering stops fighting the drag.
    el.style.position = "fixed";
    el.style.margin = "0";
    el.style.transform = "none";
    // v0.0.44 (Overhaul A): the drag math stays in VISUAL px
    // (rect + pointer space, which clampModalPos also uses); the
    // style writes convert with toLayoutPx (see UI_ZOOM).
    const at = clampModalPos(startLeft, startTop);
    el.style.left = `${toLayoutPx(at.left)}px`;
    el.style.top = `${toLayoutPx(at.top)}px`;
    dragging = true;
  };
  handle.setPointerCapture(e.pointerId);
  // A modal that is not maximised starts its drag at
  // pointerdown exactly as before (position:fixed at its
  // rect immediately); only the maximised case waits for
  // real movement, for the double-click reason above.
  if (!wasMaximized) begin(e);
  const move = (ev: PointerEvent) => {
    if (!dragging) {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
      begin(ev);
    }
    const p = clampModalPos(startLeft + ev.clientX - startX, startTop + ev.clientY - startY);
    el.style.left = `${toLayoutPx(p.left)}px`;
    el.style.top = `${toLayoutPx(p.top)}px`;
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
 *  dataset and restore it, since they have no such class.
 *
 *  v0.0.51 (item 4) — why the ButtonBoard folder modal never
 *  truly maximised, three stacked causes, all fixed here:
 *  (1) The BB inline script calls Ad4Modal.makeDraggable on
 *      the modal (binding its own dblclick on the head) AND
 *      the delegated document dblclick handler below also
 *      fired for the .modal-title inside that head — two
 *      toggles per double-click, net no-op. makeDraggable now
 *      marks the element ad4DragManaged and the delegated
 *      handlers skip managed dialogs, so exactly one binding
 *      owns each modal.
 *  (2) Size caps ate the geometry: `#bb-modal { max-width:
 *      min(56rem, 94vw) }` (an ID rule) beats the class's
 *      width, and a manual resize's leftover inline
 *      width/height beats it too. Maximising now writes the
 *      full geometry inline (inline beats ID rules), caps
 *      included, for every modal.
 *  (3) vw/vh do not account for the 90% CSS zoom: 96vw
 *      resolves against the unzoomed viewport and renders at
 *      86.4% of the visual width. The geometry is therefore
 *      computed in visual px and written through toLayoutPx,
 *      like every other modal coordinate since v0.0.44.
 *  The full prior inline geometry (position included) is
 *  saved and restored exactly, so the second double-click
 *  returns the modal to where it was — dragged position and
 *  manual size included. */
function toggleModalMaximized(el: HTMLElement) {
  const saveGeom = () => {
    el.dataset.ad4Left = el.style.left;
    el.dataset.ad4Top = el.style.top;
    el.dataset.ad4Margin = el.style.margin;
    el.dataset.ad4Width = el.style.width;
    el.dataset.ad4Height = el.style.height;
    el.dataset.ad4MaxWidth = el.style.maxWidth;
    el.dataset.ad4MaxHeight = el.style.maxHeight;
    el.dataset.ad4Position = el.style.position;
    const r = el.getBoundingClientRect();
    el.dataset.ad4RectW = String(r.width);
    el.dataset.ad4RectH = String(r.height);
  };
  const restoreGeom = () => {
    el.style.left = el.dataset.ad4Left ?? "";
    el.style.top = el.dataset.ad4Top ?? "";
    el.style.margin = el.dataset.ad4Margin ?? "";
    el.style.maxWidth = el.dataset.ad4MaxWidth ?? "";
    el.style.maxHeight = el.dataset.ad4MaxHeight ?? "";
    el.style.position = el.dataset.ad4Position ?? "";
    // A dialog whose size was content-driven (no inline
    // width/height) can come back a different size: its
    // content may have grown while maximised (the kanban
    // card editor does). Pin the exact prior rect so restore
    // means restore; the dialog scrolls internally if the
    // content no longer fits, exactly as after a manual
    // resize. Div modals keep their CSS sizing (explicit
    // widths, internal scroll areas — restore is exact by
    // construction there).
    if (el instanceof HTMLDialogElement) {
      el.style.width = el.dataset.ad4Width || `${toLayoutPx(Number(el.dataset.ad4RectW || 0))}px`;
      el.style.height = el.dataset.ad4Height || `${toLayoutPx(Number(el.dataset.ad4RectH || 0))}px`;
    } else {
      el.style.width = el.dataset.ad4Width ?? "";
      el.style.height = el.dataset.ad4Height ?? "";
    }
  };
  const applyMaximized = () => {
    const w = `${toLayoutPx(window.innerWidth * 0.96)}px`;
    const h = `${toLayoutPx(window.innerHeight * 0.92)}px`;
    el.style.position = "fixed";
    el.style.margin = "0";
    el.style.left = `${toLayoutPx(window.innerWidth * 0.02)}px`;
    el.style.top = `${toLayoutPx(window.innerHeight * 0.04)}px`;
    el.style.width = w;
    el.style.height = h;
    el.style.maxWidth = w;
    el.style.maxHeight = h;
  };
  if (el instanceof HTMLDialogElement) {
    if (el.classList.contains("maximized")) {
      el.classList.remove("maximized");
      restoreGeom();
      return;
    }
    saveGeom();
    el.classList.add("maximized");
    applyMaximized();
    return;
  }
  if (el.dataset.ad4Maximized === "1") {
    delete el.dataset.ad4Maximized;
    restoreGeom();
    return;
  }
  el.dataset.ad4Maximized = "1";
  saveGeom();
  applyMaximized();
}

/** Drag a modal by its header/title bar (makeDraggable), and add a
 *  bottom-right resize grip (makeResizable). Both are idempotent
 *  per element (dataset guards), so calling them again after a
 *  re-render never double-binds. `handleSelector` defaults to the
 *  shell dialogs' `.modal-title`; CopyPasta passes ".cp-modal-head". */
function makeModalDraggable(el: HTMLElement, handleSelector = ".modal-title") {
  // v0.0.51 (item 4): claim ownership. The delegated document
  // handlers below cover every <dialog> by default; a modal
  // wired here (the ButtonBoard folder modal, CopyPasta's div
  // modals) must be owned by THIS binding alone, or a title
  // double-click toggles maximise twice (once per binding)
  // and nets to nothing — the BB modal's actual bug.
  el.dataset.ad4DragManaged = "1";
  el.querySelectorAll<HTMLElement>(handleSelector).forEach((handle) => {
    if (handle.dataset.ad4DragBound) return;
    handle.dataset.ad4DragBound = "1";
    handle.addEventListener("pointerdown", (e) => startModalDrag(el, handle, e));
    handle.addEventListener("dblclick", (e) => {
      if ((e.target as HTMLElement | null)?.closest?.("button, input, select, textarea, a, [contenteditable]")) return;
      toggleModalMaximized(el);
    });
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
  grip.title = t("ui.drag_to_resize");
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
      // v0.0.44 (Overhaul A): startW/startH and the pointer
      // deltas are VISUAL px; the min/max bounds and the style
      // writes are LAYOUT px — convert the visual target with
      // toLayoutPx, then clamp in layout space (window sizes
      // divided by UI_ZOOM are the layout viewport).
      el.style.width = `${Math.min(Math.max(240, toLayoutPx(startW + ev.clientX - startX)), (window.innerWidth / UI_ZOOM) * 0.96)}px`;
      el.style.height = `${Math.min(Math.max(160, toLayoutPx(startH + ev.clientY - startY)), (window.innerHeight / UI_ZOOM) * 0.92)}px`;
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
  // v0.0.51 (item 4): a dialog wired through
  // Ad4Modal.makeDraggable (the ButtonBoard folder modal) is
  // owned by that binding — handling it here too would start
  // the drag twice and toggle maximise twice per double-click.
  if (dlg.dataset.ad4DragManaged) return;
  startModalDrag(dlg, title, e);
});

// Double-click the title: maximize / restore (delegated, same
// coverage as the drag above).
document.addEventListener("dblclick", (e) => {
  const title = (e.target as HTMLElement).closest(".modal-title") as HTMLElement | null;
  if (!title) return;
  const dlg = title.closest("dialog") as HTMLDialogElement | null;
  if (!dlg || !dlg.open) return;
  if (dlg.dataset.ad4DragManaged) return;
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
      toast(t("ui.panel_order_save_failed"));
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
      toast(t("ui.panel_order_saved"));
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
      toast(t("ui.confirm_unavailable"));
      return;
    }
    let ok = false;
    try {
      ok = await ask(t("ui.post_clone_title"), t("ui.post_clone_msg"));
    } catch {
      return;
    }
    if (!ok) return;
  }
  const res = await fetch(`/panels/board/posts/${encodeURIComponent(id)}/${action}`, { method: "POST" });
  if (!res.ok) { toast(t("ui.that_didnt_work")); return; }
  const view = boardViewFromPage();
  await reloadBoard(view.single, view.size, view.sort);
  // v0.0.40: clone / pin / protect are undoable now — the undo
  // toast replaces the plain one when the server sent a token.
  const postTitle = btn.closest("[data-post-id]")?.querySelector(".post-title, summary")?.textContent?.trim() || "post";
  if (!undoFromResponse(res, postTitle)) {
    toast(action === "clone" ? t("ui.post_cloned") : action === "pin" ? t("ui.pin_toggled") : t("ui.protection_toggled"));
  }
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
    t("ui.this_post");
  const ask = window.Ad4ConfirmDelete;
  if (typeof ask !== "function") {
    toast(t("ui.confirm_unavailable"));
    return;
  }
  let ok = false;
  try {
    ok = await ask("post", postTitle, isProtected, t("ui.post_delete_title"), t("ui.post_delete_msg"));
  } catch {
    return;
  }
  if (!ok) return;
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) { toast(t("ui.post_delete_failed")); return; }
  const view = boardViewFromPage();
  await reloadBoard(view.single, view.size, view.sort);
  // v0.0.30 §undo-delete: the server stashed the post and answers
  // with the undo token — offer Undo instead of the plain toast.
  // (The confirm still says "cannot be undone": that wording is
  // what the protected-delete harness asserts, and it is true
  // once the 20-second window closes.)
  if (!undoFromResponse(res, postTitle)) toast(t("ui.post_deleted"));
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
// The grip only renders for board read/write viewers (board
// mod.rs, v0.0.75 two modes), so a read-only/anonymous drag
// cannot start; move_post refuses it server-side too.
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
      toast(t("ui.pinned_posts_hint"));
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
    const srcTitle = titleOf(id) || t("ui.this_post");
    const where = before === null
      ? t("ui.at_end_board")
      : t(after ? "ui.where_below" : "ui.where_above", { title: titleOf(before) || t("ui.that_post") });
    const ok = window.EUConfirm
      ? await window.EUConfirm(t("ui.move_post_title"), t("ui.move_put", { title: srcTitle, where }), t("ui.move"))
      : true;
    if (!ok) return;
    const res = await fetch(`/panels/board/posts/${encodeURIComponent(id)}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ before }),
    });
    if (!res.ok) { toast(t("ui.post_move_failed")); return; }
    const view = boardViewFromPage();
    await reloadBoard(view.single, view.size, view.sort, view.page);
    // v0.0.40: post moves are undoable (the order stash).
    if (!undoFromResponse(res, srcTitle)) toast(t("ui.post_moved"));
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
      toast(t("ui.pinned_widgets_hint"));
      return;
    }
    const nameOf = (r: HTMLElement | null): string =>
      r?.querySelector(".widget-name")?.textContent?.trim() ?? "";
    const where = before === null
      ? t("ui.at_end_list")
      : t(after ? "ui.where_below" : "ui.where_above", { title: nameOf(list.querySelector<HTMLElement>(`[data-widget-row="${CSS.escape(before)}"]`)) || t("ui.that_widget") });
    const ok = window.EUConfirm
      ? await window.EUConfirm(t("ui.move_widget_title"), t("ui.move_put", { title: nameOf(srcRow) || t("ui.this_widget"), where }), t("ui.move"))
      : true;
    if (!ok) return;
    const res = await fetch(`/panels/widgets/${encodeURIComponent(id)}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ before }),
    });
    if (!res.ok) {
      toast(t("ui.widget_move_failed"));
      return;
    }
    (list as HTMLElement).innerHTML = await res.text();
    if (window.htmx) window.htmx.process(list as HTMLElement);
    // v0.0.40: widget moves are undoable (the order stash).
    if (!undoFromResponse(res, nameOf(srcRow) || t("ui.widget_fallback"))) toast(t("ui.widget_moved"));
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
  toast(t("ui.search_field_required"));
});

document.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest("#expand-all-trees") as HTMLElement | null;
  if (!btn) return;
  const subs = $$("details.subtree") as HTMLDetailsElement[];
  const anyClosed = subs.some((d) => !d.open);
  subs.forEach((d) => { d.open = anyClosed; });
  btn.textContent = anyClosed ? t("ui.collapse_all") : t("ui.expand_all");
});

// ------------------------------------------------------------------
// Sidebar tree: flyout menus (v3.3 §1, hover added in v3.7 §4)
// ------------------------------------------------------------------
//
// TWO ways to open a submenu, and they mean different things:
//   * HOVER a parent row -> its submenu opens after a short beat
//     (150 ms, so sweeping the mouse across rows doesn't flicker
//     panels open) and closes when the mouse leaves the whole
//     hover unit — row, action cluster/strip, panel, nested
//     panels, and the travel gaps between them (v0.0.53 item 2;
//     a generous grace, at least the Manage flyout-close
//     setting). Hover-opened flyouts are NOT pinned.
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
    // v0.0.58 (item 5): the rail tree's list moves back out of the
    // panel into its <details>, ahead of the (now hidden, empty)
    // flyout — the twin of the move-in in openFlyout. Without it
    // an un-collapse would show an empty tree: the list would sit
    // inside a display:none panel instead of under its header.
    if (typeof home.matches === "function" && home.matches("details.side-bookmarks")) {
      const list = flyout.querySelector(":scope > ul.side-bookmarks-list, :scope > section.user-bookmarks") as HTMLElement | null;
      if (list) home.insertBefore(list, flyout);
    }
  }
}

function closeAllFlyouts() {
  // Snapshot: closing mutates the live list.
  openFlyouts().forEach((f) => closeFlyout(f));
  // v0.0.53 (item 2): every close-all path (outside click,
  // scroll, resize, nav refresh, widget launch) ends the
  // hover unit too — the next hover anchors fresh.
  resetHoverUnit();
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
    // v0.0.44 (Fix 1): when this trigger's action strip is open
    // (it hangs directly below the trigger), the panel drops
    // below the strip instead of overlapping it. The offset is
    // measured from the live strip; the position is fixed at
    // open time, so the panel does not jump when the strip
    // later closes.
    if (openStrip && stripHome.get(openStrip) === row) {
      top += openStrip.offsetHeight * UI_ZOOM + 4;
    }
  } else {
    // v0.0.53 (item 2) / v0.0.54 (item 2): in left mode a LEAF
    // row's action cluster hangs between the row and its flyout
    // (row → cluster → flyout, one menu), so the panel starts to
    // the RIGHT of the cluster's reserved slot instead of
    // overlapping it. The reserve is the cluster's measured width
    // (cached when it opens; a close default until then) plus its
    // 4px offset from the row. A PARENT row has no cluster any
    // more (its actions ride in the flyout itself), so
    // clusterReserveFor returns 0 for it and the panel sits
    // directly right of the row.
    left = rect.right + GAP + clusterReserveFor(row);
    top = rect.top;
  }
  // v0.0.44 (Overhaul A): all math here is in VISUAL px (rect
  // space, the same space as window.innerWidth/Height); the
  // flyout's own size is offsetWidth/Height (LAYOUT px), so it
  // is scaled by UI_ZOOM before use, and the final style writes
  // convert back with toLayoutPx. With UI_ZOOM == 1 (no CSS
  // zoom) every conversion is the identity.
  flyout.style.left = `${toLayoutPx(left)}px`;
  flyout.style.top = `${toLayoutPx(top)}px`;
  // Measure now that it is visible (openFlyout un-hides it first),
  // then clamp into the viewport.
  const h = flyout.offsetHeight * UI_ZOOM;
  const w = flyout.offsetWidth * UI_ZOOM;
  if (top + h > window.innerHeight - GAP) top = Math.max(GAP, window.innerHeight - h - GAP);
  if (left + w > window.innerWidth - GAP) {
    if (flyout.dataset.downward === "1") {
      left = Math.max(GAP, rect.right - w);
    } else {
      // No room on the right: flip to the left side of the row
      // (v0.0.53: past the cluster's slot too — at the right
      // edge the cluster flips to the row's left, and the
      // panel belongs beyond it, same row → cluster → flyout
      // order mirrored).
      const flipped = rect.left - w - GAP - clusterReserveFor(row);
      left = flipped >= GAP ? flipped : Math.max(GAP, window.innerWidth - w - GAP);
    }
  }
  if (left < GAP) left = GAP;
  if (top < GAP) top = GAP;
  flyout.style.left = `${toLayoutPx(left)}px`;
  flyout.style.top = `${toLayoutPx(top)}px`;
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

/** v0.0.49 (item 6): pin the open flyout chain that `el` lives in —
 *  `el`'s own submenu when that is the open one (a parent row's
 *  action button), else the panel containing `el` (a leaf row's
 *  button, a My Bookmarks head button), with all of that panel's
 *  ancestors. No-op when no flyout around `el` is open. This is
 *  the pin the v0.0.47 link-click path applied to links, shared:
 *  an action launched FROM a flyout (pencil edit, row clone, +)
 *  engages the menu exactly as much as a link click does, and
 *  the modal flow it opens (edit form, clone/delete confirm)
 *  must find the chain still open when it finishes — most
 *  visibly the delete flow, whose ~600 ms red flash
 *  (.nav-deleting) plays on a row inside the panel. */
function pinFlyoutChainFor(el: HTMLElement) {
  const node = el.closest(".tree-node") as HTMLElement | null;
  const own = node ? flyoutOf(node) : null;
  if (own && own.classList.contains("open")) {
    pinFlyoutChain(own, el);
    return;
  }
  const panel = containingFlyout(el);
  if (panel) pinFlyoutChain(panel, el);
}

// ------------------------------------------------------------------
// v0.0.76 (item 2) — login restores the pinned-open folder, and
// ONLY then skips the search autofocus. Lock's scenario: logged
// out, click a left-nav folder to pin it open, then decide to
// log in — after login the pinned folder should be open again
// and search should NOT be autofocused. A normal login (no
// pinned folder) keeps the autofocus exactly as before.
//
// Mechanism: the pinned chain (outermost first, as node/tree
// ids — the same identities revealNavNode uses) is snapshotted
// into sessionStorage when login STARTS, and consumed once on
// the first logged-in load, where the chain re-opens pinned
// and autofocusHomeSearch is skipped (init, below). Why
// sessionStorage: it survives the login POST's full-page
// reload in this tab, and dies with the tab — a pin from
// yesterday's tab can never resurrect. A 15-minute expiry
// covers the abandoned-modal case inside one tab session.
//
// When the snapshot is taken matters: clicking the Log in
// button is a click OUTSIDE the flyout, so the click-elsewhere
// closer shuts the pinned flyout before the modal even opens.
// The snapshot therefore runs in the CAPTURE phase of that
// click, before any bubble-phase closer. The `\` shortcut
// path snapshots in toggleLoginModal (no click, pin still
// open), and the login form's submit snapshots again if a pin
// is somehow still open (the /login page path, where the nav
// pin can be made on that page). Cancel/Esc in the modal
// restores the pin in place and clears the snapshot —
// cancelling a login must not cost the folder you pinned.
// A failed login keeps the snapshot, so the retry still
// restores. If the folder is gone or not visible to the
// logged-in user, nothing restores and search autofocuses as
// usual — the restore never invents a folder.

type PinnedFlyoutRef = { kind: "node" | "tree"; id: string };
const LOGIN_PIN_KEY = "eu_login_pinned_flyout";
const LOGIN_PIN_MAX_AGE_MS = 15 * 60 * 1000;
let loginFormSubmitted = false;

/** The currently pinned flyout chain, outermost first, as
 *  stable ids: a folder row is its node id (`data-id`), a
 *  tree section (rail flyout / top-nav dropdown) is its
 *  registry id (`data-tree-id` / `data-nav-section`). */
function pinnedFlyoutChain(): PinnedFlyoutRef[] {
  return Array.from(pinnedFlyouts)
    .filter((f) => f.classList.contains("open"))
    .sort((a, b) => flyoutAncestors(a).size - flyoutAncestors(b).size)
    .map((f): PinnedFlyoutRef | null => {
      const home = flyoutHomes.get(f);
      if (!home) return null;
      if (home.dataset.id) return { kind: "node", id: home.dataset.id };
      const tree = home.dataset.treeId ?? home.dataset.navSection;
      if (tree) return { kind: "tree", id: tree };
      return null;
    })
    .filter((r): r is PinnedFlyoutRef => r !== null);
}

/** Snapshot the pinned chain for the login reload. With
 *  `clearIfNone`, finding no pin erases any older snapshot
 *  (the Log in click: this login starts with no pin, so it
 *  is a normal login and must autofocus). Without it, an
 *  existing snapshot stands (the modal-open / submit paths,
 *  where the pin may already have been closed by the click
 *  that started login). Logged-in viewers never snapshot:
 *  the account menu is not a login. */
function snapshotLoginPinnedFlyout(clearIfNone: boolean) {
  if (loggedIn()) return;
  try {
    const chain = pinnedFlyoutChain();
    if (chain.length) {
      sessionStorage.setItem(LOGIN_PIN_KEY, JSON.stringify({ at: Date.now(), chain }));
    } else if (clearIfNone) {
      sessionStorage.removeItem(LOGIN_PIN_KEY);
    }
  } catch { /* sessionStorage unavailable: login just behaves as before */ }
}

/** Re-open a snapshotted chain, pinned, in the ACTIVE nav.
 *  Returns true only when the DEEPEST folder restored — a
 *  partial chain (an ancestor opened, the folder itself
 *  gone/hidden) does not count, so search still autofocuses
 *  and the user is not left staring at a half-restore.
 *  Homes are all resolved BEFORE opening anything: opening
 *  a flyout moves its panel (and the nested rows inside it)
 *  to <body>, so resolving level by level would lose the
 *  deeper rows. Ids are duplicated across the sidebar and
 *  top-nav copies, so resolution is scoped to the active
 *  nav root — the same rule revealNavNode's callers use. */
function restorePinnedFlyoutChain(chain: PinnedFlyoutRef[]): boolean {
  const root = document.querySelector(
    document.body.classList.contains("nav-top") ? ".topnav" : ".side-nav",
  ) as HTMLElement | null;
  if (!root || !chain.length) return false;
  const homes = chain.map((ref) => (ref.kind === "node"
    ? root.querySelector(`li.tree-node[data-id="${CSS.escape(ref.id)}"]`)
    : root.querySelector(`details[data-tree-id="${CSS.escape(ref.id)}"], .topnav-root[data-nav-section="${CSS.escape(ref.id)}"]`)
  ) as HTMLElement | null);
  if (!homes[homes.length - 1]) return false;
  let deepestRestored = false;
  homes.forEach((home, i) => {
    if (!home) return;
    const last = i === homes.length - 1;
    // The tree section holding this row must be open or the
    // row has no measurable place to pin against (the
    // revealNavNode rule). Opening it is the user's own
    // pinned intent, so it wins over the section defaults.
    const section = home.closest("details[data-tree-id]") as HTMLDetailsElement | null;
    if (section && section !== home) section.open = true;
    if (home instanceof HTMLDetailsElement && !railActive()) {
      // Expanded sidebar: a tree "pin" is just the open
      // section (its flyout form only exists in the rail).
      home.open = true;
      if (last) deepestRestored = true;
      return;
    }
    if (home instanceof HTMLDetailsElement && !railFlyoutFor(home)) return;
    const row = (home.querySelector(":scope > .tree-row")
      ?? home.querySelector(":scope > summary")) as HTMLElement | null;
    if (!row || !flyoutOf(home)) return;
    openFlyout(home, row, { pinned: true });
    if (last) deepestRestored = !!flyoutOf(home)?.classList.contains("open");
  });
  return deepestRestored;
}

/** Consume the login snapshot on the first logged-in load.
 *  True = the pinned folder is back, so init skips the
 *  search autofocus (and blurs the hero input's native
 *  `autofocus`, which fires before this bundle runs).
 *  The snapshot is removed either way: one login, one
 *  restore attempt — a later F5 is a normal load. */
function consumeLoginPinnedFlyout(): boolean {
  if (!loggedIn()) return false;
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(LOGIN_PIN_KEY);
    if (raw) sessionStorage.removeItem(LOGIN_PIN_KEY);
  } catch { return false; }
  if (!raw) return false;
  try {
    const saved = JSON.parse(raw) as { at?: number; chain?: PinnedFlyoutRef[] };
    if (!saved.chain?.length) return false;
    if (typeof saved.at !== "number" || Date.now() - saved.at > LOGIN_PIN_MAX_AGE_MS) return false;
    return restorePinnedFlyoutChain(saved.chain);
  } catch { return false; }
}

// The three listeners below are registered from init
// (initLoginPinRestore), not at module level: this section
// is extracted and evaluated against a fake DOM by the
// flyout harnesses, which have no document.addEventListener.
function initLoginPinRestore() {
// The Log in click, CAPTURE phase: snapshot before the
// bubble-phase click-elsewhere closer shuts the pinned
// flyout. clearIfNone: a login started with nothing pinned
// is a normal login (autofocus stands).
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement | null;
  if (t?.closest?.('[data-action="open-login"]')) snapshotLoginPinnedFlyout(true);
}, true);

// The login form itself (modal fragment or /login page —
// both are plain POST /login forms): mark the submit so the
// modal-close restore below does not fire on the way out,
// and snapshot if a pin is still open (the /login page,
// where the folder can be pinned on that very page).
document.addEventListener("submit", (e) => {
  const form = e.target as HTMLFormElement | null;
  if (!form || form.tagName !== "FORM") return;
  let path = "";
  try { path = new URL(form.action, window.location.href).pathname; } catch { return; }
  if (path !== "/login") return;
  loginFormSubmitted = true;
  snapshotLoginPinnedFlyout(false);
}, true);

// Cancel / Esc / ✕ in the login modal: put the pinned
// folder back exactly as it was and forget the snapshot —
// no login happened, so nothing is owed to a future one.
// The bring-to-front close+reopen is excluded by the
// still-open check (the close event is queued; by the time
// it runs the dialog is open again — the same guard the
// login-form removal above uses).
document.addEventListener("close", (e) => {
  const dlg = e.target as HTMLDialogElement | null;
  if (!(dlg instanceof HTMLDialogElement)) return;
  if (dlg.id !== "login-modal" || dlg.open || loginFormSubmitted || loggedIn()) return;
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(LOGIN_PIN_KEY);
    if (raw) sessionStorage.removeItem(LOGIN_PIN_KEY);
  } catch { return; }
  if (!raw) return;
  try {
    const saved = JSON.parse(raw) as { chain?: PinnedFlyoutRef[] };
    if (saved.chain?.length) restorePinnedFlyoutChain(saved.chain);
  } catch { /* a corrupt snapshot restores nothing */ }
}, true);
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
  // v0.0.44: a flyout opening for a DIFFERENT row supersedes
  // the topbar action strip; the strip of THIS row stays —
  // positionFlyout drops the panel below it (see there).
  if (openStrip && stripHome.get(openStrip) !== row) closeTopnavStrip();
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
  // v0.0.58 (item 5): a rail tree flyout carries the tree's own
  // list — it moves in here, before the move to <body> and before
  // positionFlyout measures the panel, and moves back out in
  // closeFlyout. Without the move the panel would open empty (the
  // list is the tree's contents, not a duplicate of them).
  if (typeof node.matches === "function" && node.matches("details.side-bookmarks")) {
    const list = railListOf(node);
    if (list && list.parentElement !== flyout) flyout.appendChild(list);
  }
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

// ------------------------------------------------------------------
// v0.0.58 (item 5) — the collapsed rail's tree flyouts.
//
// The rail (a collapsed desktop sidebar, or the permanent rail
// below 861px) shows one icon per tree — the header. Clicking it
// used to toggle the native <details>, whose list is display:none
// in the rail, so nothing visible ever opened; below 861px the
// header ALSO showed its chevron (the mobile hide rule lost the
// specificity fight with the header rule — see app.css) and the
// in-flow list did open, so the two widths behaved differently.
// The rail header is now the submenu trigger at every width: its
// flyout is the tree's OWN list, moved into a panel on open and
// back out on close (openFlyout / closeFlyout below), so the rows
// inside are the real rows — their own child flyouts, clusters,
// drag and edit flows all work unchanged, and no markup is
// duplicated. Hover opens it through the unit (ensureUnitOpens),
// a click pins it (the click handler below), Esc / click
// elsewhere / scroll / resize close it through the existing
// paths, because to them it is an ordinary .tree-flyout.
/** Is the sidebar an icon rail right now (collapsed desktop, or
 *  the permanent rail at or below the 860px breakpoint)? */
function railActive(): boolean {
  if (!document.body.classList.contains("nav-left")) return false;
  return document.body.classList.contains("sidebar-collapsed") || window.innerWidth <= 860;
}
/** The list element a rail flyout carries: a site tree's direct
 *  <ul>, or a My Bookmarks list's <section> (which wraps its <ul>
 *  plus the empty-state note — the whole section moves, so the
 *  flyout shows exactly what the sidebar would). */
function railListOf(details: HTMLElement): HTMLElement | null {
  return details.querySelector(
    ":scope > ul.side-bookmarks-list, :scope > section.user-bookmarks",
  ) as HTMLElement | null;
}
/** The rail flyout for a tree's <details>, created on demand.
 *  The panel starts EMPTY: the list moves into it in openFlyout
 *  (so positionFlyout measures the real height) and back out in
 *  closeFlyout. Creating the empty panel early is harmless — a
 *  hover that never fires its timer leaves an empty hidden panel
 *  and the list exactly where it was. */
function railFlyoutFor(details: HTMLElement): HTMLElement | null {
  // v0.0.62 (item 5) — the panel is found two ways. Closed, it is
  // still a child of the <details>; OPEN, openFlyout moved it to
  // <body> (and the tree's list into it), so the child query finds
  // nothing and railListOf is empty too — the old code returned
  // null exactly when the flyout was open. That broke the click
  // path: the rail header's click handler gates on this function,
  // so a click on an open rail flyout fell through to the
  // click-elsewhere closer (and the native <summary> toggle),
  // closing the flyout instead of pinning it. flyoutOf already
  // had this fallback (child query, else the reverse map) — this
  // is the same one, so the click and hover gates work open or
  // closed. The create path below only runs when no panel exists
  // yet, which is when the list is still in place.
  const existing = (details.querySelector(":scope > .tree-flyout") as HTMLElement | null)
    ?? flyoutByHome.get(details) ?? null;
  if (existing) return existing;
  if (!railListOf(details)) return null;
  const flyout = document.createElement("div");
  flyout.className = "tree-flyout";
  flyout.hidden = true;
  flyout.setAttribute("role", "menu");
  const label = details.querySelector(":scope > summary.side-bookmarks-head .side-label")?.textContent?.trim();
  if (label) flyout.setAttribute("aria-label", label);
  details.appendChild(flyout);
  flyoutHomes.set(flyout, details);
  flyoutByHome.set(details, flyout);
  return flyout;
}

// ------------------------------------------------------------------
// v0.0.53 (item 2) — ONE HOVER UNIT: row + actions + flyout.
//
// Figa has hand pain (carpal tunnel) from precisely
// threading the mouse to keep submenus and action icons
// open: the row, the pencil/+/clone cluster and the flyout
// were three separate hover targets, each with its own
// close timer, and a slow diagonal move between them could
// drop the menu mid-travel. They are ONE menu now:
//
//   * The unit anchored at the hovered row = that row, its
//     action cluster (left mode, LEAF rows only since
//     v0.0.54 — a parent row's actions ride in its flyout)
//     or below-strip (top mode), its open flyout, every
//     nested flyout in the chain, AND the travel gaps
//     between them (the corridor: the bounding box spanning
//     each pair of unit elements, so a diagonal path across a
//     gap never leaves the unit).
//   * While the pointer is anywhere in that union, nothing
//     in the unit closes. Hovering the cluster keeps the
//     flyout open; hovering the flyout keeps the cluster.
//     A parent row's flyout action row is INSIDE the flyout,
//     so travelling row → actions → children never leaves
//     the unit either.
//   * The unit closes only after the pointer has been
//     outside the WHOLE union for a generous grace
//     (max(500ms, the Manage flyout-close setting)), or on
//     click-elsewhere / Esc / scroll / resize (the
//     existing paths, unchanged).
//   * Moving to a different row switches the unit to that
//     row after the same show delays as before (flyout
//     150ms, cluster 280ms, strip immediate), so sweeping
//     the mouse down the nav still strobes nothing.
//   * Keyboard focus inside the unit holds it open; Esc
//     closes the deepest flyout and returns focus to its
//     row (see the Esc handler).
//
// Geometry: in left mode the flyout opens to the RIGHT of
// the cluster's slot (positionFlyout's cluster reserve),
// so the three pieces sit side by side — row, cluster,
// flyout — with no overlap; nested flyouts chain the same
// way. Since v0.0.54 a PARENT row has no cluster (its
// actions are the flyout's top row), so the unit is TWO
// pieces there — row + flyout, the panel directly right of
// the row — while leaf rows keep the three-piece shape.
// In top mode the dropdown already drops below the
// strip; the strip is a unit member now, which is what
// stops the old "dropdown closes while I hover the pencil
// strip" bug (the strip is portaled to <body>, and the old
// mouseout handler read it as "outside the menu system").
//
// Implementation: ONE pointermove handler drives the unit
// (the old mouseover/mouseout timer trio — flyout, strip,
// cluster — is gone). Membership is derived live from the
// DOM on every move; the only state kept is the anchor
// row, the timers, and the last pointer position (for
// focus-out decisions). The hard-won guards ride along
// unchanged: pinned flyouts ignore unit closes, a dialog
// or an unfocused window stands the close down
// (v0.0.47/v0.0.49), a pressed mouse button (a drag)
// stands the whole unit down, and the modal-launch pins
// (pinFlyoutChainFor) still override everything.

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

const UNIT_FLYOUT_OPEN_DELAY = 150;
let unitRow: HTMLElement | null = null;
let unitOpenTimer: number | null = null;
let unitOpenRow: HTMLElement | null = null;
let unitCloseTimer: number | null = null;
let unitFocusHeld = false;
let lastPointerX = -1;
let lastPointerY = -1;
/** v0.0.54 (item 2): when the pointer last moved (see the
 *  reopen timer in ensureUnitOpens). */
let lastPointerMoveAt = 0;
/** A row whose flyout a CLICK just closed: the unit must
 *  not hover-reopen it until the pointer leaves the row
 *  (set by the flyout click handler, cleared on switch /
 *  unit exit / reset). */
let unitSuppressRow: HTMLElement | null = null;

/** The unit's close grace: generous by design (v0.0.53),
 *  and never shorter than the Manage flyout-close setting. */
function unitGraceMs(): number {
  return Math.max(500, flyoutCloseDelayMs());
}
function cancelUnitOpen() {
  if (unitOpenTimer) { clearTimeout(unitOpenTimer); unitOpenTimer = null; }
  unitOpenRow = null;
}
function cancelUnitClose() {
  if (unitCloseTimer) { clearTimeout(unitCloseTimer); unitCloseTimer = null; }
}
/** The menus are done (every closeAllFlyouts path): forget
 *  the unit so the next hover anchors fresh. */
function resetHoverUnit() {
  cancelUnitOpen();
  cancelUnitClose();
  cancelClusterShow();
  unitRow = null;
  unitFocusHeld = false;
  unitSuppressRow = null;
}

/** The menu row an element belongs to, for unit purposes:
 *  the open cluster's / strip's home row; a nav row (tree
 *  row, app item, My Bookmarks head) inside the sidebar,
 *  the topbar, or an open flyout; or, on a flyout's
 *  padding, that flyout's home row. Rows elsewhere on the
 *  page (the Manage tree editor, ButtonBoard tiles) are
 *  NOT menu rows — hovering them is outside the unit.
 *  v0.0.54 (item 2): a flyout's ACTION-ROW buttons resolve
 *  here too — they sit inside .tree-flyout but in no
 *  .tree-row, so the closest() below misses and the panel
 *  branch returns the flyout's home row (via flyoutHomes),
 *  exactly like a click on the flyout's padding. */
function menuRowOf(t: HTMLElement): HTMLElement | null {
  if (openCluster && openCluster.contains(t)) return clusterHome.get(openCluster) ?? null;
  if (openStrip && openStrip.contains(t)) return stripHome.get(openStrip) ?? null;
  const row = t.closest(".tree-row, .app-item, .side-bookmarks-head") as HTMLElement | null;
  if (row) return row.closest("#sidebar, .topnav, .tree-flyout") ? row : null;
  const panel = t.closest(".tree-flyout") as HTMLElement | null;
  if (panel) {
    const home = flyoutHomes.get(panel);
    // v0.0.58 (item 5): a rail tree flyout's home is the tree's
    // <details>, which has no .tree-row — its row is the header.
    if (home && typeof home.matches === "function" && home.matches("details.side-bookmarks")) {
      return home.querySelector(":scope > summary.side-bookmarks-head") as HTMLElement | null;
    }
    return home?.querySelector<HTMLElement>(":scope > .tree-row") ?? null;
  }
  return null;
}

/** The open flyouts that belong to the unit: the anchor
 *  row's own flyout, the panels containing the anchor, and
 *  every deeper flyout in that chain. */
function unitFlyouts(): HTMLElement[] {
  const node = unitRow?.closest(".tree-node") as HTMLElement | null;
  if (!node) {
    // v0.0.58 (item 5): a rail tree header anchors its own flyout
    // — the header is a summary, not a .tree-node, so the node's
    // chain above does not apply; the unit is the header plus its
    // panel.
    const details = unitRow?.closest("details.side-bookmarks") as HTMLElement | null;
    if (!details) return [];
    const own = flyoutOf(details);
    return own?.classList.contains("open") ? [own] : [];
  }
  const set = new Set<HTMLElement>();
  ancestorFlyouts(node).forEach((f) => set.add(f));
  const own = flyoutOf(node);
  if (own?.classList.contains("open")) {
    set.add(own);
    openFlyouts().forEach((f) => { if (flyoutAncestors(f).has(own)) set.add(f); });
  }
  return [...set];
}

function unitContainsTarget(t: HTMLElement): boolean {
  if (!unitRow) return false;
  if (unitRow.contains(t)) return true;
  if (openCluster && clusterHome.get(openCluster) === unitRow && openCluster.contains(t)) return true;
  if (openStrip && stripHome.get(openStrip) === unitRow && openStrip.contains(t)) return true;
  return unitFlyouts().some((f) => f.contains(t));
}

/** The unit's rectangles (visual px): the anchor row, its
 *  cluster/strip when open, and its flyouts. */
function unitRects(): DOMRect[] {
  if (!unitRow) return [];
  const rects = [unitRow.getBoundingClientRect()];
  if (openCluster && clusterHome.get(openCluster) === unitRow) rects.push(openCluster.getBoundingClientRect());
  if (openStrip && stripHome.get(openStrip) === unitRow) rects.push(openStrip.getBoundingClientRect());
  unitFlyouts().forEach((f) => rects.push(f.getBoundingClientRect()));
  return rects;
}

/** Is the point inside the unit's union area? Inside any
 *  element (with a few px of forgiveness), or inside the
 *  corridor between any two elements — the bounding box
 *  spanning the pair, which is what makes slow diagonal
 *  travel across the gaps safe. */
function pointInUnit(x: number, y: number): boolean {
  const rects = unitRects();
  const M = 6;
  const inBox = (l: number, r: number, tp: number, b: number) => x >= l && x <= r && y >= tp && y <= b;
  if (rects.some((r) => inBox(r.left - M, r.right + M, r.top - M, r.bottom + M))) return true;
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      if (inBox(Math.min(a.left, b.left), Math.max(a.right, b.right), Math.min(a.top, b.top), Math.max(a.bottom, b.bottom))) return true;
    }
  }
  return false;
}

function pointerInUnit(x: number, y: number, t: HTMLElement): boolean {
  return unitContainsTarget(t) || pointInUnit(x, y);
}

/** Open what the anchor row's unit needs, at the show
 *  delays the menus always had: strip immediately, flyout
 *  after 150ms, cluster after 280ms. Idempotent — safe to
 *  call on every pointermove over the anchor row. */
function ensureUnitOpens(row: HTMLElement) {
  // Top mode: the trigger's strip (immediate, as before).
  // A row with no strip of its own lets the open strip go
  // after its short grace.
  const sr = stripTriggerRow(row);
  if (sr) openTopnavStrip(sr);
  else if (openStrip && stripHome.get(openStrip) !== row) scheduleStripClose();
  // Left mode: the row's cluster (280ms show delay). A row
  // with no cluster of its own lets the open cluster go
  // after its grace. v0.0.54 (item 2): a PARENT row has no
  // cluster — its actions ride in its flyout — so clusterRow
  // returns null for it and a stale cluster closes on the
  // way in, exactly like a row with no cluster at all.
  const cr = clusterRow(row);
  if (cr === row) {
    if (openCluster && clusterHome.get(openCluster) === row) cancelClusterClose();
    else if (pendingClusterRow !== row) {
      cancelClusterShow();
      pendingClusterRow = row;
      clusterShowTimer = window.setTimeout(() => {
        if (pendingClusterRow === row && row.isConnected) openSidenavCluster(row);
      }, CLUSTER_SHOW_DELAY);
    }
  } else if (openCluster && clusterHome.get(openCluster) !== row) {
    scheduleClusterClose();
  }
  // The row's flyout (150ms). Scheduled even when the
  // flyout is already open: openFlyout closes any deeper
  // flyout that is not an ancestor, which is how returning
  // to a parent row folds its submenu back up.
  // v0.0.58 (item 5): in the rail, a tree HEADER is a flyout row
  // too — its node is the tree's <details> (railFlyoutFor creates
  // the panel on demand). In the expanded sidebar the header is
  // not a flyout row: railActive is false, railNode is null, and
  // the native <details> toggle is untouched.
  const node = row.closest(".tree-node") as HTMLElement | null;
  const railNode =
    !node && railActive() && row.matches(".side-bookmarks-head")
      ? (row.closest("details.side-bookmarks") as HTMLElement | null)
      : null;
  const flyNode = node ?? railNode;
  if (flyNode && (railNode ? railFlyoutFor(railNode) : flyoutOf(flyNode)) && row !== unitSuppressRow) {
    if (unitOpenRow !== row) {
      cancelUnitOpen();
      unitOpenRow = row;
      // The fire check lives in its own step so a lapsed
      // timer can re-arm: the pointer may still be
      // TRAVELLING over the row (slow stepped moves) when
      // the first 150 ms expire, and a lapsed timer that
      // never re-arms would leave the row's flyout closed
      // for the rest of the hover.
      const fire = () => {
        unitOpenTimer = null;
        unitOpenRow = null;
        if (unitRow !== row || !row.isConnected) return;
        // v0.0.54 (item 2): only fire while the pointer is
        // still on THIS row's own turf — the row itself, its
        // cluster/strip, or its flyout (padding and action
        // row included: menuRowOf resolves those to the home
        // row) — AND has rested there: a diagonal to a NESTED
        // child crosses the parent's flyout padding, and the
        // pointer is still over that padding 150 ms later
        // (the mouse moves in ~90 ms steps), so turf alone
        // cannot tell transit from "came back to the parent".
        // Stillness can: a pointer that has not moved for
        // 100 ms is resting, not travelling. Firing mid-travel
        // would close the nested flyout the pointer is
        // heading for, because openFlyout closes every
        // flyout that is not an ancestor of this row (the
        // v0.0.53 (c) path only survived because the rows
        // sat higher, inside their band — the action row
        // pushed them down onto the padding). Off turf
        // (corridor, page, nested panel) the timer simply
        // lapses; the grace close still handles a genuine
        // leave. On turf but still moving, re-arm: the
        // pointer may yet come to rest on the row, and the
        // fold/open must still happen then.
        const el = (lastPointerX >= 0 ? document.elementFromPoint(lastPointerX, lastPointerY) : null) as HTMLElement | null;
        const onTurf = !!el && menuRowOf(el) === row;
        if (!onTurf) return;
        if (Date.now() - lastPointerMoveAt < 100) {
          unitOpenRow = row;
          unitOpenTimer = window.setTimeout(fire, UNIT_FLYOUT_OPEN_DELAY);
          return;
        }
        openFlyout(flyNode, row, { keepPinned: true });
      };
      unitOpenTimer = window.setTimeout(fire, UNIT_FLYOUT_OPEN_DELAY);
    }
  } else {
    cancelUnitOpen();
  }
  // An open flyout that is not part of THIS row's unit is
  // on its way out: a leaf row in another branch (or a
  // sibling parent whose own flyout has not opened yet)
  // lets the previous chain close after the grace — the
  // old mouseout scheduled the same close. The close
  // callback re-checks the pointer, so a flyout that
  // opened in the meantime (the sibling-parent switch)
  // is never closed by this.
  const mine = new Set(unitFlyouts());
  if (openFlyouts().some((f) => !mine.has(f) && !pinnedFlyouts.has(f))) scheduleUnitClose();
}

function switchUnitRow(row: HTMLElement) {
  unitRow = row;
  unitSuppressRow = null;
  cancelUnitClose();
  cancelUnitOpen();
  cancelClusterShow();
  ensureUnitOpens(row);
}

/** Re-anchor the unit from the pointer's last known
 *  position. Chrome synthesizes mouseover when the DOM
 *  under a stationary pointer changes, but pointermove
 *  does not refire — so after anything that resets the
 *  unit without moving the mouse (a nav refresh swapping
 *  the sidebar under the pointer, a sidebar scroll, a
 *  resize), the unit re-reads what is under the pointer
 *  now. Without this, hovering a row whose cluster timer
 *  a refresh just cancelled would leave the row menuless
 *  until the mouse moved again. */
function reevaluateUnitFromPointer() {
  if (lastPointerX < 0 || anyDialogOpen()) return;
  const el = document.elementFromPoint(lastPointerX, lastPointerY) as HTMLElement | null;
  if (!el) return;
  const row = menuRowOf(el);
  if (!row) return;
  if (row !== unitRow) switchUnitRow(row);
  else ensureUnitOpens(row);
}

function scheduleUnitClose() {
  if (unitCloseTimer) return;
  unitCloseTimer = window.setTimeout(() => {
    unitCloseTimer = null;
    // v0.0.47 (item 2): never hover-close into a background
    // tab — the user would come back to a folder that
    // closed "by itself" (Figa's report).
    if (!document.hasFocus()) return;
    // v0.0.49 (item 6): never hover-close under an open
    // dialog either — a modal launched from the unit sits
    // far from the panel, and the chain must still be open
    // when the modal finishes (a confirmed delete's red
    // flash plays on a row inside the panel).
    if (anyDialogOpen()) return;
    if (unitFocusHeld) return;
    // The pointer may have come back inside the unit
    // since this close was scheduled (a sibling-parent
    // switch opens its flyout at 150ms, well inside the
    // grace) — the unit's OWN flyouts are never closed
    // under the pointer. A FOREIGN flyout (the previous
    // branch's, while the pointer rests on a leaf row in
    // another branch) still closes: it is not part of the
    // unit the pointer is in.
    const el = document.elementFromPoint(lastPointerX, lastPointerY) as HTMLElement | null;
    const inUnit = !!el && pointerInUnit(lastPointerX, lastPointerY, el);
    const mine = new Set(unitFlyouts());
    openFlyouts().forEach((f) => {
      if (pinnedFlyouts.has(f)) return;
      if (inUnit && mine.has(f)) return;
      closeFlyout(f);
    });
    if (!inUnit) {
      if (openCluster) closeSidenavCluster();
      if (openStrip) scheduleStripClose();
    }
  }, unitGraceMs());
}

document.addEventListener("pointermove", (e) => {
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  lastPointerMoveAt = Date.now();
  // A pressed mouse button means a drag is in progress —
  // the unit stands down (the drag owns the pointer).
  if (e.buttons !== 0) return;
  if (anyDialogOpen()) return;
  const t = e.target as HTMLElement;
  const row = menuRowOf(t);
  if (row) {
    if (row !== unitRow) switchUnitRow(row);
    else { cancelUnitClose(); ensureUnitOpens(row); }
    return;
  }
  if (unitRow && pointerInUnit(e.clientX, e.clientY, t)) {
    cancelUnitClose();
    return;
  }
  unitSuppressRow = null;
  cancelUnitOpen();
  cancelClusterShow();
  scheduleUnitClose();
});

// The pointer left the window entirely: the unit's grace
// starts (a blur cancels it again — see below).
document.documentElement.addEventListener("mouseleave", () => {
  cancelUnitOpen();
  cancelClusterShow();
  scheduleUnitClose();
});

// v0.0.47 (item 2): a window blur is NOT the pointer
// leaving the unit. Clicking a target=_blank nav link
// opens a new tab; the unit's state must be exactly as it
// was when focus returns (link clicks also PIN their
// chain — see the click handler). Cancelling every unit
// timer freezes it; the next real pointermove after focus
// returns re-evaluates from the live DOM.
window.addEventListener("blur", () => {
  cancelUnitOpen();
  cancelUnitClose();
  cancelClusterShow();
  cancelClusterClose();
  cancelStripClose();
});

// Keyboard focus inside the unit holds it open. The hold
// engages for keyboard focus (:focus-visible) or focus
// inside the unit's panels (cluster/strip/flyout, reached
// by Tab) — a mouse click's focus on a row link must not
// pin the menus open after the pointer leaves. The
// cluster/strip open immediately for keyboard focus, as
// before; flyouts still open by click/Enter (pinned).
document.addEventListener("focusin", (e) => {
  const t = e.target as HTMLElement;
  const row = menuRowOf(t);
  if (!row) return;
  if (row !== unitRow) { unitRow = row; cancelUnitOpen(); }
  const inPanel = (openCluster?.contains(t) ?? false)
    || (openStrip?.contains(t) ?? false)
    || !!t.closest(".tree-flyout.open");
  unitFocusHeld = t.matches(":focus-visible") || inPanel;
  if (unitFocusHeld) cancelUnitClose();
  const sr = stripTriggerRow(t);
  if (sr) openTopnavStrip(sr);
  else if (openStrip && openStrip.contains(t)) cancelStripClose();
  else if (openStrip && stripHome.get(openStrip) !== row) scheduleStripClose();
  if (openCluster && openCluster.contains(t)) cancelClusterClose();
  // Keyboard focus only (:focus-visible): a mousedown on
  // the row also focuses its link, and that focus must not
  // reopen the cluster the mousedown just closed for a
  // drag. Mouse users get the hover delay instead.
  else if (t.matches(":focus-visible") && clusterRow(t) === row) openSidenavCluster(row);
  else if (openCluster && clusterHome.get(openCluster) !== row) scheduleClusterClose();
});

document.addEventListener("focusout", (e) => {
  const rel = e.relatedTarget as HTMLElement | null;
  if (rel && menuRowOf(rel)) return; // still inside; focusin re-anchors
  unitFocusHeld = false;
  if (!pointInUnit(lastPointerX, lastPointerY)) scheduleUnitClose();
});

// ------------------------------------------------------------------
// v0.0.44 (Fix 1) — TOP MODE trigger action strips. In the top
// bar, a tree trigger's action buttons (pencil / clone / +) live
// in a `.topnav-actions` span inside the trigger row, rendered
// display:none so the trigger at rest is exactly icon + label +
// chevron in EVERY fit stage (v0.0.43's fit-icons stage reserved
// blank in-flow slots for them — Figa's photo of the bloated,
// scrolling topbar). On hover/focus this code portals the strip
// to <body> (the flyout pattern — .topnav has overflow-x:auto,
// which would clip an in-DOM absolute child) and hangs it
// directly BELOW the trigger with position:fixed. The strip
// never changes the bar's scrollWidth or any neighbour's
// position, and because it hangs below the bar it cannot sprawl
// over neighbouring triggers the way the v0.0.43 right-edge
// overlay did in the fit-icons stage. Flyout ROWS keep the
// v0.0.43 overlay (app.css) — only triggers moved to the strip.
const stripHome = new WeakMap<HTMLElement, HTMLElement>();
let openStrip: HTMLElement | null = null;
let stripCloseTimer: number | null = null;

function cancelStripClose() {
  if (stripCloseTimer) { clearTimeout(stripCloseTimer); stripCloseTimer = null; }
}

function closeTopnavStrip() {
  cancelStripClose();
  if (!openStrip) return;
  const strip = openStrip;
  openStrip = null;
  strip.classList.remove("open");
  strip.style.left = "";
  strip.style.top = "";
  const home = stripHome.get(strip);
  if (home && home.isConnected) home.appendChild(strip);
}

function scheduleStripClose() {
  cancelStripClose();
  stripCloseTimer = window.setTimeout(closeTopnavStrip, 250);
}

function openTopnavStrip(row: HTMLElement) {
  cancelStripClose();
  const strip = (row.querySelector(":scope > .topnav-actions") as HTMLElement | null)
    ?? (openStrip && stripHome.get(openStrip) === row ? openStrip : null);
  if (!strip) return;
  if (openStrip && openStrip !== strip) closeTopnavStrip();
  if (!stripHome.has(strip)) stripHome.set(strip, row);
  if (strip.parentElement !== document.body) document.body.appendChild(strip);
  const r = row.getBoundingClientRect();
  // Rect space is visual; style writes are layout (toLayoutPx —
  // see UI_ZOOM). The right-edge clamp compares visual to visual.
  let left = r.left;
  strip.style.left = `${toLayoutPx(left)}px`;
  strip.style.top = `${toLayoutPx(r.bottom + 2)}px`;
  strip.classList.add("open");
  openStrip = strip;
  // Keep the strip on-screen at the right edge.
  const sr = strip.getBoundingClientRect();
  if (sr.right > window.innerWidth - 4) {
    left = Math.max(4, r.right - sr.width);
    strip.style.left = `${toLayoutPx(left)}px`;
  }
}

function stripTriggerRow(t: HTMLElement): HTMLElement | null {
  if (!document.body.classList.contains("nav-top")) return null;
  const row = t.closest(".topnav-root > .tree-row") as HTMLElement | null;
  if (row) {
    if (row.querySelector(":scope > .topnav-actions")) return row;
    if (openStrip && stripHome.get(openStrip) === row) return row;
    return null;
  }
  // v0.0.46 (item 8): webapp items ride the same strip — the
  // visibility eye used to overlay the app link's right edge and
  // swallow its clicks; now the eye lives in a `.topnav-actions`
  // span inside the `.app-item`, and hovering the item hangs the
  // strip below it exactly like a tree trigger. The "row" for
  // strip purposes is the `.app-item` itself.
  const item = t.closest(".topnav-apps .app-item") as HTMLElement | null;
  if (!item) return null;
  if (item.querySelector(":scope > .topnav-actions")) return item;
  if (openStrip && stripHome.get(openStrip) === item) return item;
  return null;
}

// v0.0.53 (item 2): the strip's hover/focus wiring lives
// in the hover unit now (ensureUnitOpens opens it, the
// unit's membership keeps it — and its dropdown — open
// while the pointer or focus is anywhere in the unit).

// A click on a strip button does its work (the modal/confirm
// opens through the buttons' own handlers); the strip's job is
// done. Scrolling anything (the topbar scrolls horizontally) or
// resizing also closes it — its anchor has moved.
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (openStrip && openStrip.contains(t) && t.closest("button, a")) closeTopnavStrip();
});
document.addEventListener("scroll", () => { if (openStrip) closeTopnavStrip(); }, true);
window.addEventListener("resize", () => { if (openStrip) closeTopnavStrip(); });

// ------------------------------------------------------------------
// v0.0.52 (item 3) — LEFT MODE hover clusters. The left nav's
// row actions (pencil / + / clone, My Bookmarks' pin, tree
// heads, the webapp visibility eye) used to reveal in-flow on
// hover, sitting on top of the row and growing it. They now
// ride a `.sidenav-actions` span (layout.rs / bookmarks.rs)
// and this code — the topnav strip's mechanism, a different
// placement — portals the span to <body> and hangs it as a
// VERTICAL stack at the row's right edge, clear of the label
// and the chevron, vertically centred on the row. Timing is
// Figa's: a short SHOW delay (sweeping the mouse down the
// nav flashes nothing) and the strip's 250ms hide grace (the
// mouse can travel from the row onto the icons without
// losing them). Keyboard focus opens immediately, like the
// strip. One cluster at a time; a click on a cluster button,
// a scroll (the anchor moved), a resize, a nav refresh, or a
// mousedown on the row body (a drag is arming — the v0.0.38
// arming surface must stay clean) closes it.
// v0.0.54 (item 2): TWO exclusions since v0.0.52 — a PARENT
// row (one with a flyout) has no cluster any more, its actions
// ride at the top of its flyout (clusterRow / clusterReserveFor
// / openSidenavCluster all return early for it); and the webapp
// visibility eye is back in its row (layout.rs renders it
// directly in .app-item), so app rows have no cluster either.
const clusterHome = new WeakMap<HTMLElement, HTMLElement>();
let openCluster: HTMLElement | null = null;
let clusterShowTimer: number | null = null;
let clusterCloseTimer: number | null = null;
let pendingClusterRow: HTMLElement | null = null;
const CLUSTER_SHOW_DELAY = 280;
const CLUSTER_CLOSE_GRACE = 250;

function cancelClusterShow() {
  if (clusterShowTimer) { clearTimeout(clusterShowTimer); clusterShowTimer = null; }
  pendingClusterRow = null;
}
function cancelClusterClose() {
  if (clusterCloseTimer) { clearTimeout(clusterCloseTimer); clusterCloseTimer = null; }
}
function closeSidenavCluster(cancelPending = true) {
  // The grace-close path passes cancelPending=false: when
  // the mouse travels row A → row B, A's 250ms close timer
  // fires before B's 280ms show timer, and cancelling the
  // pending show there would leave B clusterless (the
  // flyout-child case: the parent cluster overlaps the
  // child's left edge, so the mouse crosses it en route).
  if (cancelPending) cancelClusterShow();
  cancelClusterClose();
  if (!openCluster) return;
  const cluster = openCluster;
  openCluster = null;
  cluster.classList.remove("open");
  cluster.style.left = "";
  cluster.style.top = "";
  const home = clusterHome.get(cluster);
  if (home && home.isConnected) home.appendChild(cluster);
  else cluster.remove();
}
function scheduleClusterClose() {
  cancelClusterClose();
  clusterCloseTimer = window.setTimeout(() => closeSidenavCluster(false), CLUSTER_CLOSE_GRACE);
}
function clusterRow(t: HTMLElement): HTMLElement | null {
  if (!document.body.classList.contains("nav-left")) return null;
  const row = t.closest(".tree-row, .app-item, .side-bookmarks-head") as HTMLElement | null;
  if (!row) return null;
  // The collapsed rail shows no row actions (its flyouts do).
  if (document.body.classList.contains("sidebar-collapsed") && !row.closest(".tree-flyout")) return null;
  // v0.0.58 (item 5): in the rail a tree HEADER never gets a
  // cluster either — below 861px the rail has no
  // `sidebar-collapsed` class, so the rule above does not cover
  // it, and the header would open its pencil/clone/+ cluster
  // next to the submenu flyout (the two-popup problem v0.0.54
  // fixed for parent rows). Leaf rows keep their clusters.
  if (railActive() && row.matches(".side-bookmarks-head") && !row.closest(".tree-flyout")) return null;
  // v0.0.54 (item 2): a PARENT row (one with a flyout) has no
  // cluster in left mode — its actions ride at the top of its
  // flyout — so hovering it must never open (or keep) one.
  // The markup gate (layout.rs menu_item) already renders no
  // span for such rows; this guard is the JS twin, so a stale
  // span can never resurrect the second popup.
  if (document.body.classList.contains("nav-left")) {
    const node = row.closest(".tree-node") as HTMLElement | null;
    if (node && flyoutOf(node)) return null;
  }
  if (row.querySelector(":scope > .sidenav-actions")) return row;
  if (openCluster && clusterHome.get(openCluster) === row) return row;
  return null;
}
/** v0.0.53 (item 2): each row's measured cluster width
 *  (visual px), cached when its cluster opens — the slot
 *  positionFlyout reserves between the row and its flyout
 *  so the three pieces sit side by side, never overlapping. */
const clusterWidths = new WeakMap<HTMLElement, number>();

/** The horizontal slot a row's cluster occupies next to
 *  the row (its 4px offset + measured width), reserved by
 *  positionFlyout. Zero when the row shows no cluster
 *  (top mode, or the collapsed rail's own rows) — and, since
 *  v0.0.54, zero for a PARENT row in left mode: its actions
 *  ride in its flyout, so its panel sits directly right of
 *  the row with no cluster slot in between. */
function clusterReserveFor(row: HTMLElement): number {
  if (!document.body.classList.contains("nav-left")) return 0;
  if (document.body.classList.contains("sidebar-collapsed") && !row.closest(".tree-flyout")) return 0;
  // v0.0.58 (item 5): a rail tree header reserves no cluster slot
  // — its actions never open in the rail (see clusterRow), so the
  // header's flyout sits directly right of the row. Without this
  // the header's in-DOM .sidenav-actions span would read as a
  // cluster and push the panel 44px right for nothing (mobile rail
  // only: the collapsed rule above already covers desktop).
  if (railActive() && row.matches(".side-bookmarks-head") && !row.closest(".tree-flyout")) return 0;
  // v0.0.54 (item 2): a parent row has no cluster in left
  // mode (see clusterRow) — reserve nothing for it.
  const node = row.closest(".tree-node") as HTMLElement | null;
  if (node && flyoutOf(node)) return 0;
  const hasCluster = !!row.querySelector(":scope > .sidenav-actions")
    || (openCluster !== null && clusterHome.get(openCluster) === row);
  if (!hasCluster) return 0;
  return (clusterWidths.get(row) ?? 40) + 4;
}

function positionSidenavCluster(row: HTMLElement, cluster: HTMLElement) {
  const r = row.getBoundingClientRect();
  const cr = cluster.getBoundingClientRect();
  clusterWidths.set(row, cr.width);
  // The cluster hangs just OUTSIDE the row's right edge —
  // clear of the label (even a truncated one) and of the
  // chevron, which both stay fully visible and clickable.
  // The 250ms grace covers the few pixels of travel. At the
  // viewport's right edge it flips to the row's left.
  let left = r.right + 4;
  if (left + cr.width > window.innerWidth - 4) left = r.left - cr.width - 4;
  let top = r.top + r.height / 2 - cr.height / 2;
  left = Math.max(4, Math.min(left, window.innerWidth - cr.width - 4));
  top = Math.max(4, Math.min(top, window.innerHeight - cr.height - 4));
  cluster.style.left = `${toLayoutPx(left)}px`;
  cluster.style.top = `${toLayoutPx(top)}px`;
}
function openSidenavCluster(row: HTMLElement) {
  cancelClusterShow();
  cancelClusterClose();
  // v0.0.54 (item 2): a parent row has no cluster in left
  // mode — its actions ride in its flyout. Never open one
  // for it, even if a stale span is in the markup (the My
  // Bookmarks renderer keeps the span: its fragments swap
  // without nav-mode info, so the JS guard is the only
  // thing standing between a parent row and a second popup).
  if (document.body.classList.contains("nav-left")) {
    const node = row.closest(".tree-node") as HTMLElement | null;
    if (node && flyoutOf(node)) return;
  }
  const cluster = (row.querySelector(":scope > .sidenav-actions") as HTMLElement | null)
    ?? (openCluster && clusterHome.get(openCluster) === row ? openCluster : null);
  if (!cluster) return;
  if (openCluster && openCluster !== cluster) closeSidenavCluster();
  if (!clusterHome.has(cluster)) clusterHome.set(cluster, row);
  if (cluster.parentElement !== document.body) document.body.appendChild(cluster);
  cluster.classList.add("open");
  openCluster = cluster;
  positionSidenavCluster(row, cluster);
  // v0.0.53 (item 2): the row's flyout may already be open
  // (it opens at 150ms, the cluster at 280ms) — re-place it
  // now that the cluster's true width is measured, so it
  // sits exactly right of the cluster. With the reserve's
  // close default this is at most a few px.
  const node = row.closest(".tree-node") as HTMLElement | null;
  const fly = node ? flyoutOf(node) : null;
  if (fly?.classList.contains("open")) positionFlyout(fly, row);
}

// v0.0.53 (item 2): the cluster's hover/focus wiring
// lives in the hover unit now (ensureUnitOpens schedules
// the 280ms show; the unit's membership — row, cluster,
// flyout and the corridors between them — keeps all three
// open together, and the unit's grace closes them).

document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (openCluster && openCluster.contains(t) && t.closest("button, a")) closeSidenavCluster();
});
// A mousedown on the row body arms a nav drag (v0.0.38) — the
// cluster gets out of the way first. A mousedown ON a cluster
// button is left alone so its click still fires.
document.addEventListener("mousedown", (e) => {
  const t = e.target as HTMLElement;
  if (openCluster && openCluster.contains(t)) return;
  // v0.0.53 (item 2): a pending unit flyout-open must not
  // fire mid-drag either.
  if (menuRowOf(t)) cancelUnitOpen();
  if (openCluster && clusterHome.get(openCluster)?.contains(t)) closeSidenavCluster();
});
document.addEventListener("scroll", () => { if (openCluster) closeSidenavCluster(); }, true);
window.addEventListener("resize", () => { if (openCluster) closeSidenavCluster(); });
document.addEventListener("ad4:changed", () => { if (openCluster) closeSidenavCluster(); });

// Keyboard order: the portaled cluster sits at <body>'s end,
// so natural Tab would never reach its buttons from the row.
// While a cluster is open, Tab walks row → cluster → next
// row explicitly: from the row's last focusable (chevron, or
// the link/button itself) into the cluster's first button,
// through the cluster, then out to the next row's first
// focusable. Shift+Tab walks the same path backwards.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || !openCluster) return;
  const row = clusterHome.get(openCluster);
  if (!row || !row.isConnected) return;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return;
  const rowFocusables = [...row.querySelectorAll<HTMLElement>("a[href], button.menu-btn, button.tree-toggle")]
    .filter((el) => el.offsetParent !== null);
  const clusterBtns = [...openCluster.querySelectorAll<HTMLElement>("button")];
  if (!clusterBtns.length) return;
  const inCluster = clusterBtns.indexOf(active);
  const inRow = rowFocusables.indexOf(active);
  if (!e.shiftKey) {
    if (inRow === rowFocusables.length - 1 && inRow >= 0) {
      e.preventDefault();
      clusterBtns[0].focus();
    } else if (inCluster >= 0 && inCluster < clusterBtns.length - 1) {
      e.preventDefault();
      clusterBtns[inCluster + 1].focus();
    } else if (inCluster === clusterBtns.length - 1) {
      e.preventDefault();
      closeSidenavCluster();
      const next = nextRowFocusable(row);
      if (next) next.focus();
    }
  } else {
    if (inCluster === 0) {
      e.preventDefault();
      rowFocusables[rowFocusables.length - 1]?.focus();
    } else if (inCluster > 0) {
      e.preventDefault();
      clusterBtns[inCluster - 1].focus();
    } else if (inRow === 0) {
      e.preventDefault();
      closeSidenavCluster();
      const prev = prevRowFocusable(row);
      if (prev) prev.focus();
    }
  }
});
function rowFocusablesOf(row: HTMLElement): HTMLElement[] {
  return [...row.querySelectorAll<HTMLElement>("a[href], button.menu-btn, button.tree-toggle")]
    .filter((el) => el.offsetParent !== null);
}
function siblingRows(row: HTMLElement): HTMLElement[] {
  const list = row.closest("ul, nav, .side-apps");
  if (!list) return [];
  return [...list.querySelectorAll<HTMLElement>(".tree-row, .app-item, .side-bookmarks-head")]
    .filter((r) => r.offsetParent !== null);
}
function nextRowFocusable(row: HTMLElement): HTMLElement | null {
  const rows = siblingRows(row);
  const i = rows.indexOf(row);
  for (let j = i + 1; j < rows.length; j++) {
    const f = rowFocusablesOf(rows[j]);
    if (f.length) return f[0];
  }
  return null;
}
function prevRowFocusable(row: HTMLElement): HTMLElement | null {
  const rows = siblingRows(row);
  const i = rows.indexOf(row);
  for (let j = i - 1; j >= 0; j--) {
    const f = rowFocusablesOf(rows[j]);
    if (f.length) return f[f.length - 1];
  }
  return null;
}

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
  // v0.0.38: the tree-header clone button (.nav-clone) gets the
  // same click guard as the pencil — its click must never toggle
  // the <details> / flyout it sits in.
  // v0.0.41: the row "+" (.nav-add) joins the guard for the same
  // reason (see the flyout click handler: a + click used to fall
  // into toggleFlyout and close/open the folder's flyout before
  // the add modal even opened). EXCEPTION: a .nav-clone carrying
  // data-action="clone-item" (the v0.0.41 ROW clone buttons) is
  // NOT guarded — it has no hx-get of its own; the delegated
  // clone-item handler on `document` does the work, and stopping
  // propagation here would starve it. The flyout handler exempts
  // .nav-clone itself, so an unguarded row clone still never
  // toggles a flyout. Header clones are hx-get (no data-action)
  // and stay guarded, exactly as before.
  const guardable = (b: HTMLElement) => !(b.classList.contains("nav-clone") && b.dataset.action === "clone-item");
  if (root instanceof Element && root.matches(".nav-edit, .nav-clone, .nav-add") && guardable(root as HTMLElement)) buttons.push(root as HTMLElement);
  root.querySelectorAll?.<HTMLElement>(".nav-edit, .nav-clone, .nav-add").forEach((button) => { if (guardable(button)) buttons.push(button); });
  buttons.forEach((button) => {
    if (navEditGuarded.has(button)) return;
    navEditGuarded.add(button);
    button.addEventListener("click", (ev) => {
      // v0.0.49 (item 6): pin the flyout chain this button was
      // launched from BEFORE the modal it opens takes over — the
      // stopPropagation below means the document flyout handler
      // never sees this click, so the pin must happen here. No-op
      // for buttons that live outside any open flyout (Manage
      // tree rows, topbar strips, sidebar rows).
      pinFlyoutChainFor(button);
      ev.stopPropagation();
    });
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
  // v0.0.49 (item 6): a click inside ANY dialog is part of that
  // dialog's own flow, never an "outside" click on the menus.
  // Before this, the edit modal's Delete button (and the delete
  // confirm's OK) fell through to the closeAllFlyouts at the
  // bottom of this handler — a dialog is neither a .tree-flyout
  // nor a .tree-row — so the first Delete click shut the flyout
  // chain the delete was launched from, and the red flash that
  // followed played inside a closed panel. Modal dialogs make
  // the background inert anyway, so no genuine dismiss click is
  // lost by stepping aside here.
  if (t?.closest?.("dialog")) return;
  // A pencil inside a re-homed top-navbar flyout must remain an edit
  // action, never a click-to-pin gesture. SVG <use> targets and other
  // nested SVG nodes are not HTMLElement instances, so inspect the
  // composed path rather than relying only on target.closest(). Do
  // not stop propagation: htmx needs the click for its hx-get.
  const path = typeof e.composedPath === "function" ? e.composedPath() : [];
  const clickedEdit = !!t?.closest?.(".nav-edit, .nav-clone") || path.some((part) =>
    part instanceof Element && (part.matches(".nav-edit, .nav-clone") || !!part.closest(".nav-edit, .nav-clone")),
  );
  if (clickedEdit) {
    // v0.0.49 (item 6): the row clone buttons reach this handler
    // unguarded (see guardNavEditButtons) — pin their chain here,
    // the twin of the pin in the guard listener, so the clone
    // confirm (and any modal the click opens) leaves the chain
    // open behind it. Guarded pencils/adds never reach this
    // handler; they pin in the guard listener itself.
    if (t instanceof HTMLElement) pinFlyoutChainFor(t);
    return;
  }
  // v0.0.41 (Task 3 root cause): the row "+" (.nav-add) and the
  // My Bookmarks pin (.nav-pin) are action buttons too — a click
  // on one must NEVER toggle the row's flyout. Before this, a +
  // click on a folder row fell through to toggleFlyout below:
  // on a PINNED-open folder it CLOSED the flyout before the add
  // modal even opened (and on a closed folder it spuriously
  // opened one), so the pane the user was adding into was shut
  // by the + click itself and the post-save reveal had to
  // resurrect a chain the click should never have touched.
  // Do not stop propagation: htmx (the +'s hx-get, the pin's
  // hx-post) and the delegated clone/delete handlers still
  // need the click — this handler only steps aside.
  if (t?.closest?.(".nav-add, .nav-pin")) {
    // v0.0.49 (item 6): an unguarded + / pin that reaches this
    // handler pins its chain too (guarded ones pin in the guard
    // listener), so the add modal opens over a chain that stays.
    if (t instanceof HTMLElement) pinFlyoutChainFor(t);
    return;
  }
  // Any widget / navitemjs launch closes the flyouts first.
  if (t.closest("[data-widget-id], [data-navjs-id]")) {
    closeAllFlyouts();
    return;
  }
  // v0.0.47 (item 2) — a nav LINK click PINS the flyout chain it
  // lives in before the browser follows the link. Figa's repro:
  // add folder01 > url01, click url01 (target=_blank), come back
  // from the new tab to find folder01 CLOSED and its toggle
  // feeling dead. The chain was only hover-open (unpinned), and
  // the tab switch's blur mouseout (see the blur guard by the
  // hover timers) started the hover-close countdown, which shut
  // the folder while he was looking at the new tab. A click is
  // the strongest engagement signal the menu system has — the
  // row-click path pins for exactly that reason — so a link
  // click now pins its whole chain the same way: the folder
  // stays open with the clicked item visible, however the user
  // got there (hover, reveal or click), and pinning is what
  // every later toggle reads, so open/close keeps working.
  const link = t.closest("a") as HTMLElement | null;
  if (link) {
    const lrow = link.closest(".tree-row") as HTMLElement | null;
    const lnode = lrow?.closest(".tree-node") as HTMLElement | null;
    if (lnode) {
      // v0.0.49 (item 6): the shared helper (pinFlyoutChainFor)
      // is exactly this branch's original logic — the node's own
      // open submenu, else the panel containing it.
      pinFlyoutChainFor(link);
      return; // a tree link click never closes flyouts
    }
    // A link inside a flyout panel that is not a tree row (the
    // My Bookmarks list rides in one): leave the panel alone,
    // exactly as the outside-click rule below already did.
    if (link.closest(".tree-flyout")) return;
  }
  const head = t.closest("summary.side-bookmarks-head") as HTMLElement | null;
  if (head && railActive()) {
    // v0.0.58 (item 5): in the collapsed rail the tree HEADER is
    // the submenu trigger. The header's action buttons (pencil /
    // clone / +) were handled above and return first, so this only
    // fires on the icon / label area. preventDefault stops the
    // native <details> toggle — its list is display:none in the
    // rail, so toggling it would open nothing visible — and the
    // click toggles the rail flyout with pin semantics instead,
    // exactly like a row click below. In the expanded sidebar
    // railActive is false and the native toggle is untouched.
    const details = head.closest("details.side-bookmarks") as HTMLDetailsElement | null;
    if (details && railFlyoutFor(details)) {
      e.preventDefault();
      cancelUnitOpen();
      toggleFlyout(details, head);
      const fly = flyoutOf(details);
      if (fly && !fly.classList.contains("open")) unitSuppressRow = head;
      // v0.0.58 (item 5, leftnav-persist): the click ALSO still
      // toggles the tree's stored open state, exactly as the
      // native <summary> click did before the flyout existed.
      // The rail list is display:none, so the toggle opens
      // nothing visible — but the `toggle` event is what
      // persists eu_sidebar_open (initSidebarMemory), and a
      // rail click that never toggled would leave a tree the
      // user collapsed in the rail re-opening on the next
      // load (and vice versa). Setting .open programmatically
      // does not reliably fire `toggle` in this codebase's
      // experience (the open-all button dispatches one
      // manually for the same reason), so dispatch it too —
      // both listeners are idempotent, so a double fire is
      // harmless.
      details.open = !details.open;
      details.dispatchEvent(new Event("toggle"));
      return;
    }
  }
  const row = t.closest(".tree-row") as HTMLElement | null;
  const node = row?.closest(".tree-node") as HTMLElement | null;
  if (node && flyoutOf(node)) {
    // A click is an explicit toggle, not a hover: cancel any
    // pending hover-open first, or the row you just clicked to
    // CLOSE reopens 150 ms later while the mouse is still on it
    // (v3.16 §2 — moving the mouse onto the row to click it starts
    // the hover timer, and the click alone does not cancel it).
    cancelUnitOpen();
    // Link text navigates — the caret and the row padding are what
    // toggle for those nodes.
    if (t.closest("a")) return;
    toggleFlyout(node, row!);
    // v0.0.53 (item 2): a click that CLOSED the flyout also
    // suppresses the unit's hover-reopen until the pointer
    // leaves the row — the same-row pointermove path would
    // otherwise reopen it under the resting mouse.
    const fly = flyoutOf(node);
    if (fly && !fly.classList.contains("open")) unitSuppressRow = row;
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
      nameEl.textContent = t("ui.custom_image");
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
      nameEl.textContent = t("ui.none");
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
  noneBtn.title = t("ui.none_no_icon");
  noneBtn.textContent = t("ui.none");
  noneBtn.addEventListener("click", () => selectIcon(""));
  grid.appendChild(noneBtn);
  const empty = document.createElement("p");
  empty.className = "muted icon-picker-empty";
  empty.hidden = true;
  empty.textContent = t("ui.no_icons_match");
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
      btn.setAttribute("aria-label", t("ui.icon_aria", { name: entry.name }));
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
      setStatus(t("ui.not_an_image"));
      upload.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setStatus(t("ui.icon_too_big", { size: (file.size / 1024 / 1024).toFixed(1) }));
      upload.value = "";
      return;
    }
    setStatus(t("ui.uploading"));
    const body = new FormData();
    body.append("subdir", "icons");
    body.append("file", file);
    fetch("/api/uploads", { method: "POST", body })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.text()) || t("ui.upload_failed_http", { status: String(r.status) }));
        return r.json() as Promise<{ url: string }>;
      })
      .then((data) => {
        customField.value = data.url;
        field.value = "";
        // Announce the programmatic change to the dirty guard (§7).
        customField.dispatchEvent(new Event("input", { bubbles: true }));
        renderPreview();
        setStatus(t("ui.uploaded_icon", { name: file.name }));
      })
      .catch((err: Error) => setStatus(err.message || t("ui.upload_failed")))
      .finally(() => { upload.value = ""; });
  });

  clearBtn?.addEventListener("click", () => {
    customField.value = "";
    // Announce the programmatic change to the dirty guard (§7).
    customField.dispatchEvent(new Event("input", { bubbles: true }));
    renderPreview();
    setStatus(t("ui.custom_image_removed"));
  });

  // v0.0.49 (item 7): kind-linked icon defaults on EVERY editor
  // instance — create AND edit forms, at every entry point (the
  // server stamps data-kind-icon-default on every picker since
  // v0.0.49 — see layout::icon_picker_kind; before, edit forms
  // carried no stamp, so switching Type in an edit modal never
  // moved the picker: one of the entry points behind Figa's
  // "in many cases" report). This is the ONE shared handler:
  // it binds by the picker's stamp + the form's
  // `select[name="kind"]`, so every form that renders the
  // shared picker (admin node editor, My Bookmarks editor —
  // both server-rendered; the ButtonBoard and Manage editors
  // reuse the admin form) is covered by construction.
  // Folder → the folder icon is the default; URL (or divider /
  // JS) → NO icon at all. Switching the Type select moves the
  // picker selection IMMEDIATELY, but ONLY while the user has
  // not manually picked an icon or uploaded one in this modal
  // session: a manual pick is never overridden.
  //
  // MANUAL-PICK SIGNAL: the dirty flag below is mirrored into
  // the picker's hidden `icon_manual` field ("1"), which the
  // form submits — the server reads it to tell an untouched
  // picker (apply the kind default) from a deliberate manual
  // pick (the submitted icon wins, folders and URLs alike).
  // The automatic sync itself never sets it.
  const pickerRoot = grid.closest(".icon-picker") as HTMLElement | null;
  if (pickerRoot?.dataset.kindIconDefault) {
    const manualField = $("#icon-manual-field", root) as HTMLInputElement | null;
    let iconDirty = false;
    const markManual = () => {
      iconDirty = true;
      if (manualField) manualField.value = "1";
    };
    grid.addEventListener("click", markManual);
    upload?.addEventListener("change", markManual);
    clearBtn?.addEventListener("click", markManual);
    const kindSel = grid.closest("form")?.querySelector('select[name="kind"]') as HTMLSelectElement | null;
    kindSel?.addEventListener("change", () => {
      if (iconDirty) return;
      selectIcon(kindSel.value === "folder" ? "folder" : "");
    });
    // v0.0.46 (item 4): submit-time sync — the belt to the change
    // listener's braces. Figa's v0.0.45 eye-check still landed
    // folder icons on URL creates in his browser even though the
    // change handler tests green in headless Chromium: any path
    // where the select's value moves without a delivered
    // `change` event (assistive tech, autofill, a swallowed
    // event) submitted the server-rendered folder default. So at
    // submit time, when the user has NOT manually picked an icon
    // in this modal session, the icon field is re-derived from
    // the Type select's CURRENT value — the submitted icon can
    // no longer disagree with the submitted kind. A manual pick
    // (iconDirty / icon_manual=1) still wins. v0.0.49: this now
    // covers edit forms too (they carry the stamp as well).
    if (kindSel) {
      kindSel.closest("form")?.addEventListener("submit", () => {
        if (iconDirty) return;
        selectIcon(kindSel.value === "folder" ? "folder" : "");
      });
    }
  }

  renderPreview();
}

// ------------------------------------------------------------------
// v0.0.45 (item 6): the per-browser Button Board quick toggle.
// ------------------------------------------------------------------
/** The toggle is a PERSONAL, per-browser preference
 *  (localStorage `ad4_bb_local`: "1" shown / "0" hidden). It
 *  NEVER reads or writes the Manage Pages & sections settings,
 *  and Manage changes never overwrite it: the homepage section's
 *  effective visibility for this browser is the local override
 *  when the user has ever clicked the toggle, and the Manage
 *  default for their audience (stamped on the section and the
 *  buttons as data-bb-manage-default) until then.
 *  v0.0.63 (item 5): the ButtonBoard is special — the
 *  Manage boxes set only the DEFAULT, and the server now
 *  renders the section on the homepage ALWAYS, so this
 *  toggle reveals it for anyone who clicks, logged in or
 *  not, whatever Manage says. (Visitors get the
 *  secrets-stripped board; the stripping is server-side
 *  in prepare_bb.) The old "hidden by the administrator"
 *  toast is gone. */
const BB_LOCAL_KEY = "ad4_bb_local";

function bbLocalOverride(): boolean | null {
  try {
    const v = localStorage.getItem(BB_LOCAL_KEY);
    return v === "1" ? true : v === "0" ? false : null;
  } catch {
    return null;
  }
}

function bbEffectiveShown(section: HTMLElement | null): boolean {
  const local = bbLocalOverride();
  if (local !== null) return local;
  if (section) return section.dataset.bbManageDefault !== "0";
  const btn = document.querySelector<HTMLElement>('[data-action="toggle-bb-local"]');
  return btn ? btn.dataset.bbManageDefault !== "0" : true;
}

function syncBbToggle() {
  const section = document.getElementById("panel-buttonboard");
  const shown = bbEffectiveShown(section);
  if (section) section.hidden = !shown;
  document.querySelectorAll<HTMLElement>('[data-action="toggle-bb-local"]').forEach((b) => {
    b.setAttribute("aria-pressed", String(shown));
  });
}

function toggleBbLocal() {
  const section = document.getElementById("panel-buttonboard");
  // v0.0.63 (item 5): no refusal branch any more — on the
  // homepage the section is always in the page (pages.rs
  // renders it even when Manage hides the board by
  // default), so the click always reveals/hides it. Off
  // the homepage the section is absent because it only
  // exists there; the preference still flips for the next
  // visit home.
  const next = !bbEffectiveShown(section);
  try {
    localStorage.setItem(BB_LOCAL_KEY, next ? "1" : "0");
  } catch {
    /* private mode etc. — the flip still applies to this page. */
  }
  syncBbToggle();
}

function initBbLocalToggle() {
  syncBbToggle();
  // Nav refreshes re-render the toggle buttons with the
  // server-stamped Manage default; re-apply the local state.
  document.addEventListener("ad4:changed", () => syncBbToggle());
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
    case "open-help": {
      // v0.0.45 (item 5): the floating visitor-help button
      // (anonymous homepage only — the server renders it nowhere
      // else, so no state check is needed here).
      openDialog("help-modal");
      break;
    }
    case "toggle-bb-local": {
      // v0.0.45 (item 6): the per-browser Button Board toggle —
      // flips localStorage only (see initBbLocalToggle).
      toggleBbLocal();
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
    case "history-back": {
      // v0.0.52 (item 6): the frame view's Back button — a
      // real history back (the user came from a navbar /
      // ButtonBoard click), falling back to home when the
      // frame view was opened directly (no history entry).
      if (window.history.length > 1) window.history.back();
      else window.location.href = "/";
      break;
    }
    case "close-login": {
      // The login modal's Cancel button.
      void requestClose(dialog("login-modal"));
      break;
    }
    case "close-modal": {
      // The tree editor / bookmark form Cancel button. Every
      // remaining emitter lives in content loaded into
      // #modal (v0.0.52 audit), but resolve the CLOSEST
      // dialog first so this action can never again close a
      // dialog behind the one the button sits in (the
      // v0.0.51 Tag Editor ✕ bug).
      void requestClose(actionEl.closest("dialog") as HTMLDialogElement | null ?? dialog("modal"));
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
  "focus-search": t("ui.shortcut_focus_search"),
  "open-help": t("ui.shortcut_open_help"),
  "toggle-theme": t("ui.shortcut_toggle_theme"),
  "open-login": t("ui.shortcut_open_login"),
  "toggle-nav": t("ui.shortcut_toggle_nav"),
  "go-home": t("ui.shortcut_go_home"),
  "go-copypasta": t("ui.shortcut_go_copypasta"),
  "go-remoteshell": t("ui.shortcut_go_remoteshell"),
  "go-board": t("ui.shortcut_go_board"),
  "go-kanban": t("ui.shortcut_go_kanban"),
  "go-widgets": t("ui.shortcut_go_widgets"),
  "go-links": t("ui.shortcut_go_links"),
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
      // v0.0.53 (item 2): Esc also returns focus to the
      // closed flyout's row, so keyboard travel resumes
      // where the menu was entered.
      const open = openFlyouts();
      const top = open[open.length - 1];
      closeTopFlyout();
      const home = top ? flyoutHomes.get(top) : undefined;
      const target = home?.querySelector<HTMLElement>(":scope > .tree-row > .tree-toggle")
        ?? home?.querySelector<HTMLElement>(":scope > .tree-row a[href], :scope > .tree-row button");
      target?.focus();
      return;
    }
    // v0.0.53 (item 2): with no flyout open, Esc closes the
    // row's action cluster and returns focus to the row.
    if (openCluster && !anyDialogOpen()) {
      const row = clusterHome.get(openCluster);
      closeSidenavCluster();
      if (row) rowFocusablesOf(row)[0]?.focus();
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
//   Search — a filter box in the panel head's actions span
//   (v0.0.53: the Message Board header pattern — controls in
//   the top bar; it used to be its own row under the head):
//   typing filters the rows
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
        ? t(rows.length === 1 ? "ui.widgets_count_one" : "ui.widgets_count_many", { count: String(rows.length) })
        : shown === 0
          ? t("ui.widgets_no_match", { q })
          : t(rows.length === 1 ? "ui.widgets_shown_one" : "ui.widgets_shown_many", { shown: String(shown), total: String(rows.length) });
  }
}

function initWidgetsPage(): void {
  if (window.location.pathname !== "/widgets") return;
  // v0.0.53 (item 1): the filter box is server-rendered in
  // the panel head's actions span now (the Message Board
  // header pattern — controls in the top bar, description
  // after); this only wires it. The old code built the box
  // here and inserted it as its own row below the head.
  const input = document.getElementById("ad4-widget-search") as HTMLInputElement | null;
  if (input && !input.dataset.wired) {
    input.dataset.wired = "1";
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
  // v0.0.38: compare against the path WITHOUT its query string.
  // The node forms for the Administrative and cloned trees post to
  // "/admin/nodes?tree=admin" / "?tree=clone:…", and both checks
  // below used to fail on the "?" — so a navbar "+" add in those
  // trees never refreshed the nav and the new item only appeared
  // after F5 (the Bookmarks form posts to the bare "/admin/nodes",
  // which is why only it worked). Found from Figa's v0.0.37
  // screenshot report.
  const path = (cfg?.path ?? "").split("?")[0];
  const verb = (cfg?.verb ?? "").toUpperCase();
  // htmx's own request record: any non-GET to /admin/nodes* is a
  // node mutation. GETs are the edit/move forms opening in #modal.
  if (verb && verb !== "GET" && (path === "/admin/nodes" || path.startsWith("/admin/nodes/"))) return true;
  // Fallback for an htmx detail without requestConfig: the element
  // that issued the request names its own hx-post (the node forms
  // and the tree buttons in admin.rs all carry hx-post + #tree).
  const post = (elt?.getAttribute("hx-post") ?? "").split("?")[0];
  return post === "/admin/nodes" || post.startsWith("/admin/nodes/");
}

/** v0.0.40: the My Bookmarks twin of isNodeMutationRequest —
 *  any non-GET htmx request to /bookmarks* (node create / edit /
 *  clone / pin / drag are fetch-or-form posts under that root;
 *  the list rename/clone forms are plain posts that navigate, so
 *  they never reach this handler). */
function isBookmarkMutationRequest(elt: HTMLElement | null, detail: unknown): boolean {
  const cfg = (detail as { requestConfig?: { path?: string; verb?: string } } | null)?.requestConfig;
  const path = (cfg?.path ?? "").split("?")[0];
  const verb = (cfg?.verb ?? "").toUpperCase();
  if (verb && verb !== "GET" && (path === "/bookmarks" || path.startsWith("/bookmarks/"))) return true;
  const post = (elt?.getAttribute("hx-post") ?? "").split("?")[0];
  return post === "/bookmarks" || post.startsWith("/bookmarks/");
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
async function refreshTopNav(reveal?: NavReveal): Promise<void> {
  const nav = document.querySelector(".topnav") as HTMLElement | null;
  if (!nav) return;
  closeAllFlyouts();
  closeTopnavStrip();
  let res: Response;
  try {
    res = await fetch(window.location.href, { headers: { "X-Requested-With": "fetch" } });
  } catch {
    return;
  }
  if (!res.ok) return;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  // v0.0.46 (item 9): the fetched page is rendered in the
  // SERVER's nav mode, not the browser's local one. When the
  // server serves LEFT mode, its top bar rides inside
  // <template id="topbar-template"> — and a template's content is
  // invisible to querySelector on the document, so the fresh
  // `.topnav` read as null and this refresh silently no-opped
  // for every user who had switched to top mode locally: top-mode
  // CRUD never showed until F5 (Figa's report). Fall back to the
  // template's copy — its innerHTML is the same markup.
  const fresh =
    doc.querySelector(".topnav") ??
    (doc.querySelector("#topbar-template") as HTMLTemplateElement | null)?.content.querySelector(".topnav") ??
    null;
  if (!fresh) return;
  nav.innerHTML = fresh.innerHTML;
  processHtmx(nav);
  // v0.0.40: best-effort reveal in the top bar too (the sidebar
  // reveal below is the primary one — the topnav's dropdowns are
  // transient, so this only opens/flashes when it can).
  // v0.0.46 (item 9): with the refresh above actually landing in
  // top mode, the reveal is no longer best-effort — it opens the
  // trigger's dropdown and flashes the row, the topbar twin of
  // the sidebar reveal; sections flash their trigger row.
  if (reveal?.nodeId) revealNavNode(nav, reveal.nodeId);
  else if (reveal?.sectionId) revealTopnavSection(nav, reveal.sectionId);
  // v0.0.53 (item 2): re-anchor the hover unit after the
  // swap (see refreshSidebarNav).
  reevaluateUnitFromPointer();
}

/** v0.0.46 (item 9): flash a topbar tree trigger's row for a
 *  section-level change (clone / rename landing in top mode) —
 *  the topbar twin of revealNavSection (its sections are
 *  `.topnav-root[data-nav-section]` divs, not <details>). */
function revealTopnavSection(root: ParentNode, sectionId: string): boolean {
  const sec = root.querySelector(`.topnav-root[data-nav-section="${CSS.escape(sectionId)}"]`) as HTMLElement | null;
  if (!sec) return false;
  const row = sec.querySelector(":scope > .tree-row") as HTMLElement | null;
  if (!row) return false;
  row.scrollIntoView({ block: "nearest", inline: "center" });
  flashNavRow(row);
  return true;
}

// ------------------------------------------------------------------
// v0.0.40 — nav reveal + state preservation (Figa's ask).
//
// After any navbar CRUD the re-render must (a) keep the user's
// place — nav scroll position, open tree sections, open flyout
// chain — and (b) SHOW them the change: scroll the changed item
// to the centre of the nav viewport and flash it for ~3 s. The
// changed item's identity arrives as `NavReveal`:
//   nodeId    — a node/list item id (from the X-EU-Node-Id
//               response header, or the drag's own id);
//   sectionId — a tree/list section (data-tree-id) for
//               tree-level actions that land via redirect
//               (the `hl=section:<id>` URL param, see
//               initNavHighlightFromUrl).
// Deletes pass NO reveal: the item is gone, so the refresh just
// preserves scroll + open state (documented choice).
// ------------------------------------------------------------------
interface NavReveal {
  nodeId?: string;
  sectionId?: string;
}

/** The ~3 s fade highlight (app.css `.nav-changed`). */
function flashNavRow(el: HTMLElement): void {
  el.classList.remove("nav-changed");
  void el.offsetWidth; // restart the animation if re-flashed
  el.classList.add("nav-changed");
  window.setTimeout(() => el.classList.remove("nav-changed"), 3400);
}

/** Open the flyout chain around `li`, scroll its row to the
 *  centre of its scroll container(s) and flash it. Works for a
 *  row at any depth: the section <details> opens, every ancestor
 *  flyout opens PINNED (outermost first, via the same openFlyout
 *  the caret clicks use), then scrollIntoView centres the row —
 *  inside a flyout panel that scrolls the panel; at root level
 *  it scrolls the sidebar. Returns false when the row is not in
 *  this root (e.g. a top-mode-only id while refreshing the
 *  sidebar). */
function revealNavNode(root: ParentNode, nodeId: string): boolean {
  const li = root.querySelector(`li.tree-node[data-id="${CSS.escape(nodeId)}"]`) as HTMLElement | null;
  if (!li) return false;
  const section = li.closest("details[data-tree-id]") as HTMLDetailsElement | null;
  if (section) section.open = true;
  // Ancestor flyouts, outermost first. In the freshly rendered
  // markup a flyout is a child of its home <li>, so the chain is
  // plain DOM ancestry (no flyout has been moved to <body> yet).
  const homes: HTMLElement[] = [];
  let cur: HTMLElement | null = li;
  while (cur) {
    const fly = cur.closest(".tree-flyout") as HTMLElement | null;
    if (!fly) break;
    // v0.0.46 (item 9): the home is the flyout's parent .tree-node
    // — an <li> in the sidebar, but a <div class="topnav-root">
    // for a topbar dropdown. The old `li.tree-node` selector
    // missed the topbar root, so a top-mode reveal never opened
    // the dropdown and flashed a hidden row.
    const home = fly.parentElement?.closest(".tree-node") as HTMLElement | null;
    if (!home || home === cur) break;
    homes.unshift(home);
    cur = home;
  }
  for (const home of homes) {
    const row = home.querySelector(":scope > .tree-row") as HTMLElement | null;
    if (row) openFlyout(home, row, { pinned: true });
  }
  const row = li.querySelector(":scope > .tree-row") as HTMLElement | null;
  if (!row) return false;
  row.scrollIntoView({ block: "center", behavior: "smooth" });
  flashNavRow(row);
  return true;
}

/** Reveal a whole tree/list SECTION (clone/rename landing):
 *  scroll its header to the centre and flash it. The section is
 *  NOT force-opened — a fresh clone renders closed on purpose
 *  (v0.0.39), and landing closed-but-highlighted is the point. */
function revealNavSection(root: ParentNode, sectionId: string): boolean {
  const details = root.querySelector(`details[data-tree-id="${CSS.escape(sectionId)}"]`) as HTMLElement | null;
  if (!details) return false;
  const head = details.querySelector(":scope > summary") as HTMLElement | null;
  if (!head) return false;
  head.scrollIntoView({ block: "center", behavior: "smooth" });
  flashNavRow(head);
  return true;
}

/** v0.0.40: tell the page a CRUD mutation just landed, so
 *  interested fragments can refresh themselves (today: the
 *  Manage → History tables on /admin/history, below).
 *  Event-driven only, never polled. */
function notifyAd4Changed(): void {
  document.dispatchEvent(new CustomEvent("ad4:changed"));
}

/** v0.0.40: History page live refresh — when a mutation lands
 *  while the user sits on /admin/history (a navbar + add, a
 *  modal clone, a drag…), re-fetch the tables fragment and swap
 *  it in, so the new entry (with its plain-language description)
 *  is just THERE, and its Restore button works at once (the
 *  restore forms are plain forms; their confirm + submit flow
 *  is the document-delegated submit listener, which a swapped-in
 *  form picks up for free). A refresh already in flight is not
 *  doubled up; one more event during it queues one more pass. */
function initHistoryLiveRefresh(): void {
  const live = document.getElementById("history-tables");
  if (!live) return;
  let running = false;
  let queued = false;
  const refresh = async (): Promise<void> => {
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      const res = await fetch("/admin/history/fragment", { headers: { "X-Requested-With": "fetch" } });
      if (res.ok) {
        const doc = new DOMParser().parseFromString(await res.text(), "text/html");
        const fresh = doc.getElementById("history-tables");
        const current = document.getElementById("history-tables");
        if (fresh && current) {
          current.replaceWith(fresh);
          // The newest change is the top row — flash it so the
          // eye lands on what just appeared.
          const firstRow = fresh.querySelector("table.history tr:nth-child(2)");
          if (firstRow) flashNavRow(firstRow as HTMLElement);
        }
      }
    } catch {
      /* a failed refresh leaves the page as-is; the next change retries */
    } finally {
      running = false;
      if (queued) {
        queued = false;
        void refresh();
      }
    }
  };
  document.addEventListener("ad4:changed", () => void refresh());
}

async function refreshSidebarNav(reveal?: NavReveal): Promise<void> {
  const nav = document.querySelector(".side-nav") as HTMLElement | null;
  if (!nav) return;
  // v0.0.40: snapshot the FULL reading state before the swap —
  // the nav scroll position and the open flyout chain (as the
  // home rows' node ids, outermost first) join the v0.0.38
  // section snapshot. A reveal (below) supersedes the restore:
  // the user is taken TO the change instead of back to where
  // they were.
  const scrollBefore = nav.scrollTop;
  const flyoutChain: string[] = [];
  openFlyouts().forEach((f) => {
    const home = flyoutHomes.get(f);
    if (home?.dataset.id) flyoutChain.push(home.dataset.id);
  });
  closeAllFlyouts();
  // v0.0.38: snapshot which tree sections are open BEFORE the
  // swap — the fresh markup carries the server's defaults (the
  // Administrative tree renders closed), so without this a "+"
  // add into an open tree made the section snap shut and the new
  // item looked like it never appeared (part of Figa's v0.0.37
  // "needed F5" report).
  const openBefore = new Map<string, boolean>();
  nav.querySelectorAll<HTMLElement>("details[data-tree-id]").forEach((d) => {
    openBefore.set(d.dataset.treeId ?? "", (d as HTMLDetailsElement).open);
  });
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
  nav.querySelectorAll<HTMLElement>("details[data-tree-id]").forEach((d) => {
    const was = openBefore.get(d.dataset.treeId ?? "");
    if (was !== undefined) (d as HTMLDetailsElement).open = was;
  });
  processHtmx(nav);
  // Re-bind the open-state memory listeners on the fresh
  // <details> (see initSidebarMemory) and persist the restored
  // set, so the next full load restores the same state.
  (window as unknown as { EUBindSidebarDetails?: (root: ParentNode) => void }).EUBindSidebarDetails?.(nav);
  // v0.0.40: reveal the change, or put the user back where they
  // were (flyout chain first — reopening panels can move the
  // scroll — then the recorded scrollTop).
  let revealed = false;
  if (reveal?.nodeId) revealed = revealNavNode(nav, reveal.nodeId);
  if (!revealed && reveal?.sectionId) revealed = revealNavSection(nav, reveal.sectionId);
  if (!revealed) {
    for (const id of flyoutChain) {
      const home = nav.querySelector(`li.tree-node[data-id="${CSS.escape(id)}"]`) as HTMLElement | null;
      const row = home?.querySelector(":scope > .tree-row") as HTMLElement | null;
      if (home && row && flyoutOf(home)) openFlyout(home, row, { pinned: true });
    }
    nav.scrollTop = scrollBefore;
  }
  // v0.0.53 (item 2): the swap replaced the nav DOM under
  // a possibly stationary pointer — re-anchor the hover
  // unit on whatever row is under it now.
  reevaluateUnitFromPointer();
}

/** v0.0.41 (Task 3): refresh BOTH navs after a mutation, with
 *  the ACTIVE nav refreshed LAST. Both refreshers close every
 *  open flyout before their swap (an orphaned panel would point
 *  at a removed row), and a reveal opens its flyout chain in the
 *  nav it targets — flyouts are document-global, so whichever
 *  refresh runs SECOND would close the chain the first one just
 *  revealed (and flash a row in the hidden nav instead). Running
 *  them concurrently (the old `void` pair) made the winner a
 *  fetch race; running sidebar-then-topnav unconditionally (the
 *  old refreshAfterModalChange) always let the topnav's close
 *  kill a sidebar reveal whenever a .topnav element was in the
 *  DOM. Ordering by the live mode makes the visible nav's
 *  reveal the final state in both modes. */
async function refreshBothNavs(reveal?: NavReveal): Promise<void> {
  if (document.body.classList.contains("nav-top")) {
    await refreshSidebarNav(reveal);
    await refreshTopNav(reveal);
  } else {
    await refreshTopNav(reveal);
    await refreshSidebarNav(reveal);
  }
}

/** v0.0.40: tree/list clone + rename land via a full-page
 *  redirect carrying `hl=section:<data-tree-id>` (trash.rs
 *  `with_hl`). On load: strip the param (textually, like the
 *  undo params — no re-serialising) and reveal that section in
 *  the sidebar once the shell is up. */
/** v0.0.44 (Fix 3): set by initNavHighlightFromUrl when this load
 *  carries a reveal target — the sidebar-scroll restore in
 *  initSidebarMemory then SKIPS its restore for this load, so
 *  the reveal (which must center the changed item) wins. */
let navHighlightPending = false;

function initNavHighlightFromUrl(): void {
  const raw = (window.location.search ?? "").replace(/^\?/, "");
  if (!raw) return;
  const parts = raw.split("&");
  const hl = parts.find((p) => p.startsWith("hl="));
  if (!hl) return;
  const value = decodeURIComponent(hl.slice(3));
  if (value.startsWith("section:")) navHighlightPending = true;
  const rest = parts.filter((p) => !p.startsWith("hl=")).join("&");
  window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
  if (!value.startsWith("section:")) return;
  const sectionId = value.slice("section:".length);
  // The sidebar memory may restore sections a beat later; a
  // short delay lets the reveal win the final scroll position.
  window.setTimeout(() => {
    const nav = document.querySelector(".side-nav");
    if (nav) revealNavSection(nav, sectionId);
    // v0.0.46 (item 9): in top mode the visible twin gets its
    // flash too (the sidebar above is display:none there).
    if (document.body.classList.contains("nav-top")) {
      const top = document.querySelector(".topnav");
      if (top) revealTopnavSection(top, sectionId);
    }
  }, 350);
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
/** v0.0.44 (Fix 6): after a navbar visibility-eye save from the
 *  homepage, the panels themselves may appear/disappear (the
 *  homepage checkbox) — re-fetch the page and swap the whole
 *  `.panels` container, the refreshHomeButtonBoard pattern one
 *  level up. Panel drag is delegated on `document`, so the swap
 *  keeps it working. No-op off the homepage. */
async function refreshHomePanels(): Promise<void> {
  const wrap = document.querySelector("div.panels") as HTMLElement | null;
  if (!wrap) return;
  let res: Response;
  try {
    res = await fetch(window.location.href, { headers: { "X-Requested-With": "fetch" } });
  } catch {
    return;
  }
  if (!res.ok) return;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const fresh = doc.querySelector("div.panels");
  if (!fresh) return;
  wrap.innerHTML = fresh.innerHTML;
  processHtmx(wrap);
}

/** v0.0.63 (item 4): flash a ButtonBoard tile the way the
 *  navbar row flashes — blue (.nav-changed) after a move /
 *  edit / clone, so the eye can follow the same item in
 *  both places. Tiles carry data-bb-tile="<node id>" in
 *  the grids and in the folder modal. */
function flashBbTile(nodeId: string | null | undefined): void {
  if (!nodeId) return;
  document
    .querySelectorAll<HTMLElement>(`[data-bb-tile="${CSS.escape(nodeId)}"]`)
    .forEach((tile) => flashNavRow(tile));
}

async function refreshHomeButtonBoard(flashNodeId?: string | null): Promise<void> {
  const panel = document.querySelector("#panel-buttonboard") as HTMLElement | null;
  if (!panel) return;
  // v0.0.63 (item 4): the board's own refresh swaps the
  // whole .bb-sections set + the folder-modal data and
  // re-renders an open folder level. The old code here
  // replaced the panel's innerHTML — modal, script and
  // all — which detached the inline script's modal/data
  // references, so folder tiles could go stale or dead
  // after the first refresh. Delegate to it when present
  // (it is, wherever the panel is); the fallback swaps
  // only the sections wrapper, never the modal.
  const eu = (window as unknown as { EURefreshButtonBoard?: () => Promise<void> })
    .EURefreshButtonBoard;
  if (eu) {
    await eu();
  } else {
    let res: Response;
    try {
      res = await fetch(window.location.href, { headers: { "X-Requested-With": "fetch" } });
    } catch {
      return;
    }
    if (!res.ok) return;
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const fresh = doc.querySelector("#panel-buttonboard .bb-sections");
    const live = panel.querySelector(".bb-sections");
    if (!fresh || !live) return;
    live.innerHTML = fresh.innerHTML;
    processHtmx(live as HTMLElement);
  }
  flashBbTile(flashNodeId);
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
async function refreshAfterModalChange(reveal?: NavReveal): Promise<void> {
  // v0.0.40: a clone passes its new node's id so the sidebar
  // scrolls to it and flashes it; a delete passes nothing (the
  // item is gone — the refresh just preserves scroll + state).
  // v0.0.41: via refreshBothNavs — the ACTIVE nav refreshes
  // last, so its reveal is not closed by the other nav's
  // closeAllFlyouts (see refreshBothNavs).
  await refreshBothNavs(reveal);
  notifyAd4Changed();
  await refreshTree();
  // v0.0.29 item 8: a clone / delete from the edit modal changes
  // the board too (a cloned tile appears, a deleted row must go) —
  // the same stale-board gap as a save, so the board and the home
  // panel refresh here as well. Both no-op off their pages.
  // v0.0.63 (item 4): one refresh for both surfaces —
  // refreshHomeButtonBoard delegates to the board's own
  // EURefreshButtonBoard when present (home panel AND
  // /buttonboard page share it) and flashes the changed
  // tile blue, matching the navbar reveal.
  if (document.querySelector("#panel-buttonboard")) {
    await refreshHomeButtonBoard(reveal?.nodeId);
  } else {
    await (window as unknown as { EURefreshButtonBoard?: () => Promise<void> }).EURefreshButtonBoard?.();
    flashBbTile(reveal?.nodeId);
  }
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
      // v0.0.51 (item 1): carry the board on screen in the
      // refresh fetch. A bare "/kanban/board" makes the server
      // fall back to the FIRST board, so cloning a card on any
      // other board swapped Main Board's content in while the
      // subnav (outside #kanban-board) kept highlighting the
      // board the user was on — content and highlight desynced,
      // and kanban.ts then read Main's id as current. The
      // rendered board's data-board-id is the same source
      // kanban.ts trusts (currentBoardId), so read it before
      // the swap.
      const bid = kb.querySelector<HTMLElement>(".kanban-board")?.dataset.boardId;
      const res = await fetch(bid ? `/kanban/board?board=${encodeURIComponent(bid)}` : "/kanban/board", { headers: { "X-Requested-With": "fetch" } });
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
      const name = titleInput?.value?.trim() || t("ui.this_post");
      const askProt = window.Ad4ConfirmDelete;
      if (typeof askProt !== "function") {
        toast(t("ui.confirm_unavailable"));
        return;
      }
      let okProt = false;
      try {
        okProt = await askProt(
          "post",
          name,
          true,
          t("ui.delete_item_title"),
          t("ui.delete_item_msg"),
        );
      } catch {
        return;
      }
      if (!okProt) return;
    } else {
      const ok = await confirmDialog(
        t("ui.delete_item_title"),
        t("ui.delete_item_msg"),
      );
      if (!ok) return;
    }
  }
  if (!isDelete && btn.classList.contains("nav-clone")) {
    // v0.0.42: a NAVBAR row clone asks FIRST (Figa's rule:
    // navbar clone operations always confirm). The .nav-clone
    // buttons are exactly the navbar rows' clone buttons — site
    // trees (layout.rs clone_new) and My Bookmarks rows
    // (bookmarks.rs) — while the edit modal's own Clone button
    // is a plain .btn inside a modal the user already opened on
    // purpose and keeps its one-click behaviour. A folder's
    // message names the whole subtree, with its item count.
    // v0.0.54 (item 2): an action-row button lives inside the
    // flyout, and the open flyout is moved to <body> — so
    // closest("li.tree-node") is null for it, and the confirm
    // used to fall back to "this item" with no subtree count
    // (a leaf cluster button never hit this: the cluster is
    // re-appended to its home row before the click handler
    // reads it). Resolve through the flyout's home node
    // instead (flyoutHomes maps each open flyout to the node
    // it belongs to).
    const row =
      btn.closest<HTMLElement>("li.tree-node") ??
      (() => {
        const fly = containingFlyout(btn);
        return fly ? flyoutHomes.get(fly) ?? null : null;
      })();
    const title =
      row?.dataset.nodeTitle ||
      row?.querySelector(".tree-label")?.textContent?.trim() ||
      t("ui.this_item");
    const isFolder = !!row?.classList.contains("has-sub");
    const count = isFolder && row ? row.querySelectorAll("li.tree-node").length : 0;
    const ok = await confirmDialog(
      t("ui.clone_title", { title }),
      isFolder
        ? t("ui.clone_folder_msg", { count: count ? t(count === 1 ? "ui.clone_count_one" : "ui.clone_count_many", { count: String(count) }) : "" })
        : t("ui.clone_msg"),
      t("ui.clone"),
    );
    if (!ok) return;
  }
  btn.setAttribute("disabled", "");
  // v0.0.41 (Task 4): a NAVBAR delete flashes its row RED for
  // ~600 ms before the row disappears, so the eye sees WHAT is
  // being deleted. Only the two navbar node shapes are matched:
  // site trees post to /admin/nodes/{id}/delete… and My
  // Bookmarks deletes are DELETE /bookmarks/{id}?list=… — users
  // (/admin/users/…), kanban cards and board posts are NOT
  // navbar rows and are deliberately skipped. The class goes on
  // the nav's li.tree-node[data-id] AND the same id's row in the
  // Manage page's #tree (li[data-id]) when present. No matching
  // row → no delay, the delete proceeds at once.
  let flashRows: HTMLElement[] = [];
  if (isDelete) {
    const navDeleteId =
      /^\/admin\/nodes\/([^/]+)\/delete(?:\?.*)?$/.exec(url)?.[1]
      ?? (method === "DELETE" ? /^\/bookmarks\/([^/]+)(?:\?.*)?$/.exec(url)?.[1] : undefined);
    if (navDeleteId) {
      flashRows = Array.from(document.querySelectorAll<HTMLElement>(
        `li.tree-node[data-id="${CSS.escape(navDeleteId)}"], #tree li[data-id="${CSS.escape(navDeleteId)}"]`,
      ));
      // v0.0.63 (item 4): the same item's ButtonBoard tile
      // (home panel / board page / open folder modal)
      // flashes red with the navbar row, then the refresh
      // after the delete removes it — no F5.
      const bbTiles = Array.from(document.querySelectorAll<HTMLElement>(
        `[data-bb-tile="${CSS.escape(navDeleteId)}"]`,
      ));
      bbTiles.forEach((tile) => tile.classList.add("nav-deleting"));
      flashRows.push(...bbTiles);
      if (flashRows.length) {
        // v0.0.49 (item 6): pin the chain of any flash row that
        // lives in an open flyout for the whole flash window —
        // the belt to the launcher pin's braces (this handler is
        // also reached by deletes whose edit modal was opened
        // from search or the Manage tree, where no flyout pin
        // happened). A pinned chain is immune to the hover-close
        // countdown, so the row below stays VISIBLE while it
        // flashes; the refresh after the fetch closes/refreshes
        // the flyout as usual once the row is gone.
        flashRows.forEach((li) => {
          const panel = containingFlyout(li);
          if (panel && panel.classList.contains("open")) pinFlyoutChain(panel, li);
        });
        flashRows.forEach((li) => {
          li.classList.add("nav-deleting");
          (li.querySelector(":scope > .tree-row, :scope > .row") as HTMLElement | null)?.classList.add("nav-deleting");
        });
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }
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
      // A failed delete never happened: un-flash the rows.
      flashRows.forEach((li) => {
        li.classList.remove("nav-deleting");
        li.querySelectorAll(".nav-deleting").forEach((el) => el.classList.remove("nav-deleting"));
      });
      toast(t("ui.failed_status", { status: String(res.status) }));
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
    // v0.0.41: the fallback label reads the modal's title field
    // ONLY while the modal is actually open. The v0.0.41 row
    // clone buttons invoke this handler with NO modal open, and
    // #modal-body keeps the LAST form's markup after a close —
    // reading it unconditionally would label a row clone/delete
    // with a stale, unrelated item's title. (The server's undo
    // header label wins over this fallback in undoFromResponse
    // anyway; this keeps the fallback honest too.)
    // closeDialog(dialog("modal")) below is likewise safe with
    // no modal open: closeDialog no-ops on a closed/absent dialog.
    const modalTitle = dialog("modal")?.open
      ? (document.querySelector('#modal-body input[name="title"]') as HTMLInputElement | null)?.value?.trim() ?? ""
      : "";
    if (isDelete) {
      const fallback =
        modalTitle
        || decodeURIComponent(url.split("/").filter(Boolean).pop() ?? "")
        || t("ui.deleted_item");
      if (!undoFromResponse(res, fallback)) toast(t("ui.deleted_ok"));
    } else {
      // v0.0.40: clones are stashed server-side too (kanban card
      // clone joined in this release; tree-node / bookmark clones
      // already were) — surface the Undo toast instead of the
      // plain "Cloned ✓" whenever the response carries a token.
      const fallback =
        modalTitle
        || decodeURIComponent(url.split("/").filter(Boolean).pop() ?? "")
        || t("ui.cloned_item");
      if (!undoFromResponse(res, fallback)) toast(t("ui.cloned_ok"));
    }
    closeDialog(dialog("modal"));
    // v0.0.40: a clone reveals its new row in the nav (the clone
    // endpoints send X-EU-Node-Id); a delete reveals nothing.
    const revealId = !isDelete ? res.headers.get("x-eu-node-id") : null;
    await refreshAfterModalChange(revealId ? { nodeId: revealId } : undefined);
  } catch {
    toast(t("ui.network_error"));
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
        const label = decodeUndoLabel(xhr.getResponseHeader("x-ad4-undo-label")) || t("ui.deleted_item");
        showUndoToast(token, label, undefined, undoOptsForAction(xhr.getResponseHeader("x-ad4-undo-action"), label));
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
  // v0.0.57 (item 1): only a FORM submission closes the modal.
  // The user edit modal's Clone button is an hx-get BUTTON inside
  // #modal — its request loads the clone form into #modal-body, and
  // the old unguarded check closed the modal (and toasted "Saved
  // ✓") before the clone form ever landed, so user clone was
  // unreachable from the UI at all. A button that loads another
  // form into the modal must not count as a save. (The tree rename
  // modal's Delete button is also a button, but its handler answers
  // HX-Redirect, so the page navigates and the modal closes that
  // way regardless.)
  if (form.tagName === "FORM" && form.closest("#modal")) {
    const dlg = dialog("modal");
    if (dlg) closeDialog(dlg);
    toast(t("ui.saved_ok"));
    // Node save/add (v3.5 §1): the form swaps nothing itself
    // (hx-swap="none" — its old hx-target="#tree" aborted the whole
    // request on pages without #tree), so refresh both the sidebar
    // nav and the tree list, each only if it is on this page.
    // The old location.reload() here threw the user back to the top
    // and lost scroll / composer state for nothing. User modal
    // forms are not node mutations, so they never refresh the
    // sidebar (their own swap targets already show the change);
    // bookmark modal forms refresh it for the reveal only
    // (v0.0.40, the branch below).
    if (nodeMutation) {
      // v3.13 §2: the server answers a create / edit / clone with
      // the node's id in the X-EU-Node-Id header. After the tree
      // refresh lands, expand to that node and flash its row.
      const nodeId = d.xhr?.getResponseHeader("X-EU-Node-Id") || null;
      // v0.0.40: the NAV refreshes get the same id — the sidebar
      // now scrolls to the changed row, opens its folder chain
      // and flashes it (revealNavNode), instead of just restoring
      // state and leaving the user to hunt for the change.
      const reveal: NavReveal | undefined = nodeId ? { nodeId } : undefined;
      // v0.0.41: serialized, active nav last (refreshBothNavs) —
      // the old concurrent pair made the reveal a fetch race.
      void refreshBothNavs(reveal);
      if (nodeId) {
        void refreshTree().then(() => revealTreeNode(nodeId));
      } else {
        void refreshTree();
      }
      notifyAd4Changed();
    } else if (isBookmarkMutationRequest(form, d)) {
      // v0.0.40: My Bookmarks saves get the same nav reveal (the
      // bookmark handlers send X-EU-Node-Id too, as of this
      // release). The form's own swap already updated its
      // section; the sidebar refresh adds the scroll + flash.
      const nodeId = d.xhr?.getResponseHeader("X-EU-Node-Id") || null;
      void refreshSidebarNav(nodeId ? { nodeId } : undefined);
      notifyAd4Changed();
    }
  } else if (nodeMutation) {
    // Node buttons on /admin/tree itself (up / down / clone /
    // delete — admin.rs `act()`): they swap #tree, but the sidebar
    // needs the same refresh, since add/delete/clone/reorder change
    // what it shows too.
    const nodeId = d.xhr?.getResponseHeader("X-EU-Node-Id") || null;
    void refreshBothNavs(nodeId ? { nodeId } : undefined);
    notifyAd4Changed();
  }
  // v0.0.44 (Fix 6): the navbar visibility-eye form
  // (data-refresh-navs) — the generic #modal branch above closed
  // the modal and toasted; the undo toast came from the response
  // headers. What remains is the REFRESH: both navs re-render
  // with the new visibility (grayed / hidden rows), Manage
  // followers hear ad4:changed, and on the homepage the panels
  // swap too (the homepage checkbox may add/remove a section).
  if ((form as HTMLElement).dataset?.refreshNavs) {
    void refreshBothNavs();
    notifyAd4Changed();
    void refreshHomePanels();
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
    // v0.0.63 (item 4): refresh + blue-flash the tile.
    const bbNodeId = d.xhr?.getResponseHeader("X-EU-Node-Id") || null;
    if (document.querySelector("#panel-buttonboard")) {
      void refreshHomeButtonBoard(bbNodeId);
    } else {
      void (window as unknown as { EURefreshButtonBoard?: () => Promise<void> })
        .EURefreshButtonBoard?.()
        .then(() => flashBbTile(bbNodeId));
    }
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
    toast(t("ui.something_wrong"));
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
  // v0.0.56 (item 9): the widget form is `form.stack.composer`
  // too (widgets/mod.rs `form_markup`) — and the guard below
  // used to run on it as well. A widget made of JavaScript
  // only has an EMPTY `html` field, so the guard read that as
  // an empty post body, cancelled the request and toasted
  // "Write something in the post first" — the widget was never
  // created, so its "Mark as new!" badge never showed (Lock's
  // report: a JS-only widget, marked new, no badge on
  // /widgets). The guard belongs to the BOARD composer only:
  // that is the one form carrying the Tiptap island
  // (`.editor[data-editor]`), whose hidden `html` input the
  // editor keeps in sync. A form without the island is not a
  // post, whatever its class list says, and passes through.
  if (!form.querySelector(".editor[data-editor]")) return;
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
  toast(t("ui.post_body_empty"));
});
// Clear the red outline the moment the user starts typing again.
document.addEventListener("input", (e) => {
  const t = e.target as HTMLElement;
  const editor = t.closest?.(".editor[data-editor]") as HTMLElement | null;
  editor?.classList.remove("editor-error");
});

// v0.0.50 (item 2) — Type=URL requires a URL in the node editor.
// Figa's repro: folder01 → + → Type: URL, forgot the URL, OK →
// the item was added AS A FOLDER (a Link node with no URL is a
// folder in this model, so the empty-URL save silently became
// one). The fix is layered, like the composer check above:
//   * the URL row follows the Type select — hidden + disabled
//     for a Folder (folders never carry URLs), aria-required
//     for a URL item (the server renders the initial state; the
//     change listener below keeps it in step);
//   * this configRequest hook refuses the submit BEFORE the
//     request leaves when Type=URL and the URL box is empty:
//     the inline error by the field unhides, the field takes
//     focus, and the modal stays open with everything intact;
//   * the server re-checks (NodeForm::validate /
//     MyNodeForm::validate → 400), so no path can store a
//     URL item without a URL again.
// Both editors (admin node form, My Bookmarks form) carry
// data-node-form; these delegated handlers cover both, including
// modal content swapped in by htmx.
function clearNodeUrlError(form: HTMLFormElement): void {
  const err = form.querySelector<HTMLElement>("[data-url-error]");
  if (err) err.hidden = true;
  form.querySelector('input[name="url"]')?.removeAttribute("aria-invalid");
}
function syncNodeFormUrlRow(form: HTMLFormElement): void {
  const kindSel = form.querySelector<HTMLSelectElement>('select[name="kind"]');
  const urlInput = form.querySelector<HTMLInputElement>('input[name="url"]');
  if (!kindSel || !urlInput) return;
  const folder = kindSel.value === "folder";
  form.querySelectorAll<HTMLElement>("[data-url-row]").forEach((r) => {
    r.hidden = folder;
  });
  // v0.0.52 (item 6): the "Open in iframe" row follows the
  // Type too — visible only for a URL item (a folder, divider
  // or JS item never carries the flag; the server invariant
  // clears it regardless). The checkbox is disabled while
  // hidden so a stale tick cannot submit.
  const link = kindSel.value === "link";
  form.querySelectorAll<HTMLElement>("[data-iframe-row]").forEach((r) => {
    r.hidden = !link;
    const box = r.querySelector<HTMLInputElement>('input[name="open_in_iframe"]');
    if (box) box.disabled = !link;
  });
  // A disabled input is not submitted at all — a Folder save
  // cannot smuggle the URL the user typed before switching Type
  // (the server clears folder URLs anyway; this stops the form
  // from inviting the mistake).
  urlInput.disabled = folder;
  urlInput.setAttribute("aria-required", kindSel.value === "link" ? "true" : "false");
  if (folder) clearNodeUrlError(form);
}
document.addEventListener("change", (e) => {
  const sel = e.target as HTMLElement;
  if (!(sel instanceof HTMLSelectElement) || sel.name !== "kind") return;
  const form = sel.closest<HTMLFormElement>("form[data-node-form]");
  if (form) syncNodeFormUrlRow(form);
});
document.addEventListener("htmx:afterSwap", () => {
  document
    .querySelectorAll<HTMLFormElement>("form[data-node-form]")
    .forEach(syncNodeFormUrlRow);
});
document.addEventListener("input", (e) => {
  const inp = e.target as HTMLElement;
  if (!(inp instanceof HTMLInputElement)) return;
  const form = inp.closest<HTMLFormElement>("form[data-node-form]");
  if (!form) return;
  // Any typing in the form re-syncs the URL row (see the
  // no-event belt below) — typing the title after a no-event
  // Type switch enables the URL field before the user reaches
  // it.
  syncNodeFormUrlRow(form);
  if (inp.name === "url" && inp.value.trim()) clearNodeUrlError(form);
});
// The no-event belt (the v0.0.46 icon-sync lesson, applied to
// the URL row): the Type select's value can move without a
// delivered `change` event (assistive tech, autofill, a
// swallowed event), which would leave the URL row hidden +
// disabled under a Type=URL select — the user could not even
// click into the field. Re-syncing on focusin + input means
// the first field the user touches after such a switch puts
// the row right, and the configRequest hook below re-syncs
// once more at submit time.
document.addEventListener("focusin", (e) => {
  const el = e.target as HTMLElement;
  const form = el.closest<HTMLFormElement>("form[data-node-form]");
  if (form) syncNodeFormUrlRow(form);
});
document.addEventListener("htmx:configRequest", (e: Event) => {
  const d = (e as CustomEvent).detail;
  const form = d.elt as HTMLFormElement | null;
  if (!form || !form.matches("form[data-node-form]")) return;
  const kindSel = form.querySelector<HTMLSelectElement>('select[name="kind"]');
  const urlInput = form.querySelector<HTMLInputElement>('input[name="url"]');
  if (!kindSel || !urlInput) return;
  // Submit-time sync: re-derive the row state from the Type
  // select's CURRENT value (a no-event switch leaves it stale),
  // and make sure a URL item's URL actually rides the request
  // even if htmx gathered parameters while the field was still
  // disabled.
  syncNodeFormUrlRow(form);
  if (kindSel.value === "link" && d.parameters) d.parameters.url = urlInput.value;
  if (kindSel.value !== "link" || urlInput.value.trim()) return;
  e.preventDefault();
  const err = form.querySelector<HTMLElement>("[data-url-error]");
  if (err) err.hidden = false;
  urlInput.setAttribute("aria-invalid", "true");
  urlInput.focus();
});

// v0.0.72 (item 1) — DIVIDERnn hidden divider names. Choosing
// Type=Divider in an ADD form prefills the Title with the
// tree/list's next free hidden name (the server stamps it as
// data-next-divider; model::next_divider_title), shown grey
// (.divider-placeholder) because it renders as a plain line
// with no label. The prefill is selected, so typing replaces
// it with a section label in one keystroke; saving it as-is
// makes the plain line. The rules that keep this from
// fighting the user:
//   * only a CREATE form auto-fills, and only while the title
//     is empty or still the auto-filled name — a title the
//     user typed first is kept (it becomes the label);
//   * switching the Type away from Divider clears an
//     untouched auto-filled name, so a folder/URL never
//     inherits "DIVIDER07" by accident; a typed label stays;
//   * on an EDIT form nothing is auto-filled (converting a
//     folder to a divider keeps its name as the label), but
//     an existing DIVIDERnn title shows grey again, and
//     focusing a grey title selects it all for type-over.
// The pattern is the server's (model::is_divider_placeholder):
// DIVIDER + digits, case-insensitive — deliberately typing
// DIVIDER07 also hides the label, by design.
const DIVIDER_PLACEHOLDER_RE = /^DIVIDER\d+$/i;
function isDividerPlaceholder(title: string): boolean {
  return DIVIDER_PLACEHOLDER_RE.test(title.trim());
}
function syncNodeFormDivider(form: HTMLFormElement): void {
  const kindSel = form.querySelector<HTMLSelectElement>('select[name="kind"]');
  const title = form.querySelector<HTMLInputElement>('input[name="title"]');
  if (!kindSel || !title) return;
  const hint = form.querySelector<HTMLElement>("[data-divider-hint]");
  if (hint) hint.hidden = kindSel.value !== "divider";
  title.classList.toggle(
    "divider-placeholder",
    kindSel.value === "divider" && isDividerPlaceholder(title.value),
  );
}
document.addEventListener("change", (e) => {
  const sel = e.target as HTMLElement;
  if (!(sel instanceof HTMLSelectElement) || sel.name !== "kind") return;
  const form = sel.closest<HTMLFormElement>("form[data-node-form]");
  if (!form) return;
  const title = form.querySelector<HTMLInputElement>('input[name="title"]');
  if (title && !form.dataset.editKind) {
    // A create form (no data-edit-kind stamp).
    const auto = form.dataset.autoDividerTitle ?? "";
    if (sel.value === "divider" && (title.value.trim() === "" || title.value === auto)) {
      const next = form.dataset.nextDivider ?? "DIVIDER01";
      title.value = next;
      form.dataset.autoDividerTitle = next;
      // Focus + select the grey name: typing now replaces it
      // with a label; Tab/Enter/Save keeps the plain line.
      title.focus();
      title.select();
    } else if (sel.value !== "divider" && auto && title.value === auto) {
      title.value = "";
      delete form.dataset.autoDividerTitle;
    }
  }
  syncNodeFormDivider(form);
  // The duplicate-title check exempts dividers (v0.0.71) —
  // the auto-filled name must not flash red either.
  if (title) dupCheckInput(title);
});
document.addEventListener("input", (e) => {
  const inp = e.target as HTMLElement;
  if (!(inp instanceof HTMLInputElement)) return;
  if (inp.name === "title") {
    const form = inp.closest<HTMLFormElement>("form[data-node-form]");
    if (form) syncNodeFormDivider(form);
    // The clone modal's copy-name field (admin.rs clone_form)
    // greys the same way while it holds a DIVIDERnn name.
    if (inp.hasAttribute("data-divider-title")) {
      inp.classList.toggle("divider-placeholder", isDividerPlaceholder(inp.value));
    }
  }
});
document.addEventListener("focusin", (e) => {
  const inp = e.target as HTMLElement;
  if (
    inp instanceof HTMLInputElement &&
    inp.name === "title" &&
    inp.classList.contains("divider-placeholder")
  ) {
    // A grey hidden name selects whole on focus, so the
    // first keystroke replaces it with a label. (Selecting
    // on every focus is safe here precisely because the
    // value is a machine name, not half-typed user text —
    // once the user types a label the class, and this
    // behaviour, are gone.)
    inp.select();
  }
});
document.addEventListener("htmx:afterSwap", () => {
  document
    .querySelectorAll<HTMLFormElement>("form[data-node-form]")
    .forEach(syncNodeFormDivider);
});

// v0.0.72 (item 2) — warn before Save changes an item's Type.
// Editing an existing item (the server stamps data-edit-kind
// + data-child-count on the edit form; a create carries
// neither and never warns) and switching the Type select
// makes Save ask the shared confirm modal first, naming the
// item, the from -> to change, and the REAL impact of that
// conversion — the bullets below are built from what the
// save actually does (NodeForm::apply / MyNodeForm::apply +
// Node::apply_kind_icon_invariant, audited for v0.0.72):
//   * children are always kept stored (site trees always
//     did; My Bookmarks Folder -> URL used to drop them and
//     was aligned in this version) — reachable from the
//     submenu, except hidden while the item is a divider;
//   * a URL is removed by every non-URL type; "Open in
//     iframe" is switched off with it;
//   * an untouched icon picker resets to the new type's
//     default (folder icon / no icon); a picked icon wins;
//   * tags/keywords/comments/secret/checkboxes, the
//     launch-widget id and the HTML/CSS/JS code are kept
//     as shown/stored — widget and code simply go inactive
//     under a divider/JS (or non-JS) type.
// Cancel returns to the edit modal with every edit intact
// (the confirm stacks above it; nothing was submitted).
// Confirm re-submits the same form once, flagged so this
// gate lets it through. This is a UI gate only: the server
// accepts the same POST it always did, so API clients and
// hand-posted forms are unaffected (no confirm flag is
// required server-side — the Undo toast + history are the
// safety net there, as before).
function kindName(kind: string): string {
  return t(`ui.kind_name_${kind}`);
}
function kindChangeMessage(form: HTMLFormElement, from: string, to: string): string {
  const title =
    form.querySelector<HTMLInputElement>('input[name="title"]')?.value.trim() ?? "";
  const field = (name: string) =>
    form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)?.value.trim() ?? "";
  const children = Number(form.dataset.childCount ?? "0") || 0;
  const bullets: string[] = [];
  if (to === "folder") bullets.push(t("ui.kind_change_to_folder"));
  if (to === "link") bullets.push(t("ui.kind_change_to_link"));
  if (to === "divider") {
    bullets.push(
      isDividerPlaceholder(title)
        ? t("ui.kind_change_to_divider_plain", { title })
        : t("ui.kind_change_to_divider_label", { title }),
    );
  }
  if (to === "js") bullets.push(t("ui.kind_change_to_js"));
  if (from === "divider" && to !== "divider") {
    bullets.push(t("ui.kind_change_from_divider"));
  }
  if (children > 0) {
    bullets.push(
      t(
        to === "divider"
          ? "ui.kind_change_children_hidden"
          : "ui.kind_change_children_flyout",
        { n: String(children) },
      ),
    );
  }
  const url = field("url");
  if (to !== "link" && url) {
    bullets.push(t("ui.kind_change_url_removed", { url }));
  }
  const iframe = form.querySelector<HTMLInputElement>('input[name="open_in_iframe"]');
  if (to !== "link" && iframe?.checked) {
    bullets.push(t("ui.kind_change_iframe_off"));
  }
  // Icon defaulting only bites when the picker was untouched
  // (icon_manual=0) and the new type is folder/URL — a
  // divider/JS save never defaults the icon.
  if (field("icon_manual") === "0" && (to === "folder" || to === "link")) {
    bullets.push(t(to === "folder" ? "ui.kind_change_icon_folder" : "ui.kind_change_icon_none"));
  }
  const widgetId = field("widget_id") || form.dataset.widgetId || "";
  if (widgetId && (to === "divider" || to === "js")) {
    bullets.push(t("ui.kind_change_widget_inactive", { id: widgetId, to: kindName(to) }));
  }
  const hasCode =
    form.dataset.hasJsCode === "1" || !!(field("html") || field("css") || field("js"));
  if (hasCode && to !== "js") {
    bullets.push(t("ui.kind_change_js_inactive", { to: kindName(to) }));
  }
  if (to === "js" && !hasCode) {
    bullets.push(t("ui.kind_change_js_empty"));
  }
  bullets.push(t("ui.kind_change_kept"));
  bullets.push(t("ui.kind_change_undo"));
  const intro = t("ui.kind_change_intro", {
    title,
    from: kindName(from),
    to: kindName(to),
  });
  return [intro, ...bullets.map((b) => `• ${b}`)].join("\n");
}
document.addEventListener(
  "submit",
  (e) => {
    const form = e.target as HTMLFormElement | null;
    if (!form || form.tagName !== "FORM" || !form.matches("form[data-node-form]")) return;
    const from = form.dataset.editKind;
    if (!from) return; // a create — never warns
    const kindSel = form.querySelector<HTMLSelectElement>('select[name="kind"]');
    if (!kindSel) return;
    const to = kindSel.value;
    if (to === from) return; // type unchanged — no warning
    if (
      form.dataset.kindChangeConfirmed === to &&
      Date.now() - Number(form.dataset.kindChangeConfirmedAt ?? "0") < 10000
    ) {
      // The confirmed re-submit: let it through exactly once.
      // The timestamp keeps a stale flag (the re-submit was
      // blocked by the duplicate check, say) from silently
      // waiving the warning on a later, separate save.
      delete form.dataset.kindChangeConfirmed;
      delete form.dataset.kindChangeConfirmedAt;
      return;
    }
    // A URL item with no URL is refused by the inline check
    // (htmx:configRequest above) — let that speak first
    // instead of warning about a save that cannot happen.
    const urlInput = form.querySelector<HTMLInputElement>('input[name="url"]');
    if (to === "link" && urlInput && !urlInput.value.trim()) return;
    e.preventDefault();
    e.stopPropagation();
    void (async () => {
      const ask = window.EUConfirm;
      if (typeof ask !== "function") {
        toast(t("ui.confirm_unavailable"));
        return;
      }
      let ok = false;
      try {
        ok = await ask(
          t("ui.kind_change_title", { from: kindName(from), to: kindName(to) }),
          kindChangeMessage(form, from, to),
          t("ui.kind_change_confirm"),
          t("ui.kind_change_cancel"),
        );
      } catch {
        return;
      }
      if (!ok) {
        // Back to the edit modal, edits intact; focus the
        // Type select so the choice that prompted this is
        // the thing under the user's hands.
        kindSel.focus();
        return;
      }
      form.dataset.kindChangeConfirmed = to;
      form.dataset.kindChangeConfirmedAt = String(Date.now());
      form.requestSubmit();
    })();
  },
  true,
);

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
//   form[data-ask-reset-erase]     — erase only the seeded #example items (v0.0.37)
//   The three reset forms ask TWICE (v0.0.37 double modal).
document.addEventListener("submit", (e) => {
  const form = e.target as HTMLFormElement;
  // v0.0.73: tree import-over asks first, naming the tree that
  // will be replaced (the modal form carries its name in
  // data-ask-import-tree). Import-as-new replaces nothing, so it
  // submits straight away.
  if (form.matches("form[data-ask-import-tree]")) {
    const mode = form.querySelector<HTMLInputElement>('input[name="mode"]:checked');
    if (mode?.value !== "over") return;
    e.preventDefault();
    void (async () => {
      const ask = window.EUConfirm;
      if (typeof ask !== "function") {
        toast(t("ui.confirm_unavailable"));
        return;
      }
      const name = form.dataset.askImportTree ?? "";
      let ok = false;
      try {
        ok = await ask(t("ui.import_tree_title"), t("ui.import_tree_msg", { name }));
      } catch {
        return;
      }
      if (ok) form.submit();
    })();
    return;
  }
  const msg: [string, string] | null =
    form.matches("form[data-ask-restore]")
      ? [t("ui.restore_snapshot_title"), t("ui.restore_snapshot_msg")]
      : form.matches("form[data-ask-system-restore]")
        ? [t("ui.restore_backup_title"), t("ui.restore_backup_msg")]
        : form.matches("form[data-ask-backup]")
          ? [t("ui.restore_backup_title"), t("ui.restore_backup_msg")]
          : form.matches("form[data-ask-reset-seed]")
            ? [t("ui.reset_seed_title"), t("ui.reset_seed_msg")]
            : form.matches("form[data-ask-reset-erase]")
              ? [t("ui.reset_erase_title"), t("ui.reset_erase_msg")]
              : form.matches("form[data-ask-reset-empty]")
              ? [t("ui.reset_empty_title"), t("ui.reset_empty_msg")]
              : null;
  if (!msg) return;
  e.preventDefault();
  void (async () => {
    const ask = window.EUConfirm;
    if (typeof ask !== "function") {
      toast(t("ui.confirm_unavailable"));
      return;
    }
    let ok = false;
    try {
      ok = await ask(msg[0], msg[1]);
    } catch {
      return;
    }
    if (!ok) return;
    // v0.0.37: the three Manage resets ask TWICE (double modal) —
    // the second confirm names the point of no return.
    const isReset =
      form.matches("form[data-ask-reset-seed]") ||
      form.matches("form[data-ask-reset-erase]") ||
      form.matches("form[data-ask-reset-empty]");
    if (isReset) {
      try {
        ok = await ask(t("ui.absolutely_sure"), t("ui.second_confirmation", { msg: msg[1] }), t("ui.yes_do_it"));
      } catch {
        return;
      }
      if (!ok) return;
    }
    form.submit();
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
// v0.0.57 (item 5): the Manage page's picker is owned by
// manage.ts (confirm modal + floating Save bar) — applying it
// here would change the theme before the user has confirmed
// anything, so a picker inside #theme-form is skipped. Any other
// #theme-picker (none exists today) keeps the live behaviour.
document.addEventListener("change", (e) => {
  const picker = (e.target as HTMLElement).closest("#theme-picker") as HTMLSelectElement | null;
  if (!picker) return;
  if (picker.closest("#theme-form")) return;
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
  btn.setAttribute("title", t("ui.switch_to_top_bar"));
  btn.setAttribute("aria-label", t("ui.switch_to_top_bar"));
  btn.innerHTML = `<svg class="ic" aria-hidden="true"><use href="/static/icons.svg#layout-dashboard"/></svg><span class="side-label">${t("ui.toggle_navbar")}</span>`;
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
  const label = pos === "top" ? t("ui.switch_to_left_sidebar") : t("ui.switch_to_top_bar");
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
      // v0.0.40: the site save is undoable — the followed
      // redirect's final URL carries the token; surface the Undo
      // toast (the save itself stays otherwise silent, per
      // v0.0.6 §12 — the toast IS the undo affordance, not a
      // success announcement).
      try {
        const followed = new URL(r.url, window.location.href).searchParams;
        const token = followed.get("undo");
        if (token) {
          const label = decodeURIComponent(followed.get("undo_label") ?? "") || t("ui.site_settings");
          showUndoToast(token, label, undefined, undoOptsForAction(followed.get("undo_action"), label));
        }
      } catch { /* the flash below still confirms the save */ }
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
    .catch(() => toast(t("ui.nav_switch_save_failed")));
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
    // v0.0.44 (Overhaul A): startWidth (a rect) and the pointer
    // delta are VISUAL px; --sidebar-width is a LAYOUT px value
    // (and the stored width keeps layout semantics, so a width
    // saved before the scale shipped means the same).
    const width = Math.max(180, Math.min(440, Math.round(toLayoutPx(startWidth + ev.clientX - startX))));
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
$(".side-nav")?.addEventListener("scroll", () => { closeAllFlyouts(); reevaluateUnitFromPointer(); }, { passive: true });
window.addEventListener("resize", () => { closeAllFlyouts(); reevaluateUnitFromPointer(); });

// Tag every dialog title on load (the #modal one is tagged on swap).
DIALOG_IDS.forEach((id) => {
  const dlg = dialog(id);
  if (dlg) tagModalTitle(dlg);
});

initPanelDrag();
initBbLocalToggle();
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
// v0.0.76 (item 2): a login that started with a pinned-open
// folder restores that folder here and does NOT autofocus
// search — the one exception to the rule below, and only
// when the restore actually landed. The hero input's native
// `autofocus` already fired during parse, so blur it: focus
// belongs nowhere in particular, the folder is the point.
initLoginPinRestore();
const loginPinRestored = consumeLoginPinnedFlyout();
if (loginPinRestored) {
  document.body.dataset.loginPinRestored = "1";
  const q = searchInput();
  if (q && document.activeElement === q) q.blur();
}
// v0.0.12 §1: LAST step of init — focus the home search (see
// autofocusHomeSearch). Nothing after this moves #search-wrap.
if (!loginPinRestored) autofocusHomeSearch();
// v0.0.29 §3: AFTER the search focus — a denied-app landing
// (`?denied=…`) toasts and, for anonymous viewers, opens the
// login modal, which must win the focus (see handleDeniedRedirect).
handleDeniedRedirect();
handleErrorRedirect();
initPendingUndos();
initNavHighlightFromUrl();
initHistoryLiveRefresh();

// ------------------------------------------------------------------
// v0.0.37: navbar tree drag-and-drop. Rows rendered by layout.rs
// `menu_item` carry data-nav-tree / data-node-title /
// data-node-parent. Only editors see the pencil/plus, and only
// they can drag (the row is made draggable on mousedown, like the
// board/kanban patterns, so text selection and clicks still
// work). Blue insertion lines (app.css .nav-drop-before/after)
// show the landing slot; the middle of a folder row means INTO
// the folder (.nav-drop-into). On drop, EUConfirm asks first —
// only a confirmed drop POSTs to the existing
// POST /admin/nodes/{id}/drag endpoint (with a `before` anchor
// sibling id, because the navbar shows only in_navbar rows and a
// raw index would count a different list). After a confirmed
// move, the Undo toast carries the confirm step (undoOptsForAction
// "drag"). My Bookmarks rows DO carry data-nav-tree ("my:<list>")
// and drag within their own list via /bookmarks/{id}/drag
// (v0.0.40 routing fix in the drop handler below — before this
// they were sent to the site-tree endpoint and always failed).
// ------------------------------------------------------------------
(function initNavDrag() {
  type NavDrag = { id: string; tree: string; title: string; el: HTMLElement };
  let drag: NavDrag | null = null;
  let dropEl: HTMLElement | null = null;
  let armed: HTMLElement | null = null;

  const rowOf = (e: Event): HTMLElement | null => {
    const t = e.target as HTMLElement;
    const li = t.closest?.(".tree-node[data-nav-tree]") as HTMLElement | null;
    return li;
  };
  const treeQ = (tree: string): string =>
    tree === "admin" ? "?tree=admin" : tree === "bookmarks" ? "" : `?tree=clone:${tree}`;
  const targetName = (tree: string): string =>
    tree === "admin" ? "Administrative" : tree === "bookmarks" ? "Bookmarks" : tree;

  // v0.0.38 ROOT-CAUSE FIX (Figa's report: navbar drag never
  // started in left mode): the v0.0.37 arming refused to arm when
  // the mousedown landed on a `button, a, input, select,
  // textarea` — but a nav row's ENTIRE clickable surface is an
  // <a> (links) or a <button class="menu-btn"> (folders/widgets),
  // so in practice the row only armed from the few pixels of row
  // padding and dragstart never fired for real users. Now the row
  // arms from anywhere EXCEPT the row's action controls (pencil,
  // plus, submenu toggle) and form fields: a genuine drag then
  // starts from the link/button (the browser suppresses the click
  // after a real drag, so navigation/flyout behaviour is
  // unchanged for plain clicks), and mouseup disarms again so
  // text selection and clicks stay normal — the same
  // arm-on-mousedown / disarm-on-mouseup pattern the board uses.
  document.addEventListener("mousedown", (e) => {
    // v0.0.44 (Fix 5): never arm for visitors who can't edit —
    // the drag must not even start (no server round-trip, no
    // "not allowed" toast). The gate is the server-stamped
    // data-can-edit, the same truth the hover buttons render by.
    if (!canEditNav()) return;
    const li = rowOf(e);
    if (!li) return;
    // v0.0.67 (item 3): autosort is effective for this tree —
    // the rows show sorted, so a drag would write a manual
    // order from a display nobody chose. Don't arm; turn
    // autosort off (tree pencil / Manage) to drag again. The
    // manual order underneath is untouched either way.
    if (li.dataset.autosort === "1") return;
    const t = e.target as HTMLElement;
    if (t.closest(".nav-edit, .nav-clone, .nav-add, .tree-toggle, input, select, textarea")) {
      li.draggable = false;
      if (armed === li) armed = null;
      return;
    }
    li.draggable = true;
    armed = li;
  });
  document.addEventListener("mouseup", () => {
    // A press that did not become a drag disarms the row again
    // (a real drag keeps `draggable` until dragend, below).
    if (!drag && armed) {
      armed.draggable = false;
      armed = null;
    }
  });
  document.addEventListener("dragstart", (e) => {
    const li = rowOf(e);
    if (!li || !li.draggable) return;
    drag = {
      id: li.dataset.id ?? "",
      tree: li.dataset.navTree ?? "bookmarks",
      title: li.dataset.nodeTitle ?? "this item",
      el: li,
    };
    li.classList.add("nav-dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", drag.id); } catch { /* older engines */ }
    }
  });
  const clearMarks = () => {
    document.querySelectorAll(".nav-drop-before,.nav-drop-after,.nav-drop-into").forEach((el) =>
      el.classList.remove("nav-drop-before", "nav-drop-after", "nav-drop-into"),
    );
    dropEl = null;
  };
  // v0.0.50 candidate (nav-drag dead sliver): resolve the row
  // GEOMETRICALLY when the event target is not itself a row —
  // the list padding under a <details> summary, the summary
  // itself, or a flyout gap. Chrome delivers no dragover in
  // the first few px under a summary (v0.0.38), and the old
  // handler early-returned on a null row, leaving the PREVIOUS
  // section's blue line painted while the pointer was already
  // over the next section's first row: indicator and commit
  // disagreed (the drop recomputed correctly). The gap belongs
  // to the row below it — the shared drag story's rule 2,
  // which this drag was the one exception to. Rows are scoped
  // to the container the pointer is in, so a nested flyout's
  // rows never answer for the section behind it.
  const rowNear = (e: DragEvent): HTMLElement | null => {
    const direct = rowOf(e);
    if (direct) return direct;
    const t = e.target as HTMLElement;
    const container = t.closest?.("details.side-bookmarks, .tree-flyout") as HTMLElement | null;
    if (!container) return null;
    const own = ([...container.querySelectorAll(".tree-node[data-nav-tree]")] as HTMLElement[]).filter(
      (r) => r.closest("details.side-bookmarks, .tree-flyout") === container && r.getBoundingClientRect().height > 0,
    );
    for (const r of own) {
      if (r.getBoundingClientRect().bottom > e.clientY) return r;
    }
    return own[own.length - 1] ?? null;
  };
  // Paint the landing line from dragenter AND dragover (the
  // board's pattern): dragover alone fires only 1-3 times per
  // element crossing in headless Chrome, so a fast approach
  // into the dead sliver could dwell with a stale line. A
  // pointer over no row clears the line instead of leaving
  // the previous section's mark behind.
  const paintDrop = (e: DragEvent) => {
    if (!drag) return;
    const li = rowNear(e);
    if (!li || li === drag.el) {
      clearMarks();
      return;
    }
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    clearMarks();
    const r = li.getBoundingClientRect();
    const y = (e.clientY - r.top) / Math.max(r.height, 1);
    const isFolder = li.classList.contains("has-sub");
    if (isFolder && y > 0.3 && y < 0.7) li.classList.add("nav-drop-into");
    else if (y < 0.5) li.classList.add("nav-drop-before");
    else li.classList.add("nav-drop-after");
    dropEl = li;
  };
  document.addEventListener("dragenter", (e) => {
    if (drag) e.preventDefault();
    paintDrop(e);
  });
  document.addEventListener("dragover", paintDrop);
  document.addEventListener("dragend", () => {
    drag?.el.classList.remove("nav-dragging");
    drag?.el.removeAttribute("draggable");
    drag = null;
    if (armed) {
      armed.draggable = false;
      armed = null;
    }
    clearMarks();
  });
  document.addEventListener("drop", async (e) => {
    if (!drag) return;
    e.preventDefault();
    const src = drag;
    // The drop event's own position is ground truth; the
    // dragover tracker (dropEl) is only a fallback. v0.0.38:
    // dragover sampling can MISS the final row (Chrome delivers
    // no dragover in the first few px under a <details>
    // summary, measured in the navbar-drag-browser suite),
    // which used to make a cross-section drop act on the last
    // row of the PREVIOUS section instead. rowNear resolves
    // that dead sliver geometrically (the row below the
    // pointer), so the commit and the painted line agree.
    const li = rowNear(e) ?? dropEl;
    drag = null;
    src.el.classList.remove("nav-dragging");
    clearMarks();
    if (!li || li === src.el) return;
    // The drop mode is recomputed from the drop event's own
    // coordinates (same math as dragover) — never read from a
    // dataset value a dragover may not have written for this row.
    const r = li.getBoundingClientRect();
    const y = (e.clientY - r.top) / Math.max(r.height, 1);
    const mode = li.classList.contains("has-sub") && y > 0.3 && y < 0.7 ? "into" : y < 0.5 ? "before" : "after";
    let parent: string | null = null;
    let before: string | null = null;
    let after = false;
    let destLabel = "";
    const liTitle = li.dataset.nodeTitle ?? t("ui.this_item");
    if (mode === "into") {
      parent = li.dataset.id ?? null;
      destLabel = t("ui.nav_move_inside", { title: liTitle });
    } else {
      parent = (li.dataset.nodeParent ?? "") || null;
      before = li.dataset.id ?? null;
      after = mode === "after";
      destLabel = t(after ? "ui.nav_move_after" : "ui.nav_move_before", { title: liTitle });
    }
    const dstTree = li.dataset.navTree ?? src.tree;
    if (dstTree !== src.tree) destLabel += t("ui.nav_move_in_tree", { tree: targetName(dstTree) });
    // v0.0.40: My Bookmarks rows carry data-nav-tree="my:<list>"
    // and their drag endpoint is /bookmarks/{id}/drag — but this
    // handler used to send them to the SITE-tree endpoint with
    // ?tree=clone:my:…, which names a tree that does not exist,
    // so a My Bookmarks navbar drag always failed. Route them
    // properly: same-list moves only (per-user data never crosses
    // into the site trees, and vice versa).
    const srcIsMy = src.tree.startsWith("my:");
    const dstIsMy = dstTree.startsWith("my:");
    if (srcIsMy !== dstIsMy || (srcIsMy && dstTree !== src.tree)) {
      toast(t("ui.my_bookmarks_move_error"), "error");
      return;
    }
    const ask = window.EUConfirm;
    if (typeof ask !== "function") {
      toast(t("ui.confirm_unavailable"));
      return;
    }
    let ok = false;
    try {
      ok = await ask(t("ui.move_item_title"), t("ui.move_item_msg", { title: src.title, dest: destLabel }), t("ui.move"));
    } catch {
      return;
    }
    if (!ok) return;
    try {
      const res = srcIsMy
        ? await fetch(`/bookmarks/${encodeURIComponent(src.id)}/drag?list=${encodeURIComponent(src.tree.slice(3))}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              parent: parent ?? undefined,
              before: before ?? undefined,
              after,
            }),
          })
        : await fetch(`/admin/nodes/${encodeURIComponent(src.id)}/drag${treeQ(src.tree)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              target: dstTree === src.tree ? undefined : dstTree === "bookmarks" || dstTree === "admin" ? dstTree : `clone:${dstTree}`,
              parent: parent ?? undefined,
              before: before ?? undefined,
              after,
              clone: e.altKey,
            }),
          });
      if (!res.ok) {
        toast((await res.text()).trim() || t("ui.move_refused"), "error");
        return;
      }
      const data = (await res.json()) as { undo_token?: string; undo_label?: string; undo_action?: string };
      if (data.undo_token) {
        const label = data.undo_label || src.title;
        showUndoToast(data.undo_token, label, undefined, undoOptsForAction(data.undo_action ?? "drag", label));
      } else {
        toast(t("ui.moved_ok", { title: src.title }), "success");
      }
      // v0.0.40: was location.reload() — a full reload threw
      // away the nav scroll + open state and never showed the
      // user where the item landed. Refresh the nav in place
      // and reveal the moved row instead (the undo toast is
      // recorded in sessionStorage either way, and Undo itself
      // still reloads after restoring).
      await refreshBothNavs({ nodeId: src.id });
      // v0.0.63 (item 4): the home ButtonBoard panel (and
      // the board page) show the same trees — refresh them
      // and blue-flash the moved tile, like the navbar row.
      // This drop handler was the one mutation path that
      // never refreshed the board, so a navbar move left
      // the panel stale until F5.
      if (document.querySelector("#panel-buttonboard")) {
        await refreshHomeButtonBoard(src.id);
      } else {
        await (window as unknown as { EURefreshButtonBoard?: () => Promise<void> })
          .EURefreshButtonBoard?.();
        flashBbTile(src.id);
      }
      notifyAd4Changed();
    } catch {
      toast(t("ui.move_failed_conn"), "error");
    }
  });
  // (v0.0.38: the drop handler recomputes its mode from the drop
  // event itself; the old dataset-recording dragover listener is
  // gone — it was the stale-read half of the boundary bug above.)
})();

// ------------------------------------------------------------------
// v0.0.42: drag to reorder whole TREE sections and WEBAPP links
// in the navbar — the section-level sibling of initNavDrag.
// Same mechanics (arm on mousedown, blue insertion line,
// EUConfirm on drop, undo toast after), different units:
//   * trees — details.side-bookmarks[data-nav-section] in the
//     sidebar, .topnav-root[data-nav-section] in the topnav,
//     dragged from their HEADER (summary / trigger row), never
//     from their rows (those drags are initNavDrag's). The drop
//     POSTs the full registry id order to /admin/trees/reorder;
//     the server rewrites the §11 registry Vec order — the same
//     order both navs and the Manage tree editor render from.
//   * apps — a[data-nav-app] in either nav (the attribute is
//     rendered for admins only). The drop POSTs the full
//     app_order to /admin/apps/reorder, which applies it through
//     the same helper the Manage "Pages & sections" save uses.
// My Bookmarks sections carry no data-nav-section: per-user
// lists keep their fixed place after the site trees.
// ------------------------------------------------------------------
(function initNavSectionDrag() {
  type Unit = {
    kind: "tree" | "app";
    id: string;
    name: string;
    el: HTMLElement;
    horizontal: boolean;
  };
  let drag: Unit | null = null;
  let dropEl: HTMLElement | null = null;
  let armed: HTMLElement | null = null;

  const TREE_SEL = "details.side-bookmarks[data-nav-section], .topnav-root[data-nav-section]";
  const APP_SEL = "a.side-link[data-nav-app], a.topnav-app[data-nav-app]";

  const unitOf = (el: HTMLElement): Unit | null => {
    const t = el.closest<HTMLElement>(TREE_SEL);
    if (t) {
      const name =
        t.querySelector(".side-label, .tree-label")?.textContent?.trim() || "tree";
      return {
        kind: "tree",
        id: t.dataset.navSection ?? "",
        name,
        el: t,
        horizontal: t.classList.contains("topnav-root"),
      };
    }
    const a = el.closest<HTMLElement>(APP_SEL);
    if (a) {
      const name =
        a.querySelector(".side-label, .topnav-app-label")?.textContent?.trim() ||
        a.title ||
        "app";
      return {
        kind: "app",
        id: a.dataset.navApp ?? "",
        name,
        el: a,
        horizontal: a.classList.contains("topnav-app"),
      };
    }
    return null;
  };

  /** The unit a press on `e.target` may drag, or null. A tree
   *  drags only from its header and only when the header shows
   *  an edit affordance (pencil for admins, + for editors) —
   *  viewers who cannot reorder get no drag, matching the
   *  server gate. Action controls never arm. */
  const handleOf = (e: Event): Unit | null => {
    const t = e.target as HTMLElement;
    const u = unitOf(t);
    if (!u) return null;
    if (u.kind === "tree") {
      const head = u.el.querySelector(":scope > summary, :scope > .tree-row");
      if (!head || !head.contains(t)) return null;
      if (
        t.closest(
          ".nav-edit, .nav-clone, .nav-add, .tree-toggle, input, select, textarea",
        )
      )
        return null;
      if (!u.el.querySelector(".nav-edit, .nav-add")) {
        // v0.0.44: in TOP mode the trigger's buttons may be
        // portaled to <body> in the open action strip (Fix 1) —
        // a strip HOMED in this unit still proves the affordance.
        const home = openStrip ? stripHome.get(openStrip) : undefined;
        if (!(home && u.el.contains(home))) return null;
      }
    }
    return u;
  };

  /** Units of the same kind in the same nav container as `u`,
   *  in their CURRENT on-screen order. The sidebar and the
   *  topnav are separate containers: a drag never crosses navs. */
  const siblingsOf = (u: Unit): HTMLElement[] => {
    const sel = u.kind === "tree" ? TREE_SEL : APP_SEL;
    const container =
      u.kind === "tree"
        ? u.el.closest(".side-nav, nav.topnav")
        : u.el.closest("nav.side-apps, nav.topnav-apps");
    if (!container) return [u.el];
    return Array.from(container.querySelectorAll<HTMLElement>(sel)).filter(
      (el) => unitOf(el)?.kind === u.kind,
    );
  };

  document.addEventListener("mousedown", (e) => {
    // v0.0.44 (Fix 5): same arming gate as the row drag (the
    // tree-header affordance check in handleOf already implies
    // it; this makes the invariant explicit for app units too).
    if (!canEditNav()) return;
    const u = handleOf(e);
    if (!u) return;
    u.el.draggable = true;
    armed = u.el;
  });
  document.addEventListener("mouseup", () => {
    if (!drag && armed) {
      armed.draggable = false;
      armed = null;
    }
  });
  document.addEventListener("dragstart", (e) => {
    const t = e.target as HTMLElement;
    const u = unitOf(t);
    if (!u || !u.el.draggable) return;
    // A ROW drag (initNavDrag) may be in flight instead — rows
    // are li.tree-node; section units never are.
    if (t.closest("li.tree-node") && !u.el.contains(t.closest("li.tree-node"))) return;
    drag = u;
    u.el.classList.add("nav-dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      try {
        e.dataTransfer.setData("text/plain", u.id);
      } catch {
        /* older engines */
      }
    }
  });
  const clearMarks = () => {
    document
      .querySelectorAll(".nav-drop-before,.nav-drop-after")
      .forEach((el) => el.classList.remove("nav-drop-before", "nav-drop-after"));
    dropEl = null;
  };
  document.addEventListener("dragenter", (e) => {
    if (drag) e.preventDefault();
  });
  document.addEventListener("dragover", (e) => {
    if (!drag) return;
    const u = unitOf(e.target as HTMLElement);
    if (!u || u.el === drag.el || u.kind !== drag.kind) return;
    if (!siblingsOf(drag).includes(u.el)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    clearMarks();
    const r = u.el.getBoundingClientRect();
    const frac = drag.horizontal
      ? (e.clientX - r.left) / Math.max(r.width, 1)
      : (e.clientY - r.top) / Math.max(r.height, 1);
    u.el.classList.add(frac < 0.5 ? "nav-drop-before" : "nav-drop-after");
    dropEl = u.el;
  });
  document.addEventListener("dragend", () => {
    drag?.el.classList.remove("nav-dragging");
    drag?.el.removeAttribute("draggable");
    drag = null;
    if (armed) {
      armed.draggable = false;
      armed = null;
    }
    clearMarks();
  });
  document.addEventListener("drop", async (e) => {
    if (!drag) return;
    e.preventDefault();
    const src = drag;
    const target = unitOf(e.target as HTMLElement) ?? (dropEl ? unitOf(dropEl) : null);
    drag = null;
    src.el.classList.remove("nav-dragging");
    const after =
      target?.el.classList.contains("nav-drop-after") ?? false;
    clearMarks();
    if (!target || target.el === src.el || target.kind !== src.kind) return;
    const sibs = siblingsOf(src);
    if (!sibs.includes(target.el)) return;
    // The new full order: current ids, src removed, re-inserted
    // on the marked side of the target.
    const ids = sibs.map((el) =>
      src.kind === "tree" ? el.dataset.navSection ?? "" : el.dataset.navApp ?? "",
    );
    const from = ids.indexOf(src.id);
    ids.splice(from, 1);
    let to = ids.indexOf(target.id);
    if (after) to += 1;
    ids.splice(to, 0, src.id);
    const before = sibs.map((el) =>
      src.kind === "tree" ? el.dataset.navSection ?? "" : el.dataset.navApp ?? "",
    );
    if (ids.join(",") === before.join(",")) return;
    const ask = window.EUConfirm;
    if (typeof ask !== "function") {
      toast(t("ui.confirm_unavailable"));
      return;
    }
    const what = src.kind === "tree" ? t("ui.section_tree") : t("ui.section_app");
    let ok = false;
    try {
      ok = await ask(
        t("ui.move_section_title", { what }),
        t("ui.move_section_msg", { name: src.name, where: t(after ? "ui.where_word_after" : "ui.where_word_before"), target: target.name }),
        t("ui.move"),
      );
    } catch {
      return;
    }
    if (!ok) return;
    try {
      const res = await fetch(
        src.kind === "tree" ? "/admin/trees/reorder" : "/admin/apps/reorder",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(
            src.kind === "tree"
              ? { order: ids.join(",") }
              : { app_order: ids.join(",") },
          ),
        },
      );
      if (!res.ok) {
        toast((await res.text()).trim() || t("ui.move_refused"), "error");
        await refreshBothNavs();
        return;
      }
      const data = (await res.json()) as {
        undo_token?: string;
        undo_label?: string;
        undo_action?: string;
      };
      if (data.undo_token) {
        const label = data.undo_label || src.name;
        showUndoToast(
          data.undo_token,
          label,
          undefined,
          undoOptsForAction(data.undo_action ?? "drag", label),
        );
      } else {
        toast(t("ui.moved_ok", { title: src.name }), "success");
      }
      await refreshBothNavs();
      notifyAd4Changed();
    } catch {
      toast(t("ui.move_failed_conn"), "error");
    }
  });
})();

// ------------------------------------------------------------------
// v0.0.42: Open all / Close all for the sidebar's top-level tree
// sections (#nav-expand-all, rendered in the side-head in left
// mode only; app.css hides it in the collapsed rail). v0.0.43:
// the button shares the Toggle navbar row (left of it) and can
// degrade to icon-only — behaviour here is unchanged. Flips the
// tree <details> (Bookmarks, Administrative, clones, My
// Bookmarks + the user's extra lists) together; nested folders
// inside the trees keep their own state. The label is
// state-aware and follows manual toggles too (the capture-phase
// `toggle` listener below; details toggle events do not bubble,
// but they DO capture). The sidebar memory (initSidebarMemory)
// persists the resulting open set, and the v0.0.40 refresh
// snapshot restores it across nav re-renders, so an Open-all
// state survives CRUD refreshes.
//
// v0.0.77 (Lock): the FIRST click now CLOSES. The old rule was
// "open all unless everything is already open", so on a fresh
// load (Bookmarks open, Administrative/My Bookmarks closed)
// the first click opened everything and minimizing took two
// clicks. The rule is now based on whether ANYTHING is open:
//   anything open  -> label "Close all", click closes all
//   nothing open   -> label "Open all",  click opens all
// That covers the fresh-load default, a stored partially-open
// sidebar, and the DEFAULT_SITE_BOARD exclusive start (one
// tree open) alike: one click minimizes, the next opens all.
// ------------------------------------------------------------------
(function initNavExpandAll() {
  const btn = document.getElementById("nav-expand-all") as HTMLButtonElement | null;
  if (!btn) return;
  const label = btn.querySelector(".side-label");
  const sections = (): HTMLDetailsElement[] =>
    Array.from(
      document.querySelectorAll<HTMLDetailsElement>(".side-nav details.side-bookmarks"),
    );
  const sync = () => {
    const all = sections();
    if (!all.length) return;
    // v0.0.77: anything open means the next click closes all.
    const anyOpen = all.some((d) => d.open);
    if (label) label.textContent = anyOpen ? t("ui.close_all") : t("ui.open_all");
    btn.setAttribute("aria-label", anyOpen ? t("ui.close_all_trees") : t("ui.open_all_trees"));
    // v0.0.43: the button's chevrons are state-aware (app.css
    // rotates them up while the next click closes) — that is
    // what carries the state when the label is hidden in the
    // icon-only narrow-sidebar form.
    btn.classList.toggle("all-open", anyOpen);
  };
  btn.addEventListener("click", () => {
    const all = sections();
    const target = !all.some((d) => d.open);
    all.forEach((d) => {
      d.open = target;
      // Fire the same persistence the manual toggle path uses:
      // the sidebar memory listens for `toggle` on these details
      // (EUBindSidebarDetails binds a non-bubbling listener per
      // element), and setting .open does NOT fire it — dispatch
      // one so the choice is remembered like a manual toggle.
      d.dispatchEvent(new Event("toggle"));
    });
    sync();
  });
  document.addEventListener("toggle", sync, true);
  sync();
})();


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
      el.textContent = t("ui.editor_load_failed");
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
  // v0.0.44 (Fix 3): the scroll restore used to run HERE, before
  // the open-set restore below — but the open states decide the
  // content HEIGHT, so a scrollTop applied against the
  // server-rendered heights was clamped by the browser the
  // moment a <details> below it closed (the Administrative
  // close-by-default enforcement does exactly that), and the
  // sidebar landed back at the top on every navigation (Figa's
  // report). The restore now runs AFTER the open states are
  // final (end of this IIFE), and the writer flushes on pagehide
  // so a fast scroll→click can't lose the last position to the
  // 80 ms debounce.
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
    // v0.0.55 (item 6): the stored value is VALIDATED now — a
    // hand-edited or older-version value that is not an array
    // of strings (a number, a string, an object, null) used to
    // throw inside this try (`.includes` on a non-array) and
    // skip the admin rule below, so Administrative stayed open.
    // A bad value now reads as "no stored value": the
    // server-rendered state stands and the toggle listener
    // overwrites the bad value on the next toggle.
    const raw = localStorage.getItem(OPEN_KEY);
    let storedOpen: string[] | null = null;
    try {
      const parsed: unknown = raw === null ? null : JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) storedOpen = parsed;
    } catch { /* ignore — a corrupt value reads as "no stored value" */ }
    // v0.0.55 (item 5): capture the SERVER-rendered state
    // before the stored restore overwrites it — the server
    // renders each tree open from its `expand_by_default`
    // setting (layout.rs), and the admin rule below must not
    // fight a setting the admin deliberately turned on.
    const adminDet = document.querySelector('.sidebar details[data-tree-id="admin"], .side-nav details[data-tree-id="admin"]') as HTMLDetailsElement | null;
    const serverOpenAdmin = adminDet?.open ?? false;
    if (storedOpen !== null) {
      document.querySelectorAll(".sidebar details, .side-nav details").forEach((d) => {
        const det = d as HTMLDetailsElement;
        const id = det.getAttribute("data-tree-id") || det.id;
        const label = (det.querySelector("summary")?.textContent || "").trim();
        det.open = (id !== "" && storedOpen.includes(id)) || storedOpen.includes(label);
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
    // v0.0.55 (item 5): the rule now also stands down when the
    // server rendered Administrative OPEN — that means the admin
    // ticked "Expanded by default" for it in Manage > Trees,
    // and a stale stored set must not overrule a deliberate
    // setting.
    let adminExplicit = false;
    try {
      adminExplicit = localStorage.getItem("eu_sidebar_admin_choice") === "1";
    } catch { /* ignore */ }
    if (!adminExplicit && !serverOpenAdmin && adminDet) {
      adminDet.open = false;
    }
    // v0.0.69 (item 2), exclusive since v0.0.70:
    // DEFAULT_SITE_BOARD — the server marks this
    // deployment's default tree with data-default-site-board
    // and renders ONLY it open, but the stored open set
    // above (a browser that visited before the variable was
    // set, before it named this tree, or under v0.0.69's
    // additive model) would immediately restore the old
    // open/closed mix over it. So: the first time THIS
    // browser sees a given effective default under the
    // v0.0.70 exclusive model, apply the exclusive start
    // state once — close every tree section (site trees,
    // My Bookmarks and its cloned lists), open only the
    // named tree, and persist that as the stored open set.
    // After that the user's own toggles govern exactly as
    // for every other tree (opening Bookmarks, collapsing
    // the default — all stick across reloads; this block
    // never fights the user on every load). Changing the
    // variable to a different tree applies that tree's
    // exclusive state once, the same way. The stored value
    // carries a model marker ("v070:<id>") so a browser
    // that stored v0.0.69's bare "<id>" re-applies once
    // under the exclusive model instead of keeping the
    // additive mix. No marker in the page (variable
    // unset/unmatched, or the named tree hidden from the
    // navbar / logged-in-only for this viewer) = nothing
    // here runs and behaviour is unchanged.
    const dsbDet = document.querySelector('.sidebar details[data-default-site-board="1"], .side-nav details[data-default-site-board="1"]') as HTMLDetailsElement | null;
    if (dsbDet) {
      const dsbId = dsbDet.getAttribute("data-tree-id") || "";
      const applied = `v070:${dsbId}`;
      let seen: string | null = null;
      try { seen = localStorage.getItem("ad4_default_site_board_seen"); } catch { /* ignore */ }
      if (dsbId && seen !== applied) {
        document.querySelectorAll(".sidebar details[data-tree-id], .side-nav details[data-tree-id]").forEach((d) => {
          (d as HTMLDetailsElement).open = d === dsbDet;
        });
        // Persist the applied set in the same shape
        // persistOpen writes (id + label per open section)
        // — the toggle listeners are not bound yet at this
        // point in the IIFE, so the programmatic closes
        // above would otherwise never reach storage and
        // the next load would restore the old mix.
        const open: string[] = [];
        document.querySelectorAll(".sidebar details, .side-nav details").forEach((x) => {
          const det = x as HTMLDetailsElement;
          if (!det.open) return;
          const id = det.getAttribute("data-tree-id") || det.id;
          if (id) open.push(id);
          const label = (det.querySelector("summary")?.textContent || "").trim();
          if (label) open.push(label);
        });
        try {
          localStorage.setItem(OPEN_KEY, JSON.stringify(open));
          localStorage.setItem("ad4_default_site_board_seen", applied);
        } catch { /* ignore */ }
      }
    }
  } catch { /* ignore */ }
  const writeScroll = () => {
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
  };
  let t: number | undefined;
  scroller.addEventListener("scroll", () => {
    window.clearTimeout(t);
    t = window.setTimeout(writeScroll, 80);
  }, { passive: true });
  // v0.0.44: flush on pagehide (the debounce above can lose the
  // final position when the user scrolls and clicks within
  // 80 ms — precisely Figa's scroll-down-then-click-CopyPasta
  // repro), and do the same for the topbar's horizontal scroll.
  const topnavEl = document.querySelector("nav.topnav") as HTMLElement | null;
  const TOPSCROLL_KEY = "eu_topnav_scroll";
  if (topnavEl) {
    let tt: number | undefined;
    topnavEl.addEventListener("scroll", () => {
      window.clearTimeout(tt);
      tt = window.setTimeout(() => {
        try { localStorage.setItem(TOPSCROLL_KEY, String(topnavEl.scrollLeft)); } catch { /* ignore */ }
      }, 80);
    }, { passive: true });
  }
  window.addEventListener("pagehide", () => {
    window.clearTimeout(t);
    writeScroll();
    if (topnavEl) {
      try { localStorage.setItem(TOPSCROLL_KEY, String(topnavEl.scrollLeft)); } catch { /* ignore */ }
    }
  });
  // v0.0.38: the per-details binding lives in a named function
  // (guarded by a WeakSet against double-binding) and is exposed
  // as window.EUBindSidebarDetails, because refreshSidebarNav
  // REPLACES the .side-nav markup after a node mutation — the
  // fresh <details> elements arrive with no listeners and with
  // the server's default open states, so the refresh re-binds
  // them and re-applies the open set the user actually had.
  const boundDetails = new WeakSet<Element>();
  const persistOpen = () => {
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
  };
  const bindOne = (d: Element) => {
    if (boundDetails.has(d)) return;
    boundDetails.add(d);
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
    d.addEventListener("toggle", persistOpen);
  };
  document.querySelectorAll(".sidebar details, .side-nav details").forEach(bindOne);
  (window as unknown as { EUBindSidebarDetails?: (root: ParentNode) => void }).EUBindSidebarDetails = (root) => {
    root.querySelectorAll("details").forEach(bindOne);
    persistOpen();
  };
  // v0.0.44 (Fix 3): NOW restore the scroll positions — the open
  // states above are final, so the content height matches the
  // state the saved offsets were captured in. A pending
  // highlight/reveal (navHighlightPending, from a ?hl= landing)
  // WINS over restoration and skips it for this load. The
  // requestAnimationFrame re-apply covers layout settling a
  // frame after the <details> states land.
  if (!navHighlightPending) {
    try {
      const y = Number(localStorage.getItem(SCROLL_KEY) || "0");
      if (y > 0) {
        scroller.scrollTop = y;
        requestAnimationFrame(() => { scroller.scrollTop = y; });
      }
      if (topnavEl) {
        const x = Number(localStorage.getItem(TOPSCROLL_KEY) || "0");
        if (x > 0) topnavEl.scrollLeft = x;
      }
    } catch { /* ignore */ }
  }
})();







// ------------------------------------------------------------------
// v0.0.58 (item 1) — autologout after 60 minutes, on ALL tabs.
//
//  The choice, stated plainly (see notes/changelogs/CHANGELOG-v0.0.58.md):
//   * 60 minutes means time since LOGIN, absolute — NOT since last
//     activity. Activity does NOT reset the timer. That is the
//     safer reading for a shared homelab homepage: an unattended
//     logged-in tab always stops being logged in within the hour,
//     however busy it was. It is also the only reading the server
//     can enforce: `Sessions` (auth.rs) stores an absolute expiry
//     per token and never extends it, and SESSION_TTL is now 60
//     minutes to match, so a tab with stale or disabled JS still
//     loses its session on the next request after the hour.
//   * The login moment is one shared localStorage timestamp,
//     `eu_session_started_at`, written on the first logged-in page
//     load after a login (the login POST redirects straight onto a
//     logged-in page, so "first seen logged in" is the login, to
//     within a page load). Every tab reads the SAME timestamp, so
//     every tab reaches the deadline together; the tab that gets
//     there first also writes `eu_autologout_at`, and the other
//     tabs hear it through the `storage` event and log out at once
//     instead of waiting for their own (possibly throttled)
//     timer. A fresh login writes a fresh timestamp, so logging
//     back in after an autologout starts a new 60 minutes.
//   * Warning: at 55 minutes a toast says how long is left and to
//     save work. At 60 minutes the tab POSTs /logout and returns
//     to `/`; the next load toasts "You were logged out after 60
//     minutes." from a sessionStorage flag.
//   * Unsaved work: a tab with a dirty Manage form (or a dirty
//     open dialog) does NOT silently discard it — the shared
//     confirm modal asks first ("Log out now" / "Stay on this
//     page"). Staying snoozes the logout 10 minutes so the work
//     can be copied; the server session is already over by then,
//     so a save will ask to log in again. RemoteShell needs no
//     special case here: its own beforeunload guard saves the
//     draft and prompts on the way out, so the logout navigation
//     still offers to keep the draft.
//   * What this does NOT cover: domain / SSO auto-login has no
//     server session — the trusted header re-authenticates every
//     request — so the server TTL cannot log it out. The client
//     timer still fires (POST /logout + return to `/`), but the
//     next request re-authenticates through the header, so a
//     domain machine comes straight back in. Password sessions
//     log out completely.
//   * Test seam (harness only): `window.__AD4_AUTOLOGOUT =
//     { totalMs, warnMs, checkMs }` set before app.js loads
//     replaces the 60/55-minute values and the 15 s check
//     interval. It is never set by the app itself.
// ------------------------------------------------------------------
(() => {
  const START_KEY = "eu_session_started_at";
  const SIGNAL_KEY = "eu_autologout_at";
  const SNOOZE_KEY = "eu_autologout_snooze_until";
  const WARNED_KEY = "eu_autologout_warned";
  const NOTICE_KEY = "eu_autologout_notice";
  const SNOOZE_MS = 10 * 60 * 1000;
  const testOverride = (window as unknown as { __AD4_AUTOLOGOUT?: { totalMs?: number; warnMs?: number; checkMs?: number } }).__AD4_AUTOLOGOUT;
  const TOTAL_MS = typeof testOverride?.totalMs === "number" && testOverride.totalMs > 0 ? testOverride.totalMs : 60 * 60 * 1000;
  const WARN_MS = typeof testOverride?.warnMs === "number" && testOverride.warnMs >= 0 && testOverride.warnMs < TOTAL_MS ? testOverride.warnMs : 55 * 60 * 1000;
  const CHECK_MS = typeof testOverride?.checkMs === "number" && testOverride.checkMs > 0 ? testOverride.checkMs : 15_000;
  let loggingOut = false;
  let expirePending = false;
  const lsGet = (k: string): string | null => {
    try { return localStorage.getItem(k); } catch { return null; }
  };
  const lsSet = (k: string, v: string): void => {
    try { localStorage.setItem(k, v); } catch { /* private mode: the timer still works per-tab */ }
  };
  const lsDel = (k: string): void => {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  };
  const ssGet = (k: string): string | null => {
    try { return sessionStorage.getItem(k); } catch { return null; }
  };
  const ssSet = (k: string, v: string): void => {
    try { sessionStorage.setItem(k, v); } catch { /* ignore */ }
  };
  const ssDel = (k: string): void => {
    try { sessionStorage.removeItem(k); } catch { /* ignore */ }
  };
  const numOrNull = (raw: string | null): number | null => {
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  /** Is there unsaved work on this page that a logout would lose?
   *  A dirty Manage form (the floating Save bar's marker), or any
   *  open dialog the dirty guard has flagged. */
  function hasUnsavedWork(): boolean {
    if (document.querySelector(".manage-form-dirty")) return true;
    for (const dlg of Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]"))) {
      if (isDirty(dlg)) return true;
    }
    return false;
  }
  /** POST /logout, tell the other tabs, and return to `/`. The
   *  redirect is the logout even if the POST is slow: the server
   *  session is already at its absolute expiry, so the next
   *  request is anonymous either way. */
  function doLogout(broadcast: boolean): void {
    if (loggingOut) return;
    loggingOut = true;
    if (broadcast) lsSet(SIGNAL_KEY, String(Date.now()));
    ssSet(NOTICE_KEY, "1");
    lsDel(START_KEY);
    lsDel(SNOOZE_KEY);
    let gone = false;
    const go = () => {
      if (gone) return;
      gone = true;
      location.href = "/";
    };
    void fetch("/logout", { method: "POST", credentials: "same-origin" }).catch(() => {}).finally(go);
    window.setTimeout(go, 3000);
  }
  async function expire(): Promise<void> {
    // One expiry prompt at a time: the 15 s tick must not open a
    // second confirm while the first is still waiting for an answer
    // (the second call would pre-close the first as "Stay").
    if (expirePending || loggingOut) return;
    expirePending = true;
    try {
      if (hasUnsavedWork()) {
        const ask = window.EUConfirm;
        let go = true;
        if (typeof ask === "function") {
          try {
            go = await ask(
              t("ui.autologout_title"),
              t("ui.autologout_dirty_msg"),
              t("ui.autologout_now"),
              t("ui.autologout_stay"),
            );
          } catch {
            go = true;
          }
        }
        if (!go) {
          // Stay: 10 more minutes to copy the work, then ask again.
          lsSet(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
          ssDel(WARNED_KEY);
          return;
        }
      }
      doLogout(true);
    } finally {
      expirePending = false;
    }
  }
  function tick(): void {
    if (!loggedIn()) return;
    const now = Date.now();
    const snooze = numOrNull(lsGet(SNOOZE_KEY));
    if (snooze !== null && now < snooze) return;
    let start = numOrNull(lsGet(START_KEY));
    if (start === null) {
      // First logged-in load since a login (or a stale key from an
      // older build): this load IS the login moment, near enough.
      lsSet(START_KEY, String(now));
      return;
    }
    const elapsed = now - start;
    if (elapsed >= TOTAL_MS) {
      void expire();
      return;
    }
    if (elapsed >= WARN_MS && ssGet(WARNED_KEY) !== "1") {
      ssSet(WARNED_KEY, "1");
      const mins = Math.max(1, Math.ceil((TOTAL_MS - elapsed) / 60000));
      toast(t("ui.autologout_warn", { mins: String(mins) }));
    }
  }
  // A sibling tab logged out: log this one out too, at once.
  window.addEventListener("storage", (e) => {
    if (e.key === SIGNAL_KEY && e.newValue && loggedIn()) doLogout(false);
  });
  // The logout notice from the tab that just logged out — checked
  // before the logged-in gate below, because the load after a
  // logout IS anonymous.
  if (ssGet(NOTICE_KEY) === "1") {
    ssDel(NOTICE_KEY);
    toast(t("ui.autologout_done"));
  }
  // Not logged in: no session, no start timestamp to keep.
  if (!loggedIn()) {
    lsDel(START_KEY);
    return;
  }
  tick();
  window.setInterval(tick, CHECK_MS);
})();

// ------------------------------------------------------------------
// v0.0.65 — multi-instance sync toast. The shell stamps
// data-sync="1" on <html> ONLY when sync is enabled on this copy
// AND the viewer is logged in (layout.rs), so anonymous visitors
// never open the stream and a single-instance install runs none
// of this. Events arrive over SSE from /api/sync/events (the
// CopyPasta hub pattern, events.rs): "data-changed" when a synced
// version was applied under this page, "conflict" when versions
// diverged and an admin must choose in the Sync page.
//
// data-changed shows a persistent toast: press F5, or the page
// reloads itself after the countdown (30 s by default, the
// Manage setting rides in the event). "Stay on this page"
// cancels the countdown. Unsaved work is NEVER yanked: a dirty
// Manage form (.manage-form-dirty, the floating Save bar's
// marker) or an open dirty dialog turns the toast into a
// no-countdown "reload when you are ready" — the same
// hasUnsavedWork rule the autologout above uses.
(() => {
  if (document.documentElement.dataset.sync !== "1") return;
  if (!loggedIn()) return;
  if (typeof EventSource === "undefined") return;

  function hasUnsavedWork(): boolean {
    if (document.querySelector(".manage-form-dirty")) return true;
    for (const dlg of Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]"))) {
      if (isDirty(dlg)) return true;
    }
    return false;
  }

  let current: HTMLElement | null = null;
  let timer: number | undefined;

  function dismiss() {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
    current?.remove();
    current = null;
  }

  function showSyncToast(kind: "changed" | "conflict", origin: string, reloadSecs: number) {
    dismiss();
    const box = document.getElementById("toasts") ?? document.body;
    const el = document.createElement("div");
    el.className = "toast sync show";
    el.setAttribute("role", "alert");
    const msg = document.createElement("span");
    msg.className = "sync-msg";
    const reloadBtn = document.createElement("button");
    reloadBtn.type = "button";
    reloadBtn.className = "sync-reload";
    reloadBtn.textContent = t("ui.sync_reload_now");
    reloadBtn.addEventListener("click", () => window.location.reload());
    const stayBtn = document.createElement("button");
    stayBtn.type = "button";
    stayBtn.className = "sync-stay";
    stayBtn.textContent = t("ui.sync_stay");
    stayBtn.addEventListener("click", dismiss);
    el.append(msg, reloadBtn, stayBtn);
    box.appendChild(el);
    raiseToasts();
    current = el;

    if (kind === "conflict") {
      msg.textContent = t("ui.sync_conflict");
      return;
    }
    if (hasUnsavedWork()) {
      // Never yank unsaved work: no countdown, the user
      // reloads when ready (their save will sync onwards;
      // if it forks from the version that just landed, sync
      // surfaces a conflict instead of overwriting — see
      // notes/SYNC.md).
      msg.textContent = t("ui.sync_changed_dirty", { origin });
      return;
    }
    let left = Math.max(1, Math.floor(reloadSecs) || 30);
    const render = () => {
      msg.textContent = t("ui.sync_changed", { origin, secs: String(left) });
    };
    render();
    timer = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        dismiss();
        window.location.reload();
        return;
      }
      // Work became unsaved during the countdown: stop the
      // clock rather than yank it at zero.
      if (hasUnsavedWork()) {
        if (timer !== undefined) window.clearInterval(timer);
        timer = undefined;
        msg.textContent = t("ui.sync_changed_dirty", { origin });
        return;
      }
      render();
    }, 1000);
  }

  const es = new EventSource("/api/sync/events");
  es.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data) as { type?: string; origin?: string; reload_secs?: number };
      if (data.type === "data-changed") {
        showSyncToast("changed", data.origin || t("ui.sync_another_copy"), data.reload_secs ?? 30);
      } else if (data.type === "conflict") {
        showSyncToast("conflict", "", 0);
      }
    } catch {
      // A malformed event is ignored; the next check re-sends
      // state through the page itself on reload.
    }
  };
  // EventSource reconnects on its own; errors stay silent
  // (the CopyPasta stream's rule).
  es.onerror = () => {};
  window.addEventListener("pagehide", () => es.close());
})();
