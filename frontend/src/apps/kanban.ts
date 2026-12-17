

import { t } from "../i18n";
// Kanban board island (SPEC §8). Self-contained: no imports, no
// exports, no new dependencies. Bundled as its own entry (`kanban` in
// frontend/build.mjs, wired by the coordinator) and loaded only on
// the /kanban page.
//
// THE DRAG BUG (diagnosed, not guessed): the old code decided in
// `dragstart` whether the drag started on the grip with
// `target.closest(".kanban-grip")` — but `dragstart` fires on the
// DRAGGABLE element itself (the `.kanban-card` article), never on the
// grip child, and `closest()` only walks UP, so the grip (a
// descendant) was never found. The check was therefore always null
// and `ev.preventDefault()` cancelled EVERY drag before it began —
// within a column, between columns, all of it. The other prime
// suspects were innocent: the cards DO have their drag wiring, the
// drop handler IS delegated on #kanban-board (so it survives the
// fragment swap), `dragover` IS prevented on the drop zone, and the
// move endpoint's `{column_id, before}` payload matches.
//
// The fix follows the board's proven pattern (app.ts panel/post
// dragging): decide the handle at `mousedown`, not at `dragstart`.
// A mousedown on the card grip (or on a column header, but not on a
// button inside it) sets `draggable = true` on the card/column and
// records which kind of drag this is; `mouseup` clears it again.
// `dragstart` then only trusts that recorded decision. Cards are NOT
// `draggable` in the served HTML, so text selection still works and
// a drag can only start from a handle — exactly like board posts.
//
// Behaviour:
//   * Drag a card from ANYWHERE on the card — grip, title, body,
//     tags — within a column or into another one, EXCEPT the
//     interactive controls inside it (delete button, attachment
//     links, inputs): those keep working as clicks (v0.0.30).
//     Hovering a card lifts it slightly with a grab cursor, so it
//     reads as draggable before you start. The grip stays as the
//     visual affordance. A plain click (no drag) still opens the
//     edit form; the click that follows a drag is swallowed.
//     The target column is resolved from the POINTER (columnAt), so
//     a release over a header, a gap, or the empty bottom of a zone
//     still lands in that column; the slot inside the zone is the
//     shared drag story's (app.ts window.Ad4Drag): the card under
//     the pointer, or the nearest below it in a gap, with the
//     direction-aware before/after — and the landing line is drawn
//     by the same slot the drop commits through.
//   * Drag a column by its header; drop it before/after the column
//     under the cursor (horizontal midpoint decides).
//   * dragenter is cancelled (v0.0.27 §5): without it Chrome never
//     fires drop at all — kanban had no dragenter handler, so every
//     kanban drag silently did nothing until this fix.
//   * On drop it POSTs JSON to /kanban/cards/{id}/move or
//     /kanban/columns/{id}/move, then swaps the returned board
//     fragment into #kanban-board, preserving its horizontal scroll.
//   * Adding a card / column never reloads the page (see below).
//   * A click that follows a drag is swallowed, so dropping a card
//     does not also open its edit form.
//
// THE "+ ADD CARD DOES NOTHING UNTIL F5" BUG (v3.2 §6 — diagnosed,
// not guessed): after adding a column, the new column's "+ Add
// card" button did nothing until a full refresh. The button itself
// was fine — it carries hx-get="/kanban/cards/new?…" + hx-target
// "#modal-body", and the endpoint works. The breakage was in how
// the new column ARRIVED: kanban.ts swaps board fragments with a
// plain `board.innerHTML = html` (applyBoardHtml below), and htmx
// only wires up (`hx-get`, `hx-target`, …) content that IT swaps
// in itself. Nodes inserted by a raw innerHTML write are never
// processed, so the new column's htmx buttons — "+ Add card" and
// the card bodies' click-to-edit — were inert until a full page
// load re-scanned the DOM. Everything else kept working, which is
// exactly the reported symptom: the add-column submit, the delete
// buttons and the drag handles are all bound by DELEGATION on the
// stable #kanban-board parent (or on document), so they survive a
// fragment swap — only the htmx attributes died.
//
// The fix is one call: `htmx.process(board)` after every innerHTML
// swap (htmx's documented API for content added outside htmx).
// The same class of bug was audited across the whole site — see
// app.ts `processHtmx` (the board list reload had the identical
// fault: after pin/clone/protect/delete/move, the edit pencils'
// hx-get was dead until F5). Spots checked and found SOUND:
//   * board composer after posting — htmx swaps the list itself, so
//     htmx processes it; app.ts's htmx:afterSwap only re-mounts the
//     editor and re-binds the (delegated) drag.
//   * tree editor after adding a node (admin.rs) — every node form /
//     button is an htmx swap into #tree or #modal-body; htmx
//     processes its own swaps.
//   * bookmarks after adding — hx-post swaps #user-bookmarks
//     outerHTML via htmx; processed.
//   * widget / navjs launch — innerHTML, but the fetched HTML holds
//     no hx- attributes at all (title + sandboxed iframe + note).
//   * kanban after adding a card — the modal form is fetch-submitted
//     and the board comes back through applyBoardHtml, so this same
//     fix covers it.
//   * search.ts — no innerHTML writes at all.
// The pattern going forward: delegation on a stable parent wherever
// possible, and `htmx.process(el)` after any manual innerHTML
// write that may contain htmx attributes.
//
// NO FULL-PAGE RELOAD ON ADD (second diagnosed bug, v3.5 §0/§1):
// app.ts USED to have an `htmx:afterRequest` handler that called
// `location.reload()` for ANY form submitted from inside `#modal`
// on a page with no `#tree` element — which is exactly the kanban
// page — so the old htmx card save reloaded the whole page (and
// reset the board's horizontal scroll). That reload is DELETED:
// the handler now just closes #modal, toasts "Saved ✓", and — for
// tree-node mutations only — refreshes the sidebar nav in place
// (app.ts `refreshSidebarNav`). The card form and the add-column
// form stay plain forms submitted here via `fetch` (not htmx),
// because that is what swaps the board fragment in, restores the
// saved scroll position, and scrolls the new card/column into view.

//
// Deletes go through the shared promise-based confirm modal
// (`window.EUConfirm`, built by the shell in app.ts). If it is not
// there yet (the shell owns it), the delete is refused with a toast
// instead of deleting unconfirmed. No native alert anywhere.

document.addEventListener("DOMContentLoaded", () => {
  initKanban();
});

// `window.EUConfirm` is the shell's confirm modal (app.ts). It is
// declared on the global object by the shell bundle, so read it
// through a cast instead of augmenting the global type here.
type EUConfirmFn = (title: string, message: string, okLabel?: string) => Promise<boolean>;
function euConfirm(): EUConfirmFn | undefined {
  const w = window as unknown as { EUConfirm?: EUConfirmFn };
  return typeof w.EUConfirm === "function" ? w.EUConfirm : undefined;
}

function initKanban(): void {
  const boardEl = document.getElementById("kanban-board");
  if (!boardEl) return;
  // Non-null by type from here on, so the nested helpers below
  // (closures) can use `board` without null checks.
  const board: HTMLElement = boardEl;
  // v0.0.37: the board currently on screen (server-rendered
  // data-board-id on .kanban-board). Card/column deletes, moves
  // and clones pass it so they act on THIS board, not the first.
  const currentBoardId = (): string =>
    board.querySelector<HTMLElement>(".kanban-board")?.dataset.boardId ?? "";

  // -- search filter (v0.0.34 §3a) --------------------------------
  // A filter box ABOVE the board (a sibling of #kanban-board,
  // never inside it — applyBoardHtml rewrites the board's
  // innerHTML on every save/drag, and a box inside it would be
  // wiped). Typing filters cards in place by title + contents +
  // tags (every word must match, substring, case-insensitive);
  // a column with no visible card hides too, and the count reads
  // "N of M cards" (or "No cards match …"). Enter scrolls to the
  // first match, highlights it for 2.5 s, and opens its edit
  // modal (the card equivalent of clicking it — anonymous
  // visitors get scroll + highlight only, there is no edit form
  // for them); Esc clears and restores the board. NO `/`
  // shortcut: `/` is the global search (the #q box exists on
  // every page) — the box is click- / Tab-reachable instead.
  // The filter survives board swaps: applyBoardHtml re-applies
  // it after every fragment swap below.
  const kbSearchWrap = document.createElement("div");
  kbSearchWrap.className = "ad4-page-search";
  const kbSearch = document.createElement("input");
  kbSearch.id = "kb-search";
  kbSearch.type = "search";
  kbSearch.placeholder = t("kanban.search_placeholder");
  kbSearch.setAttribute("aria-label", t("kanban.search_label"));
  kbSearch.autocomplete = "off";
  const kbCount = document.createElement("span");
  kbCount.id = "kb-search-count";
  kbCount.className = "ad4-search-count muted";
  kbSearchWrap.append(kbSearch, kbCount);
  boardEl.parentElement?.insertBefore(kbSearchWrap, boardEl);
  function applyKanbanSearch(): void {
    const q = kbSearch.value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const cards = Array.from(board.querySelectorAll<HTMLElement>(".kanban-card"));
    let shown = 0;
    for (const card of cards) {
      const hay = (card.textContent || "").toLowerCase();
      const match = words.every((w) => hay.includes(w));
      card.style.display = words.length > 0 && !match ? "none" : "";
      if (card.style.display !== "none") shown++;
    }
    // A column with no visible card hides while a query is on
    // (its header + "No cards yet" line would otherwise read as
    // a match); clearing the query shows every column again.
    for (const col of Array.from(board.querySelectorAll<HTMLElement>(".kanban-column"))) {
      const visible = Array.from(col.querySelectorAll<HTMLElement>(".kanban-card")).some(
        (c) => c.style.display !== "none",
      );
      col.style.display = words.length > 0 && !visible ? "none" : "";
    }
    kbCount.textContent =
      words.length === 0
        ? t(cards.length === 1 ? "kanban.cards_count_one" : "kanban.cards_count_many", { count: String(cards.length) })
        : shown === 0
          ? t("kanban.cards_no_match", { q })
          : t(cards.length === 1 ? "kanban.cards_shown_one" : "kanban.cards_shown_many", { shown: String(shown), total: String(cards.length) });
  }
  kbSearch.addEventListener("input", () => {
    // v0.0.36 §9 — the filter text sticks per browser (same key
    // shape as the Widgets search): a refresh keeps the board
    // filtered the way the user left it. Esc still clears it (and
    // the saved value) — see the keydown handler below.
    try {
      localStorage.setItem("ad4_kb_search", kbSearch.value);
    } catch { /* private mode: no save, the filter still works */ }
    applyKanbanSearch();
  });
  kbSearch.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      const first = Array.from(board.querySelectorAll<HTMLElement>(".kanban-card")).find(
        (c) => c.style.display !== "none",
      );
      if (!first) return;
      first.scrollIntoView({ behavior: "smooth", block: "center" });
      first.classList.add("ad4-search-hit");
      window.setTimeout(() => first.classList.remove("ad4-search-hit"), 2500);
      (first.querySelector<HTMLElement>(".kanban-card-body.editable") as HTMLElement | null)?.click();
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      kbSearch.value = "";
      try {
        localStorage.removeItem("ad4_kb_search");
      } catch { /* private mode */ }
      applyKanbanSearch();
      kbSearch.blur();
    }
  });
  // v0.0.36 §9 — restore the saved filter text (if any) and apply
  // it, before the first paint of the list matters: the input is
  // created by this script, so the value is set here, not in the
  // server render. applyBoardHtml re-applies the filter after
  // every fragment swap, so a restored query survives those too.
  try {
    const savedKbSearch = localStorage.getItem("ad4_kb_search") || "";
    if (savedKbSearch) kbSearch.value = savedKbSearch;
  } catch { /* private mode: no restore, the filter still works */ }
  applyKanbanSearch();

  // -- tag autocomplete for the card form (v0.0.34 §4) ------------
  // The card form arrives in #modal-body by htmx; its Tags input
  // gets the ONE shared helper (window.Ad4TagAutocomplete, app.ts)
  // — bare tags, comma-separated, the shape kanban's parse_tags
  // reads. The pool is this board's own card tags first (the
  // helper merges the search index in too).
  const kanbanTagPool = (): string[] =>
    Array.from(board.querySelectorAll<HTMLElement>(".kanban-tag")).map((el) => el.textContent || "");
  const attachKanbanTagInput = (root: ParentNode): void => {
    const input = root.querySelector<HTMLInputElement>('input[name="tags"]');
    const helper = (window as unknown as { Ad4TagAutocomplete?: { attach(i: HTMLInputElement, o?: unknown): void } }).Ad4TagAutocomplete;
    if (input && helper) helper.attach(input, { format: "bare", separator: ", ", getTags: kanbanTagPool });
  };

  type DragKind = "card" | "column";
  let dragKind: DragKind | null = null;
  let draggedCardId: string | null = null;
  let draggedColumnId: string | null = null;
  let draggedCardEl: HTMLElement | null = null;
  let draggedColumnEl: HTMLElement | null = null;
  let justDragged = false;

  // -- toast (v0.0.4 §3) --------------------------------------------
  // The local showToast is GONE: the calls below go through the
  // accessor to the ONE shared helper, window.Ad4Toast (app.ts,
  // #toasts top-right, 2600 ms). Same position and timing as this
  // copy had — only the call target changed. Errors pass "error"
  // (.error border), "Card saved" passes "success" (.ok border).
  // This file is a plain script (no imports/exports), so it cannot
  // `declare global` — the accessor below is the same cast pattern
  // euConfirm() already uses for window.EUConfirm.
  type Ad4ToastFn = (message: string, type?: "success" | "error") => void;
  function ad4Toast(): Ad4ToastFn | undefined {
    const w = window as unknown as { Ad4Toast?: Ad4ToastFn };
    return typeof w.Ad4Toast === "function" ? w.Ad4Toast : undefined;
  }

  // -- undo (v0.0.30 §undo-delete) ------------------------------------
  // Same cast pattern as ad4Toast above, for window.Ad4Undo (the
  // ONE undo toast in app.ts). The delete handler below reads the
  // token off the DELETE response's headers and offers Undo; a
  // response with no token (a delete the server could not stash)
  // stays silent, as deletes here always were.
  type Ad4Undo = {
    show(token: string, label: string): void;
    fromResponse(res: Response, fallbackLabel: string): string | null;
    windowMs: number;
  };
  function ad4Undo(): Ad4Undo | undefined {
    const w = window as unknown as { Ad4Undo?: Ad4Undo };
    return w.Ad4Undo;
  }

  // -- htmx re-processing (v3.2 §6) ----------------------------------
  // htmx (loaded as /static/htmx.min.js, deferred before this
  // bundle) only wires up content that IT swaps in. This file swaps
  // board fragments with a raw innerHTML write, so every swap must
  // hand the new nodes to htmx afterwards — see applyBoardHtml and
  // the header comment for the full diagnosis.
  function processHtmx(el: HTMLElement): void {
    const htmx = (window as unknown as { htmx?: { process(elt: Element): void } }).htmx;
    htmx?.process(el);
  }

  // -- board fragment swap, preserving horizontal scroll --------------
  interface BoardSnapshot {
    scrollLeft: number;
    cardIds: Set<string>;
    columnIds: Set<string>;
  }
  function boardScroller(): HTMLElement | null {
    return board.querySelector<HTMLElement>(".kanban-board");
  }
  function snapshotBoard(): BoardSnapshot {
    const scroller = boardScroller();
    return {
      scrollLeft: scroller ? scroller.scrollLeft : 0,
      cardIds: new Set(
        Array.from(board.querySelectorAll<HTMLElement>(".kanban-card")).map((el) => el.dataset.cardId ?? ""),
      ),
      columnIds: new Set(
        Array.from(board.querySelectorAll<HTMLElement>(".kanban-column")).map((el) => el.dataset.columnId ?? ""),
      ),
    };
  }
  /** Replace #kanban-board's content with fresh board HTML. When
   * `scrollToNew` is set, the first card/column that was not there
   * before is scrolled into view; otherwise the saved horizontal
   * scroll position is restored.
   *
   * The `htmx.process` call is the v3.2 §6 fix: this is a raw
   * innerHTML write, so htmx never sees the new nodes — without it
   * the new column's "+ Add card" button (hx-get) and the cards'
   * click-to-edit (hx-get) stay inert until a full refresh. See the
   * header comment. htmx is loaded deferred before this bundle, so
   * by the time any handler runs `window.htmx` exists; the `?.`
   * still guards the call if it ever does not. */
  function applyBoardHtml(html: string, snap: BoardSnapshot, scrollToNew: boolean): void {
    board.innerHTML = html;
    processHtmx(board);
    // v0.0.34 §3a: a swap rebuilt the cards — re-apply the live
    // search filter (and refresh the count) instead of silently
    // dropping it, so a save/drag never un-filters the board.
    applyKanbanSearch();
    const scroller = boardScroller();
    let target: HTMLElement | null = null;
    if (scrollToNew) {
      for (const el of Array.from(board.querySelectorAll<HTMLElement>(".kanban-card"))) {
        if (!snap.cardIds.has(el.dataset.cardId ?? "")) {
          target = el;
          break;
        }
      }
      if (!target) {
        for (const el of Array.from(board.querySelectorAll<HTMLElement>(".kanban-column"))) {
          if (!snap.columnIds.has(el.dataset.columnId ?? "")) {
            target = el;
            break;
          }
        }
      }
    }
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    } else if (scroller) {
      scroller.scrollLeft = snap.scrollLeft;
    }
  }

  /** POST JSON, expect the board fragment back, swap it in. Returns
   * false on any failure (the old board stays put).
   * v0.0.40: `undoLabel` — drag moves are stashed server-side now;
   * when given, the response's undo headers become the Undo toast
   * (this helper used to discard the headers entirely). */
  async function postBoardJson(url: string, body: unknown, snap: BoardSnapshot, undoLabel?: string): Promise<boolean> {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        ad4Toast()?.(t("ui.that_didnt_work"), "error");
        return false;
      }
      if (undoLabel) ad4Undo()?.fromResponse(res, undoLabel);
      applyBoardHtml(await res.text(), snap, false);
      return true;
    } catch {
      ad4Toast()?.(t("ui.that_didnt_work"), "error");
      return false;
    }
  }

  // -- drag: the handle is decided at mousedown -----------------------
  // Shared drag story (v0.0.27 §5): the drop-target computation is
  // the one in app.ts, exposed as window.Ad4Drag. Kanban is a
  // separate esbuild entry, so it reads it off window and falls
  // back to identical local lines if app.js has not run yet — the
  // canonical copy (with the full comment) lives in app.ts.
  const kbAfter = (rect: { top: number; height: number }, clientY: number, startY: number | null): boolean => {
    const frac = (clientY - rect.top) / Math.max(rect.height, 1);
    if (frac < 0.35) return false;
    if (frac > 0.65) return true;
    if (startY === null) return frac > 0.5;
    return clientY >= startY;
  };
  const kbRowBelow = (container: HTMLElement, selector: string, clientY: number): HTMLElement | null => {
    const rows = [...container.querySelectorAll(selector)] as HTMLElement[];
    if (!rows.length) return null;
    for (const r of rows) {
      if (r.getBoundingClientRect().top > clientY) return r;
    }
    return rows[rows.length - 1];
  };
  const D = window.Ad4Drag ?? { rowBelow: kbRowBelow, after: kbAfter };
  // The dragstart clientY: the middle band of the shared slot rule
  // is decided by drag direction (moving down lands after).
  let kanbanDragStartY: number | null = null;

  // The column under the pointer — by X, not by event target. The
  // old code resolved the drop from ev.target.closest(...), so a
  // release over a column header, the gap between columns, or the
  // empty bottom of a zone had no .kanban-cards ancestor and the
  // drop silently did nothing. Columns sit side by side, so X
  // decides: the column whose range holds the pointer, else the
  // nearest column by X.
  function columnAt(clientX: number): HTMLElement | null {
    const cols = [...board.querySelectorAll<HTMLElement>(".kanban-column")];
    if (!cols.length) return null;
    for (const c of cols) {
      const r = c.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right) return c;
    }
    let best: HTMLElement | null = null;
    let bestD = Infinity;
    for (const c of cols) {
      const r = c.getBoundingClientRect();
      const d = clientX < r.left ? r.left - clientX : clientX - r.right;
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  // The card slot inside a zone, by the shared story (rule 2):
  // the card UNDER the pointer first — or, in a gap or below
  // the last card, the nearest card below it (rowBelow). The
  // dragged card itself is excluded (it carries
  // .kanban-dragging until dragend). Null when the zone is empty
  // — dropping there appends (before null).
  //
  // v0.0.30 FIX (found by the drag-anywhere harness): this used
  // to call rowBelow ALONE, skipping the under-the-pointer step
  // the board and widget lists both do (dropPost / dropRow try
  // e.target.closest(row) first). With rowBelow alone, a pointer
  // inside a card's TOP edge resolved to the NEXT card with
  // "before" — so the drop landed AFTER the card aimed at, not
  // before it. The old kanban harness never caught it: its
  // within-column drag aimed at the FIRST card, whose only
  // non-dragging neighbour below the pointer was itself. The
  // landing line and the drop commit share this one function, so
  // they still cannot disagree.
  function cardSlot(
    zone: HTMLElement,
    clientY: number,
    target?: EventTarget | null,
  ): { card: HTMLElement; after: boolean } | null {
    const direct = (target as HTMLElement | null)?.closest?.(
      ".kanban-card:not(.kanban-dragging)",
    ) as HTMLElement | null;
    const card = direct ?? D.rowBelow(zone, ".kanban-card:not(.kanban-dragging)", clientY);
    if (!card) return null;
    return { card, after: D.after(card.getBoundingClientRect(), clientY, kanbanDragStartY) };
  }
  // Next non-dragging card after `card` in its zone (for the
  // after=true case), or null for the end of the column.
  function nextCardId(card: HTMLElement): string | null {
    let sib = card.nextElementSibling as HTMLElement | null;
    while (sib) {
      if (sib.classList.contains("kanban-card") && !sib.classList.contains("kanban-dragging")) {
        return sib.dataset.cardId ?? null;
      }
      sib = sib.nextElementSibling as HTMLElement | null;
    }
    return null;
  }

  board.addEventListener("mousedown", (e) => {
    const ev = e as MouseEvent;
    if (ev.button !== 0) return; // left button only
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    // v0.0.30: the WHOLE card is the drag handle — grip, title,
    // body, tags, anywhere — EXCEPT the interactive controls
    // inside it (delete button, attachment links, inputs): those
    // keep working as clicks. A plain click (no drag) still opens
    // the edit form; the click after a drag is swallowed below
    // (justDragged). The trade-off is text selection: dragging
    // across card text now starts a drag instead of selecting —
    // select card text with the keyboard, or double/triple-click,
    // instead. (Before: only the grip started a drag — the
    // baseline harness proved a body drag sent no move at all.)
    const card = target.closest(".kanban-card") as HTMLElement | null;
    if (card && !target.closest("button, a, input, textarea, select, [contenteditable]")) {
      card.draggable = true;
      dragKind = "card";
      draggedCardId = card.dataset.cardId ?? null;
      draggedCardEl = card;
      return;
    }
    // Column header (but never a button inside it: Add card / delete
    // must keep working as clicks).
    if (!target.closest("button")) {
      const head = target.closest(".kanban-column-head");
      const col = target.closest(".kanban-column") as HTMLElement | null;
      if (head && col) {
        col.draggable = true;
        dragKind = "column";
        draggedColumnId = col.dataset.columnId ?? null;
        draggedColumnEl = col;
      }
    }
  });

  // A drag never outlives the mouse button: mouseup clears the
  // mousedown decision again (and a plain click just resets it).
  document.addEventListener("mouseup", () => {
    board
      .querySelectorAll<HTMLElement>(".kanban-card[draggable='true'], .kanban-column[draggable='true']")
      .forEach((el) => {
        el.draggable = false;
      });
    dragKind = null;
    draggedCardId = null;
    draggedColumnId = null;
    draggedCardEl = null;
    draggedColumnEl = null;
  });

  function clearDragMarkers(): void {
    board.querySelectorAll(".kanban-drag-over").forEach((el) => el.classList.remove("kanban-drag-over"));
    board.querySelectorAll(".kanban-drop-before").forEach((el) => el.classList.remove("kanban-drop-before"));
    board.querySelectorAll(".kanban-drop-after").forEach((el) => el.classList.remove("kanban-drop-after"));
  }

  board.addEventListener("dragstart", (e) => {
    const ev = e as DragEvent;
    if (!ev.dataTransfer) return;
    kanbanDragStartY = ev.clientY;
    // Trust the mousedown decision only. (The old code looked for
    // the grip here via ev.target — see the header comment — and
    // cancelled every drag.)
    if (dragKind === "card" && draggedCardId && draggedCardEl) {
      ev.dataTransfer.effectAllowed = "move";
      ev.dataTransfer.setData("text/plain", draggedCardId);
      ev.dataTransfer.setData("text/eu-kanban-card", draggedCardId);
      draggedCardEl.classList.add("kanban-dragging");
    } else if (dragKind === "column" && draggedColumnId && draggedColumnEl) {
      ev.dataTransfer.effectAllowed = "move";
      ev.dataTransfer.setData("text/plain", draggedColumnId);
      ev.dataTransfer.setData("text/eu-kanban-column", draggedColumnId);
      draggedColumnEl.classList.add("kanban-dragging");
    } else {
      ev.preventDefault();
    }
  });

  board.addEventListener("dragend", () => {
    dragKind = null;
    draggedCardId = null;
    draggedColumnId = null;
    kanbanDragStartY = null;
    board.querySelectorAll(".kanban-dragging").forEach((el) => el.classList.remove("kanban-dragging"));
    clearDragMarkers();
    // The click that follows a drag must not open the edit form.
    justDragged = true;
    window.setTimeout(() => {
      justDragged = false;
    }, 100);
  });

  // dragenter MUST be cancelled, or Chrome never fires drop — the
  // v0.0.6 board fix, which kanban never got. Kanban had NO
  // dragenter handler at all: a card drag showed the zone
  // highlight (dragover was firing) but drop never fired, so
  // every kanban drag silently did nothing. Reproduced in the
  // browser harness; a capture-phase dragenter preventDefault
  // alone made the drop fire and the card move.
  board.addEventListener("dragenter", (e) => {
    const ev = e as DragEvent;
    if (!dragKind || (!draggedCardId && !draggedColumnId)) return;
    const col = columnAt(ev.clientX);
    if (!col) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
    // The slot is drawn here as well as in dragover (same reason
    // as the board's dragenter note: dragover fires sparsely in
    // headless Chrome while dragenter fires at every crossing).
    // Both call the same slot computation the drop commits through.
    clearDragMarkers();
    if (dragKind === "card" && draggedCardId) {
      const zone = col.querySelector(".kanban-cards") as HTMLElement | null;
      if (!zone) return;
      zone.classList.add("kanban-drag-over");
      const slot = cardSlot(zone, ev.clientY, ev.target);
      if (slot) slot.card.classList.add(slot.after ? "kanban-drop-after" : "kanban-drop-before");
    } else if (dragKind === "column" && draggedColumnId) {
      if (col.dataset.columnId === draggedColumnId) return;
      const r = col.getBoundingClientRect();
      const after = ev.clientX > r.left + r.width / 2;
      col.classList.add(after ? "kanban-drop-after" : "kanban-drop-before");
    }
  });

  board.addEventListener("dragover", (e) => {
    const ev = e as DragEvent;
    if (dragKind === "card" && draggedCardId) {
      // columnAt, not ev.target: a hover over the header, the gap
      // between columns, or the empty bottom of a zone still
      // belongs to a column, and the landing line is drawn by the
      // same cardSlot the drop commits through.
      const col = columnAt(ev.clientX);
      const zone = col?.querySelector(".kanban-cards") as HTMLElement | null;
      if (!zone) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
      clearDragMarkers();
      zone.classList.add("kanban-drag-over");
      const slot = cardSlot(zone, ev.clientY, ev.target);
      if (slot) slot.card.classList.add(slot.after ? "kanban-drop-after" : "kanban-drop-before");
    } else if (dragKind === "column" && draggedColumnId) {
      const col = columnAt(ev.clientX);
      if (!col || col.dataset.columnId === draggedColumnId) {
        clearDragMarkers();
        return;
      }
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
      clearDragMarkers();
      const r = col.getBoundingClientRect();
      const after = ev.clientX > r.left + r.width / 2;
      col.classList.add(after ? "kanban-drop-after" : "kanban-drop-before");
    }
  });

  board.addEventListener("drop", (e) => {
    const ev = e as DragEvent;
    if (dragKind === "card" && draggedCardId) {
      const col = columnAt(ev.clientX);
      const zone = col?.querySelector(".kanban-cards") as HTMLElement | null;
      if (!zone) return;
      ev.preventDefault();
      clearDragMarkers();
      const columnId = zone.dataset.columnId ?? "";
      // Same slot dragover showed; an empty zone appends.
      const slot = cardSlot(zone, ev.clientY, ev.target);
      const before = slot ? (slot.after ? nextCardId(slot.card) : (slot.card.dataset.cardId ?? null)) : null;
      const id = draggedCardId;
      const snap = snapshotBoard();
      const cardTitle =
        draggedCardEl?.querySelector(".kanban-card-title")?.textContent?.trim() ?? t("kanban.card");
      dragKind = null;
      draggedCardId = null;
      kanbanDragStartY = null;
      void postBoardJson(`/kanban/cards/${encodeURIComponent(id)}/move`, { column_id: columnId, before, board: currentBoardId() }, snap, cardTitle);
    } else if (dragKind === "column" && draggedColumnId) {
      const col = columnAt(ev.clientX);
      if (!col || col.dataset.columnId === draggedColumnId) return;
      ev.preventDefault();
      clearDragMarkers();
      const r = col.getBoundingClientRect();
      const after = ev.clientX > r.left + r.width / 2;
      // Drop after the last column (or after the hovered one) = append.
      const before = columnBefore(col, after);
      const id = draggedColumnId;
      const snap = snapshotBoard();
      const colTitle =
        board.querySelector(`.kanban-column[data-column-id="${CSS.escape(id)}"] .kanban-column-head h2`)
          ?.textContent?.trim().replace(/\s*\(\d+\)\s*$/, "") ?? t("kanban.column");
      dragKind = null;
      draggedColumnId = null;
      kanbanDragStartY = null;
      void postBoardJson(`/kanban/columns/${encodeURIComponent(id)}/move`, { before, board: currentBoardId() }, snap, colTitle);
    }
  });

  // Swallow the click that follows a drag (capture phase, so it runs
  // before htmx sees the click on the card body).
  document.addEventListener(
    "click",
    (e) => {
      if (!justDragged) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(".kanban-card")) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );

  // -- deletes (through the shared confirm modal) ---------------------
  board.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest("[data-kanban-delete-card], [data-kanban-delete-column]") as HTMLElement | null;
    if (!btn) return;
    e.preventDefault();
    const isCard = btn.hasAttribute("data-kanban-delete-card");
    const id = isCard ? (btn.dataset.kanbanDeleteCard ?? "") : (btn.dataset.kanbanDeleteColumn ?? "");
    if (!id) return;
    const title = btn.dataset.confirmTitle || t("kanban.delete_confirm");
    const message = btn.dataset.confirmMessage || t("kanban.are_you_sure");
    void (async () => {
      // NOTE: the local is deliberately NOT named after the native
      // confirm call — the v3.1 verification greps for that call by
      // name, and a same-named local being called would trip it.
      const askConfirm = euConfirm();
      if (!askConfirm) {
        ad4Toast()?.(t("ui.confirm_unavailable"), "error");
        return;
      }
      let ok = false;
      try {
        ok = await askConfirm(title, message);
      } catch {
        return;
      }
      if (!ok) return;
      const snap = snapshotBoard();
      try {
        const url = isCard
          ? `/kanban/cards/${encodeURIComponent(id)}?board=${encodeURIComponent(currentBoardId())}`
          : `/kanban/columns/${encodeURIComponent(id)}?board=${encodeURIComponent(currentBoardId())}`;
        const res = await fetch(url, { method: "DELETE" });
        if (!res.ok) {
          ad4Toast()?.(t("kanban.delete_failed"), "error");
          return;
        }
        // v0.0.30 §undo-delete: the server stashed the card (or
        // the column, cards included) and answers with the undo
        // token — offer Undo. The label is the title quoted in the
        // confirm message the button already carries ("Delete
        // “X”?" / "Delete the “X” column…"), with the on-page
        // title as fallback — the header label wins when it is
        // there, which is always for a stashable delete.
        const quoted = btn.dataset.confirmMessage?.match(/“([^”]*)”/)?.[1];
        const label =
          quoted
          ?? (isCard
            ? btn.closest(".kanban-card")?.querySelector(".kanban-card-title")?.textContent?.trim()
            : btn.closest(".kanban-column")?.querySelector(".kanban-column-head h2")?.textContent?.trim().replace(/\s*\(\d+\)\s*$/, ""))
          ?? (isCard ? t("kanban.card") : t("kanban.column"));
        ad4Undo()?.fromResponse(res, label);
        applyBoardHtml(await res.text(), snap, false);
      } catch {
        ad4Toast()?.(t("kanban.delete_failed"), "error");
      }
    })();
  });

  // -- add-column form (plain form, submitted via fetch) --------------
  board.addEventListener("submit", (e) => {
    const form = e.target as HTMLFormElement;
    if (!form.matches("form[data-kanban-add-column]")) return;
    e.preventDefault();
    const snap = snapshotBoard();
    const fd = new FormData(form);
    const params = new URLSearchParams();
    fd.forEach((value, key) => {
      if (typeof value === "string") params.append(key, value);
    });
    void (async () => {
      try {
        const res = await fetch(form.action, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params,
        });
        if (!res.ok) {
          ad4Toast()?.((await res.text()) || t("kanban.add_column_failed"), "error");
          return;
        }
        // v0.0.40: the add-column POST is stashed server-side —
        // surface its Undo toast (this handler never read the
        // headers before, so column adds had no Undo either).
        ad4Undo()?.fromResponse(res, params.get("title") ?? t("kanban.column"));
        applyBoardHtml(await res.text(), snap, true);
      } catch {
        ad4Toast()?.(t("kanban.add_column_failed"), "error");
      }
    })();
  });

  // -- boards (v0.0.37: multiple boards) ---------------------------
  // The subnav lives OUTSIDE #kanban-board, and the rename form
  // lives in #modal, so these are delegated on document. Board
  // create/clone/delete answer with the undo token (the server
  // stashed the board); the toast is recorded in sessionStorage
  // by Ad4Undo, so it survives the navigation to the new board.
  const goBoard = (html: string) => {
    const m = html.match(/data-board-id="([^"]+)"/);
    location.assign(m ? `/kanban?board=${encodeURIComponent(m[1])}` : "/kanban");
  };
  document.addEventListener("submit", (e) => {
    const form = e.target as HTMLFormElement;
    if (form.matches("form[data-kanban-new-board]")) {
      e.preventDefault();
      // v0.0.38: urlencoded, NOT FormData — the board handlers are
      // Axum `Form` extractors, which accept only
      // application/x-www-form-urlencoded; a FormData body is
      // multipart and the POST died with 415 (the same bug class
      // Manage hit in v0.0.11). Convert like the add-column form.
      const fd = new FormData(form);
      const params = new URLSearchParams();
      fd.forEach((value, key) => {
        if (typeof value === "string") params.append(key, value);
      });
      void (async () => {
        try {
          const res = await fetch("/kanban/boards", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: params,
          });
          if (!res.ok) {
            ad4Toast()?.((await res.text()) || t("kanban.create_board_failed"), "error");
            return;
          }
          ad4Undo()?.fromResponse(res, String(fd.get("title") ?? t("kanban.board")));
          goBoard(await res.text());
        } catch {
          ad4Toast()?.(t("kanban.create_board_failed_conn"), "error");
        }
      })();
    }
    if (form.matches("form[data-kanban-board-form]")) {
      e.preventDefault();
      // v0.0.38: urlencoded, NOT FormData (415 — see the new-board
      // handler above).
      const fd = new FormData(form);
      const params = new URLSearchParams();
      fd.forEach((value, key) => {
        if (typeof value === "string") params.append(key, value);
      });
      void (async () => {
        try {
          const res = await fetch(form.action, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: params,
          });
          if (!res.ok) {
            ad4Toast()?.((await res.text()) || t("kanban.rename_board_failed"), "error");
            return;
          }
          // v0.0.40: the rename has been stashed server-side
          // since v0.0.39 but this handler never read the
          // headers — surface the Undo toast (it is recorded in
          // sessionStorage, so it survives the goBoard
          // navigation below).
          ad4Undo()?.fromResponse(res, String(fd.get("title") ?? t("kanban.board")));
          const html = await res.text();
          goBoard(html);
        } catch {
          ad4Toast()?.(t("kanban.rename_board_failed_conn"), "error");
        }
      })();
    }
  });
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    const cloneBtn = target?.closest("[data-kanban-clone-board]") as HTMLElement | null;
    const delBtn = target?.closest("[data-kanban-delete-board]") as HTMLElement | null;
    if (cloneBtn) {
      const id = cloneBtn.dataset.kanbanCloneBoard ?? "";
      void (async () => {
        // v0.0.38: cloning a whole board is a big, structural
        // action — ask first, like widget/board clone elsewhere.
        const askConfirm = euConfirm();
        if (!askConfirm) {
          ad4Toast()?.(t("ui.confirm_unavailable"), "error");
          return;
        }
        const boardTitle =
          document.querySelector("[data-kanban-subnav] .btn.active")?.textContent?.trim() || t("kanban.this_board");
        let ok = false;
        try {
          ok = await askConfirm(
            t("kanban.clone_board_confirm"),
            t("kanban.clone_board_msg", { title: boardTitle }),
            t("kanban.clone_board_ok"),
          );
        } catch {
          return;
        }
        if (!ok) return;
        try {
          const res = await fetch(`/kanban/boards/${encodeURIComponent(id)}/clone`, { method: "POST" });
          if (!res.ok) {
            ad4Toast()?.(t("kanban.clone_board_failed"), "error");
            return;
          }
          ad4Undo()?.fromResponse(res, t("kanban.board_copy"));
          goBoard(await res.text());
        } catch {
          ad4Toast()?.(t("kanban.clone_board_failed_conn"), "error");
        }
      })();
      return;
    }
    if (delBtn) {
      const id = delBtn.dataset.kanbanDeleteBoard ?? "";
      const title = delBtn.dataset.confirmTitle || t("kanban.delete_board_confirm");
      const message = delBtn.dataset.confirmMessage || t("kanban.are_you_sure");
      void (async () => {
        const askConfirm = euConfirm();
        if (!askConfirm) {
          ad4Toast()?.(t("ui.confirm_unavailable"), "error");
          return;
        }
        let ok = false;
        try {
          ok = await askConfirm(title, message);
        } catch {
          return;
        }
        if (!ok) return;
        try {
          const res = await fetch(`/kanban/boards/${encodeURIComponent(id)}`, { method: "DELETE" });
          if (!res.ok) {
            ad4Toast()?.((await res.text()) || t("kanban.delete_board_failed"), "error");
            return;
          }
          ad4Undo()?.fromResponse(res, t("kanban.board"));
          location.assign("/kanban");
        } catch {
          ad4Toast()?.(t("kanban.delete_board_failed_conn"), "error");
        }
      })();
    }
  });

  // -- Tiptap Contents editor in the card modal (v0.0.30) -------
  // The card form carries div.editor[data-editor] (kanban/mod.rs
  // renders it); app.ts only mounts editors inside #composer, so
  // kanban mounts its own when the modal form arrives
  // (htmx:afterSwap on #modal-body). The bundle is the board's
  // editor.js, loaded on demand and cached — the same Tiptap
  // bundle the board already ships, no new dependency, no new
  // build entry. If it fails to load, the host is swapped for a
  // plain textarea named "contents", so the card stays editable.
  const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  type EditorMount = { mount(el: HTMLElement): void };
  let editorLoad: Promise<EditorMount> | null = null;
  function loadEditor(): Promise<EditorMount> {
    if (editorLoad) return editorLoad;
    editorLoad = new Promise((resolve, reject) => {
      const w = window as unknown as { EUEditor?: EditorMount };
      if (w.EUEditor) return resolve(w.EUEditor);
      const version =
        (document.querySelector("meta[name='eu-version']") as HTMLMetaElement | null)?.content || "1";
      const s = document.createElement("script");
      s.src = `/static/editor.js?v=${version}`;
      s.onload = () => {
        const m = (window as unknown as { EUEditor?: EditorMount }).EUEditor;
        return m ? resolve(m) : reject(new Error("editor missing"));
      };
      s.onerror = () => reject(new Error("could not load editor"));
      document.head.append(s);
    });
    return editorLoad;
  }
  function mountKanbanEditors(root: ParentNode = document): void {
    root.querySelectorAll<HTMLElement>(".editor[data-editor]").forEach((el) => {
      if (el.dataset.mounted) return;
      el.dataset.mounted = "1";
      loadEditor()
        .then((m) => m.mount(el))
        .catch(() => {
          const initial = el.dataset.initialHtml || "";
          const text =
            new DOMParser().parseFromString(initial, "text/html").body.textContent || "";
          const ta = document.createElement("textarea");
          ta.name = "contents";
          ta.rows = 4;
          ta.value = text;
          el.replaceWith(ta);
        });
    });
  }
  document.addEventListener("htmx:afterSwap", (e) => {
    const t = (e as CustomEvent).detail?.target as HTMLElement | null;
    if (t && (t.id === "modal-body" || t.closest?.("#modal-body"))) {
      mountKanbanEditors(t);
      // v0.0.34 §4: the card form's Tags input gets the shared
      // tag autocomplete (bare, comma-separated).
      attachKanbanTagInput(t);
    }
  });

  // -- Ctrl+Enter saves + closes (v0.0.30) -----------------------
  // Like every other editor in the app: in the card form AND the
  // column form, in any field — including inside the Tiptap
  // editor, whose keydown bubbles up to document.
  //
  // CAPTURE PHASE, on purpose — and it stops the event. The
  // Tiptap editor binds Mod-Enter itself (StarterKit's hard-break
  // keymap: `setHardBreak`), and its handler runs at the editor
  // element BEFORE a bubble-phase document listener ever sees the
  // key — with everything selected (Ctrl+A, then Ctrl+Enter) it
  // replaces the whole selection with a single hard break, so the
  // save that follows posts an empty document. That is exactly
  // what the first contents harness run showed (the card saved
  // as `<p><br></p>`): diagnosed from the stack, not guessed —
  // `Mod-Enter → setHardBreak → dispatchTransaction → onUpdate`.
  // Capture + stopPropagation keeps the key from ever reaching
  // the editor, so Ctrl+Enter means "save" here and only "save".
  // (The board composer has the same latent hazard — app.ts's
  // Ctrl+Enter handler is bubble-phase — but app.ts is not this
  // stream's file; flagged in the delivery report.)
  document.addEventListener(
    "keydown",
    (e) => {
      const ev = e as KeyboardEvent;
      if (ev.key !== "Enter" || !(ev.ctrlKey || ev.metaKey)) return;
      const target = ev.target as HTMLElement | null;
      const form = target?.closest?.(
        "form[data-kanban-modal-form], form[data-kanban-column-form]",
      ) as HTMLFormElement | null;
      if (!form) return;
      ev.preventDefault();
      ev.stopPropagation();
      form.requestSubmit();
    },
    true,
  );

  // -- `n` — new card in the first column (v0.0.33) ---------------
  // Page-local shortcut: the board page owns bare `n` (new post,
  // app.ts) and CopyPasta owns its own `n` (copypasta.ts, capture
  // phase) — this one wins ON THE KANBAN PAGE ONLY, by the v0.0.8
  // precedence rule (page-local beats global). Capture phase +
  // stopImmediatePropagation, so the global / board handlers never
  // see the key here: on this page there is no board compose
  // button for the board handler to click anyway, but the capture
  // makes the precedence explicit instead of accidental.
  // Guards, same as the other shortcuts: never while typing in an
  // input / textarea / select / editor (the Tiptap Contents editor
  // is [contenteditable], so typing `n` in a card never opens a
  // second modal), never while any <dialog> is open, never with a
  // modifier key — and only the bare lowercase `n` (Shift+N is a
  // capital N, same as the board handler's rule).
  document.addEventListener(
    "keydown",
    (e) => {
      const ev = e as KeyboardEvent;
      if (ev.key !== "n" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (document.querySelector("dialog[open]")) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      void openNewCardViaN();
    },
    true,
  );

  /** `n` with columns: click the first column's "+ Add card"
   *  button — the existing htmx flow (GET /kanban/cards/new into
   *  #modal-body), so the modal and its Title focus (v0.0.33
   *  item 8) come for free, and the card lands in the FIRST
   *  column, not wherever the mouse last was.
   *
   *  `n` with NO columns at all: create the first column, THEN
   *  open the new-card modal for it — the least surprising
   *  behaviour, decided here, not left to the user: `n` means
   *  "new card", so the user gets a card modal, plus a toast
   *  naming the column that appeared ("Created your first column
   *  “To do” — now add your first card."). The alternative —
   *  create the column and tell the user to press `n` again —
   *  wastes a keypress and leaves the user wondering why nothing
   *  opened. The column is titled "To do", the seed's first
   *  column name, so a fresh board looks like the seeded one.
   *  Anonymous (no add-column form renders when logged out):
   *  a toast says to log in, instead of POSTing into a 401. */
  async function openNewCardViaN(): Promise<void> {
    const firstAdd = board.querySelector<HTMLElement>(".kanban-column .kanban-add");
    if (firstAdd) {
      firstAdd.click();
      return;
    }
    const addColumnForm = board.querySelector<HTMLFormElement>("form[data-kanban-add-column]");
    if (!addColumnForm) {
      ad4Toast()?.(t("kanban.login_to_add"), "error");
      return;
    }
    const snap = snapshotBoard();
    try {
      const res = await fetch("/kanban/columns", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ title: "To do", board_id: currentBoardId() }),
      });
      if (!res.ok) {
        ad4Toast()?.(t("kanban.first_column_failed"), "error");
        return;
      }
      // v0.0.40: the auto-created first column is a create like
      // any other — offer its Undo toast alongside the guidance.
      ad4Undo()?.fromResponse(res, "To do");
      applyBoardHtml(await res.text(), snap, false);
      ad4Toast()?.(t("kanban.first_column_created"), "success");
      board.querySelector<HTMLElement>(".kanban-column .kanban-add")?.click();
    } catch {
      ad4Toast()?.(t("kanban.first_column_failed"), "error");
    }
  }

  // -- colour field (v0.0.30) -------------------------------------
  // One hidden input holds the value; the palette radios and the
  // native picker only set it (kanban/mod.rs `color_field`).
  // Delegated on document: the forms live in #modal and are
  // rebuilt on every open.
  function syncColorField(field: HTMLElement, value: string): void {
    const hidden = field.querySelector<HTMLInputElement>('input[type="hidden"]');
    if (hidden) hidden.value = value;
    field.querySelectorAll<HTMLInputElement>("input[data-color-swatch]").forEach((r) => {
      r.checked = r.value === value;
    });
    const picker = field.querySelector<HTMLInputElement>("input[data-color-picker]");
    if (picker && value) picker.value = value;
  }
  document.addEventListener("change", (e) => {
    const target = e.target as HTMLElement | null;
    const field = target?.closest?.("[data-color-field]") as HTMLElement | null;
    if (!field) return;
    const swatch = target?.closest?.("input[data-color-swatch]") as HTMLInputElement | null;
    if (swatch) {
      syncColorField(field, swatch.value);
      return;
    }
    const picker = target?.closest?.("input[data-color-picker]") as HTMLInputElement | null;
    if (picker) syncColorField(field, picker.value);
  });
  document.addEventListener("input", (e) => {
    const target = e.target as HTMLElement | null;
    const picker = target?.closest?.("input[data-color-picker]") as HTMLInputElement | null;
    const field = target?.closest?.("[data-color-field]") as HTMLElement | null;
    if (picker && field) syncColorField(field, picker.value);
  });

  // -- card form in #modal (plain form, submitted via fetch) ----------
  // Uploads first, then the save. A failed upload or save leaves the
  // modal open with the error shown inline (and as a toast).
  document.addEventListener(
    "submit",
    (e) => {
      const form = e.target as HTMLFormElement;
      if (!form.matches("form[data-kanban-modal-form]")) return;
      e.preventDefault();
      void saveCardForm(form);
    },
    true,
  );

  // Remove an attachment row from the card form (server-rendered or
  // just uploaded — either way the hidden input goes with it, so the
  // save drops it).
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest("[data-remove-attachment]") as HTMLElement | null;
    if (!btn) return;
    btn.closest("[data-attachment-row]")?.remove();
  });

  async function saveCardForm(form: HTMLFormElement): Promise<void> {
    const errorEl = form.querySelector<HTMLElement>("[data-form-error]");
    const showError = (message: string): void => {
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
      }
      ad4Toast()?.(message, "error");
    };
    const clearError = (): void => {
      if (errorEl) {
        errorEl.textContent = "";
        errorEl.hidden = true;
      }
    };
    const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const setBusy = (busy: boolean): void => {
      if (submitBtn) submitBtn.disabled = busy;
    };

    clearError();
    setBusy(true);
    try {
      // v0.0.30: sync the Tiptap editor into its hidden field
      // BEFORE the form is read — the editor only syncs onUpdate,
      // so a fast save after a paste could otherwise post stale
      // contents — and wait out any uploads still in flight (the
      // same race editor.ts's submit gate guards for the board;
      // this form is submitted here, not by htmx, so the gate
      // cannot hold it — the wait below is the hold).
      const editorHost = form.querySelector(".editor[data-editor]") as unknown as {
        __euSync?: () => void;
        __euPending?: () => number;
      } | null;
      editorHost?.__euSync?.();
      for (let i = 0; i < 100 && (editorHost?.__euPending?.() ?? 0) > 0; i++) {
        await sleep(150);
      }
      // 1. Upload any newly picked files to /api/uploads first.
      const fileInput = form.querySelector<HTMLInputElement>('input[type="file"][name="files"]');
      const files = fileInput?.files;
      if (files && files.length > 0) {
        const list = form.querySelector<HTMLElement>("[data-attachments]");
        for (const file of Array.from(files)) {
          // v0.0.15: the 50 MB upload cap, enforced before a byte
          // is sent (the server refuses larger bodies anyway).
          if (file.size > 50 * 1024 * 1024) {
            showError(t("kanban.file_too_big", { name: file.name }));
            continue;
          }
          const att = await uploadFile(file);
          if (list) list.appendChild(attachmentRow(att.name, att.url, att.kind));
        }
        fileInput.value = "";
      }
      // 2. Save the card (urlencoded — the server reads a plain form).
      const fd = new FormData(form);
      fd.delete("files");
      const params = new URLSearchParams();
      fd.forEach((value, key) => {
        if (typeof value === "string") params.append(key, value);
      });
      const snap = snapshotBoard();
      const res = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
      });
      if (!res.ok) {
        showError((await res.text()) || t("kanban.save_card_failed"));
        return;
      }
      // v0.0.40: surface the UNDO toast from the response
      // headers (the server stashes card creates AND edits
      // since v0.0.39/0.0.40). This handler used to show only a
      // plain "Card saved" toast and never read the headers —
      // Figa's "added a card, saved, no Undo" bug. The plain
      // toast remains only as the no-token fallback.
      const undoToken = ad4Undo()?.fromResponse(res, String(fd.get("title") ?? t("kanban.card")));
      applyBoardHtml(await res.text(), snap, true);
      const dlg = document.getElementById("modal") as HTMLDialogElement | null;
      if (dlg && dlg.open) dlg.close();
      if (!undoToken) ad4Toast()?.(t("kanban.card_saved"), "success");
    } catch (err) {
      showError(err instanceof Error ? err.message : t("kanban.save_card_failed"));
    } finally {
      setBusy(false);
    }
  }

  // -- column form in #modal (v0.0.30) ---------------------------
  // Same plain-form-via-fetch shape as the card form: no reload,
  // the board fragment swaps in, #modal closes on success.
  document.addEventListener(
    "submit",
    (e) => {
      const form = e.target as HTMLFormElement;
      if (!form.matches("form[data-kanban-column-form]")) return;
      e.preventDefault();
      void saveColumnForm(form);
    },
    true,
  );

  async function saveColumnForm(form: HTMLFormElement): Promise<void> {
    const errorEl = form.querySelector<HTMLElement>("[data-form-error]");
    const showError = (message: string): void => {
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
      }
      ad4Toast()?.(message, "error");
    };
    const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const fd = new FormData(form);
      const params = new URLSearchParams();
      fd.forEach((value, key) => {
        if (typeof value === "string") params.append(key, value);
      });
      const snap = snapshotBoard();
      const res = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
      });
      if (!res.ok) {
        showError((await res.text()) || t("kanban.save_column_failed"));
        return;
      }
      // v0.0.40: undo toast from the headers, like the card form
      // (column creates + edits/colour changes are stashed).
      const undoToken = ad4Undo()?.fromResponse(res, String(fd.get("title") ?? t("kanban.column")));
      applyBoardHtml(await res.text(), snap, true);
      const dlg = document.getElementById("modal") as HTMLDialogElement | null;
      if (dlg && dlg.open) dlg.close();
      if (!undoToken) ad4Toast()?.(t("kanban.column_saved"), "success");
    } catch (err) {
      showError(err instanceof Error ? err.message : t("kanban.save_column_failed"));
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  // Clone a column from its edit form (v0.0.30): column-only —
  // name + colour, no cards (see clone_column in kanban/mod.rs).
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest("[data-kanban-clone-column]") as HTMLElement | null;
    if (!btn) return;
    const id = btn.dataset.kanbanCloneColumn ?? "";
    if (!id) return;
    const snap = snapshotBoard();
    void (async () => {
      try {
        const res = await fetch(`/kanban/columns/${encodeURIComponent(id)}/clone?board=${encodeURIComponent(currentBoardId())}`, { method: "POST" });
        if (!res.ok) {
          ad4Toast()?.(t("kanban.clone_column_failed"), "error");
          return;
        }
        // v0.0.40: the clone is stashed server-side — Undo toast.
        const undoToken = ad4Undo()?.fromResponse(res, t("kanban.column_copy"));
        applyBoardHtml(await res.text(), snap, true);
        const dlg = document.getElementById("modal") as HTMLDialogElement | null;
        if (dlg && dlg.open) dlg.close();
        if (!undoToken) ad4Toast()?.(t("kanban.column_cloned"), "success");
      } catch {
        ad4Toast()?.(t("kanban.clone_column_failed"), "error");
      }
    })();
  });

  interface UploadedFile {
    url: string;
    name: string;
    kind: string;
  }

  async function uploadFile(file: File): Promise<UploadedFile> {
    const fd = new FormData();
    fd.append("file", file);
    let res: Response;
    try {
      res = await fetch("/api/uploads", { method: "POST", body: fd });
    } catch {
      throw new Error(t("kanban.upload_failed_login", { name: file.name }));
    }
    if (!res.ok) {
      const detail = (await res.text()).trim();
      throw new Error(detail || t("kanban.upload_failed", { name: file.name }));
    }
    const data = (await res.json().catch(() => null)) as UploadedFile | null;
    if (!data || typeof data.url !== "string") {
      throw new Error(t("kanban.upload_failed", { name: file.name }));
    }
    return { url: data.url, name: data.name || file.name, kind: data.kind || "file" };
  }

  /** One attachment row for the card form: hidden JSON input (what
   * the server reads) + name + remove button. Mirrors the rows the
   * server renders in `kanban.rs::card_form`. */
  function attachmentRow(name: string, url: string, kind: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "kanban-attachment-row";
    row.setAttribute("data-attachment-row", "");
    const hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = "attachments";
    hidden.value = JSON.stringify({ name, url, kind });
    const label = document.createElement("span");
    label.className = "kanban-attachment-name";
    label.textContent = name;
    const kindEl = document.createElement("span");
    kindEl.className = "muted";
    kindEl.textContent = `(${kind})`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "icon-btn";
    remove.setAttribute("data-remove-attachment", "");
    remove.title = t("kanban.remove_attachment");
    remove.textContent = "✕";
    row.append(hidden, label, kindEl, remove);
    return row;
  }
}

/// Id of the card to insert before at the given cursor height inside
/// `zone`, or null for the end of the column. The card being dragged
/// is excluded (it carries .kanban-dragging until dragend).
/// v0.0.27 §5: REMOVED — the shared story replaced it. cardBefore
/// used the row's vertical midpoint, and it resolved the zone from
/// ev.target, so a release over a header or the empty bottom of a
/// zone had no zone at all. cardSlot (above) resolves the column
/// from the pointer and the slot from the shared direction-aware
/// computation instead.

/// Id of the column to insert before when dropping a dragged column
/// onto `col`, or null for the end of the board. `after` is true when
/// the cursor is past the hovered column's horizontal midpoint.
function columnBefore(col: HTMLElement, after: boolean): string | null {
  if (!after) return col.dataset.columnId ?? null;
  const next = col.nextElementSibling as HTMLElement | null;
  const nextCol = next?.classList.contains("kanban-column") ? next : null;
  // Skip the dragged column itself (it is still in the DOM, carrying
  // .kanban-dragging, until the server returns the new board).
  if (nextCol && nextCol.classList.contains("kanban-dragging")) {
    const afterNext = nextCol.nextElementSibling as HTMLElement | null;
    return afterNext?.classList.contains("kanban-column") ? (afterNext.dataset.columnId ?? null) : null;
  }
  return nextCol ? (nextCol.dataset.columnId ?? null) : null;
}








