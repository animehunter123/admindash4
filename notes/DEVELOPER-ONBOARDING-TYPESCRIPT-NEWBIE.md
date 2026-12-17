
# Developer Onboarding — TypeScript Frontend (for frontend newbies)

admindash4 has **no frontend framework**. The server renders HTML
(Maud, on the Rust side); TypeScript adds behavior: htmx swaps,
modals, drag-and-drop, search, and one rich-text editor (TipTap).
If you know a little JavaScript, this guide plus the source
comments will get you contributing.

## 1. Layout

```
frontend/
  build.mjs           the whole build: esbuild bundles + asset copies
  package.json        scripts: build / watch / typecheck / test:playwright
  tsconfig.json
  src/
    app.ts            the shell bundle — every page loads it (6,690 lines;
                      read it in slices, not end to end)
    search.ts         the search box + results (its own bundle, inlined)
    editor.ts         the shared TipTap rich-text editor + submit gate
    highlight.ts icons.ts
    apps/
      kanban.ts copypasta.ts remoteshell.ts dnsdhcp.ts
    pages/
      manage.ts       Manage-page behaviour
    styles/
      app.css panels.css kanban.css pages.css
  static/             vendored assets (Lucide sprite icons.svg, favicons)
  dist/               build output — served as /static, never edit by hand
  tests/              Node harnesses (.test.mjs): jsdom suites + real-browser suites
  tests-playwright/   Playwright specs
```

## 2. The build (`frontend/build.mjs`)

```bash
cd frontend
npm install          # once
npm run build        # → dist/
npm run watch        # rebuild on change (dev.sh runs this for you)
npm run typecheck    # tsc --noEmit
```

`build.mjs` is short — read it whole. What it does:

- Copies `node_modules/htmx.org/dist/htmx.min.js` to `dist/` and
  `frontend/static/` into `dist/` (the backend serves `dist/` as
  `/static`).
- Bundles with **esbuild**: `bundle: true, minify: true,
  target: "es2019", format: "iife"`. Entry points are named
  bundles: `search`, `app`, `editor`, `kanban`, `copypasta`,
  `remoteshell`, `dnsdhcp`, `manage` (JS) and `app`, `panels`,
  `kanban`, `pages` (CSS).
- Reads `../VERSION` and defines `EU_VERSION` for the bundles
  (the footer/version display). VERSION is the single source of
  truth for the version string.
- The backend **inlines** `dist/app.css` + the search bundle into
  the first HTML response; with `DEV=1` it re-reads them per
  request, which is why dev.sh + watch feels like hot reload.

So: **one bundle per app**, loaded only by that app's pages, plus
the `app` bundle everywhere. Adding a page's script means adding an
entry point here *and* loading it from the page (see
WEBAPP-AS-A-PAGE.md).

## 3. `app.ts` — the shell bundle

`app.ts` is the shared behavior layer. The important idea for a
newcomer: it publishes a small set of **globals on `window`** that
server-rendered HTML and the other bundles call. They are declared
in a TypeScript interface at the top of `app.ts` — read that block
first; it is the contract.

| Global | What it does |
|---|---|
| `EUConfirm(title, message, okLabel?, cancelLabel?) → Promise<boolean>` | The one confirm modal. `await` it; resolves `false` on cancel/close. Used for delete confirms, drag-drop confirms ("Put 'X' above 'Y'?"), reset double-confirms, undo-of-add/drag confirms. |
| `EURequestClose` | Ask the open modal to close (honors unsaved-changes guards). |
| `Ad4Toast` / `window.Ad4Toast(...)` | The one toast function; older per-app toasts were merged into it. |
| `Ad4Undo` — `{ show, fromResponse, windowMs }` | The undo toast (20 s window). `fromResponse` reads the `x-ad4-undo-token` / `x-ad4-undo-label` headers a delete handler returned. See MEMORY.md §5. |
| `Ad4ConfirmDelete` | Delete-with-protection flow built on EUConfirm. |
| `EUEditNode(id, tree?)` | Opens the tree-node editor for a node — called by the pencil on a search result. |
| `EURefreshSearchIndex()` | Defined in `search.ts`: re-fetches `/api/search-index` and re-runs the open query after an edit. |
| `EUToggleLogin` | Opens/closes the login modal (the `\` shortcut). |
| `Ad4Drag`, `Ad4FlashChanged`, `Ad4TagAutocomplete` | Shared drag helpers, "saved" flash, tag autocomplete inputs. |

Rules that keep this sane:

- **Never invent a second modal/toast.** If you need a confirm,
  `await window.EUConfirm(...)`. If `EUConfirm` is missing (bundle
  half-loaded), existing code treats that as "not confirmed" —
  fail closed for destructive actions.
- Server HTML calls these globals from inline `hx-on--confirm`
  handlers and small inline scripts; keep the names and signatures
  stable, other bundles and jsdom tests depend on them.

## 4. htmx patterns

htmx is loaded as `/static/htmx.min.js` (deferred, before `app`).
The server returns **HTML fragments**, and htmx swaps them:

```html
<!-- rendered by a Rust handler -->
<button hx-post="/bookmarks/abc123/pin"
        hx-target="#user-bookmarks"
        hx-swap="outerHTML">Pin</button>
```

Patterns you will meet:

- **Fragment endpoints** return a re-rendered section (a panel, the
  bookmarks list) and the swap replaces the old one in place.
- **Modals:** a GET returns the form fragment into `#modal-body`;
  `app.ts`'s `htmx:afterSwap` handler shows the modal, wires
  autofocus (native `autofocus` does not fire on swapped-in HTML),
  tag autocomplete, and the unsaved-changes guard.
- **Forms are real forms.** Most mutations are
  `application/x-www-form-urlencoded` posts to `Form<T>` handlers.
  If you `fetch` one yourself, send a `URLSearchParams` body (or
  `FormData` converted to one) — posting JSON to a form handler is
  the classic **415** bug (see RUNBOOK.md). The board/manage code
  has regression comments about exactly this; copy its shape.
- **Headers carry side-channels:** delete responses carry the undo
  token in response headers, which `Ad4Undo.fromResponse` reads —
  this only works because the requests go through htmx/`fetch`
  wrappers that look for them.

## 5. Per-app bundles

- `apps/kanban.ts` — board tabs, card/column drag, editor glue.
- `apps/copypasta.ts` — CopyPasta list, copy glow, SSE live updates
  (it subscribes to `/api/copypasta/events`; the server publishes on
  a broadcast channel in `events.rs` after each mutation).
- `apps/remoteshell.ts` — run forms, job polling, the SSH/WinRM mode
  switch (a browser preference in `localStorage` under
  `admindash4.remoteshell.mode`).
- `apps/dnsdhcp.ts` — cleaner steps UI; its `STEP_PREREQS` table
  **must agree** with `step_missing_prereqs` in the Rust module —
  the server refuses a run whose prerequisites are missing, so a
  drifted table means a button that lies.
- `pages/manage.ts` — Manage page: section nav, drag reorder of
  Page & sections rows, reset double-modals are wired with
  `app.ts`.

## 6. The editor and its submit gate

`editor.ts` wraps TipTap. One hard-won rule lives there: the
**submit gate**. Pasting an image starts an async upload; pressing
Enter immediately used to save before the upload finished and lose
the image. A capture-phase submit listener now re-syncs the hidden
`html` field from the live editor and *holds* the submit until
in-flight uploads settle. If you touch editor save paths, keep the
gate — there is a regression suite (`v015-editor.test.mjs`).

## 7. CSS

Four plain CSS bundles (`styles/*.css`), no preprocessor. Theming
is CSS variables + a `data-theme` attribute; themes are validated
server-side too (`prefs::valid_theme`). The shell supports a left
sidebar and a top navbar (`body.nav-top`) — several bugs in the
project's history were "the handler queried the sidebar's copy of a
menu while in top mode", so when you select shell elements, scope
the selector to the active nav mode.

## 8. Tests — how they run

Two harness families live in `frontend/tests/` (111 suites at the
v0.0.37 delivery):

- **jsdom suites** — load the built bundle into jsdom with a fake
  DOM and assert behavior (shortcuts, search scoring, modal flows).
  Fast, no server.
- **Real-browser suites** — spawn the real server binary on a port
  plus headless Chromium (puppeteer) and drive the actual page
  (drag-and-drop, cleaner end-to-end with the fake WinRM executor).
  Many pick **random** ports; the older fixed-port suites
  (9995–9999) can test a *zombie server* left by a crashed run —
  see RUNBOOK.md before trusting a weird failure.

```bash
node frontend/tests/v015-editor.test.mjs    # one suite: just run it with node
npm --prefix frontend run test:playwright   # Playwright specs in tests-playwright/
cd frontend && npm run typecheck            # types must stay clean
```

Every suite is a standalone `.mjs` file whose header comment says
what it guards and how to run it — read the header before changing
one. Backend tests: `cd backend && cargo test`.

A suite failing identically on the *unmodified* tree is harness
drift, not your regression — check with `git stash` / a pristine
checkout before "fixing" the app to match a broken harness, and
never weaken an assertion to make a suite pass.

## 9. Your first change (suggested)

1. `npm run build && npm run typecheck` on the clean tree.
2. Change a label in `search.ts`, rebuild via watch under
   `./dev.sh`, see it live.
3. Run the search-related jsdom suites (`*search*.test.mjs`).
4. Then read one whole app bundle end to end — `dnsdhcp.ts` is the
   smallest complete example of talking to a JSON API.

## Where to look in the code

| Topic | File |
|---|---|
| Build, bundles, EU_VERSION | `frontend/build.mjs` |
| Globals contract | top of `frontend/src/app.ts` |
| Confirm / toast / undo implementations | `frontend/src/app.ts` (`confirmDialog`, `toast`, `showUndoToast`) |
| Search UI + index refresh | `frontend/src/search.ts` |
| Editor + submit gate | `frontend/src/editor.ts` |
| A JSON-API app bundle | `frontend/src/apps/dnsdhcp.ts` |
| Manage behavior | `frontend/src/pages/manage.ts` |
| Test conventions | any `frontend/tests/*.test.mjs` header comment |


