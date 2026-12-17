

import { t } from "./i18n";
// Instant client-side search. Inlined into the first HTML response (no extra round trip).
// Index is embedded as JSON in <script id="search-index"> (see backend/src/pages.rs).
interface Entry { t: string; u?: string; w?: number; p: string; g?: string[]; k?: string; c?: string; s?: string; h?: number; wg?: string; nj?: string; id?: string; tr?: string; d?: number; fr?: number; i?: string; ci?: string }
interface Row { e: Entry; t: string; tw: string; p: string; k: string; kw: string; u: string; c: string; g: string[] }

(function () {
  const input = document.getElementById("q") as HTMLInputElement | null;
  const box = document.getElementById("results") as HTMLElement | null;
  const raw = document.getElementById("search-index");
  if (!input || !box || !raw) return;

  let entries: Entry[] = [];
  try { entries = JSON.parse(raw.textContent || "[]"); } catch { /* empty index */ }
  const words = (s: string) => " " + s.replace(/[^a-z0-9]+/g, " ");
  const buildRows = (list: Entry[]): Row[] => list.map((e) => {
    const t = e.t.toLowerCase(), k = (e.k || "").toLowerCase();
    return { e, t, tw: words(t), p: e.p.toLowerCase(), k, kw: words(k), u: (e.u || "").toLowerCase(), c: (e.c || "").toLowerCase(), g: (e.g || []).map((x) => x.toLowerCase()) };
  });
  let rows: Row[] = buildRows(entries);

  // v0.0.15: app.ts calls this after a node save (e.g. an entry
  // edited from a result's pencil) — the index is re-fetched from
  // /api/search-index and the open query re-run, so the edited
  // entry is searchable under its new name at once, no F5.
  (window as unknown as { EURefreshSearchIndex?: () => void }).EURefreshSearchIndex = () => {
    const scope = input!.dataset.searchScope || sessionStorage.getItem("ad4_search_scope") || "";
    const url = scope ? "/api/search-index?scope=" + encodeURIComponent(scope) : "/api/search-index";
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!Array.isArray(data)) return;
        entries = data as Entry[];
        rows = buildRows(entries);
        if (input!.value.trim()) run();
      })
      .catch(() => { /* keep the embedded index */ });
  };

  // --- "previous searches" memory (localStorage, per browser) ---
  // Two maps, both keyed by URL:
  //   eu_freq   — how many times the URL was opened (drives the
  //               relevance boost in tokenScore: frequent results
  //               rank higher).
  //   eu_recent — WHEN it was last opened (epoch ms). This is what
  //               the empty-box history sorts by, newest first (v3.7:
  //               the old list sorted by count, so the order looked
  //               reversed to anyone expecting recency).
  // Old installs have eu_freq entries with no eu_recent timestamp:
  // they simply don't appear in the history until they are opened
  // again, when bump() stamps them — the list heals itself.
  const FREQ_KEY = "eu_freq";
  const RECENT_KEY = "eu_recent";
  // v0.0.55 (item 6): the stored value is VALIDATED now — a
  // hand-edited or older-version value that parses to a string,
  // a number, null, or an array used to pass the try/catch
  // (JSON.parse succeeded) and then THROW in bump() below
  // (`freq[u] = ...` cannot create a property on a string,
  // and reading a property of null throws) — the search input
  // died on the first click. A bad value now reads as an empty
  // map, and non-numeric counts are dropped per key.
  const readCountMap = (key: string): Record<string, number> => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(key) || "{}");
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
      }
      return out;
    } catch { return {}; }
  };
  let freq: Record<string, number> = readCountMap(FREQ_KEY);
  let recent: Record<string, number> = readCountMap(RECENT_KEY);
  const bump = (u: string) => {
    freq[u] = (freq[u] || 0) + 1;
    recent[u] = Date.now();
    try {
      localStorage.setItem(FREQ_KEY, JSON.stringify(freq));
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    } catch { /* ignore */ }
  };
  // How many previous searches the empty box shows (v3.7): the
  // server renders it as data-history-limit on the input
  // (site.search_history_limit in data/admindash4.json, Manage page; 0 hides the
  // history entirely). Anything unparsable falls back to 10 — note
  // the explicit isNaN check: a plain `|| 10` would turn a
  // deliberate 0 into 10.
  const parsedLimit = parseInt(input.dataset.historyLimit || "", 10);
  const historyLimit = Number.isNaN(parsedLimit) ? 10 : Math.max(0, parsedLimit);
  // What the search matches (v3.16 §3): the server renders the three
  // site flags as data-search-label/url/tags on the input
  // (Manage page, Site settings; all default on). A missing attribute
  // (an old cached page) also means on — the search must match
  // SOMETHING, and at least one flag is always on server-side.
  // v0.0.15: pencils on results need an editor/admin viewer (the
  // server renders data-can-edit).
  const canEdit = input.dataset.canEdit === "1";
  const matchLabel = input.dataset.searchLabel !== "0";
  const matchUrl = input.dataset.searchUrl !== "0";
  const matchTags = input.dataset.searchTags !== "0";

  // --- v0.0.71 (item 1): the results filter row -------------
  // ALL + one pill per searchable tree, as a sticky header row
  // INSIDE the results list (render() below). The design, and
  // why: the results list itself is untouched — same rows,
  // heights, highlight, icon slot, keyboard flow — the row
  // only adds one compact strip at the top of the dropdown.
  // In top-navbar mode #results already drops down absolutely
  // under the search pill, so the strip grows the dropdown
  // downwards and never touches the bar's height or layout
  // (the thing that interfered last time); in left mode the
  // hero results are in-flow and the strip is just the first
  // row of the panel. A hover flyout was considered and
  // rejected: hidden-until-hover is worse for mouse AND
  // keyboard, and the strip costs ~34px only while results
  // are open.
  //
  // Tree identity rides the index entry's existing `tr` mark
  // (pages.rs): absent = Bookmarks, "a" = Administrative,
  // "clone:<id>", "my:<list_id>" — so filtering is purely
  // client-side and the index does not grow by a byte. The
  // pill options are derived from the entries actually in
  // THIS viewer's index, in first-appearance (registry)
  // order, labelled from the breadcrumb's first crumb — so
  // anonymous viewers only ever see public trees, the scope
  // toggle narrowing the index narrows the pills with it, My
  // Bookmarks lists get their own pill, and a tree with
  // nothing searchable simply has no pill. The row renders
  // only when more than one tree is searchable.
  //
  // Default: the server stamps data-search-default-tree —
  // the DEFAULT_SITE_BOARD tree when the env var names one,
  // else "all" (layout.rs search_default_tree_key). A pill
  // click is remembered for the TAB SESSION only
  // (sessionStorage, with the server default it was chosen
  // under): a fresh browser/session always starts on the
  // env default, and changing the env var invalidates a
  // remembered choice instead of fighting it.
  const treeKeyOf = (e: Entry): string => e.tr || "bookmarks";
  const filterOptions = (): Map<string, string> => {
    const out = new Map<string, string>();
    for (const e of entries) {
      const k = treeKeyOf(e);
      if (!out.has(k)) out.set(k, (e.p || "").split(" › ")[0] || k);
    }
    return out;
  };
  const defaultTree = input.dataset.searchDefaultTree || "all";
  const FILTER_KEY = "ad4_search_filter";
  let filterChoice = defaultTree;
  try {
    const saved = JSON.parse(sessionStorage.getItem(FILTER_KEY) || "null") as { d?: string; f?: string } | null;
    if (saved && saved.d === defaultTree && typeof saved.f === "string") filterChoice = saved.f;
  } catch { /* fresh session: the env default */ }
  // The filter that actually applies right now: the choice
  // when it is ALL or a tree in the current index; otherwise
  // (the chosen tree left the index — scope toggle, tree
  // deleted, logged out) the env default when THAT is in
  // the index, else ALL. The stored choice is left alone,
  // so widening the scope again restores it.
  const effectiveFilter = (): string => {
    const opts = filterOptions();
    if (filterChoice === "all" || opts.has(filterChoice)) return filterChoice;
    if (defaultTree !== "all" && opts.has(defaultTree)) return defaultTree;
    return "all";
  };
  // Match counts for the pills, from the last search() run —
  // counted over ALL matches, before the 40-row cap and
  // before filtering, so a pill never understates its tree.
  let lastCounts = new Map<string, number>();
  let lastTotal = 0;
  // True when the last run() found matches but the selected
  // tree has none: the box stays open with the pill row and
  // a "no results in this tree" line, so ALL is one click
  // away instead of the list just vanishing. Cleared by
  // every close path (Escape, click-outside, clear, pencil).
  let filterEmpty = false;
  const clearHistory = () => {
    freq = {};
    recent = {};
    try {
      localStorage.removeItem(FREQ_KEY);
      localStorage.removeItem(RECENT_KEY);
    } catch { /* ignore */ }
    current = []; filterEmpty = false;
    render();
  };

  const subseq = (hay: string, needle: string) => {
    let i = 0;
    for (const ch of hay) if (ch === needle[i] && ++i === needle.length) return true;
    return false;
  };

  function tokenScore(tok: string, x: Row): number {
    // `#tag` (v0.0.15, admindash3 parity): admindash3 stripped
    // ALL leading '#'s and then searched the word everywhere —
    // `#rust`, `##rust` and `rust` were the same query. So a
    // #-token scores like the plain token (below) AND gets the
    // tag scores on top: tag prefix 60 / tag contains 40 (those
    // still respect the tag-matching flag, v3.16 §3).
    if (tok[0] === "#") {
      const t = tok.replace(/^#+/, "");
      if (!t) return 1;
      let s = tokenScorePlain(t, x);
      if (matchTags) {
        if (x.g.some((g) => g.startsWith(t))) s = Math.max(s, 60);
        else if (x.g.some((g) => g.includes(t))) s = Math.max(s, 40);
      }
      return s;
    }
    return tokenScorePlain(tok, x);
  }

  function tokenScorePlain(tok: string, x: Row): number {
    let s = 0;
    // Label (title): the strongest match — gated by the label flag.
    if (matchLabel) {
      if (x.t.startsWith(tok)) s = 100;
      else if (x.tw.includes(" " + tok)) s = 80;
      else if (x.t.includes(tok)) s = 60;
    }
    if (x.k) {
      if (x.kw.includes(" " + tok)) s = Math.max(s, 75);
      else if (x.k.includes(tok)) s = Math.max(s, 50);
    }
    if (s < 50) {
      // Tags as a plain token (not #tag): gated by the tags flag.
      if (matchTags && x.g.some((g) => g.startsWith(tok))) s = Math.max(s, 55);
      if (x.p.includes(tok)) s = Math.max(s, 30);
      // URL: gated by the URL flag. This is the "x01" case — a
      // label that says nothing, a URL that says everything.
      if (matchUrl && x.u.includes(tok)) s = Math.max(s, 20);
      if (x.c.includes(tok)) s = Math.max(s, 10);
    }
    // Subsequence is a title match, so it follows the label flag.
    if (s === 0 && matchLabel && tok.length >= 3 && subseq(x.t, tok)) s = 15;
    return s;
  }

  function search(q: string): Row[] {
    const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!toks.length) {
      // Empty query = "previous searches": the URLs this browser
      // opened, NEWEST first (v3.7), capped at the configured limit
      // (0 = no history at all).
      if (!historyLimit) { lastCounts = new Map(); lastTotal = 0; return []; }
      const hist = rows
        .filter((r) => r.e.u && recent[r.e.u!])
        .sort((a, b) => recent[b.e.u!] - recent[a.e.u!]);
      return applyFilter(hist, historyLimit);
    }
    const scored: [number, Row][] = [];
    for (const r of rows) {
      let total = 0;
      for (const t of toks) {
        const s = tokenScore(t, r);
        if (!s) { total = 0; break; }
        total += s;
      }
      if (total) scored.push([total + Math.min(freq[r.e.u ?? ""] || 0, 20) * 3, r]);
    }
    // Order (v0.0.15): relevance first; ties resolve the
    // admindash3 way — by group (the breadcrumb path), then the
    // joined tags, then the title, then the URL — so equal
    // results cluster by their group the way admindash3's list
    // did, which stays scannable when a list grows huge.
    scored.sort((a, b) =>
      b[0] - a[0]
      || a[1].p.localeCompare(b[1].p)
      || a[1].g.join(" ").localeCompare(b[1].g.join(" "))
      || a[1].t.localeCompare(b[1].t)
      || a[1].u.localeCompare(b[1].u));
    return applyFilter(scored.map((x) => x[1]), 40);
  }

  // v0.0.71 (item 1): count every match per tree (for the
  // pill badges), then narrow to the selected tree BEFORE
  // the row cap — filtering after the cap would silently
  // drop matches that ranked below 40 in ALL.
  function applyFilter(matched: Row[], cap: number): Row[] {
    lastCounts = new Map();
    for (const r of matched) {
      const k = treeKeyOf(r.e);
      lastCounts.set(k, (lastCounts.get(k) || 0) + 1);
    }
    lastTotal = matched.length;
    const f = effectiveFilter();
    const narrowed = f === "all" ? matched : matched.filter((r) => treeKeyOf(r.e) === f);
    return narrowed.slice(0, cap);
  }

  let current: Row[] = [];
  let sel = 0;
  let closedByUser = false;

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  // v0.0.71 (item 1): the filter pill row. Sticky at the top
  // of the scrolling list (app.css .res-filter), so it stays
  // reachable while ArrowDown scrolls the rows under it.
  // mousedown is prevented so clicking a pill never steals
  // focus (or the text selection) from the search box; the
  // pills are still real buttons, so Tab reaches them and
  // Enter/Space toggles — focus inside #search-wrap never
  // collapses the top-mode pill (app.ts focusout guard).
  function renderFilterRow() {
    const opts = filterOptions();
    if (opts.size < 2) return;
    const eff = effectiveFilter();
    const row = el("li", "res-filter");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", t("search.filter_label"));
    const pill = (key: string, label: string, count: number) => {
      const b = el("button", "res-filter-pill" + (key === eff ? " on" : "")) as HTMLButtonElement;
      b.type = "button";
      b.dataset.filter = key;
      b.setAttribute("aria-pressed", key === eff ? "true" : "false");
      b.append(el("span", "res-filter-name", label));
      b.append(el("span", "res-filter-count", String(count)));
      b.addEventListener("mousedown", (ev) => ev.preventDefault());
      b.addEventListener("click", (ev) => {
        // The re-render below replaces this pill; without
        // stopPropagation the document click-outside handler
        // would see a DETACHED target, conclude the click
        // was outside the box, and close it (measured in
        // the v071 harness — a real mouse click hit it too).
        ev.stopPropagation();
        filterChoice = key;
        try { sessionStorage.setItem(FILTER_KEY, JSON.stringify({ d: defaultTree, f: key })); } catch { /* ignore */ }
        run();
        sel = 0;
        saveSel();
        render();
        // Keep the keyboard flow in the box after a mouse
        // pick; a Tab+Enter pick keeps focus on the pill,
        // which is where a keyboard user expects to stay —
        // mousedown-preventDefault means activeElement is
        // still the input exactly in the mouse case.
        if (document.activeElement === input) input!.focus();
      });
      row.append(b);
    };
    pill("all", t("search.filter_all"), lastTotal);
    opts.forEach((label, key) => pill(key, label, lastCounts.get(key) || 0));
    box!.append(row);
  }

  function render() {
    box!.textContent = "";
    if (!current.length) {
      // v0.0.71 (item 1): matches exist, just not in the
      // selected tree — keep the box open with the pill row
      // so switching to ALL (or another tree) is one click.
      // No matches anywhere keeps the old behaviour: no box.
      if (filterEmpty && lastTotal > 0) {
        renderFilterRow();
        const opts = filterOptions();
        const label = opts.get(effectiveFilter()) || "";
        box!.append(el("li", "res-empty", t("search.filter_empty", { tree: label })));
        box!.hidden = false;
        return;
      }
      box!.hidden = true;
      return;
    }
    renderFilterRow();
    // History mode (v3.7): the query is empty, so these rows are the
    // "previous searches" list — say so with a header, so the list
    // doesn't look like unexplained search results. The header is
    // NOT a selectable row (it is not part of `current`, so ArrowUp /
    // ArrowDown and Enter skip it), and its Clear button wipes the
    // history (both the recency map and the frequency counts).
    if (!input!.value.trim()) {
      const header = el("li", "res-header");
      header.append(el("span", "", t("search.previous")));
      const clear = el("button", "res-clear", t("search.clear")) as HTMLButtonElement;
      clear.type = "button";
      clear.title = t("search.clear_history_title");
      clear.addEventListener("click", clearHistory);
      header.append(clear);
      box!.append(header);
    }
    const first = input!.value.trim().toLowerCase().split(/\s+/)[0].replace(/^#/, "");
    current.forEach((r, i) => {
      const li = el("li");
      li.setAttribute("role", "option");
      // A nav item that launches a widget has no URL to navigate to:
      // render a button (app.ts handles [data-widget-id] clicks) so
      // Enter / click launches the widget instead of going nowhere.
      const isJs = !!r.e.wg || !!r.e.nj;
      const a = el(isJs ? "button" : "a", "res" + (i === sel ? " sel" : "")) as HTMLAnchorElement | HTMLButtonElement;
      if (r.e.nj) {
        (a as HTMLButtonElement).type = "button";
        a.dataset.navjsId = r.e.nj;
        a.setAttribute("aria-label", t("search.open_js_item", { title: r.e.t }));
      } else if (r.e.wg) {
        (a as HTMLButtonElement).type = "button";
        a.dataset.widgetId = r.e.wg;
        a.setAttribute("aria-label", t("search.open_widget", { title: r.e.t }));
      } else {
        (a as HTMLAnchorElement).href = r.e.u || "#";
        // v3.5 §5: search results open in a new tab by default.
        // The index only carries `w` when the node asked for a new
        // tab, and carries nothing at all for user bookmarks, so
        // "absent" means the default (new tab) too — only an
        // explicit `w: 0` (a node whose per-item checkbox was turned
        // off) opens in the same tab.
        if (r.e.w !== 0) { (a as HTMLAnchorElement).target = "_blank"; (a as HTMLAnchorElement).rel = "noopener"; }
        // v0.0.78 (item 6): stamp the stored URL + comments
        // so app.ts can toast a non-standard click (the
        // /open/{id} iframe results carry fr and skip it).
        if (!r.e.fr && r.e.u) {
          (a as HTMLAnchorElement).dataset.nodeUrl = r.e.u;
          (a as HTMLAnchorElement).dataset.nodeComments = r.e.c || "";
        }
      }
      const title = el("span", "res-t");
      const at = first ? r.t.indexOf(first) : -1;
      if (at >= 0) {
        title.append(r.e.t.slice(0, at));
        title.append(el("mark", "", r.e.t.slice(at, at + first.length)));
        title.append(r.e.t.slice(at + first.length));
      } else title.textContent = r.e.t;
      // v0.0.68 (item 5): the row is [content | icon slot].
      // Everything that used to be a direct flex item of .res
      // (title, badges, URL/comment lines, chips, secret) now
      // lives in .res-main, which wraps exactly as .res did;
      // the icon slot is a fixed-width sibling at the END of
      // the line, rendered for EVERY row (empty when the item
      // has no icon) so rows with and without icons align to
      // the same right edge and no text shifts. See .res /
      // .res-main / .res-icon in app.css.
      const main = el("span", "res-main");
      main.append(title);
      // v0.0.52 (item 6): an iframe-mode result carries the
      // same muted monitor cue as its navbar row — its `u`
      // is the /open/{id} frame address and `w` is 0, so
      // activating it navigates same-tab to the frame view.
      if (r.e.fr) {
        const badge = el("span", "iframe-badge");
        badge.title = t("chrome.opens_embedded");
        badge.innerHTML = '<svg class="ic" aria-hidden="true"><use href="/static/icons.svg#monitor"/></svg>';
        main.append(badge);
      }
      // v3.16 §3 — show the URL when the label did not match: a
      // bookmark called "x01" whose URL is "ubuntu.com" is found by
      // searching "ubuntu", but the result gave no hint why. The URL
      // (original case, not the lowercased match copy) is shown as a
      // muted subtitle under the title, with the matched part
      // highlighted the same way the title is — so the user sees
      // both WHERE the result goes and WHY it matched. When the
      // title matched, the URL is not needed (the label already
      // explains the result), and in history mode (no query) it
      // stays hidden too.
      if (r.e.u && first && at < 0) {
        const urlEl = el("span", "res-u");
        const ui = r.e.u.toLowerCase().indexOf(first);
        if (ui >= 0) {
          urlEl.append(r.e.u.slice(0, ui));
          urlEl.append(el("mark", "", r.e.u.slice(ui, ui + first.length)));
          urlEl.append(r.e.u.slice(ui + first.length));
        } else urlEl.textContent = r.e.u;
        main.append(urlEl);
      }
      if (r.e.d) main.append(el("span", "chip off", t("search.disabled")));
      if (r.e.p) main.append(el("span", "res-p", r.e.p));
      (r.e.g || []).forEach((g) => main.append(el("span", "chip", "#" + g)));
      // v0.0.46 (item 7): a revealed secret shows the key icon
      // AND the secret text together (icon first, then text) —
      // the text used to REPLACE the key chip. Same treatment as
      // the ButtonBoard rows and the Links page.
      // v0.0.47 (item 4): the pair rides in ONE flex item
      // (.secret-pair, gap 0) — as two items of the .res flex row
      // they inherited the row's .6rem column gap, so the secret
      // pill floated visibly away from its key (Figa's annotated
      // screenshot). Inside the pair the pill starts immediately
      // at the key's right edge.
      if (r.e.s) {
        const pair = el("span", "secret-pair");
        pair.append(el("span", "chip", "🔑"));
        pair.append(el("code", "secret", r.e.s));
        main.append(pair);
      } else if (r.e.h) main.append(el("span", "chip", "🔑"));
      if (r.e.c) main.append(el("span", "res-c", r.e.c));
      a.append(main);
      // The icon itself (v0.0.68 item 5): custom image wins,
      // else the Lucide glyph — the same precedence as the
      // navbar (layout::icon_or_custom). The server only puts
      // validated values in the index; the checks here are the
      // same shapes again, so a stale/hand-edited index still
      // cannot turn the slot into arbitrary markup. No icon =
      // the empty slot (alignment only, aria-hidden).
      const slot = el("span", "res-icon");
      slot.setAttribute("aria-hidden", "true");
      if (r.e.ci && /^\/uploads\/[A-Za-z0-9._\/-]+\.(png|jpg|jpeg|gif|webp|ico)$/i.test(r.e.ci) && !r.e.ci.includes("..")) {
        const img = el("img", "nav-icon-img") as HTMLImageElement;
        img.src = r.e.ci;
        img.alt = "";
        slot.append(img);
      } else if (r.e.i && /^[a-z0-9-]+$/.test(r.e.i)) {
        slot.innerHTML = '<svg class="ic" aria-hidden="true"><use href="/static/icons.svg#' + r.e.i + '"/></svg>';
      }
      a.append(slot);
      li.append(a);
      // v0.0.15 — the admindash3 pencil: logged in (the input's
      // data-can-edit), hovering a result reveals a pencil on its
      // right; clicking it opens the tree editor for THAT entry
      // (app.ts EUEditNode) instead of following the link. A span,
      // not a button — the result itself is a link/button, and
      // nested buttons are invalid HTML (admindash3 did the same).
      // Only tree entries carry an `id`; user bookmarks and widget
      // rows have none and get no pencil. After the editor saves,
      // app.ts refreshes this index (EURefreshSearchIndex), so
      // the entry can be searched again under its new name at
      // once.
      if (canEdit && r.e.id) {
        li.classList.add("has-edit");
        const pencil = el("span", "res-edit");
        pencil.title = t("search.edit_entry");
        pencil.setAttribute("role", "button");
        pencil.innerHTML = '<svg class="ic" aria-hidden="true"><use href="/static/icons.svg#pencil"/></svg>';
        pencil.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const edit = (window as unknown as { EUEditNode?: (id: string, tree?: string) => void }).EUEditNode;
          if (edit) edit(r.e.id!, r.e.tr);
          current = []; filterEmpty = false; render();
        });
        li.append(pencil);
      }
      box!.append(li);
    });
    box!.hidden = false;
  }

  // admindash4: restore the last query (admindash3's pre-WASM
  // search restored the search state on load, so a Back navigation
  // or a reload did not lose what you were typing). This is a NEW
  // key, `eu_last_query` — the history keys above (`eu_freq` /
  // `eu_recent`) are deliberately UNTOUCHED, so an existing
  // browser's search history survives the upgrade byte for byte.
  // The saved query is only restored when the box starts empty;
  // clearing the box (the ✕ button) clears the saved query too.
  // v0.0.8 §d — F5 persistence for the left-mode HERO search:
  // this restore IS the persistence. The hero is inherently open
  // (a full-width input in <main>, not a collapsible pill), so
  // there is no separate open-state flag to save: after an F5 the
  // query is back in the input and `run()` below re-renders its
  // results, which is the hero's open state. No new key was added
  // for it — `eu_last_query` is the only key, and the left-hero
  // harness reloads with it set to prove the restore. (The restore
  // runs here, before the deferred app.ts bundle moves #search-wrap
  // to its live home — moving the node keeps its value and its
  // rendered results, so the restore survives the move.)
  const LAST_QUERY_KEY = "eu_last_query";
  let lastQuery = "";
  try { lastQuery = localStorage.getItem(LAST_QUERY_KEY) || ""; } catch { /* ignore */ }
  const saveQuery = (q: string) => {
    try { localStorage.setItem(LAST_QUERY_KEY, q); } catch { /* ignore */ }
  };

  // v0.0.27 §4 — the row selection is saved too (sessionStorage,
  // this tab only): a full reload re-ran run() with sel = 0, so
  // the row you had ArrowDowned to was lost even though the text
  // came back. Saved on every move() and on Enter; run() restores
  // it when the query still matches, otherwise 0.
  const SEL_KEY = "ad4_search_sel";
  const saveSel = () => {
    try { sessionStorage.setItem(SEL_KEY, JSON.stringify({ q: input.value, sel })); } catch { /* ignore */ }
  };
  const loadSel = (): number => {
    try {
      const raw = sessionStorage.getItem(SEL_KEY);
      if (!raw) return 0;
      const parsed = JSON.parse(raw) as { q?: string; sel?: number };
      if (parsed.q === input.value && typeof parsed.sel === "number") {
        return Math.min(Math.max(parsed.sel, 0), Math.max(current.length - 1, 0));
      }
    } catch { /* ignore */ }
    return 0;
  };

  //function run() { current = search(input!.value.trim()); sel = 0; render(); saveQuery(input!.value); }
function run() { closedByUser = false; current = search(input!.value.trim()); filterEmpty = !current.length && lastTotal > 0; sel = loadSel(); render(); saveQuery(input!.value); }
  function reopenIfNeeded() {
    if (closedByUser || document.querySelector("dialog[open]")) return;
    if (!input!.value.trim() || !box!.hidden) return;
    if (current.length) render();
    else run();
  }

  // v0.0.27 §4 — Back / bfcache return. Scripts do NOT re-run on a
  // bfcache restore, so the init code at the bottom of this file
  // (value from eu_last_query + run()) never runs, and the old
  // pageshow handler only called reopenIfNeeded — which re-rendered
  // the box but never focused the input or selected its text.
  // Measured in headless Chromium: after Back (pageshow
  // persisted=true) the value "prox" was back, the listbox was open
  // and the row selection was intact, but selectionStart was 4
  // (caret at the end) instead of 0..4 — F5 selected it because the
  // autofocus path runs select() after setting the value, and the
  // back-nav path never called select() at all. So on a bfcache
  // restore this does what a fresh load does: value, open box
  // (run() restores the saved row selection), focus, select-all.
  // It only runs when persisted is true — a normal load is the
  // init code's job, and focusing the search on every page load
  // would steal the keyboard from every other page.
  function restoreOnReturn() {
    if (document.querySelector("dialog[open]")) return;
    const a = document.activeElement as HTMLElement | null;
    if (a && a !== input && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; // the user is typing elsewhere
    disarmReturnSelect(); // bfcache path: this function owns the restore here, not the new-tab loop
    closedByUser = false;
    if (!input!.value && lastQuery) input!.value = lastQuery;
    if (input!.value.trim()) run();
    if (document.activeElement !== input) input!.focus();
    input!.select();
    // The top-mode pill paints collapsed first and expands on a
    // later frame; re-assert the selection after that paint, or
    // the select() above is undone by the re-layout.
    requestAnimationFrame(() => {
      if (document.activeElement === input && input!.value) input!.select();
    });
  }
  // Tab-switch return (the new-tab variant): the input KEEPS focus
  // across the switch, but the selection is lost (caret at the
  // end). Only re-select when the input is ALREADY focused and the
  // box is open — this function itself never steals focus from
  // another field. (v0.0.52: after a result activation,
  // tryReturnFocus below may focus the box first; that armed
  // path is the one exception, and it stands down whenever
  // another field holds focus.)
  // v0.0.29 §2 — the select() above alone was NOT enough: the
  // browser restores the caret to the end when the window/input
  // regains focus, and that restore runs AFTER the
  // visibilitychange / window-focus handlers, so it undid the
  // select. The Playwright tripwire
  // (tests-playwright/specs/public/search.spec.ts, "query text
  // fully selected") measured selectionStart 23 (caret at end)
  // after a new-tab return even though this function ran.
  // Re-assert on the next frame and once more shortly after, so
  // the selection survives the browser's caret restore. The guard
  // is re-checked each time: if the user has moved on (another
  // field focused, box closed), nothing is re-selected.
  function reassertSelection() {
    if (document.activeElement === input && input!.value && !box!.hidden) input!.select();
    requestAnimationFrame(() => {
      if (document.activeElement === input && input!.value && !box!.hidden) input!.select();
    });
    window.setTimeout(() => {
      if (document.activeElement === input && input!.value && !box!.hidden) input!.select();
    }, 60);
  }

  // v0.0.29 §2, second half — the event-independent backstop.
  // The probe for the tripwire above found something worse: in
  // the Playwright/headless flow, NO event fires at all around a
  // new-tab return (no window focus/blur, no visibilitychange, no
  // input focus — the input never even blurs, activeElement stays
  // the input the whole time), so reassertSelection never runs
  // there. A real desktop browser DOES fire those events, and the
  // puppeteer node harness (search-backnav.test.mjs, variant A)
  // proves the event path works — but the fix must not depend on
  // events the page cannot count on. So opening a result in a new
  // tab arms a flag, and a requestAnimationFrame loop re-asserts
  // the selection while it is armed. rAF is the right clock for
  // this: it pauses while the tab is hidden (zero cost while the
  // user is in the new tab) and resumes on the FIRST frame after
  // the return, before the test's 600ms read and before any
  // caret-restore can be observed. The loop only selects when the
  // selection is not already 0..len, and it stops the moment the
  // user interacts (any keydown / typing / mousedown in the box),
  // closes the box, or after 10 minutes.
  //
  // v0.0.52 (item 5) extends the loop with a one-shot REFOCUS.
  // The select-only backstop had a hole: a mouse click (or
  // middle-click) on a result moves focus to the result anchor,
  // so on return activeElement is the anchor, not the input, and
  // neither the loop nor reassertSelection ever focused the box
  // — the user came back to a dead keyboard with the caret
  // collapsed. Activation now also arms returnFocusArmed; while
  // it is armed, tryReturnFocus (called from the rAF tick and
  // from the window-focus / visibilitychange / pageshow handlers
  // below) focuses the box and selects the query ONCE, then
  // stands down and lets the selection loop keep its existing
  // semantics. It fires only when focus is free — body, the
  // clicked result anchor (anything inside #results), or the
  // box itself — never while another editable field holds focus,
  // never while a dialog is open, and never when the user has
  // closed the box. Focus goes first, then the selection assert
  // runs, so the two never fight. The disarm points are the
  // existing ones (typing, mousedown / keydown in the box,
  // Escape, click-outside, same-tab activation) plus the
  // one-shot consumption itself.
  let returnSelectRaf = 0;
  let returnSelectUntil = 0;
  let returnFocusArmed = false;
  function tryReturnFocus(): boolean {
    if (!returnFocusArmed) return false;
    if (Date.now() > returnSelectUntil) { returnFocusArmed = false; return false; }
    if (closedByUser || !input!.value) return false;
    if (document.querySelector("dialog[open]")) return false;
    const a = document.activeElement as HTMLElement | null;
    const focusFree = !a || a === document.body || a === document.documentElement || a === input || box!.contains(a);
    if (!focusFree) return false;
    // Follow the restore conventions: results that were open are
    // visible again (re-render the kept rows, or re-run the
    // query when there are none).
    if (box!.hidden) { if (current.length) render(); else run(); }
    if (document.activeElement !== input) input!.focus();
    if (input!.selectionStart !== 0 || input!.selectionEnd !== input!.value.length) input!.select();
    returnFocusArmed = false;
    return true;
  }
  function armReturnSelect() {
    returnSelectUntil = Date.now() + 10 * 60 * 1000;
    returnFocusArmed = true;
    if (returnSelectRaf) return;
    const tick = () => {
      returnSelectRaf = 0;
      if (Date.now() > returnSelectUntil) { returnFocusArmed = false; return; }
      if (returnFocusArmed) tryReturnFocus();
      if (document.activeElement === input && input!.value && !box!.hidden) {
        if (input!.selectionStart !== 0 || input!.selectionEnd !== input!.value.length) input!.select();
      }
      returnSelectRaf = requestAnimationFrame(tick);
    };
    returnSelectRaf = requestAnimationFrame(tick);
  }
  function disarmReturnSelect() {
    returnSelectUntil = 0;
    returnFocusArmed = false;
    if (returnSelectRaf) { cancelAnimationFrame(returnSelectRaf); returnSelectRaf = 0; }
  }


  function move(d: number) {
    if (!current.length) return;
    sel = (sel + d + current.length) % current.length;
    saveSel();
    render();
    box!.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  }

  input.addEventListener("input", run);
  // v0.0.29 §2: typing in the box, or placing the caret with the
  // mouse, means the user has taken over — stop the return-select
  // loop (armReturnSelect above). Deliberately NOT on focus: a
  // focus event is how the browser hands the box back after a tab
  // switch, and disarming there would kill the loop before it
  // could re-select.
  input.addEventListener("input", () => disarmReturnSelect());
  input.addEventListener("mousedown", () => disarmReturnSelect());
  // Re-entering the box re-runs the search and re-shows the
  // results — the admindash3 behaviour (it matches what an F5
  // shows from the restored query, without the F5). v0.0.15 did
  // this only in the Administrative scope; v0.0.16 makes it the
  // rule for EVERY scope and viewer, logged in or out.
  input.addEventListener("focus", () => run());
  input.addEventListener("click", () => { if (input.value && box!.hidden) run(); });
  input.addEventListener("keydown", (ev) => {
    // v0.0.29 §2: any key in the box means the user has taken
    // over — stop the return-select loop. This runs before the
    // Enter branch below, so Enter can still arm the loop after
    // it (disarm-then-arm in the same event).
    disarmReturnSelect();
    // v0.0.52 (item 4): in the SEARCHBOX, `\` / ¥ toggles the
    // login modal (or the account menu, when logged in) at ANY
    // point while typing — mid-query included — and the character
    // never enters the query; the query text and the
    // caret/selection are left exactly as they were. This
    // supersedes the v3.1 §2 / v0.0.15 / v0.0.29 "first
    // character" rule for this box only: every other field keeps
    // the caret-0 rule in app.ts's global handler, which this
    // handler still shields by consuming the event
    // (preventDefault + stopPropagation), so the two can never
    // double-fire.
    //
    // The exact trigger: no Ctrl/Meta/Alt held (Ctrl+\ is a
    // shortcut, not the toggle), not IME-composing (isComposing
    // or keyCode 229 — a composing press belongs to the IME),
    // and the key produced is `\` or ¥ — or the physical key is
    // the JIS ¥ key (code IntlYen) producing something other
    // than "|". The code fallback exists for JIS layouts where
    // e.key may differ for that key; code Backslash alone never
    // triggers, because Shift+\ on a US keyboard (and Shift+¥ on
    // a JIS Mac) types "|" — a legitimate search character that
    // must still type. Only the produced character counts, plus
    // the IntlYen fallback.
    const slashToggle = !ev.ctrlKey && !ev.metaKey && !ev.altKey
      && !ev.isComposing && ev.keyCode !== 229
      && (ev.key === "\\" || ev.key === "¥" || (ev.code === "IntlYen" && ev.key !== "|"));
    if (slashToggle) {
      ev.preventDefault();
      ev.stopPropagation();
      const toggle = (window as unknown as { EUToggleLogin?: () => void }).EUToggleLogin;
      if (toggle) toggle();
      return;
    }
    if (ev.key === "ArrowDown") { ev.preventDefault(); move(1); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); move(-1); }
    else if (ev.key === "Escape") {
      // v3.5 §6: Escape ONLY closes the list. The text stays, and
      // focus stays in the box (the old code cleared the input and
      // blurred it — clearing is the ✕ button's job, not Escape's).
      // preventDefault() is REQUIRED, not cosmetic: Chromium clears
      // an <input type="search"> natively on Escape (keydown default
      // action), so without it the text would be wiped even though
      // this handler never touches input.value. Verified in headless
      // Chromium: without preventDefault the text was gone after Esc.
      ev.preventDefault();
      closedByUser = true;
      current = []; filterEmpty = false; render();
    }
    else if (ev.key === "Enter") {
      const r = current[sel];
      if (!r) return;
      saveSel();
      ev.preventDefault();
      closedByUser = false;
      if (r.e.nj) {
        const launch = (window as unknown as { EULaunchNavJs?: (id: string) => void }).EULaunchNavJs;
        if (launch) launch(r.e.nj);
        else box!.querySelector<HTMLElement>("[data-navjs-id]")?.click();
        return;
      }
      if (r.e.wg) {
        // Launch the widget (defined in app.ts); fall back to a click
        // on the rendered button if app.js has not loaded yet.
        const launch = (window as unknown as { EUlaunchWidget?: (id: string) => void }).EUlaunchWidget;
        if (launch) launch(r.e.wg);
        else box!.querySelector<HTMLElement>("[data-widget-id]")?.click();
        return;
      }
      if (r.e.u) bump(r.e.u);
      // v3.5 §5: Enter opens the result the same way a click does —
      // a new tab by default (only an explicit `w: 0` stays put).
      // v0.0.29 §2: a new-tab open arms the return-select backstop
      // (armReturnSelect above) so the query is fully selected
      // when the user comes back to this tab; a same-tab
      // navigation is the bfcache path instead (restoreOnReturn).
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || r.e.w !== 0) {
        window.open(r.e.u!, "_blank", "noopener");
        armReturnSelect();
      } else {
        disarmReturnSelect();
        location.assign(r.e.u!);
      }
    }
  });
  // count clicks (incl. middle click) for the "frequently used" list
  // v0.0.29 §2: a click that opens a result in a new tab arms the
  // return-select backstop, exactly like Enter does above — a
  // middle-click (auxclick button 1) always opens a new tab, a
  // plain click does when the anchor carries target=_blank or a
  // modifier key is held. The pencil click stops propagation, so
  // it never arms (it opens the editor, not a tab).
  // v0.0.52: arming now also arms the one-shot refocus
  // (tryReturnFocus) — the click moved focus to the anchor, so
  // the return must focus the box again, not just re-select. A
  // same-tab click disarms instead: the page navigates, and the
  // bfcache restore (restoreOnReturn) owns that return.
  box.addEventListener("click", (ev) => { const a = (ev.target as HTMLElement).closest("a"); if (a) { bump(a.getAttribute("href") || ""); if ((a as HTMLAnchorElement).target === "_blank" || ev.ctrlKey || ev.metaKey || ev.shiftKey) armReturnSelect(); else disarmReturnSelect(); } });
  box.addEventListener("auxclick", (ev) => { const a = (ev.target as HTMLElement).closest("a"); if (a) { bump(a.getAttribute("href") || ""); if (ev.button === 1) armReturnSelect(); } });

  // v3.5 §6 — close behaviour, every case:
  //   * click outside the search box / list -> list closes, text stays.
  //     (A click on a result still navigates — the anchor does that;
  //     this listener only fires for clicks outside both elements.)
  //   * mouse-out of the list alone does NOT close it: no mouseleave
  //     handler exists on purpose — the user asked for Escape /
  //     click-outside only.
//  document.addEventListener("click", (ev) => {
//    const t = ev.target as HTMLElement | null;
//    if (!t) return;
//    if (input.contains(t) || box.contains(t)) return;
//    if (!box.hidden) { current = []; render(); }
//  });


document.addEventListener("click", (ev) => {
    const t = ev.target as HTMLElement | null;
    if (!t) return;
    // A click whose target was re-rendered away by its own
    // handler (the filter pills) is not an outside click.
    if (!t.isConnected) return;
    if (input.contains(t) || box.contains(t)) return;
    if (!box.hidden) { closedByUser = true; current = []; filterEmpty = false; render(); disarmReturnSelect(); }
  });

  // v0.0.52: tryReturnFocus runs FIRST on every return signal —
  // it focuses the box (when a result activation armed it and
  // focus is free), then reopenIfNeeded / reassertSelection
  // re-assert the open box and the selection against the
  // browser's caret restore. The rAF tick in armReturnSelect
  // covers the flows where none of these events fire.
  window.addEventListener("focus", () => { tryReturnFocus(); reopenIfNeeded(); reassertSelection(); });
  window.addEventListener("pageshow", (ev) => {
    // pageshow fires on the initial load too (persisted=false) —
    // that is the init code's job; only a bfcache restore
    // (persisted=true) needs the full focus + select-all restore.
    if ((ev as PageTransitionEvent).persisted) restoreOnReturn();
    else { tryReturnFocus(); reopenIfNeeded(); }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { tryReturnFocus(); reopenIfNeeded(); reassertSelection(); }
  });


  // The ✕ clear button (the native clear button of `input
  // type="search"`, pages.rs) fires a `search` event when clicked.
  // Before this fix its `input` event re-ran the search with an
  // empty query, which re-opened the list with the "frequently
  // used" entries — so the list stayed open after clearing. Now the
  // `search` event closes the list as well: text cleared AND list
  // closed. (Typing to delete everything by hand fires `input`
  // only, and still shows the frequently-used list — that is the
  // intended empty-query behaviour, unchanged.)
  input.addEventListener("search", () => {
    if (!input.value) { current = []; filterEmpty = false; render(); saveQuery(""); }
  });

  // Search shortcuts — and ONLY these. The old code also focused the
  // search box on *any* printable key ("type anywhere"). That stole
  // every other shortcut: pressing "\" (login dialog, see app.ts),
  // "?" (help) or "t" (theme) just typed into search instead, and
  // the key itself was then lost. (Manage used to have an "m"
  // shortcut too; v3.5 §0 made it a plain top-bar link, so there is
  // no "m" shortcut any more.) So now:
  //   "/" or Ctrl+K  -> focus search
  //   everything else -> leave alone (app.ts owns the other shortcuts)
  // Shortcuts never fire while typing in a field, while a dialog is
  // open, or with Ctrl/Cmd/Alt held (except Ctrl+K above).
  document.addEventListener("keydown", (ev) => {
    const a = document.activeElement as HTMLElement | null;
    if (a && (a === input || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    if (document.querySelector("dialog[open]")) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") { ev.preventDefault(); input.focus(); input.select(); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === "/") { ev.preventDefault(); input.focus(); return; }
  });

  // v0.0.20: logged-in scope toggle — persists in sessionStorage so
  // a refresh keeps the choice for this tab, and re-fetches the
  // index from /api/search-index?scope=… without a full reload.
  const SCOPE_KEY = "ad4_search_scope";
  const scopeToggle = document.querySelector<HTMLDetailsElement>(".search-scope-toggle");
  const applyScopeLabel = (scope: string) => {
    if (!scopeToggle) return;
    scopeToggle.dataset.scope = scope;
    const summary = scopeToggle.querySelector("summary");
    const labels: Record<string, string> = {
      bookmarks: t("search.scope_public"),
      administrative: t("search.scope_administrative"),
      both: t("search.scope_everything"),
    };
    if (summary) {
      // Keep the icon; replace the text node after it.
      const icon = summary.querySelector(".ic, svg, .material-symbols-rounded");
      summary.textContent = "";
      if (icon) summary.appendChild(icon);
      summary.appendChild(document.createTextNode(" " + (labels[scope] || scope)));
    }
    scopeToggle.querySelectorAll<HTMLElement>(".search-scope-option").forEach((btn) => {
      btn.setAttribute("aria-current", btn.dataset.scope === scope ? "true" : "false");
    });
    input.dataset.searchScope = scope;
  };
  const loadScopeIndex = async (scope: string) => {
    try {
      const r = await fetch("/api/search-index?scope=" + encodeURIComponent(scope), {
        headers: { Accept: "application/json" },
      });
      if (!r.ok) return;
      const data = await r.json();
      if (Array.isArray(data)) {
        entries = data as Entry[];
        rows = buildRows(entries);
      }
    } catch { /* keep current index */ }
  };
  if (scopeToggle) {
    const saved = sessionStorage.getItem(SCOPE_KEY);
    if (saved && /^(bookmarks|administrative|both)$/.test(saved)) {
      applyScopeLabel(saved);
      loadScopeIndex(saved);
    } else {
      applyScopeLabel(input.dataset.searchScope || "bookmarks");
    }
    scopeToggle.addEventListener("click", (ev) => {
      const btn = (ev.target as HTMLElement | null)?.closest?.(".search-scope-option") as HTMLElement | null;
      if (!btn || !btn.dataset.scope) return;
      ev.preventDefault();
      const scope = btn.dataset.scope;
      sessionStorage.setItem(SCOPE_KEY, scope);
      applyScopeLabel(scope);
      scopeToggle.open = false;
      loadScopeIndex(scope).then(() => { if (input.value) run(); });
    });
  }

  // Page restored with text already typed (before this script ran / after Back)
  // — or with a saved query from the last visit (admindash3 behaviour).
  if (input.value) run();
  else if (lastQuery) { input.value = lastQuery; run(); }
})();








