
# admindash4 v0.0.44

Six fixes and three overhauls on top of v0.0.43. Schema unchanged (v26).
Cargo tests: 290 passed. Frontend: build + `tsc --noEmit` clean.

## Fix 1 — Top mode: trigger action buttons live in a strip BELOW the trigger

The v0.0.43 fit-icons stage still reserved in-flow slots for the tree
triggers' pencil/clone/+ buttons — a row of blank gaps that pushed
content and produced a horizontal scrollbar on the logged-in topbar.

Now, in top mode, a trigger's action buttons render in a small strip
that appears **directly below** the hovered/focused trigger
(`position: fixed`, portaled to `<body>` while open, flyout styling,
above the page content). At rest a trigger is exactly
icon + label + chevron — no reserved space in **any** fit stage; the
fit-icons in-flow fallback is abolished (icon-stage triggers get the
same below-strip, anchored to the small trigger). Flyout rows keep
the v0.0.43 right-edge overlay. Left mode is untouched.

Verified in Chromium at 1920 and 1366: topbar `scrollWidth ==
clientWidth` at rest in every stage, hovering a trigger shows the
strip at/below the trigger's bottom edge, and no neighbor moves.
Navbar drag still works in all stages (the strip hangs below the bar,
so it cannot sprawl over neighboring triggers).

## Fix 2 — Clone modals select the prefilled name

Every clone flow that prompts for a name now focuses the name field
with its prefilled text **fully selected** on modal open (typing
replaces it): tree clone, My Bookmarks list clone, node clone, user
clone, list rename, and the kanban card title form all carry
`autofocus data-select-all`. (Kanban board clone and widget clone are
instant posts with no name prompt — nothing to select there.)
Browser-asserted for tree clone ("Bookmarks2", selection 0–10) and
list clone ("My Bookmarks (copy)", selection 0–19).

## Fix 3 — Left sidebar scroll position survives navigation

Root cause: the saved scroll offset was restored **before** the
sidebar's open/closed states were finalized, so the browser clamped
it against a shorter intermediate layout; a fast scroll-then-click
could also lose the final position (debounced writer).

Now the restore runs after open states are final (and re-applies on
the next animation frame), the writer flushes on `pagehide`, and the
topbar's horizontal scroll is persisted the same way. The v0.0.40
reveal still wins: when a page load carries a highlight target (the
`?hl=` flow), restoration is skipped and the changed item is centered
instead. Storage stays `localStorage` (the sidebar collapse-restore
flow shares the key) — the scope note is in the delivery report.
Browser-proven: scroll → click CopyPasta (full navigation) → the new
page's sidebar is back at the saved offset; a tree clone landing
reveals the cloned section instead of restoring.

## Fix 4 — No bare white error pages

Two layers:

- **In-context errors.** Plain form posts that can fail (tree rename,
  tree clone, list rename, list clone, …) now redirect back to the
  referring page with a `?error=` parameter; the app toasts the
  message and strips the parameter. Renaming a tree to an existing
  tree's name shows *"There is already a tree called …"* as a toast,
  changes nothing, and never leaves the page.
- **Safety net.** A middleware re-renders any remaining plain-text
  error response (status ≥ 400) inside the app layout — app chrome,
  the message, back/home links, status preserved — but **only** for
  browser navigations (`Sec-Fetch-Mode: navigate`, or an HTML Accept
  without an htmx header). Fetch/htmx callers keep the exact
  machine-readable body and status they get today (asserted:
  htmx still receives `text/plain` `item not found`).

## Fix 5 — Anonymous visitors can't arm navbar drags

The server stamps `data-can-edit` on `<html>`; every nav drag
initializer (rows, tree-section reorder, app reorder, both modes)
refuses to arm for anonymous visitors — no draggable, no dragstart,
no "not allowed" toast, no network mutation. Logged-in behavior is
identical. Browser-proven with real mouse drags in an anonymous
context.

## Fix 6 — Webapp visibility eye in the navbar

Every webapp row in both navbars (Manage and Home excluded) gets one
extra hover icon for logged-in admins: an eye / eye-off button in the
same zero-layout-space overlay family as the other row actions.
Clicking it opens a modal titled with the app name and the **same
three checkboxes with the same labels as Manage → Pages & sections**
("Shown on Homepage (with & without login)", "Shown on Navbar
(without logon)", "Shown on Navbar (with Logon)"), prefilled from the
app's current settings. Saving writes through the same server-side
visibility fields and undo kind as a Manage save — one source of
truth — and offers the same Undo toast. After saving, the navbar
refreshes (an app hidden from the current audience shows grayed to
admins who can still see it, exactly as Manage renders it) and, on
the homepage, the panels refresh in place. (Admin-only, matching the
Manage write gate.)

## Fix 7 — Node create modal: type defaults by level, plain labels

The + modal's Type dropdown is labeled plainly **Folder** / **URL**
and defaults by level: adding at a tree's top level defaults to
**Folder**; adding inside a folder defaults to **URL**. The dropdown
can always be switched before saving, and the placement sentence
stays ("inside the folder …", "at the top level of …") and now names
the starting type. My Bookmarks' node form follows the same rule, and
the ButtonBoard shares the form, so it behaves the same way.

## Overhaul A — The whole app at 80% scale

The app now renders at the browser-zoom-80% size Figa found perfect,
built in: `html { zoom: 0.8 }`, with an `@supports` fallback (root
font-size 80%) for engines without CSS `zoom`.

One subtlety mattered: under CSS zoom, Chromium reports pointer and
`getBoundingClientRect()` coordinates in **visual** (zoomed) pixels
while style writes and `offset*` sizes stay in **layout** pixels.
The frontend now measures the real factor at runtime (`UI_ZOOM`,
probed from a test element — 1.0 on engines without zoom, so the
conversions are no-ops there) and converts exactly at the boundaries
that mix the two spaces: flyout positioning, the Fix 1 strip, modal
dragging/resizing, and the sidebar resizer. A dedicated suite proves
the flyout gap and modal drag tracking are pixel-exact under zoom,
and the responsive matrix was re-run scale-aware (its probe now
converts body scroll width by the page's computed zoom — at zoom 1
that is a no-op).

## Overhaul B — English / Japanese i18n for all visible UI text

Every visible string in the app now renders in English or Japanese,
chosen by the **browser's language** (`Accept-Language`); there is no
manual toggle. Source code, exercises and docs stay English.

Architecture:

- **One catalog**: `i18n/catalog.json` — `{ key: { en, ja } }`,
  2,301 keys. The Rust backend embeds it at compile time; the
  TypeScript frontend bundles the same file. English values are
  byte-identical to the strings the app shipped before (except the
  US-spelling fixes of Overhaul C), so English behavior is unchanged.
- Backend: `backend/src/i18n.rs` — `Lang::from_accept_language`, a
  task-local current language set by middleware, `t(key)` /
  `tf(key, args)` with `{name}` interpolation, fallback ja → en →
  key. The server stamps `<html lang="en|ja">`; the frontend's
  `frontend/src/i18n.ts` reads that stamp and the same catalog, so
  TS-rendered strings (toasts, confirms, modals) match the page.
- History action descriptions (describe.rs) are generated through
  the catalog at mutation time in the acting request's language;
  entries already stored keep their stored text.
- **Enforcement tests** (the deliverable that keeps future fields
  bilingual): a cargo test fails if any catalog key lacks a non-empty
  `en` or `ja`; `frontend/tests/i18n-catalog.test.mjs` does the same
  for the TS side and asserts every key referenced from Rust or TS
  code exists in the catalog; `frontend/tests/i18n-browser.test.mjs`
  drives a Japanese-locale Chromium and asserts Japanese chrome on
  home, kanban and Manage, a Japanese TS-rendered confirm modal, and
  the styled error page — plus the English mirror checks.
- Adding a string: add the key with both languages to the matching
  `i18n/frag-*.json`, run `python3 scripts/merge-i18n.py`, use
  `t("…")` / `tf("…")`. The tests fail until both languages exist.

Known gaps (honest list): a small number of strings stay English —
inline `<script>` / `hx-on--confirm` strings in a few server
templates, error literals the code compares programmatically
(`"item not found"`, `"backup not found"`), undo verb words passed
through server headers, and strings that are stored user data
(default list names, starter content, the " (copy)" suffix). Each is
recorded with its reason in the fragments' `_gaps` lists (39 entries)
and summarized in the delivery report.

## Overhaul C — US spelling everywhere

All markdown prose in the tree (314 files, 518 replacements) and all
visible English UI strings were swept from UK to US spelling
(behavior, color, labeled, canceled, favorites, recognized, …) with
a prose-only script (`scripts/us_spelling_sweep.py`) that never
touches code blocks, link destinations, URLs or identifiers.
`frontend/tests/us-spelling-guard.test.mjs` keeps it that way: it
scans markdown prose, the catalog's English values, and UI string
literals against a 507-word UK-spelling blocklist
(`scripts/uk-spellings.txt`), with a short allowlist for identifier
names that are data (the exercises' `flavour` cookie, the `Colour`
tuple struct, the `.side-nav-centre` class quoted in an old
changelog, format placeholders like `{colour}`, …).

## Verification

- `cargo test`: 290 passed (incl. the new i18n catalog tests).
- Frontend build + `tsc --noEmit`: clean.
- All frontend suites pass, including the new
  `v044-fixes-browser`, `v044-scale-browser`, `i18n-browser`,
  `i18n-catalog` and `us-spelling-guard` suites and the re-run
  responsive matrix under the new scale. Changed UI paths were driven
  through real Chromium UI (real form posts, real mouse drags) per
  the project's verification skill; the per-suite breakdown is in the
  delivery report.


