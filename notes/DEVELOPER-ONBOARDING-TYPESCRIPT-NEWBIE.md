# Developer Onboarding — TypeScript Newbie

You are learning TypeScript. This guide explains the frontend in plain
terms. The backend guide is
[DEVELOPER-ONBOARDING-RUST-NEWBIE.md](DEVELOPER-ONBOARDING-RUST-NEWBIE.md);
the hands-on version of this guide is
[exercises/README.md](exercises/README.md) (Track B: TypeScript
from zero, ending with a page that talks to a JSON API).

## 0. What the frontend is

TypeScript files in `frontend/src/`, bundled by **esbuild**
(`frontend/build.mjs`) into `frontend/dist/`. The backend serves
`dist/` as `/static` and **inlines** `dist/app.css` +
`dist/search.js` into the first HTML response — that is why the
first paint is fast: no extra round-trips for the critical CSS/JS.

- Build: `npm run build` in `frontend/` (needs `node_modules`;
  run `npm install` once, while online).
- Typecheck: `npm run typecheck` (`tsc --noEmit`).
- Watch mode: `node build.mjs --watch`.
- Node 20+ is required (see `dev.sh`).

There is no framework on the frontend. It is TypeScript + DOM
APIs + **htmx** (bundled from `node_modules/htmx.org`) for
server-driven fragments. If you know HTML, you can read this code.

## 1. The files (frontend/src/)

| File | Owns |
| --- | --- |
| `app.ts` | The big one: nav behaviour, board view, widget workbench, modal drag/resize, `checkTopNavFit`, `autofocusHomeSearch`, flyouts |
| `search.ts` | Instant search: the index, ranking, history (`eu_freq` / `eu_recent` / `eu_last_query`), the listbox, scope toggle |
| `editor.ts` | The rich-text editor (Tiptap): paste, upload, the submit gate (`installSubmitGate`, `pendingUploads`) |
| `apps/kanban.ts` | Kanban board dragging (whole card is the handle, v0.0.30) + cards (rich-text Contents via the shared Tiptap island, colour picker, column edit/clone) |
| `highlight.ts` | Search-term highlighting |
| `icons.ts` | The Lucide icon sprite (`frontend/static/icons.svg`, checked by `scripts/check-icons.sh`) |
| `apps/copypasta.ts` | CopyPasta page: cards, live updates (SSE), keys, open-in-new-tab URL resolution, copy flash, protected-delete second confirm |
| `apps/remoteshell.ts` | RemoteShell wizard page (Ctrl+Enter confirm, script gating, v0.0.30) |
| `apps/dnsdhcp.ts` | DNS/DHCP Cleaner page (v0.0.28): step runs + job polling, dry-run/confirm flow, filters, mark-reviewed, Settings form; draft-credential test + persistent error banner + backup before/after (v0.0.30) |
| `pages/manage.ts` | Manage page: `submitManageForm`, search filter, floating Save/Revert bar |
| `styles/` | `app.css`, `panels.css`, `kanban.css`, `pages.css` |

## 2. How search works (the most important frontend code)

1. The server builds a search index (both trees + apps) and
   serves it at `GET /api/search-index`.
2. `search.ts` fetches it once, then searches **locally** on
   every keystroke — no server round-trip per keypress, which is
   why it feels instant.
3. Results render in a listbox under the box; ↑/↓ move, Enter
   opens the selected result in a new tab, Esc closes.
4. History lives in localStorage: `eu_freq` (how often a URL
   was opened), `eu_recent` (when it was last opened),
   `eu_last_query` (the query to restore on reload). **Never
   rename these keys.**
5. Scope: the box searches Bookmarks, Administrative, or Both
   depending on `site.search_scope_*` and the in-box toggle.
   When the scope is Administrative the box turns red.
6. After an edit, the frontend re-fetches the index
   (`EURefreshSearchIndex`) so search never goes stale.

## 3. How htmx fits in

Most buttons that change the page are plain htmx attributes in
the server-rendered HTML: `hx-get` / `hx-post` to fetch a
fragment, `hx-target` to say where it goes, `hx-swap` to say how.
The TypeScript mostly handles what htmx cannot: search, drag
and drop, modals, keyboard shortcuts, the editor. When you add
a feature, prefer an htmx attribute over a hand-written
`fetch()` — it is less code and the server stays in charge of
the markup.

## 4. How a page's JS gets loaded

`build.mjs` bundles each entry point (`search`, `app`,
`editor`, `kanban`, `copypasta`, `remoteshell`, `dnsdhcp`, `manage`) into
`dist/`. The shell (`backend/src/layout.rs`) includes the right
bundles per page. Static files in `frontend/static/` (icons,
`favicon.ico`, `apple-touch-icon.png`) are copied into `dist/`
by the build and served as `/static/*`.

## 5. Keyboard shortcuts (frontend side)

`app.ts` owns the global key handling. Rules that have bitten
before:

- Keys are case-sensitive: `G` means Shift+G.
- Page-local keys win on their own page (CopyPasta: `c` copy,
  `n` new, `d` delete-all).
- `/` focuses search; `?` opens the shortcuts help; `T` …
  (the full table is in Manage → Keyboard shortcuts, and the
  registry is server-side in `SiteConfig.shortcuts`).

## 6. How to change something safely

1. Find the owner with the grep map in the top-level README.
2. Read the function before touching it; check whether the same
   behaviour lives in `app.ts` AND a page script.
3. Change one thing; run `npm run typecheck` and `npm run build`.
4. Test in a real browser — headless checks miss hover, focus
   and drag. The browser test harness lives in `frontend/tests/`
   (run with node; see the test files for the command).
5. If you touched search, check: cold load (no flash), `/`
   focuses, F5 restores the query + results, Esc clears.
6. If you touched a delete path, check the Undo toast appears
   and restores the item (harness `undo-sweep.test.mjs`).

## Undo (v0.0.30)

One shared mechanism: every delete returns an undo token
(`X-Ad4-Undo-Token` header, `?undo=` on redirects, or a JSON
field) and `app.ts` `Ad4Undo` shows one toast with an Undo
button for 20 s. A new delete surface only has to get its token
to that toast — do not build a second undo system. The server
keeps the deleted item whole in `data/trash.json`
(`backend/src/trash.rs`); `POST /api/undo/{token}` puts it
back at its original index.

## Ctrl+Enter vs the editor (v0.0.30 — a trap)

ProseMirror (Tiptap) binds Mod-Enter to `setHardBreak`, which
replaces the current selection with a hard break. A
bubble-phase `document` keydown handler for Ctrl+Enter runs
*after* the editor has already eaten the key — with Ctrl+A
then Ctrl+Enter the whole document became `<p><br></p>` before
the save ran. The fix, in both the board composer (`app.ts`)
and the kanban editor (`apps/kanban.ts`): a **capture-phase**
listener that `stopPropagation()`s, so the key never reaches
the editor keymap. If you add a Ctrl+Enter handler anywhere a
Tiptap editor lives, make it capture-phase.

## `[hidden]` vs author `display` rules (v0.0.31 — a trap)

The browser's built-in `[hidden] { display: none }` lives in
the UA stylesheet — the lowest-priority origin — so **any**
author rule that sets `display` on the same element beats it.
That bit this codebase twice: v0.0.30, where `.stack label
{display:flex}` beat `[hidden]` on the RemoteShell script
wrap, and v0.0.31, where `.kanban-form label input
{display:block}` (a *descendant* selector) beat `[hidden]`
on the Tiptap editor's two hidden file pickers nested inside
the Contents label — two "Choose File" rows appeared in the
kanban New-card modal. The fixes, in order of preference:
(1) narrow the offending selector (direct child `>` instead
of descendant, so it stops at the component boundary);
(2) reinforce the specific case (`.tt-bar input[hidden]
{ display: none; }`, following the `pages.css:327`
precedent). If you hide something with `hidden`, grep for
author `display` rules that can reach it.

## Assert visibility, not just the class (v0.0.31 — a lesson)

The v0.0.30 CopyPasta copy flash "worked" — the class was
added, the animation ran — but in real use nobody could see
it: a 14% accent tint fading with `ease-out` measured only
~31 (dark theme) from an unflashed card on a scale where
under ~20 is invisible, and the old harness asserted the
class, never the colour. The v0.0.31 harness
(`copypasta-copy-flash-visible.test.mjs`) measures the
computed background colour of the flashed card against an
unflashed one in both themes. Rule for any visual effect:
assert the rendered result (computed style, pixels), not
the mechanism (the class name).

### v0.0.32 — and then the user still could not see it

The v0.0.31 fix measured the tint and never questioned the
colour, the duration, or the reduced-motion skip — and Lock
reported toast-only a third time. Two more causes: the blue
tint read as "selected" and had faded to ~9 units by ~2 s
(by the time he looked away from the toast), and under
`prefers-reduced-motion: reduce` the code added NO class at
all — the one path that produces exactly "toast, no glow".
The v0.0.32 glow is green (`#22c55e`), 5 seconds, an outer
box-shadow ring + halo (never the border, so the gold
favourite styling is untouched), and it shows even with
reduced motion on — the glow lives on the class's static
styles and the animation only fades opacity, so
`animation: none` leaves a static green glow until the JS
timer removes it. Lesson: when a user reports the same
symptom three times, reproduce THEIR exact flow
(create-then-press-`c`, nothing selected) and question every
assumption the previous fix made, including the ones it
measured. The harness is now
`copypasta-copy-glow.test.mjs` (it asserts the computed
green box-shadow, not the class).

### v0.0.33 — the same glow, 1 second

Lock liked the green glow and asked for it shorter: 1 second
instead of 5. One constant (`CP_COPY_FLASH_MS` in
`frontend/src/apps/copypasta.ts`) drives both the JS timer
and the CSS animation duration, so the two can never drift
apart again. The harness was renamed
`copypasta-copy-glow-1s.test.mjs` and asserts the new timing
(present at ~0.5 s, gone at ~1.2 s, green, both themes,
reduced-motion). Same lesson as the spinner in this round:
when a duration or an animation is the thing the user
reports, assert the rendered timing, not the mechanism.

### v0.0.34 — new-note focus, page searches, one tag autocomplete

- **New note focuses Contents, not Title.** The v0.0.33
  autofocus sweep set CopyPasta New Item → Title, but the
  point of a new note is typing free text, so v0.0.34
  overrides it for that one modal: `#cp-new-content`
  (`copypasta-new-note-focus.test.mjs`, 5/5). File rename
  still focuses Title. Lesson: the "first field" rule has
  one deliberate exception — when the modal's whole point is
  a body of text, focus the body.
- **Page searches do not steal `/`.** Kanban
  (`#kb-search`), Widgets (`#ad4-widget-search`) and
  CopyPasta (`#cp-search-btn` + `#cp-search-wrap`) each have
  their own filter; `/` stays the global search everywhere.
  Enter jumps to the first match (scroll + highlight + open);
  Esc clears.
- **Tag autocomplete is one helper.**
  `window.Ad4TagAutocomplete.attach` (`frontend/src/app.ts`)
  is reused on every tag field — RemoteShell, Kanban, Manage,
  My Bookmarks, ButtonBoard — instead of a variant per page
  (`tag-autocomplete.test.mjs`, 28/28). If you add a tag
  field, wire this helper; do not write a new dropdown.

### v0.0.35 — popover search, toggle filter, opt-in AD account

- **A search that lives in a subnav is a popover, not a
  row.** v0.0.34 put CopyPasta's `#cp-search-wrap` inside
  the flex subnav with `display: flex; flex: 1 1 100%` —
  and author `display` beats the UA `[hidden]`, so the
  "closed" search was still a visible second row from
  first paint. v0.0.35 moves the wrap into the button's
  `.cp-nav-group` as an absolutely-positioned panel, and
  adds a `#cp-search-wrap[hidden] { display: none; }`
  reinforcement. Lesson: never put a full-width element
  inside a flex subnav; overlay it. And never trust
  `[hidden]` against an author `display` rule — reinforce
  it. (`copypasta-subnav-one-row.test.mjs`, 20/20.)
- **Options on the shared helper, not a fork.** The
  RemoteShell tag filter needed toggle + Enter-close-scroll,
  but the helper serves entry fields too — so v0.0.35
  adds opt-in `opts.toggle` / `opts.onEnter` to
  `attachTagAutocomplete` and wires them only at the
  filter. If a new behaviour belongs to one use, add an
  option; do not copy the helper.
  (`remoteshell-tag-toggle.test.mjs`, 19/19.)
- **A default is two places, not one.** The cleaner AD
  account default lived in `DnsDhcpCreds::default` AND
  in the literal the v16→v17 step inserts for a fresh
  section — changing only the first left fresh boots
  checked. When a default is also a migration literal,
  change both, and say so. Stored values are never
  rewritten: only the default for absent data changed.
  (`cleaner-ad-account-default.test.mjs`, 19/19.)

### v0.0.36 — disabled inputs swallow clicks, toggles stick, flexbox specificity

- **A disabled checkbox fires no click event — work around
  it, don't fight it.** Clicking a disabled checkbox in
  Chrome fires nothing: no click on the input, no retarget
  to the label. The v0.0.36 greyed-cleaner toast works
  because the CSS gives the disabled input
  `pointer-events: none`, so the click lands on the parent
  label and bubbles to a delegated handler, which reads the
  live form state (master ticked-but-unsaved vs off) and
  toasts the right sentence. Lesson: when an element cannot
  receive events, move the hit-testing, not the handler.
  (`manage-greyed-toast.test.mjs`, 10/10.)
- **Toggles stick per browser — the localStorage pattern.**
  Every view control (board single-line / per-page / sort,
  Widgets + Kanban searches, RemoteShell tag filter,
  CopyPasta kind filter) saves to a namespaced localStorage
  key on change and restores on load, controls first, then
  the list. The precedence rule: logged in → the server
  value wins (the restore skips logged-in users); anonymous
  → localStorage wins. Clearing clears the save (Esc on a
  search box removes its key). See
  `notes/WEBAPP-AS-A-PAGE.md` "LocalStorage toggle pattern"
  and (`localstorage-toggles.test.mjs`, 22/22.)
- **Flexbox: two `margin-left: auto` share the free space.**
  The Bookmarks top-level pencil sat centred because the
  pencil AND the chevron both had `margin-left: auto` in one
  flex row — each took half the gap. The rule meant to fix it
  lost on specificity: (0,3,0) vs (0,3,1) — the chevron's rule
  had one more selector, the `summary` element. Prefixing the
  fix with the same path made it (0,4,1) and it won. Lesson:
  count the specificity (classes, then elements) before
  assuming a rule applies, and remember `auto` margins split
  free space equally. (`navbar-pencil-align.test.mjs`, 21/21.)

## 7. Common TypeScript ideas in this codebase (with exercises)

- **Types** — `string`, `number`, `boolean`, arrays, objects,
  `| null`, `| undefined`. (Exercises B01–B04.)
- **DOM** — `querySelector`, `addEventListener`, building
  elements, `classList`. (B06–B08.)
- **Events** — clicks, keys, input; `preventDefault` when the
  browser would do something else. (B08–B09.)
- **`fetch` + JSON** — `await fetch(...)`, `.json()`, POST with
  a body. (B12–B14.)
- **localStorage** — `getItem` / `setItem`, JSON in and out.
  (B15.)
- **A page that talks to an API** — the final Track B project.
  (B21–B24.)
